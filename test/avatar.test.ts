import { beforeEach, describe, expect, it, vi } from 'vitest'

import { removeAvatar, setAvatar } from '@/features/account/server/avatar-actions'
import { signInAs } from './auth-state'

const USER = '0193a1b2-0000-7000-8000-000000000001'
const OLD = '0193a1b2-0000-7000-8000-0000000000aa'
const NEW = '0193a1b2-0000-7000-8000-0000000000bb'

// Supabase com a sessão do usuário: Storage (só a pasta dele) e user_metadata.
const supa = vi.hoisted(() => ({
  files: new Set<string>(),
  removed: [] as string[],
  updates: [] as Record<string, unknown>[],
  updateError: null as null | { message: string },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) =>
          supa.files.has(path) ? { data: { signedUrl: 'https://x' }, error: null } : { data: null, error: { message: 'Object not found' } },
        remove: async (paths: string[]) => {
          supa.removed.push(...paths)
          return { error: null }
        },
      }),
    },
    auth: {
      updateUser: async ({ data }: { data: Record<string, unknown> }) => {
        if (supa.updateError) return { error: supa.updateError }
        supa.updates.push(data)
        return { error: null }
      },
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

describe('foto de perfil (actions)', () => {
  beforeEach(() => {
    supa.files.clear()
    supa.removed = []
    supa.updates = []
    supa.updateError = null
  })

  it('usa a foto enviada e apaga a anterior', async () => {
    signInAs(USER, { custom_avatar: OLD })
    supa.files.add(`${USER}/${NEW}`)
    expect(await setAvatar({ imageId: NEW })).toEqual({ ok: true })
    expect(supa.updates).toEqual([{ custom_avatar: NEW }])
    expect(supa.removed).toEqual([`${USER}/${OLD}`])
  })

  it('recusa um arquivo que não está na pasta do usuário', async () => {
    signInAs(USER)
    const result = await setAvatar({ imageId: NEW })
    expect(result).toMatchObject({ ok: false, code: 'not_found' })
    expect(supa.updates).toEqual([])
  })

  it('recusa o que não é um id de imagem (sem caminho de outra pasta)', async () => {
    signInAs(USER)
    expect(await setAvatar({ imageId: '../outra-pessoa/foto' })).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('se não conseguir salvar na conta, não apaga a foto antiga', async () => {
    signInAs(USER, { custom_avatar: OLD })
    supa.files.add(`${USER}/${NEW}`)
    supa.updateError = { message: 'boom' }
    expect(await setAvatar({ imageId: NEW })).toMatchObject({ ok: false, code: 'unavailable' })
    expect(supa.removed).toEqual([])
  })

  it('remover volta para o padrão e apaga o arquivo', async () => {
    signInAs(USER, { custom_avatar: OLD })
    expect(await removeAvatar()).toEqual({ ok: true })
    expect(supa.updates).toEqual([{ custom_avatar: null }])
    expect(supa.removed).toEqual([`${USER}/${OLD}`])
  })

  it('sem login, não faz nada', async () => {
    signInAs(null)
    await expect(setAvatar({ imageId: NEW })).rejects.toThrow(/NEXT_REDIRECT/)
  })
})
