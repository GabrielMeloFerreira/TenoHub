import { describe, expect, it } from 'vitest'

import { buildNote } from './query'
import { EMPTY_FILTERS, activeFilterCount, matchesFilters } from './filters'

const NOW = new Date(2026, 11, 17, 15, 0)
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000)
const IMG = '0190a000-0000-7000-8000-000000000001'

const plain = buildNote({ content: { type: 'doc', content: [{ type: 'paragraph' }] }, updatedAt: daysAgo(10) })
const rich = buildNote({
  content: {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Rica' }] },
      { type: 'image', attrs: { src: `/api/images/${IMG}` } },
      { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] },
    ],
  },
  isFavorite: true,
  isPinned: true,
  shareToken: 'abcdefghijklmnopqrstuv',
  remindAt: daysAgo(-1),
  remindedAt: null,
  updatedAt: daysAgo(0),
})

describe('filtros de notas', () => {
  it('sem filtro passa tudo', () => {
    expect(matchesFilters(plain, EMPTY_FILTERS, NOW)).toBe(true)
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0)
  })

  it('cada filtro de característica', () => {
    for (const flag of ['favorite', 'pinned', 'reminder', 'shared', 'images', 'checklist'] as const) {
      const filters = { flags: [flag], period: 'any' as const }
      expect(matchesFilters(rich, filters, NOW)).toBe(true)
      expect(matchesFilters(plain, filters, NOW)).toBe(false)
    }
  })

  it('filtros combinados são "e"', () => {
    const notShared = { ...rich, shareToken: null }
    expect(matchesFilters(notShared, { flags: ['favorite', 'shared'], period: 'any' }, NOW)).toBe(false)
    expect(activeFilterCount({ flags: ['favorite', 'shared'], period: 'week' })).toBe(3)
  })

  it('período pela última edição', () => {
    expect(matchesFilters(rich, { flags: [], period: 'today' }, NOW)).toBe(true)
    expect(matchesFilters(plain, { flags: [], period: 'week' }, NOW)).toBe(false)
    expect(matchesFilters(plain, { flags: [], period: 'month' }, NOW)).toBe(true)
  })
})
