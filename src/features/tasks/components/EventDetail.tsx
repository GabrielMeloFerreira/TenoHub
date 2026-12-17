'use client'

import { useState } from 'react'
import { CalendarClock, ExternalLink, FileText, MapPin, Trash2, X } from 'lucide-react'

import { confirmAction } from '@/components/ui/confirm-dialog'
import { DatePicker, TimePicker, timeOf, withTime } from '@/components/ui/date-picker'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import type { Note } from '@/features/notes/types'
import ReminderPicker from '@/features/reminders/components/ReminderPicker'
import { isReminderPending } from '@/features/reminders/model'
import { cn } from '@/lib/utils'
import { atNoon, toDate } from '../dates'
import type { TaskPatch } from '../query'
import type { Task } from '../types'
import RecurrencePicker from './RecurrencePicker'

const fieldLabel = 'text-xs font-medium text-muted-foreground'
const textInput =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring'

/** Painel lateral de um evento: título, quando, local, lembrete e descrição. */
export default function EventDetail({
  event,
  notes,
  onClose,
  onUpdate,
  onDelete,
  onOpenNote,
}: {
  event: Task | null
  notes: Note[]
  onClose: () => void
  onUpdate: (id: string, patch: TaskPatch) => void
  onDelete: (id: string) => void
  onOpenNote: (noteId: string) => void
}) {
  return (
    <Sheet open={event !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-md">
        {event && (
          <EventForm
            key={event.id}
            event={event}
            notes={notes}
            onClose={onClose}
            onUpdate={(patch) => onUpdate(event.id, patch)}
            onDelete={() => {
              onDelete(event.id)
              onClose()
            }}
            onOpenNote={onOpenNote}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function EventForm({
  event,
  notes,
  onClose,
  onUpdate,
  onDelete,
  onOpenNote,
}: {
  event: Task
  notes: Note[]
  onClose: () => void
  onUpdate: (patch: TaskPatch) => void
  onDelete: () => void
  onOpenNote: (noteId: string) => void
}) {
  const [title, setTitle] = useState(event.title)
  const [location, setLocation] = useState(event.location ?? '')
  const [description, setDescription] = useState(event.description)
  const start = event.startAt ? toDate(event.startAt) : atNoon(new Date())
  const end = event.dueAt ? toDate(event.dueAt) : start
  const linkedNote = event.noteId ? notes.find((n) => n.id === event.noteId) : undefined

  function saveTimes(nextStart: Date, nextEnd: Date) {
    // Fim antes do início: o fim vai junto (mantém pelo menos uma hora).
    const fixedEnd = nextEnd.getTime() < nextStart.getTime() ? new Date(nextStart.getTime() + 60 * 60 * 1000) : nextEnd
    onUpdate({ startAt: nextStart, dueAt: fixedEnd })
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-2 border-b border-border px-5 pt-5 pb-4">
        <span className="mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
          <CalendarClock size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <SheetTitle className="sr-only">Detalhes do evento</SheetTitle>
          <SheetDescription className="sr-only">Edite título, data, horário, local, lembrete e descrição.</SheetDescription>
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const next = title.trim()
              if (next && next !== event.title) onUpdate({ title: next })
              else setTitle(event.title)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            rows={2}
            maxLength={500}
            aria-label="Título do evento"
            className="w-full resize-none bg-transparent text-lg leading-snug font-semibold text-foreground outline-none"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X size={16} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm text-foreground">
          Dia inteiro
          <Switch
            checked={event.allDay}
            onCheckedChange={(allDay) => {
              if (allDay) onUpdate({ allDay, startAt: atNoon(start), dueAt: atNoon(end) })
              else onUpdate({ allDay, startAt: withTime(start, '09:00'), dueAt: withTime(start, '10:00') })
            }}
          />
        </label>

        {event.allDay ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Começa</span>
              <DatePicker
                aria-label="Começa"
                clearable={false}
                value={start}
                onChange={(d) => d && saveTimes(atNoon(d), end < d ? atNoon(d) : end)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Termina</span>
              <DatePicker
                aria-label="Termina"
                clearable={false}
                align="end"
                value={end}
                onChange={(d) => d && saveTimes(start, atNoon(d < start ? start : d))}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Dia</span>
              <DatePicker
                aria-label="Dia"
                clearable={false}
                value={start}
                onChange={(d) => d && saveTimes(withTime(d, timeOf(start)), withTime(d, timeOf(end)))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Das</span>
              <TimePicker
                aria-label="Começa às"
                value={timeOf(start)}
                onChange={(t) => {
                  const nextStart = withTime(start, t)
                  // Mantém a duração ao mudar o início.
                  saveTimes(nextStart, new Date(nextStart.getTime() + (end.getTime() - start.getTime())))
                }}
                className="w-24"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>Até</span>
              <TimePicker aria-label="Termina às" value={timeOf(end)} onChange={(t) => saveTimes(start, withTime(start, t))} className="w-24" />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Local</span>
          <div className="relative">
            <MapPin size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onBlur={() => location.trim() !== (event.location ?? '') && onUpdate({ location: location.trim() })}
              placeholder="Onde?"
              aria-label="Local"
              maxLength={200}
              className={cn(textInput, 'pl-9')}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Lembrete</span>
            <ReminderPicker
              variant="field"
              value={isReminderPending(event) ? toDate(event.remindAt!) : null}
              onChange={(remindAt) => onUpdate({ remindAt })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Repetir</span>
            <RecurrencePicker value={event.recurrence ?? null} onChange={(recurrence) => onUpdate({ recurrence })} start={start} />
          </div>
        </div>
        {event.recurrence && (
          <p className="-mt-2 text-[11px] text-muted-foreground">
            Mudanças aqui valem para todas as repetições. Para tirar só um dia, use o botão direito nele no calendário.
          </p>
        )}

        {linkedNote && (
          <div className="flex flex-col gap-1.5">
            <span className={fieldLabel}>Criado na nota</span>
            <button
              type="button"
              onClick={() => onOpenNote(linkedNote.id)}
              className="group/note flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-left text-sm text-foreground"
            >
              <FileText size={14} className="shrink-0 text-muted-foreground" />
              <span className="truncate group-hover/note:underline">{linkedNote.title || 'Sem título'}</span>
              <ExternalLink size={12} className="ml-auto shrink-0 text-muted-foreground" />
            </button>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className={fieldLabel}>Descrição</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => description !== event.description && onUpdate({ description })}
            placeholder="Pauta, links, detalhes…"
            maxLength={10_000}
            className={cn(textInput, 'min-h-28 resize-y leading-relaxed')}
          />
        </div>
      </div>

      <footer className="border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={() => {
            void confirmAction({
              title: 'Excluir o evento?',
              description: `"${event.title}" sai do calendário.`,
              confirmLabel: 'Excluir evento',
              destructive: true,
            }).then((ok) => ok && onDelete())
          }}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-destructive transition-colors hover:bg-destructive/10"
        >
          <Trash2 size={14} />
          Excluir evento
        </button>
      </footer>
    </div>
  )
}
