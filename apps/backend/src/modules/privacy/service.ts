import { MedusaError, MedusaService } from "@medusajs/framework/utils"
import AuditLog from "./models/audit-log"
import ConsentRecord from "./models/consent-record"

const PrivacyBaseService = MedusaService({
  AuditLog,
  ConsentRecord,
})

/**
 * Throws a uniform non-allowed error when any caller attempts to mutate or delete AuditLog.
 */
function throwAuditLogAppendOnlyError(): never {
  throw new MedusaError(
    MedusaError.Types.NOT_ALLOWED,
    "Privacy AuditLog is append-only and cannot be modified or deleted."
  )
}

/**
 * Medusa service managing persistent Privacy AuditLog (append-only) and ConsentRecord entities.
 */
class PrivacyModuleService extends PrivacyBaseService {
  // Typed as instance properties matching MedusaService's generated signature
  override updateAuditLogs = (): never => throwAuditLogAppendOnlyError()
  override deleteAuditLogs = (): never => throwAuditLogAppendOnlyError()
  override softDeleteAuditLogs = (): never => throwAuditLogAppendOnlyError()
  override restoreAuditLogs = (): never => throwAuditLogAppendOnlyError()
}

export default PrivacyModuleService
