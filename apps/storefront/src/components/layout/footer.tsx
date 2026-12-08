import Link from "next/link"
import { DemoDataLabel } from "@/components/ui/demo-data-label"

const GOAL_LINKS = [
  { slug: "sleep", label: "Sleep" },
  { slug: "energy", label: "Energy" },
  { slug: "focus", label: "Focus" },
  { slug: "stress", label: "Stress" },
  { slug: "gut", label: "Gut" },
  { slug: "immunity", label: "Immunity" },
  { slug: "hair-and-skin", label: "Hair & skin" },
  { slug: "healthy-ageing", label: "Healthy ageing" },
]

/**
 * Global site footer containing goal links, science links, FDA disclaimer, and demo notice.
 */
export function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <div className="mx-auto max-w-container px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-sm font-semibold text-ink">Halden Health</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
              Evidence-first supplements built to show their working: exact
              doses, graded studies, and transparent safety rules.
            </p>
            <div className="mt-3">
              <DemoDataLabel text="Demo data" />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Goals
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-1.5 text-xs text-ink-secondary">
              {GOAL_LINKS.map((goal) => (
                <li key={goal.slug}>
                  <Link href={`/goals/${goal.slug}`} className="hover:text-ink">
                    {goal.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Science & Tools
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-ink-secondary">
              <li>
                <Link href="/science" className="hover:text-ink">
                  Science hub
                </Link>
              </li>
              <li>
                <Link href="/science/how-we-grade" className="hover:text-ink">
                  How we grade evidence
                </Link>
              </li>
              <li>
                <Link href="/ingredients" className="hover:text-ink">
                  Ingredient explorer
                </Link>
              </li>
              <li>
                <Link href="/tools/interactions" className="hover:text-ink">
                  Interaction checker
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Region & Account
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-ink-secondary">
              <li>
                <Link href="/account" className="hover:text-ink">
                  Manage subscriptions
                </Link>
              </li>
              <li>
                <Link href="/quiz" className="hover:text-ink">
                  Personalized quiz
                </Link>
              </li>
              <li className="pt-1 font-mono text-[11px] text-ink-muted">
                Region: US ($) · UK (£) · IN (₹)
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 space-y-2 border-t border-border pt-6 text-[11px] leading-relaxed text-ink-muted">
          <p>
            *These statements have not been evaluated by the Food and Drug
            Administration. These products are not intended to diagnose, treat,
            cure, or prevent any disease.
          </p>
          <p>
            Demo data notice: All products, formulas, studies, certificates,
            prices, and reviews in this store are mock data created for
            demonstration purposes only.
          </p>
        </div>
      </div>
    </footer>
  )
}
