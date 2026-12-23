import { MedusaService } from "@medusajs/framework/utils"
import IntegrationLog from "./models/integration-log"
import PaymentWebhookEvent from "./models/payment-webhook-event"

/**
 * Medusa service managing persistent integration sync logs and deduplicated
 * payment webhook event inbox rows.
 */
class IntegrationModuleService extends MedusaService({
  IntegrationLog,
  PaymentWebhookEvent,
}) {}

export default IntegrationModuleService
