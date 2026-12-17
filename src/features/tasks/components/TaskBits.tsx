'use client'

import { useLayoutEffect } from 'react'
import { motion, useAnimate, useReducedMotion } from 'motion/react'
import { BellRing, Flag, Repeat } from 'lucide-react'

import { CHECK_PATH } from '@/components/ui/checkbox'

import { formatReminderTime, isReminderPending } from '@/features/reminders/model'
import { useHydrated } from '@/lib/use-hydrated'
import { cn } from '@/lib/utils'
import { formatDue, toDate } from '../dates'
import { isOverdue, priorityMeta, STATUS_META } from '../model'
import { describeRecurrence } from '../recurrence'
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

const FILL_SPRING = { type: 'spring', stiffness: 520, damping: 24 } as const
/** Faíscas da comemoração: ângulo (graus) e cor. */
const SPARKS = [
  { angle: -90, color: 'bg-emerald-400' },
  { angle: -45, color: 'bg-amber-400' },
  { angle: 0, color: 'bg-sky-400' },
  { angle: 45, color: 'bg-pink-400' },
  { angle: 90, color: 'bg-emerald-400' },
  { angle: 135, color: 'bg-violet-400' },
  { angle: 180, color: 'bg-amber-400' },
  { angle: 225, color: 'bg-sky-400' },
]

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
  const [scope, animate] = useAnimate<HTMLButtonElement>()
  const reduceMotion = useReducedMotion()

  // Comemoração ao concluir: o círculo dá um "pop", um anel se expande e faíscas
  // coloridas saem em volta. Imperativo: funciona também quando este checkbox acabou de
  // ser montado em outro grupo (a tarefa mudou para "Concluída").
  useLayoutEffect(() => {
    const root = scope.current
    if (!done || !root || !justCompleted.delete(task.id) || reduceMotion) return
    const bounce = [0.34, 1.56, 0.64, 1] as const
    void animate(root, { scale: [0.6, 1.25, 1] }, { duration: 0.45, ease: bounce })
    void animate('[data-fill]', { scale: [0, 1], opacity: [1, 1] }, { duration: 0.3, ease: 'easeOut' })
    void animate('[data-check]', { pathLength: [0, 1], opacity: [1, 1] }, { duration: 0.3, delay: 0.1, ease: 'easeOut' })
    void animate('[data-ring]', { scale: [0.8, 2.4], opacity: [0.55, 0] }, { duration: 0.6, ease: 'easeOut' })
    const sparks = root.querySelectorAll<HTMLElement>('[data-spark]')
    sparks.forEach((el, i) => {
      const rad = (SPARKS[i].angle * Math.PI) / 180
      const dist = 15 + (i % 2) * 5
      void animate(
        el,
        { x: [0, Math.cos(rad) * dist], y: [0, Math.sin(rad) * dist], scale: [1.2, 0], opacity: [1, 0] },
        { duration: 0.55, delay: 0.05, ease: [0.2, 0.8, 0.4, 1] }
      )
    })
  }, [done, task.id, animate, scope, reduceMotion])

  return (
    <motion.button
      ref={scope}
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
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.82 }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] transition-[border-color,background-color] duration-200',
        size === 'sm' ? 'size-4' : 'size-[18px]',
        done ? 'border-transparent' : 'border-muted-foreground/50 hover:border-emerald-500 hover:bg-emerald-500/10'
      )}
    >
      {/* Anel e faíscas (só aparecem na comemoração). */}
      <span data-ring aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400 opacity-0" />
      {SPARKS.map((spark, i) => (
        <span
          key={i}
          data-spark
          aria-hidden="true"
          className={cn('pointer-events-none absolute top-1/2 left-1/2 -mt-[2px] -ml-[2px] size-1 rounded-full opacity-0', spark.color)}
        />
      ))}
      <motion.span
        data-fill
        aria-hidden="true"
        className="absolute -inset-[1.5px] rounded-full bg-emerald-500"
        initial={false}
        animate={{ scale: done ? 1 : 0, opacity: done ? 1 : 0 }}
        transition={FILL_SPRING}
      />
      <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('relative text-white', size === 'sm' ? 'size-2.5' : 'size-3')}>
        <motion.path
          data-check
          d={CHECK_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
          transition={{ duration: done ? 0.28 : 0.12, delay: done ? 0.08 : 0, ease: 'easeOut' }}
        />
      </svg>
    </motion.button>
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

/** Ícone ↻ de tarefa que repete, com a regra no texto de ajuda. */
export function RepeatBadge({ task }: { task: Pick<Task, 'recurrence' | 'dueAt' | 'createdAt'> }) {
  if (!task.recurrence) return null
  const label = describeRecurrence(task.recurrence, toDate(task.dueAt ?? task.createdAt))
  return (
    <span className="inline-flex items-center text-muted-foreground" title={label} aria-label={`Repete: ${label}`}>
      <Repeat size={11} />
    </span>
  )
}
