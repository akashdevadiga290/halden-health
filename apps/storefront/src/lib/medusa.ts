import Medusa from "@medusajs/js-sdk"

const DEFAULT_BACKEND_URL = "http://localhost:9000"

/**
 * Resolves the configured Medusa backend URL for both server and client contexts.
 */
export function getBackendUrl(): string {
  return (
    process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ||
    process.env.MEDUSA_BACKEND_URL ||
    DEFAULT_BACKEND_URL
  )
}

/**
 * Resolves the API base URL for browser requests: routes through the same-origin
 * `/api/medusa` proxy in production/dev browsers so auth JWTs live solely in `httpOnly`
 * cookies, while SSR and unit tests use the configured backend URL directly.
 */
export function getClientApiBaseUrl(): string {
  if (typeof window === "undefined" || process.env.NODE_ENV === "test") {
    return getBackendUrl()
  }
  return `${window.location.origin}/api/medusa`
}

/**
 * Shared Medusa JS SDK client configured with the publishable key and same-origin
 * cookie proxy in browsers (preventing third-party cookie drops and `localStorage` JWTs).
 */
export const medusa = new Medusa({
  baseUrl: getClientApiBaseUrl(),
  publishableKey: process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || undefined,
  auth: {
    type: "session",
  },
})

export type BackendHealthResult = {
  ok: boolean
  backendUrl: string
  regionCount: number | null
  error: string | null
}

/**
 * Verifies connectivity to the local or staging Medusa backend via /health and store.region.list.
 */
export async function checkBackendConnection(): Promise<BackendHealthResult> {
  const backendUrl = getBackendUrl()

  try {
    const healthResponse = await fetch(`${backendUrl}/health`, {
      cache: "no-store",
    })

    if (!healthResponse.ok) {
      return {
        ok: false,
        backendUrl,
        regionCount: null,
        error: `Health endpoint returned HTTP ${healthResponse.status}`,
      }
    }

    if (!process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
      return {
        ok: true,
        backendUrl,
        regionCount: null,
        error: "NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY is not set yet",
      }
    }

    const { regions } = await medusa.store.region.list()

    return {
      ok: true,
      backendUrl,
      regionCount: regions.length,
      error: null,
    }
  } catch (err) {
    return {
      ok: false,
      backendUrl,
      regionCount: null,
      error: err instanceof Error ? err.message : "Unable to reach backend",
    }
  }
}
