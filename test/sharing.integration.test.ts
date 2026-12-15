import { beforeEach, describe, expect, it } from 'vitest'

import { createNote, setNoteShare, trashNote } from '@/features/notes/server/actions'
import { getSharedNote } from '@/features/notes/server/queries'
import { docFromTitleAndText } from '@/features/notes/utils'
import { GET as sharedImage } from '@/app/s/[token]/imagens/[id]/route'
import { newId } from '@/lib/id'
import { signInAs } from './auth-state'
import { ALICE, BOB, hasTestDb, resetDb } from './db'

const TOKEN = 'abcdefghijklmnopqrstuv'
const OTHER = 'ABCDEFGHIJKLMNOPQRSTUV'

async function aliceNote() {
  signInAs(ALICE)
  const id = newId()
  await createNote({ id, content: docFromTitleAndText('Receita', 'Bolo de cenoura') })
  return id
}

describe.skipIf(!hasTestDb)('compartilhar por link (integração)', () => {
  beforeEach(async () => {
    await resetDb()
  })

  it('liga, lê sem usuário e desliga', async () => {
    const id = await aliceNote()
    expect(await setNoteShare({ id, shareToken: TOKEN })).toEqual({ ok: true })

    signInAs(null)
    expect(await getSharedNote(TOKEN)).toMatchObject({ title: 'Receita', userId: ALICE })

    signInAs(ALICE)
    expect(await setNoteShare({ id, shareToken: null })).toEqual({ ok: true })
    expect(await getSharedNote(TOKEN)).toBeNull()
  })

  it('token novo invalida o antigo', async () => {
    const id = await aliceNote()
    await setNoteShare({ id, shareToken: TOKEN })
    await setNoteShare({ id, shareToken: OTHER })
    expect(await getSharedNote(TOKEN)).toBeNull()
    expect(await getSharedNote(OTHER)).not.toBeNull()
  })

  it('só o dono compartilha; token com formato errado é recusado', async () => {
    const id = await aliceNote()
    signInAs(BOB)
    expect(await setNoteShare({ id, shareToken: TOKEN })).toMatchObject({ ok: false, code: 'not_found' })
    signInAs(ALICE)
    expect(await setNoteShare({ id, shareToken: 'curto' })).toMatchObject({ ok: false, code: 'invalid' })
    expect(await getSharedNote(TOKEN)).toBeNull()
  })

  it('nota na lixeira deixa de abrir pelo link', async () => {
    const id = await aliceNote()
    await setNoteShare({ id, shareToken: TOKEN })
    await trashNote({ id })
    expect(await getSharedNote(TOKEN)).toBeNull()
  })

  it('o mesmo token em duas notas é recusado', async () => {
    const a = await aliceNote()
    const b = await aliceNote()
    await setNoteShare({ id: a, shareToken: TOKEN })
    expect(await setNoteShare({ id: b, shareToken: TOKEN })).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('a rota de imagens só serve imagens que estão na nota compartilhada', async () => {
    const id = await aliceNote()
    await setNoteShare({ id, shareToken: TOKEN })
    const call = (token: string, imageId: string) =>
      sharedImage(new Request('http://x'), { params: Promise.resolve({ token, id: imageId }) })
    // Imagem que não está na nota: 404 (sem consultar o Storage).
    expect((await call(TOKEN, '0190a000-0000-7000-8000-000000000001')).status).toBe(404)
    expect((await call('invalido', '0190a000-0000-7000-8000-000000000001')).status).toBe(404)
  })
})
