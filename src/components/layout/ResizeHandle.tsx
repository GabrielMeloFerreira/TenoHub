'use client'

import { useRef, useState } from 'react'

import { cn } from '@/lib/utils'

interface ResizeHandleProps {
  /** Nome do painel, para leitores de tela ("Largura da barra lateral"). */
  label: string
  width: number
  min: number
  max: number
  /** Largura ao clicar duas vezes. */
  initial: number
  /** `persist: false` durante o arraste; true ao soltar. */
  onResize: (width: number, persist: boolean) => void
  /** Arrastar abaixo do mínimo fecha o painel de vez (sem isto, para no mínimo). */
  onCollapse?: () => void
  className?: string
}

/** Quanto abaixo do mínimo é preciso arrastar para fechar (evita fechar sem querer). */
const COLLAPSE_SLACK = 60

/**
 * Alça vertical para arrastar a largura de um painel (fica na borda direita dele).
 * Mouse, toque e teclado (setas ±16 px, Home/End). Duplo clique volta ao padrão.
 * Arrastar bem para a esquerda fecha o painel, quando ele pode ser fechado.
 */
export default function ResizeHandle({
  label,
  width,
  min,
  max,
  initial,
  onResize,
  onCollapse,
  className,
}: ResizeHandleProps) {
  const start = useRef<{ x: number; width: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [willCollapse, setWillCollapse] = useState(false)

  const clamp = (value: number) => Math.min(max, Math.max(min, Math.round(value)))

  function end(clientX: number | null) {
    const s = start.current
    start.current = null
    setDragging(false)
    setWillCollapse(false)
    document.body.removeAttribute('data-resizing')
    if (!s || clientX === null) return
    const next = s.width + (clientX - s.x)
    if (onCollapse && next < min - COLLAPSE_SLACK) {
      onResize(s.width, true)
      onCollapse()
    } else {
      onResize(clamp(next), true)
    }
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Arraste para ajustar · duplo clique volta ao padrão"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, width }
        setDragging(true)
        // Sem seleção de texto nem cursor piscando enquanto arrasta (globals.css).
        document.body.setAttribute('data-resizing', '')
      }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        const next = s.width + (e.clientX - s.x)
        setWillCollapse(Boolean(onCollapse) && next < min - COLLAPSE_SLACK)
        onResize(clamp(next), false)
      }}
      onPointerUp={(e) => end(e.clientX)}
      onPointerCancel={() => end(null)}
      onDoubleClick={() => onResize(initial, true)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 48 : 16
        if (e.key === 'ArrowLeft') onResize(clamp(width - step), true)
        else if (e.key === 'ArrowRight') onResize(clamp(width + step), true)
        else if (e.key === 'Home') onResize(min, true)
        else if (e.key === 'End') onResize(max, true)
        else return
        e.preventDefault()
      }}
      className={cn(
        'group/resize relative z-20 hidden w-0 shrink-0 cursor-col-resize outline-none md:block',
        className
      )}
    >
      {/* Área de pegar (larga) e linha visível (fina). */}
      <span className="absolute inset-y-0 -left-1.5 w-3" />
      <span
        className={cn(
          'pointer-events-none absolute inset-y-0 -left-px w-0.5 transition-[background-color,opacity] duration-150',
          dragging
            ? willCollapse
              ? 'bg-destructive/70'
              : 'bg-primary'
            : 'bg-transparent group-hover/resize:bg-primary/50 group-focus-visible/resize:bg-primary'
        )}
      />
      {dragging && willCollapse && (
        <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 animate-appear rounded-md bg-popover px-2 py-1 text-[11px] whitespace-nowrap text-popover-foreground shadow-md">
          Solte para fechar
        </span>
      )}
    </div>
  )
}
