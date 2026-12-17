import { z } from 'zod'

import { actionSchema, triggerSchema } from '../automations'
import { RECURRENCE_FREQS } from '../recurrence'

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const
export const TASK_KINDS = ['task', 'event'] as const

const titleSchema = z.string().trim().min(1, 'Informe a tarefa.').max(500, 'Tarefa muito longa.')
const descriptionSchema = z.string().max(10_000, 'Descrição muito longa.')
const prioritySchema = z.number().int().min(0).max(4)
const statusSchema = z.enum(TASK_STATUSES)
const locationSchema = z.string().trim().max(200, 'Local muito longo.')
const dayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.')

/** Regra de repetição (ver features/tasks/recurrence). null = não repete. */
export const recurrenceSchema = z
  .object({
    freq: z.enum(RECURRENCE_FREQS),
    interval: z.number().int().min(1).max(365),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    day: z.number().int().min(1).max(31).optional(),
    until: dayKeySchema.nullable().optional(),
    count: z.number().int().min(1).max(999).nullable().optional(),
    exdates: z.array(dayKeySchema).max(500).optional(),
  })
  .nullable()

export const checklistSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(64),
      text: z.string().trim().max(500),
      done: z.boolean(),
    })
  )
  .max(100, 'Checklist muito longo.')

function datesInOrder(d: { startAt?: Date | null; dueAt?: Date | null }) {
  return !d.startAt || !d.dueAt || d.startAt.getTime() <= d.dueAt.getTime()
}
const DATE_ORDER = { message: 'O início precisa ser antes do prazo.', path: ['startAt'] }

export const createTaskSchema = z
  .object({
    id: z.uuid(),
    title: titleSchema,
    description: descriptionSchema.default(''),
    status: statusSchema.default('todo'),
    columnId: z.uuid().nullable().default(null),
    priority: prioritySchema.default(0),
    sortOrder: z.number().finite().default(0),
    startAt: z.date().nullable().default(null),
    dueAt: z.date().nullable().default(null),
    noteId: z.uuid().nullable().default(null),
    checklist: checklistSchema.default([]),
    remindAt: z.date().nullable().default(null),
    kind: z.enum(TASK_KINDS).default('task'),
    allDay: z.boolean().default(false),
    location: locationSchema.default(''),
    recurrence: recurrenceSchema.default(null),
  })
  .refine(datesInOrder, DATE_ORDER)
  .refine((d) => d.kind !== 'event' || d.startAt !== null, {
    message: 'Informe quando o evento começa.',
    path: ['startAt'],
  })

export const updateTaskSchema = z
  .object({
    id: z.uuid(),
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    status: statusSchema.optional(),
    columnId: z.uuid().nullable().optional(),
    priority: prioritySchema.optional(),
    sortOrder: z.number().finite().optional(),
    startAt: z.date().nullable().optional(),
    dueAt: z.date().nullable().optional(),
    noteId: z.uuid().nullable().optional(),
    checklist: checklistSchema.optional(),
    remindAt: z.date().nullable().optional(),
    allDay: z.boolean().optional(),
    location: locationSchema.optional(),
    recurrence: recurrenceSchema.optional(),
  })
  .refine((d) => Object.keys(d).some((k) => k !== 'id' && d[k as keyof typeof d] !== undefined), {
    message: 'Nada para atualizar.',
  })
  .refine(datesInOrder, DATE_ORDER)

export const taskIdSchema = z.object({ id: z.uuid() })

/* Colunas */
const columnNameSchema = z.string().trim().min(1, 'Informe um nome.').max(60, 'Nome muito longo.')
const columnColorSchema = z.enum(['gray', 'red', 'orange', 'amber', 'green', 'blue', 'violet', 'pink'])

export const createColumnSchema = z.object({
  id: z.uuid(),
  name: columnNameSchema,
  color: columnColorSchema.default('gray'),
  category: statusSchema.default('todo'),
  position: z.number().finite(),
})

export const updateColumnSchema = z
  .object({
    id: z.uuid(),
    name: columnNameSchema.optional(),
    color: columnColorSchema.optional(),
    category: statusSchema.optional(),
    position: z.number().finite().optional(),
  })
  .refine((d) => d.name !== undefined || d.color !== undefined || d.category !== undefined || d.position !== undefined, {
    message: 'Nada para atualizar.',
  })

export const deleteColumnSchema = z.object({ id: z.uuid(), moveTo: z.uuid() })

/* Automações */
export const createAutomationSchema = z.object({
  id: z.uuid(),
  trigger: triggerSchema,
  action: actionSchema,
})

export const updateAutomationSchema = z.object({ id: z.uuid(), enabled: z.boolean() })

/* Foco */
export const logFocusSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid().nullable(),
  minutes: z.number().int().min(1).max(240),
})

export type CreateTaskInput = z.input<typeof createTaskSchema>
export type UpdateTaskInput = z.input<typeof updateTaskSchema>
export type TaskIdInput = z.input<typeof taskIdSchema>
export type CreateColumnInput = z.input<typeof createColumnSchema>
export type UpdateColumnInput = z.input<typeof updateColumnSchema>
export type DeleteColumnInput = z.input<typeof deleteColumnSchema>
export type CreateAutomationInput = z.input<typeof createAutomationSchema>
export type UpdateAutomationInput = z.input<typeof updateAutomationSchema>
export type LogFocusInput = z.input<typeof logFocusSchema>
