'use client'

import { useEffect, useState } from 'react'
import { BellRing, Check } from 'lucide-react'

import { useInstallState } from '@/features/pwa/InstallCard'
import {
  notificationPermission,
  requestNotificationPermission,
  showSystemNotification,
  type NotificationPermissionState,
} from '@/lib/notifications'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { currentPushSubscription, disablePush, enablePush, pushAvailable } from '../push-client'

/**
 * Configurações › Notificações: permissão deste aparelho, aviso com o app fechado
 * (Web Push, quando o servidor está configurado) e um teste.
 */
export default function NotificationSettings() {
  const [permission, setPermission] = useState<NotificationPermissionState>('default')
  const [push, setPush] = useState<'off' | 'on' | 'busy'>('off')
  const [canPush, setCanPush] = useState(false)
  const installState = useInstallState()

  useEffect(() => {
    // Só no navegador (no servidor não há Notification nem service worker).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única do estado do navegador
    setPermission(notificationPermission())
    setCanPush(pushAvailable())
    void currentPushSubscription().then((sub) => setPush(sub ? 'on' : 'off'))
  }, [])

  async function allow() {
    setPermission(await requestNotificationPermission())
  }

  async function togglePush() {
    if (push === 'on') {
      setPush('busy')
      await disablePush()
      setPush('off')
      return
    }
    setPush('busy')
    const result = await enablePush()
    setPermission(notificationPermission())
    setPush(result === 'enabled' ? 'on' : 'off')
    if (result === 'denied') toast('As notificações estão bloqueadas neste navegador.', { type: 'error' })
    if (result === 'error') toast('Não foi possível ativar as notificações. Tente de novo.', { type: 'error' })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Notificações neste aparelho</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {permission === 'granted'
              ? 'Os lembretes aparecem como notificação do sistema, mesmo com o app em outra aba.'
              : permission === 'denied'
                ? 'Bloqueadas no navegador. Libere nas configurações do site (ícone ao lado do endereço) para receber os lembretes fora do app.'
                : permission === 'unsupported'
                  ? 'Este navegador não mostra notificações: os lembretes aparecem só dentro do app.'
                  : 'Permita para receber os lembretes de notas e tarefas fora do app.'}
          </p>
        </div>
        {permission === 'granted' ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <Check size={14} />
            Permitidas
          </span>
        ) : permission === 'default' ? (
          <button
            type="button"
            onClick={() => void allow()}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            Permitir
          </button>
        ) : null}
      </div>

      {canPush && (
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-4">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">Avisar mesmo com o app fechado</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {installState === 'ios'
                ? 'No iPhone/iPad, instale o Tenohub na Tela de Início para isto funcionar.'
                : 'O servidor manda o lembrete para este aparelho na hora marcada.'}
            </span>
          </span>
          <input
            type="checkbox"
            checked={push === 'on'}
            disabled={push === 'busy'}
            onChange={() => void togglePush()}
            className="size-4 shrink-0 accent-[var(--primary)]"
          />
        </label>
      )}

      <div>
        <button
          type="button"
          disabled={permission !== 'granted'}
          onClick={() => {
            showSystemNotification('Tenohub', { body: 'As notificações estão funcionando.', tag: 'tenohub-test' })
            toast('Notificação de teste enviada')
          }}
          className={cn(
            'inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted',
            'disabled:pointer-events-none disabled:opacity-50'
          )}
        >
          <BellRing size={14} />
          Enviar notificação de teste
        </button>
      </div>
    </div>
  )
}
