import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createNote, setNoteReminder, trashNote } from '@/features/notes/server/actions'
import { docFromTitleAndText } from '@/features/notes/utils'
import { claimReminder, deletePushSubscription, markReminded, savePushSubscription } from '@/features/reminders/server/actions'
import { claimDueReminders, sendDueReminders } from '@/features/reminders/server/push'
import { createTask, updateTask } from '@/features/tasks/server/actions'
import { ensureDefaultColumns } from '@/features/tasks/server/queries'
import { GET as cron } from '@/app/api/cron/reminders/route'
import { newId } from '@/lib/id'
import { db } from '@/server/db'
import { notes, pushSubscriptions, tasks } from '@/server/db/schema'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

const sent = vi.hoisted(() => ({ calls: [] as { endpoint: string; payload: string }[], fail: new Map<string, number>() }))
vi.mock('web-push', () => ({
  default: {
    setVapidDetails: () => undefined,
    sendNotification: async (sub: { endpoint: string }, payload: string) => {
      const status = sent.fail.get(sub.endpoint)
      if (status) throw Object.assign(new Error('push falhou'), { statusCode: status })
      sent.calls.push({ endpoint: sub.endpoint, payload })
    },
  },
}))

const ago = (min: number) => new Date(Date.now() - min * 60_000)
const inMin = (min: number) => new Date(Date.now() + min * 60_000)

async function noteWithReminder(userId: string, remindAt: Date, title = 'Ligar para o banco') {
  signInAs(userId)
  const id = newId()
  await createNote({ id, content: docFromTitleAndText(title, 'antes das 17h') })
  // A action aceita horário no passado (quem barra é o seletor): útil para testar vencidos.
  await setNoteReminder({ id, remindAt })
  return id
}

describe.skipIf(!hasTestDb)('lembretes (integração)', () => {
  beforeEach(async () => {
    await resetDb()
    sent.calls = []
    sent.fail.clear()
  })

  it('marcar e remover lembrete da nota; horário novo zera o "avisado"', async () => {
    const id = await noteWithReminder(ALICE, inMin(60))
    let [row] = await db.select().from(notes).where(eq(notes.id, id))
    expect(row.remindAt).toBeInstanceOf(Date)
    await db.update(notes).set({ remindedAt: new Date() }).where(eq(notes.id, id))
    await setNoteReminder({ id, remindAt: inMin(120) })
    ;[row] = await db.select().from(notes).where(eq(notes.id, id))
    expect(row.remindedAt).toBeNull()
    await setNoteReminder({ id, remindAt: null })
    ;[row] = await db.select().from(notes).where(eq(notes.id, id))
    expect(row.remindAt).toBeNull()
  })

  it('lembrete de nota de outra pessoa: não encontrado', async () => {
    const id = await noteWithReminder(ALICE, inMin(5))
    signInAs(BOB)
    expect(await setNoteReminder({ id, remindAt: null })).toMatchObject({ ok: false, code: 'not_found' })
  })

  it('claimReminder: o primeiro pega; o segundo não repete; antes da hora não pega', async () => {
    const remindAt = ago(1)
    const id = await noteWithReminder(ALICE, remindAt)
    expect(await claimReminder({ kind: 'note', id, remindAt })).toEqual({ ok: true, claimed: true })
    expect(await claimReminder({ kind: 'note', id, remindAt })).toEqual({ ok: true, claimed: false })

    const future = inMin(30)
    const other = await noteWithReminder(ALICE, future)
    const [row] = await db.select().from(notes).where(eq(notes.id, other))
    expect(row.remindedAt).toBeNull()
    // Horário diferente do servidor (ex.: criado offline): quem chamou avisa pelo que tem.
    expect(await claimReminder({ kind: 'note', id: other, remindAt: ago(5) })).toEqual({ ok: true, claimed: true })
  })

  it('markReminded (fila offline) marca sem avisar de novo', async () => {
    const remindAt = ago(3)
    const id = await noteWithReminder(ALICE, remindAt)
    await markReminded({ kind: 'note', id, remindAt })
    expect(await claimReminder({ kind: 'note', id, remindAt })).toEqual({ ok: true, claimed: false })
  })

  it('tarefa: remindAt no create/update; trocar o horário volta a valer', async () => {
    signInAs(ALICE)
    await ensureDefaultColumns(ALICE, newId)
    const id = newId()
    await createTask({ id, title: 'Pagar boleto', remindAt: ago(2) })
    const claimed = await claimDueReminders()
    expect(claimed.map((c) => c.payload.title)).toEqual(['Lembrete: Pagar boleto'])
    await updateTask({ id, remindAt: ago(1) })
    const [row] = await db.select().from(tasks).where(eq(tasks.id, id))
    expect(row.remindedAt).toBeNull()
  })

  it('evento que repete: depois do aviso, o lembrete passa para a próxima vez', async () => {
    signInAs(ALICE)
    const now = new Date()
    const startAt = new Date(now.getTime() + 10 * 60_000) // começa daqui a 10 min, avisa 15 min antes
    const id = newId()
    await createTask({
      id,
      title: 'Daily',
      kind: 'event',
      startAt,
      dueAt: new Date(startAt.getTime() + 15 * 60_000),
      remindAt: new Date(startAt.getTime() - 15 * 60_000),
      recurrence: { freq: 'daily', interval: 1 },
    })
    const claimed = await claimDueReminders()
    expect(claimed.map((c) => c.payload.title)).toEqual(['Evento: Daily'])
    const [row] = await db.select().from(tasks).where(eq(tasks.id, id))
    expect(row.remindAt).toEqual(new Date(startAt.getTime() + 86_400_000 - 15 * 60_000))
    expect(await claimDueReminders()).toEqual([])

    // Pelo aparelho (claimReminder) também anda.
    const other = newId()
    const remindAt = ago(1)
    await createTask({
      id: other,
      title: 'Remédio',
      kind: 'event',
      startAt,
      remindAt,
      recurrence: { freq: 'weekly', interval: 1 },
    })
    expect(await claimReminder({ kind: 'task', id: other, remindAt })).toMatchObject({ claimed: true })
    const [weekly] = await db.select().from(tasks).where(eq(tasks.id, other))
    expect(weekly.remindAt!.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000)
  })

  it('agendador: só vencidos, sem lixeira e sem tarefas concluídas, uma vez só', async () => {
    const due = await noteWithReminder(ALICE, ago(1), 'Vencida')
    await noteWithReminder(ALICE, inMin(10), 'Futura')
    const trashed = await noteWithReminder(ALICE, ago(1), 'Lixeira')
    await trashNote({ id: trashed })
    await ensureDefaultColumns(ALICE, newId)
    await createTask({ id: newId(), title: 'Feita', status: 'done', remindAt: ago(1) })

    const first = await claimDueReminders()
    expect(first.map((c) => c.payload.url)).toEqual([`/?nota=${due}`])
    expect(first[0].payload).toMatchObject({ title: 'Lembrete: Vencida', body: 'antes das 17h' })
    expect(await claimDueReminders()).toEqual([])
  })

  it('envio: só para os aparelhos do dono; aparelho expirado (410) sai da tabela', async () => {
    signInAs(ALICE)
    await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/alice-1', keys: { p256dh: 'p', auth: 'a' } })
    await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/alice-old', keys: { p256dh: 'p', auth: 'a' } })
    signInAs(BOB)
    await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/bob', keys: { p256dh: 'p', auth: 'a' } })
    sent.fail.set('https://fcm.googleapis.com/fcm/send/alice-old', 410)

    await noteWithReminder(ALICE, ago(1))
    const result = await sendDueReminders()
    expect(result).toEqual({ reminders: 1, sent: 1, removed: 1 })
    expect(sent.calls.map((c) => c.endpoint)).toEqual(['https://fcm.googleapis.com/fcm/send/alice-1'])
    expect(JSON.parse(sent.calls[0].payload)).toMatchObject({ title: 'Lembrete: Ligar para o banco' })
    const left = await db.select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions)
    expect(left.map((r) => r.endpoint).sort()).toEqual(['https://fcm.googleapis.com/fcm/send/alice-1', 'https://fcm.googleapis.com/fcm/send/bob'])
  })

  it('inscrição: só serviços de push reais (sem SSRF); apagar só o próprio', async () => {
    signInAs(ALICE)
    expect(await savePushSubscription({ endpoint: 'http://inseguro', keys: { p256dh: 'p', auth: 'a' } })).toMatchObject({ ok: false })
    expect(await savePushSubscription({ endpoint: 'https://vitima.example/x', keys: { p256dh: 'p', auth: 'a' } })).toMatchObject({ ok: false })
    expect(await savePushSubscription({ endpoint: 'https://10.0.0.1/x', keys: { p256dh: 'p', auth: 'a' } })).toMatchObject({ ok: false })
    await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'p', auth: 'a' } })
    signInAs(BOB)
    await deletePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/x' })
    expect(await db.select().from(pushSubscriptions)).toHaveLength(1)
  })

  it('quem sabe o endpoint de outra pessoa não toma o aparelho dela', async () => {
    signInAs(ALICE)
    await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/da-alice', keys: { p256dh: 'p', auth: 'a' } })
    signInAs(BOB)
    expect(await savePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/da-alice', keys: { p256dh: 'bob', auth: 'bob' } })).toEqual({ ok: true })
    const [row] = await db.select().from(pushSubscriptions)
    expect(row).toMatchObject({ userId: ALICE, p256dh: 'p', auth: 'a' })
  })

  it('no máximo 10 aparelhos por pessoa: os mais antigos saem', async () => {
    signInAs(ALICE)
    for (let i = 0; i < 13; i++) {
      await savePushSubscription({ endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, keys: { p256dh: 'p', auth: 'a' } })
    }
    const left = await db.select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions)
    expect(left).toHaveLength(10)
    expect(left.map((r) => r.endpoint)).toContain('https://fcm.googleapis.com/fcm/send/12')
    expect(left.map((r) => r.endpoint)).not.toContain('https://fcm.googleapis.com/fcm/send/0')
  })

  it('agendador pega no máximo um lote por vez (o resto fica para o minuto seguinte)', async () => {
    signInAs(ALICE)
    const values = Array.from({ length: 520 }, (_, i) => ({
      id: newId(),
      userId: ALICE,
      title: `N${i}`,
      content: docFromTitleAndText(`N${i}`, ''),
      remindAt: ago(1),
    }))
    await db.insert(notes).values(values)
    expect(await claimDueReminders()).toHaveLength(500)
    expect(await claimDueReminders()).toHaveLength(20)
  })

  it('rota do agendador: sem segredo 503, segredo errado 401, certo envia', async () => {
    const call = (auth?: string) => cron(new Request('http://x/api/cron/reminders', { headers: auth ? { authorization: auth } : {} }))
    vi.stubEnv('CRON_SECRET', '')
    expect((await call()).status).toBe(503)
    vi.stubEnv('CRON_SECRET', 'segredo-de-teste')
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub')
    vi.stubEnv('VAPID_PRIVATE_KEY', 'priv')
    expect((await call('Bearer errado')).status).toBe(401)
    const ok = await call('Bearer segredo-de-teste')
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ reminders: 0, sent: 0, removed: 0 })
    vi.unstubAllEnvs()
  })
})
