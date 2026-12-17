import { Extension } from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

/*
 * Alça para segurar e arrastar blocos da nota (estilo Notion). Ao passar o mouse numa
 * linha, aparece um "⋮⋮" à esquerda; arrastar move o bloco inteiro (parágrafo, título,
 * item de lista ou checklist, citação, imagem, colunas…) com o arrastar nativo do
 * ProseMirror (a linha azul do dropcursor mostra onde ele vai cair).
 *
 * Feito aqui (e não com a extensão oficial) porque a oficial exige os pacotes de edição
 * colaborativa (Yjs), que o app não usa.
 */

type Hovered = { dom: HTMLElement; pos: number }

const GRIP_SVG =
  '<svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.3"/><circle cx="8.5" cy="3" r="1.3"/><circle cx="3.5" cy="8" r="1.3"/><circle cx="8.5" cy="8" r="1.3"/><circle cx="3.5" cy="13" r="1.3"/><circle cx="8.5" cy="13" r="1.3"/></g></svg>'

const LIST_ITEMS = new Set(['listItem', 'taskItem'])

/** Bloco sob o ponto (y) da tela: item de lista mais próximo ou bloco de primeiro nível. */
function blockAt(view: EditorView, y: number): Hovered | null {
  const rect = view.dom.getBoundingClientRect()
  if (y < rect.top || y > rect.bottom) return null
  // Um pouco para dentro do texto: funciona com o mouse na margem esquerda também.
  const probe = document.elementFromPoint(rect.left + 24, y) as HTMLElement | null
  if (!probe || !view.dom.contains(probe) || probe === view.dom) return null

  const item = probe.closest('li')
  if (item && view.dom.contains(item)) {
    const pos = view.posAtDOM(item, 0)
    const $pos = view.state.doc.resolve(pos)
    for (let depth = $pos.depth; depth > 0; depth--) {
      if (LIST_ITEMS.has($pos.node(depth).type.name)) return { dom: item, pos: $pos.before(depth) }
    }
  }

  let top: HTMLElement = probe
  while (top.parentElement && top.parentElement !== view.dom) top = top.parentElement
  if (top.parentElement !== view.dom) return null
  const pos = view.posAtDOM(top, 0)
  const $pos = view.state.doc.resolve(pos)
  const nodePos = $pos.depth >= 1 ? $pos.before(1) : pos
  return view.state.doc.nodeAt(nodePos) ? { dom: top, pos: nodePos } : null
}

class DragHandleView {
  private handle: HTMLDivElement
  private hovered: Hovered | null = null
  private container: HTMLElement

  constructor(private view: EditorView) {
    this.container = view.dom.parentElement ?? view.dom
    this.container.style.position = 'relative'

    this.handle = document.createElement('div')
    this.handle.className = 'block-drag-handle'
    this.handle.draggable = true
    this.handle.title = 'Arrastar para mover'
    this.handle.setAttribute('aria-hidden', 'true')
    this.handle.contentEditable = 'false'
    this.handle.innerHTML = GRIP_SVG
    this.container.appendChild(this.handle)

    this.container.addEventListener('mousemove', this.onMove)
    this.container.addEventListener('mouseleave', this.onLeave)
    this.handle.addEventListener('dragstart', this.onDragStart)
    this.handle.addEventListener('dragend', this.onDragEnd)
    // Clicar na alça seleciona o bloco (dá para apagar, copiar…).
    this.handle.addEventListener('mousedown', this.onMouseDown)
  }

  private onMove = (event: MouseEvent) => {
    if (this.view.dragging || !this.view.editable) return
    const hovered = blockAt(this.view, event.clientY)
    if (!hovered) return
    this.hovered = hovered
    const box = hovered.dom.getBoundingClientRect()
    const parent = this.container.getBoundingClientRect()
    // Na altura da primeira linha do bloco.
    const lineHeight = parseFloat(getComputedStyle(hovered.dom).lineHeight) || 24
    const top = box.top - parent.top + Math.max(0, (Math.min(lineHeight, box.height) - 22) / 2)
    const left = (hovered.dom.tagName === 'LI' ? box.left - 18 : box.left) - parent.left - 26
    this.handle.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    this.handle.classList.add('is-visible')
  }

  private onLeave = (event: MouseEvent) => {
    if (event.relatedTarget === this.handle) return
    this.handle.classList.remove('is-visible')
  }

  private select(): NodeSelection | null {
    if (!this.hovered) return null
    const selection = NodeSelection.create(this.view.state.doc, this.hovered.pos)
    this.view.dispatch(this.view.state.tr.setSelection(selection))
    return selection
  }

  private onMouseDown = () => {
    this.select()
  }

  private onDragStart = (event: DragEvent) => {
    const selection = this.select()
    if (!selection || !event.dataTransfer || !this.hovered) return
    const slice = selection.content()
    const { dom, text } = this.view.serializeForClipboard(slice)
    event.dataTransfer.clearData()
    event.dataTransfer.setData('text/html', dom.innerHTML)
    event.dataTransfer.setData('text/plain', text)
    event.dataTransfer.effectAllowed = 'copyMove'
    event.dataTransfer.setDragImage(this.hovered.dom, 0, 0)
    // `node`: ao soltar, o ProseMirror apaga o bloco original (mover, não copiar).
    this.view.dragging = { slice, move: true, node: selection } as EditorView['dragging']
    this.view.dom.classList.add('is-dragging-block')
  }

  private onDragEnd = () => {
    this.view.dom.classList.remove('is-dragging-block')
    this.handle.classList.remove('is-visible')
  }

  destroy() {
    this.container.removeEventListener('mousemove', this.onMove)
    this.container.removeEventListener('mouseleave', this.onLeave)
    this.handle.remove()
  }
}

export const BlockDragHandle = Extension.create({
  name: 'blockDragHandle',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockDragHandle'),
        view: (view) => new DragHandleView(view),
      }),
    ]
  },
})
