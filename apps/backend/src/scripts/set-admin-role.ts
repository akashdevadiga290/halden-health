import type { ExecArgs } from "@medusajs/framework/types"
import type { RemoteQueryFunction } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  normalizeHaldenAdminRole,
  VALID_HALDEN_ADMIN_ROLES,
  type HaldenAdminRole,
} from "../modules/privacy"
import { assignAdminUserRoleWorkflow } from "../workflows/privacy"

/**
 * CLI script to inspect or restore Halden admin roles (`super_admin`, `support_agent`,
 * `science_editor`) on Medusa Admin users.
 *
 * Usage:
 *   pnpm exec medusa exec ./src/scripts/set-admin-role.ts
 *   pnpm exec medusa exec ./src/scripts/set-admin-role.ts support@halden.local support_agent
 */
export default async function setAdminRole({ container, args }: ExecArgs) {
  const logger = container.resolve<{
    info: (message: string) => void
    error: (message: string) => void
  }>(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY
  )

  const targetEmail = (args[0] || process.env.ADMIN_EMAIL || "").trim()
  const requestedRole = (
    args[1] ||
    process.env.ADMIN_ROLE ||
    "super_admin"
  ).trim() as HaldenAdminRole

  if (!VALID_HALDEN_ADMIN_ROLES.includes(requestedRole)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Invalid role '${requestedRole}'. Expected one of: ${VALID_HALDEN_ADMIN_ROLES.join(", ")}`
    )
  }

  const { data } = await query.graph({
    entity: "user",
    fields: ["id", "email", "metadata"],
  })
  const users = (data ?? []) as Array<{
    id: string
    email: string
    metadata?: Record<string, unknown> | null
  }>

  if (users.length === 0) {
    logger.info("No admin users found in database.")
    return
  }

  for (const u of users) {
    logger.info(
      `Found user '${u.email}' (${u.id}) raw_role=${JSON.stringify(
        u.metadata?.role ?? null
      )} effective=${normalizeHaldenAdminRole(u.metadata?.role)}`
    )
  }

  const matchingUsers = targetEmail
    ? users.filter((u) => u.email.toLowerCase() === targetEmail.toLowerCase())
    : users.filter((u) => normalizeHaldenAdminRole(u.metadata?.role) !== "super_admin")

  const targets =
    matchingUsers.length > 0
      ? matchingUsers
      : !targetEmail && users.length === 1
      ? users
      : []

  if (targets.length === 0) {
    if (targetEmail) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `No admin user found matching email '${targetEmail}'.`
      )
    }
    logger.info("All admin users already have super_admin role.")
    return
  }

  for (const user of targets) {
    const prevRole = normalizeHaldenAdminRole(user.metadata?.role)
    await assignAdminUserRoleWorkflow(container).run({
      input: {
        user_id: user.id,
        role: requestedRole,
        actor_id: "cli:set-admin-role",
      },
    })
    logger.info(
      `Updated admin user '${user.email}' (${user.id}) role: ${prevRole} -> ${requestedRole}`
    )
  }
}
