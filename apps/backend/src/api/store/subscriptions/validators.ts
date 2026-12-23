import { z } from "@medusajs/framework/zod"

export const PauseSubscriptionSchema = z.object({
  pause_until: z.string().min(1),
})

export const ResumeSubscriptionSchema = z.object({
  next_renewal_at: z.string().optional(),
})

export const UpdateSubscriptionPaymentMethodSchema = z.object({
  payment_provider: z.string().min(1),
  saved_payment_method_token: z.string().min(1),
  account_holder_id: z.string().nullable().optional(),
})

export const CancelSubscriptionSchema = z.object({
  reason: z.string().nullable().optional(),
  save_action: z
    .enum(["offer", "accept_pause", "accept_discount", "confirm"])
    .optional(),
  pause_until: z.string().optional(),
})

export const SwapSubscriptionItemSchema = z.object({
  subscription_item_id: z.string().min(1).optional(),
  old_variant_id: z.string().min(1).optional(),
  new_product_id: z.string().min(1).nullable().optional(),
  new_variant_id: z.string().min(1),
  title: z.string().min(1).optional(),
  sku: z.string().min(1).nullable().optional(),
  quantity: z.number().int().min(1).optional(),
  unit_price: z.number().nonnegative().optional(),
})

export const UpdateSubscriptionItemsSchema = z.object({
  action: z.enum(["add", "remove", "update_quantity"]),
  subscription_item_id: z.string().min(1).optional(),
  product_id: z.string().min(1).nullable().optional(),
  variant_id: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  sku: z.string().min(1).nullable().optional(),
  quantity: z.number().int().min(1).optional(),
  unit_price: z.number().nonnegative().optional(),
})

export const ChangeSubscriptionCadenceSchema = z.object({
  cadence_days: z.number().int().optional(),
  next_renewal_at: z.string().min(1).optional(),
})

export const SwitchSubscriptionPrepaidSchema = z.object({})

export const ReactivateSubscriptionSchema = z.object({
  next_renewal_at: z.string().min(1).optional(),
})

export const AdminRenewSubscriptionSchema = z.object({
  force_now: z.boolean().optional(),
})
