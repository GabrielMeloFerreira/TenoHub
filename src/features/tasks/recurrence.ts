/*
 * Repetição de tarefas e eventos ("toda semana", "todo mês no dia 10"…). Puro e testado:
 * usado pelo app (calendário, concluir tarefa) e pelo servidor (validação, lembretes).
 *
 * As datas seguem o fuso de quem roda o código: as repetições mantêm a hora local do
 * início (um evento às 9h continua às 9h depois da mudança de horário de verão).
 */

export const RECURRENCE_FREQS = ['daily', 'weekly', 'monthly', 'yearly'] as const
export type RecurrenceFreq = (typeof RECURRENCE_FREQS)[number]

export type Recurrence = {
  freq: RecurrenceFreq
  /** A cada N dias/semanas/meses/anos. */
  interval: number
  /** Semanal: dias da semana (0 = domingo … 6 = sábado). Vazio = o dia do início. */
  weekdays?: number[]
  /** Mensal/anual: dia do mês (guardado para não "escorregar" depois de um fevereiro). */
  day?: number
  /** Último dia (AAAA-MM-DD), inclusive. */
  until?: string | null
  /** Quantas vezes: no evento, o total; na tarefa, quantas ainda faltam (contando a atual). */
  count?: number | null
  /** Datas puladas (AAAA-MM-DD). */
  exdates?: string[]
}

const MAX_STEPS = 20_000
const pad = (n: number) => String(n).padStart(2, '0')

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}

function at(year: number, month: number, day: number, time: Date) {
  return new Date(year, month, day, time.getHours(), time.getMinutes(), time.getSeconds())
}

/** Ocorrências em ordem a partir do início (a primeira pode ser o próprio início). */
function* generate(start: Date, rule: Recurrence): Generator<Date> {
  const step = Math.max(1, Math.floor(rule.interval) || 1)
  const y = start.getFullYear()
  const m = start.getMonth()
  const d = start.getDate()

  if (rule.freq === 'daily') {
    for (let k = 0; k < MAX_STEPS; k++) yield at(y, m, d + k * step, start)
    return
  }

  if (rule.freq === 'weekly') {
    const days = rule.weekdays?.length ? [...new Set(rule.weekdays)].sort((a, b) => a - b) : [start.getDay()]
    const weekStart = d - start.getDay()
    for (let w = 0; w < MAX_STEPS; w++) {
      for (const weekday of days) {
        const candidate = at(y, m, weekStart + w * 7 * step + weekday, start)
        if (dayKey(candidate) >= dayKey(start)) yield candidate
      }
    }
    return
  }

  const day = rule.day ?? d
  if (rule.freq === 'monthly') {
    for (let k = 0; k < MAX_STEPS; k++) {
      const month = m + k * step
      const year = y + Math.floor(month / 12)
      const mm = ((month % 12) + 12) % 12
      yield at(year, mm, Math.min(day, daysInMonth(year, mm)), start)
    }
    return
  }

  // Anual: mesmo mês e dia (29/fev vira 28/fev nos anos comuns).
  for (let k = 0; k < MAX_STEPS; k++) {
    const year = y + k * step
    yield at(year, m, Math.min(day, daysInMonth(year, m)), start)
  }
}

/** Percorre as ocorrências válidas (respeitando término, quantidade e datas puladas). */
function* valid(start: Date, rule: Recurrence): Generator<Date> {
  const skipped = new Set(rule.exdates ?? [])
  let n = 0
  for (const date of generate(start, rule)) {
    n++
    if (rule.count != null && n > rule.count) return
    if (rule.until && dayKey(date) > rule.until) return
    if (!skipped.has(dayKey(date))) yield date
  }
}

/** Ocorrências cujo dia está entre `from` e `to` (inclusive). */
export function occurrencesBetween(start: Date, rule: Recurrence, from: Date, to: Date, limit = 500): Date[] {
  const fromKey = dayKey(from)
  const toKey = dayKey(to)
  const out: Date[] = []
  for (const date of valid(start, rule)) {
    const key = dayKey(date)
    if (key > toKey || out.length >= limit) break
    if (key >= fromKey) out.push(date)
  }
  return out
}

/** Primeira ocorrência depois de `after` (estritamente); null se a série acabou. */
export function nextOccurrence(start: Date, rule: Recurrence, after: Date): Date | null {
  for (const date of valid(start, rule)) {
    if (date.getTime() > after.getTime()) return date
  }
  return null
}

/**
 * Lembrete da próxima repetição de um evento, depois que o lembrete `firedAt` tocou.
 * A ocorrência lembrada é a primeira que começa a partir do lembrete; a próxima ganha o
 * lembrete com a mesma antecedência. null se não há próxima.
 */
export function nextReminderAt(start: Date, rule: Recurrence, firedAt: Date): Date | null {
  let current: Date | null = null
  for (const date of valid(start, rule)) {
    if (!current) {
      if (date.getTime() >= firedAt.getTime()) current = date
      continue
    }
    return new Date(date.getTime() - (current.getTime() - firedAt.getTime()))
  }
  return null
}

/* ── Texto ─────────────────────────────────────────────────────────────────── */

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const WORKDAYS = [1, 2, 3, 4, 5]

const isWorkdays = (rule: Recurrence) =>
  rule.freq === 'weekly' &&
  rule.interval === 1 &&
  rule.weekdays?.length === 5 &&
  WORKDAYS.every((d) => rule.weekdays!.includes(d))

/** "Toda semana (seg, qua)", "Todo mês no dia 10", "A cada 2 anos em 17 dez · até 31 dez 2027"… */
export function describeRecurrence(rule: Recurrence, start: Date): string {
  const n = Math.max(1, rule.interval)
  let text: string
  if (rule.freq === 'daily') text = n === 1 ? 'Todo dia' : `A cada ${n} dias`
  else if (rule.freq === 'weekly') {
    const days = (rule.weekdays?.length ? [...rule.weekdays].sort((a, b) => a - b) : [start.getDay()])
      .map((d) => WEEKDAY_SHORT[d])
      .join(', ')
    text = isWorkdays(rule) ? 'Dias úteis (seg a sex)' : n === 1 ? `Toda semana (${days})` : `A cada ${n} semanas (${days})`
  } else if (rule.freq === 'monthly') {
    const day = rule.day ?? start.getDate()
    text = n === 1 ? `Todo mês no dia ${day}` : `A cada ${n} meses no dia ${day}`
  } else {
    const day = rule.day ?? start.getDate()
    const when = `${day} ${MONTH_SHORT[start.getMonth()]}`
    text = n === 1 ? `Todo ano em ${when}` : `A cada ${n} anos em ${when}`
  }
  if (rule.until) {
    const [y, m, d] = rule.until.split('-').map(Number)
    text += ` · até ${d} ${MONTH_SHORT[m - 1]} ${y}`
  } else if (rule.count) {
    text += ` · ${rule.count} ${rule.count === 1 ? 'vez' : 'vezes'}`
  }
  return text
}

/* ── Atalhos ──────────────────────────────────────────────────────────────── */

export const RECURRENCE_PRESETS = ['daily', 'workdays', 'weekly', 'monthly', 'yearly'] as const
export type RecurrencePreset = (typeof RECURRENCE_PRESETS)[number]

export function presetRecurrence(preset: RecurrencePreset, start: Date): Recurrence {
  switch (preset) {
    case 'daily':
      return { freq: 'daily', interval: 1 }
    case 'workdays':
      return { freq: 'weekly', interval: 1, weekdays: WORKDAYS }
    case 'weekly':
      return { freq: 'weekly', interval: 1, weekdays: [start.getDay()] }
    case 'monthly':
      return { freq: 'monthly', interval: 1, day: start.getDate() }
    case 'yearly':
      return { freq: 'yearly', interval: 1, day: start.getDate() }
  }
}

/** Qual atalho a regra é (para marcar no seletor); null = personalizada. */
export function presetOf(rule: Recurrence | null | undefined, start: Date): RecurrencePreset | null {
  if (!rule || rule.until || rule.count || rule.interval !== 1) return null
  if (isWorkdays(rule)) return 'workdays'
  if (rule.freq === 'daily') return 'daily'
  if (rule.freq === 'weekly') {
    const days = rule.weekdays?.length ? rule.weekdays : [start.getDay()]
    return days.length === 1 && days[0] === start.getDay() ? 'weekly' : null
  }
  if ((rule.day ?? start.getDate()) !== start.getDate()) return null
  return rule.freq === 'monthly' ? 'monthly' : 'yearly'
}

/* ── Tarefa que repete ────────────────────────────────────────────────────── */

type RecurringTask = {
  dueAt: Date | string | null
  startAt: Date | string | null
  remindAt: Date | string | null
  checklist: { id: string; text: string; done: boolean }[]
  recurrence: Recurrence | null
}

const toDate = (v: Date | string) => (v instanceof Date ? v : new Date(v))
const shiftDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes(), date.getSeconds())
const dayNumber = (d: Date) => Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000)

/**
 * Concluir uma tarefa que repete: em vez de ficar "concluída", ela vai para a próxima
 * data (que não fica no passado), com início e lembrete andando junto e o checklist
 * zerado. null quando a série acabou: aí a tarefa é concluída normalmente.
 */
export function advanceRecurringTask(task: RecurringTask, now = new Date()) {
  const rule = task.recurrence
  if (!rule) return null
  if (rule.count != null && rule.count <= 1) return null

  const anchor = task.dueAt ? toDate(task.dueAt) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)
  // Depois da data atual. Atrasada: a vez de hoje é a que acabou de ser feita, então a
  // próxima é depois de hoje (nunca volta para o passado nem para hoje de novo).
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, -1)
  const after = anchor.getTime() >= startOfToday.getTime() ? anchor : endOfToday
  // A série recomeça na data atual (o dia do mês/semana vem da regra).
  const next = nextOccurrence(anchor, { ...rule, count: null, exdates: rule.exdates }, after)
  if (!next) return null

  const shift = dayNumber(next) - dayNumber(anchor)
  return {
    dueAt: next,
    startAt: task.startAt ? shiftDays(toDate(task.startAt), shift) : null,
    remindAt: task.remindAt ? shiftDays(toDate(task.remindAt), shift) : null,
    checklist: task.checklist.map((item) => ({ ...item, done: false })),
    recurrence: rule.count != null ? { ...rule, count: rule.count - 1 } : rule,
    completedAt: now,
  }
}
