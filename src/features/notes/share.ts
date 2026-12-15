/*
 * Link público de leitura de uma nota (/s/<token>).
 *
 * O token nasce no cliente, como os ids: dá para compartilhar offline e o link passa a
 * funcionar quando a fila sincronizar. São 16 bytes aleatórios (128 bits) em base64url,
 * 22 caracteres — impossível de adivinhar. Parar de compartilhar apaga o token; ligar de
 * novo gera outro, então o link antigo não volta a funcionar.
 */

export function newShareToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function sharePath(token: string): string {
  return `/s/${token}`
}

export function shareUrl(token: string, origin = window.location.origin): string {
  return `${origin}${sharePath(token)}`
}
