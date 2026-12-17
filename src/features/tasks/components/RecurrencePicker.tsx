'use client'

import { useState } from 'react'
import { Check, Minus, Plus, Repeat } from 'lucide-react'

import { DatePicker } from '@/components/ui/date-picker'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { toDateInputValue, fromDateInputValue } from '../dates'
import {
  describeRecurrence,
  presetOf,
  presetRecurrence,
  RECURRENCE_PRESETS,
  type Recurrence,
  type RecurrenceFreq,
  type RecurrencePreset,
} from '../recurrence'

const WEEKDAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const UNIT: Record<RecurrenceFreq, [string, string]> = {
  daily: ['dia', 'dias'],
  weekly: ['semana', 'semanas'],
  monthly: ['mês', 'meses'],
  yearly: ['ano', 'anos'],
}

/** Número com − e + (sem o campo numérico do navegador). */
function Stepper({ value, onChange, min = 1, max = 99, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <span className="inline-flex h-8 items-center rounded-lg border border-border" role="group" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Menos"
        className="flex h-full w-7 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
      >
        <Minus size={13} />
      </button>
      <span className="w-7 text-center text-sm text-foreground tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Mais"
        className="flex h-full w-7 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
      >
        <Plus size={13} />
      </button>
    </span>
  )
}

/**
 * Repetir: atalhos (todo dia, dias úteis, toda semana, todo mês, todo ano) e
 * "Personalizar" (a cada N, dias da semana, termina numa data ou depois de N vezes).
 * `start`: data de referência (prazo da tarefa ou início do evento).
 */
export default function RecurrencePicker({
  value,
  onChange,
  start,
  className,
}: {
  value: Recurrence | null
  onChange: (rule: Recurrence | null) => void
  start: Date
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const selected = presetOf(value, start)
  const presetLabels: Record<RecurrencePreset, string> = {
    daily: 'Todo dia',
    workdays: 'Dias úteis (seg a sex)',
    weekly: `Toda semana (${WEEKDAY_NAMES[start.getDay()]})`,
    monthly: `Todo mês (dia ${start.getDate()})`,
    yearly: `Todo ano (${start.getDate()}/${start.getMonth() + 1})`,
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // Regra que não é atalho: abre direto no "Personalizar".
        if (next) setCustom(value !== null && selected === null)
      }}
    >
      <PopoverTrigger
        className={cn(
          'inline-flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 text-left text-sm outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60 data-popup-open:border-ring',
          className
        )}
      >
        <Repeat size={15} className={cn('shrink-0', value ? 'text-primary' : 'text-muted-foreground')} />
        <span className={cn('min-w-0 flex-1 truncate', value ? 'text-foreground' : 'text-muted-foreground')}>
          {value ? describeRecurrence(value, start) : 'Não repete'}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1.5">
        {!custom ? (
          <div role="listbox" aria-label="Repetir" className="flex flex-col">
            <Option selected={value === null} onClick={() => (onChange(null), setOpen(false))}>
              Não repete
            </Option>
            {RECURRENCE_PRESETS.map((preset) => (
              <Option
                key={preset}
                selected={selected === preset}
                onClick={() => {
                  onChange(presetRecurrence(preset, start))
                  setOpen(false)
                }}
              >
                {presetLabels[preset]}
              </Option>
            ))}
            <div className="my-1 h-px bg-border" />
            <Option selected={value !== null && selected === null} onClick={() => setCustom(true)}>
              Personalizar…
            </Option>
          </div>
        ) : (
          <CustomRule
            initial={value ?? presetRecurrence('weekly', start)}
            start={start}
            onCancel={() => setCustom(false)}
            onApply={(rule) => {
              onChange(rule)
              setOpen(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted',
        selected ? 'font-medium text-foreground' : 'text-foreground/90'
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {selected && <Check size={14} className="shrink-0 text-primary" />}
    </button>
  )
}

type Ends = 'never' | 'until' | 'count'

function CustomRule({
  initial,
  start,
  onApply,
  onCancel,
}: {
  initial: Recurrence
  start: Date
  onApply: (rule: Recurrence) => void
  onCancel: () => void
}) {
  const [freq, setFreq] = useState<RecurrenceFreq>(initial.freq)
  const [interval, setInterval] = useState(initial.interval)
  const [weekdays, setWeekdays] = useState<number[]>(initial.weekdays?.length ? initial.weekdays : [start.getDay()])
  const [ends, setEnds] = useState<Ends>(initial.until ? 'until' : initial.count ? 'count' : 'never')
  const [until, setUntil] = useState<Date>(() => (initial.until ? fromDateInputValue(initial.until)! : new Date(start.getFullYear(), start.getMonth() + 3, start.getDate(), 12)))
  const [count, setCount] = useState(initial.count ?? 10)

  function apply() {
    const rule: Recurrence = { freq, interval }
    if (freq === 'weekly') rule.weekdays = weekdays.length ? [...weekdays].sort((a, b) => a - b) : [start.getDay()]
    if (freq === 'monthly' || freq === 'yearly') rule.day = initial.freq === freq && initial.day ? initial.day : start.getDate()
    if (ends === 'until') rule.until = toDateInputValue(until)
    if (ends === 'count') rule.count = count
    if (initial.exdates?.length) rule.exdates = initial.exdates
    onApply(rule)
  }

  return (
    <div className="flex flex-col gap-3 p-1.5">
      <p className="text-xs font-semibold text-foreground">Repetição personalizada</p>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        A cada
        <Stepper label="Intervalo" value={interval} onChange={setInterval} max={365} />
        <Select
          aria-label="Unidade"
          size="sm"
          value={freq}
          onValueChange={setFreq}
          options={(Object.keys(UNIT) as RecurrenceFreq[]).map((f) => ({ value: f, label: UNIT[f][interval === 1 ? 0 : 1] }))}
          className="h-8 min-w-24"
        />
      </div>

      {freq === 'weekly' && (
        <div className="flex justify-between gap-1" role="group" aria-label="Dias da semana">
          {WEEKDAY_LETTERS.map((letter, day) => {
            const on = weekdays.includes(day)
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={WEEKDAY_NAMES[day]}
                title={WEEKDAY_NAMES[day]}
                onClick={() => setWeekdays((list) => (on ? list.filter((d) => d !== day) : [...list, day]))}
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-xs font-medium transition-colors',
                  on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
                )}
              >
                {letter}
              </button>
            )
          })}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">Termina</span>
        <div role="radiogroup" aria-label="Termina" className="flex rounded-lg bg-muted p-0.5 text-xs">
          {(
            [
              ['never', 'Nunca'],
              ['until', 'Em uma data'],
              ['count', 'Depois de'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={ends === value}
              onClick={() => setEnds(value)}
              className={cn(
                'flex-1 rounded-md px-2 py-1 transition-colors',
                ends === value ? 'bg-background font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {ends === 'until' && (
          <DatePicker variant="chip" clearable={false} aria-label="Último dia" value={until} onChange={(d) => d && setUntil(d)} />
        )}
        {ends === 'count' && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Stepper label="Vezes" value={count} onChange={setCount} max={999} />
            {count === 1 ? 'vez' : 'vezes'}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-2.5">
        <button type="button" onClick={onCancel} className="rounded-md px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
          Voltar
        </button>
        <button
          type="button"
          onClick={apply}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Aplicar
        </button>
      </div>
    </div>
  )
}
