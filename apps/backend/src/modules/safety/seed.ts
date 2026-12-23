import type { MedusaContainer } from "@medusajs/framework/types"
import { INTERACTION_RULES_DATA } from "../../scripts/seed-data/interaction-rules"
import { SAFETY_MODULE } from "./index"
import type SafetyModuleService from "./service"

/**
 * Replaces and seeds all canonical interaction rules into the Safety module database table.
 */
export async function seedSafetyInteractionRules(
  container: MedusaContainer
): Promise<number> {
  const safety = container.resolve<SafetyModuleService>(SAFETY_MODULE)

  const existing = await safety.listInteractionRules(
    {},
    { select: ["id"], take: 1000, withDeleted: true }
  )
  if (existing.length > 0) {
    await safety.deleteInteractionRules(existing.map((r) => r.id))
  }

  const created = await safety.createInteractionRules(
    INTERACTION_RULES_DATA.map((rule) => ({
      code: rule.code,
      ingredient_slug: rule.ingredient_slug,
      trigger_type: rule.trigger_type,
      trigger_code: rule.trigger_code,
      severity: rule.severity,
      headline: rule.headline,
      plain_reason: rule.plain_reason,
      guidance: rule.guidance,
      is_active: true,
    }))
  )

  return created.length
}
