'use client'

import { Toast } from '@base-ui/react/toast'
import { X } from 'lucide-react'

import { ConfirmHost } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'
import { toastManager } from '@/lib/toast'

/** Renderiza os toasts do gerenciador global (src/lib/toast.ts). */
export default function Toaster({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager} limit={3}>
      {children}
      <ConfirmHost />
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-[100] flex w-[calc(100vw-2rem)] flex-col gap-2 sm:w-[22rem]">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}

function ToastList() {
  const { toasts } = Toast.useToastManager()
  return toasts.map((t) => (
    <Toast.Root
      key={t.id}
      toast={t}
      className={cn(
        'relative rounded-lg border bg-popover p-3 pr-9 text-popover-foreground shadow-lg',
        'transition-[opacity,transform] duration-200',
        'data-starting-style:translate-y-2 data-starting-style:opacity-0',
        'data-ending-style:translate-y-2 data-ending-style:opacity-0',
        t.type === 'error' ? 'border-destructive/50' : 'border-border'
      )}
    >
      <Toast.Content>
        <Toast.Title
          className={cn('text-sm font-medium', t.type === 'error' && 'text-destructive')}
        />
        <Toast.Description className="mt-0.5 text-xs text-muted-foreground" />
        <Toast.Action className="mt-2 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-muted" />
      </Toast.Content>
      <Toast.Close
        aria-label="Fechar aviso"
        className="absolute top-2.5 right-2.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <X size={14} />
      </Toast.Close>
    </Toast.Root>
  ))
}
