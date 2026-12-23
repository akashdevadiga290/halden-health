import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  AuthEvents,
  AuthWorkflowEvents,
  ContainerRegistrationKeys,
} from "@medusajs/framework/utils"
import { PRIVACY_MODULE, recordPrivacyAuditLog } from "../modules/privacy"

/**
 * Records credential updates, password resets, and MFA state changes into the
 * immutable Privacy AuditLog without storing plaintext secrets.
 */
export default async function handlePrivacyAuthAudit({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  if (!container.hasRegistration(PRIVACY_MODULE)) {
    return
  }

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const rawActorId =
    typeof event.data?.entity_id === "string"
      ? event.data.entity_id
      : typeof event.data?.id === "string"
      ? event.data.id
      : null
  const actorType =
    event.data?.actor_type === "user" || event.data?.actor_type === "admin"
      ? "admin"
      : "customer"

  try {
    await recordPrivacyAuditLog(container, {
      actor_type: actorType,
      actor_id: rawActorId,
      action: event.name,
      entity_type: "auth_identity",
      entity_id: rawActorId ?? "unknown",
      after_state: {
        provider:
          typeof event.data?.provider === "string"
            ? event.data.provider
            : null,
        actor_type: actorType,
      },
    })
  } catch (err) {
    logger.warn(
      `Failed writing auth AuditLog for ${event.name}: ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }
}

export const config: SubscriberConfig = {
  event: [
    AuthEvents.CREDENTIALS_UPDATED,
    AuthEvents.MFA_ENABLED,
    AuthEvents.MFA_DISABLED,
    AuthWorkflowEvents.PASSWORD_RESET,
  ],
}
