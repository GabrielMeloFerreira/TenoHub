'use client'

import { useLayoutEffect, useRef } from 'react'
import { BellRing, Check, Flag } from 'lucide-react'

import { formatReminderTime, isReminderPending } from '@/features/reminders/model'
import { useHydrated } from '@/lib/use-hydrated'
import { cn } from '@/lib/utils'
import { formatDue } from '../dates'
import { isOverdue, priorityMeta, STATUS_META } from '../model'
import type { Task, TaskStatus } from '../types'

/** Bandeira de prioridade (nada quando não tem). */
export function PriorityFlag({ priority, withLabel = false }: { priority: number; withLabel?: boolean }) {
  if (priority <= 0) return null
  const meta = priorityMeta(priority)
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', meta.text)} title={`Prioridade ${meta.label.toLowerCase()}`}>
      <Flag size={12} className="fill-current" />
      {withLabel && meta.label}
    </span>
  )
}

export function StatusDot({ status, className }: { status: TaskStatus; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', STATUS_META[status].dot, className)} />
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  if (status === 'todo') return null
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium',
        status === 'doing' ? 'bg-sky-500/15 text-sky-500' : 'bg-emerald-500/15 text-emerald-500'
      )}
    >
      <StatusDot status={status} className="size-1.5" />
      {STATUS_META[status].label}
    </span>
  )
}

/** Prazo: vermelho se atrasado, destacado se for hoje. */
export function DueChip({ task, className }: { task: Pick<Task, 'dueAt' | 'status' | 'startAt'>; className?: string }) {
  if (!task.dueAt) return null
  const overdue = isOverdue(task)
  const label = formatDue(task.dueAt)
  return (
    <span
      className={cn(
        'inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium',
        overdue
          ? 'bg-destructive/15 text-destructive'
          : label === 'Hoje'
            ? 'bg-primary/15 text-primary'
            : 'bg-muted text-muted-foreground',
        className
      )}
    >
      {task.startAt && formatDue(task.startAt) !== label ? `${formatDue(task.startAt)} → ` : ''}
      {label}
    </span>
  )
}

/*
 * Tarefas concluídas por um clique agora há pouco. Ao concluir, a linha muitas vezes
 * muda de grupo (ex.: vai para "Concluída") e o checkbox é recriado; guardar o id aqui
 * deixa o checkbox novo saber que deve comemorar.
 */
const justCompleted = new Set<string>()

export function TaskCheckbox({
  task,
  onToggle,
  size = 'md',
}: {
  task: Pick<Task, 'id' | 'status' | 'title'>
  /** Recebe o ponto da tela onde está o botão (origem do confete). */
  onToggle: (origin: { x: number; y: number }) => void
  size?: 'sm' | 'md'
}) {
  const done = task.status === 'done'
  const ref = useRef<HTMLButtonElement | null>(null)

  // "Pop" do círculo ao concluir. Imperativo (Web Animations): não depende de estado do
  // React e funciona mesmo se este checkbox acabou de ser montado em outro grupo.
  useLayoutEffect(() => {
    const el = ref.current
    if (!done || !el || !justCompleted.delete(task.id)) return
    if (typeof el.animate !== 'function') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate(
      [{ transform: 'scale(0.6)' }, { transform: 'scale(1.2)', offset: 0.6 }, { transform: 'scale(1)' }],
      { duration: 380, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }
    )
    el.animate(
      [{ boxShadow: '0 0 0 0 rgb(16 185 129 / 0.45)' }, { boxShadow: '0 0 0 8px rgb(16 185 129 / 0)' }],
      { duration: 520, easing: 'ease-out' }
    )
  }, [done, task.id])

  return (
    <button
      ref={ref}
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Reabrir "${task.title}"` : `Concluir "${task.title}"`}
      onClick={(e) => {
        e.stopPropagation()
        if (!done) justCompleted.add(task.id)
        const r = e.currentTarget.getBoundingClientRect()
        onToggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color] duration-200',
        size === 'sm' ? 'size-4' : 'size-[18px]',
        done
          ? 'border-emerald-500 bg-emerald-500 text-white'
          : 'border-muted-foreground/50 hover:border-emerald-500 hover:bg-emerald-500/10'
      )}
    >
      {done && (
        <Check
          size={size === 'sm' ? 10 : 12}
          strokeWidth={3}
          className="[&_path]:animate-[draw-check_260ms_ease-out_80ms_backwards] [&_path]:[stroke-dasharray:24] [&_path]:[stroke-dashoffset:0]"
        />
      )}
    </button>
  )
}

/** Cores das colunas do quadro (mesma paleta das pastas). */
const COLUMN_COLORS: Record<string, { dot: string; soft: string; text: string }> = {
  gray: { dot: 'bg-zinc-400', soft: 'bg-zinc-500/12', text: 'text-zinc-600 dark:text-zinc-300' },
  red: { dot: 'bg-red-500', soft: 'bg-red-500/12', text: 'text-red-600 dark:text-red-400' },
  orange: { dot: 'bg-orange-500', soft: 'bg-orange-500/12', text: 'text-orange-600 dark:text-orange-400' },
  amber: { dot: 'bg-amber-500', soft: 'bg-amber-500/14', text: 'text-amber-700 dark:text-amber-400' },
  green: { dot: 'bg-emerald-500', soft: 'bg-emerald-500/12', text: 'text-emerald-700 dark:text-emerald-400' },
  blue: { dot: 'bg-sky-500', soft: 'bg-sky-500/12', text: 'text-sky-700 dark:text-sky-400' },
  violet: { dot: 'bg-violet-500', soft: 'bg-violet-500/12', text: 'text-violet-700 dark:text-violet-400' },
  pink: { dot: 'bg-pink-500', soft: 'bg-pink-500/12', text: 'text-pink-700 dark:text-pink-400' },
}

export function columnColor(color: string) {
  return COLUMN_COLORS[color] ?? COLUMN_COLORS.gray
}

/** Pílula com o nome da coluna (status), como no ClickUp. */
export function ColumnPill({ name, color, className }: { name: string; color: string; className?: string }) {
  const c = columnColor(color)
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
        c.soft,
        c.text,
        className
      )}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', c.dot)} />
      <span className="truncate">{name}</span>
    </span>
  )
}

/**
 * Título de tarefa com tachado animado: ao concluir, a linha "risca" o texto.
 * Fica inline para o traço acompanhar só o texto (e cada linha, se quebrar).
 */
export function TaskTitle({ title, done }: { title: string; done: boolean }) {
  return (
    <span className="strike" data-done={done}>
      {title}
    </span>
  )
}

/** Sino com o horário do lembrete pendente (nada se não houver). */
export function ReminderChip({ task }: { task: Pick<Task, 'remindAt' | 'remindedAt' | 'status'> }) {
  // A hora depende do fuso do aparelho: só depois de hidratar (ver useHydrated).
  const hydrated = useHydrated()
  if (task.status === 'done' || !isReminderPending(task)) return null
  const label = hydrated ? formatReminderTime(new Date(task.remindAt!)) : ''
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-primary" title={label ? `Lembrete: ${label}` : 'Lembrete'}>
      <BellRing size={11} />
      {label}
    </span>
  )
}

/** Progresso do checklist ("2/5" + barra), como nos cartões do Planner. */
export function ChecklistProgress({
  checklist,
  bar = false,
}: {
  checklist: { done: boolean }[]
  bar?: boolean
}) {
  if (checklist.length === 0) return null
  const done = checklist.filter((i) => i.done).length
  const complete = done === checklist.length
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[11px]', complete ? 'text-emerald-500' : 'text-muted-foreground')}>
      <ListChecksIcon />
      <span className="tabular-nums">
        {done}/{checklist.length}
      </span>
      {bar && (
        <span className="h-1 w-12 overflow-hidden rounded-full bg-muted">
          <span
            className={cn(
              'block h-full rounded-full transition-[width,background-color] duration-500 ease-out-soft',
              complete ? 'bg-emerald-500' : 'bg-primary'
            )}
            style={{ width: `${(done / checklist.length) * 100}%` }}
          />
        </span>
      )}
    </span>
  )
}

function ListChecksIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 7 2 2 4-4" />
      <path d="m3 17 2 2 4-4" />
      <path d="M13 6h8" />
      <path d="M13 12h8" />
      <path d="M13 18h8" />
    </svg>
  )
}

/** Tempo focado na tarefa (Pomodoro). */
export function FocusTime({ minutes }: { minutes: number }) {
  if (minutes <= 0) return null
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums" title="Tempo focado">
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2 2" />
        <path d="M9 2h6" />
      </svg>
      {h > 0 ? `${h}h${m ? ` ${m}min` : ''}` : `${m}min`}
    </span>
  )
}
