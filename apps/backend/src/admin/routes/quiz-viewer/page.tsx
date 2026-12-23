import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Label,
  Table,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  adminExtFetch,
  type AdminPermissionsPayload,
  type AdminQuizResponseSummary,
  type AdminSupportQuizAccessPayload,
} from "../../_lib/admin-extensions-api"

/**
 * Restricted Support Quiz Response Viewer: accessible only to users holding the
 * support_agent role, recording every read in the immutable AuditLog and explaining why each
 * product was recommended.
 */
const QuizViewerAdminPage = () => {
  const [permissions, setPermissions] =
    useState<AdminPermissionsPayload | null>(null)
  const [responses, setResponses] = useState<AdminQuizResponseSummary[]>([])
  const [loading, setLoading] = useState(true)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string>("")
  const [viewReason, setViewReason] = useState("")
  const [inspected, setInspected] =
    useState<AdminSupportQuizAccessPayload | null>(null)

  /**
   * Loads caller role permissions first and, when authorized as support_agent, loads responses.
   */
  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const perms = await adminExtFetch<AdminPermissionsPayload>(
        "/admin/me/permissions"
      )
      setPermissions(perms)

      if (perms.permissions.can_view_quiz_responses) {
        const listData = await adminExtFetch<{
          responses: AdminQuizResponseSummary[]
        }>("/admin/quiz/responses?limit=50&offset=0")
        setResponses(listData.responses ?? [])
      } else {
        setResponses([])
      }
    } catch (err) {
      toast.error("Failed to load Support Quiz Viewer", {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  /**
   * Opens the audited access drawer for a specific QuizResponse.
   */
  const openInspectionDrawer = (responseId: string) => {
    setSelectedId(responseId)
    setViewReason("")
    setInspected(null)
    setDrawerOpen(true)
  }

  /**
   * Fetches decrypted quiz answers and recommendation explanations while writing an AuditLog entry.
   */
  const submitAuditedView = async () => {
    if (!selectedId || !viewReason.trim()) {
      toast.error("Please enter a support ticket or clinical reason first.")
      return
    }

    try {
      const data = await adminExtFetch<AdminSupportQuizAccessPayload>(
        `/admin/quiz/responses/${selectedId}/support-access?reason=${encodeURIComponent(
          viewReason.trim()
        )}`
      )
      setInspected(data)
      toast.success("Audited access recorded to Privacy AuditLog")
    } catch (err) {
      toast.error("Access denied or failed", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const isSupportRole = Boolean(
    permissions?.permissions.can_view_quiz_responses
  )

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Heading level="h1">Support Quiz Response Viewer</Heading>
            {permissions && (
              <Badge color={isSupportRole ? "green" : "orange"}>
                Role: {permissions.role}
              </Badge>
            )}
          </div>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Restricted strictly to the <strong>support_agent</strong> role. Every
            view writes an immutable entry to the Privacy AuditLog and displays why
            each product was recommended.
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={() => void loadData()}>
          Refresh
        </Button>
      </div>

      <div className="px-6 py-4">
        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">
            Checking role permissions...
          </Text>
        ) : !isSupportRole ? (
          <div className="border-ui-border-base rounded-md border p-4">
            <Heading level="h2">Restricted to support_agent role</Heading>
            <Text size="small" className="text-ui-fg-subtle mt-1">
              Your current role is <strong>{permissions?.role}</strong>. For
              health-data governance, standard admins cannot decrypt customer quiz
              answers here. Assign a user to <strong>support_agent</strong> in{" "}
              <Link to="/team-roles" className="underline">
                Team Roles
              </Link>{" "}
              to test support viewing.
            </Text>
          </div>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Response ID</Table.HeaderCell>
                <Table.HeaderCell>Customer</Table.HeaderCell>
                <Table.HeaderCell>Quiz Version</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Completed</Table.HeaderCell>
                <Table.HeaderCell className="text-right">
                  Inspect
                </Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {responses.map((resp) => (
                <Table.Row key={resp.id}>
                  <Table.Cell>
                    <Text size="small" weight="plus">
                      {resp.id}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="small">
                      {resp.customer_id || resp.anonymous_id || "-"}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge color="grey">v{resp.quiz_version}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge
                      color={
                        resp.status === "completed"
                          ? "green"
                          : resp.status === "stopped_under_18"
                          ? "red"
                          : "blue"
                      }
                    >
                      {resp.status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="small">
                      {resp.completed_at
                        ? new Date(resp.completed_at).toLocaleString()
                        : "-"}
                    </Text>
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="small"
                      variant="secondary"
                      onClick={() => openInspectionDrawer(resp.id)}
                    >
                      View Answers &amp; Reasons
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>

      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Audited Response Inspection ({selectedId})</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
            <div>
              <Label>Support / Clinical Access Reason (Logged to AuditLog)</Label>
              <Textarea
                value={viewReason}
                onChange={(e) => setViewReason(e.target.value)}
                placeholder="Ticket #1042: customer asked why Magnesium was recommended..."
              />
              <Button
                size="small"
                className="mt-2"
                onClick={() => void submitAuditedView()}
              >
                Log Access &amp; Load Response
              </Button>
            </div>

            {inspected && (
              <>
                <div className="border-ui-border-base rounded-md border p-3">
                  <Text size="small" weight="plus">
                    Decrypted Answers (Accessed {new Date(inspected.accessed_at).toLocaleString()})
                  </Text>
                  <pre className="mt-2 overflow-x-auto text-xs">
                    {JSON.stringify(inspected.answers, null, 2)}
                  </pre>
                </div>

                {inspected.regimen && (
                  <div className="border-ui-border-base rounded-md border p-3">
                    <Text size="small" weight="plus">
                      Why Each Product Was Recommended
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle mb-2">
                      {inspected.regimen.headline_summary}
                    </Text>
                    <div className="flex flex-col gap-3">
                      {inspected.regimen.items.map((item) => (
                        <div
                          key={item.sku}
                          className="border-ui-border-base rounded border p-2"
                        >
                          <div className="flex items-center justify-between">
                            <Text size="small" weight="plus">
                              {item.title} ({item.sku})
                            </Text>
                            <Badge color="blue">{item.daily_timing}</Badge>
                          </div>
                          <ul className="mt-1 list-disc pl-4 text-xs">
                            {(item.reasons ?? []).map((reason, idx) => (
                              <li key={idx}>{reason}</li>
                            ))}
                          </ul>
                          {(item.matched_rules ?? []).length > 0 && (
                            <Text size="xsmall" className="text-ui-fg-subtle mt-1">
                              Matched rules: {item.matched_rules.join(", ")}
                            </Text>
                          )}
                        </div>
                      ))}
                    </div>

                    {inspected.regimen.removed_for_safety.length > 0 && (
                      <div className="mt-3">
                        <Text size="small" weight="plus">
                          Removed for Safety
                        </Text>
                        <div className="mt-1 flex flex-col gap-2">
                          {inspected.regimen.removed_for_safety.map((rem) => (
                            <div
                              key={rem.sku}
                              className="border-ui-border-base rounded border p-2 text-xs"
                            >
                              <strong>
                                {rem.title} ({rem.sku}):
                              </strong>{" "}
                              {rem.reasons.join("; ")}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Close
              </Button>
            </Drawer.Close>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Quiz Viewer",
})

export default QuizViewerAdminPage
