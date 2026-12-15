'use client'

import { Plus } from 'lucide-react'

import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import type { Note } from '../types'
import NoteCard from './NoteCard'

interface NoteListProps {
  title: string
  notes: Note[]
  selectedId: string | null
  emptyText: string
  onSelectNote: (id: string) => void
  onCreateNote: () => void
  className?: string
}

export default function NoteList({
  title,
  notes,
  selectedId,
  emptyText,
  onSelectNote,
  onCreateNote,
  className,
}: NoteListProps) {
  return (
    // animate-enter-left: também quando a lista volta a aparecer (mostrar a lista
    // recolhida; no celular, voltar da nota).
    <div
      className={cn(
        'flex h-full w-full shrink-0 animate-enter-left flex-col border-r border-border md:w-80',
        className
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-2 p-4">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">
            {notes.length} {notes.length === 1 ? 'nota' : 'notas'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNote}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-95"
        >
          <Plus size={14} />
          Nova
        </button>
      </header>

      {/* key: trocar de pasta/tag/filtro refaz a cascata de entrada dos cards. */}
      <div key={title} ref={staggerRef} data-entering="" className="stagger flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-4">
        {notes.length === 0 ? (
          <p className="mt-8 px-4 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              isSelected={note.id === selectedId}
              onSelect={onSelectNote}
            />
          ))
        )}
      </div>
    </div>
  )
}
