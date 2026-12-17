import type { Task, TaskColumn } from './types'

/*
 * Tarefas em CSV para o backup (.zip). Separador ";" e BOM UTF-8: o Excel em português
 * abre direto, com acentos certos. Função pura (testada).
 */

const PRIORITIES = ['', 'Baixa', 'Média', 'Alta', 'Urgente']
const STATUS = { todo: 'A fazer', doing: 'Fazendo', done: 'Concluída' } as const

function cell(value: string): string {
  return /[;"\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function date(value: Date | string | null): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function tasksToCsv(
  tasks: Task[],
  columns: TaskColumn[],
  noteTitleOf: (noteId: string) => string | null
): string {
  const columnName = new Map(columns.map((c) => [c.id, c.name]))
  const header = [
    'Título',
    'Coluna',
    'Situação',
    'Prioridade',
    'Início',
    'Prazo',
    'Lembrete',
    'Concluída em',
    'Checklist',
    'Descrição',
    'Nota vinculada',
    'Minutos de foco',
    'Criada em',
  ]
  const rows = tasks.map((t) => [
    t.title,
    (t.columnId && columnName.get(t.columnId)) || '',
    STATUS[t.status],
    PRIORITIES[t.priority] ?? '',
    date(t.startAt),
    date(t.dueAt),
    date(t.remindAt),
    date(t.completedAt),
    t.checklist.map((i) => `${i.done ? '✓' : '○'} ${i.text}`).join(' | '),
    t.description,
    t.noteId ? (noteTitleOf(t.noteId) ?? '') : '',
    t.focusMinutes ? String(t.focusMinutes) : '',
    date(t.createdAt),
  ])
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}

/** Eventos do calendário em CSV (eventos.csv no backup), no mesmo formato das tarefas. */
export function eventsToCsv(events: Task[], noteTitleOf: (noteId: string) => string | null): string {
  const header = ['Título', 'Dia inteiro', 'Começa', 'Termina', 'Local', 'Lembrete', 'Descrição', 'Nota vinculada', 'Criado em']
  const day = (value: Date | string | null) => date(value).slice(0, 10)
  const rows = events.map((e) => [
    e.title,
    e.allDay ? 'Sim' : 'Não',
    e.allDay ? day(e.startAt) : date(e.startAt),
    e.allDay ? day(e.dueAt) : date(e.dueAt),
    e.location ?? '',
    date(e.remindAt),
    e.description,
    e.noteId ? (noteTitleOf(e.noteId) ?? '') : '',
    date(e.createdAt),
  ])
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}
