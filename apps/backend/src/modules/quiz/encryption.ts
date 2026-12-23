import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "crypto"
import { MedusaError } from "@medusajs/framework/utils"

export type EncryptedQuizPayload = {
  v: 1
  alg: "aes-256-gcm"
  iv: string
  tag: string
  ciphertext: string
}

export type QuizAnswersMap = Record<string, unknown>

const QUIZ_CIPHER_AAD = Buffer.from("halden-health-quiz-answers-v1", "utf8")

const SENSITIVE_LOG_KEYS = new Set([
  "answers",
  "encrypted_answers",
  "medications",
  "conditions",
  "allergies",
  "pregnant_or_breastfeeding",
  "sleep_pattern",
  "energy_pattern",
  "focus_pattern",
  "stress_pattern",
  "gut_pattern",
  "immunity_pattern",
  "hair_skin_pattern",
  "ageing_pattern",
  "age_range",
  "sex",
  "under_18",
  "resume_token",
])

/**
 * Resolves a 32-byte AES-256 encryption key from QUIZ_ENCRYPTION_KEY (hex, base64, or passphrase),
 * failing fast in production when unconfigured and falling back deterministically in local dev/test.
 */
export function resolveQuizEncryptionKey(keyOverride?: string): Buffer {
  const raw = (keyOverride ?? process.env.QUIZ_ENCRYPTION_KEY ?? "").trim()

  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "QUIZ_ENCRYPTION_KEY is required in production to encrypt quiz health answers."
      )
    }

    const fallbackSeed =
      (process.env.JWT_SECRET ?? "").trim() || "halden-health-local-quiz-dev-key"
    return createHash("sha256")
      .update(`quiz-dev-fallback:${fallbackSeed}`)
      .digest()
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex")
  }

  try {
    const decoded = Buffer.from(raw, "base64")
    if (decoded.length === 32) {
      return decoded
    }
  } catch {
    // Fall through to SHA-256 derivation for arbitrary-length key secrets
  }

  return createHash("sha256").update(raw, "utf8").digest()
}

/**
 * Encrypts sensitive quiz answer JSON at the field level using authenticated AES-256-GCM.
 */
export function encryptQuizAnswers(
  answers: QuizAnswersMap,
  keyOverride?: string
): EncryptedQuizPayload {
  const key = resolveQuizEncryptionKey(keyOverride)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(QUIZ_CIPHER_AAD)

  const plaintext = Buffer.from(JSON.stringify(answers ?? {}), "utf8")
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()

  return {
    v: 1,
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  }
}

/**
 * Decrypts field-level AES-256-GCM encrypted quiz answers back into a plain answer map.
 */
export function decryptQuizAnswers(
  payload: EncryptedQuizPayload | Record<string, unknown> | null | undefined,
  keyOverride?: string
): QuizAnswersMap {
  if (!payload || typeof payload !== "object") {
    return {}
  }

  const candidate = payload as Partial<EncryptedQuizPayload>
  if (
    candidate.alg !== "aes-256-gcm" ||
    typeof candidate.iv !== "string" ||
    typeof candidate.tag !== "string" ||
    typeof candidate.ciphertext !== "string"
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid encrypted quiz answers payload."
    )
  }

  const key = resolveQuizEncryptionKey(keyOverride)
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(candidate.iv, "base64")
  )
  decipher.setAAD(QUIZ_CIPHER_AAD)
  decipher.setAuthTag(Buffer.from(candidate.tag, "base64"))

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(candidate.ciphertext, "base64")),
    decipher.final(),
  ])

  const parsed = JSON.parse(decrypted.toString("utf8"))
  return parsed && typeof parsed === "object" ? (parsed as QuizAnswersMap) : {}
}

/**
 * Generates an opaque URL-safe save-and-resume token along with its SHA-256 storage hash and expiry.
 */
export function createExpiringResumeToken(ttlHours?: number): {
  raw_token: string
  token_hash: string
  expires_at: Date
} {
  const configuredHours = Number(process.env.QUIZ_RESUME_TTL_HOURS ?? 72)
  const resolvedHours =
    typeof ttlHours === "number" && Number.isFinite(ttlHours) && ttlHours > 0
      ? ttlHours
      : Number.isFinite(configuredHours) && configuredHours > 0
      ? configuredHours
      : 72

  const rawToken = randomBytes(32).toString("base64url")
  const tokenHash = hashResumeToken(rawToken)
  const expiresAt = new Date(Date.now() + resolvedHours * 60 * 60 * 1000)

  return {
    raw_token: rawToken,
    token_hash: tokenHash,
    expires_at: expiresAt,
  }
}

/**
 * Computes a deterministic SHA-256 digest of a raw resume token for indexed lookup without storing secrets.
 */
export function hashResumeToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim(), "utf8").digest("hex")
}

/**
 * Strips all sensitive quiz answer fields from arbitrary objects before writing logs or analytics.
 */
export function redactQuizSensitiveFields<T extends Record<string, unknown>>(
  input: T
): Record<string, unknown> {
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input ?? {})) {
    if (SENSITIVE_LOG_KEYS.has(key)) {
      clean[key] = "[REDACTED]"
      continue
    }
    if (Array.isArray(value)) {
      clean[key] = value.map((item) =>
        item && typeof item === "object"
          ? redactQuizSensitiveFields(item as Record<string, unknown>)
          : item
      )
      continue
    }
    if (value && typeof value === "object" && !(value instanceof Date)) {
      clean[key] = redactQuizSensitiveFields(value as Record<string, unknown>)
      continue
    }
    clean[key] = value
  }
  return clean
}
