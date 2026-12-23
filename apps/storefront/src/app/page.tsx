import Link from "next/link"
import { Badge, Button, DemoDataLabel } from "@/components/ui"

const ENTRY_PATHS = [
  {
    title: "Find my plan",
    description:
      "Take a 3-minute, safety-checked questionnaire to build a personalized 2-4 product regimen.",
    href: "/quiz",
    cta: "Start questionnaire",
    variant: "primary" as const,
  },
  {
    title: "Just browsing",
    description:
      "Explore all 8 health goals, filter by evidence grade A-C, and inspect ingredient monographs.",
    href: "/shop",
    cta: "Browse catalog",
    variant: "secondary" as const,
  },
  {
    title: "I know what I need",
    description:
      "Search directly by supplement or active ingredient and add to cart in one tap.",
    href: "/shop",
    cta: "Search catalog",
    variant: "secondary" as const,
  },
]

/**
 * Static clinical home shell presenting Halden Health's three entry paths.
 */
export default function HomePage() {
  return (
    <div className="mx-auto max-w-container px-4 py-16 sm:px-6">
      <section className="max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">Evidence-first formulation</Badge>
          <DemoDataLabel text="Demo data" />
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Supplements that show their working.
        </h1>

        <p className="text-base text-ink-secondary">
          Every Halden formula lists its exact active dose alongside the dose
          used in clinical studies, an A-C evidence grade per goal, and
          batch-level purity certificates.
        </p>
      </section>

      <section
        aria-label="Choose how to start"
        className="mt-10 grid gap-6 md:grid-cols-3"
      >
        {ENTRY_PATHS.map((path) => (
          <div
            key={path.title}
            className="flex flex-col justify-between rounded-lg border border-border bg-surface p-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-ink">{path.title}</h2>
              <p className="mt-2 text-sm text-ink-secondary">
                {path.description}
              </p>
            </div>
            <div className="mt-6">
              <Button asChild variant={path.variant} className="w-full">
                <Link href={path.href}>{path.cta}</Link>
              </Button>
            </div>
          </div>
        ))}
      </section>

      <section className="mt-12 rounded-lg border border-border bg-subtle p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-ink">
              Foundation & Design System Verification
            </p>
            <p className="text-xs text-ink-secondary">
              Inspect every clinical UI primitive and verify the live Medusa JS
              SDK connection.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/design">Open /design</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
