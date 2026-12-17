import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'

import { DEFAULT_APPEARANCE } from '@/features/appearance/catalog'
import { updateAppearance } from '@/features/appearance/server/actions'
import { getAppearance } from '@/features/appearance/server/queries'
import { db } from '@/server/db'
import { subscriptions, userPreferences } from '@/server/db/schema'
import { getPlan } from '@/server/plan'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000)

describe.skipIf(!hasTestDb)('aparência e plano (integração)', () => {
  beforeEach(async () => {
    await resetDb()
    await db.delete(userPreferences)
    signInAs(ALICE)
  })

  it('salva e lê a aparência da conta (por usuário)', async () => {
    expect(await getAppearance(ALICE)).toBeNull()
    const mine = { ...DEFAULT_APPEARANCE, theme: 'onyx' as const, accent: 'violet' as const, fontScale: 1.1 }
    expect(await updateAppearance(mine)).toEqual({ ok: true })
    expect(await getAppearance(ALICE)).toEqual(mine)
    expect(await getAppearance(BOB)).toBeNull()

    await updateAppearance({ ...mine, theme: 'paper' })
    expect((await getAppearance(ALICE))?.theme).toBe('paper')
  })

  it('plano grátis não salva recurso Pro', async () => {
    const result = await updateAppearance({ ...DEFAULT_APPEARANCE, theme: 'aurora' })
    expect(result).toMatchObject({ ok: false, code: 'forbidden' })
    expect(await getAppearance(ALICE)).toBeNull()
  })

  it('Pro ativo ou em teste salva; vencido não', async () => {
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'trialing', currentPeriodEnd: inDays(14) })
    expect(await getPlan({ id: ALICE })).toEqual({ tier: 'pro', trialDaysLeft: 14, courtesy: null })
    expect(await updateAppearance({ ...DEFAULT_APPEARANCE, theme: 'aurora', accent: 'custom', customAccent: '#123456' })).toEqual({ ok: true })

    await db.update(subscriptions).set({ status: 'active', currentPeriodEnd: inDays(-1) }).where(eq(subscriptions.userId, ALICE))
    expect((await getPlan({ id: ALICE })).tier).toBe('free')
    expect(await updateAppearance({ ...DEFAULT_APPEARANCE, theme: 'ocean' })).toMatchObject({ code: 'forbidden' })

    await db.update(subscriptions).set({ status: 'active', currentPeriodEnd: null }).where(eq(subscriptions.userId, ALICE))
    expect(await getPlan({ id: ALICE })).toEqual({ tier: 'pro', trialDaysLeft: null, courtesy: null })
  })

  it('assinatura cancelada ou de outro plano é grátis', async () => {
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'canceled' })
    expect((await getPlan({ id: ALICE })).tier).toBe('free')
    await db.update(subscriptions).set({ plan: 'free', status: 'active' }).where(eq(subscriptions.userId, ALICE))
    expect((await getPlan({ id: ALICE })).tier).toBe('free')
  })

  it('entrada inválida é recusada', async () => {
    expect(await updateAppearance({ ...DEFAULT_APPEARANCE, fontScale: 3 })).toMatchObject({ code: 'invalid' })
  })
})
