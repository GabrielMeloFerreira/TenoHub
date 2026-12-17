import path from 'node:path'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

/**
 * Recria o banco de teste do zero e aplica as migrations. Inclui um stub mínimo do que
 * as migrations esperam do Supabase (schema `auth` com `auth.uid()`).
 *
 * Use um banco descartável: TUDO nele é apagado.
 */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL
  if (!url) return

  const sql = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await sql.unsafe(`
      drop schema if exists public cascade;
      drop schema if exists drizzle cascade;
      create schema public;
      create schema if not exists auth;
      create or replace function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      -- Como no Supabase: papéis da API REST e acesso padrão a tudo que for criado no
      -- public (a migration 0012 revoga; o teste de segurança confere).
      do $roles$ begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
      end $roles$;
      grant usage on schema public to anon, authenticated;
      alter default privileges in schema public grant all on tables to anon, authenticated;
      alter default privileges in schema public grant all on sequences to anon, authenticated;
    `)
    await migrate(drizzle(sql), {
      migrationsFolder: path.resolve(import.meta.dirname, '../src/server/db/migrations'),
    })
  } finally {
    await sql.end()
  }
}
