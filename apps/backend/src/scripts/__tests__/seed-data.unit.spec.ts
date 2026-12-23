/// <reference types="jest" />
import { computeDoseComparison } from "../../modules/science/service"
import {
  CERTIFICATES_DATA,
  computeNinetyServingUsdOneTime,
  computeVariantPricing,
  EVIDENCE_GRADES_DATA,
  GOALS_DATA,
  INGREDIENTS_DATA,
  INTERACTION_RULES_DATA,
  PRODUCTS_DATA,
  RECOMMENDATION_RULES_DATA,
  REVIEWS_DATA,
  STUDIES_DATA,
  validateSeedFixtures,
} from "../seed-data"

describe("Halden Health seed fixtures", () => {
  it("matches all required volumes and referential integrity checks", () => {
    const summary = validateSeedFixtures()

    expect(summary.goals).toBe(8)
    expect(summary.ingredients).toBe(60)
    expect(summary.products).toBe(40)
    expect(summary.capsuleProductsWith90Pack).toBe(20)
    expect(summary.evidenceGrades).toBe(150)
    expect(summary.studies).toBe(200)
    expect(summary.interactionRules).toBe(30)
    expect(summary.recommendationRules).toBe(80)

    // 5 products per goal across all 8 goals
    for (const goal of GOALS_DATA) {
      const forGoal = PRODUCTS_DATA.filter((p) => p.goal_slug === goal.slug)
      expect(forGoal).toHaveLength(5)
    }

    // Mix of A, B, and C grades
    const gradeCounts = { A: 0, B: 0, C: 0 }
    for (const entry of EVIDENCE_GRADES_DATA) {
      if (entry.grade === "A" || entry.grade === "B" || entry.grade === "C") {
        gradeCounts[entry.grade]++
      }
    }
    expect(gradeCounts.A).toBeGreaterThanOrEqual(10)
    expect(gradeCounts.B).toBeGreaterThanOrEqual(40)
    expect(gradeCounts.C).toBeGreaterThanOrEqual(40)

    // Every product's (lead ingredient, goal) matches its lead_grade in EVIDENCE_GRADES_DATA
    for (const product of PRODUCTS_DATA) {
      const lead = product.formula.find((line) => line.is_lead)
      expect(lead).toBeDefined()
      const matchingGrade = EVIDENCE_GRADES_DATA.find(
        (g) =>
          g.ingredient_slug === lead!.ingredient_slug &&
          g.goal_slug === product.goal_slug
      )
      expect(matchingGrade?.grade).toBe(product.lead_grade)
    }

    // 1-3 certificates and 5-15 reviews per SKU, all flagged is_demo_data
    for (const product of PRODUCTS_DATA) {
      const certs = CERTIFICATES_DATA.filter(
        (c) => c.product_sku === product.sku
      )
      expect(certs.length).toBeGreaterThanOrEqual(1)
      expect(certs.length).toBeLessThanOrEqual(3)
      for (const cert of certs) {
        expect(cert.is_demo_data).toBe(true)
      }

      const reviews = REVIEWS_DATA.filter((r) => r.product_sku === product.sku)
      expect(reviews.length).toBeGreaterThanOrEqual(5)
      expect(reviews.length).toBeLessThanOrEqual(15)
      for (const review of reviews) {
        expect(review.is_demo_data).toBe(true)
        expect(review.author_label).toMatch(/^Verified Demo Buyer #\d+$/)
      }
    }

    for (const study of STUDIES_DATA) {
      expect(study.is_demo_data).toBe(true)
    }
  })

  it("flags SLP-04, FOC-05, and STR-04 as deliberately under-dosed (< 50% of study_dose)", () => {
    const expectedUnderDosed = new Set(["SLP-04", "FOC-05", "STR-04"])

    for (const product of PRODUCTS_DATA) {
      const lead = product.formula.find((line) => line.is_lead)!
      const comparison = computeDoseComparison(
        lead.amount_per_serving,
        lead.study_dose
      )

      if (expectedUnderDosed.has(product.sku)) {
        expect(comparison.is_under_dosed).toBe(true)
        expect(comparison.study_dose_pct).toBeLessThan(50)
      } else {
        expect(comparison.is_under_dosed).toBe(false)
        expect(comparison.study_dose_pct).toBeGreaterThanOrEqual(50)
      }
    }
  })

  it("computes USD, GBP, and INR one-time and 15%-off subscription prices plus 90-serving capsule packs", () => {
    for (const product of PRODUCTS_DATA) {
      expect(product.has_90_serving_pack).toBe(
        product.format_category === "capsule"
      )

      const basePricing = computeVariantPricing(
        product.usd_one_time,
        product.usd_subscribe
      )
      expect(basePricing.usd.subscription).toBeCloseTo(
        product.usd_one_time * 0.85,
        2
      )
      expect(basePricing.gbp.one_time).toBeGreaterThan(0)
      expect(basePricing.gbp.subscription).toBeCloseTo(
        basePricing.gbp.one_time * 0.85,
        2
      )
      expect(basePricing.inr.one_time).toBeGreaterThan(0)
      expect(basePricing.inr.one_time % 50).toBe(0)
      expect(basePricing.inr.subscription).toBeCloseTo(
        basePricing.inr.one_time * 0.85,
        2
      )

      if (product.has_90_serving_pack) {
        const ninetyUsd = computeNinetyServingUsdOneTime(product.usd_one_time)
        expect(ninetyUsd).toBeCloseTo(product.usd_one_time * 3 * 0.9, 2)
      }
    }
  })

  it("contains zero real brands, real journals, author names, or disease treatment claims", () => {
    const fullCorpus = JSON.stringify({
      GOALS_DATA,
      INGREDIENTS_DATA,
      PRODUCTS_DATA,
      EVIDENCE_GRADES_DATA,
      STUDIES_DATA,
      CERTIFICATES_DATA,
      REVIEWS_DATA,
      INTERACTION_RULES_DATA,
      RECOMMENDATION_RULES_DATA,
    })

    const bannedBrandsJournalsAndAuthors = [
      /\bKSM-?66\b/i,
      /\bSensoril\b/i,
      /\bMagtein\b/i,
      /\bSuntheanine\b/i,
      /\bAffron\b/i,
      /\bCognizin\b/i,
      /\bBioPerine\b/i,
      /\bMeriva\b/i,
      /\bCreapure\b/i,
      /\bThorne\b/i,
      /\bMomentous\b/i,
      /\bAthletic Greens\b/i,
      /\bAG1\b/i,
      /\bPure Encapsulations\b/i,
      /\bNOW Foods\b/i,
      /\bSolgar\b/i,
      /\bNordic Naturals\b/i,
      /\bLife Extension\b/i,
      /\bGarden of Life\b/i,
      /\bNature Made\b/i,
      /\bHuberman\b/i,
      /\bAttia\b/i,
      /\bSinclair\b/i,
      /\bLancet\b/i,
      /\bJAMA\b/i,
      /\bBMJ\b/i,
      /\bNEJM\b/i,
      /\bNew England Journal\b/i,
      /\bNature Medicine\b/i,
      /\bAmerican Journal of Clinical Nutrition\b/i,
      /\bAJCN\b/i,
      /\bBritish Journal of Nutrition\b/i,
      /\bPubMed\b/i,
      /\bCochrane\b/i,
      /\bet al\.?\b/i,
      /\bDr\.\s+[A-Z]/,
      /\bPh\.?D\b/i,
    ]

    for (const pattern of bannedBrandsJournalsAndAuthors) {
      expect(fullCorpus).not.toMatch(pattern)
    }

    // Check structure/function claims only across customer-facing claims, studies, grades, and reviews
    const efficacyCorpus = JSON.stringify({
      GOALS_DATA,
      PRODUCTS_DATA,
      EVIDENCE_GRADES_DATA,
      STUDIES_DATA,
      REVIEWS_DATA,
      RECOMMENDATION_RULES_DATA,
    })

    const bannedDiseaseClaims = [
      /\btreats?\b/i,
      /\bcures?\b/i,
      /\bheals?\b/i,
      /\binsomnia\b/i,
      /\bdepression\b/i,
      /\banxiety disorder\b/i,
      /\bADHD\b/i,
      /\bAlzheimer/i,
      /\bdementia\b/i,
      /\bcancer\b/i,
      /\bdiabetes\b/i,
      /\barthritis\b/i,
      /\bosteoporosis\b/i,
      /\bulcerative\b/i,
      /\bCOVID\b/i,
      /\binfluenza\b/i,
    ]

    for (const pattern of bannedDiseaseClaims) {
      expect(efficacyCorpus).not.toMatch(pattern)
    }
  })
})
