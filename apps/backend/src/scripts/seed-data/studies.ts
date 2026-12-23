import { EVIDENCE_GRADES_DATA } from "./evidence-grades"
import { INGREDIENTS_DATA } from "./ingredients"

export type StudyFixture = {
  ingredient_slug: string
  goal_slug: string
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: "A" | "B" | "C"
  is_demo_data: true
}

const FICTIONAL_JOURNALS = [
  "Nordic Archive of Nutritional Trials",
  "European Digest of Micronutrient Research",
  "Quarterly Bulletin of Human Supplementation",
  "Baltic Journal of Functional Physiology",
  "Caledonian Review of Botanical Science",
  "Alpine Annals of Preventive Nutrition",
  "North Sea Proceedings on Dietary Bioactives",
  "Scandinavian Monograph on Applied Metabolism",
  "Helvetic Reports in Nutritional Biochemistry",
  "Atlantic Compendium of Controlled Dietary Studies",
] as const

const GOAL_OUTCOME_ENDPOINTS: Record<string, string[]> = {
  sleep: [
    "evening sleep-onset latency questionnaires and next-morning refreshment scores",
    "actigraphy-derived overnight rest continuity and calm pre-bedtime relaxation ratings",
    "self-reported night-time awakenings and morning alertness visual analogue scales",
  ],
  energy: [
    "daytime vitality inventories, cellular cofactor status, and afternoon stamina ratings",
    "perceived exertion scores and steady midday alertness benchmarks",
    "serum micronutrient sufficiency markers alongside self-paced work stamina",
  ],
  focus: [
    "sustained-attention reaction tasks and digit-span working memory recall",
    "choice reaction accuracy and mental clarity scores during 90-minute cognitive blocks",
    "stroop task switching speed and subjective task engagement ratings",
  ],
  stress: [
    "perceived everyday pressure questionnaires and evening salivary cortisol rhythm",
    "daytime composure ratings during timed cognitive workload challenges",
    "self-reported emotional equilibrium and recovery scores across busy workweeks",
  ],
  gut: [
    "daily digestive comfort diaries, stool consistency scores, and post-meal ease",
    "gastrointestinal comfort questionnaires and regular transit timing",
    "post-prandial abdominal comfort ratings and microbiome diversity indices",
  ],
  immunity: [
    "seasonal upper-airway comfort diaries and baseline immune cell micronutrient levels",
    "mucosal barrier antioxidant capacity and seasonal wellness day counts",
    "serum trace-nutrient status and self-reported winter resilience scores",
  ],
  "hair-and-skin": [
    "corneometer stratum corneum hydration and cutometer skin elasticity measurements",
    "transepidermal moisture retention and surface texture smoothness assessments",
    "phototrichogram hair-fibre density counts and keratin lustre evaluations",
  ],
  "healthy-ageing": [
    "lower-body isometric strength output, lean mass preservation, and functional mobility",
    "cellular lipid balance, bone turnover biomarkers, and grip-strength maintenance",
    "muscle protein synthesis signalling and active-ageing physical performance batteries",
  ],
}

const STUDY_DESIGNS_BY_GRADE: Record<
  "A" | "B" | "C",
  Array<{ prefix: string; baseParticipants: number; baseWeeks: number }>
> = {
  A: [
    {
      prefix: "Multi-centre double-blind placebo-controlled trial of",
      baseParticipants: 240,
      baseWeeks: 12,
    },
    {
      prefix: "Parallel-group randomised controlled evaluation of daily",
      baseParticipants: 310,
      baseWeeks: 16,
    },
  ],
  B: [
    {
      prefix: "Randomised double-blind crossover trial examining",
      baseParticipants: 96,
      baseWeeks: 8,
    },
    {
      prefix: "Controlled parallel human supplementation study of",
      baseParticipants: 128,
      baseWeeks: 10,
    },
  ],
  C: [
    {
      prefix: "Exploratory placebo-controlled pilot trial of",
      baseParticipants: 44,
      baseWeeks: 6,
    },
    {
      prefix: "Single-centre controlled dose-response observation of",
      baseParticipants: 58,
      baseWeeks: 4,
    },
  ],
}

/**
 * Generates exact 200 fictional clinical study records aligned with EVIDENCE_GRADES_DATA.
 * Every study uses an invented journal name, structure/function endpoints only, and is_demo_data: true.
 */
function buildStudiesData(): StudyFixture[] {
  const ingredientNames = new Map(
    INGREDIENTS_DATA.map((item) => [item.slug, item.name])
  )
  const studies: StudyFixture[] = []

  // Pass 1: 1 study for each of the 150 graded pairs; Pass 2: 2nd study for top 50 A/B pairs = 200 studies.
  const secondPassCandidates = [
    ...EVIDENCE_GRADES_DATA.filter((item) => item.grade === "A"),
    ...EVIDENCE_GRADES_DATA.filter((item) => item.grade === "B"),
  ].slice(0, 50)

  const orderedPairs = [...EVIDENCE_GRADES_DATA, ...secondPassCandidates]

  orderedPairs.forEach((pair, index) => {
    const grade = pair.grade === "UNGRADED" ? "C" : pair.grade
    const ingredientName =
      ingredientNames.get(pair.ingredient_slug) ?? pair.ingredient_slug
    const designs = STUDY_DESIGNS_BY_GRADE[grade]
    const design = designs[index % designs.length]
    const endpoints =
      GOAL_OUTCOME_ENDPOINTS[pair.goal_slug] ?? GOAL_OUTCOME_ENDPOINTS.energy
    const endpoint = endpoints[index % endpoints.length]
    const journal = FICTIONAL_JOURNALS[index % FICTIONAL_JOURNALS.length]
    const year = 2016 + (index % 10)
    const participants = design.baseParticipants + ((index * 7) % 48)
    const weeks = design.baseWeeks + ((index % 3) * 2)
    const doseLabel =
      pair.typical_study_dose && pair.typical_study_unit
        ? `${pair.typical_study_dose} ${pair.typical_study_unit}/day`
        : "standardised daily intake"

    const outcomeMagnitude =
      grade === "A"
        ? "statistically consistent improvements"
        : grade === "B"
          ? "moderate positive improvements"
          : "modest preliminary improvements"

    studies.push({
      ingredient_slug: pair.ingredient_slug,
      goal_slug: pair.goal_slug,
      title: `${design.prefix} ${ingredientName} (${doseLabel}) on ${pair.goal_slug.replace(/-/g, " ")} parameters in healthy adults`,
      journal,
      year,
      participants,
      weeks,
      outcome: `Participants receiving ${ingredientName} at ${doseLabel} for ${weeks} weeks demonstrated ${outcomeMagnitude} in ${endpoint} compared with matched placebo, with good tolerability.`,
      grade,
      is_demo_data: true,
    })
  })

  return studies
}

export const STUDIES_DATA: StudyFixture[] = buildStudiesData()
