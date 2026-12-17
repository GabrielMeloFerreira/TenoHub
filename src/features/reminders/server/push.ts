import 'server-only'

import { and, inArray, isNotNull, isNull, lte, ne, or, sql, type SQL } from 'drizzle-orm'
import webpush from 'web-push'

import { db } from '@/server/db'
import { notes, pushSubscriptions, tasks } from '@/server/db/schema'
import { rollRecurringReminders } from '@/features/tasks/server/recurrence'
import { noteReminderText, reminderUrl, taskReminderText, type ReminderKind } from '../model'
import { isPushEndpoint } from '../push-hosts'

/*
 * Notificações com o app fechado (Web Push). Um agendador externo chama
 * /api/cron/reminders a cada minuto (ver README › Lembretes); aqui os lembretes vencidos
 * são marcados como avisados e enviados para os aparelhos inscritos do dono.
 *
 * Variáveis: NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT
 * (mailto: ou https:). Gere o par com `npx web-push generate-vapid-keys`.
 */

export function pushConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

let configured = false
function configure() {
  if (configured) return
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:contato@tenohub.app',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  )
  configured = true
}

export type PushPayload = { title: string; body: string; url: string; tag: string }

/** Lembretes por tabela a cada execução (o resto fica para o minuto seguinte). */
const CLAIM_BATCH = 500
/** Envios simultâneos e tempo máximo de cada um: um serviço lento não trava os outros. */
const SEND_CONCURRENCY = 20
const SEND_TIMEOUT_MS = 10_000

type Claimed = { kind: ReminderKind; userId: string; payload: PushPayload }

const notReminded = (remindedAt: typeof notes.remindedAt | typeof tasks.remindedAt, remindAt: typeof notes.remindAt | typeof tasks.remindAt) =>
  or(isNull(remindedAt), sql`${remindedAt} < ${remindAt}`)

/**
 * Marca como avisados (atomicamente) os lembretes vencidos e devolve o que enviar.
 * No máximo CLAIM_BATCH por tabela; a condição repetida no UPDATE impede que duas
 * execuções simultâneas peguem o mesmo lembrete.
 */
export async function claimDueReminders(now = new Date()): Promise<Claimed[]> {
  const noteDue: SQL = and(
    isNotNull(notes.remindAt),
    lte(notes.remindAt, now),
    isNull(notes.deletedAt),
    notReminded(notes.remindedAt, notes.remindAt)
  )!
  const dueNotes = await db
    .update(notes)
    .set({ remindedAt: now })
    .where(and(noteDue, inArray(notes.id, db.select({ id: notes.id }).from(notes).where(noteDue).limit(CLAIM_BATCH))))
    .returning({ id: notes.id, userId: notes.userId, title: notes.title, plainText: notes.plainText })

  const taskDue: SQL = and(
    isNotNull(tasks.remindAt),
    lte(tasks.remindAt, now),
    isNull(tasks.deletedAt),
    ne(tasks.status, 'done'),
    notReminded(tasks.remindedAt, tasks.remindAt)
  )!
  const dueTasks = await db
    .update(tasks)
    .set({ remindedAt: now })
    .where(and(taskDue, inArray(tasks.id, db.select({ id: tasks.id }).from(tasks).where(taskDue).limit(CLAIM_BATCH))))
    .returning({
      id: tasks.id,
      userId: tasks.userId,
      title: tasks.title,
      dueAt: tasks.dueAt,
      kind: tasks.kind,
      startAt: tasks.startAt,
      allDay: tasks.allDay,
    })

  // Eventos que repetem: o lembrete já passa para a próxima repetição.
  await rollRecurringReminders(dueTasks.map((t) => t.id))

  return [
    ...dueNotes.map((n) => {
      // plainText começa pelo título: o corpo da notificação mostra o resto.
      const preview = n.plainText.startsWith(n.title) ? n.plainText.slice(n.title.length) : n.plainText
      return {
        kind: 'note' as const,
        userId: n.userId,
        payload: { ...noteReminderText({ title: n.title, preview }), url: reminderUrl('note', n.id), tag: `note-${n.id}` },
      }
    }),
    ...dueTasks.map((t) => ({
      kind: 'task' as const,
      userId: t.userId,
      payload: { ...taskReminderText(t, now), url: reminderUrl('task', t.id), tag: `task-${t.id}` },
    })),
  ]
}

/** Envia os lembretes vencidos. Aparelhos que o serviço de push diz não existirem mais saem da tabela. */
export async function sendDueReminders(now = new Date()) {
  configure()
  const claimed = await claimDueReminders(now)
  if (claimed.length === 0) return { reminders: 0, sent: 0, removed: 0 }

  const userIds = [...new Set(claimed.map((c) => c.userId))]
  // Só endpoints de serviços de push reais (defesa extra além da validação ao salvar).
  const subs = (await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds))).filter(
    (s) => isPushEndpoint(s.endpoint)
  )

  const jobs = claimed.flatMap((reminder) =>
    subs.filter((s) => s.userId === reminder.userId).map((sub) => ({ reminder, sub }))
  )

  let sent = 0
  const gone: string[] = []
  let next = 0
  async function worker() {
    while (next < jobs.length) {
      const { reminder, sub } = jobs[next++]
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(reminder.payload),
          { TTL: 60 * 60, urgency: 'high', timeout: SEND_TIMEOUT_MS }
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) gone.push(sub.endpoint)
        else console.error('[push] falha ao enviar:', status ?? e)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(SEND_CONCURRENCY, jobs.length) }, worker))
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone))
  return { reminders: claimed.length, sent, removed: gone.length }
}
