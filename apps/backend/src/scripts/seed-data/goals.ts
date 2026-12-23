export type GoalFixture = {
  slug: string
  name: string
  tagline: string
  explainer: string
  lifestyle_tips: string[]
}

/**
 * The 8 Halden Health goals with plain-language science explainers and non-supplement basics.
 */
export const GOALS_DATA: GoalFixture[] = [
  {
    slug: "sleep",
    name: "Sleep",
    tagline: "Supports calm evening wind-down and restorative night rest.",
    explainer:
      "Sleep quality depends on nervous-system down-regulation, core body temperature cooling, and steady overnight neurotransmitter balance. Amino acids such as glycine and L-theanine alongside chelated magnesium support evening relaxation without morning grogginess.",
    lifestyle_tips: [
      "Keep wake time within a 30-minute window seven days a week.",
      "Dim overhead lighting 90 minutes before bed to support natural melatonin onset.",
      "Keep bedroom air cool (around 18 C) to aid overnight core temperature drop.",
    ],
  },
  {
    slug: "energy",
    name: "Energy",
    tagline: "Supports cellular ATP production and oxygen transport.",
    explainer:
      "Daytime vitality relies on mitochondrial cofactors, red-blood-cell oxygen transport, and micronutrient sufficiency. Bioavailable B-vitamins, bisglycinate iron, vitamin D3, and ubiquinol support normal cellular energy metabolism.",
    lifestyle_tips: [
      "Get 10-15 minutes of outdoor daylight within an hour of waking.",
      "Pair afternoon carbohydrates with protein and fibre to steady post-meal alertness.",
      "Delay first caffeine intake by 60 minutes after waking when practical.",
    ],
  },
  {
    slug: "focus",
    name: "Focus",
    tagline: "Supports sustained attention, working memory, and mental clarity.",
    explainer:
      "Sustained cognitive performance draws on acetylcholine synthesis, membrane phospholipids, and balanced arousal. Paired L-theanine with moderate caffeine supports smooth alertness, while bacopa, citicoline, and omega-3 fatty acids support long-term cognitive maintenance.",
    lifestyle_tips: [
      "Work in 50-minute single-task blocks followed by a 10-minute visual rest break.",
      "Hydrate steadily through the morning before reaching for extra stimulants.",
      "Silence non-urgent notifications during deep-work windows.",
    ],
  },
  {
    slug: "stress",
    name: "Stress",
    tagline: "Supports balanced HPA-axis response and daytime composure.",
    explainer:
      "Psychological load activates the hypothalamic-pituitary-adrenal axis and elevates perceived tension. Standardised botanical extracts such as ashwagandha root, saffron, and rhodiola alongside magnesium L-threonate support calm resilience under everyday pressure.",
    lifestyle_tips: [
      "Practice 5 minutes of slow extended-exhale breathing during midday transitions.",
      "Take a 15-minute brisk walk outdoors between demanding work blocks.",
      "Set a clear evening shutdown ritual to separate work from recovery.",
    ],
  },
  {
    slug: "gut",
    name: "Gut",
    tagline: "Supports digestive comfort, regularity, and microbiome balance.",
    explainer:
      "Digestive comfort depends on soluble fibre viscosity, mucosal integrity, enzyme activity, and microbial diversity. Psyllium husk, multi-strain lactic bacteria, L-glutamine, and gentle carminatives support comfortable digestion.",
    lifestyle_tips: [
      "Increase dietary fibre gradually over two weeks while drinking plenty of water.",
      "Chew meals unhurriedly and avoid eating immediately before lying down.",
      "Aim for 25-30 distinct plant foods across a typical week.",
    ],
  },
  {
    slug: "immunity",
    name: "Immunity",
    tagline: "Supports normal immune barrier and seasonal resilience.",
    explainer:
      "Innate and adaptive immune cells consume vitamin C, vitamin D, and zinc rapidly during seasonal demand. Maintaining steady baseline micronutrient status alongside bioflavonoids supports normal immune cell function year-round.",
    lifestyle_tips: [
      "Prioritise 7-8 hours of consistent sleep to support normal immune signalling.",
      "Wash hands thoroughly after transit and shared indoor spaces.",
      "Include colourful vegetables, citrus, and fermented foods in daily meals.",
    ],
  },
  {
    slug: "hair-and-skin",
    name: "Hair and skin",
    tagline: "Supports dermal hydration, structural proteins, and scalp vitality.",
    explainer:
      "Skin barrier hydration and hair fibre strength depend on structural peptides, ceramides, hyaluronic acid, and micronutrient cofactors. Oral collagen peptides and targeted topical niacinamide or caffeine serums support healthy surface appearance.",
    lifestyle_tips: [
      "Apply broad-spectrum SPF 30+ daily to exposed skin year-round.",
      "Use lukewarm rather than hot water when cleansing skin and scalp.",
      "Consume adequate daily dietary protein to supply structural amino acids.",
    ],
  },
  {
    slug: "healthy-ageing",
    name: "Healthy ageing",
    tagline: "Supports muscle strength, bone mineral density, and longevity basics.",
    explainer:
      "Preserving lean muscle mass, bone mineral matrix, and cardiovascular lipid balance underpins active ageing. Creatine monohydrate, leucine-rich protein, algae omega-3s, and bone minerals complement regular resistance training.",
    lifestyle_tips: [
      "Perform progressive resistance exercises at least twice per week.",
      "Distribute dietary protein evenly across three daily meals.",
      "Include daily balance, mobility, and brisk walking sessions.",
    ],
  },
]
