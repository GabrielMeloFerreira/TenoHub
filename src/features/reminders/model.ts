/*
 * Lembretes de notas e tarefas. Funções puras: rodam no cliente (aviso com o app aberto),
 * no servidor (Web Push) e nos testes.
 *
 * Um lembrete é `remindAt` (quando avisar) + `remindedAt` (quando o aviso saiu). Está
 * pendente enquanto existe e ainda não foi avisado depois dele: marcar um horário novo
 * vale de novo, mesmo que o anterior já tenha avisado.
 */

export type ReminderKind = 'note' | 'task'

export type Remindable = { remindAt: Date | string | null; remindedAt: Date | string | null }

const time = (d: Date | string) => (d instanceof Date ? d : new Date(d)).getTime()

export function isReminderPending(item: Remindable): boolean {
  if (!item.remindAt) return false
  return !item.remindedAt || time(item.remindedAt) < time(item.remindAt)
}

export function isReminderDue(item: Remindable, now = new Date()): boolean {
  return isReminderPending(item) && time(item.remindAt!) <= now.getTime()
}

export type DueReminder = {
  kind: ReminderKind
  id: string
  remindAt: Date
  title: string
  body: string
  url: string
}

type NoteLike = Remindable & { id: string; title: string; preview?: string; deletedAt?: Date | string | null }
type TaskLike = Remindable & {
  id: string
  title: string
  status: string
  dueAt: Date | string | null
  kind?: string | null
  startAt?: Date | string | null
  allDay?: boolean | null
  deletedAt?: Date | string | null
}

/** Texto da notificação de uma nota. */
export function noteReminderText(note: { title: string; preview?: string }) {
  const preview = (note.preview ?? '').replace(/\s+/g, ' ').trim()
  return {
    title: `Lembrete: ${note.title.trim() || 'Nota sem título'}`,
    body: preview ? (preview.length > 120 ? `${preview.slice(0, 117)}…` : preview) : 'Abra a nota no Tenohub.',
  }
}

/** Texto da notificação de uma tarefa ou de um evento. */
export function taskReminderText(
  task: {
    title: string
    dueAt: Date | string | null
    kind?: string | null
    startAt?: Date | string | null
    allDay?: boolean | null
  },
  now = new Date()
) {
  if (task.kind === 'event') {
    const start = task.startAt ? new Date(task.startAt) : null
    return {
      title: `Evento: ${task.title}`,
      body: start
        ? task.allDay
          ? `${formatReminderTime(start, now, { withTime: false })} (dia inteiro)`
          : `Começa ${formatReminderTime(start, now)}`
        : 'Evento no Tenohub.',
    }
  }
  return {
    title: `Lembrete: ${task.title}`,
    body: task.dueAt ? `Prazo: ${formatReminderTime(new Date(task.dueAt), now, { withTime: false })}` : 'Tarefa no Tenohub.',
  }
}

export const reminderUrl = (kind: ReminderKind, id: string) => (kind === 'note' ? `/?nota=${id}` : `/?tarefa=${id}`)

/** Lembretes vencidos e ainda não avisados (tarefas concluídas e itens excluídos ficam de fora). */
export function dueReminders(notes: NoteLike[], tasks: TaskLike[], now = new Date()): DueReminder[] {
  const due: DueReminder[] = []
  for (const note of notes) {
    if (note.deletedAt || !isReminderDue(note, now)) continue
    due.push({ kind: 'note', id: note.id, remindAt: new Date(note.remindAt!), url: reminderUrl('note', note.id), ...noteReminderText(note) })
  }
  for (const task of tasks) {
    if (task.deletedAt || task.status === 'done' || !isReminderDue(task, now)) continue
    due.push({ kind: 'task', id: task.id, remindAt: new Date(task.remindAt!), url: reminderUrl('task', task.id), ...taskReminderText(task, now) })
  }
  return due.sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime())
}

/* ── Escolha do horário ───────────────────────────────────────────────────── */

function at(base: Date, days: number, hours: number, minutes = 0) {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  d.setHours(hours, minutes, 0, 0)
  return d
}

export type ReminderPreset = { id: string; label: string; date: Date }

/** Atalhos do seletor: em 1 hora, hoje à tarde/noite, amanhã cedo, próxima segunda. */
export function reminderPresets(now = new Date()): ReminderPreset[] {
  const presets: ReminderPreset[] = []
  const inAnHour = new Date(now.getTime() + 60 * 60 * 1000)
  inAnHour.setSeconds(0, 0)
  presets.push({ id: 'hour', label: 'Daqui a 1 hora', date: inAnHour })

  const evening = at(now, 0, 18)
  if (evening.getTime() - now.getTime() > 60 * 60 * 1000) {
    presets.push({ id: 'evening', label: 'Hoje às 18:00', date: evening })
  }
  presets.push({ id: 'tomorrow', label: 'Amanhã às 9:00', date: at(now, 1, 9) })

  // Próxima segunda (se hoje é segunda, a da semana que vem).
  const daysToMonday = ((8 - now.getDay()) % 7) || 7
  if (daysToMonday > 1) presets.push({ id: 'monday', label: 'Segunda às 9:00', date: at(now, daysToMonday, 9) })
  return presets
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function dayDiff(a: Date, b: Date) {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((start(b) - start(a)) / 86_400_000)
}

/** "Hoje, 18:00", "Amanhã, 9:00", "seg, 21 dez, 9:00" (com o ano se não for este). */
export function formatReminderTime(date: Date, now = new Date(), { withTime = true } = {}) {
  const hh = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
  const diff = dayDiff(now, date)
  let day: string
  if (diff === 0) day = 'Hoje'
  else if (diff === 1) day = 'Amanhã'
  else if (diff === -1) day = 'Ontem'
  else {
    day = `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`
    if (date.getFullYear() !== now.getFullYear()) day += ` ${date.getFullYear()}`
  }
  return withTime ? `${day}, ${hh}` : day
}

/** Valor para <input type="datetime-local"> (hora local, sem fuso). */
export function toDateTimeLocal(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromDateTimeLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
