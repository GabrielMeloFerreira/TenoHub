'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { clearPendingUploads } from '@/features/images/upload'
import { clearOfflineShell } from '@/features/pwa/install'
import { disablePush } from '@/features/reminders/push-client'
import { clearPersistedCache } from '@/lib/idb-persister'
import { deleteAccount } from '../server/actions'
import { DELETE_CONFIRMATION } from '../server/schema'

/** Zona de perigo: excluir a conta e todos os dados (LGPD). */
export default function DeleteAccount() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    const ok = await confirmAction({
      title: 'Excluir sua conta?',
      description:
        'Todas as suas notas, tarefas, pastas, tags e imagens serão apagadas para sempre, e a assinatura Pro (se houver) será cancelada. Não dá para desfazer. Se quiser guardar uma cópia, exporte suas notas antes (Seus dados).',
      confirmLabel: 'Excluir minha conta',
      destructive: true,
      typeToConfirm: DELETE_CONFIRMATION,
    })
    if (!ok) return
    setPending(true)
    setError(null)
    try {
      const result = await deleteAccount({ confirm: DELETE_CONFIRMATION })
      if (!result.ok) {
        setError(result.message)
        setPending(false)
        return
      }
      // Some também o que ficou guardado neste aparelho.
      await Promise.allSettled([clearPersistedCache(), clearPendingUploads(), clearOfflineShell(), disablePush()])
      try {
        localStorage.clear()
      } catch {
        // sem storage
      }
      // Recarga completa de propósito: descarta tudo o que estava em memória.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/login?conta=excluida')
    } catch {
      setError('Não foi possível falar com o servidor. Nada foi apagado; tente de novo.')
      setPending(false)
    }
  }

  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <p className="text-sm font-semibold text-foreground">Excluir conta</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Apaga a conta e todos os dados dela, para sempre. Uma assinatura Pro ativa é cancelada.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void handleDelete()}
        disabled={pending}
        className="mt-3 inline-flex items-center gap-2 rounded-md border border-destructive/50 px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
      >
        <Trash2 size={14} />
        {pending ? 'Excluindo…' : 'Excluir minha conta'}
      </button>
    </div>
  )
}
