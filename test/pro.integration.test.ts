import { beforeEach, describe, expect, it } from 'vitest'

import type { CheckoutInput } from '@/features/pro/catalog'
import { startCheckout } from '@/features/pro/server/actions'
import { db } from '@/server/db'
import { proGrants, subscriptions } from '@/server/db/schema'
import { getPlan } from '@/server/plan'
import { signInAs } from './auth-state'
import { ALICE, hasTestDb, resetDb } from './db'

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000)

describe.skipIf(!hasTestDb)('assinatura do Pro (integração)', () => {
  beforeEach(async () => {
    await resetDb()
    signInAs(ALICE)
  })

  it('sem gateway ainda: responde indisponível e não grava assinatura', async () => {
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ ok: false, code: 'unavailable' })
    expect(await startCheckout({ cycle: 'monthly', method: 'pix' })).toMatchObject({ ok: false, code: 'unavailable' })
    expect(await db.select().from(subscriptions)).toEqual([])
  })

  it('recusa plano ou forma de pagamento inválidos', async () => {
    const bad = { cycle: 'lifetime', method: 'card' } as unknown as CheckoutInput
    expect(await startCheckout(bad)).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('quem já paga o Pro não assina de novo; quem está no teste pode', async () => {
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'trialing', currentPeriodEnd: inDays(7) })
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ code: 'unavailable' })

    await db.update(subscriptions).set({ status: 'active', currentPeriodEnd: inDays(30) })
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ code: 'conflict' })
  })

  it('cortesia: pelo e-mail confirmado, sem caixa e espaço importarem; vencida não vale', async () => {
    const alice = { id: ALICE, email: ' Alice@Exemplo.com ', email_confirmed_at: '2026-01-01T00:00:00Z' }
    expect((await getPlan(alice)).tier).toBe('free')

    await db.insert(proGrants).values({ email: 'alice@exemplo.com', note: 'amiga' })
    expect(await getPlan(alice)).toEqual({ tier: 'pro', trialDaysLeft: null, courtesy: { until: null } })
    // E-mail não confirmado (ou sem e-mail) não pega a cortesia de ninguém.
    expect((await getPlan({ ...alice, email_confirmed_at: null })).tier).toBe('free')
    expect((await getPlan({ id: ALICE })).tier).toBe('free')

    await db.update(proGrants).set({ expiresAt: inDays(-1) })
    expect((await getPlan(alice)).tier).toBe('free')
    const until = inDays(30)
    await db.update(proGrants).set({ expiresAt: until })
    expect((await getPlan(alice)).courtesy).toEqual({ until })

    // Cortesia vence o teste grátis (sem contagem de dias); assinatura paga vence a cortesia.
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'trialing', currentPeriodEnd: inDays(7) })
    expect(await getPlan(alice)).toMatchObject({ trialDaysLeft: null, courtesy: { until } })
    await db.update(subscriptions).set({ status: 'active', currentPeriodEnd: inDays(300) })
    expect(await getPlan(alice)).toEqual({ tier: 'pro', trialDaysLeft: null, courtesy: null })
  })

  it('e-mail com maiúscula ou espaço é recusado na tabela de cortesias', async () => {
    await expect(db.insert(proGrants).values({ email: 'Bob@exemplo.com' })).rejects.toThrow()
    await expect(db.insert(proGrants).values({ email: ' bob@exemplo.com' })).rejects.toThrow()
  })

  it('cortesia sem prazo não assina; com prazo pode assinar para continuar depois', async () => {
    signInAs(ALICE, {}, { email: 'alice@exemplo.com' })
    await db.insert(proGrants).values({ email: 'alice@exemplo.com' })
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ ok: false, code: 'conflict' })
    await db.update(proGrants).set({ expiresAt: inDays(10) })
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ code: 'unavailable' })
  })

  it('exige login', async () => {
    signInAs(null)
    await expect(startCheckout({ cycle: 'monthly', method: 'card' })).rejects.toThrow('NEXT_REDIRECT')
  })
})
