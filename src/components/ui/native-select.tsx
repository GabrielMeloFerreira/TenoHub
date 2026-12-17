import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * <select> do navegador (lista nativa, boa no celular) com a seta desenhada pelo app:
 * a do navegador fica colada na borda direita e muda de sistema para sistema.
 * `compact`: seta menor e mais perto do texto (barras de ferramentas).
 */
export function NativeSelect({
  className,
  wrapperClassName,
  compact = false,
  children,
  ...props
}: React.ComponentProps<'select'> & { wrapperClassName?: string; compact?: boolean }) {
  return (
    <span className={cn('relative inline-flex min-w-0', wrapperClassName)}>
      <select
        {...props}
        className={cn(
          'w-full min-w-0 cursor-pointer truncate [color-scheme:light] dark:[color-scheme:dark]',
          className,
          'appearance-none',
          compact ? 'pr-6' : 'pr-9'
        )}
      >
        {children}
      </select>
      <ChevronDown
        size={compact ? 12 : 14}
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground',
          compact ? 'right-1.5' : 'right-3'
        )}
      />
    </span>
  )
}
