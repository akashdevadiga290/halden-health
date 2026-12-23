export type HealthGoal = {
  slug: string
  label: string
  description: string
  colorHex: string
  lighterHex: string
  heroBgHex: string
  productCount: number
  packshotSrc?: string
  heroGroupSrc: string
}

/**
 * Authoritative list of the 8 Halden Health goals with Figma accent colors, group shots, and Site Copy taglines.
 */
export const HEALTH_GOALS: HealthGoal[] = [
  {
    slug: "sleep",
    label: "Sleep",
    description: "Wind down and sleep well",
    colorHex: "#4d94ff",
    lighterHex: "#b8d4ff",
    heroBgHex: "#b8d4ff",
    productCount: 5,
    packshotSrc: "/images/goals/hero-sleep.webp",
    heroGroupSrc: "/images/goals/hero-sleep.webp",
  },
  {
    slug: "stress",
    label: "Stress",
    description: "Steadier through busy weeks",
    colorHex: "#b388ff",
    lighterHex: "#e3d6ff",
    heroBgHex: "#e1cfff",
    productCount: 5,
    packshotSrc: "/images/products/ashwagandha-root.webp",
    heroGroupSrc: "/images/goals/hero-stress.webp",
  },
  {
    slug: "focus",
    label: "Focus",
    description: "Clear head, long stretches",
    colorHex: "#00e5ff",
    lighterHex: "#b8f7ff",
    heroBgHex: "#99f5ff",
    productCount: 5,
    heroGroupSrc: "/images/goals/hero-focus.webp",
  },
  {
    slug: "energy",
    label: "Energy",
    description: "Support normal energy release",
    colorHex: "#ffe500",
    lighterHex: "#fff7b3",
    heroBgHex: "#fff599",
    productCount: 5,
    heroGroupSrc: "/images/goals/hero-energy.webp",
  },
  {
    slug: "gut",
    label: "Gut",
    description: "Everyday digestive comfort",
    colorHex: "#00e676",
    lighterHex: "#b8f7d8",
    heroBgHex: "#99f5c8",
    productCount: 5,
    packshotSrc: "/images/products/daily-probiotic-10.webp",
    heroGroupSrc: "/images/goals/hero-gut.webp",
  },
  {
    slug: "immunity",
    label: "Immunity",
    description: "Support for the seasons",
    colorHex: "#ff9500",
    lighterHex: "#ffdcb3",
    heroBgHex: "#ffd599",
    productCount: 5,
    packshotSrc: "/images/products/vitamin-d3-2000.webp",
    heroGroupSrc: "/images/goals/hero-immunity.webp",
  },
  {
    slug: "hair-and-skin",
    label: "Hair and skin",
    description: "Hydration, collagen and hair support",
    colorHex: "#ff5cb8",
    lighterHex: "#ffcce9",
    heroBgHex: "#ffbee3",
    productCount: 5,
    heroGroupSrc: "/images/goals/hero-hair-and-skin.webp",
  },
  {
    slug: "healthy-ageing",
    label: "Healthy ageing",
    description: "Muscle, bone and heart support",
    colorHex: "#ff5247",
    lighterHex: "#ffc8c4",
    heroBgHex: "#ffbab5",
    productCount: 5,
    heroGroupSrc: "/images/goals/hero-healthy-ageing.webp",
  },
]

/**
 * Resolves a health goal entry by slug or display label (case-insensitive).
 */
export function resolveHealthGoal(goalKey?: string | null): HealthGoal {
  const normalized = (goalKey ?? "").trim().toLowerCase()
  const match = HEALTH_GOALS.find(
    (goal) =>
      goal.slug === normalized ||
      goal.label.toLowerCase() === normalized ||
      goal.slug.replace(/-/g, " ") === normalized
  )
  return match ?? HEALTH_GOALS[0]
}
