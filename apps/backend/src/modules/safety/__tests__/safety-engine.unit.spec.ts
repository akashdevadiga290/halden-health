/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { POST as postStoreSafetyCheck } from "../../../api/store/safety/check/route"
import {
  INTERACTION_RULES_DATA,
  type InteractionRuleFixture,
} from "../../../scripts/seed-data/interaction-rules"
import { SCIENCE_MODULE } from "../../science"
import {
  evaluateSafetyCheck,
  SAFETY_MODULE,
  SAFETY_QUIZ_MEDICATION_OPTIONS,
} from "../index"
import { seedSafetyInteractionRules } from "../seed"

/**
 * Builds an in-memory Medusa container double holding seeded InteractionRule records,
 * FormulaLine ingredient joins, and Product metadata for POST /store/safety/check tests.
 */
function createSafetyTestContainer() {
  const storedRules = new Map<string, InteractionRuleFixture & { id: string }>()
  let ruleSeq = 1

  const products = [
    {
      id: "prod_sleep_mag",
      handle: "magnesium-glycinate",
      title: "Magnesium Glycinate 400",
      metadata: { safety_tags: ["vegan"] },
    },
    {
      id: "prod_bone_k2",
      handle: "bone-support",
      title: "Bone Support D3 + K2",
      metadata: { safety_tags: ["vegan"] },
    },
    {
      id: "prod_stress_ash",
      handle: "ashwagandha-calm",
      title: "Ashwagandha Root KSM-66",
      metadata: { safety_tags: ["vegan"] },
    },
    {
      id: "prod_energy_caff",
      handle: "focus-caffeine",
      title: "Clean Energy + L-Theanine",
      metadata: { safety_tags: ["caffeine"] },
    },
    {
      id: "prod_omega_fish",
      handle: "omega-3-epa-dha",
      title: "Marine Omega-3",
      metadata: { safety_tags: ["fish-or-gelatin"] },
    },
  ]

  const formulaLines = [
    {
      id: "fl_1",
      product_id: "prod_sleep_mag",
      ingredient: { slug: "magnesium-glycinate", name: "Magnesium Glycinate" },
    },
    {
      id: "fl_2",
      product_id: "prod_bone_k2",
      ingredient: { slug: "vitamin-k2", name: "Vitamin K2 (MK-7)" },
    },
    {
      id: "fl_3",
      product_id: "prod_bone_k2",
      ingredient: { slug: "calcium-citrate", name: "Calcium Citrate" },
    },
    {
      id: "fl_4",
      product_id: "prod_stress_ash",
      ingredient: { slug: "ashwagandha-root", name: "Ashwagandha Root" },
    },
    {
      id: "fl_5",
      product_id: "prod_energy_caff",
      ingredient: { slug: "caffeine", name: "Natural Caffeine" },
    },
    {
      id: "fl_6",
      product_id: "prod_omega_fish",
      ingredient: { slug: "omega-3-epa", name: "Omega-3 EPA" },
    },
    {
      id: "fl_7",
      product_id: "prod_omega_fish",
      ingredient: { slug: "softgel-gelatin-shell", name: "Gelatin Softgel Shell" },
    },
  ]

  const safetyService = {
    async listInteractionRules(filters: Record<string, unknown> = {}) {
      return Array.from(storedRules.values()).filter((rule) => {
        if (filters.is_active !== undefined) {
          return filters.is_active === true
        }
        return true
      })
    },
    async deleteInteractionRules(ids: string[]) {
      for (const id of ids) {
        storedRules.delete(id)
      }
    },
    async createInteractionRules(rows: InteractionRuleFixture[]) {
      return rows.map((row) => {
        const record = { id: `srule_test_${ruleSeq++}`, ...row }
        storedRules.set(record.id, record)
        return record
      })
    },
  }

  const scienceService = {
    async listFormulaLines(filters: { product_id?: string | string[] }) {
      const targetIds = Array.isArray(filters.product_id)
        ? filters.product_id
        : filters.product_id
          ? [filters.product_id]
          : []
      return formulaLines.filter((line) => targetIds.includes(line.product_id))
    },
  }

  const query = {
    async graph(params: {
      entity: string
      filters?: { id?: string[]; handle?: string[] }
    }) {
      if (params.entity === "product") {
        const filtered = products.filter((p) => {
          if (params.filters?.id?.length) {
            return params.filters.id.includes(p.id)
          }
          if (params.filters?.handle?.length) {
            return params.filters.handle.includes(p.handle)
          }
          return true
        })
        return { data: filtered }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [SAFETY_MODULE]: asValue(safetyService),
    [SCIENCE_MODULE]: asValue(scienceService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
  })

  return { container, storedRules }
}

describe("Safety module interaction rules engine and POST /store/safety/check", () => {
  it("seeds all 30 interaction rules and evaluates every seeded rule cleanly", async () => {
    const { container, storedRules } = createSafetyTestContainer()
    const seededCount = await seedSafetyInteractionRules(container)

    expect(seededCount).toBe(30)
    expect(storedRules.size).toBe(30)

    for (const rule of INTERACTION_RULES_DATA) {
      const result = evaluateSafetyCheck(
        {
          products: [
            {
              product_id: `prod_${rule.ingredient_slug}`,
              product_title: `Product containing ${rule.ingredient_slug}`,
              ingredient_slugs: [rule.ingredient_slug],
            },
          ],
          medications:
            rule.trigger_type === "medication" ? [rule.trigger_code] : [],
          conditions:
            rule.trigger_type !== "medication" ? [rule.trigger_code] : [],
        },
        INTERACTION_RULES_DATA
      )

      const matchedFlag = result.flags.find((f) => f.rule_code === rule.code)
      expect(matchedFlag).toBeDefined()
      expect(matchedFlag).toMatchObject({
        rule_code: rule.code,
        ingredient_slug: rule.ingredient_slug,
        trigger_code: rule.trigger_code,
        severity: rule.severity,
        headline: rule.headline,
        reason: rule.plain_reason,
        guidance: rule.guidance,
      })

      if (rule.severity === "exclude") {
        expect(result.excluded_product_ids).toContain(
          `prod_${rule.ingredient_slug}`
        )
        expect(result.safe).toBe(false)
      } else if (rule.severity === "caution") {
        expect(result.caution_product_ids).toContain(
          `prod_${rule.ingredient_slug}`
        )
        expect(result.safe).toBe(false)
      } else {
        expect(result.note_product_ids).toContain(
          `prod_${rule.ingredient_slug}`
        )
        expect(result.safe).toBe(true)
      }
    }
  })

  it("blocks under-18 users across all products with a plain-language adult-only notice", async () => {
    const { container } = createSafetyTestContainer()
    await seedSafetyInteractionRules(container)

    const under18ViaAge = evaluateSafetyCheck(
      {
        products: [
          {
            product_id: "prod_sleep_mag",
            product_title: "Magnesium Glycinate 400",
            ingredient_slugs: ["magnesium-glycinate"],
          },
        ],
        age: 16,
      },
      INTERACTION_RULES_DATA
    )

    expect(under18ViaAge.blocked_under_18).toBe(true)
    expect(under18ViaAge.safe).toBe(false)
    expect(under18ViaAge.blocked_reason).toMatch(/adults aged 18 and over/i)
    expect(under18ViaAge.excluded_product_ids).toEqual(["prod_sleep_mag"])
    expect(under18ViaAge.flags[0]).toMatchObject({
      rule_code: "AGE-18",
      trigger_type: "age_gate",
      trigger_code: "under_18",
      severity: "exclude",
    })
  })

  it("covers pregnancy/breastfeeding exclusions and all quiz medication options consistently", async () => {
    const { container } = createSafetyTestContainer()
    await seedSafetyInteractionRules(container)

    for (const medication of SAFETY_QUIZ_MEDICATION_OPTIONS) {
      const rulesForMed = INTERACTION_RULES_DATA.filter(
        (r) => r.trigger_code === medication
      )
      expect(rulesForMed.length).toBeGreaterThan(0)
    }

    const pregnancyResult = evaluateSafetyCheck(
      {
        products: [
          {
            product_id: "prod_stress_ash",
            product_title: "Ashwagandha Calm",
            ingredient_slugs: ["ashwagandha-root"],
          },
          {
            product_id: "prod_energy_caff",
            product_title: "Clean Energy",
            ingredient_slugs: ["caffeine"],
          },
          {
            product_id: "prod_sleep_mag",
            product_title: "Magnesium Glycinate 400",
            ingredient_slugs: ["magnesium-glycinate"],
          },
        ],
        pregnant_or_breastfeeding: true,
      },
      INTERACTION_RULES_DATA
    )

    expect(pregnancyResult.pregnancy_notice).toMatch(/talk to your doctor first/i)
    expect(pregnancyResult.excluded_product_ids).toEqual(["prod_stress_ash"])
    expect(pregnancyResult.caution_product_ids).toEqual(["prod_energy_caff"])
    expect(pregnancyResult.safe_product_ids).toEqual(["prod_sleep_mag"])
  })

  it("handles POST /store/safety/check route resolving DB products, formulas, medications, and conditions", async () => {
    const { container } = createSafetyTestContainer()
    await seedSafetyInteractionRules(container)

    const jsonSpy = jest.fn()
    const req = {
      scope: container,
      validatedBody: {
        products: [
          "prod_bone_k2",
          "ashwagandha-calm",
          "prod_omega_fish",
          "prod_sleep_mag",
        ],
        medications: ["blood_thinners", "thyroid_medication"],
        conditions: ["pregnant_or_breastfeeding", "vegan_diet"],
      },
    } as unknown as MedusaRequest
    const res = {
      json: jsonSpy,
    } as unknown as MedusaResponse

    await postStoreSafetyCheck(req as never, res)

    expect(jsonSpy).toHaveBeenCalledTimes(1)
    const body = jsonSpy.mock.calls[0][0]
    expect(body.safe).toBe(false)
    expect(body.blocked_under_18).toBe(false)
    expect(body.checked_rule_count).toBe(30)
    expect(body.excluded_product_ids).toEqual([
      "prod_bone_k2",
      "prod_stress_ash",
      "prod_omega_fish",
    ])
    expect(body.safe_product_ids).toEqual(["prod_sleep_mag"])
    expect(
      body.flags.some(
        (f: { rule_code: string; reason: string }) =>
          f.rule_code === "INT-01" && f.reason.length > 10
      )
    ).toBe(true)
  })
})
