import Link from "next/link"
import { Badge, Button } from "@/components/ui"
import type { RouteRenderMode } from "@/lib/route-map"
import { Breadcrumbs, type BreadcrumbItem } from "./breadcrumbs"

export type PagePlaceholderProps = {
  route: string
  mode: RouteRenderMode
  title: string
  subtitle: string
  breadcrumbs?: BreadcrumbItem[]
  sections?: string[]
  children?: React.ReactNode
}

/**
 * Minimal placeholder shell for configured App Router pages awaiting final UI designs,
 * surfacing the declared route, render mode, breadcrumbs, and planned Site Copy sections.
 */
export function PagePlaceholder({
  route,
  mode,
  title,
  subtitle,
  breadcrumbs,
  sections = [],
  children,
}: PagePlaceholderProps) {
  return (
    <div className="mx-auto max-w-container px-4 py-12 sm:px-6">
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <Breadcrumbs items={breadcrumbs} className="mb-4" />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral" className="font-mono">
          {route}
        </Badge>
        <Badge
          variant={
            mode === "static"
              ? "accent"
              : mode === "dynamic"
              ? "gradeB"
              : "neutral"
          }
        >
          {mode}
        </Badge>
      </div>

      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink">
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-base text-ink-secondary">{subtitle}</p>

      {children ? <div className="mt-8">{children}</div> : null}

      {sections.length > 0 ? (
        <section
          aria-label="Planned page sections"
          className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {sections.map((sectionTitle, index) => (
            <div
              key={sectionTitle}
              className="rounded-lg border border-dashed border-border-strong bg-surface p-5"
            >
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Section {index + 1}
              </p>
              <p className="mt-1.5 text-sm font-medium text-ink">
                {sectionTitle}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild variant="secondary" size="sm">
          <Link href="/">Back to home</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/shop">Shop</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/quiz">Find my plan</Link>
        </Button>
      </div>
    </div>
  )
}
