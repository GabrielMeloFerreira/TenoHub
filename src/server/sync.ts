import 'server-only'

import { and, count, eq, gt, isNull, sql } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { SyncPage } from '@/lib/sync'
import { db } from '@/server/db'

/**
 * Margem do cursor: o próximo `since` volta este tanto. Uma escrita que começou antes do
 * cursor e só terminou depois (transação lenta) ainda é vista; repetir algumas linhas é
 * inofensivo (aplicar o delta duas vezes dá no mesmo).
 */
const CURSOR_OVERLAP_MS = 60_000

type SyncTable = PgTable & {
  userId: AnyPgColumn
  changedAt: AnyPgColumn
  deletedAt: AnyPgColumn
}

/**
 * Página de sync de uma tabela com changed_at (ver lib/sync.ts). Sem `since`: a lista
 * ativa inteira (`listAll`). Com `since`: tudo do usuário alterado depois, excluídos
 * inclusive (o cliente tira da lista).
 */
export async function syncPage<T>(
  table: SyncTable,
  userId: string,
  since: Date | null,
  listAll: () => Promise<T[]>
): Promise<SyncPage<T>> {
  const [{ now }] = await db.execute<{ now: string }>(sql`select now() as now`)
  const rows = since
    ? ((await db
        .select()
        .from(table as PgTable)
        .where(and(eq(table.userId, userId), gt(table.changedAt, since)))) as T[])
    : await listAll()
  const [{ total }] = await db
    .select({ total: count() })
    .from(table as PgTable)
    .where(and(eq(table.userId, userId), isNull(table.deletedAt)))
  return { rows, total, cursor: new Date(new Date(now).getTime() - CURSOR_OVERLAP_MS), full: !since }
}

/** `?since=` válido, ou null (= lista inteira). */
export function parseSince(url: string): Date | null {
  const value = new URL(url).searchParams.get('since')
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
