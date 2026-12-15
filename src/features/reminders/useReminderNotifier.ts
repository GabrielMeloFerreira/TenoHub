'use client'

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import type { Note } from '@/features/notes/types'
import { previewFromDoc } from '@/features/notes/utils'
import type { Task } from '@/features/tasks/types'
import { mutate } from '@/lib/mutate'
import { showSystemNotification } from '@/lib/notifications'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { toast } from '@/lib/toast'
import { dueReminders, type DueReminder } from './model'
import { claimReminder } from './server/actions'

/** De quanto em quanto tempo olhar os lembretes (abas em segundo plano: o navegador espaça). */
const CHECK_MS = 15_000

/**
 * Lembretes já em aviso nesta aba (tipo:id:horário). Fora do efeito: se ele rodar de novo
 * (remontagem) enquanto um aviso ainda espera o servidor, o mesmo lembrete não sai duas vezes.
 */
const announced = new Set<string>()

/**
 * Avisa os lembretes vencidos enquanto o app está aberto: notificação do sistema (se
 * permitida) e um aviso na tela com "Abrir". Antes de avisar, "pega" o lembrete no
 * servidor: se outro aparelho (ou o envio com o app fechado) já avisou, não repete.
 * Sem rede, avisa assim mesmo e conta ao servidor depois (fila).
 */
export function useReminderNotifier({
  notes,
  tasks,
  onOpen,
}: {
  notes: Note[]
  tasks: Task[]
  onOpen: (reminder: Pick<DueReminder, 'kind' | 'id'>) => void
}) {
  const qc = useQueryClient()
  const latest = useRef({ notes, tasks, onOpen })
  useEffect(() => {
    latest.current = { notes, tasks, onOpen }
  }, [notes, tasks, onOpen])

  useEffect(() => {
    function markLocally(reminder: DueReminder, at: Date) {
      if (reminder.kind === 'note') {
        qc.setQueryData<Note[]>(queryKeys.notes.list(), (prev = []) =>
          prev.map((n) => (n.id === reminder.id ? { ...n, remindedAt: at } : n))
        )
      } else {
        qc.setQueryData<Task[]>(queryKeys.tasks.list(), (prev = []) =>
          prev.map((t) => (t.id === reminder.id ? { ...t, remindedAt: at } : t))
        )
      }
    }

    function announce(reminder: DueReminder) {
      showSystemNotification(reminder.title, { body: reminder.body, tag: `${reminder.kind}-${reminder.id}`, url: reminder.url })
      toast(reminder.title, {
        description: reminder.body,
        timeout: 15_000,
        action: { label: 'Abrir', onClick: () => latest.current.onOpen(reminder) },
      })
    }

    async function check() {
      const { notes, tasks } = latest.current
      const due = dueReminders(
        notes.map((n) => ({ ...n, preview: previewFromDoc(n.content) })),
        tasks
      )
      for (const reminder of due) {
        const key = `${reminder.kind}:${reminder.id}:${reminder.remindAt.getTime()}`
        if (announced.has(key)) continue
        announced.add(key)
        const now = new Date()
        try {
          const result = await claimReminder({ kind: reminder.kind, id: reminder.id, remindAt: reminder.remindAt })
          markLocally(reminder, now)
          if (!result.ok || result.claimed) announce(reminder)
        } catch {
          // Sem rede: avisa agora e marca no servidor quando a conexão voltar.
          markLocally(reminder, now)
          announce(reminder)
          mutate(qc, reminder.kind === 'note' ? mutationKeys.notes.markReminded : mutationKeys.tasks.markReminded, {
            id: reminder.id,
            remindAt: reminder.remindAt,
          })
        }
      }
    }

    void check()
    const timer = setInterval(() => void check(), CHECK_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [qc])
}
