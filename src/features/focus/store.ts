import type { QueryClient } from '@tanstack/react-query'

import { newId } from '@/lib/id'
import { mutate } from '@/lib/mutate'
import { requestNotificationPermission, showSystemNotification } from '@/lib/notifications'
import { mutationKeys } from '@/lib/query-keys'
import { toast } from '@/lib/toast'
import { openBreak } from './break'

/*
 * Modo foco (Pomodoro). Uma sessão por vez, salva no localStorage: recarregar a página
 * ou fechar e abrir de novo continua o cronômetro. Ao terminar (ou parar depois de pelo
 * menos 1 min), a sessão é registrada e os minutos somam na tarefa.
 */

export type FocusSession = {
  taskId: string | null
  taskTitle: string
  durationMin: number
  startedAt: number
  pausedAt: number | null
  pausedTotal: number
}

const KEY = 'tenohub-focus'
const listeners = new Set<() => void>()
let state: FocusSession | null = read()

function read(): FocusSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as FocusSession) : null
  } catch {
    return null
  }
}

function set(next: FocusSession | null) {
  state = next
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // sem storage: vale só nesta aba
  }
  listeners.forEach((l) => l())
}

export const focusStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  get: () => state,
  getServer: () => null,
}

export function elapsedMs(s: FocusSession, now = Date.now()) {
  const pausedNow = s.pausedAt ? now - s.pausedAt : 0
  return Math.max(0, now - s.startedAt - s.pausedTotal - pausedNow)
}

export function remainingMs(s: FocusSession, now = Date.now()) {
  return Math.max(0, s.durationMin * 60_000 - elapsedMs(s, now))
}

export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function startFocus(task: { id: string; title: string } | null, minutes: number) {
  void requestNotificationPermission()
  set({
    taskId: task?.id ?? null,
    taskTitle: task?.title ?? 'Foco livre',
    durationMin: minutes,
    startedAt: Date.now(),
    pausedAt: null,
    pausedTotal: 0,
  })
}

export function pauseFocus() {
  if (state && !state.pausedAt) set({ ...state, pausedAt: Date.now() })
}

export function resumeFocus() {
  if (state?.pausedAt) set({ ...state, pausedTotal: state.pausedTotal + (Date.now() - state.pausedAt), pausedAt: null })
}

function log(qc: QueryClient, s: FocusSession, minutes: number) {
  if (minutes < 1) return
  mutate(qc, mutationKeys.tasks.logFocus, {
    id: newId(),
    taskId: s.taskId,
    minutes: Math.min(minutes, 240),
    endedAt: new Date(),
  })
}

/** Para antes do fim: registra o tempo já focado (se passou de 1 min). */
export function stopFocus(qc: QueryClient) {
  if (!state) return
  const minutes = Math.floor(elapsedMs(state) / 60_000)
  log(qc, state, minutes)
  if (minutes >= 1) toast(`Foco encerrado · ${minutes} min registrados`)
  set(null)
}

/** O cronômetro chegou a zero. */
export function completeFocus(qc: QueryClient) {
  if (!state) return
  const s = state
  log(qc, s, s.durationMin)
  set(null)
  const title = `Foco concluído: ${s.durationMin} min`
  const body = s.taskId ? `Em "${s.taskTitle}". Hora de uma pausa.` : 'Hora de uma pausa.'
  toast(title, {
    description: body,
    timeout: 15_000,
    action: { label: 'Fazer uma pausa', onClick: () => openBreak(5) },
  })
  if (document.hidden) showSystemNotification(title, { body, tag: 'tenohub-focus' })
}
