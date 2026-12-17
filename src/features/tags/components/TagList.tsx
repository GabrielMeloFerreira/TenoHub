'use client'

import { useState } from 'react'
import { Hash, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { cn } from '@/lib/utils'
import type { Tag } from '../types'

interface TagListProps {
  tags: Tag[]
  counts: Map<string, number>
  selectedId: string | null
  onSelect: (id: string) => void
  /** Devolve mensagem de erro, ou null se deu certo. */
  onRename: (id: string, name: string) => string | null
  onDelete: (id: string) => void
}

/** Tags na barra lateral: filtrar a lista por tag, renomear e excluir. */
export default function TagList({ tags, counts, selectedId, onSelect, onRename, onDelete }: TagListProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (tags.length === 0) return null

  function startRename(tag: Tag) {
    setRenamingId(tag.id)
    setDraft(tag.name)
    setError(null)
  }

  function commit(tag: Tag) {
    if (draft.trim() === tag.name) {
      setRenamingId(null)
      return
    }
    const message = onRename(tag.id, draft)
    if (message) {
      setError(message)
      return
    }
    setRenamingId(null)
  }

  function handleDelete(tag: Tag) {
    const count = counts.get(tag.id) ?? 0
    const detail = count > 0 ? ` Ela será removida de ${count} ${count === 1 ? 'nota' : 'notas'}.` : ''
    void confirmAction({
      title: `Excluir a tag #${tag.name}?`,
      description: `${detail.trim() || 'Nenhuma nota usa esta tag.'} As notas não são apagadas.`,
      confirmLabel: 'Excluir tag',
      destructive: true,
    }).then((ok) => ok && onDelete(tag.id))
  }

  return (
    <div className="flex flex-col gap-0.5">
      <span className="px-2 py-1 text-xs font-medium text-muted-foreground">Tags</span>

      {tags.map((tag) => (
        <div key={tag.id}>
          <ContextMenu>
          <ContextMenuTrigger>
          <div
            className={cn(
              'group flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted',
              selectedId === tag.id && 'bg-muted'
            )}
          >
            <Hash size={13} className="shrink-0 text-muted-foreground" />

            {renamingId === tag.id ? (
              <input
                autoFocus
                aria-label="Nome da tag"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  setError(null)
                }}
                onBlur={() => commit(tag)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit(tag)
                  if (e.key === 'Escape') setRenamingId(null)
                }}
                maxLength={41}
                className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => onSelect(tag.id)}
                onKeyDown={(e) => {
                  if (e.key === 'F2') {
                    e.preventDefault()
                    startRename(tag)
                  }
                }}
                className="min-w-0 flex-1 truncate text-left text-foreground"
              >
                {tag.name}
              </button>
            )}

            <span className="text-xs text-muted-foreground tabular-nums group-focus-within:hidden group-hover:hidden">
              {counts.get(tag.id) ?? 0}
            </span>

            <Menu>
              <MenuTrigger
                aria-label={`Opções da tag ${tag.name}`}
                className="hidden rounded p-0.5 text-muted-foreground group-focus-within:inline-flex group-hover:inline-flex hover:text-foreground data-popup-open:inline-flex"
              >
                <MoreHorizontal size={14} />
              </MenuTrigger>
              <MenuContent>
                <MenuItem onClick={() => startRename(tag)}>
                  <Pencil />
                  Renomear
                </MenuItem>
                <MenuSeparator />
                <MenuItem destructive onClick={() => handleDelete(tag)}>
                  <Trash2 />
                  Excluir tag
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <MenuItem onClick={() => onSelect(tag.id)}>
              <Hash />
              Ver notas com a tag
            </MenuItem>
            <MenuItem onClick={() => startRename(tag)}>
              <Pencil />
              Renomear
            </MenuItem>
            <MenuSeparator />
            <MenuItem destructive onClick={() => handleDelete(tag)}>
              <Trash2 />
              Excluir tag
            </MenuItem>
          </ContextMenuContent>
          </ContextMenu>
          {renamingId === tag.id && error && (
            <p role="alert" className="px-2 pb-1 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}
