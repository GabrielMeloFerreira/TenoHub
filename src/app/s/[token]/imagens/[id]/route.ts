import { collectImageIds, isImageId } from '@/features/images/constants'
import { signedSharedImageUrl } from '@/features/images/server/storage'
import { SHARE_TOKEN_RE } from '@/features/notes/server/schema'
import { getSharedNote } from '@/features/notes/server/queries'

const SIGNED_SECONDS = 60 * 60
const REDIRECT_CACHE_SECONDS = 50 * 60

const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } })

/**
 * GET /s/<token>/imagens/<id> — imagem de uma nota compartilhada, para quem tem o link.
 *
 * Só serve imagens que estão no documento da nota compartilhada: o token não dá acesso
 * às outras imagens do dono. Redireciona para uma URL assinada (o arquivo não passa pelo
 * servidor do app).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id: rawId } = await params
  const id = rawId.toLowerCase()
  if (!SHARE_TOKEN_RE.test(token) || !isImageId(id)) return notFound()

  const note = await getSharedNote(token)
  if (!note || !collectImageIds(note.content).includes(id)) return notFound()

  const url = await signedSharedImageUrl(note.userId, id, SIGNED_SECONDS)
  if (!url) return notFound()

  return new Response(null, {
    status: 302,
    headers: { location: url, 'cache-control': `private, max-age=${REDIRECT_CACHE_SECONDS}` },
  })
}
