import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createStoresWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  updateRegionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"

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
  const currentCurrencies = (store.supported_currencies ?? []).flatMap(
    (entry) =>
      entry?.currency_code
        ? [
            {
              currency_code: entry.currency_code,
              is_default: Boolean(entry.is_default),
            },
          ]
        : []
  )

  const existingCodes = new Set<string>(
    currentCurrencies.map((entry) => entry.currency_code.toLowerCase())
  )

  const mergedCurrencies = [
    ...currentCurrencies,
    ...HALDEN_CURRENCIES.filter(
      (currency) => !existingCodes.has(currency.currency_code)
    ).map((currency) => ({
      currency_code: currency.currency_code,
      is_default: existingCodes.size === 0 ? currency.is_default : false,
    })),
  ]

  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: {
        name: "Halden Health",
        supported_currencies: mergedCurrencies,
      },
    },
  })
}

/**
 * Ensures United States (USD), United Kingdom (GBP), and India Demo (INR) regions exist.
 * Moves country assignments if the initial starter seed already claimed them.
 */
async function ensureRegions(container: ExecArgs["container"]) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: existingRegions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "currency_code", "countries.iso_2"],
  })

  for (const spec of HALDEN_REGIONS) {
    const alreadyExists = existingRegions.some(
      (region) =>
        region.name === spec.name ||
        region.currency_code?.toLowerCase() === spec.currency_code
    )

    if (alreadyExists) {
      continue
    }

    for (const region of existingRegions) {
      const assignedCountries: string[] = (region.countries ?? [])
        .map((country) => country?.iso_2?.toLowerCase())
        .filter((iso): iso is string => Boolean(iso))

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
            payment_providers: ["pp_system_default"],
          },
        ],
      },
    })
  }
}

/**
 * Ensures a publishable API key exists, links it to the sales channel, and returns its token.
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
        .map((channel) => channel?.id)
        .filter((id): id is string => Boolean(id))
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
 * Base idempotent seed hook for Halden Health.
 * Creates core regions, currencies, sales channel, and prints the publishable API key.
 * The full 40-product and science dataset plugs into this hook in a later phase.
 */
export default async function seedHaldenBase({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  logger.info("Running Halden Health base seed...")

  const salesChannel = await ensureSalesChannel(container)
  await ensureStoreCurrencies(container, salesChannel.id)
  await ensureRegions(container)
  const publishableToken = await ensurePublishableApiKey(
    container,
    salesChannel.id
  )

  logger.info("Halden Health base seed complete.")
  logger.info(`NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=${publishableToken}`)
}
