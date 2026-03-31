/**
 * AI 요약 API 응답 및 UI에서 공유하는 타입이다.
 */

export type SummaryPeriod = "today" | "week"

export type SummaryResult = {
  summary: string
  urgentTasks: string[]
  insights: string[]
  recommendations: string[]
  positiveHighlights: string[]
  motivationMessage: string
  completionRate: number
  priorityDistribution: { high: number; medium: number; low: number }
  timeFocus: Array<{ range: string; count: number }>
}
