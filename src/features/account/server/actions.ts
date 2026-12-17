'use server'

import { createClient as createServiceClient } from '@supabase/supabase-js'
import { and, count, eq, gte } from 'drizzle-orm'

import { IMAGE_BUCKET } from '@/features/images/constants'
import { getStripe } from '@/features/pro/server/stripe'
import { fail, ok, parseInput, type ActionResult } from '@/lib/action-result'
import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/server/auth'
import { db } from '@/server/db'
import {
  billingGrants,
  feedback,
  focusSessions,
  folders,
  notes,
  pushSubscriptions,
  subscriptions,
  tags,
  taskAutomations,
  taskColumns,
  tasks,
  userPreferences,
} from '@/server/db/schema'
import { deleteAccountSchema, feedbackSchema, FEEDBACK_PER_HOUR, type FeedbackInput } from './schema'

/** Guarda um feedback. No máximo FEEDBACK_PER_HOUR por pessoa por hora. Idempotente pelo id. */
export async function sendFeedback(input: FeedbackInput): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(feedbackSchema, input)
  if (!parsed.success) return parsed.failure
  const { id, kind, message, allowContact, context } = parsed.data

  const [recent] = await db
    .select({ n: count() })
    .from(feedback)
    .where(and(eq(feedback.userId, user.id), gte(feedback.createdAt, new Date(Date.now() - 60 * 60 * 1000))))
  if ((recent?.n ?? 0) >= FEEDBACK_PER_HOUR) {
    return fail('invalid', 'Você já mandou vários feedbacks na última hora. Tente de novo mais tarde.')
  }

  await db
    .insert(feedback)
    .values({ id, userId: user.id, kind, message, email: allowContact ? (user.email ?? null) : null, context })
    .onConflictDoNothing()
  return ok()
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createServiceClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Apaga todos os arquivos da pasta do usuário no Storage (em páginas de 1000). */
async function removeAllImages(supabase: NonNullable<ReturnType<typeof serviceClient>>, userId: string) {
  for (;;) {
    const { data, error } = await supabase.storage.from(IMAGE_BUCKET).list(userId, { limit: 1000 })
    if (error) throw new Error(`Storage: ${error.message}`)
    if (!data?.length) return
    const { error: removeError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove(data.map((file) => `${userId}/${file.name}`))
    if (removeError) throw new Error(`Storage: ${removeError.message}`)
    if (data.length < 1000) return
  }
}

/**
 * Exclui a conta e TODOS os dados da pessoa (direito de eliminação da LGPD): notas,
 * tarefas, pastas, tags, imagens, preferências, aparelhos, assinatura e o login.
 * Uma assinatura ativa no cartão é cancelada antes, para não haver nova cobrança.
 */
export async function deleteAccount(input: { confirm: string }): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(deleteAccountSchema, input)
  if (!parsed.success) return parsed.failure

  const supabase = serviceClient()
  if (!supabase) {
    return fail('unavailable', 'A exclusão automática ainda não está configurada. Escreva para o suporte pelo feedback.')
  }

  // 1) Assinatura no cartão: cancela no Stripe (se falhar, para tudo: melhor não apagar a
  // conta e deixar a cobrança correndo).
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).limit(1)
  const liveCard = sub?.externalId?.startsWith('sub_') && (sub.status === 'active' || sub.status === 'trialing')
  if (liveCard) {
    const stripe = getStripe()
    try {
      if (!stripe) throw new Error('Stripe não configurado')
      await stripe.subscriptions.cancel(sub!.externalId!)
    } catch (e) {
      console.error('[conta] falha ao cancelar a assinatura:', e)
      return fail('unavailable', 'Não foi possível cancelar sua assinatura agora. Nada foi apagado; tente de novo.')
    }
  }

  // 2) Imagens.
  try {
    await removeAllImages(supabase, user.id)
  } catch (e) {
    console.error('[conta] falha ao apagar imagens:', e)
    return fail('unavailable', 'Não foi possível apagar suas imagens agora. Nada mais foi apagado; tente de novo.')
  }

  // 3) Dados, numa transação (tudo ou nada).
  await db.transaction(async (tx) => {
    await tx.delete(focusSessions).where(eq(focusSessions.userId, user.id))
    await tx.delete(tasks).where(eq(tasks.userId, user.id))
    await tx.delete(taskAutomations).where(eq(taskAutomations.userId, user.id))
    await tx.delete(taskColumns).where(eq(taskColumns.userId, user.id))
    await tx.delete(notes).where(eq(notes.userId, user.id)) // note_tags vão junto (cascade)
    await tx.delete(tags).where(eq(tags.userId, user.id))
    await tx.delete(folders).where(eq(folders.userId, user.id))
    await tx.delete(userPreferences).where(eq(userPreferences.userId, user.id))
    await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id))
    await tx.delete(billingGrants).where(eq(billingGrants.userId, user.id))
    await tx.delete(subscriptions).where(eq(subscriptions.userId, user.id))
    await tx.delete(feedback).where(eq(feedback.userId, user.id))
  })

  // 4) Login.
  const { error } = await supabase.auth.admin.deleteUser(user.id)
  if (error) {
    console.error('[conta] dados apagados, mas o login não:', error.message)
    return fail('unavailable', 'Seus dados foram apagados, mas não conseguimos remover o login. Tente de novo.')
  }

  try {
    await (await createClient()).auth.signOut()
  } catch {
    // o usuário já não existe: os cookies ficam inválidos de qualquer jeito
  }
  return ok()
}
