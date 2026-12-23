/// <reference types="jest" />
import PayPalPaymentProviderService from "../service"

describe("PayPal Orders v2 & Vaulting payment provider", () => {
  it("initiates one-time PayPal & Pay Later orders, captures vaulted token on authorize, and runs full/partial refunds", async () => {
    const requests: Array<{ url: string; method: string; body?: unknown }> = []

    const provider = new PayPalPaymentProviderService(
      {},
      {
        clientId: "paypal_sandbox_id",
        clientSecret: "paypal_sandbox_secret",
        sandbox: true,
        fetchImpl: async (url, init) => {
          const parsedBody =
            typeof init?.body === "string" && init.body.startsWith("{")
              ? JSON.parse(init.body)
              : init?.body
          requests.push({
            url,
            method: init?.method ?? "GET",
            body: parsedBody,
          })

          if (url.endsWith("/v1/oauth2/token")) {
            return new Response(
              JSON.stringify({ access_token: "pp_tok_1", expires_in: 3600 }),
              { status: 200 }
            )
          }

          if (url.endsWith("/v2/checkout/orders")) {
            return new Response(
              JSON.stringify({
                id: "PP_ORDER_123",
                status: "CREATED",
                links: [
                  {
                    rel: "approve",
                    href: "https://www.sandbox.paypal.com/checkoutnow?token=PP_ORDER_123",
                  },
                ],
              }),
              { status: 201 }
            )
          }

          if (url.endsWith("/v2/checkout/orders/PP_ORDER_123")) {
            return new Response(
              JSON.stringify({
                id: "PP_ORDER_123",
                status: "APPROVED",
              }),
              { status: 200 }
            )
          }

          if (url.endsWith("/v2/checkout/orders/PP_ORDER_123/capture")) {
            return new Response(
              JSON.stringify({
                id: "PP_ORDER_123",
                status: "COMPLETED",
                payment_source: {
                  paypal: {
                    email_address: "buyer@halden.demo",
                    attributes: {
                      vault: {
                        id: "vault_tok_987",
                        status: "VAULTED",
                      },
                    },
                  },
                },
                purchase_units: [
                  {
                    payments: {
                      captures: [
                        {
                          id: "CAP_999",
                          status: "COMPLETED",
                          amount: { currency_code: "USD", value: "48.00" },
                        },
                      ],
                    },
                  },
                ],
              }),
              { status: 201 }
            )
          }

          if (url.endsWith("/v2/payments/captures/CAP_999/refund")) {
            return new Response(
              JSON.stringify({
                id: "REF_555",
                status: "COMPLETED",
                amount: { currency_code: "USD", value: "12.00" },
              }),
              { status: 201 }
            )
          }

          return new Response("{}", { status: 404 })
        },
      }
    )

    // 1. Subscription checkout with vaulting consent
    const initiated = await provider.initiatePayment({
      amount: 48,
      currency_code: "usd",
      data: {
        session_id: "payses_1",
        store_in_vault: true,
        funding_source: "paylater",
      },
    })

    expect(initiated.id).toBe("PP_ORDER_123")
    expect(initiated.data?.approval_url).toContain("PP_ORDER_123")
    const createBody = requests.find((r) => r.url.endsWith("/v2/checkout/orders"))
      ?.body as Record<string, unknown>
    expect(
      (
        createBody.payment_source as {
          paypal: { attributes: { vault: { store_in_vault: string } } }
        }
      ).paypal.attributes.vault.store_in_vault
    ).toBe("ON_SUCCESS")

    // 2. Authorize & capture extracts capture_id and vaulted payment token
    const authorized = await provider.authorizePayment({
      data: initiated.data,
    })
    expect(authorized.status).toBe("captured")
    expect(authorized.data).toMatchObject({
      capture_id: "CAP_999",
      vault_id: "vault_tok_987",
      saved_payment_method_token: "vault_tok_987",
    })

    // 3. Partial refund from Medusa admin
    const refunded = await provider.refundPayment({
      amount: 12,
      data: authorized.data,
    })
    expect(refunded.data).toMatchObject({
      last_refund_id: "REF_555",
      last_refund_status: "COMPLETED",
      last_refund_amount: "12.00",
    })

    // 4. Subsequent subscription renewal using vaulted token directly
    await provider.initiatePayment({
      amount: 48,
      currency_code: "usd",
      data: {
        off_session: true,
        vault_id: "vault_tok_987",
      },
    })
    const offSessionReq = requests.filter((r) =>
      r.url.endsWith("/v2/checkout/orders")
    )[1].body as { payment_source: { token: { id: string; type: string } } }
    expect(offSessionReq.payment_source.token).toEqual({
      id: "vault_tok_987",
      type: "PAYMENT_METHOD_TOKEN",
    })
  })
})
