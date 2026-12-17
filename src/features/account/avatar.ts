import { imageSrc, isImageId } from '@/features/images/constants'

/*
 * Foto de perfil. A escolhida no app fica no Storage, na pasta do usuário, como as
 * imagens das notas (`<id do usuário>/<id>`), e o id vai em user_metadata.custom_avatar.
 * Esse campo é nosso: o login com Google só mexe em avatar_url/picture.
 */

export const CUSTOM_AVATAR_KEY = 'custom_avatar'
/** Lado da foto salva (quadrada): nítida até no tamanho maior em tela retina. */
export const AVATAR_SIZE = 256

type Metadata = Record<string, unknown> | null | undefined

/** Id da foto escolhida no app, ou null. */
export function customAvatarId(meta: Metadata): string | null {
  const value = meta?.[CUSTOM_AVATAR_KEY]
  return typeof value === 'string' && isImageId(value) ? value.toLowerCase() : null
}

/** Foto a mostrar: a escolhida no app; senão, a do Google; senão, nenhuma (iniciais). */
export function avatarUrlFrom(meta: Metadata): string | null {
  const custom = customAvatarId(meta)
  if (custom) return imageSrc(custom)
  const provider = meta?.avatar_url ?? meta?.picture
  return typeof provider === 'string' && /^https:\/\//.test(provider) ? provider : null
}
