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
import { useCallback, useEffect, useMemo, useState } from "react"
import {
  adminQuizFetch,
  type AdminQuizBranchingRule,
  type AdminQuizOption,
  type AdminQuizOverview,
  type AdminQuizQuestion,
  type AdminQuizVersion,
  type AdminRecommendationRule,
  type AdminRecommendationRulesPage,
} from "../../_lib/quiz-api"

const PAGE_SIZE = 50

const STEP_OPTIONS = [
  { step_number: 1, step_key: "about_you", step_label: "About you" },
  { step_number: 2, step_key: "goals", step_label: "Goals" },
  { step_number: 3, step_key: "goal_deep_dive", step_label: "Goal deep-dive" },
  { step_number: 4, step_key: "lifestyle", step_label: "Lifestyle" },
  { step_number: 5, step_key: "safety", step_label: "Safety" },
  { step_number: 6, step_key: "preferences", step_label: "Preferences" },
] as const

const GOAL_SLUG_OPTIONS = [
  "",
  "sleep",
  "energy",
  "focus",
  "stress",
  "gut",
  "immunity",
  "hair-and-skin",
  "healthy-ageing",
]

type QuestionFormState = {
  id?: string
  quiz_id: string
  key: string
  step_number: number
  step_key: string
  step_label: string
  prompt: string
  help_text: string
  question_type: AdminQuizQuestion["question_type"]
  display_order: number
  is_required: boolean
  requires_goal_selected: string
  requires_not_male: boolean
  requires_reproductive_age: boolean
  options: Array<{
    value: string
    label: string
    description: string
    branching_tag: string
  }>
}

type RuleFormState = {
  id?: string
  code: string
  condition_type: AdminRecommendationRule["condition_type"]
  condition_key: string
  condition_value: string
  product_sku: string
  weight: string
  plain_reason_template: string
  is_active: boolean
}

type VersionFormState = {
  id?: string
  title: string
  description: string
  is_active: boolean
  clone_from_quiz_id: string
}

/**
 * Renders Previous / Next pagination controls for the Admin Recommendation Rules table.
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
 * Formats a question's branching condition metadata into readable Admin badge labels.
 */
function describeBranchingRule(
  rule: AdminQuizBranchingRule | null | undefined
): string[] {
  if (!rule) {
    return []
  }
  const tags: string[] = []
  if (rule.requires_goal_selected) {
    tags.push(`Goal: ${rule.requires_goal_selected}`)
  }
  if (rule.requires_not_male) {
    tags.push("Not male")
  }
  if (rule.requires_reproductive_age) {
    tags.push("Reproductive age")
  }
  return tags
}

/**
 * Medusa Admin Quiz Dashboard page for configuring quiz versions, 6-step questions,
 * answer options, branching conditions, and weighted product recommendation rules.
 */
const QuizAdminPage = () => {
  const [activeTab, setActiveTab] = useState("questions")
  const [overview, setOverview] = useState<AdminQuizOverview | null>(null)
  const [selectedQuizId, setSelectedQuizId] = useState<string>("")
  const [loadingOverview, setLoadingOverview] = useState(true)

  const [stepFilter, setStepFilter] = useState<string>("all")
  const [questionSearch, setQuestionSearch] = useState("")

  const [rulesPageData, setRulesPageData] =
    useState<AdminRecommendationRulesPage>({
      rules: [],
      count: 0,
      limit: PAGE_SIZE,
      offset: 0,
    })
  const [rulesPage, setRulesPage] = useState(0)
  const [ruleSearch, setRuleSearch] = useState("")
  const [ruleTypeFilter, setRuleTypeFilter] = useState("all")

  const [questionDrawerOpen, setQuestionDrawerOpen] = useState(false)
  const [questionForm, setQuestionForm] = useState<QuestionFormState>({
    quiz_id: "",
    key: "",
    step_number: 1,
    step_key: "about_you",
    step_label: "About you",
    prompt: "",
    help_text: "",
    question_type: "single_choice",
    display_order: 1,
    is_required: true,
    requires_goal_selected: "",
    requires_not_male: false,
    requires_reproductive_age: false,
    options: [],
  })

  const [ruleDrawerOpen, setRuleDrawerOpen] = useState(false)
  const [ruleForm, setRuleForm] = useState<RuleFormState>({
    code: "",
    condition_type: "goal_selected",
    condition_key: "primary_or_ranked_goal",
    condition_value: "",
    product_sku: "",
    weight: "1",
    plain_reason_template: "",
    is_active: true,
  })

  const [versionDrawerOpen, setVersionDrawerOpen] = useState(false)
  const [versionForm, setVersionForm] = useState<VersionFormState>({
    title: "",
    description: "",
    is_active: false,
    clone_from_quiz_id: "",
  })

  /**
   * Loads active/selected quiz overview, questions, options, and non-PII counts.
   */
  const loadOverview = useCallback(async (quizId?: string) => {
    setLoadingOverview(true)
    try {
      const target = quizId ?? selectedQuizId
      const query = target ? `?quiz_id=${encodeURIComponent(target)}` : ""
      const data = await adminQuizFetch<AdminQuizOverview>(
        `/admin/quiz${query}`
      )
      setOverview(data)
      if (!target && data.selected_quiz?.id) {
        setSelectedQuizId(data.selected_quiz.id)
      }
    } catch (err) {
      toast.error("Failed to load Quiz overview", {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setLoadingOverview(false)
    }
  }, [selectedQuizId])

  /**
   * Loads a paginated slice of RecommendationRules filtered by search query and type.
   */
  const loadRules = useCallback(
    async (pageIdx: number, search: string, conditionType: string) => {
      try {
        const params = new URLSearchParams({
          limit: String(PAGE_SIZE),
          offset: String(pageIdx * PAGE_SIZE),
        })
        if (search.trim()) {
          params.set("q", search.trim())
        }
        if (conditionType !== "all") {
          params.set("condition_type", conditionType)
        }
        const data = await adminQuizFetch<AdminRecommendationRulesPage>(
          `/admin/quiz/rules?${params.toString()}`
        )
        setRulesPageData(data)
      } catch (err) {
        toast.error("Failed to load recommendation rules", {
          description: err instanceof Error ? err.message : String(err),
        })
      }
    },
    []
  )

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  useEffect(() => {
    void loadRules(rulesPage, ruleSearch, ruleTypeFilter)
  }, [loadRules, rulesPage, ruleSearch, ruleTypeFilter])

  const filteredQuestions = useMemo(() => {
    const list = overview?.questions ?? []
    const q = questionSearch.trim().toLowerCase()
    return list.filter((item) => {
      if (stepFilter !== "all" && String(item.step_number) !== stepFilter) {
        return false
      }
      if (!q) {
        return true
      }
      return (
        item.key.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.step_label.toLowerCase().includes(q)
      )
    })
  }, [overview?.questions, stepFilter, questionSearch])

  /**
   * Opens the question drawer pre-filled for creating or editing a question and its options.
   */
  const openQuestionDrawer = (existing?: AdminQuizQuestion) => {
    const quizId = overview?.selected_quiz?.id ?? selectedQuizId
    if (!existing) {
      setQuestionForm({
        quiz_id: quizId,
        key: "",
        step_number: 1,
        step_key: "about_you",
        step_label: "About you",
        prompt: "",
        help_text: "",
        question_type: "single_choice",
        display_order: (overview?.questions.length ?? 0) + 1,
        is_required: true,
        requires_goal_selected: "",
        requires_not_male: false,
        requires_reproductive_age: false,
        options: [
          { value: "", label: "", description: "", branching_tag: "" },
        ],
      })
      setQuestionDrawerOpen(true)
      return
    }

    setQuestionForm({
      id: existing.id,
      quiz_id: existing.quiz_id,
      key: existing.key,
      step_number: existing.step_number,
      step_key: existing.step_key,
      step_label: existing.step_label,
      prompt: existing.prompt,
      help_text: existing.help_text ?? "",
      question_type: existing.question_type,
      display_order: existing.display_order,
      is_required: existing.is_required,
      requires_goal_selected: existing.branching_rule?.requires_goal_selected ?? "",
      requires_not_male: Boolean(existing.branching_rule?.requires_not_male),
      requires_reproductive_age: Boolean(
        existing.branching_rule?.requires_reproductive_age
      ),
      options: (existing.options ?? []).map((opt: AdminQuizOption) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description ?? "",
        branching_tag: opt.branching_tag ?? "",
      })),
    })
    setQuestionDrawerOpen(true)
  }

  /**
   * Persists a new or edited question + branching rules + options via Admin Quiz API.
   */
  const saveQuestion = async () => {
    try {
      const branchingRule: AdminQuizBranchingRule | null =
        questionForm.requires_goal_selected.trim() ||
        questionForm.requires_not_male ||
        questionForm.requires_reproductive_age
          ? {
              ...(questionForm.requires_goal_selected.trim()
                ? {
                    requires_goal_selected:
                      questionForm.requires_goal_selected.trim(),
                  }
                : {}),
              ...(questionForm.requires_not_male
                ? { requires_not_male: true }
                : {}),
              ...(questionForm.requires_reproductive_age
                ? { requires_reproductive_age: true }
                : {}),
            }
          : null

      const cleanOptions = questionForm.options
        .filter((o) => o.value.trim() && o.label.trim())
        .map((o, idx) => ({
          value: o.value.trim(),
          label: o.label.trim(),
          description: o.description.trim() || null,
          display_order: idx + 1,
          branching_tag: o.branching_tag.trim() || null,
        }))

      const payload = {
        quiz_id: questionForm.quiz_id,
        key: questionForm.key.trim(),
        step_number: questionForm.step_number,
        step_key: questionForm.step_key,
        step_label: questionForm.step_label,
        prompt: questionForm.prompt.trim(),
        help_text: questionForm.help_text.trim() || null,
        question_type: questionForm.question_type,
        display_order: questionForm.display_order,
        is_required: questionForm.is_required,
        branching_rule: branchingRule,
        options: cleanOptions,
      }

      if (questionForm.id) {
        await adminQuizFetch(`/admin/quiz/questions/${questionForm.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success("Question updated")
      } else {
        await adminQuizFetch("/admin/quiz/questions", {
          method: "POST",
          body: payload,
        })
        toast.success("Question added")
      }

      setQuestionDrawerOpen(false)
      await loadOverview(questionForm.quiz_id)
    } catch (err) {
      toast.error("Failed to save question", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Deletes a Quiz question and its options after confirmation.
   */
  const deleteQuestion = async (question: AdminQuizQuestion) => {
    try {
      await adminQuizFetch(`/admin/quiz/questions/${question.id}`, {
        method: "DELETE",
      })
      toast.success(`Deleted question "${question.key}"`)
      await loadOverview(question.quiz_id)
    } catch (err) {
      toast.error("Failed to delete question", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Opens the recommendation rule drawer for creating or editing a rule.
   */
  const openRuleDrawer = (existing?: AdminRecommendationRule) => {
    if (!existing) {
      setRuleForm({
        code: "",
        condition_type: "goal_selected",
        condition_key: "primary_or_ranked_goal",
        condition_value: "",
        product_sku: "",
        weight: "1.5",
        plain_reason_template: "",
        is_active: true,
      })
      setRuleDrawerOpen(true)
      return
    }
    setRuleForm({
      id: existing.id,
      code: existing.code,
      condition_type: existing.condition_type,
      condition_key: existing.condition_key,
      condition_value: existing.condition_value,
      product_sku: existing.product_sku,
      weight: String(existing.weight),
      plain_reason_template: existing.plain_reason_template,
      is_active: existing.is_active,
    })
    setRuleDrawerOpen(true)
  }

  /**
   * Saves a created or updated recommendation rule via Admin Quiz API.
   */
  const saveRule = async () => {
    try {
      const payload = {
        code: ruleForm.code.trim(),
        condition_type: ruleForm.condition_type,
        condition_key: ruleForm.condition_key.trim(),
        condition_value: ruleForm.condition_value.trim(),
        product_sku: ruleForm.product_sku.trim(),
        weight: Number(ruleForm.weight),
        plain_reason_template: ruleForm.plain_reason_template.trim(),
        is_active: ruleForm.is_active,
      }

      if (ruleForm.id) {
        await adminQuizFetch(`/admin/quiz/rules/${ruleForm.id}`, {
          method: "POST",
          body: payload,
        })
        toast.success(`Updated rule ${payload.code.toUpperCase()}`)
      } else {
        await adminQuizFetch("/admin/quiz/rules", {
          method: "POST",
          body: payload,
        })
        toast.success(`Created rule ${payload.code.toUpperCase()}`)
      }

      setRuleDrawerOpen(false)
      await Promise.all([
        loadRules(rulesPage, ruleSearch, ruleTypeFilter),
        loadOverview(),
      ])
    } catch (err) {
      toast.error("Failed to save rule", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Toggles a recommendation rule active or inactive directly from the table.
   */
  const toggleRuleActive = async (rule: AdminRecommendationRule) => {
    try {
      await adminQuizFetch(`/admin/quiz/rules/${rule.id}`, {
        method: "POST",
        body: {
          code: rule.code,
          condition_type: rule.condition_type,
          condition_key: rule.condition_key,
          condition_value: rule.condition_value,
          product_sku: rule.product_sku,
          weight: rule.weight,
          plain_reason_template: rule.plain_reason_template,
          is_active: !rule.is_active,
        },
      })
      toast.success(
        `${rule.code} ${!rule.is_active ? "enabled" : "disabled"}`
      )
      await loadRules(rulesPage, ruleSearch, ruleTypeFilter)
    } catch (err) {
      toast.error("Failed to toggle rule", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Deletes a recommendation rule by ID.
   */
  const deleteRule = async (rule: AdminRecommendationRule) => {
    try {
      await adminQuizFetch(`/admin/quiz/rules/${rule.id}`, {
        method: "DELETE",
      })
      toast.success(`Deleted rule ${rule.code}`)
      await Promise.all([
        loadRules(rulesPage, ruleSearch, ruleTypeFilter),
        loadOverview(),
      ])
    } catch (err) {
      toast.error("Failed to delete rule", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Opens the quiz version drawer for cloning a new version or editing version details.
   */
  const openVersionDrawer = (existing?: AdminQuizVersion) => {
    if (existing) {
      setVersionForm({
        id: existing.id,
        title: existing.title,
        description: existing.description ?? "",
        is_active: existing.is_active,
        clone_from_quiz_id: "",
      })
    } else {
      setVersionForm({
        title: "Find my plan",
        description: "",
        is_active: false,
        clone_from_quiz_id: overview?.selected_quiz?.id ?? "",
      })
    }
    setVersionDrawerOpen(true)
  }

  /**
   * Saves a new cloned Quiz version or updates existing version metadata.
   */
  const saveVersion = async () => {
    try {
      if (versionForm.id) {
        await adminQuizFetch(`/admin/quiz/${versionForm.id}`, {
          method: "POST",
          body: {
            title: versionForm.title.trim(),
            description: versionForm.description.trim() || null,
            is_active: versionForm.is_active,
          },
        })
        toast.success("Quiz version updated")
        setVersionDrawerOpen(false)
        await loadOverview(versionForm.id)
      } else {
        const created = await adminQuizFetch<{ quiz: AdminQuizVersion }>(
          "/admin/quiz",
          {
            method: "POST",
            body: {
              slug: "find-my-plan",
              title: versionForm.title.trim(),
              description: versionForm.description.trim() || null,
              is_active: versionForm.is_active,
              clone_from_quiz_id: versionForm.clone_from_quiz_id || null,
            },
          }
        )
        toast.success(`Created Quiz v${created.quiz.version}`)
        setVersionDrawerOpen(false)
        setSelectedQuizId(created.quiz.id)
        await loadOverview(created.quiz.id)
      }
    } catch (err) {
      toast.error("Failed to save quiz version", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  /**
   * Marks a Quiz version active so /store/quiz/current serves it to customers.
   */
  const activateQuizVersion = async (quiz: AdminQuizVersion) => {
    try {
      await adminQuizFetch(`/admin/quiz/${quiz.id}`, {
        method: "POST",
        body: { is_active: true },
      })
      toast.success(`Activated Quiz v${quiz.version}`)
      setSelectedQuizId(quiz.id)
      await loadOverview(quiz.id)
    } catch (err) {
      toast.error("Failed to activate quiz version", {
        description: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const selectedQuiz = overview?.selected_quiz

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <div className="flex items-center gap-2">
            <Heading level="h1">Quiz Configuration</Heading>
            {selectedQuiz && (
              <Badge color={selectedQuiz.is_active ? "green" : "grey"}>
                {selectedQuiz.slug} v{selectedQuiz.version}{" "}
                {selectedQuiz.is_active ? "(Active)" : "(Draft)"}
              </Badge>
            )}
          </div>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Edit 6-step questions, answer options, branching rules, and weighted
            regimen recommendation rules. Customer health answers stay encrypted
            (AES-256-GCM) and are never displayed here.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <Select
              value={selectedQuizId || selectedQuiz?.id || ""}
              onValueChange={(val) => {
                setSelectedQuizId(val)
                void loadOverview(val)
              }}
            >
              <Select.Trigger>
                <Select.Value placeholder="Select quiz version" />
              </Select.Trigger>
              <Select.Content>
                {(overview?.quizzes ?? []).map((q) => (
                  <Select.Item key={q.id} value={q.id}>
                    {q.title} (v{q.version}) {q.is_active ? "- Active" : ""}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
          </div>
          <Button
            size="small"
            variant="secondary"
            onClick={() => openVersionDrawer()}
          >
            New / Clone Version
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 px-6 py-3 md:grid-cols-5">
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Questions (selected version)
          </Text>
          <Text weight="plus">{overview?.stats.questions_count ?? 0}</Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Recommendation Rules
          </Text>
          <Text weight="plus">{overview?.stats.rules_count ?? 0}</Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Encrypted Responses
          </Text>
          <Text weight="plus">
            {overview?.stats.encrypted_responses_count ?? 0}
          </Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Built Regimens
          </Text>
          <Text weight="plus">{overview?.stats.regimens_count ?? 0}</Text>
        </div>
        <div>
          <Text size="xsmall" className="text-ui-fg-subtle">
            Consent Records
          </Text>
          <Text weight="plus">
            {overview?.stats.consent_records_count ?? 0}
          </Text>
        </div>
      </div>

      <div className="px-6 py-4">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <Tabs.List>
            <Tabs.Trigger value="questions">
              Questions &amp; Branching ({filteredQuestions.length})
            </Tabs.Trigger>
            <Tabs.Trigger value="rules">
              Recommendation Rules ({rulesPageData.count})
            </Tabs.Trigger>
            <Tabs.Trigger value="versions">
              Versions ({overview?.quizzes.length ?? 0})
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="questions" className="mt-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-64">
                  <Input
                    placeholder="Search key or prompt..."
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                  />
                </div>
                <div className="w-52">
                  <Select value={stepFilter} onValueChange={setStepFilter}>
                    <Select.Trigger>
                      <Select.Value placeholder="Filter by step" />
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item value="all">All 6 steps</Select.Item>
                      {STEP_OPTIONS.map((st) => (
                        <Select.Item
                          key={st.step_number}
                          value={String(st.step_number)}
                        >
                          Step {st.step_number}: {st.step_label}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </div>
              </div>
              <Button size="small" onClick={() => openQuestionDrawer()}>
                Add Question
              </Button>
            </div>

            {loadingOverview ? (
              <Text size="small" className="text-ui-fg-subtle">
                Loading quiz questions...
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Step / Order</Table.HeaderCell>
                    <Table.HeaderCell>Key</Table.HeaderCell>
                    <Table.HeaderCell>Prompt</Table.HeaderCell>
                    <Table.HeaderCell>Type</Table.HeaderCell>
                    <Table.HeaderCell>Branching</Table.HeaderCell>
                    <Table.HeaderCell>Options</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">
                      Actions
                    </Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {filteredQuestions.map((question) => {
                    const branchTags = describeBranchingRule(
                      question.branching_rule
                    )
                    return (
                      <Table.Row key={question.id}>
                        <Table.Cell>
                          <div className="flex items-center gap-1.5">
                            <Badge color="grey">S{question.step_number}</Badge>
                            <Text size="small">#{question.display_order}</Text>
                          </div>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="small" weight="plus">
                            {question.key}
                          </Text>
                        </Table.Cell>
                        <Table.Cell className="max-w-xs">
                          <Text size="small" className="line-clamp-2">
                            {question.prompt}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Badge color="blue">{question.question_type}</Badge>
                        </Table.Cell>
                        <Table.Cell>
                          {branchTags.length === 0 ? (
                            <Text size="small" className="text-ui-fg-subtle">
                              Always shown
                            </Text>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {branchTags.map((tag) => (
                                <Badge key={tag} color="orange">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="small">
                            {question.options?.length ?? 0} option(s)
                          </Text>
                        </Table.Cell>
                        <Table.Cell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="small"
                              variant="secondary"
                              onClick={() => openQuestionDrawer(question)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="small"
                              variant="danger"
                              onClick={() => void deleteQuestion(question)}
                            >
                              Delete
                            </Button>
                          </div>
                        </Table.Cell>
                      </Table.Row>
                    )
                  })}
                </Table.Body>
              </Table>
            )}
          </Tabs.Content>

          <Tabs.Content value="rules" className="mt-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-64">
                  <Input
                    placeholder="Search code, SKU, condition..."
                    value={ruleSearch}
                    onChange={(e) => {
                      setRuleSearch(e.target.value)
                      setRulesPage(0)
                    }}
                  />
                </div>
                <div className="w-52">
                  <Select
                    value={ruleTypeFilter}
                    onValueChange={(val) => {
                      setRuleTypeFilter(val)
                      setRulesPage(0)
                    }}
                  >
                    <Select.Trigger>
                      <Select.Value placeholder="Condition type" />
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item value="all">All condition types</Select.Item>
                      <Select.Item value="goal_selected">
                        goal_selected
                      </Select.Item>
                      <Select.Item value="goal_deep_dive">
                        goal_deep_dive
                      </Select.Item>
                      <Select.Item value="format_preference">
                        format_preference
                      </Select.Item>
                      <Select.Item value="diet_preference">
                        diet_preference
                      </Select.Item>
                      <Select.Item value="budget_tier">budget_tier</Select.Item>
                      <Select.Item value="lifestyle">lifestyle</Select.Item>
                    </Select.Content>
                  </Select>
                </div>
              </div>
              <Button size="small" onClick={() => openRuleDrawer()}>
                Add Rule
              </Button>
            </div>

            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Code</Table.HeaderCell>
                  <Table.HeaderCell>Condition</Table.HeaderCell>
                  <Table.HeaderCell>SKU</Table.HeaderCell>
                  <Table.HeaderCell>Weight</Table.HeaderCell>
                  <Table.HeaderCell>Reason</Table.HeaderCell>
                  <Table.HeaderCell>Active</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">
                    Actions
                  </Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {rulesPageData.rules.map((rule) => (
                  <Table.Row key={rule.id}>
                    <Table.Cell>
                      <Text size="small" weight="plus">
                        {rule.code}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-col">
                        <Text size="xsmall" className="text-ui-fg-subtle">
                          {rule.condition_type}
                        </Text>
                        <Text size="small">
                          {rule.condition_key} = {rule.condition_value}
                        </Text>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge color="blue">{rule.product_sku}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small">{rule.weight}</Text>
                    </Table.Cell>
                    <Table.Cell className="max-w-sm">
                      <Text size="small" className="line-clamp-2">
                        {rule.plain_reason_template}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Switch
                        checked={rule.is_active}
                        onCheckedChange={() => void toggleRuleActive(rule)}
                      />
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openRuleDrawer(rule)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="small"
                          variant="danger"
                          onClick={() => void deleteRule(rule)}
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
              page={rulesPage}
              total={rulesPageData.count}
              onPageChange={setRulesPage}
            />
          </Tabs.Content>

          <Tabs.Content value="versions" className="mt-4">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Version</Table.HeaderCell>
                  <Table.HeaderCell>Title</Table.HeaderCell>
                  <Table.HeaderCell>Description</Table.HeaderCell>
                  <Table.HeaderCell>Status</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">
                    Actions
                  </Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {(overview?.quizzes ?? []).map((quiz) => (
                  <Table.Row key={quiz.id}>
                    <Table.Cell>
                      <Badge color={quiz.is_active ? "green" : "grey"}>
                        v{quiz.version}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="small" weight="plus">
                        {quiz.title}
                      </Text>
                    </Table.Cell>
                    <Table.Cell className="max-w-md">
                      <Text size="small" className="text-ui-fg-subtle">
                        {quiz.description || "-"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge color={quiz.is_active ? "green" : "grey"}>
                        {quiz.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      <div className="flex justify-end gap-2">
                        {!quiz.is_active && (
                          <Button
                            size="small"
                            variant="secondary"
                            onClick={() => void activateQuizVersion(quiz)}
                          >
                            Set Active
                          </Button>
                        )}
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => openVersionDrawer(quiz)}
                        >
                          Edit
                        </Button>
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Tabs.Content>
        </Tabs>
      </div>

      {/* Question + Options + Branching Drawer */}
      <Drawer open={questionDrawerOpen} onOpenChange={setQuestionDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {questionForm.id ? "Edit Question" : "Add Question"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Question Key</Label>
                <Input
                  value={questionForm.key}
                  onChange={(e) =>
                    setQuestionForm({ ...questionForm, key: e.target.value })
                  }
                  placeholder="sleep_pattern"
                />
              </div>
              <div>
                <Label>Display Order</Label>
                <Input
                  type="number"
                  value={String(questionForm.display_order)}
                  onChange={(e) =>
                    setQuestionForm({
                      ...questionForm,
                      display_order: Number(e.target.value) || 1,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Step</Label>
                <Select
                  value={String(questionForm.step_number)}
                  onValueChange={(val) => {
                    const num = Number(val)
                    const meta =
                      STEP_OPTIONS.find((s) => s.step_number === num) ??
                      STEP_OPTIONS[0]
                    setQuestionForm({
                      ...questionForm,
                      step_number: meta.step_number,
                      step_key: meta.step_key,
                      step_label: meta.step_label,
                    })
                  }}
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {STEP_OPTIONS.map((st) => (
                      <Select.Item
                        key={st.step_number}
                        value={String(st.step_number)}
                      >
                        {st.step_number}. {st.step_label}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Label>Question Type</Label>
                <Select
                  value={questionForm.question_type}
                  onValueChange={(val) =>
                    setQuestionForm({
                      ...questionForm,
                      question_type: val as AdminQuizQuestion["question_type"],
                    })
                  }
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="single_choice">
                      single_choice
                    </Select.Item>
                    <Select.Item value="multi_choice">multi_choice</Select.Item>
                    <Select.Item value="ranked_goals">ranked_goals</Select.Item>
                    <Select.Item value="boolean">boolean</Select.Item>
                    <Select.Item value="text">text</Select.Item>
                    <Select.Item value="number">number</Select.Item>
                  </Select.Content>
                </Select>
              </div>
            </div>

            <div>
              <Label>Prompt</Label>
              <Textarea
                value={questionForm.prompt}
                onChange={(e) =>
                  setQuestionForm({ ...questionForm, prompt: e.target.value })
                }
              />
            </div>

            <div>
              <Label>Help Text (optional)</Label>
              <Input
                value={questionForm.help_text}
                onChange={(e) =>
                  setQuestionForm({
                    ...questionForm,
                    help_text: e.target.value,
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>Required Question</Label>
              <Switch
                checked={questionForm.is_required}
                onCheckedChange={(checked) =>
                  setQuestionForm({ ...questionForm, is_required: checked })
                }
              />
            </div>

            <div className="border-ui-border-base rounded-md border p-3">
              <Text size="small" weight="plus" className="mb-2">
                Branching Conditions
              </Text>
              <div className="flex flex-col gap-3">
                <div>
                  <Label>Show only when goal selected (optional)</Label>
                  <Select
                    value={questionForm.requires_goal_selected || "__none__"}
                    onValueChange={(val) =>
                      setQuestionForm({
                        ...questionForm,
                        requires_goal_selected: val === "__none__" ? "" : val,
                      })
                    }
                  >
                    <Select.Trigger>
                      <Select.Value />
                    </Select.Trigger>
                    <Select.Content>
                      {GOAL_SLUG_OPTIONS.map((slug) => (
                        <Select.Item
                          key={slug || "__none__"}
                          value={slug || "__none__"}
                        >
                          {slug || "None (always show)"}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </div>
                <div className="flex items-center justify-between">
                  <Label>Hide when sex = male</Label>
                  <Switch
                    checked={questionForm.requires_not_male}
                    onCheckedChange={(checked) =>
                      setQuestionForm({
                        ...questionForm,
                        requires_not_male: checked,
                      })
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label>Show only for reproductive age (18-59)</Label>
                  <Switch
                    checked={questionForm.requires_reproductive_age}
                    onCheckedChange={(checked) =>
                      setQuestionForm({
                        ...questionForm,
                        requires_reproductive_age: checked,
                      })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="border-ui-border-base rounded-md border p-3">
              <div className="mb-2 flex items-center justify-between">
                <Text size="small" weight="plus">
                  Answer Options ({questionForm.options.length})
                </Text>
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() =>
                    setQuestionForm({
                      ...questionForm,
                      options: [
                        ...questionForm.options,
                        {
                          value: "",
                          label: "",
                          description: "",
                          branching_tag: "",
                        },
                      ],
                    })
                  }
                >
                  Add Option
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                {questionForm.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="border-ui-border-base flex flex-col gap-2 rounded border p-2"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="value (e.g. trouble_winding_down)"
                        value={opt.value}
                        onChange={(e) => {
                          const next = [...questionForm.options]
                          next[idx] = { ...opt, value: e.target.value }
                          setQuestionForm({ ...questionForm, options: next })
                        }}
                      />
                      <Input
                        placeholder="label"
                        value={opt.label}
                        onChange={(e) => {
                          const next = [...questionForm.options]
                          next[idx] = { ...opt, label: e.target.value }
                          setQuestionForm({ ...questionForm, options: next })
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="branching_tag (optional)"
                        value={opt.branching_tag}
                        onChange={(e) => {
                          const next = [...questionForm.options]
                          next[idx] = { ...opt, branching_tag: e.target.value }
                          setQuestionForm({ ...questionForm, options: next })
                        }}
                      />
                      <Button
                        size="small"
                        variant="danger"
                        onClick={() => {
                          setQuestionForm({
                            ...questionForm,
                            options: questionForm.options.filter(
                              (_, i) => i !== idx
                            ),
                          })
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Drawer.Body>
          <Drawer.Footer>
            <Drawer.Close asChild>
              <Button variant="secondary" size="small">
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" onClick={() => void saveQuestion()}>
              Save Question
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      {/* Recommendation Rule Drawer */}
      <Drawer open={ruleDrawerOpen} onOpenChange={setRuleDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {ruleForm.id
                ? `Edit Rule ${ruleForm.code}`
                : "Add Recommendation Rule"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-4 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Rule Code</Label>
                <Input
                  value={ruleForm.code}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, code: e.target.value })
                  }
                  placeholder="REC-81"
                />
              </div>
              <div>
                <Label>Target Product SKU</Label>
                <Input
                  value={ruleForm.product_sku}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, product_sku: e.target.value })
                  }
                  placeholder="SLP-01"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Condition Type</Label>
                <Select
                  value={ruleForm.condition_type}
                  onValueChange={(val) =>
                    setRuleForm({
                      ...ruleForm,
                      condition_type:
                        val as AdminRecommendationRule["condition_type"],
                    })
                  }
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="goal_selected">
                      goal_selected
                    </Select.Item>
                    <Select.Item value="goal_deep_dive">
                      goal_deep_dive
                    </Select.Item>
                    <Select.Item value="format_preference">
                      format_preference
                    </Select.Item>
                    <Select.Item value="diet_preference">
                      diet_preference
                    </Select.Item>
                    <Select.Item value="budget_tier">budget_tier</Select.Item>
                    <Select.Item value="lifestyle">lifestyle</Select.Item>
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Label>Weight</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={ruleForm.weight}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, weight: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Condition Key (Question Key)</Label>
                <Input
                  value={ruleForm.condition_key}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, condition_key: e.target.value })
                  }
                  placeholder="sleep_pattern"
                />
              </div>
              <div>
                <Label>Condition Value (Option Value)</Label>
                <Input
                  value={ruleForm.condition_value}
                  onChange={(e) =>
                    setRuleForm({
                      ...ruleForm,
                      condition_value: e.target.value,
                    })
                  }
                  placeholder="trouble_winding_down"
                />
              </div>
            </div>
            <div>
              <Label>Plain-Language Reason Template</Label>
              <Textarea
                value={ruleForm.plain_reason_template}
                onChange={(e) =>
                  setRuleForm({
                    ...ruleForm,
                    plain_reason_template: e.target.value,
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Active</Label>
              <Switch
                checked={ruleForm.is_active}
                onCheckedChange={(checked) =>
                  setRuleForm({ ...ruleForm, is_active: checked })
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
            <Button size="small" onClick={() => void saveRule()}>
              Save Rule
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>

      {/* Quiz Version Drawer */}
      <Drawer open={versionDrawerOpen} onOpenChange={setVersionDrawerOpen}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>
              {versionForm.id ? "Edit Quiz Version" : "Create / Clone Quiz Version"}
            </Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-4">
            <div>
              <Label>Title</Label>
              <Input
                value={versionForm.title}
                onChange={(e) =>
                  setVersionForm({ ...versionForm, title: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                value={versionForm.description}
                onChange={(e) =>
                  setVersionForm({
                    ...versionForm,
                    description: e.target.value,
                  })
                }
              />
            </div>
            {!versionForm.id && (
              <div>
                <Label>Clone Questions From</Label>
                <Select
                  value={versionForm.clone_from_quiz_id || "__empty__"}
                  onValueChange={(val) =>
                    setVersionForm({
                      ...versionForm,
                      clone_from_quiz_id: val === "__empty__" ? "" : val,
                    })
                  }
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    <Select.Item value="__empty__">Start blank</Select.Item>
                    {(overview?.quizzes ?? []).map((q) => (
                      <Select.Item key={q.id} value={q.id}>
                        {q.title} (v{q.version})
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            )}
            <div className="flex items-center justify-between">
              <Label>Set as Active Version</Label>
              <Switch
                checked={versionForm.is_active}
                onCheckedChange={(checked) =>
                  setVersionForm({ ...versionForm, is_active: checked })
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
            <Button size="small" onClick={() => void saveVersion()}>
              Save Version
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Quiz",
})

export default QuizAdminPage
