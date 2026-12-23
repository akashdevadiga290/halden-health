import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  getPermissionsForRole,
  resolveAdminUserRole,
} from "../../../../modules/privacy"

/**
 * Returns the authenticated admin user's effective role, RBAC module availability,
 * and UI/API permission flags.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { actor_id, role, rbac_module_active } = await resolveAdminUserRole(
    req.scope,
    req
  )

  res.json({
    actor_id,
    role,
    rbac_module_active,
    permissions: getPermissionsForRole(role, rbac_module_active),
  })
}
