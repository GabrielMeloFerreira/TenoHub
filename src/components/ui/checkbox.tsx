'use client'

import { motion } from 'motion/react'

import { cn } from '@/lib/utils'

const POP = { type: 'spring', stiffness: 600, damping: 22 } as const

/** Traço do "check" (viewBox 24×24). */
export const CHECK_PATH = 'M5 12.5l4.5 4.5L19 7.5'

/**
 * Caixa de marcar quadrada: o fundo "enche" a partir do centro e o check é desenhado.
 * `tone` muda a cor (padrão: cor de destaque do app).
 */
export function Checkbox({
  checked,
  onCheckedChange,
  disabled,
  tone = 'primary',
  className,
  'aria-label': ariaLabel,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  tone?: 'primary' | 'emerald'
  className?: string
  'aria-label'?: string
}) {
  const fill = tone === 'emerald' ? 'bg-emerald-500' : 'bg-primary'
  const ink = tone === 'emerald' ? 'text-white' : 'text-primary-foreground'
  const hover = tone === 'emerald' ? 'hover:border-emerald-500' : 'hover:border-primary'

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      whileTap={{ scale: 0.85 }}
      className={cn(
        'relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-[1.5px] outline-none',
        'transition-[border-color] duration-150 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-transparent' : cn('border-muted-foreground/60', hover),
        className
      )}
    >
      <motion.span
        aria-hidden="true"
        className={cn('absolute -inset-[1.5px] rounded-[5px]', fill)}
        initial={false}
        animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }}
        transition={POP}
      />
      <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('relative size-3', ink)}>
        <motion.path
          d={CHECK_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ duration: checked ? 0.25 : 0.12, delay: checked ? 0.06 : 0, ease: 'easeOut' }}
        />
      </svg>
    </motion.button>
  )
}
