import { NextResponse } from "next/server"
import { defineEnableDraftMode } from "next-sanity/draft-mode"
import { sanityClient } from "@/sanity/lib/client"

export const dynamic = "force-dynamic"

const enabledHandler = sanityClient
  ? defineEnableDraftMode({
      client: sanityClient.withConfig({
        token: process.env.SANITY_API_READ_TOKEN,
      }),
    })
  : null

/**
 * Enables Next.js Draft Mode for authenticated Sanity Presentation visual preview
 * requests; never cached.
 */
export async function GET(request: Request): Promise<Response> {
  if (!enabledHandler) {
    return NextResponse.json(
      {
        error:
          "Sanity preview is unavailable until NEXT_PUBLIC_SANITY_PROJECT_ID is configured.",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    )
  }

  const response = await enabledHandler.GET(request)
  response.headers.set("Cache-Control", "no-store, max-age=0")
  return response
}
