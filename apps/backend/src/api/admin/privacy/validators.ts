import { z } from "@medusajs/framework/zod"

export const AdminAuditLogsQuerySchema = z.object({
  actor_id: z.string().min(1).optional(),
  actor_type: z.enum(["customer", "system", "admin", "webhook"]).optional(),
  action: z.string().optional(),
  entity_type: z.string().optional(),
  entity_id: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0),
})

export const AdminAuditLogsExportQuerySchema = AdminAuditLogsQuerySchema.extend({
  format: z.enum(["json", "csv"]).default("json"),
})
