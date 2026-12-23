import { Module } from "@medusajs/framework/utils"
import ScienceModuleService from "./service"

export const SCIENCE_MODULE = "science"

export default Module(SCIENCE_MODULE, {
  service: ScienceModuleService,
})
