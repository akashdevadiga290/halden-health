import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Heading,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  adminExtFetch,
  type AdminRbacUsersPayload,
  type HaldenAdminRole,
} from "../../_lib/admin-extensions-api"

/**
 * Admin Team Roles & RBAC page displaying Medusa RBAC license status and allowing
 * super_admin operators to assign super_admin, support_agent, or science_editor roles.
 */
const TeamRolesAdminPage = () => {
  const [data, setData] = useState<AdminRbacUsersPayload | null>(null)
  const [loading, setLoading] = useState(true)

  /**
   * Loads Admin users and current Medusa RBAC registration status.
   */
  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminExtFetch<AdminRbacUsersPayload>("/admin/rbac/users")
      setData(res)
    } catch (err) {
      toast.error("Failed to load Team Roles", {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  /**
   * Assigns an updated Halden role on a specific user via POST /admin/rbac/users/:id/role.
   */
  const updateRole = async (userId: string, role: HaldenAdminRole) => {
    try {
      await adminExtFetch(`/admin/rbac/users/${userId}/role`, {
        method: "POST",
        body: { role },
      })
      toast.success(`Updated role to ${role}`)
      await loadUsers()
    } catch (err) {
      toast.error("Failed to update role", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Heading level="h1">Team Roles &amp; Permissions</Heading>
            {data && (
              <Badge color={data.rbac_module_active ? "green" : "blue"}>
                {data.rbac_module_active
                  ? "Medusa RBAC Licensed"
                  : "Middleware Role Guard Active"}
              </Badge>
            )}
          </div>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Assign <strong>support_agent</strong> for limited subscription actions
            and audited Quiz Response viewing, <strong>science_editor</strong>{" "}
            for Science/Interaction Rule updates, or <strong>super_admin</strong>.
            Create dedicated operator logins with{" "}
            <code>medusa user -e support@halden.local -p &lt;password&gt;</code>{" "}
            so you do not lock yourself out.
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={() => void loadUsers()}>
          Refresh
        </Button>
      </div>

      <div className="px-6 py-4">
        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">
            Loading admin users...
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Email</Table.HeaderCell>
                <Table.HeaderCell>Name</Table.HeaderCell>
                <Table.HeaderCell>Effective Role</Table.HeaderCell>
                <Table.HeaderCell>Assign Role</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {(data?.users ?? []).map((u) => {
                const isSelf =
                  Boolean(data?.current_user_id) && u.id === data?.current_user_id
                return (
                  <Table.Row key={u.id}>
                    <Table.Cell>
                      <div className="flex items-center gap-2">
                        <Text size="small" weight="plus">
                          {u.email}
                        </Text>
                        {isSelf && <Badge color="grey">You</Badge>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">
                        {[u.first_name, u.last_name].filter(Boolean).join(" ") ||
                          "-"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge
                        color={
                          u.role === "support_agent"
                            ? "blue"
                            : u.role === "science_editor"
                            ? "orange"
                            : "green"
                        }
                      >
                        {u.role}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-2">
                        <div className="w-48">
                          <Select
                            value={u.role}
                            disabled={isSelf}
                            onValueChange={(val) =>
                              void updateRole(u.id, val as HaldenAdminRole)
                            }
                          >
                            <Select.Trigger>
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="super_admin">
                                super_admin
                              </Select.Item>
                              <Select.Item value="support_agent">
                                support_agent
                              </Select.Item>
                              <Select.Item value="science_editor">
                                science_editor
                              </Select.Item>
                            </Select.Content>
                          </Select>
                        </div>
                        {isSelf && (
                          <Text size="xsmall" className="text-ui-fg-subtle">
                            Self-demotion locked
                          </Text>
                        )}
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Team Roles",
})

export default TeamRolesAdminPage
