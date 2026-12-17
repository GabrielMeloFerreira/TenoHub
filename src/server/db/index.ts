import 'server-only'

import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import * as schema from './schema'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL não definida. Copie .env.example para .env.local.')
}

/*
 * `prepare: false` é obrigatório com o pooler de transação do Supabase (porta 6543):
 * o pooler não suporta prepared statements. Migrations usam DIRECT_URL, não este client.
 *
 * Conexões: cada instância serverless (e cada parte do app dentro dela) abre o seu grupo.
 * O padrão do driver (10) multiplicado por muitas instâncias esgota o limite de clientes
 * do pooler do Supabase (200 no plano Free) num pico de acesso. 5 por grupo, fechando as
 * ociosas em 20 s; ajuste com DB_POOL_MAX se o plano do banco permitir mais.
 */
const client = postgres(connectionString, {
  prepare: false,
  max: Number(process.env.DB_POOL_MAX) || 5,
  idle_timeout: 20,
  connect_timeout: 10,
})

export const db = drizzle(client, { schema })
