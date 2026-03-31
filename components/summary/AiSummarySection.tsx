"use client"

/**
 * AI 요약·분석 탭 UI(오늘/이번 주)를 렌더링한다.
 */

import * as React from "react"
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lightbulb,
  ListTodo,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"

import type { Todo, TodoPriority } from "@/components/todo/TodoCard"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import {
  buildWeekDayPoints,
  getTodayBounds,
  getWeekBounds,
  isCreatedInRange,
} from "@/lib/summary-analytics"
import type { SummaryPeriod, SummaryResult } from "@/types/summary"

const priorityRank: Record<TodoPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
}

const priorityLabel = (p: TodoPriority): string =>
  p === "high" ? "높음" : p === "medium" ? "중간" : "낮음"

const priorityBadgeClass = (p: TodoPriority): string =>
  p === "high"
    ? "border-destructive/50 bg-destructive/10 text-destructive"
    : p === "medium"
      ? "border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-100"
      : "border-muted-foreground/30 bg-muted text-muted-foreground"

const INSIGHT_ICONS = [Lightbulb, Target, TrendingUp, Clock, Sparkles] as const

const weekTrendConfig = {
  created: {
    label: "생성",
    color: "var(--chart-1)",
  },
  completed: {
    label: "완료",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig

const weekDayBarConfig = {
  completed: {
    label: "완료",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig

export type AiSummarySectionProps = {
  todos: Todo[]
  summaryTab: SummaryPeriod
  onSummaryTabChange: (next: SummaryPeriod) => void
  summaryByPeriod: Record<SummaryPeriod, SummaryResult | null>
  errorByPeriod: Record<SummaryPeriod, string | null>
  warningMessage: string | null
  loadingPeriod: SummaryPeriod | null
  onRequestSummary: (period: SummaryPeriod) => void
}

/**
 * 오늘·주간 공통으로 인사이트 카드 목록을 만든다.
 */
const InsightCards = ({ items }: { items: string[] }): React.JSX.Element => (
  <div className="grid gap-2 sm:grid-cols-1 lg:grid-cols-2">
    {items.map((text, i) => {
      const Icon = INSIGHT_ICONS[i % INSIGHT_ICONS.length]
      return (
        <Card key={`${i}-${text.slice(0, 24)}`} className="border-border/80 shadow-sm">
          <CardHeader className="flex flex-row items-start gap-3 space-y-0 pb-2">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Icon className="size-4" aria-hidden />
            </div>
            <CardTitle className="text-sm font-medium leading-snug">인사이트 {i + 1}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
          </CardContent>
        </Card>
      )
    })}
  </div>
)

/**
 * 실행형 추천 목록을 만든다.
 */
const ActionRecommendations = ({ items }: { items: string[] }): React.JSX.Element => (
  <ul className="space-y-3">
    {items.map((rec) => (
      <li
        key={rec}
        className="flex gap-3 rounded-lg border border-dashed border-primary/25 bg-primary/5 p-3 text-sm leading-relaxed"
      >
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span className="text-foreground">{rec}</span>
      </li>
    ))}
  </ul>
)

type TodayPanelProps = {
  result: SummaryResult
  todos: Todo[]
}

/**
 * 오늘의 요약 결과 블록이다.
 */
const TodaySummaryBody = ({ result, todos }: TodayPanelProps): React.JSX.Element => {
  const { start, end } = getTodayBounds()
  const todayTodos = todos.filter((t) => isCreatedInRange(t.created_at, start, end))
  const remaining = todayTodos
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const pr = priorityRank[b.priority] - priorityRank[a.priority]
      if (pr !== 0) return pr
      const da = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY
      const db = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY
      return da - db
    })

  const focusTitles = new Set(result.urgentTasks)
  remaining.forEach((t) => {
    if (t.priority === "high") focusTitles.add(t.title)
  })

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">오늘의 완료율</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <span className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
            {result.completionRate}
            <span className="text-2xl font-semibold text-muted-foreground">%</span>
          </span>
          <span className="pb-1 text-sm text-muted-foreground">오늘 생성된 할 일 기준</span>
        </div>
        <Progress value={result.completionRate} className="mt-4 h-2.5" />
      </div>

      <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-4 sm:p-5">
        <div className="flex items-center gap-2 font-semibold text-amber-950 dark:text-amber-100">
          <Target className="size-4 shrink-0" aria-hidden />
          오늘 집중할 작업
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          긴급(high) 또는 AI가 우선 처리로 제안한 항목입니다.
        </p>
        {result.urgentTasks.length ? (
          <ul className="mt-3 space-y-2">
            {result.urgentTasks.map((title) => (
              <li
                key={title}
                className="flex items-start gap-2 rounded-md bg-background/80 px-3 py-2 text-sm font-medium shadow-sm ring-1 ring-amber-500/30"
              >
                <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                <span>{title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">우선 처리할 긴급 작업이 없습니다.</p>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center gap-2 text-sm font-medium">
          <ListTodo className="size-4" aria-hidden />
          남은 할 일
          <Badge variant="secondary" className="font-normal">
            {remaining.length}건
          </Badge>
        </div>
        {remaining.length === 0 ? (
          <p className="text-sm text-muted-foreground">오늘 생성된 할 일 중 남은 작업이 없습니다.</p>
        ) : (
          <ScrollArea className="h-[min(280px,50vh)] rounded-md border">
            <ul className="divide-y p-1">
              {remaining.map((t) => {
                const isFocus = focusTitles.has(t.title)
                return (
                  <li
                    key={t.id}
                    className={cn(
                      "flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between",
                      isFocus && "bg-primary/5 ring-1 ring-inset ring-primary/20"
                    )}
                  >
                    <span className="text-sm font-medium leading-snug">{t.title}</span>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge variant="outline" className={cn("text-xs", priorityBadgeClass(t.priority))}>
                        {priorityLabel(t.priority)}
                      </Badge>
                      {t.due_date ? (
                        <span className="text-xs text-muted-foreground">
                          마감 {new Date(t.due_date).toLocaleDateString("ko-KR", { month: "short", day: "numeric" })}
                        </span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        )}
      </div>

      <div className="rounded-lg border bg-muted/30 p-4">
        <p className="text-sm font-medium">요약</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{result.summary}</p>
        {result.motivationMessage ? (
          <p className="mt-3 text-sm font-medium text-foreground">{result.motivationMessage}</p>
        ) : null}
      </div>

      {result.positiveHighlights.length ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-sm font-medium text-emerald-900 dark:text-emerald-100">잘하고 있는 점</p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {result.positiveHighlights.map((line) => (
              <li key={line} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Separator />

      <div>
        <p className="mb-2 text-sm font-medium">시간대별 마감 분포</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {result.timeFocus.map((item) => (
            <div key={item.range} className="rounded-md border bg-card px-3 py-2 text-xs">
              <span className="text-muted-foreground">{item.range}</span>
              <span className="ml-2 font-semibold tabular-nums">{item.count}건</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">인사이트</p>
        <InsightCards items={result.insights} />
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">추천 사항</p>
        <ActionRecommendations items={result.recommendations} />
      </div>
    </div>
  )
}

type WeekPanelProps = {
  result: SummaryResult
  todos: Todo[]
}

/**
 * 이번 주 요약 결과 블록이다.
 */
const WeekSummaryBody = ({ result, todos }: WeekPanelProps): React.JSX.Element => {
  const { start: weekStart, end: weekEnd } = getWeekBounds()
  const weekTodos = todos.filter((t) => isCreatedInRange(t.created_at, weekStart, weekEnd))
  const points = buildWeekDayPoints(weekTodos, weekStart)

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">이번 주 완료율</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <span className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
            {result.completionRate}
            <span className="text-2xl font-semibold text-muted-foreground">%</span>
          </span>
          <span className="pb-1 text-sm text-muted-foreground">이번 주 생성된 할 일 기준</span>
        </div>
        <Progress value={result.completionRate} className="mt-4 h-2.5" />
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">주간 추이</CardTitle>
          <CardDescription>요일별 생성 대비 완료(생성일 기준)</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <ChartContainer config={weekTrendConfig} className="aspect-[16/9] w-full max-h-[280px] sm:max-h-[320px]">
            <ComposedChart data={points} margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="created" fill="var(--color-created)" radius={[4, 4, 0, 0]} maxBarSize={40} />
              <Line
                type="monotone"
                dataKey="completed"
                stroke="var(--color-completed)"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">요일별 생산성 패턴</CardTitle>
          <CardDescription>이번 주에 완료 처리한 할 일 수(생성일이 해당 요일인 항목)</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <ChartContainer config={weekDayBarConfig} className="aspect-[16/9] w-full max-h-[240px] sm:max-h-[280px]">
            <BarChart data={points} margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="completed" fill="var(--color-completed)" radius={[4, 4, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary" aria-hidden />
            <CardTitle className="text-base">다음 주 계획 제안</CardTitle>
          </div>
          <CardDescription>AI 추천을 바탕으로 다음 주에 옮겨 적어 보세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <ActionRecommendations items={result.recommendations} />
        </CardContent>
      </Card>

      <div className="rounded-lg border bg-muted/30 p-4">
        <p className="text-sm font-medium">요약</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{result.summary}</p>
        {result.motivationMessage ? (
          <p className="mt-3 text-sm font-medium text-foreground">{result.motivationMessage}</p>
        ) : null}
      </div>

      {result.positiveHighlights.length ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-sm font-medium text-emerald-900 dark:text-emerald-100">잘하고 있는 점</p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {result.positiveHighlights.map((line) => (
              <li key={line} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <p className="text-sm font-medium">우선순위 분포</p>
          <p className="mt-2 text-xs text-muted-foreground">
            높음 {result.priorityDistribution.high} · 중간 {result.priorityDistribution.medium} · 낮음{" "}
            {result.priorityDistribution.low}
          </p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-sm font-medium">시간대별 마감 분포</p>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {result.timeFocus.map((item) => (
              <li key={item.range}>
                {item.range}: {item.count}건
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">인사이트</p>
        <InsightCards items={result.insights} />
      </div>

    </div>
  )
}

/**
 * AI 요약 및 분석 섹션 전체이다.
 */
export const AiSummarySection = ({
  todos,
  summaryTab,
  onSummaryTabChange,
  summaryByPeriod,
  errorByPeriod,
  warningMessage,
  loadingPeriod,
  onRequestSummary,
}: AiSummarySectionProps): React.JSX.Element => {
  const renderTabActions = (period: SummaryPeriod): React.JSX.Element => {
    const loading = loadingPeriod === period
    const err = errorByPeriod[period]
    const result = summaryByPeriod[period]

    return (
      <div className="mt-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            size="lg"
            className="w-full sm:w-auto"
            disabled={loading}
            onClick={() => onRequestSummary(period)}
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Spinner />
                분석 중…
              </span>
            ) : (
              "AI 요약 보기"
            )}
          </Button>
        </div>

        {err ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>분석을 불러오지 못했어요</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{err}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => onRequestSummary(period)}>
                재시도
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {warningMessage && result ? (
          <p className="text-sm text-amber-600 dark:text-amber-400" role="status">
            {warningMessage}
          </p>
        ) : null}

        {result && period === "today" ? <TodaySummaryBody result={result} todos={todos} /> : null}
        {result && period === "week" ? <WeekSummaryBody result={result} todos={todos} /> : null}

        {!result && !err && !loading ? (
          <p className="text-sm text-muted-foreground">
            {period === "today"
              ? "버튼을 누르면 오늘 생성된 할 일을 기준으로 집중 분석 결과를 보여 드립니다."
              : "버튼을 누르면 이번 주 패턴과 다음 주 제안을 함께 확인할 수 있습니다."}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <section aria-label="AI 요약 및 분석" className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle>AI 요약 및 분석</CardTitle>
          <CardDescription>탭을 선택한 뒤 분석을 실행하면 기간에 맞는 결과가 표시됩니다.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {warningMessage && !summaryByPeriod[summaryTab] ? (
            <p className="text-sm text-amber-600 dark:text-amber-400" role="status">
              {warningMessage}
            </p>
          ) : null}

          <Tabs
            value={summaryTab}
            onValueChange={(v) => {
              onSummaryTabChange(v as SummaryPeriod)
            }}
          >
            <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
              <TabsTrigger value="today">오늘의 요약</TabsTrigger>
              <TabsTrigger value="week">이번 주 요약</TabsTrigger>
            </TabsList>

            <TabsContent value="today" className="mt-4 space-y-2">
              <p className="text-sm text-muted-foreground">
                당일 집중 분석: 완료율, 남은 할 일, 오늘 집중할 작업, 인사이트와 추천을 제공합니다.
              </p>
              {renderTabActions("today")}
            </TabsContent>

            <TabsContent value="week" className="mt-4 space-y-2">
              <p className="text-sm text-muted-foreground">
                주간 패턴 분석: 완료율 추이, 요일별 패턴, 다음 주 계획 제안을 제공합니다.
              </p>
              {renderTabActions("week")}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </section>
  )
}
