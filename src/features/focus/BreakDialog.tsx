'use client'

import { useEffect, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Coffee, Gamepad2, Timer, Wind, X } from 'lucide-react'
import { motion } from 'motion/react'

import { cn } from '@/lib/utils'
import BubbleGame from './BubbleGame'
import { closeBreak, useBreak } from './break'
import { formatClock, startFocus } from './store'

type Tab = 'bubbles' | 'breathe'

/** Tela da pausa: tempo correndo, minigame ou respiração, e voltar a focar no fim. */
export default function BreakDialog() {
  const pause = useBreak()
  return (
    <Dialog.Root open={pause !== null} onOpenChange={(open) => !open && closeBreak()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-sm transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-[76] flex h-[min(34rem,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl outline-none',
            'transition-[opacity,scale] duration-300 ease-out-soft data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
          )}
        >
          {pause && <BreakBody key={pause.endsAt} endsAt={pause.endsAt} minutes={pause.minutes} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function BreakBody({ endsAt, minutes }: { endsAt: number; minutes: number }) {
  const [tab, setTab] = useState<Tab>('bubbles')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const remaining = Math.max(0, endsAt - now)
  const over = remaining === 0

  return (
    <>
      <header className="flex items-center gap-3">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <Coffee size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="text-base font-semibold text-foreground">
            {over ? 'Pausa concluída' : `Pausa de ${minutes} min`}
          </Dialog.Title>
          <Dialog.Description className="text-xs text-muted-foreground">
            {over ? 'Bom descanso! Bora voltar?' : 'Respire, alongue, beba água. O tempo corre aqui.'}
          </Dialog.Description>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums',
            over ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-muted text-foreground'
          )}
          aria-live="polite"
        >
          {formatClock(remaining)}
        </span>
        <Dialog.Close aria-label="Fechar a pausa" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
          <X size={16} />
        </Dialog.Close>
      </header>

      <div role="tablist" aria-label="Atividade da pausa" className="flex self-start rounded-lg bg-muted p-0.5 text-xs">
        {(
          [
            { value: 'bubbles', label: 'Bolhas', icon: Gamepad2 },
            { value: 'breathe', label: 'Respirar', icon: Wind },
          ] as const
        ).map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={tab === opt.value}
            onClick={() => setTab(opt.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors',
              tab === opt.value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab === opt.value && (
              <motion.span
                layoutId="break-tab"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-md bg-background shadow-xs"
              />
            )}
            <opt.icon size={13} className="relative" />
            <span className="relative">{opt.label}</span>
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">{tab === 'bubbles' ? <BubbleGame /> : <Breathing />}</div>

      <footer className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={closeBreak}
          className="rounded-md border border-border px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-muted"
        >
          {over ? 'Fechar' : 'Encerrar pausa'}
        </button>
        <button
          type="button"
          onClick={() => {
            closeBreak()
            startFocus(null, 25)
          }}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-[opacity,scale] active:scale-[0.97]',
            over ? 'bg-emerald-500 text-white hover:opacity-90' : 'border border-border text-foreground hover:bg-muted'
          )}
        >
          <Timer size={14} />
          Focar 25 min
        </button>
      </footer>
    </>
  )
}

const PHASES = [
  { label: 'Inspire', scale: 1 },
  { label: 'Segure', scale: 1 },
  { label: 'Expire', scale: 0.55 },
  { label: 'Segure', scale: 0.55 },
] as const
const PHASE_SECONDS = 4

/** Respiração quadrada (4-4-4-4): o círculo cresce, para, diminui e para. */
function Breathing() {
  // Segundos desde o início: a fase e a contagem saem daqui.
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const phase = PHASES[Math.floor(tick / PHASE_SECONDS) % PHASES.length]
  const count = PHASE_SECONDS - (tick % PHASE_SECONDS)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 rounded-xl bg-gradient-to-b from-sky-500/10 to-emerald-500/10">
      <div className="relative flex size-48 items-center justify-center">
        <motion.span
          className="absolute inset-0 rounded-full bg-gradient-to-br from-sky-400/40 to-emerald-400/40 blur-[1px]"
          animate={{ scale: phase.scale }}
          initial={{ scale: 0.55 }}
          transition={{ duration: PHASE_SECONDS, ease: 'easeInOut' }}
        />
        <motion.span
          className="absolute inset-6 rounded-full border-2 border-emerald-400/50"
          animate={{ scale: phase.scale }}
          initial={{ scale: 0.55 }}
          transition={{ duration: PHASE_SECONDS, ease: 'easeInOut' }}
        />
        <div className="relative text-center">
          <p className="text-lg font-semibold text-foreground">{phase.label}</p>
          <p className="text-3xl font-light text-muted-foreground tabular-nums">{count}</p>
        </div>
      </div>
      <p className="max-w-xs text-center text-xs text-muted-foreground">
        Siga o círculo: inspire enquanto ele cresce, segure, solte o ar enquanto ele diminui.
      </p>
    </div>
  )
}
