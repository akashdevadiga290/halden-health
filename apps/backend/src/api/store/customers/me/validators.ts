import { z } from "@medusajs/framework/zod"

export const StoreDeleteHealthDataQuerySchema = z.object({
  anonymous_id: z.string().min(1).max(128).optional(),
})

export const StoreCustomerDataExportQuerySchema = z.object({
  download: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
})

export const StoreCustomerAuditLogsQuerySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
  download: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  action: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
})

/**
 * Validates customer self-service password change requests from /account.
 */
export const StoreChangeCustomerPasswordSchema = z.object({
  current_password: z.string().min(1).max(256),
  new_password: z.string().min(8).max(256),
})

/**
 * Validates requests to send a 6-digit code to verify a customer's new email address.
 */
export const StoreRequestEmailChangeOtpSchema = z.object({
  new_email: z.string().trim().email(),
})

/**
 * Validates confirmation of a 6-digit verification code to complete an email address change.
 */
export const StoreConfirmEmailChangeOtpSchema = z.object({
  new_email: z.string().trim().email(),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
})
