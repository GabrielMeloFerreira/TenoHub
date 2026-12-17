'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { IMAGE_BUCKET, imageObjectPath, isImageId } from '@/features/images/constants'
import { fail, ok, parseInput, type ActionResult } from '@/lib/action-result'
import { createClient } from '@/lib/supabase/server'
import { requireUser } from '@/server/auth'
import { CUSTOM_AVATAR_KEY, customAvatarId } from '../avatar'

const setAvatarSchema = z.object({
  imageId: z.string().refine(isImageId, 'Foto inválida.'),
})

/**
 * Usa como foto de perfil uma imagem que o navegador acabou de enviar para a pasta do
 * usuário no Storage. Confere que o arquivo está lá (as regras do bucket só deixam o
 * dono ler a própria pasta) e apaga a foto anterior.
 */
export async function setAvatar(input: { imageId: string }): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = parseInput(setAvatarSchema, input)
  if (!parsed.success) return parsed.failure
  const imageId = parsed.data.imageId.toLowerCase()

  const supabase = await createClient()
  const { error: missing } = await supabase.storage
    .from(IMAGE_BUCKET)
    .createSignedUrl(imageObjectPath(user.id, imageId), 60)
  if (missing) return fail('not_found', 'A foto não chegou ao servidor. Tente de novo.')

  const previous = customAvatarId(user.user_metadata)
  const { error } = await supabase.auth.updateUser({ data: { [CUSTOM_AVATAR_KEY]: imageId } })
  if (error) return fail('unavailable', 'Não foi possível salvar a foto. Tente de novo.')

  if (previous && previous !== imageId) await removeObject(supabase, user.id, previous)
  revalidatePath('/', 'layout')
  return ok()
}

/** Tira a foto escolhida no app (volta para a do Google, se houver, ou as iniciais). */
export async function removeAvatar(): Promise<ActionResult> {
  const user = await requireUser()
  const previous = customAvatarId(user.user_metadata)
  if (!previous) return ok()

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ data: { [CUSTOM_AVATAR_KEY]: null } })
  if (error) return fail('unavailable', 'Não foi possível remover a foto. Tente de novo.')

  await removeObject(supabase, user.id, previous)
  revalidatePath('/', 'layout')
  return ok()
}

/** Apaga o arquivo da foto antiga. Se falhar, só sobra um arquivo sem uso. */
async function removeObject(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, id: string) {
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([imageObjectPath(userId, id)])
  if (error) console.error('[avatar] falha ao apagar a foto antiga:', error.message)
}
