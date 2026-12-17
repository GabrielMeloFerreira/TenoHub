import 'server-only'

import { and, eq, inArray, isNotNull } from 'drizzle-orm'

import { db } from '@/server/db'
import { tasks } from '@/server/db/schema'
import { nextReminderAt } from '../recurrence'

/**
 * Depois que o lembrete de um evento que repete foi avisado, ele passa para a próxima
 * repetição (mesma antecedência). Sem próxima (a série acabou), fica como está.
 */
export async function rollRecurringReminders(ids: string[]) {
  if (ids.length === 0) return
  const rows = await db
    .select({ id: tasks.id, startAt: tasks.startAt, remindAt: tasks.remindAt, recurrence: tasks.recurrence })
    .from(tasks)
    .where(and(inArray(tasks.id, ids), eq(tasks.kind, 'event'), isNotNull(tasks.recurrence), isNotNull(tasks.remindAt)))
  for (const row of rows) {
    if (!row.startAt || !row.remindAt || !row.recurrence) continue
    const next = nextReminderAt(row.startAt, row.recurrence, row.remindAt)
    if (!next) continue
    // reminded_at continua no passado: o lembrete novo fica pendente sozinho.
    await db
      .update(tasks)
      .set({ remindAt: next })
      .where(and(eq(tasks.id, row.id), eq(tasks.remindAt, row.remindAt)))
  }
}
