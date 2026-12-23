export type InteractionTriggerType =
  | "medication"
  | "condition"
  | "life_stage"
  | "sensitivity"
  | "diet_or_allergen"

export type InteractionTriggerCode =
  | "blood_thinners"
  | "antidepressants"
  | "thyroid_medication"
  | "blood_pressure_medication"
  | "antibiotics"
  | "pregnant_or_breastfeeding"
  | "caffeine_sensitive"
  | "renal_impairment"
  | "liver_impairment"
  | "upcoming_lab_tests"
  | "vegan_diet"
  | "fish_allergy"
  | "dairy_allergy"

export type InteractionSeverity = "exclude" | "caution" | "note"

export type InteractionRuleFixture = {
  code: string
  ingredient_slug: string
  trigger_type: InteractionTriggerType
  trigger_code: InteractionTriggerCode
  severity: InteractionSeverity
  headline: string
  plain_reason: string
  guidance: string
}

/**
 * Exact 30 safety interaction rules linking catalog ingredients to medication, life-stage,
 * sensitivity, and dietary/allergen flags for the Safety filter and Quiz engine.
 */
export const INTERACTION_RULES_DATA: InteractionRuleFixture[] = [
  // --- Blood thinners (7) ---
  {
    code: "INT-01",
    ingredient_slug: "vitamin-k2",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "exclude",
    headline: "Vitamin K2 conflicts with vitamin-K-antagonist blood thinners",
    plain_reason: "Menaquinone-7 directly participates in clotting-factor activation and can alter anticoagulation targets.",
    guidance: "Do not supplement vitamin K2 alongside prescription anticoagulants unless explicitly titrated by your prescribing clinician.",
  },
  {
    code: "INT-02",
    ingredient_slug: "omega-3-epa",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Marine EPA requires clinician review with blood thinners",
    plain_reason: "Concentrated long-chain omega-3 fatty acids can modestly influence platelet aggregation at higher intakes.",
    guidance: "Confirm total daily EPA + DHA intake with your physician or pharmacist if taking anticoagulant or antiplatelet therapy.",
  },
  {
    code: "INT-03",
    ingredient_slug: "omega-3-dha",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Marine DHA requires clinician review with blood thinners",
    plain_reason: "Combined marine omega-3 softgels contribute to total omega-3 intake alongside blood-thinning medication.",
    guidance: "Keep your care team informed when adding marine omega-3 supplements.",
  },
  {
    code: "INT-04",
    ingredient_slug: "algae-omega-3",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Algae EPA + DHA requires clinician review with blood thinners",
    plain_reason: "Microalgae omega-3 supplies the same bioactive EPA and DHA fatty acids as marine oil.",
    guidance: "Check with your prescriber before combining concentrated omega-3s with prescription blood thinners.",
  },
  {
    code: "INT-05",
    ingredient_slug: "quercetin",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Quercetin phytosome caution with anticoagulants",
    plain_reason: "Concentrated flavonoids may interact with drug-transport proteins and platelet pathways.",
    guidance: "Consult your pharmacist before pairing 500 mg quercetin with narrow-window anticoagulants.",
  },
  {
    code: "INT-06",
    ingredient_slug: "bromelain",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Bromelain enzyme caution with blood-thinning therapy",
    plain_reason: "Proteolytic pineapple-stem enzymes can have mild additive effects alongside antiplatelet or anticoagulant agents.",
    guidance: "Seek pharmacist advice before combining bromelain formulas with blood thinners.",
  },
  {
    code: "INT-07",
    ingredient_slug: "tart-cherry",
    trigger_type: "medication",
    trigger_code: "blood_thinners",
    severity: "caution",
    headline: "Concentrated tart cherry polyphenol caution with blood thinners",
    plain_reason: "High-polyphenol fruit concentrates warrant routine medication review when on anticoagulation.",
    guidance: "Discuss concentrated polyphenol powders with your clinician if taking prescription anticoagulants.",
  },

  // --- Antidepressants (3) ---
  {
    code: "INT-08",
    ingredient_slug: "saffron-extract",
    trigger_type: "medication",
    trigger_code: "antidepressants",
    severity: "exclude",
    headline: "Saffron extract excluded alongside prescription antidepressants",
    plain_reason: "Standardised Crocus sativus extracts influence serotonergic signalling pathways studied in mood trials.",
    guidance: "Avoid self-combining saffron supplements with SSRIs, SNRIs, or MAOIs without direct medical supervision.",
  },
  {
    code: "INT-09",
    ingredient_slug: "rhodiola-rosea",
    trigger_type: "medication",
    trigger_code: "antidepressants",
    severity: "caution",
    headline: "Rhodiola rosea caution with serotonergic or stimulating medications",
    plain_reason: "Adaptogenic rosavins and salidroside may overlap with monoamine pathways.",
    guidance: "Consult your prescribing physician before pairing Rhodiola with antidepressant medication.",
  },
  {
    code: "INT-10",
    ingredient_slug: "l-tyrosine",
    trigger_type: "medication",
    trigger_code: "antidepressants",
    severity: "exclude",
    headline: "L-Tyrosine excluded with MAOI antidepressant therapy",
    plain_reason: "Free-form tyrosine is a direct catecholamine precursor and can interact adversely with monoamine oxidase inhibitors.",
    guidance: "Do not take supplemental L-tyrosine if prescribed MAOI medication.",
  },

  // --- Thyroid medication (4) ---
  {
    code: "INT-11",
    ingredient_slug: "ashwagandha-root",
    trigger_type: "medication",
    trigger_code: "thyroid_medication",
    severity: "exclude",
    headline: "Ashwagandha root excluded with thyroid hormone medication",
    plain_reason: "Clinical studies report ashwagandha can alter circulating thyroid hormone levels and complicate dosing.",
    guidance: "Skip ashwagandha if taking thyroid replacement or anti-thyroid medication unless monitored by an endocrinologist.",
  },
  {
    code: "INT-12",
    ingredient_slug: "calcium-citrate",
    trigger_type: "medication",
    trigger_code: "thyroid_medication",
    severity: "note",
    headline: "Separate calcium citrate by 4 hours from thyroid tablets",
    plain_reason: "Divalent calcium binds oral thyroid hormone in the digestive tract and reduces absorption when swallowed together.",
    guidance: "Take Bone Support with dinner if you take thyroid medication on waking.",
  },
  {
    code: "INT-13",
    ingredient_slug: "iron-bisglycinate",
    trigger_type: "medication",
    trigger_code: "thyroid_medication",
    severity: "note",
    headline: "Separate Gentle Iron by 4 hours from thyroid medication",
    plain_reason: "Supplemental iron forms insoluble complexes with oral thyroid hormone when co-ingested.",
    guidance: "Space iron capsules at least 4 hours apart from morning thyroid tablets.",
  },
  {
    code: "INT-14",
    ingredient_slug: "lemon-balm",
    trigger_type: "medication",
    trigger_code: "thyroid_medication",
    severity: "caution",
    headline: "Lemon balm extract caution with thyroid medication",
    plain_reason: "Concentrated Melissa officinalis extracts have been studied for mild interactions with thyroid hormone binding.",
    guidance: "Check with your clinician before daily lemon balm use alongside thyroid therapy.",
  },

  // --- Pregnancy & breastfeeding (5) ---
  {
    code: "INT-15",
    ingredient_slug: "ashwagandha-root",
    trigger_type: "life_stage",
    trigger_code: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Ashwagandha is not recommended during pregnancy or breastfeeding",
    plain_reason: "Traditional safety monographs and modern guidelines advise against Withania somnifera extracts during gestation.",
    guidance: "Choose pregnancy-appropriate prenatal care guided by your obstetric clinician.",
  },
  {
    code: "INT-16",
    ingredient_slug: "rhodiola-rosea",
    trigger_type: "life_stage",
    trigger_code: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Rhodiola rosea excluded during pregnancy and lactation",
    plain_reason: "Controlled human safety data during pregnancy and breastfeeding are not established for Rhodiola extracts.",
    guidance: "Discontinue adaptogenic botanicals when pregnant or nursing.",
  },
  {
    code: "INT-17",
    ingredient_slug: "saw-palmetto",
    trigger_type: "life_stage",
    trigger_code: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Saw palmetto is contraindicated in pregnancy and breastfeeding",
    plain_reason: "Liposterolic berry extracts influence androgen metabolism and must not be used during gestation or lactation.",
    guidance: "Do not use Hair Density Complex while pregnant, trying to conceive, or breastfeeding.",
  },
  {
    code: "INT-18",
    ingredient_slug: "saffron-extract",
    trigger_type: "life_stage",
    trigger_code: "pregnant_or_breastfeeding",
    severity: "caution",
    headline: "Concentrated saffron extract caution in pregnancy",
    plain_reason: "Supplemental stigma extracts exceed culinary spice amounts and lack routine gestational safety trials.",
    guidance: "Consult your midwife or obstetric physician before taking concentrated botanicals.",
  },
  {
    code: "INT-19",
    ingredient_slug: "caffeine",
    trigger_type: "life_stage",
    trigger_code: "pregnant_or_breastfeeding",
    severity: "caution",
    headline: "Count supplemental caffeine toward the 200 mg/day pregnancy limit",
    plain_reason: "Caffeine clearance slows during pregnancy; total daily intake from drinks and supplements should stay below 200 mg.",
    guidance: "Prefer caffeine-free energy and focus options while pregnant or breastfeeding.",
  },

  // --- Caffeine sensitivity, blood pressure, antibiotics, renal, lab assays (6) ---
  {
    code: "INT-20",
    ingredient_slug: "caffeine",
    trigger_type: "sensitivity",
    trigger_code: "caffeine_sensitive",
    severity: "exclude",
    headline: "Contains oral caffeine — excluded for caffeine-sensitive profiles",
    plain_reason: "Even 50-100 mg oral caffeine can provoke restlessness or delayed sleep onset in slow caffeine metabolisers.",
    guidance: "Select non-stimulant focus or energy formulas such as Bacopa Memory or B-Complex Active.",
  },
  {
    code: "INT-21",
    ingredient_slug: "coq10-ubiquinol",
    trigger_type: "medication",
    trigger_code: "blood_pressure_medication",
    severity: "caution",
    headline: "Monitor blood pressure when pairing Ubiquinol with antihypertensives",
    plain_reason: "Ubiquinol may have mild additive vascular effects alongside blood-pressure-lowering medication.",
    guidance: "Share your supplement list with your physician if taking antihypertensive therapy.",
  },
  {
    code: "INT-22",
    ingredient_slug: "magnesium-glycinate",
    trigger_type: "medication",
    trigger_code: "antibiotics",
    severity: "note",
    headline: "Separate magnesium by 2-4 hours from fluoroquinolone or tetracycline antibiotics",
    plain_reason: "Chelated minerals can bind certain oral antibiotics in the gut if swallowed at the same time.",
    guidance: "Space evening magnesium at least 3 hours away from antibiotic doses.",
  },
  {
    code: "INT-23",
    ingredient_slug: "magnesium-l-threonate",
    trigger_type: "condition",
    trigger_code: "renal_impairment",
    severity: "caution",
    headline: "Supplemental magnesium requires medical clearance in kidney impairment",
    plain_reason: "Healthy kidneys excrete excess magnesium; reduced renal clearance increases accumulation risk.",
    guidance: "Consult your nephrologist or GP before supplementing magnesium if you have kidney impairment.",
  },
  {
    code: "INT-24",
    ingredient_slug: "creatine-monohydrate",
    trigger_type: "condition",
    trigger_code: "renal_impairment",
    severity: "caution",
    headline: "Creatine monohydrate raises serum creatinine readings and requires review in renal conditions",
    plain_reason: "Creatine breakdown elevates blood creatinine lab markers and warrants clinician oversight if kidney function is reduced.",
    guidance: "Inform your physician before taking creatine if you have pre-existing kidney concerns or upcoming renal lab panels.",
  },
  {
    code: "INT-25",
    ingredient_slug: "biotin",
    trigger_type: "condition",
    trigger_code: "upcoming_lab_tests",
    severity: "note",
    headline: "Pause 2,500 mcg biotin 72 hours before blood tests",
    plain_reason: "Supplemental biotin can skew streptavidin-biotin immunoassays including thyroid and cardiac lab panels.",
    guidance: "Stop Hair Density Complex 3 days prior to scheduled phlebotomy and inform the lab.",
  },

  // --- Diet & Allergen Exclusions (5) ---
  {
    code: "INT-26",
    ingredient_slug: "marine-collagen",
    trigger_type: "diet_or_allergen",
    trigger_code: "fish_allergy",
    severity: "exclude",
    headline: "Contains hydrolysed whitefish peptides (fish allergen)",
    plain_reason: "Derived directly from marine whitefish skin and unsuitable for fish-allergic or vegan customers.",
    guidance: "Exclude if allergic to fish or following a plant-based diet; consider Hyaluronic Skin Capsules instead.",
  },
  {
    code: "INT-27",
    ingredient_slug: "omega-3-epa",
    trigger_type: "diet_or_allergen",
    trigger_code: "fish_allergy",
    severity: "exclude",
    headline: "Marine fish oil allergen — switch to Algae Omega-3 (vegan)",
    plain_reason: "Refined pelagic fish oil carries a declarable fish allergen.",
    guidance: "Choose AGE-02 Algae Omega-3 (vegan) for fish-free EPA + DHA.",
  },
  {
    code: "INT-28",
    ingredient_slug: "whey-protein-isolate",
    trigger_type: "diet_or_allergen",
    trigger_code: "dairy_allergy",
    severity: "exclude",
    headline: "Contains cow's milk whey protein (dairy allergen)",
    plain_reason: "Micro-filtered whey isolate retains milk proteins and is unsafe for milk-allergic or vegan individuals.",
    guidance: "Exclude for dairy allergy or vegan diets.",
  },
  {
    code: "INT-29",
    ingredient_slug: "softgel-gelatin-shell",
    trigger_type: "diet_or_allergen",
    trigger_code: "vegan_diet",
    severity: "exclude",
    headline: "Bovine gelatin softgel shell — excluded for vegan/vegetarian profiles",
    plain_reason: "Standard lipid softgels use animal-derived gelatin.",
    guidance: "Filter for vegan capsules, powders, or AGE-02 tapioca-starch vegan softgels.",
  },
  {
    code: "INT-30",
    ingredient_slug: "citrus-pectin-gummy-base",
    trigger_type: "diet_or_allergen",
    trigger_code: "vegan_diet",
    severity: "exclude",
    headline: "Gelatin gummy matrix — excluded for vegan/vegetarian profiles",
    plain_reason: "Chewable gummies in this catalog use bovine gelatin for texture.",
    guidance: "Select vegan capsule or powder equivalents for your chosen goal.",
  },
]
