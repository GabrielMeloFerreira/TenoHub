'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { draggable } from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { BellRing, Pin, Star } from 'lucide-react'

import { collectImageIds } from '@/features/images/constants'
import { formatReminderTime, isReminderPending } from '@/features/reminders/model'
import { useHydrated } from '@/lib/use-hydrated'
import { cn } from '@/lib/utils'
import type { Note } from '../types'
import { formatRelativePast, previewFromDoc } from '../utils'
import NoteContextMenu from './NoteContextMenu'

interface NoteCardProps {
  note: Note
  isSelected: boolean
  onSelect: (id: string) => void
  /** Trecho alternativo (ex.: resultado de busca com o termo destacado). */
  snippet?: React.ReactNode
  draggableCard?: boolean
  /** `tile`: cartão da grade de 2 colunas (mais texto, altura uniforme). */
  variant?: 'row' | 'tile'
}

/**
 * Card da lista. `memo`: ao digitar, só o card da nota editada re-renderiza — as outras
 * notas mantêm a mesma referência no cache.
 */
function NoteCard({ note, isSelected, onSelect, snippet, draggableCard = true, variant = 'row' }: NoteCardProps) {
  const ref = useRef<HTMLButtonElement | null>(null)
  const hydrated = useHydrated()
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || !draggableCard) return

    return draggable({
      element: el,
      getInitialData: () => ({ type: 'note', noteId: note.id }),
      onDragStart: () => setDragging(true),
      onDrop: () => setDragging(false),
    })
  }, [note.id, draggableCard])

  const preview = useMemo(() => {
    const text = previewFromDoc(note.content)
    if (text) return text
    // Nota só com imagens não é "vazia".
    const images = collectImageIds(note.content).length
    return images ? (images === 1 ? '1 imagem' : `${images} imagens`) : ''
  }, [note.content])

  return (
    <NoteContextMenu note={note}>
    <button
      ref={ref}
      type="button"
      onClick={() => onSelect(note.id)}
      aria-current={isSelected ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-1 rounded-[10px] border border-transparent bg-card p-3 text-left transition-[background-color,border-color,opacity,scale] duration-200 hover:bg-muted active:scale-[0.99]',
        variant === 'tile' && 'h-full min-h-32 justify-between',
        isSelected && 'border-primary bg-muted',
        dragging && 'scale-[0.98] opacity-50'
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {note.isPinned && (
          <Pin size={12} aria-label="Fixada" className="shrink-0 fill-current text-primary" />
        )}
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-sm font-medium',
            note.title ? 'text-foreground' : 'italic text-muted-foreground'
          )}
        >
          {note.title || 'Sem título'}
        </span>
        {isReminderPending(note) && (
          <BellRing
            size={12}
            aria-label={hydrated ? `Lembrete: ${formatReminderTime(new Date(note.remindAt!))}` : 'Lembrete'}
            className="shrink-0 text-primary"
          />
        )}
        {note.isFavorite && (
          <Star size={12} aria-label="Favorita" className="shrink-0 fill-current text-amber-400" />
        )}
      </span>
      <span className={cn('text-xs text-muted-foreground', variant === 'tile' ? 'line-clamp-4 flex-1' : 'line-clamp-2')}>
        {snippet ?? (preview || 'Nota vazia')}
      </span>
      <span className="text-[11px] text-muted-foreground/70">{formatRelativePast(note.updatedAt)}</span>
    </button>
    </NoteContextMenu>
  )
}

export default memo(NoteCard)
