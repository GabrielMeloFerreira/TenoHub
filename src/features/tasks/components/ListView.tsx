'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, FileText, Plus } from 'lucide-react'

import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import { formatDue, taskGroup, toDate, type TaskGroupKey } from '../dates'
import type { NewTaskInput } from '../hooks/useTasks'
import { byBoardOrder, isOverdue, priorityMeta } from '../model'
import type { Task, TaskColumn } from '../types'
import TaskContextMenu from './TaskContextMenu'
import { ChecklistProgress, ColumnPill, FocusTime, PriorityFlag, ReminderChip, RepeatBadge, TaskCheckbox, TaskTitle } from './TaskBits'

export type ListGroupBy = 'column' | 'due'

const DUE_GROUPS: { key: TaskGroupKey; label: string; color: string }[] = [
  { key: 'overdue', label: 'Atrasadas', color: 'red' },
  { key: 'today', label: 'Hoje', color: 'orange' },
  { key: 'upcoming', label: 'Próximas', color: 'blue' },
  { key: 'someday', label: 'Sem prazo', color: 'gray' },
  { key: 'done', label: 'Concluídas', color: 'green' },
]

const dueTime = (t: Task) => (t.dueAt ? toDate(t.dueAt).getTime() : Number.POSITIVE_INFINITY)

interface ListViewProps {
  tasks: Task[]
  columns: TaskColumn[]
  groupBy: ListGroupBy
  noteTitles: Map<string, string>
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: { x: number; y: number }) => void
  onCreate: (input: NewTaskInput) => void
}

type Group = { key: string; label: string; color: string; tasks: Task[]; create?: Partial<NewTaskInput> }

/**
 * Lista no estilo do ClickUp: grupos por coluna (status) ou por prazo, com colunas de
 * prazo, prioridade, checklist e tempo focado. Cada grupo tem "Adicionar tarefa".
 */
export default function ListView({ tasks, columns, groupBy, noteTitles, onOpen, onToggleDone, onCreate }: ListViewProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const groups = useMemo<Group[]>(() => {
    if (groupBy === 'column') {
      const fallback = (t: Task) =>
        columns.find((c) => c.category === t.status)?.id ?? columns[0]?.id
      return columns.map((c) => ({
        key: c.id,
        label: c.name,
        color: c.color,
        tasks: tasks
          .filter((t) => (t.columnId && columns.some((x) => x.id === t.columnId) ? t.columnId : fallback(t)) === c.id)
          .sort(byBoardOrder),
        create: { columnId: c.id },
      }))
    }
    const now = new Date()
    return DUE_GROUPS.map((g) => ({
      key: g.key,
      label: g.label,
      color: g.color,
      tasks: tasks
        .filter((t) => taskGroup(t, now) === g.key)
        .sort((a, b) =>
          g.key === 'done'
            ? toDate(b.completedAt ?? b.updatedAt).getTime() - toDate(a.completedAt ?? a.updatedAt).getTime()
            : dueTime(a) - dueTime(b) || b.priority - a.priority
        ),
      create:
        g.key === 'today' ? { dueAt: now } : g.key === 'done' ? { status: 'done' as const } : g.key === 'someday' ? {} : undefined,
    }))
  }, [tasks, columns, groupBy])

  function toggle(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="mx-auto w-full max-w-5xl pb-10">
      {/* Cabeçalho das colunas (desktop) */}
      <div className="sticky top-0 z-20 mb-1 hidden grid-cols-[minmax(0,1fr)_7rem_7rem_5rem_4.5rem] gap-3 border-b border-border bg-background/95 px-4 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase backdrop-blur md:grid">
        <span className="pl-8">Tarefa</span>
        <span>Prazo</span>
        <span>Prioridade</span>
        <span>Checklist</span>
        <span>Foco</span>
      </div>

      {groups.map((group) => {
        if (groupBy === 'due' && group.tasks.length === 0) return null
        const open = !collapsed.has(group.key)
        return (
          <section key={group.key} aria-label={group.label} className="mt-5 first:mt-3">
            <header className="flex items-center gap-2 px-2 pb-2">
              <button
                type="button"
                onClick={() => toggle(group.key)}
                aria-expanded={open}
                aria-label={open ? `Recolher ${group.label}` : `Expandir ${group.label}`}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronDown size={15} className={cn('transition-transform duration-200', !open && '-rotate-90')} />
              </button>
              <ColumnPill name={group.label} color={group.color} />
              <span className="text-xs text-muted-foreground tabular-nums">{group.tasks.length}</span>
            </header>

            {open && (
              <ul ref={staggerRef} data-entering="" className="stagger overflow-hidden rounded-xl border border-border bg-card/40">
                {group.tasks.map((task) => (
                  <ListRow
                    key={task.id}
                    task={task}
                    noteTitle={task.noteId ? (noteTitles.get(task.noteId) ?? '') : null}
                    onOpen={onOpen}
                    onToggleDone={onToggleDone}
                  />
                ))}
                {group.create && (
                  <li>
                    <InlineAdd onAdd={(title) => onCreate({ title, ...group.create })} />
                  </li>
                )}
              </ul>
            )}
          </section>
        )
      })}

      {tasks.length === 0 && groupBy === 'due' && (
        <p className="mt-12 text-center text-sm text-muted-foreground">
          Nenhuma tarefa por aqui. Escreva acima e tecle Enter.
        </p>
      )}
    </div>
  )
}

function ListRow({
  task,
  noteTitle,
  onOpen,
  onToggleDone,
}: {
  task: Task
  noteTitle: string | null
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: { x: number; y: number }) => void
}) {
  const done = task.status === 'done'
  const overdue = isOverdue(task)
  const prio = priorityMeta(task.priority)

  return (
    <li className="border-b border-border/70 last:border-b-0">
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
        className="group grid min-h-12 cursor-pointer grid-cols-[minmax(0,1fr)] items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 md:grid-cols-[minmax(0,1fr)_7rem_7rem_5rem_4.5rem]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <TaskCheckbox task={task} onToggle={(origin) => onToggleDone(task, origin)} />
          <div className="flex min-w-0 flex-col">
            <span className={cn('truncate text-sm transition-colors duration-200', done ? 'text-muted-foreground' : 'text-foreground')}>
              <TaskTitle title={task.title} done={done} />
            </span>
            {/* No celular, os detalhes vão embaixo do título. */}
            <span className="mt-0.5 flex flex-wrap items-center gap-2 md:hidden">
              {task.dueAt && !done && (
                <span className={cn('text-[11px]', overdue ? 'text-destructive' : 'text-muted-foreground')}>
                  {formatDue(task.dueAt)}
                </span>
              )}
              <PriorityFlag priority={task.priority} withLabel />
              <ChecklistProgress checklist={task.checklist} />
            </span>
            <span className="mt-0.5 empty:hidden">
              <ReminderChip task={task} />
              <RepeatBadge task={task} />
            </span>
            {noteTitle !== null && (
              <span className="mt-0.5 hidden items-center gap-1 truncate text-[11px] text-muted-foreground md:flex">
                <FileText size={11} className="shrink-0" />
                <span className="truncate">{noteTitle || 'Sem título'}</span>
              </span>
            )}
          </div>
        </div>
        <span className={cn('hidden text-xs md:block', overdue ? 'font-medium text-destructive' : 'text-muted-foreground')}>
          {task.dueAt ? formatDue(task.dueAt) : '—'}
        </span>
        <span className={cn('hidden text-xs md:block', task.priority ? prio.text : 'text-muted-foreground')}>
          {task.priority ? <PriorityFlag priority={task.priority} withLabel /> : '—'}
        </span>
        <span className="hidden md:block">
          {task.checklist.length ? <ChecklistProgress checklist={task.checklist} /> : <span className="text-xs text-muted-foreground">—</span>}
        </span>
        <span className="hidden md:block">
          {task.focusMinutes ? <FocusTime minutes={task.focusMinutes} /> : <span className="text-xs text-muted-foreground">—</span>}
        </span>
      </div>
      </TaskContextMenu>
    </li>
  )
}

/** Linha "+ Adicionar tarefa" que vira campo ao clicar. */
export function InlineAdd({ onAdd, label = 'Adicionar tarefa' }: { onAdd: (title: string) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
      >
        <Plus size={15} />
        {label}
      </button>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onAdd(value.trim())
        setValue('')
      }}
      className="flex items-center gap-2 px-4 py-2"
    >
      <Plus size={15} className="shrink-0 text-muted-foreground" />
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (value.trim()) onAdd(value.trim())
          setValue('')
          setOpen(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setValue('')
            setOpen(false)
          }
        }}
        placeholder="Título da tarefa e Enter"
        aria-label="Título da nova tarefa"
        maxLength={500}
        className="min-w-0 flex-1 bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
      />
    </form>
  )
}
