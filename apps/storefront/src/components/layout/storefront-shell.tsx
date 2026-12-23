"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { Footer, Header } from "@/components/layout"

/**
 * Wraps storefront pages with the global sticky Header and Footer while hiding them on
 * distraction-free checkout (`/checkout`) and embedded Sanity Studio (`/studio`) routes.
 */
export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isIsolatedRoute =
    Boolean(pathname?.startsWith("/checkout")) ||
    Boolean(pathname?.startsWith("/studio"))

  if (isIsolatedRoute) {
    return <main className="flex-1">{children}</main>
  }

  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  )
}
