import { createHash } from "crypto"
import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { updateCustomersWorkflow } from "@medusajs/medusa/core-flows"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import {
  detachCustomerPayPalPaymentMethods,
  detachCustomerStripePaymentMethods,
  deleteCustomerFromPostHog,
  formatAuditLogsExport,
  normalizeHaldenAdminRole,
  PRIVACY_MODULE,
  queryPrivacyAuditLogs,
  recordPrivacyAuditLog,
  type AuditLogQueryFilters,
  type ExternalErasureStatus,
  type HaldenAdminRole,
} from "../../modules/privacy"
import type PrivacyModuleService from "../../modules/privacy/service"
import { QUIZ_MODULE } from "../../modules/quiz"
import { decryptQuizAnswers } from "../../modules/quiz/encryption"
import type QuizModuleService from "../../modules/quiz/service"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import type SubscriptionModuleService from "../../modules/subscription/service"

const HEALTH_METADATA_KEYS = [
  "health_profile",
  "quiz_answers",
  "anonymous_id",
  "quiz_anonymous_id",
  "medications",
  "conditions",
  "allergies",
  "pregnant_or_breastfeeding",
  "diet",
  "age_range",
  "sex",
]

export type DeleteCustomerHealthDataInput = {
  customer_id: string
  anonymous_id?: string | null
  ip?: string | null
  user_agent?: string | null
}

export type ExportCustomerDataInput = {
  customer_id: string
}

export type SupportAccessQuizAnswersInput = {
  response_id: string
  admin_actor_id: string
  reason: string
}

export type ExportAuditLogsInput = AuditLogQueryFilters & {
  format?: "json" | "csv"
}

type CustomerGraphSnapshot = {
  id: string
  email?: string | null
  first_name?: string | null
  last_name?: string | null
  phone?: string | null
  company_name?: string | null
  created_at?: string | Date | null
  metadata?: Record<string, unknown> | null
  addresses?: Array<Record<string, unknown>> | null
  account_holders?: Array<{
    id: string
    provider_id?: string | null
    external_id?: string | null
    data?: Record<string, unknown> | null
  } | null> | null
}

/**
 * Generates a deterministic opaque replacement email for an anonymised customer record.
 */
function buildAnonymizedCustomerEmail(customerId: string): string {
  const digest = createHash("sha256")
    .update(`halden-erase:${customerId}`)
    .digest("hex")
    .slice(0, 16)
  return `anonymized+${digest}@deleted.halden.local`
}

/**
 * Removes health-related metadata keys from a customer's metadata while marking erasure timestamp.
 */
function stripHealthProfileMetadata(
  metadata: Record<string, unknown> | null | undefined,
  erasedAt: Date
): Record<string, unknown> {
  const clean: Record<string, unknown> = { ...(metadata ?? {}) }
  for (const key of HEALTH_METADATA_KEYS) {
    delete clean[key]
  }
  clean.anonymized = true
  clean.health_data_erased_at = erasedAt.toISOString()
  return clean
}

/**
 * Anonymises the Customer entity via updateCustomersWorkflow (or Modules.CUSTOMER fallback),
 * deleting health profile metadata while keeping the customer ID for Order accounting history.
 */
async function anonymiseCustomerRecord(
  container: MedusaContainer,
  customerId: string,
  existingMetadata: Record<string, unknown> | null | undefined,
  erasedAt: Date
): Promise<boolean> {
  const anonymizedEmail = buildAnonymizedCustomerEmail(customerId)
  const sanitizedMeta = stripHealthProfileMetadata(existingMetadata, erasedAt)
  const updatePayload = {
    email: anonymizedEmail,
    first_name: "Deleted",
    last_name: "Customer",
    phone: null,
    company_name: null,
    metadata: sanitizedMeta,
  }

  const customerModule = container.resolve<{
    updateCustomers?: (
      id: string,
      data: Record<string, unknown>
    ) => Promise<unknown>
  }>(Modules.CUSTOMER, { allowUnregistered: true })

  if (customerModule?.updateCustomers) {
    try {
      await updateCustomersWorkflow(container).run({
        input: {
          selector: { id: customerId },
          update: updatePayload,
        },
      })
      return true
    } catch {
      await customerModule.updateCustomers(customerId, updatePayload)
      return true
    }
  }

  return false
}

/**
 * Executes end-to-end health data deletion and account anonymisation while preserving Orders for accounting.
 */
async function executeDeleteCustomerHealthData(
  container: MedusaContainer,
  input: DeleteCustomerHealthDataInput
) {
  const customerId = input.customer_id
  if (!customerId) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Customer authentication is required to delete health data."
    )
  }

  const now = new Date()
  let customerSnapshot: CustomerGraphSnapshot | undefined

  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    if (query?.graph) {
      const { data } = await query.graph({
        entity: "customer",
        fields: [
          "id",
          "email",
          "first_name",
          "last_name",
          "phone",
          "company_name",
          "metadata",
          "account_holders.id",
          "account_holders.provider_id",
          "account_holders.external_id",
          "account_holders.data",
        ],
        filters: { id: customerId },
      })
      customerSnapshot = data[0] as CustomerGraphSnapshot | undefined
    }
  } catch {
    customerSnapshot = undefined
  }

  const anonymousIdsToClear = Array.from(
    new Set(
      [
        input.anonymous_id,
        typeof customerSnapshot?.metadata?.anonymous_id === "string"
          ? customerSnapshot.metadata.anonymous_id
          : null,
        typeof customerSnapshot?.metadata?.quiz_anonymous_id === "string"
          ? customerSnapshot.metadata.quiz_anonymous_id
          : null,
      ].filter((id): id is string => Boolean(id && id.trim()))
    )
  )

  // 1. Delete QuizResponse and Regimen rows belonging to this customer
  let deletedQuizResponseCount = 0
  let deletedRegimenCount = 0
  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE, {
    allowUnregistered: true,
  })

  if (quizService) {
    const customerResponses = await quizService.listQuizResponses(
      { customer_id: customerId },
      { take: 500 }
    )
    const responseIds = new Set(customerResponses.map((r) => r.id))

    if (anonymousIdsToClear.length > 0) {
      for (const anonId of anonymousIdsToClear) {
        const anonResponses = await quizService.listQuizResponses(
          { anonymous_id: anonId },
          { take: 100 }
        )
        for (const r of anonResponses) {
          if (!r.customer_id || r.customer_id === customerId) {
            responseIds.add(r.id)
          }
        }
      }
    }

    const regimenIds = new Set<string>()
    const customerRegimens = await quizService.listRegimen(
      { customer_id: customerId },
      { take: 500 }
    )
    for (const reg of customerRegimens) {
      regimenIds.add(reg.id)
    }

    for (const respId of responseIds) {
      const respRegimens = await quizService.listRegimen(
        { response_id: respId },
        { take: 50 }
      )
      for (const reg of respRegimens) {
        regimenIds.add(reg.id)
      }
    }

    if (regimenIds.size > 0) {
      await quizService.deleteRegimen(Array.from(regimenIds))
      deletedRegimenCount = regimenIds.size
    }
    if (responseIds.size > 0) {
      await quizService.deleteQuizResponses(Array.from(responseIds))
      deletedQuizResponseCount = responseIds.size
    }
  }

  // 2. Anonymise ConsentRecord entries (preserving legal consent proof without customer/IP PII)
  let anonymizedConsentCount = 0
  const privacyService = container.resolve<PrivacyModuleService>(
    PRIVACY_MODULE,
    { allowUnregistered: true }
  )

  if (privacyService) {
    const consentIds = new Set<string>()
    const byCustomer = await privacyService.listConsentRecords(
      { customer_id: customerId },
      { take: 500 }
    )
    for (const row of byCustomer) {
      consentIds.add(row.id)
    }
    for (const anonId of anonymousIdsToClear) {
      const byAnon = await privacyService.listConsentRecords(
        { anonymous_id: anonId },
        { take: 100 }
      )
      for (const row of byAnon) {
        if (!row.customer_id || row.customer_id === customerId) {
          consentIds.add(row.id)
        }
      }
    }

    for (const cId of consentIds) {
      const existing = byCustomer.find((r) => r.id === cId)
      const meta = (existing?.metadata ?? {}) as Record<string, unknown>
      await privacyService.updateConsentRecords({
        id: cId,
        customer_id: null,
        anonymous_id: null,
        withdrawn_at: existing?.withdrawn_at ?? now,
        ip_hash: null,
        user_agent: null,
        metadata: {
          ...meta,
          anonymized: true,
          anonymized_at: now.toISOString(),
        },
      })
      anonymizedConsentCount += 1
    }
  }

  // 3. Collect saved payment tokens from Subscriptions + AccountHolders, detach at Stripe & PayPal
  const stripeTokenCandidates: string[] = []
  const paypalTokenCandidates: string[] = []
  let clearedSubscriptionCount = 0

  const subscriptionService = container.resolve<SubscriptionModuleService>(
    SUBSCRIPTION_MODULE,
    { allowUnregistered: true }
  )

  if (subscriptionService) {
    const subs = await subscriptionService.listSubscriptions(
      { customer_id: customerId },
      { take: 500 }
    )
    for (const sub of subs) {
      if (sub.saved_payment_method_token) {
        if (String(sub.payment_provider).includes("stripe")) {
          stripeTokenCandidates.push(sub.saved_payment_method_token)
        } else if (String(sub.payment_provider).includes("paypal")) {
          paypalTokenCandidates.push(sub.saved_payment_method_token)
        }
      }

      const nextStatus =
        sub.status === "cancelled" ? "cancelled" : ("cancelled" as const)
      await subscriptionService.updateSubscriptions({
        id: sub.id,
        status: nextStatus,
        saved_payment_method_token: null,
        account_holder_id: null,
        shipping_address: null,
        cancel_reason:
          sub.cancel_reason ?? "Customer requested health data deletion",
      })
      clearedSubscriptionCount += 1
    }
  }

  const accountHolders = (customerSnapshot?.account_holders ?? []).filter(
    (h): h is NonNullable<typeof h> => Boolean(h)
  )

  const stripeResult: ExternalErasureStatus =
    await detachCustomerStripePaymentMethods(container, {
      customer_id: customerId,
      account_holders: accountHolders,
      direct_payment_method_ids: stripeTokenCandidates,
    })

  const paypalResult: ExternalErasureStatus =
    await detachCustomerPayPalPaymentMethods(container, {
      customer_id: customerId,
      account_holders: accountHolders,
      direct_vault_ids: paypalTokenCandidates,
    })

  // 4. Delete person record in PostHog
  const posthogResult: ExternalErasureStatus = await deleteCustomerFromPostHog(
    container,
    {
      customer_id: customerId,
      distinct_ids: [
        ...anonymousIdsToClear,
        customerSnapshot?.email ?? "",
      ].filter(Boolean),
    }
  )

  // 5. Anonymise Customer profile (Orders in core Order module stay preserved for accounting)
  const customerAnonymised = await anonymiseCustomerRecord(
    container,
    customerId,
    customerSnapshot?.metadata,
    now
  )

  // 6. Write immutable append-only AuditLog entry (without leaking health answers or PII)
  await recordPrivacyAuditLog(container, {
    actor_type: "customer",
    actor_id: customerId,
    action: "privacy.health_data_deleted",
    entity_type: "customer",
    entity_id: customerId,
    after_state: {
      customer_anonymised: customerAnonymised,
      deleted_quiz_responses: deletedQuizResponseCount,
      deleted_regimens: deletedRegimenCount,
      anonymized_consent_records: anonymizedConsentCount,
      cleared_subscriptions: clearedSubscriptionCount,
      orders_retained_for_accounting: true,
    },
    metadata: {
      stripe_detached_count: stripeResult.detached_count,
      stripe_skipped: Boolean(stripeResult.skipped_reason),
      paypal_detached_count: paypalResult.detached_count,
      paypal_skipped: Boolean(paypalResult.skipped_reason),
      posthog_deleted_count: posthogResult.detached_count,
      posthog_skipped: Boolean(posthogResult.skipped_reason),
    },
    occurred_at: now,
  })

  return {
    customer_id: customerId,
    anonymised: customerAnonymised,
    deleted_quiz_responses: deletedQuizResponseCount,
    deleted_regimens: deletedRegimenCount,
    anonymized_consent_records: anonymizedConsentCount,
    cleared_subscriptions: clearedSubscriptionCount,
    orders_retained_for_accounting: true,
    external_erasures: {
      stripe: stripeResult,
      paypal: paypalResult,
      posthog: posthogResult,
    },
    completed_at: now.toISOString(),
  }
}

/**
 * Exports all customer personal, health, consent, regimen, subscription, order accounting,
 * and governance audit data as structured JSON for the authenticated customer.
 */
async function executeExportCustomerData(
  container: MedusaContainer,
  input: ExportCustomerDataInput
) {
  const customerId = input.customer_id
  if (!customerId) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Customer authentication is required to export data."
    )
  }

  let customerProfile: Record<string, unknown> | null = null
  let ordersSummary: Array<Record<string, unknown>> = []

  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    if (query?.graph) {
      const { data: custData } = await query.graph({
        entity: "customer",
        fields: [
          "id",
          "email",
          "first_name",
          "last_name",
          "phone",
          "company_name",
          "created_at",
          "addresses.*",
        ],
        filters: { id: customerId },
      })
      customerProfile =
        (custData[0] as Record<string, unknown> | undefined) ?? null

      const { data: orderData } = await query.graph({
        entity: "order",
        fields: [
          "id",
          "display_id",
          "status",
          "currency_code",
          "total",
          "created_at",
          "items.id",
          "items.title",
          "items.quantity",
          "items.unit_price",
        ],
        filters: { customer_id: customerId },
      })
      ordersSummary = (orderData as Array<Record<string, unknown>>) ?? []
    }
  } catch {
    // Allow unit test harnesses without core order/customer graph
  }

  const privacyService = container.resolve<PrivacyModuleService>(
    PRIVACY_MODULE,
    { allowUnregistered: true }
  )
  const consentRecords = privacyService
    ? await privacyService.listConsentRecords(
        { customer_id: customerId },
        { take: 500, order: { given_at: "DESC" } }
      )
    : []

  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE, {
    allowUnregistered: true,
  })
  const rawResponses = quizService
    ? await quizService.listQuizResponses(
        { customer_id: customerId },
        { take: 500 }
      )
    : []

  const exportedResponses = rawResponses.map((resp) => ({
    id: resp.id,
    quiz_id: resp.quiz_id,
    quiz_version: resp.quiz_version,
    consent_id: resp.consent_id,
    status: resp.status,
    current_step: resp.current_step,
    completed_at: resp.completed_at,
    linked_at: resp.linked_at,
    answers: decryptQuizAnswers(resp.encrypted_answers),
  }))

  const regimens = quizService
    ? await quizService.listRegimen({ customer_id: customerId }, { take: 500 })
    : []

  const subscriptionService = container.resolve<SubscriptionModuleService>(
    SUBSCRIPTION_MODULE,
    { allowUnregistered: true }
  )
  const rawSubs = subscriptionService
    ? await subscriptionService.listSubscriptions(
        { customer_id: customerId },
        { relations: ["items", "events"], take: 500 }
      )
    : []

  const exportedSubscriptions = rawSubs.map((sub) => ({
    id: sub.id,
    status: sub.status,
    cadence_days: sub.cadence_days,
    next_renewal_at: sub.next_renewal_at,
    currency_code: sub.currency_code,
    payment_provider: sub.payment_provider,
    has_saved_payment_method: Boolean(sub.saved_payment_method_token),
    prepaid_until: sub.prepaid_until,
    pause_until: sub.pause_until,
    cancel_reason: sub.cancel_reason,
    shipping_address: sub.shipping_address,
    items: sub.items ?? [],
    events: sub.events ?? [],
  }))

  const auditResult = privacyService
    ? await queryPrivacyAuditLogs(container, {
        actor_id: customerId,
        limit: 500,
      })
    : { audit_logs: [], count: 0 }

  await recordPrivacyAuditLog(container, {
    actor_type: "customer",
    actor_id: customerId,
    action: "privacy.data_exported",
    entity_type: "customer",
    entity_id: customerId,
    after_state: {
      quiz_response_count: exportedResponses.length,
      regimen_count: regimens.length,
      consent_record_count: consentRecords.length,
      subscription_count: exportedSubscriptions.length,
      order_count: ordersSummary.length,
    },
  })

  return {
    schema_version: "2026-12-01",
    exported_at: new Date().toISOString(),
    customer: customerProfile ?? { id: customerId },
    consent_records: consentRecords,
    quiz_responses: exportedResponses,
    regimens,
    subscriptions: exportedSubscriptions,
    orders: ordersSummary,
    audit_logs: auditResult.audit_logs,
  }
}

const deleteCustomerHealthDataStep = createStep(
  "delete-customer-health-data",
  async (input: DeleteCustomerHealthDataInput, { container }) => {
    const result = await executeDeleteCustomerHealthData(container, input)
    return new StepResponse(result)
  }
)

/**
 * Deletes sensitive customer health/quiz data, anonymises the customer & consent records,
 * detaches Stripe & PayPal saved payment methods, removes the PostHog person,
 * retains accounting orders, and writes an immutable AuditLog entry.
 */
export const deleteCustomerHealthDataWorkflow = createWorkflow(
  "delete-customer-health-data",
  function (input: DeleteCustomerHealthDataInput) {
    const result = deleteCustomerHealthDataStep(input)
    return new WorkflowResponse(result)
  }
)

const exportCustomerDataStep = createStep(
  "export-customer-data",
  async (input: ExportCustomerDataInput, { container }) => {
    const result = await executeExportCustomerData(container, input)
    return new StepResponse(result)
  }
)

/**
 * Compiles a customer's complete personal, health quiz, regimen, consent, subscription,
 * order accounting, and audit trail export as downloadable JSON.
 */
export const exportCustomerDataWorkflow = createWorkflow(
  "export-customer-data",
  function (input: ExportCustomerDataInput) {
    const result = exportCustomerDataStep(input)
    return new WorkflowResponse(result)
  }
)

const supportAccessQuizAnswersStep = createStep(
  "support-access-quiz-answers",
  async (input: SupportAccessQuizAnswersInput, { container }) => {
    const reason = (input.reason ?? "").trim()
    if (!reason) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A clinical or support reason is required to access decrypted quiz answers."
      )
    }

    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const response = await quizService.retrieveQuizResponse(input.response_id)
    const decrypted = decryptQuizAnswers(response.encrypted_answers)
    const accessedAt = new Date()

    const regimens =
      typeof quizService.listRegimen === "function"
        ? await quizService.listRegimen(
            { response_id: response.id },
            { take: 1 }
          )
        : []
    const reg = regimens[0] as
      | {
          id: string
          headline_summary: string
          items?: unknown
          daily_schedule?: unknown
          removed_for_safety?: unknown
          safety_notices?: unknown
        }
      | undefined

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id,
      action: "support.quiz_answers_accessed",
      entity_type: "quiz_response",
      entity_id: response.id,
      after_state: {
        customer_id: response.customer_id ?? null,
        reason,
        accessed_at: accessedAt.toISOString(),
      },
    })

    return new StepResponse({
      response_id: response.id,
      customer_id: response.customer_id ?? null,
      quiz_version: response.quiz_version,
      status: response.status,
      accessed_at: accessedAt.toISOString(),
      reason,
      answers: decrypted,
      regimen: reg
        ? {
            id: reg.id,
            headline_summary: reg.headline_summary,
            items: Array.isArray(reg.items) ? reg.items : [],
            daily_schedule: reg.daily_schedule ?? {},
            removed_for_safety: Array.isArray(reg.removed_for_safety)
              ? reg.removed_for_safety
              : [],
            safety_notices: Array.isArray(reg.safety_notices)
              ? reg.safety_notices
              : [],
          }
        : null,
    })
  }
)

/**
 * Audited admin/support read access to a customer's decrypted quiz answers, always writing
 * an immutable AuditLog entry (without storing answer values in logs) before returning data.
 */
export const supportAccessQuizAnswersWorkflow = createWorkflow(
  "support-access-quiz-answers",
  function (input: SupportAccessQuizAnswersInput) {
    const result = supportAccessQuizAnswersStep(input)
    return new WorkflowResponse(result)
  }
)

const exportAuditLogsStep = createStep(
  "export-audit-logs",
  async (input: ExportAuditLogsInput, { container }) => {
    const queried = await queryPrivacyAuditLogs(container, input)
    const exported = formatAuditLogsExport(
      queried.audit_logs,
      input.format ?? "json"
    )
    return new StepResponse({
      ...queried,
      export: exported,
    })
  }
)

/**
 * Queries and exports append-only AuditLog entries in JSON or CSV format.
 */
export const exportAuditLogsWorkflow = createWorkflow(
  "export-audit-logs",
  function (input: ExportAuditLogsInput) {
    const result = exportAuditLogsStep(input)
    return new WorkflowResponse(result)
  }
)

export interface AssignAdminUserRoleInput {
  user_id: string
  role: HaldenAdminRole
  actor_id?: string | null
}

const assignAdminUserRoleStep = createStep(
  "assign-admin-user-role",
  async (input: AssignAdminUserRoleInput, { container }) => {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY
    )
    const { data } = await query.graph({
      entity: "user",
      fields: ["id", "email", "metadata"],
      filters: { id: input.user_id },
    })
    const user = data[0] as
      | { id: string; email: string; metadata?: Record<string, unknown> | null }
      | undefined

    if (!user) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `User '${input.user_id}' was not found.`
      )
    }

    if (
      input.actor_id &&
      input.actor_id === input.user_id &&
      input.role !== "super_admin"
    ) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "You cannot demote your own account from super_admin. Assign support_agent or science_editor to another admin user instead."
      )
    }

    const prevMetadata = { ...(user.metadata ?? {}) }
    const prevRole = normalizeHaldenAdminRole(prevMetadata.role)
    const userService = container.resolve<{
      updateUsers: (
        updates: Array<{ id: string; metadata: Record<string, unknown> }>
      ) => Promise<unknown>
    }>(Modules.USER)

    await userService.updateUsers([
      {
        id: input.user_id,
        metadata: {
          ...prevMetadata,
          role: input.role,
        },
      },
    ])

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.actor_id ?? null,
      action: "admin.rbac.role_assigned",
      entity_type: "user",
      entity_id: input.user_id,
      before_state: { role: prevRole },
      after_state: { role: input.role },
    })

    return new StepResponse(
      {
        id: input.user_id,
        email: user.email,
        role: input.role,
      },
      {
        user_id: input.user_id,
        prev_metadata: prevMetadata,
      }
    )
  },
  async (compensation, { container }) => {
    if (!compensation) {
      return
    }
    const userService = container.resolve<{
      updateUsers: (
        updates: Array<{ id: string; metadata: Record<string, unknown> }>
      ) => Promise<unknown>
    }>(Modules.USER)
    await userService.updateUsers([
      {
        id: compensation.user_id,
        metadata: compensation.prev_metadata,
      },
    ])
  }
)

/**
 * Assigns a Halden admin role on a user's metadata inside a compensating workflow step
 * and logs the role change in the immutable AuditLog.
 */
export const assignAdminUserRoleWorkflow = createWorkflow(
  "assign-admin-user-role",
  function (input: AssignAdminUserRoleInput) {
    const result = assignAdminUserRoleStep(input)
    return new WorkflowResponse(result)
  }
)
