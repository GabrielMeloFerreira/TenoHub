import { sql } from 'drizzle-orm'

import { db } from '@/server/db'

/** Integração só roda com TEST_DATABASE_URL (ver vitest.config.ts). */
export const hasTestDb = Boolean(process.env.TEST_DATABASE_URL)

export const ALICE = '0a11ce00-0000-4000-8000-000000000001'
export const BOB = '0b0b0000-0000-4000-8000-000000000002'

export async function resetDb() {
  await db.execute(sql`truncate note_tags, tags, focus_sessions, task_automations, tasks, task_columns, notes, folders, subscriptions, user_preferences, push_subscriptions, billing_grants, pro_grants, feedback cascade`)
}
