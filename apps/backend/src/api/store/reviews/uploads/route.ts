import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { uploadFilesWorkflow } from "@medusajs/medusa/core-flows"
import {
  MAX_REVIEW_IMAGES,
  MAX_REVIEW_IMAGE_BYTES,
  stripExifAndValidateReviewImage,
  verifyReviewSessionToken,
} from "../../../../modules/review"
import { rememberUploadedReviewFile } from "../upload-registry"

type ParsedUploadFile = {
  filename: string
  mimeType: string
  buffer: Buffer
}

const MAX_MULTIPART_BODY_BYTES = 24 * 1024 * 1024

/**
 * Reads a raw HTTP request stream up to `MAX_MULTIPART_BODY_BYTES`.
 */
async function readRawRequestBody(req: MedusaRequest): Promise<Buffer> {
  if (Buffer.isBuffer((req as { rawBody?: Buffer }).rawBody)) {
    return (req as { rawBody?: Buffer }).rawBody!
  }

  const chunks: Buffer[] = []
  let total = 0

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_MULTIPART_BODY_BYTES) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Upload batch exceeds maximum size. Each photo must be 5 MB or smaller."
      )
    }
    chunks.push(buf)
  }

  return Buffer.concat(chunks)
}

/**
 * Parses a `multipart/form-data` payload for `session_token` and up to 4 image files.
 */
function parseMultipartFormData(
  bodyBuffer: Buffer,
  contentType: string
): { sessionToken: string | null; files: ParsedUploadFile[] } {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)
  if (!boundaryMatch) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid multipart/form-data boundary."
    )
  }

  const boundaryStr = `--${boundaryMatch[1] || boundaryMatch[2]}`
  const boundaryBuf = Buffer.from(boundaryStr, "latin1")
  const files: ParsedUploadFile[] = []
  let sessionToken: string | null = null

  let pos = bodyBuffer.indexOf(boundaryBuf)
  while (pos !== -1) {
    const partStart = pos + boundaryBuf.length
    // Check end marker "--"
    if (bodyBuffer.subarray(partStart, partStart + 2).toString("latin1") === "--") {
      break
    }

    const headerStart =
      bodyBuffer.subarray(partStart, partStart + 2).toString("latin1") === "\r\n"
        ? partStart + 2
        : partStart

    const headerEnd = bodyBuffer.indexOf(Buffer.from("\r\n\r\n", "latin1"), headerStart)
    if (headerEnd === -1) {
      break
    }

    const nextBoundary = bodyBuffer.indexOf(boundaryBuf, headerEnd + 4)
    if (nextBoundary === -1) {
      break
    }

    // Trim trailing CRLF before boundary
    const dataEnd =
      nextBoundary >= 2 &&
      bodyBuffer[nextBoundary - 2] === 13 &&
      bodyBuffer[nextBoundary - 1] === 10
        ? nextBoundary - 2
        : nextBoundary

    const headersRaw = bodyBuffer
      .subarray(headerStart, headerEnd)
      .toString("utf8")
    const partContent = bodyBuffer.subarray(headerEnd + 4, dataEnd)

    const fieldName = /\bname="([^"]+)"/i.exec(headersRaw)?.[1] ?? ""
    const filename = /\bfilename="([^"]*)"/i.exec(headersRaw)?.[1]
    const partMime =
      /^content-type:\s*([^\r\n;]+)/im.exec(headersRaw)?.[1]?.trim() ?? ""

    if (filename !== undefined && filename !== "") {
      files.push({
        filename,
        mimeType: partMime || "application/octet-stream",
        buffer: partContent,
      })
    } else if (fieldName === "session_token") {
      sessionToken = partContent.toString("utf8").trim()
    }

    pos = nextBoundary
  }

  return { sessionToken, files }
}

/**
 * Validates the review session token, strips EXIF metadata from up to 4 JPG/PNG/WEBP
 * review photos (<= 5 MB each), stores them via Medusa File Module, and returns `file_id`s.
 * @oas [post] /store/reviews/uploads
 * operationId: PostStoreReviewsUploads
 * summary: Upload EXIF-stripped photos for a verified review
 * tags:
 *   - Store Reviews
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const headerToken = req.headers["x-review-session-token"]
  let sessionToken =
    typeof headerToken === "string" && headerToken.trim()
      ? headerToken.trim()
      : null

  const contentType = String(req.headers["content-type"] ?? "").toLowerCase()
  let incomingFiles: ParsedUploadFile[] = []

  if (contentType.includes("multipart/form-data")) {
    const rawBuffer = await readRawRequestBody(req)
    const parsed = parseMultipartFormData(rawBuffer, contentType)
    sessionToken = sessionToken ?? parsed.sessionToken
    incomingFiles = parsed.files
  } else {
    let jsonBody = req.body as
      | {
          session_token?: string
          files?: Array<{
            filename?: string
            mimeType?: string
            content_base64?: string
          }>
        }
      | undefined
    if (!jsonBody || Object.keys(jsonBody).length === 0) {
      const rawBuffer = await readRawRequestBody(req)
      if (rawBuffer.length > 0) {
        try {
          jsonBody = JSON.parse(rawBuffer.toString("utf8"))
        } catch {
          jsonBody = undefined
        }
      }
    }
    sessionToken = sessionToken ?? jsonBody?.session_token ?? null
    incomingFiles = (jsonBody?.files ?? []).map((f) => ({
      filename: f.filename || "review-photo.jpg",
      mimeType: f.mimeType || "image/jpeg",
      buffer: Buffer.from(f.content_base64 ?? "", "base64"),
    }))
  }

  verifyReviewSessionToken(sessionToken ?? "")

  if (incomingFiles.length === 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Please select at least one JPG, PNG, or WEBP photo."
    )
  }

  if (incomingFiles.length > MAX_REVIEW_IMAGES) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "You can attach up to 4 photos per review."
    )
  }

  const sanitizedFiles = incomingFiles.map((file, idx) => {
    if (file.buffer.length > MAX_REVIEW_IMAGE_BYTES) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `${file.filename || `Photo ${idx + 1}`} exceeds the 5 MB limit.`
      )
    }

    const { cleanedBuffer, normalizedMime } = stripExifAndValidateReviewImage({
      buffer: file.buffer,
      mimeType: file.mimeType,
    })

    return {
      filename: `review-${Date.now()}-${idx}-${file.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`,
      mimeType: normalizedMime,
      content: cleanedBuffer.toString("base64"),
      access: "public" as const,
    }
  })

  const { result } = await uploadFilesWorkflow(req.scope).run({
    input: {
      files: sanitizedFiles,
    },
  })

  const uploaded = (result ?? []).map((entry) => ({
    file_id: entry.id,
    url: entry.url,
  }))

  await Promise.all(
    uploaded.map((item) => rememberUploadedReviewFile(req.scope, item))
  )

  res.status(200).json({
    file_ids: uploaded.map((item) => item.file_id),
    files: uploaded,
  })
}
