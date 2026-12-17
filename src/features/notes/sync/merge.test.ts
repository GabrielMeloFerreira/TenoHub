import { describe, expect, it } from 'vitest'

import type { Note } from '../types'
import { mergeNotes, sortNotes } from './merge'

function note(id: string, overrides: Partial<Note> = {}): Note {
  return {
    id,
    userId: 'u',
    folderId: null,
    title: id,
    content: { type: 'doc', content: [] },
    plainText: '',
    wordCount: 0,
    isPinned: false,
    isFavorite: false,
    shareToken: null,
    remindAt: null,
    remindedAt: null,
    version: 1,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
    changedAt: new Date(0),
    ...overrides,
  }
}

const never = () => false

describe('mergeNotes', () => {
  it('sem escrita local, vale o servidor', () => {
    const server = [note('a', { title: 'do servidor', version: 2 })]
    const local = [note('a', { title: 'antigo', version: 1 })]
    expect(mergeNotes(server, local, never)[0].title).toBe('do servidor')
  })

  it('com escrita pendente, mantém a versão local', () => {
    const server = [note('a', { title: 'do servidor', version: 2 })]
    const local = [note('a', { title: 'digitando…', version: 1 })]
    expect(mergeNotes(server, local, (id) => id === 'a')[0].title).toBe('digitando…')
  })

  it('leitura atrasada (versão do servidor menor) não desfaz um save já confirmado', () => {
    const server = [note('a', { title: 'antes do save', version: 3 })]
    const local = [note('a', { title: 'depois do save', version: 4 })]
    expect(mergeNotes(server, local, never)[0].title).toBe('depois do save')
  })

  it('nota criada offline (só local, com escrita pendente) continua na lista', () => {
    const result = mergeNotes([note('a')], [note('a'), note('nova')], (id) => id === 'nova')
    expect(result.map((n) => n.id).sort()).toEqual(['a', 'nova'])
  })

  it('nota só local sem escrita pendente sai (foi apagada em outro lugar)', () => {
    const result = mergeNotes([note('a')], [note('a'), note('velha')], never)
    expect(result.map((n) => n.id)).toEqual(['a'])
  })

  it('nota enviada para a lixeira aqui não volta pelo refetch enquanto pendente', () => {
    const result = mergeNotes([note('a'), note('b')], [note('a')], (id) => id === 'b')
    expect(result.map((n) => n.id)).toEqual(['a'])
  })

  it('nota nova de outro dispositivo aparece', () => {
    const result = mergeNotes([note('a'), note('b')], [note('a')], never)
    expect(result.map((n) => n.id)).toEqual(['a', 'b'])
  })
})

describe('sortNotes', () => {
  it('fixadas primeiro, depois mais recentes', () => {
    const notes = [
      note('velha', { updatedAt: new Date('2026-01-01') }),
      note('nova', { updatedAt: new Date('2026-03-01') }),
      note('fixada', { updatedAt: new Date('2025-01-01'), isPinned: true }),
    ]
    expect(sortNotes(notes).map((n) => n.id)).toEqual(['fixada', 'nova', 'velha'])
  })

  it('não altera o array recebido', () => {
    const notes = [note('a', { updatedAt: new Date('2026-01-01') }), note('b', { updatedAt: new Date('2026-02-01') })]
    sortNotes(notes)
    expect(notes.map((n) => n.id)).toEqual(['a', 'b'])
  })
})
