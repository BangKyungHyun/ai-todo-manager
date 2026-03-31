"use client"

/**
 * 할 일 목록을 렌더링하는 컴포넌트이다.
 */

import * as React from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"

import { TodoCard, type Todo } from "./TodoCard"

export type TodoListProps = {
  todos: Todo[]
  isLoading?: boolean
  onToggleCompleted?: (id: string, nextCompleted: boolean) => void | Promise<void>
  onEdit?: (id: string) => void
  onDelete?: (id: string) => void
}

const SkeletonList = (): React.JSX.Element => {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  )
}

/**
 * 할 일 목록을 로딩/빈 상태에 따라 렌더링한다.
 * @returns 할 일 목록 UI
 */
export const TodoList = ({
  todos,
  isLoading = false,
  onToggleCompleted,
  onEdit,
  onDelete,
}: TodoListProps): React.JSX.Element => {
  if (isLoading) return <SkeletonList />

  if (!todos?.length) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>할 일이 없습니다.</EmptyTitle>
          <EmptyDescription>첫 번째 할 일을 추가해 보세요.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent />
      </Empty>
    )
  }

  return (
    <div className="space-y-3">
      {todos.map((todo) => (
        <TodoCard
          key={todo.id}
          todo={todo}
          onToggleCompleted={onToggleCompleted}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}

