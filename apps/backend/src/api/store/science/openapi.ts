const CACHE_RESPONSE_HEADERS = {
  "Cache-Control": {
    description: "HTTP cache policy (5 min client max-age, 1 hr shared cache).",
    schema: { type: "string" },
  },
  "X-Cache": {
    description: "Server Redis cache lookup status (HIT, MISS, or BYPASS).",
    schema: { type: "string", enum: ["HIT", "MISS", "BYPASS"] },
  },
}

/**
 * OpenAPI 3.1.0 specification covering Halden Health Storefront Science, Formula,
 * Goal, and Batch Quality lookup routes.
 */
export const SCIENCE_STORE_OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Halden Health Storefront Science, Formula & Goal API",
    version: "1.0.0",
    description:
      "Read-only, Redis-cached Store API routes powering Halden Health ingredient monographs, product clinical dose comparisons, health goal hubs, and third-party batch Certificates of Analysis. All studies, certificates, and numbers are demo data.",
  },
  servers: [
    {
      url: "http://localhost:9000",
      description: "Local development Medusa server",
    },
  ],
  tags: [
    {
      name: "Store Science",
      description: "Ingredient monographs, evidence grades, and product formulas",
    },
    {
      name: "Store Goals",
      description: "Health goal pages and evidence-ranked supplements",
    },
    {
      name: "Store Quality",
      description: "Third-party batch Certificate of Analysis lookups",
    },
  ],
  security: [{ publishableApiKey: [] }],
  paths: {
    "/store/science/ingredients": {
      get: {
        operationId: "GetStoreScienceIngredients",
        summary: "List Science ingredients",
        description:
          "Returns a paginated list of ingredients (max 50 per page) with evidence grades by goal, study counts, and safety notes.",
        tags: ["Store Science"],
        parameters: [
          {
            name: "limit",
            in: "query",
            required: false,
            description: "Maximum items to return (1-50, default 50).",
            schema: { type: "integer", minimum: 1, maximum: 50, default: 50 },
          },
          {
            name: "offset",
            in: "query",
            required: false,
            description: "Pagination offset (default 0).",
            schema: { type: "integer", minimum: 0, default: 0 },
          },
          {
            name: "q",
            in: "query",
            required: false,
            description: "Search term matching ingredient name, slug, form, or source.",
            schema: { type: "string" },
          },
          {
            name: "goal",
            in: "query",
            required: false,
            description: "Filter ingredients that have an evidence grade for this goal slug.",
            schema: { type: "string" },
          },
          {
            name: "grade",
            in: "query",
            required: false,
            description: "Filter ingredients by evidence grade.",
            schema: { type: "string", enum: ["A", "B", "C", "UNGRADED"] },
          },
        ],
        responses: {
          "200": {
            description: "Paginated ingredient list",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoreScienceIngredientsListResponse",
                },
              },
            },
          },
          "400": {
            description: "Invalid query parameters",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MedusaErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/store/science/ingredients/{slug}": {
      get: {
        operationId: "GetStoreScienceIngredientBySlug",
        summary: "Get Science ingredient by slug",
        description:
          "Returns full ingredient details: evidence grades by goal, mock studies (filterable by goal/grade), safety limits and allergens, and published products containing the ingredient.",
        tags: ["Store Science"],
        parameters: [
          {
            name: "slug",
            in: "path",
            required: true,
            description: "Ingredient slug (e.g. magnesium-glycinate).",
            schema: { type: "string" },
          },
          {
            name: "goal",
            in: "query",
            required: false,
            description: "Optional goal slug filter applied to returned studies.",
            schema: { type: "string" },
          },
          {
            name: "grade",
            in: "query",
            required: false,
            description: "Optional evidence grade filter applied to returned studies.",
            schema: { type: "string", enum: ["A", "B", "C"] },
          },
        ],
        responses: {
          "200": {
            description: "Ingredient detail with grades, studies, safety, and products",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoreScienceIngredientDetailResponse",
                },
              },
            },
          },
          "404": {
            description: "Ingredient not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MedusaErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/store/products/{id}/formula": {
      get: {
        operationId: "GetStoreProductFormula",
        summary: "Get product formula breakdown",
        description:
          "Returns all formula lines for a published product (by product ID or handle) with study-dose percentages, under-dose flags (<50% of clinical study dose), evidence grades, and mock studies.",
        tags: ["Store Science"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Published product ID (prod_...) or product handle.",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Product formula lines and study-dose comparisons",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoreProductFormulaResponse",
                },
              },
            },
          },
          "404": {
            description: "Published product not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MedusaErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/store/goals": {
      get: {
        operationId: "GetStoreGoals",
        summary: "List health goals",
        description:
          "Returns paginated health goals with plain-language explainers, lifestyle tips, and published product counts.",
        tags: ["Store Goals"],
        parameters: [
          {
            name: "limit",
            in: "query",
            required: false,
            description: "Maximum items to return (1-50, default 50).",
            schema: { type: "integer", minimum: 1, maximum: 50, default: 50 },
          },
          {
            name: "offset",
            in: "query",
            required: false,
            description: "Pagination offset (default 0).",
            schema: { type: "integer", minimum: 0, default: 0 },
          },
          {
            name: "q",
            in: "query",
            required: false,
            description: "Search term matching goal name, slug, or tagline.",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Paginated goal list",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/StoreGoalsListResponse" },
              },
            },
          },
        },
      },
    },
    "/store/goals/{slug}": {
      get: {
        operationId: "GetStoreGoalBySlug",
        summary: "Get health goal by slug",
        description:
          "Returns a health goal with evidence-ranked ingredients, best-evidence-first products, lifestyle tips, and mock studies.",
        tags: ["Store Goals"],
        parameters: [
          {
            name: "slug",
            in: "path",
            required: true,
            description: "Health goal slug (e.g. sleep, energy, focus).",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Health goal detail",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/StoreGoalDetailResponse" },
              },
            },
          },
          "404": {
            description: "Goal not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MedusaErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/store/quality/{batch}": {
      get: {
        operationId: "GetStoreQualityCertificateByBatch",
        summary: "Get batch Certificate of Analysis",
        description:
          "Looks up a third-party batch Certificate of Analysis by batch code along with linked product metadata and sibling batches.",
        tags: ["Store Quality"],
        parameters: [
          {
            name: "batch",
            in: "path",
            required: true,
            description: "Batch code printed on the bottle (e.g. HAL-SLP01-B1).",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Batch Certificate of Analysis",
            headers: CACHE_RESPONSE_HEADERS,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/StoreQualityCertificateResponse",
                },
              },
            },
          },
          "404": {
            description: "Batch certificate not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MedusaErrorResponse" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      publishableApiKey: {
        type: "apiKey",
        in: "header",
        name: "x-publishable-api-key",
        description: "Medusa Store publishable API key",
      },
    },
    schemas: {
      MedusaErrorResponse: {
        type: "object",
        required: ["message"],
        properties: {
          type: { type: "string" },
          message: { type: "string" },
        },
      },
      StoreGoalRef: {
        type: "object",
        required: ["id", "slug", "name", "tagline"],
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          name: { type: "string" },
          tagline: { type: ["string", "null"] },
        },
      },
      StoreScienceGradeByGoal: {
        type: "object",
        required: [
          "id",
          "grade",
          "summary",
          "typical_study_dose",
          "typical_study_unit",
          "goal",
        ],
        properties: {
          id: { type: "string" },
          grade: { type: "string", enum: ["A", "B", "C", "UNGRADED"] },
          summary: { type: "string" },
          typical_study_dose: { type: ["number", "null"] },
          typical_study_unit: { type: ["string", "null"] },
          goal: {
            anyOf: [{ $ref: "#/components/schemas/StoreGoalRef" }, { type: "null" }],
          },
        },
      },
      StoreScienceStudySummary: {
        type: "object",
        required: [
          "id",
          "title",
          "journal",
          "year",
          "participants",
          "weeks",
          "outcome",
          "grade",
          "is_demo_data",
          "goal",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          journal: { type: "string" },
          year: { type: "integer" },
          participants: { type: "integer" },
          weeks: { type: "integer" },
          outcome: { type: "string" },
          grade: { type: "string", enum: ["A", "B", "C"] },
          is_demo_data: { type: "boolean" },
          goal: {
            anyOf: [{ $ref: "#/components/schemas/StoreGoalRef" }, { type: "null" }],
          },
        },
      },
      StoreScienceSafetySummary: {
        type: "object",
        required: ["upper_limit", "safety_notes", "allergens"],
        properties: {
          upper_limit: { type: ["string", "null"] },
          safety_notes: { type: ["string", "null"] },
          allergens: { type: "array", items: { type: "string" } },
          product_safety_tags: { type: "array", items: { type: "string" } },
        },
      },
      StoreScienceIngredientProduct: {
        type: "object",
        required: [
          "id",
          "title",
          "handle",
          "thumbnail",
          "sku",
          "format",
          "lead_grade",
          "amount_per_serving",
          "unit",
          "form_used",
          "study_dose",
          "study_dose_pct",
          "is_under_dosed",
          "is_lead",
          "goals",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          handle: { type: "string" },
          thumbnail: { type: ["string", "null"] },
          sku: { type: ["string", "null"] },
          format: { type: ["string", "null"] },
          lead_grade: { type: ["string", "null"] },
          amount_per_serving: { type: "number" },
          unit: { type: "string" },
          form_used: { type: ["string", "null"] },
          study_dose: { type: ["number", "null"] },
          study_dose_pct: { type: ["number", "null"] },
          is_under_dosed: { type: "boolean" },
          is_lead: { type: "boolean" },
          goals: {
            type: "array",
            items: {
              type: "object",
              required: ["id", "slug", "name"],
              properties: {
                id: { type: "string" },
                slug: { type: "string" },
                name: { type: "string" },
              },
            },
          },
        },
      },
      StoreScienceIngredientSummary: {
        type: "object",
        required: [
          "id",
          "slug",
          "name",
          "form",
          "why_form",
          "source",
          "description",
          "best_grade",
          "study_count",
          "grades_by_goal",
          "safety",
        ],
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          name: { type: "string" },
          form: { type: "string" },
          why_form: { type: ["string", "null"] },
          source: { type: "string" },
          description: { type: ["string", "null"] },
          best_grade: { type: "string", enum: ["A", "B", "C", "UNGRADED"] },
          study_count: { type: "integer" },
          grades_by_goal: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreScienceGradeByGoal" },
          },
          safety: { $ref: "#/components/schemas/StoreScienceSafetySummary" },
        },
      },
      StoreScienceIngredientDetail: {
        type: "object",
        required: [
          "id",
          "slug",
          "name",
          "form",
          "why_form",
          "source",
          "description",
          "best_grade",
          "grades_by_goal",
          "studies",
          "safety",
          "products",
        ],
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          name: { type: "string" },
          form: { type: "string" },
          why_form: { type: ["string", "null"] },
          source: { type: "string" },
          description: { type: ["string", "null"] },
          best_grade: { type: "string", enum: ["A", "B", "C", "UNGRADED"] },
          grades_by_goal: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreScienceGradeByGoal" },
          },
          studies: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreScienceStudySummary" },
          },
          safety: { $ref: "#/components/schemas/StoreScienceSafetySummary" },
          products: {
            type: "array",
            items: {
              $ref: "#/components/schemas/StoreScienceIngredientProduct",
            },
          },
        },
      },
      StoreScienceIngredientsListResponse: {
        type: "object",
        required: ["ingredients", "count", "limit", "offset"],
        properties: {
          ingredients: {
            type: "array",
            items: {
              $ref: "#/components/schemas/StoreScienceIngredientSummary",
            },
          },
          count: { type: "integer" },
          limit: { type: "integer" },
          offset: { type: "integer" },
        },
      },
      StoreScienceIngredientDetailResponse: {
        type: "object",
        required: ["ingredient"],
        properties: {
          ingredient: {
            $ref: "#/components/schemas/StoreScienceIngredientDetail",
          },
        },
      },
      StoreProductFormulaLine: {
        type: "object",
        required: [
          "id",
          "product_id",
          "amount_per_serving",
          "unit",
          "form_used",
          "study_dose",
          "study_dose_pct",
          "is_under_dosed",
          "dose_status",
          "is_lead",
          "display_order",
          "ingredient",
          "evidence_grades",
          "studies",
        ],
        properties: {
          id: { type: "string" },
          product_id: { type: "string" },
          amount_per_serving: { type: "number" },
          unit: { type: "string" },
          form_used: { type: ["string", "null"] },
          study_dose: { type: ["number", "null"] },
          study_dose_pct: { type: ["number", "null"] },
          is_under_dosed: { type: "boolean" },
          dose_status: {
            type: "string",
            enum: ["under_dosed", "at_or_above_study_dose", "no_study_dose"],
          },
          is_lead: { type: "boolean" },
          display_order: { type: "integer" },
          ingredient: {
            type: ["object", "null"],
            properties: {
              id: { type: "string" },
              slug: { type: "string" },
              name: { type: "string" },
              form: { type: "string" },
              why_form: { type: ["string", "null"] },
              source: { type: "string" },
              description: { type: ["string", "null"] },
              upper_limit: { type: ["string", "null"] },
              safety_notes: { type: ["string", "null"] },
              allergens: { type: "array", items: { type: "string" } },
            },
          },
          evidence_grades: {
            type: "array",
            items: {
              allOf: [
                { $ref: "#/components/schemas/StoreScienceGradeByGoal" },
                {
                  type: "object",
                  required: ["is_product_goal"],
                  properties: {
                    is_product_goal: { type: "boolean" },
                  },
                },
              ],
            },
          },
          studies: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreScienceStudySummary" },
          },
        },
      },
      StoreProductFormulaResponse: {
        type: "object",
        required: [
          "product_id",
          "product",
          "formula_lines",
          "has_under_dosed",
          "under_dosed_count",
          "latest_certificate",
        ],
        properties: {
          product_id: { type: "string" },
          product: {
            type: "object",
            required: [
              "id",
              "title",
              "handle",
              "thumbnail",
              "sku",
              "format",
              "servings",
              "lead_grade",
              "benefit_claim",
              "how_to_take",
              "daily_timing",
              "safety_tags",
              "goals",
            ],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              handle: { type: "string" },
              thumbnail: { type: ["string", "null"] },
              sku: { type: ["string", "null"] },
              format: { type: ["string", "null"] },
              servings: { type: ["number", "null"] },
              lead_grade: { type: ["string", "null"] },
              benefit_claim: { type: ["string", "null"] },
              how_to_take: { type: ["string", "null"] },
              daily_timing: { type: ["string", "null"] },
              safety_tags: { type: "array", items: { type: "string" } },
              goals: {
                type: "array",
                items: { $ref: "#/components/schemas/StoreGoalRef" },
              },
            },
          },
          formula_lines: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreProductFormulaLine" },
          },
          has_under_dosed: { type: "boolean" },
          under_dosed_count: { type: "integer" },
          latest_certificate: {
            type: ["object", "null"],
            properties: {
              id: { type: "string" },
              batch_code: { type: "string" },
              tested_at: { type: "string", format: "date-time" },
              is_demo_data: { type: "boolean" },
            },
          },
        },
      },
      StoreGoalSummary: {
        type: "object",
        required: [
          "id",
          "slug",
          "name",
          "tagline",
          "explainer",
          "lifestyle_tips",
          "product_count",
        ],
        properties: {
          id: { type: "string" },
          slug: { type: "string" },
          name: { type: "string" },
          tagline: { type: ["string", "null"] },
          explainer: { type: "string" },
          lifestyle_tips: { type: "array", items: { type: "string" } },
          product_count: { type: "integer" },
        },
      },
      StoreGoalsListResponse: {
        type: "object",
        required: ["goals", "count", "limit", "offset"],
        properties: {
          goals: {
            type: "array",
            items: { $ref: "#/components/schemas/StoreGoalSummary" },
          },
          count: { type: "integer" },
          limit: { type: "integer" },
          offset: { type: "integer" },
        },
      },
      StoreGoalDetailResponse: {
        type: "object",
        required: ["goal"],
        properties: {
          goal: {
            type: "object",
            required: [
              "id",
              "slug",
              "name",
              "tagline",
              "explainer",
              "lifestyle_tips",
              "evidence_ingredients",
              "products",
              "studies",
            ],
            properties: {
              id: { type: "string" },
              slug: { type: "string" },
              name: { type: "string" },
              tagline: { type: ["string", "null"] },
              explainer: { type: "string" },
              lifestyle_tips: { type: "array", items: { type: "string" } },
              evidence_ingredients: {
                type: "array",
                items: {
                  type: "object",
                  required: [
                    "id",
                    "grade",
                    "summary",
                    "typical_study_dose",
                    "typical_study_unit",
                    "ingredient",
                  ],
                  properties: {
                    id: { type: "string" },
                    grade: {
                      type: "string",
                      enum: ["A", "B", "C", "UNGRADED"],
                    },
                    summary: { type: "string" },
                    typical_study_dose: { type: ["number", "null"] },
                    typical_study_unit: { type: ["string", "null"] },
                    ingredient: {
                      type: ["object", "null"],
                      properties: {
                        id: { type: "string" },
                        slug: { type: "string" },
                        name: { type: "string" },
                        form: { type: "string" },
                        source: { type: "string" },
                      },
                    },
                  },
                },
              },
              products: {
                type: "array",
                items: {
                  type: "object",
                  required: [
                    "id",
                    "title",
                    "handle",
                    "thumbnail",
                    "sku",
                    "format",
                    "servings",
                    "lead_grade",
                    "benefit_claim",
                    "safety_tags",
                  ],
                  properties: {
                    id: { type: "string" },
                    title: { type: "string" },
                    handle: { type: "string" },
                    thumbnail: { type: ["string", "null"] },
                    sku: { type: ["string", "null"] },
                    format: { type: ["string", "null"] },
                    servings: { type: ["number", "null"] },
                    lead_grade: { type: ["string", "null"] },
                    benefit_claim: { type: ["string", "null"] },
                    safety_tags: { type: "array", items: { type: "string" } },
                  },
                },
              },
              studies: {
                type: "array",
                items: {
                  type: "object",
                  required: [
                    "id",
                    "title",
                    "journal",
                    "year",
                    "participants",
                    "weeks",
                    "outcome",
                    "grade",
                    "is_demo_data",
                    "ingredient",
                  ],
                  properties: {
                    id: { type: "string" },
                    title: { type: "string" },
                    journal: { type: "string" },
                    year: { type: "integer" },
                    participants: { type: "integer" },
                    weeks: { type: "integer" },
                    outcome: { type: "string" },
                    grade: { type: "string", enum: ["A", "B", "C"] },
                    is_demo_data: { type: "boolean" },
                    ingredient: {
                      type: ["object", "null"],
                      properties: {
                        id: { type: "string" },
                        slug: { type: "string" },
                        name: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      StoreQualityCertificateResponse: {
        type: "object",
        required: ["certificate"],
        properties: {
          certificate: {
            type: "object",
            required: [
              "id",
              "batch_code",
              "product_id",
              "tested_at",
              "test_results",
              "is_demo_data",
              "product",
              "other_batches",
            ],
            properties: {
              id: { type: "string" },
              batch_code: { type: "string" },
              product_id: { type: "string" },
              tested_at: { type: "string", format: "date-time" },
              test_results: {
                type: "object",
                additionalProperties: true,
              },
              is_demo_data: { type: "boolean" },
              product: {
                type: ["object", "null"],
                properties: {
                  id: { type: "string" },
                  title: { type: "string" },
                  handle: { type: "string" },
                  thumbnail: { type: ["string", "null"] },
                  sku: { type: ["string", "null"] },
                  format: { type: ["string", "null"] },
                },
              },
              other_batches: {
                type: "array",
                items: {
                  type: "object",
                  required: ["id", "batch_code", "tested_at"],
                  properties: {
                    id: { type: "string" },
                    batch_code: { type: "string" },
                    tested_at: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const

/**
 * Returns the OpenAPI 3.1.0 document for Store Science, Formula, Goal, and Quality routes.
 */
export function getScienceStoreOpenApiSpec() {
  return SCIENCE_STORE_OPENAPI_SPEC
}
