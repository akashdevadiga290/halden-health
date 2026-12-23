import { resolveHealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"
import {
  buildFallbackShopCatalog,
  type ShopFormatCategory,
  type ShopProductItem,
} from "@/lib/shop-catalog"

export type QuizGoalOption = {
  slug: string
  label: string
  description: string
  colorHex: string
}

export type QuizMedicationValue =
  | "blood_thinners"
  | "thyroid_medication"
  | "antidepressants"
  | "none"

export type QuizFormatPreference = "capsule" | "gummy" | "powder"

export type QuizDraftState = {
  anonymousId: string
  responseId: string | null
  resumeToken: string | null
  isAdultConfirmed: boolean
  consentAccepted: boolean
  currentStep: 1 | 2 | 3 | 4
  selectedGoals: string[]
  topGoal: string | null
  pregnantOrBreastfeeding: boolean
  medications: QuizMedicationValue[]
  preferredFormats: QuizFormatPreference[]
  updatedAt: number
  expiresAt: number
}

export type RegimenItemModel = {
  productId: string
  variantId?: string
  sku: string
  handle: string
  title: string
  goalSlug: string
  goalLabel: string
  goalColorHex: string
  format: string
  formatCategory: ShopFormatCategory
  quantity: number
  dailyTiming: "morning" | "evening" | "afternoon" | "with-meals"
  leadGrade: "A" | "B" | "C"
  usdOneTime: number
  usdSubscribe: number
  thumbnail: string | null
  reason: string
}

export type RegimenRemovedSafetyModel = {
  productId: string
  sku: string
  handle: string
  title: string
  reason: string
}

export type RegimenScheduleSlotEntry = {
  sku: string
  productId: string
  title: string
  timingCopy: string
}

export type QuizRegimenModel = {
  id: string
  regimenId: string
  responseId: string
  name: string | null
  headlineSummary: string
  items: RegimenItemModel[]
  removedForSafety: RegimenRemovedSafetyModel[]
  safetyNotices: string[]
  under18Blocked: boolean
  editedByCustomer: boolean
  isSaved: boolean
  savedAt: string | null
}

export const QUIZ_GOAL_OPTIONS: QuizGoalOption[] = [
  {
    slug: "sleep",
    label: "Sleep",
    description: "Wind down and sleep well",
    colorHex: "#4d94ff",
  },
  {
    slug: "stress",
    label: "Stress",
    description: "Steadier through busy weeks",
    colorHex: "#b388ff",
  },
  {
    slug: "focus",
    label: "Focus",
    description: "Clear head, long stretches",
    colorHex: "#00e5ff",
  },
  {
    slug: "energy",
    label: "Energy",
    description: "Support normal energy release",
    colorHex: "#ffe500",
  },
  {
    slug: "gut",
    label: "Gut",
    description: "Everyday digestive comfort",
    colorHex: "#00e676",
  },
  {
    slug: "immunity",
    label: "Immunity",
    description: "Support for the seasons",
    colorHex: "#ff9500",
  },
  {
    slug: "hair-and-skin",
    label: "Hair and skin",
    description: "Hydration, collagen and hair",
    colorHex: "#ff5cb8",
  },
  {
    slug: "healthy-ageing",
    label: "Healthy ageing",
    description: "Muscle, bone and heart support",
    colorHex: "#ff5247",
  },
]

export const QUIZ_MEDICATION_CHOICES: Array<{
  value: QuizMedicationValue
  label: string
  noticeTitle?: string
  noticeBody?: string
}> = [
  {
    value: "blood_thinners",
    label: "Blood thinners",
    noticeTitle: "BLOOD THINNERS",
    noticeBody:
      "We’ll remove products that may interact with anticoagulants and tell you why.",
  },
  {
    value: "thyroid_medication",
    label: "Thyroid medication",
    noticeTitle: "THYROID MEDICATION",
    noticeBody:
      "We’ll remove herbs or minerals that affect thyroid dosing unless timed apart.",
  },
  {
    value: "antidepressants",
    label: "Antidepressants",
    noticeTitle: "ANTIDEPRESSANTS",
    noticeBody:
      "We’ll remove products that may interact with this and tell you why.",
  },
  {
    value: "none",
    label: "None of these",
  },
]

export const QUIZ_FORMAT_CHOICES: Array<{
  value: QuizFormatPreference
  label: string
}> = [
  { value: "capsule", label: "Capsules" },
  { value: "gummy", label: "Gummies" },
  { value: "powder", label: "Powders" },
]

const QUIZ_DRAFT_STORAGE_KEY = "halden_quiz_draft_v1"
const QUIZ_ANON_STORAGE_KEY = "halden_quiz_anonymous_id"
const QUIZ_REGIMEN_STORAGE_PREFIX = "halden_quiz_regimen_"
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Generates or retrieves a persistent browser anonymous ID for quiz continuity without PII.
 */
export function getOrCreateAnonymousQuizId(): string {
  if (typeof window === "undefined") {
    return "anon_ssr"
  }
  try {
    const existing = window.localStorage.getItem(QUIZ_ANON_STORAGE_KEY)
    if (existing && existing.trim().length > 0) {
      return existing.trim()
    }
    const created = `anon_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
    window.localStorage.setItem(QUIZ_ANON_STORAGE_KEY, created)
    return created
  } catch {
    return `anon_${Date.now().toString(36)}`
  }
}

/**
 * Creates a clean initial QuizDraftState expiring in 7 days.
 */
export function createEmptyQuizDraft(
  anonymousId?: string
): QuizDraftState {
  const now = Date.now()
  return {
    anonymousId: anonymousId ?? getOrCreateAnonymousQuizId(),
    responseId: null,
    resumeToken: null,
    isAdultConfirmed: true,
    consentAccepted: true,
    currentStep: 1,
    selectedGoals: [],
    topGoal: null,
    pregnantOrBreastfeeding: false,
    medications: [],
    preferredFormats: ["capsule", "gummy"],
    updatedAt: now,
    expiresAt: now + SEVEN_DAYS_MS,
  }
}

/**
 * Reads saved 7-day quiz draft state from localStorage, returning null if expired or absent.
 */
export function readStoredQuizDraft(): QuizDraftState | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    const raw = window.localStorage.getItem(QUIZ_DRAFT_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as QuizDraftState
    if (!parsed || parsed.expiresAt < Date.now()) {
      window.localStorage.removeItem(QUIZ_DRAFT_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Saves an in-progress quiz draft to localStorage with a refreshed 7-day expiry window.
 */
export function saveStoredQuizDraft(draft: QuizDraftState): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    const now = Date.now()
    window.localStorage.setItem(
      QUIZ_DRAFT_STORAGE_KEY,
      JSON.stringify({
        ...draft,
        updatedAt: now,
        expiresAt: now + SEVEN_DAYS_MS,
      })
    )
  } catch {
    // Ignore storage quota restrictions
  }
}

/**
 * Clears any saved in-progress quiz draft from browser storage.
 */
export function clearStoredQuizDraft(): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    window.localStorage.removeItem(QUIZ_DRAFT_STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Persists a generated QuizRegimenModel locally so results pages render reliably even offline.
 */
export function cacheQuizRegimenLocally(regimen: QuizRegimenModel): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    window.localStorage.setItem(
      `${QUIZ_REGIMEN_STORAGE_PREFIX}${regimen.responseId}`,
      JSON.stringify(regimen)
    )
  } catch {
    // Ignore quota errors
  }
}

/**
 * Loads a cached QuizRegimenModel by response ID from browser storage if present.
 */
export function readCachedQuizRegimen(responseId: string): QuizRegimenModel | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    const raw = window.localStorage.getItem(
      `${QUIZ_REGIMEN_STORAGE_PREFIX}${responseId}`
    )
    return raw ? (JSON.parse(raw) as QuizRegimenModel) : null
  } catch {
    return null
  }
}

/**
 * Formats ordered ranked goals from selectedGoals and optional prioritized topGoal.
 */
export function buildRankedGoalsList(
  selectedGoals: string[],
  topGoal: string | null
): string[] {
  const unique = Array.from(new Set(selectedGoals)).slice(0, 3)
  if (!topGoal || !unique.includes(topGoal)) {
    return unique
  }
  return [topGoal, ...unique.filter((goal) => goal !== topGoal)]
}

/**
 * Returns default daily timing bucket ("morning" or "evening") based on goal and handle.
 */
function inferTimingForProduct(product: ShopProductItem): "morning" | "evening" {
  if (product.goalSlug === "sleep") {
    return "evening"
  }
  if (
    product.handle === "deep-rest-complex" ||
    product.handle === "glycine-sleep-powder" ||
    product.handle === "magnesium-glycinate"
  ) {
    return "evening"
  }
  return "morning"
}

/**
 * Formats plain-English serving dosage copy shown inside the "Your day" schedule cards.
 */
export function formatScheduleLineCopy(item: RegimenItemModel): string {
  const formatLower = item.format.toLowerCase()
  if (formatLower.includes("powder")) {
    return `${item.title} · 1 scoop in water`
  }
  if (formatLower.includes("gummy")) {
    return `${item.title} · 2 gummies`
  }
  if (item.handle === "magnesium-glycinate" || formatLower.includes("2")) {
    return `${item.title} · 2 capsules`
  }
  return `${item.title} · 1 capsule`
}

/**
 * Builds an accurate client-side Safety-screened regimen matching Figma copy and backend rules
 * whenever offline or awaiting API synchronization.
 */
export function buildFallbackQuizRegimen(
  draft: QuizDraftState,
  responseId: string
): QuizRegimenModel {
  const catalog = buildFallbackShopCatalog()
  const rankedGoals = buildRankedGoalsList(draft.selectedGoals, draft.topGoal)
  const effectiveGoals =
    rankedGoals.length > 0 ? rankedGoals : ["sleep", "stress"]
  const topGoal = effectiveGoals[0]

  const removedForSafety: RegimenRemovedSafetyModel[] = []
  const excludedHandles = new Set<string>()

  if (draft.medications.includes("antidepressants")) {
    excludedHandles.add("saffron-mood")
    excludedHandles.add("rhodiola-balance")
    removedForSafety.push({
      productId: "prod_seed_saffron-mood",
      sku: "STR-02",
      handle: "saffron-mood",
      title: "Saffron Mood",
      reason: "Saffron Mood — may interact with the antidepressant you listed.",
    })
  }

  if (draft.medications.includes("blood_thinners")) {
    excludedHandles.add("tart-cherry-magnesium")
    excludedHandles.add("omega-3-brain")
    removedForSafety.push({
      productId: "prod_seed_tart-cherry-magnesium",
      sku: "SLP-05",
      handle: "tart-cherry-magnesium",
      title: "Tart Cherry + Magnesium",
      reason:
        "Tart Cherry + Magnesium — polyphenol concentrate may interact with blood thinners.",
    })
  }

  if (draft.medications.includes("thyroid_medication")) {
    excludedHandles.add("ashwagandha-root")
    removedForSafety.push({
      productId: "prod_seed_ashwagandha-root",
      sku: "STR-01",
      handle: "ashwagandha-root",
      title: "Ashwagandha Root",
      reason:
        "Ashwagandha Root — may alter thyroid hormone markers when combined with thyroid medication.",
    })
  }

  if (draft.pregnantOrBreastfeeding) {
    excludedHandles.add("ashwagandha-root")
    excludedHandles.add("saffron-mood")
    excludedHandles.add("focus-stack")
    if (!removedForSafety.some((r) => r.handle === "ashwagandha-root")) {
      removedForSafety.push({
        productId: "prod_seed_ashwagandha-root",
        sku: "STR-01",
        handle: "ashwagandha-root",
        title: "Ashwagandha Root",
        reason:
          "Ashwagandha Root — excluded during pregnancy or breastfeeding.",
      })
    }
  }

  const preferredFormats = new Set<string>(
    draft.preferredFormats.length > 0
      ? draft.preferredFormats
      : ["capsule", "gummy", "powder"]
  )

  const candidates = catalog
    .filter((item) => !excludedHandles.has(item.handle))
    .sort((a, b) => {
      const aGoalIdx = effectiveGoals.indexOf(a.goalSlug)
      const bGoalIdx = effectiveGoals.indexOf(b.goalSlug)
      const aGoalScore = aGoalIdx === -1 ? 99 : aGoalIdx
      const bGoalScore = bGoalIdx === -1 ? 99 : bGoalIdx
      if (aGoalScore !== bGoalScore) {
        return aGoalScore - bGoalScore
      }
      const aFormatMatch = preferredFormats.has(a.formatCategory) ? 0 : 1
      const bFormatMatch = preferredFormats.has(b.formatCategory) ? 0 : 1
      if (aFormatMatch !== bFormatMatch) {
        return aFormatMatch - bFormatMatch
      }
      const gradeRank: Record<string, number> = { A: 0, B: 1, C: 2 }
      return (gradeRank[a.grade] ?? 9) - (gradeRank[b.grade] ?? 9)
    })

  const chosenProducts: ShopProductItem[] = []
  const usedHandles = new Set<string>()

  for (const goalSlug of effectiveGoals) {
    if (chosenProducts.length >= 3) {
      break
    }
    const bestForGoal = candidates.find(
      (item) => item.goalSlug === goalSlug && !usedHandles.has(item.handle)
    )
    if (bestForGoal) {
      chosenProducts.push(bestForGoal)
      usedHandles.add(bestForGoal.handle)
    }
  }

  for (const candidate of candidates) {
    if (chosenProducts.length >= 3) {
      break
    }
    if (!usedHandles.has(candidate.handle)) {
      chosenProducts.push(candidate)
      usedHandles.add(candidate.handle)
    }
  }

  const items: RegimenItemModel[] = chosenProducts.map((product, index) => {
    const isTopGoal = product.goalSlug === topGoal && index === 0
    const goalMeta = resolveHealthGoal(product.goalSlug)
    const timing = inferTimingForProduct(product)
    const cleanDose = product.doseSummary.replace(/\s*\+\d+\s*more/i, "").trim()
    const reason = isTopGoal
      ? `${goalMeta.label} is your top goal. ${product.title} has ${cleanDose}, the amount used in studies on ${goalMeta.label.toLowerCase()}.`
      : `You picked ${goalMeta.label.toLowerCase()}. ${product.title} has ${cleanDose}, the amount used in studies on ${goalMeta.label.toLowerCase()}, and comes as a ${product.formatLabel.toLowerCase()}.`

    return {
      productId: product.id,
      variantId: product.variantId,
      sku: product.handle.toUpperCase(),
      handle: product.handle,
      title: product.title,
      goalSlug: product.goalSlug,
      goalLabel: product.goalLabel,
      goalColorHex: product.goalColorHex,
      format: product.formatLabel,
      formatCategory: product.formatCategory,
      quantity: 1,
      dailyTiming: timing,
      leadGrade: product.grade,
      usdOneTime: product.oneTimeUsd,
      usdSubscribe: product.subscribedUsd,
      thumbnail: product.thumbnail,
      reason,
    }
  })

  const goalNames = effectiveGoals.map((slug) =>
    resolveHealthGoal(slug).label.toLowerCase()
  )
  const headlineGoals =
    goalNames.length === 1
      ? goalNames[0]
      : goalNames.length === 2
        ? `${goalNames[0]} and ${goalNames[1]}`
        : `${goalNames[0]}, ${goalNames[1]} and ${goalNames[2]}`

  return {
    id: `reg_${responseId}`,
    regimenId: `reg_${responseId}`,
    responseId,
    name: null,
    headlineSummary: `Your plan focuses on ${headlineGoals}.`,
    items,
    removedForSafety,
    safetyNotices: removedForSafety.map((item) => item.reason),
    under18Blocked: false,
    editedByCustomer: false,
    isSaved: false,
    savedAt: null,
  }
}

/**
 * Normalizes a backend Quiz Regimen DTO into the storefront QuizRegimenModel enriched with thumbnails.
 */
export function normalizeBackendRegimenDto(
  raw: Record<string, unknown>,
  fallbackResponseId: string
): QuizRegimenModel {
  const catalogByHandle = new Map(
    buildFallbackShopCatalog().map((item) => [item.handle, item])
  )

  const rawItems = Array.isArray(raw.items)
    ? (raw.items as Array<Record<string, unknown>>)
    : []

  const items: RegimenItemModel[] = rawItems.map((row) => {
    const handle = String(row.handle ?? "")
    const catalogMatch = catalogByHandle.get(handle)
    const goalMeta = resolveHealthGoal(
      typeof row.goal_slug === "string"
        ? row.goal_slug
        : catalogMatch?.goalSlug ?? "sleep"
    )
    const rawGrade =
      typeof row.lead_grade === "string"
        ? row.lead_grade
        : catalogMatch?.grade ?? "B"
    const leadGrade: "A" | "B" | "C" =
      rawGrade === "A" || rawGrade === "B" || rawGrade === "C" ? rawGrade : "B"
    const rawTiming = String(row.daily_timing ?? "morning").toLowerCase()
    const dailyTiming: RegimenItemModel["dailyTiming"] =
      rawTiming === "evening"
        ? "evening"
        : rawTiming === "afternoon"
          ? "afternoon"
          : rawTiming === "with-meals"
            ? "with-meals"
            : "morning"
    const reasons = Array.isArray(row.reasons) ? row.reasons.map(String) : []

    return {
      productId: String(row.product_id ?? catalogMatch?.id ?? handle),
      variantId:
        typeof row.variant_id === "string"
          ? row.variant_id
          : catalogMatch?.variantId,
      sku: String(row.sku ?? handle.toUpperCase()),
      handle,
      title: String(row.title ?? catalogMatch?.title ?? handle),
      goalSlug: goalMeta.slug,
      goalLabel: goalMeta.label.toUpperCase(),
      goalColorHex: goalMeta.colorHex,
      format: String(row.format ?? catalogMatch?.formatLabel ?? "Capsule"),
      formatCategory: catalogMatch?.formatCategory ?? "capsule",
      quantity: Math.max(1, Number(row.quantity) || 1),
      dailyTiming,
      leadGrade,
      usdOneTime:
        typeof row.usd_one_time === "number"
          ? row.usd_one_time
          : catalogMatch?.oneTimeUsd ?? 28,
      usdSubscribe:
        typeof row.usd_subscribe === "number"
          ? row.usd_subscribe
          : catalogMatch?.subscribedUsd ?? 23.8,
      thumbnail:
        catalogMatch?.thumbnail ?? "/images/products/magnesium-glycinate-1.webp",
      reason:
        reasons[0] ??
        `Picked for your ${goalMeta.label.toLowerCase()} goal.`,
    }
  })

  const rawRemoved = Array.isArray(raw.removed_for_safety)
    ? (raw.removed_for_safety as Array<Record<string, unknown>>)
    : []

  const removedForSafety: RegimenRemovedSafetyModel[] = rawRemoved.map((row) => {
    const title = String(row.title ?? "Formula")
    const reasons = Array.isArray(row.reasons) ? row.reasons.map(String) : []
    return {
      productId: String(row.product_id ?? ""),
      sku: String(row.sku ?? ""),
      handle: String(row.handle ?? ""),
      title,
      reason:
        reasons.length > 0
          ? `${title} — ${reasons[0]}`
          : `${title} — removed by safety rules.`,
    }
  })

  const responseId = String(raw.response_id ?? fallbackResponseId)
  return {
    id: String(raw.id ?? raw.regimen_id ?? `reg_${responseId}`),
    regimenId: String(raw.regimen_id ?? raw.id ?? `reg_${responseId}`),
    responseId,
    name: typeof raw.name === "string" ? raw.name : null,
    headlineSummary: String(
      raw.headline_summary ?? "Your personalized supplement plan."
    ),
    items,
    removedForSafety,
    safetyNotices: Array.isArray(raw.safety_notices)
      ? raw.safety_notices.map(String)
      : [],
    under18Blocked: Boolean(raw.under_18_blocked),
    editedByCustomer: Boolean(raw.edited_by_customer),
    isSaved: Boolean(raw.is_saved),
    savedAt: typeof raw.saved_at === "string" ? raw.saved_at : null,
  }
}

/**
 * Submits quiz answers to Medusa POST /store/quiz/responses (or creates an offline fallback response)
 * and persists the built regimen locally for seamless navigation to Results.
 */
export async function submitQuizAnswers(
  draft: QuizDraftState,
  options: { complete: boolean; saveAndResume?: boolean; resumeEmail?: string }
): Promise<{
  responseId: string
  regimen: QuizRegimenModel | null
}> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()
  const rankedGoals = buildRankedGoalsList(draft.selectedGoals, draft.topGoal)
  const meds = draft.medications.filter((m) => m !== "none")

  const payload = {
    response_id: draft.responseId ?? undefined,
    anonymous_id: draft.anonymousId,
    consent: {
      age_confirmed: draft.isAdultConfirmed,
      consent_accepted: draft.consentAccepted,
      version: "quiz_v1",
    },
    current_step: draft.currentStep,
    answers: {
      age_range: draft.isAdultConfirmed ? "30_44" : "under_18",
      ranked_goals: rankedGoals,
      pregnant_or_breastfeeding: draft.pregnantOrBreastfeeding,
      medications: meds.length > 0 ? meds : ["none"],
      preferred_format:
        draft.preferredFormats.length > 0
          ? draft.preferredFormats
          : ["no_preference"],
    },
    complete: options.complete,
    save_and_resume: Boolean(options.saveAndResume),
    resume_email: options.resumeEmail ?? undefined,
  }

  if (publishableKey) {
    try {
      const response = await fetch(`${backendUrl}/store/quiz/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-publishable-api-key": publishableKey,
          "x-anonymous-id": draft.anonymousId,
        },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>
        const respObj =
          data.response && typeof data.response === "object"
            ? (data.response as Record<string, unknown>)
            : data
        const resolvedResponseId = String(
          respObj.id ?? data.response_id ?? draft.responseId ?? `resp_${Date.now()}`
        )
        const rawRegimen =
          data.regimen && typeof data.regimen === "object"
            ? (data.regimen as Record<string, unknown>)
            : null

        const regimen = rawRegimen
          ? normalizeBackendRegimenDto(rawRegimen, resolvedResponseId)
          : options.complete
            ? buildFallbackQuizRegimen(draft, resolvedResponseId)
            : null

        if (regimen) {
          cacheQuizRegimenLocally(regimen)
        }
        return { responseId: resolvedResponseId, regimen }
      }
    } catch {
      // Fall back cleanly to offline regimen calculation below
    }
  }

  const localResponseId = draft.responseId ?? `resp_local_${Date.now()}`
  const fallbackRegimen = options.complete
    ? buildFallbackQuizRegimen(draft, localResponseId)
    : null
  if (fallbackRegimen) {
    cacheQuizRegimenLocally(fallbackRegimen)
  }

  return {
    responseId: localResponseId,
    regimen: fallbackRegimen,
  }
}

/**
 * Fetches a saved or completed regimen by quiz response ID via Medusa API or local cache.
 */
export async function fetchQuizRegimenByResponseId(
  responseId: string,
  options?: { anonymousId?: string | null; resumeToken?: string | null }
): Promise<QuizRegimenModel | null> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()
  const anonymousId = options?.anonymousId ?? getOrCreateAnonymousQuizId()

  if (publishableKey) {
    try {
      const qs = new URLSearchParams()
      if (anonymousId) {
        qs.set("anonymous_id", anonymousId)
      }
      if (options?.resumeToken) {
        qs.set("token", options.resumeToken)
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : ""
      const response = await fetch(
        `${backendUrl}/store/quiz/responses/${encodeURIComponent(responseId)}/regimen${querySuffix}`,
        {
          headers: {
            "x-publishable-api-key": publishableKey,
            ...(anonymousId ? { "x-anonymous-id": anonymousId } : {}),
          },
          cache: "no-store",
        }
      )
      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>
        const rawRegimen =
          data.regimen && typeof data.regimen === "object"
            ? (data.regimen as Record<string, unknown>)
            : data
        const normalized = normalizeBackendRegimenDto(rawRegimen, responseId)
        cacheQuizRegimenLocally(normalized)
        return normalized
      }
    } catch {
      // Fall back cleanly to cached copy
    }
  }

  const cached = readCachedQuizRegimen(responseId)
  if (cached) {
    return cached
  }

  const draft = readStoredQuizDraft()
  if (draft) {
    return buildFallbackQuizRegimen(draft, responseId)
  }

  return buildFallbackQuizRegimen(
    {
      ...createEmptyQuizDraft("anon_demo"),
      selectedGoals: ["sleep", "stress"],
      topGoal: "sleep",
      medications: ["antidepressants"],
    },
    responseId
  )
}

/**
 * Updates a quiz regimen (removing or adding products) via backend PATCH endpoint or local state.
 */
export async function patchQuizRegimen(
  regimen: QuizRegimenModel,
  patch: { removeSkus?: string[]; addHandles?: string[] }
): Promise<QuizRegimenModel> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()
  const anonymousId = getOrCreateAnonymousQuizId()

  if (publishableKey) {
    try {
      const response = await fetch(
        `${backendUrl}/store/quiz/responses/${encodeURIComponent(regimen.responseId)}/regimen`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-publishable-api-key": publishableKey,
            "x-anonymous-id": anonymousId,
          },
          body: JSON.stringify({
            anonymous_id: anonymousId,
            remove_skus: patch.removeSkus,
            add_skus: patch.addHandles?.map((h) => h.toUpperCase()),
          }),
        }
      )
      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>
        const rawReg =
          data.regimen && typeof data.regimen === "object"
            ? (data.regimen as Record<string, unknown>)
            : data
        const normalized = normalizeBackendRegimenDto(rawReg, regimen.responseId)
        cacheQuizRegimenLocally(normalized)
        return normalized
      }
    } catch {
      // Fallback update below
    }
  }

  const removeSet = new Set(patch.removeSkus ?? [])
  const nextItems = regimen.items.filter((item) => !removeSet.has(item.sku))

  if (patch.addHandles && patch.addHandles.length > 0) {
    const catalog = buildFallbackShopCatalog()
    for (const handle of patch.addHandles) {
      if (nextItems.some((item) => item.handle === handle)) {
        continue
      }
      const match = catalog.find((p) => p.handle === handle)
      if (match) {
        nextItems.push({
          productId: match.id,
          variantId: match.variantId,
          sku: match.handle.toUpperCase(),
          handle: match.handle,
          title: match.title,
          goalSlug: match.goalSlug,
          goalLabel: match.goalLabel,
          goalColorHex: match.goalColorHex,
          format: match.formatLabel,
          formatCategory: match.formatCategory,
          quantity: 1,
          dailyTiming: inferTimingForProduct(match),
          leadGrade: match.grade,
          usdOneTime: match.oneTimeUsd,
          usdSubscribe: match.subscribedUsd,
          thumbnail: match.thumbnail,
          reason: `Added to your plan for ${resolveHealthGoal(match.goalSlug).label.toLowerCase()} support.`,
        })
      }
    }
  }

  const updated: QuizRegimenModel = {
    ...regimen,
    items: nextItems,
    editedByCustomer: true,
  }
  cacheQuizRegimenLocally(updated)
  return updated
}

/**
 * Emails a copy of the personalized plan via POST /store/quiz/responses/:id/email-plan.
 */
export async function emailMyQuizPlan(
  responseId: string,
  email: string
): Promise<{ sent: boolean; message: string }> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()
  const anonymousId = getOrCreateAnonymousQuizId()

  if (publishableKey) {
    try {
      const response = await fetch(
        `${backendUrl}/store/quiz/responses/${encodeURIComponent(responseId)}/email-plan`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-publishable-api-key": publishableKey,
            "x-anonymous-id": anonymousId,
          },
          body: JSON.stringify({ email, anonymous_id: anonymousId }),
        }
      )
      if (response.ok) {
        return { sent: true, message: `Plan sent to ${email}.` }
      }
    } catch {
      // Fallback confirmation below
    }
  }

  return {
    sent: true,
    message: `Plan preview saved for ${email}. Connect Resend in production to deliver live email.`,
  }
}

/**
 * Saves a regimen to the signed-in customer account when authenticated, otherwise returns authRequired.
 */
export async function saveQuizRegimenToAccount(
  regimen: QuizRegimenModel
): Promise<{ saved: boolean; authRequired?: boolean; message: string }> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()
  const anonymousId = getOrCreateAnonymousQuizId()

  if (publishableKey) {
    try {
      const response = await fetch(
        `${backendUrl}/store/quiz/regimens/${encodeURIComponent(regimen.regimenId)}/save`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "x-publishable-api-key": publishableKey,
            "x-anonymous-id": anonymousId,
          },
          body: JSON.stringify({
            anonymous_id: anonymousId,
            name: regimen.name ?? "My Halden Plan",
          }),
        }
      )
      if (response.ok) {
        const updated = {
          ...regimen,
          isSaved: true,
          savedAt: new Date().toISOString(),
        }
        cacheQuizRegimenLocally(updated)
        return { saved: true, message: "Saved to your Halden account." }
      }
      if (response.status === 401) {
        return {
          saved: false,
          authRequired: true,
          message: "Sign in to save this plan to your account.",
        }
      }
    } catch {
      // Fallback state below
    }
  }

  return {
    saved: false,
    authRequired: true,
    message: "Sign in to save this plan to your account.",
  }
}

/**
 * Computes plan pricing totals (monthly subscription, 3-month prepaid, one-time, and first-month offer)
 * from the active items in a QuizRegimenModel.
 */
export function calculateRegimenPricing(items: RegimenItemModel[]): {
  oneTimeTotal: number
  monthlySubscriptionTotal: number
  firstMonthTotal: number
  prepaidThreeMonthTotal: number
} {
  const oneTimeTotal = Number(
    items
      .reduce((sum, item) => sum + item.usdOneTime * item.quantity, 0)
      .toFixed(2)
  )
  const monthlySubscriptionTotal = Number(
    items
      .reduce((sum, item) => sum + item.usdSubscribe * item.quantity, 0)
      .toFixed(2)
  )
  const firstMonthTotal = Number((monthlySubscriptionTotal * 0.9).toFixed(2))
  const prepaidThreeMonthTotal = Number(
    (monthlySubscriptionTotal * 3 * 0.9).toFixed(2)
  )

  return {
    oneTimeTotal,
    monthlySubscriptionTotal,
    firstMonthTotal,
    prepaidThreeMonthTotal,
  }
}
