import { resolveHealthGoal, type HealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"
import {
  fetchShopCatalog,
  type ShopGrade,
  type ShopProductItem,
} from "@/lib/shop-catalog"
import type { FaqQuestionItem } from "@/components/shop/faq-accordion-section"

export type GoalEvidenceIngredient = {
  slug: string
  name: string
  grade: ShopGrade
  summary: string
}

export type GoalCollectionData = {
  goal: HealthGoal
  heroCopy: string
  evidenceIngredients: GoalEvidenceIngredient[]
  products: ShopProductItem[]
  lifestyleBasics: string[]
  faqs: FaqQuestionItem[]
}

type GoalCopyProfile = {
  heroCopy: string
  evidenceIngredients: GoalEvidenceIngredient[]
  lifestyleBasics: string[]
  faqs: FaqQuestionItem[]
}

const GOAL_FALLBACK_PROFILES: Record<string, GoalCopyProfile> = {
  sleep: {
    heroCopy:
      "Falling asleep depends on a calm mind, relaxed muscles and a small drop in body temperature. Magnesium, L-theanine and glycine each support one of these. They work best as part of a steady evening routine.",
    evidenceIngredients: [
      {
        slug: "magnesium-glycinate",
        name: "Magnesium",
        grade: "B",
        summary:
          "Supports relaxation and sleep quality, most in people with low intake.",
      },
      {
        slug: "glycine",
        name: "Glycine",
        grade: "B",
        summary:
          "Small trials show easier sleep onset and better next-day alertness.",
      },
      {
        slug: "l-theanine",
        name: "L-theanine",
        grade: "B",
        summary: "Supports a calm mind without drowsiness.",
      },
      {
        slug: "tart-cherry",
        name: "Tart cherry",
        grade: "C",
        summary: "Early studies on sleep duration; mixed results.",
      },
      {
        slug: "lemon-balm",
        name: "Lemon balm",
        grade: "C",
        summary: "Small studies, often combined with other herbs.",
      },
    ],
    lifestyleBasics: [
      "Keep the same wake time every day",
      "Dim screens and lights an hour before bed",
      "Stop caffeine after 2 pm",
    ],
    faqs: [
      {
        question: "Will these make me drowsy the next day?",
        answer: "No. None of our sleep formulations are sedatives.",
      },
      {
        question: "How soon will I notice a difference?",
        answer: "Most people notice something within 1–2 weeks of nightly use.",
      },
    ],
  },
  stress: {
    heroCopy:
      "Adaptogens like ashwagandha are taken every day and build up over weeks. They support your body's normal response to stress rather than sedating you. Minerals like magnesium support a calm mind alongside them.",
    evidenceIngredients: [
      {
        slug: "ashwagandha-root",
        name: "Ashwagandha",
        grade: "B",
        summary:
          "Multiple human trials show lower perceived stress scores over 4–8 weeks.",
      },
      {
        slug: "saffron-extract",
        name: "Saffron",
        grade: "B",
        summary:
          "Standardised extract studied for daytime emotional balance and mood.",
      },
      {
        slug: "l-theanine",
        name: "L-theanine",
        grade: "B",
        summary: "Supports alpha-wave calm under busy daytime schedules.",
      },
      {
        slug: "rhodiola-rosea",
        name: "Rhodiola",
        grade: "C",
        summary:
          "Early trials track mental stamina during demanding work weeks.",
      },
      {
        slug: "magnesium-l-threonate",
        name: "Magnesium L-threonate",
        grade: "C",
        summary: "Emerging studies explore brain magnesium levels and calm.",
      },
    ],
    lifestyleBasics: [
      "Move for 20 minutes a day",
      "Take short breaks outdoors",
      "Protect your sleep",
    ],
    faqs: [
      {
        question: "How long do adaptogens take?",
        answer: "Usually 4–8 weeks of daily use.",
      },
      {
        question: "Can I take them with other products?",
        answer:
          "Usually yes. Check the interaction checker if you take medication.",
      },
    ],
  },
  focus: {
    heroCopy:
      "Some ingredients work within the hour, like caffeine with L-theanine. Others, like bacopa, build over 8–12 weeks. Choose based on whether you need focus today or support over months.",
    evidenceIngredients: [
      {
        slug: "caffeine",
        name: "Caffeine with L-theanine",
        grade: "A",
        summary:
          "Strong randomised trial evidence for smooth alertness and reaction speed.",
      },
      {
        slug: "bacopa-monnieri",
        name: "Bacopa",
        grade: "B",
        summary:
          "Supports verbal recall and working memory across 8–12 week trials.",
      },
      {
        slug: "lions-mane",
        name: "Lion's mane",
        grade: "C",
        summary: "Small human studies examine daily focus and mental clarity.",
      },
      {
        slug: "omega-3-epa",
        name: "Omega-3",
        grade: "C",
        summary: "Early evidence links membrane DHA/EPA status to focus endurance.",
      },
      {
        slug: "citicoline",
        name: "Citicoline",
        grade: "C",
        summary:
          "Preliminary trials examine acetylcholine support and attention.",
      },
    ],
    lifestyleBasics: [
      "Work in 60–90 minute blocks",
      "Sleep 7–9 hours",
      "Drink water through the day",
    ],
    faqs: [
      {
        question: "Which works fastest?",
        answer: "Focus Stack, within 30–60 minutes.",
      },
      {
        question: "Can I combine focus products?",
        answer:
          "Yes, but count all your caffeine and keep it under 400 mg a day.",
      },
    ],
  },
  energy: {
    heroCopy:
      "Tiredness often comes from low iron, B12 or vitamin D. Topping up a shortfall supports normal energy release. It won't add energy you aren't missing, so a blood test is a good first step.",
    evidenceIngredients: [
      {
        slug: "iron-bisglycinate",
        name: "Iron",
        grade: "A",
        summary:
          "Strong clinical evidence for restoring vitality when ferritin is low.",
      },
      {
        slug: "vitamin-b12",
        name: "B vitamins",
        grade: "B",
        summary:
          "Essential cofactors supporting cellular energy metabolism and nerve health.",
      },
      {
        slug: "vitamin-d3",
        name: "Vitamin D",
        grade: "B",
        summary:
          "Replenishes common winter shortfalls linked to daytime sluggishness.",
      },
      {
        slug: "caffeine",
        name: "Caffeine",
        grade: "B",
        summary:
          "Reliable short-term alertness lift with mild, measured gummy dosing.",
      },
      {
        slug: "coq10-ubiquinol",
        name: "CoQ10",
        grade: "C",
        summary: "Early trials study mitochondrial electron transport support.",
      },
    ],
    lifestyleBasics: [
      "Eat protein at breakfast",
      "Get daylight in the morning",
      "Keep regular sleep hours",
    ],
    faqs: [
      {
        question: "Should I get tested first?",
        answer: "Yes, especially before taking iron.",
      },
      {
        question: "Do these contain caffeine?",
        answer: "Only Clean Energy Gummies.",
      },
    ],
  },
  gut: {
    heroCopy:
      "Your gut needs fibre to stay regular and a balanced community of bacteria. Fibre has the strongest evidence of anything here, so start there. Probiotics and enzymes can add to it.",
    evidenceIngredients: [
      {
        slug: "psyllium-husk",
        name: "Psyllium fibre",
        grade: "A",
        summary:
          "Strong clinical consensus backing viscous soluble fibre for regularity.",
      },
      {
        slug: "probiotic-4-strain",
        name: "Probiotic strains",
        grade: "B",
        summary:
          "Well-studied daily bacterial strains for everyday digestive balance.",
      },
      {
        slug: "ginger-extract",
        name: "Ginger",
        grade: "B",
        summary: "Supports comfortable gastric motility after meals.",
      },
      {
        slug: "peppermint-oil",
        name: "Peppermint oil",
        grade: "B",
        summary: "Supports lower digestive ease and post-meal comfort.",
      },
      {
        slug: "digestive-enzyme-blend",
        name: "Digestive enzymes",
        grade: "C",
        summary:
          "Early clinical data explores heavier-meal macronutrient breakdown.",
      },
      {
        slug: "l-glutamine",
        name: "L-glutamine",
        grade: "C",
        summary:
          "Preliminary trials examine intestinal mucosal barrier fuel availability.",
      },
    ],
    lifestyleBasics: [
      "Aim for 25–30 g of fibre a day",
      "Drink plenty of water",
      "Eat a range of plants each week",
    ],
    faqs: [
      {
        question: "Is mild bloating normal at first?",
        answer:
          "Yes, for a week or two. Start fibre with half a scoop.",
      },
      {
        question: "Do probiotics need refrigeration?",
        answer: "Ours don't.",
      },
    ],
  },
  immunity: {
    heroCopy:
      "Your immune system relies on steady supplies of vitamins C and D and zinc. Most of the benefit comes from avoiding a shortfall, not from megadoses. Plant extracts like elderberry are an extra, with earlier evidence.",
    evidenceIngredients: [
      {
        slug: "vitamin-c",
        name: "Vitamin C",
        grade: "B",
        summary:
          "Moderate evidence supporting normal immune cell readiness year-round.",
      },
      {
        slug: "zinc-acetate",
        name: "Zinc",
        grade: "B",
        summary:
          "Supports local upper-airway mucosal defence when taken short-term.",
      },
      {
        slug: "vitamin-d3",
        name: "Vitamin D",
        grade: "B",
        summary:
          "Helps maintain normal immune signalling, especially through darker months.",
      },
      {
        slug: "elderberry-extract",
        name: "Elderberry",
        grade: "C",
        summary:
          "Small seasonal trials track polyphenol-rich berry supplementation.",
      },
      {
        slug: "quercetin",
        name: "Quercetin",
        grade: "C",
        summary:
          "Early antioxidant studies explore pairing flavonols with bromelain.",
      },
    ],
    lifestyleBasics: [
      "Sleep 7–9 hours",
      "Eat fruit and vegetables daily",
      "Wash your hands often",
    ],
    faqs: [
      {
        question: "Should I take these all year?",
        answer:
          "Vitamin D is most useful from October to April. Zinc lozenges are for short periods only.",
      },
      {
        question: "Is more vitamin C better?",
        answer: "No. Your body absorbs less at high doses.",
      },
    ],
  },
  "hair-and-skin": {
    heroCopy:
      "Skin and hair change over months, not days. Collagen and niacinamide have the best research here. Give hair products at least 3 months before you judge them.",
    evidenceIngredients: [
      {
        slug: "marine-collagen",
        name: "Marine collagen",
        grade: "B",
        summary:
          "Controlled human trials report improved skin elasticity and hydration over 8–12 weeks.",
      },
      {
        slug: "niacinamide-topical",
        name: "Niacinamide",
        grade: "B",
        summary:
          "Supports epidermal barrier lipids, even tone, and surface oil balance.",
      },
      {
        slug: "biotin",
        name: "Biotin and zinc",
        grade: "C",
        summary:
          "Supports keratin cofactors, primarily helpful when baseline intake is low.",
      },
      {
        slug: "caffeine",
        name: "Topical caffeine",
        grade: "C",
        summary: "Early scalp formulations explore follicle root invigoration.",
      },
      {
        slug: "hyaluronic-acid",
        name: "Hyaluronic acid",
        grade: "C",
        summary: "Small oral trials examine skin moisture retention over 8–12 weeks.",
      },
    ],
    lifestyleBasics: [
      "Wear sunscreen every day",
      "Eat enough protein",
      "Sleep well",
    ],
    faqs: [
      {
        question: "How long until I see results?",
        answer: "Skin in 8–12 weeks, hair in about 3 months.",
      },
      {
        question: "Can I use the serums with other skincare?",
        answer: "Yes. Apply them before moisturizer.",
      },
    ],
  },
  "healthy-ageing": {
    heroCopy:
      "Muscle and bone decline slowly from your 40s. Protein, creatine and strength training together have the strongest evidence for slowing that. Bone nutrients and omega-3 add support for bones and heart.",
    evidenceIngredients: [
      {
        slug: "creatine-monohydrate",
        name: "Creatine",
        grade: "A",
        summary:
          "Strong trial support for lean muscle preservation and strength across adulthood.",
      },
      {
        slug: "whey-protein-isolate",
        name: "Protein with leucine",
        grade: "A",
        summary:
          "Supplies essential amino acids and leucine threshold support for muscle synthesis.",
      },
      {
        slug: "algae-omega-3",
        name: "Algae omega-3",
        grade: "B",
        summary: "Plant-sourced EPA and DHA for healthy heart and lipid balance.",
      },
      {
        slug: "calcium-citrate",
        name: "Calcium, D3 and K2",
        grade: "B",
        summary: "Supports normal bone mineralisation alongside regular movement.",
      },
      {
        slug: "taurine",
        name: "Taurine",
        grade: "C",
        summary: "Early human studies explore cellular osmoregulation markers.",
      },
    ],
    lifestyleBasics: [
      "Do strength training twice a week",
      "Eat protein at every meal",
      "Walk daily",
    ],
    faqs: [
      {
        question: "Is creatine only for athletes?",
        answer: "No. Research includes older adults and women.",
      },
      {
        question: "Do I need to exercise?",
        answer:
          "You'll get the most from these products with strength training.",
      },
    ],
  },
}

const BESPOKE_LOCAL_IMAGE_HANDLES = new Set([
  "ashwagandha-root",
  "daily-probiotic-10",
  "glycine-sleep-powder",
  "magnesium-glycinate",
  "vitamin-c-500",
  "vitamin-d3-2000",
])

/**
 * Determines whether a product thumbnail should render Figma's "IMAGE TO COME" placeholder state
 * (true when running offline without MinIO for products without a dedicated local studio shot).
 */
export function isProductImagePending(product: ShopProductItem): boolean {
  if (!product.thumbnail) {
    return true
  }
  if (product.thumbnail.startsWith("http")) {
    return false
  }
  return !BESPOKE_LOCAL_IMAGE_HANDLES.has(product.handle)
}

type BackendGoalResponse = {
  goal?: {
    slug?: string
    name?: string
    explainer?: string
    lifestyle_tips?: string[]
    evidence_ingredients?: Array<{
      grade: string
      summary: string
      ingredient?: { slug?: string; name?: string } | null
    }>
  }
}

/**
 * Fetches complete Category Collection page data for `/goals/[goal]`, merging live Medusa
 * Science goal records and published products with full 8-goal offline fallback data.
 */
export async function fetchGoalCollectionData(
  goalSlug: string
): Promise<GoalCollectionData> {
  const goal = resolveHealthGoal(goalSlug)
  const fallbackProfile =
    GOAL_FALLBACK_PROFILES[goal.slug] ?? GOAL_FALLBACK_PROFILES.sleep

  const catalog = await fetchShopCatalog()
  const gradeOrder: Record<ShopGrade, number> = { A: 0, B: 1, C: 2 }
  const goalProducts = catalog
    .filter((item) => item.goalSlug === goal.slug)
    .sort(
      (a, b) =>
        gradeOrder[a.grade] - gradeOrder[b.grade] ||
        a.bestSellerRank - b.bestSellerRank
    )

  let heroCopy = fallbackProfile.heroCopy
  let evidenceIngredients = fallbackProfile.evidenceIngredients
  let lifestyleBasics = fallbackProfile.lifestyleBasics

  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (publishableKey) {
    try {
      const backendUrl = getBackendUrl()
      const res = await fetch(
        `${backendUrl}/store/goals/${encodeURIComponent(goal.slug)}`,
        {
          headers: { "x-publishable-api-key": publishableKey },
          next: { revalidate: 300 },
        }
      )
      if (res.ok) {
        const json = (await res.json()) as BackendGoalResponse
        const liveGoal = json.goal
        if (liveGoal) {
          if (liveGoal.explainer && liveGoal.explainer.trim().length > 20) {
            heroCopy = liveGoal.explainer
          }
          if (
            Array.isArray(liveGoal.lifestyle_tips) &&
            liveGoal.lifestyle_tips.length >= 3
          ) {
            lifestyleBasics = liveGoal.lifestyle_tips.slice(0, 3)
          }
          const liveEvidence = (liveGoal.evidence_ingredients ?? [])
            .filter((row) => row.ingredient?.slug && row.ingredient?.name)
            .map((row) => {
              const g: ShopGrade =
                row.grade === "A" || row.grade === "C" ? row.grade : "B"
              return {
                slug: row.ingredient!.slug!,
                name: row.ingredient!.name!,
                grade: g,
                summary: row.summary,
              }
            })
          if (liveEvidence.length > 0) {
            evidenceIngredients = liveEvidence.slice(0, 6)
          }
        }
      }
    } catch {
      // Keep deterministic Figma copy and evidence rows when offline
    }
  }

  return {
    goal,
    heroCopy,
    evidenceIngredients,
    products: goalProducts,
    lifestyleBasics,
    faqs: fallbackProfile.faqs,
  }
}
