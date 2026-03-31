"use client"

/**
 * 할 일 추가/편집 폼을 제공하는 컴포넌트이다.
 */

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

import type { TodoPriority } from "./TodoCard"

export type TodoFormValues = {
  title: string
  description: string
  due_date: string | null // ISO string
  priority: TodoPriority
  category: string[] // PRD: string[]
}

export type TodoFormProps = {
  initialValues?: Partial<TodoFormValues> & { id?: string }
  submitLabel?: string
  isSubmitting?: boolean
  onSubmit: (values: TodoFormValues) => void | Promise<void>
  onCancel?: () => void
  onGenerateFromAI?: (input: string) => Promise<Partial<TodoFormValues>>
}

const pad2 = (n: number): string => `${n}`.padStart(2, "0")

const isoToDatetimeLocal = (iso?: string | null): string => {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const yyyy = d.getFullYear()
  const mm = pad2(d.getMonth() + 1)
  const dd = pad2(d.getDate())
  const hh = pad2(d.getHours())
  const min = pad2(d.getMinutes())
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`
}

const datetimeLocalToIso = (value: string): string | null => {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

const parseCategoryInput = (raw: string): string[] => {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * 할 일 정보를 입력받아 제출한다.
 * @returns 할 일 폼 UI
 */
export const TodoForm = ({
  initialValues,
  submitLabel = "저장",
  isSubmitting: isSubmittingProp = false,
  onSubmit,
  onCancel,
  onGenerateFromAI,
}: TodoFormProps): React.JSX.Element => {
  const [title, setTitle] = React.useState(initialValues?.title ?? "")
  const [description, setDescription] = React.useState(initialValues?.description ?? "")
  const [dueLocal, setDueLocal] = React.useState(isoToDatetimeLocal(initialValues?.due_date ?? null))
  const [priority, setPriority] = React.useState<TodoPriority>(initialValues?.priority ?? "medium")
  const [categoryInput, setCategoryInput] = React.useState((initialValues?.category ?? []).join(", "))

  const [isSubmittingLocal, setIsSubmittingLocal] = React.useState(false)
  const isSubmitting = isSubmittingProp || isSubmittingLocal

  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [aiInput, setAiInput] = React.useState("")
  const [isGeneratingAI, setIsGeneratingAI] = React.useState(false)

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setErrorMessage(null)

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setErrorMessage("제목을 입력해 주세요.")
      return
    }

    const values: TodoFormValues = {
      title: trimmedTitle,
      description: description.trim(),
      due_date: datetimeLocalToIso(dueLocal),
      priority,
      category: parseCategoryInput(categoryInput),
    }

    setIsSubmittingLocal(true)
    try {
      await onSubmit(values)
    } catch {
      setErrorMessage("저장 중 문제가 발생했어요. 다시 시도해 주세요.")
    } finally {
      setIsSubmittingLocal(false)
    }
  }

  /**
   * 자연어 입력을 AI로 구조화해 폼 필드에 반영한다.
   * @returns 생성 처리 완료 여부
   */
  const handleGenerateFromAI = async (): Promise<void> => {
    if (!onGenerateFromAI) return

    setErrorMessage(null)
    const prompt = aiInput.trim()
    if (!prompt) {
      setErrorMessage("AI로 변환할 문장을 입력해 주세요.")
      return
    }

    setIsGeneratingAI(true)
    try {
      const generated = await onGenerateFromAI(prompt)

      if (generated.title) setTitle(generated.title)
      if (typeof generated.description === "string") setDescription(generated.description)
      if (generated.due_date) setDueLocal(isoToDatetimeLocal(generated.due_date))
      if (generated.priority) setPriority(generated.priority)
      if (Array.isArray(generated.category)) setCategoryInput(generated.category.join(", "))
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "AI 생성 중 문제가 발생했어요. 다시 시도해 주세요."
      setErrorMessage(message)
    } finally {
      setIsGeneratingAI(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{submitLabel}</CardTitle>
      </CardHeader>

      <CardContent>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="todo-ai-input">
              AI 할 일 생성
            </label>
            <div className="flex gap-2">
              <Input
                id="todo-ai-input"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="예: 내일 오후 3시까지 중요한 팀 회의 준비하기"
                disabled={isSubmitting || isGeneratingAI}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleGenerateFromAI()}
                disabled={isSubmitting || isGeneratingAI || !onGenerateFromAI}
              >
                {isGeneratingAI ? "생성 중..." : "AI 생성"}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="todo-title">
              제목
            </label>
            <Input
              id="todo-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 내일 오전 10시에 팀 회의 준비"
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="todo-desc">
              설명
            </label>
            <Textarea
              id="todo-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="상세 내용을 입력해 주세요."
              rows={4}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="todo-due">
                마감일
              </label>
              <Input
                id="todo-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">우선순위</label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as TodoPriority)}
                disabled={isSubmitting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="우선순위 선택" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">높음</SelectItem>
                  <SelectItem value="medium">중간</SelectItem>
                  <SelectItem value="low">낮음</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="todo-category">
              카테고리(쉼표로 구분)
            </label>
            <Input
              id="todo-category"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              placeholder="예: 업무, 개인, 학습"
              disabled={isSubmitting}
            />
          </div>

          {errorMessage ? <p className="text-sm text-destructive">{errorMessage}</p> : null}

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "처리 중..." : submitLabel}
            </Button>

            {onCancel ? (
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
                취소
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

