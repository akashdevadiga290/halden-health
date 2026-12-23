import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { Badge, Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import { adminScienceFetch } from "../_lib/science-api"

type SanityIntegrationMeta = {
  configured: boolean
  project_id: string | null
  dataset: string
  studio_url: string
}

type IntegrationLogEntry = {
  id: string
  operation: string
  status: "success" | "failed" | "skipped"
  attempts: number
  error_message: string | null
  synced_at: string
}

/**
 * Product detail side widget showing one-way Sanity editorial document link,
 * sync status, and a manual re-sync action.
 */
const ProductSanityWidget = ({ data }: DetailWidgetProps<AdminProduct>) => {
  const [sanityMeta, setSanityMeta] = useState<SanityIntegrationMeta | null>(
    null
  )
  const [latestLog, setLatestLog] = useState<IntegrationLogEntry | null>(null)
  const [syncing, setSyncing] = useState(false)

  /**
   * Fetches Sanity configuration and the latest sync log for this product.
   */
  const loadSanityStatus = useCallback(async () => {
    try {
      const res = await adminScienceFetch<{
        integrations: { sanity: SanityIntegrationMeta }
        logs: IntegrationLogEntry[]
      }>(
        `/admin/integrations?provider=sanity&product_id=${encodeURIComponent(
          data.id
        )}&limit=1`
      )
      setSanityMeta(res.integrations.sanity)
      setLatestLog(res.logs[0] ?? null)
    } catch {
      // Non-fatal while module or migrations finish booting
    }
  }, [data.id])

  useEffect(() => {
    void loadSanityStatus()
  }, [loadSanityStatus])

  /**
   * Triggers a manual one-way sync of this product into Sanity.
   */
  const handleSyncNow = async () => {
    setSyncing(true)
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
        body: JSON.stringify({ product_ids: [data.id] }),
      })

      if (!res.result.configured) {
        toast.warning(
          "Sanity credentials are not configured in apps/backend/.env yet."
        )
      } else if (res.result.failed > 0) {
        toast.error(
          "Sanity sync failed. Inspect details on the Integrations page."
        )
      } else {
        toast.success("Product synced to Sanity.")
      }
      await loadSanityStatus()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to sync product to Sanity"
      )
    } finally {
      setSyncing(false)
    }
  }

  const studioBase = sanityMeta?.studio_url ?? "http://localhost:8000/studio"
  const docId = `product-${data.id}`
  const documentStudioUrl = `${studioBase.replace(
    /\/+$/,
    ""
  )}/structure/product;${encodeURIComponent(docId)}`

  const statusColor =
    latestLog?.status === "success"
      ? "green"
      : latestLog?.status === "failed"
        ? "red"
        : "grey"

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h2">Sanity Editorial Content</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Medusa owns title, handle, thumbnail &amp; variants (read-only in
            Studio)
          </Text>
        </div>
        <Badge color={statusColor}>
          {latestLog ? latestLog.status : "not synced"}
        </Badge>
      </div>

      <div className="space-y-3 px-6 py-4">
        <div className="space-y-1">
          <Text size="small" className="text-ui-fg-subtle">
            Sanity Document ID
          </Text>
          <Text size="small" className="font-mono">
            {docId}
          </Text>
        </div>

        {latestLog?.error_message ? (
          <Text size="small" className="text-ui-fg-error">
            Last error: {latestLog.error_message}
          </Text>
        ) : null}

        <div className="flex flex-wrap gap-2 pt-1">
          <a href={documentStudioUrl} target="_blank" rel="noopener noreferrer">
            <Button size="small" variant="primary" type="button">
              Open in Sanity Studio
            </Button>
          </a>
          <Button
            size="small"
            variant="secondary"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
          >
            {syncing ? "Syncing..." : "Sync to Sanity"}
          </Button>
        </div>
      </div>
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.side",
})

export default ProductSanityWidget
