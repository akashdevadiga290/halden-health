import { INGREDIENTS_DATA } from "./ingredients"
import { PRODUCTS_DATA } from "./products"

export type EvidenceGradeFixture = {
  ingredient_slug: string
  goal_slug: string
  grade: "A" | "B" | "C" | "UNGRADED"
  summary: string
  typical_study_dose: number | null
  typical_study_unit: string | null
}

type CuratedGradeSeed = {
  ingredient_slug: string
  goal_slug: string
  grade: "A" | "B" | "C"
  summary: string
  typical_study_dose: number
  typical_study_unit: string
}

const DEFAULT_DOSES_BY_INGREDIENT: Record<
  string,
  { dose: number; unit: string; focus_phrase: string }
> = {
  "magnesium-glycinate": { dose: 200, unit: "mg", focus_phrase: "neuromuscular relaxation and evening mineral sufficiency" },
  "magnesium-citrate": { dose: 150, unit: "mg", focus_phrase: "electrolyte balance and muscular ease" },
  "magnesium-l-threonate": { dose: 2000, unit: "mg", focus_phrase: "central magnesium transport and calm cognitive performance" },
  "l-theanine": { dose: 200, unit: "mg", focus_phrase: "alpha-wave composure without daytime drowsiness" },
  glycine: { dose: 3, unit: "g", focus_phrase: "evening thermoregulation and restorative rest" },
  "lemon-balm": { dose: 600, unit: "mg", focus_phrase: "gentle botanical wind-down and calm mood" },
  "tart-cherry": { dose: 480, unit: "mg", focus_phrase: "polyphenol antioxidant recovery and sleep duration" },
  "vitamin-b12": { dose: 500, unit: "mcg", focus_phrase: "methylation cofactors and cellular energy metabolism" },
  folate: { dose: 400, unit: "mcg DFE", focus_phrase: "one-carbon metabolism and red-blood-cell formation" },
  "vitamin-b6": { dose: 10, unit: "mg", focus_phrase: "neurotransmitter cofactor synthesis and amino acid turnover" },
  "iron-bisglycinate": { dose: 18, unit: "mg", focus_phrase: "haemoglobin synthesis and oxygen transport when intake is low" },
  "vitamin-c": { dose: 500, unit: "mg", focus_phrase: "antioxidant status, collagen synthesis, and immune cell support" },
  "coq10-ubiquinol": { dose: 100, unit: "mg", focus_phrase: "mitochondrial electron transport and cellular vitality" },
  caffeine: { dose: 100, unit: "mg", focus_phrase: "sustained vigilance, reaction speed, and perceived alertness" },
  "vitamin-d3": { dose: 50, unit: "mcg", focus_phrase: "serum 25(OH)D maintenance, immune signalling, and bone mineral uptake" },
  "vitamin-k2": { dose: 90, unit: "mcg", focus_phrase: "osteocalcin carboxylation and balanced calcium utilisation" },
  "lions-mane": { dose: 1000, unit: "mg", focus_phrase: "fruiting-body beta-glucan intake for daily mental clarity" },
  "bacopa-monnieri": { dose: 300, unit: "mg", focus_phrase: "verbal recall and working memory across 8-12 week protocols" },
  "omega-3-epa": { dose: 600, unit: "mg", focus_phrase: "cell membrane lipid balance and healthy eicosanoid signalling" },
  "omega-3-dha": { dose: 400, unit: "mg", focus_phrase: "neuronal membrane phospholipid structure and cognitive maintenance" },
  "algae-omega-3": { dose: 800, unit: "mg", focus_phrase: "plant-derived EPA and DHA status for cardiovascular and brain ageing" },
  citicoline: { dose: 500, unit: "mg", focus_phrase: "phosphatidylcholine synthesis and sustained attentional focus" },
  "ashwagandha-root": { dose: 600, unit: "mg", focus_phrase: "perceived everyday stress resilience and evening cortisol rhythm" },
  "rhodiola-rosea": { dose: 400, unit: "mg", focus_phrase: "mental stamina during demanding cognitive workloads" },
  "saffron-extract": { dose: 30, unit: "mg", focus_phrase: "emotional equilibrium and positive daytime mood" },
  "probiotic-4-strain": { dose: 10, unit: "billion CFU", focus_phrase: "microbiome diversity and daily digestive comfort" },
  "psyllium-husk": { dose: 5, unit: "g", focus_phrase: "viscous soluble fibre viscosity and comfortable bowel regularity" },
  "digestive-enzyme-blend": { dose: 250, unit: "mg", focus_phrase: "macronutrient hydrolysis during heavier mixed meals" },
  "ginger-extract": { dose: 250, unit: "mg", focus_phrase: "gastric motility comfort after meals and during travel" },
  "peppermint-oil": { dose: 50, unit: "mg", focus_phrase: "lower-digestive smooth-muscle ease and post-meal comfort" },
  "l-glutamine": { dose: 5, unit: "g", focus_phrase: "enterocyte fuel availability and mucosal barrier maintenance" },
  "zinc-acetate": { dose: 13, unit: "mg", focus_phrase: "local ionic zinc availability during seasonal demand" },
  "zinc-bisglycinate": { dose: 15, unit: "mg", focus_phrase: "chelated trace-mineral status for keratin and antioxidant enzymes" },
  "elderberry-extract": { dose: 150, unit: "mg", focus_phrase: "berry anthocyanin intake for seasonal wellness routines" },
  quercetin: { dose: 500, unit: "mg", focus_phrase: "flavonol antioxidant activity and seasonal respiratory comfort" },
  bromelain: { dose: 100, unit: "mg", focus_phrase: "proteolytic enzyme pairing in seasonal bioflavonoid formulas" },
  "marine-collagen": { dose: 10, unit: "g", focus_phrase: "dermal elasticity and stratum corneum hydration peptides" },
  biotin: { dose: 2500, unit: "mcg", focus_phrase: "keratin cofactor sufficiency in individuals with low biotin intake" },
  "saw-palmetto": { dose: 320, unit: "mg", focus_phrase: "liposterolic berry fatty acids in hair-fullness routines" },
  "niacinamide-topical": { dose: 5, unit: "%", focus_phrase: "epidermal barrier lipid support and balanced sebum appearance" },
  "zinc-pca-topical": { dose: 1, unit: "%", focus_phrase: "surface oil balance paired with skin-identical humectant PCA" },
  "hyaluronic-acid": { dose: 120, unit: "mg", focus_phrase: "internal glycosaminoglycan moisture retention across 8-12 weeks" },
  phytoceramides: { dose: 30, unit: "mg", focus_phrase: "konjac glucosylceramide support for skin barrier hydration" },
  "creatine-monohydrate": { dose: 5, unit: "g", focus_phrase: "phosphocreatine resynthesis, lean strength, and cellular energy" },
  "calcium-citrate": { dose: 250, unit: "mg", focus_phrase: "modest organic calcium replenishment alongside D3 and K2" },
  taurine: { dose: 2, unit: "g", focus_phrase: "cellular osmoregulation and metabolic longevity markers" },
  "whey-protein-isolate": { dose: 25, unit: "g", focus_phrase: "essential amino acid delivery for lean muscle preservation" },
  "l-leucine": { dose: 2.5, unit: "g", focus_phrase: "anabolic leucine threshold signalling in resistance-trained adults" },
  "l-tyrosine": { dose: 1000, unit: "mg", focus_phrase: "catecholamine synthesis under acute cognitive fatigue" },
  "curcumin-phytosome": { dose: 500, unit: "mg", focus_phrase: "phospholipid-bound polyphenol support for post-activity joint comfort" },
  astaxanthin: { dose: 6, unit: "mg", focus_phrase: "carotenoid antioxidant protection for skin and visual endurance" },
  lutein: { dose: 10, unit: "mg", focus_phrase: "macular pigment density and screen-glare visual comfort" },
  "selenium-selenomethionine": { dose: 100, unit: "mcg", focus_phrase: "glutathione peroxidase antioxidant enzyme sufficiency" },
  "acetyl-l-carnitine": { dose: 1000, unit: "mg", focus_phrase: "mitochondrial acyl transport and mental stamina in older adults" },
}

const CURATED_GRADES: CuratedGradeSeed[] = [
  // Extra monograph ingredients across primary goals
  {
    ingredient_slug: "l-tyrosine",
    goal_slug: "focus",
    grade: "B",
    summary: "Multiple controlled trials support working-memory maintenance during acute sleep loss or demanding multitasking.",
    typical_study_dose: 1000,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "l-tyrosine",
    goal_slug: "stress",
    grade: "B",
    summary: "Human trials show catecholamine precursor support under acute environmental or workload pressure.",
    typical_study_dose: 1000,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "curcumin-phytosome",
    goal_slug: "healthy-ageing",
    grade: "B",
    summary: "Randomised human studies demonstrate comfortable mobility and post-exercise recovery with phospholipid-bound curcumin.",
    typical_study_dose: 500,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "curcumin-phytosome",
    goal_slug: "immunity",
    grade: "C",
    summary: "Preliminary human trials track systemic antioxidant markers, though sample sizes remain modest.",
    typical_study_dose: 500,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "astaxanthin",
    goal_slug: "hair-and-skin",
    grade: "B",
    summary: "Controlled 8-week trials report improved skin moisture retention and elasticity with microalgae astaxanthin.",
    typical_study_dose: 6,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "astaxanthin",
    goal_slug: "healthy-ageing",
    grade: "C",
    summary: "Small human studies examine lipid oxidation and visual stamina during prolonged screen work.",
    typical_study_dose: 6,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "lutein",
    goal_slug: "healthy-ageing",
    grade: "A",
    summary: "Large multi-year human cohorts and randomised trials confirm macular pigment optical density support at 10 mg/day.",
    typical_study_dose: 10,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "lutein",
    goal_slug: "focus",
    grade: "B",
    summary: "Controlled trials connect higher macular carotenoid status with visual processing speed during sustained tasks.",
    typical_study_dose: 10,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "selenium-selenomethionine",
    goal_slug: "immunity",
    grade: "B",
    summary: "Human supplementation trials confirm reliable restoration of glutathione peroxidase activity when dietary selenium is low.",
    typical_study_dose: 100,
    typical_study_unit: "mcg",
  },
  {
    ingredient_slug: "selenium-selenomethionine",
    goal_slug: "healthy-ageing",
    grade: "B",
    summary: "Controlled studies support cellular selenoenzyme sufficiency in regions with selenium-poor soils.",
    typical_study_dose: 100,
    typical_study_unit: "mcg",
  },
  {
    ingredient_slug: "acetyl-l-carnitine",
    goal_slug: "energy",
    grade: "B",
    summary: "Randomised trials in older adults report reduced perceived mental and physical tiredness across 8-12 weeks.",
    typical_study_dose: 1000,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "acetyl-l-carnitine",
    goal_slug: "focus",
    grade: "C",
    summary: "Smaller human studies suggest mild attention support, with strongest findings restricted to older cohorts.",
    typical_study_dose: 1000,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "creatine-monohydrate",
    goal_slug: "energy",
    grade: "A",
    summary: "Extensive randomised trials confirm rapid ATP-phosphocreatine replenishment during repeated high-demand effort.",
    typical_study_dose: 5,
    typical_study_unit: "g",
  },
  {
    ingredient_slug: "creatine-monohydrate",
    goal_slug: "focus",
    grade: "B",
    summary: "Controlled human studies show working-memory support, particularly in plant-based eaters and sleep-restricted adults.",
    typical_study_dose: 5,
    typical_study_unit: "g",
  },
  {
    ingredient_slug: "omega-3-dha",
    goal_slug: "healthy-ageing",
    grade: "B",
    summary: "Consistent human trials verify triglyceride DHA incorporation into cell membranes for long-term cognitive and lipid maintenance.",
    typical_study_dose: 400,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "omega-3-epa",
    goal_slug: "healthy-ageing",
    grade: "A",
    summary: "Large randomised trials establish marine EPA support for normal blood triglyceride maintenance and cellular lipid balance.",
    typical_study_dose: 600,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "vitamin-d3",
    goal_slug: "healthy-ageing",
    grade: "A",
    summary: "Well-replicated trials demonstrate reliable serum 25(OH)D restoration and calcium absorption support in adults with low sun exposure.",
    typical_study_dose: 50,
    typical_study_unit: "mcg",
  },
  {
    ingredient_slug: "psyllium-husk",
    goal_slug: "healthy-ageing",
    grade: "A",
    summary: "Numerous controlled trials confirm soluble psyllium gel supports healthy blood lipid levels alongside digestive regularity.",
    typical_study_dose: 5,
    typical_study_unit: "g",
  },
  {
    ingredient_slug: "l-theanine",
    goal_slug: "focus",
    grade: "A",
    summary: "Replicated crossover trials show 200 mg L-theanine paired with moderate caffeine improves task-switching accuracy and reduces jitter.",
    typical_study_dose: 200,
    typical_study_unit: "mg",
  },
  {
    ingredient_slug: "l-theanine",
    goal_slug: "stress",
    grade: "B",
    summary: "Controlled human studies report calmer subjective stress scores during acute laboratory cognitive tasks.",
    typical_study_dose: 200,
    typical_study_unit: "mg",
  },
]

const SECONDARY_CROSS_GOAL_MATRIX: Array<{
  goal_slug: string
  grade: "A" | "B" | "C"
  ingredients: string[]
}> = [
  {
    goal_slug: "sleep",
    grade: "B",
    ingredients: [
      "magnesium-l-threonate",
      "magnesium-citrate",
      "ashwagandha-root",
      "lemon-balm",
      "taurine",
    ],
  },
  {
    goal_slug: "sleep",
    grade: "C",
    ingredients: [
      "saffron-extract",
      "vitamin-b6",
      "vitamin-d3",
      "omega-3-dha",
      "probiotic-4-strain",
      "l-glutamine",
      "calcium-citrate",
    ],
  },
  {
    goal_slug: "energy",
    grade: "B",
    ingredients: [
      "folate",
      "vitamin-b6",
      "rhodiola-rosea",
      "l-theanine",
      "citicoline",
      "magnesium-glycinate",
      "magnesium-citrate",
      "whey-protein-isolate",
      "l-leucine",
    ],
  },
  {
    goal_slug: "energy",
    grade: "C",
    ingredients: [
      "vitamin-c",
      "vitamin-k2",
      "ashwagandha-root",
      "taurine",
      "l-tyrosine",
      "zinc-bisglycinate",
      "bacopa-monnieri",
      "lions-mane",
    ],
  },
  {
    goal_slug: "focus",
    grade: "B",
    ingredients: [
      "omega-3-dha",
      "algae-omega-3",
      "magnesium-l-threonate",
      "rhodiola-rosea",
      "vitamin-b12",
      "folate",
      "vitamin-b6",
    ],
  },
  {
    goal_slug: "focus",
    grade: "C",
    ingredients: [
      "coq10-ubiquinol",
      "ashwagandha-root",
      "saffron-extract",
      "taurine",
      "astaxanthin",
      "curcumin-phytosome",
      "iron-bisglycinate",
    ],
  },
  {
    goal_slug: "stress",
    grade: "B",
    ingredients: [
      "magnesium-glycinate",
      "lemon-balm",
      "omega-3-epa",
      "vitamin-b6",
      "vitamin-c",
    ],
  },
  {
    goal_slug: "stress",
    grade: "C",
    ingredients: [
      "glycine",
      "magnesium-citrate",
      "bacopa-monnieri",
      "lions-mane",
      "probiotic-4-strain",
      "taurine",
      "folate",
      "vitamin-b12",
    ],
  },
  {
    goal_slug: "gut",
    grade: "B",
    ingredients: [
      "peppermint-oil",
      "curcumin-phytosome",
      "zinc-bisglycinate",
    ],
  },
  {
    goal_slug: "gut",
    grade: "C",
    ingredients: [
      "magnesium-citrate",
      "bromelain",
      "quercetin",
      "marine-collagen",
      "glycine",
      "vitamin-d3",
      "algae-omega-3",
      "elderberry-extract",
    ],
  },
  {
    goal_slug: "immunity",
    grade: "A",
    ingredients: [
      "zinc-bisglycinate",
    ],
  },
  {
    goal_slug: "immunity",
    grade: "B",
    ingredients: [
      "probiotic-4-strain",
      "bromelain",
      "iron-bisglycinate",
      "folate",
      "vitamin-b12",
    ],
  },
  {
    goal_slug: "immunity",
    grade: "C",
    ingredients: [
      "ginger-extract",
      "l-glutamine",
      "omega-3-epa",
      "algae-omega-3",
      "tart-cherry",
      "vitamin-b6",
      "astaxanthin",
      "taurine",
    ],
  },
  {
    goal_slug: "hair-and-skin",
    grade: "B",
    ingredients: [
      "vitamin-c",
      "zinc-bisglycinate",
      "zinc-pca-topical",
      "phytoceramides",
      "omega-3-epa",
    ],
  },
  {
    goal_slug: "hair-and-skin",
    grade: "C",
    ingredients: [
      "saw-palmetto",
      "glycine",
      "selenium-selenomethionine",
      "vitamin-d3",
      "algae-omega-3",
      "probiotic-4-strain",
      "curcumin-phytosome",
      "lutein",
      "coq10-ubiquinol",
    ],
  },
  {
    goal_slug: "healthy-ageing",
    grade: "A",
    ingredients: [
      "l-leucine",
    ],
  },
  {
    goal_slug: "healthy-ageing",
    grade: "B",
    ingredients: [
      "vitamin-k2",
      "magnesium-glycinate",
      "coq10-ubiquinol",
      "marine-collagen",
      "glycine",
      "vitamin-b12",
      "folate",
    ],
  },
  {
    goal_slug: "healthy-ageing",
    grade: "C",
    ingredients: [
      "acetyl-l-carnitine",
      "quercetin",
      "tart-cherry",
      "citicoline",
      "bacopa-monnieri",
      "magnesium-l-threonate",
      "vitamin-c",
      "hyaluronic-acid",
      "zinc-bisglycinate",
    ],
  },
]

/**
 * Formats an honest plain-language evidence summary matching the assigned A/B/C tier.
 */
function buildGradeSummary(
  grade: "A" | "B" | "C",
  ingredientName: string,
  goalSlug: string,
  focusPhrase: string
): string {
  const goalLabel = goalSlug.replace(/-/g, " ")
  if (grade === "A") {
    return `Strong, consistent findings across multiple large randomised controlled human trials supporting ${ingredientName} for ${goalLabel} via ${focusPhrase}.`
  }
  if (grade === "B") {
    return `Good human clinical evidence from several moderate-sized controlled studies supporting ${ingredientName} for ${goalLabel} (${focusPhrase}).`
  }
  return `Emerging or context-specific human evidence from smaller trials exploring ${ingredientName} in ${goalLabel} routines (${focusPhrase}).`
}

/**
 * Builds an exact 150-entry EvidenceGrade dataset with guaranteed uniqueness on (ingredient_slug, goal_slug)
 * and 100% alignment with all 40 catalog product lead grades.
 */
function buildEvidenceGradesData(): EvidenceGradeFixture[] {
  const activeIngredients = new Map(
    INGREDIENTS_DATA.filter((item) => !item.is_supporting).map((item) => [
      item.slug,
      item,
    ])
  )
  const records = new Map<string, EvidenceGradeFixture>()

  // 1. Lock in every product's lead ingredient + primary goal grade first so catalog badges always match.
  for (const product of PRODUCTS_DATA) {
    const leadLine = product.formula.find((line) => line.is_lead) ?? product.formula[0]
    if (!leadLine || !activeIngredients.has(leadLine.ingredient_slug)) {
      continue
    }
    const key = `${leadLine.ingredient_slug}::${product.goal_slug}`
    if (!records.has(key)) {
      const ingredient = activeIngredients.get(leadLine.ingredient_slug)!
      const defaults = DEFAULT_DOSES_BY_INGREDIENT[leadLine.ingredient_slug]
      records.set(key, {
        ingredient_slug: leadLine.ingredient_slug,
        goal_slug: product.goal_slug,
        grade: product.lead_grade,
        summary: buildGradeSummary(
          product.lead_grade,
          ingredient.name,
          product.goal_slug,
          defaults?.focus_phrase ?? "normal physiological function"
        ),
        typical_study_dose: leadLine.study_dose ?? defaults?.dose ?? null,
        typical_study_unit: leadLine.unit ?? defaults?.unit ?? null,
      })
    }
  }

  // 2. Add curated grade entries where not already locked by a lead product badge.
  for (const entry of CURATED_GRADES) {
    if (!activeIngredients.has(entry.ingredient_slug)) {
      continue
    }
    const key = `${entry.ingredient_slug}::${entry.goal_slug}`
    if (!records.has(key)) {
      records.set(key, {
        ingredient_slug: entry.ingredient_slug,
        goal_slug: entry.goal_slug,
        grade: entry.grade,
        summary: entry.summary,
        typical_study_dose: entry.typical_study_dose,
        typical_study_unit: entry.typical_study_unit,
      })
    }
  }

  // 3. Ensure every non-lead active ingredient inside each product has a grade for that product's goal.
  for (const product of PRODUCTS_DATA) {
    for (const line of product.formula) {
      if (!activeIngredients.has(line.ingredient_slug)) {
        continue
      }
      const key = `${line.ingredient_slug}::${product.goal_slug}`
      if (!records.has(key)) {
        const ingredient = activeIngredients.get(line.ingredient_slug)!
        const defaults = DEFAULT_DOSES_BY_INGREDIENT[line.ingredient_slug]
        records.set(key, {
          ingredient_slug: line.ingredient_slug,
          goal_slug: product.goal_slug,
          grade: product.lead_grade === "A" ? "B" : product.lead_grade,
          summary: buildGradeSummary(
            product.lead_grade === "A" ? "B" : product.lead_grade,
            ingredient.name,
            product.goal_slug,
            defaults?.focus_phrase ?? "targeted nutritional support"
          ),
          typical_study_dose: line.study_dose ?? defaults?.dose ?? null,
          typical_study_unit: line.unit ?? defaults?.unit ?? null,
        })
      }
    }
  }

  // 4. Fill cross-goal evidence matrix up to exact 150 unique (ingredient_slug, goal_slug) records.
  for (const group of SECONDARY_CROSS_GOAL_MATRIX) {
    for (const slug of group.ingredients) {
      if (records.size >= 150) {
        break
      }
      const ingredient = activeIngredients.get(slug)
      if (!ingredient) {
        continue
      }
      const key = `${slug}::${group.goal_slug}`
      if (records.has(key)) {
        continue
      }
      const defaults = DEFAULT_DOSES_BY_INGREDIENT[slug]
      records.set(key, {
        ingredient_slug: slug,
        goal_slug: group.goal_slug,
        grade: group.grade,
        summary: buildGradeSummary(
          group.grade,
          ingredient.name,
          group.goal_slug,
          defaults?.focus_phrase ?? "physiological cofactor maintenance"
        ),
        typical_study_dose: defaults?.dose ?? null,
        typical_study_unit: defaults?.unit ?? null,
      })
    }
  }

  return Array.from(records.values()).slice(0, 150)
}

export const EVIDENCE_GRADES_DATA: EvidenceGradeFixture[] = buildEvidenceGradesData()
