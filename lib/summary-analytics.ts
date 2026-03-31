/**
 * AI 요약 UI에서 사용하는 기간 필터·주간 차트용 데이터를 만든다.
 */

import type { Todo } from "@/components/todo/TodoCard"

export type WeekDayPoint = {
  /** 짧은 요일 라벨 */
  day: string
  /** 해당 일에 생성된 할 일 수 */
  created: number
  /** 해당 일에 생성되어 현재 완료된 할 일 수 */
  completed: number
}

/**
 * 오늘 0시~23:59:59(로컬) 범위를 반환한다.
 */
export const getTodayBounds = (): { start: Date; end: Date } => {
  const now = new Date()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

/**
 * 이번 주 월요일 0시~일요일 23:59:59(로컬) 범위를 반환한다.
 */
export const getWeekBounds = (): { start: Date; end: Date } => {
  const now = new Date()
  const start = new Date(now)
  const day = now.getDay()
  const diffToMonday = (day + 6) % 7
  start.setDate(now.getDate() - diffToMonday)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return { start, end }
}

/**
 * 생성 시각이 구간 안에 있는지 판별한다.
 */
export const isCreatedInRange = (
  createdAt: string | null | undefined,
  rangeStart: Date,
  rangeEnd: Date
): boolean => {
  if (!createdAt) return false
  const d = new Date(createdAt)
  if (Number.isNaN(d.getTime())) return false
  return d >= rangeStart && d <= rangeEnd
}

/**
 * 이번 주 각 요일별 생성·완료 건수를 만든다(생성일 기준).
 */
export const buildWeekDayPoints = (todos: Todo[], weekStart: Date): WeekDayPoint[] => {
  const labels = ["월", "화", "수", "목", "금", "토", "일"]
  const points: WeekDayPoint[] = []

  for (let i = 0; i < 7; i++) {
    const dayStart = new Date(weekStart)
    dayStart.setDate(weekStart.getDate() + i)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(dayStart)
    dayEnd.setHours(23, 59, 59, 999)

    const dayTodos = todos.filter((t) => isCreatedInRange(t.created_at, dayStart, dayEnd))
    points.push({
      day: labels[i],
      created: dayTodos.length,
      completed: dayTodos.filter((t) => t.completed).length,
    })
  }

  return points
}
