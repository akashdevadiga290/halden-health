import { MedusaService } from "@medusajs/framework/utils"
import Option from "./models/option"
import Question from "./models/question"
import Quiz from "./models/quiz"
import QuizResponse from "./models/quiz-response"
import RecommendationRule from "./models/recommendation-rule"
import Regimen from "./models/regimen"

const QuizBaseService = MedusaService({
  Quiz,
  Question,
  Option,
  RecommendationRule,
  QuizResponse,
  Regimen,
})

type QuizBaseInstance = InstanceType<typeof QuizBaseService>

/**
 * Quiz module service managing versioned questionnaires, branching questions,
 * weighted recommendation rules, field-encrypted responses, and personalized regimens.
 */
class QuizModuleService extends QuizBaseService {
  // Medusa runtime pluralize("Quiz") -> "Quizzes" while TypeScript infers "Quizes"
  declare listQuizzes: QuizBaseInstance["listQuizes"]
  declare listAndCountQuizzes: QuizBaseInstance["listAndCountQuizes"]
  declare createQuizzes: QuizBaseInstance["createQuizes"]
  declare updateQuizzes: QuizBaseInstance["updateQuizes"]
  declare deleteQuizzes: QuizBaseInstance["deleteQuizes"]

  // Medusa runtime pluralize("Regimen") -> "Regimen" while TypeScript infers "Regimens"
  declare listRegimen: QuizBaseInstance["listRegimens"]
  declare listAndCountRegimen: QuizBaseInstance["listAndCountRegimens"]
  declare createRegimen: QuizBaseInstance["createRegimens"]
  declare updateRegimen: QuizBaseInstance["updateRegimens"]
  declare deleteRegimen: QuizBaseInstance["deleteRegimens"]
}

export default QuizModuleService
