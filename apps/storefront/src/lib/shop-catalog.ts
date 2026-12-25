import { HEALTH_GOALS, resolveHealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"

export type ShopGrade = "A" | "B" | "C"
export type ShopFormatCategory =
  | "capsule"
  | "softgel"
  | "gummy"
  | "powder"
  | "topical"
  | "lozenge"
export type ShopDietTag = "vegan" | "gluten-free"
export type ShopPriceBand = "under-20" | "20-30" | "30-40" | "40-plus"
export type ShopSortOption =
  | "evidence"
  | "best-sellers"
  | "price-asc"
  | "price-desc"
  | "alpha"

export type ShopProductItem = {
  id: string
  variantId?: string
  handle: string
  title: string
  goalSlug: string
  goalLabel: string
  goalColorHex: string
  grade: ShopGrade
  formatCategory: ShopFormatCategory
  formatLabel: string
  servings: number
  dietTags: ShopDietTag[]
  doseSummary: string
  oneTimeUsd: number
  subscribedUsd: number
  dailyCostUsd: number
  thumbnail: string
  inStock: boolean
  bestSellerRank: number
}

export type ShopFiltersState = {
  goals: string[]
  grades: ShopGrade[]
  formats: ShopFormatCategory[]
  diets: ShopDietTag[]
  prices: ShopPriceBand[]
  inStockOnly: boolean
}

export const EMPTY_SHOP_FILTERS: ShopFiltersState = {
  goals: [],
  grades: [],
  formats: [],
  diets: [],
  prices: [],
  inStockOnly: false,
}

export const GRADE_OPTIONS: ShopGrade[] = ["A", "B", "C"]

export const FORMAT_OPTIONS: Array<{
  value: ShopFormatCategory
  label: string
}> = [
  { value: "capsule", label: "Capsule" },
  { value: "softgel", label: "Softgel" },
  { value: "gummy", label: "Gummy" },
  { value: "powder", label: "Powder" },
  { value: "topical", label: "Topical" },
  { value: "lozenge", label: "Lozenge" },
]

export const DIET_OPTIONS: Array<{ value: ShopDietTag; label: string }> = [
  { value: "vegan", label: "Vegan" },
  { value: "gluten-free", label: "Gluten-free" },
]

export const PRICE_BAND_OPTIONS: Array<{
  value: ShopPriceBand
  label: string
}> = [
  { value: "under-20", label: "Under $20" },
  { value: "20-30", label: "$20–$30" },
  { value: "30-40", label: "$30–$40" },
  { value: "40-plus", label: "$40+" },
]

export const SORT_OPTIONS: Array<{
  value: ShopSortOption
  desktopLabel: string
  mobileLabel: string
}> = [
  {
    value: "evidence",
    desktopLabel: "Sort by: Evidence strength",
    mobileLabel: "Sort: Evidence",
  },
  {
    value: "best-sellers",
    desktopLabel: "Sort by: Best sellers",
    mobileLabel: "Sort: Best sellers",
  },
  {
    value: "price-asc",
    desktopLabel: "Sort by: Price low to high",
    mobileLabel: "Sort: Price low",
  },
  {
    value: "price-desc",
    desktopLabel: "Sort by: Price high to low",
    mobileLabel: "Sort: Price high",
  },
  {
    value: "alpha",
    desktopLabel: "Sort by: A to Z",
    mobileLabel: "Sort: A–Z",
  },
]

const GRADE_WEIGHT: Record<ShopGrade, number> = { A: 0, B: 1, C: 2 }

const FALLBACK_THUMBNAIL_BY_HANDLE: Record<string, string> = {
  "ashwagandha-root": "/images/products/ashwagandha-root.webp",
  "daily-probiotic-10": "/images/products/daily-probiotic-10.webp",
  "glycine-sleep-powder": "/images/products/glycine-sleep-powder.webp",
  "magnesium-glycinate": "/images/products/magnesium-glycinate-1.webp",
  "saffron-mood": "/images/products/saffron-mood.webp",
  "vitamin-c-500": "/images/products/vitamin-c-500.webp",
  "vitamin-d3-2000": "/images/products/vitamin-d3-2000.webp",
}

const FALLBACK_BEST_SELLER_HANDLES = new Map<string, number>([
  ["focus-stack", 1],
  ["psyllium-fibre", 2],
  ["magnesium-glycinate", 3],
  ["glycine-sleep-powder", 4],
  ["ashwagandha-root", 5],
  ["saffron-mood", 6],
  ["daily-probiotic-10", 7],
  ["vitamin-c-500", 8],
  ["vitamin-d3-2000", 9],
  ["creatine-monohydrate", 10],
  ["gentle-iron", 11],
])

type RawCatalogTuple = [
  handle: string,
  title: string,
  goal: string,
  format: ShopFormatCategory,
  servings: number,
  grade: ShopGrade,
  usd: number,
  vegan: boolean,
  gf: boolean,
  doseSummary: string,
]

const FALLBACK_CATALOG_TUPLES: RawCatalogTuple[] = [
  ["focus-stack", "Focus Stack", "focus", "capsule", 30, "A", 26, true, true, "Caffeine 100 mg +2 more"],
  ["psyllium-fibre", "Psyllium Fibre", "gut", "powder", 30, "A", 18, true, true, "Psyllium 5 g"],
  ["gentle-iron", "Gentle Iron", "energy", "capsule", 30, "A", 20, true, true, "Iron 18 mg +2 more"],
  ["creatine-monohydrate", "Creatine Monohydrate", "healthy-ageing", "powder", 30, "A", 26, true, true, "Creatine 5 g"],
  ["protein-leucine-shake", "Protein + Leucine Shake", "healthy-ageing", "powder", 20, "A", 45, false, true, "Whey Protein 25 g +1 more"],
  ["magnesium-glycinate", "Magnesium Glycinate", "sleep", "capsule", 30, "B", 28, true, true, "Magnesium 200 mg +2 more"],
  ["glycine-sleep-powder", "Glycine Sleep Powder", "sleep", "powder", 30, "B", 24, true, true, "Glycine 3 g"],
  ["ashwagandha-root", "Ashwagandha Root", "stress", "capsule", 30, "B", 28, true, true, "Ashwagandha 600 mg +2 more"],
  ["saffron-mood", "Saffron Mood", "stress", "capsule", 30, "B", 34, true, true, "Saffron 30 mg +2 more"],
  ["daily-probiotic-10", "Daily Probiotic 10", "gut", "capsule", 30, "B", 34, true, true, "Probiotic 10 billion CFU +2 more"],
  ["vitamin-c-500", "Vitamin C 500", "immunity", "capsule", 30, "B", 16, true, true, "Vitamin C 500 mg +2 more"],
  ["vitamin-d3-2000", "Vitamin D3 2000", "immunity", "softgel", 30, "B", 16, false, true, "Vitamin D3 50 mcg +2 more"],
  ["deep-rest-complex", "Deep Rest Complex", "sleep", "capsule", 30, "B", 36, true, true, "Magnesium 150 mg +3 more"],
  ["b-complex-active", "B-Complex Active", "energy", "capsule", 30, "B", 22, true, true, "Vitamin B12 500 mcg +3 more"],
  ["clean-energy-gummies", "Clean Energy Gummies", "energy", "gummy", 30, "B", 24, false, true, "Caffeine 50 mg +2 more"],
  ["vitamin-d3-k2", "Vitamin D3 + K2", "energy", "softgel", 30, "B", 18, false, true, "Vitamin D3 25 mcg +3 more"],
  ["bacopa-memory", "Bacopa Memory", "focus", "capsule", 30, "B", 28, true, true, "Bacopa 300 mg +2 more"],
  ["calm-adaptogen-blend", "Calm Adaptogen Blend", "stress", "capsule", 30, "B", 32, true, true, "Ashwagandha 300 mg +3 more"],
  ["ginger-peppermint-gummies", "Ginger + Peppermint Gummies", "gut", "gummy", 30, "B", 22, false, true, "Ginger 250 mg +2 more"],
  ["zinc-c-lozenges", "Zinc + C Lozenges", "immunity", "lozenge", 60, "B", 18, true, true, "Zinc 13 mg +1 more"],
  ["marine-collagen", "Marine Collagen", "hair-and-skin", "powder", 30, "B", 42, false, true, "Marine Collagen 10 g +1 more"],
  ["niacinamide-5-serum", "Niacinamide 5% Serum", "hair-and-skin", "topical", 30, "B", 26, true, true, "Niacinamide 5 % +1 more"],
  ["algae-omega-3-vegan", "Algae Omega-3 (vegan)", "healthy-ageing", "softgel", 30, "B", 36, true, true, "Algae Omega-3 800 mg +1 more"],
  ["bone-support", "Bone Support", "healthy-ageing", "capsule", 30, "B", 28, true, true, "Calcium 200 mg +4 more"],
  ["calm-night-gummies", "Calm Night Gummies", "sleep", "gummy", 30, "C", 26, false, true, "L-Theanine 100 mg +2 more"],
  ["tart-cherry-magnesium", "Tart Cherry + Magnesium", "sleep", "powder", 30, "C", 32, true, true, "Tart Cherry 480 mg +1 more"],
  ["coq10-ubiquinol", "CoQ10 Ubiquinol", "energy", "softgel", 30, "C", 38, false, true, "CoQ10 100 mg +2 more"],
  ["lions-mane", "Lion's Mane", "focus", "capsule", 30, "C", 34, true, true, "Lion's Mane 1000 mg +2 more"],
  ["omega-3-brain", "Omega-3 Brain", "focus", "softgel", 30, "C", 32, false, true, "Omega-3 EPA 600 mg +2 more"],
  ["citicoline-clarity", "Citicoline Clarity", "focus", "capsule", 30, "C", 30, true, true, "Citicoline 250 mg +2 more"],
  ["rhodiola-balance", "Rhodiola Balance", "stress", "capsule", 30, "C", 26, true, true, "Rhodiola 400 mg +2 more"],
  ["magnesium-l-threonate", "Magnesium L-Threonate", "stress", "capsule", 30, "C", 40, true, true, "Magnesium L-Threonate 2000 mg +2 more"],
  ["digestive-enzymes", "Digestive Enzymes", "gut", "capsule", 30, "C", 26, true, true, "Digestive Enzymes 250 mg +2 more"],
  ["l-glutamine-powder", "L-Glutamine Powder", "gut", "powder", 30, "C", 28, true, true, "L-Glutamine 5 g"],
  ["elderberry-gummies", "Elderberry Gummies", "immunity", "gummy", 30, "C", 22, false, true, "Elderberry 150 mg +2 more"],
  ["quercetin-bromelain", "Quercetin + Bromelain", "immunity", "capsule", 30, "C", 28, true, true, "Quercetin 500 mg +2 more"],
  ["hair-density-complex", "Hair Density Complex", "hair-and-skin", "capsule", 30, "C", 36, true, true, "Biotin 2500 mcg +3 more"],
  ["caffeine-scalp-serum", "Caffeine Scalp Serum", "hair-and-skin", "topical", 30, "C", 30, true, true, "Caffeine 1 % +1 more"],
  ["hyaluronic-skin-capsules", "Hyaluronic Skin Capsules", "hair-and-skin", "capsule", 30, "C", 32, true, true, "Hyaluronic Acid 120 mg +2 more"],
  ["taurine-glycine-powder", "Taurine + Glycine Powder", "healthy-ageing", "powder", 30, "C", 30, true, true, "Taurine 2 g +1 more"],
]

/**
 * Resolves a static local packshot image when the backend/MinIO thumbnail is unavailable offline.
 */
function resolveFallbackThumbnail(handle: string): string {
  return (
    FALLBACK_THUMBNAIL_BY_HANDLE[handle] ??
    "/images/products/magnesium-glycinate-1.webp"
  )
}

/**
 * Formats a product format category into the capitalized Shop All display label.
 */
export function formatCategoryLabel(category: string): string {
  const clean = category.trim().toLowerCase()
  const match = FORMAT_OPTIONS.find((item) => item.value === clean)
  return match ? match.label : "Capsule"
}

/**
 * Builds the 40-product offline fallback snapshot matching Medusa seed fixtures and Figma pricing.
 */
export function buildFallbackShopCatalog(): ShopProductItem[] {
  return FALLBACK_CATALOG_TUPLES.map(
    (
      [
        handle,
        title,
        goal,
        format,
        servings,
        grade,
        usd,
        vegan,
        gf,
        doseSummary,
      ],
      idx
    ) => {
      const resolvedGoal = resolveHealthGoal(goal)
      const dietTags: ShopDietTag[] = []
      if (vegan) {
        dietTags.push("vegan")
      }
      if (gf) {
        dietTags.push("gluten-free")
      }

      const subscribedUsd = Number((usd * 0.85).toFixed(2))
      const dailyCostUsd = Number((usd / Math.max(1, servings)).toFixed(2))

      return {
        id: `prod_seed_${handle}`,
        handle,
        title,
        goalSlug: resolvedGoal.slug,
        goalLabel: resolvedGoal.label.toUpperCase(),
        goalColorHex: resolvedGoal.colorHex,
        grade,
        formatCategory: format,
        formatLabel: formatCategoryLabel(format),
        servings,
        dietTags,
        doseSummary,
        oneTimeUsd: usd,
        subscribedUsd,
        dailyCostUsd,
        thumbnail: resolveFallbackThumbnail(handle),
        inStock: true,
        bestSellerRank: FALLBACK_BEST_SELLER_HANDLES.get(handle) ?? 100 + idx,
      }
    }
  )
}

/**
 * Evaluates whether a USD one-time price satisfies any selected price range filter.
 */
function matchesPriceBands(usd: number, bands: ShopPriceBand[]): boolean {
  if (bands.length === 0) {
    return true
  }
  return bands.some((band) => {
    if (band === "under-20") {
      return usd < 20
    }
    if (band === "20-30") {
      return usd >= 20 && usd <= 30
    }
    if (band === "30-40") {
      return usd > 30 && usd <= 40
    }
    return usd > 40
  })
}

/**
 * Filters and sorts the Shop All product list according to selected sidebar/sheet facets and sort order.
 */
export function filterAndSortShopProducts(
  products: ShopProductItem[],
  filters: ShopFiltersState,
  sort: ShopSortOption
): ShopProductItem[] {
  const goalSet = new Set(filters.goals)
  const gradeSet = new Set(filters.grades)
  const formatSet = new Set(filters.formats)

  const filtered = products.filter((item) => {
    if (goalSet.size > 0 && !goalSet.has(item.goalSlug)) {
      return false
    }
    if (gradeSet.size > 0 && !gradeSet.has(item.grade)) {
      return false
    }
    if (formatSet.size > 0 && !formatSet.has(item.formatCategory)) {
      return false
    }
    if (
      filters.diets.length > 0 &&
      !filters.diets.every((diet) => item.dietTags.includes(diet))
    ) {
      return false
    }
    if (!matchesPriceBands(item.oneTimeUsd, filters.prices)) {
      return false
    }
    if (filters.inStockOnly && !item.inStock) {
      return false
    }
    return true
  })

  return filtered.slice().sort((a, b) => {
    if (sort === "best-sellers") {
      return (
        a.bestSellerRank - b.bestSellerRank ||
        GRADE_WEIGHT[a.grade] - GRADE_WEIGHT[b.grade] ||
        a.title.localeCompare(b.title)
      )
    }
    if (sort === "price-asc") {
      return a.oneTimeUsd - b.oneTimeUsd || a.title.localeCompare(b.title)
    }
    if (sort === "price-desc") {
      return b.oneTimeUsd - a.oneTimeUsd || a.title.localeCompare(b.title)
    }
    if (sort === "alpha") {
      return a.title.localeCompare(b.title)
    }
    return (
      GRADE_WEIGHT[a.grade] - GRADE_WEIGHT[b.grade] ||
      a.bestSellerRank - b.bestSellerRank ||
      a.title.localeCompare(b.title)
    )
  })
}

/**
 * Counts how many individual filter selections are active (used in Mobile/Tablet `Filter (N)` button).
 */
export function countActiveShopFilters(filters: ShopFiltersState): number {
  return (
    filters.goals.length +
    filters.grades.length +
    filters.formats.length +
    filters.diets.length +
    filters.prices.length +
    (filters.inStockOnly ? 1 : 0)
  )
}

/**
 * Parses URL search parameters into validated Shop All filters and sort state.
 */
export function parseShopSearchParams(searchParams: {
  get: (key: string) => string | null
}): { filters: ShopFiltersState; sort: ShopSortOption } {
  const splitList = (key: string) =>
    (searchParams.get(key) ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)

  const validGoals = new Set(HEALTH_GOALS.map((g) => g.slug))
  const validFormats = new Set<string>(FORMAT_OPTIONS.map((f) => f.value))
  const validDiets = new Set<string>(DIET_OPTIONS.map((d) => d.value))
  const validPrices = new Set<string>(PRICE_BAND_OPTIONS.map((p) => p.value))

  const goals = splitList("goal").filter((g) => validGoals.has(g))
  const grades = (searchParams.get("grade") ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((g): g is ShopGrade => g === "A" || g === "B" || g === "C")
  const formats = splitList("format").filter((f): f is ShopFormatCategory =>
    validFormats.has(f)
  )
  const diets = splitList("diet").filter((d): d is ShopDietTag =>
    validDiets.has(d)
  )
  const prices = splitList("price").filter((p): p is ShopPriceBand =>
    validPrices.has(p)
  )
  const inStockOnly =
    searchParams.get("in_stock") === "1" ||
    searchParams.get("in_stock") === "true"

  const rawSort = (searchParams.get("sort") ?? "").trim().toLowerCase()
  const sort: ShopSortOption =
    rawSort === "best-sellers" ||
    rawSort === "price-asc" ||
    rawSort === "price-desc" ||
    rawSort === "alpha"
      ? rawSort
      : "evidence"

  return {
    filters: {
      goals,
      grades,
      formats,
      diets,
      prices,
      inStockOnly,
    },
    sort,
  }
}

/**
 * Serializes current Shop All filters and sort order into URL query string parameters.
 */
export function serializeShopSearchParams(
  filters: ShopFiltersState,
  sort: ShopSortOption
): string {
  const params = new URLSearchParams()
  if (filters.goals.length > 0) {
    params.set("goal", filters.goals.join(","))
  }
  if (filters.grades.length > 0) {
    params.set("grade", filters.grades.join(","))
  }
  if (filters.formats.length > 0) {
    params.set("format", filters.formats.join(","))
  }
  if (filters.diets.length > 0) {
    params.set("diet", filters.diets.join(","))
  }
  if (filters.prices.length > 0) {
    params.set("price", filters.prices.join(","))
  }
  if (filters.inStockOnly) {
    params.set("in_stock", "1")
  }
  if (sort !== "evidence") {
    params.set("sort", sort)
  }
  return params.toString()
}

type MeiliCatalogProductHit = {
  id: string
  handle: string
  title: string
  thumbnail?: string | null
  goal_slugs?: string[]
  goals?: string[]
  evidence_grade?: string | null
  format_category?: string | null
  format?: string | null
  servings?: number | null
  diet_tags?: string[]
  lead_dose_summary?: string | null
  doses_summary?: string | null
  min_price_usd?: number | null
  subscription_price_usd?: number | null
  default_variant_id?: string | null
  in_stock?: boolean
}

type StoreProductImageRow = {
  id?: string
  handle?: string
  thumbnail?: string | null
  images?: Array<{ url?: string | null }> | null
  variants?: Array<{ id?: string | null }> | null
}

/**
 * Checks whether a thumbnail URL is a live absolute HTTP(S) URL (e.g. Cloudflare R2).
 */
function isHttpImageUrl(value: string | null | undefined): value is string {
  return Boolean(value && /^https?:\/\//i.test(value.trim()))
}

/**
 * Fetches live product thumbnail URLs directly from Medusa `/store/products` so
 * product cards always display real R2 images even if Meilisearch is unavailable or stale.
 */
async function fetchLiveStoreProductThumbnails(
  backendUrl: string,
  publishableKey: string
): Promise<Map<string, { id?: string; variantId?: string; thumbnail: string }>> {
  const byHandle = new Map<
    string,
    { id?: string; variantId?: string; thumbnail: string }
  >()
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(
      `${backendUrl}/store/products?limit=60&fields=id,handle,thumbnail,images.url,*variants.id`,
      {
        headers: { "x-publishable-api-key": publishableKey },
        next: { revalidate: 300 },
        signal: controller.signal,
      }
    )
    clearTimeout(timeout)
    if (!res.ok) {
      return byHandle
    }

    const payload = (await res.json()) as {
      products?: StoreProductImageRow[]
    }
    const products = Array.isArray(payload.products) ? payload.products : []
    for (const product of products) {
      const handle = product.handle?.trim()
      if (!handle) {
        continue
      }
      const firstImage = product.images?.find((img) =>
        isHttpImageUrl(img?.url)
      )?.url
      const liveThumb = isHttpImageUrl(product.thumbnail)
        ? product.thumbnail.trim()
        : firstImage?.trim() ?? ""
      const firstVariantId =
        product.variants?.find((variant) => Boolean(variant?.id))?.id ??
        undefined
      if (liveThumb || firstVariantId) {
        byHandle.set(handle, {
          id: product.id,
          variantId: firstVariantId ?? undefined,
          thumbnail: liveThumb,
        })
      }
    }
  } catch {
    // Keep empty map when backend is unreachable during offline build/dev
  }
  return byHandle
}

/**
 * Merges live Medusa `/store/products` thumbnails and variant IDs onto catalog entries so
 * real R2 images and real Medusa cart creation still work if Meilisearch is unconfigured or stale.
 */
function mergeThumbnailsOntoCatalog(
  items: ShopProductItem[],
  liveThumbnails: Map<
    string,
    { id?: string; variantId?: string; thumbnail: string }
  >
): ShopProductItem[] {
  if (liveThumbnails.size === 0) {
    return items
  }
  return items.map((item) => {
    const live = liveThumbnails.get(item.handle)
    if (!live) {
      return item
    }
    return {
      ...item,
      id: live.id || item.id,
      variantId: item.variantId || live.variantId,
      thumbnail: isHttpImageUrl(item.thumbnail)
        ? item.thumbnail
        : live.thumbnail || item.thumbnail,
    }
  })
}

/**
 * Fetches all published products from `/store/catalog/search`, falling back to live
 * Medusa `/store/products` thumbnails whenever Meilisearch is unavailable, empty, or stale.
 */
export async function fetchShopCatalog(): Promise<ShopProductItem[]> {
  const fallback = buildFallbackShopCatalog()
  const fallbackByHandle = new Map(fallback.map((item) => [item.handle, item]))
  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  if (!publishableKey) {
    return fallback
  }

  let hits: MeiliCatalogProductHit[] = []
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(
      `${backendUrl}/store/catalog/search?q=&limit=50`,
      {
        headers: { "x-publishable-api-key": publishableKey },
        next: { revalidate: 300 },
        signal: controller.signal,
      }
    )
    clearTimeout(timeout)

    if (res.ok) {
      const payload = (await res.json()) as {
        products?: MeiliCatalogProductHit[] | { hits?: MeiliCatalogProductHit[] }
      }
      hits = Array.isArray(payload.products)
        ? payload.products
        : Array.isArray(payload.products?.hits)
          ? payload.products.hits
          : []
    }
  } catch {
    hits = []
  }

  if (hits.length === 0) {
    const liveThumbnails = await fetchLiveStoreProductThumbnails(
      backendUrl,
      publishableKey
    )
    return mergeThumbnailsOntoCatalog(fallback, liveThumbnails)
  }

  const mapped = hits.map((hit, idx) => {
    const fb = fallbackByHandle.get(hit.handle)
    const primaryGoal = resolveHealthGoal(hit.goal_slugs?.[0] ?? fb?.goalSlug ?? "sleep")
    const grade: ShopGrade =
      hit.evidence_grade === "A" ||
      hit.evidence_grade === "B" ||
      hit.evidence_grade === "C"
        ? hit.evidence_grade
        : fb?.grade ?? "B"
    const oneTimeUsd =
      typeof hit.min_price_usd === "number" && hit.min_price_usd > 0
        ? hit.min_price_usd
        : fb?.oneTimeUsd ?? 28
    const subscribedUsd =
      typeof hit.subscription_price_usd === "number" &&
      hit.subscription_price_usd > 0
        ? hit.subscription_price_usd
        : Number((oneTimeUsd * 0.85).toFixed(2))
    const servings =
      typeof hit.servings === "number" && hit.servings > 0
        ? hit.servings
        : fb?.servings ?? 30
    const rawFmt = (
      hit.format_category ??
      fb?.formatCategory ??
      "capsule"
    ).toLowerCase()
    const formatCategory: ShopFormatCategory =
      rawFmt === "softgel" ||
      rawFmt === "gummy" ||
      rawFmt === "powder" ||
      rawFmt === "topical" ||
      rawFmt === "lozenge"
        ? rawFmt
        : "capsule"

    const dietTags = (hit.diet_tags ?? fb?.dietTags ?? []).filter(
      (tag): tag is ShopDietTag => tag === "vegan" || tag === "gluten-free"
    )

    return {
      id: hit.id || fb?.id || `prod_${hit.handle}`,
      variantId: hit.default_variant_id ?? fb?.variantId,
      handle: hit.handle,
      title: hit.title || fb?.title || hit.handle,
      goalSlug: primaryGoal.slug,
      goalLabel: primaryGoal.label.toUpperCase(),
      goalColorHex: primaryGoal.colorHex,
      grade,
      formatCategory,
      formatLabel: formatCategoryLabel(formatCategory),
      servings,
      dietTags,
      doseSummary:
        hit.lead_dose_summary ||
        hit.doses_summary ||
        fb?.doseSummary ||
        "Active dose listed on label",
      oneTimeUsd,
      subscribedUsd,
      dailyCostUsd: Number((oneTimeUsd / Math.max(1, servings)).toFixed(2)),
      thumbnail:
        hit.thumbnail || fb?.thumbnail || resolveFallbackThumbnail(hit.handle),
      inStock: hit.in_stock ?? fb?.inStock ?? true,
      bestSellerRank:
        FALLBACK_BEST_SELLER_HANDLES.get(hit.handle) ?? 100 + idx,
    }
  })

  if (mapped.some((item) => !isHttpImageUrl(item.thumbnail) || !item.variantId)) {
    const liveThumbnails = await fetchLiveStoreProductThumbnails(
      backendUrl,
      publishableKey
    )
    return mergeThumbnailsOntoCatalog(mapped, liveThumbnails)
  }

  return mapped
}
