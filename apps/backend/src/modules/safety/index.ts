import { Module } from "@medusajs/framework/utils"
import SafetyModuleService from "./service"

export const SAFETY_MODULE = "safety"

/**
 * Medusa Safety module definition governing interaction rules across Quiz, Cart, and Checker.
 */
export default Module(SAFETY_MODULE, {
  service: SafetyModuleService,
})

export * from "./engine"
