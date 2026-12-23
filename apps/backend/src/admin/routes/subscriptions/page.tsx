import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  adminExtFetch,
  type AdminSubscriptionRecord,
} from "../../_lib/admin-extensions-api"

const PAGE_SIZE = 50

/**
 * Maps subscription lifecycle status values to semantic Medusa UI badge colors.
 */
function statusBadgeColor(
  status: string
): "green" | "orange" | "red" | "blue" | "grey" {
  if (status === "active") {
    return "green"
  }
  if (status === "paused" || status === "skipped") {
    return "blue"
  }
  if (status === "past_due") {
    return "orange"
  }
  if (status === "cancelled") {
    return "red"
  }
  return "grey"
}

/**
 * Medusa Admin Subscriptions overview list linking to per-subscription detail and support action pages.
 */
const SubscriptionsAdminPage = () => {
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionRecord[]>(
    []
  )
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(0)
  const [statusFilter, setStatusFilter] = useState("all")
  const [customerSearch, setCustomerSearch] = useState("")
  const [loading, setLoading] = useState(true)

  /**
   * Fetches paginated subscriptions with optional status or customer filter.
   */
  const loadSubscriptions = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      })
      if (statusFilter !== "all") {
        params.set("status", statusFilter)
      }
      const data = await adminExtFetch<{
        subscriptions: AdminSubscriptionRecord[]
        count: number
      }>(`/admin/subscriptions?${params.toString()}`)
      setSubscriptions(data.subscriptions ?? [])
      setCount(data.count ?? 0)
    } catch (err) {
      toast.error("Failed to load subscriptions", {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter])

  useEffect(() => {
    void loadSubscriptions()
  }, [loadSubscriptions])

  const filtered = useMemo(() => {
    const q = customerSearch.trim().toLowerCase()
    if (!q) {
      return subscriptions
    }
    return subscriptions.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.customer_id.toLowerCase().includes(q)
    )
  }, [subscriptions, customerSearch])

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <Heading level="h1">Subscriptions</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Inspect active plans, event histories, credit balances, and run
            support actions (skip, pause, credit).
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={() => void loadSubscriptions()}>
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 px-6 py-4">
        <div className="w-64">
          <Input
            placeholder="Filter by sub_ or cus_ ID..."
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
          />
        </div>
        <div className="w-48">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val)
              setPage(0)
            }}
          >
            <Select.Trigger>
              <Select.Value placeholder="All statuses" />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="all">All statuses</Select.Item>
              <Select.Item value="active">Active</Select.Item>
              <Select.Item value="skipped">Skipped</Select.Item>
              <Select.Item value="paused">Paused</Select.Item>
              <Select.Item value="past_due">Past due</Select.Item>
              <Select.Item value="cancelled">Cancelled</Select.Item>
            </Select.Content>
          </Select>
        </div>
      </div>

      <div className="px-6 py-4">
        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">
            Loading subscriptions...
          </Text>
        ) : (
          <>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>ID</Table.HeaderCell>
                  <Table.HeaderCell>Customer</Table.HeaderCell>
                  <Table.HeaderCell>Status</Table.HeaderCell>
                  <Table.HeaderCell>Items</Table.HeaderCell>
                  <Table.HeaderCell>Cadence</Table.HeaderCell>
                  <Table.HeaderCell>Next Renewal</Table.HeaderCell>
                  <Table.HeaderCell>Events</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">
                    Inspect
                  </Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {filtered.map((sub) => (
                  <Table.Row key={sub.id}>
                    <Table.Cell>
                      <Text size="small" weight="plus">
                        {sub.id}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">{sub.customer_id}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge color={statusBadgeColor(sub.status)}>
                        {sub.status}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">{sub.items?.length ?? 0} item(s)</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">{sub.cadence_days}d</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">
                        {new Date(sub.next_renewal_at).toLocaleDateString()}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">{sub.events?.length ?? 0}</Text>
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <Link to={`/subscriptions/${sub.id}`}>
                        <Button size="small" variant="secondary">
                          View Detail
                        </Button>
                      </Link>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>

            <div className="border-ui-border-base mt-4 flex items-center justify-between border-t pt-3">
              <Text size="small" className="text-ui-fg-subtle">
                Page {page + 1} of {totalPages} ({count} total)
              </Text>
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page <= 0}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Subscriptions",
})

export default SubscriptionsAdminPage
