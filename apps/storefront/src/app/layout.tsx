import type { Metadata } from "next"
import localFont from "next/font/local"
import { Footer, Header } from "@/components/layout"
import { ToastProvider, ToastViewport } from "@/components/ui/toast"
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

export const metadata: Metadata = {
  title: {
    default: "Halden Health — Supplements that show their working",
    template: "%s | Halden Health",
  },
  description:
    "Science-led supplements with transparent doses, graded evidence, and batch test certificates. Demo store built on Medusa.",
}

/**
 * Root App Router layout configuring self-hosted subset fonts, clinical shell, and toast root.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas text-ink">
        <ToastProvider swipeDirection="right">
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <ToastViewport />
        </ToastProvider>
      </body>
    </html>
  )
}
