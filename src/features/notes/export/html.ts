import type { JSONContent } from '@tiptap/react'

import { imageIdFromSrc } from '@/features/images/constants'

/*
 * Documento do editor → HTML, com a mesma marcação que o editor gera (as classes e
 * atributos que o editor.css estiliza). Usado na página pública de nota compartilhada,
 * renderizada no servidor sem carregar o editor.
 *
 * Seguro por construção: todo texto e atributo é escapado, links só com http(s)/mailto e
 * imagens só as nossas (o endereço final vem de `imageUrl`). Nó desconhecido mostra só o
 * texto que tiver dentro.
 */

export interface HtmlOptions {
  /** Endereço público da imagem a partir do id. Sem isso, imagens não aparecem. */
  imageUrl?: (id: string) => string
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/** Só endereços que não executam nada ao clicar. */
export function safeHref(href: unknown): string | null {
  if (typeof href !== 'string') return null
  const value = href.trim()
  if (/^(https?:|mailto:)/i.test(value)) return value
  // Domínio sem protocolo ("exemplo.com"), como o autolink do editor às vezes guarda.
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(value)) return `https://${value}`
  return null
}

type Mark = NonNullable<JSONContent['marks']>[number]

function wrapMark(html: string, mark: Mark): string {
  switch (mark.type) {
    case 'bold':
      return `<strong>${html}</strong>`
    case 'italic':
      return `<em>${html}</em>`
    case 'strike':
      return `<s>${html}</s>`
    case 'underline':
      return `<u>${html}</u>`
    case 'code':
      return `<code>${html}</code>`
    case 'highlight':
      return `<mark>${html}</mark>`
    case 'link': {
      const href = safeHref(mark.attrs?.href)
      return href
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${html}</a>`
        : html
    }
    default:
      return html
  }
}

function inline(nodes: JSONContent[] | undefined): string {
  return (nodes ?? [])
    .map((node) => {
      if (node.type === 'hardBreak') return '<br>'
      if (node.type !== 'text' || !node.text) return node.content ? inline(node.content) : ''
      // Link por fora: o <a> envolve as outras marcas.
      const marks = [...(node.marks ?? [])].sort((a, b) => Number(a.type === 'link') - Number(b.type === 'link'))
      return marks.reduce((html, mark) => wrapMark(html, mark), escapeHtml(node.text))
    })
    .join('')
}

const ALIGNS = new Set(['center', 'right', 'justify'])

function alignStyle(node: JSONContent) {
  const align = node.attrs?.textAlign
  return typeof align === 'string' && ALIGNS.has(align) ? ` style="text-align:${align}"` : ''
}

function block(node: JSONContent, opts: HtmlOptions): string {
  const children = () => blocks(node.content, opts)
  switch (node.type) {
    case 'paragraph':
      return `<p${alignStyle(node)}>${inline(node.content)}</p>`
    case 'heading': {
      const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 3)
      return `<h${level}${alignStyle(node)}>${inline(node.content)}</h${level}>`
    }
    case 'bulletList':
      return `<ul>${children()}</ul>`
    case 'orderedList': {
      const start = Number(node.attrs?.start) || 1
      return `<ol${start !== 1 ? ` start="${start}"` : ''}>${children()}</ol>`
    }
    case 'listItem':
      return `<li>${children()}</li>`
    case 'taskList':
      return `<ul data-type="taskList">${children()}</ul>`
    case 'taskItem': {
      const checked = node.attrs?.checked === true
      return (
        `<li data-type="taskItem" data-checked="${checked}">` +
        `<label><input type="checkbox" disabled${checked ? ' checked' : ''}><span></span></label>` +
        `<div>${children()}</div></li>`
      )
    }
    case 'blockquote':
      return `<blockquote>${children()}</blockquote>`
    case 'callout':
      return `<div data-callout="true">${children()}</div>`
    case 'codeBlock': {
      const code = (node.content ?? []).map((n) => n.text ?? '').join('')
      return `<pre><code>${escapeHtml(code)}</code></pre>`
    }
    case 'horizontalRule':
      return '<hr>'
    case 'image': {
      const id = imageIdFromSrc(node.attrs?.src)
      if (!id || !opts.imageUrl) return ''
      const align = node.attrs?.align === 'left' || node.attrs?.align === 'right' ? node.attrs.align : 'center'
      const width = Number(node.attrs?.width)
      const style = width >= 10 && width <= 100 ? ` style="width:${Math.round(width)}%"` : ''
      const alt = escapeHtml(String(node.attrs?.alt ?? ''))
      const spoiler = node.attrs?.spoiler === true
      return (
        `<figure class="note-image" data-align="${align}"${spoiler ? ' data-spoiler=""' : ''}>` +
        `<div class="note-image-frame"${style}>` +
        `<img src="${escapeHtml(opts.imageUrl(id))}" alt="${alt}" loading="lazy" decoding="async">` +
        (spoiler ? '<button type="button" class="note-image-spoiler">Mostrar imagem</button>' : '') +
        `</div></figure>`
      )
    }
    case 'columns':
      return `<div data-columns="" class="note-columns">${children()}</div>`
    case 'column':
      return `<div data-column="" class="note-column">${children()}</div>`
    default:
      return node.content ? children() : ''
  }
}

function blocks(nodes: JSONContent[] | undefined, opts: HtmlOptions): string {
  return (nodes ?? []).map((node) => block(node, opts)).join('')
}

/** O documento inteiro (o primeiro bloco é o título, como no editor). */
export function docToHtml(doc: JSONContent | undefined, opts: HtmlOptions = {}): string {
  return blocks(doc?.content, opts)
}
