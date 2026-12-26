/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { GET as getCartPaymentOptions } from "../[id]/payment-options/route"

describe("GET /store/carts/:id/payment-options region & subscription filtering", () => {
  it("returns Stripe + PayPal (including Klarna & Pay Later) for one-time US/UK carts", async () => {
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.QUERY]: asValue({
        async graph() {
          return {
            data: [
              {
                id: "cart_us_1",
                currency_code: "usd",
                region: {
                  id: "reg_us",
                  name: "United States",
                  currency_code: "usd",
                  countries: [{ iso_2: "us" }],
                  payment_providers: [
                    { id: "pp_stripe_stripe" },
                    { id: "pp_paypal_paypal" },
                  ],
                },
                items: [{ id: "li_1", metadata: { purchase_type: "one_time" } }],
              },
            ],
          }
        },
      }),
    })

    const jsonSpy = jest.fn()
    const setHeaderSpy = jest.fn()
    await getCartPaymentOptions(
      { scope: container, params: { id: "cart_us_1" } } as unknown as MedusaRequest,
      { json: jsonSpy, setHeader: setHeaderSpy } as unknown as MedusaResponse
    )

    const body = jsonSpy.mock.calls[0][0]
    expect(body.has_subscription).toBe(false)
    expect(body.region_providers).toEqual(["pp_stripe_stripe", "pp_paypal_paypal"])
    expect(body.methods.map((m: { id: string }) => m.id)).toEqual(
      expect.arrayContaining([
        "stripe_card",
        "stripe_apple_pay",
        "stripe_google_pay",
        "stripe_link",
        "stripe_klarna",
        "paypal_wallet",
        "paypal_paylater",
      ])
    )
    expect(body.hidden_methods).toHaveLength(0)
  })

  it("hides Klarna and PayPal Pay Later with plain-language reasons for subscription carts", async () => {
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.QUERY]: asValue({
        async graph() {
          return {
            data: [
              {
                id: "cart_uk_sub",
                currency_code: "gbp",
                region: {
                  id: "reg_uk",
                  name: "United Kingdom",
                  currency_code: "gbp",
                  countries: [{ iso_2: "gb" }],
                  payment_providers: [
                    { id: "pp_stripe_stripe" },
                    { id: "pp_paypal_paypal" },
                  ],
                },
                items: [
                  { id: "li_1", metadata: { purchase_type: "subscription" } },
                ],
              },
            ],
          }
        },
      }),
    })

    const jsonSpy = jest.fn()
    await getCartPaymentOptions(
      { scope: container, params: { id: "cart_uk_sub" } } as unknown as MedusaRequest,
      { json: jsonSpy, setHeader: jest.fn() } as unknown as MedusaResponse
    )

    const body = jsonSpy.mock.calls[0][0]
    expect(body.has_subscription).toBe(true)
    expect(body.methods.every((m: { supports_subscription: boolean }) => m.supports_subscription)).toBe(true)
    expect(body.hidden_methods.map((m: { id: string }) => m.id)).toEqual([
      "stripe_klarna",
      "paypal_paylater",
    ])
    expect(body.hidden_methods[0].hidden_reason).toMatch(/Klarna/i)
    expect(body.hidden_methods[1].hidden_reason).toMatch(/Pay Later/i)
  })

  it("maps India carts to Razorpay and explains why UPI is hidden for subscription carts", async () => {
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.QUERY]: asValue({
        async graph() {
          return {
            data: [
              {
                id: "cart_in_sub",
                currency_code: "inr",
                region: {
                  id: "reg_in",
                  name: "India (Demo)",
                  currency_code: "inr",
                  countries: [{ iso_2: "in" }],
                  payment_providers: [{ id: "pp_razorpay_razorpay" }],
                },
                items: [
                  { id: "li_1", metadata: { purchase_type: "subscription" } },
                ],
              },
            ],
          }
        },
      }),
    })

    const jsonSpy = jest.fn()
    await getCartPaymentOptions(
      { scope: container, params: { id: "cart_in_sub" } } as unknown as MedusaRequest,
      { json: jsonSpy, setHeader: jest.fn() } as unknown as MedusaResponse
    )

    const body = jsonSpy.mock.calls[0][0]
    expect(body.region_providers).toEqual(["pp_razorpay_razorpay"])
    expect(body.methods.map((m: { id: string }) => m.id)).toEqual([
      "razorpay_card",
    ])
    expect(
      body.hidden_methods.find((m: { id: string }) => m.id === "razorpay_upi")
        ?.hidden_reason
    ).toMatch(/UPI/i)
  })

  it("returns every provider linked on the region without restricting gateways to one country", async () => {
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.QUERY]: asValue({
        async graph() {
          return {
            data: [
              {
                id: "cart_in_all",
                currency_code: "inr",
                region: {
                  id: "reg_in",
                  name: "India (Demo)",
                  currency_code: "inr",
                  countries: [{ iso_2: "in" }],
                  payment_providers: [
                    { id: "pp_stripe_stripe" },
                    { id: "pp_paypal_paypal" },
                    { id: "pp_razorpay_razorpay" },
                  ],
                },
                items: [{ id: "li_1", metadata: { purchase_type: "one_time" } }],
              },
            ],
          }
        },
      }),
    })

    const jsonSpy = jest.fn()
    await getCartPaymentOptions(
      { scope: container, params: { id: "cart_in_all" } } as unknown as MedusaRequest,
      { json: jsonSpy, setHeader: jest.fn() } as unknown as MedusaResponse
    )

    const body = jsonSpy.mock.calls[0][0]
    expect(body.region_providers).toEqual([
      "pp_stripe_stripe",
      "pp_paypal_paypal",
      "pp_razorpay_razorpay",
    ])
    expect(body.methods.map((m: { id: string }) => m.id)).toEqual(
      expect.arrayContaining(["stripe_card", "paypal_wallet", "razorpay_card"])
    )
  })
})
