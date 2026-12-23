import { createHash } from "crypto"
import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { recordPrivacyAuditLog } from "./audit"

/**
 * Hashes login identifiers (email) so auth audit logs avoid storing plaintext credentials or raw PII.
 */
function hashLoginIdentifier(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null
  }
  return createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16)
}

/**
 * Express middleware attached to /auth/* POST requests to log customer and admin login
 * attempts into the immutable Privacy AuditLog without capturing passwords or JWT secrets.
 */
export function auditAuthLoginMiddleware(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  const path = req.originalUrl || req.url || ""
  const isLoginPath =
    path.includes("/auth/customer") ||
    path.includes("/auth/user") ||
    path.includes("/auth/session")

  if (!isLoginPath) {
    next()
    return
  }

  const isAdminLogin = path.includes("/auth/user")
  const actorType = isAdminLogin ? "admin" : "customer"
  const rawBody = (req.body ?? {}) as Record<string, unknown>
  const identifierHash = hashLoginIdentifier(rawBody.email)

  res.on("finish", () => {
    const succeeded = res.statusCode >= 200 && res.statusCode < 400
    const actorId =
      (
        req as {
          auth_context?: { actor_id?: string }
        }
      ).auth_context?.actor_id ??
      (identifierHash ? `${actorType}_hash:${identifierHash}` : null)

    void recordPrivacyAuditLog(req.scope, {
      actor_type: actorType,
      actor_id: actorId,
      action: succeeded ? "auth.login_succeeded" : "auth.login_failed",
      entity_type: "auth_session",
      entity_id: actorId ?? `${actorType}_anonymous`,
      after_state: {
        status_code: res.statusCode,
        path: path.split("?")[0],
        identifier_hash: identifierHash,
      },
    }).catch(() => undefined)
  })

  next()
}
