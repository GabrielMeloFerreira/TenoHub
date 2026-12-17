/*
 * Serviços de push reais (os navegadores só entregam endpoints destes). Aceitar outro
 * host deixaria um usuário apontar o servidor para qualquer endereço: o agendador faria
 * POSTs para lá (SSRF / disparo em massa contra terceiros).
 */
const EXACT = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'])
const SUFFIXES = ['.push.apple.com', '.notify.windows.com']

export function isPushEndpoint(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return false
  const host = url.hostname.toLowerCase()
  return EXACT.has(host) || SUFFIXES.some((suffix) => host.endsWith(suffix))
}

/** Aparelhos por pessoa: o mais antigo sai quando passa disso. */
export const MAX_PUSH_DEVICES = 10
