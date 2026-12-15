import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/react'

import { docToHtml, safeHref } from './html'

const text = (value: string, marks?: JSONContent['marks']): JSONContent => ({ type: 'text', text: value, marks })
const p = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content })
const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content })
const IMG = '0190a000-0000-7000-8000-000000000001'

describe('docToHtml', () => {
  it('escapa texto (sem HTML injetado)', () => {
    const html = docToHtml(doc(p(text('<script>alert(1)</script> & "x"'))))
    expect(html).toBe('<p>&#60;script&#62;alert(1)&#60;/script&#62; &#38; &#34;x&#34;</p>')
  })

  it('links: só http(s)/mailto; javascript: vira texto puro', () => {
    const html = docToHtml(
      doc(
        p(text('bom', [{ type: 'link', attrs: { href: 'https://ex.com/?a="b"' } }])),
        p(text('mau', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]))
      )
    )
    expect(html).toContain('<a href="https://ex.com/?a=&#34;b&#34;" target="_blank" rel="noopener noreferrer nofollow">bom</a>')
    expect(html).toContain('<p>mau</p>')
    expect(html).not.toContain('javascript:')
  })

  it('safeHref completa domínio sem protocolo e recusa o resto', () => {
    expect(safeHref('exemplo.com/x')).toBe('https://exemplo.com/x')
    expect(safeHref('mailto:a@b.com')).toBe('mailto:a@b.com')
    expect(safeHref('data:text/html,oi')).toBeNull()
    expect(safeHref(' JavaScript:alert(1)')).toBeNull()
  })

  it('marcas aninhadas, com o link por fora', () => {
    const html = docToHtml(doc(p(text('x', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://a.b' } }, { type: 'highlight' }]))))
    expect(html).toBe('<p><a href="https://a.b" target="_blank" rel="noopener noreferrer nofollow"><mark><strong>x</strong></mark></a></p>')
  })

  it('checklist, destaque, código e colunas com a marcação do editor', () => {
    const html = docToHtml(
      doc(
        { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [p(text('feito'))] }] },
        { type: 'callout', content: [p(text('nota'))] },
        { type: 'codeBlock', content: [text('<b>')] },
        { type: 'columns', content: [{ type: 'column', content: [p(text('a'))] }, { type: 'column', content: [p(text('b'))] }] }
      )
    )
    expect(html).toBe(
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox" disabled checked><span></span></label><div><p>feito</p></div></li></ul>' +
        '<div data-callout="true"><p>nota</p></div>' +
        '<pre><code>&#60;b&#62;</code></pre>' +
        '<div data-columns="" class="note-columns"><div data-column="" class="note-column"><p>a</p></div><div data-column="" class="note-column"><p>b</p></div></div>'
    )
  })

  it('imagens: só as nossas, com o endereço público, largura e spoiler', () => {
    const html = docToHtml(
      doc(
        { type: 'image', attrs: { src: `/api/images/${IMG}`, width: 50, align: 'left', spoiler: true, alt: '"oi"' } },
        { type: 'image', attrs: { src: 'https://rastreador.com/pixel.png' } }
      ),
      { imageUrl: (id) => `/s/tok/imagens/${id}` }
    )
    expect(html).toBe(
      `<figure class="note-image" data-align="left" data-spoiler=""><div class="note-image-frame" style="width:50%">` +
        `<img src="/s/tok/imagens/${IMG}" alt="&#34;oi&#34;" loading="lazy" decoding="async">` +
        '<button type="button" class="note-image-spoiler">Mostrar imagem</button></div></figure>'
    )
  })

  it('alinhamento só com valores conhecidos', () => {
    const html = docToHtml(doc({ type: 'paragraph', attrs: { textAlign: 'center;color:red' }, content: [text('x')] }))
    expect(html).toBe('<p>x</p>')
  })
})
