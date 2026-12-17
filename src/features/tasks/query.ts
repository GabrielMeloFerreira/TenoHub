import type { QueryClient } from '@tanstack/react-query'

import * as reminderActions from '@/features/reminders/server/actions'
import { unwrap } from '@/lib/action-result'
import { apiGet } from '@/lib/api'
import { hasAnyPendingWrites, hasPendingWrites, markWritten, mergeById } from '@/lib/pending-writes'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { applyDelta, nextSince, saveCursor, syncUrl, type SyncPage } from '@/lib/sync'
import type { Automation } from './automations'
import * as taskActions from './server/actions'
import type { FocusSession } from './server/queries'
import { advanceRecurringTask, type Recurrence } from './recurrence'
import type { ChecklistItem, Task, TaskColumn, TaskStatus } from './types'

export type CreateTaskVars = Task
export type TaskPatch = {
  title?: string
  description?: string
  status?: TaskStatus
  columnId?: string | null
  priority?: number
  sortOrder?: number
  startAt?: Date | null
  dueAt?: Date | null
  noteId?: string | null
  checklist?: ChecklistItem[]
  remindAt?: Date | null
  allDay?: boolean
  location?: string
  recurrence?: Recurrence | null
}
export type UpdateTaskVars = { id: string } & TaskPatch
export type TaskIdVars = { id: string }
export type ColumnPatch = Partial<Pick<TaskColumn, 'name' | 'color' | 'category' | 'position'>>
export type UpdateColumnVars = { id: string } & ColumnPatch
export type DeleteColumnVars = { id: string; moveTo: string }
export type LogFocusVars = { id: string; taskId: string | null; minutes: number; endedAt: Date }
export type { FocusSession }

const listKey = queryKeys.tasks.list()
const columnsKey = queryKeys.tasks.columns()
const automationsKey = queryKeys.tasks.automations()
const focusKey = queryKeys.focus.recent()

const getList = (qc: QueryClient) => qc.getQueryData<Task[]>(listKey) ?? []
const getColumns = (qc: QueryClient) => qc.getQueryData<TaskColumn[]>(columnsKey) ?? []
const getAutomations = (qc: QueryClient) => qc.getQueryData<Automation[]>(automationsKey) ?? []

/** queryFn das tarefas: junta o servidor com o que ainda não sincronizou (incremental, como as notas). */
export async function fetchTasks(qc: QueryClient, signal?: AbortSignal) {
  const startedAt = Date.now()
  const keepLocal = (id: string) => hasPendingWrites(qc, 'tasks', id, startedAt)

  const since = nextSince('tasks')
  if (since) {
    const page = await apiGet<SyncPage<Task>>(syncUrl('/api/tasks', since), signal)
    const merged = applyDelta(getList(qc), page.rows, keepLocal)
    if (merged.length === page.total || hasAnyPendingWrites(qc, 'tasks', startedAt)) {
      saveCursor('tasks', page)
      return merged
    }
  }

  const page = await apiGet<SyncPage<Task>>(syncUrl('/api/tasks', null), signal)
  saveCursor('tasks', page)
  return mergeById(page.rows, getList(qc), keepLocal)
}

/** Colunas e automações: listas pequenas; com escrita pendente, mantém o cache. */
export async function fetchColumns(qc: QueryClient, signal?: AbortSignal) {
  const startedAt = Date.now()
  const server = await apiGet<TaskColumn[]>('/api/task-columns', signal)
  return hasAnyPendingWrites(qc, 'tasks', startedAt) && getColumns(qc).length ? getColumns(qc) : server
}

export async function fetchAutomations(qc: QueryClient, signal?: AbortSignal) {
  const startedAt = Date.now()
  const server = await apiGet<Automation[]>('/api/automations', signal)
  return hasAnyPendingWrites(qc, 'tasks', startedAt) ? getAutomations(qc) : server
}

export function fetchFocusSessions(signal?: AbortSignal) {
  return apiGet<FocusSession[]>('/api/focus', signal)
}

const touched = (id: string) => markWritten('tasks', id)

/** Aplica um patch como o servidor faria (inclusive completedAt ao concluir/reabrir). */
export function applyTaskPatch(task: Task, patch: TaskPatch, columns: TaskColumn[] = []): Task {
  // Concluir uma tarefa que repete: ela vai para a próxima data e volta para "a fazer"
  // (mesma regra do servidor).
  if (patch.status === 'done' && task.status !== 'done' && task.kind !== 'event' && task.recurrence) {
    const rest: TaskPatch = { ...patch }
    delete rest.status
    delete rest.columnId
    const advanced = advanceRecurringTask({ ...task, ...rest })
    if (advanced) {
      const todo = [...columns].sort((a, b) => a.position - b.position).find((c) => c.category === 'todo')
      return {
        ...task,
        ...rest,
        ...advanced,
        status: 'todo',
        columnId: todo?.id ?? task.columnId,
        remindedAt: null,
        updatedAt: new Date(),
      }
    }
  }
  const next: Task = { ...task, ...patch, updatedAt: new Date() }
  if (patch.remindAt !== undefined) next.remindedAt = null
  if (patch.status && patch.status !== task.status) {
    next.completedAt = patch.status === 'done' ? new Date() : null
  }
  return next
}

/**
 * Coluna e status andam juntos (como no servidor): mudar de coluna muda o status para
 * a categoria dela; mudar só o status leva para a primeira coluna dessa categoria.
 */
export function normalizeTaskPatch(task: Task | null, patch: TaskPatch, columns: TaskColumn[]): TaskPatch {
  const next = { ...patch }
  // Evento não tem coluna nem status (não vai para o quadro).
  if (task?.kind === 'event') {
    delete next.columnId
    delete next.status
    delete next.priority
    return next
  }
  if (next.columnId) {
    const column = columns.find((c) => c.id === next.columnId)
    if (column) next.status = column.category
  } else if (next.status && next.status !== task?.status) {
    const column = columns.find((c) => c.category === next.status)
    if (column) next.columnId = column.id
  }
  return next
}

export function registerTaskMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.tasks.create, {
    mutationFn: async (task: CreateTaskVars) =>
      unwrap(
        await taskActions.createTask({
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          columnId: task.columnId,
          priority: task.priority,
          sortOrder: task.sortOrder,
          startAt: task.startAt,
          dueAt: task.dueAt,
          noteId: task.noteId,
          checklist: task.checklist,
          remindAt: task.remindAt,
          kind: task.kind ?? 'task',
          allDay: task.allDay ?? false,
          location: task.location ?? '',
          recurrence: task.recurrence ?? null,
        })
      ),
    onMutate: async (task: CreateTaskVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      qc.setQueryData<Task[]>(listKey, (prev = []) => [...prev.filter((t) => t.id !== task.id), task])
    },
    onError: (_e, task) => {
      qc.setQueryData<Task[]>(listKey, (prev = []) => prev.filter((t) => t.id !== task.id))
    },
    onSettled: (_d, _e, task) => touched(task.id),
    meta: { errorMessage: 'Não foi possível criar a tarefa.' },
  })

  qc.setMutationDefaults(mutationKeys.tasks.update, {
    mutationFn: async (vars: UpdateTaskVars) => unwrap(await taskActions.updateTask(vars)),
    onMutate: async ({ id, ...patch }: UpdateTaskVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const before = getList(qc).find((t) => t.id === id)
      qc.setQueryData<Task[]>(listKey, (prev = []) =>
        prev.map((t) => (t.id === id ? applyTaskPatch(t, patch, getColumns(qc)) : t))
      )
      return { before }
    },
    onError: (_e, { id }, ctx) => {
      if (!ctx?.before) return
      qc.setQueryData<Task[]>(listKey, (prev = []) => prev.map((t) => (t.id === id ? ctx.before! : t)))
    },
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { errorMessage: 'Não foi possível atualizar a tarefa.' },
  })

  qc.setMutationDefaults(mutationKeys.tasks.delete, {
    mutationFn: async ({ id }: TaskIdVars) => unwrap(await taskActions.deleteTask({ id })),
    onMutate: async ({ id }: TaskIdVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const task = getList(qc).find((t) => t.id === id)
      qc.setQueryData<Task[]>(listKey, (prev = []) => prev.filter((t) => t.id !== id))
      return { task }
    },
    onError: (_e, _vars, ctx) => {
      if (ctx?.task) qc.setQueryData<Task[]>(listKey, (prev = []) => [...prev, ctx.task!])
    },
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { errorMessage: 'Não foi possível excluir a tarefa.' },
  })

  /* Colunas */
  qc.setMutationDefaults(mutationKeys.tasks.createColumn, {
    mutationFn: async (column: TaskColumn) =>
      unwrap(
        await taskActions.createColumn({
          id: column.id,
          name: column.name,
          color: column.color as 'gray',
          category: column.category,
          position: column.position,
        })
      ),
    onMutate: async (column: TaskColumn) => {
      await qc.cancelQueries({ queryKey: columnsKey })
      qc.setQueryData<TaskColumn[]>(columnsKey, (prev = []) => [...prev.filter((c) => c.id !== column.id), column])
    },
    onError: (_e, column) => {
      qc.setQueryData<TaskColumn[]>(columnsKey, (prev = []) => prev.filter((c) => c.id !== column.id))
    },
    onSettled: (_d, _e, c) => touched(c.id),
    meta: { errorMessage: 'Não foi possível criar a coluna.' },
  })

  qc.setMutationDefaults(mutationKeys.tasks.updateColumn, {
    mutationFn: async (vars: UpdateColumnVars) =>
      unwrap(await taskActions.updateColumn(vars as Parameters<typeof taskActions.updateColumn>[0])),
    onMutate: async ({ id, ...patch }: UpdateColumnVars) => {
      await qc.cancelQueries({ queryKey: columnsKey })
      const before = getColumns(qc).find((c) => c.id === id)
      qc.setQueryData<TaskColumn[]>(columnsKey, (prev = []) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      )
      // Mudou o tipo: as tarefas da coluna mudam de status junto (como no servidor).
      if (patch.category && before && patch.category !== before.category) {
        qc.setQueryData<Task[]>(listKey, (prev = []) =>
          prev.map((t) => (t.columnId === id ? applyTaskPatch(t, { status: patch.category }) : t))
        )
      }
      return { before }
    },
    onError: (_e, { id }, ctx) => {
      if (!ctx?.before) return
      qc.setQueryData<TaskColumn[]>(columnsKey, (prev = []) => prev.map((c) => (c.id === id ? ctx.before! : c)))
      void qc.invalidateQueries({ queryKey: listKey })
    },
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { errorMessage: 'Não foi possível alterar a coluna.' },
  })

  qc.setMutationDefaults(mutationKeys.tasks.deleteColumn, {
    mutationFn: async (vars: DeleteColumnVars) => unwrap(await taskActions.deleteColumn(vars)),
    onMutate: async ({ id, moveTo }: DeleteColumnVars) => {
      await Promise.all([qc.cancelQueries({ queryKey: columnsKey }), qc.cancelQueries({ queryKey: listKey })])
      const prevColumns = getColumns(qc)
      const prevTasks = getList(qc)
      const target = prevColumns.find((c) => c.id === moveTo)
      qc.setQueryData<TaskColumn[]>(columnsKey, prevColumns.filter((c) => c.id !== id))
      if (target) {
        qc.setQueryData<Task[]>(listKey, (prev = []) =>
          prev.map((t) => (t.columnId === id ? applyTaskPatch(t, { columnId: target.id, status: target.category }) : t))
        )
      }
      return { prevColumns, prevTasks }
    },
    onError: (_e, _v, ctx) => {
      if (!ctx) return
      qc.setQueryData(columnsKey, ctx.prevColumns)
      qc.setQueryData(listKey, ctx.prevTasks)
    },
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { errorMessage: 'Não foi possível excluir a coluna.' },
  })

  /* Automações */
  qc.setMutationDefaults(mutationKeys.tasks.createAutomation, {
    mutationFn: async (rule: Automation) =>
      unwrap(await taskActions.createAutomation({ id: rule.id, trigger: rule.trigger, action: rule.action })),
    onMutate: async (rule: Automation) => {
      await qc.cancelQueries({ queryKey: automationsKey })
      qc.setQueryData<Automation[]>(automationsKey, (prev = []) => [...prev.filter((r) => r.id !== rule.id), rule])
    },
    onError: (_e, rule) => {
      qc.setQueryData<Automation[]>(automationsKey, (prev = []) => prev.filter((r) => r.id !== rule.id))
    },
    onSettled: (_d, _e, r) => touched(r.id),
  })

  qc.setMutationDefaults(mutationKeys.tasks.updateAutomation, {
    mutationFn: async (vars: { id: string; enabled: boolean }) =>
      unwrap(await taskActions.updateAutomation(vars)),
    onMutate: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      await qc.cancelQueries({ queryKey: automationsKey })
      qc.setQueryData<Automation[]>(automationsKey, (prev = []) =>
        prev.map((r) => (r.id === id ? { ...r, enabled } : r))
      )
    },
    onError: (_e, { id, enabled }) => {
      qc.setQueryData<Automation[]>(automationsKey, (prev = []) =>
        prev.map((r) => (r.id === id ? { ...r, enabled: !enabled } : r))
      )
    },
    onSettled: (_d, _e, { id }) => touched(id),
  })

  qc.setMutationDefaults(mutationKeys.tasks.deleteAutomation, {
    mutationFn: async ({ id }: TaskIdVars) => unwrap(await taskActions.deleteAutomation({ id })),
    onMutate: async ({ id }: TaskIdVars) => {
      await qc.cancelQueries({ queryKey: automationsKey })
      const rule = getAutomations(qc).find((r) => r.id === id)
      qc.setQueryData<Automation[]>(automationsKey, (prev = []) => prev.filter((r) => r.id !== id))
      return { rule }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.rule) qc.setQueryData<Automation[]>(automationsKey, (prev = []) => [...prev, ctx.rule!])
    },
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { errorMessage: 'Não foi possível excluir a automação.' },
  })

  /* Foco */
  // Lembrete mostrado sem rede: avisa o servidor depois (o cache local já está marcado).
  qc.setMutationDefaults(mutationKeys.tasks.markReminded, {
    mutationFn: async ({ id, remindAt }: { id: string; remindAt: Date }) =>
      unwrap(await reminderActions.markReminded({ kind: 'task', id, remindAt })),
    onSettled: (_d, _e, { id }) => touched(id),
    meta: { handlesErrors: true },
  })

  qc.setMutationDefaults(mutationKeys.tasks.logFocus, {
    mutationFn: async ({ id, taskId, minutes }: LogFocusVars) =>
      unwrap(await taskActions.logFocusSession({ id, taskId, minutes })),
    onMutate: async (vars: LogFocusVars) => {
      qc.setQueryData<FocusSession[]>(focusKey, (prev = []) => [
        { id: vars.id, taskId: vars.taskId, minutes: vars.minutes, endedAt: vars.endedAt },
        ...prev.filter((s) => s.id !== vars.id),
      ])
      if (vars.taskId) {
        qc.setQueryData<Task[]>(listKey, (prev = []) =>
          prev.map((t) => (t.id === vars.taskId ? { ...t, focusMinutes: t.focusMinutes + vars.minutes } : t))
        )
      }
    },
    onSettled: (_d, _e, v) => {
      if (v.taskId) touched(v.taskId)
    },
    meta: { errorMessage: 'Não foi possível salvar a sessão de foco.' },
  })
}
