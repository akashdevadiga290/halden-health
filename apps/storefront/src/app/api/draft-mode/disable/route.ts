import { draftMode } from "next/headers"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

/**
 * Sanitizes redirect path to a same-origin relative pathname.
 */
function safeRedirectPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/"
  }
  return raw
}

/**
 * Disables Next.js Draft Mode so subsequent storefront navigation uses published content.
 */
export async function GET(request: Request) {
  const draft = await draftMode()
  draft.disable()

  const { searchParams } = new URL(request.url)
  const target = safeRedirectPath(searchParams.get("redirect"))

  return NextResponse.redirect(new URL(target, request.url), {
    headers: { "Cache-Control": "no-store, max-age=0" },
  })
}
