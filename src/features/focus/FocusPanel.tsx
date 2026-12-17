'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Square, Timer } from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  completeFocus,
  focusStore,
  formatClock,
  pauseFocus,
  remainingMs,
  resumeFocus,
  stopFocus,
} from './store'

export function useFocusSession() {
  return useSyncExternalStore(focusStore.subscribe, focusStore.get, focusStore.getServer)
}

/** Relógio que atualiza a cada segundo enquanto há sessão. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

/**
 * Painel da sessão de foco no rodapé da barra lateral — como o painel de "conectado
 * em voz" do Discord. Também mostra o tempo no título da aba.
 */
export default function FocusPanel({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient()
  const session = useFocusSession()
  const now = useNow(Boolean(session && !session.pausedAt))
  const remaining = session ? remainingMs(session, now) : 0

  useEffect(() => {
    if (session && !session.pausedAt && remaining <= 0) completeFocus(qc)
  }, [session, remaining, qc])

  useEffect(() => {
    if (!session) return
    const original = document.title.replace(/^\(\d\d:\d\d\) /, '')
    document.title = `(${formatClock(remaining)}) ${original}`
    return () => {
      document.title = original
    }
  }, [session, remaining])

  if (!session) return null
  const paused = Boolean(session.pausedAt)
  const progress = 1 - remaining / (session.durationMin * 60_000)

  if (compact) {
    return (
      <span
        className={cn(
          'ml-auto inline-flex animate-appear items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums',
          paused ? 'bg-muted text-muted-foreground' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
        )}
        aria-label={`Foco: ${formatClock(remaining)} restantes`}
      >
        <Timer size={12} />
        {formatClock(remaining)}
      </span>
    )
  }

  return (
    // Entra subindo quando a sessão começa (como o painel de voz do Discord).
    <div className="mx-2 mb-1 animate-rise overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="h-0.5 bg-muted">
        <div className="h-full bg-emerald-500 transition-[width] duration-1000" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'flex items-center gap-1.5 text-xs font-semibold',
              paused ? 'text-muted-foreground' : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            <span className={cn('size-1.5 rounded-full', paused ? 'bg-muted-foreground' : 'animate-pulse bg-emerald-500')} />
            {paused ? 'Foco pausado' : 'Em foco'}
          </p>
          <p className="truncate text-[11px] text-muted-foreground" title={session.taskTitle}>
            {session.taskTitle}
          </p>
        </div>
        <span className="font-mono text-sm font-semibold text-foreground tabular-nums" role="timer" aria-live="off">
          {formatClock(remaining)}
        </span>
        <button
          type="button"
          onClick={paused ? resumeFocus : pauseFocus}
          aria-label={paused ? 'Continuar foco' : 'Pausar foco'}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
        <button
          type="button"
          onClick={() => stopFocus(qc)}
          aria-label="Encerrar foco"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Square size={13} />
        </button>
      </div>
    </div>
  )
}
