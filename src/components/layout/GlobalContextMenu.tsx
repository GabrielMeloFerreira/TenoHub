'use client'

import { useEffect, useMemo, useState } from 'react'
import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import {
  Calendar,
  CalendarPlus,
  CheckSquare,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FilePlus,
  Link2,
  ListPlus,
  Moon,
  NotebookText,
  PanelLeft,
  Scissors,
  Search,
  Settings,
  SquareDashedMousePointer,
  Sun,
} from 'lucide-react'

import { MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu'
import { copyText, modKey, readClipboard } from '@/lib/clipboard'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export type GlobalMenuActions = {
  newNote: () => void
  newTask: () => void
  newEvent: () => void
  search: () => void
  go: (view: 'notes' | 'tasks' | 'calendar' | 'settings') => void
  toggleSidebar: () => void
  sidebarOpen: boolean
  toggleTheme: () => void
  dark: boolean
}

type TextField = HTMLInputElement | HTMLTextAreaElement
type Opened = { x: number; y: number; field: TextField | null; href: string | null; selection: string }

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', ''])

function textFieldOf(target: HTMLElement): TextField | null {
  const el = target.closest('input, textarea') as TextField | null
  if (!el) return null
  if (el instanceof HTMLInputElement && !TEXT_INPUT_TYPES.has(el.type)) return null
  return el
}

/**
 * Menu do botão direito do app nos lugares que não têm um menu próprio (áreas vazias,
 * cabeçalhos, barra lateral), em campos de texto e em links. Os menus próprios (nota,
 * tarefa, pasta, dia do calendário, editor) chegam antes e impedem este. Shift + botão
 * direito abre o menu do navegador.
 */
export default function GlobalContextMenu({ actions }: { actions: GlobalMenuActions }) {
  const [opened, setOpened] = useState<Opened | null>(null)

  useEffect(() => {
    function onContextMenu(e: MouseEvent) {
      if (e.defaultPrevented || e.shiftKey) return
      const target = e.target as HTMLElement | null
      if (!target || target.closest('[data-native-context-menu]')) return
      e.preventDefault()
      const link = target.closest('a[href]') as HTMLAnchorElement | null
      setOpened({
        x: e.clientX,
        y: e.clientY,
        field: textFieldOf(target),
        href: link?.href ?? null,
        selection: window.getSelection()?.toString() ?? '',
      })
    }
    document.addEventListener('contextmenu', onContextMenu)
    return () => document.removeEventListener('contextmenu', onContextMenu)
  }, [])

  // Ponto do clique como "elemento" de referência do menu.
  const anchor = useMemo(
    () =>
      opened && {
        getBoundingClientRect: () => DOMRect.fromRect({ x: opened.x, y: opened.y, width: 0, height: 0 }),
      },
    [opened]
  )

  const mod = modKey()
  const field = opened?.field ?? null
  const fieldSelection = field ? (field.value ?? '').slice(field.selectionStart ?? 0, field.selectionEnd ?? 0) : ''
  const editable = field ? !field.readOnly && !field.disabled : false
  const close = () => setOpened(null)

  async function fieldPaste() {
    const clip = await readClipboard()
    if (!field) return
    field.focus()
    // insertText respeita desfazer (Ctrl Z) e avisa o React como uma digitação.
    if (!clip || !document.execCommand('insertText', false, clip.text)) {
      toast('O navegador não deixou colar por aqui', { description: `Use ${mod} V.` })
    }
  }

  return (
    <MenuPrimitive.Root open={opened !== null} onOpenChange={(open) => !open && close()} modal={false}>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Positioner anchor={anchor} side="bottom" align="start" sideOffset={2} className="z-[100] outline-none">
          <MenuPrimitive.Popup
            className={cn(
              'min-w-52 origin-(--transform-origin) rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none',
              'transition-[transform,opacity] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0'
            )}
          >
            {field ? (
              <>
                <MenuItem
                  disabled={!editable || !fieldSelection}
                  onClick={() => {
                    field.focus()
                    document.execCommand('cut')
                  }}
                >
                  <Scissors />
                  Recortar
                  <Keys>{mod} X</Keys>
                </MenuItem>
                <MenuItem disabled={!fieldSelection} onClick={() => void copyText(fieldSelection)}>
                  <Copy />
                  Copiar
                  <Keys>{mod} C</Keys>
                </MenuItem>
                <MenuItem disabled={!editable} onClick={() => void fieldPaste()}>
                  <ClipboardPaste />
                  Colar
                  <Keys>{mod} V</Keys>
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  onClick={() => {
                    field.focus()
                    field.select()
                  }}
                >
                  <SquareDashedMousePointer />
                  Selecionar tudo
                  <Keys>{mod} A</Keys>
                </MenuItem>
              </>
            ) : (
              <>
                {opened?.href && (
                  <>
                    <MenuItem onClick={() => window.open(opened.href!, '_blank', 'noopener,noreferrer')}>
                      <ExternalLink />
                      Abrir link em nova aba
                    </MenuItem>
                    <MenuItem
                      onClick={() => void copyText(opened.href!).then((ok) => toast(ok ? 'Link copiado' : 'Não foi possível copiar'))}
                    >
                      <Link2 />
                      Copiar link
                    </MenuItem>
                    <MenuSeparator />
                  </>
                )}
                {opened?.selection && (
                  <>
                    <MenuItem onClick={() => void copyText(opened.selection)}>
                      <Copy />
                      Copiar
                      <Keys>{mod} C</Keys>
                    </MenuItem>
                    <MenuSeparator />
                  </>
                )}
                <MenuLabel>Criar</MenuLabel>
                <MenuItem onClick={actions.newNote}>
                  <FilePlus />
                  Nova nota
                  <Keys>{mod} Alt N</Keys>
                </MenuItem>
                <MenuItem onClick={actions.newTask}>
                  <ListPlus />
                  Nova tarefa
                </MenuItem>
                <MenuItem onClick={actions.newEvent}>
                  <CalendarPlus />
                  Novo evento
                </MenuItem>
                <MenuSeparator />
                <MenuItem onClick={actions.search}>
                  <Search />
                  Buscar em tudo…
                  <Keys>{mod} K</Keys>
                </MenuItem>
                <MenuLabel>Ir para</MenuLabel>
                <MenuItem onClick={() => actions.go('notes')}>
                  <NotebookText />
                  Notas
                </MenuItem>
                <MenuItem onClick={() => actions.go('tasks')}>
                  <CheckSquare />
                  Tarefas
                </MenuItem>
                <MenuItem onClick={() => actions.go('calendar')}>
                  <Calendar />
                  Calendário
                </MenuItem>
                <MenuItem onClick={() => actions.go('settings')}>
                  <Settings />
                  Configurações
                </MenuItem>
                <MenuSeparator />
                <MenuItem onClick={actions.toggleSidebar}>
                  <PanelLeft />
                  {actions.sidebarOpen ? 'Esconder a barra lateral' : 'Mostrar a barra lateral'}
                  <Keys>{mod} B</Keys>
                </MenuItem>
                <MenuItem onClick={actions.toggleTheme}>
                  {actions.dark ? <Sun /> : <Moon />}
                  {actions.dark ? 'Tema claro' : 'Tema escuro'}
                </MenuItem>
              </>
            )}
            <p className="mt-1 border-t border-border px-2 pt-1.5 pb-0.5 text-[10px] text-muted-foreground/80">
              Shift + botão direito: menu do navegador
            </p>
          </MenuPrimitive.Popup>
        </MenuPrimitive.Positioner>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  )
}

function Keys({ children }: { children: React.ReactNode }) {
  return <span className="ml-auto pl-4 text-[11px] text-muted-foreground">{children}</span>
}
