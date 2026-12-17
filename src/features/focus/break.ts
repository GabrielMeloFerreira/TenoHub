'use client'

import { useSyncExternalStore } from 'react'

/*
 * Pausa entre focos (Pomodoro): uma tela com minigame e respiração guiada, com o tempo
 * da pausa correndo. Só vale nesta aba (não precisa sobreviver a recarregar).
 */

export type BreakState = { endsAt: number; minutes: number } | null

let state: BreakState = null
const listeners = new Set<() => void>()

function set(next: BreakState) {
  state = next
  listeners.forEach((l) => l())
}

export function openBreak(minutes = 5) {
  set({ endsAt: Date.now() + minutes * 60_000, minutes })
}

export function closeBreak() {
  set(null)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useBreak(): BreakState {
  return useSyncExternalStore(subscribe, () => state, () => null)
}
