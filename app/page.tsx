"use client"

/**
 * 할 일 메인 화면을 렌더링한다.
 */

import * as React from "react"
import { useRouter } from "next/navigation"
import { LogOut, Search, Sparkles } from "lucide-react"

import { TodoForm, type TodoFormValues } from "@/components/todo/TodoForm"
import { TodoList } from "@/components/todo/TodoList"
import type { Todo, TodoPriority } from "@/components/todo/TodoCard"
import { AiSummarySection } from "@/components/summary/AiSummarySection"
import { useAuth } from "@/components/auth/AuthProvider"
import { createClient } from "@/lib/supabse/client"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { SummaryPeriod, SummaryResult } from "@/types/summary"

type StatusFilter = "all" | "completed" | "incomplete" | "overdue"
type PriorityFilter = "all" | TodoPriority
type SortKey =
  | "created_at_desc"
  | "created_at_asc"
  | "due_date_asc"
  | "due_date_desc"
  | "priority_desc"
  | "priority_asc"
  | "title_asc"
  | "title_desc"

const priorityRank: Record<TodoPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
}

const sortByPriority = (list: Todo[], sortBy: SortKey): Todo[] => {
  if (sortBy !== "priority_desc" && sortBy !== "priority_asc") return list
  const copy = [...list]
  copy.sort((a, b) =>
    sortBy === "priority_desc"
      ? priorityRank[b.priority] - priorityRank[a.priority]
      : priorityRank[a.priority] - priorityRank[b.priority]
  )
  return copy
}

const getSortOption = (
  sortBy: SortKey
): { column: "created_at" | "due_date" | "title"; ascending: boolean } => {
  switch (sortBy) {
    case "created_at_asc":
      return { column: "created_at", ascending: true }
    case "due_date_asc":
      return { column: "due_date", ascending: true }
    case "due_date_desc":
      return { column: "due_date", ascending: false }
    case "title_asc":
      return { column: "title", ascending: true }
    case "title_desc":
      return { column: "title", ascending: false }
    case "priority_desc":
    case "priority_asc":
    case "created_at_desc":
    default:
      return { column: "created_at", ascending: false }
  }
}

const isAuthExpiredError = (message: string): boolean => {
  const lower = message.toLowerCase()
  return lower.includes("jwt") || lower.includes("auth") || lower.includes("session")
}

const aiDraftSchema = (input: unknown): input is Partial<TodoFormValues> => {
  if (!input || typeof input !== "object") return false
  return true
}

const HomePage = (): React.JSX.Element => {
  /**
   * 할 일 목록과 필터·정렬·편집 상태를 관리한다.
   * @returns 메인 화면 UI
   */
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()

  const [todos, setTodos] = React.useState<Todo[]>([])
  const [isTodosLoading, setIsTodosLoading] = React.useState(false)
  const [isMutatingTodo, setIsMutatingTodo] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [debouncedSearchQuery, setDebouncedSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
  const [priorityFilter, setPriorityFilter] = React.useState<PriorityFilter>("all")
  const [sortBy, setSortBy] = React.useState<SortKey>("created_at_desc")
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [todoErrorMessage, setTodoErrorMessage] = React.useState<string | null>(null)
  const [isLoggingOut, setIsLoggingOut] = React.useState(false)
  const [logoutErrorMessage, setLogoutErrorMessage] = React.useState<string | null>(null)
  const [summaryTab, setSummaryTab] = React.useState<SummaryPeriod>("today")
  const [summaryByPeriod, setSummaryByPeriod] = React.useState<Record<SummaryPeriod, SummaryResult | null>>({
    today: null,
    week: null,
  })
  const [summaryErrorByPeriod, setSummaryErrorByPeriod] = React.useState<
    Record<SummaryPeriod, string | null>
  >({ today: null, week: null })
  const [summaryWarningMessage, setSummaryWarningMessage] = React.useState<string | null>(null)
  const [summaryLoadingPeriod, setSummaryLoadingPeriod] = React.useState<SummaryPeriod | null>(null)

  const editingTodo = editingId ? todos.find((t) => t.id === editingId) : undefined

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
    }, 300)

    return () => window.clearTimeout(timer)
  }, [searchQuery])

  const fetchTodos = React.useCallback(async (): Promise<void> => {
    if (!user?.id) return

    setTodoErrorMessage(null)
    setIsTodosLoading(true)

    try {
      const supabase = createClient()
      const sort = getSortOption(sortBy)

      let query = supabase
        .from("todos")
        .select("*")
        .eq("user_id", user.id)
        .order(sort.column, { ascending: sort.ascending, nullsFirst: false })

      const trimmedSearch = debouncedSearchQuery.trim()
      if (trimmedSearch) {
        query = query.ilike("title", `%${trimmedSearch}%`)
      }

      if (statusFilter === "completed") {
        query = query.eq("completed", true)
      } else if (statusFilter === "incomplete") {
        query = query.eq("completed", false)
      } else if (statusFilter === "overdue") {
        query = query.eq("completed", false).lt("due_date", new Date().toISOString())
      }

      if (priorityFilter !== "all") {
        query = query.eq("priority", priorityFilter)
      }

      const { data, error } = await query

      if (error) {
        if (isAuthExpiredError(error.message)) {
          setTodoErrorMessage("세션이 만료되었어요. 다시 로그인해 주세요.")
          router.replace("/login")
          return
        }
        setTodoErrorMessage("할 일 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
        return
      }

      const normalized = (data ?? []).map((item) => ({
        id: item.id,
        user_id: item.user_id,
        title: item.title,
        description: item.description,
        created_at: item.created_at,
        due_date: item.due_date,
        priority: item.priority as TodoPriority,
        category: Array.isArray(item.category) ? item.category : [],
        completed: Boolean(item.completed),
      })) as Todo[]

      setTodos(sortByPriority(normalized, sortBy))
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setTodoErrorMessage("네트워크 오류가 발생했어요. 연결 상태를 확인해 주세요.")
    } finally {
      setIsTodosLoading(false)
    }
  }, [user?.id, sortBy, debouncedSearchQuery, statusFilter, priorityFilter, router])

  const handleFormSubmit = async (values: TodoFormValues): Promise<void> => {
    if (!user?.id) {
      setTodoErrorMessage("로그인이 필요합니다. 다시 로그인해 주세요.")
      router.replace("/login")
      return
    }

    setTodoErrorMessage(null)
    setIsMutatingTodo(true)

    if (editingId) {
      try {
        const supabase = createClient()
        const { error } = await supabase
          .from("todos")
          .update({
            title: values.title,
            description: values.description || null,
            due_date: values.due_date,
            priority: values.priority,
            category: values.category,
          })
          .eq("id", editingId)
          .eq("user_id", user.id)

        if (error) {
          if (isAuthExpiredError(error.message)) {
            setTodoErrorMessage("세션이 만료되었어요. 다시 로그인해 주세요.")
            router.replace("/login")
            return
          }
          setTodoErrorMessage("할 일 수정에 실패했어요. 다시 시도해 주세요.")
          return
        }

        setEditingId(null)
        await fetchTodos()
      } catch (error) {
        if (process.env.NODE_ENV !== "production") {
          console.error(error)
        }
        setTodoErrorMessage("네트워크 오류로 수정에 실패했어요.")
      } finally {
        setIsMutatingTodo(false)
      }
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("todos").insert({
        user_id: user.id,
        title: values.title,
        description: values.description || null,
        due_date: values.due_date,
        priority: values.priority,
        category: values.category,
        completed: false,
      })

      if (error) {
        if (isAuthExpiredError(error.message)) {
          setTodoErrorMessage("세션이 만료되었어요. 다시 로그인해 주세요.")
          router.replace("/login")
          return
        }
        setTodoErrorMessage("할 일 생성에 실패했어요. 다시 시도해 주세요.")
        return
      }

      await fetchTodos()
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setTodoErrorMessage("네트워크 오류로 생성에 실패했어요.")
    } finally {
      setIsMutatingTodo(false)
    }
  }

  /**
   * 자연어 입력을 AI API로 변환해 TodoForm에 반영할 초안을 반환한다.
   * @returns TodoForm에 적용할 부분 데이터
   */
  const handleGenerateFromAI = async (input: string): Promise<Partial<TodoFormValues>> => {
    const response = await fetch("/api/ai/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ input }),
    })

    const raw = await response.text()
    const payload = (raw ? JSON.parse(raw) : {}) as {
      data?: Partial<TodoFormValues>
      error?: string
    }

    if (!response.ok) {
      throw new Error(payload.error ?? "AI 변환에 실패했습니다.")
    }

    if (!aiDraftSchema(payload.data)) {
      throw new Error("AI 응답 형식이 올바르지 않습니다.")
    }

    return payload.data
  }

  /**
   * 선택한 기간(today/week)의 할 일 요약을 AI API로 요청한다.
   * @returns 요약 로딩 처리 완료 여부
   */
  /**
   * 지정한 기간의 AI 요약을 요청한다.
   */
  const handleSummarize = async (period: SummaryPeriod): Promise<void> => {
    setSummaryErrorByPeriod((prev) => ({ ...prev, [period]: null }))
    setSummaryWarningMessage(null)
    setSummaryLoadingPeriod(period)

    try {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (!session?.access_token) {
        setSummaryErrorByPeriod((prev) => ({
          ...prev,
          [period]: "로그인이 필요합니다. 다시 로그인해 주세요.",
        }))
        router.replace("/login")
        return
      }

      const response = await fetch("/api/ai/summary", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ period }),
      })

      const raw = await response.text()
      const payload = (raw ? JSON.parse(raw) : {}) as {
        data?: SummaryResult
        error?: string
        warning?: string
      }

      if (!response.ok && !payload.data) {
        setSummaryErrorByPeriod((prev) => ({
          ...prev,
          [period]: payload.error ?? "요약 생성에 실패했어요. 잠시 후 다시 시도해 주세요.",
        }))
        return
      }

      if (!payload.data) {
        setSummaryErrorByPeriod((prev) => ({
          ...prev,
          [period]: "요약 데이터가 비어 있어요. 다시 시도해 주세요.",
        }))
        return
      }

      if (payload.warning) setSummaryWarningMessage(payload.warning)
      const next = payload.data
      setSummaryByPeriod((prev) => ({
        ...prev,
        [period]: {
          ...next,
          positiveHighlights: next.positiveHighlights ?? [],
          motivationMessage: next.motivationMessage ?? "",
        },
      }))
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setSummaryErrorByPeriod((prev) => ({
        ...prev,
        [period]: "네트워크 오류로 요약 생성에 실패했어요.",
      }))
    } finally {
      setSummaryLoadingPeriod(null)
    }
  }

  const handleToggleCompleted = async (id: string, nextCompleted: boolean): Promise<void> => {
    if (!user?.id) {
      setTodoErrorMessage("로그인이 필요합니다. 다시 로그인해 주세요.")
      router.replace("/login")
      return
    }

    setTodoErrorMessage(null)
    setIsMutatingTodo(true)

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("todos")
        .update({ completed: nextCompleted })
        .eq("id", id)
        .eq("user_id", user.id)

      if (error) {
        if (isAuthExpiredError(error.message)) {
          setTodoErrorMessage("세션이 만료되었어요. 다시 로그인해 주세요.")
          router.replace("/login")
          return
        }
        setTodoErrorMessage("할 일 상태 변경에 실패했어요. 다시 시도해 주세요.")
        return
      }

      await fetchTodos()
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setTodoErrorMessage("네트워크 오류로 상태 변경에 실패했어요.")
    } finally {
      setIsMutatingTodo(false)
    }
  }

  const handleEdit = (id: string): void => {
    setEditingId(id)
  }

  const handleDelete = (id: string): void => {
    if (!user?.id) {
      setTodoErrorMessage("로그인이 필요합니다. 다시 로그인해 주세요.")
      router.replace("/login")
      return
    }

    const confirmed = window.confirm("이 할 일을 삭제하시겠어요?")
    if (!confirmed) return

    setTodoErrorMessage(null)
    setIsMutatingTodo(true)

    const run = async (): Promise<void> => {
      try {
        const supabase = createClient()
        const { error } = await supabase.from("todos").delete().eq("id", id).eq("user_id", user.id)

        if (error) {
          if (isAuthExpiredError(error.message)) {
            setTodoErrorMessage("세션이 만료되었어요. 다시 로그인해 주세요.")
            router.replace("/login")
            return
          }
          setTodoErrorMessage("할 일 삭제에 실패했어요. 다시 시도해 주세요.")
          return
        }

        if (editingId === id) setEditingId(null)
        await fetchTodos()
      } catch (error) {
        if (process.env.NODE_ENV !== "production") {
          console.error(error)
        }
        setTodoErrorMessage("네트워크 오류로 삭제에 실패했어요.")
      } finally {
        setIsMutatingTodo(false)
      }
    }

    void run()
  }

  const handleLogout = async (): Promise<void> => {
    setLogoutErrorMessage(null)
    setIsLoggingOut(true)

    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signOut()

      if (error) {
        setLogoutErrorMessage("로그아웃에 실패했어요. 잠시 후 다시 시도해 주세요.")
        return
      }

      router.refresh()
      router.push("/login")
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error(error)
      }
      setLogoutErrorMessage("로그아웃 중 문제가 발생했어요. 다시 시도해 주세요.")
    } finally {
      setIsLoggingOut(false)
    }
  }

  React.useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace("/login")
    }
  }, [isAuthLoading, user, router])

  React.useEffect(() => {
    if (!isAuthLoading && user?.id) {
      void fetchTodos()
    }
  }, [isAuthLoading, user?.id, fetchTodos])

  const displayName =
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "") ||
    user?.email?.split("@")[0] ||
    "사용자"
  const userEmail = user?.email ?? ""
  const initials = (displayName.slice(0, 2) || userEmail.slice(0, 2) || "?").toUpperCase()

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <Sparkles className="size-5 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold text-foreground">Smart Todo AI</div>
              <div className="truncate text-xs text-muted-foreground">AI 기반 할 일 관리</div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:justify-end">
            <div className="flex items-center gap-2">
              <Avatar size="sm">
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
              <div className="truncate text-sm leading-tight">
                <div className="font-medium text-foreground">
                  {isAuthLoading ? "불러오는 중…" : displayName}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {isAuthLoading ? "…" : userEmail || "—"}
                </div>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
            >
              <LogOut className="size-4" />
              {isLoggingOut ? "로그아웃 중..." : "로그아웃"}
            </Button>
          </div>
        </div>
        {logoutErrorMessage ? (
          <div className="mx-auto w-full max-w-6xl px-4 pb-3 text-sm text-destructive" role="alert">
            {logoutErrorMessage}
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6">
        {todoErrorMessage ? (
          <div className="text-sm text-destructive" role="alert">
            {todoErrorMessage}
          </div>
        ) : null}

        <section aria-label="검색·필터·정렬" className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="todo-search">검색</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                <Input
                  id="todo-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="제목 또는 설명으로 검색"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-3 lg:gap-4">
              <div className="space-y-2">
                <Label>상태</Label>
                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                  <SelectTrigger>
                    <SelectValue placeholder="상태" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">전체</SelectItem>
                    <SelectItem value="incomplete">미완료</SelectItem>
                    <SelectItem value="completed">완료</SelectItem>
                    <SelectItem value="overdue">지연</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>우선순위</Label>
                <Select
                  value={priorityFilter}
                  onValueChange={(v) => setPriorityFilter(v as PriorityFilter)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="우선순위" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">전체</SelectItem>
                    <SelectItem value="high">높음</SelectItem>
                    <SelectItem value="medium">중간</SelectItem>
                    <SelectItem value="low">낮음</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>정렬</Label>
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                  <SelectTrigger>
                    <SelectValue placeholder="정렬" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="created_at_desc">생성일 최신순</SelectItem>
                    <SelectItem value="created_at_asc">생성일 오래된순</SelectItem>
                    <SelectItem value="due_date_asc">마감일 임박순</SelectItem>
                    <SelectItem value="due_date_desc">마감일 늦은순</SelectItem>
                    <SelectItem value="priority_desc">우선순위 높은순</SelectItem>
                    <SelectItem value="priority_asc">우선순위 낮은순</SelectItem>
                    <SelectItem value="title_asc">제목 오름차순</SelectItem>
                    <SelectItem value="title_desc">제목 내림차순</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        <main className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <TodoForm
              key={editingId ?? "new"}
              submitLabel={editingId ? "수정" : "추가"}
              initialValues={
                editingTodo
                  ? {
                      id: editingTodo.id,
                      title: editingTodo.title,
                      description: editingTodo.description ?? "",
                      due_date: editingTodo.due_date,
                      priority: editingTodo.priority,
                      category: editingTodo.category,
                    }
                  : undefined
              }
              onSubmit={handleFormSubmit}
              onCancel={editingId ? () => setEditingId(null) : undefined}
              isSubmitting={isMutatingTodo}
              onGenerateFromAI={handleGenerateFromAI}
            />
          </div>

          <div className="lg:col-span-7">
            <div className="mb-3 text-sm font-medium text-foreground">할 일 목록</div>
            <TodoList
              todos={todos}
              isLoading={isTodosLoading}
              onToggleCompleted={handleToggleCompleted}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          </div>
        </main>

        <Separator />

        <AiSummarySection
          todos={todos}
          summaryTab={summaryTab}
          onSummaryTabChange={setSummaryTab}
          summaryByPeriod={summaryByPeriod}
          errorByPeriod={summaryErrorByPeriod}
          warningMessage={summaryWarningMessage}
          loadingPeriod={summaryLoadingPeriod}
          onRequestSummary={(period) => void handleSummarize(period)}
        />
      </div>
    </div>
  )
}

export default HomePage
