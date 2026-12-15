'use client'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { JSONContent } from '@tiptap/react'

import { mutate } from '@/lib/mutate'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { buildNote, fetchNotes, fetchTrash } from '../query'
import { saveQueue } from '../sync/save-queue'
import type { Note } from '../types'
import { emptyDoc, titleFromDoc } from '../utils'

const EMPTY: Note[] = []

/**
 * Notas ativas + ações. Todas as escritas são otimistas (o cache muda na hora) e vão
 * para a fila de sincronização (lib/query-client.ts), que funciona offline.
 *
 * `initialNotes` vem do render do servidor e só é usado se ainda não houver cache: o
 * cache persistido (IndexedDB) tem prioridade porque pode ter edições não enviadas.
 */
export function useNotes(initialNotes?: Note[]) {
  const qc = useQueryClient()

  const { data: notes = EMPTY } = useQuery({
    queryKey: queryKeys.notes.list(),
    queryFn: ({ signal }) => fetchNotes(qc, signal),
    initialData: initialNotes,
    // 0 = "mais antigo que qualquer cache": o cache restaurado vence e um refetch roda
    // logo em seguida, juntando servidor e alterações locais.
    initialDataUpdatedAt: 0,
  })

  const createNote = useCallback(
    (folderId: string | null = null): Note => {
      const note = buildNote({ content: emptyDoc(), folderId })
      mutate(qc, mutationKeys.notes.create, note)
      return note
    },
    [qc]
  )

  /** Cada tecla: atualiza o cache na hora e agenda o envio (debounce). */
  const updateContent = useCallback(
    (id: string, content: JSONContent) => {
      qc.setQueryData<Note[]>(queryKeys.notes.list(), (prev = []) =>
        prev.map((n) =>
          n.id === id ? { ...n, content, title: titleFromDoc(content), updatedAt: new Date() } : n
        )
      )
      saveQueue.schedule(id, content)
    },
    [qc]
  )

  const flushNote = useCallback((id: string | null) => saveQueue.flush(id), [])

  const setFavorite = useCallback(
    (id: string, isFavorite: boolean) => mutate(qc, mutationKeys.notes.setFlags, { id, isFavorite }),
    [qc]
  )

  const setPinned = useCallback(
    (id: string, isPinned: boolean) => mutate(qc, mutationKeys.notes.setFlags, { id, isPinned }),
    [qc]
  )

  /** Token novo compartilha; null para de compartilhar. */
  const setShare = useCallback(
    (id: string, shareToken: string | null) => mutate(qc, mutationKeys.notes.setShare, { id, shareToken }),
    [qc]
  )

  /** Data marca o lembrete; null remove. */
  const setReminder = useCallback(
    (id: string, remindAt: Date | null) => mutate(qc, mutationKeys.notes.setReminder, { id, remindAt }),
    [qc]
  )

  const moveNote = useCallback(
    (id: string, folderId: string | null) => mutate(qc, mutationKeys.notes.move, { id, folderId }),
    [qc]
  )

  const trashNote = useCallback(
    (id: string) => {
      // Envia o que estiver pendente antes: a nota vai para a lixeira com o texto final.
      saveQueue.flush(id)
      mutate(qc, mutationKeys.notes.trash, { id })
    },
    [qc]
  )

  return useMemo(
    () => ({
      notes,
      createNote,
      updateContent,
      flushNote,
      setFavorite,
      setPinned,
      setShare,
      setReminder,
      moveNote,
      trashNote,
    }),
    [notes, createNote, updateContent, flushNote, setFavorite, setPinned, setShare, setReminder, moveNote, trashNote]
  )
}

/** Lixeira: carregada só quando a tela da lixeira abre. */
export function useTrash(enabled: boolean) {
  const qc = useQueryClient()

  const { data: trash = EMPTY, isPending } = useQuery({
    queryKey: queryKeys.notes.trash(),
    queryFn: ({ signal }) => fetchTrash(signal),
    enabled,
  })

  const restoreNote = useCallback(
    (id: string) => mutate(qc, mutationKeys.notes.restore, { id }),
    [qc]
  )
  const deleteForever = useCallback(
    (id: string) => mutate(qc, mutationKeys.notes.deleteForever, { id }),
    [qc]
  )
  const emptyTrash = useCallback(() => mutate(qc, mutationKeys.notes.emptyTrash, {}), [qc])

  return { trash, isLoading: enabled && isPending, restoreNote, deleteForever, emptyTrash }
}

/** A nota tem texto digitado que ainda não saiu do debounce? */
export function useHasQueuedSave(noteId: string | null) {
  return useSyncExternalStore(
    saveQueue.subscribe,
    () => (noteId ? saveQueue.has(noteId) : false),
    () => false
  )
}
