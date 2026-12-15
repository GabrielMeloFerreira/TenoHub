import { timingSafeEqual } from 'node:crypto'

import { pushConfigured, sendDueReminders } from '@/features/reminders/server/push'

/*
 * GET|POST /api/cron/reminders — envia as notificações dos lembretes vencidos.
 *
 * Chamado a cada minuto por um agendador (pg_cron do Supabase, Vercel Cron, cron-job.org…)
 * com o cabeçalho `Authorization: Bearer <CRON_SECRET>`. Ver README › Lembretes.
 */
export const dynamic = 'force-dynamic'

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

async function handle(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'CRON_SECRET não configurado' }, { status: 503 })
  if (!authorized(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  // Sem as chaves de push, não marca nada: o app aberto continua avisando sozinho.
  if (!pushConfigured()) return Response.json({ error: 'push não configurado (VAPID)' }, { status: 503 })

  const result = await sendDueReminders()
  return Response.json(result, { headers: { 'cache-control': 'no-store' } })
}

export const GET = handle
export const POST = handle
