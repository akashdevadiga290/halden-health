import { existsSync, readFileSync } from "fs"
import path from "path"
import { inflateRawSync } from "zlib"
import type { ExecArgs, MedusaContainer, RemoteQueryFunction } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import {
  updateProductsWorkflow,
  uploadFilesWorkflow,
} from "@medusajs/medusa/core-flows"
import { syncProductsToSanity } from "../modules/integration/sanity-sync"
import { syncAllMeilisearchIndexes } from "../modules/meilisearch"
import { PRODUCTS_DATA } from "./seed-data/products"

export type ZipWebpEntry = {
  filename: string
  sku: string
  order: number
  buffer: Buffer
}

export type UploadProductImagesSummary = {
  zip_path: string
  products_total: number
  products_updated: number
  products_skipped: number
  images_uploaded: number
}

/**
 * Resolves the absolute path to `docs/Halden-Product-Images.zip` whether invoked from
 * the monorepo root or from `apps/backend`.
 */
export function resolveProductImagesZipPath(overridePath?: string): string {
  const candidates = overridePath
    ? [overridePath]
    : [
        path.resolve(process.cwd(), "docs", "Halden-Product-Images.zip"),
        path.resolve(process.cwd(), "..", "..", "docs", "Halden-Product-Images.zip"),
        path.resolve(__dirname, "..", "..", "..", "..", "docs", "Halden-Product-Images.zip"),
      ]

  const match = candidates.find((p) => existsSync(p))
  if (!match) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Could not find Halden-Product-Images.zip in any expected location: ${candidates.join(", ")}`
    )
  }
  return match
}

/**
 * Reads WebP image buffers directly from a standard ZIP archive using Central Directory
 * offsets and Node's built-in zlib without adding external dependencies.
 */
export function readProductWebpEntriesFromZip(zipPath: string): ZipWebpEntry[] {
  const buf = readFileSync(zipPath)

  // Locate End of Central Directory signature (0x06054b50) searching backwards from EOF
  const minOffset = Math.max(0, buf.length - 65557)
  let eocdOffset = -1
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Invalid ZIP archive (missing EOCD): ${zipPath}`
    )
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16)

  const entries: ZipWebpEntry[] = []
  let cursor = centralDirOffset

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Corrupt ZIP central directory entry at offset ${cursor}`
      )
    }

    const compressionMethod = buf.readUInt16LE(cursor + 10)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const fileNameLen = buf.readUInt16LE(cursor + 28)
    const extraFieldLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localHeaderOffset = buf.readUInt32LE(cursor + 42)

    const rawName = buf
      .subarray(cursor + 46, cursor + 46 + fileNameLen)
      .toString("utf8")
    cursor += 46 + fileNameLen + extraFieldLen + commentLen

    const baseName = path.posix.basename(rawName.replace(/\\/g, "/"))
    const match = /^([A-Z]{3}-\d{2})-(\d+)\.webp$/i.exec(baseName)
    if (!match) {
      continue
    }

    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Corrupt ZIP local header at offset ${localHeaderOffset}`
      )
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const compressedSlice = buf.subarray(dataStart, dataStart + compressedSize)

    let fileBuffer: Buffer
    if (compressionMethod === 0) {
      fileBuffer = Buffer.from(compressedSlice)
    } else if (compressionMethod === 8) {
      fileBuffer = inflateRawSync(compressedSlice)
    } else {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Unsupported ZIP compression method ${compressionMethod} for '${baseName}'`
      )
    }

    entries.push({
      filename: baseName,
      sku: match[1].toUpperCase(),
      order: Number(match[2]),
      buffer: fileBuffer,
    })
  }

  return entries.sort((a, b) =>
    a.sku === b.sku ? a.order - b.order : a.sku.localeCompare(b.sku)
  )
}

/**
 * Groups parsed WebP entries by normalized SKU in ascending slide order (1, 2, 3).
 */
export function groupWebpEntriesBySku(
  entries: ZipWebpEntry[]
): Map<string, ZipWebpEntry[]> {
  const map = new Map<string, ZipWebpEntry[]>()
  for (const entry of entries) {
    const existing = map.get(entry.sku) ?? []
    existing.push(entry)
    map.set(entry.sku, existing)
  }
  for (const [, list] of map) {
    list.sort((a, b) => a.order - b.order)
  }
  return map
}

type ProductImageRow = {
  id: string
  handle: string
  title: string
  thumbnail?: string | null
  metadata?: Record<string, unknown> | null
  images?: Array<{ id?: string; url?: string }> | null
  variants?: Array<{ sku?: string | null }> | null
}

/**
 * Resolves the Halden catalog SKU (`SLP-01`, etc.) for a seeded Medusa Product.
 */
function resolveProductSkuCode(
  product: ProductImageRow,
  skuByHandle: Map<string, string>
): string | null {
  const metaSku = product.metadata?.sku_code
  if (typeof metaSku === "string" && metaSku.trim()) {
    return metaSku.trim().toUpperCase()
  }
  const firstVariantSku = product.variants?.[0]?.sku
  if (typeof firstVariantSku === "string" && firstVariantSku.trim()) {
    return firstVariantSku.trim().replace(/-90$/i, "").toUpperCase()
  }
  return skuByHandle.get(product.handle) ?? null
}

/**
 * Uploads the 120 WebP images from `docs/Halden-Product-Images.zip` into the configured
 * Medusa S3/MinIO File Module, attaches `-1.webp` as thumbnail and `[-1, -2, -3].webp` as
 * product gallery images, and optionally refreshes Meilisearch and Sanity.
 */
export async function uploadAndAttachProductImages(
  container: MedusaContainer,
  options: {
    zipPath?: string
    force?: boolean
    skipExternalSync?: boolean
  } = {}
): Promise<UploadProductImagesSummary> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fileService = container.resolve(Modules.FILE, {
    allowUnregistered: true,
  })
  if (!fileService) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Medusa File Module (MinIO/S3) is not registered. Check S3_* environment variables in apps/backend/.env."
    )
  }

  const zipPath = resolveProductImagesZipPath(options.zipPath)
  const entries = readProductWebpEntriesFromZip(zipPath)
  const bySku = groupWebpEntriesBySku(entries)

  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY
  )
  const { data: rawProducts } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "handle",
      "title",
      "thumbnail",
      "metadata",
      "images.id",
      "images.url",
      "variants.sku",
    ],
  })
  const products = (rawProducts ?? []) as ProductImageRow[]
  const skuByHandle = new Map(PRODUCTS_DATA.map((p) => [p.handle, p.sku]))
  const expectedUrlPrefix = (process.env.S3_FILE_URL ?? "").trim()
  const force = options.force ?? process.env.FORCE_IMAGE_UPLOAD === "true"

  let updatedCount = 0
  let skippedCount = 0
  let uploadedCount = 0
  const updatedProductIds: string[] = []

  for (const product of products) {
    const sku = resolveProductSkuCode(product, skuByHandle)
    const skuImages = sku ? bySku.get(sku) : undefined
    if (!sku || !skuImages || skuImages.length === 0) {
      skippedCount += 1
      continue
    }

    const existingImageUrls = (product.images ?? [])
      .map((img) => img.url ?? "")
      .filter(Boolean)
    const alreadyHostedOnS3 =
      Boolean(product.thumbnail) &&
      existingImageUrls.length >= skuImages.length &&
      (!expectedUrlPrefix ||
        (String(product.thumbnail).startsWith(expectedUrlPrefix) &&
          existingImageUrls.every((u) => u.startsWith(expectedUrlPrefix))))

    if (!force && alreadyHostedOnS3) {
      skippedCount += 1
      continue
    }

    const { result: uploadedFiles } = await uploadFilesWorkflow(container).run({
      input: {
        files: skuImages.map((img) => ({
          filename: `products/${sku.toLowerCase()}/${img.filename}`,
          mimeType: "image/webp",
          content: img.buffer.toString("base64"),
          access: "public" as const,
        })),
      },
    })

    if (!uploadedFiles || uploadedFiles.length === 0) {
      logger.warn(`[Images] Upload returned zero files for SKU ${sku}.`)
      skippedCount += 1
      continue
    }

    const urls = uploadedFiles.map((f) => f.url)
    await updateProductsWorkflow(container).run({
      input: {
        products: [
          {
            id: product.id,
            thumbnail: urls[0],
            images: urls.map((url) => ({ url })),
          },
        ],
      },
    })

    uploadedCount += urls.length
    updatedCount += 1
    updatedProductIds.push(product.id)
    logger.info(
      `Uploaded ${urls.length} WebP images to MinIO for ${sku} (${product.handle})`
    )
  }

  if (!options.skipExternalSync && updatedProductIds.length > 0) {
    try {
      await syncAllMeilisearchIndexes(container, { waitForCompletion: true })
    } catch (err) {
      logger.warn(
        `Skipped Meilisearch refresh after image upload: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }

    try {
      await syncProductsToSanity(container, updatedProductIds)
    } catch (err) {
      logger.warn(
        `Skipped Sanity refresh after image upload: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }
  }

  return {
    zip_path: zipPath,
    products_total: products.length,
    products_updated: updatedCount,
    products_skipped: skippedCount,
    images_uploaded: uploadedCount,
  }
}

/**
 * Medusa exec CLI entrypoint: `pnpm exec medusa exec ./src/scripts/upload-product-images.ts`
 * Pass `--force` to re-upload and overwrite image URLs even when products already have S3 URLs.
 */
export default async function uploadProductImagesScript({
  container,
  args,
}: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const force = Array.isArray(args) && args.includes("--force")

  const summary = await uploadAndAttachProductImages(container, { force })
  logger.info(
    `Product WebP upload complete: ${summary.products_updated} updated, ${summary.products_skipped} skipped, ${summary.images_uploaded} images uploaded to MinIO/S3.`
  )
}
