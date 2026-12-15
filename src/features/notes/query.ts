import type { QueryClient } from '@tanstack/react-query'
import type { JSONContent } from '@tiptap/react'

import { ActionError, unwrap } from '@/lib/action-result'
import { apiGet } from '@/lib/api'
import { hasAnyPendingWrites } from '@/lib/pending-writes'
import { applyDelta, nextSince, saveCursor, syncUrl, type SyncPage } from '@/lib/sync'
import { deepEqual } from '@/lib/deep-equal'
import { newId } from '@/lib/id'
import { mutate } from '@/lib/mutate'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { toast } from '@/lib/toast'
import * as reminderActions from '@/features/reminders/server/actions'
import * as noteActions from './server/actions'
import { mergeNotes } from './sync/merge'
import { hasPendingWrites, markWritten } from './sync/pending'
import { saveQueue } from './sync/save-queue'
import type { Note } from './types'
import { titleFromDoc, withTitleSuffix } from './utils'

export type CreateNoteVars = Note
export type UpdateContentVars = { id: string; content: JSONContent }
export type SetFlagsVars = { id: string; isFavorite?: boolean; isPinned?: boolean }
export type SetShareVars = { id: string; shareToken: string | null }
export type SetReminderVars = { id: string; remindAt: Date | null }
export type MarkRemindedVars = { id: string; remindAt: Date }
export type MoveNoteVars = { id: string; folderId: string | null }
export type NoteIdVars = { id: string }

const listKey = queryKeys.notes.list()
const trashKey = queryKeys.notes.trash()

const getList = (qc: QueryClient) => qc.getQueryData<Note[]>(listKey) ?? []
const getTrash = (qc: QueryClient) => qc.getQueryData<Note[]>(trashKey)

function patchNote(qc: QueryClient, id: string, patch: Partial<Note>) {
  qc.setQueryData<Note[]>(listKey, (prev = []) =>
    prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
  )
}

function upsertInList(qc: QueryClient, note: Note) {
  qc.setQueryData<Note[]>(listKey, (prev = []) => [note, ...prev.filter((n) => n.id !== note.id)])
}

function removeFromList(qc: QueryClient, id: string) {
  qc.setQueryData<Note[]>(listKey, (prev = []) => prev.filter((n) => n.id !== id))
}

/** Mexe na lixeira só se ela já foi carregada (senão o próximo fetch traz certo). */
function setTrash(qc: QueryClient, update: (prev: Note[]) => Note[]) {
  if (getTrash(qc) === undefined) return
  qc.setQueryData<Note[]>(trashKey, (prev = []) => update(prev))
}

/**
 * queryFn da lista: busca no servidor e junta com o que ainda não sincronizou.
 * Incremental (lib/sync.ts): depois da primeira vez, só o que mudou desde o cursor.
 */
export async function fetchNotes(qc: QueryClient, signal?: AbortSignal): Promise<Note[]> {
  const startedAt = Date.now()
  const keepLocal = (id: string) => hasPendingWrites(qc, id, startedAt)

  const since = nextSince('notes')
  if (since) {
    const page = await apiGet<SyncPage<Note>>(syncUrl('/api/notes', since), signal)
    const merged = applyDelta(getList(qc), page.rows, keepLocal, (mine, remote) => mine.version > remote.version)
    // A contagem confere (ou há escrita pendente que explica a diferença): pronto.
    // Senão algo escapou do delta (ex.: nota apagada de vez com este aparelho offline).
    if (merged.length === page.total || hasAnyPendingWrites(qc, 'notes', startedAt)) {
      saveCursor('notes', page)
      return merged
    }
  }

  const page = await apiGet<SyncPage<Note>>(syncUrl('/api/notes', null), signal)
  saveCursor('notes', page)
  return mergeNotes(page.rows, getList(qc), keepLocal)
}

export function fetchTrash(signal?: AbortSignal): Promise<Note[]> {
  return apiGet<Note[]>('/api/notes?trash=1', signal)
}

/** Monta uma nota nova para o cache (o servidor recebe só id, conteúdo e pasta). */
export function buildNote(fields: Partial<Note> & { content: JSONContent }): Note {
  const now = new Date()
  return {
    id: newId(),
    userId: '', // o servidor usa o usuário da sessão
    folderId: null,
    title: titleFromDoc(fields.content),
    plainText: '',
    wordCount: 0,
    isPinned: false,
    isFavorite: false,
    shareToken: null,
    remindAt: null,
    remindedAt: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
    changedAt: now,
    deletedAt: null,
    ...fields,
  }
}

/** Remove da fila os saves de conteúdo ainda não enviados desta nota. */
function dropQueuedContentSaves(qc: QueryClient, id: string) {
  saveQueue.drop(id)
  const cache = qc.getMutationCache()
  for (const m of cache.getAll()) {
    const key = m.options.mutationKey
    const vars = m.state.variables as UpdateContentVars | undefined
    if (
      key?.[1] === 'updateContent' &&
      m.state.status === 'pending' &&
      m.state.isPaused &&
      vars?.id === id
    ) {
      cache.remove(m)
    }
  }
}

/**
 * Outra sessão salvou esta nota antes de nós. Nada se perde: a versão local (com tudo
 * o que foi digitado, inclusive o que ainda estava na fila) vira uma nota nova
 * "(conflito)", e a nota original passa a mostrar a versão do servidor.
 */
function resolveConflict(qc: QueryClient, id: string, current: Note) {
  const local = getList(qc).find((n) => n.id === id)
  dropQueuedContentSaves(qc, id)

  if (!local || deepEqual(local.content, current.content)) {
    upsertInList(qc, current)
    return
  }

  const copyContent = withTitleSuffix(local.content, ' (conflito)')
  const copy = buildNote({ content: copyContent, folderId: local.folderId })

  qc.setQueryData<Note[]>(listKey, (prev = []) => [
    copy,
    ...prev.map((n) => (n.id === id ? current : n)),
  ])
  mutate(qc, mutationKeys.notes.create, copy)

  toast('Esta nota foi alterada em outro dispositivo', {
    description: `Sua versão foi guardada em "${titleFromDoc(copyContent)}".`,
    timeout: 10000,
  })
}

export function registerNoteMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.notes.create, {
    mutationFn: async (note: CreateNoteVars) =>
      unwrap(
        await noteActions.createNote({
          id: note.id,
          content: note.content,
          folderId: note.folderId,
        })
      ),
    onMutate: async (note: CreateNoteVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      if (!getList(qc).some((n) => n.id === note.id)) upsertInList(qc, note)
    },
    onSettled: (_d, _e, note) => markWritten(note.id),
    // Sem rollback: apagar do cache uma nota em que o usuário já pode estar escrevendo
    // seria perder dados. O aviso genérico de erro basta.
    meta: { errorMessage: 'Não foi possível criar a nota no servidor.' },
  })

  qc.setMutationDefaults(mutationKeys.notes.updateContent, {
    // O cache já tem o texto (escrito a cada tecla), então não há onMutate. A versão
    // base é lida na hora de enviar, não na hora de enfileirar: o save anterior da
    // mesma nota pode ter acabado de avançá-la.
    mutationFn: async ({ id, content }: UpdateContentVars) => {
      const note = getList(qc).find((n) => n.id === id)
      if (!note) return null // saiu da lista (lixeira/excluída): nada a salvar
      const result = await noteActions.updateNoteContent({
        id,
        baseVersion: note.version,
        content,
      })
      if (!result.ok) {
        throw new ActionError(result, 'current' in result ? result.current : undefined)
      }
      return result
    },
    onSuccess: (result, { id }) => {
      if (result) patchNote(qc, id, { version: result.version })
    },
    onError: (error, { id }) => {
      if (!(error instanceof ActionError)) return
      if (error.code === 'conflict' && error.payload) {
        resolveConflict(qc, id, error.payload as Note)
        return
      }
      if (error.code === 'not_found') {
        // A nota foi apagada de vez em outro dispositivo (ou nunca chegou a ser criada).
        // Recria com o conteúdo local em vez de descartar o que foi escrito.
        const local = getList(qc).find((n) => n.id === id)
        if (!local) return
        patchNote(qc, id, { version: 1 })
        mutate(qc, mutationKeys.notes.create, { ...local, version: 1 })
        toast('A nota tinha sido excluída em outro dispositivo', {
          description: 'Ela foi recriada com o que você escreveu aqui.',
        })
        return
      }
      toast(error.message, { type: 'error' })
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
    // Conteúdo nunca desiste por falha de rede: continua tentando (até 30 s entre as
    // tentativas) e a barra de status mostra que está tentando reconectar.
    retry: (_count, error) => !(error instanceof ActionError),
    meta: { handlesErrors: true },
  })

  qc.setMutationDefaults(mutationKeys.notes.setFlags, {
    mutationFn: async ({ id, isFavorite, isPinned }: SetFlagsVars) =>
      unwrap(await noteActions.setNoteFlags({ id, isFavorite, isPinned })),
    onMutate: async ({ id, isFavorite, isPinned }: SetFlagsVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const before = getList(qc).find((n) => n.id === id)
      const patch: Partial<Note> = {}
      if (isFavorite !== undefined) patch.isFavorite = isFavorite
      if (isPinned !== undefined) patch.isPinned = isPinned
      patchNote(qc, id, patch)
      return { before }
    },
    onError: (_e, { id, isFavorite, isPinned }, ctx) => {
      // Desfaz só os campos desta mutation (não a lista inteira, que pode ter mudado).
      if (!ctx?.before) return
      const patch: Partial<Note> = {}
      if (isFavorite !== undefined) patch.isFavorite = ctx.before.isFavorite
      if (isPinned !== undefined) patch.isPinned = ctx.before.isPinned
      patchNote(qc, id, patch)
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
  })

  qc.setMutationDefaults(mutationKeys.notes.setShare, {
    mutationFn: async ({ id, shareToken }: SetShareVars) =>
      unwrap(await noteActions.setNoteShare({ id, shareToken })),
    onMutate: async ({ id, shareToken }: SetShareVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const before = getList(qc).find((n) => n.id === id)
      patchNote(qc, id, { shareToken })
      return { previous: before?.shareToken ?? null }
    },
    onError: (_e, { id }, ctx) => {
      if (ctx) patchNote(qc, id, { shareToken: ctx.previous })
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
    meta: { errorMessage: 'Não foi possível atualizar o link da nota.' },
  })

  qc.setMutationDefaults(mutationKeys.notes.setReminder, {
    mutationFn: async ({ id, remindAt }: SetReminderVars) =>
      unwrap(await noteActions.setNoteReminder({ id, remindAt })),
    onMutate: async ({ id, remindAt }: SetReminderVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const before = getList(qc).find((n) => n.id === id)
      patchNote(qc, id, { remindAt, remindedAt: null })
      return { before }
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.before) patchNote(qc, id, { remindAt: ctx.before.remindAt, remindedAt: ctx.before.remindedAt })
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
    meta: { errorMessage: 'Não foi possível salvar o lembrete.' },
  })

  // Lembrete mostrado sem rede: avisa o servidor depois (o cache local já está marcado).
  qc.setMutationDefaults(mutationKeys.notes.markReminded, {
    mutationFn: async ({ id, remindAt }: MarkRemindedVars) =>
      unwrap(await reminderActions.markReminded({ kind: 'note', id, remindAt })),
    onSettled: (_d, _e, { id }) => markWritten(id),
    meta: { handlesErrors: true },
  })

  qc.setMutationDefaults(mutationKeys.notes.move, {
    mutationFn: async ({ id, folderId }: MoveNoteVars) =>
      unwrap(await noteActions.moveNote({ id, folderId })),
    onMutate: async ({ id, folderId }: MoveNoteVars) => {
      await qc.cancelQueries({ queryKey: listKey })
      const before = getList(qc).find((n) => n.id === id)
      patchNote(qc, id, { folderId })
      return { previousFolderId: before?.folderId ?? null }
    },
    onError: (_e, { id }, ctx) => {
      if (ctx) patchNote(qc, id, { folderId: ctx.previousFolderId })
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
  })

  qc.setMutationDefaults(mutationKeys.notes.trash, {
    mutationFn: async ({ id }: NoteIdVars) => unwrap(await noteActions.trashNote({ id })),
    onMutate: async ({ id }: NoteIdVars) => {
      await qc.cancelQueries({ queryKey: queryKeys.notes.all })
      const note = getList(qc).find((n) => n.id === id)
      removeFromList(qc, id)
      if (note) {
        setTrash(qc, (prev) => [{ ...note, deletedAt: new Date() }, ...prev.filter((n) => n.id !== id)])
      }
      return { note }
    },
    onError: (_e, { id }, ctx) => {
      if (!ctx?.note) return
      upsertInList(qc, ctx.note)
      setTrash(qc, (prev) => prev.filter((n) => n.id !== id))
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
    meta: { errorMessage: 'Não foi possível mover a nota para a lixeira.' },
  })

  qc.setMutationDefaults(mutationKeys.notes.restore, {
    mutationFn: async ({ id }: NoteIdVars) => unwrap(await noteActions.restoreNote({ id })),
    onMutate: async ({ id }: NoteIdVars) => {
      await qc.cancelQueries({ queryKey: queryKeys.notes.all })
      const note = getTrash(qc)?.find((n) => n.id === id)
      setTrash(qc, (prev) => prev.filter((n) => n.id !== id))
      if (note) upsertInList(qc, { ...note, deletedAt: null })
      return { note }
    },
    onError: (_e, { id }, ctx) => {
      removeFromList(qc, id)
      if (ctx?.note) setTrash(qc, (prev) => [ctx.note!, ...prev])
    },
    onSettled: (_d, _e, { id }) => {
      markWritten(id)
      // Restaurar pelo "Desfazer" acontece sem a lixeira carregada: busca a nota.
      void qc.invalidateQueries({ queryKey: listKey })
    },
    meta: { errorMessage: 'Não foi possível restaurar a nota.' },
  })

  qc.setMutationDefaults(mutationKeys.notes.deleteForever, {
    mutationFn: async ({ id }: NoteIdVars) =>
      unwrap(await noteActions.deleteNoteForever({ id })),
    onMutate: async ({ id }: NoteIdVars) => {
      await qc.cancelQueries({ queryKey: trashKey })
      const note = getTrash(qc)?.find((n) => n.id === id)
      setTrash(qc, (prev) => prev.filter((n) => n.id !== id))
      return { note }
    },
    onError: (_e, _vars, ctx) => {
      if (ctx?.note) setTrash(qc, (prev) => [ctx.note!, ...prev])
    },
    onSettled: (_d, _e, { id }) => markWritten(id),
    meta: { errorMessage: 'Não foi possível excluir a nota.' },
  })

  qc.setMutationDefaults(mutationKeys.notes.emptyTrash, {
    mutationFn: async () => unwrap(await noteActions.emptyTrash()),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: trashKey })
      const prev = getTrash(qc)
      setTrash(qc, () => [])
      return { prev }
    },
    onError: (_e, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(trashKey, ctx.prev)
    },
    meta: { errorMessage: 'Não foi possível esvaziar a lixeira.' },
  })
}
