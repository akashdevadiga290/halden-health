import { MedusaService } from "@medusajs/framework/utils"
import Certificate from "./models/certificate"
import EvidenceGrade from "./models/evidence-grade"
import FormulaLine from "./models/formula-line"
import Goal from "./models/goal"
import Ingredient from "./models/ingredient"
import Study from "./models/study"

export type DoseComparison = {
  study_dose_pct: number | null
  is_under_dosed: boolean
}

/**
 * Computes study-dose percentage and flags under-dosed lines (< 50% of clinical study dose).
 */
export function computeDoseComparison(
  amountPerServing: number,
  studyDose: number | null | undefined
): DoseComparison {
  if (!studyDose || studyDose <= 0) {
    return {
      study_dose_pct: null,
      is_under_dosed: false,
    }
  }

  const pct = Math.round((amountPerServing / studyDose) * 100)
  return {
    study_dose_pct: pct,
    is_under_dosed: pct < 50,
  }
}

/**
 * Medusa service providing CRUD operations across all Halden Health Science entities.
 */
class ScienceModuleService extends MedusaService({
  Goal,
  Ingredient,
  FormulaLine,
  EvidenceGrade,
  Study,
  Certificate,
}) {}

export default ScienceModuleService
