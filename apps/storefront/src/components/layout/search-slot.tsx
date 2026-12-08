import Link from "next/link"

/**
 * Header search trigger slot reserved for the instant Meilisearch overlay.
 */
export function SearchSlot() {
  return (
    <Link
      href="/shop"
      aria-label="Search supplements, ingredients, or goals"
      className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-subtle px-3 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
    >
      <span className="font-mono text-[11px] uppercase tracking-wide text-ink-muted">
        Search
      </span>
      <span className="hidden text-ink-muted md:inline">
        magnesium, sleep...
      </span>
    </Link>
  )
}
