import {
  authenticate,
  configureStoreSearch,
  defineMiddlewares,
  validateAndTransformBody,
  validateAndTransformQuery,
} from "@medusajs/framework/http"
import {
  auditAuthLoginMiddleware,
  PRIVACY_GOVERNANCE_ROLES,
  QUIZ_CONFIG_ROLES,
  QUIZ_RESPONSE_VIEWER_ROLES,
  requireAdminRoles,
  SCIENCE_EDITOR_ROLES,
  SUPPORT_SUBSCRIPTION_ROLES,
} from "../modules/privacy"
import { AssignUserRoleSchema } from "./admin/rbac/users/[id]/role/route"
import {
  AdminListSafetyRulesQuerySchema,
  AdminUpsertSafetyRuleSchema,
} from "./admin/safety/validators"
import {
  AdminCreditSubscriptionSchema,
  AdminPauseSubscriptionSchema,
} from "./admin/subscriptions/validators"
import { UpdateCartPricingOptionsSchema } from "./store/carts/[id]/pricing/validators"
import { StoreAddRegimenToCartSchema } from "./store/carts/[id]/regimen/validators"
import { StoreCatalogSearchQuerySchema } from "./store/catalog/search/validators"
import {
  StoreChangeCustomerPasswordSchema,
  StoreConfirmEmailChangeOtpSchema,
  StoreCustomerAuditLogsQuerySchema,
  StoreCustomerDataExportQuerySchema,
  StoreDeleteHealthDataQuerySchema,
  StoreRequestEmailChangeOtpSchema,
} from "./store/customers/me/validators"
import {
  AdminAuditLogsExportQuerySchema,
  AdminAuditLogsQuerySchema,
} from "./admin/privacy/validators"
import { AdminSupportQuizAccessQuerySchema } from "./admin/quiz/validators"
import { StoreSafetyCheckSchema } from "./store/safety/check/validators"
import {
  StoreEditQuizRegimenSchema,
  StoreGetCurrentQuizQuerySchema,
  StoreGetQuizRegimenQuerySchema,
  StoreLinkQuizResponsesSchema,
  StoreQuizEmailPlanSchema,
  StoreQuizSaveLinkSchema,
  StoreResumeQuizQuerySchema,
  StoreSaveRegimenSchema,
  StoreSubmitQuizResponseSchema,
} from "./store/quiz/validators"
import {
  StoreConfirmSignupOtpSchema,
  StoreRequestMagicLinkSchema,
  StoreRequestSignupOtpSchema,
  StoreVerifyMagicLinkSchema,
} from "./store/auth/validators"
import {
  AdminIntegrationsListQuerySchema,
  SyncSanityProductsSchema,
  TogglePaymentProviderSchema,
} from "./admin/integrations/validators"
import {
  StoreAutocompleteAddressesSchema,
  StoreValidateAddressSchema,
} from "./store/addresses/validators"
import {
  AdminCreateQuizVersionSchema,
  AdminListRulesQuerySchema,
  AdminUpdateQuizSchema,
  AdminUpsertQuestionSchema,
  AdminUpsertRecommendationRuleSchema,
} from "./admin/quiz/validators"
import {
  StoreGoalSlugQuerySchema,
  StoreGoalsListQuerySchema,
  StoreProductFormulaQuerySchema,
  StoreQualityBatchQuerySchema,
  StoreScienceIngredientSlugQuerySchema,
  StoreScienceIngredientsQuerySchema,
} from "./store/science/validators"
import {
  AdminRenewSubscriptionSchema,
  CancelSubscriptionSchema,
  ChangeSubscriptionCadenceSchema,
  PauseSubscriptionSchema,
  ReactivateSubscriptionSchema,
  ResumeSubscriptionSchema,
  SwapSubscriptionItemSchema,
  SwitchSubscriptionPrepaidSchema,
  UpdateSubscriptionItemsSchema,
  UpdateSubscriptionPaymentMethodSchema,
} from "./store/subscriptions/validators"
import {
  AdminBulkReviewActionSchema,
  AdminListReviewsQuerySchema,
  AdminUpdateReviewSchema,
} from "./admin/reviews/validators"
import {
  StoreCreateReviewSchema,
  StoreListProductReviewsQuerySchema,
  StoreVerifyReviewSchema,
} from "./store/reviews/validators"
import {
  CreateCertificateSchema,
  CreateEvidenceGradeSchema,
  CreateFormulaLineSchema,
  CreateGoalSchema,
  CreateIngredientSchema,
  CreateStudySchema,
  SetProductGoalsSchema,
  UpdateCertificateSchema,
  UpdateEvidenceGradeSchema,
  UpdateFormulaLineSchema,
  UpdateGoalSchema,
  UpdateIngredientSchema,
  UpdateStudySchema,
} from "./admin/science/validators"

// The product index declares filterable `status` and `sales_channel_ids`, so
// the route narrows it to published products in the key's sales channels.
export default defineMiddlewares({
  routes: [
    {
      method: ["POST"],
      matcher: "/store/search",
      middlewares: [
        configureStoreSearch({
          allowed_indexes: {
            product: true,
          },
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/goals",
      middlewares: [validateAndTransformBody(CreateGoalSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/goals/:id",
      middlewares: [validateAndTransformBody(UpdateGoalSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/ingredients",
      middlewares: [validateAndTransformBody(CreateIngredientSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/ingredients/:id",
      middlewares: [validateAndTransformBody(UpdateIngredientSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/formula-lines",
      middlewares: [validateAndTransformBody(CreateFormulaLineSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/formula-lines/:id",
      middlewares: [validateAndTransformBody(UpdateFormulaLineSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/evidence-grades",
      middlewares: [validateAndTransformBody(CreateEvidenceGradeSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/evidence-grades/:id",
      middlewares: [validateAndTransformBody(UpdateEvidenceGradeSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/studies",
      middlewares: [validateAndTransformBody(CreateStudySchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/studies/:id",
      middlewares: [validateAndTransformBody(UpdateStudySchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/certificates",
      middlewares: [validateAndTransformBody(CreateCertificateSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/certificates/:id",
      middlewares: [validateAndTransformBody(UpdateCertificateSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/science/products/:id",
      middlewares: [validateAndTransformBody(SetProductGoalsSchema)],
    },
    {
      methods: ["POST", "DELETE"],
      matcher: "/admin/science/{*splat}",
      middlewares: [requireAdminRoles(SCIENCE_EDITOR_ROLES)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/safety/rules",
      middlewares: [
        requireAdminRoles(SCIENCE_EDITOR_ROLES),
        validateAndTransformQuery(AdminListSafetyRulesQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/safety/rules",
      middlewares: [
        requireAdminRoles(SCIENCE_EDITOR_ROLES),
        validateAndTransformBody(AdminUpsertSafetyRuleSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/safety/rules/:id",
      middlewares: [
        requireAdminRoles(SCIENCE_EDITOR_ROLES),
        validateAndTransformBody(AdminUpsertSafetyRuleSchema),
      ],
    },
    {
      methods: ["DELETE"],
      matcher: "/admin/safety/rules/:id",
      middlewares: [requireAdminRoles(SCIENCE_EDITOR_ROLES)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/subscriptions",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/subscriptions/:id",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/subscriptions/:id/skip",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/subscriptions/:id/pause",
      middlewares: [
        requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES),
        validateAndTransformBody(AdminPauseSubscriptionSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/subscriptions/:id/credit",
      middlewares: [
        requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES),
        validateAndTransformBody(AdminCreditSubscriptionSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/quiz",
      middlewares: [requireAdminRoles(QUIZ_CONFIG_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminCreateQuizVersionSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz/:id",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminUpdateQuizSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/quiz/questions",
      middlewares: [requireAdminRoles(QUIZ_CONFIG_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz/questions",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminUpsertQuestionSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz/questions/:id",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminUpsertQuestionSchema),
      ],
    },
    {
      methods: ["DELETE"],
      matcher: "/admin/quiz/questions/:id",
      middlewares: [requireAdminRoles(QUIZ_CONFIG_ROLES)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/quiz/rules",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformQuery(AdminListRulesQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz/rules",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminUpsertRecommendationRuleSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/quiz/rules/:id",
      middlewares: [
        requireAdminRoles(QUIZ_CONFIG_ROLES),
        validateAndTransformBody(AdminUpsertRecommendationRuleSchema),
      ],
    },
    {
      methods: ["DELETE"],
      matcher: "/admin/quiz/rules/:id",
      middlewares: [requireAdminRoles(QUIZ_CONFIG_ROLES)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/quiz/responses",
      middlewares: [
        requireAdminRoles(
          QUIZ_RESPONSE_VIEWER_ROLES,
          "Quiz response viewer is restricted to the support_agent role."
        ),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/rbac/users",
      middlewares: [requireAdminRoles(PRIVACY_GOVERNANCE_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/rbac/users/:id/role",
      middlewares: [
        requireAdminRoles(PRIVACY_GOVERNANCE_ROLES),
        validateAndTransformBody(AssignUserRoleSchema),
      ],
    },
    {
      methods: ["GET", "POST"],
      matcher: "/store/subscriptions",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      methods: ["GET", "POST"],
      matcher: "/store/subscriptions/{*splat}",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/pause",
      middlewares: [validateAndTransformBody(PauseSubscriptionSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/resume",
      middlewares: [validateAndTransformBody(ResumeSubscriptionSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/payment-method",
      middlewares: [
        validateAndTransformBody(UpdateSubscriptionPaymentMethodSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/cancel",
      middlewares: [validateAndTransformBody(CancelSubscriptionSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/swap",
      middlewares: [validateAndTransformBody(SwapSubscriptionItemSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/items",
      middlewares: [validateAndTransformBody(UpdateSubscriptionItemsSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/cadence",
      middlewares: [validateAndTransformBody(ChangeSubscriptionCadenceSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/prepaid",
      middlewares: [validateAndTransformBody(SwitchSubscriptionPrepaidSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/subscriptions/:id/reactivate",
      middlewares: [validateAndTransformBody(ReactivateSubscriptionSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/subscriptions/:id/renew",
      middlewares: [validateAndTransformBody(AdminRenewSubscriptionSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/carts/:id/pricing",
      middlewares: [validateAndTransformBody(UpdateCartPricingOptionsSchema)],
    },
    {
      methods: ["GET"],
      matcher: "/store/science/ingredients",
      middlewares: [
        validateAndTransformQuery(StoreScienceIngredientsQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/science/ingredients/:slug",
      middlewares: [
        validateAndTransformQuery(StoreScienceIngredientSlugQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/products/:id/formula",
      middlewares: [
        validateAndTransformQuery(StoreProductFormulaQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/goals",
      middlewares: [
        validateAndTransformQuery(StoreGoalsListQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/goals/:slug",
      middlewares: [
        validateAndTransformQuery(StoreGoalSlugQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/quality/:batch",
      middlewares: [
        validateAndTransformQuery(StoreQualityBatchQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/catalog/search",
      middlewares: [
        validateAndTransformQuery(StoreCatalogSearchQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/integrations",
      middlewares: [
        validateAndTransformQuery(AdminIntegrationsListQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/safety/check",
      middlewares: [validateAndTransformBody(StoreSafetyCheckSchema)],
    },
    {
      methods: ["GET"],
      matcher: "/store/quiz/current",
      middlewares: [
        validateAndTransformQuery(StoreGetCurrentQuizQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/quiz/responses",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreSubmitQuizResponseSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/quiz/responses/:id/regimen",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformQuery(StoreGetQuizRegimenQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["PATCH"],
      matcher: "/store/quiz/responses/:id/regimen",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreEditQuizRegimenSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/quiz/regimens",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      methods: ["GET"],
      matcher: "/store/quiz/regimens/:id",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformQuery(StoreGetQuizRegimenQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["PATCH"],
      matcher: "/store/quiz/regimens/:id",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreEditQuizRegimenSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/quiz/regimens/:id/save",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformBody(StoreSaveRegimenSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/carts/:id/regimen",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreAddRegimenToCartSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/quiz/responses/:id/save-link",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreQuizSaveLinkSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/quiz/responses/:id/email-plan",
      middlewares: [
        authenticate("customer", ["session", "bearer"], {
          allowUnauthenticated: true,
        }),
        validateAndTransformBody(StoreQuizEmailPlanSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/auth/magic-link",
      middlewares: [validateAndTransformBody(StoreRequestMagicLinkSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/auth/magic-link/verify",
      middlewares: [validateAndTransformBody(StoreVerifyMagicLinkSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/auth/verify-email/request",
      middlewares: [validateAndTransformBody(StoreRequestSignupOtpSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/auth/verify-email/confirm",
      middlewares: [validateAndTransformBody(StoreConfirmSignupOtpSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/quiz/responses/link",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformBody(StoreLinkQuizResponsesSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/quiz/resume",
      middlewares: [
        validateAndTransformQuery(StoreResumeQuizQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/payment/stripe",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/payment/paypal",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/payment/razorpay",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/fulfillment/shippo",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/email/resend",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/hooks/cms/sanity",
      bodyParser: { preserveRawBody: true },
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/store/addresses/autocomplete",
      middlewares: [validateAndTransformBody(StoreAutocompleteAddressesSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/addresses/validate",
      middlewares: [validateAndTransformBody(StoreValidateAddressSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/integrations/sanity/sync",
      middlewares: [validateAndTransformBody(SyncSanityProductsSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/integrations/payment-providers",
      middlewares: [validateAndTransformBody(TogglePaymentProviderSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/auth/{*splat}",
      middlewares: [auditAuthLoginMiddleware],
    },
    {
      methods: ["DELETE"],
      matcher: "/store/customers/me/health-data",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformQuery(StoreDeleteHealthDataQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/customers/me/data-export",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformQuery(StoreCustomerDataExportQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/customers/me/audit-logs",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformQuery(StoreCustomerAuditLogsQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/customers/me/password",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformBody(StoreChangeCustomerPasswordSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/customers/me/email-change/request",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformBody(StoreRequestEmailChangeOtpSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/customers/me/email-change/confirm",
      middlewares: [
        authenticate("customer", ["session", "bearer"]),
        validateAndTransformBody(StoreConfirmEmailChangeOtpSchema),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/privacy/audit-logs",
      middlewares: [
        requireAdminRoles(PRIVACY_GOVERNANCE_ROLES),
        validateAndTransformQuery(AdminAuditLogsQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/privacy/audit-logs/export",
      middlewares: [
        requireAdminRoles(PRIVACY_GOVERNANCE_ROLES),
        validateAndTransformQuery(AdminAuditLogsExportQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/admin/quiz/responses/:id/support-access",
      middlewares: [
        requireAdminRoles(
          QUIZ_RESPONSE_VIEWER_ROLES,
          "Quiz response viewer is restricted to the support_agent role."
        ),
        validateAndTransformQuery(AdminSupportQuizAccessQuerySchema, {
          defaults: [],
          allowed: [],
          isList: false,
        }),
      ],
    },
    {
      methods: ["GET"],
      matcher: "/store/products/:id/reviews",
      middlewares: [
        validateAndTransformQuery(StoreListProductReviewsQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/store/reviews/verify",
      middlewares: [validateAndTransformBody(StoreVerifyReviewSchema)],
    },
    {
      methods: ["POST"],
      matcher: "/store/reviews/uploads",
      bodyParser: false,
      middlewares: [],
    },
    {
      methods: ["POST"],
      matcher: "/store/reviews",
      middlewares: [validateAndTransformBody(StoreCreateReviewSchema)],
    },
    {
      methods: ["GET"],
      matcher: "/admin/reviews",
      middlewares: [
        requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES),
        validateAndTransformQuery(AdminListReviewsQuerySchema, {
          defaults: [],
          allowed: [],
          isList: true,
        }),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/reviews/bulk",
      middlewares: [
        requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES),
        validateAndTransformBody(AdminBulkReviewActionSchema),
      ],
    },
    {
      methods: ["POST"],
      matcher: "/admin/reviews/:id",
      middlewares: [
        requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES),
        validateAndTransformBody(AdminUpdateReviewSchema),
      ],
    },
    {
      methods: ["DELETE"],
      matcher: "/admin/reviews/:id",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
    {
      methods: ["POST"],
      matcher: "/admin/reviews/:id/restore",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
    {
      methods: ["GET", "POST"],
      matcher: "/admin/orders/:id/review-request",
      middlewares: [requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)],
    },
  ],
})
