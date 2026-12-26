import { NextResponse } from "next/server"
import {
  attachServerAuthCookie,
  clearServerAuthCookie,
  isSameOriginRequest,
  readServerAuthToken,
} from "@/lib/auth-cookie"
import { getBackendUrl } from "@/lib/medusa"

const ALLOWED_PATH_PREFIXES = ["store/", "auth/customer/"] as const

/**
 * Validates that a proxied path targets only allowed Medusa Store or customer auth routes
 * and contains no traversal segments.
 */
function isAllowedProxyPath(segments: string[]): string | null {
  if (segments.length === 0) {
    return null
  }
  if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
    return null
  }
  const joined = segments.join("/")
  if (!ALLOWED_PATH_PREFIXES.some((prefix) => joined.startsWith(prefix))) {
    return null
  }
  return joined
}

/**
 * Proxies same-origin browser requests to the Medusa backend, injecting the customer's
 * `httpOnly` cookie JWT as `Authorization: Bearer <token>` on the server so client JavaScript
 * never reads or stores the raw auth token.
 */
async function proxyMedusaRequest(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ message: "Forbidden origin" }, { status: 403 })
  }

  const { path } = await context.params
  const joinedPath = isAllowedProxyPath(path ?? [])
  if (!joinedPath) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }

  const incomingUrl = new URL(req.url)
  const targetUrl = `${getBackendUrl().replace(/\/+$/, "")}/${joinedPath}${incomingUrl.search}`
  const token = await readServerAuthToken()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  const forwardHeaders = new Headers()
  const contentType = req.headers.get("content-type")
  if (contentType) {
    forwardHeaders.set("content-type", contentType)
  }
  const anonymousId = req.headers.get("x-anonymous-id")
  if (anonymousId) {
    forwardHeaders.set("x-anonymous-id", anonymousId)
  }
  if (publishableKey) {
    forwardHeaders.set("x-publishable-api-key", publishableKey)
  }
  if (token) {
    forwardHeaders.set("authorization", `Bearer ${token}`)
  }

  const method = req.method.toUpperCase()
  const hasBody = method !== "GET" && method !== "HEAD"
  const body = hasBody ? await req.arrayBuffer() : undefined

  const upstream = await fetch(targetUrl, {
    method,
    headers: forwardHeaders,
    body: body && body.byteLength > 0 ? body : undefined,
    cache: "no-store",
  })

  const responseText = await upstream.text()
  const upstreamType = upstream.headers.get("content-type") ?? "application/json"

  // Automatically capture JWT tokens returned by auth routes into an httpOnly cookie
  const isTokenIssuingAuthPath =
    joinedPath.startsWith("auth/customer/") ||
    joinedPath === "store/auth/magic-link/verify" ||
    joinedPath === "store/auth/verify-email/confirm"

  if (
    isTokenIssuingAuthPath &&
    upstream.ok &&
    upstreamType.includes("application/json")
  ) {
    try {
      const parsed = JSON.parse(responseText) as Record<string, unknown>
      if (typeof parsed.token === "string" && parsed.token.trim()) {
        const issuedToken = parsed.token.trim()
        const sanitized: Record<string, unknown> = {
          ...parsed,
          authenticated: true,
        }
        delete sanitized.token
        const nextRes = NextResponse.json(sanitized, {
          status: upstream.status,
          headers: { "Cache-Control": "no-store" },
        })
        attachServerAuthCookie(nextRes, issuedToken)
        return nextRes
      }
    } catch {
      // Fall through to raw upstream response if JSON parsing fails
    }
  }

  const response = new NextResponse(responseText, {
    status: upstream.status,
    headers: {
      "content-type": upstreamType,
      "Cache-Control": "no-store",
    },
  })

  if (upstream.status === 401 && token && joinedPath.startsWith("store/customers/me")) {
    clearServerAuthCookie(response)
  }

  return response
}

/**
 * Handles proxied GET requests to allowed Medusa routes.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return await proxyMedusaRequest(req, context)
}

/**
 * Handles proxied POST requests to allowed Medusa routes.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return await proxyMedusaRequest(req, context)
}

/**
 * Handles proxied PUT requests to allowed Medusa routes.
 */
export async function PUT(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return await proxyMedusaRequest(req, context)
}

/**
 * Handles proxied PATCH requests to allowed Medusa routes.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return await proxyMedusaRequest(req, context)
}

/**
 * Handles proxied DELETE requests to allowed Medusa routes.
 */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return await proxyMedusaRequest(req, context)
}
