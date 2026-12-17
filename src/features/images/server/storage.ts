import 'server-only'

import { createClient as createServiceClient } from '@supabase/supabase-js'
import { and, eq, or, sql } from 'drizzle-orm'
import type { JSONContent } from '@tiptap/react'

import { createClient } from '@/lib/supabase/server'
import { db } from '@/server/db'
import { notes } from '@/server/db/schema'
import { collectImageIds, IMAGE_BUCKET, imageObjectPath } from '../constants'

/*
 * Acesso ao Storage com a sessão do próprio usuário (cookies): as regras do bucket
 * (migration 0007) garantem que cada um só alcança a própria pasta.
 */

/** URL assinada temporária para exibir a imagem; null se não existe ou não é do usuário. */
export async function signedImageUrl(userId: string, id: string, seconds: number): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .createSignedUrl(imageObjectPath(userId, id), seconds)
  return error || !data ? null : data.signedUrl
}

/**
 * URL assinada de uma imagem de OUTRO usuário (nota compartilhada por link, vista por
 * quem não está logado). Exige SUPABASE_SERVICE_ROLE_KEY, que passa por cima das regras
 * do bucket: chame só depois de conferir que a imagem está na nota compartilhada.
 * Sem a chave, devolve null (a imagem não aparece no link).
 */
export async function signedSharedImageUrl(ownerId: string, id: string, seconds: number): Promise<string | null> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!key || !url) return null
  const supabase = createServiceClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .createSignedUrl(imageObjectPath(ownerId, id), seconds)
  return error || !data ? null : data.signedUrl
}

/** Ids das imagens usadas nos documentos (de notas que estão sendo apagadas). */
export function imageIdsIn(contents: (JSONContent | null | undefined)[]): string[] {
  return [...new Set(contents.flatMap((c) => collectImageIds(c ?? undefined)))]
}

/**
 * Apaga do Storage as imagens que nenhuma nota do usuário usa mais (nem na lixeira).
 * Chamar depois de excluir notas de vez. Uma imagem pode estar em mais de uma nota
 * (cópia de conflito, copiar e colar), por isso a checagem. Se falhar, a exclusão da
 * nota continua valendo: no pior caso sobra um arquivo sem uso no bucket.
 */
export async function removeUnusedImages(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  try {
    const stillUsed = await db
      .select({ content: notes.content })
      .from(notes)
      .where(
        and(
          eq(notes.userId, userId),
          or(...ids.map((id) => sql`strpos(${notes.content}::text, ${id}) > 0`))
        )
      )
    const used = new Set(imageIdsIn(stillUsed.map((r) => r.content)))
    const unused = ids.filter((id) => !used.has(id))
    if (unused.length === 0) return

    const supabase = await createClient()
    const { error } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove(unused.map((id) => imageObjectPath(userId, id)))
    if (error) console.error('[images] falha ao apagar imagens do Storage:', error.message)
  } catch (e) {
    console.error('[images] falha ao apagar imagens do Storage:', e)
  }
}
