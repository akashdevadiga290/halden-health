import { createHash } from "crypto"
import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { recordPrivacyAuditLog } from "./audit"
import { PRIVACY_MODULE } from "./index"
import type PrivacyModuleService from "./service"

export const QUIZ_HEALTH_CONSENT_PURPOSE = "health_quiz_processing"
export const DEFAULT_CONSENT_VERSION = "2026-12-01"

export type ConsentSubmissionInput = {
  accepted: boolean
  purpose?: string
  version?: string
  given_at?: string | Date
}

/**
 * Hashes client IP addresses so consent proof retains auditability without raw PII.
 */
function hashClientIp(ip: string | null | undefined): string | null {
  const clean = (ip ?? "").trim()
  if (!clean) {
    return null
  }
  return createHash("sha256").update(clean).digest("hex").slice(0, 24)
}

/**
 * Ensures valid active explicit consent exists (or records a new explicit ConsentRecord)
 * before storing any sensitive quiz responses, rejecting missing/withdrawn consent.
 */
export async function ensureQuizConsentRecorded(
  container: MedusaContainer,
  params: {
    customer_id?: string | null
    anonymous_id?: string | null
    consent_id?: string | null
    consent?: ConsentSubmissionInput | null
    ip?: string | null
    user_agent?: string | null
  }
) {
  const privacy = container.resolve<PrivacyModuleService>(PRIVACY_MODULE)
  const expectedPurpose =
    params.consent?.purpose?.trim() || QUIZ_HEALTH_CONSENT_PURPOSE

  if (params.consent_id) {
    const existing = await privacy.retrieveConsentRecord(params.consent_id)
    if (existing.withdrawn_at) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Consent has been withdrawn. Explicit re-consent is required before saving quiz answers."
      )
    }
    if (
      params.customer_id &&
      existing.customer_id &&
      existing.customer_id !== params.customer_id
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `ConsentRecord '${params.consent_id}' was not found.`
      )
    }
    if (
      !params.customer_id &&
      params.anonymous_id &&
      existing.anonymous_id &&
      existing.anonymous_id !== params.anonymous_id
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `ConsentRecord '${params.consent_id}' was not found.`
      )
    }
    return existing
  }

  if (!params.consent || params.consent.accepted !== true) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Explicit consent (purpose, version, and accepted=true) must be recorded before any quiz answers are stored."
    )
  }

  const version =
    params.consent.version?.trim() || DEFAULT_CONSENT_VERSION
  const givenAt = params.consent.given_at
    ? new Date(params.consent.given_at)
    : new Date()
  const safeGivenAt = Number.isNaN(givenAt.getTime()) ? new Date() : givenAt

  const [created] = await privacy.createConsentRecords([
    {
      customer_id: params.customer_id ?? null,
      anonymous_id: params.anonymous_id ?? null,
      purpose: expectedPurpose,
      version,
      given_at: safeGivenAt,
      withdrawn_at: null,
      ip_hash: hashClientIp(params.ip),
      user_agent: params.user_agent ? params.user_agent.slice(0, 200) : null,
    },
  ])

  await recordPrivacyAuditLog(container, {
    actor_type: params.customer_id ? "customer" : "system",
    actor_id: params.customer_id ?? params.anonymous_id ?? null,
    action: "privacy.consent_recorded",
    entity_type: "consent_record",
    entity_id: created.id,
    after_state: {
      purpose: created.purpose,
      version: created.version,
      given_at: created.given_at,
    },
    occurred_at: safeGivenAt,
  })

  return created
}

/**
 * Links anonymous ConsentRecord entries to a customer account upon sign-up or login.
 */
export async function linkAnonymousConsentsToCustomer(
  container: MedusaContainer,
  anonymousId: string,
  customerId: string
): Promise<number> {
  const privacy = container.resolve<PrivacyModuleService>(PRIVACY_MODULE)
  const matches = await privacy.listConsentRecords(
    { anonymous_id: anonymousId },
    { take: 100 }
  )

  let linked = 0
  for (const record of matches) {
    if (!record.customer_id) {
      await privacy.updateConsentRecords({
        id: record.id,
        customer_id: customerId,
      })
      linked += 1
    }
  }
  return linked
}
