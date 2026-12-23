/**
 * Recorded third-party sandbox API responses used by adapter contract tests in CI.
 */
export const SANDBOX_RECORDED_RESPONSES = {
  stripe: {
    paymentMethodsList: {
      object: "list",
      data: [{ id: "pm_card_visa_sandbox_1", type: "card" }],
      has_more: false,
    },
    paymentMethodDetach: {
      id: "pm_card_visa_sandbox_1",
      object: "payment_method",
      customer: null,
    },
    balanceProbe: {
      object: "balance",
      livemode: false,
      available: [{ amount: 0, currency: "usd" }],
    },
  },
  paypal: {
    oauthToken: {
      scope: "https://uri.paypal.com/services/payments/payment/authcapture",
      access_token: "A21AAI_sandbox_recorded_token",
      token_type: "Bearer",
      app_id: "APP-80W284485P519543T",
      expires_in: 32400,
    },
    createOrderApproved: {
      id: "5O190127TN364715T",
      status: "CREATED",
      links: [
        {
          href: "https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T",
          rel: "approve",
          method: "GET",
        },
      ],
    },
    captureOrderCompleted: {
      id: "5O190127TN364715T",
      status: "COMPLETED",
      purchase_units: [
        {
          payments: {
            captures: [
              {
                id: "2GG279541U471931P",
                status: "COMPLETED",
                amount: { currency_code: "USD", value: "38.00" },
              },
            ],
          },
        },
      ],
      payment_source: {
        paypal: {
          email_address: "buyer@sandbox.paypal.com",
          attributes: {
            vault: { id: "vault_tok_sandbox_99", status: "VAULTED" },
          },
        },
      },
    },
  },
  razorpay: {
    createOrder: {
      id: "order_SbxRzp123456",
      entity: "order",
      amount: 320000,
      amount_paid: 0,
      amount_due: 320000,
      currency: "INR",
      receipt: "halden_sub_1",
      status: "created",
    },
    capturePayment: {
      id: "pay_SbxRzp999",
      entity: "payment",
      amount: 320000,
      currency: "INR",
      status: "captured",
      order_id: "order_SbxRzp123456",
      method: "card",
    },
    ordersListProbe: {
      entity: "collection",
      count: 1,
      items: [{ id: "order_SbxRzp123456" }],
    },
  },
  stripeTax: {
    usCalculation: {
      id: "taxcalc_1SbxHaldenUS",
      object: "tax.calculation",
      currency: "usd",
      tax_amount_exclusive: 314,
      tax_amount_inclusive: 0,
      line_items: {
        object: "list",
        data: [
          {
            id: "tax_li_1",
            reference: "li_sleep_1",
            amount: 3800,
            amount_tax: 314,
            tax_breakdown: [
              {
                amount: 314,
                taxability_reason: "standard_rated",
                tax_rate_details: {
                  display_name: "TX Sales Tax",
                  percentage_decimal: "8.25",
                  country: "US",
                  tax_type: "sales_tax",
                },
              },
            ],
          },
        ],
      },
      shipping_cost: {
        amount: 600,
        amount_tax: 0,
        tax_breakdown: [
          {
            amount: 0,
            tax_rate_details: {
              display_name: "Shipping",
              percentage_decimal: "0",
              tax_type: "sales_tax",
            },
          },
        ],
      },
    },
    taxSettingsProbe: {
      object: "tax.settings",
      status: "active",
    },
  },
  shippo: {
    shipmentWithRates: {
      object_id: "ship_sbx_halden_1",
      rates: [
        {
          object_id: "rate_ground_1",
          provider: "USPS",
          servicelevel: { name: "Ground Advantage", token: "usps_ground_advantage" },
          amount: "5.45",
          currency: "USD",
          estimated_days: 3,
        },
        {
          object_id: "rate_priority_2",
          provider: "USPS",
          servicelevel: { name: "Priority Mail Express", token: "usps_priority_express" },
          amount: "24.50",
          currency: "USD",
          estimated_days: 1,
        },
      ],
    },
    transactionLabel: {
      object_id: "tx_sbx_halden_1",
      status: "SUCCESS",
      tracking_number: "9400111206213849281722",
      tracking_url_provider:
        "https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111206213849281722",
      label_url: "https://deliver.goshippo.com/mock-label-sbx.pdf",
    },
    addressesProbe: {
      results: [{ object_id: "addr_sbx_1" }],
    },
  },
  resend: {
    emailAccepted: {
      id: "re_49x9w1a_sandbox_msg",
    },
    domainsProbe: {
      data: [{ id: "dom_sbx_1", name: "haldenhealth.local", status: "verified" }],
    },
  },
  places: {
    autocompleteSuccess: {
      suggestions: [
        {
          placePrediction: {
            placeId: "ChIJLwPMoJm1RIYRetVp1EtGm10",
            text: { text: "100 Congress Ave, Austin, TX 78701, USA" },
            structuredFormat: {
              mainText: { text: "100 Congress Ave" },
              secondaryText: { text: "Austin, TX 78701, USA" },
            },
          },
        },
      ],
    },
    placeDetailsSuccess: {
      id: "ChIJLwPMoJm1RIYRetVp1EtGm10",
      formattedAddress: "100 Congress Ave, Austin, TX 78701, USA",
      addressComponents: [
        { longText: "100", shortText: "100", types: ["street_number"] },
        { longText: "Congress Ave", shortText: "Congress Ave", types: ["route"] },
        { longText: "Austin", shortText: "Austin", types: ["locality"] },
        {
          longText: "Texas",
          shortText: "TX",
          types: ["administrative_area_level_1"],
        },
        { longText: "78701", shortText: "78701", types: ["postal_code"] },
        { longText: "United States", shortText: "US", types: ["country"] },
      ],
    },
  },
  meilisearch: {
    health: { status: "available" },
    taskEnqueued: {
      taskUid: 42,
      indexUid: "products",
      status: "enqueued",
      type: "documentAdditionOrUpdate",
    },
    searchProducts: {
      hits: [{ id: "prod_slp_01", title: "Magnesium Glycinate 400", handle: "magnesium-glycinate-400" }],
      query: "magnesium",
      processingTimeMs: 4,
      limit: 20,
      offset: 0,
      estimatedTotalHits: 1,
    },
  },
  sanity: {
    mutateSuccess: {
      transactionId: "tx_sanity_sbx_1",
      results: [
        { id: "product-prod_slp_01", operation: "createIfNotExists" },
        { id: "product-prod_slp_01", operation: "patch" },
      ],
    },
    queryProbe: {
      result: "product-prod_slp_01",
    },
  },
} as const
