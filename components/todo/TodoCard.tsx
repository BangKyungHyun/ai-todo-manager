"use client"

/**
 * 개별 할 일을 카드 형태로 표시하는 컴포넌트이다.
 */

import * as React from "react"
import { CalendarDays, Pencil, Trash2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"

export type TodoPriority = "high" | "medium" | "low"

export type Todo = {
  id: string // uuid
  user_id?: string
  title: string
  description?: string | null
  created_at?: string | null
  due_date?: string | null
  priority: TodoPriority
  category: string[]
  completed: boolean
}

export type TodoCardProps = {
  todo: Todo
  onToggleCompleted?: (id: string, nextCompleted: boolean) => void | Promise<void>
  onEdit?: (id: string) => void
  onDelete?: (id: string) => void
}

const formatDueDate = (iso?: string | null): string => {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" })
}

const priorityBadgeVariant = (
  priority: TodoPriority
): "destructive" | "secondary" | "outline" => {
  if (priority === "high") return "destructive"
  if (priority === "medium") return "secondary"
  return "outline"
}

/**
 * 할 일 카드에서 표시/사용자 액션을 처리한다.
 * @returns 렌더링된 카드
 */
export const TodoCard = ({
  todo,
  onToggleCompleted,
  onEdit,
  onDelete,
}: TodoCardProps): React.JSX.Element => {
  /**
   * 체크박스 상태 변경 시 완료 여부를 토글한다.
   * @returns 완료 토글 처리 완료 여부
   */
  const handleToggle = async (checked: boolean | "indeterminate"): Promise<void> => {
    if (checked === "indeterminate") return
    await onToggleCompleted?.(todo.id, checked)
  }

  const handleEdit = (): void => {
    onEdit?.(todo.id)
  }

  const handleDelete = (): void => {
    onDelete?.(todo.id)
  }

  const dueText = formatDueDate(todo.due_date)
  const badgeVariant = priorityBadgeVariant(todo.priority)

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Checkbox checked={todo.completed} onCheckedChange={(v) => void handleToggle(v)} />

          <div className="min-w-0">
            <CardTitle className={cn("break-words", todo.completed && "line-through opacity-70")}>
              {todo.title}
            </CardTitle>
            <CardDescription className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant={badgeVariant}>
                {todo.priority === "high" ? "높음" : todo.priority === "medium" ? "중간" : "낮음"}
              </Badge>

              {todo.category?.slice(0, 3).map((c) => (
                <Badge key={c} variant="ghost" className="font-normal">
                  {c}
                </Badge>
              ))}

              {dueText ? (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  {dueText}
                </span>
              ) : null}
            </CardDescription>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={handleEdit} aria-label="수정">
            <Pencil className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={handleDelete} aria-label="삭제">
            <Trash2 className="size-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {todo.description ? (
          <p className={cn("text-sm text-muted-foreground", todo.completed && "opacity-70")}>
            {todo.description}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">설명이 없습니다.</p>
        )}
      </CardContent>
    </Card>
  )
}

