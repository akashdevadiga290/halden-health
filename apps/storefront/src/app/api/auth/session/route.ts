import { NextResponse } from "next/server"
import {
  attachServerAuthCookie,
  clearServerAuthCookie,
  isSameOriginRequest,
  readServerAuthToken,
} from "@/lib/auth-cookie"
import { getBackendUrl } from "@/lib/medusa"

/**
 * Reports whether the current browser holds a customer auth `httpOnly` cookie
 * without ever exposing the raw JWT to client-side JavaScript.
 */
export async function GET() {
  const token = await readServerAuthToken()
  return NextResponse.json(
    { authenticated: Boolean(token) },
    { headers: { "Cache-Control": "no-store" } }
  )
}

/**
 * Stores a Medusa customer JWT in an `httpOnly`, `Secure`, `SameSite=Lax` cookie and
 * optionally transfers an existing guest cart to the signed-in customer server-side.
 */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ message: "Forbidden origin" }, { status: 403 })
  }

  let body: { token?: unknown; cart_id?: unknown } = {}
  try {
    body = (await req.json()) as { token?: unknown; cart_id?: unknown }
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 })
  }

  const token =
    typeof body.token === "string" ? body.token.trim() : ""
  if (!token) {
    return NextResponse.json(
      { message: "Missing customer auth token" },
      { status: 400 }
    )
  }

  const cartId =
    typeof body.cart_id === "string" ? body.cart_id.trim() : ""
  if (cartId) {
    try {
      const backendUrl = getBackendUrl().replace(/\/+$/, "")
      const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      await fetch(
        `${backendUrl}/store/carts/${encodeURIComponent(cartId)}/customer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(publishableKey
              ? { "x-publishable-api-key": publishableKey }
              : {}),
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        }
      )
    } catch {
      // Do not block sign-in if an old guest cart no longer exists
    }
  }

  const response = NextResponse.json(
    { authenticated: true },
    { headers: { "Cache-Control": "no-store" } }
  )
  attachServerAuthCookie(response, token)
  return response
}

/**
 * Clears the customer JWT `httpOnly` cookie and best-effort notifies Medusa to end the session.
 */
export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ message: "Forbidden origin" }, { status: 403 })
  }

  const token = await readServerAuthToken()
  if (token) {
    try {
      const backendUrl = getBackendUrl().replace(/\/+$/, "")
      await fetch(`${backendUrl}/auth/session`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
    } catch {
      // Still clear cookie locally even if backend session cleanup fails
    }
  }

  const response = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } }
  )
  clearServerAuthCookie(response)
  return response
}
