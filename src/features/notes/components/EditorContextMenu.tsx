'use client'

import type { Editor } from '@tiptap/react'
import {
  Bold,
  ClipboardPaste,
  Code,
  Copy,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Lightbulb,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Scissors,
  SquareDashedMousePointer,
  Strikethrough,
  TextCursorInput,
  Underline,
  WandSparkles,
} from 'lucide-react'

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { MenuItem, MenuSeparator, MenuSubContent, MenuSubmenu, MenuSubmenuTrigger } from '@/components/ui/menu'
import { modKey, readClipboard } from '@/lib/clipboard'
import { toast } from '@/lib/toast'

/** Atalho à direita do item do menu. */
function Shortcut({ keys }: { keys: string }) {
  return <span className="ml-auto pl-4 text-[11px] text-muted-foreground">{keys}</span>
}

/**
 * Botão direito dentro da nota: recortar/copiar/colar, formatar a seleção e transformar
 * o bloco. Com Shift, abre o menu do navegador (ex.: correção ortográfica).
 */
export default function EditorContextMenu({ editor, children }: { editor: Editor | null; children: React.ReactNode }) {
  if (!editor) return children
  const mod = modKey()

  // O menu tira o foco do editor; cada ação devolve o foco (e a seleção) antes de agir.
  const clipboard = (command: 'cut' | 'copy') => () => {
    editor.commands.focus()
    if (!document.execCommand(command)) toast(`Use ${mod} ${command === 'cut' ? 'X' : 'C'}`)
  }

  async function paste(plain: boolean) {
    const clip = await readClipboard()
    editor!.commands.focus()
    if (!clip) {
      toast('O navegador não deixou colar por aqui', { description: `Use ${mod} V.` })
      return
    }
    if (!plain && clip.html) editor!.view.pasteHTML(clip.html)
    else editor!.view.pasteText(clip.text)
  }

  const run = (fn: (e: Editor) => void) => () => fn(editor)
  const hasSelection = !editor.state.selection.empty

  return (
    <ContextMenu>
      <ContextMenuTrigger
        // Shift + botão direito: menu do navegador (o do app não abre).
        onContextMenuCapture={(e) => {
          if (e.shiftKey) e.stopPropagation()
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        <MenuItem disabled={!hasSelection} onClick={clipboard('cut')}>
          <Scissors />
          Recortar
          <Shortcut keys={`${mod} X`} />
        </MenuItem>
        <MenuItem disabled={!hasSelection} onClick={clipboard('copy')}>
          <Copy />
          Copiar
          <Shortcut keys={`${mod} C`} />
        </MenuItem>
        <MenuItem onClick={() => void paste(false)}>
          <ClipboardPaste />
          Colar
          <Shortcut keys={`${mod} V`} />
        </MenuItem>
        <MenuItem onClick={() => void paste(true)}>
          <TextCursorInput />
          Colar sem formatação
          <Shortcut keys={`${mod} ⇧ V`} />
        </MenuItem>
        <MenuItem onClick={run((e) => e.chain().focus().selectAll().run())}>
          <SquareDashedMousePointer />
          Selecionar tudo
          <Shortcut keys={`${mod} A`} />
        </MenuItem>

        {hasSelection && (
          <>
            <MenuSeparator />
            <MenuItem onClick={run((e) => e.chain().focus().toggleBold().run())}>
              <Bold />
              Negrito
              <Shortcut keys={`${mod} B`} />
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleItalic().run())}>
              <Italic />
              Itálico
              <Shortcut keys={`${mod} I`} />
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleUnderline().run())}>
              <Underline />
              Sublinhado
              <Shortcut keys={`${mod} U`} />
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleStrike().run())}>
              <Strikethrough />
              Tachado
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleHighlight().run())}>
              <Highlighter />
              Marca-texto
            </MenuItem>
          </>
        )}

        <MenuSeparator />
        <MenuSubmenu>
          <MenuSubmenuTrigger>
            <WandSparkles />
            Transformar em
          </MenuSubmenuTrigger>
          <MenuSubContent>
            <MenuItem onClick={run((e) => e.chain().focus().setParagraph().run())}>
              <Pilcrow />
              Texto
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleHeading({ level: 1 }).run())}>
              <Heading1 />
              Título 1
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleHeading({ level: 2 }).run())}>
              <Heading2 />
              Título 2
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleHeading({ level: 3 }).run())}>
              <Heading3 />
              Título 3
            </MenuItem>
            <MenuSeparator />
            <MenuItem onClick={run((e) => e.chain().focus().toggleBulletList().run())}>
              <List />
              Lista com marcador
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleOrderedList().run())}>
              <ListOrdered />
              Lista numerada
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleTaskList().run())}>
              <ListChecks />
              Checklist
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleBlockquote().run())}>
              <Quote />
              Citação
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleCodeBlock().run())}>
              <Code />
              Bloco de código
            </MenuItem>
            <MenuItem onClick={run((e) => e.chain().focus().toggleWrap('callout').run())}>
              <Lightbulb />
              Destaque
            </MenuItem>
          </MenuSubContent>
        </MenuSubmenu>
        <MenuItem onClick={run((e) => e.chain().focus().setHorizontalRule().run())}>
          <Minus />
          Inserir linha divisória
        </MenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
