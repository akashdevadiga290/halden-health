/// <reference types="jest" />
import { createHmac } from "crypto"
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { POST as postShippoWebhook } from "../../../api/hooks/fulfillment/shippo/route"
import { INTEGRATION_MODULE } from "../../integration"
import { PRIVACY_MODULE } from "../../privacy"
import ShippoFulfillmentProviderService from "../service"

describe("Shippo fulfillment provider and tracking webhook", () => {
  it("calculates live shipping rates via Shippo and creates labels via /transactions/", async () => {
    const provider = new ShippoFulfillmentProviderService(
      {},
      {
        apiKey: "shippo_test_key_123",
        fetchImpl: async (url) => {
          if (url.endsWith("/shipments/")) {
            return new Response(
              JSON.stringify({
                object_id: "ship_123",
                rates: [
                  {
                    object_id: "rate_std",
                    provider: "USPS",
                    servicelevel: { name: "Ground Advantage", token: "usps_ground_advantage" },
                    amount: "5.45",
                    currency: "USD",
                  },
                  {
                    object_id: "rate_exp",
                    provider: "USPS",
                    servicelevel: { name: "Priority Express", token: "usps_priority_express" },
                    amount: "22.90",
                    currency: "USD",
                  },
                ],
              }),
              { status: 200 }
            )
          }
          return new Response(
            JSON.stringify({
              object_id: "tx_789",
              status: "SUCCESS",
              tracking_number: "9400111899223344556677",
              tracking_url_provider: "https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223344556677",
              label_url: "https://deliver.goshippo.com/label_789.pdf",
            }),
            { status: 200 }
          )
        },
      }
    )

    const stdPrice = await provider.calculatePrice(
      { id: "shippo_standard", service_tier: "standard" },
      {},
      {
        currency_code: "usd",
        shipping_address: {
          country_code: "us",
          province: "tx",
          postal_code: "78701",
          city: "Austin",
          address_1: "100 Main St",
        },
        items: [{ quantity: 2 }],
      } as never
    )
    expect(stdPrice).toEqual({
      calculated_amount: 5.45,
      is_calculated_price_tax_inclusive: false,
    })

    const expPrice = await provider.calculatePrice(
      { id: "shippo_express", service_tier: "express" },
      {},
      {
        currency_code: "usd",
        shipping_address: { country_code: "us", postal_code: "78701" },
        items: [{ quantity: 1 }],
      } as never
    )
    expect(expPrice.calculated_amount).toBe(22.9)

    const created = await provider.createFulfillment(
      { shippo_rate_id: "rate_std" },
      [{ quantity: 1 }],
      { id: "ord_1", currency_code: "usd" },
      { id: "ful_1" }
    )
    expect(created.data).toMatchObject({
      shippo_transaction_id: "tx_789",
      tracking_number: "9400111899223344556677",
    })
    expect(created.labels[0]).toMatchObject({
      tracking_number: "9400111899223344556677",
      label_url: "https://deliver.goshippo.com/label_789.pdf",
    })
  })

  it("logs a warning and falls back to flat-rate shipping on Shippo API timeout", async () => {
    const warnSpy = jest.fn()
    const provider = new ShippoFulfillmentProviderService(
      {
        logger: {
          warn: warnSpy,
          info: jest.fn(),
          error: jest.fn(),
          debug: jest.fn(),
        } as never,
      },
      {
        apiKey: "shippo_test_timeout",
        timeoutMs: 100,
        fetchImpl: async () => {
          throw new Error("The operation was aborted due to timeout")
        },
      }
    )

    const fallback = await provider.calculatePrice(
      { id: "shippo_standard" },
      {},
      {
        currency_code: "gbp",
        shipping_address: { country_code: "gb", postal_code: "EC1A 1BB" },
        items: [{ quantity: 1 }],
      } as never
    )

    expect(warnSpy).toHaveBeenCalled()
    expect(fallback).toEqual({
      calculated_amount: 5,
      is_calculated_price_tax_inclusive: false,
    })
  })

  it("verifies signature and updates fulfillment tracking on POST /hooks/fulfillment/shippo", async () => {
    const prevSecret = process.env.SHIPPO_WEBHOOK_SECRET
    process.env.SHIPPO_WEBHOOK_SECRET = "shippo_sec_123"

    try {
      const updatedCalls: Array<{ id: string; payload: Record<string, unknown> }> = []
      const logs: Array<Record<string, unknown>> = []
      const audits: Array<Record<string, unknown>> = []

      let fulfillmentRow: Record<string, unknown> = {
        id: "ful_1",
        shipped_at: null,
        delivered_at: null,
        data: { tracking_number: "9400111899223344556677" },
        labels: [{ tracking_number: "9400111899223344556677" }],
      }

      const container = createMedusaContainer()
      container.register({
        [Modules.FULFILLMENT]: asValue({
          async retrieveFulfillment() {
            return fulfillmentRow
          },
          async listFulfillments() {
            return [fulfillmentRow]
          },
          async updateFulfillment(id: string, payload: Record<string, unknown>) {
            updatedCalls.push({ id, payload })
            fulfillmentRow = { ...fulfillmentRow, ...payload }
            return fulfillmentRow
          },
        }),
        [INTEGRATION_MODULE]: asValue({
          async createIntegrationLogs(entry: Record<string, unknown>) {
            logs.push(entry)
            return entry
          },
        }),
        [PRIVACY_MODULE]: asValue({
          async createAuditLogs(entry: Record<string, unknown>) {
            audits.push(entry)
            return entry
          },
        }),
        [ContainerRegistrationKeys.LOGGER]: asValue({
          warn: jest.fn(),
          info: jest.fn(),
          error: jest.fn(),
        }),
      })

      const bodyObj = {
        event: "track_updated",
        data: {
          tracking_number: "9400111899223344556677",
          metadata: JSON.stringify({ fulfillment_id: "ful_1" }),
          tracking_status: {
            status: "DELIVERED",
            status_details: "Delivered to porch",
            status_date: "2026-12-11T11:00:00.000Z",
          },
        },
      }
      const rawBody = Buffer.from(JSON.stringify(bodyObj))
      const sig = createHmac("sha256", "shippo_sec_123")
        .update(rawBody)
        .digest("hex")

      // Bad signature rejects 401
      const statusSpy1 = jest.fn().mockReturnThis()
      const jsonSpy1 = jest.fn()
      await postShippoWebhook(
        {
          scope: container,
          headers: { "x-shippo-signature": "bad_sig" },
          body: bodyObj,
          rawBody,
        } as unknown as MedusaRequest,
        { status: statusSpy1, json: jsonSpy1 } as unknown as MedusaResponse
      )
      expect(statusSpy1).toHaveBeenCalledWith(401)

      // Valid signature updates fulfillment, writes IntegrationLog and AuditLog, and deduplicates replay
      for (let i = 0; i < 2; i++) {
        const jsonSpy = jest.fn()
        await postShippoWebhook(
          {
            scope: container,
            headers: { "x-shippo-signature": sig },
            body: bodyObj,
            rawBody,
          } as unknown as MedusaRequest,
          { json: jsonSpy, status: jest.fn().mockReturnThis() } as unknown as MedusaResponse
        )
        expect(jsonSpy.mock.calls[0][0].tracking_status).toBe("DELIVERED")
      }

      expect(updatedCalls).toHaveLength(1)
      expect(updatedCalls[0].payload).toMatchObject({
        data: expect.objectContaining({
          tracking_status: "DELIVERED",
        }),
      })
      expect(logs).toHaveLength(2)
      expect(audits).toHaveLength(1)
    } finally {
      process.env.SHIPPO_WEBHOOK_SECRET = prevSecret
    }
  })
})
