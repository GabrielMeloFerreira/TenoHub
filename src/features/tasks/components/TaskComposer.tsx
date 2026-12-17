'use client'

import { forwardRef, useMemo, useState } from 'react'
import { CalendarDays, Flag, Plus, X } from 'lucide-react'
import { motion } from 'motion/react'

import { NativeSelect } from '@/components/ui/native-select'
import ReminderPicker from '@/features/reminders/components/ReminderPicker'
import { cn } from '@/lib/utils'
import { formatDue, fromDateInputValue, toDateInputValue } from '../dates'
import type { NewTaskInput } from '../hooks/useTasks'
import { PRIORITY_META } from '../model'
import { parseQuickTask } from '../quick-add'
import type { TaskColumn } from '../types'

/**
 * Nova tarefa com as opções à vista (prazo, prioridade, coluna e lembrete), para não
 * precisar criar e depois abrir a tarefa de novo. O texto também entende datas e
 * prioridade ("amanhã !alta"); o que for escolhido nos campos vale mais que o texto.
 */
const TaskComposer = forwardRef<
  HTMLInputElement,
  {
    columns: TaskColumn[]
    /** Prazo inicial (dia selecionado no calendário). */
    defaultDue: Date | null
    onCreate: (input: NewTaskInput) => void
    className?: string
  }
>(function TaskComposer({ columns, defaultDue, onCreate, className }, ref) {
  const [text, setText] = useState('')
  // undefined = segue o texto/padrão; null = escolhido "sem data".
  const [due, setDue] = useState<Date | null | undefined>(undefined)
  const [priority, setPriority] = useState<number | undefined>(undefined)
  const [columnId, setColumnId] = useState<string>('')
  const [remindAt, setRemindAt] = useState<Date | null>(null)

  const parsed = useMemo(() => parseQuickTask(text), [text])
  const sortedColumns = useMemo(() => [...columns].sort((a, b) => a.position - b.position), [columns])
  // Padrão: a primeira coluna "a fazer" (onde a tarefa cairia sem escolher).
  const defaultColumnId = (sortedColumns.find((c) => c.category === 'todo') ?? sortedColumns[0])?.id ?? ''
  const effectiveDue = due !== undefined ? due : (parsed.dueAt ?? defaultDue)
  const effectivePriority = priority ?? parsed.priority ?? 0
  const ready = parsed.title.length > 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    // O seletor de lembrete abre num portal com um <form> próprio: o "submit" dele sobe
    // pela árvore do React até aqui. Só o deste formulário cria a tarefa.
    if (e.target !== e.currentTarget || !ready) return
    onCreate({
      title: parsed.title,
      dueAt: effectiveDue,
      priority: effectivePriority,
      ...(columnId || defaultColumnId ? { columnId: columnId || defaultColumnId } : {}),
      ...(remindAt ? { remindAt } : {}),
    })
    // Fica pronto para a próxima: limpa o texto e o lembrete, mantém o resto.
    setText('')
    setRemindAt(null)
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        'flex flex-col gap-2 rounded-xl border border-border bg-background p-2 transition-[border-color,box-shadow] duration-200 focus-within:border-ring focus-within:shadow-sm',
        className
      )}
    >
      <div className="flex items-center gap-2 px-1">
        <Plus size={15} className="shrink-0 text-muted-foreground" />
        <input
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nova tarefa…"
          aria-label="Título da nova tarefa"
          className="min-w-0 flex-1 bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Prazo */}
        <label
          className={cn(
            'relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs transition-colors',
            effectiveDue ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
          )}
          title="Prazo"
        >
          <CalendarDays size={13} className={effectiveDue ? 'text-primary' : undefined} />
          {effectiveDue ? formatDue(effectiveDue) : 'Sem data'}
          <input
            type="date"
            aria-label="Prazo"
            value={toDateInputValue(effectiveDue)}
            onChange={(e) => setDue(fromDateInputValue(e.target.value))}
            className="absolute inset-0 cursor-pointer opacity-0 [color-scheme:light] dark:[color-scheme:dark]"
          />
        </label>
        {effectiveDue && (
          <button
            type="button"
            onClick={() => setDue(null)}
            aria-label="Tirar o prazo"
            title="Tirar o prazo"
            className="-ml-1 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X size={12} />
          </button>
        )}

        {/* Prioridade */}
        <div role="radiogroup" aria-label="Prioridade" className="flex h-7 items-center gap-0.5 rounded-md border border-border px-0.5">
          {PRIORITY_META.map((p) => {
            const selected = effectivePriority === p.value
            return (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={p.label}
                title={p.label}
                onClick={() => setPriority(p.value)}
                className={cn(
                  'relative inline-flex size-6 items-center justify-center rounded transition-colors',
                  selected ? p.text : 'text-muted-foreground/60 hover:text-foreground'
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="composer-priority"
                    transition={{ type: 'spring', stiffness: 600, damping: 40 }}
                    className="absolute inset-0 rounded bg-muted"
                  />
                )}
                {p.value === 0 ? (
                  <span className="relative text-[11px] leading-none">—</span>
                ) : (
                  <Flag size={12} className={cn('relative', selected && 'fill-current')} />
                )}
              </button>
            )
          })}
        </div>

        {/* Coluna */}
        {sortedColumns.length > 0 && (
          <NativeSelect
            compact
            value={columnId || defaultColumnId}
            onChange={(e) => setColumnId(e.target.value)}
            aria-label="Coluna"
            className="h-7 rounded-md border border-border bg-transparent pl-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:border-ring"
            wrapperClassName="max-w-[9rem]"
          >
            {sortedColumns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}

        {/* Lembrete */}
        <ReminderPicker value={remindAt} onChange={setRemindAt} className="size-7 rounded-md border border-border" />

        <motion.button
          type="submit"
          disabled={!ready}
          whileTap={{ scale: 0.94 }}
          className="ml-auto inline-flex h-7 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity disabled:opacity-40"
        >
          Adicionar
        </motion.button>
      </div>
    </form>
  )
})

export default TaskComposer
