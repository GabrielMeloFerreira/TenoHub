import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}

/**
 * false no HTML do servidor e na hidratação; true depois. Para textos que dependem do fuso
 * ou do relógio do aparelho (ex.: "Hoje, 18:00"): o servidor da Vercel roda em UTC, e
 * mostrar a hora já no HTML daria um horário diferente do navegador (erro de hidratação).
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
