import { defineRouteConfig } from "@medusajs/admin-sdk"
import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Input,
  Label,
  Select,
  Switch,
  Table,
  Tabs,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  adminExtFetch,
  type AdminSafetyRule,
} from "../../_lib/admin-extensions-api"
import {
  adminScienceFetch,
  fetchAllSciencePages,
  formatCertificateMetric,
  type AdminCertificate,
  type AdminEvidenceGrade,
  type AdminGoal,
  type AdminIngredient,
  type AdminStudy,
} from "../../_lib/science-api"

const PAGE_SIZE = 50

/**
 * Renders Previous / Next pagination controls and total count summary for Admin Science tables.
 */
const PaginationBar = ({
  page,
  total,
  onPageChange,
}: {
  page: number
  total: number
  onPageChange: (nextPage: number) => void
}) => {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const start = total === 0 ? 0 : page * PAGE_SIZE + 1
  const end = Math.min(total, (page + 1) * PAGE_SIZE)

  return (
    <div className="border-ui-border-base mt-4 flex items-center justify-between border-t pt-3">
      <Text size="small" className="text-ui-fg-subtle">
        Showing {start}-{end} of {total}
      </Text>
      <div className="flex items-center gap-2">
        <Button
          size="small"
          variant="secondary"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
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
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}

/**
 * Maps an evidence grade code to a semantic Medusa UI badge color.
 */
const gradeBadgeColor = (
  grade: string
): "green" | "blue" | "orange" | "grey" => {
  if (grade === "A") {
    return "green"
  }
  if (grade === "B") {
    return "blue"
  }
  if (grade === "C") {
    return "orange"
  }
  return "grey"
}

/**
 * Admin Science management page for listing, creating, and editing Goals, Ingredients,
 * Evidence Grades, Mock Studies, and Batch Certificates.
 */
const ScienceAdminPage = () => {
  const [goals, setGoals] = useState<AdminGoal[]>([])
  const [goalCount, setGoalCount] = useState(0)
  const [goalPage, setGoalPage] = useState(0)

  const [ingredients, setIngredients] = useState<AdminIngredient[]>([])
  const [ingCount, setIngCount] = useState(0)
  const [ingPage, setIngPage] = useState(0)

  const [allGoals, setAllGoals] = useState<AdminGoal[]>([])
  const [allIngredients, setAllIngredients] = useState<AdminIngredient[]>([])

  const [grades, setGrades] = useState<AdminEvidenceGrade[]>([])
  const [gradeCount, setGradeCount] = useState(0)
  const [gradePage, setGradePage] = useState(0)

  const [studies, setStudies] = useState<AdminStudy[]>([])
  const [studyCount, setStudyCount] = useState(0)
  const [studyPage, setStudyPage] = useState(0)

  const [certificates, setCertificates] = useState<AdminCertificate[]>([])
  const [certCount, setCertCount] = useState(0)
  const [certPage, setCertPage] = useState(0)

  const [safetyRules, setSafetyRules] = useState<AdminSafetyRule[]>([])
  const [safetyRuleCount, setSafetyRuleCount] = useState(0)
  const [safetyRulePage, setSafetyRulePage] = useState(0)
  const [safetyDrawerOpen, setSafetyDrawerOpen] = useState(false)
  const [editingSafetyRule, setEditingSafetyRule] =
    useState<AdminSafetyRule | null>(null)
  const [safetyForm, setSafetyForm] = useState({
    code: "",
    ingredient_slug: "",
    trigger_type: "medication" as AdminSafetyRule["trigger_type"],
    trigger_code: "",
    severity: "caution" as AdminSafetyRule["severity"],
    headline: "",
    plain_reason: "",
    guidance: "",
    is_active: true,
  })

  const [loading, setLoading] = useState(true)

  const [goalDrawerOpen, setGoalDrawerOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<AdminGoal | null>(null)
  const [goalForm, setGoalForm] = useState({
    slug: "",
    name: "",
    tagline: "",
    explainer: "",
    tipsText: "",
  })

  const [ingDrawerOpen, setIngDrawerOpen] = useState(false)
  const [editingIng, setEditingIng] = useState<AdminIngredient | null>(null)
  const [ingForm, setIngForm] = useState({
    slug: "",
    name: "",
    form: "",
    why_form: "",
    source: "",
    description: "",
    upper_limit: "",
    safety_notes: "",
    allergensText: "",
  })

  const [gradeDrawerOpen, setGradeDrawerOpen] = useState(false)
  const [editingGrade, setEditingGrade] = useState<AdminEvidenceGrade | null>(
    null
  )
  const [gradeForm, setGradeForm] = useState({
    ingredient_id: "",
    goal_id: "",
    grade: "B" as "A" | "B" | "C" | "UNGRADED",
    summary: "",
    typical_study_dose: "",
    typical_study_unit: "mg",
  })

  const [studyDrawerOpen, setStudyDrawerOpen] = useState(false)
  const [editingStudy, setEditingStudy] = useState<AdminStudy | null>(null)
  const [studyForm, setStudyForm] = useState({
    ingredient_id: "",
    goal_id: "",
    title: "",
    journal: "",
    year: "2024",
    participants: "120",
    weeks: "8",
    outcome: "",
    grade: "B" as "A" | "B" | "C",
  })

  /**
   * Loads the current page of all Science tabs plus complete option lists for drawers.
   */
  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [gRes, iRes, eRes, sRes, cRes, fullGoals, fullIngredients] =
        await Promise.all([
          adminScienceFetch<{ goals: AdminGoal[]; count: number }>(
            `/admin/science/goals?limit=${PAGE_SIZE}&offset=${goalPage * PAGE_SIZE}`
          ),
          adminScienceFetch<{ ingredients: AdminIngredient[]; count: number }>(
            `/admin/science/ingredients?limit=${PAGE_SIZE}&offset=${ingPage * PAGE_SIZE}`
          ),
          adminScienceFetch<{
            evidence_grades: AdminEvidenceGrade[]
            count: number
          }>(
            `/admin/science/evidence-grades?limit=${PAGE_SIZE}&offset=${gradePage * PAGE_SIZE}`
          ),
          adminScienceFetch<{ studies: AdminStudy[]; count: number }>(
            `/admin/science/studies?limit=${PAGE_SIZE}&offset=${studyPage * PAGE_SIZE}`
          ),
          adminScienceFetch<{ certificates: AdminCertificate[]; count: number }>(
            `/admin/science/certificates?limit=${PAGE_SIZE}&offset=${certPage * PAGE_SIZE}`
          ),
          fetchAllSciencePages<AdminGoal>("/admin/science/goals", "goals"),
          fetchAllSciencePages<AdminIngredient>(
            "/admin/science/ingredients",
            "ingredients"
          ),
        ])
      setGoals(gRes.goals)
      setGoalCount(gRes.count)
      setIngredients(iRes.ingredients)
      setIngCount(iRes.count)
      setGrades(eRes.evidence_grades)
      setGradeCount(eRes.count)
      setStudies(sRes.studies)
      setStudyCount(sRes.count)
      setCertificates(cRes.certificates)
      setCertCount(cRes.count)
      setAllGoals(fullGoals)
      setAllIngredients(fullIngredients)

      try {
        const srRes = await adminExtFetch<{
          rules: AdminSafetyRule[]
          count: number
        }>(
          `/admin/safety/rules?limit=${PAGE_SIZE}&offset=${
            safetyRulePage * PAGE_SIZE
          }`
        )
        setSafetyRules(srRes.rules ?? [])
        setSafetyRuleCount(srRes.count ?? 0)
      } catch {
        setSafetyRules([])
        setSafetyRuleCount(0)
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to load Science data"
      )
    } finally {
      setLoading(false)
    }
  }, [goalPage, ingPage, gradePage, studyPage, certPage, safetyRulePage])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  /**
   * Opens the Goal drawer for creating or editing a health goal.
   */
  const openGoalEditor = (goal: AdminGoal | null) => {
    setEditingGoal(goal)
    setGoalForm({
      slug: goal?.slug ?? "",
      name: goal?.name ?? "",
      tagline: goal?.tagline ?? "",
      explainer: goal?.explainer ?? "",
      tipsText: Array.isArray(goal?.lifestyle_tips)
        ? goal.lifestyle_tips.join("\n")
        : "",
    })
    setGoalDrawerOpen(true)
  }

  /**
   * Submits Goal creation or update payload to the Admin Science API.
   */
  const saveGoal = async () => {
    try {
      const payload = {
        slug: goalForm.slug.trim(),
        name: goalForm.name.trim(),
        tagline: goalForm.tagline.trim() || null,
        explainer: goalForm.explainer.trim(),
        lifestyle_tips: goalForm.tipsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      }
      if (editingGoal) {
        await adminScienceFetch(`/admin/science/goals/${editingGoal.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success("Goal updated")
      } else {
        await adminScienceFetch("/admin/science/goals", {
          method: "POST",
          body: payload,
        })
        toast.success("Goal created")
      }
      setGoalDrawerOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save goal")
    }
  }

  /**
   * Opens the Ingredient drawer for creating or editing an ingredient.
   */
  const openIngredientEditor = (ing: AdminIngredient | null) => {
    setEditingIng(ing)
    setIngForm({
      slug: ing?.slug ?? "",
      name: ing?.name ?? "",
      form: ing?.form ?? "",
      why_form: ing?.why_form ?? "",
      source: ing?.source ?? "",
      description: ing?.description ?? "",
      upper_limit: ing?.upper_limit ?? "",
      safety_notes: ing?.safety_notes ?? "",
      allergensText: Array.isArray(ing?.allergens)
        ? ing.allergens.join(", ")
        : "",
    })
    setIngDrawerOpen(true)
  }

  /**
   * Submits Ingredient creation or update payload to the Admin Science API.
   */
  const saveIngredient = async () => {
    try {
      const payload = {
        slug: ingForm.slug.trim(),
        name: ingForm.name.trim(),
        form: ingForm.form.trim(),
        why_form: ingForm.why_form.trim() || null,
        source: ingForm.source.trim(),
        description: ingForm.description.trim() || null,
        upper_limit: ingForm.upper_limit.trim() || null,
        safety_notes: ingForm.safety_notes.trim() || null,
        allergens: ingForm.allergensText
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      }
      if (editingIng) {
        await adminScienceFetch(`/admin/science/ingredients/${editingIng.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success("Ingredient updated")
      } else {
        await adminScienceFetch("/admin/science/ingredients", {
          method: "POST",
          body: payload,
        })
        toast.success("Ingredient created")
      }
      setIngDrawerOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save ingredient"
      )
    }
  }

  /**
   * Opens the Evidence Grade drawer for creating or editing a grade pair.
   */
  const openGradeEditor = (eg: AdminEvidenceGrade | null) => {
    setEditingGrade(eg)
    setGradeForm({
      ingredient_id: eg?.ingredient_id ?? allIngredients[0]?.id ?? "",
      goal_id: eg?.goal_id ?? allGoals[0]?.id ?? "",
      grade: eg?.grade ?? "B",
      summary: eg?.summary ?? "",
      typical_study_dose:
        eg?.typical_study_dose !== null && eg?.typical_study_dose !== undefined
          ? String(eg.typical_study_dose)
          : "",
      typical_study_unit: eg?.typical_study_unit ?? "mg",
    })
    setGradeDrawerOpen(true)
  }

  /**
   * Submits EvidenceGrade creation or update payload to the Admin Science API.
   */
  const saveGrade = async () => {
    try {
      const payload = {
        ingredient_id: gradeForm.ingredient_id,
        goal_id: gradeForm.goal_id,
        grade: gradeForm.grade,
        summary: gradeForm.summary.trim(),
        typical_study_dose: gradeForm.typical_study_dose
          ? Number(gradeForm.typical_study_dose)
          : null,
        typical_study_unit: gradeForm.typical_study_unit.trim() || null,
      }
      if (editingGrade) {
        await adminScienceFetch(
          `/admin/science/evidence-grades/${editingGrade.id}`,
          { method: "POST", body: payload }
        )
        toast.success("Evidence grade updated")
      } else {
        await adminScienceFetch("/admin/science/evidence-grades", {
          method: "POST",
          body: payload,
        })
        toast.success("Evidence grade created")
      }
      setGradeDrawerOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save grade")
    }
  }

  /**
   * Opens the Study drawer for creating or editing a mock study card.
   */
  const openStudyEditor = (study: AdminStudy | null) => {
    setEditingStudy(study)
    setStudyForm({
      ingredient_id: study?.ingredient_id ?? allIngredients[0]?.id ?? "",
      goal_id: study?.goal_id ?? allGoals[0]?.id ?? "",
      title: study?.title ?? "",
      journal: study?.journal ?? "",
      year: String(study?.year ?? 2024),
      participants: String(study?.participants ?? 120),
      weeks: String(study?.weeks ?? 8),
      outcome: study?.outcome ?? "",
      grade: study?.grade ?? "B",
    })
    setStudyDrawerOpen(true)
  }

  /**
   * Submits Study creation or update payload to the Admin Science API.
   */
  const saveStudy = async () => {
    try {
      const payload = {
        ingredient_id: studyForm.ingredient_id,
        goal_id: studyForm.goal_id,
        title: studyForm.title.trim(),
        journal: studyForm.journal.trim(),
        year: Number(studyForm.year),
        participants: Number(studyForm.participants),
        weeks: Number(studyForm.weeks),
        outcome: studyForm.outcome.trim(),
        grade: studyForm.grade,
        is_demo_data: true,
      }
      if (editingStudy) {
        await adminScienceFetch(`/admin/science/studies/${editingStudy.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success("Study updated")
      } else {
        await adminScienceFetch("/admin/science/studies", {
          method: "POST",
          body: payload,
        })
        toast.success("Study created")
      }
      setStudyDrawerOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save study")
    }
  }

  /**
   * Opens the Safety InteractionRule drawer for creating or editing a clinical interaction rule.
   */
  const openSafetyRuleEditor = (rule: AdminSafetyRule | null) => {
    setEditingSafetyRule(rule)
    setSafetyForm({
      code: rule?.code ?? "",
      ingredient_slug: rule?.ingredient_slug ?? allIngredients[0]?.slug ?? "",
      trigger_type: rule?.trigger_type ?? "medication",
      trigger_code: rule?.trigger_code ?? "",
      severity: rule?.severity ?? "caution",
      headline: rule?.headline ?? "",
      plain_reason: rule?.plain_reason ?? "",
      guidance: rule?.guidance ?? "",
      is_active: rule?.is_active ?? true,
    })
    setSafetyDrawerOpen(true)
  }

  /**
   * Submits creation or update of a Safety InteractionRule to /admin/safety/rules.
   */
  const saveSafetyRule = async () => {
    try {
      const payload = {
        code: safetyForm.code.trim(),
        ingredient_slug: safetyForm.ingredient_slug.trim(),
        trigger_type: safetyForm.trigger_type,
        trigger_code: safetyForm.trigger_code.trim(),
        severity: safetyForm.severity,
        headline: safetyForm.headline.trim(),
        plain_reason: safetyForm.plain_reason.trim(),
        guidance: safetyForm.guidance.trim(),
        is_active: safetyForm.is_active,
      }
      if (editingSafetyRule) {
        await adminExtFetch(`/admin/safety/rules/${editingSafetyRule.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success(`Updated rule ${payload.code.toUpperCase()}`)
      } else {
        await adminExtFetch("/admin/safety/rules", {
          method: "POST",
          body: payload,
        })
        toast.success(`Created rule ${payload.code.toUpperCase()}`)
      }
      setSafetyDrawerOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save interaction rule"
      )
    }
  }

  /**
   * Deletes an InteractionRule record via Admin Safety API.
   */
  const deleteSafetyRule = async (rule: AdminSafetyRule) => {
    try {
      await adminExtFetch(`/admin/safety/rules/${rule.id}`, {
        method: "DELETE",
      })
      toast.success(`Deleted rule ${rule.code}`)
      await loadAll()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete interaction rule"
      )
    }
  }

  return (
    <Container className="p-0">
      <div className="border-ui-border-base flex items-center justify-between border-b px-6 py-4">
        <div>
          <Heading level="h1">Science Layer (Demo Data)</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Manage goals, ingredients, evidence grades, mock clinical studies,
            and batch certificates.
          </Text>
        </div>
        <Button size="small" variant="secondary" onClick={() => void loadAll()}>
          Refresh
        </Button>
      </div>

      <div className="p-6">
        {loading ? (
          <Text size="small" className="text-ui-fg-subtle">
            Loading Science records...
          </Text>
        ) : (
          <Tabs defaultValue="goals">
            <Tabs.List>
              <Tabs.Trigger value="goals">Goals ({goalCount})</Tabs.Trigger>
              <Tabs.Trigger value="ingredients">
                Ingredients ({ingCount})
              </Tabs.Trigger>
              <Tabs.Trigger value="grades">
                Evidence Grades ({gradeCount})
              </Tabs.Trigger>
              <Tabs.Trigger value="studies">
                Studies ({studyCount})
              </Tabs.Trigger>
              <Tabs.Trigger value="certificates">
                Certificates ({certCount})
              </Tabs.Trigger>
              <Tabs.Trigger value="interaction-rules">
                Interaction Rules ({safetyRuleCount})
              </Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="goals" className="pt-4">
              <div className="mb-3 flex justify-end">
                <Button size="small" onClick={() => openGoalEditor(null)}>
                  New Goal
                </Button>
              </div>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Name</Table.HeaderCell>
                    <Table.HeaderCell>Slug</Table.HeaderCell>
                    <Table.HeaderCell>Tagline</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Action
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {goals.map((goal) => (
                    <Table.Row key={goal.id}>
                      <Table.Cell className="font-medium">
                        {goal.name}
                      </Table.Cell>
                      <Table.Cell>{goal.slug}</Table.Cell>
                      <Table.Cell>{goal.tagline ?? "-"}</Table.Cell>
                      <Table.Cell className="text-right">
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openGoalEditor(goal)}
                        >
                          Edit
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={goalPage}
                total={goalCount}
                onPageChange={setGoalPage}
              />
            </Tabs.Content>

            <Tabs.Content value="ingredients" className="pt-4">
              <div className="mb-3 flex justify-end">
                <Button size="small" onClick={() => openIngredientEditor(null)}>
                  New Ingredient
                </Button>
              </div>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Name</Table.HeaderCell>
                    <Table.HeaderCell>Form</Table.HeaderCell>
                    <Table.HeaderCell>Upper Limit</Table.HeaderCell>
                    <Table.HeaderCell>Allergens</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Action
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {ingredients.map((ing) => (
                    <Table.Row key={ing.id}>
                      <Table.Cell className="font-medium">
                        {ing.name}
                      </Table.Cell>
                      <Table.Cell>{ing.form}</Table.Cell>
                      <Table.Cell>{ing.upper_limit ?? "-"}</Table.Cell>
                      <Table.Cell>
                        {Array.isArray(ing.allergens) &&
                        ing.allergens.length > 0
                          ? ing.allergens.join(", ")
                          : "None"}
                      </Table.Cell>
                      <Table.Cell className="text-right">
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openIngredientEditor(ing)}
                        >
                          Edit
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={ingPage}
                total={ingCount}
                onPageChange={setIngPage}
              />
            </Tabs.Content>

            <Tabs.Content value="grades" className="pt-4">
              <div className="mb-3 flex justify-end">
                <Button size="small" onClick={() => openGradeEditor(null)}>
                  New Grade
                </Button>
              </div>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Ingredient</Table.HeaderCell>
                    <Table.HeaderCell>Goal</Table.HeaderCell>
                    <Table.HeaderCell>Grade</Table.HeaderCell>
                    <Table.HeaderCell>Study Dose</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Action
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {grades.map((eg) => (
                    <Table.Row key={eg.id}>
                      <Table.Cell className="font-medium">
                        {eg.ingredient?.name ?? eg.ingredient_id}
                      </Table.Cell>
                      <Table.Cell>{eg.goal?.name ?? eg.goal_id}</Table.Cell>
                      <Table.Cell>
                        <Badge color={gradeBadgeColor(eg.grade)}>
                          Grade {eg.grade}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell>
                        {eg.typical_study_dose
                          ? `${eg.typical_study_dose} ${eg.typical_study_unit ?? ""}`
                          : "-"}
                      </Table.Cell>
                      <Table.Cell className="text-right">
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openGradeEditor(eg)}
                        >
                          Edit
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={gradePage}
                total={gradeCount}
                onPageChange={setGradePage}
              />
            </Tabs.Content>

            <Tabs.Content value="studies" className="pt-4">
              <div className="mb-3 flex justify-end">
                <Button size="small" onClick={() => openStudyEditor(null)}>
                  New Mock Study
                </Button>
              </div>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Title</Table.HeaderCell>
                    <Table.HeaderCell>Journal (Mock)</Table.HeaderCell>
                    <Table.HeaderCell>Year / N / Weeks</Table.HeaderCell>
                    <Table.HeaderCell>Grade</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Action
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {studies.map((st) => (
                    <Table.Row key={st.id}>
                      <Table.Cell className="max-w-xs truncate font-medium">
                        {st.title}
                      </Table.Cell>
                      <Table.Cell>{st.journal}</Table.Cell>
                      <Table.Cell>
                        {st.year} · n={st.participants} · {st.weeks}w
                      </Table.Cell>
                      <Table.Cell>
                        <Badge color={gradeBadgeColor(st.grade)}>
                          {st.grade}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell className="text-right">
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openStudyEditor(st)}
                        >
                          Edit
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={studyPage}
                total={studyCount}
                onPageChange={setStudyPage}
              />
            </Tabs.Content>

            <Tabs.Content value="certificates" className="pt-4">
              <Text size="small" className="text-ui-fg-subtle mb-3">
                Showing batch certificates (50 per page). Edit product-specific
                certificates from each Product detail page.
              </Text>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Batch Code</Table.HeaderCell>
                    <Table.HeaderCell>Purity</Table.HeaderCell>
                    <Table.HeaderCell>Potency vs Label</Table.HeaderCell>
                    <Table.HeaderCell>Heavy Metals / Microbes</Table.HeaderCell>
                    <Table.HeaderCell>Tested Date</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {certificates.map((cert) => (
                    <Table.Row key={cert.id}>
                      <Table.Cell className="font-mono font-medium">
                        {cert.batch_code}
                      </Table.Cell>
                      <Table.Cell>
                        {cert.test_results?.purity_percent}%
                      </Table.Cell>
                      <Table.Cell>
                        {cert.test_results?.potency_percent_of_label}%
                      </Table.Cell>
                      <Table.Cell>
                        {formatCertificateMetric(
                          cert.test_results?.heavy_metals
                        )}{" "}
                        /{" "}
                        {formatCertificateMetric(cert.test_results?.microbes)}
                      </Table.Cell>
                      <Table.Cell>
                        {new Date(cert.tested_at).toLocaleDateString()}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={certPage}
                total={certCount}
                onPageChange={setCertPage}
              />
            </Tabs.Content>

            <Tabs.Content value="interaction-rules" className="pt-4">
              <div className="mb-3 flex justify-end">
                <Button
                  size="small"
                  onClick={() => openSafetyRuleEditor(null)}
                >
                  New Interaction Rule
                </Button>
              </div>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Code</Table.HeaderCell>
                    <Table.HeaderCell>Ingredient</Table.HeaderCell>
                    <Table.HeaderCell>Trigger</Table.HeaderCell>
                    <Table.HeaderCell>Severity</Table.HeaderCell>
                    <Table.HeaderCell>Headline</Table.HeaderCell>
                    <Table.HeaderCell>Status</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Actions
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {safetyRules.map((rule) => (
                    <Table.Row key={rule.id}>
                      <Table.Cell className="font-medium">
                        {rule.code}
                      </Table.Cell>
                      <Table.Cell>{rule.ingredient_slug}</Table.Cell>
                      <Table.Cell>
                        <Text size="small">
                          {rule.trigger_type}: {rule.trigger_code}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Badge
                          color={
                            rule.severity === "exclude"
                              ? "orange"
                              : rule.severity === "caution"
                              ? "blue"
                              : "grey"
                          }
                        >
                          {rule.severity}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell className="max-w-xs">
                        <Text size="small" className="line-clamp-2">
                          {rule.headline}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Badge color={rule.is_active ? "green" : "grey"}>
                          {rule.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="small"
                            variant="secondary"
                            onClick={() => openSafetyRuleEditor(rule)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            variant="danger"
                            onClick={() => void deleteSafetyRule(rule)}
                          >
                            Delete
                          </Button>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <PaginationBar
                page={safetyRulePage}
                total={safetyRuleCount}
                onPageChange={setSafetyRulePage}
              />
            </Tabs.Content>
          </Tabs>
        )}
      </div>

      <Drawer open={safetyDrawerOpen} onOpenChange={setSafetyDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {editingSafetyRule
                ? `Edit Rule ${editingSafetyRule.code}`
                : "Create Interaction Rule"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Rule Code</Label>
                <Input
                  value={safetyForm.code}
                  onChange={(e) =>
                    setSafetyForm({ ...safetyForm, code: e.target.value })
                  }
                  placeholder="INT-31"
                />
              </div>
              <div>
                <Label>Ingredient Slug</Label>
                <Input
                  value={safetyForm.ingredient_slug}
                  onChange={(e) =>
                    setSafetyForm({
                      ...safetyForm,
                      ingredient_slug: e.target.value,
                    })
                  }
                  placeholder="vitamin-k2"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Trigger Type</Label>
                <Select
                  value={safetyForm.trigger_type}
                  onValueChange={(val) =>
                    setSafetyForm({
                      ...safetyForm,
                      trigger_type: val as AdminSafetyRule["trigger_type"],
                    })
                  }
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="medication">medication</Select.Item>
                    <Select.Item value="condition">condition</Select.Item>
                    <Select.Item value="life_stage">life_stage</Select.Item>
                    <Select.Item value="sensitivity">sensitivity</Select.Item>
                    <Select.Item value="diet_or_allergen">
                      diet_or_allergen
                    </Select.Item>
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Label>Trigger Code</Label>
                <Input
                  value={safetyForm.trigger_code}
                  onChange={(e) =>
                    setSafetyForm({
                      ...safetyForm,
                      trigger_code: e.target.value,
                    })
                  }
                  placeholder="blood_thinners"
                />
              </div>
            </div>
            <div>
              <Label>Severity</Label>
              <Select
                value={safetyForm.severity}
                onValueChange={(val) =>
                  setSafetyForm({
                    ...safetyForm,
                    severity: val as AdminSafetyRule["severity"],
                  })
                }
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="exclude">exclude</Select.Item>
                  <Select.Item value="caution">caution</Select.Item>
                  <Select.Item value="note">note</Select.Item>
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Headline</Label>
              <Input
                value={safetyForm.headline}
                onChange={(e) =>
                  setSafetyForm({ ...safetyForm, headline: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Plain-Language Reason</Label>
              <Textarea
                value={safetyForm.plain_reason}
                onChange={(e) =>
                  setSafetyForm({
                    ...safetyForm,
                    plain_reason: e.target.value,
                  })
                }
              />
            </div>
            <div>
              <Label>Customer Guidance</Label>
              <Textarea
                value={safetyForm.guidance}
                onChange={(e) =>
                  setSafetyForm({ ...safetyForm, guidance: e.target.value })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Active</Label>
              <Switch
                checked={safetyForm.is_active}
                onCheckedChange={(checked) =>
                  setSafetyForm({ ...safetyForm, is_active: checked })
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
            <Button size="small" onClick={() => void saveSafetyRule()}>
              Save Rule
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      <Drawer open={goalDrawerOpen} onOpenChange={setGoalDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {editingGoal ? "Edit Goal" : "Create Goal"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
            <div>
              <Label>Name</Label>
              <Input
                value={goalForm.name}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Slug</Label>
              <Input
                value={goalForm.slug}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, slug: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Tagline</Label>
              <Input
                value={goalForm.tagline}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, tagline: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Explainer</Label>
              <Textarea
                value={goalForm.explainer}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, explainer: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Lifestyle Tips (one per line)</Label>
              <Textarea
                value={goalForm.tipsText}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, tipsText: e.target.value })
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
            <Button size="small" onClick={() => void saveGoal()}>
              Save
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      <Drawer open={ingDrawerOpen} onOpenChange={setIngDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {editingIng ? "Edit Ingredient" : "Create Ingredient"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
            <div>
              <Label>Name</Label>
              <Input
                value={ingForm.name}
                onChange={(e) =>
                  setIngForm({ ...ingForm, name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Slug</Label>
              <Input
                value={ingForm.slug}
                onChange={(e) =>
                  setIngForm({ ...ingForm, slug: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Form Used</Label>
              <Input
                value={ingForm.form}
                onChange={(e) =>
                  setIngForm({ ...ingForm, form: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Why This Form</Label>
              <Textarea
                value={ingForm.why_form}
                onChange={(e) =>
                  setIngForm({ ...ingForm, why_form: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Source</Label>
              <Input
                value={ingForm.source}
                onChange={(e) =>
                  setIngForm({ ...ingForm, source: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Upper Limit</Label>
              <Input
                value={ingForm.upper_limit}
                onChange={(e) =>
                  setIngForm({ ...ingForm, upper_limit: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Allergens (comma-separated)</Label>
              <Input
                value={ingForm.allergensText}
                onChange={(e) =>
                  setIngForm({ ...ingForm, allergensText: e.target.value })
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
            <Button size="small" onClick={() => void saveIngredient()}>
              Save
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      <Drawer open={gradeDrawerOpen} onOpenChange={setGradeDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {editingGrade ? "Edit Evidence Grade" : "Create Evidence Grade"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
            <div>
              <Label>Ingredient</Label>
              <Select
                value={gradeForm.ingredient_id}
                onValueChange={(val) =>
                  setGradeForm({ ...gradeForm, ingredient_id: val })
                }
              >
                <Select.Trigger>
                  <Select.Value placeholder="Select ingredient" />
                </Select.Trigger>
                <Select.Content>
                  {allIngredients.map((ing) => (
                    <Select.Item key={ing.id} value={ing.id}>
                      {ing.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Goal</Label>
              <Select
                value={gradeForm.goal_id}
                onValueChange={(val) =>
                  setGradeForm({ ...gradeForm, goal_id: val })
                }
              >
                <Select.Trigger>
                  <Select.Value placeholder="Select goal" />
                </Select.Trigger>
                <Select.Content>
                  {allGoals.map((g) => (
                    <Select.Item key={g.id} value={g.id}>
                      {g.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Grade</Label>
              <Select
                value={gradeForm.grade}
                onValueChange={(val) =>
                  setGradeForm({
                    ...gradeForm,
                    grade: val as "A" | "B" | "C" | "UNGRADED",
                  })
                }
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="A">A (Strong)</Select.Item>
                  <Select.Item value="B">B (Moderate)</Select.Item>
                  <Select.Item value="C">C (Early)</Select.Item>
                  <Select.Item value="UNGRADED">Ungraded</Select.Item>
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Summary</Label>
              <Textarea
                value={gradeForm.summary}
                onChange={(e) =>
                  setGradeForm({ ...gradeForm, summary: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Typical Study Dose</Label>
                <Input
                  type="number"
                  value={gradeForm.typical_study_dose}
                  onChange={(e) =>
                    setGradeForm({
                      ...gradeForm,
                      typical_study_dose: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <Label>Unit</Label>
                <Input
                  value={gradeForm.typical_study_unit}
                  onChange={(e) =>
                    setGradeForm({
                      ...gradeForm,
                      typical_study_unit: e.target.value,
                    })
                  }
                />
              </div>
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void saveGrade()}>
              Save
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      <Drawer open={studyDrawerOpen} onOpenChange={setStudyDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {editingStudy ? "Edit Mock Study" : "Create Mock Study"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-3 overflow-y-auto">
            <div>
              <Label>Ingredient</Label>
              <Select
                value={studyForm.ingredient_id}
                onValueChange={(val) =>
                  setStudyForm({ ...studyForm, ingredient_id: val })
                }
              >
                <Select.Trigger>
                  <Select.Value placeholder="Select ingredient" />
                </Select.Trigger>
                <Select.Content>
                  {allIngredients.map((ing) => (
                    <Select.Item key={ing.id} value={ing.id}>
                      {ing.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Goal</Label>
              <Select
                value={studyForm.goal_id}
                onValueChange={(val) =>
                  setStudyForm({ ...studyForm, goal_id: val })
                }
              >
                <Select.Trigger>
                  <Select.Value placeholder="Select goal" />
                </Select.Trigger>
                <Select.Content>
                  {allGoals.map((g) => (
                    <Select.Item key={g.id} value={g.id}>
                      {g.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>Fictional Title</Label>
              <Input
                value={studyForm.title}
                onChange={(e) =>
                  setStudyForm({ ...studyForm, title: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Fictional Journal</Label>
              <Input
                value={studyForm.journal}
                onChange={(e) =>
                  setStudyForm({ ...studyForm, journal: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label>Year</Label>
                <Input
                  type="number"
                  value={studyForm.year}
                  onChange={(e) =>
                    setStudyForm({ ...studyForm, year: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Participants</Label>
                <Input
                  type="number"
                  value={studyForm.participants}
                  onChange={(e) =>
                    setStudyForm({ ...studyForm, participants: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Weeks</Label>
                <Input
                  type="number"
                  value={studyForm.weeks}
                  onChange={(e) =>
                    setStudyForm({ ...studyForm, weeks: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Grade</Label>
              <Select
                value={studyForm.grade}
                onValueChange={(val) =>
                  setStudyForm({
                    ...studyForm,
                    grade: val as "A" | "B" | "C",
                  })
                }
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="A">A</Select.Item>
                  <Select.Item value="B">B</Select.Item>
                  <Select.Item value="C">C</Select.Item>
                </Select.Content>
              </Select>
            </div>
            <div>
              <Label>One-line Outcome</Label>
              <Textarea
                value={studyForm.outcome}
                onChange={(e) =>
                  setStudyForm({ ...studyForm, outcome: e.target.value })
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
            <Button size="small" onClick={() => void saveStudy()}>
              Save
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Science",
})

export default ScienceAdminPage
