import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Input,
  Label,
  Table,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  adminExtFetch,
  type AdminSubscriptionRecord,
} from "../../../_lib/admin-extensions-api"

/**
 * Formats credit/currency numbers cleanly using subscription currency_code.
 */
function formatAmount(amount: number, currencyCode: string): string {
  return `${currencyCode.toUpperCase()} ${amount.toFixed(2)}`
}

/**
 * Subscription Detail page displaying items, lifecycle status, chronological event history,
 * billing credit ledger, and support actions (skip, pause, credit).
 */
const SubscriptionDetailAdminPage = () => {
  const { id } = useParams<{ id: string }>()
  const [subscription, setSubscription] =
    useState<AdminSubscriptionRecord | null>(null)
  const [loading, setLoading] = useState(true)

  const [pauseDrawerOpen, setPauseDrawerOpen] = useState(false)
  const [pauseUntil, setPauseUntil] = useState("")

  const [creditDrawerOpen, setCreditDrawerOpen] = useState(false)
  const [creditAmount, setCreditAmount] = useState("10")
  const [creditReason, setCreditReason] = useState("")

  /**
   * Loads the subscription with hydrated items and event history.
   */
  const loadSubscription = useCallback(async () => {
    if (!id) {
      return
    }
    setLoading(true)
    try {
      const data = await adminExtFetch<{
        subscription: AdminSubscriptionRecord
      }>(`/admin/subscriptions/${id}`)
      setSubscription(data.subscription)
    } catch (err) {
      toast.error("Failed to load subscription", {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadSubscription()
  }, [loadSubscription])

  /**
   * Skips the next upcoming renewal cycle and records an admin audit event.
   */
  const handleSkip = async () => {
    if (!id) {
      return
    }
    try {
      const res = await adminExtFetch<{
        subscription: AdminSubscriptionRecord
      }>(`/admin/subscriptions/${id}/skip`, { method: "POST" })
      setSubscription(res.subscription)
      toast.success("Skipped upcoming renewal cycle")
    } catch (err) {
      toast.error("Failed to skip renewal", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Pauses the subscription until the selected date via admin support workflow.
   */
  const handlePause = async () => {
    if (!id || !pauseUntil.trim()) {
      return
    }
    try {
      const iso = new Date(pauseUntil).toISOString()
      const res = await adminExtFetch<{
        subscription: AdminSubscriptionRecord
      }>(`/admin/subscriptions/${id}/pause`, {
        method: "POST",
        body: { pause_until: iso },
      })
      setSubscription(res.subscription)
      setPauseDrawerOpen(false)
      toast.success("Subscription paused")
    } catch (err) {
      toast.error("Failed to pause subscription", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Issues a billing credit onto the subscription with an explicit support reason.
   */
  const handleCredit = async () => {
    if (!id) {
      return
    }
    try {
      const res = await adminExtFetch<{
        subscription: AdminSubscriptionRecord
      }>(`/admin/subscriptions/${id}/credit`, {
        method: "POST",
        body: {
          amount: Number(creditAmount),
          reason: creditReason.trim(),
        },
      })
      setSubscription(res.subscription)
      setCreditDrawerOpen(false)
      setCreditReason("")
      toast.success("Subscription credit issued")
    } catch (err) {
      toast.error("Failed to issue credit", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  if (loading || !subscription) {
    return (
      <Container className="p-6">
        <Text size="small" className="text-ui-fg-subtle">
          {loading ? "Loading subscription details..." : "Subscription not found."}
        </Text>
      </Container>
    )
  }

  const meta = (subscription.metadata ?? {}) as Record<string, unknown>
  const creditBalance = Number(meta.credit_balance ?? 0) || 0
  const sortedEvents = [...(subscription.events ?? [])].sort(
    (a, b) =>
      new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
  )

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <Link
            to="/subscriptions"
            className="text-ui-fg-subtle text-xs hover:underline"
          >
            Back to Subscriptions
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <Heading level="h1">{subscription.id}</Heading>
            <Badge
              color={
                subscription.status === "active"
                  ? "green"
                  : subscription.status === "cancelled"
                  ? "red"
                  : "blue"
              }
            >
              {subscription.status}
            </Badge>
          </div>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Customer: {subscription.customer_id} | Provider:{" "}
            {subscription.payment_provider}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            disabled={subscription.status === "cancelled"}
            onClick={() => void handleSkip()}
          >
            Skip Next Cycle
          </Button>
          <Button
            size="small"
            variant="secondary"
            disabled={subscription.status === "cancelled"}
            onClick={() => {
              const twoWeeks = new Date(Date.now() + 14 * 86400_000)
                .toISOString()
                .slice(0, 10)
              setPauseUntil(twoWeeks)
              setPauseDrawerOpen(true)
            }}
          >
            Pause
          </Button>
          <Button size="small" onClick={() => setCreditDrawerOpen(true)}>
            Issue Credit
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 px-6 py-4 md:grid-cols-5">
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Cadence
          </Text>
          <Text weight="plus">Every {subscription.cadence_days} days</Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Next Renewal
          </Text>
          <Text weight="plus">
            {new Date(subscription.next_renewal_at).toLocaleString()}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Credit Balance
          </Text>
          <Text weight="plus">
            {formatAmount(creditBalance, subscription.currency_code)}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Pause / Skip Until
          </Text>
          <Text weight="plus">
            {subscription.pause_until
              ? new Date(subscription.pause_until).toLocaleDateString()
              : subscription.skipped_until
              ? new Date(subscription.skipped_until).toLocaleDateString()
              : "-"}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Retry Count
          </Text>
          <Text weight="plus">{subscription.retry_count}</Text>
        </div>
      </div>

      <div className="px-6 py-4">
        <Heading level="h2" className="mb-3">
          Subscription Items ({subscription.items?.length ?? 0})
        </Heading>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Title</Table.HeaderCell>
              <Table.HeaderCell>SKU</Table.HeaderCell>
              <Table.HeaderCell>Variant ID</Table.HeaderCell>
              <Table.HeaderCell>Quantity</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(subscription.items ?? []).map((item) => (
              <Table.Row key={item.id}>
                <Table.Cell>
                  <Text size="small" weight="plus">
                    {item.title}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge color="grey">{item.sku || "-"}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Text size="small">{item.variant_id}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Text size="small">{item.quantity}</Text>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </div>

      <div className="px-6 py-4">
        <Heading level="h2" className="mb-3">
          Event History ({sortedEvents.length})
        </Heading>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Timestamp</Table.HeaderCell>
              <Table.HeaderCell>Event</Table.HeaderCell>
              <Table.HeaderCell>Actor</Table.HeaderCell>
              <Table.HeaderCell>Details</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {sortedEvents.map((ev) => (
              <Table.Row key={ev.id}>
                <Table.Cell>
                  <Text size="small">
                    {new Date(ev.occurred_at).toLocaleString()}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge color="blue">{ev.event_type}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Text size="small">
                    {ev.actor_type}
                    {ev.actor_id ? ` (${ev.actor_id})` : ""}
                  </Text>
                </Table.Cell>
                <Table.Cell className="max-w-md">
                  <Text size="xsmall" className="text-ui-fg-subtle break-all">
                    {ev.payload ? JSON.stringify(ev.payload) : "-"}
                  </Text>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </div>

      {/* Pause Drawer */}
      <Drawer open={pauseDrawerOpen} onOpenChange={setPauseDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Pause Subscription</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3">
            <div>
              <Label>Pause Until Date</Label>
              <Input
                type="date"
                value={pauseUntil}
                onChange={(e) => setPauseUntil(e.target.value)}
              />
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void handlePause()}>
              Confirm Pause
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      {/* Credit Drawer */}
      <Drawer open={creditDrawerOpen} onOpenChange={setCreditDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Issue Subscription Credit</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-4">
            <div>
              <Label>
                Credit Amount ({subscription.currency_code.toUpperCase()})
              </Label>
              <Input
                type="number"
                step="0.01"
                value={creditAmount}
                onChange={(e) => setCreditAmount(e.target.value)}
              />
            </div>
            <div>
              <Label>Support Reason (written to AuditLog)</Label>
              <Textarea
                value={creditReason}
                onChange={(e) => setCreditReason(e.target.value)}
                placeholder="Goodwill credit for delayed delivery..."
              />
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void handleCredit()}>
              Apply Credit
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export default SubscriptionDetailAdminPage
