'use server'

import { and, count, eq, isNull, sql } from 'drizzle-orm'

import { fail, ok, parseInput, type ActionResult } from '@/lib/action-result'
import { noteBelongsTo } from '@/features/notes/server/queries'
import { requireUser } from '@/server/auth'
import { db } from '@/server/db'
import { focusSessions, taskAutomations, taskColumns, tasks } from '@/server/db/schema'
import { getPlan } from '@/server/plan'
import { FREE_AUTOMATION_LIMIT } from '../automations'
import { advanceRecurringTask } from '../recurrence'
import { defaultColumnFor, getColumnForUser, getTaskForUser } from './queries'
import {
  createAutomationSchema,
  createColumnSchema,
  createTaskSchema,
  deleteColumnSchema,
  logFocusSchema,
  taskIdSchema,
  updateAutomationSchema,
  updateColumnSchema,
  updateTaskSchema,
  type CreateAutomationInput,
  type CreateColumnInput,
  type CreateTaskInput,
  type DeleteColumnInput,
  type LogFocusInput,
  type TaskIdInput,
  type UpdateAutomationInput,
  type UpdateColumnInput,
  type UpdateTaskInput,
} from './schema'

const TASK_NOT_FOUND = 'Tarefa não encontrada.'
const NOTE_NOT_FOUND = 'Nota não encontrada.'
const COLUMN_NOT_FOUND = 'Coluna não encontrada.'

/* ── Tarefas ──────────────────────────────────────────────────────────────── */

export async function createTask(input: CreateTaskInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(createTaskSchema, input)
  if (!parsed.success) return parsed.failure
  const data = parsed.data

  if (data.noteId && !(await noteBelongsTo(user.id, data.noteId))) {
    return fail('not_found', NOTE_NOT_FOUND)
  }

  // Evento: fica fora do quadro (sem coluna), não tem prioridade nem é concluído.
  if (data.kind === 'event') {
    await db
      .insert(tasks)
      .values({ ...data, columnId: null, status: 'todo', priority: 0, userId: user.id, completedAt: null })
      .onConflictDoNothing({ target: tasks.id })
    return ok()
  }

  // A coluna manda no status. Coluna inválida (ex.: apagada em outro dispositivo
  // enquanto esta tarefa era criada offline): usa a padrão do status.
  const column =
    (data.columnId && (await getColumnForUser(user.id, data.columnId))) ||
    (await defaultColumnFor(user.id, data.status))
  const status = column?.category ?? data.status

  await db
    .insert(tasks)
    .values({
      ...data,
      columnId: column?.id ?? null,
      status,
      userId: user.id,
      completedAt: status === 'done' ? new Date() : null,
    })
    .onConflictDoNothing({ target: tasks.id })
  return ok()
}

export async function updateTask(input: UpdateTaskInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(updateTaskSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, ...patch } = parsed.data

  const current = await getTaskForUser(user.id, id)
  if (!current) return fail('not_found', TASK_NOT_FOUND)

  // Com só uma das datas no patch, confere a ordem contra a que já está salva.
  const startAt = patch.startAt !== undefined ? patch.startAt : current.startAt
  const dueAt = patch.dueAt !== undefined ? patch.dueAt : current.dueAt
  if (startAt && dueAt && startAt.getTime() > dueAt.getTime()) {
    return fail('invalid', 'O início precisa ser antes do prazo.')
  }

  if (patch.noteId && !(await noteBelongsTo(user.id, patch.noteId))) {
    return fail('not_found', NOTE_NOT_FOUND)
  }

  if (current.kind === 'event') {
    // Evento não muda de coluna, de status nem de prioridade (ex.: uma automação ou um
    // cliente antigo mandando isso por engano).
    delete patch.columnId
    delete patch.status
    delete patch.priority
    if (patch.startAt === null) return fail('invalid', 'Informe quando o evento começa.')
    const remindedAt = patch.remindAt !== undefined ? null : undefined
    await db
      .update(tasks)
      .set({ ...patch, remindedAt, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id), isNull(tasks.deletedAt)))
    return ok()
  }

  // Concluiu uma tarefa que repete: ela volta a ficar em aberto na próxima data (o mesmo
  // cálculo que o app faz na hora, para os dois lados darem o mesmo resultado).
  if (patch.status === 'done' && current.status !== 'done' && current.recurrence) {
    const next = advanceRecurringTask({ ...current, ...patch, recurrence: patch.recurrence ?? current.recurrence })
    if (next) {
      const todo = await defaultColumnFor(user.id, 'todo')
      await db
        .update(tasks)
        .set({
          ...patch,
          ...next,
          status: 'todo',
          columnId: todo?.id ?? null,
          remindedAt: null,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, id), eq(tasks.userId, user.id), isNull(tasks.deletedAt)))
      return ok()
    }
  }

  // Mudou de coluna: o status passa a ser a categoria dela. Mudou só o status (ex.:
  // marcou como feita na lista): vai para a primeira coluna dessa categoria.
  if (patch.columnId) {
    const column = await getColumnForUser(user.id, patch.columnId)
    if (!column) return fail('not_found', COLUMN_NOT_FOUND)
    patch.status = column.category
  } else if (patch.status && patch.status !== current.status) {
    const column = await defaultColumnFor(user.id, patch.status)
    if (column) patch.columnId = column.id
  }

  let completedAt: Date | null | undefined
  if (patch.status && patch.status !== current.status) {
    completedAt = patch.status === 'done' ? new Date() : null
  }

  // Lembrete novo (ou removido): volta a valer, mesmo que o anterior já tenha avisado.
  const remindedAt = patch.remindAt !== undefined ? null : undefined

  await db
    .update(tasks)
    .set({ ...patch, completedAt, remindedAt, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id), isNull(tasks.deletedAt)))

  return ok()
}

/** Soft delete, como as notas (deleted_at). Idempotente. */
export async function deleteTask(input: TaskIdInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(taskIdSchema, input)
  if (!parsed.success) return parsed.failure

  await db
    .update(tasks)
    .set({ deletedAt: new Date() })
    .where(and(eq(tasks.id, parsed.data.id), eq(tasks.userId, user.id), isNull(tasks.deletedAt)))
  return ok()
}

/* ── Colunas ──────────────────────────────────────────────────────────────── */

export async function createColumn(input: CreateColumnInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(createColumnSchema, input)
  if (!parsed.success) return parsed.failure

  await db
    .insert(taskColumns)
    .values({ ...parsed.data, userId: user.id })
    .onConflictDoNothing({ target: taskColumns.id })
  return ok()
}

export async function updateColumn(input: UpdateColumnInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(updateColumnSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, ...patch } = parsed.data

  const column = await getColumnForUser(user.id, id)
  if (!column) return fail('not_found', COLUMN_NOT_FOUND)

  await db.transaction(async (tx) => {
    await tx.update(taskColumns).set(patch).where(eq(taskColumns.id, id))
    // Mudou o tipo da coluna: as tarefas dela mudam de status junto.
    if (patch.category && patch.category !== column.category) {
      await tx
        .update(tasks)
        .set({
          status: patch.category,
          completedAt: patch.category === 'done' ? sql`coalesce(${tasks.completedAt}, now())` : null,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.columnId, id), eq(tasks.userId, user.id)))
    }
  })
  return ok()
}

/** Apaga a coluna levando as tarefas dela para `moveTo`. Não apaga a última coluna. */
export async function deleteColumn(input: DeleteColumnInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(deleteColumnSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, moveTo } = parsed.data

  if (id === moveTo) return fail('invalid', 'Escolha outra coluna para as tarefas.')
  const [column, target] = await Promise.all([
    getColumnForUser(user.id, id),
    getColumnForUser(user.id, moveTo),
  ])
  if (!column) return ok() // já apagada
  if (!target) return fail('not_found', COLUMN_NOT_FOUND)

  await db.transaction(async (tx) => {
    await tx
      .update(tasks)
      .set({
        columnId: target.id,
        status: target.category,
        completedAt: target.category === 'done' ? sql`coalesce(${tasks.completedAt}, now())` : null,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.columnId, id), eq(tasks.userId, user.id)))
    await tx.delete(taskColumns).where(eq(taskColumns.id, id))
  })
  return ok()
}

/* ── Automações ───────────────────────────────────────────────────────────── */

export async function createAutomation(input: CreateAutomationInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(createAutomationSchema, input)
  if (!parsed.success) return parsed.failure

  if ((await getPlan(user.id)).tier !== 'pro') {
    const [{ value }] = await db
      .select({ value: count() })
      .from(taskAutomations)
      .where(and(eq(taskAutomations.userId, user.id), eq(taskAutomations.enabled, true)))
    if (value >= FREE_AUTOMATION_LIMIT) {
      return fail('forbidden', `O plano grátis tem até ${FREE_AUTOMATION_LIMIT} automações ativas. No Pro são ilimitadas.`)
    }
  }

  await db
    .insert(taskAutomations)
    .values({ ...parsed.data, userId: user.id })
    .onConflictDoNothing({ target: taskAutomations.id })
  return ok()
}

export async function updateAutomation(input: UpdateAutomationInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(updateAutomationSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, enabled } = parsed.data

  if (enabled && (await getPlan(user.id)).tier !== 'pro') {
    const [{ value }] = await db
      .select({ value: count() })
      .from(taskAutomations)
      .where(and(eq(taskAutomations.userId, user.id), eq(taskAutomations.enabled, true)))
    if (value >= FREE_AUTOMATION_LIMIT) {
      return fail('forbidden', `O plano grátis tem até ${FREE_AUTOMATION_LIMIT} automações ativas. No Pro são ilimitadas.`)
    }
  }

  const [row] = await db
    .update(taskAutomations)
    .set({ enabled })
    .where(and(eq(taskAutomations.id, id), eq(taskAutomations.userId, user.id)))
    .returning({ id: taskAutomations.id })
  return row ? ok() : fail('not_found', 'Automação não encontrada.')
}

export async function deleteAutomation(input: TaskIdInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(taskIdSchema, input)
  if (!parsed.success) return parsed.failure
  await db
    .delete(taskAutomations)
    .where(and(eq(taskAutomations.id, parsed.data.id), eq(taskAutomations.userId, user.id)))
  return ok()
}

/* ── Foco (Pomodoro) ──────────────────────────────────────────────────────── */

/** Registra uma sessão de foco e soma os minutos na tarefa. Idempotente pelo id. */
export async function logFocusSession(input: LogFocusInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(logFocusSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, taskId, minutes } = parsed.data

  const task = taskId ? await getTaskForUser(user.id, taskId) : null

  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(focusSessions)
      .values({ id, userId: user.id, taskId: task?.id ?? null, minutes })
      .onConflictDoNothing({ target: focusSessions.id })
      .returning({ id: focusSessions.id })
    // Retry de uma sessão já registrada não soma de novo.
    if (inserted.length > 0 && task) {
      await tx
        .update(tasks)
        .set({ focusMinutes: sql`${tasks.focusMinutes} + ${minutes}` })
        .where(eq(tasks.id, task.id))
    }
  })
  return ok()
}
