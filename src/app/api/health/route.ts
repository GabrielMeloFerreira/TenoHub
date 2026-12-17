import { sql } from 'drizzle-orm'

import { db } from '@/server/db'

/**
 * GET /api/health — o app, o banco e o login do Supabase estão respondendo?
 *
 * Chamado uma vez por dia pelo GitHub Actions (.github/workflows/keep-alive.yml): no
 * plano grátis o Supabase pausa o projeto depois de 7 dias sem uso, e esta chamada conta
 * como uso (uma consulta no banco e uma requisição à API de login). Não lê nem expõe
 * nenhum dado. Responde 503 se algo falhar: o GitHub avisa por e-mail que o job falhou.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  const started = Date.now()
  let database = false
  let auth = false

  try {
    await db.execute(sql`select 1`)
    database = true
  } catch (e) {
    console.error('[health] banco:', e)
  }

  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    auth = res.ok
  } catch (e) {
    console.error('[health] auth:', e)
  }

  const ok = database && auth
  return Response.json(
    { ok, database, auth, ms: Date.now() - started },
    { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } }
  )
}
