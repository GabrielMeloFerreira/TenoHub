'use server'

import { and, eq, gte, isNull, lte, or, sql } from 'drizzle-orm'

import { ok, parseInput, type ActionResult } from '@/lib/action-result'
import { newId } from '@/lib/id'
import { requireUser } from '@/server/auth'
import { db } from '@/server/db'
import { notes, pushSubscriptions, tasks } from '@/server/db/schema'
import {
  pushEndpointSchema,
  pushSubscriptionSchema,
  reminderRefSchema,
  type PushSubscriptionInput,
  type ReminderRef,
} from './schema'

/*
 * Lembretes: quem avisa. O aparelho com o app aberto "pega" o lembrete vencido antes de
 * mostrar a notificação (claimReminder); o agendador do servidor (Web Push) faz o mesmo
 * no banco. Quem marcar `reminded_at` primeiro avisa; o outro não repete.
 */

/** Tolerância para relógio do aparelho um pouco adiantado. */
const CLOCK_SKEW = sql`interval '2 minutes'`

function claimQuery(userId: string, { kind, id, remindAt }: { kind: 'note' | 'task'; id: string; remindAt: Date }) {
  if (kind === 'note') {
    return db
      .update(notes)
      .set({ remindedAt: new Date() })
      .where(
        and(
          eq(notes.id, id),
          eq(notes.userId, userId),
          eq(notes.remindAt, remindAt),
          lte(notes.remindAt, sql`now() + ${CLOCK_SKEW}`),
          or(isNull(notes.remindedAt), sql`${notes.remindedAt} < ${notes.remindAt}`)
        )
      )
      .returning({ id: notes.id })
  }
  return db
    .update(tasks)
    .set({ remindedAt: new Date() })
    .where(
      and(
        eq(tasks.id, id),
        eq(tasks.userId, userId),
        eq(tasks.remindAt, remindAt),
        lte(tasks.remindAt, sql`now() + ${CLOCK_SKEW}`),
        or(isNull(tasks.remindedAt), sql`${tasks.remindedAt} < ${tasks.remindAt}`)
      )
    )
    .returning({ id: tasks.id })
}

/** Já avisado por outro aparelho ou pelo servidor (para este mesmo horário)? */
async function alreadyReminded(userId: string, { kind, id, remindAt }: { kind: 'note' | 'task'; id: string; remindAt: Date }) {
  const table = kind === 'note' ? notes : tasks
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, id), eq(table.userId, userId), eq(table.remindAt, remindAt), gte(table.remindedAt, table.remindAt)))
    .limit(1)
  return Boolean(row)
}

/**
 * "Vou avisar este lembrete." `claimed: false` só quando outro já avisou — aí o aparelho
 * não repete. Se o lembrete ainda não chegou ao servidor (criado offline) ou mudou, quem
 * chamou avisa mesmo assim, pelo que tem.
 */
export async function claimReminder(input: ReminderRef): Promise<ActionResult<{ claimed: boolean }>> {
  const user = await requireUser()
  const parsed = parseInput(reminderRefSchema, input)
  if (!parsed.success) return parsed.failure

  const [row] = await claimQuery(user.id, parsed.data)
  if (row) return ok({ claimed: true })
  return ok({ claimed: !(await alreadyReminded(user.id, parsed.data)) })
}

/** Marca como avisado o que um aparelho mostrou sem conseguir falar com o servidor (fila offline). */
export async function markReminded(input: ReminderRef): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(reminderRefSchema, input)
  if (!parsed.success) return parsed.failure
  await claimQuery(user.id, parsed.data)
  return ok()
}

/** Guarda este aparelho para receber notificações com o app fechado. Idempotente. */
export async function savePushSubscription(input: PushSubscriptionInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(pushSubscriptionSchema, input)
  if (!parsed.success) return parsed.failure
  const { endpoint, keys } = parsed.data

  await db
    .insert(pushSubscriptions)
    .values({ id: newId(), userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      // Mesmo navegador com outra conta: o aparelho passa a ser desta.
      set: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth },
    })
  return ok()
}

export async function deletePushSubscription(input: { endpoint: string }): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(pushEndpointSchema, input)
  if (!parsed.success) return parsed.failure
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, parsed.data.endpoint), eq(pushSubscriptions.userId, user.id)))
  return ok()
}
