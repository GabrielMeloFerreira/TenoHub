'use client'

import { useEffect, useState } from 'react'
import { onlineManager, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { MotionConfig } from 'motion/react'
import {
  PersistQueryClientProvider,
  persistQueryClientSave,
  type PersistQueryClientOptions,
} from '@tanstack/react-query-persist-client'

import Toaster from '@/components/ui/toaster'
import { registerPreferenceMutations } from '@/features/appearance/store'
import { registerFolderMutations } from '@/features/folders/query'
import { registerNoteMutations } from '@/features/notes/query'
import { saveQueue } from '@/features/notes/sync/save-queue'
import { registerServiceWorker, setupInstallListeners } from '@/features/pwa/install'
import { registerTagMutations } from '@/features/tags/query'
import { registerTaskMutations } from '@/features/tasks/query'
import { createIdbPersister } from '@/lib/idb-persister'
import { mutate } from '@/lib/mutate'
import { makeQueryClient } from '@/lib/query-client'
import { mutationKeys } from '@/lib/query-keys'

/** Suba ao mudar o formato do cache ou as chaves das mutations: descarta o antigo. */
const CACHE_VERSION = 'v3'
const THIRTY_DAYS = 1000 * 60 * 60 * 24 * 30

type PersistOptions = Omit<PersistQueryClientOptions, 'queryClient'>

function buildQueryClient() {
  const qc = makeQueryClient()
  registerNoteMutations(qc)
  registerFolderMutations(qc)
  registerTagMutations(qc)
  registerTaskMutations(qc)
  registerPreferenceMutations(qc)
  return qc
}

/**
 * Retoma as escritas restauradas do IndexedDB, na ordem original (o escopo 'sync'
 * serializa). Inclui as que estavam em andamento quando a página fechou, não só as
 * pausadas por falta de rede.
 */
function resumePendingMutations(qc: QueryClient) {
  for (const m of qc.getMutationCache().getAll()) {
    if (m.state.status === 'pending') void m.continue().catch(() => undefined)
  }
}

export default function Providers({
  userId,
  children,
}: {
  userId: string
  children: React.ReactNode
}) {
  const [queryClient] = useState(buildQueryClient)
  const [persistOptions] = useState<PersistOptions>(() => ({
    persister: createIdbPersister(),
    maxAge: THIRTY_DAYS,
    // Por usuário: o cache de uma conta nunca é restaurado na sessão de outra.
    buster: `${CACHE_VERSION}:${userId}`,
    dehydrateOptions: {
      // Persiste toda escrita não confirmada (pausada ou em andamento), não só as
      // pausadas: fechar a aba no meio de um save não perde o save.
      shouldDehydrateMutation: (m) => m.state.status === 'pending',
    },
  }))

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
      onSuccess={() => resumePendingMutations(queryClient)}
    >
      {/* "user": com "reduzir movimento" ligado no sistema, as animações do Motion só
          trocam opacidade/cor (sem deslocar, girar ou mudar de escala). */}
      <MotionConfig reducedMotion="user">
        <Toaster>
          <SyncLifecycle persistOptions={persistOptions} />
          {children}
        </Toaster>
      </MotionConfig>
      <ReactQueryDevtools initialIsOpen={false} />
    </PersistQueryClientProvider>
  )
}

/** Liga a fila de saves ao QueryClient e protege contra fechar a aba com save pendente. */
function SyncLifecycle({ persistOptions }: { persistOptions: PersistOptions }) {
  const qc = useQueryClient()

  // PWA: service worker (abrir offline) e aviso de "pode instalar".
  useEffect(() => {
    setupInstallListeners()
    registerServiceWorker()
  }, [])

  useEffect(() => {
    saveQueue.setFlusher((id, content) => mutate(qc, mutationKeys.notes.updateContent, { id, content }))

    const persistNow = () => {
      void persistQueryClientSave({ queryClient: qc, ...persistOptions })
    }

    // Aba escondida (troca de aba, minimizar, fechar no celular): envia e grava já.
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return
      saveQueue.flushAll()
      persistNow()
    }

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const busy = saveQueue.size > 0 || qc.isMutating() > 0
      saveQueue.flushAll()
      persistNow()
      // Offline a fila já está salva no IndexedDB e segue na próxima visita; online,
      // pede um instante para o save em andamento terminar.
      if (busy && onlineManager.isOnline()) {
        event.preventDefault()
        event.returnValue = ''
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', saveQueue.flushAll)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      saveQueue.flushAll()
      saveQueue.setFlusher(null)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', saveQueue.flushAll)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [qc, persistOptions])

  return null
}
