import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Select,
  Switch,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import { adminScienceFetch } from "../../_lib/science-api"

type AdapterStatusRow = {
  id: string
  name: string
  category: string
  configured: boolean
  webhook_secret_configured: boolean | null
  status: "healthy" | "configured" | "degraded" | "fallback_only"
  timeout_ms: number
  max_attempts: number
  backoff_strategy: string
  fallback_summary: string
  webhook_endpoint: string | null
  last_webhook: {
    supports_webhooks: boolean
    received_at: string | null
    event_type: string | null
    status: string | null
    external_event_id: string | null
  }
  activity_counts: {
    success: number
    failed: number
    skipped: number
  }
  last_activity_at: string | null
  last_error: string | null
  live_probe: {
    checked: boolean
    reachable: boolean | null
    latency_ms: number | null
    detail: string
  }
}

type PaymentProviderKey = "stripe" | "paypal" | "razorpay"

type IntegrationStatusPayload = {
  adapters?: AdapterStatusRow[]
  payment_provider_toggles?: Record<PaymentProviderKey, boolean>
  integrations: {
    sanity: {
      configured: boolean
      project_id: string | null
      dataset: string
      api_version: string
      has_write_token: boolean
      studio_url: string
      counts: {
        success: number
        failed: number
        skipped: number
      }
    }
  }
  logs: Array<{
    id: string
    provider: string
    operation: string
    entity_type: string
    entity_id: string
    status: "success" | "failed" | "skipped"
    attempts: number
    error_message: string | null
    synced_at: string
  }>
  count: number
}

/**
 * Renders status badge color for an integration adapter health state.
 */
function adapterStatusColor(
  status: AdapterStatusRow["status"]
): "green" | "blue" | "orange" | "red" {
  switch (status) {
    case "healthy":
      return "green"
    case "configured":
      return "blue"
    case "degraded":
      return "red"
    default:
      return "orange"
  }
}

/**
 * Formats status label text for operators and demos.
 */
function adapterStatusLabel(status: AdapterStatusRow["status"]): string {
  switch (status) {
    case "healthy":
      return "Healthy"
    case "configured":
      return "Configured"
    case "degraded":
      return "Degraded"
    default:
      return "Not Configured"
  }
}

/**
 * Checks whether an adapter row represents a payment gateway that can be toggled globally.
 */
function isToggleablePaymentAdapter(
  id: string
): id is PaymentProviderKey {
  return id === "stripe" || id === "paypal" || id === "razorpay"
}

/**
 * Medusa Admin Integrations page displaying health status & last webhook for all 9 external
 * adapters (Stripe, PayPal, Razorpay, Stripe Tax, Shippo, Resend, Places, Meilisearch, Sanity),
 * plus Sanity catalog sync controls and execution logs.
 */
const IntegrationsAdminPage = () => {
  const [payload, setPayload] = useState<IntegrationStatusPayload | null>(null)
  const [providerFilter, setProviderFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [loading, setLoading] = useState(true)
  const [probing, setProbing] = useState(false)
  const [runningBackfill, setRunningBackfill] = useState(false)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [togglingProvider, setTogglingProvider] =
    useState<PaymentProviderKey | null>(null)

  /**
   * Loads all 9 integration adapter statuses, last webhooks, and filtered logs.
   */
  const loadIntegrations = useCallback(
    async (withLiveProbe = false) => {
      if (withLiveProbe) {
        setProbing(true)
      } else {
        setLoading(true)
      }
      try {
        const qs = new URLSearchParams({ limit: "50" })
        if (providerFilter !== "all") {
          qs.set("provider", providerFilter)
        }
        if (statusFilter !== "all") {
          qs.set("status", statusFilter)
        }
        if (withLiveProbe) {
          qs.set("probe", "true")
        }
        const res = await adminScienceFetch<IntegrationStatusPayload>(
          `/admin/integrations?${qs.toString()}`
        )
        setPayload(res)
        if (withLiveProbe) {
          toast.success("Completed live connection probes across configured adapters.")
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to load Integrations"
        )
      } finally {
        setLoading(false)
        setProbing(false)
      }
    },
    [providerFilter, statusFilter]
  )

  useEffect(() => {
    void loadIntegrations(false)
  }, [loadIntegrations])

  /**
   * Triggers a full Medusa-to-Sanity backfill across all catalog products.
   */
  const handleBackfill = async () => {
    setRunningBackfill(true)
    try {
      const res = await adminScienceFetch<{
        result: {
          configured: boolean
          synced: number
          deleted: number
          failed: number
        }
      }>("/admin/integrations/sanity/sync", {
        method: "POST",
        body: JSON.stringify({}),
      })

      if (!res.result.configured) {
        toast.warning(
          "Sanity is not configured yet. Set SANITY_PROJECT_ID and SANITY_API_WRITE_TOKEN in apps/backend/.env."
        )
      } else if (res.result.failed > 0) {
        toast.error(
          `Backfill completed with ${res.result.failed} failed product(s). See log below.`
        )
      } else {
        toast.success(
          `Backfill complete: ${res.result.synced} synced, ${res.result.deleted} deleted.`
        )
      }
      await loadIntegrations(false)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Sanity backfill failed"
      )
    } finally {
      setRunningBackfill(false)
    }
  }

  /**
   * Retries a single failed Sanity sync log entry.
   */
  const handleRetryLog = async (logId: string) => {
    setRetryingId(logId)
    try {
      const res = await adminScienceFetch<{
        result: { configured: boolean; synced: number; failed: number }
      }>(`/admin/integrations/sanity/logs/${encodeURIComponent(logId)}/retry`, {
        method: "POST",
      })

      if (!res.result.configured) {
        toast.warning(
          "Sanity credentials are still unset in apps/backend/.env."
        )
      } else if (res.result.failed > 0) {
        toast.error("Retry failed; error logged below.")
      } else {
        toast.success("Retry succeeded.")
      }
      await loadIntegrations(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed")
    } finally {
      setRetryingId(null)
    }
  }

  /**
   * Enables or disables a payment provider globally across all Medusa regions.
   */
  const handleTogglePaymentProvider = async (
    provider: PaymentProviderKey,
    enabled: boolean,
    label: string
  ) => {
    setTogglingProvider(provider)
    try {
      await adminScienceFetch<{
        provider: PaymentProviderKey
        enabled: boolean
        regions_updated: number
        payment_provider_toggles: Record<PaymentProviderKey, boolean>
      }>("/admin/integrations/payment-providers", {
        method: "POST",
        body: JSON.stringify({ provider, enabled }),
      })
      toast.success(
        enabled
          ? `${label} enabled for all regions.`
          : `${label} disabled for all regions.`
      )
      await loadIntegrations(false)
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : `Failed to update ${label} availability`
      )
    } finally {
      setTogglingProvider(null)
    }
  }

  const sanity = payload?.integrations.sanity
  const adapters = payload?.adapters ?? []
  const paymentToggles = payload?.payment_provider_toggles
  const logs = payload?.logs ?? []

  return (
    <Container className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Heading level="h1">Integrations &amp; Connection Health</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Real-time status, last received webhook, timeout/backoff resilience,
            and documented fallbacks for all 9 external services.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            disabled={probing}
            onClick={() => void loadIntegrations(true)}
          >
            {probing ? "Checking Live..." : "Check Live Connections"}
          </Button>
          {sanity?.studio_url ? (
            <a href={sanity.studio_url} target="_blank" rel="noopener noreferrer">
              <Button size="small" variant="secondary" type="button">
                Open Sanity Studio
              </Button>
            </a>
          ) : null}
        </div>
      </div>

      <div className="space-y-3">
        <Heading level="h2">External Service Connections (9)</Heading>
        {loading && adapters.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">
            Loading adapter status...
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Service</Table.HeaderCell>
                <Table.HeaderCell>Enabled</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Last Webhook Received</Table.HeaderCell>
                <Table.HeaderCell>Timeout &amp; Retries</Table.HeaderCell>
                <Table.HeaderCell>Documented Fallback</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {adapters.map((adapter) => (
                <Table.Row key={adapter.id}>
                  <Table.Cell>
                    <div className="space-y-0.5">
                      <Text size="small" weight="plus">
                        {adapter.name}
                      </Text>
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {adapter.category}
                      </Text>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    {isToggleablePaymentAdapter(adapter.id) ? (
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={Boolean(paymentToggles?.[adapter.id])}
                          disabled={togglingProvider === adapter.id}
                          aria-label={`Toggle ${adapter.name} for all regions`}
                          onCheckedChange={(checked) =>
                            void handleTogglePaymentProvider(
                              adapter.id as PaymentProviderKey,
                              checked,
                              adapter.name
                            )
                          }
                        />
                        <Text size="xsmall" className="text-ui-fg-subtle">
                          {paymentToggles?.[adapter.id] ? "All regions" : "Off"}
                        </Text>
                      </div>
                    ) : (
                      <Text size="xsmall" className="text-ui-fg-muted">
                        —
                      </Text>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <div className="space-y-1">
                      <Badge color={adapterStatusColor(adapter.status)}>
                        {adapterStatusLabel(adapter.status)}
                      </Badge>
                      <Text size="xsmall" className="text-ui-fg-subtle block">
                        {adapter.live_probe.checked &&
                        adapter.live_probe.latency_ms !== null
                          ? `${adapter.live_probe.detail} (${adapter.live_probe.latency_ms}ms)`
                          : adapter.configured
                          ? "Credentials set"
                          : "Not configured"}
                      </Text>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    {!adapter.last_webhook.supports_webhooks ? (
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        N/A (Sync API)
                      </Text>
                    ) : adapter.last_webhook.received_at ? (
                      <div className="space-y-0.5">
                        <Text size="xsmall" weight="plus">
                          {new Date(
                            adapter.last_webhook.received_at
                          ).toLocaleString()}
                        </Text>
                        <Text
                          size="xsmall"
                          className="text-ui-fg-subtle font-mono block"
                        >
                          {adapter.last_webhook.event_type} (
                          {adapter.last_webhook.status})
                        </Text>
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        <Text size="xsmall" className="text-ui-fg-subtle">
                          No webhook received yet
                        </Text>
                        {adapter.webhook_endpoint && (
                          <Text
                            size="xsmall"
                            className="text-ui-fg-muted font-mono block"
                          >
                            {adapter.webhook_endpoint}
                          </Text>
                        )}
                      </div>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <div className="space-y-0.5">
                      <Text size="xsmall" weight="plus">
                        {adapter.timeout_ms}ms · {adapter.max_attempts}x
                      </Text>
                      <Text size="xsmall" className="text-ui-fg-subtle block">
                        {adapter.backoff_strategy}
                      </Text>
                    </div>
                  </Table.Cell>
                  <Table.Cell className="max-w-sm">
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {adapter.fallback_summary}
                    </Text>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>

      <div className="border-ui-border-base rounded-lg border p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Heading level="h2">Sanity CMS Product Sync</Heading>
              <Badge color={sanity?.configured ? "green" : "orange"}>
                {sanity?.configured ? "Connected" : "Needs Credentials"}
              </Badge>
            </div>
            <Text size="small" className="text-ui-fg-subtle">
              Project:{" "}
              <span className="font-mono">
                {sanity?.project_id ?? "unset (SANITY_PROJECT_ID)"}
              </span>{" "}
              · Dataset:{" "}
              <span className="font-mono">{sanity?.dataset ?? "staging"}</span>
            </Text>
          </div>
          <Button
            size="small"
            disabled={runningBackfill}
            onClick={() => void handleBackfill()}
          >
            {runningBackfill ? "Syncing..." : "Backfill All Products"}
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <Badge color="green">
            Success: {sanity?.counts.success ?? 0}
          </Badge>
          <Badge color="red">Failed: {sanity?.counts.failed ?? 0}</Badge>
          <Badge color="grey">Skipped: {sanity?.counts.skipped ?? 0}</Badge>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading level="h2">Integration Sync &amp; Webhook Log</Heading>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={providerFilter} onValueChange={setProviderFilter}>
              <Select.Trigger className="w-40">
                <Select.Value placeholder="Provider" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">All providers</Select.Item>
                <Select.Item value="sanity">Sanity</Select.Item>
                <Select.Item value="shippo">Shippo</Select.Item>
                <Select.Item value="resend">Resend</Select.Item>
                <Select.Item value="stripe">Stripe</Select.Item>
                <Select.Item value="paypal">PayPal</Select.Item>
                <Select.Item value="storefront_revalidate">
                  Revalidate
                </Select.Item>
              </Select.Content>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <Select.Trigger className="w-40">
                <Select.Value placeholder="Filter status" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">All statuses</Select.Item>
                <Select.Item value="failed">Failed only</Select.Item>
                <Select.Item value="success">Success only</Select.Item>
                <Select.Item value="skipped">Skipped only</Select.Item>
              </Select.Content>
            </Select>
            <Button
              size="small"
              variant="secondary"
              onClick={() => void loadIntegrations(false)}
            >
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">
            Loading integration logs...
          </Text>
        ) : logs.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">
            No integration logs matching filter yet.
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Time</Table.HeaderCell>
                <Table.HeaderCell>Provider</Table.HeaderCell>
                <Table.HeaderCell>Operation</Table.HeaderCell>
                <Table.HeaderCell>Entity ID</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Attempts</Table.HeaderCell>
                <Table.HeaderCell>Error</Table.HeaderCell>
                <Table.HeaderCell>Action</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {logs.map((log) => (
                <Table.Row key={log.id}>
                  <Table.Cell>
                    {new Date(log.synced_at).toLocaleString()}
                  </Table.Cell>
                  <Table.Cell className="font-mono text-xs">
                    {log.provider}
                  </Table.Cell>
                  <Table.Cell className="font-mono text-xs">
                    {log.operation}
                  </Table.Cell>
                  <Table.Cell className="font-mono text-xs">
                    {log.entity_id}
                  </Table.Cell>
                  <Table.Cell>
                    <Badge
                      color={
                        log.status === "success"
                          ? "green"
                          : log.status === "failed"
                          ? "red"
                          : "grey"
                      }
                    >
                      {log.status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>{log.attempts}</Table.Cell>
                  <Table.Cell className="max-w-xs truncate text-xs">
                    {log.error_message ?? "-"}
                  </Table.Cell>
                  <Table.Cell>
                    {log.provider === "sanity" && log.status !== "success" ? (
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={retryingId === log.id}
                        onClick={() => void handleRetryLog(log.id)}
                      >
                        {retryingId === log.id ? "Retrying..." : "Retry"}
                      </Button>
                    ) : (
                      <Text size="small" className="text-ui-fg-subtle">
                        -
                      </Text>
                    )}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Integrations",
})

export default IntegrationsAdminPage
