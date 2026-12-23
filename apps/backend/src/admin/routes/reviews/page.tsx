import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Checkbox,
  Container,
  Drawer,
  Heading,
  Input,
  Label,
  Select,
  Table,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  adminReviewFetch,
  type AdminReviewRecord,
} from "../../_lib/reviews-api"

const PAGE_SIZE = 50

/**
 * Formats an ISO timestamp cleanly for the admin reviews moderation table.
 */
function formatReviewDate(raw?: string | null): string {
  if (!raw) {
    return "—"
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) {
    return "—"
  }
  return dt.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

/**
 * Medusa Admin Reviews moderation page with filters, bulk actions, staff guidelines,
 * pagination, and a full review inspection & moderation drawer.
 */
const ReviewsAdminPage = () => {
  const initialProductFilter = useMemo(() => {
    if (typeof window === "undefined") {
      return ""
    }
    return new URLSearchParams(window.location.search).get("product_id") ?? ""
  }, [])

  const [reviews, setReviews] = useState<AdminReviewRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)

  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [ratingFilter, setRatingFilter] = useState<string>("all")
  const [sourceFilter, setSourceFilter] = useState<string>("all")
  const [productFilter, setProductFilter] = useState<string>(initialProductFilter)

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [activeReview, setActiveReview] = useState<AdminReviewRecord | null>(
    null
  )
  const [replyDraft, setReplyDraft] = useState("")
  const [tagsDraft, setTagsDraft] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  /**
   * Loads filtered, paginated reviews from `/admin/reviews`.
   */
  const loadReviews = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      qs.set("limit", String(PAGE_SIZE))
      qs.set("offset", String(page * PAGE_SIZE))
      if (statusFilter !== "all") {
        qs.set("status", statusFilter)
      }
      if (ratingFilter !== "all") {
        qs.set("rating", ratingFilter)
      }
      if (sourceFilter !== "all") {
        qs.set("source", sourceFilter)
      }
      if (productFilter.trim()) {
        qs.set("product_id", productFilter.trim())
      }

      const payload = await adminReviewFetch<{
        reviews: AdminReviewRecord[]
        count: number
      }>(`/admin/reviews?${qs.toString()}`)

      setReviews(payload.reviews ?? [])
      setTotal(payload.count ?? 0)
      setSelectedIds(new Set())
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load reviews"
      )
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, ratingFilter, sourceFilter, productFilter])

  useEffect(() => {
    void loadReviews()
  }, [loadReviews])

  /**
   * Opens the moderation drawer populated with the selected review's reply & tags.
   */
  const openDrawer = (review: AdminReviewRecord) => {
    setActiveReview(review)
    setReplyDraft(review.reply ?? "")
    setTagsDraft((review.tags ?? []).join(", "))
    setConfirmDelete(false)
  }

  /**
   * Toggles row selection for bulk moderation actions.
   */
  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  /**
   * Executes a bulk action (`publish`, `draft`, `delete`, or `restore`) across checked rows.
   */
  const runBulkAction = async (
    action: "publish" | "draft" | "delete" | "restore"
  ) => {
    if (selectedIds.size === 0) {
      return
    }
    setSaving(true)
    try {
      const res = await adminReviewFetch<{ processed: number }>(
        "/admin/reviews/bulk",
        {
          method: "POST",
          body: JSON.stringify({
            ids: Array.from(selectedIds),
            action,
          }),
        }
      )
      toast.success(`Updated ${res.processed} review(s).`)
      await loadReviews()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed")
    } finally {
      setSaving(false)
    }
  }

  /**
   * Saves status, tags, reply, or single-image removal changes from the detail drawer.
   */
  const saveReviewUpdate = async (patch: {
    status?: "published" | "draft"
    reply?: string | null
    tags?: string[]
    remove_image_id?: string
  }) => {
    if (!activeReview) {
      return
    }
    setSaving(true)
    try {
      const res = await adminReviewFetch<{ review: AdminReviewRecord }>(
        `/admin/reviews/${encodeURIComponent(activeReview.id)}`,
        {
          method: "POST",
          body: JSON.stringify(patch),
        }
      )
      setActiveReview(res.review)
      toast.success("Review updated.")
      await loadReviews()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed")
    } finally {
      setSaving(false)
    }
  }

  /**
   * Soft-deletes the open review (restorable for 30 days) or restores a deleted review.
   */
  const toggleDeleteOrRestore = async (mode: "delete" | "restore") => {
    if (!activeReview) {
      return
    }
    setSaving(true)
    try {
      if (mode === "delete") {
        await adminReviewFetch(`/admin/reviews/${encodeURIComponent(activeReview.id)}`, {
          method: "DELETE",
        })
        toast.success("Review moved to trash (restorable for 30 days).")
        setActiveReview(null)
      } else {
        await adminReviewFetch(
          `/admin/reviews/${encodeURIComponent(activeReview.id)}/restore`,
          { method: "POST" }
        )
        toast.success("Review restored.")
        setActiveReview(null)
      }
      await loadReviews()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed")
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Container className="p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Heading level="h1">Reviews</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Verified customer reviews are published immediately after order matching. Supplement
            reviews that claim to treat or cure a condition, or include personal data, should be
            moved to draft.
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={() => void loadReviews()}>
          Refresh
        </Button>
      </div>

      {/* Filters & Bulk Actions */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-y py-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Label size="xsmall">Status</Label>
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setPage(0)
                setStatusFilter(v)
              }}
            >
              <Select.Trigger>
                <Select.Value placeholder="All" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">All active</Select.Item>
                <Select.Item value="published">Published</Select.Item>
                <Select.Item value="draft">Draft</Select.Item>
                <Select.Item value="deleted">Deleted (30d)</Select.Item>
              </Select.Content>
            </Select>
          </div>

          <div className="w-32">
            <Label size="xsmall">Rating</Label>
            <Select
              value={ratingFilter}
              onValueChange={(v) => {
                setPage(0)
                setRatingFilter(v)
              }}
            >
              <Select.Trigger>
                <Select.Value placeholder="All" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">All ratings</Select.Item>
                <Select.Item value="5">5 stars</Select.Item>
                <Select.Item value="4">4 stars</Select.Item>
                <Select.Item value="3">3 stars</Select.Item>
                <Select.Item value="2">2 stars</Select.Item>
                <Select.Item value="1">1 star</Select.Item>
              </Select.Content>
            </Select>
          </div>

          <div className="w-32">
            <Label size="xsmall">Source</Label>
            <Select
              value={sourceFilter}
              onValueChange={(v) => {
                setPage(0)
                setSourceFilter(v)
              }}
            >
              <Select.Trigger>
                <Select.Value placeholder="All" />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">All sources</Select.Item>
                <Select.Item value="pdp">PDP</Select.Item>
                <Select.Item value="email">Email</Select.Item>
              </Select.Content>
            </Select>
          </div>

          <div className="w-56">
            <Label size="xsmall">Product ID</Label>
            <Input
              size="small"
              placeholder="Filter by product ID..."
              value={productFilter}
              onChange={(e) => {
                setPage(0)
                setProductFilter(e.target.value)
              }}
            />
          </div>
        </div>

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Text size="small" className="text-ui-fg-subtle">
              {selectedIds.size} selected:
            </Text>
            {statusFilter === "deleted" ? (
              <Button
                size="small"
                variant="secondary"
                disabled={saving}
                onClick={() => void runBulkAction("restore")}
              >
                Restore
              </Button>
            ) : (
              <>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void runBulkAction("publish")}
                >
                  Publish
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void runBulkAction("draft")}
                >
                  Move to draft
                </Button>
                <Button
                  size="small"
                  variant="danger"
                  disabled={saving}
                  onClick={() => void runBulkAction("delete")}
                >
                  Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell className="w-10">
              <Checkbox
                checked={
                  reviews.length > 0 &&
                  reviews.every((r) => selectedIds.has(r.id))
                }
                onCheckedChange={(checked) => {
                  if (checked) {
                    setSelectedIds(new Set(reviews.map((r) => r.id)))
                  } else {
                    setSelectedIds(new Set())
                  }
                }}
              />
            </Table.HeaderCell>
            <Table.HeaderCell>Rating</Table.HeaderCell>
            <Table.HeaderCell>Product</Table.HeaderCell>
            <Table.HeaderCell>Title</Table.HeaderCell>
            <Table.HeaderCell>Source</Table.HeaderCell>
            <Table.HeaderCell>Status</Table.HeaderCell>
            <Table.HeaderCell>Date</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {loading ? (
            <Table.Row>
              <td colSpan={7} className="px-6 py-4">
                <Text size="small" className="text-ui-fg-subtle">
                  Loading reviews...
                </Text>
              </td>
            </Table.Row>
          ) : reviews.length === 0 ? (
            <Table.Row>
              <td colSpan={7} className="px-6 py-4">
                <Text size="small" className="text-ui-fg-subtle">
                  No reviews match your current filters.
                </Text>
              </td>
            </Table.Row>
          ) : (
            reviews.map((rev) => (
              <Table.Row
                key={rev.id}
                className="cursor-pointer"
                onClick={() => openDrawer(rev)}
              >
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selectedIds.has(rev.id)}
                    onCheckedChange={() => toggleSelected(rev.id)}
                  />
                </Table.Cell>
                <Table.Cell>
                  <Badge color={rev.rating >= 4 ? "green" : rev.rating >= 3 ? "orange" : "red"}>
                    {rev.rating} / 5
                  </Badge>
                </Table.Cell>
                <Table.Cell>{rev.product_title ?? rev.product_id}</Table.Cell>
                <Table.Cell>
                  <div className="max-w-[260px] truncate font-medium">
                    {rev.title}
                  </div>
                  <div className="text-ui-fg-subtle text-xs">
                    {rev.display_name}
                    {rev.is_demo_data ? " · Demo seed" : ""}
                  </div>
                </Table.Cell>
                <Table.Cell className="uppercase">{rev.source}</Table.Cell>
                <Table.Cell>
                  <Badge
                    color={
                      rev.deleted_at
                        ? "red"
                        : rev.status === "published"
                          ? "green"
                          : "grey"
                    }
                  >
                    {rev.deleted_at ? "deleted" : rev.status}
                  </Badge>
                </Table.Cell>
                <Table.Cell>{formatReviewDate(rev.reviewed_at ?? rev.created_at)}</Table.Cell>
              </Table.Row>
            ))
          )}
        </Table.Body>
      </Table>

      <div className="mt-4 flex items-center justify-between border-t pt-3">
        <Text size="small" className="text-ui-fg-subtle">
          Showing {total === 0 ? 0 : page * PAGE_SIZE + 1}-
          {Math.min(total, (page + 1) * PAGE_SIZE)} of {total}
        </Text>
        <div className="flex items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            disabled={page <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </Button>
          <Text size="small">
            Page {page + 1} of {totalPages}
          </Text>
          <Button
            size="small"
            variant="secondary"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Review detail drawer */}
      <Drawer
        open={Boolean(activeReview)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveReview(null)
          }
        }}
      >
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Review Moderation</Drawer.Title>
          </Drawer.Header>
          {activeReview && (
            <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
              <div className="flex flex-wrap items-center gap-2">
                <Badge color="green">{activeReview.rating} / 5 stars</Badge>
                <Badge color={activeReview.status === "published" ? "green" : "grey"}>
                  {activeReview.deleted_at ? "deleted" : activeReview.status}
                </Badge>
                <Badge color="blue">{activeReview.source.toUpperCase()}</Badge>
                {activeReview.subscribed_months && (
                  <Badge color="purple">
                    Subscribed {activeReview.subscribed_months} months
                  </Badge>
                )}
              </div>

              <div>
                <Heading level="h3">{activeReview.title}</Heading>
                <Text size="small" className="text-ui-fg-subtle mt-1">
                  By {activeReview.display_name} ·{" "}
                  {formatReviewDate(activeReview.reviewed_at ?? activeReview.created_at)}
                </Text>
                <Text className="mt-2 whitespace-pre-wrap">{activeReview.body}</Text>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded border p-3 text-xs">
                <div>
                  <strong>Product:</strong>{" "}
                  <a
                    href={`/app/products/${encodeURIComponent(activeReview.product_id)}`}
                    className="underline"
                  >
                    {activeReview.product_title ?? activeReview.product_id}
                  </a>
                </div>
                <div>
                  <strong>Order:</strong>{" "}
                  {activeReview.order_id ? (
                    <a
                      href={`/app/orders/${encodeURIComponent(activeReview.order_id)}`}
                      className="underline"
                    >
                      {activeReview.order_id}
                    </a>
                  ) : (
                    "Demo seed review (no order)"
                  )}
                </div>
                <div>
                  <strong>Verified Line Item:</strong>{" "}
                  {activeReview.line_item_id ?? "—"}
                </div>
                <div>
                  <strong>Customer:</strong>{" "}
                  {activeReview.customer_id ?? activeReview.email ?? "Anonymous / Demo"}
                </div>
              </div>

              {(activeReview.images ?? []).length > 0 && (
                <div>
                  <Label size="xsmall">Uploaded Photos</Label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(activeReview.images ?? []).map((img) => (
                      <div key={img.id} className="rounded border p-2">
                        <img
                          src={img.url}
                          alt="Reviewer photo"
                          className="mb-2 h-28 w-full object-cover"
                          loading="eager"
                        />
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={saving}
                          onClick={() =>
                            void saveReviewUpdate({ remove_image_id: img.id })
                          }
                        >
                          Remove photo
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <Label size="xsmall">Mentioned Tags (comma-separated)</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    value={tagsDraft}
                    onChange={(e) => setTagsDraft(e.target.value)}
                    placeholder="Clear dosing, Easy to digest"
                  />
                  <Button
                    size="small"
                    variant="secondary"
                    disabled={saving}
                    onClick={() =>
                      void saveReviewUpdate({
                        tags: tagsDraft
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean),
                      })
                    }
                  >
                    Save tags
                  </Button>
                </div>
              </div>

              <div>
                <Label size="xsmall">Halden Staff Reply</Label>
                <Textarea
                  className="mt-1"
                  rows={3}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Write an optional public staff reply shown beneath this review..."
                />
                <div className="mt-2 flex gap-2">
                  <Button
                    size="small"
                    variant="secondary"
                    disabled={saving}
                    onClick={() =>
                      void saveReviewUpdate({
                        reply: replyDraft.trim() || null,
                      })
                    }
                  >
                    Save reply
                  </Button>
                </div>
              </div>
            </Drawer.Body>
          )}
          {activeReview && (
            <Drawer.Footer className="flex flex-wrap justify-between gap-2">
              {activeReview.deleted_at ? (
                <Button
                  size="small"
                  disabled={saving}
                  onClick={() => void toggleDeleteOrRestore("restore")}
                >
                  Restore review
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeReview.status !== "published" && (
                    <Button
                      size="small"
                      disabled={saving}
                      onClick={() =>
                        void saveReviewUpdate({ status: "published" })
                      }
                    >
                      Publish
                    </Button>
                  )}
                  {activeReview.status !== "draft" && (
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void saveReviewUpdate({ status: "draft" })}
                    >
                      Move to draft
                    </Button>
                  )}
                  {!confirmDelete ? (
                    <Button
                      size="small"
                      variant="danger"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Delete
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      variant="danger"
                      disabled={saving}
                      onClick={() => void toggleDeleteOrRestore("delete")}
                    >
                      Confirm delete (30d restore)
                    </Button>
                  )}
                </div>
              )}
            </Drawer.Footer>
          )}
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Reviews",
})

export default ReviewsAdminPage
