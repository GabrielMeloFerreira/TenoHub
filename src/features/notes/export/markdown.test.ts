import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/react'

import { docToMarkdown, escapeText, fileNameFor, inlineToMarkdown, noteToMarkdown } from './markdown'

const text = (value: string, marks?: JSONContent['marks']): JSONContent => ({ type: 'text', text: value, marks })
const p = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content })
const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content })
const titled = (...body: JSONContent[]) => doc(p(text('Minha nota')), ...body)

describe('marcas', () => {
  it('negrito, itálico, riscado, código, marca-texto e sublinhado', () => {
    expect(
      inlineToMarkdown([
        text('a', [{ type: 'bold' }]),
        text(' '),
        text('b', [{ type: 'italic' }]),
        text(' '),
        text('c', [{ type: 'strike' }]),
        text(' '),
        text('d', [{ type: 'code' }]),
        text(' '),
        text('e', [{ type: 'highlight' }]),
        text(' '),
        text('f', [{ type: 'underline' }]),
      ])
    ).toBe('**a** _b_ ~~c~~ `d` ==e== <u>f</u>')
  })

  it('marca que continua entre pedaços fica aberta (sem "****")', () => {
    expect(
      inlineToMarkdown([text('negrito ', [{ type: 'bold' }]), text('e itálico', [{ type: 'bold' }, { type: 'italic' }])])
    ).toBe('**negrito _e itálico_**')
  })

  it('espaços nas pontas ficam fora da marca', () => {
    expect(inlineToMarkdown([text('veja'), text(' isto ', [{ type: 'bold' }]), text('aqui')])).toBe('veja **isto** aqui')
  })

  it('link com texto formatado', () => {
    expect(
      inlineToMarkdown([
        text('site ', [{ type: 'link', attrs: { href: 'https://ex.com/a b' } }]),
        text('legal', [{ type: 'link', attrs: { href: 'https://ex.com/a b' } }, { type: 'bold' }]),
      ])
    ).toBe('[site **legal**](https://ex.com/a%20b)')
  })

  it('código com crase dentro usa mais crases', () => {
    expect(inlineToMarkdown([text('a`b', [{ type: 'code' }])])).toBe('``a`b``')
  })

  it('quebra de linha', () => {
    expect(inlineToMarkdown([text('um'), { type: 'hardBreak' }, text('dois')])).toBe('um\\\ndois')
  })

  it('escapa caracteres de formatação no texto', () => {
    expect(escapeText('2*3 = 6_ [x] <b> ==a==')).toBe('2\\*3 = 6\\_ \\[x\\] \\<b\\> \\=\\=a\\=\\=')
  })
})

describe('blocos', () => {
  it('título vira "# " e o corpo segue', () => {
    expect(docToMarkdown(titled(p(text('Olá'))))).toBe('# Minha nota\n\nOlá\n')
  })

  it('nota sem título', () => {
    expect(docToMarkdown(doc(p(), p(text('corpo'))))).toBe('# Sem título\n\ncorpo\n')
  })

  it('títulos internos e parágrafos vazios', () => {
    const md = docToMarkdown(
      titled({ type: 'heading', attrs: { level: 2 }, content: [text('Seção')] }, p(), p(text('texto')))
    )
    expect(md).toBe('# Minha nota\n\n## Seção\n\ntexto\n')
  })

  it('texto que pareceria lista ou título é escapado', () => {
    expect(docToMarkdown(titled(p(text('- não é lista')), p(text('# nem título')), p(text('1. nem número')))))
      .toBe('# Minha nota\n\n\\- não é lista\n\n\\# nem título\n\n1\\. nem número\n')
  })

  it('listas, aninhadas e numeradas', () => {
    const md = docToMarkdown(
      titled(
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                p(text('um')),
                { type: 'bulletList', content: [{ type: 'listItem', content: [p(text('um.a'))] }] },
              ],
            },
            { type: 'listItem', content: [p(text('dois'))] },
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 3 },
          content: [
            { type: 'listItem', content: [p(text('três'))] },
            { type: 'listItem', content: [p(text('quatro'))] },
          ],
        }
      )
    )
    expect(md).toBe('# Minha nota\n\n- um\n  - um.a\n- dois\n\n3. três\n4. quatro\n')
  })

  it('checklist', () => {
    const md = docToMarkdown(
      titled({
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: [p(text('feito'))] },
          { type: 'taskItem', attrs: { checked: false }, content: [p(text('falta'))] },
        ],
      })
    )
    expect(md).toBe('# Minha nota\n\n- [x] feito\n- [ ] falta\n')
  })

  it('citação, destaque, código, linha e imagem', () => {
    const md = docToMarkdown(
      titled(
        { type: 'blockquote', content: [p(text('dito')), p(text('por alguém'))] },
        { type: 'callout', content: [p(text('atenção'))] },
        { type: 'codeBlock', attrs: { language: 'ts' }, content: [text('const a = 1\n```')] },
        { type: 'horizontalRule' },
        { type: 'image', attrs: { src: '/api/images/abc', alt: 'foto' } }
      ),
      { imageUrl: (src) => `https://app.test${src}` }
    )
    expect(md).toBe(
      '# Minha nota\n\n> dito\n>\n> por alguém\n\n> [!NOTE]\n> atenção\n\n````ts\nconst a = 1\n```\n````\n\n---\n\n![foto](https://app.test/api/images/abc)\n'
    )
  })

  it('colunas viram blocos em sequência', () => {
    const md = docToMarkdown(
      titled({
        type: 'columns',
        content: [
          { type: 'column', content: [p(text('esquerda'))] },
          { type: 'column', content: [p(text('direita'))] },
        ],
      })
    )
    expect(md).toBe('# Minha nota\n\nesquerda\n\ndireita\n')
  })
})

describe('arquivo', () => {
  it('frontmatter com pasta, tags e datas', () => {
    const md = noteToMarkdown(titled(p(text('x'))), {
      folder: 'Trabalho',
      tags: ['ideias', 'q4'],
      createdAt: new Date('2026-01-02T03:04:05Z'),
      updatedAt: '2026-02-03T04:05:06.000Z',
    })
    expect(md).toBe(
      '---\ntitle: "Minha nota"\nfolder: "Trabalho"\ntags: ["ideias", "q4"]\ncreated: 2026-01-02T03:04:05.000Z\nupdated: 2026-02-03T04:05:06.000Z\n---\n\n# Minha nota\n\nx\n'
    )
  })

  it('nome de arquivo sem caracteres proibidos, com acentos', () => {
    expect(fileNameFor('Reunião: Q4/2026 *final*?', 'md')).toBe('Reunião Q4 2026 final.md')
    expect(fileNameFor('   ', 'md')).toBe('Sem título.md')
    expect(fileNameFor('...oculto', 'md')).toBe('oculto.md')
  })
})
