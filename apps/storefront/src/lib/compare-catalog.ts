import { HEALTH_GOALS, resolveHealthGoal, type HealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"
import { fetchShopCatalog, type ShopProductItem } from "@/lib/shop-catalog"

export type CatalogClinicalMeta = {
  handle: string
  goalSlug: string
  ingredientsAndDoses: string[]
  ingredientSlugs: string[]
  safetyTags: string[]
  formatDetail: string
  whenToTake: string
  dietSummary: string
  doctorNotice: string
}

export type CompareProductEntry = ShopProductItem & CatalogClinicalMeta

export type CompareGoalDataset = {
  goal: HealthGoal
  products: CompareProductEntry[]
}

const CATALOG_CLINICAL_ROWS: CatalogClinicalMeta[] = [
  // ================= SLEEP =================
  {
    handle: "magnesium-glycinate",
    goalSlug: "sleep",
    ingredientsAndDoses: ["Magnesium (as glycinate) 200 mg"],
    ingredientSlugs: [
      "magnesium-glycinate",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "30–60 min before bed",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "deep-rest-complex",
    goalSlug: "sleep",
    ingredientsAndDoses: [
      "Magnesium glycinate 150 mg",
      "L-theanine 200 mg",
      "Glycine 1 g",
    ],
    ingredientSlugs: [
      "magnesium-glycinate",
      "l-theanine",
      "glycine",
      "hypromellose-capsule",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "30–60 min before bed",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "glycine-sleep-powder",
    goalSlug: "sleep",
    ingredientsAndDoses: ["Glycine 3 g"],
    ingredientSlugs: ["glycine"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "30–60 min before bed",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "calm-night-gummies",
    goalSlug: "sleep",
    ingredientsAndDoses: ["L-theanine 100 mg", "Lemon balm 300 mg"],
    ingredientSlugs: [
      "l-theanine",
      "lemon-balm",
      "citrus-pectin-gummy-base",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free", "under-dosed-demo"],
    formatDetail: "Gummy · 2 a day",
    whenToTake: "30–60 min before bed",
    dietSummary: "Contains gelatin",
    doctorNotice: "—",
  },
  {
    handle: "tart-cherry-magnesium",
    goalSlug: "sleep",
    ingredientsAndDoses: [
      "Tart cherry extract 480 mg",
      "Magnesium citrate 100 mg",
    ],
    ingredientSlugs: ["tart-cherry", "magnesium-citrate"],
    safetyTags: ["blood-thinner-caution", "vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "1 hour before bed",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You take blood thinners",
  },

  // ================= STRESS =================
  {
    handle: "ashwagandha-root",
    goalSlug: "stress",
    ingredientsAndDoses: ["Ashwagandha root extract 600 mg"],
    ingredientSlugs: [
      "ashwagandha-root",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["pregnancy-caution", "thyroid-caution", "vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "With breakfast or dinner",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Pregnant or thyroid meds",
  },
  {
    handle: "saffron-mood",
    goalSlug: "stress",
    ingredientsAndDoses: ["Saffron stigma extract 30 mg"],
    ingredientSlugs: [
      "saffron-extract",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with food",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You take antidepressants",
  },
  {
    handle: "calm-adaptogen-blend",
    goalSlug: "stress",
    ingredientsAndDoses: [
      "Ashwagandha 300 mg",
      "Rhodiola rosea 200 mg",
      "L-theanine 100 mg",
    ],
    ingredientSlugs: [
      "ashwagandha-root",
      "rhodiola-rosea",
      "l-theanine",
      "hypromellose-capsule",
    ],
    safetyTags: [
      "pregnancy-caution",
      "thyroid-caution",
      "vegan",
      "gluten-free",
      "under-dosed-demo",
    ],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "With lunch",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Pregnant, thyroid or mood meds",
  },
  {
    handle: "rhodiola-balance",
    goalSlug: "stress",
    ingredientsAndDoses: ["Rhodiola rosea extract 400 mg"],
    ingredientSlugs: [
      "rhodiola-rosea",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["pregnancy-caution", "vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "30 min before breakfast",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Pregnant or antidepressants",
  },
  {
    handle: "magnesium-l-threonate",
    goalSlug: "stress",
    ingredientsAndDoses: ["Magnesium L-threonate 2,000 mg"],
    ingredientSlugs: [
      "magnesium-l-threonate",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 3 a day",
    whenToTake: "Midday & before bed",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You have kidney impairment",
  },

  // ================= FOCUS =================
  {
    handle: "focus-stack",
    goalSlug: "focus",
    ingredientsAndDoses: ["Natural caffeine 100 mg", "L-theanine 200 mg"],
    ingredientSlugs: ["caffeine", "l-theanine", "hypromellose-capsule"],
    safetyTags: ["caffeine", "vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Morning, before focus work",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Caffeine sensitive or pregnant",
  },
  {
    handle: "bacopa-memory",
    goalSlug: "focus",
    ingredientsAndDoses: ["Bacopa monnieri extract 300 mg"],
    ingredientSlugs: [
      "bacopa-monnieri",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with food",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "lions-mane",
    goalSlug: "focus",
    ingredientsAndDoses: ["Lion’s mane fruiting body 1,000 mg"],
    ingredientSlugs: [
      "lions-mane",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "Morning with water",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "omega-3-brain",
    goalSlug: "focus",
    ingredientsAndDoses: ["Marine EPA 600 mg", "Marine DHA 400 mg"],
    ingredientSlugs: [
      "omega-3-epa",
      "omega-3-dha",
      "softgel-gelatin-shell",
    ],
    safetyTags: ["blood-thinner-caution", "fish-or-gelatin", "gluten-free"],
    formatDetail: "Softgel · 2 a day",
    whenToTake: "Daily with a meal",
    dietSummary: "Contains fish & gelatin",
    doctorNotice: "Blood thinners or fish allergy",
  },
  {
    handle: "citicoline-clarity",
    goalSlug: "focus",
    ingredientsAndDoses: ["Citicoline (CDP-choline) 250 mg"],
    ingredientSlugs: [
      "citicoline",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free", "under-dosed-demo"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Morning with water",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },

  // ================= ENERGY =================
  {
    handle: "gentle-iron",
    goalSlug: "energy",
    ingredientsAndDoses: ["Iron bisglycinate 18 mg", "Vitamin C 60 mg"],
    ingredientSlugs: [
      "iron-bisglycinate",
      "vitamin-c",
      "hypromellose-capsule",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Morning away from coffee",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You take thyroid meds",
  },
  {
    handle: "b-complex-active",
    goalSlug: "energy",
    ingredientsAndDoses: [
      "Vitamin B12 500 mcg",
      "Folate 400 mcg DFE",
      "Vitamin B6 10 mg",
    ],
    ingredientSlugs: [
      "vitamin-b12",
      "folate",
      "vitamin-b6",
      "hypromellose-capsule",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "With breakfast",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "clean-energy-gummies",
    goalSlug: "energy",
    ingredientsAndDoses: ["Natural caffeine 50 mg", "L-theanine 100 mg"],
    ingredientSlugs: ["caffeine", "l-theanine", "citrus-pectin-gummy-base"],
    safetyTags: ["caffeine", "fish-or-gelatin", "gluten-free"],
    formatDetail: "Gummy · 2 a day",
    whenToTake: "Morning or early afternoon",
    dietSummary: "Contains gelatin",
    doctorNotice: "Caffeine sensitive or pregnant",
  },
  {
    handle: "vitamin-d3-k2",
    goalSlug: "energy",
    ingredientsAndDoses: ["Vitamin D3 25 mcg", "Vitamin K2 90 mcg"],
    ingredientSlugs: [
      "vitamin-d3",
      "vitamin-k2",
      "mct-carrier-oil",
      "softgel-gelatin-shell",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Softgel · 1 a day",
    whenToTake: "With main meal",
    dietSummary: "Contains gelatin",
    doctorNotice: "You take blood thinners",
  },
  {
    handle: "coq10-ubiquinol",
    goalSlug: "energy",
    ingredientsAndDoses: ["Ubiquinol (CoQ10) 100 mg"],
    ingredientSlugs: [
      "coq10-ubiquinol",
      "mct-carrier-oil",
      "softgel-gelatin-shell",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Softgel · 1 a day",
    whenToTake: "With a fat-containing meal",
    dietSummary: "Contains gelatin",
    doctorNotice: "Blood pressure medication",
  },

  // ================= GUT =================
  {
    handle: "psyllium-fibre",
    goalSlug: "gut",
    ingredientsAndDoses: ["Psyllium husk fibre 5 g"],
    ingredientSlugs: ["psyllium-husk"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "With 250 ml water daily",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "daily-probiotic-10",
    goalSlug: "gut",
    ingredientsAndDoses: ["Probiotic 4-strain blend 10B CFU"],
    ingredientSlugs: [
      "probiotic-4-strain",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with breakfast",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "ginger-peppermint-gummies",
    goalSlug: "gut",
    ingredientsAndDoses: ["Ginger root 250 mg", "Peppermint oil 50 mg"],
    ingredientSlugs: [
      "ginger-extract",
      "peppermint-oil",
      "citrus-pectin-gummy-base",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Gummy · 2 a day",
    whenToTake: "After meals or travel",
    dietSummary: "Contains gelatin",
    doctorNotice: "—",
  },
  {
    handle: "digestive-enzymes",
    goalSlug: "gut",
    ingredientsAndDoses: ["Broad digestive enzyme blend 250 mg"],
    ingredientSlugs: [
      "digestive-enzyme-blend",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "With first bite of main meal",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "l-glutamine-powder",
    goalSlug: "gut",
    ingredientsAndDoses: ["L-glutamine 5 g"],
    ingredientSlugs: ["l-glutamine"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "Morning on empty stomach",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },

  // ================= IMMUNITY =================
  {
    handle: "vitamin-c-500",
    goalSlug: "immunity",
    ingredientsAndDoses: ["Vitamin C 500 mg"],
    ingredientSlugs: [
      "vitamin-c",
      "hypromellose-capsule",
      "rice-hull-concentrate",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with water",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "vitamin-d3-2000",
    goalSlug: "immunity",
    ingredientsAndDoses: ["Vitamin D3 50 mcg (2,000 IU)"],
    ingredientSlugs: [
      "vitamin-d3",
      "mct-carrier-oil",
      "softgel-gelatin-shell",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Softgel · 1 a day",
    whenToTake: "Daily with a meal",
    dietSummary: "Contains gelatin",
    doctorNotice: "—",
  },
  {
    handle: "zinc-c-lozenges",
    goalSlug: "immunity",
    ingredientsAndDoses: ["Zinc acetate 13 mg", "Vitamin C 100 mg"],
    ingredientSlugs: ["zinc-acetate", "vitamin-c"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Lozenge · 1 as needed",
    whenToTake: "Dissolve slowly after food",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "elderberry-gummies",
    goalSlug: "immunity",
    ingredientsAndDoses: ["Elderberry extract 150 mg", "Vitamin C 50 mg"],
    ingredientSlugs: [
      "elderberry-extract",
      "vitamin-c",
      "citrus-pectin-gummy-base",
    ],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Gummy · 2 a day",
    whenToTake: "Daily with a meal",
    dietSummary: "Contains gelatin",
    doctorNotice: "—",
  },
  {
    handle: "quercetin-bromelain",
    goalSlug: "immunity",
    ingredientsAndDoses: ["Quercetin 500 mg", "Bromelain 100 mg"],
    ingredientSlugs: ["quercetin", "bromelain", "hypromellose-capsule"],
    safetyTags: ["blood-thinner-caution", "vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with water",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You take blood thinners",
  },

  // ================= HAIR AND SKIN =================
  {
    handle: "marine-collagen",
    goalSlug: "hair-and-skin",
    ingredientsAndDoses: ["Hydrolysed marine collagen 10 g", "Vitamin C 80 mg"],
    ingredientSlugs: ["marine-collagen", "vitamin-c"],
    safetyTags: ["fish-or-gelatin", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "Once daily in water or coffee",
    dietSummary: "Contains fish peptides",
    doctorNotice: "You have a fish allergy",
  },
  {
    handle: "niacinamide-5-serum",
    goalSlug: "hair-and-skin",
    ingredientsAndDoses: ["Niacinamide 5%", "Zinc PCA 1%"],
    ingredientSlugs: ["niacinamide-topical", "zinc-pca-topical"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Topical · 30 ml",
    whenToTake: "Morning & evening before cream",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
  {
    handle: "hair-density-complex",
    goalSlug: "hair-and-skin",
    ingredientsAndDoses: [
      "Biotin 2,500 mcg",
      "Zinc bisglycinate 10 mg",
      "Saw palmetto 320 mg",
    ],
    ingredientSlugs: [
      "biotin",
      "zinc-bisglycinate",
      "saw-palmetto",
      "hypromellose-capsule",
    ],
    safetyTags: ["pregnancy-caution", "vegan", "gluten-free"],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "Daily with food",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Pregnant or upcoming blood tests",
  },
  {
    handle: "caffeine-scalp-serum",
    goalSlug: "hair-and-skin",
    ingredientsAndDoses: ["Caffeine 1%", "Niacinamide 2%"],
    ingredientSlugs: ["caffeine", "niacinamide-topical"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Topical · 50 ml",
    whenToTake: "Massage 1 dropper each evening",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Caffeine sensitive or pregnant",
  },
  {
    handle: "hyaluronic-skin-capsules",
    goalSlug: "hair-and-skin",
    ingredientsAndDoses: ["Hyaluronic acid 120 mg", "Phytoceramides 30 mg"],
    ingredientSlugs: [
      "hyaluronic-acid",
      "phytoceramides",
      "hypromellose-capsule",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 1 a day",
    whenToTake: "Daily with water",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },

  // ================= HEALTHY AGEING =================
  {
    handle: "creatine-monohydrate",
    goalSlug: "healthy-ageing",
    ingredientsAndDoses: ["Creatine monohydrate 5 g"],
    ingredientSlugs: ["creatine-monohydrate"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "Any time of day",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You have kidney impairment",
  },
  {
    handle: "protein-leucine-shake",
    goalSlug: "healthy-ageing",
    ingredientsAndDoses: ["Whey protein isolate 25 g", "L-leucine 2.5 g"],
    ingredientSlugs: ["whey-protein-isolate", "l-leucine"],
    safetyTags: ["dairy", "gluten-free"],
    formatDetail: "Powder · 20 servings",
    whenToTake: "After exercise or breakfast",
    dietSummary: "Contains dairy · Gluten-free",
    doctorNotice: "You have a dairy allergy",
  },
  {
    handle: "algae-omega-3-vegan",
    goalSlug: "healthy-ageing",
    ingredientsAndDoses: ["Algae omega-3 (EPA + DHA) 800 mg"],
    ingredientSlugs: ["algae-omega-3", "vegan-tapioca-softgel"],
    safetyTags: ["blood-thinner-caution", "vegan", "gluten-free"],
    formatDetail: "Softgel · 2 a day",
    whenToTake: "Daily with food",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "You take blood thinners",
  },
  {
    handle: "bone-support",
    goalSlug: "healthy-ageing",
    ingredientsAndDoses: [
      "Calcium citrate 200 mg",
      "Magnesium 150 mg",
      "Vitamin D3 25 mcg",
      "Vitamin K2 90 mcg",
    ],
    ingredientSlugs: [
      "calcium-citrate",
      "magnesium-glycinate",
      "vitamin-d3",
      "vitamin-k2",
      "hypromellose-capsule",
    ],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Capsule · 2 a day",
    whenToTake: "Daily with dinner",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "Blood thinners or thyroid meds",
  },
  {
    handle: "taurine-glycine-powder",
    goalSlug: "healthy-ageing",
    ingredientsAndDoses: ["Taurine 2 g", "Glycine 3 g"],
    ingredientSlugs: ["taurine", "glycine"],
    safetyTags: ["vegan", "gluten-free"],
    formatDetail: "Powder · 1 scoop",
    whenToTake: "In water in the evening",
    dietSummary: "Vegan · Gluten-free",
    doctorNotice: "—",
  },
]

const CLINICAL_ORDER_MAP = new Map<string, number>(
  CATALOG_CLINICAL_ROWS.map((row, index) => [row.handle, index])
)

export const CATALOG_CLINICAL_BY_HANDLE = new Map<string, CatalogClinicalMeta>(
  CATALOG_CLINICAL_ROWS.map((row) => [row.handle, row])
)

type BackendGoalProductRow = {
  id: string
  handle: string
  title: string
  evidence_grade?: string
}

/**
 * Resolves the side-by-side comparison dataset for a given goal slug (defaulting to Sleep)
 * and enriches each product with live backend ordering/titles plus formula and clinical columns.
 */
export async function fetchCompareDataset(
  goalSlug?: string | null
): Promise<CompareGoalDataset> {
  const goal = resolveHealthGoal(goalSlug || "sleep")
  const catalog = await fetchShopCatalog()
  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  const backendRankByHandle = new Map<string, number>()

  if (publishableKey) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 2000)
      const res = await fetch(
        `${backendUrl}/store/goals/${encodeURIComponent(goal.slug)}`,
        {
          headers: { "x-publishable-api-key": publishableKey },
          cache: "no-store",
          signal: controller.signal,
        }
      )
      clearTimeout(timeout)
      if (res.ok) {
        const json = (await res.json()) as {
          products?: BackendGoalProductRow[]
        }
        ;(json.products ?? []).forEach((item, index) => {
          if (item.handle) {
            backendRankByHandle.set(item.handle, index)
          }
        })
      }
    } catch {
      // Fallback to local clinical order when backend is unavailable
    }
  }

  return buildCompareDatasetFromCatalog(goal.slug, catalog, backendRankByHandle)
}

/**
 * Builds comparison product entries for all 8 goals from a fetched or fallback shop catalog.
 */
export function buildAllCompareGoalDatasets(
  catalog: ShopProductItem[]
): Record<string, CompareGoalDataset> {
  const map: Record<string, CompareGoalDataset> = {}
  for (const goal of HEALTH_GOALS) {
    map[goal.slug] = buildCompareDatasetFromCatalog(goal.slug, catalog)
  }
  return map
}

/**
 * Filters and enriches products for a single goal using clinical dosing, format, diet,
 * timing, and medical-caution metadata.
 */
export function buildCompareDatasetFromCatalog(
  goalSlug: string,
  catalog: ShopProductItem[],
  backendRankByHandle?: Map<string, number>
): CompareGoalDataset {
  const goal = resolveHealthGoal(goalSlug)
  const matching = catalog
    .filter((item) => item.goalSlug === goal.slug)
    .map((item): CompareProductEntry => {
      const meta = CATALOG_CLINICAL_BY_HANDLE.get(item.handle)
      const fallbackDiet =
        item.dietTags.length > 0
          ? item.dietTags
              .map((t) => (t === "vegan" ? "Vegan" : "Gluten-free"))
              .join(" · ")
          : "Gluten-free"

      return {
        ...item,
        handle: item.handle,
        goalSlug: item.goalSlug,
        ingredientsAndDoses: meta?.ingredientsAndDoses ?? [item.doseSummary],
        ingredientSlugs: meta?.ingredientSlugs ?? [],
        safetyTags: meta?.safetyTags ?? item.dietTags,
        formatDetail: meta?.formatDetail ?? `${item.formatLabel} · 1 a day`,
        whenToTake: meta?.whenToTake ?? "Daily with water",
        dietSummary: meta?.dietSummary ?? fallbackDiet,
        doctorNotice: meta?.doctorNotice ?? "—",
      }
    })
    .sort((a, b) => {
      const clinicalA = CLINICAL_ORDER_MAP.get(a.handle)
      const clinicalB = CLINICAL_ORDER_MAP.get(b.handle)
      if (clinicalA !== undefined && clinicalB !== undefined) {
        return clinicalA - clinicalB
      }
      const rankA = backendRankByHandle?.get(a.handle) ?? a.bestSellerRank
      const rankB = backendRankByHandle?.get(b.handle) ?? b.bestSellerRank
      return rankA - rankB
    })

  return { goal, products: matching }
}
