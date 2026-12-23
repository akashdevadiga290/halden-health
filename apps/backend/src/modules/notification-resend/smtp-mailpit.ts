import net from "net"

export type MailpitSmtpParams = {
  host?: string
  port?: number
  from: string
  to: string
  subject: string
  text: string
  html: string
  timeoutMs?: number
}

export type MailpitSmtpResult = {
  sent: boolean
  message_id: string | null
  error?: string
}

/**
 * Strips CR/LF characters from header values to prevent SMTP header injection.
 */
function sanitizeHeaderValue(raw: string): string {
  return raw.replace(/[\r\n]+/g, " ").trim()
}

/**
 * Extracts bare email address inside `<...>` if display name is present.
 */
function extractBareAddress(addr: string): string {
  const match = /<([^>]+)>/.exec(addr)
  return (match?.[1] ?? addr).trim()
}

/**
 * Sends a MIME multipart/alternative email directly to a plain SMTP server (such as
 * local Docker Mailpit on `localhost:1025`) with zero external dependencies.
 */
export async function sendViaMailpitSmtp(
  params: MailpitSmtpParams
): Promise<MailpitSmtpResult> {
  const host = (params.host ?? process.env.SMTP_HOST ?? "").trim()
  const port = Number(params.port ?? process.env.SMTP_PORT ?? 1025)
  const timeoutMs = Math.max(500, params.timeoutMs ?? 2500)

  if (!host || !Number.isFinite(port) || port <= 0) {
    return {
      sent: false,
      message_id: null,
      error: "SMTP_HOST/SMTP_PORT not configured.",
    }
  }

  const fromAddr = extractBareAddress(params.from)
  const toAddr = extractBareAddress(params.to)
  const boundary = `halden-${Date.now()}-${Math.random().toString(16).slice(2)}`
  const messageId = `<${boundary}@haldenhealth.local>`

  const mimeMessage = [
    `From: ${sanitizeHeaderValue(params.from)}`,
    `To: ${sanitizeHeaderValue(params.to)}`,
    `Subject: ${sanitizeHeaderValue(params.subject)}`,
    `Message-ID: ${messageId}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    "",
    params.text.replace(/\r?\n\./g, "\n.."),
    "",
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    "",
    params.html.replace(/\r?\n\./g, "\n.."),
    "",
    `--${boundary}--`,
  ].join("\r\n")

  return new Promise<MailpitSmtpResult>((resolve) => {
    const socket = net.createConnection({ host, port })
    socket.setTimeout(timeoutMs)

    let stage = 0
    let settled = false
    let buffer = ""

    const finish = (result: MailpitSmtpResult) => {
      if (settled) {
        return
      }
      settled = true
      socket.destroy()
      resolve(result)
    }

    const sendLine = (line: string) => {
      socket.write(`${line}\r\n`)
    }

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8")
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ""

      for (const line of lines) {
        if (!line) {
          continue
        }
        // Multi-line SMTP greeting/EHLO (e.g. "250-PIPELINING") waits for final space line
        if (/^\d{3}-/.test(line)) {
          continue
        }

        const code = Number(line.slice(0, 3))
        if (Number.isNaN(code) || code >= 400) {
          finish({
            sent: false,
            message_id: null,
            error: `Mailpit SMTP error: ${line}`,
          })
          return
        }

        if (stage === 0 && code === 220) {
          stage = 1
          sendLine("EHLO haldenhealth.local")
        } else if (stage === 1 && code === 250) {
          stage = 2
          sendLine(`MAIL FROM:<${fromAddr}>`)
        } else if (stage === 2 && code === 250) {
          stage = 3
          sendLine(`RCPT TO:<${toAddr}>`)
        } else if (stage === 3 && (code === 250 || code === 251)) {
          stage = 4
          sendLine("DATA")
        } else if (stage === 4 && code === 354) {
          stage = 5
          socket.write(`${mimeMessage}\r\n.\r\n`)
        } else if (stage === 5 && code === 250) {
          stage = 6
          sendLine("QUIT")
          finish({
            sent: true,
            message_id: messageId,
          })
          return
        }
      }
    })

    socket.on("timeout", () => {
      finish({
        sent: false,
        message_id: null,
        error: `Mailpit SMTP timed out connecting to ${host}:${port}`,
      })
    })

    socket.on("error", (err) => {
      finish({
        sent: false,
        message_id: null,
        error: err.message,
      })
    })
  })
}
