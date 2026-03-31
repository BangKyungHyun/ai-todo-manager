/**
 * 사용자의 할 일 데이터를 기간별로 요약/분석하는 API 라우트이다.
 */

import { NextResponse } from "next/server"
import { generateObject } from "ai"
import { google } from "@ai-sdk/google"
import { createClient } from "@supabase/supabase-js"
import { z } from "zod"

const requestSchema = z.object({
  period: z.enum(["today", "week"]),
})

const aiSummarySchema = z.object({
  summary: z.string().min(1),
  urgentTasks: z.array(z.string()).default([]),
  insights: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
  positiveHighlights: z.array(z.string()).default([]),
  motivationMessage: z.string().default(""),
  completionRate: z.number().min(0).max(100),
  priorityDistribution: z.object({
    high: z.number().min(0),
    medium: z.number().min(0),
    low: z.number().min(0),
  }),
  timeFocus: z.array(
    z.object({
      range: z.string(),
      count: z.number().min(0),
    })
  ),
})

type TodoRow = {
  id: string
  title: string
  description: string | null
  due_date: string | null
  priority: "high" | "medium" | "low"
  category: string[] | null
  completed: boolean
  created_at: string
}

const getPeriodRange = (period: "today" | "week"): { fromIso: string; toIso: string } => {
  const now = new Date()
  const start = new Date(now)
  const end = new Date(now)

  if (period === "today") {
    start.setHours(0, 0, 0, 0)
    end.setHours(23, 59, 59, 999)
    return { fromIso: start.toISOString(), toIso: end.toISOString() }
  }

  const day = now.getDay()
  const diffToMonday = (day + 6) % 7
  start.setDate(now.getDate() - diffToMonday)
  start.setHours(0, 0, 0, 0)

  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)

  return { fromIso: start.toISOString(), toIso: end.toISOString() }
}

/**
 * 동일한 기준(일/주)의 직전 기간 범위를 반환한다.
 */
const getPreviousPeriodRange = (period: "today" | "week"): { fromIso: string; toIso: string } => {
  if (period === "today") {
    const now = new Date()
    const start = new Date(now)
    start.setDate(start.getDate() - 1)
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setHours(23, 59, 59, 999)
    return { fromIso: start.toISOString(), toIso: end.toISOString() }
  }

  const { fromIso } = getPeriodRange("week")
  const currentMonday = new Date(fromIso)
  const prevSunday = new Date(currentMonday)
  prevSunday.setDate(currentMonday.getDate() - 1)
  prevSunday.setHours(23, 59, 59, 999)
  const prevMonday = new Date(prevSunday)
  prevMonday.setDate(prevSunday.getDate() - 6)
  prevMonday.setHours(0, 0, 0, 0)
  return { fromIso: prevMonday.toISOString(), toIso: prevSunday.toISOString() }
}

const buildTimeFocus = (todos: TodoRow[]): Array<{ range: string; count: number }> => {
  const buckets = [
    { range: "오전(06:00-11:59)", count: 0 },
    { range: "오후(12:00-17:59)", count: 0 },
    { range: "저녁(18:00-23:59)", count: 0 },
    { range: "야간/미지정", count: 0 },
  ]

  todos.forEach((todo) => {
    if (!todo.due_date) {
      buckets[3].count += 1
      return
    }

    const dt = new Date(todo.due_date)
    const hour = dt.getHours()
    if (Number.isNaN(hour)) {
      buckets[3].count += 1
      return
    }

    if (hour >= 6 && hour < 12) buckets[0].count += 1
    else if (hour >= 12 && hour < 18) buckets[1].count += 1
    else if (hour >= 18 && hour < 24) buckets[2].count += 1
    else buckets[3].count += 1
  })

  return buckets
}

const buildCreatedAtHourFocus = (todos: TodoRow[]): Array<{ range: string; count: number }> => {
  const buckets = [
    { range: "생성·활동 오전(06:00-11:59)", count: 0 },
    { range: "생성·활동 오후(12:00-17:59)", count: 0 },
    { range: "생성·활동 저녁(18:00-23:59)", count: 0 },
    { range: "생성·활동 심야/새벽", count: 0 },
  ]

  todos.forEach((todo) => {
    const hour = new Date(todo.created_at).getHours()
    if (Number.isNaN(hour)) return
    if (hour >= 6 && hour < 12) buckets[0].count += 1
    else if (hour >= 12 && hour < 18) buckets[1].count += 1
    else if (hour >= 18 && hour < 24) buckets[2].count += 1
    else buckets[3].count += 1
  })

  return buckets
}

type AnalyticsSnapshot = {
  total: number
  completed: number
  completionRate: number
  priority: Record<"high" | "medium" | "low", { total: number; completed: number; rate: number }>
  withDueDate: number
  withoutDueDate: number
  overdueIncomplete: number
  overdueByPriority: Record<"high" | "medium" | "low", number>
  topOverdueCategories: Array<{ label: string; count: number }>
  createdDayOfWeek: Record<string, number>
  completedByPriorityShare: Record<"high" | "medium" | "low", number>
  timeFocusDue: Array<{ range: string; count: number }>
  timeFocusCreated: Array<{ range: string; count: number }>
}

/**
 * 할 일 목록으로 요약 프롬프트에 넣을 통계 스냅샷을 만든다.
 */
const buildAnalyticsSnapshot = (todos: TodoRow[], now: Date): AnalyticsSnapshot => {
  const total = todos.length
  const completed = todos.filter((t) => t.completed).length
  const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0

  const priorityKeys = ["high", "medium", "low"] as const
  const priority = {} as AnalyticsSnapshot["priority"]
  priorityKeys.forEach((p) => {
    const subset = todos.filter((t) => t.priority === p)
    const c = subset.filter((t) => t.completed).length
    const n = subset.length
    priority[p] = {
      total: n,
      completed: c,
      rate: n > 0 ? Number(((c / n) * 100).toFixed(1)) : 0,
    }
  })

  const withDueDate = todos.filter((t) => t.due_date).length
  const withoutDueDate = total - withDueDate
  const overdueIncomplete = todos.filter(
    (t) => !t.completed && t.due_date && new Date(t.due_date) < now
  ).length

  const overdueByPriority = { high: 0, medium: 0, low: 0 } as Record<"high" | "medium" | "low", number>
  const categoryCount: Record<string, number> = {}
  todos.forEach((t) => {
    if (t.completed || !t.due_date || new Date(t.due_date) >= now) return
    overdueByPriority[t.priority] += 1
    ;(t.category ?? []).forEach((c) => {
      const key = c.trim() || "(분류 없음)"
      categoryCount[key] = (categoryCount[key] ?? 0) + 1
    })
  })

  const topOverdueCategories = Object.entries(categoryCount)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  const dowKo = ["일", "월", "화", "수", "목", "금", "토"]
  const createdDayOfWeek: Record<string, number> = {}
  todos.forEach((t) => {
    const label = dowKo[new Date(t.created_at).getDay()] ?? "?"
    createdDayOfWeek[label] = (createdDayOfWeek[label] ?? 0) + 1
  })

  const completedByPriorityShare = { high: 0, medium: 0, low: 0 }
  todos.forEach((t) => {
    if (t.completed) completedByPriorityShare[t.priority] += 1
  })

  return {
    total,
    completed,
    completionRate,
    priority,
    withDueDate,
    withoutDueDate,
    overdueIncomplete,
    overdueByPriority,
    topOverdueCategories,
    createdDayOfWeek,
    completedByPriorityShare,
    timeFocusDue: buildTimeFocus(todos),
    timeFocusCreated: buildCreatedAtHourFocus(todos),
  }
}

/**
 * 미완료·높은 우선순위 할 일 중 마감 임박 순 상위 제목을 반환한다.
 */
const computeUrgentTaskTitles = (todos: TodoRow[]): string[] =>
  todos
    .filter((t) => !t.completed && t.priority === "high")
    .sort((a, b) => {
      const ta = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY
      const tb = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY
      return ta - tb
    })
    .slice(0, 3)
    .map((t) => t.title)

const buildFallbackSummary = (todos: TodoRow[], period: "today" | "week") => {
  const total = todos.length
  const completed = todos.filter((t) => t.completed).length
  const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0
  const now = new Date()

  const urgentTasks = computeUrgentTaskTitles(todos)

  const high = todos.filter((t) => t.priority === "high").length
  const medium = todos.filter((t) => t.priority === "medium").length
  const low = todos.filter((t) => t.priority === "low").length

  const overdueCount = todos.filter((t) => !t.completed && t.due_date && new Date(t.due_date) < now).length

  const timeFocus = buildTimeFocus(todos)
  const mostFocused = [...timeFocus].sort((a, b) => b.count - a.count)[0]

  const periodLabel = period === "today" ? "오늘" : "이번 주"

  const positiveHighlights = [
    completed > 0 ? `${periodLabel} 완료한 할 일이 ${completed}개예요.` : null,
    overdueCount === 0 && total > 0 ? "마감이 지난 미완료 작업이 없어 일정이 비교적 안정적이에요." : null,
    high > 0 && todos.filter((t) => t.priority === "high" && t.completed).length > 0
      ? "높은 우선순위 작업도 일부 끝내셨어요."
      : null,
  ].filter((s): s is string => Boolean(s))

  const motivationMessage =
    total === 0
      ? "새로운 할 일을 추가하면 분석이 더 풍부해져요."
      : completed === total
        ? `${periodLabel} 목표를 모두 처리했어요. 스스로에게 짧게 칭찬을 남겨 보세요.`
        : "한 번에 다 하려 하지 않아도 괜찮아요. 지금까지 해 온 만큼 충분히 의미 있어요."

  return {
    summary: `${periodLabel} 총 ${total}개의 할 일 중 ${completed}개 완료(${completionRate}%)했어요.`,
    urgentTasks,
    insights: [
      overdueCount > 0
        ? `마감이 지난 미완료 할 일이 ${overdueCount}개 있어요.`
        : "현재 마감이 지난 미완료 할 일은 없어요.",
      `${periodLabel} 할 일은 ${mostFocused?.range ?? "미지정 시간대"}에 가장 집중되어 있어요.`,
      `우선순위 분포는 높음 ${high}개, 중간 ${medium}개, 낮음 ${low}개예요.`,
    ],
    recommendations: [
      "긴급한 업무(high)부터 먼저 처리해 보세요.",
      overdueCount > 0 ? "마감이 지난 작업을 우선 재조정하세요." : "현재 흐름을 유지하며 완료율을 조금 더 높여보세요.",
      "집중된 시간대에 중요한 업무를 배치하면 효율이 좋아져요.",
    ],
    positiveHighlights,
    motivationMessage,
    completionRate,
    priorityDistribution: { high, medium, low },
    timeFocus,
  }
}

const toAiInput = (todos: TodoRow[]) =>
  todos.map((todo) => ({
    title: todo.title,
    due_date: todo.due_date,
    priority: todo.priority,
    completed: todo.completed,
    category: todo.category ?? [],
  }))

/**
 * AI 요약에 사용하는 시스템 지시문이다. 완료율·시간 관리·생산성·추천·톤·기간별 초점을 규정한다.
 */
const buildSummarySystemPrompt = (): string =>
  [
    "## 역할",
    "당신은 한국어로 할 일 데이터를 해석하는 생산성 코치입니다. 사용자가 바로 실천할 수 있도록 자연스럽고 읽기 쉬운 문장으로 답합니다.",
    "",
    "## 톤",
    "- 비난하지 않고 격려 중심입니다. 개선점은 ‘함께 조정해 보자’는 제안형으로 씁니다.",
    "- positiveHighlights에는 구체적 사실(완료 개수, 지연 없음, 우선순위 처리 등)을 넣어 잘한 점을 2~4개 강조합니다.",
    "- motivationMessage는 짧은 한두 문장으로 동기를 북돋습니다.",
    "",
    "## 기간별 초점",
    "- period가 today(오늘의 요약): 당일 집중도, 남은 할 일의 우선순위, 오늘 안에 처리하면 좋은 순서를 요약·인사이트에 반영합니다.",
    "- period가 week(이번 주 요약): 주간 패턴(요일·시간대), 다음 주를 위한 계획 제안을 인사이트·추천에 반영합니다.",
    "",
    "## 반드시 다룰 분석 축 (insights·summary에 녹여낼 것)",
    "1) 완료율: 일일/주간 완료율, 우선순위별 완료 패턴(analytics.current.priority).",
    "2) 이전 기간 대비: comparison이 있으면 완료율 변화와 총량 변화를 언급하고, 없거나 이전 데이터가 비면 ‘비교할 이전 기간 데이터가 적다’고 짧게 짚습니다.",
    "3) 시간 관리: 마감일이 있는 항목 비율(withDueDate), 지연 중인 미완료(overdueIncomplete)와 우선순위·분류 패턴(topOverdueCategories)으로 마감 준수·연기 경향을 설명합니다(완료 시각 데이터가 없으므로 ‘지연 미완료’ 중심으로 해석).",
    "4) 시간대: timeFocusDue(마감 시각 기준)·timeFocusCreated(생성 시각 기준)를 함께 해석해 집중 시간대를 말합니다.",
    "5) 생산성 패턴: createdDayOfWeek로 활동이 많은 요일, 완료 건의 우선순위 분포(completedByPriorityShare)로 ‘잘 끝내는 유형’을 데이터에 기반해 추론합니다.",
    "6) 실행 가능한 추천(recommendations): 구체적 시간 블록 제안, 우선순위 재조정, 일정 재배치, 과부하 분산(쪼개기·이월) 등 3~5개.",
    "",
    "## 수치 일치(필수)",
    "- completionRate는 analytics.current.completionRate와 같거나 반올림만 허용합니다.",
    "- priorityDistribution의 high·medium·low는 각각 analytics.current.priority.high.total 등과 동일해야 합니다.",
    "- timeFocus 배열은 analytics.current.timeFocusDue와 구간명·건수가 일치해야 합니다.",
    "- urgentTasks는 미완료이면서 priority가 high인 할 일 제목 중, 마감이 임박한 순으로 최대 3개입니다. 해당 항목이 없으면 빈 배열입니다.",
    "",
    "## 출력 품질",
    "- insights는 4~7개의 완전한 한국어 문장(항목당 한 문장).",
    "- summary는 2~4문장으로 오늘/이번 주 전체 그림을 압축합니다.",
  ].join("\n")

/**
 * 사용자의 할 일을 기간별로 조회하여 요약/분석 결과를 반환한다.
 * @returns AI 요약 응답
 */
export const POST = async (request: Request): Promise<Response> => {
  try {
    const body = await request.json()
    const parsed = requestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: "분석 기간을 확인해 주세요. today 또는 week만 지원합니다." },
        { status: 400 }
      )
    }

    const authHeader = request.headers.get("authorization")
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "인증 정보가 없습니다. 다시 로그인해 주세요." }, { status: 401 })
    }

    const token = authHeader.slice("Bearer ".length)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY

    if (!supabaseUrl || !supabaseAnonKey || !apiKey) {
      return NextResponse.json(
        { error: "서버 설정이 누락되었습니다. 환경 변수를 확인해 주세요." },
        { status: 500 }
      )
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    })

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.json({ error: "인증이 만료되었습니다. 다시 로그인해 주세요." }, { status: 401 })
    }

    const { fromIso, toIso } = getPeriodRange(parsed.data.period)
    const { data, error } = await supabase
      .from("todos")
      .select("id,title,description,due_date,priority,category,completed,created_at")
      .eq("user_id", user.id)
      .gte("created_at", fromIso)
      .lte("created_at", toIso)
      .order("created_at", { ascending: false })

    if (error) {
      return NextResponse.json({ error: "할 일 데이터를 불러오지 못했어요. 다시 시도해 주세요." }, { status: 500 })
    }

    const todos = (data ?? []) as TodoRow[]

    const prevRange = getPreviousPeriodRange(parsed.data.period)
    const { data: prevData, error: prevError } = await supabase
      .from("todos")
      .select("id,title,description,due_date,priority,category,completed,created_at")
      .eq("user_id", user.id)
      .gte("created_at", prevRange.fromIso)
      .lte("created_at", prevRange.toIso)
      .order("created_at", { ascending: false })

    if (prevError && process.env.NODE_ENV !== "production") {
      console.error(prevError)
    }

    const previousTodos = (prevData ?? []) as TodoRow[]
    const now = new Date()
    const currentAnalytics = buildAnalyticsSnapshot(todos, now)
    const previousAnalytics =
      previousTodos.length > 0 ? buildAnalyticsSnapshot(previousTodos, now) : null
    const comparison =
      previousAnalytics && previousAnalytics.total > 0
        ? {
            priorPeriodLabel: parsed.data.period === "today" ? "어제" : "지난 주",
            completionRateDelta: Number(
              (currentAnalytics.completionRate - previousAnalytics.completionRate).toFixed(1)
            ),
            totalDelta: currentAnalytics.total - previousAnalytics.total,
            completedDelta: currentAnalytics.completed - previousAnalytics.completed,
            priorCompletionRate: previousAnalytics.completionRate,
            priorTotal: previousAnalytics.total,
            priorCompleted: previousAnalytics.completed,
          }
        : null

    const analyticsForPrompt = {
      period: parsed.data.period,
      periodLabelKo: parsed.data.period === "today" ? "오늘" : "이번 주",
      current: currentAnalytics,
      previous: previousAnalytics,
      comparison,
    }

    const fallback = buildFallbackSummary(todos, parsed.data.period)

    try {
      const userPrompt = [
        `분석 기간 코드: ${parsed.data.period} (${analyticsForPrompt.periodLabelKo})`,
        "",
        "아래 analytics는 서버에서 계산한 통계입니다. narrative(요약·인사이트·추천·긍정·동기)는 이 수치와 할 일 목록에 근거해 작성하세요.",
        JSON.stringify(analyticsForPrompt),
        "",
        "할 일 목록(제목·마감·우선순위·완료·분류):",
        JSON.stringify(toAiInput(todos)),
      ].join("\n")

      const { object } = await generateObject({
        model: google("gemini-2.5-flash"),
        schema: aiSummarySchema,
        maxRetries: 0,
        system: buildSummarySystemPrompt(),
        prompt: userPrompt,
      })

      return NextResponse.json({
        data: {
          summary: object.summary,
          urgentTasks: computeUrgentTaskTitles(todos),
          insights: object.insights,
          recommendations: object.recommendations,
          positiveHighlights: object.positiveHighlights,
          motivationMessage: object.motivationMessage,
          completionRate: currentAnalytics.completionRate,
          priorityDistribution: {
            high: currentAnalytics.priority.high.total,
            medium: currentAnalytics.priority.medium.total,
            low: currentAnalytics.priority.low.total,
          },
          timeFocus: currentAnalytics.timeFocusDue,
        },
      })
    } catch (aiError) {
      const message = aiError instanceof Error ? aiError.message.toLowerCase() : ""
      const isQuota = message.includes("quota") || message.includes("resource_exhausted") || message.includes("429")

      if (isQuota) {
        return NextResponse.json(
          {
            error: "AI 호출 한도를 초과했어요. 잠시 후 다시 시도해 주세요.",
            data: fallback,
            warning: "기본 분석 결과를 대신 표시하고 있어요.",
          },
          { status: 429 }
        )
      }

      return NextResponse.json(
        {
          error: "AI 분석 처리에 실패했어요. 기본 분석 결과를 표시합니다.",
          data: fallback,
          warning: "기본 분석 결과예요.",
        },
        { status: 500 }
      )
    }
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(error)
    }
    return NextResponse.json({ error: "요청 처리 중 문제가 발생했어요." }, { status: 500 })
  }
}

