/**
 * 자연어 할 일 문장을 구조화된 할 일 데이터로 변환하는 API 라우트이다.
 */

import { NextResponse } from "next/server"
import { generateObject } from "ai"
import { google } from "@ai-sdk/google"
import { z } from "zod"

const requestSchema = z.object({
  input: z.string().trim().min(2).max(500),
})

const resultSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().default(""),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  due_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  priority: z.enum(["high", "medium", "low"]),
  category: z.array(z.string().min(1)).default([]),
})

const toIsoFromDateTime = (date: string | null, time: string | null): string | null => {
  if (!date) return null
  const safeTime = time ?? "09:00"
  const isoLike = `${date}T${safeTime}:00`
  const dt = new Date(isoLike)
  if (Number.isNaN(dt.getTime())) return null
  return dt.toISOString()
}

const pad2 = (value: number): string => `${value}`.padStart(2, "0")

const toYmd = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const inferDate = (input: string, now: Date): string | null => {
  if (input.includes("오늘")) return toYmd(now)
  if (input.includes("내일")) return toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  if (input.includes("모레")) return toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2))

  const ymd = input.match(/(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})일?/)
  if (ymd) {
    const year = Number(ymd[1])
    const month = Number(ymd[2])
    const day = Number(ymd[3])
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`
    }
  }

  const md = input.match(/(\d{1,2})[.\-/월]\s*(\d{1,2})일?/)
  if (md) {
    const month = Number(md[1])
    const day = Number(md[2])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${now.getFullYear()}-${pad2(month)}-${pad2(day)}`
    }
  }

  return null
}

const inferTime = (input: string): string | null => {
  const hhmm = input.match(/(오전|오후)?\s*(\d{1,2})\s*[:시]\s*(\d{1,2})?/)
  if (!hhmm) return null

  const meridiem = hhmm[1]
  let hour = Number(hhmm[2])
  const minute = hhmm[3] ? Number(hhmm[3]) : 0

  if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 24 || minute < 0 || minute > 59) {
    return null
  }

  if (meridiem === "오후" && hour < 12) hour += 12
  if (meridiem === "오전" && hour === 12) hour = 0

  if (hour === 24) hour = 0
  return `${pad2(hour)}:${pad2(minute)}`
}

const inferPriority = (input: string): "high" | "medium" | "low" => {
  const highKeywords = ["중요", "급", "긴급", "당장", "최대한 빨리", "마감", "꼭", "필수"]
  const lowKeywords = ["여유", "나중", "천천히", "가볍게", "틈날 때"]

  if (highKeywords.some((k) => input.includes(k))) return "high"
  if (lowKeywords.some((k) => input.includes(k))) return "low"
  return "medium"
}

const inferCategory = (input: string): string[] => {
  if (/(회의|업무|보고|회사|팀|프로젝트|발표)/.test(input)) return ["업무"]
  if (/(공부|학습|강의|독서|시험|과제)/.test(input)) return ["학습"]
  if (/(운동|병원|장보기|집안|취미|약속|개인)/.test(input)) return ["개인"]
  return ["업무"]
}

const inferTitle = (input: string): string => {
  const cleaned = input
    .replace(/(오늘|내일|모레)/g, "")
    .replace(/\d{4}[.\-/년]\s*\d{1,2}[.\-/월]\s*\d{1,2}일?/g, "")
    .replace(/\d{1,2}[.\-/월]\s*\d{1,2}일?/g, "")
    .replace(/(오전|오후)?\s*\d{1,2}\s*[:시]\s*\d{0,2}분?/g, "")
    .replace(/(까지|전에|에)/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  return cleaned || "새 할 일"
}

const buildFallbackDraft = (input: string): {
  title: string
  description: string
  due_date: string | null
  due_time: string | null
  priority: "high" | "medium" | "low"
  category: string[]
  completed: boolean
} => {
  const now = new Date()
  const due_date = inferDate(input, now)
  const due_time = due_date ? inferTime(input) ?? "09:00" : null

  return {
    title: inferTitle(input),
    description: input.trim(),
    due_date: toIsoFromDateTime(due_date, due_time),
    due_time,
    priority: inferPriority(input),
    category: inferCategory(input),
    completed: false,
  }
}

/**
 * 자연어 입력을 할 일 초안으로 변환한다.
 * @returns 구조화된 할 일 데이터 응답
 */
export const POST = async (request: Request): Promise<Response> => {
  let inputText = ""

  try {
    const body = await request.json()
    const parsed = requestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: "입력 문장을 확인해 주세요. 2자 이상 500자 이하로 입력해 주세요." },
        { status: 400 }
      )
    }

    inputText = parsed.data.input

    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: "AI 설정이 누락되었습니다. GOOGLE_GENERATIVE_AI_API_KEY를 확인해 주세요." },
        { status: 500 }
      )
    }

    const now = new Date()
    const currentDate = now.toISOString().slice(0, 10)
    const currentTime = now.toISOString().slice(11, 16)

    const { object } = await generateObject({
      model: google("gemini-2.0-flash"),
      schema: resultSchema,
      maxRetries: 0,
      prompt: [
        "당신은 일정/할 일 문장을 구조화하는 도우미입니다.",
        "반드시 JSON 스키마에 맞춰 응답하세요.",
        `오늘 날짜(UTC 기준)는 ${currentDate}, 현재 시간은 ${currentTime}입니다.`,
        "규칙:",
        "1) title은 간결하게 핵심 행동만 작성.",
        "2) due_date는 YYYY-MM-DD, due_time은 HH:mm 형식.",
        "3) 시간이 문장에 없으면 due_time은 null로 두세요. (서버가 09:00 기본값 적용)",
        "4) priority는 문맥으로 판단: 중요/급함/마감 임박은 high, 일반은 medium, 여유로운 개인 일정은 low.",
        "5) category는 한국어 단어 배열로 작성. 예: [\"업무\"], [\"개인\"], [\"학습\"]",
        `입력 문장: ${parsed.data.input}`,
      ].join("\n"),
    })

    const dueDate = object.due_date ?? null
    const dueTime = object.due_time ?? null
    const normalizedDueTime = dueDate ? dueTime ?? "09:00" : null

    const todoDraft = {
      title: object.title,
      description: object.description ?? "",
      due_date: toIsoFromDateTime(dueDate, normalizedDueTime),
      due_time: normalizedDueTime,
      priority: object.priority,
      category: object.category,
      completed: false,
    }

    return NextResponse.json({ data: todoDraft })
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(error)
    }

    const message = error instanceof Error ? error.message : ""
    const lower = message.toLowerCase()
    const isQuotaError =
      lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("429")

    if (isQuotaError) {
      return NextResponse.json(
        {
          data: buildFallbackDraft(inputText || "할 일 추가"),
          warning:
            "AI 사용량 한도를 초과해 규칙 기반으로 생성했어요. 정확도가 낮을 수 있습니다.",
        },
        { status: 200 }
      )
    }

    return NextResponse.json(
      { error: "AI 변환 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요." },
      { status: 500 }
    )
  }
}

