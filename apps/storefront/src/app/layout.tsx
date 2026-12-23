import type { Metadata } from "next"
import localFont from "next/font/local"
import { draftMode } from "next/headers"
import { VisualEditing } from "next-sanity/visual-editing"
import { CartDrawer, CartProvider } from "@/components/cart"
import { StorefrontShell } from "@/components/layout/storefront-shell"
import { ToastProvider, ToastViewport } from "@/components/ui/toast"
import { isSanityConfigured } from "@/sanity/env"
import "@/styles/globals.css"

const inter = localFont({
  src: [
    {
      path: "../fonts/inter-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/inter-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/inter-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-sans",
})

const jetbrainsMono = localFont({
  src: [
    {
      path: "../fonts/jetbrains-mono-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-mono",
})

const geistMono = localFont({
  src: "../fonts/geist-mono-latin-variable.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-geist-mono",
})

const manrope = localFont({
  src: "../fonts/manrope-latin-variable.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
  variable: "--font-manrope",
})

export const metadata: Metadata = {
  title: {
    default: "Halden Health — Supplements that show their working",
    template: "%s | Halden Health",
  },
  description:
    "Science-led supplements with transparent doses, graded evidence, and batch test certificates. Demo store built on Medusa.",
}

/**
 * Root App Router layout configuring self-hosted subset fonts, clinical shell,
 * visual editing overlay in draft mode, and toast root.
 */
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { isEnabled: isDraftMode } = await draftMode()
  const showVisualEditing = isDraftMode && isSanityConfigured()

  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${geistMono.variable} ${manrope.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-canvas text-ink">
        <ToastProvider swipeDirection="right">
          <CartProvider>
            <StorefrontShell>{children}</StorefrontShell>
            <CartDrawer />
            <ToastViewport />
          {showVisualEditing ? (
            <>
              <VisualEditing />
              <div className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-md border border-border-strong bg-surface px-3 py-2 text-xs shadow-sm">
                <span className="font-mono text-ink">Sanity Preview Mode</span>
                <a
                  href="/api/draft-mode/disable"
                  className="font-medium text-accent underline underline-offset-2"
                >
                  Exit preview
                </a>
              </div>
            </>
          ) : null}
          </CartProvider>
        </ToastProvider>
      </body>
    </html>
  )
}
