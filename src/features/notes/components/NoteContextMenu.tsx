'use client'

import { createContext, useContext } from 'react'
import { Check, ExternalLink, FolderInput, FolderX, Link2, Pin, PinOff, Star, StarOff, Trash2 } from 'lucide-react'

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { MenuItem, MenuSeparator, MenuSubContent, MenuSubmenu, MenuSubmenuTrigger } from '@/components/ui/menu'
import { colorClass } from '@/features/folders/colors'
import type { FolderWithCount } from '@/features/folders/types'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import type { Note } from '../types'

/** Ações sobre notas que o menu do botão direito usa (vêm do AppShell). */
export type NoteActions = {
  folders: FolderWithCount[]
  open: (id: string) => void
  setPinned: (id: string, pinned: boolean) => void
  setFavorite: (id: string, favorite: boolean) => void
  move: (id: string, folderId: string | null) => void
  trash: (id: string) => void
}

const NoteActionsContext = createContext<NoteActions | null>(null)
export const NoteActionsProvider = NoteActionsContext.Provider

/** Menu do botão direito de uma nota da lista. Sem o provider, só o conteúdo. */
export default function NoteContextMenu({ note, children }: { note: Note; children: React.ReactNode }) {
  const actions = useContext(NoteActionsContext)
  if (!actions) return children

  return (
    <ContextMenu>
      <ContextMenuTrigger>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <MenuItem onClick={() => actions.open(note.id)}>
          <ExternalLink />
          Abrir
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => actions.setPinned(note.id, !note.isPinned)}>
          {note.isPinned ? <PinOff /> : <Pin />}
          {note.isPinned ? 'Desafixar do topo' : 'Fixar no topo'}
        </MenuItem>
        <MenuItem onClick={() => actions.setFavorite(note.id, !note.isFavorite)}>
          {note.isFavorite ? <StarOff /> : <Star />}
          {note.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
        </MenuItem>
        <MenuSubmenu>
          <MenuSubmenuTrigger>
            <FolderInput />
            Mover para pasta
          </MenuSubmenuTrigger>
          <MenuSubContent>
            <MenuItem disabled={note.folderId === null} onClick={() => actions.move(note.id, null)}>
              <FolderX />
              Sem pasta
              {note.folderId === null && <Check className="ml-auto" />}
            </MenuItem>
            {actions.folders.length > 0 && <MenuSeparator />}
            {actions.folders.map((folder) => (
              <MenuItem
                key={folder.id}
                disabled={note.folderId === folder.id}
                onClick={() => actions.move(note.id, folder.id)}
              >
                <span className={cn('size-2 shrink-0 rounded-full', colorClass(folder.color))} />
                <span className="truncate">{folder.name}</span>
                {note.folderId === folder.id && <Check className="ml-auto" />}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSubmenu>
        {note.shareToken && (
          <MenuItem
            onClick={() => {
              const url = `${window.location.origin}/s/${note.shareToken}`
              navigator.clipboard.writeText(url).then(
                () => toast('Link copiado'),
                () => toast('Não foi possível copiar o link', { type: 'error' })
              )
            }}
          >
            <Link2 />
            Copiar link compartilhado
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem destructive onClick={() => actions.trash(note.id)}>
          <Trash2 />
          Mover para a lixeira
        </MenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
