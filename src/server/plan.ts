import 'server-only'

import { eq } from 'drizzle-orm'

import { db } from '@/server/db'
import { proGrants, subscriptions } from '@/server/db/schema'

import type { BillingInfo, PlanInfo } from '@/lib/plan'

export type Plan = PlanInfo

/** O que o plano precisa saber do usuário logado (o User do Supabase serve). */
export type PlanUser = { id: string; email?: string | null; email_confirmed_at?: string | null }

const FREE: Plan = { tier: 'free', trialDaysLeft: null, courtesy: null }

/**
 * Plano do usuário. Pro = assinatura paga (tabela `subscriptions`, gravada pelo webhook
 * do Stripe), cortesia (`pro_grants`, pelo e-mail confirmado) ou teste grátis, nessa ordem
 * de preferência: quem paga vê a assinatura; quem tem cortesia não vê contagem de teste.
 */
export async function getPlan(user: PlanUser): Promise<Plan> {
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).limit(1)
  const now = Date.now()
  const end = sub?.currentPeriodEnd ?? null
  const subActive =
    sub?.plan === 'pro' && (sub.status === 'active' || sub.status === 'trialing') && !(end && end.getTime() < now)
  if (subActive && sub.status === 'active') return { tier: 'pro', trialDaysLeft: null, courtesy: null }

  const courtesy = await courtesyOf(user)
  if (courtesy) return { tier: 'pro', trialDaysLeft: null, courtesy }

  if (subActive) {
    const trialDaysLeft = end ? Math.max(0, Math.ceil((end.getTime() - now) / 86_400_000)) : null
    return { tier: 'pro', trialDaysLeft, courtesy: null }
  }
  return FREE
}

/** Cortesia válida para o e-mail (só confirmado: senão alguém poderia se cadastrar com ele). */
async function courtesyOf(user: PlanUser): Promise<{ until: Date | null } | null> {
  const email = user.email?.trim().toLowerCase()
  if (!email || !user.email_confirmed_at) return null
  const [grant] = await db
    .select({ expiresAt: proGrants.expiresAt })
    .from(proGrants)
    .where(eq(proGrants.email, email))
    .limit(1)
  if (!grant) return null
  if (grant.expiresAt && grant.expiresAt.getTime() < Date.now()) return null
  return { until: grant.expiresAt }
}

/** Como o Pro foi pago e até quando vale (tela do Pro). */
export async function getBilling(userId: string): Promise<BillingInfo> {
  const enabled = Boolean(process.env.STRIPE_SECRET_KEY)
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
  if (!sub || sub.provider !== 'stripe' || !sub.externalId) return { enabled, method: null, periodEnd: null }
  const method = sub.externalId.startsWith('sub_') ? 'card' : sub.externalId.startsWith('cs_') ? 'pix' : null
  return { enabled, method, periodEnd: sub.currentPeriodEnd }
}
