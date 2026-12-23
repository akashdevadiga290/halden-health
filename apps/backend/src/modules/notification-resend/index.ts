import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import NotificationResendProviderService from "./service"

export * from "./service"
export * from "./smtp-mailpit"
export * from "./templates"

export default ModuleProvider(Modules.NOTIFICATION, {
  services: [NotificationResendProviderService],
})
