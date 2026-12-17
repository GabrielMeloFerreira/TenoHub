'use client'

import { motion } from 'motion/react'

import { cn } from '@/lib/utils'

const KNOB_SPRING = { type: 'spring', stiffness: 700, damping: 32, mass: 0.6 } as const

/**
 * Interruptor liga/desliga. A bolinha desliza com mola (layout do Motion) e "estica"
 * enquanto o dedo/mouse está apertado. Pode ficar dentro de um <label>: clicar no texto
 * também alterna (o botão é o controle do rótulo).
 */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  'aria-label': ariaLabel,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
}) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      whileTap="pressed"
      className={cn(
        'relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full p-[3px] outline-none',
        'transition-[background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'justify-end bg-primary' : 'justify-start bg-muted-foreground/30 hover:bg-muted-foreground/40',
        className
      )}
    >
      <motion.span
        layout
        transition={KNOB_SPRING}
        variants={{ pressed: { width: 20 } }}
        className="block h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)]"
      />
    </motion.button>
  )
}
