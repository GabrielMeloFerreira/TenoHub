import type { JSONContent } from '@tiptap/react'

import { collectImageIds } from '@/features/images/constants'
import { isReminderPending } from '@/features/reminders/model'
import type { Note } from './types'

/*
 * Filtros da lista de notas (combináveis, valem só nesta sessão). Funções puras.
 */

export type NoteFlagFilter = 'favorite' | 'pinned' | 'reminder' | 'shared' | 'images' | 'checklist'
export type NotePeriod = 'any' | 'today' | 'week' | 'month'

export type NoteFilters = { flags: NoteFlagFilter[]; period: NotePeriod }

export const EMPTY_FILTERS: NoteFilters = { flags: [], period: 'any' }

export const FLAG_LABELS: Record<NoteFlagFilter, string> = {
  favorite: 'Favoritas',
  pinned: 'Fixadas',
  reminder: 'Com lembrete',
  shared: 'Compartilhadas',
  images: 'Com imagens',
  checklist: 'Com checklist',
}

export const PERIOD_LABELS: Record<Exclude<NotePeriod, 'any'>, string> = {
  today: 'Editadas hoje',
  week: 'Últimos 7 dias',
  month: 'Últimos 30 dias',
}

export function activeFilterCount(filters: NoteFilters) {
  return filters.flags.length + (filters.period === 'any' ? 0 : 1)
}

function hasNode(node: JSONContent | undefined, type: string): boolean {
  if (!node) return false
  if (node.type === type) return true
  return (node.content ?? []).some((child) => hasNode(child, type))
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function periodStart(period: NotePeriod, now: Date): Date | null {
  if (period === 'today') return startOfDay(now)
  if (period === 'week') return new Date(startOfDay(now).getTime() - 6 * 86_400_000)
  if (period === 'month') return new Date(startOfDay(now).getTime() - 29 * 86_400_000)
  return null
}

const FLAG_TESTS: Record<NoteFlagFilter, (note: Note) => boolean> = {
  favorite: (n) => n.isFavorite,
  pinned: (n) => n.isPinned,
  reminder: (n) => isReminderPending(n),
  shared: (n) => Boolean(n.shareToken),
  images: (n) => collectImageIds(n.content).length > 0,
  checklist: (n) => hasNode(n.content, 'taskList'),
}

/** A nota passa em todos os filtros marcados (E, não OU). */
export function matchesFilters(note: Note, filters: NoteFilters, now = new Date()): boolean {
  if (!filters.flags.every((flag) => FLAG_TESTS[flag](note))) return false
  const since = periodStart(filters.period, now)
  if (since && new Date(note.updatedAt).getTime() < since.getTime()) return false
  return true
}
