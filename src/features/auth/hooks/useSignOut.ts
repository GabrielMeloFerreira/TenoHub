'use client'

import { useCallback, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { clearRecentWrites } from '@/lib/pending-writes'
import { resetSyncCursors } from '@/lib/sync'
import { clearPendingUploads, waitForUploads } from '@/features/images/upload'
import { saveQueue } from '@/features/notes/sync/save-queue'
import { clearOfflineShell } from '@/features/pwa/install'
import { disablePush } from '@/features/reminders/push-client'
import { clearPersistedCache } from '@/lib/idb-persister'
import { useUiStore } from '@/stores/ui-store'
import { signOut } from '../server/actions'

/** Espera a fila de escrita esvaziar (ou o tempo acabar). */
function waitForIdle(qc: QueryClient, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const started = Date.now()
    const tick = () => {
      if (qc.isMutating() === 0) return resolve(true)
      if (Date.now() - started > timeoutMs) return resolve(false)
      setTimeout(tick, 100)
    }
    tick()
  })
}

/**
 * Logout que não deixa dados para trás: envia o que estiver pendente, e então limpa a
 * fila, o cache em memória e o cache salvo no IndexedDB (fica só um registro vazio).
 * Sem isso, as notas ficariam no navegador e escritas pendentes poderiam ser enviadas
 * na sessão do próximo usuário.
 */
export function useSignOut() {
  const qc = useQueryClient()
  const [pending, setPending] = useState(false)

  const run = useCallback(async () => {
    setPending(true)
    saveQueue.flushAll()

    // Escritas e imagens em paralelo: o tempo de espera não soma.
    const [writesIdle, uploadsIdle] = await Promise.all([waitForIdle(qc, 4000), waitForUploads(4000)])
    const idle = writesIdle && uploadsIdle
    if (
      !idle &&
      !(await confirmAction({
        title: 'Sair sem sincronizar?',
        description:
          'Algumas alterações ainda não chegaram ao servidor e serão perdidas se você sair agora. Espere a conexão voltar ou saia mesmo assim.',
        confirmLabel: 'Sair mesmo assim',
        cancelLabel: 'Esperar',
        destructive: true,
      }))
    ) {
      setPending(false)
      return
    }

    saveQueue.clear()
    qc.getMutationCache().clear()
    await clearPersistedCache()
    await clearPendingUploads()
    await clearOfflineShell()
    // Este aparelho para de receber os lembretes desta conta (outra pessoa pode entrar nele).
    await disablePush().catch(() => undefined)
    try {
      localStorage.removeItem('tenohub-focus')
    } catch {
      // sem storage
    }
    qc.clear()
    clearRecentWrites()
    resetSyncCursors()
    useUiStore.getState().reset()
    await signOut()
  }, [qc])

  return { signOut: run, pending }
}
