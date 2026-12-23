import { MedusaError } from "@medusajs/framework/utils"
import { computeDoseComparison } from "../../modules/science/service"
import { CERTIFICATES_DATA, CertificateFixture } from "./certificates"
import { EVIDENCE_GRADES_DATA, EvidenceGradeFixture } from "./evidence-grades"
import { GOALS_DATA, GoalFixture } from "./goals"
import { INGREDIENTS_DATA, IngredientFixture } from "./ingredients"
import {
  INTERACTION_RULES_DATA,
  InteractionRuleFixture,
} from "./interaction-rules"
import {
  ComputedVariantPricing,
  computeNinetyServingUsdOneTime,
  computeVariantPricing,
  FormulaLineSeed,
  ProductFixture,
  PRODUCTS_DATA,
  SafetyTag,
} from "./products"
import {
  RECOMMENDATION_RULES_DATA,
  RecommendationRuleFixture,
} from "./recommendation-rules"
import { ReviewFixture, REVIEWS_DATA } from "./reviews"
import { STUDIES_DATA, StudyFixture } from "./studies"

export {
  CERTIFICATES_DATA,
  CertificateFixture,
  ComputedVariantPricing,
  computeNinetyServingUsdOneTime,
  computeVariantPricing,
  EVIDENCE_GRADES_DATA,
  EvidenceGradeFixture,
  FormulaLineSeed,
  GOALS_DATA,
  GoalFixture,
  INGREDIENTS_DATA,
  IngredientFixture,
  INTERACTION_RULES_DATA,
  InteractionRuleFixture,
  ProductFixture,
  PRODUCTS_DATA,
  RECOMMENDATION_RULES_DATA,
  RecommendationRuleFixture,
  ReviewFixture,
  REVIEWS_DATA,
  SafetyTag,
  STUDIES_DATA,
  StudyFixture,
}

export type SeedValidationSummary = {
  goals: number
  ingredients: number
  products: number
  capsuleProductsWith90Pack: number
  evidenceGrades: number
  studies: number
  certificates: number
  reviews: number
  interactionRules: number
  recommendationRules: number
}

/**
 * Validates fixture volumes, referential integrity, under-dosed demo SKUs, and unique constraints
 * before running the database seed script.
 */
export function validateSeedFixtures(): SeedValidationSummary {
  if (GOALS_DATA.length !== 8) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Expected 8 goals, found ${GOALS_DATA.length}`)
  }
  if (INGREDIENTS_DATA.length !== 60) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Expected 60 ingredients, found ${INGREDIENTS_DATA.length}`)
  }
  if (PRODUCTS_DATA.length !== 40) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Expected 40 products, found ${PRODUCTS_DATA.length}`)
  }
  if (
    EVIDENCE_GRADES_DATA.length < 140 ||
    EVIDENCE_GRADES_DATA.length > 165
  ) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, 
      `Expected ~150 evidence grades, found ${EVIDENCE_GRADES_DATA.length}`
    )
  }
  if (STUDIES_DATA.length !== 200) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Expected 200 studies, found ${STUDIES_DATA.length}`)
  }
  if (INTERACTION_RULES_DATA.length !== 30) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, 
      `Expected 30 interaction rules, found ${INTERACTION_RULES_DATA.length}`
    )
  }
  if (
    RECOMMENDATION_RULES_DATA.length < 75 ||
    RECOMMENDATION_RULES_DATA.length > 85
  ) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, 
      `Expected ~80 recommendation rules, found ${RECOMMENDATION_RULES_DATA.length}`
    )
  }

  const goalSlugs = new Set(GOALS_DATA.map((g) => g.slug))
  const ingredientSlugs = new Set(INGREDIENTS_DATA.map((i) => i.slug))
  const productSkus = new Set(PRODUCTS_DATA.map((p) => p.sku))

  if (goalSlugs.size !== 8) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Duplicate goal slugs detected")
  }
  if (ingredientSlugs.size !== 60) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Duplicate ingredient slugs detected")
  }
  if (productSkus.size !== 40) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Duplicate product SKUs detected")
  }

  for (const product of PRODUCTS_DATA) {
    if (!goalSlugs.has(product.goal_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown goal_slug ${product.goal_slug} on ${product.sku}`)
    }
    for (const secondary of product.secondary_goal_slugs ?? []) {
      if (!goalSlugs.has(secondary)) {
        throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown secondary goal ${secondary} on ${product.sku}`)
      }
    }
    for (const line of product.formula) {
      if (!ingredientSlugs.has(line.ingredient_slug)) {
        throw new MedusaError(MedusaError.Types.INVALID_DATA, 
          `Unknown ingredient_slug ${line.ingredient_slug} on ${product.sku}`
        )
      }
    }
  }

  const underDosedExpected = new Set(["SLP-04", "FOC-05", "STR-04"])
  for (const sku of underDosedExpected) {
    const product = PRODUCTS_DATA.find((p) => p.sku === sku)
    const leadLine = product?.formula.find((f) => f.is_lead)
    const comparison = computeDoseComparison(
      leadLine?.amount_per_serving ?? 0,
      leadLine?.study_dose
    )
    if (!comparison.is_under_dosed) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Expected ${sku} lead line to be < 50% of study_dose`)
    }
  }

  const gradePairs = new Set<string>()
  for (const grade of EVIDENCE_GRADES_DATA) {
    if (!ingredientSlugs.has(grade.ingredient_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown ingredient ${grade.ingredient_slug} in grade`)
    }
    if (!goalSlugs.has(grade.goal_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown goal ${grade.goal_slug} in grade`)
    }
    const pairKey = `${grade.ingredient_slug}::${grade.goal_slug}`
    if (gradePairs.has(pairKey)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Duplicate evidence grade pair ${pairKey}`)
    }
    gradePairs.add(pairKey)
  }

  for (const study of STUDIES_DATA) {
    if (!ingredientSlugs.has(study.ingredient_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown ingredient ${study.ingredient_slug} in study`)
    }
    if (!goalSlugs.has(study.goal_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown goal ${study.goal_slug} in study`)
    }
  }

  const batchCodes = new Set<string>()
  for (const cert of CERTIFICATES_DATA) {
    if (!productSkus.has(cert.product_sku)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown product SKU ${cert.product_sku} in certificate`)
    }
    if (batchCodes.has(cert.batch_code)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Duplicate certificate batch_code ${cert.batch_code}`)
    }
    batchCodes.add(cert.batch_code)
  }

  for (const review of REVIEWS_DATA) {
    if (!productSkus.has(review.product_sku)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `Unknown product SKU ${review.product_sku} in review`)
    }
  }

  for (const rule of INTERACTION_RULES_DATA) {
    if (!ingredientSlugs.has(rule.ingredient_slug)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, 
        `Unknown ingredient ${rule.ingredient_slug} in interaction rule ${rule.code}`
      )
    }
  }

  for (const rule of RECOMMENDATION_RULES_DATA) {
    if (!productSkus.has(rule.product_sku)) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, 
        `Unknown product SKU ${rule.product_sku} in recommendation rule ${rule.code}`
      )
    }
  }

  const capsuleProductsWith90Pack = PRODUCTS_DATA.filter(
    (p) => p.has_90_serving_pack
  ).length

  return {
    goals: GOALS_DATA.length,
    ingredients: INGREDIENTS_DATA.length,
    products: PRODUCTS_DATA.length,
    capsuleProductsWith90Pack,
    evidenceGrades: EVIDENCE_GRADES_DATA.length,
    studies: STUDIES_DATA.length,
    certificates: CERTIFICATES_DATA.length,
    reviews: REVIEWS_DATA.length,
    interactionRules: INTERACTION_RULES_DATA.length,
    recommendationRules: RECOMMENDATION_RULES_DATA.length,
  }
}
