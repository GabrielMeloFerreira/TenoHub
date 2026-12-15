import 'server-only'

import { eq } from 'drizzle-orm'

import { db } from '@/server/db'
import { subscriptions } from '@/server/db/schema'

import type { BillingInfo, PlanInfo } from '@/lib/plan'

export type Plan = PlanInfo

const FREE: Plan = { tier: 'free', trialDaysLeft: null }

/**
 * Plano do usuário, pela tabela `subscriptions` (preenchida pelo gateway de pagamento
 * quando ele existir). Pro = plano 'pro' com status ativo ou em teste, dentro do período.
 */
export async function getPlan(userId: string): Promise<Plan> {
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
  if (!sub || sub.plan !== 'pro') return FREE
  if (sub.status !== 'active' && sub.status !== 'trialing') return FREE

  const end = sub.currentPeriodEnd
  if (end && end.getTime() < Date.now()) return FREE

  const trialDaysLeft =
    sub.status === 'trialing' && end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86_400_000)) : null
  return { tier: 'pro', trialDaysLeft }
}

/** Como o Pro foi pago e até quando vale (tela do Pro). */
export async function getBilling(userId: string): Promise<BillingInfo> {
  const enabled = Boolean(process.env.STRIPE_SECRET_KEY)
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1)
  if (!sub || sub.provider !== 'stripe' || !sub.externalId) return { enabled, method: null, periodEnd: null }
  const method = sub.externalId.startsWith('sub_') ? 'card' : sub.externalId.startsWith('cs_') ? 'pix' : null
  return { enabled, method, periodEnd: sub.currentPeriodEnd }
}
