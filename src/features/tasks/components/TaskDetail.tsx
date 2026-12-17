'use client'

import { useState } from 'react'
import { ExternalLink, FileText, Flag, GripVertical, Plus, Timer, Trash2, Unlink, X } from 'lucide-react'

import { DatePicker } from '@/components/ui/date-picker'
import { Checkbox } from '@/components/ui/checkbox'
import { confirmAction } from '@/components/ui/confirm-dialog'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { startFocus } from '@/features/focus/store'
import type { Note } from '@/features/notes/types'
import { formatShortDate } from '@/features/notes/utils'
import ReminderPicker from '@/features/reminders/components/ReminderPicker'
import { isReminderPending } from '@/features/reminders/model'
import { newId } from '@/lib/id'
import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import { atNoon, toDate } from '../dates'
import { PRIORITY_META } from '../model'
import type { TaskPatch } from '../query'
import type { ChecklistItem, Task, TaskColumn } from '../types'
import RecurrencePicker from './RecurrencePicker'
import { ChecklistProgress, columnColor, FocusTime } from './TaskBits'

interface TaskDetailProps {
  task: Task | null
  columns: TaskColumn[]
  notes: Note[]
  onClose: () => void
  onUpdate: (id: string, patch: TaskPatch, origin?: { x: number; y: number }) => void
  onDelete: (id: string) => void
  onOpenNote: (noteId: string) => void
}

/** Painel lateral com todos os campos da tarefa. Cada campo salva ao sair dele. */
export default function TaskDetail({ task, columns, notes, onClose, onUpdate, onDelete, onOpenNote }: TaskDetailProps) {
  return (
    <Sheet open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" showCloseButton={false} className="w-full gap-0 p-0 sm:max-w-md">
        {task && (
          <TaskForm
            key={task.id}
            task={task}
            columns={columns}
            notes={notes}
            onClose={onClose}
            onUpdate={(patch, origin) => onUpdate(task.id, patch, origin)}
            onDelete={() => {
              onDelete(task.id)
              onClose()
            }}
            onOpenNote={onOpenNote}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

const fieldLabel = 'text-xs font-medium text-muted-foreground'
const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring [color-scheme:light] dark:[color-scheme:dark]'

function TaskForm({
  task,
  columns,
  notes,
  onClose,
  onUpdate,
  onDelete,
  onOpenNote,
}: {
  task: Task
  columns: TaskColumn[]
  notes: Note[]
  onClose: () => void
  onUpdate: (patch: TaskPatch, origin?: { x: number; y: number }) => void
  onDelete: () => void
  onOpenNote: (noteId: string) => void
}) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [dateError, setDateError] = useState<string | null>(null)

  function saveTitle() {
    const value = title.trim()
    if (!value) setTitle(task.title)
    else if (value !== task.title) onUpdate({ title: value })
  }

  function saveDescription() {
    if (description !== task.description) onUpdate({ description })
  }

  function setDate(field: 'startAt' | 'dueAt', date: Date | null) {
    const start = field === 'startAt' ? date : task.startAt
    const due = field === 'dueAt' ? date : task.dueAt
    if (start && due && toDate(start).getTime() > toDate(due).getTime()) {
      setDateError('O início precisa ser antes do prazo.')
      return
    }
    setDateError(null)
    onUpdate({ [field]: date })
  }

  const linkedNote = task.noteId ? notes.find((n) => n.id === task.noteId) : undefined
  const currentColumnId =
    task.columnId && columns.some((c) => c.id === task.columnId)
      ? task.columnId
      : columns.find((c) => c.category === task.status)?.id

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-2 border-b border-border px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <SheetTitle className="sr-only">Detalhes da tarefa</SheetTitle>
          <SheetDescription className="sr-only">
            Edite título, coluna, prioridade, datas, checklist e descrição.
          </SheetDescription>
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
            rows={2}
            maxLength={500}
            aria-label="Título da tarefa"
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

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>Coluna</span>
          <div role="radiogroup" aria-label="Coluna" className="flex flex-wrap gap-1.5">
            {columns.map((c) => {
              const selected = c.id === currentColumnId
              const color = columnColor(c.color)
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect()
                    onUpdate({ columnId: c.id }, { x: r.left + r.width / 2, y: r.top })
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    selected ? cn('border-transparent', color.soft, color.text) : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className={cn('size-2 rounded-full', color.dot)} />
                  {c.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className={fieldLabel}>Prioridade</span>
          <div role="radiogroup" aria-label="Prioridade" className="flex flex-wrap gap-1.5">
            {PRIORITY_META.map((p) => (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={task.priority === p.value}
                onClick={() => onUpdate({ priority: p.value })}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors',
                  task.priority === p.value
                    ? 'border-ring bg-muted text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <Flag size={12} className={cn(p.value > 0 && 'fill-current', p.text)} />
                {p.short}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Início</span>
            <DatePicker
              aria-label="Início"
              value={task.startAt ? toDate(task.startAt) : null}
              onChange={(date) => setDate('startAt', date)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Prazo</span>
            <DatePicker
              aria-label="Prazo"
              value={task.dueAt ? toDate(task.dueAt) : null}
              onChange={(date) => setDate('dueAt', date)}
              align="end"
            />
          </div>
          {dateError && (
            <p role="alert" className="col-span-2 text-xs text-destructive">
              {dateError}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Lembrete</span>
            <ReminderPicker
              variant="field"
              value={isReminderPending(task) ? toDate(task.remindAt!) : null}
              onChange={(remindAt) => onUpdate({ remindAt })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Repetir</span>
            <RecurrencePicker
              value={task.recurrence ?? null}
              // Tarefa que repete precisa de prazo: sem ele, começa hoje.
              onChange={(recurrence) =>
                onUpdate(recurrence && !task.dueAt ? { recurrence, dueAt: atNoon(new Date()) } : { recurrence })
              }
              start={task.dueAt ? toDate(task.dueAt) : atNoon(new Date())}
            />
          </div>
        </div>
        {task.recurrence && (
          <p className="-mt-3 text-[11px] text-muted-foreground">Ao concluir, ela volta para a próxima data.</p>
        )}

        <ChecklistEditor checklist={task.checklist} onChange={(checklist) => onUpdate({ checklist })} />

        <div className="flex flex-col gap-2">
          <span className={cn(fieldLabel, 'flex items-center justify-between')}>
            Foco
            <FocusTime minutes={task.focusMinutes} />
          </span>
          <div className="flex flex-wrap gap-2">
            {[25, 50].map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => {
                  startFocus({ id: task.id, title: task.title }, minutes)
                  onClose()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10"
              >
                <Timer size={13} className="text-emerald-500" />
                Focar {minutes} min
              </button>
            ))}
          </div>
        </div>

        {/* O vínculo nasce na nota (botão "Tarefas" no topo dela); aqui só a origem. */}
        {linkedNote && (
          <div className="flex flex-col gap-2">
            <span className={fieldLabel}>Criada na nota</span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/30 py-1 pr-1 pl-3">
              <FileText size={14} className="shrink-0 text-muted-foreground" />
              <button
                type="button"
                onClick={() => onOpenNote(linkedNote.id)}
                title="Abrir a nota"
                className="group/note flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-sm text-foreground"
              >
                <span className="truncate group-hover/note:underline">{linkedNote.title || 'Sem título'}</span>
                <ExternalLink size={12} className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/note:opacity-100" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ noteId: null })}
                title="Desvincular da nota"
                aria-label="Desvincular da nota"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Unlink size={13} />
              </button>
            </div>
          </div>
        )}

        <label className="flex flex-col gap-2">
          <span className={fieldLabel}>Descrição</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={saveDescription}
            placeholder="Detalhes, links, contexto…"
            maxLength={10_000}
            className={cn(inputClass, 'min-h-28 resize-y leading-relaxed')}
          />
        </label>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-border px-5 py-3.5 text-xs text-muted-foreground">
        <span>
          Criada em {formatShortDate(task.createdAt)}
          {task.completedAt && ` · concluída em ${formatShortDate(task.completedAt)}`}
        </span>
        <button
          type="button"
          onClick={() => {
            void confirmAction({
              title: 'Excluir a tarefa?',
              description: `"${task.title}" sai da lista, do quadro e do calendário.`,
              confirmLabel: 'Excluir tarefa',
              destructive: true,
            }).then((ok) => ok && onDelete())
          }}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-destructive hover:bg-destructive/10"
        >
          <Trash2 size={13} />
          Excluir
        </button>
      </footer>
    </div>
  )
}

/** Checklist da tarefa (subtarefas simples), com progresso. */
function ChecklistEditor({
  checklist,
  onChange,
}: {
  checklist: ChecklistItem[]
  onChange: (checklist: ChecklistItem[]) => void
}) {
  const [draft, setDraft] = useState('')

  function add() {
    const text = draft.trim()
    if (!text) return
    onChange([...checklist, { id: newId(), text: text.slice(0, 500), done: false }])
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-2">
      <span className={cn(fieldLabel, 'flex items-center justify-between')}>
        Checklist
        <ChecklistProgress checklist={checklist} bar />
      </span>
      {checklist.length > 0 && (
        <ul ref={staggerRef} data-entering="" className="stagger flex flex-col gap-0.5">
          {checklist.map((item) => (
            <li key={item.id} className="group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-muted/50">
              <GripVertical size={12} className="shrink-0 text-muted-foreground/40" aria-hidden="true" />
              <Checkbox
                tone="emerald"
                checked={item.done}
                onCheckedChange={(done) => onChange(checklist.map((i) => (i.id === item.id ? { ...i, done } : i)))}
                aria-label={item.text}
              />
              <input
                defaultValue={item.text}
                onBlur={(e) => {
                  const text = e.target.value.trim()
                  if (text && text !== item.text) {
                    onChange(checklist.map((i) => (i.id === item.id ? { ...i, text } : i)))
                  }
                }}
                aria-label="Texto do item"
                className={cn(
                  'min-w-0 flex-1 bg-transparent text-sm outline-none transition-colors duration-200',
                  item.done ? 'text-muted-foreground line-through' : 'text-foreground'
                )}
              />
              <button
                type="button"
                onClick={() => onChange(checklist.filter((i) => i.id !== item.id))}
                aria-label={`Remover "${item.text}"`}
                className="rounded p-0.5 text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-destructive"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-2.5 py-1.5 focus-within:border-ring">
        <Plus size={14} className="shrink-0 text-muted-foreground" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          onBlur={add}
          placeholder="Adicionar item e Enter"
          aria-label="Novo item do checklist"
          className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
        />
      </div>
    </div>
  )
}
