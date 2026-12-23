import { createHash, randomBytes } from "crypto"
import type {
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
import {
  dispatchHaldenEmail,
  resolveStorefrontBaseUrl,
} from "../../modules/integration/email-dispatcher"
import type { AdapterFetchLike } from "../../modules/integration/resilience"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"

export const MAGIC_LINK_TTL_SECONDS = 15 * 60

type StoredMagicLinkPayload = {
  email: string
  customer_id: string | null
  expires_at: number
}

// In-memory fallback map used only when Modules.CACHE is unregistered (isolated unit tests)
const inMemoryMagicLinkStore = new Map<string, StoredMagicLinkPayload>()

/**
 * Computes a deterministic SHA-256 cache key suffix for a magic-link sign-in token.
 */
function hashMagicLinkToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex")
}

/**
 * Resolves the active JWT config from Medusa's config module or safe dev fallback.
 */
function resolveCustomerJwtConfig(container: MedusaContainer): {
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

export type RequestMagicLinkInput = {
  email: string
  redirect_path?: string
  apiKey?: string
  fetchImpl?: AdapterFetchLike
}

export type VerifyMagicLinkInput = {
  token: string
}

const requestCustomerMagicLinkStep = createStep(
  "request-customer-magic-link",
  async (input: RequestMagicLinkInput, { container }) => {
    const normalizedEmail = input.email.trim().toLowerCase()
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A valid email address is required."
      )
    }

    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    let customerId: string | null = null
    if (query?.graph) {
      try {
        const { data } = await query.graph({
          entity: "customer",
          fields: ["id", "email"],
          filters: { email: normalizedEmail },
        })
        customerId = (data[0] as { id?: string } | undefined)?.id ?? null
      } catch {
        customerId = null
      }
    }

    const rawToken = `ml_${randomBytes(24).toString("base64url")}`
    const tokenHash = hashMagicLinkToken(rawToken)
    const cacheKey = `auth:magic-link:${tokenHash}`
    const payload: StoredMagicLinkPayload = {
      email: normalizedEmail,
      customer_id: customerId,
      expires_at: Date.now() + MAGIC_LINK_TTL_SECONDS * 1000,
    }

    const cache = container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
    if (cache?.set) {
      await cache.set(cacheKey, payload, MAGIC_LINK_TTL_SECONDS)
    } else {
      inMemoryMagicLinkStore.set(cacheKey, payload)
    }

    const storefrontBase = resolveStorefrontBaseUrl()
    const cleanPath = (input.redirect_path ?? "/account/magic-link").startsWith(
      "/"
    )
      ? input.redirect_path ?? "/account/magic-link"
      : "/account/magic-link"
    const signInUrl = `${storefrontBase}${cleanPath}?token=${encodeURIComponent(
      rawToken
    )}`

    const dispatch = await dispatchHaldenEmail(container, {
      to: normalizedEmail,
      template: "auth-sign-in-link",
      operation: "auth.magic_link_requested",
      entity_type: "customer_auth",
      entity_id: customerId ?? normalizedEmail,
      data: {
        sign_in_url: signInUrl,
        expires_in_minutes: 15,
      },
      apiKey: input.apiKey,
      fetchImpl: input.fetchImpl,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: customerId ?? normalizedEmail,
      action: "auth.magic_link_requested",
      entity_type: "customer_auth",
      entity_id: customerId ?? normalizedEmail,
      after_state: {
        email_sent: dispatch.sent,
        expires_in_minutes: 15,
      },
    })

    return new StepResponse({
      sent: dispatch.sent,
      expires_in_minutes: 15,
      sign_in_url: signInUrl,
      email_result: dispatch,
    })
  }
)

/**
 * Generates a 15-minute single-use sign-in link stored hashed in cache and sends it
 * via Resend / Mailpit without ever recording the raw token in logs.
 */
export const requestCustomerMagicLinkWorkflow = createWorkflow(
  "request-customer-magic-link",
  function (input: RequestMagicLinkInput) {
    const result = requestCustomerMagicLinkStep(input)
    return new WorkflowResponse(result)
  }
)

const verifyCustomerMagicLinkStep = createStep(
  "verify-customer-magic-link",
  async (input: VerifyMagicLinkInput, { container }) => {
    const rawToken = input.token.trim()
    if (!rawToken) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Sign-in token is missing."
      )
    }

    const cacheKey = `auth:magic-link:${hashMagicLinkToken(rawToken)}`
    const cache = container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })

    let stored: StoredMagicLinkPayload | null = null
    if (cache?.get) {
      stored = (await cache.get<StoredMagicLinkPayload>(cacheKey)) ?? null
      if (stored && cache.invalidate) {
        await cache.invalidate(cacheKey)
      }
    } else {
      stored = inMemoryMagicLinkStore.get(cacheKey) ?? null
      inMemoryMagicLinkStore.delete(cacheKey)
    }

    if (!stored || stored.expires_at < Date.now()) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Sign-in link is invalid or has expired."
      )
    }

    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    let customer: {
      id: string
      email: string
      first_name?: string | null
      last_name?: string | null
    } | null = null

    if (query?.graph) {
      const { data } = await query.graph({
        entity: "customer",
        fields: ["id", "email", "first_name", "last_name"],
        filters: stored.customer_id
          ? { id: stored.customer_id }
          : { email: stored.email },
      })
      customer =
        (data[0] as {
          id: string
          email: string
          first_name?: string | null
          last_name?: string | null
        }) ?? null
    }

    if (!customer) {
      const customerModule = container.resolve<ICustomerModuleService>(
        Modules.CUSTOMER,
        { allowUnregistered: true }
      )
      if (customerModule?.createCustomers) {
        const created = await customerModule.createCustomers({
          email: stored.email,
          has_account: true,
        })
        customer = {
          id: created.id,
          email: created.email,
          first_name: created.first_name ?? null,
          last_name: created.last_name ?? null,
        }
      }
    }

    if (!customer) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Customer account for '${stored.email}' could not be resolved.`
      )
    }

    const jwtCfg = resolveCustomerJwtConfig(container)
    const sessionToken = generateJwtToken(
      {
        actor_id: customer.id,
        actor_type: "customer",
        auth_identity_id: "",
        auth_provider: "magic-link",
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
      action: "auth.magic_link_verified",
      entity_type: "customer",
      entity_id: customer.id,
      after_state: {
        email: customer.email,
      },
    })

    return new StepResponse({
      token: sessionToken,
      customer,
    })
  }
)

/**
 * Consumes a single-use magic sign-in token once and returns a Medusa customer JWT session.
 */
export const verifyCustomerMagicLinkWorkflow = createWorkflow(
  "verify-customer-magic-link",
  function (input: VerifyMagicLinkInput) {
    const result = verifyCustomerMagicLinkStep(input)
    return new WorkflowResponse(result)
  }
)
