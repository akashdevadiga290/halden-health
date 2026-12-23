/// <reference types="jest" />
import {
  groupWebpEntriesBySku,
  readProductWebpEntriesFromZip,
  resolveProductImagesZipPath,
} from "../upload-product-images"
import { PRODUCTS_DATA } from "../seed-data/products"

/**
 * Unit tests verifying direct WebP extraction from `docs/Halden-Product-Images.zip`
 * and 1:1 coverage across all 40 Halden catalog SKUs.
 */
describe("Product WebP Images Archive & MinIO Uploader", () => {
  it("parses all 120 valid WebP images (3 slides per SKU) covering all 40 catalog products", () => {
    const zipPath = resolveProductImagesZipPath()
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
  })
})
