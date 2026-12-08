import type { Metadata } from "next"
import { Breadcrumbs } from "@/components/layout"
import { Badge, DemoDataLabel } from "@/components/ui"
import { checkBackendConnection } from "@/lib/medusa"
import { DesignShowcase } from "./design-showcase"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Design System Verification",
  robots: {
    index: false,
    follow: false,
  },
}

/**
 * Internal verification page displaying every UI primitive and live Medusa JS SDK connectivity.
 */
export default async function DesignPage() {
  const health = await checkBackendConnection()

  return (
    <div className="mx-auto max-w-container px-4 py-10 sm:px-6">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Design system" },
        ]}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">
            Halden Clinical Design System
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Typography: Inter (body) and JetBrains Mono (doses and numbers).
          </p>
        </div>
        <DemoDataLabel />
      </div>

      <section className="mt-8 rounded-lg border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Medusa JS SDK Connection
            </h2>
            <p className="mt-1 font-mono text-xs text-ink-secondary">
              Backend URL: {health.backendUrl}
            </p>
            {health.error ? (
              <p className="mt-1 text-xs text-ink-muted">{health.error}</p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={health.ok ? "gradeA" : "danger"}>
              {health.ok ? "Backend reachable" : "Backend offline"}
            </Badge>
            {health.regionCount !== null ? (
              <Badge variant="accent">
                {health.regionCount} region(s) via SDK
              </Badge>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mt-8">
        <DesignShowcase />
      </div>
    </div>
  )
}
