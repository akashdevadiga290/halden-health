import { resolveHealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"
import {
  fetchShopCatalog,
  type ShopGrade,
  type ShopProductItem,
} from "@/lib/shop-catalog"

export type PdpIngredientLink = {
  name: string
  slug: string | null
}

export type PdpDoseComparison = {
  leadTitle: string
  ourDoseLabel: string
  rangeStartPct: number
  rangeWidthPct: number
  ourDosePct: number
  helperText: string
}

export type PdpProductFacts = {
  whatItIs: string
  keyBenefits: string
  whoItsFor: string
  howToUse: string
  whyThisForm: string
  whatToExpect: string
  ingredients: PdpIngredientLink[]
}

export type PdpFaqItem = {
  question: string
  answer: string
}

export type PdpProductDetail = {
  product: ShopProductItem
  gallery: string[]
  tagline: string
  subscribeDailyUsd: number
  attributeBadges: string[]
  doseComparison: PdpDoseComparison
  facts: PdpProductFacts
  evidenceSummary: string
  cautionsText: string
  batchCode: string
  pairsWellWith: ShopProductItem[]
  faqs: PdpFaqItem[]
}

type FallbackClinicalDetail = {
  tagline: string
  gallery?: string[]
  leadTitle: string
  ourDoseLabel: string
  studiedRangeLabel: string
  doseSummaryStatus: string
  rangeStartPct: number
  rangeWidthPct: number
  ourDosePct: number
  whatItIs: string
  keyBenefits: string
  whoItsFor: string
  howToUse: string
  whyThisForm: string
  whatToExpect: string
  ingredients: PdpIngredientLink[]
  evidenceSummary: string
  cautionsText: string
  batchCode: string
  badges?: string[]
  faqs?: PdpFaqItem[]
}

const DEFAULT_GOAL_CLINICAL: Record<
  string,
  {
    whoItsFor: string
    howToUse: string
    whyThisForm: string
    whatToExpect: string
    cautionsText: string
    studiedRange: string
    evidenceSummary: Record<ShopGrade, string>
    faqs: PdpFaqItem[]
  }
> = {
  sleep: {
    whoItsFor:
      "Adults who want targeted nutritional support for their evening wind-down routine.",
    howToUse: "Take 1 serving with water 30–60 minutes before bed.",
    whyThisForm:
      "Selected for reliable bioavailability and gentle digestive tolerance before sleep.",
    whatToExpect:
      "Most people notice an easier evening wind-down after 1–2 weeks of steady nightly use.",
    cautionsText:
      "Ask your doctor or pharmacist first if you are pregnant, nursing, or taking prescription sleep or thyroid medication.",
    studiedRange: "FULL CLINICAL DOSE · CHECKED AGAINST HUMAN TRIALS",
    evidenceSummary: {
      A: "Strong human trial evidence shows consistent benefits for sleep onset and overnight recovery.",
      B: "Moderate evidence supports sleep quality and evening relaxation, strongest when dietary intake is low.",
      C: "Early human trials show promising signals for sleep duration and calm, with mixed sample sizes.",
    },
    faqs: [
      {
        question: "Will I feel drowsy the next day?",
        answer:
          "No. None of our sleep formulations are sedatives. They support your natural wind-down without morning grogginess.",
      },
      {
        question: "How soon will I notice a difference?",
        answer:
          "Some calming amino acids work the first week, while mineral and botanical routines typically feel steadier after 1–2 weeks of nightly use.",
      },
    ],
  },
  stress: {
    whoItsFor:
      "Adults looking for steady daily resilience during demanding or high-pressure weeks.",
    howToUse:
      "Take 1 serving daily with food, ideally at a consistent morning or afternoon time.",
    whyThisForm:
      "Standardised to verified active compounds so every batch delivers predictable potency.",
    whatToExpect:
      "Adaptogens build gradually; most customers notice steadier calm after 4–8 weeks of daily use.",
    cautionsText:
      "Check the interaction checker if you take thyroid, blood-pressure, or mood medication, or if you are pregnant.",
    studiedRange: "CLINICAL STANDARDISED RANGE · DAILY INTAKE",
    evidenceSummary: {
      A: "Strong human trials agree on measurable stress-response and mood balance benefits.",
      B: "Moderate human trial evidence shows reduced perceived tension and steadier cortisol rhythm over 4–8 weeks.",
      C: "Early trials suggest support for daytime composure and resilience during high mental load.",
    },
    faqs: [
      {
        question: "How long do adaptogens take to work?",
        answer:
          "Botanical adaptogens like ashwagandha and rhodiola work cumulatively over 4–8 weeks of consistent daily intake.",
      },
      {
        question: "Can I take this with my sleep supplement?",
        answer:
          "Usually yes, though it helps to space calming botanicals from sedating medications and check our interaction tool.",
      },
    ],
  },
  focus: {
    whoItsFor:
      "Adults seeking sustained mental clarity, working memory, or smooth daytime concentration.",
    howToUse:
      "Take 1 serving in the morning or before focused work with a full glass of water.",
    whyThisForm:
      "Chosen to pair acute alertness with clean tolerability and minimal afternoon crash.",
    whatToExpect:
      "L-theanine and caffeine act within 30–60 minutes; memory botanicals build across 8–12 weeks.",
    cautionsText:
      "If using caffeinated formulas, keep total daily caffeine under 400 mg and avoid close to bedtime.",
    studiedRange: "COGNITIVE TRIAL DOSE · SINGLE DAILY SERVING",
    evidenceSummary: {
      A: "Strong randomised trial support for reaction speed, smooth alertness, and sustained attention.",
      B: "Moderate clinical evidence supports verbal recall and working memory across multi-week use.",
      C: "Early human studies point toward cognitive endurance and membrane lipid support.",
    },
    faqs: [
      {
        question: "How quickly will I notice sharper focus?",
        answer:
          "Formulas containing L-theanine or moderate caffeine work within 30–60 minutes, while bacopa and citicoline build over 8–12 weeks.",
      },
      {
        question: "Can I combine focus products?",
        answer:
          "Yes, provided you track total daily caffeine across all supplements and coffee to stay below 400 mg.",
      },
    ],
  },
  energy: {
    whoItsFor:
      "Adults correcting nutritional shortfalls or supporting healthy cellular energy metabolism.",
    howToUse: "Take 1 serving in the morning with breakfast for optimal uptake.",
    whyThisForm:
      "Uses bioavailable coenzyme or chelated mineral forms that absorb without stomach upset.",
    whatToExpect:
      "Shortfall replenishment builds steadily over 2–6 weeks; caffeine gummies act within 30–45 minutes.",
    cautionsText:
      "Confirm iron status with a blood test before high-dose iron supplementation and keep out of reach of children.",
    studiedRange: "RECOMMENDED CLINICAL INTAKE · MORNING DOSE",
    evidenceSummary: {
      A: "Strong human evidence confirms targeted replenishment measurably restores energy when levels are low.",
      B: "Moderate trial evidence supports normal red blood cell formation, cofactor activity, and reduced fatigue.",
      C: "Early human trials report support for cellular ATP turnover and daily stamina.",
    },
    faqs: [
      {
        question: "Should I get a blood test before taking iron?",
        answer:
          "Yes. Confirming ferritin and B12 levels first ensures you only replenish nutrients you actually need.",
      },
      {
        question: "Does this contain caffeine?",
        answer:
          "Among our energy products, only Clean Energy Gummies contain caffeine. Check the formula line above for exact contents.",
      },
    ],
  },
  gut: {
    whoItsFor:
      "Adults seeking smoother daily regularity, comfortable digestion, and microbiome diversity.",
    howToUse:
      "Take daily with at least 250 ml of water or at the start of a meal.",
    whyThisForm:
      "Shelf-stable strains and gentle soluble fibres selected to survive gastric transit intact.",
    whatToExpect:
      "Mild adjustment in the first week is normal with added fibre; comfort steadies across 2–4 weeks.",
    cautionsText:
      "Separate high-fibre powders by at least 2 hours from oral medications to avoid reduced drug absorption.",
    studiedRange: "CLINICAL MICROBIOME & REGULARITY RANGE",
    evidenceSummary: {
      A: "Strong clinical trial consensus backs soluble psyllium fibre for comfortable bowel regularity.",
      B: "Moderate evidence supports multi-strain probiotic tolerance and post-meal digestive comfort.",
      C: "Early human data explores enzyme hydrolysis and enterocyte barrier nourishment.",
    },
    faqs: [
      {
        question: "Is mild bloating normal at first?",
        answer:
          "Yes, for a week or two while gut microbes adjust. Starting with a half serving and drinking extra water helps.",
      },
      {
        question: "Do probiotics need refrigeration?",
        answer:
          "No. Our shelf-stable strains remain potent at normal room temperature through the expiry date.",
      },
    ],
  },
  immunity: {
    whoItsFor:
      "Adults maintaining steady year-round immune micronutrient reserves, especially in winter months.",
    howToUse: "Take 1 serving daily with a meal containing healthy fats for fat-soluble nutrients.",
    whyThisForm:
      "Balances physiological doses for daily absorption rather than unnecessary megadoses.",
    whatToExpect:
      "Consistent micronutrient reserves support seasonal readiness within 2–4 weeks of daily use.",
    cautionsText:
      "Zinc lozenges are intended for short-term seasonal periods only; avoid exceeding 40 mg total daily zinc.",
    studiedRange: "PHYSIOLOGICAL IMMUNE RESERVE RANGE",
    evidenceSummary: {
      A: "Strong clinical evidence supports replenishing foundational vitamins and minerals to prevent shortfalls.",
      B: "Moderate human trial support shows seasonal resilience when baseline levels are maintained.",
      C: "Early studies explore polyphenol and elderberry extracts alongside foundational nutrients.",
    },
    faqs: [
      {
        question: "Should I take immunity supplements all year?",
        answer:
          "Vitamin D is most helpful from October through April, while zinc lozenges are designed for short-term use.",
      },
      {
        question: "Is a higher vitamin C dose better?",
        answer:
          "Not necessarily. Intestinal absorption drops above ~500 mg per serving, so moderate steady intake works efficiently.",
      },
    ],
  },
  "hair-and-skin": {
    whoItsFor:
      "Adults investing in long-term skin barrier hydration, elasticity, and healthy hair thickness.",
    howToUse:
      "Use consistently every day; apply topical serums cleanly before daily moisturiser or SPF.",
    whyThisForm:
      "Low-molecular-weight peptides and dermatological actives backed by human trials.",
    whatToExpect:
      "Skin hydration changes appear in 8–12 weeks; hair fullness takes at least 3 months to evaluate.",
    cautionsText:
      "Notify your clinician before blood panels if taking biotin, as high-dose biotin can interfere with lab assays.",
    studiedRange: "8–12 WEEK DERMAL & FOLLICLE TRIAL DOSE",
    evidenceSummary: {
      A: "Strong clinical trials support measurable skin hydration and surface texture outcomes.",
      B: "Moderate controlled trials show improved skin elasticity, hydration, and barrier tone over 8–12 weeks.",
      C: "Early clinical studies investigate follicle density and topical microcirculation.",
    },
    faqs: [
      {
        question: "How long until I see results?",
        answer:
          "Skin barrier hydration usually shows in 8–12 weeks; hair growth cycles take roughly 3 months of daily consistency.",
      },
      {
        question: "Can I layer serums with moisturiser?",
        answer:
          "Yes. Apply Niacinamide or Caffeine serum onto clean dry skin before moisturiser and daily sunscreen.",
      },
    ],
  },
  "healthy-ageing": {
    whoItsFor:
      "Adults preserving lean muscle strength, bone mineral density, and long-term mobility from their 40s onward.",
    howToUse:
      "Take 1 serving daily alongside regular meals and progressive resistance training.",
    whyThisForm:
      "Pure tested micronutrients, plant-derived omega-3s, and micronised creatine for clean mixing.",
    whatToExpect:
      "Muscle phosphocreatine saturates within 3–4 weeks; bone and strength adaptations compound over months.",
    cautionsText:
      "Check with your clinician if taking anticoagulants (omega-3s/vitamin K2) or if you have kidney impairment.",
    studiedRange: "STRENGTH, BONE & LONGEVITY TRIAL DOSE",
    evidenceSummary: {
      A: "Strong clinical trial consensus confirms lean strength, muscle retention, and recovery benefits.",
      B: "Moderate evidence supports cardiovascular lipid balance and bone mineral turnover.",
      C: "Early trials examine amino acid cellular osmoregulation markers.",
    },
    faqs: [
      {
        question: "Is creatine only for competitive athletes?",
        answer:
          "No. Recent trials focus specifically on adults over 40, women, and older adults maintaining muscle and cognitive energy.",
      },
      {
        question: "Do I need strength training alongside this?",
        answer:
          "You will get the clearest benefits for bone and lean muscle when pairing supplements with twice-weekly resistance exercise.",
      },
    ],
  },
}

const EXACT_PDP_FALLBACKS: Record<string, FallbackClinicalDetail> = {
  "magnesium-glycinate": {
    tagline: "Gentle magnesium for an easier wind-down",
    gallery: [
      "/images/products/magnesium-glycinate-1.webp",
      "/images/products/magnesium-glycinate-2.webp",
      "/images/products/magnesium-glycinate-3.webp",
    ],
    leadTitle: "Magnesium (as glycinate)",
    ourDoseLabel: "200 mg",
    studiedRangeLabel: "200–400 MG A DAY",
    doseSummaryStatus: "OURS SITS AT THE LOW END",
    rangeStartPct: 40,
    rangeWidthPct: 45,
    ourDosePct: 40,
    whatItIs:
      "200 mg of magnesium as glycinate, a well-absorbed form that is easy on the stomach.",
    keyBenefits:
      "Supports relaxation before bed · Supports normal muscle function · Gentle on the stomach",
    whoItsFor:
      "Adults who want one simple mineral to support their evening routine.",
    howToUse: "Take 2 capsules with water 30–60 minutes before bed.",
    whyThisForm:
      "Glycinate absorbs well and is less likely to loosen stools than oxide or citrate.",
    whatToExpect:
      "Most people notice an easier wind-down after 1–2 weeks of nightly use.",
    ingredients: [
      { name: "Magnesium bisglycinate", slug: "magnesium-glycinate" },
      { name: "Hypromellose (plant capsule)", slug: null },
      { name: "Rice flour", slug: null },
    ],
    evidenceSummary:
      "Moderate evidence that magnesium supports sleep quality, strongest in adults with low dietary intake.",
    cautionsText:
      "Take at least 2 hours apart from antibiotics or thyroid medication. Ask your doctor first if you have kidney disease.",
    batchCode: "HD-2412-07",
    badges: ["VEGAN", "GLUTEN-FREE", "NON-GMO", "2 CAPSULES A DAY"],
    faqs: [
      {
        question: "Can I take it in the morning?",
        answer:
          "You can, though most people prefer taking magnesium glycinate 30–60 minutes before bed as part of a calm evening wind-down.",
      },
      {
        question: "Will I feel drowsy the next day?",
        answer:
          "No. Magnesium glycinate is not a sedative and supports normal neuromuscular relaxation without morning grogginess.",
      },
    ],
  },
}

/**
 * Computes percentage track coordinates for the clinical studied-range bar on PDP.
 */
function buildDoseBarCoords(
  amount: number | null,
  studyDose: number | null,
  doseStatus?: string
): {
  rangeStartPct: number
  rangeWidthPct: number
  ourDosePct: number
  statusCopy: string
} {
  if (!studyDose || !amount || studyDose <= 0) {
    return {
      rangeStartPct: 40,
      rangeWidthPct: 44,
      ourDosePct: 40,
      statusCopy: "MATCHES THE RESEARCH DOSE",
    }
  }
  const ratio = amount / studyDose
  if (ratio < 0.85 || doseStatus === "below") {
    return {
      rangeStartPct: 46,
      rangeWidthPct: 42,
      ourDosePct: Math.max(12, Math.round(46 * ratio)),
      statusCopy: "BELOW THE TYPICAL STUDIED DOSE",
    }
  }
  return {
    rangeStartPct: 38,
    rangeWidthPct: 46,
    ourDosePct: Math.min(82, Math.max(38, Math.round(38 + (ratio - 1) * 30))),
    statusCopy:
      ratio === 1 ? "OURS MATCHES THE STUDIED LOW END" : "MATCHES THE STUDIED RANGE",
  }
}

/**
 * Builds deterministic fallback batch certificate code matching seed certificates (`HL-{SKU}-2601` / `HD-2412-07`).
 */
function buildDefaultBatchCode(handle: string, sku?: string | null): string {
  if (handle === "magnesium-glycinate") {
    return "HD-2412-07"
  }
  if (sku) {
    return `HL-${sku.replace(/[^A-Za-z0-9]/g, "")}-2601`
  }
  const prefix = handle
    .split("-")
    .map((p) => p[0]?.toUpperCase() ?? "H")
    .join("")
    .slice(0, 4)
  return `HL-${prefix}-2601`
}

/**
 * Formats serving direction badge cleanly from ShopProductItem format and servings.
 */
function buildDefaultBadges(product: ShopProductItem): string[] {
  const badges: string[] = []
  if (product.dietTags.includes("vegan")) {
    badges.push("VEGAN")
  }
  if (product.dietTags.includes("gluten-free")) {
    badges.push("GLUTEN-FREE")
  }
  badges.push("NON-GMO")

  if (product.formatCategory === "capsule") {
    badges.push("2 CAPSULES A DAY")
  } else if (product.formatCategory === "powder") {
    badges.push("1 SCOOP A DAY")
  } else if (product.formatCategory === "softgel") {
    badges.push("1–2 SOFTGELS A DAY")
  } else if (product.formatCategory === "gummy") {
    badges.push("2 GUMMIES A DAY")
  } else if (product.formatCategory === "lozenge") {
    badges.push("1 LOZENGE AS NEEDED")
  } else {
    badges.push("DAILY TOPICAL")
  }

  return badges
}

/**
 * Selects 2 complementary routine products for the "Pairs well with" section.
 */
function selectPairsWellWith(
  target: ShopProductItem,
  catalog: ShopProductItem[]
): ShopProductItem[] {
  if (target.handle === "magnesium-glycinate") {
    const glycine = catalog.find((p) => p.handle === "glycine-sleep-powder")
    const ashwagandha = catalog.find((p) => p.handle === "ashwagandha-root")
    const fixed = [glycine, ashwagandha].filter(
      (item): item is ShopProductItem => Boolean(item)
    )
    if (fixed.length === 2) {
      return fixed
    }
  }

  const others = catalog.filter((p) => p.handle !== target.handle)
  const sameGoal = others.find((p) => p.goalSlug === target.goalSlug)
  const crossGoal =
    others.find(
      (p) =>
        p.goalSlug !== target.goalSlug &&
        p.handle !== sameGoal?.handle &&
        (p.thumbnail.includes("/product-") || p.grade !== "C")
    ) ?? others.find((p) => p.handle !== sameGoal?.handle)

  return [sameGoal, crossGoal]
    .filter((item): item is ShopProductItem => Boolean(item))
    .slice(0, 2)
}

type BackendFormulaResponse = {
  product?: {
    id?: string
    sku?: string | null
    format?: string | null
    lead_grade?: string | null
    benefit_claim?: string | null
    how_to_take?: string | null
    safety_tags?: string[]
  }
  formula_lines?: Array<{
    amount_per_serving: number
    unit: string
    form_used?: string | null
    study_dose?: number | null
    study_dose_pct?: number | null
    dose_status?: string
    is_lead?: boolean
    ingredient?: {
      slug?: string
      name?: string
      form?: string
      why_form?: string | null
      description?: string | null
      safety_notes?: string | null
    } | null
  }>
  latest_certificate?: {
    batch_code?: string
  } | null
}

/**
 * Fetches complete PDP data for `/products/[handle]`, combining Medusa product & formula
 * endpoints when online with rich deterministic clinical fallbacks for all 40 products.
 */
export async function fetchPdpProductDetail(
  handle: string
): Promise<PdpProductDetail | null> {
  const normalizedHandle = handle.trim().toLowerCase()
  const catalog = await fetchShopCatalog()
  const product = catalog.find(
    (item) => item.handle.toLowerCase() === normalizedHandle
  )
  if (!product) {
    return null
  }

  const exact = EXACT_PDP_FALLBACKS[product.handle]
  const goalDefaults =
    DEFAULT_GOAL_CLINICAL[product.goalSlug] ?? DEFAULT_GOAL_CLINICAL.sleep
  const goal = resolveHealthGoal(product.goalSlug)

  let gallery = exact?.gallery ? [...exact.gallery] : [product.thumbnail]
  while (gallery.length < 3) {
    gallery.push(product.thumbnail)
  }

  let tagline = exact?.tagline ?? product.doseSummary
  let leadTitle = exact?.leadTitle ?? product.title
  let ourDoseLabel =
    exact?.ourDoseLabel ??
    (product.doseSummary.split("+")[0]?.trim() || "1 SERVING")
  let studiedRangeLabel =
    exact?.studiedRangeLabel ?? goalDefaults.studiedRange
  let doseSummaryStatus =
    exact?.doseSummaryStatus ?? "OURS MATCHES THE STUDIED DOSE"
  let rangeStartPct = exact?.rangeStartPct ?? 40
  let rangeWidthPct = exact?.rangeWidthPct ?? 45
  let ourDosePct = exact?.ourDosePct ?? 40

  let whatItIs =
    exact?.whatItIs ??
    `${ourDoseLabel} formulated for ${goal.label.toLowerCase()}, presented with full label transparency.`
  let keyBenefits =
    exact?.keyBenefits ??
    `Supports ${goal.label.toLowerCase()} · Clear active dosing · Independent batch testing`
  const whoItsFor = exact?.whoItsFor ?? goalDefaults.whoItsFor
  let howToUse = exact?.howToUse ?? goalDefaults.howToUse
  let whyThisForm = exact?.whyThisForm ?? goalDefaults.whyThisForm
  const whatToExpect = exact?.whatToExpect ?? goalDefaults.whatToExpect
  let ingredients: PdpIngredientLink[] = exact?.ingredients ?? [
    { name: leadTitle, slug: null },
  ]
  const evidenceSummary =
    exact?.evidenceSummary ?? goalDefaults.evidenceSummary[product.grade]
  let cautionsText = exact?.cautionsText ?? goalDefaults.cautionsText
  let batchCode = exact?.batchCode ?? buildDefaultBatchCode(product.handle)
  const badges = exact?.badges ?? buildDefaultBadges(product)

  // Attempt live enrichment from Medusa backend /store/products + /formula
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (publishableKey) {
    try {
      const backendUrl = getBackendUrl()
      const headers = { "x-publishable-api-key": publishableKey }

      const prodRes = await fetch(
        `${backendUrl}/store/products?handle=${encodeURIComponent(product.handle)}&limit=1`,
        { headers, next: { revalidate: 300 } }
      )
      let resolvedId = product.id
      if (prodRes.ok) {
        const prodJson = (await prodRes.json()) as {
          products?: Array<{
            id: string
            subtitle?: string | null
            description?: string | null
            thumbnail?: string | null
            images?: Array<{ url?: string }>
            metadata?: Record<string, unknown>
          }>
        }
        const liveProduct = prodJson.products?.[0]
        if (liveProduct) {
          resolvedId = liveProduct.id
          product.id = liveProduct.id
          if (liveProduct.thumbnail) {
            product.thumbnail = liveProduct.thumbnail
          }
          if (!exact && liveProduct.description) {
            tagline = liveProduct.description
          } else if (!exact && liveProduct.subtitle) {
            tagline = liveProduct.subtitle
          }
          const liveImages = (liveProduct.images ?? [])
            .map((img) => img.url)
            .filter((url): url is string => Boolean(url))
          if (liveImages.length >= 3) {
            gallery = liveImages.slice(0, 3)
          } else if (liveImages.length > 0 && !exact?.gallery) {
            gallery = [liveImages[0], ...liveImages.slice(1)]
            while (gallery.length < 3) {
              gallery.push(liveImages[0])
            }
          }
        }
      }

      if (!resolvedId.startsWith("prod_seed_")) {
        const formulaRes = await fetch(
          `${backendUrl}/store/products/${encodeURIComponent(resolvedId)}/formula`,
          { headers, next: { revalidate: 300 } }
        )
        if (formulaRes.ok) {
          const formulaJson =
            (await formulaRes.json()) as BackendFormulaResponse
          if (formulaJson.product?.benefit_claim && !exact) {
            keyBenefits = formulaJson.product.benefit_claim
          }
          if (formulaJson.product?.how_to_take && !exact) {
            howToUse = formulaJson.product.how_to_take
          }
          if (formulaJson.latest_certificate?.batch_code && !exact) {
            batchCode = formulaJson.latest_certificate.batch_code
          }
          const lines = formulaJson.formula_lines ?? []
          const leadLine = lines.find((line) => line.is_lead) ?? lines[0]
          if (leadLine && !exact) {
            const ing = leadLine.ingredient
            leadTitle = ing?.name
              ? `${ing.name}${leadLine.form_used ? ` (${leadLine.form_used.toLowerCase()})` : ""}`
              : product.title
            ourDoseLabel = `${leadLine.amount_per_serving} ${leadLine.unit}`
            if (leadLine.study_dose) {
              studiedRangeLabel = `${leadLine.study_dose} ${leadLine.unit.toUpperCase()} A DAY`
            }
            const coords = buildDoseBarCoords(
              leadLine.amount_per_serving,
              leadLine.study_dose ?? null,
              leadLine.dose_status
            )
            rangeStartPct = coords.rangeStartPct
            rangeWidthPct = coords.rangeWidthPct
            ourDosePct = coords.ourDosePct
            doseSummaryStatus = coords.statusCopy
            if (ing?.why_form) {
              whyThisForm = ing.why_form
            }
            if (ing?.description) {
              whatItIs = `${ourDoseLabel} of ${ing.name ?? product.title} (${leadLine.form_used ?? ing.form ?? "clinical grade"}). ${ing.description}`
            }
            if (ing?.safety_notes) {
              cautionsText = ing.safety_notes
            }
          }
          if (lines.length > 0 && !exact) {
            ingredients = lines.map((line) => ({
              name: line.ingredient?.name ?? "Supporting excipient",
              slug: line.ingredient?.slug ?? null,
            }))
          }
        }
      }
    } catch {
      // Fall back silently to static catalog clinical profile when offline
    }
  }

  const subscribeDailyUsd = Number(
    (product.subscribedUsd / Math.max(1, product.servings)).toFixed(2)
  )

  return {
    product,
    gallery,
    tagline,
    subscribeDailyUsd,
    attributeBadges: badges,
    doseComparison: {
      leadTitle,
      ourDoseLabel,
      rangeStartPct,
      rangeWidthPct,
      ourDosePct,
      helperText: `STUDIED: ${studiedRangeLabel} · ${doseSummaryStatus}`,
    },
    facts: {
      whatItIs,
      keyBenefits,
      whoItsFor,
      howToUse,
      whyThisForm,
      whatToExpect,
      ingredients,
    },
    evidenceSummary,
    cautionsText,
    batchCode,
    pairsWellWith: selectPairsWellWith(product, catalog),
    faqs: exact?.faqs ?? goalDefaults.faqs,
  }
}
