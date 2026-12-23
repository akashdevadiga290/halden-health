import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { assignAdminUserRoleWorkflow } from "../../../../../../workflows/privacy"

export const AssignUserRoleSchema = z.object({
  role: z.enum(["super_admin", "support_agent", "science_editor"]),
})

/**
 * Assigns a role ("super_admin", "support_agent", or "science_editor") to an admin user's
 * metadata via workflow and records the change in the immutable Privacy AuditLog.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AssignUserRoleSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  if (
    actorId &&
    actorId === req.params.id &&
    req.validatedBody.role !== "super_admin"
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "You cannot demote your own account from super_admin. Assign support_agent or science_editor to another admin user instead."
    )
  }

  const { result } = await assignAdminUserRoleWorkflow(req.scope).run({
    input: {
      user_id: req.params.id,
      role: req.validatedBody.role,
      actor_id: actorId,
    },
  })

  res.json(result)
}
