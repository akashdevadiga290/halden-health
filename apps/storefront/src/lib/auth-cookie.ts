import "server-only"
import { cookies } from "next/headers"
import type { NextResponse } from "next/server"

export const AUTH_COOKIE_NAME = "halden_auth_token"
export const AUTH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

/**
 * Returns the hardened cookie options used to store customer JWTs server-side.
 * `httpOnly` prevents client-side JavaScript from reading the token, while `sameSite: "lax"`
 * and `secure` (in production) mitigate CSRF and transport interception.
 */
export function buildAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE_SECONDS,
  }
}

/**
 * Reads the authenticated customer's JWT from the incoming `httpOnly` cookie on the server.
 */
export async function readServerAuthToken(): Promise<string | null> {
  const cookieStore = await cookies()
  const raw = cookieStore.get(AUTH_COOKIE_NAME)?.value?.trim()
  return raw ? raw : null
}

/**
 * Attaches the customer JWT to a Next.js response as an `httpOnly` cookie.
 */
export function attachServerAuthCookie(
  response: NextResponse,
  token: string
): void {
  response.cookies.set(AUTH_COOKIE_NAME, token.trim(), buildAuthCookieOptions())
}

/**
 * Clears the customer JWT `httpOnly` cookie on sign-out or token invalidation.
 */
export function clearServerAuthCookie(response: NextResponse): void {
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    ...buildAuthCookieOptions(),
    maxAge: 0,
  })
}

/**
 * Verifies that mutating requests originate from the same site to defend against CSRF.
 */
export function isSameOriginRequest(req: Request): boolean {
  const method = req.method.toUpperCase()
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true
  }

  const originHeader = req.headers.get("origin")?.trim()
  if (!originHeader) {
    return true
  }

  const allowedOrigins = new Set<string>()
  try {
    allowedOrigins.add(new URL(req.url).origin)
  } catch {
    // Ignore malformed request URL
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (siteUrl) {
    try {
      allowedOrigins.add(new URL(siteUrl).origin)
    } catch {
      // Ignore malformed configured site URL
    }
  }

  return allowedOrigins.has(originHeader)
}
