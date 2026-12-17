'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine'
import {
  draggable,
  dropTargetForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import { MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'

import { ColorDot, ColorSelectionRing } from '@/components/ui/color-dot'
import { confirmAction } from '@/components/ui/confirm-dialog'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { cn } from '@/lib/utils'
import { FOLDER_COLORS, colorClass, folderColorLabel, type FolderColor } from '../colors'
import type { FolderWithCount } from '../types'

interface FolderListProps {
  folders: FolderWithCount[]
  /** Notas ativas por pasta (calculado do cache de notas, sempre atualizado). */
  counts: Map<string, number>
  selectedId: string | null
  onCreate: (name: string, color: FolderColor) => string
  onRename: (id: string, name: string) => void
  onSetColor: (id: string, color: FolderColor) => void
  onDelete: (id: string) => void
  onSelect: (id: string) => void
  onMoveNote: (noteId: string, folderId: string) => void
  onReorder: (ids: string[]) => void
}

type DragData = { type: 'note'; noteId: string } | { type: 'folder'; folderId: string }

function isDragData(data: Record<string | symbol, unknown>): data is DragData {
  return data.type === 'note' || data.type === 'folder'
}

export default function FolderList({
  folders,
  counts,
  selectedId,
  onCreate,
  onRename,
  onSetColor,
  onDelete,
  onSelect,
  onMoveNote,
  onReorder,
}: FolderListProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null)

  function handleCreate() {
    const color = FOLDER_COLORS[folders.length % FOLDER_COLORS.length]
    const id = onCreate('Nova pasta', color)
    setRenamingId(id)
  }

  async function handleDelete(folder: FolderWithCount) {
    const ok = await confirmAction({
      title: `Excluir a pasta "${folder.name}"?`,
      description: 'As notas dela não são apagadas: elas ficam em "Todas as notas", sem pasta.',
      confirmLabel: 'Excluir pasta',
      destructive: true,
    })
    if (ok) onDelete(folder.id)
  }

  function handleDropFolder(sourceId: string, targetId: string) {
    const ids = folders.map((f) => f.id)
    const from = ids.indexOf(sourceId)
    const to = ids.indexOf(targetId)
    if (from === -1 || to === -1 || from === to) return
    ids.splice(from, 1)
    ids.splice(to, 0, sourceId)
    onReorder(ids)
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-xs font-medium text-muted-foreground">Pastas</span>
        <button
          type="button"
          onClick={handleCreate}
          title="Nova pasta"
          aria-label="Nova pasta"
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Plus size={14} />
        </button>
      </div>

      {folders.length === 0 && (
        <p className="px-2 py-1 text-xs text-muted-foreground">Nenhuma pasta ainda.</p>
      )}

      {folders.map((folder) => (
        <FolderRow
          key={folder.id}
          folder={folder}
          count={counts.get(folder.id) ?? 0}
          isSelected={selectedId === folder.id}
          isRenaming={renamingId === folder.id}
          onStartRename={() => setRenamingId(folder.id)}
          onRename={(name) => {
            if (name.trim() && name.trim() !== folder.name) onRename(folder.id, name.trim())
            setRenamingId(null)
          }}
          onCancelRename={() => setRenamingId(null)}
          onSetColor={(color) => onSetColor(folder.id, color)}
          onDelete={() => handleDelete(folder)}
          onSelect={() => onSelect(folder.id)}
          onDropNote={(noteId) => onMoveNote(noteId, folder.id)}
          onDropFolder={(sourceId) => handleDropFolder(sourceId, folder.id)}
        />
      ))}

      {folders.length > 0 && (
        <p className="px-2 pt-1 text-[11px] leading-snug text-muted-foreground/70">
          Arraste uma nota para uma pasta para movê-la.
        </p>
      )}
    </div>
  )
}

interface FolderRowProps {
  folder: FolderWithCount
  count: number
  isSelected: boolean
  isRenaming: boolean
  onStartRename: () => void
  onRename: (name: string) => void
  onCancelRename: () => void
  onSetColor: (color: FolderColor) => void
  onDelete: () => void
  onSelect: () => void
  onDropNote: (noteId: string) => void
  onDropFolder: (folderId: string) => void
}

const FolderRow = memo(function FolderRow({
  folder,
  count,
  isSelected,
  isRenaming,
  onStartRename,
  onRename,
  onCancelRename,
  onSetColor,
  onDelete,
  onSelect,
  onDropNote,
  onDropFolder,
}: FolderRowProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [dropState, setDropState] = useState<'none' | 'note' | 'folder'>('none')
  const [dragging, setDragging] = useState(false)
  const [draft, setDraft] = useState(folder.name)

  // Callbacks em ref: o registro de drag-and-drop não precisa ser refeito a cada render.
  const handlers = useRef({ onDropNote, onDropFolder })
  useEffect(() => {
    handlers.current = { onDropNote, onDropFolder }
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return

    return combine(
      draggable({
        element: el,
        getInitialData: () => ({ type: 'folder', folderId: folder.id }),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => {
          const data = source.data
          if (!isDragData(data)) return false
          return data.type === 'note' || data.folderId !== folder.id
        },
        onDragEnter: ({ source }) =>
          setDropState(isDragData(source.data) ? source.data.type : 'none'),
        onDragLeave: () => setDropState('none'),
        onDrop: ({ source }) => {
          setDropState('none')
          const data = source.data
          if (!isDragData(data)) return
          if (data.type === 'note') handlers.current.onDropNote(data.noteId)
          else handlers.current.onDropFolder(data.folderId)
        },
      })
    )
  }, [folder.id])

  // Os mesmos itens no menu "…" e no botão direito.
  const menuItems = (
    <>
          <MenuItem
            onClick={() => {
              setDraft(folder.name)
              onStartRename()
            }}
          >
            <Pencil />
            Renomear
          </MenuItem>
          <MenuSeparator />
          <MenuLabel>Cor</MenuLabel>
          <div className="grid grid-cols-8 gap-1 px-2 py-1.5">
            {FOLDER_COLORS.map((color) => (
              <MenuItem
                key={color}
                aria-label={folderColorLabel[color]}
                title={folderColorLabel[color]}
                // Fica aberto: dá para experimentar as cores e ver a pasta mudar.
                closeOnClick={false}
                onClick={() => onSetColor(color)}
                className="justify-center p-1"
              >
                <span className="relative inline-flex size-4 items-center justify-center">
                  {folder.color === color && <ColorSelectionRing id={`folder-color-${folder.id}`} />}
                  <span className={cn('size-3 rounded-full transition-transform duration-150 hover:scale-125 active:scale-90', colorClass(color))} />
                </span>
              </MenuItem>
            ))}
          </div>
          <MenuSeparator />
          <MenuItem destructive onClick={onDelete}>
            <Trash2 />
            Excluir pasta
          </MenuItem>
    </>
  )

  return (
    <ContextMenu>
    <ContextMenuTrigger>
    <div
      ref={ref}
      className={cn(
        'group flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted',
        isSelected && 'bg-muted',
        dragging && 'opacity-50',
        dropState === 'note' && 'bg-primary/15 ring-1 ring-primary/60',
        dropState === 'folder' && 'shadow-[inset_0_2px_0_0_var(--color-primary)]'
      )}
    >
      <ColorDot color={colorClass(folder.color)} />

      {isRenaming ? (
        <input
          autoFocus
          aria-label="Nome da pasta"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => onRename(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onRename(draft)
            if (e.key === 'Escape') {
              setDraft(folder.name)
              onCancelRename()
            }
          }}
          maxLength={120}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={onSelect}
          onDoubleClick={() => {
            setDraft(folder.name)
            onStartRename()
          }}
          onKeyDown={(e) => {
            if (e.key === 'F2') {
              e.preventDefault()
              setDraft(folder.name)
              onStartRename()
            }
          }}
          className="min-w-0 flex-1 truncate text-left text-foreground"
        >
          {folder.name}
        </button>
      )}

      <span className="text-xs text-muted-foreground tabular-nums group-focus-within:hidden group-hover:hidden">
        {count}
      </span>

      <Menu>
        <MenuTrigger
          aria-label={`Opções da pasta ${folder.name}`}
          className="hidden rounded p-0.5 text-muted-foreground group-focus-within:inline-flex group-hover:inline-flex hover:text-foreground data-popup-open:inline-flex"
        >
          <MoreHorizontal size={14} />
        </MenuTrigger>
        <MenuContent>{menuItems}</MenuContent>
      </Menu>
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent>{menuItems}</ContextMenuContent>
    </ContextMenu>
  )
})
