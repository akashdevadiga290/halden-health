import { Module } from "@medusajs/framework/utils"
import QuizModuleService from "./service"

export const QUIZ_MODULE = "quiz"

export * from "./encryption"
export * from "./notifications"

export default Module(QUIZ_MODULE, {
  service: QuizModuleService,
})
