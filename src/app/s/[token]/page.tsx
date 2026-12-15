import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { docToHtml } from '@/features/notes/export/html'
import { getSharedNote } from '@/features/notes/server/queries'
import { SHARE_TOKEN_RE } from '@/features/notes/server/schema'
import '@/features/notes/editor.css'
import SpoilerReveal from './SpoilerReveal'

type Props = { params: Promise<{ token: string }> }

/** Mesma nota para os metadados e a página (uma ida ao banco por requisição). */
const loadNote = cache(async (token: string) => (SHARE_TOKEN_RE.test(token) ? getSharedNote(token) : null))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const note = await loadNote((await params).token)
  if (!note) return { title: 'Nota não encontrada · Tenohub', robots: { index: false, follow: false } }
  const title = note.title || 'Nota sem título'
  const description = note.plainText.replace(/\s+/g, ' ').trim().slice(0, 160) || undefined
  return {
    title: `${title} · Tenohub`,
    description,
    // Link privado na prática: não deve aparecer em buscadores.
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'article', siteName: 'Tenohub' },
  }
}

/**
 * /s/<token> — nota compartilhada por link, só leitura e sem conta. O HTML é gerado no
 * servidor a partir do documento (export/html.ts, com tudo escapado), sem o editor.
 */
export default async function SharedNotePage({ params }: Props) {
  const { token } = await params
  const note = await loadNote(token)
  if (!note) notFound()

  const html = docToHtml(note.content, { imageUrl: (id) => `/s/${token}/imagens/${id}` })
  const updated = note.updatedAt.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="h-svh overflow-y-auto bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 md:px-8">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
            <Image src="/icon.svg" alt="" width={20} height={20} unoptimized />
            Tenohub
          </Link>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">
            Somente leitura
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl animate-rise px-4 pt-8 pb-16 md:px-8">
        <SpoilerReveal>
          <article
            className="ProseMirror tiptap min-h-0 cursor-auto"
            // Seguro: docToHtml escapa todo texto e atributo e só aceita links http(s)/mailto.
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </SpoilerReveal>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground md:px-8">
          <span>Atualizada em {updated}</span>
          <span>
            Feita no Tenohub ·{' '}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Crie suas notas grátis
            </Link>
          </span>
        </div>
      </footer>
    </div>
  )
}
