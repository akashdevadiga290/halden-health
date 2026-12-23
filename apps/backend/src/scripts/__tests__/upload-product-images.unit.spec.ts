/// <reference types="jest" />
import {
  groupWebpEntriesBySku,
  readProductWebpEntriesFromZip,
  resolveProductImagesZipPath,
} from "../upload-product-images"
import { PRODUCTS_DATA } from "../seed-data/products"

/**
 * Safely checks whether the gitignored local `docs/Halden-Product-Images.zip` archive exists.
 */
function findLocalProductImagesZip(): string | null {
  try {
    return resolveProductImagesZipPath()
  } catch {
    return null
  }
}

/**
 * Unit tests verifying direct WebP extraction from `docs/Halden-Product-Images.zip`
 * and 1:1 coverage across all 40 Halden catalog SKUs (skipped in CI where `/docs` is ignored).
 */
describe("Product WebP Images Archive & MinIO Uploader", () => {
  const localZipPath = findLocalProductImagesZip()
  const archiveTest = localZipPath ? it : it.skip

  it("groups parsed WebP entries by SKU sorted by slide order", () => {
    const grouped = groupWebpEntriesBySku([
      {
        filename: "SLP-01-3.webp",
        sku: "SLP-01",
        order: 3,
        buffer: Buffer.from("three"),
      },
      {
        filename: "SLP-01-1.webp",
        sku: "SLP-01",
        order: 1,
        buffer: Buffer.from("one"),
      },
      {
        filename: "SLP-01-2.webp",
        sku: "SLP-01",
        order: 2,
        buffer: Buffer.from("two"),
      },
    ])

    expect(grouped.size).toBe(1)
    expect(grouped.get("SLP-01")?.map((entry) => entry.order)).toEqual([
      1, 2, 3,
    ])
  })

  archiveTest(
    "parses all 120 valid WebP images (3 slides per SKU) covering all 40 catalog products",
    () => {
      const zipPath = localZipPath ?? resolveProductImagesZipPath()
      const entries = readProductWebpEntriesFromZip(zipPath)
      const grouped = groupWebpEntriesBySku(entries)

      expect(entries).toHaveLength(120)
      expect(grouped.size).toBe(40)

      for (const product of PRODUCTS_DATA) {
        const skuFiles = grouped.get(product.sku)
        expect(skuFiles).toBeDefined()
        expect(skuFiles).toHaveLength(3)
        expect(skuFiles?.map((f) => f.order)).toEqual([1, 2, 3])

        for (const file of skuFiles ?? []) {
          // Every extracted image must begin with WebP magic header `RIFF....WEBP`
          expect(file.buffer.subarray(0, 4).toString("ascii")).toBe("RIFF")
          expect(file.buffer.subarray(8, 12).toString("ascii")).toBe("WEBP")
        }
      }
    }
  )
})
