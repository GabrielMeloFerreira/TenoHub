'use client'

import { useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { editorExtensions } from '@/features/notes/editor-extensions'
import { useTrash } from '@/features/notes/hooks/useNotes'
import type { Note } from '@/features/notes/types'
import { ensureTitleBodyDoc, formatRelativePast, previewFromDoc } from '@/features/notes/utils'
import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import '@/features/notes/editor.css'

/** Lixeira: notas excluídas, com restaurar e excluir de vez. */
export default function TrashView() {
  const { trash, isLoading, restoreNote, deleteForever, emptyTrash } = useTrash(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = trash.find((n) => n.id === selectedId) ?? null

  async function handleEmpty() {
    if (trash.length === 0) return
    const n = trash.length
    const ok = await confirmAction({
      title: 'Esvaziar a lixeira?',
      description: `${n === 1 ? 'A nota' : `As ${n} notas`} da lixeira ${n === 1 ? 'será excluída' : 'serão excluídas'} para sempre, com as imagens. Não dá para desfazer.`,
      confirmLabel: n === 1 ? 'Excluir 1 nota' : `Excluir ${n} notas`,
      destructive: true,
    })
    if (!ok) return
    setSelectedId(null)
    emptyTrash()
  }

  async function handleDeleteForever(note: Note) {
    const ok = await confirmAction({
      title: 'Excluir para sempre?',
      description: `"${note.title || 'Sem título'}" e as imagens dela serão apagadas de vez. Não dá para desfazer.`,
      confirmLabel: 'Excluir para sempre',
      destructive: true,
    })
    if (!ok) return
    setSelectedId(null)
    deleteForever(note.id)
  }

  return (
    <div className="relative flex min-w-0 flex-1 overflow-hidden">
      <div
        className={cn(
          'flex h-full w-full shrink-0 flex-col border-r border-border md:w-80',
          selected && 'hidden md:flex'
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-2 p-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-foreground">Lixeira</h2>
            <p className="text-xs text-muted-foreground">
              {trash.length} {trash.length === 1 ? 'nota' : 'notas'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleEmpty}
            disabled={trash.length === 0}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-40"
          >
            <Trash2 size={13} />
            Esvaziar
          </button>
        </header>

        <div ref={staggerRef} data-entering="" className="stagger flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-4">
          {isLoading ? (
            <p className="mt-8 text-center text-sm text-muted-foreground">Carregando…</p>
          ) : trash.length === 0 ? (
            <p className="mt-8 px-4 text-center text-sm text-muted-foreground">
              A lixeira está vazia. Notas excluídas ficam aqui até você apagá-las de vez.
            </p>
          ) : (
            trash.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedId(note.id)}
                className={cn(
                  'flex w-full flex-col gap-1 rounded-[10px] border border-transparent bg-card p-3 text-left transition-colors hover:bg-muted',
                  note.id === selectedId && 'border-primary bg-muted'
                )}
              >
                <span
                  className={cn(
                    'truncate text-sm font-medium',
                    note.title ? 'text-foreground' : 'italic text-muted-foreground'
                  )}
                >
                  {note.title || 'Sem título'}
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  {previewFromDoc(note.content) || 'Nota vazia'}
                </span>
                {note.deletedAt && (
                  <span className="text-[11px] text-muted-foreground/70">
                    Excluída {formatRelativePast(note.deletedAt)}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>

      {selected ? (
        <TrashPreview
          note={selected}
          onBack={() => setSelectedId(null)}
          onRestore={() => {
            setSelectedId(null)
            restoreNote(selected.id)
          }}
          onDeleteForever={() => handleDeleteForever(selected)}
        />
      ) : (
        <div className="hidden flex-1 items-center justify-center text-sm text-muted-foreground md:flex">
          Selecione uma nota para ver ou restaurar.
        </div>
      )}
    </div>
  )
}

function TrashPreview({
  note,
  onBack,
  onRestore,
  onDeleteForever,
}: {
  note: Note
  onBack: () => void
  onRestore: () => void
  onDeleteForever: () => void
}) {
  const editor = useEditor({
    extensions: editorExtensions,
    content: ensureTitleBodyDoc(note.content),
    editable: false,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
  })

  useEffect(() => {
    editor?.commands.setContent(ensureTitleBodyDoc(note.content), { emitUpdate: false })
  }, [editor, note.content])

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar para a lixeira"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          >
            <ArrowLeft size={16} />
          </button>
          <span className="truncate text-sm text-muted-foreground">Na lixeira · somente leitura</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onRestore}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            <RotateCcw size={13} />
            Restaurar
          </button>
          <button
            type="button"
            onClick={onDeleteForever}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            <Trash2 size={13} />
            Excluir para sempre
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-5 pb-20 opacity-90">
        <EditorContent editor={editor} className="text-foreground" />
      </div>
    </div>
  )
}
