import { Module } from "@medusajs/framework/utils"
import PrivacyModuleService from "./service"

export const PRIVACY_MODULE = "privacy"

/**
 * Medusa Privacy module definition governing audit logs, consent records, and data rights.
 */
export default Module(PRIVACY_MODULE, {
  service: PrivacyModuleService,
})

export * from "./audit"
export * from "./consent"
export * from "./erasure"
export * from "./login-audit"
export * from "./rbac"
