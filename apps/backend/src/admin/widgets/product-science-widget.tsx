import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Input,
  Label,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  adminScienceFetch,
  fetchAllSciencePages,
  type AdminCertificate,
  type AdminFormulaLine,
  type AdminGoal,
  type AdminIngredient,
} from "../_lib/science-api"

/**
 * Product detail widget showing linked Goals, Formula Lines (with study-dose %),
 * Batch Certificates, and demo review count, with inline editing drawers.
 */
const ProductScienceWidget = ({ data }: DetailWidgetProps<AdminProduct>) => {
  const [allGoals, setAllGoals] = useState<AdminGoal[]>([])
  const [allIngredients, setAllIngredients] = useState<AdminIngredient[]>([])
  const [selectedGoalIds, setSelectedGoalIds] = useState<string[]>([])
  const [formulaLines, setFormulaLines] = useState<AdminFormulaLine[]>([])
  const [certificates, setCertificates] = useState<AdminCertificate[]>([])
  const [reviewCount, setReviewCount] = useState(0)

  const [lineDrawerOpen, setLineDrawerOpen] = useState(false)
  const [lineForm, setLineForm] = useState({
    ingredient_id: "",
    amount_per_serving: "",
    unit: "mg",
    form_used: "",
    study_dose: "",
    is_lead: false,
  })

  const [certDrawerOpen, setCertDrawerOpen] = useState(false)
  const [certForm, setCertForm] = useState({
    batch_code: "",
    purity_percent: "99.4",
    potency_percent_of_label: "100.5",
    lab_name: "Halden Analytical Labs (Demo)",
  })

  /**
   * Loads product-specific Science links and catalog lookup options.
   */
  const loadProductScience = useCallback(async () => {
    try {
      const [prodSci, goalsList, ingList] = await Promise.all([
        adminScienceFetch<{
          goals: { id: string; name: string }[]
          formula_lines: AdminFormulaLine[]
          certificates: AdminCertificate[]
          review_count: number
        }>(`/admin/science/products/${data.id}`),
        fetchAllSciencePages<AdminGoal>("/admin/science/goals", "goals"),
        fetchAllSciencePages<AdminIngredient>(
          "/admin/science/ingredients",
          "ingredients"
        ),
      ])
      setAllGoals(goalsList)
      setAllIngredients(ingList)
      setSelectedGoalIds(prodSci.goals.map((g) => g.id))
      setFormulaLines(prodSci.formula_lines)
      setCertificates(prodSci.certificates)
      setReviewCount(prodSci.review_count)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load Product Science"
      )
    }
  }, [data.id])

  useEffect(() => {
    void loadProductScience()
  }, [loadProductScience])

  /**
   * Toggles a Goal assignment on this Product and saves via Admin API.
   */
  const toggleGoal = async (goalId: string) => {
    const nextIds = selectedGoalIds.includes(goalId)
      ? selectedGoalIds.filter((id) => id !== goalId)
      : [...selectedGoalIds, goalId]
    setSelectedGoalIds(nextIds)
    try {
      await adminScienceFetch(`/admin/science/products/${data.id}`, {
        method: "POST",
        body: { goal_ids: nextIds },
      })
      toast.success("Product goals updated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update goals")
    }
  }

  /**
   * Creates a new FormulaLine linked to this Product.
   */
  const addFormulaLine = async () => {
    try {
      await adminScienceFetch("/admin/science/formula-lines", {
        method: "POST",
        body: {
          product_id: data.id,
          ingredient_id: lineForm.ingredient_id || allIngredients[0]?.id,
          amount_per_serving: Number(lineForm.amount_per_serving),
          unit: lineForm.unit.trim(),
          form_used: lineForm.form_used.trim() || null,
          study_dose: lineForm.study_dose ? Number(lineForm.study_dose) : null,
          is_lead: lineForm.is_lead,
          display_order: formulaLines.length,
        },
      })
      toast.success("Formula line added")
      setLineDrawerOpen(false)
      await loadProductScience()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add formula line"
      )
    }
  }

  /**
   * Removes a FormulaLine from this Product.
   */
  const removeFormulaLine = async (lineId: string) => {
    try {
      await adminScienceFetch(`/admin/science/formula-lines/${lineId}`, {
        method: "DELETE",
      })
      toast.success("Formula line removed")
      await loadProductScience()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove formula line"
      )
    }
  }

  /**
   * Creates a new Batch Certificate linked to this Product.
   */
  const addCertificate = async () => {
    try {
      await adminScienceFetch("/admin/science/certificates", {
        method: "POST",
        body: {
          product_id: data.id,
          batch_code: certForm.batch_code.trim(),
          tested_at: new Date().toISOString(),
          test_results: {
            purity_percent: Number(certForm.purity_percent),
            heavy_metals: "Pass",
            microbes: "Pass",
            potency_percent_of_label: Number(certForm.potency_percent_of_label),
            lab_name: certForm.lab_name.trim(),
          },
          is_demo_data: true,
        },
      })
      toast.success("Batch certificate added")
      setCertDrawerOpen(false)
      await loadProductScience()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add certificate"
      )
    }
  }

  /**
   * Removes a Batch Certificate from this Product.
   */
  const removeCertificate = async (certId: string) => {
    try {
      await adminScienceFetch(`/admin/science/certificates/${certId}`, {
        method: "DELETE",
      })
      toast.success("Certificate removed")
      await loadProductScience()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove certificate"
      )
    }
  }

  return (
    <Container className="p-0">
      <div className="border-ui-border-base flex items-center justify-between border-b px-6 py-4">
        <div>
          <Heading level="h2">Science Formula & Batch Quality</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Demo data · {reviewCount} mock review(s) linked
          </Text>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setLineForm({
                ingredient_id: allIngredients[0]?.id ?? "",
                amount_per_serving: "",
                unit: "mg",
                form_used: "",
                study_dose: "",
                is_lead: formulaLines.length === 0,
              })
              setLineDrawerOpen(true)
            }}
          >
            Add Formula Line
          </Button>
          <Button
            size="small"
            variant="secondary"
            onClick={() => {
              setCertForm({
                batch_code: "",
                purity_percent: "99.4",
                potency_percent_of_label: "100.5",
                lab_name: "Halden Analytical Labs (Demo)",
              })
              setCertDrawerOpen(true)
            }}
          >
            Add Certificate
          </Button>
        </div>
      </div>

      <div className="border-ui-border-base border-b px-6 py-4">
        <Text size="small" weight="plus" className="mb-2">
          Linked Health Goals
        </Text>
        <div className="flex flex-wrap gap-2">
          {allGoals.map((goal) => {
            const active = selectedGoalIds.includes(goal.id)
            return (
              <Button
                key={goal.id}
                size="small"
                variant={active ? "primary" : "secondary"}
                onClick={() => void toggleGoal(goal.id)}
              >
                {goal.name}
              </Button>
            )
          })}
        </div>
      </div>

      <div className="border-ui-border-base border-b px-6 py-4">
        <Text size="small" weight="plus" className="mb-2">
          Formula per Serving ({formulaLines.length})
        </Text>
        {formulaLines.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">
            No formula lines linked yet.
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Ingredient</Table.HeaderCell>
                <Table.HeaderCell>Dose</Table.HeaderCell>
                <Table.HeaderCell>vs Study Dose</Table.HeaderCell>
                <Table.HeaderCell className="text-right">
                  Action
                </Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {formulaLines.map((line) => (
                <Table.Row key={line.id}>
                  <Table.Cell className="font-medium">
                    {line.ingredient?.name ?? line.ingredient_id}{" "}
                    {line.is_lead ? <Badge color="blue">Lead</Badge> : null}
                  </Table.Cell>
                  <Table.Cell>
                    {line.amount_per_serving} {line.unit}
                  </Table.Cell>
                  <Table.Cell>
                    {line.study_dose_pct !== null ? (
                      <Badge color={line.is_under_dosed ? "red" : "green"}>
                        {line.study_dose_pct}%{" "}
                        {line.is_under_dosed ? "(Under-dosed)" : ""}
                      </Badge>
                    ) : (
                      "-"
                    )}
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="small"
                      variant="transparent"
                      onClick={() => void removeFormulaLine(line.id)}
                    >
                      Remove
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>

      <div className="px-6 py-4">
        <Text size="small" weight="plus" className="mb-2">
          Batch Certificates ({certificates.length})
        </Text>
        {certificates.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle">
            No batch certificates linked yet.
          </Text>
        ) : (
          <div className="flex flex-wrap gap-2">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="border-ui-border-base flex items-center gap-2 rounded-md border px-3 py-1.5"
              >
                <Text size="small" className="font-mono">
                  {cert.batch_code} ({cert.test_results?.purity_percent}% purity)
                </Text>
                <Button
                  size="small"
                  variant="transparent"
                  onClick={() => void removeCertificate(cert.id)}
                >
                  x
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Drawer open={lineDrawerOpen} onOpenChange={setLineDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Add Formula Line</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3">
            <div>
              <Label>Ingredient</Label>
              <Select
                value={lineForm.ingredient_id}
                onValueChange={(val) =>
                  setLineForm({ ...lineForm, ingredient_id: val })
                }
              >
                <Select.Trigger>
                  <Select.Value placeholder="Select ingredient" />
                </Select.Trigger>
                <Select.Content>
                  {allIngredients.map((ing) => (
                    <Select.Item key={ing.id} value={ing.id}>
                      {ing.name} ({ing.form})
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Amount per Serving</Label>
                <Input
                  type="number"
                  value={lineForm.amount_per_serving}
                  onChange={(e) =>
                    setLineForm({
                      ...lineForm,
                      amount_per_serving: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <Label>Unit</Label>
                <Input
                  value={lineForm.unit}
                  onChange={(e) =>
                    setLineForm({ ...lineForm, unit: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Study Dose Benchmark (same unit, optional)</Label>
              <Input
                type="number"
                value={lineForm.study_dose}
                onChange={(e) =>
                  setLineForm({ ...lineForm, study_dose: e.target.value })
                }
              />
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void addFormulaLine()}>
              Add
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      <Drawer open={certDrawerOpen} onOpenChange={setCertDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Add Batch Certificate</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3">
            <div>
              <Label>Batch Code</Label>
              <Input
                value={certForm.batch_code}
                onChange={(e) =>
                  setCertForm({ ...certForm, batch_code: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Purity %</Label>
                <Input
                  type="number"
                  value={certForm.purity_percent}
                  onChange={(e) =>
                    setCertForm({ ...certForm, purity_percent: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Potency % of Label</Label>
                <Input
                  type="number"
                  value={certForm.potency_percent_of_label}
                  onChange={(e) =>
                    setCertForm({
                      ...certForm,
                      potency_percent_of_label: e.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Fictional Lab Name</Label>
              <Input
                value={certForm.lab_name}
                onChange={(e) =>
                  setCertForm({ ...certForm, lab_name: e.target.value })
                }
              />
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void addCertificate()}>
              Add
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details",
})

export default ProductScienceWidget
