import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteAccount, sendFeedback } from '@/features/account/server/actions'
import { getStripe, resetStripeClient } from '@/features/pro/server/stripe'
import { createNote } from '@/features/notes/server/actions'
import { docFromTitleAndText } from '@/features/notes/utils'
import { createTask } from '@/features/tasks/server/actions'
import { ensureDefaultColumns } from '@/features/tasks/server/queries'
import { newId } from '@/lib/id'
import { db } from '@/server/db'
import { feedback, notes, subscriptions, taskColumns, tasks } from '@/server/db/schema'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

// Supabase Admin (service role) simulado: Storage e exclusão do login.
const supa = vi.hoisted(() => ({
  files: new Map<string, string[]>(),
  removed: [] as string[],
  deletedUsers: [] as string[],
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        list: async (folder: string) => ({ data: (supa.files.get(folder) ?? []).map((name) => ({ name })), error: null }),
        remove: async (paths: string[]) => {
          supa.removed.push(...paths)
          const folder = paths[0]?.split('/')[0]
          if (folder) supa.files.set(folder, [])
          return { error: null }
        },
      }),
    },
    auth: { admin: { deleteUser: async (id: string) => (supa.deletedUsers.push(id), { error: null }) } },
  }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signOut: async () => ({}) } }) }))

async function seed(userId: string) {
  signInAs(userId)
  await ensureDefaultColumns(userId, newId)
  await createNote({ id: newId(), content: docFromTitleAndText('Nota', 'x') })
  await createTask({ id: newId(), title: 'Tarefa' })
}

describe.skipIf(!hasTestDb)('conta: feedback e exclusão (integração)', () => {
  beforeEach(async () => {
    await resetDb()
    supa.files.clear()
    supa.removed = []
    supa.deletedUsers = []
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    resetStripeClient()
  })

  it('feedback: valida, guarda e limita a 5 por hora', async () => {
    signInAs(ALICE)
    expect(await sendFeedback({ id: newId(), kind: 'bug', message: 'oi', allowContact: false })).toMatchObject({ ok: false, code: 'invalid' })
    for (let i = 0; i < 5; i++) {
      expect(await sendFeedback({ id: newId(), kind: 'idea', message: `Ideia número ${i}`, allowContact: i === 0, context: { screen: 'notes' } })).toEqual({ ok: true })
    }
    expect(await sendFeedback({ id: newId(), kind: 'idea', message: 'Mais uma ideia', allowContact: false })).toMatchObject({ ok: false, code: 'invalid' })
    const rows = await db.select().from(feedback).where(eq(feedback.userId, ALICE))
    expect(rows).toHaveLength(5)
    expect(rows.every((r) => r.context.screen === 'notes')).toBe(true)
  })

  it('exclusão: apaga tudo da pessoa (e só dela), imagens e login', async () => {
    await seed(ALICE)
    await seed(BOB)
    supa.files.set(ALICE, ['img-1', 'img-2'])
    signInAs(ALICE)
    expect(await deleteAccount({ confirm: 'excluir' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await deleteAccount({ confirm: 'EXCLUIR' })).toEqual({ ok: true })

    for (const table of [notes, tasks, taskColumns]) {
      expect(await db.select().from(table).where(eq(table.userId, ALICE))).toHaveLength(0)
      expect((await db.select().from(table).where(eq(table.userId, BOB))).length).toBeGreaterThan(0)
    }
    expect(supa.removed).toEqual([`${ALICE}/img-1`, `${ALICE}/img-2`])
    expect(supa.deletedUsers).toEqual([ALICE])
  })

  it('assinatura ativa no cartão é cancelada antes; se o Stripe falhar, nada é apagado', async () => {
    await seed(ALICE)
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x')
    resetStripeClient()
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'active', provider: 'stripe', externalId: 'sub_123', customerId: 'cus_1' })
    const cancel = vi.spyOn(getStripe()!.subscriptions, 'cancel').mockRejectedValueOnce(new Error('fora do ar'))
    signInAs(ALICE)
    expect(await deleteAccount({ confirm: 'EXCLUIR' })).toMatchObject({ ok: false, code: 'unavailable' })
    expect((await db.select().from(notes).where(eq(notes.userId, ALICE))).length).toBe(1)

    cancel.mockResolvedValueOnce({} as never)
    expect(await deleteAccount({ confirm: 'EXCLUIR' })).toEqual({ ok: true })
    expect(cancel).toHaveBeenLastCalledWith('sub_123')
    expect(await db.select().from(subscriptions)).toEqual([])
  })

  it('sem a chave de serviço: avisa e não apaga nada', async () => {
    await seed(ALICE)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    signInAs(ALICE)
    expect(await deleteAccount({ confirm: 'EXCLUIR' })).toMatchObject({ ok: false, code: 'unavailable' })
    expect((await db.select().from(notes).where(eq(notes.userId, ALICE))).length).toBe(1)
  })
})
