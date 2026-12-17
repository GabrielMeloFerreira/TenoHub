'use client'

import { Slider as SliderPrimitive } from '@base-ui/react/slider'

import { cn } from '@/lib/utils'

/** Controle deslizante do app (no lugar do <input type="range">). */
export function Slider({
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  className,
  'aria-label': ariaLabel,
}: {
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  className?: string
  'aria-label'?: string
}) {
  return (
    <SliderPrimitive.Root
      value={value}
      onValueChange={(next) => onValueChange(Array.isArray(next) ? next[0] : next)}
      min={min}
      max={max}
      step={step}
      className={cn('w-full', className)}
    >
      <SliderPrimitive.Control className="flex h-5 w-full cursor-pointer touch-none items-center select-none">
        <SliderPrimitive.Track className="relative h-1.5 w-full rounded-full bg-muted">
          <SliderPrimitive.Indicator className="rounded-full bg-primary" />
          <SliderPrimitive.Thumb
            aria-label={ariaLabel}
            className={cn(
              'size-4 rounded-full border-2 border-primary bg-background shadow-sm outline-none transition-[scale,box-shadow] duration-150',
              'hover:scale-110 focus-visible:ring-4 focus-visible:ring-primary/25 data-dragging:scale-125'
            )}
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}
