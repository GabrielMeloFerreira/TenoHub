'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine'
import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter'
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'

import { ColorDot, ColorSelectionRing } from '@/components/ui/color-dot'
import { confirmAction } from '@/components/ui/confirm-dialog'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { FOLDER_COLORS, folderColorLabel } from '@/features/folders/colors'
import { isReminderPending } from '@/features/reminders/model'
import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import type { NewTaskInput } from '../hooks/useTasks'
import { byBoardOrder, orderAtEnd, orderBetween, STATUS_META } from '../model'
import type { ColumnPatch, UpdateTaskVars } from '../query'
import type { Task, TaskColumn, TaskStatus } from '../types'
import TaskContextMenu from './TaskContextMenu'
import { ChecklistProgress, columnColor, DueChip, FocusTime, PriorityFlag, ReminderChip, RepeatBadge, TaskTitle } from './TaskBits'

type CardData = { type: 'task-card'; taskId: string; columnId: string; edge: 'top' | 'bottom' }
type ColumnData = { type: 'task-column'; columnId: string }

interface BoardViewProps {
  tasks: Task[]
  columns: TaskColumn[]
  noteTitles: Map<string, string>
  onOpen: (id: string) => void
  onUpdate: (vars: UpdateTaskVars, origin?: { x: number; y: number }) => void
  onCreate: (input: NewTaskInput) => void
  onCreateColumn: (name: string, category: TaskStatus) => void
  onUpdateColumn: (id: string, patch: ColumnPatch) => void
  onDeleteColumn: (id: string, moveTo: string) => void
}

/**
 * Quadro no estilo Planner/ClickUp: colunas criadas pelo usuário, arraste os cartões
 * entre elas e para reordenar. Cada coluna tem um tipo (a fazer / em andamento /
 * concluída) que decide o status das tarefas que entram nela.
 */
export default function BoardView({
  tasks,
  columns,
  noteTitles,
  onOpen,
  onUpdate,
  onCreate,
  onCreateColumn,
  onUpdateColumn,
  onDeleteColumn,
}: BoardViewProps) {
  const byColumn = useMemo(() => {
    const map = new Map<string, Task[]>(columns.map((c) => [c.id, []]))
    for (const task of tasks) {
      const id =
        task.columnId && map.has(task.columnId)
          ? task.columnId
          : (columns.find((c) => c.category === task.status) ?? columns[0])?.id
      if (id) map.get(id)!.push(task)
    }
    for (const list of map.values()) list.sort(byBoardOrder)
    return map
  }, [tasks, columns])

  const latest = useRef({ byColumn, onUpdate })
  useEffect(() => {
    latest.current = { byColumn, onUpdate }
  })

  // Ao soltar: coluna + posição, gravadas numa escrita só (o status vem da coluna).
  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => source.data.type === 'task',
      onDrop: ({ source, location }) => {
        const taskId = source.data.taskId as string
        const targets = location.current.dropTargets.map((t) => t.data as CardData | ColumnData)
        const card = targets.find((t): t is CardData => t.type === 'task-card')
        const column = targets.find((t): t is ColumnData => t.type === 'task-column')
        const columnId = card?.columnId ?? column?.columnId
        if (!columnId) return

        const list = (latest.current.byColumn.get(columnId) ?? []).filter((t) => t.id !== taskId)
        let sortOrder: number
        if (card) {
          const index = list.findIndex((t) => t.id === card.taskId)
          const insertAt = card.edge === 'top' ? index : index + 1
          sortOrder = orderBetween(list[insertAt - 1]?.sortOrder, list[insertAt]?.sortOrder)
        } else {
          sortOrder = orderAtEnd(list)
        }
        const { input } = location.current
        latest.current.onUpdate({ id: taskId, columnId, sortOrder }, { x: input.clientX, y: input.clientY })
      },
    })
  }, [])

  function move(column: TaskColumn, dir: -1 | 1) {
    const index = columns.findIndex((c) => c.id === column.id)
    const neighbor = columns[index + dir]
    if (!neighbor) return
    const after = columns[index + dir * 2]
    const position =
      dir === -1
        ? orderBetween(after?.position, neighbor.position)
        : orderBetween(neighbor.position, after?.position)
    onUpdateColumn(column.id, { position })
  }

  return (
    <div ref={staggerRef} data-entering="" className="stagger flex h-full snap-x gap-4 overflow-x-auto px-4 pb-4 md:px-6">
      {columns.map((column, i) => (
        <BoardColumn
          key={column.id}
          column={column}
          tasks={byColumn.get(column.id) ?? []}
          noteTitles={noteTitles}
          isFirst={i === 0}
          isLast={i === columns.length - 1}
          otherColumns={columns.filter((c) => c.id !== column.id)}
          onOpen={onOpen}
          onCreate={(title) => onCreate({ title, columnId: column.id })}
          onRename={(name) => onUpdateColumn(column.id, { name })}
          onSetColor={(color) => onUpdateColumn(column.id, { color })}
          onSetCategory={(category) => onUpdateColumn(column.id, { category })}
          onMove={(dir) => move(column, dir)}
          onDelete={(moveTo) => onDeleteColumn(column.id, moveTo)}
        />
      ))}
      <NewColumn onCreate={onCreateColumn} />
    </div>
  )
}

function BoardColumn({
  column,
  tasks,
  noteTitles,
  isFirst,
  isLast,
  otherColumns,
  onOpen,
  onCreate,
  onRename,
  onSetColor,
  onSetCategory,
  onMove,
  onDelete,
}: {
  column: TaskColumn
  tasks: Task[]
  noteTitles: Map<string, string>
  isFirst: boolean
  isLast: boolean
  otherColumns: TaskColumn[]
  onOpen: (id: string) => void
  onCreate: (title: string) => void
  onRename: (name: string) => void
  onSetColor: (color: string) => void
  onSetCategory: (category: TaskStatus) => void
  onMove: (dir: -1 | 1) => void
  onDelete: (moveTo: string) => void
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [over, setOver] = useState(false)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(column.name)
  const color = columnColor(column.color)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    return dropTargetForElements({
      element: el,
      getData: () => ({ type: 'task-column', columnId: column.id }) satisfies ColumnData,
      canDrop: ({ source }) => source.data.type === 'task',
      onDragEnter: () => setOver(true),
      onDragLeave: () => setOver(false),
      onDrop: () => setOver(false),
    })
  }, [column.id])

  function commit() {
    if (draft.trim()) onCreate(draft.trim())
    setDraft('')
  }

  function commitRename() {
    if (name.trim() && name.trim() !== column.name) onRename(name.trim())
    else setName(column.name)
    setRenaming(false)
  }

  function handleDelete() {
    const target = otherColumns.find((c) => c.category === column.category) ?? otherColumns[0]
    if (!target) return
    const detail = tasks.length
      ? ` As ${tasks.length} tarefas dela vão para “${target.name}”.`
      : ''
    void confirmAction({
      title: `Excluir a coluna “${column.name}”?`,
      description: detail.trim() || 'A coluna está vazia.',
      confirmLabel: 'Excluir coluna',
      destructive: true,
    }).then((ok) => ok && onDelete(target.id))
  }

  return (
    <section
      ref={ref}
      aria-label={column.name}
      className={cn(
        'flex h-full w-[82vw] max-w-80 shrink-0 snap-start flex-col rounded-2xl border border-border bg-muted/25 transition-colors sm:w-80',
        over && 'border-primary/60 bg-primary/5'
      )}
    >
      <header className="flex items-center gap-2 px-4 pt-3.5 pb-2.5">
        <ColorDot color={color.dot} className="size-2.5" />
        {renaming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') {
                setName(column.name)
                setRenaming(false)
              }
            }}
            aria-label="Nome da coluna"
            maxLength={60}
            className="min-w-0 flex-1 rounded bg-background px-1.5 py-0.5 text-sm font-semibold text-foreground outline-none ring-1 ring-ring"
          />
        ) : (
          <h3
            className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"
            onDoubleClick={() => setRenaming(true)}
          >
            {column.name}
          </h3>
        )}
        <span className="rounded-full bg-muted px-2 text-[11px] text-muted-foreground tabular-nums">
          {tasks.length}
        </span>
        <button
          type="button"
          onClick={() => setAdding(true)}
          aria-label={`Adicionar em ${column.name}`}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Plus size={15} />
        </button>
        <Menu>
          <MenuTrigger
            aria-label={`Opções da coluna ${column.name}`}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <MoreHorizontal size={15} />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onClick={() => setRenaming(true)}>
              <Pencil />
              Renomear
            </MenuItem>
            <MenuSeparator />
            <MenuLabel>Tipo (status das tarefas)</MenuLabel>
            {(['todo', 'doing', 'done'] as const).map((category) => (
              <MenuItem key={category} onClick={() => onSetCategory(category)}>
                <span className={cn('size-2 rounded-full', STATUS_META[category].dot)} />
                {STATUS_META[category].label}
                {column.category === category && <span className="ml-auto text-xs text-muted-foreground">atual</span>}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuLabel>Cor</MenuLabel>
            <div className="grid grid-cols-8 gap-1 px-2 py-1.5">
              {FOLDER_COLORS.map((c) => (
                <MenuItem
                  key={c}
                  aria-label={folderColorLabel[c]}
                  title={folderColorLabel[c]}
                  // Fica aberto: dá para experimentar as cores e ver a coluna mudar.
                  closeOnClick={false}
                  onClick={() => onSetColor(c)}
                  className="justify-center p-1"
                >
                  <span className="relative inline-flex size-4 items-center justify-center">
                    {column.color === c && <ColorSelectionRing id={`column-color-${column.id}`} />}
                    <span className={cn('size-3 rounded-full transition-transform duration-150 hover:scale-125 active:scale-90', columnColor(c).dot)} />
                  </span>
                </MenuItem>
              ))}
            </div>
            <MenuSeparator />
            <MenuItem disabled={isFirst} onClick={() => onMove(-1)}>
              <ArrowLeft />
              Mover para a esquerda
            </MenuItem>
            <MenuItem disabled={isLast} onClick={() => onMove(1)}>
              <ArrowRight />
              Mover para a direita
            </MenuItem>
            <MenuSeparator />
            <MenuItem destructive disabled={otherColumns.length === 0} onClick={handleDelete}>
              <Trash2 />
              Excluir coluna
            </MenuItem>
          </MenuContent>
        </Menu>
      </header>

      <div ref={staggerRef} data-entering="" className="stagger flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-3">
        {tasks.map((task) => (
          <BoardCard
            key={task.id}
            task={task}
            columnId={column.id}
            noteTitle={task.noteId ? (noteTitles.get(task.noteId) ?? '') : null}
            onOpen={onOpen}
          />
        ))}

        {adding ? (
          <textarea
            autoFocus
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              commit()
              setAdding(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                commit()
              }
              if (e.key === 'Escape') {
                setDraft('')
                setAdding(false)
              }
            }}
            placeholder="Título da tarefa e Enter"
            aria-label="Título da nova tarefa"
            className="w-full resize-none rounded-xl border border-ring bg-card p-3 text-sm text-foreground outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            <Plus size={15} />
            Adicionar tarefa
          </button>
        )}
      </div>
    </section>
  )
}

/** Coluna fantasma no fim do quadro: vira campo para criar uma coluna nova. */
function NewColumn({ onCreate }: { onCreate: (name: string, category: TaskStatus) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-12 w-64 shrink-0 items-center gap-2 rounded-2xl border border-dashed border-border px-4 text-sm text-muted-foreground transition-colors hover:border-muted-foreground/50 hover:text-foreground"
      >
        <Plus size={15} />
        Adicionar coluna
      </button>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onCreate(name.trim(), 'doing')
        setName('')
        setOpen(false)
      }}
      className="flex h-fit w-72 shrink-0 flex-col gap-2 rounded-2xl border border-border bg-muted/25 p-3"
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
        placeholder="Nome da coluna (ex.: Revisão)"
        aria-label="Nome da nova coluna"
        maxLength={60}
        className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="rounded-md px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground">
          Cancelar
        </button>
        <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">
          Criar coluna
        </button>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        Novas colunas entram como “em andamento”. Mude o tipo no menu da coluna.
      </p>
    </form>
  )
}

const BoardCard = memo(function BoardCard({
  task,
  columnId,
  noteTitle,
  onOpen,
}: {
  task: Task
  columnId: string
  noteTitle: string | null
  onOpen: (id: string) => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [edge, setEdge] = useState<'top' | 'bottom' | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    return combine(
      draggable({
        element: el,
        getInitialData: () => ({ type: 'task', taskId: task.id }),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => source.data.type === 'task' && source.data.taskId !== task.id,
        getData: ({ input, element }): CardData => {
          const rect = element.getBoundingClientRect()
          return {
            type: 'task-card',
            taskId: task.id,
            columnId,
            edge: input.clientY < rect.top + rect.height / 2 ? 'top' : 'bottom',
          }
        },
        onDrag: ({ self }) => setEdge((self.data as CardData).edge),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      })
    )
  }, [task.id, columnId])

  const done = task.status === 'done'
  const hasMeta =
    (!done && task.dueAt) ||
    task.priority > 0 ||
    task.checklist.length > 0 ||
    noteTitle !== null ||
    task.focusMinutes > 0 ||
    (!done && isReminderPending(task)) ||
    Boolean(task.recurrence)

  return (
    <div className="relative">
      {edge && (
        <span
          className={cn(
            'pointer-events-none absolute inset-x-2 z-10 h-0.5 animate-appear rounded-full bg-primary',
            edge === 'top' ? '-top-1.5' : '-bottom-1.5'
          )}
        />
      )}
      <TaskContextMenu task={task}>
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        onClick={() => onOpen(task.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onOpen(task.id)
        }}
        className={cn(
          'group flex cursor-grab flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5 text-left shadow-xs transition-[opacity,border-color,box-shadow,translate,scale] duration-200',
          'hover:-translate-y-0.5 hover:border-muted-foreground/35 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
          dragging && 'scale-[0.97] opacity-40'
        )}
      >
        <span className="flex items-start gap-2">
          <span className={cn('min-w-0 flex-1 text-sm leading-snug break-words transition-colors duration-200', done ? 'text-muted-foreground' : 'text-foreground')}>
            <TaskTitle title={task.title} done={done} />
          </span>
          {task.description.trim() && (
            <AlignLeft size={13} className="mt-0.5 shrink-0 text-muted-foreground" aria-label="Tem descrição" />
          )}
        </span>
        {task.checklist.length > 0 && <ChecklistProgress checklist={task.checklist} bar />}
        {hasMeta && (
          <span className="flex flex-wrap items-center gap-2">
            {!done && <DueChip task={task} />}
            <PriorityFlag priority={task.priority} withLabel />
            <ReminderChip task={task} />
            <RepeatBadge task={task} />
            <FocusTime minutes={task.focusMinutes} />
            {noteTitle !== null && (
              <span className="inline-flex max-w-full items-center gap-1 truncate text-[11px] text-muted-foreground">
                <FileText size={11} className="shrink-0" />
                <span className="truncate">{noteTitle || 'Sem título'}</span>
              </span>
            )}
          </span>
        )}
      </div>
      </TaskContextMenu>
    </div>
  )
})
