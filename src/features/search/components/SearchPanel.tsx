'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'

import NoteCard from '@/features/notes/components/NoteCard'
import type { Note } from '@/features/notes/types'
import { cn } from '@/lib/utils'
import { parseQuery, searchNotes } from '../search'
import Highlight from './Highlight'

interface SearchPanelProps {
  notes: Note[]
  query: string
  selectedId: string | null
  tagNamesOf: (noteId: string) => string[]
  onQueryChange: (query: string) => void
  onSelectNote: (id: string) => void
  onClose: () => void
  className?: string
  /** Largura no desktop (painel arrastável, a mesma da lista de notas). */
  width?: number
}

export default function SearchPanel({
  notes,
  query,
  selectedId,
  tagNamesOf,
  onQueryChange,
  onSelectNote,
  onClose,
  className,
  width,
}: SearchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  // A lista acompanha a digitação sem travar o campo em bases grandes.
  const deferredQuery = useDeferredValue(query)

  const results = useMemo(
    () => searchNotes(notes, deferredQuery, tagNamesOf).slice(0, 100),
    [notes, deferredQuery, tagNamesOf]
  )
  const terms = useMemo(() => parseQuery(deferredQuery).terms, [deferredQuery])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      const pick = results[activeIndex] ?? results[0]
      if (pick) onSelectNote(pick.note.id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (query) onQueryChange('')
      else onClose()
    }
  }

  const hasQuery = deferredQuery.trim().length > 0

  return (
    <div
      className={cn(
        'flex h-full w-full shrink-0 animate-enter-left flex-col border-r border-border md:w-(--list-w)',
        className
      )}
      style={{ '--list-w': `${width ?? 320}px` } as React.CSSProperties}
    >
      <header className="shrink-0 p-4">
        <h2 className="mb-3 text-lg font-semibold text-foreground">Buscar</h2>
        <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:border-ring">
          <Search size={15} className="shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Palavras ou #tag"
            aria-label="Buscar nas notas"
            aria-controls="search-results"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('')
                inputRef.current?.focus()
              }}
              aria-label="Limpar busca"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X size={14} />
            </button>
          )}
        </div>
        {hasQuery && (
          <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
            {results.length === 0
              ? 'Nenhuma nota encontrada.'
              : `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}`}
          </p>
        )}
      </header>

      <div id="search-results" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-4">
        {!hasQuery && (
          <p className="mt-6 px-4 text-center text-sm text-muted-foreground">
            Busque por título, texto ou tag. Acentos e maiúsculas não importam.
          </p>
        )}
        {results.map(({ note, snippet }, i) => (
          <div
            key={note.id}
            className={cn('rounded-[10px]', i === activeIndex && 'ring-1 ring-ring/60')}
          >
            <NoteCard
              note={note}
              isSelected={note.id === selectedId}
              onSelect={onSelectNote}
              draggableCard={false}
              snippet={snippet ? <Highlight text={snippet} terms={terms} /> : undefined}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
