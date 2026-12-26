import { getClientApiBaseUrl, medusa } from "@/lib/medusa"

export type SignedInCustomerAddress = {
  id?: string | null
  address1: string
  address2: string
  city: string
  province: string
  postalCode: string
  countryCode: string
  phone: string
}

export type SignedInCustomerProfile = {
  isSignedIn: boolean
  customerId: string | null
  email: string
  firstName: string
  lastName: string
  fullName: string
  phone: string
  defaultAddressId: string | null
  defaultAddress: SignedInCustomerAddress | null
}

type RawMedusaAddress = {
  id?: string | null
  first_name?: string | null
  last_name?: string | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  province?: string | null
  postal_code?: string | null
  country_code?: string | null
  phone?: string | null
  is_default_shipping?: boolean | null
}

type RawMedusaCustomer = {
  id?: string
  email?: string | null
  first_name?: string | null
  last_name?: string | null
  phone?: string | null
  addresses?: RawMedusaAddress[] | null
}

// Auth tokens are stored strictly in server-managed httpOnly cookies via /api/auth/session.

/**
 * Returns an empty guest profile when no authenticated customer session is active.
 */
export function buildGuestCustomerProfile(): SignedInCustomerProfile {
  return {
    isSignedIn: false,
    customerId: null,
    email: "",
    firstName: "",
    lastName: "",
    fullName: "",
    phone: "",
    defaultAddressId: null,
    defaultAddress: null,
  }
}

/**
 * Maps a raw Medusa customer payload into normalized checkout and account profile fields.
 */
function normalizeCustomerRecord(
  customer: RawMedusaCustomer | null | undefined
): SignedInCustomerProfile {
  const email = customer?.email?.trim() ?? ""
  if (!email) {
    return buildGuestCustomerProfile()
  }

  const addresses = Array.isArray(customer?.addresses)
    ? customer.addresses
    : []
  const preferredAddress =
    addresses.find((addr) => addr.is_default_shipping) ?? addresses[0] ?? null

  const firstName =
    customer?.first_name?.trim() || preferredAddress?.first_name?.trim() || ""
  const lastName =
    customer?.last_name?.trim() || preferredAddress?.last_name?.trim() || ""
  const fullName = [firstName, lastName].filter(Boolean).join(" ")
  const phone = customer?.phone?.trim() || preferredAddress?.phone?.trim() || ""
  const defaultAddressId = preferredAddress?.id?.trim() || null

  const defaultAddress: SignedInCustomerAddress | null = preferredAddress
    ? {
        id: defaultAddressId,
        address1: preferredAddress.address_1?.trim() ?? "",
        address2: preferredAddress.address_2?.trim() ?? "",
        city: preferredAddress.city?.trim() ?? "",
        province: preferredAddress.province?.trim() ?? "",
        postalCode: preferredAddress.postal_code?.trim() ?? "",
        countryCode: (
          preferredAddress.country_code?.trim() || "US"
        ).toUpperCase(),
        phone,
      }
    : null

  return {
    isSignedIn: true,
    customerId: customer?.id ?? null,
    email,
    firstName,
    lastName,
    fullName,
    phone,
    defaultAddressId,
    defaultAddress,
  }
}

/**
 * Legacy localStorage keys removed on sign-out so no stale client-side JWTs linger.
 */
const LEGACY_TOKEN_STORAGE_KEYS = [
  "medusa_auth_token",
  "halden_auth_token",
] as const

/**
 * Clears any legacy JWT keys from browser `localStorage`.
 */
function clearLegacyLocalStorageTokens(): void {
  if (typeof window === "undefined") {
    return
  }
  for (const key of LEGACY_TOKEN_STORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Ignore storage access restrictions
    }
  }
}

/**
 * Reads any persisted cart ID so guest carts can be attached to the customer on sign-in.
 */
function readPersistedCartId(): string | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    const raw = window.localStorage.getItem("halden_cart_id")
    const parsed = raw ? (JSON.parse(raw) as unknown) : null
    return typeof parsed === "string" && parsed.trim() ? parsed.trim() : null
  } catch {
    return null
  }
}

/**
 * Transfers an existing guest cart to the currently authenticated customer through the
 * same-origin `httpOnly` cookie proxy.
 */
async function transferActiveGuestCart(): Promise<void> {
  const cartId = readPersistedCartId()
  if (!cartId) {
    return
  }
  try {
    await medusa.store.cart.transferCart(
      cartId,
      {},
      buildCustomerAuthHeaders()
    )
  } catch {
    // Ignore stale or already-transferred carts
  }
}

/**
 * Builds request headers for customer store API requests. Auth JWTs live in an `httpOnly`
 * cookie attached server-side by `/api/medusa`, so no bearer token is stored in JS.
 */
export function buildCustomerAuthHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  return {
    ...(publishableKey ? { "x-publishable-api-key": publishableKey } : {}),
    ...extra,
  }
}

/**
 * Stores a customer JWT in an `httpOnly`, `Secure`, `SameSite=Lax` cookie via the Next.js
 * `/api/auth/session` route and transfers any existing guest cart to that customer.
 */
export async function persistCustomerAuthToken(token: string): Promise<void> {
  const trimmed = token.trim()
  clearLegacyLocalStorageTokens()

  if (!trimmed) {
    return
  }

  const cartId = readPersistedCartId()
  if (typeof window !== "undefined") {
    try {
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          token: trimmed,
          ...(cartId ? { cart_id: cartId } : {}),
        }),
      })
      return
    } catch {
      // Fall through to best-effort cart transfer
    }
  }

  await transferActiveGuestCart()
}

/**
 * Extracts a clean user-facing error message from an unknown Medusa SDK or fetch exception.
 */
function extractAuthErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const msg = String((err as { message?: unknown }).message ?? "").trim()
    if (msg) {
      return msg
    }
  }
  return fallback
}

/**
 * Signs in an existing customer with Medusa emailpass credentials and hydrates their profile.
 */
export async function signInCustomerWithPassword(input: {
  email: string
  password: string
}): Promise<SignedInCustomerProfile> {
  const email = input.email.trim().toLowerCase()
  const password = input.password

  const res = await fetch(`${getClientApiBaseUrl()}/auth/customer/emailpass`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    let msg = "Incorrect email or password."
    try {
      const errBody = (await res.json()) as { message?: string }
      if (errBody?.message) {
        msg = errBody.message
      }
    } catch {
      // Keep default error message
    }
    throw new Error(msg)
  }

  const data = (await res.json().catch(() => ({}))) as {
    token?: string
    authenticated?: boolean
  }

  if (typeof data.token === "string" && data.token.trim()) {
    await persistCustomerAuthToken(data.token)
  } else {
    clearLegacyLocalStorageTokens()
    await transferActiveGuestCart()
  }

  const profile = await fetchSignedInCustomer()
  if (!profile.isSignedIn) {
    throw new Error("Could not load your customer profile after signing in.")
  }
  return profile
}

/**
 * Registers a new customer identity in Medusa, creates their customer record, and signs them in.
 */
export async function registerCustomerAccount(input: {
  firstName: string
  lastName?: string
  email: string
  password: string
}): Promise<SignedInCustomerProfile> {
  const email = input.email.trim().toLowerCase()
  const firstName = input.firstName.trim()
  const lastName = input.lastName?.trim() || undefined

  const registrationToken = await medusa.auth.register(
    "customer",
    "emailpass",
    {
      email,
      password: input.password,
    }
  )

  await medusa.store.customer.create(
    {
      email,
      first_name: firstName,
      ...(lastName ? { last_name: lastName } : {}),
    },
    {},
    registrationToken
      ? { Authorization: `Bearer ${registrationToken}` }
      : undefined
  )

  return signInCustomerWithPassword({ email, password: input.password })
}

/**
 * Requests a 6-digit email verification code before creating a new customer account.
 */
export async function requestSignupVerificationCode(input: {
  email: string
  firstName?: string
}): Promise<{ sent: boolean; expiresInMinutes: number }> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/auth/verify-email/request`,
    {
    method: "POST",
    headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      first_name: input.firstName?.trim() || undefined,
    }),
  })
  if (!res.ok) {
    let message = "Unable to send verification code."
    try {
      const body = (await res.json()) as { message?: string }
      if (body?.message) {
        message = body.message
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(message)
  }
  const data = (await res.json()) as {
    sent?: boolean
    expires_in_minutes?: number
  }
  return {
    sent: Boolean(data.sent),
    expiresInMinutes: data.expires_in_minutes ?? 10,
  }
}

/**
 * Verifies the 6-digit sign-up code, creates the customer account, and establishes a session.
 */
export async function confirmSignupVerificationCode(input: {
  email: string
  firstName: string
  password: string
  code: string
}): Promise<SignedInCustomerProfile> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/auth/verify-email/confirm`,
    {
    method: "POST",
    headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      first_name: input.firstName.trim(),
      password: input.password,
      code: input.code.trim(),
    }),
  })
  if (!res.ok) {
    let message = "That code isn’t right. Check your email and try again."
    try {
      const body = (await res.json()) as { message?: string }
      if (body?.message) {
        message = body.message
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(message)
  }
  const data = (await res.json()) as {
    token?: string
    authenticated?: boolean
    customer?: RawMedusaCustomer
  }
  if (typeof data.token === "string" && data.token.trim()) {
    await persistCustomerAuthToken(data.token)
  } else if (data.authenticated) {
    clearLegacyLocalStorageTokens()
    await transferActiveGuestCart()
  }
  const profile = await fetchSignedInCustomer()
  if (profile.isSignedIn) {
    return profile
  }
  return normalizeCustomerRecord(data.customer)
}

/**
 * Requests a single-use passwordless sign-in email via `POST /store/auth/magic-link`.
 */
export async function requestCustomerMagicLink(input: {
  email: string
  redirectPath?: string
}): Promise<{ sent: boolean; expiresInMinutes: number }> {
  const backendUrl = getClientApiBaseUrl()
  const res = await fetch(`${backendUrl}/store/auth/magic-link`, {
    method: "POST",
    headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      redirect_path: input.redirectPath ?? "/account/magic-link",
    }),
  })

  if (!res.ok) {
    let errorMessage = "Unable to send sign-in link."
    try {
      const errBody = (await res.json()) as { message?: string }
      if (errBody?.message) {
        errorMessage = errBody.message
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(errorMessage)
  }

  const data = (await res.json()) as {
    sent?: boolean
    expires_in_minutes?: number
  }
  return {
    sent: Boolean(data.sent),
    expiresInMinutes: data.expires_in_minutes ?? 15,
  }
}

/**
 * Exchanges a single-use magic-link token for an active Medusa customer session.
 */
export async function verifyCustomerMagicLinkToken(
  token: string
): Promise<SignedInCustomerProfile> {
  const backendUrl = getClientApiBaseUrl()
  const res = await fetch(`${backendUrl}/store/auth/magic-link/verify`, {
    method: "POST",
    headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ token: token.trim() }),
  })

  if (!res.ok) {
    let errorMessage = "This sign-in link has expired or already been used."
    try {
      const errBody = (await res.json()) as { message?: string }
      if (errBody?.message) {
        errorMessage = errBody.message
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(errorMessage)
  }

  const data = (await res.json()) as {
    token?: string
    authenticated?: boolean
    customer?: RawMedusaCustomer
  }
  if (typeof data.token === "string" && data.token.trim()) {
    await persistCustomerAuthToken(data.token)
  } else if (data.authenticated) {
    clearLegacyLocalStorageTokens()
    await transferActiveGuestCart()
  }

  const profile = await fetchSignedInCustomer()
  if (profile.isSignedIn) {
    return profile
  }
  return normalizeCustomerRecord(data.customer)
}

/**
 * Requests a Medusa password reset email for an existing emailpass identity.
 */
export async function requestCustomerPasswordReset(
  email: string
): Promise<void> {
  try {
    await medusa.auth.resetPassword("customer", "emailpass", {
      identifier: email.trim().toLowerCase(),
    })
  } catch (err) {
    throw new Error(
      extractAuthErrorMessage(err, "Unable to request password reset email.")
    )
  }
}

/**
 * Fetches the currently authenticated Medusa customer (`GET /store/customers/me`) using the
 * server-managed `httpOnly` cookie via `/api/medusa`, returning a guest profile if signed out.
 */
export async function fetchSignedInCustomer(): Promise<SignedInCustomerProfile> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  try {
    const backendUrl = getClientApiBaseUrl()
    const res = await fetch(
      `${backendUrl}/store/customers/me?fields=%2Baddresses`,
      {
        method: "GET",
        headers: buildCustomerAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      }
    )

    if (!res.ok) {
      return buildGuestCustomerProfile()
    }
    const payload = (await res.json()) as { customer?: RawMedusaCustomer }
    return normalizeCustomerRecord(payload?.customer)
  } catch {
    if (publishableKey) {
      try {
        const sdkResponse = (await medusa.store.customer.retrieve({
          fields: "+addresses",
        })) as { customer?: RawMedusaCustomer }
        return normalizeCustomerRecord(sdkResponse?.customer)
      } catch {
        return buildGuestCustomerProfile()
      }
    }
    return buildGuestCustomerProfile()
  }
}

/**
 * Signs out the active customer by clearing the `httpOnly` session cookie server-side
 * and removing any legacy localStorage token keys.
 */
export async function signOutCustomerSession(): Promise<void> {
  clearLegacyLocalStorageTokens()
  if (typeof window !== "undefined" && process.env.NODE_ENV !== "test") {
    try {
      await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "include",
      })
      return
    } catch {
      // Fall through to best-effort SDK logout
    }
  }
  try {
    await medusa.auth.logout()
  } catch {
    // Ignore logout failures when already signed out
  }
}
