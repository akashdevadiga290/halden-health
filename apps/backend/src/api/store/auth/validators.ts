import { z } from "@medusajs/framework/zod"

/**
 * Validates customer single-use sign-in link requests.
 */
export const StoreRequestMagicLinkSchema = z.object({
  email: z.string().trim().email(),
  redirect_path: z.string().trim().max(200).optional(),
})

/**
 * Validates single-use sign-in link verification exchanges.
 */
export const StoreVerifyMagicLinkSchema = z.object({
  token: z.string().trim().min(10).max(512),
})

/**
 * Validates requests to send a 6-digit email verification code for account sign-up.
 */
export const StoreRequestSignupOtpSchema = z.object({
  email: z.string().trim().email(),
  first_name: z.string().trim().min(1).max(100).optional(),
})

/**
 * Validates submission of a 6-digit verification code to create and activate a customer account.
 */
export const StoreConfirmSignupOtpSchema = z.object({
  email: z.string().trim().email(),
  first_name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(256),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
})
