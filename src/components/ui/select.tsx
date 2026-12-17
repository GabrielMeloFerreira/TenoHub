'use client'

import { Select as SelectPrimitive } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

/*
 * Lista de opções do próprio app (no lugar do <select> do navegador): mesmo visual em
 * todo sistema, teclado (setas, Enter, digitar para achar) e leitor de tela.
 */

export type SelectOption<V extends string = string> = {
  value: V
  label: React.ReactNode
  /** Ícone ou bolinha antes do texto (aparece também no botão). */
  icon?: React.ReactNode
  disabled?: boolean
}

const SIZES = {
  sm: 'h-7 gap-1.5 pl-2 pr-1.5 text-xs',
  md: 'h-9 gap-2 pl-3 pr-2 text-sm',
}

const VARIANTS = {
  /** Campo com borda (formulários). */
  outline: 'rounded-lg border border-border bg-background hover:bg-muted/40 data-popup-open:border-ring',
  /** Sem borda (barras de ferramentas, texto do caminho da nota). */
  ghost: 'rounded-md bg-transparent hover:bg-muted data-popup-open:bg-muted',
}

export function Select<V extends string>({
  value,
  onValueChange,
  options,
  placeholder = 'Escolher…',
  size = 'md',
  variant = 'outline',
  disabled,
  className,
  popupClassName,
  'aria-label': ariaLabel,
}: {
  value: V | null
  onValueChange: (value: V) => void
  options: SelectOption<V>[]
  placeholder?: string
  size?: keyof typeof SIZES
  variant?: keyof typeof VARIANTS
  disabled?: boolean
  className?: string
  popupClassName?: string
  'aria-label'?: string
}) {
  const selected = options.find((o) => o.value === value)

  return (
    <SelectPrimitive.Root
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next as V)
      }}
      items={options.map((o) => ({ value: o.value, label: o.label }))}
      disabled={disabled}
      modal={false}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          'inline-flex min-w-0 cursor-pointer items-center justify-between text-left text-foreground outline-none transition-colors select-none',
          'focus-visible:ring-2 focus-visible:ring-ring/60 data-disabled:cursor-not-allowed data-disabled:opacity-50',
          SIZES[size],
          VARIANTS[variant],
          className
        )}
      >
        <SelectPrimitive.Value className="flex min-w-0 items-center gap-1.5">
          {() =>
            selected ? (
              <>
                {selected.icon}
                <span className="truncate">{selected.label}</span>
              </>
            ) : (
              <span className="truncate text-muted-foreground">{placeholder}</span>
            )
          }
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="flex shrink-0 text-muted-foreground transition-transform duration-200 data-popup-open:rotate-180">
          <ChevronDown size={size === 'sm' ? 12 : 14} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner sideOffset={4} alignItemWithTrigger={false} className="z-[100] outline-none select-none">
          <SelectPrimitive.Popup
            className={cn(
              'min-w-(--anchor-width) origin-(--transform-origin) rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none',
              'transition-[scale,opacity] duration-100 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
              popupClassName
            )}
          >
            <SelectPrimitive.List className="max-h-[min(20rem,var(--available-height))] scroll-py-1 overflow-y-auto">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    'flex cursor-default items-center gap-2 rounded-md py-1.5 pr-2 pl-2 outline-none select-none',
                    'data-highlighted:bg-muted data-disabled:opacity-50 data-selected:font-medium'
                  )}
                >
                  {option.icon}
                  <SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="flex shrink-0 text-primary">
                    <Check size={14} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
