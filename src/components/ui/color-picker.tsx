'use client'

import { useState } from 'react'
import { HexColorPicker } from 'react-colorful'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const HEX = /^#[0-9a-f]{6}$/i

/** Escolha de cor do app (no lugar do <input type="color">): quadro de cor + código hex. */
export function ColorPicker({
  value,
  onChange,
  children,
  className,
  'aria-label': ariaLabel = 'Escolher cor',
}: {
  value: string
  onChange: (hex: string) => void
  /** Conteúdo do botão que abre o seletor. */
  children: React.ReactNode
  className?: string
  'aria-label'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Popover onOpenChange={(open) => !open && setDraft(null)}>
      <PopoverTrigger aria-label={ariaLabel} className={className}>
        {children}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-3">
        <HexColorPicker color={value} onChange={onChange} style={{ width: '100%', height: 160 }} />
        <div className="mt-3 flex items-center gap-2">
          <span className="size-7 shrink-0 rounded-md border border-border" style={{ background: value }} />
          <input
            value={draft ?? value}
            onChange={(e) => {
              const next = e.target.value.trim()
              setDraft(next)
              const hex = next.startsWith('#') ? next : `#${next}`
              if (HEX.test(hex)) onChange(hex.toLowerCase())
            }}
            onBlur={() => setDraft(null)}
            aria-label="Código da cor"
            maxLength={7}
            spellCheck={false}
            className={cn(
              'min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs text-foreground outline-none focus:border-ring',
              draft !== null && !HEX.test(draft.startsWith('#') ? draft : `#${draft}`) && 'border-destructive'
            )}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
