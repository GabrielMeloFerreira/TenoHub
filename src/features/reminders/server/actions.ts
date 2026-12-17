'use server'

import { and, asc, eq, gte, isNull, lte, ne, or, sql } from 'drizzle-orm'

import { ok, parseInput, type ActionResult } from '@/lib/action-result'
import { newId } from '@/lib/id'
import { requireUser } from '@/server/auth'
import { rollRecurringReminders } from '@/features/tasks/server/recurrence'
import { MAX_PUSH_DEVICES } from '../push-hosts'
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
  if (row) {
    if (parsed.data.kind === 'task') await rollRecurringReminders([parsed.data.id])
    return ok({ claimed: true })
  }
  return ok({ claimed: !(await alreadyReminded(user.id, parsed.data)) })
}

/** Marca como avisado o que um aparelho mostrou sem conseguir falar com o servidor (fila offline). */
export async function markReminded(input: ReminderRef): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(reminderRefSchema, input)
  if (!parsed.success) return parsed.failure
  const [row] = await claimQuery(user.id, parsed.data)
  if (row && parsed.data.kind === 'task') await rollRecurringReminders([parsed.data.id])
  return ok()
}

/** Guarda este aparelho para receber notificações com o app fechado. Idempotente. */
export async function savePushSubscription(input: PushSubscriptionInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(pushSubscriptionSchema, input)
  if (!parsed.success) return parsed.failure
  const { endpoint, keys } = parsed.data

  // Endpoint já salvo: só o próprio dono atualiza as chaves. Quem souber o endpoint de
  // outra pessoa não consegue tomar o aparelho dela (o logout apaga a inscrição, então o
  // mesmo navegador com outra conta volta a funcionar normalmente).
  await db
    .insert(pushSubscriptions)
    .values({ id: newId(), userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { p256dh: keys.p256dh, auth: keys.auth },
      setWhere: eq(pushSubscriptions.userId, user.id),
    })

  // No máximo MAX_PUSH_DEVICES aparelhos por pessoa: os mais antigos saem.
  const devices = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, user.id), ne(pushSubscriptions.endpoint, endpoint)))
    .orderBy(asc(pushSubscriptions.createdAt))
  const excess = devices.length + 1 - MAX_PUSH_DEVICES
  for (const device of devices.slice(0, Math.max(0, excess))) {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, device.id))
  }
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
