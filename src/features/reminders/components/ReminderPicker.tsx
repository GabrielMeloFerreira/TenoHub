'use client'

import { useState } from 'react'
import { Bell, BellOff, BellRing } from 'lucide-react'

import { DatePicker, TimePicker, timeOf, withTime } from '@/components/ui/date-picker'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { notificationPermission, requestNotificationPermission } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import { formatReminderTime, reminderPresets } from '../model'

const isFuture = (date: Date) => date.getTime() > Date.now()

interface ReminderPickerProps {
  /** Lembrete pendente (null = nenhum). */
  value: Date | null
  onChange: (remindAt: Date | null) => void
  /** `icon`: sino no topo da nota. `field`: campo no painel da tarefa. */
  variant?: 'icon' | 'field'
  className?: string
}

/**
 * Escolha do lembrete: atalhos (daqui a 1 hora, hoje às 18h, amanhã às 9h, segunda),
 * data e hora livres, e remover. Na primeira vez pede permissão de notificação (o clique
 * é o gesto que o navegador exige).
 */
export default function ReminderPicker({ value, onChange, variant = 'icon', className }: ReminderPickerProps) {
  const [open, setOpen] = useState(false)
  // Data e hora livres (o dia e a hora são escolhidos separadamente).
  const [customDay, setCustomDay] = useState<Date>(() => new Date())
  const [customTime, setCustomTime] = useState('09:00')
  const [error, setError] = useState<string | null>(null)
  // Atalhos calculados ao abrir (não a cada render): "daqui a 1 hora" é a partir de agora.
  const [now, setNow] = useState(() => new Date())
  const blocked = open && notificationPermission() === 'denied'

  function choose(date: Date | null) {
    if (date && !isFuture(date)) {
      setError('Escolha um horário no futuro.')
      return
    }
    if (date) void requestNotificationPermission()
    onChange(date)
    setOpen(false)
  }

  const label = value ? `Lembrete: ${formatReminderTime(value, now)}` : 'Lembrete'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const current = new Date()
          setNow(current)
          const initial = value ?? new Date(current.getTime() + 60 * 60 * 1000)
          setCustomDay(initial)
          setCustomTime(timeOf(initial))
          setError(null)
        }
        setOpen(next)
      }}
    >
      {variant === 'icon' ? (
        <PopoverTrigger
          title={label}
          aria-label={label}
          className={cn(
            'inline-flex items-center justify-center rounded p-1 transition-colors hover:bg-muted',
            value ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            className
          )}
        >
          {value ? <BellRing size={16} /> : <Bell size={16} />}
        </PopoverTrigger>
      ) : (
        <PopoverTrigger
          className={cn(
            'inline-flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50',
            value ? 'text-foreground' : 'text-muted-foreground',
            className
          )}
        >
          {value ? <BellRing size={14} className="text-primary" /> : <Bell size={14} />}
          {value ? formatReminderTime(value, now) : 'Sem lembrete'}
        </PopoverTrigger>
      )}

      <PopoverContent align="end" className="w-72 p-2">
        <p className="px-2 pt-1 pb-2 text-xs font-semibold text-foreground">Lembrar de mim</p>
        <div className="flex flex-col">
          {reminderPresets(now).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => choose(preset.date)}
              className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
            >
              {preset.label}
              <span className="text-xs text-muted-foreground">{formatReminderTime(preset.date, now)}</span>
            </button>
          ))}
        </div>

        <div className="mt-2 flex flex-col gap-1.5 border-t border-border px-2 pt-2.5">
          <span className="text-xs text-muted-foreground">Data e hora</span>
          <div className="flex items-center gap-1.5">
            <DatePicker
              variant="chip"
              clearable={false}
              aria-label="Dia do lembrete"
              value={customDay}
              onChange={(date) => {
                if (date) setCustomDay(date)
                setError(null)
              }}
              className="min-w-0 flex-1"
            />
            <TimePicker
              variant="chip"
              aria-label="Hora do lembrete"
              value={customTime}
              onChange={(time) => {
                setCustomTime(time)
                setError(null)
              }}
            />
            <button
              type="button"
              onClick={() => choose(withTime(customDay, customTime))}
              className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-95"
            >
              Salvar
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        {blocked && (
          <p className="mx-2 mt-2 rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] leading-snug text-amber-700 dark:text-amber-400">
            As notificações estão bloqueadas neste navegador: o aviso aparece só dentro do app. Libere nas
            configurações do site.
          </p>
        )}

        {value && (
          <button
            type="button"
            onClick={() => choose(null)}
            className="mt-2 flex w-full items-center gap-2 rounded-md border-t border-border px-2 pt-2.5 pb-1 text-left text-sm text-destructive hover:opacity-80"
          >
            <BellOff size={14} />
            Remover lembrete
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}
