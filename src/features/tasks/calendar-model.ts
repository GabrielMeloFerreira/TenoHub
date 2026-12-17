import { addDays, atNoon, dayDiff, formatDue, fromDateInputValue, startOfWeek, toDate, toDateInputValue } from './dates'
import { dayKey, occurrencesBetween } from './recurrence'
import type { Task } from './types'

/*
 * Regras do calendário que não dependem da tela: agenda dos próximos dias, tarefas sem
 * data e remarcar uma tarefa arrastando-a para outro dia.
 */

/** Os 7 dias (domingo a sábado) da semana da data, ao meio-dia. */
export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/**
 * Patch para mover a tarefa para `day`. O prazo vai para o dia (ao meio-dia, como no
 * resto do app); se a tarefa tem início, ele anda junto (a duração não muda).
 * null se ela já está nesse dia.
 */
export function rescheduleTo(
  task: Pick<Task, 'dueAt' | 'startAt'>,
  day: Date
): { dueAt: Date; startAt?: Date | null } | null {
  const target = atNoon(day)
  if (!task.dueAt) return { dueAt: target }
  const shift = dayDiff(toDate(task.dueAt), target)
  if (shift === 0) return null
  return {
    dueAt: target,
    ...(task.startAt ? { startAt: addDays(toDate(task.startAt), shift) } : {}),
  }
}

export type AgendaGroup = {
  /** "overdue" ou a data "AAAA-MM-DD". */
  key: string
  label: string
  tone: 'overdue' | 'today' | 'default'
  tasks: Task[]
  /** Eventos do dia (nunca no grupo de atrasadas). */
  events: Task[]
}

/* ── Eventos ─────────────────────────────────────────────────────────────── */

/** Dias ("AAAA-MM-DD") que o evento ocupa, do início ao fim (no máximo 62). */
export function eventDayKeys(event: Pick<Task, 'startAt' | 'dueAt'>): string[] {
  if (!event.startAt) return []
  const start = toDate(event.startAt)
  const end = event.dueAt ? toDate(event.dueAt) : start
  const span = Math.min(Math.max(dayDiff(start, end), 0), 61)
  return Array.from({ length: span + 1 }, (_, i) => toDateInputValue(addDays(start, i)))
}

/** Ordem dos eventos num dia: os de dia inteiro primeiro, depois pela hora. */
export function compareEvents(a: Task, b: Task): number {
  return (
    Number(b.allDay) - Number(a.allDay) ||
    toDate(a.startAt ?? a.createdAt).getTime() - toDate(b.startAt ?? b.createdAt).getTime()
  )
}

/** Patch para mover o evento para `day`, mantendo a hora e a duração. null se já está lá. */
export function rescheduleEventTo(
  event: Pick<Task, 'startAt' | 'dueAt'>,
  day: Date
): { startAt: Date; dueAt: Date } | null {
  if (!event.startAt) return null
  const start = toDate(event.startAt)
  const shift = dayDiff(start, day)
  if (shift === 0) return null
  const move = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift, d.getHours(), d.getMinutes())
  return { startAt: move(start), dueAt: move(event.dueAt ? toDate(event.dueAt) : start) }
}

const byCreation = (a: Task, b: Task) => toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime()
const byPriorityThenCreation = (a: Task, b: Task) => b.priority - a.priority || byCreation(a, b)

/**
 * Agenda do painel "Próximos": atrasadas, depois um grupo por dia com prazo de hoje até
 * `horizonDays` dias à frente. Só tarefas em aberto. Dias sem tarefa não aparecem.
 */
export function agendaGroups(tasks: Task[], now: Date, horizonDays = 14, events: Task[] = []): AgendaGroup[] {
  const overdue: Task[] = []
  const byDay = new Map<string, Task[]>()
  const eventsByDay = new Map<string, Task[]>()
  for (const event of events) {
    if (!event.startAt) continue
    // Evento que já começou mas ainda não acabou aparece hoje; os passados, não.
    const startDiff = dayDiff(now, event.startAt)
    const endDiff = dayDiff(now, event.dueAt ?? event.startAt)
    if (endDiff < 0 || startDiff > horizonDays) continue
    const key = toDateInputValue(startDiff < 0 ? now : event.startAt)
    const list = eventsByDay.get(key) ?? []
    list.push(event)
    eventsByDay.set(key, list)
  }
  for (const task of tasks) {
    if (task.status === 'done' || !task.dueAt) continue
    const diff = dayDiff(now, task.dueAt)
    if (diff < 0) overdue.push(task)
    else if (diff <= horizonDays) {
      const key = toDateInputValue(task.dueAt)
      const list = byDay.get(key) ?? []
      list.push(task)
      byDay.set(key, list)
    }
  }

  const groups: AgendaGroup[] = []
  if (overdue.length) {
    overdue.sort((a, b) => toDate(a.dueAt!).getTime() - toDate(b.dueAt!).getTime() || byCreation(a, b))
    groups.push({ key: 'overdue', label: 'Atrasadas', tone: 'overdue', tasks: overdue, events: [] })
  }
  const keys = [...new Set([...byDay.keys(), ...eventsByDay.keys()])].sort()
  for (const key of keys) {
    const day = fromDateInputValue(key)!
    const diff = dayDiff(now, day)
    groups.push({
      key,
      label: diff <= 1 ? formatDue(day, now) : dayLabel(day),
      tone: diff === 0 ? 'today' : 'default',
      tasks: (byDay.get(key) ?? []).sort(byPriorityThenCreation),
      events: (eventsByDay.get(key) ?? []).sort(compareEvents),
    })
  }
  return groups
}

/** Tarefas em aberto sem prazo, mais prioritárias primeiro. */
export function unscheduledTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.status !== 'done' && !t.dueAt).sort(byPriorityThenCreation)
}

const WEEKDAY_LONG = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' })

/** "quarta, 23 de dez." → usado nos grupos da agenda depois de amanhã. */
export function dayLabel(day: Date): string {
  const weekday = WEEKDAY_LONG.format(day).replace('-feira', '')
  return `${weekday}, ${DAY_MONTH.format(day).replace(' de ', ' ').replace('.', '')}`
}

/* ── Repetição ──────────────────────────────────────────────────────────────── */

/** Evento/tarefa no calendário. `occurrence`: dia da repetição; `ghost`: próxima data de uma tarefa que repete. */
export type CalendarItem = Task & { occurrence?: string; ghost?: boolean }

/**
 * Eventos com as repetições abertas entre `from` e `to`: cada repetição vira um item com
 * o horário daquele dia (mesma duração). Os que não repetem passam como estão.
 */
export function expandEvents(events: Task[], from: Date, to: Date): CalendarItem[] {
  const out: CalendarItem[] = []
  for (const event of events) {
    if (!event.recurrence || !event.startAt) {
      out.push(event)
      continue
    }
    const start = toDate(event.startAt)
    const duration = (event.dueAt ? toDate(event.dueAt) : start).getTime() - start.getTime()
    for (const date of occurrencesBetween(start, event.recurrence, from, to)) {
      out.push({ ...event, startAt: date, dueAt: new Date(date.getTime() + duration), occurrence: dayKey(date) })
    }
  }
  return out
}

/** Próximas datas (só para ver) das tarefas em aberto que repetem, depois do prazo atual. */
export function ghostTasks(tasks: Task[], to: Date, limit = 60): CalendarItem[] {
  const out: CalendarItem[] = []
  for (const task of tasks) {
    if (!task.recurrence || !task.dueAt || task.status === 'done') continue
    const due = toDate(task.dueAt)
    // Na tarefa, `count` são as vezes que faltam contando a atual: a partir de amanhã sobram count − 1.
    for (const date of occurrencesBetween(due, task.recurrence, addDays(due, 1), to, limit)) {
      out.push({ ...task, dueAt: date, ghost: true, occurrence: dayKey(date) })
    }
  }
  return out
}
