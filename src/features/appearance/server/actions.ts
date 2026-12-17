'use server'

import { fail, ok, parseInput, type ActionResult } from '@/lib/action-result'
import { requireUser } from '@/server/auth'
import { db } from '@/server/db'
import { userPreferences } from '@/server/db/schema'
import { getPlan } from '@/server/plan'
import { appearanceSchema, proFeaturesUsed, type Appearance } from '../catalog'

/** Salva a aparência na conta. Recursos Pro só com o plano Pro (a prévia é só local). */
export async function updateAppearance(input: Appearance): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(appearanceSchema, input)
  if (!parsed.success) return parsed.failure

  const pro = proFeaturesUsed(parsed.data)
  if (pro.length > 0 && (await getPlan(user)).tier !== 'pro') {
    return fail('forbidden', `Disponível no Tenohub Pro: ${pro.join(', ')}.`)
  }

  const now = new Date()
  await db
    .insert(userPreferences)
    .values({ userId: user.id, appearance: parsed.data, updatedAt: now })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: { appearance: parsed.data, updatedAt: now },
    })
  return ok()
}
