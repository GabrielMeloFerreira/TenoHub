'use client'

import { useState, useSyncExternalStore } from 'react'
import { AlertDialog } from '@base-ui/react/alert-dialog'
import { AlertTriangle } from 'lucide-react'

import { cn } from '@/lib/utils'

/*
 * Confirmação no estilo do app, no lugar do `confirm()` do navegador (que é feio, trava a
 * página e some no celular instalado). Uso: `if (await confirmAction({...})) apagar()`.
 * Um pedido por vez; o <ConfirmHost /> fica montado uma vez só (no Toaster).
 */

export type ConfirmOptions = {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Botão vermelho (exclusões). */
  destructive?: boolean
  /** Exige digitar este texto para liberar o botão (ex.: excluir a conta). */
  typeToConfirm?: string
}

type Request = ConfirmOptions & { id: number; resolve: (ok: boolean) => void }

let current: Request | null = null
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  // Pedido anterior ainda aberto (clique duplo): o antigo conta como "cancelar".
  current?.resolve(false)
  return new Promise((resolve) => {
    current = { ...options, id: nextId++, resolve }
    emit()
  })
}

function settle(ok: boolean) {
  if (!current) return
  current.resolve(ok)
  current = null
  emit()
}

const store = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  get: () => current,
  getServer: () => null,
}

export function ConfirmHost() {
  const request = useSyncExternalStore(store.subscribe, store.get, store.getServer)
  // O conteúdo fica na tela durante a animação de saída, mesmo depois de resolvido.
  const [shown, setShown] = useState<Request | null>(null)
  if (request && request !== shown) setShown(request)

  return (
    <AlertDialog.Root open={request !== null} onOpenChange={(open) => !open && settle(false)}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <AlertDialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-[81] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl outline-none',
            'transition-[opacity,scale] duration-200 ease-out-soft data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
          )}
        >
          {shown && <ConfirmBody key={shown.id} request={shown} />}
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

function ConfirmBody({ request }: { request: Request }) {
  const [typed, setTyped] = useState('')
  const blocked = Boolean(request.typeToConfirm) && typed.trim() !== request.typeToConfirm
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!blocked) settle(true)
      }}
    >
      <div className="flex items-start gap-3">
        {request.destructive && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/12 text-destructive">
            <AlertTriangle size={17} />
          </span>
        )}
        <div className="min-w-0">
          <AlertDialog.Title className="text-base font-semibold text-foreground">{request.title}</AlertDialog.Title>
          {request.description && (
            <AlertDialog.Description className="mt-1 text-sm text-muted-foreground">
              {request.description}
            </AlertDialog.Description>
          )}
        </div>
      </div>

      {request.typeToConfirm && (
        <label className="mt-4 flex flex-col gap-1.5 text-xs text-muted-foreground">
          <span>
            Para confirmar, digite <strong className="font-semibold text-foreground">{request.typeToConfirm}</strong>
          </span>
          <input
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring"
          />
        </label>
      )}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <AlertDialog.Close
          autoFocus={!request.typeToConfirm}
          className="rounded-md border border-border px-3.5 py-2 text-sm text-foreground transition-colors hover:bg-muted"
        >
          {request.cancelLabel ?? 'Cancelar'}
        </AlertDialog.Close>
        <button
          type="submit"
          disabled={blocked}
          className={cn(
            'rounded-md px-3.5 py-2 text-sm font-medium transition-[opacity,scale] hover:opacity-90 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
            request.destructive ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground'
          )}
        >
          {request.confirmLabel ?? 'Confirmar'}
        </button>
      </div>
    </form>
  )
}
