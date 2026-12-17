import { eq } from 'drizzle-orm'
import Stripe from 'stripe'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as webhook } from '@/app/api/webhooks/stripe/route'
import { openBillingPortal, startCheckout } from '@/features/pro/server/actions'
import { applyStripeEvent, checkoutSessionParams, getStripe, resetStripeClient } from '@/features/pro/server/stripe'
import { db } from '@/server/db'
import { subscriptions } from '@/server/db/schema'
import { getBilling, getPlan } from '@/server/plan'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

vi.mock('next/headers', () => ({ headers: async () => new Headers({ origin: 'https://app.test' }) }))

const DAY = 86_400_000
const inDays = (d: number) => new Date(Date.now() + d * DAY)
const WEBHOOK_SECRET = 'whsec_teste'

const event = (type: string, object: object) => ({ id: `evt_${type}`, type, data: { object } }) as unknown as Stripe.Event

const pixSession = (overrides: object = {}) => ({
  id: 'cs_pix_1',
  object: 'checkout.session',
  mode: 'payment',
  payment_status: 'paid',
  client_reference_id: ALICE,
  customer: 'cus_alice',
  metadata: { userId: ALICE, cycle: 'monthly', method: 'pix' },
  ...overrides,
})

const subscription = (overrides: object = {}) => ({
  id: 'sub_1',
  object: 'subscription',
  status: 'active',
  customer: 'cus_alice',
  metadata: { userId: ALICE },
  items: { data: [{ current_period_end: Math.floor(inDays(30).getTime() / 1000) }] },
  ...overrides,
})

const fakeStripe = (sub: object) => ({ subscriptions: { retrieve: vi.fn(async () => sub) } }) as unknown as Pick<Stripe, 'subscriptions'>

async function row(userId = ALICE) {
  const [r] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId))
  return r ?? null
}

describe('checkoutSessionParams', () => {
  it('cartão: assinatura recorrente com o preço do catálogo', () => {
    const params = checkoutSessionParams({ userId: ALICE, email: 'a@b.c', customerId: null, cycle: 'yearly', method: 'card', siteUrl: 'https://app.test' })
    expect(params).toMatchObject({
      mode: 'subscription',
      allowed_payment_method_types: ['card'],
      client_reference_id: ALICE,
      customer_email: 'a@b.c',
      subscription_data: { metadata: { userId: ALICE, cycle: 'yearly' } },
      success_url: 'https://app.test/?tela=pro&checkout=sucesso',
      cancel_url: 'https://app.test/?tela=pro&checkout=cancelado',
      locale: 'pt-BR',
    })
    expect(params.line_items![0].price_data).toMatchObject({ currency: 'brl', unit_amount: 32388, recurring: { interval: 'year' } })
  })

  it('Pix: pagamento único, cria cliente, reaproveita o existente', () => {
    const params = checkoutSessionParams({ userId: ALICE, email: null, customerId: 'cus_1', cycle: 'monthly', method: 'pix', siteUrl: 'https://app.test' })
    expect(params).toMatchObject({ mode: 'payment', allowed_payment_method_types: ['pix'], customer: 'cus_1' })
    expect(params.line_items![0].price_data).not.toHaveProperty('recurring')
    expect(params.payment_intent_data).toMatchObject({ metadata: { userId: ALICE } })
  })
})

describe.skipIf(!hasTestDb)('Stripe (integração)', () => {
  beforeEach(async () => {
    await resetDb()
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake')
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', WEBHOOK_SECRET)
    resetStripeClient()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    resetStripeClient()
  })

  it('Pix pago libera o período; repetir o evento não soma de novo; novo Pix soma ao que falta', async () => {
    await applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({}))
    const first = await row()
    expect(first).toMatchObject({ plan: 'pro', status: 'active', provider: 'stripe', externalId: 'cs_pix_1', customerId: 'cus_alice' })
    const end1 = first!.currentPeriodEnd!.getTime()
    expect(end1).toBeGreaterThan(inDays(27).getTime())

    await applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({}))
    expect((await row())!.currentPeriodEnd!.getTime()).toBe(end1)

    await applyStripeEvent(event('checkout.session.completed', pixSession({ id: 'cs_pix_2', metadata: { userId: ALICE, cycle: 'yearly' } })), fakeStripe({}))
    expect((await row())!.currentPeriodEnd!.getTime()).toBeGreaterThan(end1 + 360 * DAY)
    expect(await getBilling(ALICE)).toMatchObject({ enabled: true, method: 'pix' })
  })

  it('a mesma sessão entregue várias vezes ao mesmo tempo soma um período só', async () => {
    await Promise.all([
      applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({})),
      applyStripeEvent(event('checkout.session.async_payment_succeeded', pixSession()), fakeStripe({})),
      applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({})),
    ])
    const end = (await row())!.currentPeriodEnd!.getTime()
    expect(end).toBeLessThan(inDays(32).getTime())
    // Sessão antiga reentregue depois de um Pix novo: não soma de novo.
    await applyStripeEvent(event('checkout.session.completed', pixSession({ id: 'cs_pix_2', metadata: { userId: ALICE, cycle: 'monthly' } })), fakeStripe({}))
    const afterSecond = (await row())!.currentPeriodEnd!.getTime()
    await applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({}))
    expect((await row())!.currentPeriodEnd!.getTime()).toBe(afterSecond)
  })

  it('dois Pix diferentes ao mesmo tempo somam os dois períodos', async () => {
    await Promise.all([
      applyStripeEvent(event('checkout.session.completed', pixSession({ id: 'cs_a' })), fakeStripe({})),
      applyStripeEvent(event('checkout.session.completed', pixSession({ id: 'cs_b' })), fakeStripe({})),
    ])
    expect((await row())!.currentPeriodEnd!.getTime()).toBeGreaterThan(inDays(58).getTime())
  })

  it('Pix ainda não pago não libera; libera no async_payment_succeeded', async () => {
    await applyStripeEvent(event('checkout.session.completed', pixSession({ payment_status: 'unpaid' })), fakeStripe({}))
    expect(await row()).toBeNull()
    await applyStripeEvent(event('checkout.session.async_payment_succeeded', pixSession()), fakeStripe({}))
    expect((await getPlan({ id: ALICE })).tier).toBe('pro')
  })

  it('cartão: checkout concluído grava a assinatura; cancelada tira o Pro', async () => {
    const sub = subscription()
    await applyStripeEvent(
      event('checkout.session.completed', { id: 'cs_card', mode: 'subscription', client_reference_id: ALICE, customer: 'cus_alice', subscription: 'sub_1', metadata: {} }),
      fakeStripe(sub)
    )
    expect(await row()).toMatchObject({ status: 'active', externalId: 'sub_1', customerId: 'cus_alice' })
    expect(await getBilling(ALICE)).toMatchObject({ method: 'card' })

    await applyStripeEvent(event('customer.subscription.deleted', subscription({ status: 'canceled', metadata: {} })), fakeStripe({}))
    expect((await getPlan({ id: ALICE })).tier).toBe('free')
  })

  it('evento de assinatura antiga e cancelada não derruba um Pix válido', async () => {
    await applyStripeEvent(event('checkout.session.completed', pixSession()), fakeStripe({}))
    await applyStripeEvent(event('customer.subscription.deleted', subscription({ id: 'sub_velha', status: 'canceled' })), fakeStripe({}))
    expect(await row()).toMatchObject({ status: 'active', externalId: 'cs_pix_1' })
  })

  it('webhook: assinatura inválida 400; válida aplica o evento', async () => {
    const payload = JSON.stringify(event('checkout.session.completed', pixSession()))
    const bad = await webhook(new Request('http://x', { method: 'POST', body: payload, headers: { 'stripe-signature': 't=1,v1=errado' } }))
    expect(bad.status).toBe(400)
    expect(await row()).toBeNull()

    const header = getStripe()!.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET })
    const good = await webhook(new Request('http://x', { method: 'POST', body: payload, headers: { 'stripe-signature': header } }))
    expect(good.status).toBe(200)
    expect((await getPlan({ id: ALICE })).tier).toBe('pro')
  })

  it('startCheckout devolve a URL do Stripe; assinante no cartão não assina de novo; Pix pode renovar', async () => {
    signInAs(ALICE)
    const create = vi.spyOn(getStripe()!.checkout.sessions, 'create').mockResolvedValue({ url: 'https://checkout.stripe.com/c/1' } as never)
    expect(await startCheckout({ cycle: 'monthly', method: 'card' })).toEqual({ ok: true, url: 'https://checkout.stripe.com/c/1' })
    expect(create.mock.calls[0][0]).toMatchObject({ client_reference_id: ALICE, success_url: 'https://app.test/?tela=pro&checkout=sucesso' })

    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'active', currentPeriodEnd: inDays(20), provider: 'stripe', externalId: 'sub_1', customerId: 'cus_alice' })
    expect(await startCheckout({ cycle: 'monthly', method: 'pix' })).toMatchObject({ ok: false, code: 'conflict' })

    await db.update(subscriptions).set({ externalId: 'cs_pix_1' }).where(eq(subscriptions.userId, ALICE))
    expect(await startCheckout({ cycle: 'yearly', method: 'pix' })).toMatchObject({ ok: true })
    expect(await startCheckout({ cycle: 'yearly', method: 'card' })).toMatchObject({ ok: false, code: 'conflict' })
  })

  it('portal de cobrança só para quem tem cliente no Stripe', async () => {
    signInAs(BOB)
    expect(await openBillingPortal()).toMatchObject({ ok: false, code: 'not_found' })
    signInAs(ALICE)
    await db.insert(subscriptions).values({ userId: ALICE, plan: 'pro', status: 'active', provider: 'stripe', externalId: 'sub_1', customerId: 'cus_alice' })
    vi.spyOn(getStripe()!.billingPortal.sessions, 'create').mockResolvedValue({ url: 'https://billing.stripe.com/p/1' } as never)
    expect(await openBillingPortal()).toEqual({ ok: true, url: 'https://billing.stripe.com/p/1' })
  })
})
