'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { draggable, dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, CalendarClock, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react'

import type { Note } from '@/features/notes/types'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { agendaGroups, dayLabel, rescheduleTo, unscheduledTasks, weekDays } from '../calendar-model'
import { MONTHS_LONG, WEEKDAYS_SHORT, addDays, atNoon, formatDue, isSameDay, monthGrid, toDate, toDateInputValue } from '../dates'
import type { NewTaskInput } from '../hooks/useTasks'
import { isOverdue } from '../model'
import type { UpdateTaskVars } from '../query'
import type { Task, TaskColumn } from '../types'
import TaskComposer from './TaskComposer'
import TaskContextMenu from './TaskContextMenu'
import TaskListItem, { type CalendarDragData } from './TaskListItem'

type Mode = 'month' | 'week'
type Origin = { x: number; y: number }
/** Lembrete de nota mostrado no calendário (abre a nota). */
type NoteReminder = { id: string; title: string; at: Date }

interface CalendarViewProps {
  tasks: Task[]
  columns: TaskColumn[]
  notes: Note[]
  onCreate: (input: NewTaskInput) => void
  onUpdate: (vars: UpdateTaskVars, origin?: Origin) => void
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: Origin) => void
  onOpenNote: (noteId: string) => void
}

const MAX_PER_CELL = 3
const MODE_KEY = 'tenohub-calendar-mode'
const isCalendarDrag = (data: Record<string | symbol, unknown>): data is CalendarDragData =>
  data.type === 'calendar-task' && typeof data.taskId === 'string'

/**
 * Calendário das tarefas (pelo prazo) e dos lembretes das notas. Mês ou semana; arraste
 * uma tarefa para outro dia (ou da lista "Sem data") para remarcar. Sem dia selecionado,
 * o painel ao lado mostra os próximos dias.
 */
export default function CalendarView({
  tasks,
  columns,
  notes,
  onCreate,
  onUpdate,
  onOpen,
  onToggleDone,
  onOpenNote,
}: CalendarViewProps) {
  const [today] = useState(() => atNoon(new Date()))
  const [mode, setModeState] = useState<Mode>('month')
  const [anchor, setAnchor] = useState(today)
  const [selected, setSelected] = useState<Date | null>(null)
  // Direção da última troca de período: os dias entram deslizando desse lado.
  const [direction, setDirection] = useState(0)
  const composerRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const stored = window.localStorage.getItem(MODE_KEY)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência salva no aparelho (só existe no navegador)
    if (stored === 'week' || stored === 'month') setModeState(stored)
  }, [])

  const setMode = useCallback((next: Mode) => {
    setModeState(next)
    setDirection(0)
    window.localStorage.setItem(MODE_KEY, next)
  }, [])

  const days = useMemo(
    () => (mode === 'month' ? monthGrid(anchor.getFullYear(), anchor.getMonth()) : weekDays(anchor)),
    [mode, anchor]
  )

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasks) {
      if (!task.dueAt) continue
      const key = toDateInputValue(task.dueAt)
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          Number(a.status === 'done') - Number(b.status === 'done') ||
          b.priority - a.priority ||
          toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime()
      )
    }
    return map
  }, [tasks])

  const remindersByDay = useMemo(() => {
    const map = new Map<string, NoteReminder[]>()
    for (const note of notes) {
      if (!note.remindAt || note.deletedAt) continue
      const at = toDate(note.remindAt)
      const key = toDateInputValue(at)
      const list = map.get(key) ?? []
      list.push({ id: note.id, title: note.title || 'Sem título', at })
      map.set(key, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.at.getTime() - b.at.getTime())
    return map
  }, [notes])

  const shift = useCallback(
    (delta: number) => {
      setDirection(delta)
      setAnchor((a) => (mode === 'month' ? new Date(a.getFullYear(), a.getMonth() + delta, 1, 12) : addDays(a, 7 * delta)))
    },
    [mode]
  )

  const goToday = useCallback(() => {
    setDirection(Math.sign(today.getTime() - anchor.getTime()))
    setAnchor(today)
    setSelected(today)
  }, [today, anchor])

  /** Clicar no dia seleciona; clicar de novo (ou Esc) volta para "Próximos". */
  const toggleDay = useCallback((day: Date) => {
    setSelected((current) => (current && isSameDay(current, day) ? null : day))
  }, [])

  const reschedule = useCallback(
    (taskId: string, day: Date) => {
      const task = tasks.find((t) => t.id === taskId)
      if (!task) return
      const patch = rescheduleTo(task, day)
      if (!patch) return
      const before = { dueAt: task.dueAt, startAt: task.startAt }
      onUpdate({ id: task.id, ...patch })
      toast(`Prazo: ${formatDue(patch.dueAt)}`, {
        description: task.title,
        action: { label: 'Desfazer', onClick: () => onUpdate({ id: task.id, ...before }) },
      })
    },
    [tasks, onUpdate]
  )

  // Atalhos: ← → período, T hoje, M mês, S semana, N nova tarefa, Esc tira a seleção.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
      if (document.querySelector('[role="dialog"][data-open], [role="alertdialog"]')) return
      const key = e.key.toLowerCase()
      if (e.key === 'ArrowLeft') shift(-1)
      else if (e.key === 'ArrowRight') shift(1)
      else if (key === 't') goToday()
      else if (key === 'm') setMode('month')
      else if (key === 's') setMode('week')
      else if (key === 'n') composerRef.current?.focus()
      else if (e.key === 'Escape') setSelected(null)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [shift, goToday, setMode])

  const periodLabel =
    mode === 'month' ? (
      <>
        {/* Só o mês com maiúscula ("Dezembro de 2026"), não cada palavra. */}
        <span className="capitalize">{MONTHS_LONG[anchor.getMonth()]}</span> de {anchor.getFullYear()}
      </>
    ) : (
      weekLabel(days[0], days[6])
    )

  return (
    // No celular a tela rola inteira (grade + painel); no desktop, lado a lado.
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex min-w-0 flex-col px-4 pt-6 pb-4 md:px-8 lg:min-h-0 lg:flex-1">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl leading-tight font-normal tracking-tight text-foreground">
              Seu <em className="text-primary">calendário</em>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {periodLabel} · prazos das tarefas e lembretes das notas
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div role="radiogroup" aria-label="Visualização" className="flex rounded-lg bg-muted p-0.5 text-xs">
              {(['month', 'week'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  title={m === 'month' ? 'Mês (M)' : 'Semana (S)'}
                  onClick={() => setMode(m)}
                  className={cn(
                    'relative rounded-md px-2.5 py-1 font-medium transition-colors',
                    mode === m ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {mode === m && (
                    <motion.span
                      layoutId="calendar-mode"
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      className="absolute inset-0 rounded-md bg-background shadow-xs"
                    />
                  )}
                  <span className="relative">{m === 'month' ? 'Mês' : 'Semana'}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shift(-1)}
                aria-label={mode === 'month' ? 'Mês anterior' : 'Semana anterior'}
                title="Anterior (←)"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={goToday}
                title="Hoje (T)"
                className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => shift(1)}
                aria-label={mode === 'month' ? 'Próximo mês' : 'Próxima semana'}
                title="Próximo (→)"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </header>

        <div
          role="grid"
          aria-label="Calendário"
          className={cn(
            'grid grid-cols-7 overflow-hidden rounded-lg border border-border lg:min-h-0 lg:flex-1',
            mode === 'month' ? 'grid-rows-[auto_repeat(6,minmax(3.5rem,1fr))]' : 'grid-rows-[auto_minmax(16rem,1fr)]'
          )}
          style={{ '--slide-from': `${direction * 16}px` } as React.CSSProperties}
        >
          <div role="row" className="contents">
            {(mode === 'month' ? WEEKDAYS_SHORT.map((w) => ({ key: w, label: w, day: null as Date | null })) : days.map((d) => ({ key: toDateInputValue(d), label: WEEKDAYS_SHORT[d.getDay()], day: d }))).map(
              (h) => (
                <div
                  key={h.key}
                  role="columnheader"
                  className="border-b border-border bg-muted/40 py-1.5 text-center text-xs font-medium text-muted-foreground capitalize"
                >
                  {h.label}
                </div>
              )
            )}
          </div>

          {days.map((day, i) => {
            const key = toDateInputValue(day)
            return (
              <DayCell
                // A chave inclui o período: trocar de mês/semana recria as células (e a
                // animação de entrada roda).
                key={`${mode}-${toDateInputValue(mode === 'month' ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : days[0])}-${key}`}
                day={day}
                mode={mode}
                index={i}
                inPeriod={mode === 'week' || day.getMonth() === anchor.getMonth()}
                isToday={isSameDay(day, today)}
                isSelected={selected !== null && isSameDay(day, selected)}
                animate={direction !== 0}
                tasks={tasksByDay.get(key) ?? EMPTY_TASKS}
                reminders={remindersByDay.get(key) ?? EMPTY_REMINDERS}
                today={today}
                onSelect={toggleDay}
                onCompose={(d) => {
                  setSelected(d)
                  requestAnimationFrame(() => composerRef.current?.focus())
                }}
                onOpen={onOpen}
                onOpenNote={onOpenNote}
                onToggleDone={onToggleDone}
                onDropTask={reschedule}
              />
            )
          })}
        </div>
        <p className="mt-2 hidden text-[11px] text-muted-foreground/80 lg:block">
          Arraste uma tarefa para outro dia para mudar o prazo · duplo clique num dia cria uma tarefa nele · atalhos:
          ← → navegar, T hoje, M mês, S semana, N nova tarefa, Esc voltar para os próximos
        </p>
      </div>

      <aside
        aria-label={selected ? 'Tarefas do dia' : 'Próximos'}
        className="flex shrink-0 flex-col border-t border-border lg:w-[22rem] lg:border-t-0 lg:border-l"
      >
        <header className="shrink-0 px-5 pt-6 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">
                {selected ? (isSameDay(selected, today) ? 'Hoje' : capitalize(dayLabel(selected))) : 'Próximos'}
              </h3>
              <p className="text-xs text-muted-foreground">
                {selected ? dayCountLabel(tasksByDay.get(toDateInputValue(selected))?.length ?? 0) : 'Atrasadas, hoje e as próximas duas semanas'}
              </p>
            </div>
            {selected && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                title="Ver os próximos dias (Esc)"
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X size={13} />
                Próximos
              </button>
            )}
          </div>
          <TaskComposer
            ref={composerRef}
            columns={columns}
            // key: ao trocar de dia, o prazo do formulário volta a ser o do dia escolhido.
            key={selected ? toDateInputValue(selected) : 'agenda'}
            defaultDue={selected ?? today}
            onCreate={onCreate}
            className="mt-3"
          />
        </header>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected ? toDateInputValue(selected) : 'agenda'}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="px-3 pb-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
          >
            {selected ? (
              <DayPanel
                tasks={tasksByDay.get(toDateInputValue(selected)) ?? EMPTY_TASKS}
                reminders={remindersByDay.get(toDateInputValue(selected)) ?? EMPTY_REMINDERS}
                onOpen={onOpen}
                onOpenNote={onOpenNote}
                onToggleDone={onToggleDone}
              />
            ) : (
              <AgendaPanel
                tasks={tasks}
                notes={notes}
                today={today}
                onOpen={onOpen}
                onOpenNote={onOpenNote}
                onToggleDone={onToggleDone}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </aside>
    </div>
  )
}

const EMPTY_TASKS: Task[] = []
/** Faixa à esquerda da tarefa no dia, na cor da prioridade (classes completas para o Tailwind). */
const PRIORITY_BORDER = ['border-transparent', 'border-sky-500', 'border-amber-500', 'border-orange-500', 'border-red-500']
const EMPTY_REMINDERS: NoteReminder[] = []

const DayCell = memo(function DayCell({
  day,
  mode,
  index,
  inPeriod,
  isToday,
  isSelected,
  animate,
  tasks,
  reminders,
  today,
  onSelect,
  onCompose,
  onOpen,
  onOpenNote,
  onToggleDone,
  onDropTask,
}: {
  day: Date
  mode: Mode
  index: number
  inPeriod: boolean
  isToday: boolean
  isSelected: boolean
  animate: boolean
  tasks: Task[]
  reminders: NoteReminder[]
  today: Date
  onSelect: (day: Date) => void
  onCompose: (day: Date) => void
  onOpen: (id: string) => void
  onOpenNote: (id: string) => void
  onToggleDone: (task: Task, origin?: Origin) => void
  onDropTask: (taskId: string, day: Date) => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => isCalendarDrag(source.data),
      onDragEnter: () => setOver(true),
      onDragLeave: () => setOver(false),
      onDrop: ({ source }) => {
        setOver(false)
        if (isCalendarDrag(source.data)) onDropTask(source.data.taskId, day)
      },
    })
  }, [day, onDropTask])

  const week = mode === 'week'
  const limit = week ? Infinity : MAX_PER_CELL
  const items = tasks.length + reminders.length
  const shownTasks = tasks.slice(0, limit)
  const shownReminders = reminders.slice(0, Math.max(0, limit - shownTasks.length))
  const hidden = items - shownTasks.length - shownReminders.length
  const total = tasks.length

  return (
    <div
      ref={ref}
      role="gridcell"
      tabIndex={0}
      aria-selected={isSelected}
      aria-label={`${day.getDate()} de ${MONTHS_LONG[day.getMonth()]}${total ? `, ${total} ${total === 1 ? 'tarefa' : 'tarefas'}` : ''}`}
      onClick={() => onSelect(day)}
      onDoubleClick={() => onCompose(day)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(day)
        }
      }}
      className={cn(
        'flex min-h-0 cursor-pointer flex-col justify-start gap-0.5 overflow-hidden border-border p-1 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        week && 'gap-1 overflow-y-auto p-1.5',
        animate && 'animate-slide-x',
        index % 7 !== 6 && 'border-r',
        !week && index < 35 && 'border-b',
        !inPeriod && 'bg-muted/20 text-muted-foreground/60',
        isSelected && 'bg-primary/10 ring-1 ring-primary/50 ring-inset',
        over && 'bg-primary/15 ring-2 ring-primary ring-inset'
      )}
    >
      <span
        className={cn(
          'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
          isToday && 'bg-primary font-semibold text-primary-foreground',
          week && 'mb-0.5'
        )}
      >
        {day.getDate()}
      </span>
      {shownTasks.map((task) => (
        <TaskChip key={task.id} task={task} today={today} week={week} onOpen={onOpen} onToggleDone={onToggleDone} />
      ))}
      {shownReminders.map((r) => (
        <button
          key={r.id}
          type="button"
          title={`Lembrete da nota: ${r.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onOpenNote(r.id)
          }}
          className={cn(
            'hidden items-center gap-1 truncate rounded px-1 text-left text-[11px] leading-4 text-amber-700 hover:bg-amber-500/15 sm:flex dark:text-amber-300',
            week && 'py-0.5'
          )}
        >
          <Bell size={10} className="shrink-0" />
          <span className="truncate">
            {timeLabel(r.at)} {r.title}
          </span>
        </button>
      ))}
      {items > 0 && (
        // Celular: um ponto por item (até 3), sem texto.
        <span aria-hidden="true" className="flex gap-0.5 px-1 sm:hidden">
          {tasks.slice(0, 3).map((task) => (
            <span
              key={task.id}
              className={cn('size-1.5 rounded-full', task.status === 'done' ? 'bg-muted-foreground/50' : 'bg-primary')}
            />
          ))}
          {reminders.slice(0, Math.max(0, 3 - tasks.length)).map((r) => (
            <span key={r.id} className="size-1.5 rounded-full bg-amber-500" />
          ))}
        </span>
      )}
      {hidden > 0 && <span className="hidden px-1 text-[10px] text-muted-foreground sm:block">+{hidden}</span>}
    </div>
  )
})

/** Tarefa dentro do dia: arrastável; clique abre; na semana tem o check para concluir. */
const TaskChip = memo(function TaskChip({
  task,
  today,
  week,
  onOpen,
  onToggleDone,
}: {
  task: Task
  today: Date
  week: boolean
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: Origin) => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    return draggable({
      element: el,
      getInitialData: (): CalendarDragData => ({ type: 'calendar-task', taskId: task.id }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
  }, [task.id])

  const done = task.status === 'done'
  const overdue = isOverdue(task, today)

  return (
    <TaskContextMenu task={task}>
    <div
      ref={ref}
      role="button"
      tabIndex={-1}
      title={task.title}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(task.id)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cn(
        'hidden cursor-grab items-center gap-1 rounded border-l-2 px-1 text-[11px] leading-4 transition-[opacity,background-color] active:cursor-grabbing sm:flex',
        week && 'py-1 text-xs leading-snug',
        PRIORITY_BORDER[Math.min(Math.max(task.priority, 0), 4)],
        done
          ? 'text-muted-foreground'
          : overdue
            ? 'bg-destructive/10 text-destructive'
            : task.status === 'doing'
              ? 'bg-sky-500/15 text-foreground'
              : 'bg-primary/12 text-foreground hover:bg-primary/20',
        dragging && 'opacity-40'
      )}
    >
      {week && (
        <span onClick={(e) => e.stopPropagation()} className="flex shrink-0">
          <TaskCheckboxLite task={task} onToggleDone={onToggleDone} />
        </span>
      )}
      <span className={cn('truncate', done && 'line-through', week && 'whitespace-normal break-words line-clamp-2')}>
        {task.title}
      </span>
    </div>
    </TaskContextMenu>
  )
})

function DayPanel({
  tasks,
  reminders,
  onOpen,
  onOpenNote,
  onToggleDone,
}: {
  tasks: Task[]
  reminders: NoteReminder[]
  onOpen: (id: string) => void
  onOpenNote: (id: string) => void
  onToggleDone: (task: Task, origin?: Origin) => void
}) {
  if (tasks.length === 0 && reminders.length === 0) {
    return <EmptyHint icon={CalendarClock} text="Nada marcado neste dia. Crie uma tarefa acima ou arraste uma para cá." />
  }
  return (
    <>
      <ul>
        {tasks.map((task) => (
          <TaskListItem key={task.id} task={task} onOpen={onOpen} onToggleDone={onToggleDone} compact draggableToDay />
        ))}
      </ul>
      <ReminderList reminders={reminders} onOpenNote={onOpenNote} />
    </>
  )
}

function AgendaPanel({
  tasks,
  notes,
  today,
  onOpen,
  onOpenNote,
  onToggleDone,
}: {
  tasks: Task[]
  notes: Note[]
  today: Date
  onOpen: (id: string) => void
  onOpenNote: (id: string) => void
  onToggleDone: (task: Task, origin?: Origin) => void
}) {
  const groups = useMemo(() => agendaGroups(tasks, today, 14), [tasks, today])
  const unscheduled = useMemo(() => unscheduledTasks(tasks), [tasks])
  const [showAllUnscheduled, setShowAllUnscheduled] = useState(false)
  const upcomingReminders = useMemo(() => {
    // Do começo de hoje até daqui a duas semanas (dá para ver o que já tocou hoje).
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    const limit = addDays(today, 15).getTime()
    return notes
      .filter((n) => n.remindAt && !n.deletedAt)
      .map((n) => ({ id: n.id, title: n.title || 'Sem título', at: toDate(n.remindAt!) }))
      .filter((r) => r.at.getTime() >= from && r.at.getTime() < limit)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
  }, [notes, today])

  const visibleUnscheduled = showAllUnscheduled ? unscheduled : unscheduled.slice(0, 6)

  return (
    <div className="flex flex-col gap-4">
      {groups.length === 0 && upcomingReminders.length === 0 && (
        <EmptyHint icon={CalendarClock} text="Nada pela frente nas próximas duas semanas." />
      )}

      {groups.map((group) => (
        <section key={group.key}>
          <h4
            className={cn(
              'flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold tracking-wide uppercase',
              group.tone === 'overdue' ? 'text-destructive' : group.tone === 'today' ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            {group.label}
            <span className="font-normal tabular-nums opacity-70">{group.tasks.length}</span>
          </h4>
          <ul>
            {group.tasks.map((task) => (
              <TaskListItem key={task.id} task={task} onOpen={onOpen} onToggleDone={onToggleDone} compact draggableToDay />
            ))}
          </ul>
        </section>
      ))}

      {upcomingReminders.length > 0 && (
        <section>
          <h4 className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">
            Lembretes de notas
            <span className="font-normal tabular-nums opacity-70">{upcomingReminders.length}</span>
          </h4>
          <ReminderList reminders={upcomingReminders} onOpenNote={onOpenNote} withDay />
        </section>
      )}

      {unscheduled.length > 0 && (
        <section className="rounded-xl border border-dashed border-border p-2">
          <h4 className="flex items-center gap-1.5 px-1 pb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <Inbox size={12} />
            Sem data
            <span className="font-normal tabular-nums opacity-70">{unscheduled.length}</span>
          </h4>
          <p className="px-1 pb-1.5 text-[11px] text-muted-foreground/80">Arraste para um dia do calendário para marcar o prazo.</p>
          <ul>
            {visibleUnscheduled.map((task) => (
              <TaskListItem key={task.id} task={task} onOpen={onOpen} onToggleDone={onToggleDone} compact draggableToDay />
            ))}
          </ul>
          {unscheduled.length > visibleUnscheduled.length && (
            <button
              type="button"
              onClick={() => setShowAllUnscheduled(true)}
              className="mt-1 w-full rounded-md py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Ver todas ({unscheduled.length})
            </button>
          )}
        </section>
      )}
    </div>
  )
}

function ReminderList({
  reminders,
  onOpenNote,
  withDay = false,
}: {
  reminders: NoteReminder[]
  onOpenNote: (id: string) => void
  withDay?: boolean
}) {
  if (reminders.length === 0) return null
  return (
    <ul className="mt-1">
      {reminders.map((r) => (
        <li key={r.id}>
          <button
            type="button"
            onClick={() => onOpenNote(r.id)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60"
          >
            <span className="inline-flex size-[18px] shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
              <Bell size={11} />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">{r.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {withDay ? `${formatDue(r.at)} ` : ''}
              {timeLabel(r.at)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function EmptyHint({ icon: Icon, text }: { icon: typeof Bell; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <Icon size={22} className="animate-float text-muted-foreground/50" />
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  )
}

/** Check pequeno da visão semana (sem a comemoração completa, para caber no dia). */
function TaskCheckboxLite({ task, onToggleDone }: { task: Task; onToggleDone: (task: Task, origin?: Origin) => void }) {
  const done = task.status === 'done'
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Reabrir "${task.title}"` : `Concluir "${task.title}"`}
      whileTap={{ scale: 0.8 }}
      onClick={(e) => {
        e.stopPropagation()
        const r = e.currentTarget.getBoundingClientRect()
        onToggleDone(task, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
      }}
      className={cn(
        'relative inline-flex size-3.5 items-center justify-center rounded-full border transition-colors',
        done ? 'border-emerald-500 bg-emerald-500' : 'border-muted-foreground/60 hover:border-emerald-500'
      )}
    >
      <AnimatePresence>
        {done && (
          <motion.svg
            viewBox="0 0 24 24"
            className="size-2.5 text-white"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 20 }}
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

function timeLabel(date: Date): string {
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function dayCountLabel(count: number): string {
  return count === 0 ? 'Nenhuma tarefa neste dia.' : `${count} ${count === 1 ? 'tarefa' : 'tarefas'}`
}

const SHORT_MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'short' })

/** "6 – 12 de dezembro" ou, virando o mês, "28 dez – 3 jan". */
function weekLabel(first: Date, last: Date): string {
  if (first.getMonth() === last.getMonth()) {
    return `${first.getDate()} – ${last.getDate()} de ${MONTHS_LONG[first.getMonth()]}`
  }
  const m = (d: Date) => SHORT_MONTH.format(d).replace('.', '')
  return `${first.getDate()} ${m(first)} – ${last.getDate()} ${m(last)}`
}
