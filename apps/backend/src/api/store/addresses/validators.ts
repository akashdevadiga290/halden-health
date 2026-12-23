import { z } from "@medusajs/framework/zod"

/**
 * Request body validator for checkout address autocomplete backed by Google Places.
 */
export const StoreAutocompleteAddressesSchema = z.object({
  input: z.string().trim().min(1).max(200),
  country_code: z.string().trim().length(2).optional(),
  session_token: z.string().trim().max(128).optional(),
})

/**
 * Request body validator for checkout shipping address validation with Places fallback.
 */
export const StoreValidateAddressSchema = z.object({
  place_id: z.string().trim().max(256).optional(),
  address: z.object({
    address_1: z.string().trim().min(1).max(200),
    address_2: z.string().trim().max(200).nullable().optional(),
    city: z.string().trim().min(1).max(120),
    province: z.string().trim().max(120).nullable().optional(),
    postal_code: z.string().trim().min(1).max(32),
    country_code: z.string().trim().length(2),
  }),
})
