import type { Metadata, Viewport } from 'next'
import { Fraunces, Geist, Geist_Mono } from 'next/font/google'

import { appearanceScript } from '@/features/appearance/apply'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

const fraunces = Fraunces({
  variable: '--font-fraunces',
  subsets: ['latin'],
  style: ['normal', 'italic'],
})

export const metadata: Metadata = {
  title: 'Tenohub',
  description: 'Suas notas e tarefas, organizadas e sincronizadas — mesmo offline.',
  applicationName: 'Tenohub',
  // iPhone/iPad: abre em tela cheia quando adicionado à Tela de Início.
  appleWebApp: { capable: true, title: 'Tenohub', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Fundo dos temas Escuro e Papel. Depois de carregar, a cor segue o tema escolhido
  // no app (features/appearance/apply.ts).
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#1a1612' },
    { media: '(prefers-color-scheme: light)', color: '#f8f5ee' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // suppressHydrationWarning: o script de aparência muda classe e atributos do <html>
    // antes do React.
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} antialiased overflow-hidden`}
      >
        {children}
      </body>
    </html>
  )
}
