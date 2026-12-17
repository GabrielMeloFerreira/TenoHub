import { listNotes, listTrashedNotes } from '@/features/notes/server/queries'
import { notes } from '@/server/db/schema'
import { withUser } from '@/server/api'
import { parseSince, syncPage } from '@/server/sync'

/**
 * GET /api/notes — notas ativas. GET /api/notes?trash=1 — lixeira.
 * GET /api/notes?sync=1[&since=<ISO>] — sync incremental (ver lib/sync.ts).
 */
export const GET = withUser((user, request) => {
  const params = new URL(request.url).searchParams
  if (params.get('sync') === '1') {
    return syncPage(notes, user.id, parseSince(request.url), () => listNotes(user.id))
  }
  return params.get('trash') === '1' ? listTrashedNotes(user.id) : listNotes(user.id)
})
