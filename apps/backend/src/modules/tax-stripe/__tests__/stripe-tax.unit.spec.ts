/// <reference types="jest" />
import type {
  ItemTaxCalculationLine,
  ShippingTaxCalculationLine,
  TaxCalculationContext,
} from "@medusajs/framework/types"
import StripeTaxProviderService from "../service"

/**
 * Builds sample item, shipping, and regional address fixtures for tax calculation tests.
 */
function createTaxFixtures(
  countryCode: string,
  currencyCode: string,
  provinceCode?: string
) {
  const itemLines: ItemTaxCalculationLine[] = [
    {
      line_item: {
        id: "li_1",
        product_id: "prod_1",
        quantity: 2,
        unit_price: 28,
        currency_code: currencyCode,
      },
      rates: [
        {
          id: "txr_fallback",
          rate: countryCode === "gb" ? 20 : countryCode === "in" ? 18 : 8,
          code: `${countryCode.toUpperCase()}_DEFAULT`,
          name: `${countryCode.toUpperCase()} Fallback`,
          metadata: null,
          tax_region_id: "txreg_1",
          is_combinable: false,
          is_default: true,
          created_at: new Date(),
          updated_at: new Date(),
          deleted_at: null,
          created_by: null,
        },
      ],
    },
  ]

  const shippingLines: ShippingTaxCalculationLine[] = [
    {
      shipping_line: {
        id: "ship_1",
        shipping_option_id: "so_1",
        unit_price: 6,
        currency_code: currencyCode,
      },
      rates: [],
    },
  ]

  const context: TaxCalculationContext = {
    address: {
      country_code: countryCode,
      province_code: provinceCode,
      postal_code: countryCode === "gb" ? "EC1A 1BB" : countryCode === "in" ? "400001" : "78701",
    },
  }

  return { itemLines, shippingLines, context }
}

describe("Stripe Tax provider (US sales tax, UK VAT, India GST, and fallback)", () => {
  it("calls Stripe Tax Calculations API for US sales tax, UK VAT, and India GST", async () => {
    const scenarios = [
      {
        country: "us",
        province: "tx",
        currency: "usd",
        pct: "8.25",
        name: "Texas Sales Tax",
        taxType: "sales_tax",
        amountTax: 462,
      },
      {
        country: "gb",
        province: undefined,
        currency: "gbp",
        pct: "20.0",
        name: "UK Standard VAT",
        taxType: "vat",
        amountTax: 1120,
      },
      {
        country: "in",
        province: "mh",
        currency: "inr",
        pct: "18.0",
        name: "India GST",
        taxType: "gst",
        amountTax: 1008,
      },
    ]

    for (const s of scenarios) {
      const capturedBodies: string[] = []
      const provider = new StripeTaxProviderService(
        {},
        {
          apiKey: "sk_test_halden_live_mock",
          fetchImpl: async (_url, init) => {
            capturedBodies.push(String(init?.body ?? ""))
            return new Response(
              JSON.stringify({
                id: `taxcalc_${s.country}`,
                currency: s.currency,
                tax_amount_exclusive: s.amountTax,
                tax_amount_inclusive: 0,
                line_items: {
                  data: [
                    {
                      reference: "li_1",
                      amount: 5600,
                      amount_tax: s.amountTax,
                      tax_breakdown: [
                        {
                          amount: s.amountTax,
                          tax_rate_details: {
                            display_name: s.name,
                            percentage_decimal: s.pct,
                            country: s.country.toUpperCase(),
                            tax_type: s.taxType,
                          },
                        },
                      ],
                    },
                  ],
                },
                shipping_cost: {
                  amount: 600,
                  amount_tax: Math.round(6 * Number(s.pct)),
                  tax_breakdown: [
                    {
                      amount: Math.round(6 * Number(s.pct)),
                      tax_rate_details: {
                        display_name: s.name,
                        percentage_decimal: s.pct,
                        tax_type: s.taxType,
                      },
                    },
                  ],
                },
              }),
              { status: 200 }
            )
          },
        }
      )

      const fixtures = createTaxFixtures(s.country, s.currency, s.province)
      const lines = await provider.getTaxLines(
        fixtures.itemLines,
        fixtures.shippingLines,
        fixtures.context
      )

      expect(capturedBodies[0]).toContain(
        `customer_details%5Baddress%5D%5Bcountry%5D=${s.country.toUpperCase()}`
      )
      expect(lines).toHaveLength(2)
      expect(lines[0]).toMatchObject({
        line_item_id: "li_1",
        rate: Number(s.pct),
        name: s.name,
        provider_id: "stripe-tax",
      })
      expect(lines[1]).toMatchObject({
        shipping_line_id: "ship_1",
        rate: Number(s.pct),
        provider_id: "stripe-tax",
      })
    }
  })

  it("logs a warning and falls back to configured tax rates when Stripe Tax times out or key is missing", async () => {
    const warnSpy = jest.fn()
    const logger = {
      warn: warnSpy,
      info: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }

    const timeoutProvider = new StripeTaxProviderService(
      { logger: logger as never },
      {
        apiKey: "sk_test_halden_timeout",
        timeoutMs: 250,
        fetchImpl: async () => {
          throw new Error("The operation timed out")
        },
      }
    )

    const gbFixtures = createTaxFixtures("gb", "gbp")
    const fallbackLines = await timeoutProvider.getTaxLines(
      gbFixtures.itemLines,
      gbFixtures.shippingLines,
      gbFixtures.context
    )

    expect(warnSpy).toHaveBeenCalled()
    expect(fallbackLines).toEqual([
      expect.objectContaining({
        line_item_id: "li_1",
        rate: 20,
        rate_id: "txr_fallback",
      }),
    ])
  })
})
