import AppShell from '@/components/layout/AppShell'
import { avatarUrlFrom, customAvatarId } from '@/features/account/avatar'
import { getAppearance } from '@/features/appearance/server/queries'
import { listFolders } from '@/features/folders/server/queries'
import { listNotes } from '@/features/notes/server/queries'
import { listNoteTagLinks, listTags } from '@/features/tags/server/queries'
import {
  ensureDefaultColumns,
  listAutomations,
  listTaskColumns,
  listTasks,
} from '@/features/tasks/server/queries'
import { newId } from '@/lib/id'
import { requireUser } from '@/server/auth'
import { getBilling, getPlan } from '@/server/plan'

export default async function Home() {
  const user = await requireUser()
  // Primeira visita: cria as colunas padrão do quadro antes de ler as tarefas.
  await ensureDefaultColumns(user.id, newId)
  const [
    initialNotes,
    initialFolders,
    initialTags,
    initialNoteTagLinks,
    initialTasks,
    initialColumns,
    initialAutomations,
    appearance,
    plan,
    billing,
  ] = await Promise.all([
    listNotes(user.id),
    listFolders(user.id),
    listTags(user.id),
    listNoteTagLinks(user.id),
    listTasks(user.id),
    listTaskColumns(user.id),
    listAutomations(user.id),
    getAppearance(user.id),
    getPlan(user.id),
    getBilling(user.id),
  ])

  const meta = user.user_metadata ?? {}
  const name =
    (meta.name as string | undefined) ??
    (meta.full_name as string | undefined) ??
    user.email?.split('@')[0] ??
    'você'

  return (
    <AppShell
      initialNotes={initialNotes}
      initialFolders={initialFolders}
      initialTags={initialTags}
      initialNoteTagLinks={initialNoteTagLinks}
      initialTasks={initialTasks}
      initialColumns={initialColumns}
      initialAutomations={initialAutomations}
      appearance={appearance}
      plan={plan}
      billing={billing}
      user={{
        name,
        email: user.email ?? '',
        avatarUrl: avatarUrlFrom(meta),
        hasCustomAvatar: customAvatarId(meta) !== null,
      }}
    />
  )
}
