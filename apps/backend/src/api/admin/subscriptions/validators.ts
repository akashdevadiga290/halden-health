import { z } from "@medusajs/framework/zod"

export const AdminPauseSubscriptionSchema = z.object({
  pause_until: z.string().min(1),
})

export const AdminCreditSubscriptionSchema = z.object({
  amount: z.coerce.number().positive().max(10000),
  reason: z.string().min(2).max(400),
})
