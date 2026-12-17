'use client'

import { useEffect, useRef } from 'react'
import { motion, useAnimate, useReducedMotion } from 'motion/react'

import { cn } from '@/lib/utils'

/**
 * Bolinha de cor (pasta, coluna). Quando a cor muda, ela dá um "pop" e solta uma onda na
 * cor nova. Na primeira renderização não anima.
 *
 * `color`: classe do fundo (ex.: "bg-blue-500"); `className`: tamanho e afins.
 */
export function ColorDot({ color, className }: { color: string; className?: string }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>()
  const previous = useRef(color)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (previous.current === color) return
    previous.current = color
    if (reduceMotion || !scope.current) return
    void animate('[data-dot]', { scale: [0.3, 1.5, 1] }, { duration: 0.5, ease: [0.34, 1.56, 0.64, 1] })
    void animate('[data-ripple]', { scale: [1, 3.4], opacity: [0.55, 0] }, { duration: 0.6, ease: 'easeOut' })
  }, [color, animate, scope, reduceMotion])

  return (
    <span ref={scope} aria-hidden="true" className={cn('relative inline-flex size-2 shrink-0', className)}>
      <span data-ripple className={cn('absolute inset-0 rounded-full opacity-0', color)} />
      <span data-dot className={cn('relative size-full rounded-full transition-colors duration-300', color)} />
    </span>
  )
}

/** Anel que marca a cor escolhida num seletor e desliza até a nova (layoutId). */
export function ColorSelectionRing({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={id}
      aria-hidden="true"
      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
      className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-foreground/70"
      style={{ borderRadius: 999 }}
    />
  )
}
