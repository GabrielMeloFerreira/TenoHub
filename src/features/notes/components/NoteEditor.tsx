'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import { NotebookPen, Plus } from 'lucide-react'

import { useIsMac } from '@/components/layout/NavSidebar'
import type { FolderWithCount } from '@/features/folders/types'
import type { Tag } from '@/features/tags/types'
import { deepEqual } from '@/lib/deep-equal'
import { cn } from '@/lib/utils'
import { useUiStore, type NoteWidth } from '@/stores/ui-store'
import { isReminderPending } from '@/features/reminders/model'
import { editorExtensions } from '../editor-extensions'
import { exportNoteMarkdown, printNote } from '../export/download'
import { useHasQueuedSave } from '../hooks/useNotes'
import { noteIdOf } from '../sync/pending'
import type { Note } from '../types'
import { countChars, countWords, ensureTitleBodyDoc, extractPlainText, toPlainDoc } from '../utils'
import EditorContextMenu from './EditorContextMenu'
import NoteMetaBar from './NoteMetaBar'
import NoteStatusBar from './NoteStatusBar'
import NoteTopBar from './NoteTopBar'
import ToolBar from './ToolBar'
import '../editor.css'

export interface NoteEditorProps {
  note: Note | null
  folders: FolderWithCount[]
  noteTags: Tag[]
  focusMode: boolean
  /** Lista de notas recolhida (ver NoteTopBar). */
  listCollapsed?: boolean
  onToggleList?: () => void
  noteWidth: NoteWidth
  onToggleWidth: () => void
  onChangeContent: (noteId: string, content: JSONContent) => void
  onFlush: (noteId: string) => void
  onMove: (noteId: string, folderId: string | null) => void
  onSetFavorite: (noteId: string, isFavorite: boolean) => void
  onSetPinned: (noteId: string, isPinned: boolean) => void
  onSetShare: (noteId: string, shareToken: string | null) => void
  onSetReminder: (noteId: string, remindAt: Date | null) => void
  onTrash: (noteId: string) => void
  onAddTag: (noteId: string, name: string) => boolean
  onRemoveTag: (noteId: string, tagId: string) => void
  tagSuggestions: (noteId: string, query: string) => Tag[]
  onToggleFocusMode: () => void
  /** Celular: volta para a lista. */
  onBack?: () => void
  /** Botão "Nova nota" quando nenhuma nota está aberta. */
  onCreateNote?: () => void
  /** Conteúdo extra no topo da nota (ex.: tempo do foco no celular). */
  topBarExtra?: React.ReactNode
  /** Botão das tarefas da nota (no topo, junto do lembrete). */
  tasksButton?: React.ReactNode
  emptyText?: string
}

export default function NoteEditor({
  note,
  folders,
  noteTags,
  focusMode,
  listCollapsed,
  onToggleList,
  noteWidth,
  onToggleWidth,
  onChangeContent,
  onFlush,
  onMove,
  onSetFavorite,
  onSetPinned,
  onSetShare,
  onSetReminder,
  onTrash,
  onAddTag,
  onRemoveTag,
  tagSuggestions,
  onToggleFocusMode,
  onBack,
  onCreateNote,
  topBarExtra,
  tasksButton,
  emptyText = 'Selecione uma nota ou crie uma nova.',
}: NoteEditorProps) {
  const mod = useIsMac() ? '⌘' : 'Ctrl'
  // Nota carregada no editor (id + versão do servidor em que o conteúdo se baseia).
  const loaded = useRef<{ id: string; version: number } | null>(null)

  // Área que rola e coluna do texto: ao trocar de nota, volta ao topo e o texto entra
  // com um fade (o editor é o mesmo; só o documento muda).
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const columnRef = useRef<HTMLDivElement | null>(null)

  const callbacks = useRef({ onChangeContent, onFlush })
  useEffect(() => {
    callbacks.current = { onChangeContent, onFlush }
  }, [onChangeContent, onFlush])

  const editor = useEditor({
    extensions: editorExtensions,
    content: note ? ensureTitleBodyDoc(note.content) : '',
    // A ToolBar assina o estado que precisa (useEditorState); o resto do editor não
    // precisa re-renderizar a cada transação (cada tecla, cada movimento do cursor).
    shouldRerenderOnTransaction: false,
    immediatelyRender: false,
    editorProps: {
      attributes: { 'aria-label': 'Conteúdo da nota', 'aria-multiline': 'true', role: 'textbox' },
    },
    onUpdate: ({ editor }) => {
      const id = loaded.current?.id
      // toPlainDoc: sem isso os atributos (títulos, checkboxes, links, imagens) não são salvos.
      if (id) callbacks.current.onChangeContent(id, toPlainDoc(editor.getJSON()))
    },
    onBlur: () => {
      const id = loaded.current?.id
      if (id) callbacks.current.onFlush(id)
    },
  })

  const noteId = note?.id ?? null
  const queuedSave = useHasQueuedSave(noteId)
  const writesInFlight = useIsMutating({
    predicate: (m) => noteId !== null && noteIdOf(m) === noteId,
  })

  useEffect(() => {
    if (!editor || !note) return
    const doc = ensureTitleBodyDoc(note.content)
    const prev = loaded.current

    // Trocou de nota: carrega o documento.
    if (!prev || prev.id !== note.id) {
      loaded.current = { id: note.id, version: note.version }
      editor.commands.setContent(doc, { emitUpdate: false })
      // Sem isso a nota nova abre na altura em que a anterior estava rolada.
      if (scrollRef.current) scrollRef.current.scrollTop = 0
      if (prev) fadeIn(columnRef.current)
      // Nota recém-criada: cursor no título, pronto para digitar.
      const { focusRequest, requestFocus } = useUiStore.getState()
      if (focusRequest === note.id) {
        editor.commands.focus('start')
        requestFocus(null)
      }
      return
    }

    // Mesma nota, mesma versão: o editor já é a fonte do conteúdo. Sem este guard cada
    // tecla voltaria ao editor e o cursor pularia para o fim.
    if (prev.version === note.version) return

    // A versão mudou. Se ainda há escrita local desta nota, espera ela terminar: um
    // conflito, se houver, é resolvido pela fila (query.ts) e cai aqui depois.
    if (queuedSave || writesInFlight > 0) return

    loaded.current = { id: note.id, version: note.version }
    // Nosso próprio save avança a versão sem mudar o texto: nada a fazer. Texto
    // diferente = edição de outro dispositivo; recarrega mantendo o cursor perto.
    if (!deepEqual(editor.getJSON(), doc)) {
      const { from, to } = editor.state.selection
      editor.commands.setContent(doc, { emitUpdate: false })
      const max = editor.state.doc.content.size
      editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) })
    }
  }, [editor, note, queuedSave, writesInFlight])

  const stats = useMemo(() => {
    if (!note) return { words: 0, chars: 0 }
    const text = extractPlainText(note.content)
    return { words: countWords(text), chars: countChars(text) }
  }, [note])

  if (!note) {
    return (
      <div className="hidden h-full flex-1 animate-rise flex-col items-center justify-center gap-3 px-6 text-center md:flex">
        <NotebookPen size={28} className="animate-float text-muted-foreground/50" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">{emptyText}</p>
        {onCreateNote && (
          <button
            type="button"
            onClick={onCreateNote}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-95"
          >
            <Plus size={14} />
            Nova nota
          </button>
        )}
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground/80">
          <span>
            <kbd className="rounded border border-border px-1 font-sans">{mod} Alt N</kbd> nova nota
          </span>
          <span>
            <kbd className="rounded border border-border px-1 font-sans">{mod} K</kbd> buscar e comandos
          </span>
        </p>
      </div>
    )
  }

  const id = note.id

  return (
    // Abrir uma nota: fade no desktop; no celular a nota entra deslizando da direita,
    // como uma tela empilhada sobre a lista.
    <div className="flex h-full w-full min-w-0 flex-1 animate-appear flex-col overflow-hidden bg-background max-md:animate-enter-right">
      <NoteTopBar
        title={note.title}
        folders={folders}
        folderId={note.folderId}
        isFavorite={note.isFavorite}
        isPinned={note.isPinned}
        shareToken={note.shareToken}
        remindAt={isReminderPending(note) ? new Date(note.remindAt!) : null}
        focusMode={focusMode}
        listCollapsed={listCollapsed}
        onToggleList={onToggleList}
        noteWidth={noteWidth}
        onToggleWidth={onToggleWidth}
        onMove={(folderId) => onMove(id, folderId)}
        onToggleFavorite={() => onSetFavorite(id, !note.isFavorite)}
        onTogglePinned={() => onSetPinned(id, !note.isPinned)}
        onSetShare={(token) => onSetShare(id, token)}
        onSetReminder={(date) => onSetReminder(id, date)}
        onTrash={() => onTrash(id)}
        onToggleFocusMode={onToggleFocusMode}
        onExportMarkdown={() => {
          // Do editor (e não do cache): inclui o que acabou de ser digitado.
          const doc = editor ? toPlainDoc(editor.getJSON()) : note.content
          exportNoteMarkdown(doc, {
            tags: noteTags.map((t) => t.name),
            folder: folders.find((f) => f.id === note.folderId)?.name ?? null,
            createdAt: note.createdAt,
            updatedAt: note.updatedAt,
          })
        }}
        onPrint={() => {
          if (editor) void printNote(note.title, editor.getHTML())
        }}
        onBack={onBack}
        extra={topBarExtra}
        tasksButton={tasksButton}
      />

      <ToolBar editor={editor} />

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        {/* Coluna centralizada (largura confortável de leitura) ou a tela toda. */}
        <div
          ref={columnRef}
          className={cn(
            'mx-auto w-full px-4 pb-24 md:px-8',
            focusMode ? 'pt-8' : 'pt-5',
            noteWidth === 'centered' && 'max-w-3xl'
          )}
        >
          {/* key: trocar de nota remonta a barra e zera o campo de tag. */}
          <NoteMetaBar
            key={id}
            updatedAt={note.updatedAt}
            createdAt={note.createdAt}
            tags={noteTags}
            onAddTag={(name) => onAddTag(id, name)}
            onRemoveTag={(tagId) => onRemoveTag(id, tagId)}
            suggestionsFor={(query) => tagSuggestions(id, query)}
          />
          <EditorContextMenu editor={editor}>
            <EditorContent editor={editor} className="text-foreground" />
          </EditorContextMenu>
        </div>
      </div>

      <NoteStatusBar
        wordCount={stats.words}
        charCount={stats.chars}
        focusMode={focusMode}
        onToggleFocusMode={onToggleFocusMode}
      />
    </div>
  )
}

/** Fade curto da coluna do texto ao trocar de nota (o elemento não é recriado). */
function fadeIn(el: HTMLElement | null) {
  if (!el || typeof el.animate !== 'function') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate(
    [
      { opacity: 0, transform: 'translateY(4px)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  )
}
