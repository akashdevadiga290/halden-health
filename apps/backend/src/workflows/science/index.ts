import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
  transform,
} from "@medusajs/framework/workflows-sdk"
import type { ScienceChangedEventPayload } from "../../modules/meilisearch/types"
import { SCIENCE_MODULE } from "../../modules/science"
import { invalidateScienceCache } from "../../modules/science/cache"
import type ScienceModuleService from "../../modules/science/service"

export type CreateGoalInput = {
  slug: string
  name: string
  tagline?: string | null
  explainer: string
  lifestyle_tips?: string[]
}

export type UpdateGoalInput = {
  id: string
  slug?: string
  name?: string
  tagline?: string | null
  explainer?: string
  lifestyle_tips?: string[]
}

export type CreateIngredientInput = {
  slug: string
  name: string
  form: string
  why_form?: string | null
  source: string
  description?: string | null
  upper_limit?: string | null
  safety_notes?: string | null
  allergens?: string[]
}

export type UpdateIngredientInput = {
  id: string
  slug?: string
  name?: string
  form?: string
  why_form?: string | null
  source?: string
  description?: string | null
  upper_limit?: string | null
  safety_notes?: string | null
  allergens?: string[]
}

export type CreateFormulaLineInput = {
  product_id: string
  ingredient_id: string
  amount_per_serving: number
  unit: string
  form_used?: string | null
  study_dose?: number | null
  is_lead?: boolean
  display_order?: number
}

export type UpdateFormulaLineInput = {
  id: string
  ingredient_id?: string
  amount_per_serving?: number
  unit?: string
  form_used?: string | null
  study_dose?: number | null
  is_lead?: boolean
  display_order?: number
}

export type CreateEvidenceGradeInput = {
  ingredient_id: string
  goal_id: string
  grade: "A" | "B" | "C" | "UNGRADED"
  summary: string
  typical_study_dose?: number | null
  typical_study_unit?: string | null
}

export type UpdateEvidenceGradeInput = {
  id: string
  ingredient_id?: string
  goal_id?: string
  grade?: "A" | "B" | "C" | "UNGRADED"
  summary?: string
  typical_study_dose?: number | null
  typical_study_unit?: string | null
}

export type CreateStudyInput = {
  ingredient_id: string
  goal_id: string
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: "A" | "B" | "C"
  is_demo_data?: boolean
}

export type UpdateStudyInput = {
  id: string
  ingredient_id?: string
  goal_id?: string
  title?: string
  journal?: string
  year?: number
  participants?: number
  weeks?: number
  outcome?: string
  grade?: "A" | "B" | "C"
  is_demo_data?: boolean
}

export type CertificateMetricInput =
  | string
  | {
      status: string
      [key: string]: unknown
    }

export type CertificateResultsInput = {
  purity_percent: number
  heavy_metals: CertificateMetricInput
  microbes: CertificateMetricInput
  potency_percent_of_label: number
  lab_name: string
}

export type CreateCertificateInput = {
  batch_code: string
  product_id: string
  tested_at: string | Date
  test_results: CertificateResultsInput
  is_demo_data?: boolean
}

export type UpdateCertificateInput = {
  id: string
  batch_code?: string
  tested_at?: string | Date
  test_results?: CertificateResultsInput
  is_demo_data?: boolean
}

export type SetProductGoalsInput = {
  product_id: string
  goal_ids: string[]
}

/**
 * Step that clears cached Store Science, Formula, Goal, and Quality API entries after a mutation.
 */
const invalidateScienceCacheStep = createStep(
  "invalidate-science-cache",
  async (_input: void, { container }) => {
    await invalidateScienceCache(container)
    return new StepResponse(void 0)
  }
)

/**
 * Emits a `science.changed` event when EventBus is available so downstream search indexes stay synced.
 */
const emitScienceChangedStep = createStep(
  "emit-science-changed",
  async (input: ScienceChangedEventPayload, { container }) => {
    try {
      const eventBus = container.resolve(Modules.EVENT_BUS, {
        allowUnregistered: true,
      }) as {
        emit?: (msg: {
          name: string
          data: ScienceChangedEventPayload
        }) => Promise<void>
      } | null
      if (eventBus?.emit) {
        await eventBus.emit({ name: "science.changed", data: input })
      }
    } catch {
      // Non-fatal in minimal test containers without an event bus
    }
    return new StepResponse(void 0)
  }
)

/**
 * Step that creates a Goal record and rolls it back on failure.
 */
const createGoalStep = createStep(
  "create-goal",
  async (input: CreateGoalInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const created = await science.createGoals({
      ...input,
      lifestyle_tips: (input.lifestyle_tips ?? []) as unknown as Record<
        string,
        unknown
      >,
    })
    return new StepResponse(created, created.id)
  },
  async (createdId, { container }) => {
    if (!createdId) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteGoals(createdId)
  }
)

/**
 * Workflow that creates a Science Goal.
 */
export const createGoalWorkflow = createWorkflow(
  "create-goal",
  function (input: CreateGoalInput) {
    const goal = createGoalStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ goal }, ({ goal: g }) => ({
      entity: "goal" as const,
      action: "created" as const,
      id: g.id,
      goal_id: g.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(goal)
  }
)

/**
 * Step that updates an existing Goal record.
 */
const updateGoalStep = createStep(
  "update-goal",
  async (input: UpdateGoalInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const { lifestyle_tips, ...rest } = input
    const payload = {
      ...rest,
      ...(lifestyle_tips !== undefined
        ? {
            lifestyle_tips: lifestyle_tips as unknown as Record<
              string,
              unknown
            >,
          }
        : {}),
    }
    const updated = await science.updateGoals(payload)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a Science Goal.
 */
export const updateGoalWorkflow = createWorkflow(
  "update-goal",
  function (input: UpdateGoalInput) {
    const goal = updateGoalStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ goal }, ({ goal: g }) => ({
      entity: "goal" as const,
      action: "updated" as const,
      id: g.id,
      goal_id: g.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(goal)
  }
)

/**
 * Step that deletes a Goal record by ID.
 */
const deleteGoalStep = createStep(
  "delete-goal",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteGoals(id)
    return new StepResponse({ id, deleted: true })
  }
)

/**
 * Workflow that deletes a Science Goal.
 */
export const deleteGoalWorkflow = createWorkflow(
  "delete-goal",
  function (input: { id: string }) {
    const res = deleteGoalStep(input.id)
    invalidateScienceCacheStep()
    const eventData = transform({ input }, ({ input: payload }) => ({
      entity: "goal" as const,
      action: "deleted" as const,
      id: payload.id,
      goal_id: payload.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)

/**
 * Step that creates an Ingredient record and deletes it on rollback.
 */
const createIngredientStep = createStep(
  "create-ingredient",
  async (input: CreateIngredientInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const created = await science.createIngredients({
      ...input,
      allergens: (input.allergens ?? []) as unknown as Record<string, unknown>,
    })
    return new StepResponse(created, created.id)
  },
  async (createdId, { container }) => {
    if (!createdId) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteIngredients(createdId)
  }
)

/**
 * Workflow that creates a Science Ingredient.
 */
export const createIngredientWorkflow = createWorkflow(
  "create-ingredient",
  function (input: CreateIngredientInput) {
    const ingredient = createIngredientStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ ingredient }, ({ ingredient: ing }) => ({
      entity: "ingredient" as const,
      action: "created" as const,
      id: ing.id,
      ingredient_id: ing.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(ingredient)
  }
)

/**
 * Step that updates an existing Ingredient record.
 */
const updateIngredientStep = createStep(
  "update-ingredient",
  async (input: UpdateIngredientInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const { allergens, ...rest } = input
    const payload = {
      ...rest,
      ...(allergens !== undefined
        ? {
            allergens: allergens as unknown as Record<string, unknown>,
          }
        : {}),
    }
    const updated = await science.updateIngredients(payload)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a Science Ingredient.
 */
export const updateIngredientWorkflow = createWorkflow(
  "update-ingredient",
  function (input: UpdateIngredientInput) {
    const ingredient = updateIngredientStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ ingredient }, ({ ingredient: ing }) => ({
      entity: "ingredient" as const,
      action: "updated" as const,
      id: ing.id,
      ingredient_id: ing.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(ingredient)
  }
)

/**
 * Step that deletes an Ingredient record by ID.
 */
const deleteIngredientStep = createStep(
  "delete-ingredient",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteIngredients(id)
    return new StepResponse({ id, deleted: true })
  }
)

/**
 * Workflow that deletes a Science Ingredient.
 */
export const deleteIngredientWorkflow = createWorkflow(
  "delete-ingredient",
  function (input: { id: string }) {
    const res = deleteIngredientStep(input.id)
    invalidateScienceCacheStep()
    const eventData = transform({ input }, ({ input: payload }) => ({
      entity: "ingredient" as const,
      action: "deleted" as const,
      id: payload.id,
      ingredient_id: payload.id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)

/**
 * Step that creates a FormulaLine and links it to its Medusa Product.
 */
const createFormulaLineStep = createStep(
  "create-formula-line",
  async (input: CreateFormulaLineInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)

    const created = await science.createFormulaLines({
      product_id: input.product_id,
      ingredient_id: input.ingredient_id,
      amount_per_serving: input.amount_per_serving,
      unit: input.unit,
      form_used: input.form_used ?? null,
      study_dose: input.study_dose ?? null,
      is_lead: input.is_lead ?? false,
      display_order: input.display_order ?? 0,
    })

    await link.create({
      [Modules.PRODUCT]: { product_id: input.product_id },
      [SCIENCE_MODULE]: { formula_line_id: created.id },
    })

    return new StepResponse(created, {
      id: created.id,
      product_id: input.product_id,
    })
  },
  async (comp, { container }) => {
    if (!comp) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    await link.dismiss({
      [Modules.PRODUCT]: { product_id: comp.product_id },
      [SCIENCE_MODULE]: { formula_line_id: comp.id },
    })
    await science.deleteFormulaLines(comp.id)
  }
)

/**
 * Workflow that creates a FormulaLine and links it to a Product.
 */
export const createFormulaLineWorkflow = createWorkflow(
  "create-formula-line",
  function (input: CreateFormulaLineInput) {
    const line = createFormulaLineStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ line, input }, ({ line: l, input: inp }) => ({
      entity: "formula_line" as const,
      action: "created" as const,
      id: l.id,
      product_id: inp.product_id,
      ingredient_id: inp.ingredient_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(line)
  }
)

/**
 * Step that updates an existing FormulaLine record.
 */
const updateFormulaLineStep = createStep(
  "update-formula-line",
  async (input: UpdateFormulaLineInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const updated = await science.updateFormulaLines(input)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a FormulaLine.
 */
export const updateFormulaLineWorkflow = createWorkflow(
  "update-formula-line",
  function (input: UpdateFormulaLineInput) {
    const line = updateFormulaLineStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ line }, ({ line: l }) => ({
      entity: "formula_line" as const,
      action: "updated" as const,
      id: l.id,
      product_id: l.product_id,
      ingredient_id: (l as { ingredient_id?: string }).ingredient_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(line)
  }
)

/**
 * Step that unlinks and deletes a FormulaLine record.
 */
const deleteFormulaLineStep = createStep(
  "delete-formula-line",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const existing = await science.retrieveFormulaLine(id)
    await link.dismiss({
      [Modules.PRODUCT]: { product_id: existing.product_id },
      [SCIENCE_MODULE]: { formula_line_id: id },
    })
    await science.deleteFormulaLines(id)
    return new StepResponse({
      id,
      deleted: true,
      product_id: existing.product_id,
      ingredient_id: (existing as { ingredient_id?: string }).ingredient_id,
    })
  }
)

/**
 * Workflow that deletes a FormulaLine and dismisses its Product link.
 */
export const deleteFormulaLineWorkflow = createWorkflow(
  "delete-formula-line",
  function (input: { id: string }) {
    const res = deleteFormulaLineStep(input.id)
    invalidateScienceCacheStep()
    const eventData = transform({ res }, ({ res: r }) => ({
      entity: "formula_line" as const,
      action: "deleted" as const,
      id: r.id,
      product_id: r.product_id,
      ingredient_id: r.ingredient_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)

/**
 * Step that creates an EvidenceGrade record.
 */
const createEvidenceGradeStep = createStep(
  "create-evidence-grade",
  async (input: CreateEvidenceGradeInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const created = await science.createEvidenceGrades(input)
    return new StepResponse(created, created.id)
  },
  async (createdId, { container }) => {
    if (!createdId) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteEvidenceGrades(createdId)
  }
)

/**
 * Workflow that creates an EvidenceGrade.
 */
export const createEvidenceGradeWorkflow = createWorkflow(
  "create-evidence-grade",
  function (input: CreateEvidenceGradeInput) {
    const grade = createEvidenceGradeStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ grade, input }, ({ grade: g, input: inp }) => ({
      entity: "evidence_grade" as const,
      action: "created" as const,
      id: g.id,
      ingredient_id: inp.ingredient_id,
      goal_id: inp.goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(grade)
  }
)

/**
 * Step that updates an EvidenceGrade record.
 */
const updateEvidenceGradeStep = createStep(
  "update-evidence-grade",
  async (input: UpdateEvidenceGradeInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const updated = await science.updateEvidenceGrades(input)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates an EvidenceGrade.
 */
export const updateEvidenceGradeWorkflow = createWorkflow(
  "update-evidence-grade",
  function (input: UpdateEvidenceGradeInput) {
    const grade = updateEvidenceGradeStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ grade }, ({ grade: g }) => ({
      entity: "evidence_grade" as const,
      action: "updated" as const,
      id: g.id,
      ingredient_id: (g as { ingredient_id?: string }).ingredient_id,
      goal_id: (g as { goal_id?: string }).goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(grade)
  }
)

/**
 * Step that deletes an EvidenceGrade record.
 */
const deleteEvidenceGradeStep = createStep(
  "delete-evidence-grade",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const existing = await science.retrieveEvidenceGrade(id)
    await science.deleteEvidenceGrades(id)
    return new StepResponse({
      id,
      deleted: true,
      ingredient_id: (existing as { ingredient_id?: string }).ingredient_id,
      goal_id: (existing as { goal_id?: string }).goal_id,
    })
  }
)

/**
 * Workflow that deletes an EvidenceGrade.
 */
export const deleteEvidenceGradeWorkflow = createWorkflow(
  "delete-evidence-grade",
  function (input: { id: string }) {
    const res = deleteEvidenceGradeStep(input.id)
    invalidateScienceCacheStep()
    const eventData = transform({ res }, ({ res: r }) => ({
      entity: "evidence_grade" as const,
      action: "deleted" as const,
      id: r.id,
      ingredient_id: r.ingredient_id,
      goal_id: r.goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)

/**
 * Step that creates a mock Study record.
 */
const createStudyStep = createStep(
  "create-study",
  async (input: CreateStudyInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const created = await science.createStudies({
      ...input,
      is_demo_data: input.is_demo_data ?? true,
    })
    return new StepResponse(created, created.id)
  },
  async (createdId, { container }) => {
    if (!createdId) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    await science.deleteStudies(createdId)
  }
)

/**
 * Workflow that creates a mock Study.
 */
export const createStudyWorkflow = createWorkflow(
  "create-study",
  function (input: CreateStudyInput) {
    const study = createStudyStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ study, input }, ({ study: s, input: inp }) => ({
      entity: "study" as const,
      action: "created" as const,
      id: s.id,
      ingredient_id: inp.ingredient_id,
      goal_id: inp.goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(study)
  }
)

/**
 * Step that updates a mock Study record.
 */
const updateStudyStep = createStep(
  "update-study",
  async (input: UpdateStudyInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const updated = await science.updateStudies(input)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a mock Study.
 */
export const updateStudyWorkflow = createWorkflow(
  "update-study",
  function (input: UpdateStudyInput) {
    const study = updateStudyStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ study }, ({ study: s }) => ({
      entity: "study" as const,
      action: "updated" as const,
      id: s.id,
      ingredient_id: (s as { ingredient_id?: string }).ingredient_id,
      goal_id: (s as { goal_id?: string }).goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(study)
  }
)

/**
 * Step that deletes a mock Study record.
 */
const deleteStudyStep = createStep(
  "delete-study",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const existing = await science.retrieveStudy(id)
    await science.deleteStudies(id)
    return new StepResponse({
      id,
      deleted: true,
      ingredient_id: (existing as { ingredient_id?: string }).ingredient_id,
      goal_id: (existing as { goal_id?: string }).goal_id,
    })
  }
)

/**
 * Workflow that deletes a mock Study.
 */
export const deleteStudyWorkflow = createWorkflow(
  "delete-study",
  function (input: { id: string }) {
    const res = deleteStudyStep(input.id)
    invalidateScienceCacheStep()
    const eventData = transform({ res }, ({ res: r }) => ({
      entity: "study" as const,
      action: "deleted" as const,
      id: r.id,
      ingredient_id: r.ingredient_id,
      goal_id: r.goal_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)

/**
 * Step that creates a batch Certificate and links it to its Medusa Product.
 */
const createCertificateStep = createStep(
  "create-certificate",
  async (input: CreateCertificateInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)

    const created = await science.createCertificates({
      batch_code: input.batch_code,
      product_id: input.product_id,
      tested_at: new Date(input.tested_at),
      test_results: input.test_results as unknown as Record<string, unknown>,
      is_demo_data: input.is_demo_data ?? true,
    })

    await link.create({
      [Modules.PRODUCT]: { product_id: input.product_id },
      [SCIENCE_MODULE]: { certificate_id: created.id },
    })

    return new StepResponse(created, {
      id: created.id,
      product_id: input.product_id,
    })
  },
  async (comp, { container }) => {
    if (!comp) {
      return
    }
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    await link.dismiss({
      [Modules.PRODUCT]: { product_id: comp.product_id },
      [SCIENCE_MODULE]: { certificate_id: comp.id },
    })
    await science.deleteCertificates(comp.id)
  }
)

/**
 * Workflow that creates a batch Certificate and links it to a Product.
 */
export const createCertificateWorkflow = createWorkflow(
  "create-certificate",
  function (input: CreateCertificateInput) {
    const cert = createCertificateStep(input)
    invalidateScienceCacheStep()
    return new WorkflowResponse(cert)
  }
)

/**
 * Step that updates an existing batch Certificate record.
 */
const updateCertificateStep = createStep(
  "update-certificate",
  async (input: UpdateCertificateInput, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const payload = {
      id: input.id,
      ...(input.batch_code !== undefined
        ? { batch_code: input.batch_code }
        : {}),
      ...(input.tested_at !== undefined
        ? { tested_at: new Date(input.tested_at) }
        : {}),
      ...(input.test_results !== undefined
        ? {
            test_results: input.test_results as unknown as Record<
              string,
              unknown
            >,
          }
        : {}),
      ...(input.is_demo_data !== undefined
        ? { is_demo_data: input.is_demo_data }
        : {}),
    }
    const updated = await science.updateCertificates(payload)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a batch Certificate.
 */
export const updateCertificateWorkflow = createWorkflow(
  "update-certificate",
  function (input: UpdateCertificateInput) {
    const cert = updateCertificateStep(input)
    invalidateScienceCacheStep()
    return new WorkflowResponse(cert)
  }
)

/**
 * Step that unlinks and deletes a batch Certificate record.
 */
const deleteCertificateStep = createStep(
  "delete-certificate",
  async (id: string, { container }) => {
    const science: ScienceModuleService = container.resolve(SCIENCE_MODULE)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const existing = await science.retrieveCertificate(id)
    await link.dismiss({
      [Modules.PRODUCT]: { product_id: existing.product_id },
      [SCIENCE_MODULE]: { certificate_id: id },
    })
    await science.deleteCertificates(id)
    return new StepResponse({ id, deleted: true })
  }
)

/**
 * Workflow that deletes a batch Certificate and dismisses its Product link.
 */
export const deleteCertificateWorkflow = createWorkflow(
  "delete-certificate",
  function (input: { id: string }) {
    const res = deleteCertificateStep(input.id)
    invalidateScienceCacheStep()
    return new WorkflowResponse(res)
  }
)

/**
 * Step that replaces the Goal links on a Medusa Product.
 */
const setProductGoalsStep = createStep(
  "set-product-goals",
  async (input: SetProductGoalsInput, { container }) => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const link = container.resolve(ContainerRegistrationKeys.LINK)

    const { data: products } = await query.graph({
      entity: "product",
      fields: ["id", "goals.id"],
      filters: { id: input.product_id },
    })

    const currentGoalIds: string[] = (
      (products[0] as { goals?: ({ id?: string } | null)[] } | undefined)
        ?.goals ?? []
    )
      .map((goal) => goal?.id)
      .filter((id): id is string => Boolean(id))

    if (currentGoalIds.length > 0) {
      await link.dismiss(
        currentGoalIds.map((goalId) => ({
          [Modules.PRODUCT]: { product_id: input.product_id },
          [SCIENCE_MODULE]: { goal_id: goalId },
        }))
      )
    }

    if (input.goal_ids.length > 0) {
      await link.create(
        input.goal_ids.map((goalId) => ({
          [Modules.PRODUCT]: { product_id: input.product_id },
          [SCIENCE_MODULE]: { goal_id: goalId },
        }))
      )
    }

    return new StepResponse({
      product_id: input.product_id,
      goal_ids: input.goal_ids,
    })
  }
)

/**
 * Workflow that updates a Product's linked Science Goals.
 */
export const setProductGoalsWorkflow = createWorkflow(
  "set-product-goals",
  function (input: SetProductGoalsInput) {
    const res = setProductGoalsStep(input)
    invalidateScienceCacheStep()
    const eventData = transform({ input }, ({ input: inp }) => ({
      entity: "product_goals" as const,
      action: "linked" as const,
      product_id: inp.product_id,
    }))
    emitScienceChangedStep(eventData)
    return new WorkflowResponse(res)
  }
)
