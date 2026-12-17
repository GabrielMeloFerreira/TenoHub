import superjson from 'superjson'
import { beforeEach, describe, expect, it } from 'vitest'

import { GET as getNotes } from '@/app/api/notes/route'
import { GET as getTasks } from '@/app/api/tasks/route'
import { createNote, deleteNoteForever, setNoteFlags, setNoteReminder, trashNote } from '@/features/notes/server/actions'
import { docFromTitleAndText } from '@/features/notes/utils'
import { claimDueReminders } from '@/features/reminders/server/push'
import { createTask, deleteTask, updateTask } from '@/features/tasks/server/actions'
import { ensureDefaultColumns } from '@/features/tasks/server/queries'
import { newId } from '@/lib/id'
import type { SyncPage } from '@/lib/sync'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

type Row = { id: string; title: string; deletedAt: Date | null; isFavorite?: boolean }

async function page(route: typeof getNotes, path: string, since?: Date) {
  const url = `http://localhost${path}?sync=1${since ? `&since=${encodeURIComponent(since.toISOString())}` : ''}`
  const res = await route(new Request(url))
  expect(res.status).toBe(200)
  return superjson.parse<SyncPage<Row>>(await res.text())
}

const tick = () => new Promise((r) => setTimeout(r, 15))

async function note(title: string) {
  const id = newId()
  await createNote({ id, content: docFromTitleAndText(title, '') })
  return id
}

describe.skipIf(!hasTestDb)('sync incremental (integração)', () => {
  beforeEach(async () => {
    await resetDb()
  })

  it('primeira página: lista inteira, total e cursor (com margem)', async () => {
    signInAs(BOB)
    await note('Do Bob')
    signInAs(ALICE)
    await note('A')
    await note('B')
    const first = await page(getNotes, '/api/notes')
    expect(first.full).toBe(true)
    expect(first.rows.map((r) => r.title).sort()).toEqual(['A', 'B'])
    expect(first.total).toBe(2)
    expect(first.cursor).toBeInstanceOf(Date)
    expect(first.cursor.getTime()).toBeLessThan(Date.now() - 30_000)
  })

  it('delta: só o que mudou depois (qualquer campo, pelo trigger), inclusive excluídos', async () => {
    signInAs(ALICE)
    const a = await note('A')
    const b = await note('B')
    await note('C')
    await tick()
    const since = new Date()
    await tick()

    await setNoteFlags({ id: a, isFavorite: true })
    await trashNote({ id: b })
    const delta = await page(getNotes, '/api/notes', since)
    expect(delta.full).toBe(false)
    const byTitle = Object.fromEntries(delta.rows.map((r) => [r.title, r]))
    expect(Object.keys(byTitle).sort()).toEqual(['A', 'B'])
    expect(byTitle.A.isFavorite).toBe(true)
    expect(byTitle.B.deletedAt).toBeInstanceOf(Date)
    expect(delta.total).toBe(2)

    // Apagada de vez: some do delta, mas a contagem denuncia (o cliente recarrega tudo).
    await deleteNoteForever({ id: b })
    expect((await page(getNotes, '/api/notes', since)).total).toBe(2)
  })

  it('o agendador de lembretes também conta como alteração', async () => {
    signInAs(ALICE)
    const id = await note('Lembrar')
    await setNoteReminder({ id, remindAt: new Date(Date.now() - 60_000) })
    await tick()
    const since = new Date()
    await tick()
    await claimDueReminders()
    const delta = await page(getNotes, '/api/notes', since)
    expect(delta.rows.map((r) => r.id)).toEqual([id])
  })

  it('since inválido = lista inteira; dados de outro usuário nunca vêm', async () => {
    signInAs(BOB)
    await note('Do Bob')
    signInAs(ALICE)
    await note('Minha')
    const res = await getNotes(new Request('http://localhost/api/notes?sync=1&since=lixo'))
    const body = superjson.parse<SyncPage<Row>>(await res.text())
    expect(body.full).toBe(true)
    expect(body.rows.map((r) => r.title)).toEqual(['Minha'])
    const delta = await page(getNotes, '/api/notes', new Date(0))
    expect(delta.rows.map((r) => r.title)).toEqual(['Minha'])
  })

  it('tarefas: delta com atualização e exclusão', async () => {
    signInAs(ALICE)
    await ensureDefaultColumns(ALICE, newId)
    const t1 = newId()
    const t2 = newId()
    await createTask({ id: t1, title: 'Um' })
    await createTask({ id: t2, title: 'Dois' })
    await tick()
    const since = new Date()
    await tick()
    await updateTask({ id: t1, priority: 3 })
    await deleteTask({ id: t2 })
    const delta = await page(getTasks, '/api/tasks', since)
    expect(delta.rows.map((r) => r.title).sort()).toEqual(['Dois', 'Um'])
    expect(delta.rows.find((r) => r.title === 'Dois')!.deletedAt).toBeInstanceOf(Date)
    expect(delta.total).toBe(1)
  })
})
