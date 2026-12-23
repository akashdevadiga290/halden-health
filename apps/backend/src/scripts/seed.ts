import type { ExecArgs } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductTagsWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createStoresWorkflow,
  createTaxRegionsWorkflow,
  deleteProductCategoriesWorkflow,
  deleteProductsWorkflow,
  deleteRegionsWorkflow,
  deleteStockLocationsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateRegionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { syncAllMeilisearchIndexes } from "../modules/meilisearch"
import { QUIZ_MODULE } from "../modules/quiz"
import { seedQuizCatalogAndRules } from "../modules/quiz/seed"
import {
  REVIEW_MODULE,
  getAllowedReviewTagsForGoal,
} from "../modules/review"
import type ReviewModuleService from "../modules/review/service"
import { SAFETY_MODULE } from "../modules/safety"
import { seedSafetyInteractionRules } from "../modules/safety/seed"
import { SCIENCE_MODULE } from "../modules/science"
import type ScienceModuleService from "../modules/science/service"
import { uploadAndAttachProductImages } from "./upload-product-images"
import {
  CERTIFICATES_DATA,
  EVIDENCE_GRADES_DATA,
  GOALS_DATA,
  INGREDIENTS_DATA,
  INTERACTION_RULES_DATA,
  PRODUCTS_DATA,
  ProductFixture,
  RECOMMENDATION_RULES_DATA,
  REVIEWS_DATA,
  STUDIES_DATA,
  computeNinetyServingUsdOneTime,
  computeVariantPricing,
  validateSeedFixtures,
} from "./seed-data"

type RegionSpec = {
  name: string
  currency_code: string
  countries: string[]
}

const HALDEN_REGIONS: RegionSpec[] = [
  {
    name: "United States",
    currency_code: "usd",
    countries: ["us"],
  },
  {
    name: "United Kingdom",
    currency_code: "gbp",
    countries: ["gb"],
  },
  {
    name: "India (Demo)",
    currency_code: "inr",
    countries: ["in"],
  },
]

const HALDEN_CURRENCIES = [
  { currency_code: "usd", is_default: true },
  { currency_code: "gbp", is_default: false },
  { currency_code: "inr", is_default: false },
]

/**
 * Splits an array into fixed-size chunks for batched workflow calls.
 */
function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

/**
 * Ensures at least one sales channel exists and returns its ID.
 */
async function ensureSalesChannel(container: ExecArgs["container"]) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: existingChannels } = await query.graph({
    entity: "sales_channel",
    fields: ["id", "name"],
  })

  if (existingChannels.length > 0) {
    return existingChannels[0]
  }

  const {
    result: [created],
  } = await createSalesChannelsWorkflow(container).run({
    input: {
      salesChannelsData: [
        {
          name: "Halden Storefront",
          description: "Primary DTC sales channel for Halden Health",
        },
      ],
    },
  })

  return created
}

/**
 * Ensures the store has Halden's supported currencies (USD default, GBP, INR).
 */
async function ensureStoreCurrencies(
  container: ExecArgs["container"],
  defaultSalesChannelId: string
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: stores } = await query.graph({
    entity: "store",
    fields: [
      "id",
      "name",
      "supported_currencies.currency_code",
      "supported_currencies.is_default",
    ],
  })

  if (stores.length === 0) {
    await createStoresWorkflow(container).run({
      input: {
        stores: [
          {
            name: "Halden Health",
            supported_currencies: HALDEN_CURRENCIES,
            default_sales_channel_id: defaultSalesChannelId,
          },
        ],
      },
    })
    return
  }

  const store = stores[0]
  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: {
        name: "Halden Health",
        supported_currencies: HALDEN_CURRENCIES,
        default_sales_channel_id: defaultSalesChannelId,
      },
    },
  })
}

/**
 * Cleans up starter Europe region and ensures United States (USD), United Kingdom (GBP),
 * and India Demo (INR) regions and tax regions exist.
 */
async function ensureRegionsAndTax(container: ExecArgs["container"]) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  const { data: initialRegions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "currency_code", "countries.iso_2"],
  })

  // Remove starter "Europe" region if left over from initial Medusa template
  const starterRegions = initialRegions.filter(
    (r) =>
      r.name === "Europe" ||
      (r.currency_code?.toLowerCase() === "eur" &&
        !HALDEN_REGIONS.some((spec) => spec.name === r.name))
  )
  if (starterRegions.length > 0) {
    try {
      await deleteRegionsWorkflow(container).run({
        input: { ids: starterRegions.map((r) => r.id) },
      })
      logger.info(
        `Removed ${starterRegions.length} starter non-Halden region(s).`
      )
    } catch (err) {
      logger.warn(
        `Skipped deleting starter region (may be referenced): ${(err as Error).message}`
      )
    }
  }

  const { data: existingRegions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "currency_code", "countries.iso_2", "payment_providers.id"],
  })

  const paymentModule = container.resolve(Modules.PAYMENT)
  const enabledPaymentRows = await paymentModule.listPaymentProviders({
    is_enabled: true,
  })
  const enabledProviderSet = new Set(enabledPaymentRows.map((p) => p.id))

  for (const spec of HALDEN_REGIONS) {
    const desiredProviders = (
      spec.currency_code === "inr"
        ? ["pp_razorpay_razorpay", "pp_system_default"]
        : ["pp_stripe_stripe", "pp_paypal_paypal", "pp_system_default"]
    ).filter((id) => enabledProviderSet.has(id))

    const existingRegion = existingRegions.find(
      (region) =>
        region.name === spec.name ||
        region.currency_code?.toLowerCase() === spec.currency_code
    )

    if (existingRegion) {
      const currentProviders = new Set(
        ((existingRegion as { payment_providers?: Array<{ id?: string }> })
          .payment_providers ?? [])
          .map((p) => p?.id)
          .filter((id): id is string => Boolean(id))
      )
      const needsUpdate = desiredProviders.some((id) => !currentProviders.has(id))
      if (needsUpdate && desiredProviders.length > 0) {
        await updateRegionsWorkflow(container).run({
          input: {
            selector: { id: existingRegion.id },
            update: { payment_providers: desiredProviders },
          },
        })
      }
      continue
    }

    for (const region of existingRegions) {
      const assignedCountries: string[] = (region.countries ?? [])
        .map((country: { iso_2?: string | null } | null | undefined) =>
          country?.iso_2?.toLowerCase()
        )
        .filter((iso: string | undefined): iso is string => Boolean(iso))

      const conflicting = assignedCountries.filter((iso) =>
        spec.countries.includes(iso)
      )

      if (conflicting.length > 0) {
        const remaining = assignedCountries.filter(
          (iso) => !spec.countries.includes(iso)
        )
        await updateRegionsWorkflow(container).run({
          input: {
            selector: { id: region.id },
            update: { countries: remaining },
          },
        })
      }
    }

    await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: spec.name,
            currency_code: spec.currency_code,
            countries: spec.countries,
            payment_providers:
              desiredProviders.length > 0
                ? desiredProviders
                : ["pp_system_default"],
          },
        ],
      },
    })
  }

  // Ensure tax regions for us, gb, in use Stripe Tax when enabled
  const taxModule = container.resolve(Modules.TAX)
  const enabledTaxProviders = await taxModule.listTaxProviders({
    is_enabled: true,
  })
  const preferredTaxProvider = enabledTaxProviders.some(
    (tp) => tp.id === "tp_stripe-tax_stripe-tax"
  )
    ? "tp_stripe-tax_stripe-tax"
    : "tp_system"

  const { data: existingTaxRegions } = await query.graph({
    entity: "tax_region",
    fields: ["id", "country_code", "provider_id"],
  })
  const existingTaxCountries = new Set(
    existingTaxRegions.map((tr) => tr.country_code?.toLowerCase())
  )
  const missingTaxCountries = ["us", "gb", "in"].filter(
    (code) => !existingTaxCountries.has(code)
  )
  if (missingTaxCountries.length > 0) {
    await createTaxRegionsWorkflow(container).run({
      input: missingTaxCountries.map((country_code) => ({
        country_code,
        provider_id: preferredTaxProvider,
      })),
    })
  }
  for (const taxReg of existingTaxRegions) {
    if (
      ["us", "gb", "in"].includes((taxReg.country_code ?? "").toLowerCase()) &&
      taxReg.provider_id !== preferredTaxProvider
    ) {
      await taxModule.updateTaxRegions({
        id: taxReg.id,
        provider_id: preferredTaxProvider,
      })
    }
  }
}

/**
 * Ensures a publishable API key exists (preserving any existing token), links it to the sales channel,
 * and returns its token.
 */
async function ensurePublishableApiKey(
  container: ExecArgs["container"],
  salesChannelId: string
): Promise<string> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: existingKeys } = await query.graph({
    entity: "api_key",
    fields: ["id", "title", "token", "type", "sales_channels.id"],
    filters: { type: "publishable" },
  })

  let keyId: string
  let keyToken: string
  let linkedChannelIds: Set<string>

  if (existingKeys.length > 0) {
    const existing = existingKeys[0]
    keyId = existing.id
    keyToken = existing.token
    linkedChannelIds = new Set(
      (existing.sales_channels ?? [])
        .map((channel: { id?: string | null } | null | undefined) => channel?.id)
        .filter((id: string | null | undefined): id is string => Boolean(id))
    )
  } else {
    const {
      result: [createdKey],
    } = await createApiKeysWorkflow(container).run({
      input: {
        api_keys: [
          {
            title: "Halden Storefront Key",
            type: "publishable",
            created_by: "seed",
          },
        ],
      },
    })
    keyId = createdKey.id
    keyToken = createdKey.token
    linkedChannelIds = new Set()
  }

  if (!linkedChannelIds.has(salesChannelId)) {
    await linkSalesChannelsToApiKeyWorkflow(container).run({
      input: {
        id: keyId,
        add: [salesChannelId],
      },
    })
  }

  return keyToken
}

/**
 * Ensures a default shipping profile, Halden Fulfilment Centre stock location, and basic shipping option exist,
 * while removing leftover starter warehouse data when safe.
 */
async function ensureFulfilmentAndStockLocation(
  container: ExecArgs["container"],
  salesChannelId: string
): Promise<{ shippingProfileId: string; stockLocationId: string }> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const fulfillmentModule = container.resolve(Modules.FULFILLMENT)

  const { data: shippingProfiles } = await query.graph({
    entity: "shipping_profile",
    fields: ["id", "name", "type"],
  })

  const existingProfile =
    shippingProfiles.find((sp) => sp.type === "default") ?? shippingProfiles[0]

  let shippingProfileId: string
  if (existingProfile) {
    shippingProfileId = existingProfile.id
  } else {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: {
        data: [
          {
            name: "Default Shipping Profile",
            type: "default",
          },
        ],
      },
    })
    shippingProfileId = result[0].id
  }

  const { data: existingLocations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name", "fulfillment_sets.id"],
  })

  const starterLocations = existingLocations.filter(
    (loc) => loc.name === "European Warehouse"
  )
  if (starterLocations.length > 0) {
    try {
      await deleteStockLocationsWorkflow(container).run({
        input: { ids: starterLocations.map((loc) => loc.id) },
      })
      logger.info("Removed starter European Warehouse stock location.")
    } catch (err) {
      logger.warn(
        `Could not remove European Warehouse: ${(err as Error).message}`
      )
    }
  }

  const existingHalden = existingLocations.find(
    (loc) => loc.name === "Halden Fulfilment Centre"
  )

  let haldenLocationId: string
  let hasFulfillmentSets = false

  if (existingHalden) {
    haldenLocationId = existingHalden.id
    hasFulfillmentSets =
      (existingHalden.fulfillment_sets ?? []).filter(Boolean).length > 0
  } else {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: "Halden Fulfilment Centre",
            address: {
              city: "London",
              country_code: "GB",
              address_1: "14 Bioactive Way",
              postal_code: "EC1A 1BB",
            },
          },
        ],
      },
    })
    haldenLocationId = result[0].id
  }

  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: {
      id: haldenLocationId,
      add: [salesChannelId],
    },
  })

  for (const fpId of ["manual_manual", "shippo_shippo"]) {
    try {
      await link.create({
        [Modules.STOCK_LOCATION]: {
          stock_location_id: haldenLocationId,
        },
        [Modules.FULFILLMENT]: {
          fulfillment_provider_id: fpId,
        },
      })
    } catch {
      // Link already exists on subsequent idempotent runs
    }
  }

  if (!hasFulfillmentSets) {
    const fulfillmentSet = await fulfillmentModule.createFulfillmentSets({
      name: "Halden Global Delivery",
      type: "shipping",
      service_zones: [
        {
          name: "Halden Supported Markets",
          geo_zones: [
            { country_code: "us", type: "country" },
            { country_code: "gb", type: "country" },
            { country_code: "in", type: "country" },
          ],
        },
      ],
    })

    await link.create({
      [Modules.STOCK_LOCATION]: {
        stock_location_id: haldenLocationId,
      },
      [Modules.FULFILLMENT]: {
        fulfillment_set_id: fulfillmentSet.id,
      },
    })

    await createShippingOptionsWorkflow(container).run({
      input: [
        {
          name: "Standard Tracked Delivery",
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: fulfillmentSet.service_zones[0].id,
          shipping_profile_id: shippingProfileId,
          type: {
            label: "Standard",
            description: "Delivered in 2-4 business days",
            code: "standard",
          },
          prices: [
            { currency_code: "usd", amount: 5 },
            { currency_code: "gbp", amount: 4 },
            { currency_code: "inr", amount: 250 },
          ],
          rules: [
            { attribute: "enabled_in_store", value: "true", operator: "eq" },
            { attribute: "is_return", value: "false", operator: "eq" },
          ],
        },
      ],
    })
  }

  return {
    shippingProfileId,
    stockLocationId: haldenLocationId,
  }
}

/**
 * Performs an ordered cleanup of existing products, starter categories, and Science tables
 * (deleting child FK tables before parent Ingredient/Goal tables) so rebuilds are 100% clean.
 */
async function wipeExistingCatalogAndScience(
  container: ExecArgs["container"]
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)

  const { data: existingProducts } = await query.graph({
    entity: "product",
    fields: ["id", "goals.id"],
  })

  if (existingProducts.length > 0) {
    // Dismiss many-to-many Product <-> Goal links before deleting products and goals
    const goalLinkDismissals: Record<string, Record<string, string>>[] = []
    for (const prod of existingProducts as Array<{
      id: string
      goals?: Array<{ id?: string } | null>
    }>) {
      for (const goal of prod.goals ?? []) {
        if (goal?.id) {
          goalLinkDismissals.push({
            [Modules.PRODUCT]: { product_id: prod.id },
            [SCIENCE_MODULE]: { goal_id: goal.id },
          })
        }
      }
    }
    if (goalLinkDismissals.length > 0) {
      await link.dismiss(goalLinkDismissals)
    }

    await deleteProductsWorkflow(container).run({
      input: { ids: existingProducts.map((p) => p.id) },
    })
  }

  // Delete child Science rows (including rows soft-deleted by deleteProductsWorkflow cascade)
  // sequentially to respect PostgreSQL foreign-key constraints and avoid concurrent pg client queries
  const existingLines = await science.listFormulaLines(
    {},
    { select: ["id"], take: 5000, withDeleted: true }
  )
  if (existingLines.length > 0) {
    await science.deleteFormulaLines(existingLines.map((r) => r.id))
  }

  const existingGrades = await science.listEvidenceGrades(
    {},
    { select: ["id"], take: 5000, withDeleted: true }
  )
  if (existingGrades.length > 0) {
    await science.deleteEvidenceGrades(existingGrades.map((r) => r.id))
  }

  const existingStudies = await science.listStudies(
    {},
    { select: ["id"], take: 5000, withDeleted: true }
  )
  if (existingStudies.length > 0) {
    await science.deleteStudies(existingStudies.map((r) => r.id))
  }

  const existingCerts = await science.listCertificates(
    {},
    { select: ["id"], take: 5000, withDeleted: true }
  )
  if (existingCerts.length > 0) {
    await science.deleteCertificates(existingCerts.map((r) => r.id))
  }

  const existingModuleReviews = await reviewService.listReviews(
    {},
    { select: ["id"], take: 5000, withDeleted: true }
  )
  if (existingModuleReviews.length > 0) {
    await reviewService.deleteReviews(existingModuleReviews.map((r) => r.id))
  }

  const existingReviewRequests = await reviewService.listReviewRequests(
    {},
    { select: ["id"], take: 5000 }
  )
  if (existingReviewRequests.length > 0) {
    await reviewService.deleteReviewRequests(
      existingReviewRequests.map((r) => r.id)
    )
  }

  // Now delete parent Science rows (Ingredients and Goals, including any soft-deleted rows)
  const existingIngredients = await science.listIngredients(
    {},
    { select: ["id"], take: 1000, withDeleted: true }
  )
  if (existingIngredients.length > 0) {
    await science.deleteIngredients(existingIngredients.map((i) => i.id))
  }

  const existingGoals = await science.listGoals(
    {},
    { select: ["id"], take: 1000, withDeleted: true }
  )
  if (existingGoals.length > 0) {
    await science.deleteGoals(existingGoals.map((g) => g.id))
  }

  // Clean non-Halden starter product categories (Shirts, Sweatshirts, Pants, Merch)
  const haldenGoalSlugs = new Set(GOALS_DATA.map((g) => g.slug))
  const { data: existingCategories } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle"],
  })
  const nonHaldenCategoryIds = existingCategories
    .filter((cat) => !cat.handle || !haldenGoalSlugs.has(cat.handle))
    .map((cat) => cat.id)

  if (nonHaldenCategoryIds.length > 0) {
    await deleteProductCategoriesWorkflow(container).run({
      input: nonHaldenCategoryIds,
    })
  }
}

/**
 * Ensures 8 Medusa Product Categories matching the 8 Halden health goals and returns a handle->id map.
 */
async function ensureGoalCategories(
  container: ExecArgs["container"]
): Promise<Map<string, string>> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: existing } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle"],
  })

  const byHandle = new Map<string, string>()
  for (const cat of existing) {
    if (cat.handle) {
      byHandle.set(cat.handle, cat.id)
    }
  }

  const missingGoals = GOALS_DATA.filter((goal) => !byHandle.has(goal.slug))
  if (missingGoals.length > 0) {
    const { result } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: missingGoals.map((goal, idx) => ({
          name: goal.name,
          handle: goal.slug,
          description: goal.tagline,
          is_active: true,
          rank: idx,
        })),
      },
    })
    for (const created of result) {
      byHandle.set(created.handle, created.id)
    }
  }

  return byHandle
}

/**
 * Ensures all safety/dietary tags exist in Medusa ProductTag and returns a value->id map.
 */
async function ensureProductTags(
  container: ExecArgs["container"]
): Promise<Map<string, string>> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const allTagValues = Array.from(
    new Set(PRODUCTS_DATA.flatMap((p) => p.safety_tags))
  )

  const { data: existingTags } = await query.graph({
    entity: "product_tag",
    fields: ["id", "value"],
  })

  const tagMap = new Map<string, string>()
  for (const tag of existingTags) {
    if (tag.value) {
      tagMap.set(tag.value, tag.id)
    }
  }

  const missingValues = allTagValues.filter((val) => !tagMap.has(val))
  if (missingValues.length > 0) {
    const { result } = await createProductTagsWorkflow(container).run({
      input: {
        product_tags: missingValues.map((value) => ({ value })),
      },
    })
    for (const created of result) {
      tagMap.set(created.value, created.id)
    }
  }

  return tagMap
}

/**
 * Formats the primary pack option label for a product fixture (e.g., "30 servings", "20 servings", "50 ml").
 */
function formatPrimaryPackLabel(product: ProductFixture): string {
  if (product.format_category === "topical") {
    return product.format.includes("50 ml") ? "50 ml" : "30 ml"
  }
  if (product.format_category === "lozenge") {
    return `${product.base_servings} lozenges`
  }
  return `${product.base_servings} servings`
}

/**
 * Builds the createProductsWorkflow payload for a single Halden product fixture, including
 * 30- and 90-serving variants (on capsule SKUs) and USD/GBP/INR one-time + subscription prices.
 */
function buildProductWorkflowInput(
  product: ProductFixture,
  context: {
    salesChannelId: string
    shippingProfileId: string
    categoryIdBySlug: Map<string, string>
    tagIdByValue: Map<string, string>
  }
) {
  const basePackLabel = formatPrimaryPackLabel(product)
  const packOptionValues = product.has_90_serving_pack
    ? [basePackLabel, "90 servings"]
    : [basePackLabel]

  const basePricing = computeVariantPricing(
    product.usd_one_time,
    product.usd_subscribe
  )

  const variants: Array<{
    title: string
    sku: string
    options: Record<string, string>
    manage_inventory: boolean
    metadata: Record<string, unknown>
    prices: Array<{
      amount: number
      currency_code: string
      rules?: Record<string, string>
    }>
  }> = [
    {
      title: basePackLabel,
      sku: product.sku,
      options: {
        "Pack size": basePackLabel,
      },
      manage_inventory: true,
      metadata: {
        servings: product.base_servings,
        subscription_discount_pct: 15,
        subscription_prices: {
          usd: basePricing.usd.subscription,
          gbp: basePricing.gbp.subscription,
          inr: basePricing.inr.subscription,
        },
      },
      prices: [
        { amount: basePricing.usd.one_time, currency_code: "usd" },
        { amount: basePricing.gbp.one_time, currency_code: "gbp" },
        { amount: basePricing.inr.one_time, currency_code: "inr" },
        {
          amount: basePricing.usd.subscription,
          currency_code: "usd",
          rules: { purchase_type: "subscription" },
        },
        {
          amount: basePricing.gbp.subscription,
          currency_code: "gbp",
          rules: { purchase_type: "subscription" },
        },
        {
          amount: basePricing.inr.subscription,
          currency_code: "inr",
          rules: { purchase_type: "subscription" },
        },
      ],
    },
  ]

  if (product.has_90_serving_pack) {
    const ninetyUsdOneTime = computeNinetyServingUsdOneTime(
      product.usd_one_time
    )
    const ninetyPricing = computeVariantPricing(ninetyUsdOneTime)

    variants.push({
      title: "90 servings",
      sku: `${product.sku}-90`,
      options: {
        "Pack size": "90 servings",
      },
      manage_inventory: true,
      metadata: {
        servings: 90,
        pack_savings_pct: 10,
        subscription_discount_pct: 15,
        subscription_prices: {
          usd: ninetyPricing.usd.subscription,
          gbp: ninetyPricing.gbp.subscription,
          inr: ninetyPricing.inr.subscription,
        },
      },
      prices: [
        { amount: ninetyPricing.usd.one_time, currency_code: "usd" },
        { amount: ninetyPricing.gbp.one_time, currency_code: "gbp" },
        { amount: ninetyPricing.inr.one_time, currency_code: "inr" },
        {
          amount: ninetyPricing.usd.subscription,
          currency_code: "usd",
          rules: { purchase_type: "subscription" },
        },
        {
          amount: ninetyPricing.gbp.subscription,
          currency_code: "gbp",
          rules: { purchase_type: "subscription" },
        },
        {
          amount: ninetyPricing.inr.subscription,
          currency_code: "inr",
          rules: { purchase_type: "subscription" },
        },
      ],
    })
  }

  const categoryIds = [
    context.categoryIdBySlug.get(product.goal_slug),
    ...(product.secondary_goal_slugs ?? []).map((slug) =>
      context.categoryIdBySlug.get(slug)
    ),
  ].filter((id): id is string => Boolean(id))

  const tagIds = product.safety_tags
    .map((tag) => context.tagIdByValue.get(tag))
    .filter((id): id is string => Boolean(id))

  return {
    title: product.title,
    handle: product.handle,
    subtitle: product.benefit_claim,
    description: `${product.benefit_claim} How to use: ${product.how_to_take}`,
    status: ProductStatus.PUBLISHED,
    shipping_profile_id: context.shippingProfileId,
    category_ids: categoryIds,
    tag_ids: tagIds,
    sales_channels: [{ id: context.salesChannelId }],
    options: [
      {
        title: "Pack size",
        values: packOptionValues,
      },
    ],
    metadata: {
      sku_code: product.sku,
      goal_slug: product.goal_slug,
      secondary_goal_slugs: product.secondary_goal_slugs ?? [],
      lead_grade: product.lead_grade,
      format: product.format,
      format_category: product.format_category,
      base_servings: product.base_servings,
      benefit_claim: product.benefit_claim,
      how_to_take: product.how_to_take,
      daily_timing: product.daily_timing,
      safety_tags: product.safety_tags,
      is_under_dosed_demo: product.safety_tags.includes("under-dosed-demo"),
    },
    variants,
  }
}

/**
 * Seeds inventory levels (500 units per SKU variant) at Halden Fulfilment Centre in a single batch.
 */
async function seedInventoryLevels(
  container: ExecArgs["container"],
  stockLocationId: string
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: inventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id", "location_levels.location_id"],
  })

  const missingLevels = inventoryItems
    .filter(
      (item) =>
        !(item.location_levels ?? []).some(
          (lvl: { location_id?: string | null } | null | undefined) =>
            lvl?.location_id === stockLocationId
        )
    )
    .map((item) => ({
      location_id: stockLocationId,
      stocked_quantity: 500,
      inventory_item_id: item.id,
    }))

  if (missingLevels.length > 0) {
    await createInventoryLevelsWorkflow(container).run({
      input: {
        inventory_levels: missingLevels,
      },
    })
  }
}

/**
 * Full idempotent seed script for Halden Health.
 * Rebuilds the entire 40-product catalog, 8 goals, 60 ingredients, 150 evidence grades,
 * 200 mock clinical studies, 80 batch certificates, and ~400 mock reviews in under 2 minutes.
 */
export default async function seedHaldenStore({ container }: ExecArgs) {
  const startedAt = Date.now()
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)

  logger.info("Validating Halden Health seed fixtures...")
  const validation = validateSeedFixtures()
  logger.info(
    `Fixtures validated: ${validation.goals} goals, ${validation.ingredients} ingredients, ${validation.products} products (${validation.capsuleProductsWith90Pack} with 90-serving packs), ${validation.evidenceGrades} grades, ${validation.studies} studies, ${validation.certificates} certificates, ${validation.reviews} reviews, ${validation.interactionRules} interaction rules, ${validation.recommendationRules} recommendation rules.`
  )

  logger.info("Configuring store, sales channel, regions, and fulfilment...")
  const salesChannel = await ensureSalesChannel(container)
  await ensureStoreCurrencies(container, salesChannel.id)
  await ensureRegionsAndTax(container)
  const publishableToken = await ensurePublishableApiKey(
    container,
    salesChannel.id
  )
  const { shippingProfileId, stockLocationId } =
    await ensureFulfilmentAndStockLocation(container, salesChannel.id)

  logger.info("Cleaning existing catalog and Science records for clean rebuild...")
  await wipeExistingCatalogAndScience(container)

  const categoryIdBySlug = await ensureGoalCategories(container)
  const tagIdByValue = await ensureProductTags(container)

  logger.info("Bulk-seeding Science goals, ingredients, evidence grades, and studies...")
  const createdGoals = await science.createGoals(
    GOALS_DATA.map((goal) => ({
      slug: goal.slug,
      name: goal.name,
      tagline: goal.tagline,
      explainer: goal.explainer,
      lifestyle_tips:
        goal.lifestyle_tips as unknown as Record<string, unknown>,
    }))
  )
  const createdIngredients = await science.createIngredients(
    INGREDIENTS_DATA.map((ing) => ({
      slug: ing.slug,
      name: ing.name,
      form: ing.form,
      why_form: ing.why_form,
      source: ing.source,
      description: ing.description,
      upper_limit: ing.upper_limit,
      safety_notes: ing.safety_notes,
      allergens: ing.allergens as unknown as Record<string, unknown>,
    }))
  )

  const goalIdBySlug = new Map(createdGoals.map((g) => [g.slug, g.id]))
  const ingredientIdBySlug = new Map(
    createdIngredients.map((i) => [i.slug, i.id])
  )

  await science.createEvidenceGrades(
    EVIDENCE_GRADES_DATA.map((grade) => ({
      ingredient_id: ingredientIdBySlug.get(grade.ingredient_slug)!,
      goal_id: goalIdBySlug.get(grade.goal_slug)!,
      grade: grade.grade,
      summary: grade.summary,
      typical_study_dose: grade.typical_study_dose,
      typical_study_unit: grade.typical_study_unit,
    }))
  )

  await science.createStudies(
    STUDIES_DATA.map((study) => ({
      ingredient_id: ingredientIdBySlug.get(study.ingredient_slug)!,
      goal_id: goalIdBySlug.get(study.goal_slug)!,
      title: study.title,
      journal: study.journal,
      year: study.year,
      participants: study.participants,
      weeks: study.weeks,
      outcome: study.outcome,
      grade: study.grade,
      is_demo_data: study.is_demo_data,
    }))
  )

  logger.info("Creating 40 catalog products with USD/GBP/INR one-time & subscription pricing...")
  const productInputs = PRODUCTS_DATA.map((product) =>
    buildProductWorkflowInput(product, {
      salesChannelId: salesChannel.id,
      shippingProfileId,
      categoryIdBySlug,
      tagIdByValue,
    })
  )

  const productIdBySku = new Map<string, string>()
  for (const batch of chunkArray(productInputs, 20)) {
    const { result: createdBatch } = await createProductsWorkflow(
      container
    ).run({
      input: {
        products: batch,
      },
    })
    for (const created of createdBatch) {
      const skuCode = (created.metadata as { sku_code?: string } | null)
        ?.sku_code
      if (skuCode) {
        productIdBySku.set(skuCode, created.id)
      }
    }
  }

  await seedInventoryLevels(container, stockLocationId)

  if (container.hasRegistration(Modules.FILE)) {
    try {
      const imgSummary = await uploadAndAttachProductImages(container, {
        skipExternalSync: true,
      })
      logger.info(
        `Attached MinIO/S3 WebP images: ${imgSummary.images_uploaded} uploaded across ${imgSummary.products_updated} product(s).`
      )
    } catch (err) {
      logger.warn(
        `Skipped product WebP upload during seed: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }
  } else {
    logger.info("Skipped product WebP upload (S3/MinIO File Module not configured).")
  }

  logger.info("Bulk-seeding formula lines, batch certificates, mock reviews, and Product links...")
  const formulaLineInputs = PRODUCTS_DATA.flatMap((product) => {
    const productId = productIdBySku.get(product.sku)!
    return product.formula.map((line, index) => ({
      product_id: productId,
      ingredient_id: ingredientIdBySlug.get(line.ingredient_slug)!,
      amount_per_serving: line.amount_per_serving,
      unit: line.unit,
      form_used: line.form_used ?? null,
      study_dose: line.study_dose,
      is_lead: Boolean(line.is_lead),
      display_order: index,
    }))
  })

  const certificateInputs = CERTIFICATES_DATA.map((cert) => ({
    batch_code: cert.batch_code,
    product_id: productIdBySku.get(cert.product_sku)!,
    tested_at: new Date(cert.tested_at),
    test_results: cert.test_results as unknown as Record<string, unknown>,
    is_demo_data: cert.is_demo_data,
  }))

  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const productGoalSlugBySku = new Map(
    PRODUCTS_DATA.map((p) => [p.sku, p.goal_slug] as const)
  )

  const reviewInputs = REVIEWS_DATA.map((review, index) => {
    const goalSlug = productGoalSlugBySku.get(review.product_sku) ?? null
    const allowedTags = getAllowedReviewTagsForGoal(goalSlug)
    const tagPair = [
      allowedTags[index % allowedTags.length],
      allowedTags[(index + 1) % allowedTags.length],
    ].filter(Boolean)

    return {
      product_id: productIdBySku.get(review.product_sku)!,
      order_id: null,
      line_item_id: null,
      customer_id: null,
      email: null,
      display_name: review.author_label,
      rating: review.rating,
      title: review.title,
      body: review.body,
      tags: tagPair as unknown as Record<string, unknown>,
      status: "published" as const,
      source: "pdp" as const,
      helpful_count: (index * 3) % 14,
      subscribed_months: index % 3 === 0 ? ((index % 6) + 2) : null,
      reviewed_at: new Date(review.reviewed_at),
      is_demo_data: review.is_demo_data,
    }
  })

  const createdFormulaLines = await science.createFormulaLines(formulaLineInputs)
  const createdCertificates = await science.createCertificates(certificateInputs)
  const createdReviews = await reviewService.createReviews(reviewInputs)

  const allProductLinks: Record<string, Record<string, string>>[] = []

  // Product <-> Goal links
  for (const product of PRODUCTS_DATA) {
    const productId = productIdBySku.get(product.sku)!
    const goalSlugs = Array.from(
      new Set([product.goal_slug, ...(product.secondary_goal_slugs ?? [])])
    )
    for (const slug of goalSlugs) {
      const goalId = goalIdBySlug.get(slug)
      if (goalId) {
        allProductLinks.push({
          [Modules.PRODUCT]: { product_id: productId },
          [SCIENCE_MODULE]: { goal_id: goalId },
        })
      }
    }
  }

  // Product <-> FormulaLine links
  for (const line of createdFormulaLines) {
    allProductLinks.push({
      [Modules.PRODUCT]: { product_id: line.product_id },
      [SCIENCE_MODULE]: { formula_line_id: line.id },
    })
  }

  // Product <-> Certificate links
  for (const cert of createdCertificates) {
    allProductLinks.push({
      [Modules.PRODUCT]: { product_id: cert.product_id },
      [SCIENCE_MODULE]: { certificate_id: cert.id },
    })
  }

  // Product <-> Review links
  for (const rev of createdReviews) {
    allProductLinks.push({
      [Modules.PRODUCT]: { product_id: rev.product_id },
      [REVIEW_MODULE]: { review_id: rev.id },
    })
  }

  for (const linkChunk of chunkArray(allProductLinks, 250)) {
    await link.create(linkChunk)
  }

  try {
    const meiliSummary = await syncAllMeilisearchIndexes(container, {
      waitForCompletion: true,
    })
    if (meiliSummary) {
      logger.info(
        `Synced Meilisearch indexes: ${meiliSummary.products} products, ${meiliSummary.ingredients} ingredients, ${meiliSummary.goals} goals.`
      )
    }
  } catch (err) {
    logger.warn(
      `Skipped Meilisearch sync during seed: ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }

  let seededSafetyCount = 0
  if (container.hasRegistration(SAFETY_MODULE)) {
    seededSafetyCount = await seedSafetyInteractionRules(container)
    logger.info(`Seeded ${seededSafetyCount} Safety interaction rules into DB.`)
  }

  const hasQuizModule = container.hasRegistration(QUIZ_MODULE)
  if (hasQuizModule) {
    await seedQuizCatalogAndRules(container)
  } else {
    logger.info(
      `Validated ${INTERACTION_RULES_DATA.length} interaction rules (${seededSafetyCount} seeded) and ${RECOMMENDATION_RULES_DATA.length} recommendation rules in seed-data.`
    )
  }

  const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  const sampleBatches = CERTIFICATES_DATA.slice(0, 3)
    .map((c) => c.batch_code)
    .join(", ")

  logger.info(
    `Halden Health full seed completed in ${elapsedSeconds}s! Sample batch codes: ${sampleBatches}`
  )
  logger.info(`NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=${publishableToken}`)
}
