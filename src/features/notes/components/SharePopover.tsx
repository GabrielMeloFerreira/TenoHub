'use client'

import { useState } from 'react'
import { Check, Copy, ExternalLink, Globe, Link2Off, Share2 } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useOnlineStatus } from '@/lib/use-online-status'
import { cn } from '@/lib/utils'
import { newShareToken, sharePath, shareUrl } from '../share'

interface SharePopoverProps {
  shareToken: string | null
  onChange: (shareToken: string | null) => void
}

/**
 * Botão "Compartilhar" do topo da nota: cria um link público só de leitura, copia,
 * abre e desliga. Quem tem o link vê a nota (sem editar); parar de compartilhar
 * invalida o link na hora.
 */
export default function SharePopover({ shareToken, onChange }: SharePopoverProps) {
  const [copied, setCopied] = useState(false)
  const online = useOnlineStatus()
  const shared = shareToken !== null

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(shareUrl(token))
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Sem permissão para a área de transferência: o campo fica selecionado para copiar à mão.
      ;(document.getElementById('share-url') as HTMLInputElement | null)?.select()
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        title={shared ? 'Compartilhada por link' : 'Compartilhar'}
        aria-label={shared ? 'Compartilhada por link' : 'Compartilhar'}
        className={cn(
          'ml-1 inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors sm:px-2.5',
          shared
            ? 'border-primary/50 bg-primary/10 text-primary hover:bg-primary/15'
            : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
        )}
      >
        {shared ? <Globe size={13} /> : <Share2 size={13} />}
        <span className="hidden sm:inline">{shared ? 'Compartilhada' : 'Compartilhar'}</span>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-4">
        {shared ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Globe size={14} className="text-primary" />
                Qualquer pessoa com o link pode ler
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Só leitura: ninguém edita pelo link. As mudanças que você fizer aparecem para quem abrir.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                id="share-url"
                readOnly
                value={shareUrl(shareToken)}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Link da nota"
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none focus-visible:border-ring"
              />
              <button
                type="button"
                onClick={() => void copy(shareToken)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-95"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            {!online && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Você está offline: o link passa a funcionar quando a nota sincronizar.
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <a
                href={sharePath(shareToken)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground hover:text-foreground"
              >
                <ExternalLink size={12} />
                Abrir o link
              </a>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                <Link2Off size={12} />
                Parar de compartilhar
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Compartilhar por link</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Gera um link para qualquer pessoa ler esta nota, sem precisar de conta e sem poder
                editar. Você pode desligar quando quiser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const token = newShareToken()
                onChange(token)
                void copy(token)
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-[0.98]"
            >
              <Share2 size={14} />
              Criar link e copiar
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
