'use client'

/*
 * Área de transferência para os menus de botão direito do app. Ler (colar) depende de
 * permissão do navegador: se for negada, quem chama avisa para usar Ctrl/⌘ V.
 */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Conteúdo da área de transferência (HTML quando houver). null se o navegador não deixar. */
export async function readClipboard(): Promise<{ text: string; html: string | null } | null> {
  try {
    if (typeof navigator.clipboard?.read === 'function') {
      const items = await navigator.clipboard.read()
      let html: string | null = null
      let text = ''
      for (const item of items) {
        if (!html && item.types.includes('text/html')) html = await (await item.getType('text/html')).text()
        if (!text && item.types.includes('text/plain')) text = await (await item.getType('text/plain')).text()
      }
      return { text, html }
    }
    return { text: await navigator.clipboard.readText(), html: null }
  } catch {
    try {
      return { text: await navigator.clipboard.readText(), html: null }
    } catch {
      return null
    }
  }
}

export const modKey = () => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl')
