import type { ICacheService, MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

const uploadedImageRegistry = new Map<
  string,
  { file_id: string; url: string; expiresAt: number }
>()

const UPLOAD_CACHE_TTL_SECONDS = 45 * 60

/**
 * Stores a temporary mapping from uploaded `file_id` to public URL during the 30-minute review flow.
 */
export async function rememberUploadedReviewFile(
  container: MedusaContainer,
  file: { file_id: string; url: string }
): Promise<void> {
  const expiresAt = Date.now() + UPLOAD_CACHE_TTL_SECONDS * 1000
  uploadedImageRegistry.set(file.file_id, { ...file, expiresAt })

  try {
    const cache = container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
    if (cache?.set) {
      await cache.set(
        `review:upload:${file.file_id}`,
        file.url,
        UPLOAD_CACHE_TTL_SECONDS
      )
    }
  } catch {
    // Non-fatal fallback to in-memory map
  }
}

/**
 * Resolves uploaded `file_id` values back to `{ file_id, url }` pairs when creating a review.
 */
export async function resolveUploadedReviewFiles(
  container: MedusaContainer,
  fileIds: string[]
): Promise<Array<{ file_id: string; url: string }>> {
  let cache: ICacheService | null = null
  try {
    cache = container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
  } catch {
    cache = null
  }

  const now = Date.now()
  const resolved: Array<{ file_id: string; url: string }> = []

  for (const id of fileIds) {
    const mem = uploadedImageRegistry.get(id)
    if (mem && mem.expiresAt > now) {
      resolved.push({ file_id: id, url: mem.url })
      continue
    }

    if (cache?.get) {
      try {
        const cachedUrl = await cache.get<string>(`review:upload:${id}`)
        if (cachedUrl) {
          resolved.push({ file_id: id, url: cachedUrl })
          continue
        }
      } catch {
        // Ignore cache lookup failure
      }
    }
  }

  return resolved
}
