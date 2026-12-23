import Link from "next/link"
import { Button } from "@/components/ui/button"
import { PathSwitcher } from "./path-switcher"
import { SearchSlot } from "./search-slot"

/**
 * Global clinical site header with navigation, search slot, and entry path switcher.
 */
export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-container items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink"
          >
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm bg-accent"
            />
            <span>Halden Health</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-5 text-sm text-ink-secondary md:flex"
          >
            <Link href="/shop" className="hover:text-ink">
              Shop by goal
            </Link>
            <Link href="/science" className="hover:text-ink">
              Science
            </Link>
            <Link href="/ingredients" className="hover:text-ink">
              Ingredients
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <SearchSlot />
          <Button asChild size="sm" variant="primary" className="hidden sm:inline-flex">
            <Link href="/quiz">Find my plan</Link>
          </Button>
          <Link
            href="/account"
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink"
          >
            Account
          </Link>
          <Link
            href="/cart"
            aria-label="Cart"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:bg-subtle"
          >
            <span>Cart</span>
            <span className="rounded-sm bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
              0
            </span>
          </Link>
        </div>
      </div>

      <div className="border-t border-border bg-canvas">
        <div className="mx-auto flex max-w-container items-center justify-between px-4 py-1.5 sm:px-6">
          <PathSwitcher />
          <Link
            href="/design"
            className="font-mono text-[11px] text-ink-muted hover:text-accent"
          >
            Design system
          </Link>
        </div>
      </div>
    </header>
  )
}
