'use client'

import { useRef } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Columns2,
  Highlighter,
  ImagePlus,
  Italic,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Redo,
  Strikethrough,
  Underline,
  Undo,
  type LucideIcon,
} from 'lucide-react'

import { NativeSelect } from '@/components/ui/native-select'
import { ACCEPTED_IMAGE_TYPES } from '@/features/images/constants'
import { insertImages } from '@/features/images/editor'
import { insertColumns, isInColumns, unwrapColumns } from '../extensions/columns'
import { getButtonClass, getStatelessButtonClass } from '../styles'
import LinkPopover from './LinkPopover'

interface ToolBarProps {
  editor: Editor | null
}

function Divider() {
  return <div aria-hidden="true" className="mx-1 my-1 w-px self-stretch bg-border" />
}

const blockOptions = [
  { value: 'paragraph', label: 'Texto' },
  { value: 'h1', label: 'Título 1' },
  { value: 'h2', label: 'Título 2' },
  { value: 'h3', label: 'Título 3' },
]

type ToggleKey =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'highlight'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'codeBlock'
  | 'callout'

const marks: { key: ToggleKey; title: string; icon: LucideIcon; run: (e: Editor) => void }[] = [
  { key: 'bold', title: 'Negrito', icon: Bold, run: (e) => e.chain().focus().toggleBold().run() },
  { key: 'italic', title: 'Itálico', icon: Italic, run: (e) => e.chain().focus().toggleItalic().run() },
  { key: 'underline', title: 'Sublinhado', icon: Underline, run: (e) => e.chain().focus().toggleUnderline().run() },
  { key: 'strike', title: 'Tachado', icon: Strikethrough, run: (e) => e.chain().focus().toggleStrike().run() },
  { key: 'highlight', title: 'Marca-texto', icon: Highlighter, run: (e) => e.chain().focus().toggleHighlight().run() },
]

const blocks: { key: ToggleKey; title: string; icon: LucideIcon; run: (e: Editor) => void }[] = [
  { key: 'bulletList', title: 'Lista com marcador', icon: List, run: (e) => e.chain().focus().toggleBulletList().run() },
  { key: 'orderedList', title: 'Lista numerada', icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run() },
  { key: 'taskList', title: 'Checklist', icon: ListChecks, run: (e) => e.chain().focus().toggleTaskList().run() },
  { key: 'blockquote', title: 'Citação', icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run() },
  { key: 'codeBlock', title: 'Bloco de código', icon: Code, run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { key: 'callout', title: 'Destaque (callout)', icon: Lightbulb, run: (e) => e.chain().focus().toggleWrap('callout').run() },
]

const aligns = [
  { value: 'left', title: 'Alinhar à esquerda', icon: AlignLeft },
  { value: 'center', title: 'Centralizar', icon: AlignCenter },
  { value: 'right', title: 'Alinhar à direita', icon: AlignRight },
  { value: 'justify', title: 'Justificar', icon: AlignJustify },
] as const

/**
 * Barra de formatação. Lê o estado do editor com `useEditorState`: re-renderiza só
 * quando algo que ela mostra muda (negrito ativo, desfazer disponível…), e não a cada
 * transação como antes.
 */
export default function ToolBar({ editor }: ToolBarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null
      const active = Object.fromEntries(
        [...marks, ...blocks].map((item) => [item.key, e.isActive(item.key)])
      ) as Record<ToggleKey, boolean>
      return {
        active,
        link: e.isActive('link'),
        align: aligns.find((a) => e.isActive({ textAlign: a.value }))?.value ?? null,
        block: e.isActive('heading', { level: 1 })
          ? 'h1'
          : e.isActive('heading', { level: 2 })
            ? 'h2'
            : e.isActive('heading', { level: 3 })
              ? 'h3'
              : 'paragraph',
        inColumns: isInColumns(e),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      }
    },
  })

  if (!editor || !state) return null

  function setBlock(value: string) {
    const chain = editor!.chain().focus()
    if (value === 'paragraph') chain.setParagraph().run()
    else chain.toggleHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 }).run()
  }

  return (
    <div
      role="toolbar"
      aria-label="Formatação"
      className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-background px-3 py-1.5"
    >
      <button
        type="button"
        title="Desfazer"
        aria-label="Desfazer"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!state.canUndo}
        className={getStatelessButtonClass()}
      >
        <Undo size={16} />
      </button>
      <button
        type="button"
        title="Refazer"
        aria-label="Refazer"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!state.canRedo}
        className={getStatelessButtonClass()}
      >
        <Redo size={16} />
      </button>

      <Divider />

      <NativeSelect
        compact
        value={state.block}
        onChange={(e) => setBlock(e.target.value)}
        aria-label="Tipo de bloco"
        className="rounded bg-transparent py-1 pl-1.5 text-sm text-foreground outline-none hover:bg-muted"
      >
        {blockOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>

      <Divider />

      {marks.map(({ key, title, icon: Icon, run }) => (
        <button
          key={key}
          type="button"
          title={title}
          aria-label={title}
          aria-pressed={state.active[key]}
          onClick={() => run(editor)}
          className={getButtonClass(state.active[key])}
        >
          <Icon size={16} />
        </button>
      ))}
      <LinkPopover editor={editor} isActive={state.link} />

      <Divider />

      {blocks.map(({ key, title, icon: Icon, run }) => (
        <button
          key={key}
          type="button"
          title={title}
          aria-label={title}
          aria-pressed={state.active[key]}
          onClick={() => run(editor)}
          className={getButtonClass(state.active[key])}
        >
          <Icon size={16} />
        </button>
      ))}

      <ImageButton editor={editor} />
      <button
        type="button"
        title={state.inColumns ? 'Desfazer colunas' : 'Colunas (ex.: imagem de um lado, texto do outro)'}
        aria-label={state.inColumns ? 'Desfazer colunas' : 'Inserir colunas'}
        aria-pressed={state.inColumns}
        onClick={() => (state.inColumns ? unwrapColumns(editor) : insertColumns(editor))}
        className={getButtonClass(state.inColumns)}
      >
        <Columns2 size={16} />
      </button>

      <Divider />

      {aligns.map(({ value, title, icon: Icon }) => (
        <button
          key={value}
          type="button"
          title={title}
          aria-label={title}
          aria-pressed={state.align === value}
          onClick={() => editor.chain().focus().setTextAlign(value).run()}
          className={getButtonClass(state.align === value)}
        >
          <Icon size={16} />
        </button>
      ))}
    </div>
  )
}

/** Botão "Imagem": abre o seletor de arquivos (no celular, galeria ou câmera). */
function ImageButton({ editor }: { editor: Editor }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        title="Imagem (também dá para colar ou arrastar)"
        aria-label="Inserir imagem"
        onClick={() => input.current?.click()}
        className={getStatelessButtonClass()}
      >
        <ImagePlus size={16} />
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(',')}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length > 0) insertImages(editor, files)
        }}
      />
    </>
  )
}
