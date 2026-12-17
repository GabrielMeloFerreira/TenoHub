import type { QueryClient } from '@tanstack/react-query'

import { unwrap } from '@/lib/action-result'
import { mutate } from '@/lib/mutate'
import { mutationKeys } from '@/lib/query-keys'
import {
  applyAppearance,
  readCachedAppearance,
  resolveTheme,
  withViewTransition,
  writeCachedAppearance,
} from './apply'
import { DEFAULT_APPEARANCE, proFeaturesUsed, type Appearance } from './catalog'
import * as actions from './server/actions'

/*
 * Estado da aparência no cliente. `saved` é o que vale (cache local + conta);
 * `preview` é uma prévia temporária de recurso Pro, que nunca é salva.
 */

type State = { saved: Appearance; preview: Appearance | null }

let state: State = { saved: DEFAULT_APPEARANCE, preview: null }
const listeners = new Set<() => void>()

function set(next: State, { animate = false } = {}) {
  const before = resolvedThemeId(state.preview ?? state.saved)
  state = next
  const appearance = state.preview ?? state.saved
  // Só a troca de tema ganha transição: cor de destaque e tamanho do texto mudam a cada
  // passo do seletor, e uma transição por passo deixaria o arraste travado.
  if (animate && resolvedThemeId(appearance) !== before) {
    withViewTransition(() => applyAppearance(appearance))
  } else {
    applyAppearance(appearance)
  }
  listeners.forEach((l) => l())
}

function resolvedThemeId(a: Appearance) {
  return typeof window === 'undefined' ? a.theme : resolveTheme(a)
}

export const appearanceStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  getState: () => state,
  getServerState: () => SERVER_STATE,
}
const SERVER_STATE: State = { saved: DEFAULT_APPEARANCE, preview: null }

/** Tema escolhido antes desta versão (chave antiga do localStorage). */
function legacyTheme(): Appearance | null {
  try {
    const old = localStorage.getItem('tenohub-theme')
    if (!old) return null
    localStorage.removeItem('tenohub-theme')
    const theme = old === 'light' ? 'paper' : old === 'system' ? 'system' : 'dark'
    return { ...DEFAULT_APPEARANCE, theme }
  } catch {
    return null
  }
}

/**
 * Na abertura do app: a aparência da conta vence o cache local (é como ela acompanha
 * o usuário entre dispositivos). Sem nada na conta, sobe o que estava no aparelho.
 */
export function initAppearance(qc: QueryClient, fromServer: Appearance | null, isPro: boolean) {
  let saved = fromServer ?? legacyTheme() ?? readCachedAppearance()
  // Recurso Pro sem plano (ex.: a assinatura acabou): só esse ponto volta ao padrão.
  if (!isPro && proFeaturesUsed(saved).length > 0) {
    saved = { ...saved, accent: saved.accent === 'custom' ? 'auto' : saved.accent }
    if (proFeaturesUsed(saved).length > 0) saved = { ...saved, theme: DEFAULT_APPEARANCE.theme }
  }
  writeCachedAppearance(saved)
  set({ saved, preview: null })
  if (!fromServer && JSON.stringify(saved) !== JSON.stringify(DEFAULT_APPEARANCE)) {
    mutate(qc, mutationKeys.preferences.appearance, saved)
  }
}

/** Salva uma mudança (aplica na hora; a conta é atualizada pela fila de sincronização). */
export function saveAppearance(qc: QueryClient, patch: Partial<Appearance>) {
  const saved = { ...state.saved, ...patch }
  writeCachedAppearance(saved)
  set({ saved, preview: null }, { animate: true })
  mutate(qc, mutationKeys.preferences.appearance, saved)
}

export function previewAppearance(patch: Partial<Appearance>) {
  set({ ...state, preview: { ...state.saved, ...patch } }, { animate: true })
}

export function endPreview() {
  if (state.preview) set({ ...state, preview: null }, { animate: true })
}

/** Reaplica (ex.: o tema do sistema mudou de claro para escuro). */
export function reapplyAppearance() {
  applyAppearance(state.preview ?? state.saved)
}

export function registerPreferenceMutations(qc: QueryClient) {
  qc.setMutationDefaults(mutationKeys.preferences.appearance, {
    mutationFn: async (appearance: Appearance) => unwrap(await actions.updateAppearance(appearance)),
    meta: { errorMessage: 'Não foi possível salvar a aparência na sua conta.' },
  })
}
