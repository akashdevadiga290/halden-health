import { INGREDIENTS_DATA } from "./ingredients"
import { PRODUCTS_DATA } from "./products"

export type CertificateAssayLine = {
  ingredient_slug: string
  ingredient_name: string
  claimed: string
  measured: string
  status: "Pass"
}

export type CertificateTestResults = {
  lab_name: string
  method_reference: string
  purity_percent: number
  potency_percent_of_label: number
  heavy_metals: {
    status: "Pass"
    lead_ppm: string
    arsenic_ppm: string
    cadmium_ppm: string
    mercury_ppm: string
  }
  microbes: {
    status: "Pass"
    total_plate_count: string
    yeast_and_mould: string
    pathogens: string
  }
  allergen_screen: string
  assayed_actives: CertificateAssayLine[]
}

export type CertificateFixture = {
  batch_code: string
  product_sku: string
  tested_at: string
  test_results: CertificateTestResults
  is_demo_data: true
}

/**
 * Generates 1-3 fictional third-party batch Certificates of Analysis per product (80 total across 40 SKUs).
 */
function buildCertificatesData(): CertificateFixture[] {
  const ingredientMap = new Map(
    INGREDIENTS_DATA.map((item) => [item.slug, item])
  )
  const certificates: CertificateFixture[] = []

  PRODUCTS_DATA.forEach((product, productIndex) => {
    const batchCount = (productIndex % 3) + 1
    const cleanSku = product.sku.replace("-", "")
    const activeLines = product.formula.filter(
      (line) => !ingredientMap.get(line.ingredient_slug)?.is_supporting
    )

    for (let batchNum = 1; batchNum <= batchCount; batchNum++) {
      const month = ((productIndex + batchNum * 2) % 9) + 1
      const day = ((productIndex * 3 + batchNum * 5) % 24) + 2
      const testedAt = new Date(
        Date.UTC(2026, month - 1, day, 10, 30, 0)
      ).toISOString()

      const purity = Number((99.1 + ((productIndex + batchNum) % 8) * 0.1).toFixed(1))
      const potencyRatio = 1 + (((productIndex + batchNum) % 5) - 1) * 0.008
      const potencyPct = Number((potencyRatio * 100).toFixed(1))

      const assayedActives: CertificateAssayLine[] = activeLines.map((line) => {
        const ingredient = ingredientMap.get(line.ingredient_slug)
        const measuredAmount = Number(
          (line.amount_per_serving * potencyRatio).toFixed(2)
        )
        return {
          ingredient_slug: line.ingredient_slug,
          ingredient_name: ingredient?.name ?? line.ingredient_slug,
          claimed: `${line.amount_per_serving} ${line.unit}`,
          measured: `${measuredAmount} ${line.unit}`,
          status: "Pass",
        }
      })

      certificates.push({
        batch_code: `HL-${cleanSku}-260${batchNum}`,
        product_sku: product.sku,
        tested_at: testedAt,
        test_results: {
          lab_name: "Halden Analytical Labs (Demo)",
          method_reference: "ICP-MS / HPLC-DAD / USP <2021> (Demo)",
          purity_percent: purity,
          potency_percent_of_label: potencyPct,
          heavy_metals: {
            status: "Pass",
            lead_ppm: "< 0.02",
            arsenic_ppm: "< 0.01",
            cadmium_ppm: "< 0.01",
            mercury_ppm: "< 0.005",
          },
          microbes: {
            status: "Pass",
            total_plate_count: "< 100 CFU/g",
            yeast_and_mould: "< 10 CFU/g",
            pathogens: "Absent in 25 g",
          },
          allergen_screen: product.safety_tags.includes("dairy")
            ? "Contains milk allergen as declared; gluten < 5 ppm"
            : product.safety_tags.includes("fish-or-gelatin")
              ? "Verified per marine/gelatin label declaration; gluten < 5 ppm"
              : "Gluten < 5 ppm; free from major 14 declarable allergens",
          assayed_actives: assayedActives,
        },
        is_demo_data: true,
      })
    }
  })

  return certificates
}

export const CERTIFICATES_DATA: CertificateFixture[] = buildCertificatesData()
