import { createHmac, timingSafeEqual } from "crypto"
import type { ICacheService, MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"

export const REVIEW_SESSION_TTL_SECONDS = 30 * 60
export const MAX_REVIEW_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_REVIEW_IMAGES = 4

export const ALLOWED_REVIEW_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
])

export type ReviewSessionPayload = {
  order_id: string
  display_id: number | null
  email: string
  customer_id: string | null
  eligible_product_ids: string[]
  source: "pdp" | "email"
  review_request_id: string | null
  iat: number
  exp: number
}

const memoryRateCounters = new Map<string, { count: number; expiresAt: number }>()

/**
 * Clears in-memory rate-limit counters (intended for unit tests).
 */
export function resetReviewRateLimitsForTest(): void {
  memoryRateCounters.clear()
}

/**
 * Resolves the HMAC signing secret for review session tokens.
 */
function resolveSigningSecret(): string {
  return (
    process.env.REVIEW_SESSION_SECRET ??
    process.env.JWT_SECRET ??
    process.env.COOKIE_SECRET ??
    "halden-dev-review-session-secret-change-in-production"
  )
}

/**
 * Signs a short-lived 30-minute review session token binding an eligible verified order,
 * email, source (`pdp` | `email`), and eligible product IDs.
 */
export function signReviewSessionToken(
  claims: Omit<ReviewSessionPayload, "iat" | "exp">,
  nowMs = Date.now()
): string {
  const iat = Math.floor(nowMs / 1000)
  const exp = iat + REVIEW_SESSION_TTL_SECONDS
  const payload: ReviewSessionPayload = { ...claims, iat, exp }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  )
  const signature = createHmac("sha256", resolveSigningSecret())
    .update(encoded)
    .digest("base64url")
  return `${encoded}.${signature}`
}

/**
 * Verifies a review session token signature and 30-minute expiry window.
 */
export function verifyReviewSessionToken(
  token: string,
  nowMs = Date.now()
): ReviewSessionPayload {
  const clean = String(token ?? "").trim()
  const dotIdx = clean.indexOf(".")
  if (dotIdx <= 0) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Invalid or missing review session token."
    )
  }

  const encoded = clean.slice(0, dotIdx)
  const sig = clean.slice(dotIdx + 1)
  const expectedSig = createHmac("sha256", resolveSigningSecret())
    .update(encoded)
    .digest("base64url")

  const actualBuf = Buffer.from(sig, "utf8")
  const expectedBuf = Buffer.from(expectedSig, "utf8")
  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Invalid review session token."
    )
  }

  let parsed: ReviewSessionPayload
  try {
    parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as ReviewSessionPayload
  } catch {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Malformed review session token."
    )
  }

  const nowSec = Math.floor(nowMs / 1000)
  if (!parsed.exp || parsed.exp < nowSec) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Your verification session expired. Please verify your order again."
    )
  }

  return parsed
}

/**
 * Safely increments a fixed-window counter backed by Redis (`Modules.CACHE`) when registered,
 * or an in-memory map during local unit testing.
 */
async function incrementRateWindowCounter(
  container: MedusaContainer,
  key: string,
  windowSeconds: number,
  maxAllowed: number
): Promise<void> {
  let cache: ICacheService | null = null
  try {
    cache = container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
  } catch {
    cache = null
  }

  const now = Date.now()
  if (cache?.get && cache?.set) {
    try {
      const existing = await cache.get<{ count: number; resetAt: number }>(key)
      if (!existing || existing.resetAt <= now) {
        await cache.set(
          key,
          { count: 1, resetAt: now + windowSeconds * 1000 },
          windowSeconds
        )
        return
      }
      if (existing.count >= maxAllowed) {
        throw new MedusaError(
          MedusaError.Types.NOT_ALLOWED,
          "Too many verification attempts. Please wait a few minutes before trying again."
        )
      }
      const remainingSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      )
      await cache.set(
        key,
        { count: existing.count + 1, resetAt: existing.resetAt },
        remainingSeconds
      )
      return
    } catch (err) {
      if (err instanceof MedusaError) {
        throw err
      }
      // Fall through to in-memory counter if Redis cache fails transiently
    }
  }

  const mem = memoryRateCounters.get(key)
  if (!mem || mem.expiresAt <= now) {
    memoryRateCounters.set(key, {
      count: 1,
      expiresAt: now + windowSeconds * 1000,
    })
    return
  }
  if (mem.count >= maxAllowed) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Too many verification attempts. Please wait a few minutes before trying again."
    )
  }
  mem.count += 1
}

/**
 * Enforces review verification rate limits: 5 tries per IP per 10 minutes and
 * 10 tries per order lookup value per 24 hours.
 */
export async function enforceReviewVerifyRateLimit(
  container: MedusaContainer,
  params: { ip: string; orderKey: string }
): Promise<void> {
  const safeIp = (params.ip || "unknown").trim().toLowerCase()
  const safeOrder = params.orderKey.trim().toLowerCase().replace(/^#/, "")

  await incrementRateWindowCounter(
    container,
    `review:rl:ip:${safeIp}`,
    10 * 60,
    5
  )

  if (safeOrder) {
    await incrementRateWindowCounter(
      container,
      `review:rl:order:${safeOrder}`,
      24 * 60 * 60,
      10
    )
  }
}

/**
 * Validates review photo MIME type and size (<= 5 MB), then strips EXIF, GPS, and text
 * metadata chunks from JPEG, PNG, and WEBP image buffers prior to storage.
 */
export function stripExifAndValidateReviewImage(params: {
  buffer: Buffer
  mimeType: string
}): { cleanedBuffer: Buffer; normalizedMime: "image/jpeg" | "image/png" | "image/webp" } {
  const mime = params.mimeType.trim().toLowerCase()
  if (!ALLOWED_REVIEW_IMAGE_MIMES.has(mime)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Only JPG, PNG, and WEBP images are supported."
    )
  }

  if (params.buffer.length === 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Uploaded image file is empty."
    )
  }

  if (params.buffer.length > MAX_REVIEW_IMAGE_BYTES) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Each photo must be 5 MB or smaller."
    )
  }

  if (mime === "image/jpeg" || mime === "image/jpg") {
    return {
      cleanedBuffer: stripJpegExifSegments(params.buffer),
      normalizedMime: "image/jpeg",
    }
  }

  if (mime === "image/png") {
    return {
      cleanedBuffer: stripPngMetadataChunks(params.buffer),
      normalizedMime: "image/png",
    }
  }

  return {
    cleanedBuffer: stripWebpMetadataChunks(params.buffer),
    normalizedMime: "image/webp",
  }
}

/**
 * Removes JPEG APP1-APP15 (including EXIF/XMP/GPS) and COM metadata marker segments.
 */
function stripJpegExifSegments(input: Buffer): Buffer {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid JPEG file header."
    )
  }

  const out: Buffer[] = [input.subarray(0, 2)]
  let offset = 2

  while (offset + 1 < input.length) {
    if (input[offset] !== 0xff) {
      out.push(input.subarray(offset))
      break
    }

    const marker = input[offset + 1]
    // Start of Scan (0xDA) or End of Image (0xD9): keep remainder verbatim
    if (marker === 0xda || marker === 0xd9) {
      out.push(input.subarray(offset))
      break
    }

    // Standalone RST0-RST7 or TEM markers (no length bytes)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0x00) {
      out.push(input.subarray(offset, offset + 2))
      offset += 2
      continue
    }

    if (offset + 4 > input.length) {
      break
    }

    const segLength = input.readUInt16BE(offset + 2)
    if (segLength < 2 || offset + 2 + segLength > input.length) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Corrupted JPEG segment while stripping EXIF data."
      )
    }

    // Strip APP1..APP15 (0xE1..0xEF, covers EXIF/GPS/XMP/IPTC) and COM (0xFE)
    const isMetadataMarker =
      (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe
    if (!isMetadataMarker) {
      out.push(input.subarray(offset, offset + 2 + segLength))
    }
    offset += 2 + segLength
  }

  return Buffer.concat(out)
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const PNG_STRIP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"])

/**
 * Strips `eXIf`, `tEXt`, `zTXt`, and `iTXt` metadata chunks from PNG buffers.
 */
function stripPngMetadataChunks(input: Buffer): Buffer {
  if (input.length < 8 || !input.subarray(0, 8).equals(PNG_SIG)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid PNG file header."
    )
  }

  const out: Buffer[] = [PNG_SIG]
  let offset = 8

  while (offset + 12 <= input.length) {
    const length = input.readUInt32BE(offset)
    const type = input.subarray(offset + 4, offset + 8).toString("ascii")
    const totalLen = 12 + length
    if (offset + totalLen > input.length) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Corrupted PNG chunk while stripping EXIF data."
      )
    }

    if (!PNG_STRIP_CHUNKS.has(type)) {
      out.push(input.subarray(offset, offset + totalLen))
    }
    offset += totalLen
    if (type === "IEND") {
      break
    }
  }

  return Buffer.concat(out)
}

/**
 * Strips `EXIF` and `XMP ` chunks from RIFF WEBP containers and recalculates RIFF size.
 */
function stripWebpMetadataChunks(input: Buffer): Buffer {
  if (
    input.length < 12 ||
    input.subarray(0, 4).toString("ascii") !== "RIFF" ||
    input.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid WEBP file header."
    )
  }

  const chunks: Buffer[] = []
  let offset = 12

  while (offset + 8 <= input.length) {
    const fourCc = input.subarray(offset, offset + 4).toString("ascii")
    const chunkSize = input.readUInt32LE(offset + 4)
    const paddedSize = chunkSize + (chunkSize % 2)
    const totalLen = 8 + paddedSize

    if (offset + totalLen > input.length) {
      break
    }

    if (fourCc !== "EXIF" && fourCc !== "XMP ") {
      chunks.push(input.subarray(offset, offset + totalLen))
    }
    offset += totalLen
  }

  const payload = Buffer.concat(chunks)
  const header = Buffer.alloc(12)
  header.write("RIFF", 0, "ascii")
  header.writeUInt32LE(4 + payload.length, 4)
  header.write("WEBP", 8, "ascii")
  return Buffer.concat([header, payload])
}
