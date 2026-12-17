'use client'

import { useMemo, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { CalendarClock, Flag, ListTodo, MapPin } from 'lucide-react'
import { motion } from 'motion/react'

import { DatePicker, TimePicker, withTime } from '@/components/ui/date-picker'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import ReminderPicker from '@/features/reminders/components/ReminderPicker'
import { cn } from '@/lib/utils'
import { addDays, atNoon, isSameDay } from '../dates'
import type { NewTaskInput } from '../hooks/useTasks'
import { PRIORITY_META } from '../model'
import type { Recurrence } from '../recurrence'
import type { TaskColumn } from '../types'
import RecurrencePicker from './RecurrencePicker'

export type CreateKind = 'task' | 'event'

const fieldLabel = 'text-xs font-medium text-muted-foreground'
const textInput =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring'

/** Lembrete do evento, relativo ao início. */
const EVENT_REMINDERS = [
  { value: 'none', label: 'Sem lembrete', minutes: null },
  { value: '0', label: 'Na hora', minutes: 0 },
  { value: '10', label: '10 min antes', minutes: 10 },
  { value: '30', label: '30 min antes', minutes: 30 },
  { value: '60', label: '1 hora antes', minutes: 60 },
  { value: '1440', label: '1 dia antes', minutes: 1440 },
] as const
const ALL_DAY_REMINDERS = [
  { value: 'none', label: 'Sem lembrete' },
  { value: 'day9', label: 'No dia, às 9:00' },
  { value: 'eve18', label: 'Na véspera, às 18:00' },
] as const

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}
const fromMinutes = (total: number) => {
  const clamped = Math.min(Math.max(total, 0), 23 * 60 + 59)
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/** Novo fim quando o início muda de `oldStart` para `newStart`, com a mesma duração. */
export function shiftKeepingDuration(oldStart: string, oldEnd: string, newStart: string) {
  const duration = Math.max(15, toMinutes(oldEnd) - toMinutes(oldStart))
  return fromMinutes(toMinutes(newStart) + duration)
}

/** Próxima hora cheia (para começar um evento criado agora). */
function nextHour(now = new Date()) {
  return `${String(Math.min(now.getHours() + 1, 23)).padStart(2, '0')}:00`
}
function plusOneHour(time: string) {
  const [h, m] = time.split(':').map(Number)
  return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(h + 1 > 23 ? 59 : m).padStart(2, '0')}`
}

/**
 * Criar tarefa ou evento com todas as opções antes de salvar. Abre pelo calendário
 * (botões, duplo clique ou botão direito num dia), já no dia escolhido.
 */
export default function CreateItemDialog({
  open,
  onOpenChange,
  kind: initialKind,
  date,
  columns,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CreateKind
  /** Dia sugerido (prazo da tarefa ou dia do evento). */
  date: Date | null
  columns: TaskColumn[]
  onCreate: (input: NewTaskInput) => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cn(
            'fixed top-1/2 left-1/2 z-[71] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl outline-none',
            'transition-[opacity,scale] duration-200 ease-out-soft data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
          )}
        >
          {/* key: cada abertura começa um formulário novo (com o dia escolhido). */}
          {open && (
            <CreateForm
              key={`${initialKind}-${date?.getTime() ?? 'sem'}`}
              initialKind={initialKind}
              date={date}
              columns={columns}
              onCreate={(input) => {
                onCreate(input)
                onOpenChange(false)
              }}
              onCancel={() => onOpenChange(false)}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CreateForm({
  initialKind,
  date,
  columns,
  onCreate,
  onCancel,
}: {
  initialKind: CreateKind
  date: Date | null
  columns: TaskColumn[]
  onCreate: (input: NewTaskInput) => void
  onCancel: () => void
}) {
  const today = useMemo(() => atNoon(new Date()), [])
  const [kind, setKind] = useState<CreateKind>(initialKind)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  // Tarefa
  const [due, setDue] = useState<Date | null>(date)
  const [priority, setPriority] = useState(0)
  const sortedColumns = useMemo(() => [...columns].sort((a, b) => a.position - b.position), [columns])
  const [columnId, setColumnId] = useState(
    () => (sortedColumns.find((c) => c.category === 'todo') ?? sortedColumns[0])?.id ?? ''
  )
  const [taskReminder, setTaskReminder] = useState<Date | null>(null)

  // Evento
  const eventDay = date ?? today
  const [allDay, setAllDay] = useState(false)
  const [startDay, setStartDay] = useState<Date>(eventDay)
  const [endDay, setEndDay] = useState<Date>(eventDay)
  const [startTime, setStartTime] = useState(() => (isSameDay(eventDay, today) ? nextHour() : '09:00'))
  const [endTime, setEndTime] = useState(() => plusOneHour(isSameDay(eventDay, today) ? nextHour() : '09:00'))
  const [location, setLocation] = useState('')
  const [eventReminder, setEventReminder] = useState<string>('none')
  // Repetição (tarefa e evento).
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null)

  const ready = title.trim().length > 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    // O seletor de lembrete abre num portal com campos próprios: só este formulário cria.
    if (e.target !== e.currentTarget || !ready) return
    if (kind === 'task') {
      onCreate({
        title: title.trim(),
        kind: 'task',
        dueAt: due,
        priority,
        ...(columnId ? { columnId } : {}),
        remindAt: taskReminder,
        description,
        // Tarefa que repete precisa de uma data de referência: sem prazo, começa hoje.
        ...(recurrence ? { recurrence, dueAt: due ?? today } : {}),
      })
      return
    }
    const startAt = allDay ? atNoon(startDay) : withTime(startDay, startTime)
    let dueAt = allDay ? atNoon(endDay < startDay ? startDay : endDay) : withTime(startDay, endTime)
    if (dueAt.getTime() < startAt.getTime()) dueAt = new Date(startAt.getTime() + 60 * 60 * 1000)
    onCreate({
      title: title.trim(),
      kind: 'event',
      allDay,
      startAt,
      dueAt,
      location: location.trim(),
      description,
      remindAt: eventRemindAt(eventReminder, allDay, startAt),
      recurrence,
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <Dialog.Title className="text-base font-semibold text-foreground">
          {kind === 'task' ? 'Nova tarefa' : 'Novo evento'}
        </Dialog.Title>
        <div role="radiogroup" aria-label="Tipo" className="flex rounded-lg bg-muted p-0.5 text-xs">
          {(
            [
              { value: 'task', label: 'Tarefa', icon: ListTodo },
              { value: 'event', label: 'Evento', icon: CalendarClock },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={kind === opt.value}
              onClick={() => setKind(opt.value)}
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                kind === opt.value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {kind === opt.value && (
                <motion.span
                  layoutId="create-kind"
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  className="absolute inset-0 rounded-md bg-background shadow-xs"
                />
              )}
              <opt.icon size={13} className="relative" />
              <span className="relative">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>
      <Dialog.Description className="-mt-3 text-xs text-muted-foreground">
        {kind === 'task'
          ? 'Tem prazo, pode atrasar e é concluída.'
          : 'Acontece num dia e horário. Não atrasa nem precisa ser concluído.'}
      </Dialog.Description>

      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={kind === 'task' ? 'O que precisa ser feito?' : 'Nome do evento'}
        aria-label="Título"
        maxLength={500}
        className={cn(textInput, 'text-base')}
      />

      {kind === 'task' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Prazo</span>
              <DatePicker aria-label="Prazo" value={due} onChange={setDue} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Coluna</span>
              <Select
                aria-label="Coluna"
                value={columnId || null}
                onValueChange={setColumnId}
                options={sortedColumns.map((c) => ({ value: c.id, label: c.name }))}
                className="w-full"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Prioridade</span>
            <div role="radiogroup" aria-label="Prioridade" className="flex flex-wrap gap-1.5">
              {PRIORITY_META.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={priority === p.value}
                  onClick={() => setPriority(p.value)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors',
                    priority === p.value ? 'border-primary/60 bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Flag size={12} className={cn(p.value > 0 && 'fill-current', p.text)} />
                  {p.short}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Lembrete</span>
              <ReminderPicker variant="field" value={taskReminder} onChange={setTaskReminder} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Repetir</span>
              <RecurrencePicker value={recurrence} onChange={setRecurrence} start={due ?? today} />
            </div>
          </div>
        </>
      ) : (
        <>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm text-foreground">
            Dia inteiro
            <Switch checked={allDay} onCheckedChange={setAllDay} />
          </label>
          {allDay ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className={fieldLabel}>Começa</span>
                <DatePicker
                  aria-label="Começa"
                  clearable={false}
                  value={startDay}
                  onChange={(d) => {
                    if (!d) return
                    setStartDay(d)
                    if (endDay < d) setEndDay(d)
                  }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className={fieldLabel}>Termina</span>
                <DatePicker
                  aria-label="Termina"
                  clearable={false}
                  value={endDay}
                  onChange={(d) => d && setEndDay(d < startDay ? startDay : d)}
                  align="end"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
              <div className="flex flex-col gap-1.5">
                <span className={fieldLabel}>Dia</span>
                <DatePicker aria-label="Dia" clearable={false} value={startDay} onChange={(d) => d && setStartDay(d)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className={fieldLabel}>Das</span>
                <TimePicker
                  aria-label="Começa às"
                  value={startTime}
                  onChange={(t) => {
                    // Mantém a duração ao mudar o início (como na agenda do celular).
                    setEndTime(shiftKeepingDuration(startTime, endTime, t))
                    setStartTime(t)
                  }}
                  className="w-24"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className={fieldLabel}>Até</span>
                <TimePicker aria-label="Termina às" value={endTime} onChange={setEndTime} className="w-24" />
              </div>
            </div>
          )}
          <div className="relative">
            <MapPin size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Local (opcional)"
              aria-label="Local"
              maxLength={200}
              className={cn(textInput, 'pl-9')}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Lembrete</span>
              <Select
                aria-label="Lembrete"
                value={eventReminder}
                onValueChange={setEventReminder}
                options={(allDay ? ALL_DAY_REMINDERS : EVENT_REMINDERS).map((r) => ({ value: r.value, label: r.label }))}
                className="w-full"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Repetir</span>
              <RecurrencePicker value={recurrence} onChange={setRecurrence} start={startDay} />
            </div>
          </div>
        </>
      )}

      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Descrição (opcional)"
        aria-label="Descrição"
        maxLength={10_000}
        rows={2}
        className={cn(textInput, 'resize-y leading-relaxed')}
      />

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-border px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
        >
          Cancelar
        </button>
        <motion.button
          type="submit"
          disabled={!ready}
          whileTap={{ scale: 0.96 }}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {kind === 'task' ? 'Criar tarefa' : 'Criar evento'}
        </motion.button>
      </div>
    </form>
  )
}

/** Converte a escolha do lembrete do evento numa data (ou null). */
function eventRemindAt(choice: string, allDay: boolean, startAt: Date): Date | null {
  if (choice === 'none') return null
  if (allDay) {
    if (choice === 'day9') return withTime(startAt, '09:00')
    if (choice === 'eve18') return withTime(addDays(startAt, -1), '18:00')
    return null
  }
  const minutes = Number(choice)
  return Number.isFinite(minutes) ? new Date(startAt.getTime() - minutes * 60 * 1000) : null
}

