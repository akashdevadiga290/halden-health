import type {
  AuthenticatedMedusaRequest,
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { recordPrivacyAuditLog } from "./audit"

export type HaldenAdminRole = "super_admin" | "support_agent" | "science_editor"

export const VALID_HALDEN_ADMIN_ROLES: readonly HaldenAdminRole[] = [
  "super_admin",
  "support_agent",
  "science_editor",
] as const

export const SUPPORT_SUBSCRIPTION_ROLES: readonly HaldenAdminRole[] = [
  "support_agent",
  "super_admin",
]

export const QUIZ_RESPONSE_VIEWER_ROLES: readonly HaldenAdminRole[] = [
  "support_agent",
]

export const SCIENCE_EDITOR_ROLES: readonly HaldenAdminRole[] = [
  "super_admin",
  "science_editor",
]

export const QUIZ_CONFIG_ROLES: readonly HaldenAdminRole[] = ["super_admin"]

export const PRIVACY_GOVERNANCE_ROLES: readonly HaldenAdminRole[] = [
  "super_admin",
]

export type AdminPermissionSummary = {
  role: HaldenAdminRole
  rbac_module_active: boolean
  can_view_subscriptions: boolean
  can_act_on_subscriptions: boolean
  can_view_quiz_responses: boolean
  can_edit_quiz_config: boolean
  can_edit_science_and_safety: boolean
  can_export_audit_logs: boolean
  can_manage_roles: boolean
}

/**
 * Checks whether Medusa's licensed RBAC module (Modules.RBAC) is active in this deployment.
 */
export function isMedusaRbacActive(container: MedusaContainer): boolean {
  try {
    return Boolean(container.hasRegistration?.(Modules.RBAC))
  } catch {
    return false
  }
}

/**
 * Computes explicit capability booleans for a given Admin role.
 */
export function getPermissionsForRole(
  role: HaldenAdminRole,
  rbacModuleActive: boolean
): AdminPermissionSummary {
  return {
    role,
    rbac_module_active: rbacModuleActive,
    can_view_subscriptions:
      role === "support_agent" || role === "super_admin",
    can_act_on_subscriptions:
      role === "support_agent" || role === "super_admin",
    can_view_quiz_responses: role === "support_agent",
    can_edit_quiz_config: role === "super_admin",
    can_edit_science_and_safety:
      role === "super_admin" || role === "science_editor",
    can_export_audit_logs: role === "super_admin",
    can_manage_roles: role === "super_admin",
  }
}

/**
 * Normalizes arbitrary string values to a supported HaldenAdminRole, defaulting
 * legacy unset admin users cleanly to "super_admin".
 */
export function normalizeHaldenAdminRole(
  rawRole: unknown
): HaldenAdminRole {
  const cleaned = String(rawRole ?? "")
    .trim()
    .toLowerCase()
  if (cleaned === "support_agent" || cleaned === "support") {
    return "support_agent"
  }
  if (cleaned === "science_editor") {
    return "science_editor"
  }
  return "super_admin"
}

/**
 * Resolves the effective Admin role from Medusa RBAC role assignments (when licensed)
 * or user.metadata.role / auth_context app_metadata in self-hosted mode.
 */
export async function resolveAdminUserRole(
  container: MedusaContainer,
  req: MedusaRequest
): Promise<{ actor_id: string | null; role: HaldenAdminRole; rbac_module_active: boolean }> {
  const authContext = (
    req as unknown as Partial<AuthenticatedMedusaRequest>
  ).auth_context
  const actorId = authContext?.actor_id ?? null
  const rbacActive = isMedusaRbacActive(container)

  const appMetaRole = (
    authContext?.app_metadata as Record<string, unknown> | undefined
  )?.role
  if (appMetaRole) {
    return {
      actor_id: actorId,
      role: normalizeHaldenAdminRole(appMetaRole),
      rbac_module_active: rbacActive,
    }
  }

  if (actorId) {
    try {
      const query = container.resolve<RemoteQueryFunction>(
        ContainerRegistrationKeys.QUERY,
        { allowUnregistered: true }
      )
      if (query?.graph) {
        const { data } = await query.graph({
          entity: "user",
          fields: ["id", "email", "metadata"],
          filters: { id: actorId },
        })
        const user = data[0] as
          | { id: string; metadata?: Record<string, unknown> | null }
          | undefined
        if (user?.metadata?.role) {
          return {
            actor_id: actorId,
            role: normalizeHaldenAdminRole(user.metadata.role),
            rbac_module_active: rbacActive,
          }
        }
      }
    } catch {
      // Fallback to RBAC module or legacy admin default below
    }

    if (rbacActive) {
      try {
        const rbacService = container.resolve<{
          listRbacRoleAssignments?: (
            filters: Record<string, unknown>
          ) => Promise<Array<{ role?: { name?: string }; role_id?: string }>>
        }>(Modules.RBAC, { allowUnregistered: true })
        if (rbacService?.listRbacRoleAssignments) {
          const assignments = await rbacService.listRbacRoleAssignments({
            reference: "user",
            reference_id: actorId,
          })
          const roleNames = assignments
            .map((a) => String(a.role?.name ?? "").toLowerCase())
            .filter(Boolean)
          if (roleNames.includes("support_agent") || roleNames.includes("support")) {
            return {
              actor_id: actorId,
              role: "support_agent",
              rbac_module_active: true,
            }
          }
          if (roleNames.includes("science_editor")) {
            return {
              actor_id: actorId,
              role: "science_editor",
              rbac_module_active: true,
            }
          }
        }
      } catch {
        // Fallback safely to super_admin for existing single-admin deployments
      }
    }
  }

  return {
    actor_id: actorId,
    role: "super_admin",
    rbac_module_active: rbacActive,
  }
}

/**
 * Express middleware enforcing allowed HaldenAdminRoles on custom /admin/* routes and
 * recording denied access attempts to the immutable Privacy AuditLog.
 */
export function requireAdminRoles(
  allowedRoles: readonly HaldenAdminRole[],
  denyMessage?: string
) {
  return async (
    req: MedusaRequest,
    res: MedusaResponse,
    next: MedusaNextFunction
  ) => {
    const { actor_id, role } = await resolveAdminUserRole(req.scope, req)
    if (allowedRoles.includes(role)) {
      next()
      return
    }

    await recordPrivacyAuditLog(req.scope, {
      actor_type: "admin",
      actor_id,
      action: "auth.rbac_denied",
      entity_type: "admin_route",
      entity_id: (req.originalUrl || req.url || "").split("?")[0],
      after_state: {
        role,
        required_roles: [...allowedRoles],
        method: req.method,
      },
    }).catch(() => undefined)

    res.status(403).json({
      type: "not_allowed",
      code: "forbidden_role",
      message:
        denyMessage ??
        `Role '${role}' is not permitted for this operation. Allowed role(s): ${allowedRoles.join(
          ", "
        )}.`,
    })
  }
}
