import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  ContainerRegistrationKeys,
  CustomerWorkflowEvents,
} from "@medusajs/framework/utils"
import { QUIZ_MODULE } from "../modules/quiz"
import { linkQuizResponsesToCustomerWorkflow } from "../workflows/quiz"

/**
 * Links any anonymous QuizResponse, Regimen, and ConsentRecord rows tied to a customer's
 * signup anonymous_id (stored on customer metadata or event payload) when an account is created.
 */
export default async function handleQuizCustomerCreated({
  event,
  container,
}: SubscriberArgs<{ id?: string; anonymous_id?: string }>) {
  if (!container.hasRegistration(QUIZ_MODULE)) {
    return
  }

  const customerId = event.data?.id
  if (!customerId) {
    return
  }

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  let anonymousId =
    typeof event.data?.anonymous_id === "string"
      ? event.data.anonymous_id.trim()
      : ""

  if (!anonymousId) {
    try {
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data } = await query.graph({
        entity: "customer",
        fields: ["id", "metadata"],
        filters: { id: customerId },
      })
      const customer = data[0] as
        | { id: string; metadata?: Record<string, unknown> | null }
        | undefined
      const metaAnon =
        customer?.metadata?.anonymous_id ?? customer?.metadata?.quiz_anonymous_id
      if (typeof metaAnon === "string") {
        anonymousId = metaAnon.trim()
      }
    } catch {
      return
    }
  }

  if (!anonymousId) {
    return
  }

  const { result } = await linkQuizResponsesToCustomerWorkflow(container).run({
    input: {
      customer_id: customerId,
      anonymous_id: anonymousId,
    },
  })

  if (result.linked_response_ids.length > 0) {
    logger.info(
      `Linked ${result.linked_response_ids.length} anonymous quiz response(s) to customer ${customerId}.`
    )
  }
}

export const config: SubscriberConfig = {
  event: CustomerWorkflowEvents.CREATED,
}
