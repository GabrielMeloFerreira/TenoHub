import { applyStripeEvent, getStripe } from '@/features/pro/server/stripe'

/**
 * POST /api/webhooks/stripe — eventos do Stripe (pagamento confirmado, assinatura
 * renovada/cancelada). A assinatura do cabeçalho é conferida com STRIPE_WEBHOOK_SECRET:
 * sem ela, ninguém consegue se dar o Pro chamando esta rota.
 */
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const stripe = getStripe()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!stripe || !secret) return Response.json({ error: 'Stripe não configurado' }, { status: 503 })

  const signature = request.headers.get('stripe-signature')
  if (!signature) return Response.json({ error: 'sem assinatura' }, { status: 400 })

  // O corpo cru (texto): a assinatura é calculada sobre ele, byte a byte.
  const body = await request.text()
  let event
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret)
  } catch {
    return Response.json({ error: 'assinatura inválida' }, { status: 400 })
  }

  try {
    await applyStripeEvent(event, stripe)
  } catch (e) {
    // 500: o Stripe tenta de novo mais tarde.
    console.error('[stripe] falha ao processar', event.type, e)
    return Response.json({ error: 'falha ao processar' }, { status: 500 })
  }
  return Response.json({ received: true })
}
