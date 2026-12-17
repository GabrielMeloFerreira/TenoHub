import 'server-only'

import { eq } from 'drizzle-orm'
import Stripe from 'stripe'

import { db } from '@/server/db'
import { billingGrants, subscriptions } from '@/server/db/schema'
import { PRO_PRICES, type BillingCycle, type PaymentMethod } from '../catalog'

/*
 * Pagamento do Pro pelo Stripe (Checkout hospedado: o cartão e o QR Code do Pix ficam
 * na página do Stripe, nunca passam pelo app).
 *
 * - Cartão: assinatura recorrente (mensal/anual). O Stripe renova e avisa por webhook.
 * - Pix: pagamento avulso que libera o período escolhido (1 ou 12 meses), somado ao que
 *   ainda faltar. Sem renovação automática (o Stripe não faz Pix recorrente).
 *
 * Variáveis: STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET. Sem a chave, o checkout responde
 * "indisponível" e nada é cobrado. Ver README › Pagamento do Pro.
 */

let client: Stripe | null | undefined

export function getStripe(): Stripe | null {
  if (client === undefined) {
    const key = process.env.STRIPE_SECRET_KEY
    client = key ? new Stripe(key, { appInfo: { name: 'Tenohub' } }) : null
  }
  return client
}

/** Só para os testes trocarem a chave entre um caso e outro. */
export function resetStripeClient() {
  client = undefined
}

const INTERVAL: Record<BillingCycle, 'month' | 'year'> = { monthly: 'month', yearly: 'year' }

/**
 * Parâmetros da sessão de checkout. O preço sai do catálogo (servidor), nunca do cliente.
 * O id do usuário vai em client_reference_id e nos metadados: é como o webhook sabe de quem é.
 */
export function checkoutSessionParams({
  userId,
  email,
  customerId,
  cycle,
  method,
  siteUrl,
}: {
  userId: string
  email: string | null
  customerId: string | null
  cycle: BillingCycle
  method: PaymentMethod
  siteUrl: string
}): Stripe.Checkout.SessionCreateParams {
  const price = PRO_PRICES[cycle]
  const card = method === 'card'
  const metadata = { userId, cycle, method }
  return {
    mode: card ? 'subscription' : 'payment',
    allowed_payment_method_types: [method],
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'brl',
          unit_amount: price.totalCents,
          product_data: {
            name: `Tenohub Pro · ${price.label}`,
            description: card
              ? 'Temas Pro, cor de destaque e automações ilimitadas. Renova automaticamente.'
              : `Temas Pro, cor de destaque e automações ilimitadas por ${price.months === 1 ? '1 mês' : `${price.months} meses`}.`,
          },
          ...(card ? { recurring: { interval: INTERVAL[cycle] } } : {}),
        },
      },
    ],
    client_reference_id: userId,
    ...(customerId ? { customer: customerId } : email ? { customer_email: email } : {}),
    ...(card ? {} : { customer_creation: 'always' as const }),
    metadata,
    ...(card ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
    ...(card ? {} : { payment_method_options: { pix: { expires_after_seconds: 60 * 60 } } }),
    locale: 'pt-BR',
    allow_promotion_codes: true,
    success_url: `${siteUrl}/?tela=pro&checkout=sucesso`,
    cancel_url: `${siteUrl}/?tela=pro&checkout=cancelado`,
  }
}

function addMonths(date: Date, months: number) {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : (value?.id ?? null)

async function currentRow(userId: string) {
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
  return row ?? null
}

async function upsert(values: typeof subscriptions.$inferInsert) {
  await db.insert(subscriptions).values(values).onConflictDoUpdate({ target: subscriptions.userId, set: values })
}

/**
 * Pix pago: soma o período ao que ainda faltar (Pro ativo ou em teste), a partir de
 * agora se já acabou.
 *
 * Idempotente: o Stripe pode entregar o mesmo pagamento mais de uma vez, até ao mesmo
 * tempo (completed + async_payment_succeeded, ou uma nova tentativa). A sessão é
 * registrada em billing_grants antes de somar; a segunda entrega esbarra na chave
 * primária e não soma de novo. A linha da assinatura fica travada durante a conta, então
 * dois pagamentos diferentes simultâneos também somam certo.
 */
async function grantPaidPeriod(userId: string, cycle: BillingCycle, sessionId: string, customerId: string | null) {
  await db.transaction(async (tx) => {
    const [fresh] = await tx
      .insert(billingGrants)
      .values({ sessionId, userId })
      .onConflictDoNothing()
      .returning({ sessionId: billingGrants.sessionId })
    if (!fresh) return

    await tx.insert(subscriptions).values({ userId }).onConflictDoNothing()
    const [row] = await tx.select().from(subscriptions).where(eq(subscriptions.userId, userId)).for('update')

    const now = new Date()
    const stillValid =
      row?.plan === 'pro' &&
      (row.status === 'active' || row.status === 'trialing') &&
      row.currentPeriodEnd &&
      row.currentPeriodEnd > now
    const base = stillValid ? row.currentPeriodEnd! : now
    await tx
      .update(subscriptions)
      .set({
        plan: 'pro',
        status: 'active',
        currentPeriodEnd: addMonths(base, PRO_PRICES[cycle].months),
        provider: 'stripe',
        externalId: sessionId,
        customerId: customerId ?? row?.customerId ?? null,
      })
      .where(eq(subscriptions.userId, userId))
  })
}

/** Fim do período atual (nas versões novas da API fica nos itens da assinatura). */
function periodEnd(sub: Stripe.Subscription): Date | null {
  const seconds = sub.items?.data?.[0]?.current_period_end
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null
}

/**
 * Assinatura no cartão: grava o estado atual. Um evento de outra assinatura (antiga,
 * cancelada) não derruba um Pro válido que veio de outro pagamento.
 */
async function syncSubscription(userId: string, sub: Stripe.Subscription) {
  const row = await currentRow(userId)
  const live = sub.status === 'active' || sub.status === 'trialing'
  if (row && row.externalId !== sub.id && !live) return
  await upsert({
    userId,
    plan: 'pro',
    status: sub.status,
    currentPeriodEnd: periodEnd(sub),
    provider: 'stripe',
    externalId: sub.id,
    customerId: idOf(sub.customer) ?? row?.customerId ?? null,
  })
}

async function userForCustomer(customerId: string | null) {
  if (!customerId) return null
  const [row] = await db
    .select({ userId: subscriptions.userId })
    .from(subscriptions)
    .where(eq(subscriptions.customerId, customerId))
    .limit(1)
  return row?.userId ?? null
}

const CYCLES = new Set<string>(['monthly', 'yearly'])

/** Aplica um evento do webhook do Stripe à tabela `subscriptions`. */
export async function applyStripeEvent(event: Stripe.Event, stripe: Pick<Stripe, 'subscriptions'>) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object
      const userId = session.client_reference_id ?? session.metadata?.userId ?? null
      if (!userId) return
      const customerId = idOf(session.customer)
      if (session.mode === 'payment') {
        // Pix confirmado agora ou depois (async_payment_succeeded): só libera pago.
        const cycle = session.metadata?.cycle
        if (session.payment_status !== 'paid' || !cycle || !CYCLES.has(cycle)) return
        await grantPaidPeriod(userId, cycle as BillingCycle, session.id, customerId)
        return
      }
      const subscriptionId = idOf(session.subscription)
      if (session.mode === 'subscription' && subscriptionId) {
        await syncSubscription(userId, await stripe.subscriptions.retrieve(subscriptionId))
      }
      return
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      const payload = event.data.object
      const userId = payload.metadata?.userId || (await userForCustomer(idOf(payload.customer)))
      if (!userId) return
      // Os eventos podem chegar fora de ordem: vale o estado atual no Stripe.
      const sub = event.type === 'customer.subscription.deleted' ? payload : await stripe.subscriptions.retrieve(payload.id)
      await syncSubscription(userId, sub)
      return
    }
    default:
      return
  }
}
