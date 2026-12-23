import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { RemoteQueryFunction } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  isMedusaRbacActive,
  normalizeHaldenAdminRole,
  VALID_HALDEN_ADMIN_ROLES,
} from "../../../../modules/privacy"

/**
 * Lists Admin users and their assigned Halden role metadata alongside Medusa RBAC availability.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null
  const query = req.scope.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY
  )
  const { data: users } = await query.graph({
    entity: "user",
    fields: ["id", "email", "first_name", "last_name", "metadata", "created_at"],
  })

  const formatted = (
    users as Array<{
      id: string
      email: string
      first_name?: string | null
      last_name?: string | null
      metadata?: Record<string, unknown> | null
      created_at?: string | Date
    }>
  ).map((u) => ({
    id: u.id,
    email: u.email,
    first_name: u.first_name ?? null,
    last_name: u.last_name ?? null,
    role: normalizeHaldenAdminRole(u.metadata?.role),
    raw_role: typeof u.metadata?.role === "string" ? u.metadata.role : null,
    created_at: u.created_at ?? null,
  }))

  res.json({
    current_user_id: actorId,
    rbac_module_active: isMedusaRbacActive(req.scope),
    available_roles: VALID_HALDEN_ADMIN_ROLES,
    users: formatted,
  })
}
