'use client'

import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { appearanceStore } from '@/features/appearance/store'
import { burstConfetti } from '@/lib/confetti'
import { newId } from '@/lib/id'
import { mutate } from '@/lib/mutate'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { toast } from '@/lib/toast'
import { describeAction, runAutomations, type Automation, type AutomatableTask } from '../automations'
import { formatDue } from '../dates'
import { orderAtEnd, orderBetween } from '../model'
import { advanceRecurringTask } from '../recurrence'
import {
  applyTaskPatch,
  fetchAutomations,
  fetchColumns,
  fetchFocusSessions,
  fetchTasks,
  normalizeTaskPatch,
  type ColumnPatch,
  type TaskPatch,
  type UpdateTaskVars,
} from '../query'
import type { Task, TaskColumn } from '../types'

const EMPTY: Task[] = []
const NO_COLUMNS: TaskColumn[] = []
const NO_RULES: Automation[] = []

export type NewTaskInput = TaskPatch & { title: string; kind?: Task['kind'] }

const automatable = (t: Task): AutomatableTask => ({
  columnId: t.columnId,
  status: t.status,
  priority: t.priority,
  startAt: t.startAt,
  dueAt: t.dueAt,
  checklist: t.checklist,
})

function announce(applied: Automation[], columns: TaskColumn[]) {
  if (applied.length === 0) return
  toast(`⚡ ${applied.length === 1 ? 'Automação' : `${applied.length} automações`}`, {
    description: applied.map((r) => describeAction(r.action, columns)).join(' · '),
    timeout: 3500,
  })
}

/** Comemoração ao concluir (pode ser desligada em Configurações › Aparência). */
export function celebrateDone(origin?: { x: number; y: number }) {
  if (appearanceStore.getState().saved.celebrate) burstConfetti(origin)
}

export function useTasks(initial?: { tasks?: Task[]; columns?: TaskColumn[]; automations?: Automation[] }) {
  const qc = useQueryClient()

  const { data: items = EMPTY } = useQuery({
    queryKey: queryKeys.tasks.list(),
    queryFn: ({ signal }) => fetchTasks(qc, signal),
    initialData: initial?.tasks,
    initialDataUpdatedAt: 0,
  })
  const { data: rawColumns = NO_COLUMNS } = useQuery({
    queryKey: queryKeys.tasks.columns(),
    queryFn: ({ signal }) => fetchColumns(qc, signal),
    initialData: initial?.columns,
    initialDataUpdatedAt: 0,
  })
  const columns = useMemo(() => [...rawColumns].sort((a, b) => a.position - b.position), [rawColumns])
  // Tarefas e eventos vêm da mesma tabela. `kind` ausente (cache antigo) = tarefa.
  const tasks = useMemo(() => items.filter((t) => t.kind !== 'event'), [items])
  const events = useMemo(() => items.filter((t) => t.kind === 'event'), [items])
  const { data: automations = NO_RULES } = useQuery({
    queryKey: queryKeys.tasks.automations(),
    queryFn: ({ signal }) => fetchAutomations(qc, signal),
    initialData: initial?.automations,
    initialDataUpdatedAt: 0,
  })

  /** Evento: sem coluna, status ou automações. */
  const createEvent = useCallback(
    (input: NewTaskInput, title: string) => {
      const now = new Date()
      const event: Task = {
        id: newId(),
        userId: '',
        noteId: input.noteId ?? null,
        columnId: null,
        title: title.slice(0, 500),
        description: input.description ?? '',
        checklist: [],
        focusMinutes: 0,
        status: 'todo',
        priority: 0,
        sortOrder: 0,
        startAt: input.startAt ?? now,
        dueAt: input.dueAt ?? input.startAt ?? now,
        remindAt: input.remindAt ?? null,
        remindedAt: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        changedAt: now,
        kind: 'event',
        allDay: input.allDay ?? false,
        location: input.location ?? '',
        recurrence: input.recurrence ?? null,
      }
      mutate(qc, mutationKeys.tasks.create, event)
      return event.id
    },
    [qc]
  )

  const createTask = useCallback(
    (input: NewTaskInput) => {
      const title = input.title.trim()
      if (!title) return null
      if (input.kind === 'event') return createEvent(input, title)
      const currentTasks = qc.getQueryData<Task[]>(queryKeys.tasks.list()) ?? []
      const cols = qc.getQueryData<TaskColumn[]>(queryKeys.tasks.columns()) ?? []
      const rules = qc.getQueryData<Automation[]>(queryKeys.tasks.automations()) ?? []

      const base = normalizeTaskPatch(null, { ...input, status: input.status ?? 'todo' }, cols)
      const column =
        cols.find((c) => c.id === base.columnId) ?? cols.find((c) => c.category === base.status) ?? cols[0]
      const now = new Date()
      let task: Task = {
        id: newId(),
        userId: '',
        noteId: input.noteId ?? null,
        columnId: column?.id ?? null,
        title: title.slice(0, 500),
        description: input.description ?? '',
        checklist: input.checklist ?? [],
        focusMinutes: 0,
        status: column?.category ?? base.status ?? 'todo',
        priority: input.priority ?? 0,
        sortOrder: input.sortOrder ?? orderAtEnd(currentTasks.filter((t) => t.columnId === column?.id)),
        startAt: input.startAt ?? null,
        dueAt: input.dueAt ?? null,
        remindAt: input.remindAt ?? null,
        remindedAt: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        changedAt: now,
        kind: 'task',
        allDay: false,
        location: '',
        recurrence: input.recurrence ?? null,
      }
      const { patch, applied } = runAutomations(null, automatable(task), rules, cols)
      task = applyTaskPatch(task, normalizeTaskPatch(task, patch, cols))
      if (task.status === 'done') task.completedAt = now

      mutate(qc, mutationKeys.tasks.create, task)
      announce(applied, cols)
      return task.id
    },
    [qc, createEvent]
  )


  /** Toda mudança passa pelas automações antes de ir para o servidor (numa escrita só). */
  const updateTask = useCallback(
    (vars: UpdateTaskVars, origin?: { x: number; y: number }) => {
      const before = (qc.getQueryData<Task[]>(queryKeys.tasks.list()) ?? []).find((t) => t.id === vars.id)
      if (!before) return
      const cols = qc.getQueryData<TaskColumn[]>(queryKeys.tasks.columns()) ?? []
      const rules = qc.getQueryData<Automation[]>(queryKeys.tasks.automations()) ?? []

      const { id, ...rawPatch } = vars
      // Concluir uma tarefa que repete: vai para a próxima data (sem automações, que são
      // para quem sai do quadro de vez).
      // Na última vez da série (ou série encerrada) conclui normalmente, com automações.
      const next =
        before.kind !== 'event' && before.recurrence && rawPatch.status === 'done' && before.status !== 'done'
          ? advanceRecurringTask(before, new Date())
          : null
      if (next) {
        const undo = {
          status: before.status,
          columnId: before.columnId,
          dueAt: before.dueAt,
          startAt: before.startAt,
          remindAt: before.remindAt,
          checklist: before.checklist,
          recurrence: before.recurrence,
        }
        mutate(qc, mutationKeys.tasks.update, { id, status: 'done' })
        celebrateDone(origin)
        // O onMutate roda depois (assíncrono): a data vem do mesmo cálculo, não do cache.
        toast(`Próxima: ${formatDue(next.dueAt)}`, {
          description: `"${before.title}" repete.`,
          action: { label: 'Desfazer', onClick: () => mutate(qc, mutationKeys.tasks.update, { id, ...undo }) },
        })
        return
      }
      if (before.kind === 'event') {
        mutate(qc, mutationKeys.tasks.update, { id, ...normalizeTaskPatch(before, rawPatch, cols) })
        return
      }
      let patch = normalizeTaskPatch(before, rawPatch, cols)
      const after = applyTaskPatch(before, patch)
      const auto = runAutomations(automatable(before), automatable(after), rules, cols)
      if (auto.applied.length > 0) {
        patch = normalizeTaskPatch(before, { ...patch, ...auto.patch }, cols)
        // Movida por automação: entra no fim da coluna de destino.
        if (auto.patch.columnId && auto.patch.columnId !== rawPatch.columnId) {
          const list = (qc.getQueryData<Task[]>(queryKeys.tasks.list()) ?? []).filter(
            (t) => t.columnId === auto.patch.columnId && t.id !== id
          )
          patch.sortOrder = orderAtEnd(list)
        }
      }

      mutate(qc, mutationKeys.tasks.update, { id, ...patch })
      announce(auto.applied, cols)
      if (before.status !== 'done' && (patch.status ?? before.status) === 'done') celebrateDone(origin)
    },
    [qc]
  )

  const deleteTask = useCallback((id: string) => mutate(qc, mutationKeys.tasks.delete, { id }), [qc])

  /* Colunas */
  const createColumn = useCallback(
    (name: string, category: TaskColumn['category'] = 'todo', color?: string) => {
      const cols = [...(qc.getQueryData<TaskColumn[]>(queryKeys.tasks.columns()) ?? [])].sort(
        (a, b) => a.position - b.position
      )
      // Como no ClickUp: colunas que não são de "concluída" entram antes das concluídas.
      const firstDone = cols.findIndex((c) => c.category === 'done')
      const position =
        category !== 'done' && firstDone >= 0
          ? orderBetween(cols[firstDone - 1]?.position, cols[firstDone].position)
          : orderBetween(cols[cols.length - 1]?.position, undefined)
      // Uma cor que ainda não está em uso, para a coluna se destacar.
      const used = new Set(cols.map((c) => c.color))
      const palette = ['violet', 'amber', 'pink', 'orange', 'blue', 'red', 'green', 'gray']
      const column: TaskColumn = {
        id: newId(),
        userId: '',
        name: name.trim().slice(0, 60) || 'Nova coluna',
        color: color ?? palette.find((c) => !used.has(c)) ?? 'gray',
        category,
        position,
        createdAt: new Date(),
      }
      mutate(qc, mutationKeys.tasks.createColumn, column)
      return column.id
    },
    [qc]
  )
  const updateColumn = useCallback(
    (id: string, patch: ColumnPatch) => mutate(qc, mutationKeys.tasks.updateColumn, { id, ...patch }),
    [qc]
  )
  const deleteColumn = useCallback(
    (id: string, moveTo: string) => mutate(qc, mutationKeys.tasks.deleteColumn, { id, moveTo }),
    [qc]
  )

  /* Automações */
  const createAutomation = useCallback(
    (rule: Omit<Automation, 'id' | 'enabled'>) =>
      mutate(qc, mutationKeys.tasks.createAutomation, { ...rule, id: newId(), enabled: true }),
    [qc]
  )
  const setAutomationEnabled = useCallback(
    (id: string, enabled: boolean) => mutate(qc, mutationKeys.tasks.updateAutomation, { id, enabled }),
    [qc]
  )
  const deleteAutomation = useCallback(
    (id: string) => mutate(qc, mutationKeys.tasks.deleteAutomation, { id }),
    [qc]
  )

  return useMemo(
    () => ({
      tasks,
      events,
      columns,
      automations,
      createTask,
      updateTask,
      deleteTask,
      createColumn,
      updateColumn,
      deleteColumn,
      createAutomation,
      setAutomationEnabled,
      deleteAutomation,
    }),
    [
      tasks,
      events,
      columns,
      automations,
      createTask,
      updateTask,
      deleteTask,
      createColumn,
      updateColumn,
      deleteColumn,
      createAutomation,
      setAutomationEnabled,
      deleteAutomation,
    ]
  )
}

/** Sessões de foco recentes (tempo focado hoje/na semana). */
export function useFocusSessions() {
  return useQuery({
    queryKey: queryKeys.focus.recent(),
    queryFn: ({ signal }) => fetchFocusSessions(signal),
  }).data
}
