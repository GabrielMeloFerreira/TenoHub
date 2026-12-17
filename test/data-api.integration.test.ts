import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'

import { db } from '@/server/db'
import { hasTestDb } from './db'

/*
 * A chave anônima do Supabase é pública: qualquer um chama a API REST (/rest/v1) com os
 * papéis anon/authenticated. O app não usa esse caminho, então eles não podem ter acesso
 * a nenhuma tabela (antes, a política de `subscriptions` deixava o usuário virar Pro).
 */
describe.skipIf(!hasTestDb)('API REST do Supabase fechada (integração)', () => {
  it('anon e authenticated não leem nem escrevem nenhuma tabela do app', async () => {
    const rows = await db.execute<{ table_name: string; grantee: string; privilege_type: string }>(sql`
      select table_name, grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
    `)
    expect([...rows]).toEqual([])
  })

  it('tabelas criadas depois também nascem fechadas', async () => {
    await db.execute(sql`create table if not exists tmp_futura (id int)`)
    const [row] = await db.execute<{ ok: boolean }>(
      sql`select has_table_privilege('authenticated', 'tmp_futura', 'select') as ok`
    )
    await db.execute(sql`drop table tmp_futura`)
    expect(row.ok).toBe(false)
  })

  it('assinatura: o dono só lê (a escrita é do webhook, pelo servidor)', async () => {
    const policies = await db.execute<{ policyname: string; cmd: string }>(
      sql`select policyname, cmd from pg_policies where tablename = 'subscriptions'`
    )
    expect([...policies]).toEqual([{ policyname: 'subscriptions_read_own', cmd: 'SELECT' }])
  })
})
