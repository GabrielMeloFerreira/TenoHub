'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { draggable } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { AlignLeft, FileText } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { Task } from '../types'
import { DueChip, PriorityFlag, ReminderChip, RepeatBadge, StatusBadge, TaskCheckbox, TaskTitle } from './TaskBits'
import TaskContextMenu from './TaskContextMenu'

interface TaskListItemProps {
  task: Task
  noteTitle?: string | null
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: { x: number; y: number }) => void
  compact?: boolean
  /** Pode ser arrastada para um dia do calendário (remarca o prazo). */
  draggableToDay?: boolean
}

/** Dado do arrastar: um dia do calendário aceita e muda o prazo da tarefa. */
export type CalendarDragData = { type: 'calendar-task'; taskId: string }

/** Linha de tarefa (lista e painel do dia no calendário). Clique abre os detalhes. */
function TaskListItem({ task, noteTitle, onOpen, onToggleDone, compact = false, draggableToDay = false }: TaskListItemProps) {
  const done = task.status === 'done'
  const firstLine = task.description.split('\n')[0]?.trim()
  const ref = useRef<HTMLLIElement | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || !draggableToDay) return
    return draggable({
      element: el,
      getInitialData: (): CalendarDragData => ({ type: 'calendar-task', taskId: task.id }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
  }, [draggableToDay, task.id])

  return (
    <li ref={ref} className={cn(draggableToDay && 'cursor-grab active:cursor-grabbing', dragging && 'opacity-40')}>
      <TaskContextMenu task={task}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(task.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpen(task.id)
          }
        }}
        className={cn(
          'group flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 outline-none transition-colors',
          'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring'
        )}
      >
        <span className="pt-0.5">
          <TaskCheckbox task={task} onToggle={(origin) => onToggleDone(task, origin)} />
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span
            className={cn(
              'text-sm break-words transition-colors duration-200',
              done ? 'text-muted-foreground' : 'text-foreground'
            )}
          >
            <TaskTitle title={task.title} done={done} />
          </span>
          {!compact && firstLine && (
            <span className="line-clamp-1 text-xs text-muted-foreground">{firstLine}</span>
          )}
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={task.status} />
            {!done && <DueChip task={task} />}
            <PriorityFlag priority={task.priority} withLabel={!compact} />
            <ReminderChip task={task} />
            <RepeatBadge task={task} />
            {noteTitle !== undefined && task.noteId && (
              <span className="inline-flex max-w-[12rem] items-center gap-1 truncate text-[11px] text-muted-foreground">
                <FileText size={11} className="shrink-0" />
                <span className="truncate">{noteTitle || 'Sem título'}</span>
              </span>
            )}
            {compact && firstLine && <AlignLeft size={11} className="text-muted-foreground" aria-label="Tem descrição" />}
          </span>
        </div>
      </div>
      </TaskContextMenu>
    </li>
  )
}

export default memo(TaskListItem)
