import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy"
import { SAFETY_MODULE } from "../../modules/safety"
import type { SafetyCheckResult } from "../../modules/safety/engine"
import {
  runSafetyCheck,
  type RunSafetyCheckInput,
} from "../../modules/safety/evaluator"
import type SafetyModuleService from "../../modules/safety/service"

export type AdminUpsertInteractionRuleInput = {
  id?: string
  code: string
  ingredient_slug: string
  trigger_type:
    | "medication"
    | "condition"
    | "life_stage"
    | "sensitivity"
    | "diet_or_allergen"
  trigger_code: string
  severity: "exclude" | "caution" | "note"
  headline: string
  plain_reason: string
  guidance: string
  is_active?: boolean
  admin_actor_id?: string | null
}

export type AdminDeleteInteractionRuleInput = {
  id: string
  admin_actor_id?: string | null
}

/**
 * Step that evaluates product ingredients against active interaction rules,
 * pregnancy/breastfeeding cautions, under-18 gating, medications, and conditions.
 */
const evaluateSafetyCheckStep = createStep(
  "evaluate-safety-check",
  async (
    input: RunSafetyCheckInput,
    { container }
  ): Promise<StepResponse<SafetyCheckResult>> => {
    const result = await runSafetyCheck(container, input)
    return new StepResponse(result)
  }
)

/**
 * Shared safety check workflow consumed by POST /store/safety/check, the quiz regimen
 * builder, and cart interaction checks so all three surfaces never disagree.
 */
export const checkSafetyWorkflow = createWorkflow(
  "check-safety",
  function (input: RunSafetyCheckInput) {
    const result = evaluateSafetyCheckStep(input)
    return new WorkflowResponse(result)
  }
)

const adminCreateInteractionRuleStep = createStep(
  "admin-create-interaction-rule",
  async (input: AdminUpsertInteractionRuleInput, { container }) => {
    const safety = container.resolve<SafetyModuleService>(SAFETY_MODULE)
    const rule = await safety.createInteractionRules({
      code: input.code.trim().toUpperCase(),
      ingredient_slug: input.ingredient_slug.trim().toLowerCase(),
      trigger_type: input.trigger_type,
      trigger_code: input.trigger_code.trim().toLowerCase(),
      severity: input.severity,
      headline: input.headline.trim(),
      plain_reason: input.plain_reason.trim(),
      guidance: input.guidance.trim(),
      is_active: input.is_active ?? true,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.safety.rule_created",
      entity_type: "safety_interaction_rule",
      entity_id: rule.id,
      after_state: {
        code: rule.code,
        ingredient_slug: rule.ingredient_slug,
        trigger_code: rule.trigger_code,
        severity: rule.severity,
        is_active: rule.is_active,
      },
    })

    return new StepResponse({ rule })
  }
)

/**
 * Creates a new clinical Safety InteractionRule and writes an immutable AuditLog entry.
 */
export const adminCreateInteractionRuleWorkflow = createWorkflow(
  "admin-create-interaction-rule",
  function (input: AdminUpsertInteractionRuleInput) {
    const result = adminCreateInteractionRuleStep(input)
    return new WorkflowResponse(result)
  }
)

const adminUpdateInteractionRuleStep = createStep(
  "admin-update-interaction-rule",
  async (input: AdminUpsertInteractionRuleInput, { container }) => {
    const safety = container.resolve<SafetyModuleService>(SAFETY_MODULE)
    const existing = await safety.retrieveInteractionRule(String(input.id))

    const rule = await safety.updateInteractionRules({
      id: existing.id,
      code: input.code.trim().toUpperCase(),
      ingredient_slug: input.ingredient_slug.trim().toLowerCase(),
      trigger_type: input.trigger_type,
      trigger_code: input.trigger_code.trim().toLowerCase(),
      severity: input.severity,
      headline: input.headline.trim(),
      plain_reason: input.plain_reason.trim(),
      guidance: input.guidance.trim(),
      is_active: input.is_active ?? existing.is_active,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.safety.rule_updated",
      entity_type: "safety_interaction_rule",
      entity_id: rule.id,
      before_state: {
        severity: existing.severity,
        is_active: existing.is_active,
      },
      after_state: {
        code: rule.code,
        severity: rule.severity,
        is_active: rule.is_active,
      },
    })

    return new StepResponse({ rule })
  }
)

/**
 * Updates an existing Safety InteractionRule and writes an immutable AuditLog entry.
 */
export const adminUpdateInteractionRuleWorkflow = createWorkflow(
  "admin-update-interaction-rule",
  function (input: AdminUpsertInteractionRuleInput) {
    const result = adminUpdateInteractionRuleStep(input)
    return new WorkflowResponse(result)
  }
)

const adminDeleteInteractionRuleStep = createStep(
  "admin-delete-interaction-rule",
  async (input: AdminDeleteInteractionRuleInput, { container }) => {
    const safety = container.resolve<SafetyModuleService>(SAFETY_MODULE)
    const existing = await safety.retrieveInteractionRule(input.id)
    await safety.deleteInteractionRules(existing.id)

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.safety.rule_deleted",
      entity_type: "safety_interaction_rule",
      entity_id: existing.id,
      before_state: {
        code: existing.code,
        ingredient_slug: existing.ingredient_slug,
        trigger_code: existing.trigger_code,
      },
    })

    return new StepResponse({ id: existing.id, deleted: true })
  }
)

/**
 * Deletes a Safety InteractionRule by ID and writes an immutable AuditLog entry.
 */
export const adminDeleteInteractionRuleWorkflow = createWorkflow(
  "admin-delete-interaction-rule",
  function (input: AdminDeleteInteractionRuleInput) {
    const result = adminDeleteInteractionRuleStep(input)
    return new WorkflowResponse(result)
  }
)
