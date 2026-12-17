'use client'

import type { JSONContent } from '@tiptap/react'

import { imageIdFromSrc } from '@/features/images/constants'
import { eventsToCsv, tasksToCsv } from '@/features/tasks/export'
import type { Task, TaskColumn } from '@/features/tasks/types'
import type { Note } from '../types'
import { titleFromDoc } from '../utils'
import { fileNameFor, noteToMarkdown, safeFileBase } from './markdown'

/*
 * Exportação no navegador: baixar uma nota em Markdown, imprimir (ou salvar em PDF)
 * e baixar todas as notas num .zip. Nada passa pelo servidor além das imagens.
 */

export function downloadFile(fileName: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Alguns navegadores ainda leem o blob depois do clique.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Endereço completo da imagem (o arquivo .md é aberto fora do app). */
function absoluteImageUrl(src: string) {
  return new URL(src, window.location.origin).href
}

export function exportNoteMarkdown(
  doc: JSONContent,
  meta: { tags: string[]; folder: string | null; createdAt: Date; updatedAt: Date }
) {
  const markdown = noteToMarkdown(doc, meta, { imageUrl: absoluteImageUrl })
  downloadFile(fileNameFor(titleFromDoc(doc), 'md'), markdown, 'text/markdown;charset=utf-8')
}

const PRINT_STYLES = `
  @page { margin: 18mm 16mm; }
  html, body { background: #fff !important; overflow: visible !important; height: auto !important; }
  body { margin: 0; color: #1c160e; }
  .print-note { max-width: 46rem; margin: 0 auto; }
  .print-note .ProseMirror { outline: none; }
  .print-note img { max-width: 100%; height: auto; border-radius: 6px; display: block; margin: 0 auto; }
  .print-note img[data-align='left'] { margin-left: 0; }
  .print-note img[data-align='right'] { margin-right: 0; }
  .print-note img[data-width] { width: var(--w); }
  .print-note pre, .print-note blockquote, .print-note img, .print-note div[data-callout] { break-inside: avoid; }
  .print-note h1, .print-note h2, .print-note h3 { break-after: avoid; }
`

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/** Espera as imagens carregarem (com limite): imprimir antes sai com buracos. */
async function imagesLoaded(doc: Document, timeoutMs = 8000) {
  const pending = Array.from(doc.images).map((img) =>
    img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true })
      img.addEventListener('error', () => resolve(), { once: true })
    })
  )
  await Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, timeoutMs))])
}

/**
 * Imprime a nota (no diálogo, "Salvar como PDF" gera o arquivo). Monta um iframe só com
 * o texto, com os estilos do app e o tema claro: a impressão sai limpa, sem barras e
 * sem fundo escuro, e a nota inteira (não só o que cabe na tela).
 */
export async function printNote(title: string, html: string) {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(iframe)

  const frameDoc = iframe.contentDocument
  const frameWin = iframe.contentWindow
  if (!frameDoc || !frameWin) {
    iframe.remove()
    return
  }

  // Mesmos estilos do app (fontes, editor), sem a classe `dark`: sai no tema claro.
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((el) => el.outerHTML)
    .join('\n')
  const editorFont = document.documentElement.dataset.editorFont
  const withWidths = html.replace(
    /<img([^>]*?)data-width="(\d+)"/g,
    (_m, before: string, width: string) => `<img${before}data-width="${width}" style="--w:${width}%"`
  )

  frameDoc.open()
  frameDoc.write(`<!doctype html>
<html lang="pt-BR" data-theme="paper"${editorFont ? ` data-editor-font="${escapeHtml(editorFont)}"` : ''}>
<head><meta charset="utf-8"><title>${escapeHtml(title || 'Sem título')}</title>
<base href="${escapeHtml(window.location.origin)}/">
${styles}
<style>${PRINT_STYLES}</style></head>
<body class="${escapeHtml(document.body.className)}">
<article class="print-note"><div class="tiptap ProseMirror">${withWidths}</div></article>
</body></html>`)
  frameDoc.close()

  await imagesLoaded(frameDoc)

  // O título vira o nome sugerido do PDF.
  const previousTitle = document.title
  document.title = title || 'Sem título'
  const cleanup = () => {
    document.title = previousTitle
    iframe.remove()
  }
  frameWin.addEventListener('afterprint', cleanup, { once: true })
  // Rede de segurança: navegadores que não disparam afterprint no iframe.
  setTimeout(() => {
    if (iframe.isConnected) cleanup()
  }, 120_000)

  frameWin.focus()
  frameWin.print()
}

const IMAGE_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

/** Baixa as imagens das notas (4 por vez). As que falharem ficam como link. */
async function fetchImages(ids: string[]) {
  const files = new Map<string, { name: string; data: Uint8Array }>()
  let next = 0
  async function worker() {
    while (next < ids.length) {
      const id = ids[next++]
      try {
        const res = await fetch(`/api/images/${id}`)
        if (!res.ok) continue
        const blob = await res.blob()
        const ext = IMAGE_EXT[blob.type] ?? 'png'
        files.set(id, { name: `${id}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()) })
      } catch {
        // sem rede ou sem permissão: fica o link
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, ids.length) }, worker))
  return files
}

/** "Nota.md", "Nota (2).md"… (sem extensão: "Pasta", "Pasta (2)"…). */
function uniqueName(name: string, used: Set<string>) {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  for (let i = 2; ; i++) {
    const candidate = `${base} (${i})${ext}`
    if (!used.has(candidate)) {
      used.add(candidate)
      return candidate
    }
  }
}

function dateStamp(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Todas as notas num .zip: uma pasta por pasta do app, um .md por nota (com frontmatter)
 * e as imagens em "imagens/". Retorna quantas notas foram exportadas.
 */
export async function exportAllNotes(
  notes: Note[],
  folderNameOf: (folderId: string | null) => string | null,
  tagNamesOf: (noteId: string) => string[],
  /** Tarefas e eventos vão junto em planilhas (tarefas.csv e eventos.csv). */
  tasks?: { list: Task[]; columns: TaskColumn[]; events?: Task[] }
): Promise<number> {
  const { zipSync, strToU8 } = await import('fflate')

  const imageIds = new Set<string>()
  const walk = (node: JSONContent | undefined) => {
    if (!node) return
    if (node.type === 'image') {
      const id = imageIdFromSrc(node.attrs?.src)
      if (id) imageIds.add(id)
    }
    node.content?.forEach(walk)
  }
  notes.forEach((n) => walk(n.content))
  const images = await fetchImages([...imageIds])

  const files: Record<string, Uint8Array> = {}
  const usedByFolder = new Map<string, Set<string>>()
  const usedFolders = new Set<string>()
  const folderDirs = new Map<string, string>()

  for (const note of notes) {
    const folder = folderNameOf(note.folderId)
    let dir = ''
    if (folder && note.folderId) {
      if (!folderDirs.has(note.folderId)) {
        // "imagens" é a pasta das imagens: uma pasta do app com esse nome vira "imagens (2)".
        usedFolders.add('imagens')
        folderDirs.set(note.folderId, uniqueName(safeFileBase(folder), usedFolders))
      }
      dir = `${folderDirs.get(note.folderId)}/`
    }
    const used = usedByFolder.get(dir) ?? new Set<string>()
    usedByFolder.set(dir, used)
    const name = uniqueName(fileNameFor(titleFromDoc(note.content), 'md'), used)
    const up = dir ? '../' : ''

    const markdown = noteToMarkdown(
      note.content,
      { folder, tags: tagNamesOf(note.id), createdAt: note.createdAt, updatedAt: note.updatedAt },
      {
        imageUrl: (src) => {
          const id = imageIdFromSrc(src)
          const file = id ? images.get(id) : undefined
          return file ? `${up}imagens/${file.name}` : absoluteImageUrl(src)
        },
      }
    )
    files[`${dir}${name}`] = strToU8(markdown)
  }
  for (const file of images.values()) files[`imagens/${file.name}`] = file.data
  if (tasks) {
    const titleOf = new Map(notes.map((n) => [n.id, titleFromDoc(n.content) || 'Sem título']))
    if (tasks.list.length) {
      files['tarefas.csv'] = strToU8(tasksToCsv(tasks.list, tasks.columns, (id) => titleOf.get(id) ?? null))
    }
    if (tasks.events?.length) {
      files['eventos.csv'] = strToU8(eventsToCsv(tasks.events, (id) => titleOf.get(id) ?? null))
    }
  }

  const zip = zipSync(files, { level: 6 })
  downloadFile(`Tenohub ${dateStamp()}.zip`, zip, 'application/zip')
  return notes.length
}
