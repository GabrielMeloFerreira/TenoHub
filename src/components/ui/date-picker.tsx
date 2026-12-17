'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { MONTHS_LONG, WEEKDAYS_SHORT, addDays, atNoon, isSameDay, monthGrid, toDateInputValue } from '@/features/tasks/dates'
import { cn } from '@/lib/utils'

/*
 * Seletores de data e de hora do próprio app (no lugar dos <input type="date|time"> do
 * navegador, que mudam de cara em cada sistema e não seguem o tema).
 */

const TRIGGER_VARIANTS = {
  /** Campo de formulário, largura toda. */
  field:
    'h-9 w-full gap-2 rounded-lg border border-border bg-background px-3 text-sm hover:bg-muted/40 data-popup-open:border-ring',
  /** Etiqueta pequena (barra de opções). */
  chip: 'h-7 gap-1.5 rounded-md border px-2 text-xs',
}

const WEEKDAY_SHORT = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
const MONTH_SHORT = new Intl.DateTimeFormat('pt-BR', { month: 'short' })

/** "Hoje", "Amanhã", "qui, 18 dez" (com o ano se não for o atual). */
export function formatDateLabel(date: Date, now = new Date()): string {
  if (isSameDay(date, now)) return 'Hoje'
  if (isSameDay(date, addDays(now, 1))) return 'Amanhã'
  if (isSameDay(date, addDays(now, -1))) return 'Ontem'
  const weekday = WEEKDAY_SHORT.format(date).replace('.', '')
  const month = MONTH_SHORT.format(date).replace('.', '')
  const year = date.getFullYear() !== now.getFullYear() ? ` ${date.getFullYear()}` : ''
  return `${weekday}, ${date.getDate()} ${month}${year}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Sem data',
  clearable = true,
  variant = 'field',
  align = 'start',
  className,
  'aria-label': ariaLabel = 'Data',
}: {
  value: Date | null
  /** Recebe a data ao meio-dia (como o resto do app) ou null. */
  onChange: (date: Date | null) => void
  placeholder?: string
  clearable?: boolean
  variant?: keyof typeof TRIGGER_VARIANTS
  align?: 'start' | 'center' | 'end'
  className?: string
  'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={value ? `${ariaLabel}: ${formatDateLabel(value)}` : ariaLabel}
        className={cn(
          'inline-flex min-w-0 cursor-pointer items-center text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60',
          TRIGGER_VARIANTS[variant],
          variant === 'chip' &&
            (value ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground'),
          className
        )}
      >
        <CalendarDays size={variant === 'chip' ? 13 : 15} className={cn('shrink-0', value ? 'text-primary' : 'text-muted-foreground')} />
        <span className={cn('min-w-0 flex-1 truncate', !value && variant === 'field' && 'text-muted-foreground')}>
          {value ? formatDateLabel(value) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-3">
        <CalendarGrid
          value={value}
          onPick={(date) => {
            onChange(date)
            setOpen(false)
          }}
        />
        <div className="mt-2 flex items-center gap-1 border-t border-border pt-2">
          {[
            { label: 'Hoje', date: atNoon(new Date()) },
            { label: 'Amanhã', date: addDays(new Date(), 1) },
            { label: 'Daqui a 1 semana', date: addDays(new Date(), 7) },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                onChange(preset.date)
                setOpen(false)
              }}
              className="rounded-md px-2 py-1 text-xs text-foreground transition-colors hover:bg-muted"
            >
              {preset.label}
            </button>
          ))}
          {clearable && value && (
            <button
              type="button"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
              className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
            >
              <X size={12} />
              Limpar
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Mês com os dias; setas do teclado andam pelos dias (e trocam de mês). */
export function CalendarGrid({ value, onPick }: { value: Date | null; onPick: (date: Date) => void }) {
  const [today] = useState(() => atNoon(new Date()))
  const [focused, setFocused] = useState<Date>(() => value ?? today)
  const [cursor, setCursor] = useState(() => ({ year: focused.getFullYear(), month: focused.getMonth() }))
  const gridRef = useRef<HTMLDivElement | null>(null)
  const moved = useRef(false)
  const days = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])

  // Depois de andar pelo teclado, o foco vai para o dia novo (que pode ser de outro mês).
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${toDateInputValue(focused)}"]`)?.focus()
  }, [focused, cursor])

  function shiftMonth(delta: number) {
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  function moveFocus(days: number) {
    const next = addDays(focused, days)
    moved.current = true
    setFocused(next)
    if (next.getMonth() !== cursor.month || next.getFullYear() !== cursor.year) {
      setCursor({ year: next.getFullYear(), month: next.getMonth() })
    }
  }

  return (
    <div className="w-64 select-none">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Mês anterior"
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="text-sm font-medium text-foreground">
          <span className="capitalize">{MONTHS_LONG[cursor.month]}</span> {cursor.year}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Próximo mês"
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronRight size={15} />
        </button>
      </div>
      <div
        ref={gridRef}
        role="grid"
        className="grid grid-cols-7 gap-0.5"
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
          if (step) {
            e.preventDefault()
            moveFocus(step)
          }
        }}
      >
        {WEEKDAYS_SHORT.map((w) => (
          <span key={w} className="pb-1 text-center text-[11px] text-muted-foreground capitalize">
            {w.slice(0, 3)}
          </span>
        ))}
        {days.map((day) => {
          const inMonth = day.getMonth() === cursor.month
          const selected = value !== null && isSameDay(day, value)
          const isToday = isSameDay(day, today)
          const isFocused = isSameDay(day, focused)
          return (
            <button
              key={toDateInputValue(day)}
              type="button"
              data-date={toDateInputValue(day)}
              tabIndex={isFocused ? 0 : -1}
              aria-pressed={selected}
              aria-label={`${day.getDate()} de ${MONTHS_LONG[day.getMonth()]}`}
              onClick={() => onPick(atNoon(day))}
              onFocus={() => setFocused(day)}
              className={cn(
                'flex size-8 items-center justify-center rounded-md text-xs tabular-nums outline-none transition-colors',
                'focus-visible:ring-2 focus-visible:ring-ring/60',
                selected
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : cn('hover:bg-muted', inMonth ? 'text-foreground' : 'text-muted-foreground/50'),
                isToday && !selected && 'font-semibold text-primary ring-1 ring-primary/40'
              )}
            >
              {day.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** "HH:MM" de uma data, no fuso local. */
export function timeOf(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Junta o dia de `date` com a hora "HH:MM". */
export function withTime(date: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h || 0, m || 0)
}

/** Entende "14:30", "1430", "14h", "9" → "HH:MM"; null se não der. */
export function parseTime(text: string): string | null {
  const clean = text.trim().toLowerCase().replace('h', ':')
  const match = /^(\d{1,2})(?::?(\d{2}))?:?$/.exec(clean)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2] ?? 0)
  if (h > 23 || m > 59) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const SLOTS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)

export function TimePicker({
  value,
  onChange,
  variant = 'field',
  className,
  'aria-label': ariaLabel = 'Hora',
}: {
  value: string
  onChange: (time: string) => void
  variant?: keyof typeof TRIGGER_VARIANTS
  className?: string
  'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const listRef = useRef<HTMLDivElement | null>(null)

  // Ao abrir, a lista já mostra a hora escolhida (ou a mais próxima).
  useEffect(() => {
    if (!open) return
    const id = requestAnimationFrame(() => {
      const nearest = SLOTS.reduce((best, slot) => (slot <= value ? slot : best), SLOTS[0])
      listRef.current?.querySelector(`[data-time="${nearest}"]`)?.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(id)
  }, [open, value])

  function commitTyped() {
    const parsed = parseTime(typed)
    if (parsed) {
      onChange(parsed)
      setOpen(false)
    }
    setTyped('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`${ariaLabel}: ${value}`}
        className={cn(
          'inline-flex min-w-0 cursor-pointer items-center text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60',
          TRIGGER_VARIANTS[variant],
          variant === 'chip' && 'border-border text-foreground',
          className
        )}
      >
        <Clock size={variant === 'chip' ? 13 : 15} className="shrink-0 text-muted-foreground" />
        <span className="tabular-nums">{value}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-36 p-1.5">
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitTyped()
            }
          }}
          onBlur={() => typed && commitTyped()}
          placeholder="Digite: 14:30"
          aria-label="Digitar a hora"
          className="mb-1 w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-ring"
        />
        <div ref={listRef} role="listbox" aria-label={ariaLabel} className="max-h-56 overflow-y-auto">
          {SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              role="option"
              aria-selected={slot === value}
              data-time={slot}
              onClick={() => {
                onChange(slot)
                setOpen(false)
              }}
              className={cn(
                'block w-full rounded-md px-2 py-1 text-left text-xs tabular-nums transition-colors',
                slot === value ? 'bg-primary font-medium text-primary-foreground' : 'text-foreground hover:bg-muted'
              )}
            >
              {slot}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
