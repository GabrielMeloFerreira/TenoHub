import { listTasks } from '@/features/tasks/server/queries'
import { tasks } from '@/server/db/schema'
import { withUser } from '@/server/api'
import { parseSince, syncPage } from '@/server/sync'

/** GET /api/tasks — tarefas ativas. ?sync=1[&since=<ISO>] — sync incremental (lib/sync.ts). */
export const GET = withUser((user, request) => {
  if (new URL(request.url).searchParams.get('sync') === '1') {
    return syncPage(tasks, user.id, parseSince(request.url), () => listTasks(user.id))
  }
  return listTasks(user.id)
})
