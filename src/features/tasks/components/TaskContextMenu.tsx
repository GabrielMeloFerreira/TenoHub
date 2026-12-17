'use client'

import { createContext, useContext } from 'react'
import {
  CalendarDays,
  CalendarX2,
  Check,
  CircleCheck,
  Columns3,
  ExternalLink,
  Flag,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import { MenuItem, MenuSeparator, MenuSubContent, MenuSubmenu, MenuSubmenuTrigger } from '@/components/ui/menu'
import { startFocus } from '@/features/focus/store'
import { addDays, atNoon, isSameDay } from '../dates'
import { PRIORITY_META } from '../model'
import type { UpdateTaskVars } from '../query'
import type { Task, TaskColumn } from '../types'

/** Ações sobre tarefas que o menu do botão direito usa (vêm do AppShell). */
export type TaskActions = {
  columns: TaskColumn[]
  open: (id: string) => void
  update: (vars: UpdateTaskVars, origin?: { x: number; y: number }) => void
  remove: (id: string) => void
}

const TaskActionsContext = createContext<TaskActions | null>(null)
export const TaskActionsProvider = TaskActionsContext.Provider

/** Cor da bandeira por prioridade. Com "!" porque o item do menu pinta os ícones de cinza. */
const FLAG_CLASS = ['', 'fill-current text-sky-500!', 'fill-current text-amber-500!', 'fill-current text-orange-500!', 'fill-current text-red-500!']

/** Prazos rápidos do menu. */
function duePresets(now: Date) {
  const today = atNoon(now)
  const nextMonday = addDays(today, ((8 - today.getDay()) % 7) || 7)
  return [
    { label: 'Hoje', date: today },
    { label: 'Amanhã', date: addDays(today, 1) },
    { label: 'Próxima segunda', date: nextMonday },
    { label: 'Daqui a uma semana', date: addDays(today, 7) },
  ]
}

/**
 * Menu do botão direito de uma tarefa (lista, quadro, calendário). Sem o provider em
 * volta, mostra só o conteúdo (o navegador usa o menu dele).
 */
export default function TaskContextMenu({ task, children }: { task: Task; children: React.ReactNode }) {
  const actions = useContext(TaskActionsContext)
  if (!actions) return children

  if (task.kind === 'event') {
    // Evento: não tem prioridade, coluna nem conclusão. Num que repete, dá para pular um dia.
    const occurrence = (task as Task & { occurrence?: string }).occurrence
    const rule = task.recurrence
    return (
      <ContextMenu>
        <ContextMenuTrigger>{children}</ContextMenuTrigger>
        <ContextMenuContent>
          <MenuItem onClick={() => actions.open(task.id)}>
            <ExternalLink />
            {rule ? 'Abrir a série' : 'Abrir'}
          </MenuItem>
          {rule && occurrence && (
            <MenuItem
              onClick={() =>
                actions.update({ id: task.id, recurrence: { ...rule, exdates: [...new Set([...(rule.exdates ?? []), occurrence])] } })
              }
            >
              <CalendarX2 />
              Pular só este dia
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem
            destructive
            onClick={async () => {
              const ok = await confirmAction({
                title: rule ? 'Excluir todas as repetições?' : 'Excluir o evento?',
                description: rule ? `"${task.title}" sai do calendário em todas as datas.` : `"${task.title}" sai do calendário.`,
                confirmLabel: rule ? 'Excluir a série' : 'Excluir evento',
                destructive: true,
              })
              if (ok) actions.remove(task.id)
            }}
          >
            <Trash2 />
            {rule ? 'Excluir a série' : 'Excluir evento'}
          </MenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
  }

  const done = task.status === 'done'
  const columns = [...actions.columns].sort((a, b) => a.position - b.position)
  const set = (patch: Omit<UpdateTaskVars, 'id'>, origin?: { x: number; y: number }) =>
    actions.update({ id: task.id, ...patch }, origin)

  return (
    <ContextMenu>
      <ContextMenuTrigger>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <MenuItem onClick={() => actions.open(task.id)}>
          <ExternalLink />
          Abrir
        </MenuItem>
        <MenuItem
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            set({ status: done ? 'todo' : 'done' }, { x: r.left + 16, y: r.top + r.height / 2 })
          }}
        >
          {done ? <RotateCcw /> : <CircleCheck />}
          {done ? 'Reabrir' : 'Concluir'}
        </MenuItem>
        <MenuSeparator />

        <MenuSubmenu>
          <MenuSubmenuTrigger>
            <Flag />
            Prioridade
          </MenuSubmenuTrigger>
          <MenuSubContent>
            {PRIORITY_META.map((p) => (
              <MenuItem key={p.value} onClick={() => set({ priority: p.value })}>
                <Flag className={FLAG_CLASS[p.value]} />
                {p.label}
                {task.priority === p.value && <Check className="ml-auto" />}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSubmenu>

        <MenuSubmenu>
          <MenuSubmenuTrigger>
            <CalendarDays />
            Prazo
          </MenuSubmenuTrigger>
          <MenuSubContent>
            {duePresets(new Date()).map((preset) => (
              <MenuItem key={preset.label} onClick={() => set({ dueAt: preset.date })}>
                {preset.label}
                {task.dueAt && isSameDay(task.dueAt, preset.date) && <Check className="ml-auto" />}
              </MenuItem>
            ))}
            {task.dueAt && (
              <>
                <MenuSeparator />
                <MenuItem onClick={() => set({ dueAt: null, startAt: null })}>
                  <CalendarX2 />
                  Tirar o prazo
                </MenuItem>
              </>
            )}
          </MenuSubContent>
        </MenuSubmenu>

        {columns.length > 1 && (
          <MenuSubmenu>
            <MenuSubmenuTrigger>
              <Columns3 />
              Mover para
            </MenuSubmenuTrigger>
            <MenuSubContent>
              {columns.map((c) => (
                <MenuItem key={c.id} disabled={c.id === task.columnId} onClick={() => set({ columnId: c.id })}>
                  {c.name}
                  {c.id === task.columnId && <Check className="ml-auto" />}
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSubmenu>
        )}

        {!done && (
          <MenuItem onClick={() => startFocus({ id: task.id, title: task.title }, 25)}>
            <Timer />
            Focar 25 min
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem
          destructive
          onClick={async () => {
            const ok = await confirmAction({
              title: 'Excluir a tarefa?',
              description: `"${task.title}" sai da lista, do quadro e do calendário.`,
              confirmLabel: 'Excluir tarefa',
              destructive: true,
            })
            if (ok) actions.remove(task.id)
          }}
        >
          <Trash2 />
          Excluir
        </MenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
