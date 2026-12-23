import { createHash, randomInt, timingSafeEqual } from "crypto"
import type {
  IAuthModuleService,
  ICacheService,
  ICustomerModuleService,
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  generateJwtToken,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { dispatchHaldenEmail } from "../../modules/integration/email-dispatcher"
import type { AdapterFetchLike } from "../../modules/integration/resilience"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"

export const EMAIL_VERIFICATION_TTL_SECONDS = 10 * 60
export const MAX_VERIFICATION_ATTEMPTS = 5

type StoredVerificationRecord = {
  purpose: "signup" | "email_change"
  email: string
  first_name?: string
  customer_id?: string
  code_hash: string
  attempts: number
  expires_at: number
}

// Fallback store used only when Modules.CACHE is unregistered (isolated unit tests)
const inMemoryCodeStore = new Map<string, StoredVerificationRecord>()

/**
 * Generates a cryptographically strong 6-digit numeric email verification code.
 */
function generateSixDigitCode(): string {
  return String(randomInt(100000, 1000000))
}

/**
 * Hashes a verification code scoped by purpose and email using SHA-256.
 */
function hashVerificationCode(
  purpose: "signup" | "email_change",
  email: string,
  code: string
): string {
  return createHash("sha256")
    .update(`${purpose}:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex")
}

/**
 * Computes a constant-time hash equality check to prevent timing attacks on OTP codes.
 */
function codesMatch(expectedHash: string, candidateHash: string): boolean {
  const a = Buffer.from(expectedHash, "hex")
  const b = Buffer.from(candidateHash, "hex")
  if (a.length !== b.length) {
    return false
  }
  return timingSafeEqual(a, b)
}

/**
 * Resolves the deterministic cache key for signup or email-change verification records.
 */
function buildCacheKey(
  purpose: "signup" | "email_change",
  identifier: string
): string {
  const suffix = createHash("sha256")
    .update(identifier.trim().toLowerCase())
    .digest("hex")
  return `auth:email-otp:${purpose}:${suffix}`
}

/**
 * Writes a verification record into Medusa Cache or the unit-test memory map.
 */
async function storeCodeRecord(
  container: MedusaContainer,
  key: string,
  record: StoredVerificationRecord
): Promise<void> {
  const cache = container.resolve<ICacheService>(Modules.CACHE, {
    allowUnregistered: true,
  })
  if (cache?.set) {
    await cache.set(key, record, EMAIL_VERIFICATION_TTL_SECONDS)
  } else {
    inMemoryCodeStore.set(key, record)
  }
}

/**
 * Reads a verification record from Medusa Cache or the unit-test memory map.
 */
async function readCodeRecord(
  container: MedusaContainer,
  key: string
): Promise<StoredVerificationRecord | null> {
  const cache = container.resolve<ICacheService>(Modules.CACHE, {
    allowUnregistered: true,
  })
  if (cache?.get) {
    return (await cache.get<StoredVerificationRecord>(key)) ?? null
  }
  return inMemoryCodeStore.get(key) ?? null
}

/**
 * Deletes a verification record after consumption or max failed attempts.
 */
async function deleteCodeRecord(
  container: MedusaContainer,
  key: string
): Promise<void> {
  const cache = container.resolve<ICacheService>(Modules.CACHE, {
    allowUnregistered: true,
  })
  if (cache?.invalidate) {
    await cache.invalidate(key)
  } else {
    inMemoryCodeStore.delete(key)
  }
}

/**
 * Resolves JWT signing configuration for customer session creation after signup verification.
 */
function resolveJwtConfig(container: MedusaContainer): {
  secret: string
  expiresIn: string
} {
  try {
    const config = container.resolve<{
      projectConfig?: {
        http?: { jwtSecret?: string; jwtExpiresIn?: string }
      }
    }>(ContainerRegistrationKeys.CONFIG_MODULE, { allowUnregistered: true })
    const secret = config?.projectConfig?.http?.jwtSecret ?? process.env.JWT_SECRET
    if (secret) {
      return {
        secret,
        expiresIn: config?.projectConfig?.http?.jwtExpiresIn ?? "7d",
      }
    }
  } catch {
    // Fallback below
  }
  return {
    secret: process.env.JWT_SECRET || "halden-dev-jwt-secret",
    expiresIn: "7d",
  }
}

/**
 * Checks whether a customer record already exists for the provided normalized email.
 */
async function findCustomerByEmail(
  container: MedusaContainer,
  normalizedEmail: string
): Promise<{ id: string; email: string } | null> {
  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY,
    { allowUnregistered: true }
  )
  if (!query?.graph) {
    return null
  }
  const { data } = await query.graph({
    entity: "customer",
    fields: ["id", "email"],
    filters: { email: normalizedEmail },
  })
  return (data[0] as { id: string; email: string } | undefined) ?? null
}

export type RequestSignupOtpInput = {
  email: string
  first_name?: string
  apiKey?: string
  fetchImpl?: AdapterFetchLike
}

export type ConfirmSignupOtpInput = {
  email: string
  first_name: string
  password: string
  code: string
}

export type RequestEmailChangeOtpInput = {
  customer_id: string
  new_email: string
  apiKey?: string
  fetchImpl?: AdapterFetchLike
}

export type ConfirmEmailChangeOtpInput = {
  customer_id: string
  new_email: string
  code: string
}

const requestSignupVerificationCodeStep = createStep(
  "request-signup-verification-code",
  async (input: RequestSignupOtpInput, { container }) => {
    const email = input.email.trim().toLowerCase()
    if (!email || !email.includes("@")) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A valid email address is required."
      )
    }

    const existing = await findCustomerByEmail(container, email)
    if (existing) {
      throw new MedusaError(
        MedusaError.Types.DUPLICATE_ERROR,
        "An account with this email already exists."
      )
    }

    const code = generateSixDigitCode()
    const key = buildCacheKey("signup", email)
    await storeCodeRecord(container, key, {
      purpose: "signup",
      email,
      first_name: input.first_name?.trim() || undefined,
      code_hash: hashVerificationCode("signup", email, code),
      attempts: 0,
      expires_at: Date.now() + EMAIL_VERIFICATION_TTL_SECONDS * 1000,
    })

    const dispatch = await dispatchHaldenEmail(container, {
      to: email,
      template: "auth-verification-code",
      operation: "auth.signup_code_requested",
      entity_type: "customer_auth",
      entity_id: email,
      data: {
        purpose: "signup",
        code,
        expires_in_minutes: 10,
      },
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: email,
      action: "auth.signup_code_requested",
      entity_type: "customer_auth",
      entity_id: email,
      after_state: { email_sent: dispatch.sent, expires_in_minutes: 10 },
    })

    return new StepResponse({
      sent: dispatch.sent,
      email,
      expires_in_minutes: 10,
    })
  }
)

/**
 * Generates and emails a single-use 6-digit verification code for new customer account registration.
 */
export const requestSignupVerificationCodeWorkflow = createWorkflow(
  "request-signup-verification-code",
  function (input: RequestSignupOtpInput) {
    const result = requestSignupVerificationCodeStep(input)
    return new WorkflowResponse(result)
  }
)

const confirmSignupVerificationCodeStep = createStep(
  "confirm-signup-verification-code",
  async (input: ConfirmSignupOtpInput, { container }) => {
    const email = input.email.trim().toLowerCase()
    const key = buildCacheKey("signup", email)
    const record = await readCodeRecord(container, key)

    if (!record || record.purpose !== "signup" || record.expires_at < Date.now()) {
      await deleteCodeRecord(container, key)
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "That verification code has expired. Request a new code."
      )
    }

    const candidateHash = hashVerificationCode("signup", email, input.code)
    if (!codesMatch(record.code_hash, candidateHash)) {
      const nextAttempts = record.attempts + 1
      if (nextAttempts >= MAX_VERIFICATION_ATTEMPTS) {
        await deleteCodeRecord(container, key)
        throw new MedusaError(
          MedusaError.Types.UNAUTHORIZED,
          "Too many incorrect attempts. Request a new code."
        )
      }
      await storeCodeRecord(container, key, { ...record, attempts: nextAttempts })
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "That code isn’t right. Check your email and try again."
      )
    }

    await deleteCodeRecord(container, key)

    const existing = await findCustomerByEmail(container, email)
    if (existing) {
      throw new MedusaError(
        MedusaError.Types.DUPLICATE_ERROR,
        "An account with this email already exists."
      )
    }

    const authModule = container.resolve<IAuthModuleService>(Modules.AUTH)
    const customerModule = container.resolve<ICustomerModuleService>(
      Modules.CUSTOMER
    )

    const authRes = await authModule.register("emailpass", {
      url: "/store/auth/verify-email/confirm",
      headers: {},
      query: {},
      body: { email, password: input.password },
      protocol: "https",
    })

    if (!authRes.success || !authRes.authIdentity) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        authRes.error || "Unable to create login credentials."
      )
    }

    const customer = await customerModule.createCustomers({
      email,
      first_name: input.first_name.trim(),
      has_account: true,
    })

    await authModule.updateAuthIdentities({
      id: authRes.authIdentity.id,
      app_metadata: {
        ...(authRes.authIdentity.app_metadata ?? {}),
        customer_id: customer.id,
      },
    })

    const jwtCfg = resolveJwtConfig(container)
    const token = generateJwtToken(
      {
        actor_id: customer.id,
        actor_type: "customer",
        auth_identity_id: authRes.authIdentity.id,
        auth_provider: "emailpass",
        app_metadata: {
          customer_id: customer.id,
        },
        user_metadata: {
          email: customer.email,
        },
      },
      {
        secret: jwtCfg.secret,
        expiresIn: jwtCfg.expiresIn,
      }
    )

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: customer.id,
      action: "auth.email_verified_signup",
      entity_type: "customer",
      entity_id: customer.id,
      after_state: { email: customer.email },
    })

    return new StepResponse({
      token,
      customer: {
        id: customer.id,
        email: customer.email,
        first_name: customer.first_name ?? null,
        last_name: customer.last_name ?? null,
      },
    })
  }
)

/**
 * Verifies a 6-digit signup code, creates the Medusa emailpass identity and customer record,
 * and returns an authenticated customer JWT session.
 */
export const confirmSignupVerificationCodeWorkflow = createWorkflow(
  "confirm-signup-verification-code",
  function (input: ConfirmSignupOtpInput) {
    const result = confirmSignupVerificationCodeStep(input)
    return new WorkflowResponse(result)
  }
)

const requestEmailChangeCodeStep = createStep(
  "request-email-change-code",
  async (input: RequestEmailChangeOtpInput, { container }) => {
    const newEmail = input.new_email.trim().toLowerCase()
    if (!newEmail || !newEmail.includes("@")) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A valid email address is required."
      )
    }

    const existing = await findCustomerByEmail(container, newEmail)
    if (existing && existing.id !== input.customer_id) {
      throw new MedusaError(
        MedusaError.Types.DUPLICATE_ERROR,
        "That email address is already in use."
      )
    }

    const code = generateSixDigitCode()
    const key = buildCacheKey("email_change", input.customer_id)
    await storeCodeRecord(container, key, {
      purpose: "email_change",
      customer_id: input.customer_id,
      email: newEmail,
      code_hash: hashVerificationCode("email_change", newEmail, code),
      attempts: 0,
      expires_at: Date.now() + EMAIL_VERIFICATION_TTL_SECONDS * 1000,
    })

    const dispatch = await dispatchHaldenEmail(container, {
      to: newEmail,
      template: "auth-verification-code",
      operation: "auth.email_change_code_requested",
      entity_type: "customer",
      entity_id: input.customer_id,
      data: {
        purpose: "email_change",
        code,
        expires_in_minutes: 10,
      },
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: input.customer_id,
      action: "auth.email_change_code_requested",
      entity_type: "customer",
      entity_id: input.customer_id,
      after_state: { new_email: newEmail, email_sent: dispatch.sent },
    })

    return new StepResponse({
      sent: dispatch.sent,
      email: newEmail,
      expires_in_minutes: 10,
    })
  }
)

/**
 * Generates and sends a 6-digit verification code to a signed-in customer's new email address.
 */
export const requestEmailChangeCodeWorkflow = createWorkflow(
  "request-email-change-code",
  function (input: RequestEmailChangeOtpInput) {
    const result = requestEmailChangeCodeStep(input)
    return new WorkflowResponse(result)
  }
)

const confirmEmailChangeCodeStep = createStep(
  "confirm-email-change-code",
  async (input: ConfirmEmailChangeOtpInput, { container }) => {
    const newEmail = input.new_email.trim().toLowerCase()
    const key = buildCacheKey("email_change", input.customer_id)
    const record = await readCodeRecord(container, key)

    if (
      !record ||
      record.purpose !== "email_change" ||
      record.email !== newEmail ||
      record.expires_at < Date.now()
    ) {
      await deleteCodeRecord(container, key)
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "That verification code has expired. Request a new code."
      )
    }

    const candidateHash = hashVerificationCode("email_change", newEmail, input.code)
    if (!codesMatch(record.code_hash, candidateHash)) {
      const nextAttempts = record.attempts + 1
      if (nextAttempts >= MAX_VERIFICATION_ATTEMPTS) {
        await deleteCodeRecord(container, key)
        throw new MedusaError(
          MedusaError.Types.UNAUTHORIZED,
          "Too many incorrect attempts. Request a new code."
        )
      }
      await storeCodeRecord(container, key, { ...record, attempts: nextAttempts })
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "That code isn’t right. Check your email and try again."
      )
    }

    await deleteCodeRecord(container, key)

    const customerModule = container.resolve<ICustomerModuleService>(
      Modules.CUSTOMER
    )
    const authModule = container.resolve<IAuthModuleService>(Modules.AUTH)
    const currentCustomer = await customerModule.retrieveCustomer(
      input.customer_id
    )
    const previousEmail = currentCustomer?.email?.trim().toLowerCase() ?? ""

    const updatedCustomer = await customerModule.updateCustomers(
      input.customer_id,
      { email: newEmail }
    )

    if (previousEmail && previousEmail !== newEmail) {
      try {
        const identities = await authModule.listProviderIdentities({
          entity_id: previousEmail,
          provider: "emailpass",
        })
        if (identities[0]?.id) {
          await authModule.updateProviderIdentities({
            id: identities[0].id,
            entity_id: newEmail,
          })
        }
      } catch {
        // Non-fatal if customer authenticated solely via magic link
      }
    }

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: input.customer_id,
      action: "auth.email_changed",
      entity_type: "customer",
      entity_id: input.customer_id,
      before_state: { email: previousEmail },
      after_state: { email: newEmail },
    })

    return new StepResponse({
      updated: true,
      email: updatedCustomer.email,
    })
  }
)

/**
 * Verifies a 6-digit email-change code and updates both the customer profile and emailpass identity.
 */
export const confirmEmailChangeCodeWorkflow = createWorkflow(
  "confirm-email-change-code",
  function (input: ConfirmEmailChangeOtpInput) {
    const result = confirmEmailChangeCodeStep(input)
    return new WorkflowResponse(result)
  }
)
