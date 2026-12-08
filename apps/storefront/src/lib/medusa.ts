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
 * Shared Medusa JS SDK client configured with the publishable key and session auth.
 */
export const medusa = new Medusa({
  baseUrl: getBackendUrl(),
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
