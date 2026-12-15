import type { JSONContent } from '@tiptap/react'

import { titleFromDoc } from '../utils'

/*
 * Documento do editor (JSON do TipTap) → Markdown (GFM).
 *
 * O primeiro bloco da nota é o título: vira "# Título". O resto segue o que o editor tem:
 * títulos, listas (inclusive checklist), citação, código, destaque (callout, como
 * "> [!NOTE]" do GitHub/Obsidian), linha, imagens e colunas (uma depois da outra).
 * Marcas: **negrito**, _itálico_, ~~riscado~~, `código`, [link](url), ==marca-texto==
 * e <u>sublinhado</u> (Markdown não tem sublinhado).
 *
 * Funções puras (sem DOM): rodam no cliente e nos testes.
 */

export interface MarkdownOptions {
  /** Endereço da imagem no arquivo (ex.: absoluto, ou o arquivo dentro do .zip). */
  imageUrl?: (src: string) => string
}

type Mark = NonNullable<JSONContent['marks']>[number]

/** Ordem em que as marcas abrem (de fora para dentro). Código fica por último: dentro dele nada é formatado. */
const MARK_ORDER = ['link', 'bold', 'italic', 'strike', 'highlight', 'underline', 'code'] as const

function markRank(mark: Mark) {
  const i = (MARK_ORDER as readonly string[]).indexOf(mark.type)
  return i === -1 ? MARK_ORDER.length : i
}

function sameMark(a: Mark, b: Mark) {
  return a.type === b.type && (a.type !== 'link' || a.attrs?.href === b.attrs?.href)
}

function openMark(mark: Mark): string {
  switch (mark.type) {
    case 'bold':
      return '**'
    case 'italic':
      return '_'
    case 'strike':
      return '~~'
    case 'highlight':
      return '=='
    case 'underline':
      return '<u>'
    case 'link':
      return '['
    default:
      return ''
  }
}

function closeMark(mark: Mark): string {
  switch (mark.type) {
    case 'bold':
      return '**'
    case 'italic':
      return '_'
    case 'strike':
      return '~~'
    case 'highlight':
      return '=='
    case 'underline':
      return '</u>'
    case 'link':
      return `](${escapeUrl(String(mark.attrs?.href ?? ''))})`
    default:
      return ''
  }
}

function escapeUrl(url: string) {
  return url.replace(/[\s()<>]/g, (c) => encodeURIComponent(c))
}

/** Escapa o que o Markdown leria como formatação no meio do texto. */
export function escapeText(text: string): string {
  return text.replace(/[\\`*_[\]<>~|]/g, '\\$&').replace(/==/g, '\\=\\=')
}

/** Escapa o que, no começo de uma linha, viraria título, lista ou citação. */
function escapeLineStart(line: string): string {
  return line
    .replace(/^(\s*)(#{1,6}\s)/, '$1\\$2')
    .replace(/^(\s*)([-+]\s)/, '$1\\$2')
    .replace(/^(\s*)(\d+)([.)]\s)/, '$1$2\\$3')
    .replace(/^(\s*)(---+\s*$)/, '$1\\$2')
}

/** Código inline com crases suficientes para o texto que tem crases dentro. */
function inlineCode(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const fence = '`'.repeat(longest + 1)
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : ''
  return `${fence}${pad}${text}${pad}${fence}`
}

/**
 * Texto com marcas. Marcas que continuam entre pedaços vizinhos ficam abertas (evita
 * "**a****b**"), e espaços nas pontas ficam fora das marcas ("** a**" não é negrito).
 */
export function inlineToMarkdown(nodes: JSONContent[] | undefined): string {
  let out = ''
  let active: Mark[] = []
  let trailing = ''

  const closeFrom = (index: number) => {
    let closing = ''
    for (let i = active.length - 1; i >= index; i--) closing += closeMark(active[i])
    active = active.slice(0, index)
    return closing
  }

  for (const node of nodes ?? []) {
    if (node.type === 'hardBreak') {
      out += closeFrom(0) + trailing + '\\\n'
      trailing = ''
      continue
    }
    if (node.type !== 'text' || !node.text) continue

    const marks = [...(node.marks ?? [])].sort((a, b) => markRank(a) - markRank(b))
    const isCode = marks.some((m) => m.type === 'code')
    const outer = marks.filter((m) => m.type !== 'code')

    // Quantas marcas abertas continuam valendo (prefixo comum).
    let keep = 0
    while (keep < active.length && keep < outer.length && sameMark(active[keep], outer[keep])) keep++

    const [, lead = '', core = '', trail = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.text) ?? []
    if (!core) {
      // Só espaços: não abre nem fecha nada.
      out += trailing
      trailing = node.text
      continue
    }

    out += closeFrom(keep) + trailing + lead
    for (const mark of outer.slice(keep)) {
      out += openMark(mark)
      active.push(mark)
    }
    out += isCode ? inlineCode(core) : escapeText(core)
    trailing = trail
  }

  return out + closeFrom(0) + trailing
}

/** Prefixa cada linha (a primeira com `first`, as outras com `rest`). */
function indentLines(text: string, first: string, rest: string): string {
  return text
    .split('\n')
    .map((line, i) => (i === 0 ? first : line ? rest : rest.trimEnd()) + line)
    .join('\n')
}

function listItem(item: JSONContent, marker: string, opts: MarkdownOptions): string {
  const body = blocksToMarkdown(item.content, opts, { tight: true })
  return indentLines(body || '', marker, ' '.repeat(marker.length))
}

function blockToMarkdown(node: JSONContent, opts: MarkdownOptions): string {
  switch (node.type) {
    case 'paragraph': {
      const text = inlineToMarkdown(node.content)
      return text
        .split('\n')
        .map((line) => escapeLineStart(line))
        .join('\n')
    }
    case 'heading': {
      const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 6)
      const text = inlineToMarkdown(node.content).replace(/\\\n/g, ' ')
      return text ? `${'#'.repeat(level)} ${text}` : ''
    }
    case 'bulletList':
      return (node.content ?? []).map((item) => listItem(item, '- ', opts)).join('\n')
    case 'orderedList': {
      const start = Number(node.attrs?.start) || 1
      return (node.content ?? []).map((item, i) => listItem(item, `${start + i}. `, opts)).join('\n')
    }
    case 'taskList':
      return (node.content ?? [])
        .map((item) => listItem(item, item.attrs?.checked ? '- [x] ' : '- [ ] ', opts))
        .join('\n')
    case 'blockquote':
      return indentLines(blocksToMarkdown(node.content, opts), '> ', '> ')
    case 'callout': {
      const body = blocksToMarkdown(node.content, opts)
      return indentLines(`[!NOTE]\n${body}`, '> ', '> ')
    }
    case 'codeBlock': {
      const code = (node.content ?? []).map((n) => n.text ?? '').join('')
      const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length))
      const fence = '`'.repeat(longest + 1)
      const language = typeof node.attrs?.language === 'string' ? node.attrs.language : ''
      return `${fence}${language}\n${code}\n${fence}`
    }
    case 'horizontalRule':
      return '---'
    case 'image': {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src : ''
      if (!src) return ''
      const alt = escapeText(String(node.attrs?.alt ?? ''))
      const url = escapeUrl(opts.imageUrl ? opts.imageUrl(src) : src)
      return `![${alt}](${url})`
    }
    case 'columns':
    case 'column':
      return blocksToMarkdown(node.content, opts)
    default:
      // Nó desconhecido: aproveita o que houver dentro.
      return node.content ? blocksToMarkdown(node.content, opts) : inlineToMarkdown([node])
  }
}

/** Blocos separados por linha em branco (ou por uma quebra, dentro de itens de lista). */
export function blocksToMarkdown(
  nodes: JSONContent[] | undefined,
  opts: MarkdownOptions = {},
  { tight = false } = {}
): string {
  return (nodes ?? [])
    .map((node) => blockToMarkdown(node, opts))
    .filter((text) => text.trim().length > 0)
    .join(tight ? '\n' : '\n\n')
}

/** Corpo da nota em Markdown, com o título como "# Título" no topo. */
export function docToMarkdown(doc: JSONContent | undefined, opts: MarkdownOptions = {}): string {
  const title = titleFromDoc(doc) || 'Sem título'
  const body = blocksToMarkdown(doc?.content?.slice(1), opts)
  return `# ${escapeText(title)}\n${body ? `\n${body}\n` : ''}`
}

export interface NoteMeta {
  title: string
  tags?: string[]
  folder?: string | null
  createdAt?: Date | string
  updatedAt?: Date | string
}

function yamlString(value: string) {
  return JSON.stringify(value)
}

function isoDate(value: Date | string) {
  return (value instanceof Date ? value : new Date(value)).toISOString()
}

/** Cabeçalho YAML (frontmatter) que Obsidian, Bear e afins leem como propriedades. */
export function frontmatter(meta: NoteMeta): string {
  const lines = ['---', `title: ${yamlString(meta.title || 'Sem título')}`]
  if (meta.folder) lines.push(`folder: ${yamlString(meta.folder)}`)
  if (meta.tags?.length) lines.push(`tags: [${meta.tags.map(yamlString).join(', ')}]`)
  if (meta.createdAt) lines.push(`created: ${isoDate(meta.createdAt)}`)
  if (meta.updatedAt) lines.push(`updated: ${isoDate(meta.updatedAt)}`)
  lines.push('---', '')
  return lines.join('\n')
}

/** Nota completa: frontmatter + Markdown. */
export function noteToMarkdown(
  doc: JSONContent | undefined,
  meta: Omit<NoteMeta, 'title'>,
  opts: MarkdownOptions = {}
): string {
  const title = titleFromDoc(doc) || 'Sem título'
  return `${frontmatter({ ...meta, title })}\n${docToMarkdown(doc, opts)}`
}

/** Nome seguro para arquivo ou pasta (mantém acentos; tira o que os sistemas não aceitam). */
export function safeFileBase(title: string): string {
  return (
    title
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, '')
      .slice(0, 80)
      .trim() || 'Sem título'
  )
}

export function fileNameFor(title: string, extension: string): string {
  return `${safeFileBase(title)}.${extension}`
}
