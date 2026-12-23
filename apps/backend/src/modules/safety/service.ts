import { MedusaService } from "@medusajs/framework/utils"
import InteractionRule from "./models/interaction-rule"

/**
 * Medusa service providing CRUD and lookup operations for Safety InteractionRule records.
 */
class SafetyModuleService extends MedusaService({
  InteractionRule,
}) {}

export default SafetyModuleService
