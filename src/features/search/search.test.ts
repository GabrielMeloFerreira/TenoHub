import { describe, expect, it } from 'vitest'

import type { Note } from '@/features/notes/types'
import { docFromTitleAndText } from '@/features/notes/utils'
import { highlightParts, normalize, parseQuery, searchNotes } from './search'

function note(id: string, title: string, body: string, updatedAt = '2026-01-01'): Note {
  return {
    id,
    userId: 'u',
    folderId: null,
    title,
    content: docFromTitleAndText(title, body),
    plainText: '',
    wordCount: 0,
    isPinned: false,
    isFavorite: false,
    shareToken: null,
    remindAt: null,
    remindedAt: null,
    version: 1,
    createdAt: new Date(updatedAt),
    updatedAt: new Date(updatedAt),
    deletedAt: null,
    changedAt: new Date(0),
  }
}

const notes = [
  note('1', 'Reunião de planejamento', 'Discutir o orçamento do Q4.'),
  note('2', 'Lista de compras', 'Café, pão e manteiga.'),
  note('3', 'Ideias', 'Orçamento para a viagem de férias.', '2026-02-01'),
]
const tags: Record<string, string[]> = { '1': ['Trabalho'], '3': ['Pessoal'] }
const tagNamesOf = (id: string) => tags[id] ?? []

describe('normalize / parseQuery', () => {
  it('remove acentos e maiúsculas sem mudar o tamanho', () => {
    expect(normalize('Ação Café')).toBe('acao cafe')
    expect(normalize('Ação Café')).toHaveLength('Ação Café'.length)
  })

  it('separa termos e #tags', () => {
    expect(parseQuery('Reunião  #Trabalho q4 #')).toEqual({ terms: ['reuniao', 'q4'], tags: ['trabalho'] })
  })
})

describe('searchNotes', () => {
  it('ignora acentos', () => {
    expect(searchNotes(notes, 'orcamento', tagNamesOf).map((r) => r.note.id).sort()).toEqual(['1', '3'])
    expect(searchNotes(notes, 'CAFÉ', tagNamesOf).map((r) => r.note.id)).toEqual(['2'])
  })

  it('exige todos os termos', () => {
    expect(searchNotes(notes, 'orçamento viagem', tagNamesOf).map((r) => r.note.id)).toEqual(['3'])
  })

  it('filtra por #tag (prefixo, sem acento)', () => {
    expect(searchNotes(notes, '#trab', tagNamesOf).map((r) => r.note.id)).toEqual(['1'])
    expect(searchNotes(notes, 'orcamento #pessoal', tagNamesOf).map((r) => r.note.id)).toEqual(['3'])
  })

  it('título pesa mais que o corpo', () => {
    const list = [note('a', 'Outra coisa', 'menciona compras aqui'), note('b', 'Compras', 'nada')]
    expect(searchNotes(list, 'compras', tagNamesOf)[0].note.id).toBe('b')
  })

  it('busca vazia não devolve nada', () => {
    expect(searchNotes(notes, '   ', tagNamesOf)).toEqual([])
  })

  it('trecho do corpo em volta do termo', () => {
    const [result] = searchNotes(notes, 'manteiga', tagNamesOf)
    expect(result.snippet).toContain('manteiga')
    expect(result.snippet).not.toContain('Lista de compras')
  })
})

describe('highlightParts', () => {
  it('marca os trechos encontrados, ignorando acento', () => {
    expect(highlightParts('O orçamento do orçamento', ['orcamento'])).toEqual([
      { text: 'O ', match: false },
      { text: 'orçamento', match: true },
      { text: ' do ', match: false },
      { text: 'orçamento', match: true },
    ])
  })

  it('sem termos, texto inteiro sem destaque', () => {
    expect(highlightParts('abc', [])).toEqual([{ text: 'abc', match: false }])
  })
})
