import { HEALTH_GOALS, resolveHealthGoal } from "@/lib/goals"
import { getBackendUrl } from "@/lib/medusa"
import {
  buildFallbackShopCatalog,
  fetchShopCatalog,
  type ShopGrade,
  type ShopProductItem,
} from "@/lib/shop-catalog"

export type IngredientGradeValue = "A" | "B" | "C" | "UNGRADED"

export type IngredientGoalRef = {
  id?: string
  slug: string
  name: string
  colorHex: string
  lighterHex: string
}

export type IngredientGradeByGoal = {
  id: string
  grade: IngredientGradeValue
  summary: string
  typicalStudyDose: number | null
  typicalStudyUnit: string | null
  goal: IngredientGoalRef
}

export type IngredientStudyItem = {
  id: string
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: IngredientGradeValue
  isDemoData: boolean
  goal: IngredientGoalRef
}

export type IngredientProductDose = {
  product: ShopProductItem
  amountPerServing: number | null
  unit: string | null
  formUsed: string | null
  studyDose: number | null
  studyDosePct: number | null
  isUnderDosed: boolean
  isLead: boolean
}

export type IngredientListItem = {
  id: string
  slug: string
  name: string
  form: string
  whyForm: string | null
  source: string
  description: string | null
  bestGrade: IngredientGradeValue
  primaryGoal: IngredientGoalRef
  studyCount: number
  gradesByGoal: IngredientGradeByGoal[]
  safety: {
    upperLimit: string | null
    safetyNotes: string | null
    allergens: string[]
  }
  isSupporting: boolean
}

export type IngredientDetailData = IngredientListItem & {
  categoryLabel: string
  formsListText: string
  studies: IngredientStudyItem[]
  products: IngredientProductDose[]
  productSafetyTags: string[]
  interactionsText: string
  whoShouldAvoidText: string
}

export type IngredientGoalFilterSlug =
  | "all"
  | "sleep"
  | "stress"
  | "focus"
  | "energy"
  | "gut"
  | "immunity"
  | "hair-and-skin"
  | "healthy-ageing"

export const INGREDIENT_GOAL_FILTERS: Array<{
  slug: IngredientGoalFilterSlug
  label: string
}> = [
  { slug: "all", label: "ALL" },
  { slug: "sleep", label: "SLEEP" },
  { slug: "stress", label: "STRESS" },
  { slug: "focus", label: "FOCUS" },
  { slug: "energy", label: "ENERGY" },
  { slug: "gut", label: "GUT" },
  { slug: "immunity", label: "IMMUNITY" },
  { slug: "hair-and-skin", label: "HAIR AND SKIN" },
  { slug: "healthy-ageing", label: "AGEING" },
]

export const INGREDIENT_GRADE_FILTERS: ShopGrade[] = ["A", "B", "C"]

export const ALPHABET_LETTERS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
] as const

type FallbackIngredientSeed = {
  slug: string
  name: string
  categoryLabel: string
  formsListText: string
  form: string
  whyForm: string
  source: string
  description: string
  upperLimit: string | null
  safetyNotes: string
  interactionsText?: string
  whoShouldAvoidText?: string
  allergens?: string[]
  isSupporting?: boolean
  grades: Array<{
    goalSlug: string
    grade: "A" | "B" | "C"
    dose: number | null
    unit: string | null
    summary?: string
  }>
  products?: Array<{
    handle: string
    amount: number
    unit: string
    studyDose: number | null
    isLead?: boolean
  }>
}

const GRADE_RANK: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  UNGRADED: 3,
}

/**
 * Fallback metadata for all 60 Halden Health ingredients aligned with backend Science fixtures.
 */
const FALLBACK_INGREDIENTS: FallbackIngredientSeed[] = [
  {
    slug: "acetyl-l-carnitine",
    name: "Acetyl-L-Carnitine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Acetyl-L-carnitine HCl, L-carnitine tartrate",
    form: "Acetyl-L-carnitine HCl",
    whyForm: "Acetylated ester crosses biological membranes more readily than plain L-carnitine tartrate.",
    source: "Synthetic amino-acid derivative (vegan)",
    description: "Mitochondrial acyl-group carrier studied for mental fatigue in older adults.",
    upperLimit: "2,000 mg/day",
    safetyNotes: "Use caution if prone to thyroid hormone sensitivity.",
    grades: [
      { goalSlug: "energy", grade: "B", dose: 1000, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 1000, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 1000, unit: "mg" },
    ],
  },
  {
    slug: "algae-omega-3",
    name: "Algae Omega-3 (EPA + DHA)",
    categoryLabel: "INGREDIENTS / FATTY ACID",
    formsListText: "Algae triglyceride oil, ethyl ester",
    form: "Schizochytrium sp. microalgae triglyceride oil",
    whyForm: "Plant-based marine omega-3 straight from microalgae without fish allergens or ocean contaminants.",
    source: "Closed-tank fermentation of Schizochytrium sp. microalgae",
    description: "Vegan source of preformed EPA and DHA fatty acids for healthy ageing and brain membranes.",
    upperLimit: "3,000 mg/day combined EPA + DHA",
    safetyNotes: "Use caution if taking prescription blood thinners.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "B", dose: 800, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 800, unit: "mg" },
      { goalSlug: "gut", grade: "C", dose: 800, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 800, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 800, unit: "mg" },
    ],
    products: [
      { handle: "algae-omega-3-vegan", amount: 800, unit: "mg", studyDose: 800, isLead: true },
    ],
  },
  {
    slug: "ashwagandha-root",
    name: "Ashwagandha Root Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Standardised root aqueous extract, whole-root powder",
    form: "Root-only extract standardised to 5% withanolides",
    whyForm: "Root-only aqueous extract avoids leaf cytotoxic withaferin A and matches clinical trial materials.",
    source: "Withania somnifera dried roots",
    description: "Adaptogenic root extract studied for perceived stress and evening cortisol balance.",
    upperLimit: "600 mg/day standardised extract",
    safetyNotes: "Avoid during pregnancy and breastfeeding; consult a physician if you have thyroid or autoimmune conditions.",
    grades: [
      { goalSlug: "stress", grade: "B", dose: 600, unit: "mg" },
      { goalSlug: "sleep", grade: "B", dose: 600, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 600, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 600, unit: "mg" },
    ],
    products: [
      { handle: "ashwagandha-root", amount: 600, unit: "mg", studyDose: 600, isLead: true },
      { handle: "calm-adaptogen-blend", amount: 300, unit: "mg", studyDose: 600 },
    ],
  },
  {
    slug: "astaxanthin",
    name: "Astaxanthin",
    categoryLabel: "INGREDIENTS / CAROTENOID",
    formsListText: "Natural esterified Haematococcus extract, synthetic astaxanthin",
    form: "Haematococcus pluvialis microalgae oleoresin",
    whyForm: "Natural esterified microalgae astaxanthin matches dermal and ocular antioxidant trials.",
    source: "Closed-photobioreactor Haematococcus pluvialis",
    description: "Lipid-soluble carotenoid studied for skin photoprotection support and visual fatigue.",
    upperLimit: "12 mg/day",
    safetyNotes: "Best absorbed with a fat-containing meal.",
    grades: [
      { goalSlug: "hair-and-skin", grade: "B", dose: 6, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 6, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 6, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 6, unit: "mg" },
    ],
  },
  {
    slug: "bacopa-monnieri",
    name: "Bacopa Monnieri",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Standardised 50% bacosides extract, raw herb leaf",
    form: "Whole-herb extract standardised to 50% bacosides",
    whyForm: "Standardised bacoside profile matches 12-week memory and recall trial protocols.",
    source: "Hydro-alcoholic extract of Bacopa monnieri aerial parts",
    description: "Traditional nootropic botanical studied for memory retention after 8-12 weeks of daily intake.",
    upperLimit: "600 mg/day extract",
    safetyNotes: "Take with food to minimise mild digestive motility effects; use caution with thyroid medication.",
    grades: [
      { goalSlug: "focus", grade: "B", dose: 300, unit: "mg" },
      { goalSlug: "stress", grade: "C", dose: 300, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 300, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 300, unit: "mg" },
    ],
    products: [
      { handle: "bacopa-memory", amount: 300, unit: "mg", studyDose: 300, isLead: true },
    ],
  },
  {
    slug: "biotin",
    name: "Biotin (Vitamin B7)",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "D-biotin, biocytin",
    form: "D-biotin",
    whyForm: "Physiologically active D-isomer at 2,500 mcg avoids extreme 10,000 mcg mega-doses.",
    source: "Purified D-biotin",
    description: "B-vitamin cofactor for keratin infrastructure in hair and nails.",
    upperLimit: "5,000 mcg/day practical supplemental ceiling",
    safetyNotes: "Pause 48-72 hours before laboratory blood tests (such as thyroid or troponin assays) due to assay interference.",
    grades: [{ goalSlug: "hair-and-skin", grade: "C", dose: 2500, unit: "mcg" }],
    products: [
      { handle: "hair-density-complex", amount: 2500, unit: "mcg", studyDose: 2500, isLead: true },
    ],
  },
  {
    slug: "elderberry-extract",
    name: "Black Elderberry Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Membrane-filtered anthocyanin extract, spray-dried juice",
    form: "Sambucus nigra fruit extract (14% anthocyanins)",
    whyForm: "Anthocyanin-standardised berry extract delivers consistent seasonal polyphenol levels.",
    source: "Membrane-filtered European black elderberries",
    description: "Berry flavonoid concentrate popular for seasonal wellness support.",
    upperLimit: "600 mg/day extract",
    safetyNotes: "Only processed ripe berry extract is used; generally well tolerated.",
    grades: [
      { goalSlug: "immunity", grade: "C", dose: 150, unit: "mg" },
      { goalSlug: "gut", grade: "C", dose: 150, unit: "mg" },
    ],
    products: [
      { handle: "elderberry-gummies", amount: 150, unit: "mg", studyDose: 300, isLead: true },
    ],
  },
  {
    slug: "softgel-gelatin-shell",
    name: "Bovine Gelatin Softgel Shell",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "Bovine gelatin",
    form: "Pharmaceutical-grade gelatin with vegetable glycerin",
    whyForm: "Protects oxygen-sensitive lipid actives against oxidation over shelf life.",
    source: "Pasture-raised bovine hide gelatin and plant glycerin",
    description: "Supporting softgel shell used on non-vegan oil formulas.",
    upperLimit: null,
    safetyNotes: "Not suitable for vegan or vegetarian diets.",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "digestive-enzyme-blend",
    name: "Broad-Spectrum Digestive Enzymes",
    categoryLabel: "INGREDIENTS / ENZYME",
    formsListText: "Fungal amylase/protease/lipase complex",
    form: "Fungal-derived amylase, protease, and lipase complex",
    whyForm: "Acid-stable microbial enzymes remain active across both stomach and upper intestinal pH.",
    source: "Aspergillus and Rhizopus fermentation (dairy-free)",
    description: "Multi-enzyme blend assisting macronutrient breakdown during heavier meals.",
    upperLimit: "750 mg/day",
    safetyNotes: "Avoid if you have active gastric ulcers unless advised by a clinician.",
    grades: [{ goalSlug: "gut", grade: "C", dose: 250, unit: "mg" }],
    products: [
      { handle: "digestive-enzymes", amount: 250, unit: "mg", studyDose: 250, isLead: true },
    ],
  },
  {
    slug: "bromelain",
    name: "Bromelain",
    categoryLabel: "INGREDIENTS / ENZYME",
    formsListText: "Pineapple stem bromelain (2,400 GDU/g)",
    form: "Pineapple stem proteolytic enzyme (2,400 GDU/g)",
    whyForm: "High gelatin-digesting-unit activity complements quercetin in seasonal blends.",
    source: "Ananas comosus stems",
    description: "Proteolytic plant enzyme paired with flavonoids for tissue and sinus comfort.",
    upperLimit: "500 mg/day",
    safetyNotes: "Avoid in pineapple allergy; use caution with anticoagulant medication.",
    grades: [
      { goalSlug: "immunity", grade: "B", dose: 100, unit: "mg" },
      { goalSlug: "gut", grade: "C", dose: 100, unit: "mg" },
    ],
    products: [
      { handle: "quercetin-bromelain", amount: 100, unit: "mg", studyDose: 150 },
    ],
  },
  {
    slug: "caffeine",
    name: "Caffeine",
    categoryLabel: "INGREDIENTS / ALKALOID",
    formsListText: "Natural green coffee caffeine, USP anhydrous",
    form: "Natural green coffee bean caffeine (oral) / USP caffeine (topical)",
    whyForm: "Measured milligram dosing avoids unpredictable brewed-beverage spikes.",
    source: "Decaffeination extract of Coffea arabica beans",
    description: "Adenosine-receptor antagonist supporting alertness and mental vigilance.",
    upperLimit: "400 mg/day total dietary caffeine (200 mg if pregnant)",
    safetyNotes: "Avoid late afternoon use; reduce intake if sensitive to stimulants or pregnant.",
    grades: [
      { goalSlug: "focus", grade: "A", dose: 100, unit: "mg" },
      { goalSlug: "energy", grade: "B", dose: 100, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 1, unit: "%" },
    ],
    products: [
      { handle: "focus-stack", amount: 100, unit: "mg", studyDose: 100, isLead: true },
      { handle: "clean-energy-gummies", amount: 50, unit: "mg", studyDose: 100, isLead: true },
      { handle: "caffeine-scalp-serum", amount: 1, unit: "%", studyDose: 1, isLead: true },
    ],
  },
  {
    slug: "calcium-citrate",
    name: "Calcium Citrate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Calcium citrate, calcium carbonate, microcrystalline hydroxyapatite",
    form: "Tetrahydrate calcium citrate",
    whyForm: "Absorbs well with or without stomach acid and avoids mega-dose single boluses.",
    source: "Purified mineral citrate salt",
    description: "Structural bone mineral dosed modestly at 200 mg alongside D3, K2, and magnesium.",
    upperLimit: "2,000 mg/day total dietary + supplemental",
    safetyNotes: "Separate by 2 hours from levothyroxine or iron supplements.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "B", dose: 250, unit: "mg" },
      { goalSlug: "sleep", grade: "C", dose: 250, unit: "mg" },
    ],
    products: [
      { handle: "bone-support", amount: 200, unit: "mg", studyDose: 250, isLead: true },
    ],
  },
  {
    slug: "citicoline",
    name: "Citicoline",
    categoryLabel: "INGREDIENTS / NOOTROPIC",
    formsListText: "CDP-choline, alpha-GPC, choline bitartrate",
    form: "CDP-choline (cytidine 5'-diphosphocholine)",
    whyForm: "Supplies both choline and cytidine precursors for phosphatidylcholine and acetylcholine synthesis.",
    source: "Enzymatic fermentation",
    description: "Bioavailable choline donor studied for sustained attention and mental energy.",
    upperLimit: "1,000 mg/day",
    safetyNotes: "Take earlier in the day if sensitive to evening mental stimulation.",
    grades: [
      { goalSlug: "focus", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "energy", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 500, unit: "mg" },
    ],
    products: [
      { handle: "citicoline-clarity", amount: 250, unit: "mg", studyDose: 500, isLead: true },
      { handle: "focus-stack", amount: 250, unit: "mg", studyDose: 500 },
    ],
  },
  {
    slug: "coq10-ubiquinol",
    name: "CoQ10 Ubiquinol",
    categoryLabel: "INGREDIENTS / COENZYME",
    formsListText: "Reduced ubiquinol in lipid carrier, dry ubiquinone",
    form: "Reduced active ubiquinol in lipid softgel",
    whyForm: "Reduced ubiquinol suspended in carrier lipids achieves higher plasma levels than dry ubiquinone powder.",
    source: "Yeast fermentation stabilized in oil matrix",
    description: "Mitochondrial electron-transport cofactor supporting cellular energy generation.",
    upperLimit: "300 mg/day",
    safetyNotes: "Discuss with a clinician if taking warfarin or blood-pressure medication.",
    grades: [
      { goalSlug: "energy", grade: "C", dose: 100, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 100, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 100, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 100, unit: "mg" },
    ],
    products: [
      { handle: "coq10-ubiquinol", amount: 100, unit: "mg", studyDose: 100, isLead: true },
    ],
  },
  {
    slug: "creatine-monohydrate",
    name: "Creatine Monohydrate",
    categoryLabel: "INGREDIENTS / AMINO DERIVATIVE",
    formsListText: "200-mesh micronised monohydrate, creatine HCl",
    form: "200-mesh micronised creatine monohydrate",
    whyForm: "Creatine monohydrate is the most extensively studied form; novel salts show no superiority over pure monohydrate.",
    source: "Synthetic sarcosine-cyanamide reaction (vegan, 99.9% pure)",
    description: "Phosphocreatine precursor supporting high-intensity strength, lean mass, and cognitive energy.",
    upperLimit: "5-10 g/day maintenance",
    safetyNotes: "May elevate serum creatinine lab readings without harming healthy kidneys; consult a doctor in kidney disease.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 5, unit: "g" },
      { goalSlug: "energy", grade: "A", dose: 5, unit: "g" },
      { goalSlug: "focus", grade: "B", dose: 5, unit: "g" },
    ],
    products: [
      { handle: "creatine-monohydrate", amount: 5, unit: "g", studyDose: 5, isLead: true },
    ],
  },
  {
    slug: "curcumin-phytosome",
    name: "Curcumin Phytosome",
    categoryLabel: "INGREDIENTS / POLYPHENOL",
    formsListText: "Sunflower phospholipid phytosome, piperine-enhanced extract",
    form: "Curcuma longa extract bound to sunflower phosphatidylcholine",
    whyForm: "Phospholipid complex improves absorption without piperine, avoiding CYP3A4 drug-metabolism inhibition.",
    source: "Turmeric rhizome extract",
    description: "Polyphenol complex studied for joint comfort and post-exercise recovery.",
    upperLimit: "1,000 mg/day complex",
    safetyNotes: "Avoid with bile-duct obstruction; use caution with anticoagulants.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "gut", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 500, unit: "mg" },
    ],
  },
  {
    slug: "folate",
    name: "Folate",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "L-5-MTHF calcium salt, folic acid",
    form: "L-5-Methyltetrahydrofolate calcium (5-MTHF)",
    whyForm: "Active methylated folate bypasses common MTHFR conversion bottlenecks.",
    source: "Crystalline calcium salt of L-5-MTHF",
    description: "Essential B-vitamin cofactor for DNA synthesis and homocysteine metabolism.",
    upperLimit: "1,000 mcg DFE/day supplemental",
    safetyNotes: "Do not exceed upper limits without confirming vitamin B12 sufficiency.",
    grades: [
      { goalSlug: "energy", grade: "B", dose: 400, unit: "mcg" },
      { goalSlug: "focus", grade: "B", dose: 400, unit: "mcg" },
      { goalSlug: "immunity", grade: "B", dose: 400, unit: "mcg" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 400, unit: "mcg" },
      { goalSlug: "stress", grade: "C", dose: 400, unit: "mcg" },
    ],
    products: [
      { handle: "b-complex-active", amount: 400, unit: "mcg", studyDose: 400 },
    ],
  },
  {
    slug: "citrus-pectin-gummy-base",
    name: "Gelatin Gummy Matrix",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "Gelatin and soluble tapioca fibre",
    form: "Pasture-derived gelatin with low-sugar tapioca fibre",
    whyForm: "Provides chewable gummy structure while keeping added sugars under 2 g per serving.",
    source: "Bovine gelatin and tapioca soluble fibre",
    description: "Supporting chewable base used across gummy supplements (flagged for vegan filtering).",
    upperLimit: null,
    safetyNotes: "Contains animal gelatin; excluded automatically for vegan/vegetarian profiles.",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "ginger-extract",
    name: "Ginger Root Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Standardised 5% gingerols extract, dried rhizome powder",
    form: "Zingiber officinale rhizome extract (5% gingerols)",
    whyForm: "Standardised gingerols provide consistent gastric-motility support in a compact serving.",
    source: "Supercritical CO2 and aqueous ginger rhizome extract",
    description: "Warming botanical studied for post-meal stomach comfort and travel queasiness.",
    upperLimit: "1,000 mg/day concentrated extract",
    safetyNotes: "High doses may cause mild warmth; use caution with anticoagulants.",
    grades: [
      { goalSlug: "gut", grade: "B", dose: 250, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 250, unit: "mg" },
    ],
    products: [
      { handle: "ginger-peppermint-gummies", amount: 250, unit: "mg", studyDose: 250, isLead: true },
    ],
  },
  {
    slug: "glycine",
    name: "Glycine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Free-form crystalline L-glycine",
    form: "Free-form crystalline L-glycine",
    whyForm: "Naturally sweet, fast-dissolving free amino acid allowing gram-level evening dosing.",
    source: "Purified amino acid synthesis",
    description: "Inhibitory neurotransmitter and structural amino acid studied for evening thermoregulation.",
    upperLimit: "10 g/day supplemental",
    safetyNotes: "Generally well tolerated; divide very large doses to avoid mild stomach fullness.",
    grades: [
      { goalSlug: "sleep", grade: "B", dose: 3, unit: "g" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 3, unit: "g" },
      { goalSlug: "stress", grade: "C", dose: 3, unit: "g" },
      { goalSlug: "gut", grade: "C", dose: 3, unit: "g" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 3, unit: "g" },
    ],
    products: [
      { handle: "glycine-sleep-powder", amount: 3, unit: "g", studyDose: 3, isLead: true },
      { handle: "deep-rest-complex", amount: 1, unit: "g", studyDose: 1.5 },
      { handle: "taurine-glycine-powder", amount: 2, unit: "g", studyDose: 3 },
    ],
  },
  {
    slug: "hyaluronic-acid",
    name: "Hyaluronic Acid (Oral)",
    categoryLabel: "INGREDIENTS / GLYCOSAMINOGLYCAN",
    formsListText: "300 kDa sodium hyaluronate, low-molecular HA",
    form: "Medium-molecular-weight sodium hyaluronate (300 kDa)",
    whyForm: "Fermentation-derived 300 kDa polymer matches oral skin-moisture clinical studies.",
    source: "Streptococcus zooepidemicus bio-fermentation (vegan)",
    description: "Water-binding glycosaminoglycan supporting stratum corneum hydration from within.",
    upperLimit: "240 mg/day",
    safetyNotes: "Well tolerated across 8-12 week trials.",
    grades: [
      { goalSlug: "hair-and-skin", grade: "C", dose: 120, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 120, unit: "mg" },
    ],
    products: [
      { handle: "hyaluronic-skin-capsules", amount: 120, unit: "mg", studyDose: 120, isLead: true },
    ],
  },
  {
    slug: "marine-collagen",
    name: "Hydrolysed Marine Collagen",
    categoryLabel: "INGREDIENTS / PEPTIDE",
    formsListText: "2 kDa hydrolysed fish collagen peptides, bovine collagen",
    form: "Low-molecular-weight type I fish collagen peptides (2,000 Da)",
    whyForm: "Enzymatically hydrolysed 2 kDa peptides dissolve cold and absorb efficiently as di- and tri-peptides.",
    source: "Wild-caught whitefish skin",
    description: "Bioactive hydroxyproline-rich peptides supporting skin elasticity and dermal hydration.",
    upperLimit: "20 g/day",
    safetyNotes: "Contains fish allergen; not suitable for vegan or fish-allergic individuals.",
    allergens: ["fish"],
    grades: [
      { goalSlug: "hair-and-skin", grade: "B", dose: 10, unit: "g" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 10, unit: "g" },
      { goalSlug: "gut", grade: "C", dose: 10, unit: "g" },
    ],
    products: [
      { handle: "marine-collagen", amount: 10, unit: "g", studyDose: 10, isLead: true },
    ],
  },
  {
    slug: "hypromellose-capsule",
    name: "Hypromellose Capsule Shell",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "HPMC cellulose capsule",
    form: "Plant-cellulose HPMC clear capsule",
    whyForm: "Vegan, inert, low-moisture shell with no titanium dioxide or synthetic dyes.",
    source: "Pine and spruce wood pulp cellulose",
    description: "Transparent supporting capsule shell listed for complete excipient disclosure.",
    upperLimit: null,
    safetyNotes: "Inert dietary fibre polymer.",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "iron-bisglycinate",
    name: "Iron Bisglycinate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Ferrous bisglycinate chelate, ferrous sulfate, ferric pyrophosphate",
    form: "Ferrous bisglycinate chelate",
    whyForm: "Amino-acid chelation improves absorption and reduces digestive discomfort compared with ferrous sulfate.",
    source: "Elemental iron chelated with two glycine molecules",
    description: "Essential mineral for haemoglobin synthesis and oxygen transport.",
    upperLimit: "45 mg/day elemental iron",
    safetyNotes: "Supplement iron only when dietary intake is low or deficiency risk is known; keep out of reach of children.",
    grades: [
      { goalSlug: "energy", grade: "A", dose: 18, unit: "mg" },
      { goalSlug: "immunity", grade: "B", dose: 18, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 18, unit: "mg" },
    ],
    products: [
      { handle: "gentle-iron", amount: 18, unit: "mg", studyDose: 18, isLead: true },
    ],
  },
  {
    slug: "l-glutamine",
    name: "L-Glutamine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Micronised free-form L-glutamine",
    form: "Micronised free-form L-glutamine",
    whyForm: "Unflavoured micronised crystals dissolve cleanly at 5 g physiological servings.",
    source: "Plant-substrate fermentation",
    description: "Conditionally essential amino acid serving as primary fuel for intestinal enterocytes.",
    upperLimit: "15 g/day supplemental",
    safetyNotes: "Consult a physician if you have severe liver disease.",
    grades: [
      { goalSlug: "gut", grade: "C", dose: 5, unit: "g" },
      { goalSlug: "sleep", grade: "C", dose: 5, unit: "g" },
      { goalSlug: "immunity", grade: "C", dose: 5, unit: "g" },
    ],
    products: [
      { handle: "l-glutamine-powder", amount: 5, unit: "g", studyDose: 5, isLead: true },
    ],
  },
  {
    slug: "l-leucine",
    name: "L-Leucine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Fermented instantised L-leucine, BCAA blend",
    form: "Fermented instantised L-leucine",
    whyForm: "Brings each shake to the ~2.5-3 g leucine threshold needed to trigger muscle protein synthesis in older adults.",
    source: "Plant-sugar fermentation",
    description: "Primary anabolic branched-chain amino acid signalling mTOR muscle protein synthesis.",
    upperLimit: "8 g/day supplemental",
    safetyNotes: "Best consumed alongside complete essential amino acids rather than alone on an empty stomach.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 2.5, unit: "g" },
      { goalSlug: "energy", grade: "B", dose: 2.5, unit: "g" },
    ],
    products: [
      { handle: "protein-leucine-shake", amount: 2.5, unit: "g", studyDose: 2.5 },
    ],
  },
  {
    slug: "l-theanine",
    name: "L-Theanine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Pure L-isomer fermented theanine, racemic DL-theanine",
    form: "Pure L-isomer amino acid",
    whyForm: "Isolated L-isomer matches the naturally occurring form in green tea leaves without racemic D-theanine.",
    source: "Bio-fermentation matching Camellia sinensis leaf amino acid",
    description: "Non-sedating amino acid that supports alpha-wave calm and smooths caffeine stimulation.",
    upperLimit: "600 mg/day",
    safetyNotes: "Monitor if taking blood-pressure-lowering medication.",
    grades: [
      { goalSlug: "focus", grade: "A", dose: 200, unit: "mg" },
      { goalSlug: "sleep", grade: "B", dose: 200, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 200, unit: "mg" },
      { goalSlug: "energy", grade: "B", dose: 200, unit: "mg" },
    ],
    products: [
      { handle: "focus-stack", amount: 200, unit: "mg", studyDose: 200 },
      { handle: "deep-rest-complex", amount: 200, unit: "mg", studyDose: 200 },
      { handle: "calm-night-gummies", amount: 100, unit: "mg", studyDose: 250, isLead: true },
    ],
  },
  {
    slug: "l-tyrosine",
    name: "L-Tyrosine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Free-form L-tyrosine, N-acetyl-L-tyrosine",
    form: "Free-form L-tyrosine",
    whyForm: "Free-form L-tyrosine raises plasma tyrosine more reliably than N-acetyl-L-tyrosine.",
    source: "Plant fermentation",
    description: "Catecholamine precursor studied under acute sleep-deprivation or cold-stress cognitive tasks.",
    upperLimit: "2,000 mg/day",
    safetyNotes: "Avoid with MAOI medications or hyperthyroidism.",
    grades: [
      { goalSlug: "focus", grade: "B", dose: 1000, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 1000, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 1000, unit: "mg" },
    ],
  },
  {
    slug: "lemon-balm",
    name: "Lemon Balm Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "5% rosmarinic acid extract, whole leaf",
    form: "Melissa officinalis aerial extract (5% rosmarinic acid)",
    whyForm: "Standardised rosmarinic acid content provides consistent botanical potency across batches.",
    source: "Aqueous-ethanolic extraction of Melissa officinalis leaves",
    description: "Traditional calming herb studied for evening relaxation and mild restlessness.",
    upperLimit: "1,200 mg/day",
    safetyNotes: "Use caution alongside thyroid medication or sedating agents.",
    grades: [
      { goalSlug: "sleep", grade: "B", dose: 600, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 600, unit: "mg" },
    ],
    products: [
      { handle: "calm-night-gummies", amount: 300, unit: "mg", studyDose: 650 },
    ],
  },
  {
    slug: "lions-mane",
    name: "Lion's Mane Extract",
    categoryLabel: "INGREDIENTS / MUSHROOM",
    formsListText: "100% fruiting body hot-water extract, mycelium biomass",
    form: "Hericium erinaceus 100% fruiting body hot-water extract (>25% beta-glucans)",
    whyForm: "Fruiting body extract avoids grain-spawn starch fillers common in mycelium-on-grain powders.",
    source: "Organic hardwood-grown Hericium erinaceus fruiting bodies",
    description: "Culinary-medicinal mushroom rich in beta-glucans and hericenones studied for cognitive clarity.",
    upperLimit: "3,000 mg/day",
    safetyNotes: "Avoid in known mushroom allergy.",
    grades: [
      { goalSlug: "focus", grade: "C", dose: 1000, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 1000, unit: "mg" },
      { goalSlug: "stress", grade: "C", dose: 1000, unit: "mg" },
    ],
    products: [
      { handle: "lions-mane", amount: 1000, unit: "mg", studyDose: 1000, isLead: true },
    ],
  },
  {
    slug: "lutein",
    name: "Lutein",
    categoryLabel: "INGREDIENTS / CAROTENOID",
    formsListText: "Free-form marigold lutein, lutein esters",
    form: "Free-form marigold flower lutein",
    whyForm: "Unesterified free lutein matches macular pigment density protocols.",
    source: "Tagetes erecta petals",
    description: "Macular carotenoid filtering high-energy blue light in retinal tissue.",
    upperLimit: "20 mg/day",
    safetyNotes: "Safe at standard 10-20 mg dietary-supplement levels.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 10, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 10, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 10, unit: "mg" },
    ],
  },
  {
    slug: "mct-carrier-oil",
    name: "MCT Carrier Oil",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "C8/C10 caprylic-capric triglycerides",
    form: "Caprylic/capric triglycerides (C8/C10)",
    whyForm: "Neutral, oxidation-resistant lipid carrier that aids fat-soluble vitamin micelle formation.",
    source: "Fractionated coconut oil (tree-nut allergen-free refined oil)",
    description: "Supporting lipid vehicle inside vitamin D3, K2, and ubiquinol softgels.",
    upperLimit: null,
    safetyNotes: "Inert carrier lipid (<250 mg per softgel).",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "magnesium-citrate",
    name: "Magnesium Citrate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Magnesium citrate, glycinate, oxide, L-threonate",
    form: "Organic magnesium citrate salt",
    whyForm: "Water-dispersible organic salt suited for powder drink mixes with reliable solubility.",
    source: "Citric acid reaction with purified magnesium carbonate",
    description: "Soluble magnesium salt supporting electrolyte balance and muscle relaxation.",
    upperLimit: "350 mg/day supplemental elemental magnesium",
    safetyNotes: "Higher doses may loosen stools in sensitive individuals.",
    grades: [
      { goalSlug: "sleep", grade: "B", dose: 150, unit: "mg" },
      { goalSlug: "energy", grade: "B", dose: 150, unit: "mg" },
      { goalSlug: "stress", grade: "C", dose: 150, unit: "mg" },
      { goalSlug: "gut", grade: "C", dose: 150, unit: "mg" },
    ],
    products: [
      { handle: "tart-cherry-magnesium", amount: 100, unit: "mg", studyDose: 150 },
    ],
  },
  {
    slug: "magnesium-glycinate",
    name: "Magnesium",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Glycinate, citrate, oxide, L-threonate",
    form: "Magnesium bisglycinate",
    whyForm: "Absorbs well and is gentle on the stomach.",
    source: "Mined mineral salts, bound to glycine",
    description:
      "An essential mineral that helps muscles and nerves work normally. Many adults get less than they need from food.",
    upperLimit: "Don’t take more than 350 mg a day from supplements unless your doctor advises it.",
    safetyNotes:
      "Some antibiotics, thyroid medication and bisphosphonates. Take 2 hours apart. People with kidney disease should consult a doctor first.",
    interactionsText:
      "Some antibiotics, thyroid medication and bisphosphonates. Take 2 hours apart.",
    whoShouldAvoidText:
      "People with kidney disease, unless their doctor advises it.",
    grades: [
      {
        goalSlug: "sleep",
        grade: "B",
        dose: 200,
        unit: "mg",
        summary: "Better sleep quality scores, mostly in older adults and people with low intake.",
      },
      {
        goalSlug: "stress",
        grade: "C",
        dose: 200,
        unit: "mg",
        summary: "Small trials suggest calmer mood; results are mixed.",
      },
      {
        goalSlug: "healthy-ageing",
        grade: "C",
        dose: 200,
        unit: "mg",
        summary: "Linked with bone density in cohort studies; few trials.",
      },
    ],
    products: [
      { handle: "magnesium-glycinate", amount: 200, unit: "mg", studyDose: 200, isLead: true },
      { handle: "tart-cherry-magnesium", amount: 150, unit: "mg", studyDose: 200 },
      { handle: "deep-rest-complex", amount: 100, unit: "mg", studyDose: 200 },
    ],
  },
  {
    slug: "magnesium-l-threonate",
    name: "Magnesium L-Threonate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Magnesium L-threonate, glycinate, citrate",
    form: "Magnesium salt of L-threonic acid",
    whyForm: "Selected for cognitive and stress formulas studying central nervous system magnesium transport.",
    source: "Chelation of magnesium with vitamin-C-derived L-threonic acid",
    description: "Specialised magnesium compound delivering 144 mg elemental magnesium per 2,000 mg serving.",
    upperLimit: "350 mg/day supplemental elemental magnesium",
    safetyNotes: "Consult a clinician if you have impaired kidney function.",
    grades: [
      { goalSlug: "sleep", grade: "B", dose: 2000, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 2000, unit: "mg" },
      { goalSlug: "stress", grade: "C", dose: 2000, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 2000, unit: "mg" },
    ],
    products: [
      { handle: "magnesium-l-threonate", amount: 2000, unit: "mg", studyDose: 2000, isLead: true },
    ],
  },
  {
    slug: "niacinamide-topical",
    name: "Niacinamide (Topical)",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "Low-nicotinic cosmetic niacinamide",
    form: "Low-nicotinic-acid cosmetic-grade vitamin B3 amide",
    whyForm: "Ultra-low residual nicotinic acid prevents skin flushing at 2-5% topical strength.",
    source: "Purified nicotinamide",
    description: "Barrier-supporting topical active that balances sebum and visibly refines skin texture.",
    upperLimit: "5% leave-on topical concentration",
    safetyNotes: "External use only; patch test on sensitive skin.",
    grades: [{ goalSlug: "hair-and-skin", grade: "B", dose: 5, unit: "%" }],
    products: [
      { handle: "niacinamide-5-serum", amount: 5, unit: "%", studyDose: 5, isLead: true },
    ],
  },
  {
    slug: "omega-3-dha",
    name: "Omega-3 DHA",
    categoryLabel: "INGREDIENTS / FATTY ACID",
    formsListText: "Re-esterified triglyceride DHA, ethyl ester",
    form: "Re-esterified triglyceride docosahexaenoic acid",
    whyForm: "Triglyceride form mirrors natural dietary lipid structure for steady uptake.",
    source: "Purified small pelagic fish oil",
    description: "Structural omega-3 fatty acid concentrated in neuronal and retinal membranes.",
    upperLimit: "3,000 mg/day combined EPA + DHA",
    safetyNotes: "Use caution alongside blood-thinning medication; fish allergen present in marine oil.",
    allergens: ["fish"],
    grades: [
      { goalSlug: "healthy-ageing", grade: "B", dose: 400, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 400, unit: "mg" },
      { goalSlug: "sleep", grade: "C", dose: 400, unit: "mg" },
    ],
    products: [
      { handle: "omega-3-brain", amount: 400, unit: "mg", studyDose: 400 },
    ],
  },
  {
    slug: "omega-3-epa",
    name: "Omega-3 EPA",
    categoryLabel: "INGREDIENTS / FATTY ACID",
    formsListText: "Re-esterified triglyceride EPA, ethyl ester",
    form: "Re-esterified triglyceride eicosapentaenoic acid",
    whyForm: "Triglyceride form offers superior absorption over synthetic ethyl esters.",
    source: "Purified small pelagic fish oil or cultivated microalgae",
    description: "Long-chain marine omega-3 fatty acid supporting cell membrane fluidity and cardiovascular balance.",
    upperLimit: "3,000 mg/day combined EPA + DHA",
    safetyNotes: "Use caution alongside anticoagulant or antiplatelet medication.",
    allergens: ["fish"],
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 600, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 600, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "B", dose: 600, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 600, unit: "mg" },
    ],
    products: [
      { handle: "omega-3-brain", amount: 600, unit: "mg", studyDose: 600, isLead: true },
    ],
  },
  {
    slug: "rice-hull-concentrate",
    name: "Organic Rice Hull Concentrate",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "Organic rice hull silica",
    form: "Oryza sativa silica flow agent",
    whyForm: "Replaces synthetic magnesium stearate during encapsulation using natural plant silica.",
    source: "Upcycled organic rice hulls",
    description: "Supporting capsule flow excipient disclosed for full label transparency.",
    upperLimit: null,
    safetyNotes: "Inert trace excipient (<25 mg per serving).",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "peppermint-oil",
    name: "Peppermint Leaf Oil",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Steam-distilled essential oil, enteric-coated peppermint",
    form: "Mentha piperita essential oil (standardised menthol)",
    whyForm: "Measured volatile oil content supports smooth-muscle digestive comfort.",
    source: "Steam-distilled Mentha piperita leaves",
    description: "Aromatic botanical oil supporting lower-digestive relaxation.",
    upperLimit: "200 mg/day",
    safetyNotes: "May aggravate gastro-oesophageal reflux in individuals prone to heartburn.",
    grades: [{ goalSlug: "gut", grade: "B", dose: 50, unit: "mg" }],
    products: [
      { handle: "ginger-peppermint-gummies", amount: 50, unit: "mg", studyDose: 180 },
    ],
  },
  {
    slug: "probiotic-4-strain",
    name: "4-Strain Lactic Probiotic Blend",
    categoryLabel: "INGREDIENTS / PROBIOTIC",
    formsListText: "Micro-encapsulated 4-strain blend (10B CFU)",
    form: "Micro-encapsulated Lactobacillus & Bifidobacterium (10B CFU)",
    whyForm: "Delayed-release acid-resistant strains verified to survive gastric transit through shelf expiry.",
    source: "Dairy-free bacterial fermentation",
    description: "Defined 4-strain blend supporting gut barrier comfort and regularity.",
    upperLimit: "50 billion CFU/day routine supplemental",
    safetyNotes: "Immunocompromised individuals should consult their physician before probiotic use.",
    grades: [
      { goalSlug: "gut", grade: "B", dose: 10, unit: "billion CFU" },
      { goalSlug: "immunity", grade: "B", dose: 10, unit: "billion CFU" },
      { goalSlug: "sleep", grade: "C", dose: 10, unit: "billion CFU" },
      { goalSlug: "stress", grade: "C", dose: 10, unit: "billion CFU" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 10, unit: "billion CFU" },
    ],
    products: [
      { handle: "daily-probiotic-10", amount: 10, unit: "billion CFU", studyDose: 10, isLead: true },
    ],
  },
  {
    slug: "psyllium-husk",
    name: "Psyllium Husk",
    categoryLabel: "INGREDIENTS / SOLUBLE FIBRE",
    formsListText: "98% purity milled seed husk, coarse whole husk",
    form: "Finely milled Plantago ovata seed husk (98% purity)",
    whyForm: "Non-fermenting gel-forming soluble fibre promotes regularity with less gas than rapid-fermenting prebiotics.",
    source: "Plantago ovata seed husks",
    description: "Viscous soluble fibre supporting bowel regularity and healthy lipid metabolism.",
    upperLimit: "15 g/day supplemental",
    safetyNotes: "Always mix with at least 250 ml water; separate oral medications by 2 hours.",
    grades: [
      { goalSlug: "gut", grade: "A", dose: 5, unit: "g" },
      { goalSlug: "healthy-ageing", grade: "A", dose: 5, unit: "g" },
    ],
    products: [
      { handle: "psyllium-fibre", amount: 5, unit: "g", studyDose: 5, isLead: true },
    ],
  },
  {
    slug: "quercetin",
    name: "Quercetin Phytosome",
    categoryLabel: "INGREDIENTS / FLAVONOID",
    formsListText: "Sunflower phospholipid phytosome, raw quercetin dihydrate",
    form: "Sophora japonica quercetin dispersed with sunflower phospholipids",
    whyForm: "Phospholipid dispersion improves oral bioavailability over poorly soluble raw quercetin dihydrate.",
    source: "Sophora japonica flower buds",
    description: "Plant flavonol supporting mast-cell stability and seasonal respiratory comfort.",
    upperLimit: "1,000 mg/day",
    safetyNotes: "Use caution alongside blood thinners or narrow-therapeutic-window medications.",
    grades: [
      { goalSlug: "immunity", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "gut", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 500, unit: "mg" },
    ],
    products: [
      { handle: "quercetin-bromelain", amount: 500, unit: "mg", studyDose: 500, isLead: true },
    ],
  },
  {
    slug: "rhodiola-rosea",
    name: "Rhodiola Rosea Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "3% rosavins / 1% salidroside root extract",
    form: "Root extract standardised to 3% rosavins and 1% salidroside",
    whyForm: "Classic 3:1 rosavin-to-salidroside ratio matches European fatigue and stress trials.",
    source: "Rhodiola rosea rhizomes",
    description: "Adaptogenic botanical supporting mental stamina under acute workload.",
    upperLimit: "600 mg/day",
    safetyNotes: "Avoid during pregnancy/breastfeeding; consult a doctor if taking antidepressants.",
    grades: [
      { goalSlug: "stress", grade: "B", dose: 400, unit: "mg" },
      { goalSlug: "energy", grade: "B", dose: 400, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 400, unit: "mg" },
    ],
    products: [
      { handle: "rhodiola-balance", amount: 400, unit: "mg", studyDose: 400, isLead: true },
    ],
  },
  {
    slug: "saffron-extract",
    name: "Saffron Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "Stigma extract (3.5% lepticrosalides), culinary spice",
    form: "Crocus sativus stigma extract (3.5% lepticrosalides)",
    whyForm: "HPLC-verified crocin and safranal content ensures authenticity and prevents adulteration.",
    source: "Hand-harvested Crocus sativus stigmas",
    description: "Concentrated botanical studied at 28-30 mg/day for positive mood and emotional balance.",
    upperLimit: "60 mg/day extract",
    safetyNotes: "Consult a clinician before combining with serotonergic antidepressants or during pregnancy.",
    grades: [
      { goalSlug: "stress", grade: "B", dose: 30, unit: "mg" },
      { goalSlug: "sleep", grade: "C", dose: 30, unit: "mg" },
      { goalSlug: "focus", grade: "C", dose: 30, unit: "mg" },
    ],
    products: [
      { handle: "saffron-mood", amount: 30, unit: "mg", studyDose: 30, isLead: true },
    ],
  },
  {
    slug: "saw-palmetto",
    name: "Saw Palmetto Extract",
    categoryLabel: "INGREDIENTS / BOTANICAL",
    formsListText: "CO2 lipid extract (45% fatty acids), dried berry powder",
    form: "Serenoa repens berry CO2 extract (45% fatty acids)",
    whyForm: "Supercritical CO2 extraction preserves the liposterolic fatty-acid profile.",
    source: "Mature Serenoa repens berries",
    description: "Botanical lipid extract studied in hair-density support formulas.",
    upperLimit: "320 mg/day",
    safetyNotes: "Contraindicated during pregnancy and breastfeeding; use caution with hormone therapies.",
    grades: [{ goalSlug: "hair-and-skin", grade: "C", dose: 320, unit: "mg" }],
    products: [
      { handle: "hair-density-complex", amount: 320, unit: "mg", studyDose: 320 },
    ],
  },
  {
    slug: "selenium-selenomethionine",
    name: "Selenium",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "L-selenomethionine, sodium selenite",
    form: "L-selenomethionine",
    whyForm: "Organic L-selenomethionine has >90% absorption compared with inorganic selenite.",
    source: "Yeast-free L-selenomethionine",
    description: "Essential trace element required for glutathione peroxidase and thyroid deiodinase enzymes.",
    upperLimit: "400 mcg/day total",
    safetyNotes: "Do not exceed 200 mcg supplemental daily due to narrow upper limit.",
    grades: [
      { goalSlug: "immunity", grade: "B", dose: 100, unit: "mcg" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 100, unit: "mcg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 100, unit: "mcg" },
    ],
  },
  {
    slug: "vegan-tapioca-softgel",
    name: "Tapioca Starch Vegan Softgel",
    categoryLabel: "INGREDIENTS / EXCIPIENT",
    formsListText: "Carrageenan-free tapioca shell",
    form: "Carrageenan-free tapioca starch & glycerin shell",
    whyForm: "Plant-based oxygen barrier shell specifically paired with vegan algae omega-3.",
    source: "Cassava root starch",
    description: "Supporting 100% plant-derived softgel capsule shell.",
    upperLimit: null,
    safetyNotes: "Inert plant starch shell.",
    isSupporting: true,
    grades: [],
  },
  {
    slug: "tart-cherry",
    name: "Tart Cherry Extract",
    categoryLabel: "INGREDIENTS / FRUIT EXTRACT",
    formsListText: "10:1 Montmorency skin concentrate, juice concentrate",
    form: "Montmorency Prunus cerasus skin concentrate (10:1)",
    whyForm: "Skin-enriched concentrate retains natural polyphenols and anthocyanins without excess sugar.",
    source: "Cold-concentrated Montmorency tart cherry skins",
    description: "Polyphenol-rich fruit extract supporting overnight recovery and evening wind-down.",
    upperLimit: "1,500 mg/day extract",
    safetyNotes: "Use caution with blood-thinning medication due to concentrated polyphenols.",
    grades: [
      { goalSlug: "sleep", grade: "C", dose: 480, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 480, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 480, unit: "mg" },
    ],
    products: [
      { handle: "tart-cherry-magnesium", amount: 480, unit: "mg", studyDose: 480, isLead: true },
    ],
  },
  {
    slug: "taurine",
    name: "Taurine",
    categoryLabel: "INGREDIENTS / AMINO ACID",
    formsListText: "Crystalline free-form taurine",
    form: "Crystalline free-form 2-aminoethanesulfonic acid",
    whyForm: "Pure water-soluble powder enables 1-2 g research doses without capsule bulk.",
    source: "Vegan chemical synthesis",
    description: "Sulfur-containing amino sulfonic acid involved in osmoregulation, bile conjugation, and healthy ageing research.",
    upperLimit: "3 g/day routine supplemental",
    safetyNotes: "Monitor alongside blood-pressure medications.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "C", dose: 2, unit: "g" },
      { goalSlug: "sleep", grade: "B", dose: 2, unit: "g" },
      { goalSlug: "energy", grade: "C", dose: 2, unit: "g" },
      { goalSlug: "focus", grade: "C", dose: 2, unit: "g" },
      { goalSlug: "stress", grade: "C", dose: 2, unit: "g" },
      { goalSlug: "immunity", grade: "C", dose: 2, unit: "g" },
    ],
    products: [
      { handle: "taurine-glycine-powder", amount: 2, unit: "g", studyDose: 2, isLead: true },
    ],
  },
  {
    slug: "vitamin-b12",
    name: "Vitamin B12",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "Methylcobalamin, adenosylcobalamin, cyanocobalamin",
    form: "Methylcobalamin",
    whyForm: "Coenzyme methylated form ready for cellular methylation and neurological pathways without conversion.",
    source: "Microbial fermentation",
    description: "Essential water-soluble vitamin for red blood cell formation and energy metabolism.",
    upperLimit: "2,000 mcg/day supplemental guideline",
    safetyNotes: "Well tolerated; high doses may occasionally trigger mild skin blemishes in sensitive individuals.",
    grades: [
      { goalSlug: "energy", grade: "B", dose: 500, unit: "mcg" },
      { goalSlug: "focus", grade: "B", dose: 500, unit: "mcg" },
      { goalSlug: "immunity", grade: "B", dose: 500, unit: "mcg" },
      { goalSlug: "healthy-ageing", grade: "B", dose: 500, unit: "mcg" },
      { goalSlug: "stress", grade: "C", dose: 500, unit: "mcg" },
    ],
    products: [
      { handle: "b-complex-active", amount: 500, unit: "mcg", studyDose: 500, isLead: true },
    ],
  },
  {
    slug: "vitamin-b6",
    name: "Vitamin B6",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "Pyridoxal-5'-phosphate (P5P), pyridoxine HCl",
    form: "Pyridoxal-5'-phosphate (P5P)",
    whyForm: "Active coenzyme P5P at conservative 10 mg dose avoids sensory nerve risks tied to high-dose pyridoxine HCl.",
    source: "Enzymatic phosphorylation",
    description: "Coenzyme supporting neurotransmitter synthesis and amino acid metabolism.",
    upperLimit: "25 mg/day long-term supplemental guideline",
    safetyNotes: "Avoid stacking multiple high-dose B6 supplements long term.",
    grades: [
      { goalSlug: "energy", grade: "B", dose: 10, unit: "mg" },
      { goalSlug: "focus", grade: "B", dose: 10, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 10, unit: "mg" },
      { goalSlug: "sleep", grade: "C", dose: 10, unit: "mg" },
      { goalSlug: "immunity", grade: "C", dose: 10, unit: "mg" },
    ],
    products: [
      { handle: "b-complex-active", amount: 10, unit: "mg", studyDose: 10 },
    ],
  },
  {
    slug: "vitamin-c",
    name: "Vitamin C",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "L-ascorbic acid, buffered ascorbate, liposomal C",
    form: "L-ascorbic acid",
    whyForm: "Bioidentical L-ascorbic acid supports antioxidant defence, collagen hydroxylation, and non-haem iron uptake.",
    source: "Fermentation-derived L-ascorbic acid",
    description: "Water-soluble antioxidant cofactor for immune cells and connective tissue.",
    upperLimit: "2,000 mg/day",
    safetyNotes: "Doses above 1,000 mg at once may cause osmotic digestive looseness.",
    grades: [
      { goalSlug: "immunity", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "stress", grade: "B", dose: 500, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 500, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 500, unit: "mg" },
    ],
    products: [
      { handle: "vitamin-c-500", amount: 500, unit: "mg", studyDose: 500, isLead: true },
      { handle: "gentle-iron", amount: 100, unit: "mg", studyDose: 100 },
    ],
  },
  {
    slug: "vitamin-d3",
    name: "Vitamin D3",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "Cholecalciferol (D3), ergocalciferol (D2)",
    form: "Cholecalciferol",
    whyForm: "Cholecalciferol raises and maintains serum 25(OH)D more reliably than vitamin D2.",
    source: "Lanolin or lichen-derived cholecalciferol in lipid carrier",
    description: "Fat-soluble secosteroid supporting calcium absorption, bone maintenance, and immune function.",
    upperLimit: "100 mcg (4,000 IU)/day",
    safetyNotes: "Check serum levels if combining multiple vitamin D products.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 50, unit: "mcg" },
      { goalSlug: "immunity", grade: "B", dose: 50, unit: "mcg" },
      { goalSlug: "energy", grade: "B", dose: 25, unit: "mcg" },
      { goalSlug: "sleep", grade: "C", dose: 50, unit: "mcg" },
      { goalSlug: "gut", grade: "C", dose: 50, unit: "mcg" },
      { goalSlug: "hair-and-skin", grade: "C", dose: 50, unit: "mcg" },
    ],
    products: [
      { handle: "vitamin-d3-2000", amount: 50, unit: "mcg", studyDose: 50, isLead: true },
      { handle: "vitamin-d3-k2", amount: 25, unit: "mcg", studyDose: 50, isLead: true },
    ],
  },
  {
    slug: "vitamin-k2",
    name: "Vitamin K2",
    categoryLabel: "INGREDIENTS / VITAMIN",
    formsListText: "All-trans MK-7, MK-4",
    form: "All-trans menaquinone-7 (MK-7)",
    whyForm: "Longer half-life MK-7 maintains steady carboxylation of osteocalcin at microgram doses.",
    source: "Chickpea fermentation",
    description: "Fat-soluble vitamin directing calcium utilisation in bone tissue.",
    upperLimit: "200 mcg/day supplemental guideline",
    safetyNotes: "Contraindicated with vitamin-K-antagonist blood thinners unless supervised by a physician.",
    grades: [
      { goalSlug: "healthy-ageing", grade: "B", dose: 90, unit: "mcg" },
      { goalSlug: "energy", grade: "C", dose: 90, unit: "mcg" },
    ],
    products: [
      { handle: "vitamin-d3-k2", amount: 90, unit: "mcg", studyDose: 90 },
      { handle: "bone-support", amount: 90, unit: "mcg", studyDose: 90 },
    ],
  },
  {
    slug: "phytoceramides",
    name: "Wheat-Free Phytoceramides",
    categoryLabel: "INGREDIENTS / LIPID",
    formsListText: "Konjac tuber glucosylceramides, wheat oil ceramides",
    form: "Konjac-derived glucosylceramides",
    whyForm: "Gluten-free konjac root source supplies skin-barrier sphingolipids without wheat allergens.",
    source: "Amorphophallus konjac tuber extract",
    description: "Plant lipid extract supporting epidermal moisture retention.",
    upperLimit: "60 mg/day",
    safetyNotes: "Gluten-free and well tolerated.",
    grades: [{ goalSlug: "hair-and-skin", grade: "B", dose: 30, unit: "mg" }],
  },
  {
    slug: "whey-protein-isolate",
    name: "Whey Protein Isolate",
    categoryLabel: "INGREDIENTS / PROTEIN",
    formsListText: "Cold micro-filtered WPI (>90%), whey concentrate",
    form: "Cross-flow micro-filtered whey protein isolate (>90% protein)",
    whyForm: "Cold micro-filtration removes most lactose and fat while preserving native essential amino acids.",
    source: "Pasteurised cow's milk whey",
    description: "Complete fast-digesting protein rich in branched-chain amino acids for muscle maintenance.",
    upperLimit: "None established beyond total dietary protein targets",
    safetyNotes: "Contains milk/dairy allergen; not vegan.",
    allergens: ["dairy"],
    grades: [
      { goalSlug: "healthy-ageing", grade: "A", dose: 25, unit: "g" },
      { goalSlug: "energy", grade: "B", dose: 25, unit: "g" },
    ],
    products: [
      { handle: "protein-leucine-shake", amount: 25, unit: "g", studyDose: 25, isLead: true },
    ],
  },
  {
    slug: "zinc-acetate",
    name: "Zinc Acetate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Ionic zinc acetate dihydrate, zinc gluconate",
    form: "Ionic zinc acetate dihydrate",
    whyForm: "Releases free zinc ions readily in lozenge format without citric-acid chelation.",
    source: "Purified zinc salt of acetic acid",
    description: "Essential trace mineral supporting local and systemic immune function.",
    upperLimit: "40 mg/day total elemental zinc",
    safetyNotes: "Long-term zinc above 25 mg/day can deplete copper; intended for short seasonal cycles.",
    grades: [{ goalSlug: "immunity", grade: "B", dose: 13, unit: "mg" }],
    products: [
      { handle: "zinc-c-lozenges", amount: 13, unit: "mg", studyDose: 13, isLead: true },
    ],
  },
  {
    slug: "zinc-bisglycinate",
    name: "Zinc Bisglycinate",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Chelated zinc bisglycinate, picolinate, citrate",
    form: "Chelated zinc bisglycinate",
    whyForm: "Gentle chelated form for daily hair, skin, and immune capsules without phytate interference.",
    source: "Amino-acid mineral chelation",
    description: "Bioavailable trace mineral cofactor for keratin synthesis and antioxidant enzymes.",
    upperLimit: "40 mg/day total elemental zinc",
    safetyNotes: "Take with food to avoid mild stomach nausea.",
    grades: [
      { goalSlug: "immunity", grade: "A", dose: 15, unit: "mg" },
      { goalSlug: "hair-and-skin", grade: "B", dose: 15, unit: "mg" },
      { goalSlug: "gut", grade: "B", dose: 15, unit: "mg" },
      { goalSlug: "energy", grade: "C", dose: 15, unit: "mg" },
      { goalSlug: "healthy-ageing", grade: "C", dose: 15, unit: "mg" },
    ],
    products: [
      { handle: "hair-density-complex", amount: 15, unit: "mg", studyDose: 15 },
    ],
  },
  {
    slug: "zinc-pca-topical",
    name: "Zinc PCA (Topical)",
    categoryLabel: "INGREDIENTS / MINERAL",
    formsListText: "Zinc L-PCA humectant complex",
    form: "Zinc salt of L-pyrrolidone carboxylic acid",
    whyForm: "Pairs oil-balancing zinc with skin-identical humectant PCA without drying alcohol.",
    source: "Amino-acid-derived PCA chelated with zinc",
    description: "Topical sebum-regulating humectant salt paired with niacinamide.",
    upperLimit: "1.5% leave-on topical concentration",
    safetyNotes: "External use only; avoid direct eye contact.",
    grades: [{ goalSlug: "hair-and-skin", grade: "B", dose: 1, unit: "%" }],
    products: [
      { handle: "niacinamide-5-serum", amount: 1, unit: "%", studyDose: 1 },
    ],
  },
]

/**
 * Normalizes a backend goal reference into an IngredientGoalRef with Halden accent colors.
 */
function normalizeGoalRef(goal?: {
  id?: string
  slug?: string
  name?: string
} | null): IngredientGoalRef {
  const resolved = resolveHealthGoal(goal?.slug ?? goal?.name ?? "sleep")
  return {
    id: goal?.id,
    slug: resolved.slug,
    name: goal?.name ?? resolved.label,
    colorHex: resolved.colorHex,
    lighterHex: resolved.lighterHex,
  }
}

/**
 * Determines the strongest available evidence grade in a list of goal grades.
 */
export function resolveBestIngredientGrade(
  grades: IngredientGradeByGoal[]
): IngredientGradeValue {
  if (grades.length === 0) {
    return "UNGRADED"
  }
  const sorted = [...grades].sort(
    (a, b) => (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99)
  )
  return sorted[0].grade
}

/**
 * Generates deterministic demo clinical studies for an ingredient seed when running offline.
 */
function buildFallbackStudies(seed: FallbackIngredientSeed): IngredientStudyItem[] {
  if (seed.slug === "magnesium-glycinate") {
    return [
      {
        id: "study_mag_1",
        title: "Randomised controlled trial",
        journal: "Randomised controlled trial",
        year: 2024,
        participants: 151,
        weeks: 8,
        outcome: "Better sleep quality scores than placebo.",
        grade: "B",
        isDemoData: true,
        goal: normalizeGoalRef({ slug: "sleep", name: "Sleep" }),
      },
      {
        id: "study_mag_2",
        title: "Randomised controlled trial",
        journal: "Randomised controlled trial",
        year: 2023,
        participants: 46,
        weeks: 8,
        outcome: "Fell asleep faster and slept longer.",
        grade: "B",
        isDemoData: true,
        goal: normalizeGoalRef({ slug: "sleep", name: "Sleep" }),
      },
      {
        id: "study_mag_3",
        title: "Meta-analysis",
        journal: "Meta-analysis",
        year: 2024,
        participants: 3,
        weeks: 0,
        outcome: "Small improvement in time to fall asleep.",
        grade: "B",
        isDemoData: true,
        goal: normalizeGoalRef({ slug: "sleep", name: "Sleep" }),
      },
      {
        id: "study_mag_4",
        title: "Randomised controlled trial",
        journal: "Randomised controlled trial",
        year: 2022,
        participants: 100,
        weeks: 12,
        outcome: "Mixed effect on self-reported stress.",
        grade: "C",
        isDemoData: true,
        goal: normalizeGoalRef({ slug: "stress", name: "Stress" }),
      },
    ]
  }

  return seed.grades.map((gradeItem, index) => {
    const goal = normalizeGoalRef({ slug: gradeItem.goalSlug })
    const design =
      gradeItem.grade === "A"
        ? "Multi-centre randomised trial"
        : gradeItem.grade === "B"
          ? "Randomised controlled trial"
          : "Placebo-controlled pilot trial"
    return {
      id: `study_fb_${seed.slug}_${index}`,
      title: design,
      journal: design,
      year: 2020 + (index % 5),
      participants: gradeItem.grade === "A" ? 210 + index * 20 : 78 + index * 14,
      weeks: gradeItem.grade === "C" ? 6 : 12,
      outcome:
        gradeItem.summary ??
        `Measured improvements in ${goal.name.toLowerCase()} outcomes at ${gradeItem.dose ?? ""}${gradeItem.unit ? ` ${gradeItem.unit}` : ""} daily intake.`,
      grade: gradeItem.grade,
      isDemoData: true,
      goal,
    }
  })
}

/**
 * Converts a fallback seed entry into an IngredientListItem.
 */
function mapSeedToListItem(seed: FallbackIngredientSeed): IngredientListItem {
  const gradesByGoal: IngredientGradeByGoal[] = seed.grades.map((entry, idx) => {
    const goal = normalizeGoalRef({ slug: entry.goalSlug })
    return {
      id: `grade_${seed.slug}_${idx}`,
      grade: entry.grade,
      summary:
        entry.summary ??
        `${entry.grade === "A" ? "Strong" : entry.grade === "B" ? "Moderate" : "Early"} human trial evidence supporting ${seed.name} for ${goal.name.toLowerCase()}.`,
      typicalStudyDose: entry.dose,
      typicalStudyUnit: entry.unit,
      goal,
    }
  })

  gradesByGoal.sort(
    (a, b) =>
      (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99) ||
      a.goal.name.localeCompare(b.goal.name)
  )

  const bestGrade = resolveBestIngredientGrade(gradesByGoal)
  const primaryGoal = gradesByGoal[0]?.goal ?? normalizeGoalRef({ slug: "sleep", name: "Sleep" })

  return {
    id: `ing_fb_${seed.slug}`,
    slug: seed.slug,
    name: seed.name,
    form: seed.form,
    whyForm: seed.whyForm,
    source: seed.source,
    description: seed.description,
    bestGrade,
    primaryGoal,
    studyCount: gradesByGoal.length,
    gradesByGoal,
    safety: {
      upperLimit: seed.upperLimit,
      safetyNotes: seed.safetyNotes,
      allergens: seed.allergens ?? [],
    },
    isSupporting: Boolean(seed.isSupporting),
  }
}

/**
 * Converts a backend Storefront Science ingredient DTO into our normalized list item shape.
 */
function mapApiIngredientToListItem(raw: Record<string, unknown>): IngredientListItem {
  const rawGrades = Array.isArray(raw.grades_by_goal)
    ? (raw.grades_by_goal as Array<Record<string, unknown>>)
    : []

  const gradesByGoal: IngredientGradeByGoal[] = rawGrades.map((row, idx) => {
    const goalObj = (row.goal as Record<string, unknown> | null) ?? null
    const goal = normalizeGoalRef(
      goalObj
        ? {
            id: typeof goalObj.id === "string" ? goalObj.id : undefined,
            slug: typeof goalObj.slug === "string" ? goalObj.slug : "sleep",
            name: typeof goalObj.name === "string" ? goalObj.name : undefined,
          }
        : null
    )
    const rawGrade = typeof row.grade === "string" ? row.grade : "UNGRADED"
    const grade: IngredientGradeValue =
      rawGrade === "A" || rawGrade === "B" || rawGrade === "C"
        ? rawGrade
        : "UNGRADED"
    return {
      id: typeof row.id === "string" ? row.id : `grade_${idx}`,
      grade,
      summary: typeof row.summary === "string" ? row.summary : "",
      typicalStudyDose:
        typeof row.typical_study_dose === "number"
          ? row.typical_study_dose
          : null,
      typicalStudyUnit:
        typeof row.typical_study_unit === "string"
          ? row.typical_study_unit
          : null,
      goal,
    }
  })

  gradesByGoal.sort(
    (a, b) =>
      (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99) ||
      a.goal.name.localeCompare(b.goal.name)
  )

  const bestRaw = typeof raw.best_grade === "string" ? raw.best_grade : undefined
  const bestGrade: IngredientGradeValue =
    bestRaw === "A" || bestRaw === "B" || bestRaw === "C"
      ? bestRaw
      : resolveBestIngredientGrade(gradesByGoal)

  const primaryGoal = gradesByGoal[0]?.goal ?? normalizeGoalRef({ slug: "sleep" })
  const safety = (raw.safety as Record<string, unknown> | undefined) ?? {}
  const slug = String(raw.slug ?? "")
  const fallbackMatch = FALLBACK_INGREDIENTS.find((item) => item.slug === slug)

  return {
    id: String(raw.id ?? slug),
    slug,
    name: String(raw.name ?? fallbackMatch?.name ?? slug),
    form: String(raw.form ?? fallbackMatch?.form ?? ""),
    whyForm:
      typeof raw.why_form === "string"
        ? raw.why_form
        : fallbackMatch?.whyForm ?? null,
    source: String(raw.source ?? fallbackMatch?.source ?? ""),
    description:
      typeof raw.description === "string"
        ? raw.description
        : fallbackMatch?.description ?? null,
    bestGrade,
    primaryGoal,
    studyCount:
      typeof raw.study_count === "number" ? raw.study_count : gradesByGoal.length,
    gradesByGoal,
    safety: {
      upperLimit:
        typeof safety.upper_limit === "string"
          ? safety.upper_limit
          : fallbackMatch?.upperLimit ?? null,
      safetyNotes:
        typeof safety.safety_notes === "string"
          ? safety.safety_notes
          : fallbackMatch?.safetyNotes ?? null,
      allergens: Array.isArray(safety.allergens)
        ? safety.allergens.map(String)
        : fallbackMatch?.allergens ?? [],
    },
    isSupporting: Boolean(fallbackMatch?.isSupporting) && gradesByGoal.length === 0,
  }
}

/**
 * Fetches all seeded ingredients from Medusa backend with automatic pagination (limit=50),
 * falling back cleanly to the offline 60-ingredient snapshot when unavailable.
 */
export async function fetchIngredientsCatalog(): Promise<IngredientListItem[]> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()

  try {
    const collected: IngredientListItem[] = []
    let offset = 0
    const pageLimit = 50

    while (offset < 250) {
      const response = await fetch(
        `${backendUrl}/store/science/ingredients?limit=${pageLimit}&offset=${offset}`,
        {
          headers: publishableKey
            ? { "x-publishable-api-key": publishableKey }
            : undefined,
          next: { revalidate: 3600 },
        }
      )

      if (!response.ok) {
        break
      }

      const payload = (await response.json()) as {
        ingredients?: Array<Record<string, unknown>>
        count?: number
      }

      const pageItems = Array.isArray(payload.ingredients)
        ? payload.ingredients.map(mapApiIngredientToListItem)
        : []

      collected.push(...pageItems)

      const totalCount =
        typeof payload.count === "number" ? payload.count : collected.length
      offset += pageLimit
      if (collected.length >= totalCount || pageItems.length === 0) {
        break
      }
    }

    if (collected.length > 0) {
      return collected.sort((a, b) => a.name.localeCompare(b.name))
    }
  } catch {
    // Fall back gracefully when Medusa API is unreachable during build or preview
  }

  return FALLBACK_INGREDIENTS.map(mapSeedToListItem).sort((a, b) =>
    a.name.localeCompare(b.name)
  )
}

/**
 * Resolves known Figma/editorial slug aliases cleanly to their canonical backend slug.
 */
export function resolveIngredientSlugAlias(slug: string): string {
  const normalized = slug.trim().toLowerCase()
  if (normalized === "magnesium") {
    return "magnesium-glycinate"
  }
  return normalized
}

/**
 * Filters a list of ingredients by goal tab and evidence grade tab for the A-Z collection grid.
 */
export function filterIngredientsCatalog(
  ingredients: IngredientListItem[],
  goalFilter: IngredientGoalFilterSlug,
  gradeFilter: ShopGrade | null
): IngredientListItem[] {
  return ingredients.filter((ingredient) => {
    if (ingredient.isSupporting && (goalFilter !== "all" || gradeFilter !== null)) {
      return false
    }

    if (goalFilter !== "all") {
      const matchingGoalGrade = ingredient.gradesByGoal.find(
        (g) => g.goal.slug === goalFilter
      )
      if (!matchingGoalGrade) {
        return false
      }
      if (gradeFilter && matchingGoalGrade.grade !== gradeFilter) {
        return false
      }
      return true
    }

    if (gradeFilter && ingredient.bestGrade !== gradeFilter) {
      return false
    }

    return true
  })
}

/**
 * Returns the badge grade and goal accent displayed on an A-Z ingredient card under current filters.
 */
export function getIngredientCardSummary(
  ingredient: IngredientListItem,
  goalFilter: IngredientGoalFilterSlug
): {
  gradeLabel: string
  goalLabel: string
  colorHex: string
} {
  if (goalFilter !== "all") {
    const matched = ingredient.gradesByGoal.find((g) => g.goal.slug === goalFilter)
    if (matched) {
      return {
        gradeLabel: matched.grade,
        goalLabel: matched.goal.name.toUpperCase(),
        colorHex: matched.goal.colorHex,
      }
    }
  }

  if (ingredient.bestGrade === "UNGRADED") {
    return {
      gradeLabel: "EXCIPIENT",
      goalLabel: "FORMULATION",
      colorHex: "#666666",
    }
  }

  return {
    gradeLabel: `BEST ${ingredient.bestGrade}`,
    goalLabel: ingredient.primaryGoal.name.toUpperCase(),
    colorHex: ingredient.primaryGoal.colorHex,
  }
}

/**
 * Splits clinical safety notes cleanly into Interactions vs Who Should Avoid sections when structured fields are absent.
 */
function deriveSafetySplit(
  safetyNotes: string | null,
  fallback?: FallbackIngredientSeed
): {
  interactionsText: string
  whoShouldAvoidText: string
} {
  if (fallback?.interactionsText && fallback?.whoShouldAvoidText) {
    return {
      interactionsText: fallback.interactionsText,
      whoShouldAvoidText: fallback.whoShouldAvoidText,
    }
  }

  const note = (safetyNotes ?? "").trim()
  if (!note) {
    return {
      interactionsText:
        "No common prescription interactions recorded at recommended serving levels. Check our interaction checker if combining medicines.",
      whoShouldAvoidText:
        "Adults under 18, or anyone pregnant, nursing, or managing a chronic condition unless advised by a doctor.",
    }
  }

  return {
    interactionsText: note,
    whoShouldAvoidText:
      fallback?.allergens && fallback.allergens.length > 0
        ? `People with ${fallback.allergens.join(", ")} allergies or kidney/liver conditions should consult a clinician first.`
        : "Anyone pregnant, nursing, under 18, or managing a chronic medical condition unless advised by a clinician.",
  }
}

/**
 * Builds complete fallback IngredientDetailData when the backend Science detail endpoint is unreachable.
 */
function buildFallbackIngredientDetail(
  slug: string,
  shopCatalog: ShopProductItem[]
): IngredientDetailData | null {
  const canonicalSlug = resolveIngredientSlugAlias(slug)
  const seed = FALLBACK_INGREDIENTS.find((item) => item.slug === canonicalSlug)
  if (!seed) {
    return null
  }

  const base = mapSeedToListItem(seed)
  const catalogByHandle = new Map(shopCatalog.map((item) => [item.handle, item]))
  const products: IngredientProductDose[] = (seed.products ?? [])
    .map<IngredientProductDose | null>((link) => {
      const product = catalogByHandle.get(link.handle)
      if (!product) {
        return null
      }
      const studyDosePct =
        link.studyDose && link.studyDose > 0
          ? Math.round((link.amount / link.studyDose) * 100)
          : null
      return {
        product,
        amountPerServing: link.amount,
        unit: link.unit,
        formUsed: seed.form,
        studyDose: link.studyDose,
        studyDosePct,
        isUnderDosed: studyDosePct !== null ? studyDosePct < 100 : false,
        isLead: Boolean(link.isLead),
      }
    })
    .filter((entry): entry is IngredientProductDose => entry !== null)

  const { interactionsText, whoShouldAvoidText } = deriveSafetySplit(
    base.safety.safetyNotes,
    seed
  )

  return {
    ...base,
    categoryLabel: seed.categoryLabel,
    formsListText: seed.formsListText,
    studies: buildFallbackStudies(seed),
    products,
    productSafetyTags: [],
    interactionsText,
    whoShouldAvoidText,
  }
}

/**
 * Fetches full Storefront ingredient detail by slug with live backend Science API integration
 * and complete offline/SSG fallback.
 */
export async function fetchIngredientDetail(
  rawSlug: string
): Promise<IngredientDetailData | null> {
  const canonicalSlug = resolveIngredientSlugAlias(rawSlug)
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? ""
  const backendUrl = getBackendUrl()

  const [shopCatalog, apiPayload] = await Promise.all([
    fetchShopCatalog().catch(() => buildFallbackShopCatalog()),
    fetch(`${backendUrl}/store/science/ingredients/${encodeURIComponent(canonicalSlug)}`, {
      headers: publishableKey
        ? { "x-publishable-api-key": publishableKey }
        : undefined,
      next: { revalidate: 3600 },
    })
      .then(async (res) => (res.ok ? ((await res.json()) as Record<string, unknown>) : null))
      .catch(() => null),
  ])

  const fallbackDetail = buildFallbackIngredientDetail(canonicalSlug, shopCatalog)
  const rawIng =
    apiPayload?.ingredient && typeof apiPayload.ingredient === "object"
      ? (apiPayload.ingredient as Record<string, unknown>)
      : null

  if (!rawIng) {
    return fallbackDetail
  }

  const base = mapApiIngredientToListItem(rawIng)
  const seed = FALLBACK_INGREDIENTS.find((item) => item.slug === canonicalSlug)
  const catalogByHandle = new Map(shopCatalog.map((item) => [item.handle, item]))

  const rawStudies = Array.isArray(rawIng.studies)
    ? (rawIng.studies as Array<Record<string, unknown>>)
    : []

  const studies: IngredientStudyItem[] = rawStudies.map((row, idx) => {
    const goalObj = (row.goal as Record<string, unknown> | null) ?? null
    const rawGrade = typeof row.grade === "string" ? row.grade : "B"
    return {
      id: typeof row.id === "string" ? row.id : `study_${idx}`,
      title: String(row.title ?? "Randomised controlled trial"),
      journal: String(row.journal ?? "Clinical nutrition study"),
      year: typeof row.year === "number" ? row.year : 2023,
      participants: typeof row.participants === "number" ? row.participants : 60,
      weeks: typeof row.weeks === "number" ? row.weeks : 8,
      outcome: String(row.outcome ?? ""),
      grade:
        rawGrade === "A" || rawGrade === "B" || rawGrade === "C" ? rawGrade : "B",
      isDemoData: row.is_demo_data !== false,
      goal: normalizeGoalRef(
        goalObj
          ? {
              id: typeof goalObj.id === "string" ? goalObj.id : undefined,
              slug: typeof goalObj.slug === "string" ? goalObj.slug : "sleep",
              name: typeof goalObj.name === "string" ? goalObj.name : undefined,
            }
          : null
      ),
    }
  })

  const rawProducts = Array.isArray(rawIng.products)
    ? (rawIng.products as Array<Record<string, unknown>>)
    : []

  const products: IngredientProductDose[] = rawProducts.map((row) => {
    const handle = String(row.handle ?? "")
    const catalogProduct = catalogByHandle.get(handle)
    const firstGoal =
      Array.isArray(row.goals) && row.goals.length > 0
        ? (row.goals[0] as Record<string, unknown>)
        : null
    const resolvedGoal = resolveHealthGoal(
      typeof firstGoal?.slug === "string" ? firstGoal.slug : catalogProduct?.goalSlug ?? "sleep"
    )
    const rawGrade = typeof row.lead_grade === "string" ? row.lead_grade : catalogProduct?.grade ?? "B"
    const grade: ShopGrade = rawGrade === "A" || rawGrade === "B" || rawGrade === "C" ? rawGrade : "B"

    const fallbackProduct: ShopProductItem = catalogProduct ?? {
      id: String(row.id ?? handle),
      handle,
      title: String(row.title ?? handle),
      goalSlug: resolvedGoal.slug,
      goalLabel: resolvedGoal.label.toUpperCase(),
      goalColorHex: resolvedGoal.colorHex,
      grade,
      formatCategory: "capsule",
      formatLabel: String(row.format ?? "Capsule"),
      servings: 30,
      dietTags: ["vegan", "gluten-free"],
      doseSummary: `${String(row.amount_per_serving ?? "")} ${String(row.unit ?? "mg")}`.trim(),
      oneTimeUsd: 28,
      subscribedUsd: 23.8,
      dailyCostUsd: 0.93,
      thumbnail: "/images/products/magnesium-glycinate-1.webp",
      inStock: true,
      bestSellerRank: 99,
    }

    return {
      product: fallbackProduct,
      amountPerServing:
        typeof row.amount_per_serving === "number" ? row.amount_per_serving : null,
      unit: typeof row.unit === "string" ? row.unit : null,
      formUsed: typeof row.form_used === "string" ? row.form_used : null,
      studyDose: typeof row.study_dose === "number" ? row.study_dose : null,
      studyDosePct:
        typeof row.study_dose_pct === "number" ? row.study_dose_pct : null,
      isUnderDosed: Boolean(row.is_under_dosed),
      isLead: Boolean(row.is_lead),
    }
  })

  const { interactionsText, whoShouldAvoidText } = deriveSafetySplit(
    base.safety.safetyNotes,
    seed
  )

  return {
    ...base,
    categoryLabel: seed?.categoryLabel ?? "INGREDIENTS / NUTRIENT",
    formsListText: seed?.formsListText ?? base.form,
    studies: studies.length > 0 ? studies : fallbackDetail?.studies ?? [],
    products:
      products.length > 0 ? products : fallbackDetail?.products ?? [],
    productSafetyTags: Array.isArray((rawIng.safety as Record<string, unknown> | undefined)?.product_safety_tags)
      ? ((rawIng.safety as Record<string, unknown>).product_safety_tags as unknown[]).map(String)
      : [],
    interactionsText,
    whoShouldAvoidText,
  }
}

/**
 * Returns all known ingredient slugs (plus Figma editorial aliases like "magnesium")
 * for static Next.js route generation.
 */
export function getAllFallbackIngredientSlugs(): string[] {
  const slugs = FALLBACK_INGREDIENTS.map((item) => item.slug)
  if (!slugs.includes("magnesium")) {
    slugs.push("magnesium")
  }
  return slugs
}

/**
 * Resolves a human-readable uppercase goal label from a goal slug.
 */
export function getGoalUppercaseLabel(goalSlug: string): string {
  const goal = HEALTH_GOALS.find((g) => g.slug === goalSlug)
  return (goal?.label ?? goalSlug).toUpperCase()
}
