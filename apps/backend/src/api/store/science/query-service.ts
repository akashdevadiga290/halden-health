import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { SCIENCE_MODULE } from "../../../modules/science"
import {
  computeDoseComparison,
  type default as ScienceModuleService,
} from "../../../modules/science/service"
import type {
  StoreDoseStatus,
  StoreEvidenceGradeValue,
  StoreGoalDetailResponse,
  StoreGoalRef,
  StoreGoalsListQuery,
  StoreGoalsListResponse,
  StoreProductFormulaLine,
  StoreProductFormulaResponse,
  StoreQualityCertificateResponse,
  StoreScienceGradeByGoal,
  StoreScienceIngredientDetailResponse,
  StoreScienceIngredientsListResponse,
  StoreScienceIngredientsQuery,
  StoreScienceIngredientSlugQuery,
  StoreScienceStudySummary,
} from "./validators"

const GRADE_RANK: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  UNGRADED: 3,
}

type RawGoal = {
  id: string
  slug: string
  name: string
  tagline?: string | null
  explainer?: string
  lifestyle_tips?: unknown
}

type RawIngredient = {
  id: string
  slug: string
  name: string
  form: string
  why_form?: string | null
  source: string
  description?: string | null
  upper_limit?: string | null
  safety_notes?: string | null
  allergens?: unknown
}

type RawEvidenceGrade = {
  id: string
  ingredient_id?: string
  goal_id?: string
  grade: StoreEvidenceGradeValue
  summary: string
  typical_study_dose?: number | null
  typical_study_unit?: string | null
  goal?: RawGoal | null
  ingredient?: RawIngredient | null
}

type RawStudy = {
  id: string
  ingredient_id?: string
  goal_id?: string
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: "A" | "B" | "C"
  is_demo_data: boolean
  goal?: RawGoal | null
  ingredient?: RawIngredient | null
}

type RawFormulaLine = {
  id: string
  product_id: string
  ingredient_id?: string
  amount_per_serving: number
  unit: string
  form_used?: string | null
  study_dose?: number | null
  is_lead: boolean
  display_order: number
  ingredient?: RawIngredient | null
}

type RawProductGraph = {
  id: string
  title: string
  handle: string
  thumbnail?: string | null
  status?: string | null
  metadata?: Record<string, unknown> | null
  goals?: Array<RawGoal | null> | null
}

/**
 * Safely coerces a JSON field to an array of strings.
 */
function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter((item): item is string => typeof item === "string")
}

/**
 * Reads a nullable string field out of product metadata.
 */
function metaString(
  metadata: Record<string, unknown> | null | undefined,
  key: string
): string | null {
  const val = metadata?.[key]
  return typeof val === "string" ? val : null
}

/**
 * Reads a nullable finite number out of product metadata.
 */
function metaNumber(
  metadata: Record<string, unknown> | null | undefined,
  key: string
): number | null {
  const val = metadata?.[key]
  return typeof val === "number" && Number.isFinite(val) ? val : null
}

/**
 * Returns numeric rank for evidence grades so grade A sorts before B, C, and UNGRADED.
 */
function gradeRank(grade: string | null | undefined): number {
  if (!grade) {
    return 99
  }
  return GRADE_RANK[grade] ?? 99
}

/**
 * Maps a raw Goal record into a lightweight StoreGoalRef.
 */
function toGoalRef(goal: RawGoal | null | undefined): StoreGoalRef | null {
  if (!goal) {
    return null
  }
  return {
    id: goal.id,
    slug: goal.slug,
    name: goal.name,
    tagline: goal.tagline ?? null,
  }
}

/**
 * Maps a raw EvidenceGrade record into the normalized StoreScienceGradeByGoal shape.
 */
function toGradeByGoal(row: RawEvidenceGrade): StoreScienceGradeByGoal {
  return {
    id: row.id,
    grade: row.grade,
    summary: row.summary,
    typical_study_dose: row.typical_study_dose ?? null,
    typical_study_unit: row.typical_study_unit ?? null,
    goal: toGoalRef(row.goal),
  }
}

/**
 * Maps a raw Study record into the normalized StoreScienceStudySummary shape.
 */
function toStudySummary(row: RawStudy): StoreScienceStudySummary {
  return {
    id: row.id,
    title: row.title,
    journal: row.journal,
    year: row.year,
    participants: row.participants,
    weeks: row.weeks,
    outcome: row.outcome,
    grade: row.grade,
    is_demo_data: row.is_demo_data,
    goal: toGoalRef(row.goal),
  }
}

/**
 * Determines the highest evidence grade across an ingredient's goal grades.
 */
function resolveBestGrade(
  grades: StoreScienceGradeByGoal[]
): StoreEvidenceGradeValue {
  if (grades.length === 0) {
    return "UNGRADED"
  }
  const sorted = [...grades].sort(
    (a, b) => gradeRank(a.grade) - gradeRank(b.grade)
  )
  return sorted[0].grade
}

/**
 * Classifies dose completeness against study benchmarks for storefront rendering.
 */
function resolveDoseStatus(
  studyDosePct: number | null,
  isUnderDosed: boolean
): StoreDoseStatus {
  if (studyDosePct === null) {
    return "no_study_dose"
  }
  return isUnderDosed ? "under_dosed" : "at_or_above_study_dose"
}

/**
 * Lists paginated Science ingredients with goal evidence grades, study counts, and safety notes.
 */
export async function listStoreIngredients(
  container: MedusaContainer,
  queryParams: StoreScienceIngredientsQuery
): Promise<StoreScienceIngredientsListResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const limit = Math.min(Math.max(queryParams.limit ?? 50, 1), 50)
  const offset = Math.max(queryParams.offset ?? 0, 0)
  const searchTerm = queryParams.q?.trim().toLowerCase()
  const goalSlug = queryParams.goal?.trim().toLowerCase()
  const gradeFilter = queryParams.grade

  let allowedIngredientIds: Set<string> | null = null

  if (goalSlug || gradeFilter) {
    let targetGoalId: string | undefined
    if (goalSlug) {
      const goals = await science.listGoals({ slug: goalSlug }, { take: 1 })
      if (goals.length === 0) {
        return { ingredients: [], count: 0, limit, offset }
      }
      targetGoalId = goals[0].id
    }

    const gradeRows = (await science.listEvidenceGrades(
      {
        ...(targetGoalId ? { goal_id: targetGoalId } : {}),
        ...(gradeFilter ? { grade: gradeFilter } : {}),
      },
      { take: 500 }
    )) as unknown as RawEvidenceGrade[]

    allowedIngredientIds = new Set(
      gradeRows
        .map((row) => row.ingredient_id)
        .filter((id): id is string => Boolean(id))
    )

    if (allowedIngredientIds.size === 0) {
      return { ingredients: [], count: 0, limit, offset }
    }
  }

  const allIngredients = (await science.listIngredients(
    {},
    { order: { name: "ASC" }, take: 500 }
  )) as unknown as RawIngredient[]

  const filtered = allIngredients.filter((ing) => {
    if (allowedIngredientIds && !allowedIngredientIds.has(ing.id)) {
      return false
    }
    if (searchTerm) {
      const haystack = [ing.name, ing.slug, ing.form, ing.source]
        .join(" ")
        .toLowerCase()
      if (!haystack.includes(searchTerm)) {
        return false
      }
    }
    return true
  })

  const totalCount = filtered.length
  const pageItems = filtered.slice(offset, offset + limit)
  const pageIds = pageItems.map((item) => item.id)

  if (pageIds.length === 0) {
    return { ingredients: [], count: totalCount, limit, offset }
  }

  const [allGrades, allStudies] = await Promise.all([
    science.listEvidenceGrades(
      { ingredient_id: pageIds },
      { relations: ["goal"], take: 1000 }
    ) as unknown as Promise<RawEvidenceGrade[]>,
    science.listStudies(
      { ingredient_id: pageIds },
      { relations: ["goal"], take: 1000 }
    ) as unknown as Promise<RawStudy[]>,
  ])

  const gradesByIngredient = new Map<string, StoreScienceGradeByGoal[]>()
  for (const row of allGrades) {
    const ingId = row.ingredient_id
    if (!ingId) {
      continue
    }
    const list = gradesByIngredient.get(ingId) ?? []
    list.push(toGradeByGoal(row))
    gradesByIngredient.set(ingId, list)
  }

  const studyCountByIngredient = new Map<string, number>()
  for (const study of allStudies) {
    const ingId = study.ingredient_id
    if (!ingId) {
      continue
    }
    studyCountByIngredient.set(
      ingId,
      (studyCountByIngredient.get(ingId) ?? 0) + 1
    )
  }

  const ingredients = pageItems.map((ing) => {
    const grades = [...(gradesByIngredient.get(ing.id) ?? [])].sort(
      (a, b) =>
        gradeRank(a.grade) - gradeRank(b.grade) ||
        (a.goal?.name ?? "").localeCompare(b.goal?.name ?? "")
    )
    return {
      id: ing.id,
      slug: ing.slug,
      name: ing.name,
      form: ing.form,
      why_form: ing.why_form ?? null,
      source: ing.source,
      description: ing.description ?? null,
      best_grade: resolveBestGrade(grades),
      study_count: studyCountByIngredient.get(ing.id) ?? 0,
      grades_by_goal: grades,
      safety: {
        upper_limit: ing.upper_limit ?? null,
        safety_notes: ing.safety_notes ?? null,
        allergens: toStringArray(ing.allergens),
      },
    }
  })

  return {
    ingredients,
    count: totalCount,
    limit,
    offset,
  }
}

/**
 * Retrieves full Storefront ingredient detail by slug: grades by goal, mock studies,
 * safety profile, and all published products containing it with dose comparisons.
 */
export async function retrieveStoreIngredientBySlug(
  container: MedusaContainer,
  slug: string,
  queryParams: StoreScienceIngredientSlugQuery = {}
): Promise<StoreScienceIngredientDetailResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  let matches = (await science.listIngredients(
    { slug },
    { take: 1 }
  )) as unknown as RawIngredient[]

  if (matches.length === 0 && slug.startsWith("ing_")) {
    matches = (await science.listIngredients(
      { id: slug },
      { take: 1 }
    )) as unknown as RawIngredient[]
  }

  const ingredient = matches[0]
  if (!ingredient) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Ingredient "${slug}" was not found.`
    )
  }

  const [rawGrades, rawStudies, rawFormulaLines] = await Promise.all([
    science.listEvidenceGrades(
      { ingredient_id: ingredient.id },
      { relations: ["goal"], take: 200 }
    ) as unknown as Promise<RawEvidenceGrade[]>,
    science.listStudies(
      { ingredient_id: ingredient.id },
      { relations: ["goal"], order: { grade: "ASC", year: "DESC" }, take: 200 }
    ) as unknown as Promise<RawStudy[]>,
    science.listFormulaLines(
      { ingredient_id: ingredient.id },
      { order: { display_order: "ASC" }, take: 200 }
    ) as unknown as Promise<RawFormulaLine[]>,
  ])

  const grades_by_goal = rawGrades
    .map(toGradeByGoal)
    .sort(
      (a, b) =>
        gradeRank(a.grade) - gradeRank(b.grade) ||
        (a.goal?.name ?? "").localeCompare(b.goal?.name ?? "")
    )

  const goalFilter = queryParams.goal?.trim().toLowerCase()
  const gradeFilter = queryParams.grade

  const studies = rawStudies
    .map(toStudySummary)
    .filter((study) => {
      if (goalFilter && study.goal?.slug.toLowerCase() !== goalFilter) {
        return false
      }
      if (gradeFilter && study.grade !== gradeFilter) {
        return false
      }
      return true
    })

  const uniqueProductIds = Array.from(
    new Set(rawFormulaLines.map((line) => line.product_id).filter(Boolean))
  )

  let productsById = new Map<string, RawProductGraph>()
  if (uniqueProductIds.length > 0) {
    const { data: fetchedProducts } = await query.graph({
      entity: "product",
      fields: [
        "id",
        "title",
        "handle",
        "thumbnail",
        "status",
        "metadata",
        "goals.id",
        "goals.slug",
        "goals.name",
      ],
      filters: {
        id: uniqueProductIds,
        status: "published",
      },
    })

    productsById = new Map(
      (fetchedProducts as RawProductGraph[]).map((product) => [
        product.id,
        product,
      ])
    )
  }

  const productSafetyTags = new Set<string>()
  const seenProductIds = new Set<string>()
  const products = rawFormulaLines.reduce<
    StoreScienceIngredientDetailResponse["ingredient"]["products"]
  >((acc, line) => {
    if (seenProductIds.has(line.product_id)) {
      return acc
    }
    const product = productsById.get(line.product_id)
    if (!product) {
      return acc
    }
    seenProductIds.add(line.product_id)

    for (const tag of toStringArray(product.metadata?.safety_tags)) {
      productSafetyTags.add(tag)
    }

    const comparison = computeDoseComparison(
      line.amount_per_serving,
      line.study_dose
    )

    acc.push({
      id: product.id,
      title: product.title,
      handle: product.handle,
      thumbnail: product.thumbnail ?? null,
      sku: metaString(product.metadata, "sku"),
      format: metaString(product.metadata, "format"),
      lead_grade: metaString(product.metadata, "lead_grade"),
      amount_per_serving: line.amount_per_serving,
      unit: line.unit,
      form_used: line.form_used ?? null,
      study_dose: line.study_dose ?? null,
      study_dose_pct: comparison.study_dose_pct,
      is_under_dosed: comparison.is_under_dosed,
      is_lead: line.is_lead,
      goals: (product.goals ?? [])
        .filter((g): g is RawGoal => Boolean(g))
        .map((g) => ({
          id: g.id,
          slug: g.slug,
          name: g.name,
        })),
    })

    return acc
  }, [])

  return {
    ingredient: {
      id: ingredient.id,
      slug: ingredient.slug,
      name: ingredient.name,
      form: ingredient.form,
      why_form: ingredient.why_form ?? null,
      source: ingredient.source,
      description: ingredient.description ?? null,
      best_grade: resolveBestGrade(grades_by_goal),
      grades_by_goal,
      studies,
      safety: {
        upper_limit: ingredient.upper_limit ?? null,
        safety_notes: ingredient.safety_notes ?? null,
        allergens: toStringArray(ingredient.allergens),
        product_safety_tags: Array.from(productSafetyTags).sort(),
      },
      products,
    },
  }
}

/**
 * Retrieves formula lines for a published Medusa Product with clinical study-dose
 * percentages, under-dose flags, evidence grades, and mock studies.
 */
export async function retrieveStoreProductFormula(
  container: MedusaContainer,
  productIdOrHandle: string
): Promise<StoreProductFormulaResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const productFields = [
    "id",
    "title",
    "handle",
    "thumbnail",
    "status",
    "metadata",
    "goals.id",
    "goals.slug",
    "goals.name",
    "goals.tagline",
  ]

  let { data: products } = await query.graph({
    entity: "product",
    fields: productFields,
    filters: { id: productIdOrHandle, status: "published" },
  })

  if (products.length === 0 && !productIdOrHandle.startsWith("prod_")) {
    const byHandle = await query.graph({
      entity: "product",
      fields: productFields,
      filters: { handle: productIdOrHandle, status: "published" },
    })
    products = byHandle.data
  }

  const product = products[0] as RawProductGraph | undefined
  if (!product) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Product "${productIdOrHandle}" was not found.`
    )
  }

  const [rawFormulaLines, latestCertificates] = await Promise.all([
    science.listFormulaLines(
      { product_id: product.id },
      { relations: ["ingredient"], order: { display_order: "ASC" }, take: 200 }
    ) as unknown as Promise<RawFormulaLine[]>,
    science.listCertificates(
      { product_id: product.id },
      { order: { tested_at: "DESC" }, take: 1 }
    ),
  ])

  const ingredientIds = Array.from(
    new Set(
      rawFormulaLines
        .map((line) => line.ingredient?.id ?? line.ingredient_id)
        .filter((id): id is string => Boolean(id))
    )
  )

  let rawGrades: RawEvidenceGrade[] = []
  let rawStudies: RawStudy[] = []

  if (ingredientIds.length > 0) {
    ;[rawGrades, rawStudies] = await Promise.all([
      science.listEvidenceGrades(
        { ingredient_id: ingredientIds },
        { relations: ["goal"], take: 500 }
      ) as unknown as Promise<RawEvidenceGrade[]>,
      science.listStudies(
        { ingredient_id: ingredientIds },
        {
          relations: ["goal"],
          order: { grade: "ASC", year: "DESC" },
          take: 500,
        }
      ) as unknown as Promise<RawStudy[]>,
    ])
  }

  const productGoals = (product.goals ?? [])
    .map(toGoalRef)
    .filter((goal): goal is StoreGoalRef => Boolean(goal))
  const productGoalIds = new Set(productGoals.map((goal) => goal.id))

  const gradesByIngredient = new Map<
    string,
    Array<StoreScienceGradeByGoal & { is_product_goal: boolean }>
  >()
  for (const gradeRow of rawGrades) {
    const ingId = gradeRow.ingredient_id
    if (!ingId) {
      continue
    }
    const list = gradesByIngredient.get(ingId) ?? []
    const mapped = toGradeByGoal(gradeRow)
    list.push({
      ...mapped,
      is_product_goal: Boolean(
        mapped.goal?.id && productGoalIds.has(mapped.goal.id)
      ),
    })
    gradesByIngredient.set(ingId, list)
  }

  const studiesByIngredient = new Map<string, StoreScienceStudySummary[]>()
  for (const studyRow of rawStudies) {
    const ingId = studyRow.ingredient_id
    if (!ingId) {
      continue
    }
    const list = studiesByIngredient.get(ingId) ?? []
    list.push(toStudySummary(studyRow))
    studiesByIngredient.set(ingId, list)
  }

  const formula_lines: StoreProductFormulaLine[] = rawFormulaLines.map((line) => {
    const comparison = computeDoseComparison(
      line.amount_per_serving,
      line.study_dose
    )
    const ing = line.ingredient ?? null
    const ingId = ing?.id ?? line.ingredient_id ?? ""

    const evidence_grades = [...(gradesByIngredient.get(ingId) ?? [])].sort(
      (a, b) =>
        Number(b.is_product_goal) - Number(a.is_product_goal) ||
        gradeRank(a.grade) - gradeRank(b.grade)
    )

    const studies = [...(studiesByIngredient.get(ingId) ?? [])].sort((a, b) => {
      const aMatch = Number(Boolean(a.goal?.id && productGoalIds.has(a.goal.id)))
      const bMatch = Number(Boolean(b.goal?.id && productGoalIds.has(b.goal.id)))
      return bMatch - aMatch || gradeRank(a.grade) - gradeRank(b.grade)
    })

    return {
      id: line.id,
      product_id: line.product_id,
      amount_per_serving: line.amount_per_serving,
      unit: line.unit,
      form_used: line.form_used ?? null,
      study_dose: line.study_dose ?? null,
      study_dose_pct: comparison.study_dose_pct,
      is_under_dosed: comparison.is_under_dosed,
      dose_status: resolveDoseStatus(
        comparison.study_dose_pct,
        comparison.is_under_dosed
      ),
      is_lead: line.is_lead,
      display_order: line.display_order,
      ingredient: ing
        ? {
            id: ing.id,
            slug: ing.slug,
            name: ing.name,
            form: ing.form,
            why_form: ing.why_form ?? null,
            source: ing.source,
            description: ing.description ?? null,
            upper_limit: ing.upper_limit ?? null,
            safety_notes: ing.safety_notes ?? null,
            allergens: toStringArray(ing.allergens),
          }
        : null,
      evidence_grades,
      studies,
    }
  })

  const underDosedCount = formula_lines.filter(
    (line) => line.is_under_dosed
  ).length
  const latestCert = latestCertificates[0]

  return {
    product_id: product.id,
    product: {
      id: product.id,
      title: product.title,
      handle: product.handle,
      thumbnail: product.thumbnail ?? null,
      sku: metaString(product.metadata, "sku"),
      format: metaString(product.metadata, "format"),
      servings: metaNumber(product.metadata, "base_servings"),
      lead_grade: metaString(product.metadata, "lead_grade"),
      benefit_claim: metaString(product.metadata, "benefit_claim"),
      how_to_take: metaString(product.metadata, "how_to_take"),
      daily_timing: metaString(product.metadata, "daily_timing"),
      safety_tags: toStringArray(product.metadata?.safety_tags),
      goals: productGoals,
    },
    formula_lines,
    has_under_dosed: underDosedCount > 0,
    under_dosed_count: underDosedCount,
    latest_certificate: latestCert
      ? {
          id: latestCert.id,
          batch_code: latestCert.batch_code,
          tested_at: latestCert.tested_at,
          is_demo_data: latestCert.is_demo_data,
        }
      : null,
  }
}

/**
 * Lists paginated Science health goals alongside published product counts per goal.
 */
export async function listStoreGoals(
  container: MedusaContainer,
  queryParams: StoreGoalsListQuery
): Promise<StoreGoalsListResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const limit = Math.min(Math.max(queryParams.limit ?? 50, 1), 50)
  const offset = Math.max(queryParams.offset ?? 0, 0)
  const searchTerm = queryParams.q?.trim().toLowerCase()

  const [allGoals, productsGraph] = await Promise.all([
    science.listGoals({}, { order: { name: "ASC" }, take: 200 }) as unknown as Promise<
      RawGoal[]
    >,
    query.graph({
      entity: "product",
      fields: ["id", "goals.id"],
      filters: { status: "published" },
    }),
  ])

  const productCountByGoal = new Map<string, number>()
  for (const product of productsGraph.data as RawProductGraph[]) {
    for (const goal of product.goals ?? []) {
      if (goal?.id) {
        productCountByGoal.set(
          goal.id,
          (productCountByGoal.get(goal.id) ?? 0) + 1
        )
      }
    }
  }

  const filtered = allGoals.filter((goal) => {
    if (!searchTerm) {
      return true
    }
    const haystack = [goal.name, goal.slug, goal.tagline ?? ""]
      .join(" ")
      .toLowerCase()
    return haystack.includes(searchTerm)
  })

  const totalCount = filtered.length
  const pageItems = filtered.slice(offset, offset + limit)

  return {
    goals: pageItems.map((goal) => ({
      id: goal.id,
      slug: goal.slug,
      name: goal.name,
      tagline: goal.tagline ?? null,
      explainer: goal.explainer ?? "",
      lifestyle_tips: toStringArray(goal.lifestyle_tips),
      product_count: productCountByGoal.get(goal.id) ?? 0,
    })),
    count: totalCount,
    limit,
    offset,
  }
}

/**
 * Retrieves a single Science health goal by slug with evidence-ranked ingredients,
 * best-evidence-first products, and mock studies.
 */
export async function retrieveStoreGoalBySlug(
  container: MedusaContainer,
  slug: string
): Promise<StoreGoalDetailResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const matches = (await science.listGoals(
    { slug },
    { take: 1 }
  )) as unknown as RawGoal[]

  const goal = matches[0]
  if (!goal) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Goal "${slug}" was not found.`
    )
  }

  const [rawGrades, rawStudies, productsGraph] = await Promise.all([
    science.listEvidenceGrades(
      { goal_id: goal.id },
      { relations: ["ingredient"], take: 200 }
    ) as unknown as Promise<RawEvidenceGrade[]>,
    science.listStudies(
      { goal_id: goal.id },
      {
        relations: ["ingredient"],
        order: { grade: "ASC", year: "DESC" },
        take: 200,
      }
    ) as unknown as Promise<RawStudy[]>,
    query.graph({
      entity: "product",
      fields: ["id", "title", "handle", "thumbnail", "metadata", "goals.id"],
      filters: { status: "published" },
    }),
  ])

  const evidence_ingredients = [...rawGrades]
    .sort(
      (a, b) =>
        gradeRank(a.grade) - gradeRank(b.grade) ||
        (a.ingredient?.name ?? "").localeCompare(b.ingredient?.name ?? "")
    )
    .map((row) => ({
      id: row.id,
      grade: row.grade,
      summary: row.summary,
      typical_study_dose: row.typical_study_dose ?? null,
      typical_study_unit: row.typical_study_unit ?? null,
      ingredient: row.ingredient
        ? {
            id: row.ingredient.id,
            slug: row.ingredient.slug,
            name: row.ingredient.name,
            form: row.ingredient.form,
            source: row.ingredient.source,
          }
        : null,
    }))

  const matchingProducts = (productsGraph.data as RawProductGraph[])
    .filter((product) =>
      (product.goals ?? []).some((linkedGoal) => linkedGoal?.id === goal.id)
    )
    .sort((a, b) => {
      const aGrade = metaString(a.metadata, "lead_grade")
      const bGrade = metaString(b.metadata, "lead_grade")
      return gradeRank(aGrade) - gradeRank(bGrade) || a.title.localeCompare(b.title)
    })
    .map((product) => ({
      id: product.id,
      title: product.title,
      handle: product.handle,
      thumbnail: product.thumbnail ?? null,
      sku: metaString(product.metadata, "sku"),
      format: metaString(product.metadata, "format"),
      servings: metaNumber(product.metadata, "base_servings"),
      lead_grade: metaString(product.metadata, "lead_grade"),
      benefit_claim: metaString(product.metadata, "benefit_claim"),
      safety_tags: toStringArray(product.metadata?.safety_tags),
    }))

  const studies = rawStudies.map((study) => ({
    id: study.id,
    title: study.title,
    journal: study.journal,
    year: study.year,
    participants: study.participants,
    weeks: study.weeks,
    outcome: study.outcome,
    grade: study.grade,
    is_demo_data: study.is_demo_data,
    ingredient: study.ingredient
      ? {
          id: study.ingredient.id,
          slug: study.ingredient.slug,
          name: study.ingredient.name,
        }
      : null,
  }))

  return {
    goal: {
      id: goal.id,
      slug: goal.slug,
      name: goal.name,
      tagline: goal.tagline ?? null,
      explainer: goal.explainer ?? "",
      lifestyle_tips: toStringArray(goal.lifestyle_tips),
      evidence_ingredients,
      products: matchingProducts,
      studies,
    },
  }
}

/**
 * Retrieves a third-party batch Certificate of Analysis by batch code along with
 * linked product details and sibling batch codes for the same product.
 */
export async function retrieveStoreCertificateByBatch(
  container: MedusaContainer,
  batchCode: string
): Promise<StoreQualityCertificateResponse> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const normalizedBatch = batchCode.trim()

  let matches = await science.listCertificates(
    { batch_code: normalizedBatch },
    { take: 1 }
  )

  if (matches.length === 0 && normalizedBatch.toUpperCase() !== normalizedBatch) {
    matches = await science.listCertificates(
      { batch_code: normalizedBatch.toUpperCase() },
      { take: 1 }
    )
  }

  const certificate = matches[0]
  if (!certificate) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Certificate for batch "${normalizedBatch}" was not found.`
    )
  }

  const [productGraph, siblingCerts] = await Promise.all([
    query.graph({
      entity: "product",
      fields: ["id", "title", "handle", "thumbnail", "status", "metadata"],
      filters: { id: certificate.product_id },
    }),
    science.listCertificates(
      { product_id: certificate.product_id },
      { order: { tested_at: "DESC" }, take: 20 }
    ),
  ])

  const product = productGraph.data[0] as RawProductGraph | undefined
  const publishedProduct =
    product && product.status === "published" ? product : undefined

  return {
    certificate: {
      id: certificate.id,
      batch_code: certificate.batch_code,
      product_id: certificate.product_id,
      tested_at: certificate.tested_at,
      test_results: (certificate.test_results ?? {}) as Record<string, unknown>,
      is_demo_data: certificate.is_demo_data,
      product: publishedProduct
        ? {
            id: publishedProduct.id,
            title: publishedProduct.title,
            handle: publishedProduct.handle,
            thumbnail: publishedProduct.thumbnail ?? null,
            sku: metaString(publishedProduct.metadata, "sku"),
            format: metaString(publishedProduct.metadata, "format"),
          }
        : null,
      other_batches: siblingCerts
        .filter((sibling) => sibling.id !== certificate.id)
        .map((sibling) => ({
          id: sibling.id,
          batch_code: sibling.batch_code,
          tested_at: sibling.tested_at,
        })),
    },
  }
}
