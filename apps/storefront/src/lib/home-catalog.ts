import type { CartSuggestion } from "@/components/cart/cart-provider"
import { HEALTH_GOALS, resolveHealthGoal, type HealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"

export type HeroTaggedProduct = {
  pin: 1 | 2 | 3 | 4 | 5 | 6
  side: "left" | "right"
  handle: string
  goalSlug: string
  goalLabel: string
  title: string
  tagline: string
  doseSummary: string
  grade: "A" | "B" | "C"
  unitPriceUsd: number
  thumbnail: string | null
  variantId?: string
  pinDesktop: { leftCalc: string; topCalc: string }
  pinTablet: { leftCalc: string; topCalc: string }
  pinMobile: { leftCalc: string; topCalc: string }
  tagDesktopTopCalc: string
}

export type BestSellerProduct = {
  handle: string
  productId: string
  variantId?: string
  goalSlug: string
  goalLabel: string
  dotSrc: string
  grade: "A" | "B" | "C"
  title: string
  doseSummary: string
  oneTimeUsd: number
  subscribedUsd: number
  thumbnail: string
}

export type GradeSummaryItem = {
  grade: "A" | "B" | "C"
  tag: "STRONG" | "MODERATE" | "EARLY"
  count: number
  description: string
}

export type ComparisonRowItem = {
  label: string
  othersText: string
  othersMobileText: string
  haldenText: string
}

export type HomeReviewItem = {
  id: string
  quote: string
  authorDesktop: string
  authorMobile: string
  avatarSrc: string
}

export type HomeFaqItem = {
  id: string
  question: string
  answer: string
}

export type HomeCatalogSnapshot = {
  totalProducts: number
  heroProducts: HeroTaggedProduct[]
  bestSellers: BestSellerProduct[]
  goals: HealthGoal[]
  goalThumbnails: Record<string, string>
  gradeCounts: GradeSummaryItem[]
}

export const HERO_TAGGED_PRODUCTS: HeroTaggedProduct[] = [
  {
    pin: 1,
    side: "left",
    handle: "ashwagandha-root",
    goalSlug: "stress",
    goalLabel: "STRESS",
    title: "Ashwagandha Root",
    tagline: "For everyday stress",
    doseSummary: "Ashwagandha root extract 600 mg",
    grade: "B",
    unitPriceUsd: 28,
    thumbnail: "/images/products/ashwagandha-root.webp",
    pinDesktop: { leftCalc: "calc(50% - 150px)", topCalc: "calc(50% - 34.5px)" },
    pinTablet: { leftCalc: "calc(50% - 107.5px)", topCalc: "calc(50% - 39.5px)" },
    pinMobile: { leftCalc: "calc(50% - 65px)", topCalc: "calc(50% - 24px)" },
    tagDesktopTopCalc: "calc(50% - 163.5px)",
  },
  {
    pin: 2,
    side: "left",
    handle: "magnesium-glycinate",
    goalSlug: "sleep",
    goalLabel: "SLEEP",
    title: "Magnesium Glycinate",
    tagline: "For an easier wind-down",
    doseSummary: "Magnesium (as glycinate) 200 mg",
    grade: "B",
    unitPriceUsd: 28,
    thumbnail: "/images/products/magnesium-glycinate-1.webp",
    pinDesktop: { leftCalc: "calc(50% - 250px)", topCalc: "calc(50% + 140.5px)" },
    pinTablet: { leftCalc: "calc(50% - 181.5px)", topCalc: "calc(50% + 90.5px)" },
    pinMobile: { leftCalc: "calc(50% - 110px)", topCalc: "calc(50% + 55px)" },
    tagDesktopTopCalc: "calc(50% + 2.5px)",
  },
  {
    pin: 3,
    side: "left",
    handle: "clean-energy-gummies",
    goalSlug: "energy",
    goalLabel: "ENERGY",
    title: "Clean Energy Gummies",
    tagline: "For a gentle lift",
    doseSummary: "Caffeine + L-theanine 100 mg",
    grade: "B",
    unitPriceUsd: 24,
    thumbnail: null,
    pinDesktop: { leftCalc: "calc(50% - 50px)", topCalc: "calc(50% + 124.5px)" },
    pinTablet: { leftCalc: "calc(50% - 33.5px)", topCalc: "calc(50% + 78.5px)" },
    pinMobile: { leftCalc: "calc(50% - 20px)", topCalc: "calc(50% + 47px)" },
    tagDesktopTopCalc: "calc(50% + 168.5px)",
  },
  {
    pin: 4,
    side: "right",
    handle: "focus-stack",
    goalSlug: "focus",
    goalLabel: "FOCUS",
    title: "Focus Stack",
    tagline: "For calm, alert focus",
    doseSummary: "Citicoline + L-theanine 250 mg",
    grade: "A",
    unitPriceUsd: 26,
    thumbnail: null,
    pinDesktop: { leftCalc: "calc(50% + 67px)", topCalc: "calc(50% - 92.5px)" },
    pinTablet: { leftCalc: "calc(50% + 53.5px)", topCalc: "calc(50% - 82.5px)" },
    pinMobile: { leftCalc: "calc(50% + 33px)", topCalc: "calc(50% - 50px)" },
    tagDesktopTopCalc: "calc(50% - 163.5px)",
  },
  {
    pin: 5,
    side: "right",
    handle: "vitamin-c-500",
    goalSlug: "immunity",
    goalLabel: "IMMUNITY",
    title: "Vitamin C 500",
    tagline: "For daily immune support",
    doseSummary: "Vitamin C 500 mg",
    grade: "B",
    unitPriceUsd: 16,
    thumbnail: "/images/products/vitamin-c-500.webp",
    pinDesktop: { leftCalc: "calc(50% + 200px)", topCalc: "calc(50% + 24.5px)" },
    pinTablet: { leftCalc: "calc(50% + 152.5px)", topCalc: "calc(50% + 3.5px)" },
    pinMobile: { leftCalc: "calc(50% + 93px)", topCalc: "calc(50% + 2px)" },
    tagDesktopTopCalc: "calc(50% + 2.5px)",
  },
  {
    pin: 6,
    side: "right",
    handle: "niacinamide-5-serum",
    goalSlug: "hair-and-skin",
    goalLabel: "HAIR AND SKIN",
    title: "Niacinamide 5% Serum",
    tagline: "For clearer-looking skin",
    doseSummary: "Niacinamide 5% topical serum",
    grade: "B",
    unitPriceUsd: 26,
    thumbnail: null,
    pinDesktop: { leftCalc: "calc(50% + 103px)", topCalc: "calc(50% + 165.5px)" },
    pinTablet: { leftCalc: "calc(50% + 79.5px)", topCalc: "calc(50% + 108.5px)" },
    pinMobile: { leftCalc: "calc(50% + 49px)", topCalc: "calc(50% + 66px)" },
    tagDesktopTopCalc: "calc(50% + 168.5px)",
  },
]

export const BEST_SELLER_DEFAULTS: BestSellerProduct[] = [
  {
    handle: "magnesium-glycinate",
    productId: "magnesium-glycinate",
    goalSlug: "sleep",
    goalLabel: "SLEEP",
    dotSrc: "/images/home/dot-sleep.svg",
    grade: "B",
    title: "Magnesium Glycinate",
    doseSummary: "Magnesium (as glycinate) 200 mg",
    oneTimeUsd: 28,
    subscribedUsd: 23.8,
    thumbnail: "/images/products/magnesium-glycinate-1.webp",
  },
  {
    handle: "ashwagandha-root",
    productId: "ashwagandha-root",
    goalSlug: "stress",
    goalLabel: "STRESS",
    dotSrc: "/images/home/dot-stress.svg",
    grade: "B",
    title: "Ashwagandha Root",
    doseSummary: "Ashwagandha root extract 600 mg",
    oneTimeUsd: 28,
    subscribedUsd: 23.8,
    thumbnail: "/images/products/ashwagandha-root.webp",
  },
  {
    handle: "daily-probiotic-10",
    productId: "daily-probiotic-10",
    goalSlug: "gut",
    goalLabel: "GUT",
    dotSrc: "/images/home/dot-gut.svg",
    grade: "B",
    title: "Daily Probiotic 10",
    doseSummary: "10 billion CFU, 4 strains",
    oneTimeUsd: 34,
    subscribedUsd: 28.9,
    thumbnail: "/images/products/daily-probiotic-10.webp",
  },
  {
    handle: "vitamin-d3-2000",
    productId: "vitamin-d3-2000",
    goalSlug: "immunity",
    goalLabel: "IMMUNITY",
    dotSrc: "/images/home/dot-immunity.svg",
    grade: "B",
    title: "Vitamin D3 2000",
    doseSummary: "Vitamin D3 50 mcg",
    oneTimeUsd: 16,
    subscribedUsd: 13.6,
    thumbnail: "/images/products/vitamin-d3-2000.webp",
  },
]

export const COMPARISON_ROWS: ComparisonRowItem[] = [
  {
    label: "DOSE",
    othersText: "Proprietary blends. Amounts hidden.",
    othersMobileText: "Most brands: Proprietary blends. Amounts hidden.",
    haldenText: "Every dose shown against the range used in studies.",
  },
  {
    label: "EVIDENCE",
    othersText: "“Clinically proven” on everything.",
    othersMobileText: "Most brands: “Clinically proven” on everything.",
    haldenText: "Graded A, B or C. Not every grade is an A.",
  },
  {
    label: "TESTING",
    othersText: "Trust us.",
    othersMobileText: "Most brands: Trust us.",
    haldenText: "Enter the batch code on your bottle to see its lab certificate.",
  },
  {
    label: "SHORTFALLS",
    othersText: "Never mentioned.",
    othersMobileText: "Most brands: Never mentioned.",
    haldenText: "If our dose is lower than the research, we say so.",
  },
]

export const EVIDENCE_GRADE_DEFAULTS: GradeSummaryItem[] = [
  {
    grade: "A",
    tag: "STRONG",
    count: 5,
    description: "Many good human trials agree.",
  },
  {
    grade: "B",
    tag: "MODERATE",
    count: 19,
    description: "Several trials, mostly positive.",
  },
  {
    grade: "C",
    tag: "EARLY",
    count: 16,
    description: "Small or mixed studies found.",
  },
]

export const HOME_REVIEWS: {
  lead: HomeReviewItem
  secondary: HomeReviewItem[]
} = {
  lead: {
    id: "review-priya",
    quote:
      "“The dose chart sold me. I could see exactly how much magnesium I was getting, and why.”",
    authorDesktop: "PRIYA S. · MAGNESIUM GLYCINATE · SUBSCRIBER SINCE MARCH",
    authorMobile: "PRIYA S. · MAGNESIUM GLYCINATE",
    avatarSrc: "/images/home/review-priya.webp",
  },
  secondary: [
    {
      id: "review-marcus",
      quote:
        "“First brand that told me the evidence is only moderate. Weirdly, that made me trust it more.”",
      authorDesktop: "MARCUS T. · ASHWAGANDHA ROOT",
      authorMobile: "MARCUS T. · ASHWAGANDHA ROOT",
      avatarSrc: "/images/home/review-marcus.webp",
    },
    {
      id: "review-elena",
      quote:
        "“Took the quiz, got three products instead of ten. Skipping a month took one tap.”",
      authorDesktop: "ELENA R. · DAILY PROBIOTIC 10",
      authorMobile: "ELENA R. · DAILY PROBIOTIC 10",
      avatarSrc: "/images/home/review-elena.webp",
    },
  ],
}

export const HOME_FAQ_ITEMS: HomeFaqItem[] = [
  {
    id: "faq-1",
    question: "How do I know what to take?",
    answer:
      "Take the 3-minute quiz. It picks 2–4 products from your answers and explains each one.",
  },
  {
    id: "faq-2",
    question: "What do the grades mean?",
    answer:
      "They rate the research behind each product: A is strong, B moderate, C early.",
  },
  {
    id: "faq-3",
    question: "Can I change or cancel my subscription?",
    answer: "Yes. Skip, pause, swap or cancel anytime from your account.",
  },
  {
    id: "faq-4",
    question: "Are your products tested?",
    answer:
      "Every batch is tested by an independent lab. Look up your batch's certificate on the product page.",
  },
  {
    id: "faq-5",
    question: "Is it safe with my medication?",
    answer:
      "Some ingredients interact with medications. Use the interaction checker and ask your doctor or pharmacist.",
  },
  {
    id: "faq-6",
    question: "How much is shipping?",
    answer: "Free over $40. Under that, rates are shown at checkout.",
  },
]

export type FallbackCatalogIngredient = {
  slug: string
  name: string
  productCount: number
}

export type FallbackCatalogProduct = {
  id: string
  handle: string
  title: string
  goalSlug: string
  doseSummary: string
  grade: "A" | "B" | "C"
  unitPriceUsd: number
  thumbnail: string | null
  ingredients: string[]
}

export const FALLBACK_CATALOG_PRODUCTS: FallbackCatalogProduct[] = [
  {
    id: "vitamin-c-500",
    handle: "vitamin-c-500",
    title: "Vitamin C 500",
    goalSlug: "immunity",
    doseSummary: "Vitamin C 500 mg",
    grade: "B",
    unitPriceUsd: 16,
    thumbnail: "/images/products/vitamin-c-500.webp",
    ingredients: ["Vitamin C"],
  },
  {
    id: "vitamin-d3-2000",
    handle: "vitamin-d3-2000",
    title: "Vitamin D3 2000",
    goalSlug: "immunity",
    doseSummary: "Vitamin D3 50 mcg",
    grade: "B",
    unitPriceUsd: 16,
    thumbnail: "/images/products/vitamin-d3-2000.webp",
    ingredients: ["Vitamin D3"],
  },
  {
    id: "magnesium-glycinate",
    handle: "magnesium-glycinate",
    title: "Magnesium Glycinate",
    goalSlug: "sleep",
    doseSummary: "Magnesium (as glycinate) 200 mg",
    grade: "B",
    unitPriceUsd: 28,
    thumbnail: "/images/products/magnesium-glycinate-1.webp",
    ingredients: ["Magnesium Glycinate"],
  },
  {
    id: "ashwagandha-root",
    handle: "ashwagandha-root",
    title: "Ashwagandha Root",
    goalSlug: "stress",
    doseSummary: "Ashwagandha root extract 600 mg",
    grade: "B",
    unitPriceUsd: 28,
    thumbnail: "/images/products/ashwagandha-root.webp",
    ingredients: ["Ashwagandha Root"],
  },
  {
    id: "daily-probiotic-10",
    handle: "daily-probiotic-10",
    title: "Daily Probiotic 10",
    goalSlug: "gut",
    doseSummary: "10 billion CFU, 4 strains",
    grade: "B",
    unitPriceUsd: 34,
    thumbnail: "/images/products/daily-probiotic-10.webp",
    ingredients: ["Probiotic Blend"],
  },
  {
    id: "clean-energy-gummies",
    handle: "clean-energy-gummies",
    title: "Clean Energy Gummies",
    goalSlug: "energy",
    doseSummary: "Caffeine + L-theanine 100 mg",
    grade: "B",
    unitPriceUsd: 24,
    thumbnail: null,
    ingredients: ["Vitamin B12", "L-Theanine"],
  },
  {
    id: "focus-stack",
    handle: "focus-stack",
    title: "Focus Stack",
    goalSlug: "focus",
    doseSummary: "Citicoline + L-theanine 250 mg",
    grade: "A",
    unitPriceUsd: 26,
    thumbnail: null,
    ingredients: ["Citicoline", "L-Theanine"],
  },
  {
    id: "niacinamide-5-serum",
    handle: "niacinamide-5-serum",
    title: "Niacinamide 5% Serum",
    goalSlug: "hair-and-skin",
    doseSummary: "Niacinamide 5%",
    grade: "B",
    unitPriceUsd: 26,
    thumbnail: null,
    ingredients: ["Niacinamide"],
  },
  {
    id: "vitamin-d3-k2",
    handle: "vitamin-d3-k2",
    title: "Vitamin D3 + K2",
    goalSlug: "energy",
    doseSummary: "Vitamin D3 50 mcg · Vitamin K2 100 mcg",
    grade: "B",
    unitPriceUsd: 22,
    thumbnail: null,
    ingredients: ["Vitamin D3", "Vitamin K2"],
  },
  {
    id: "psyllium-fibre",
    handle: "psyllium-fibre",
    title: "Psyllium Fibre",
    goalSlug: "gut",
    doseSummary: "Psyllium husk 5 g",
    grade: "A",
    unitPriceUsd: 18,
    thumbnail: null,
    ingredients: ["Psyllium Husk"],
  },
]

export const FALLBACK_CATALOG_INGREDIENTS: FallbackCatalogIngredient[] = [
  { slug: "vitamin-c", name: "Vitamin C", productCount: 1 },
  { slug: "vitamin-d3", name: "Vitamin D3", productCount: 2 },
  { slug: "vitamin-k2", name: "Vitamin K2", productCount: 1 },
  { slug: "magnesium-glycinate", name: "Magnesium Glycinate", productCount: 3 },
  { slug: "ashwagandha-root", name: "Ashwagandha Root", productCount: 2 },
  { slug: "l-theanine", name: "L-Theanine", productCount: 3 },
  { slug: "citicoline", name: "Citicoline", productCount: 2 },
  { slug: "psyllium-husk", name: "Psyllium Husk", productCount: 1 },
  { slug: "niacinamide", name: "Niacinamide", productCount: 1 },
]

/**
 * Converts a Hero tagged product or Best Seller product into a CartSuggestion payload.
 */
export function toHomeCartSuggestion(
  product: Pick<
    BestSellerProduct | HeroTaggedProduct,
    "handle" | "title" | "doseSummary" | "grade" | "goalSlug" | "thumbnail"
  > & {
    productId?: string
    variantId?: string
    unitPriceUsd?: number
    oneTimeUsd?: number
  }
): CartSuggestion {
  return {
    productId: product.productId ?? product.handle,
    variantId: product.variantId,
    handle: product.handle,
    title: product.title,
    subtitle: `${product.doseSummary} · Grade ${product.grade}`,
    goal: product.goalSlug,
    thumbnail: product.thumbnail,
    unitPriceUsd: product.oneTimeUsd ?? product.unitPriceUsd ?? 24,
  }
}

/**
 * Performs a clean offline/test fallback catalog search across products, ingredients, and goals.
 */
export function runFallbackCatalogSearch(rawQuery: string): {
  products: FallbackCatalogProduct[]
  ingredients: FallbackCatalogIngredient[]
  goals: HealthGoal[]
} {
  const q = rawQuery.trim().toLowerCase()
  if (!q) {
    return { products: [], ingredients: [], goals: [] }
  }

  const products = FALLBACK_CATALOG_PRODUCTS.filter((item) => {
    return (
      item.title.toLowerCase().includes(q) ||
      item.doseSummary.toLowerCase().includes(q) ||
      item.goalSlug.toLowerCase().includes(q) ||
      item.ingredients.some((ing) => ing.toLowerCase().includes(q))
    )
  }).slice(0, 6)

  const ingredients = FALLBACK_CATALOG_INGREDIENTS.filter(
    (ing) => ing.name.toLowerCase().includes(q) || ing.slug.includes(q)
  ).slice(0, 5)

  const matchedGoalSlugs = new Set(products.map((item) => item.goalSlug))
  const goals = HEALTH_GOALS.filter(
    (goal) =>
      goal.label.toLowerCase().includes(q) ||
      goal.description.toLowerCase().includes(q) ||
      goal.slug.includes(q) ||
      (q.includes("vitamin") &&
        (goal.slug === "immunity" || goal.slug === "energy")) ||
      matchedGoalSlugs.has(goal.slug)
  ).slice(0, 4)

  return { products, ingredients, goals }
}

/**
 * Maps a product handle to a downloaded local Figma fallback thumbnail when available.
 */
export function resolveFallbackThumbnail(handle: string): string | null {
  switch (handle) {
    case "magnesium-glycinate":
      return "/images/products/magnesium-glycinate-1.webp"
    case "ashwagandha-root":
      return "/images/products/ashwagandha-root.webp"
    case "daily-probiotic-10":
      return "/images/products/daily-probiotic-10.webp"
    case "vitamin-d3-2000":
      return "/images/products/vitamin-d3-2000.webp"
    case "vitamin-c-500":
      return "/images/products/vitamin-c-500.webp"
    default:
      return null
  }
}

type BackendProductRow = {
  id: string
  handle?: string
  title?: string
  thumbnail?: string | null
  metadata?: Record<string, unknown> | null
  variants?: Array<{
    id: string
    calculated_price?: { calculated_amount?: number | null } | null
  }>
}

type BackendGoalRow = {
  slug?: string
  product_count?: number
}

/**
 * Fetches live product metadata, variant IDs, goal counts, and grade counts from Medusa
 * on the server with safe fallback to the verified Figma catalog snapshot when offline.
 */
export async function fetchHomeCatalogSnapshot(): Promise<HomeCatalogSnapshot> {
  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  const baseSnapshot: HomeCatalogSnapshot = {
    totalProducts: 40,
    heroProducts: HERO_TAGGED_PRODUCTS,
    bestSellers: BEST_SELLER_DEFAULTS,
    goals: HEALTH_GOALS,
    goalThumbnails: {
      sleep: "/images/goals/hero-sleep.webp",
      stress: "/images/products/ashwagandha-root.webp",
      gut: "/images/products/daily-probiotic-10.webp",
      immunity: "/images/products/vitamin-d3-2000.webp",
    },
    gradeCounts: EVIDENCE_GRADE_DEFAULTS,
  }

  if (!publishableKey) {
    return baseSnapshot
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 1800)

    const [productsRes, goalsRes] = await Promise.all([
      fetch(
        `${backendUrl}/store/products?limit=60&fields=id,title,handle,thumbnail,metadata,*variants.id,*variants.calculated_price`,
        {
          headers: { "x-publishable-api-key": publishableKey },
          next: { revalidate: 300 },
          signal: controller.signal,
        }
      ),
      fetch(`${backendUrl}/store/goals?limit=20`, {
        headers: { "x-publishable-api-key": publishableKey },
        next: { revalidate: 300 },
        signal: controller.signal,
      }),
    ])

    clearTimeout(timeout)

    const byHandle = new Map<string, BackendProductRow>()
    const countsByGrade: Record<"A" | "B" | "C", number> = { A: 0, B: 0, C: 0 }
    const goalThumbnails = { ...baseSnapshot.goalThumbnails }

    if (productsRes.ok) {
      const payload = (await productsRes.json()) as {
        products?: BackendProductRow[]
      }
      const list = Array.isArray(payload.products) ? payload.products : []

      if (list.length > 0) {
        baseSnapshot.totalProducts = list.length
      }

      for (const product of list) {
        if (product.handle) {
          byHandle.set(product.handle, product)
        }
        const meta = product.metadata ?? {}
        const grade = typeof meta.lead_grade === "string" ? meta.lead_grade : ""
        if (grade === "A" || grade === "B" || grade === "C") {
          countsByGrade[grade] += 1
        }
        const primaryGoal =
          typeof meta.primary_goal === "string"
            ? resolveHealthGoal(meta.primary_goal).slug
            : ""
        if (primaryGoal && primaryGoal !== "sleep" && product.thumbnail && !goalThumbnails[primaryGoal]) {
          goalThumbnails[primaryGoal] = product.thumbnail
        }
      }

      if (countsByGrade.A + countsByGrade.B + countsByGrade.C > 0) {
        baseSnapshot.gradeCounts = EVIDENCE_GRADE_DEFAULTS.map((entry) => ({
          ...entry,
          count: countsByGrade[entry.grade],
        }))
      }
    }

    if (goalsRes.ok) {
      const goalsPayload = (await goalsRes.json()) as {
        goals?: BackendGoalRow[]
      }
      const countMap = new Map<string, number>()
      for (const row of goalsPayload.goals ?? []) {
        if (row.slug && typeof row.product_count === "number") {
          countMap.set(row.slug, row.product_count)
        }
      }
      if (countMap.size > 0) {
        baseSnapshot.goals = HEALTH_GOALS.map((goal) => ({
          ...goal,
          productCount: countMap.get(goal.slug) ?? goal.productCount,
        }))
      }
    }

    baseSnapshot.goalThumbnails = goalThumbnails

    baseSnapshot.heroProducts = HERO_TAGGED_PRODUCTS.map((item) => {
      const live = byHandle.get(item.handle)
      if (!live) {
        return item
      }
      const livePrice = live.variants?.[0]?.calculated_price?.calculated_amount
      return {
        ...item,
        variantId: live.variants?.[0]?.id,
        unitPriceUsd:
          typeof livePrice === "number" && livePrice > 0
            ? livePrice
            : item.unitPriceUsd,
        thumbnail: item.thumbnail ?? live.thumbnail ?? null,
      }
    })

    baseSnapshot.bestSellers = BEST_SELLER_DEFAULTS.map((item) => {
      const live = byHandle.get(item.handle)
      if (!live) {
        return item
      }
      const livePrice = live.variants?.[0]?.calculated_price?.calculated_amount
      const oneTimeUsd =
        typeof livePrice === "number" && livePrice > 0
          ? livePrice
          : item.oneTimeUsd
      return {
        ...item,
        productId: live.id || item.productId,
        variantId: live.variants?.[0]?.id,
        oneTimeUsd,
        subscribedUsd: Number((oneTimeUsd * 0.85).toFixed(2)),
        thumbnail: item.thumbnail || live.thumbnail || item.thumbnail,
      }
    })

    return baseSnapshot
  } catch {
    return baseSnapshot
  }
}
