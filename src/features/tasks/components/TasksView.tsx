'use client'

import { useCallback, useMemo, useState } from 'react'
import { ChartGantt, Eye, EyeOff, ListTodo, Search, SquareKanban, Zap } from 'lucide-react'

import type { Note } from '@/features/notes/types'
import { staggerRef } from '@/lib/stagger'
import { useUiStore } from '@/stores/ui-store'
import { normalize } from '@/features/search/search'
import { cn } from '@/lib/utils'
import type { TaskView } from '@/stores/ui-store'
import type { Automation, AutomationAction, AutomationTrigger } from '../automations'
import { addDays, dayDiff, startOfWeek, toDate } from '../dates'
import { useFocusSessions, type NewTaskInput } from '../hooks/useTasks'
import { completionStreak, isOverdue } from '../model'
import type { ColumnPatch, TaskPatch, UpdateTaskVars } from '../query'
import type { Task, TaskColumn, TaskStatus } from '../types'
import AutomationsPanel from './AutomationsPanel'
import BoardView from './BoardView'
import ListView, { type ListGroupBy } from './ListView'
import QuickAdd from './QuickAdd'
import TaskDetail from './TaskDetail'
import TimelineView from './TimelineView'

type Origin = { x: number; y: number }

export interface TasksViewProps {
  tasks: Task[]
  columns: TaskColumn[]
  automations: Automation[]
  notes: Note[]
  isPro: boolean
  view: TaskView
  onChangeView: (view: TaskView) => void
  onCreate: (input: NewTaskInput) => void
  onUpdate: (vars: UpdateTaskVars, origin?: Origin) => void
  onDelete: (id: string) => void
  onCreateColumn: (name: string, category: TaskStatus) => void
  onUpdateColumn: (id: string, patch: ColumnPatch) => void
  onDeleteColumn: (id: string, moveTo: string) => void
  onCreateAutomation: (rule: { trigger: AutomationTrigger; action: AutomationAction }) => void
  onToggleAutomation: (id: string, enabled: boolean) => void
  onDeleteAutomation: (id: string) => void
  onOpenNote: (noteId: string) => void
}

const VIEWS: { value: TaskView; label: string; icon: typeof ListTodo }[] = [
  { value: 'list', label: 'Lista', icon: ListTodo },
  { value: 'board', label: 'Quadro', icon: SquareKanban },
  { value: 'timeline', label: 'Cronograma', icon: ChartGantt },
]

/** Tela de tarefas: Lista (ClickUp), Quadro (Planner) e Cronograma (Gantt). */
export default function TasksView(props: TasksViewProps) {
  const { tasks, columns, automations, notes, isPro, view, onChangeView, onCreate, onUpdate, onDelete } = props
  const openTaskId = useUiStore((s) => s.openTaskId)
  const setOpenTaskId = useUiStore((s) => s.setOpenTaskId)
  const [automationsOpen, setAutomationsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [hideDone, setHideDone] = useState(false)
  const [groupBy, setGroupBy] = useState<ListGroupBy>('column')
  const sessions = useFocusSessions()

  const noteTitles = useMemo(() => new Map(notes.map((n) => [n.id, n.title])), [notes])

  const visible = useMemo(() => {
    const q = normalize(query.trim())
    return tasks.filter((t) => {
      // O quadro mostra as concluídas na coluna delas: lá o filtro não se aplica.
      if (hideDone && view !== 'board' && t.status === 'done') return false
      if (!q) return true
      return normalize(`${t.title} ${t.description} ${t.checklist.map((i) => i.text).join(' ')}`).includes(q)
    })
  }, [tasks, query, hideDone, view])

  const stats = useMemo(() => {
    const now = new Date()
    const weekStart = startOfWeek(now)
    const lastWeekStart = addDays(weekStart, -7)
    let open = 0
    let overdue = 0
    let todayTotal = 0
    let todayOpen = 0
    let doneThisWeek = 0
    let doneLastWeek = 0
    for (const t of tasks) {
      if (t.status !== 'done') open++
      if (isOverdue(t, now)) overdue++
      if (t.dueAt && dayDiff(now, t.dueAt) === 0) {
        todayTotal++
        if (t.status !== 'done') todayOpen++
      }
      if (t.completedAt) {
        const at = toDate(t.completedAt)
        if (dayDiff(weekStart, at) >= 0) doneThisWeek++
        else if (dayDiff(lastWeekStart, at) >= 0) doneLastWeek++
      }
    }
    let focusToday = 0
    let focusWeek = 0
    for (const s of sessions ?? []) {
      const at = toDate(s.endedAt)
      if (dayDiff(now, at) === 0) focusToday += s.minutes
      if (dayDiff(weekStart, at) >= 0) focusWeek += s.minutes
    }
    return {
      open,
      overdue,
      todayTotal,
      todayOpen,
      doneThisWeek,
      doneLastWeek,
      streak: completionStreak(tasks, now),
      focusToday,
      focusWeek,
    }
  }, [tasks, sessions])

  const openTask = openTaskId ? (tasks.find((t) => t.id === openTaskId) ?? null) : null

  const toggleDone = useCallback(
    (task: Task, origin?: Origin) =>
      onUpdate({ id: task.id, status: task.status === 'done' ? 'todo' : 'done' }, origin),
    [onUpdate]
  )
  const updateById = useCallback(
    (id: string, patch: TaskPatch, origin?: Origin) => onUpdate({ id, ...patch }, origin),
    [onUpdate]
  )

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border px-4 pt-6 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="font-serif text-3xl leading-tight font-normal tracking-tight text-foreground">
              Suas <em className="text-primary">tarefas</em>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground first-letter:uppercase">
              {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutomationsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-amber-500/50 hover:bg-amber-500/10"
            >
              <Zap size={14} className="text-amber-500" />
              Automações
              {automations.filter((a) => a.enabled).length > 0 && (
                <span className="rounded-full bg-amber-500/15 px-1.5 text-[10px] text-amber-600 tabular-nums dark:text-amber-400">
                  {automations.filter((a) => a.enabled).length}
                </span>
              )}
            </button>
          </div>
        </div>

        <StatsStrip stats={stats} />

        <QuickAdd onCreate={onCreate} className="mt-5" />

        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <nav aria-label="Visualizações" className="-mb-px flex gap-1 overflow-x-auto">
            {VIEWS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => onChangeView(value)}
                aria-current={view === value ? 'page' : undefined}
                className={cn(
                  // Sublinhado que "cresce" a partir do centro na aba escolhida.
                  'relative inline-flex shrink-0 items-center gap-1.5 px-3 pb-3 text-sm transition-colors',
                  'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-center after:rounded-full after:bg-primary after:transition-transform after:duration-300 after:ease-out-soft',
                  view === value
                    ? 'font-medium text-foreground after:scale-x-100'
                    : 'text-muted-foreground after:scale-x-0 hover:text-foreground'
                )}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 pb-2.5">
            {view === 'list' && (
              <div role="radiogroup" aria-label="Agrupar por" className="hidden rounded-lg bg-muted p-0.5 text-xs sm:flex">
                {(
                  [
                    ['column', 'Por coluna'],
                    ['due', 'Por prazo'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={groupBy === value}
                    onClick={() => setGroupBy(value)}
                    className={cn(
                      'rounded-md px-2.5 py-1 transition-[color,background-color,box-shadow] duration-200',
                      groupBy === value ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 focus-within:border-ring">
              <Search size={13} className="text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar"
                aria-label="Filtrar tarefas"
                className="w-20 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground sm:w-32"
              />
            </label>
            {view !== 'board' && (
              <button
                type="button"
                onClick={() => setHideDone((v) => !v)}
                aria-pressed={hideDone}
                title={hideDone ? 'Mostrar concluídas' : 'Ocultar concluídas'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                {hideDone ? <EyeOff size={13} /> : <Eye size={13} />}
                <span className="hidden sm:inline">Concluídas</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div
        className={cn(
          'min-h-0 flex-1',
          view === 'list' ? 'overflow-y-auto px-3 md:px-8' : 'overflow-hidden pt-5',
          view === 'timeline' && 'px-4 pb-4 md:px-8'
        )}
      >
        {view === 'list' && (
          <ListView
            tasks={visible}
            columns={columns}
            groupBy={groupBy}
            noteTitles={noteTitles}
            onOpen={setOpenTaskId}
            onToggleDone={toggleDone}
            onCreate={onCreate}
          />
        )}
        {view === 'board' && (
          <BoardView
            tasks={visible}
            columns={columns}
            noteTitles={noteTitles}
            onOpen={setOpenTaskId}
            onUpdate={onUpdate}
            onCreate={onCreate}
            onCreateColumn={props.onCreateColumn}
            onUpdateColumn={props.onUpdateColumn}
            onDeleteColumn={props.onDeleteColumn}
          />
        )}
        {view === 'timeline' && <TimelineView tasks={visible} onOpen={setOpenTaskId} onUpdate={onUpdate} />}
      </div>

      <TaskDetail
        task={openTask}
        columns={columns}
        notes={notes}
        onClose={() => setOpenTaskId(null)}
        onUpdate={updateById}
        onDelete={onDelete}
        onOpenNote={(noteId) => {
          setOpenTaskId(null)
          props.onOpenNote(noteId)
        }}
      />

      <AutomationsPanel
        open={automationsOpen}
        onOpenChange={setAutomationsOpen}
        automations={automations}
        columns={columns}
        isPro={isPro}
        onCreate={props.onCreateAutomation}
        onToggle={props.onToggleAutomation}
        onDelete={props.onDeleteAutomation}
      />
    </div>
  )
}

type Stats = {
  open: number
  overdue: number
  todayTotal: number
  todayOpen: number
  doneThisWeek: number
  doneLastWeek: number
  streak: number
  focusToday: number
  focusWeek: number
}

function minutesLabel(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h}h ${m}min` : `${h}h`
}

/** Resumo no topo: o que falta hoje, ritmo da semana, sequência e foco. */
function StatsStrip({ stats }: { stats: Stats }) {
  const diff = stats.doneThisWeek - stats.doneLastWeek
  const cards = [
    {
      label: 'Para hoje',
      value: String(stats.todayOpen),
      suffix: stats.todayTotal ? ` / ${stats.todayTotal}` : '',
      hint: stats.overdue
        ? `${stats.overdue} ${stats.overdue === 1 ? 'atrasada' : 'atrasadas'}`
        : stats.todayTotal && !stats.todayOpen
          ? 'tudo feito por hoje 🎉'
          : `${stats.open} em aberto no total`,
      tone: stats.overdue ? 'text-destructive' : undefined,
    },
    {
      label: 'Concluídas na semana',
      value: String(stats.doneThisWeek),
      hint: stats.doneLastWeek === 0 ? 'semana passada: 0' : `${diff >= 0 ? '+' : ''}${diff} vs semana passada`,
      tone: diff > 0 ? 'text-emerald-500' : undefined,
    },
    {
      label: 'Sequência',
      value: `${stats.streak}`,
      suffix: stats.streak === 1 ? ' dia' : ' dias',
      hint: stats.streak ? '🔥 concluindo algo todo dia' : 'conclua uma tarefa para começar',
      tone: stats.streak >= 3 ? 'text-orange-500' : undefined,
    },
    {
      label: 'Tempo focado hoje',
      value: minutesLabel(stats.focusToday),
      hint: `${minutesLabel(stats.focusWeek)} na semana`,
    },
  ]

  return (
    // Celular: faixa que rola para o lado; desktop: quatro colunas.
    // scroll-px-4: o encaixe (snap) respeita a margem, senão o 1º cartão cola na borda.
    <div ref={staggerRef} data-entering="" className="stagger -mx-4 mt-5 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:scroll-px-0 md:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible">
      {cards.map((c) => (
        <div
          key={c.label}
          className="min-w-[10rem] shrink-0 snap-start rounded-xl border border-border bg-card/60 px-4 py-3 lg:min-w-0"
        >
          <div className="text-[11px] font-medium text-muted-foreground">{c.label}</div>
          <div className="mt-0.5 text-xl font-semibold text-foreground tabular-nums">
            {c.value}
            {c.suffix && <small className="text-sm font-normal text-muted-foreground">{c.suffix}</small>}
          </div>
          <div className={cn('mt-0.5 truncate text-[11px] text-muted-foreground', c.tone)}>{c.hint}</div>
        </div>
      ))}
    </div>
  )
}
