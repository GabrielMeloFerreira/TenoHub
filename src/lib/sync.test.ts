import { describe, expect, it } from 'vitest'

import { applyDelta, nextSince, resetSyncCursors, saveCursor, syncUrl } from './sync'

type Row = { id: string; v: number; deletedAt: Date | null }
const row = (id: string, v = 1, deletedAt: Date | null = null): Row => ({ id, v, deletedAt })

describe('applyDelta', () => {
  it('atualiza, adiciona e remove excluídos', () => {
    const result = applyDelta([row('a'), row('b'), row('c')], [row('a', 2), row('b', 2, new Date()), row('d')], () => false)
    expect(result).toEqual([row('a', 2), row('c'), row('d')])
  })

  it('escrita local pendente vence (inclusive a ausência)', () => {
    const pending = new Set(['a', 'x'])
    const result = applyDelta([row('a', 5)], [row('a', 2), row('x', 1)], (id) => pending.has(id))
    expect(result).toEqual([row('a', 5)])
  })

  it('preferLocal: versão local mais nova fica', () => {
    const result = applyDelta([row('a', 5)], [row('a', 3)], () => false, (mine, remote) => mine.v > remote.v)
    expect(result).toEqual([row('a', 5)])
  })
})

describe('cursor', () => {
  it('sem cursor = recarga completa; com cursor = desde; recarga completa periódica', () => {
    resetSyncCursors()
    expect(nextSince('notes', 0)).toBeNull()
    const cursor = new Date('2026-12-15T10:00:00Z')
    saveCursor('notes', { cursor, full: true }, 1000)
    expect(nextSince('notes', 2000)).toEqual(cursor)
    // Delta não renova a hora da recarga completa.
    saveCursor('notes', { cursor: new Date('2026-12-15T10:05:00Z'), full: false }, 60_000)
    expect(nextSince('notes', 1000 + 31 * 60_000)).toBeNull()
  })

  it('url', () => {
    expect(syncUrl('/api/notes', null)).toBe('/api/notes?sync=1')
    expect(syncUrl('/api/notes', new Date('2026-12-15T10:00:00Z'))).toBe('/api/notes?sync=1&since=2026-12-15T10%3A00%3A00.000Z')
  })
})
