import { model } from "@medusajs/framework/utils"

/**
 * Safety interaction rule mapping an ingredient slug and a medication, condition,
 * life stage, sensitivity, or allergen trigger to a clinical severity and plain-language message.
 */
const InteractionRule = model
  .define(
    { name: "interaction_rule", tableName: "safety_interaction_rule" },
    {
      id: model.id({ prefix: "srule" }).primaryKey(),
      code: model.text().searchable(),
      ingredient_slug: model.text().searchable(),
      trigger_type: model.enum([
        "medication",
        "condition",
        "life_stage",
        "sensitivity",
        "diet_or_allergen",
      ]),
      trigger_code: model.text().searchable(),
      severity: model.enum(["exclude", "caution", "note"]),
      headline: model.text(),
      plain_reason: model.text(),
      guidance: model.text(),
      is_active: model.boolean().default(true),
      metadata: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["code"],
      unique: true,
    },
    {
      on: ["ingredient_slug"],
    },
    {
      on: ["trigger_code"],
    },
    {
      on: ["ingredient_slug", "trigger_code"],
    },
  ])

export default InteractionRule
