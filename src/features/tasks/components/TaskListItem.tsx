'use client'

import { memo } from 'react'
import { AlignLeft, FileText } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { Task } from '../types'
import { DueChip, PriorityFlag, ReminderChip, StatusBadge, TaskCheckbox, TaskTitle } from './TaskBits'

interface TaskListItemProps {
  task: Task
  noteTitle?: string | null
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: { x: number; y: number }) => void
  compact?: boolean
}

/** Linha de tarefa (lista e painel do dia no calendário). Clique abre os detalhes. */
function TaskListItem({ task, noteTitle, onOpen, onToggleDone, compact = false }: TaskListItemProps) {
  const done = task.status === 'done'
  const firstLine = task.description.split('\n')[0]?.trim()

  return (
    <li>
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
    </li>
  )
}

export default memo(TaskListItem)
