'use client'

import { useMemo, useState } from 'react'
import { ListChecks, Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getStatelessButtonClass } from '@/features/notes/styles'
import { cn } from '@/lib/utils'
import type { NewTaskInput } from '../hooks/useTasks'
import { parseQuickTask } from '../quick-add'
import type { Task } from '../types'
import { DueChip, PriorityFlag, TaskCheckbox } from './TaskBits'

/**
 * Tarefas de uma nota, no topo da nota. O vínculo nasce aqui: a tarefa criada neste
 * painel fica ligada à nota e mostra de onde veio. Abrir uma tarefa abre o painel dela
 * por cima da nota.
 */
export default function NoteTasksButton({
  noteId,
  tasks,
  onCreate,
  onToggleDone,
  onOpen,
}: {
  noteId: string
  /** Tarefas desta nota (sem as excluídas). */
  tasks: Task[]
  onCreate: (input: NewTaskInput) => void
  onToggleDone: (task: Task, origin: { x: number; y: number }) => void
  onOpen: (id: string) => void
}) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => parseQuickTask(text), [text])
  const pending = tasks.filter((t) => t.status !== 'done').length
  // Em aberto primeiro, na ordem em que foram criadas; concluídas no fim.
  const sorted = useMemo(
    () =>
      [...tasks].sort(
        (a, b) =>
          Number(a.status === 'done') - Number(b.status === 'done') ||
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [tasks]
  )

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!parsed.title) return
    onCreate({ title: parsed.title, dueAt: parsed.dueAt, priority: parsed.priority ?? 0, noteId })
    setText('')
  }

  const label =
    tasks.length === 0
      ? 'Tarefas desta nota'
      : `Tarefas desta nota: ${pending} em aberto de ${tasks.length}`

  return (
    <Popover>
      <PopoverTrigger title={label} aria-label={label} className={cn(getStatelessButtonClass(), 'relative')}>
        <ListChecks size={16} />
        <AnimatePresence>
          {pending > 0 && (
            <motion.span
              key="badge"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 22 }}
              className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-semibold text-primary-foreground tabular-nums"
            >
              {pending}
            </motion.span>
          )}
        </AnimatePresence>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-baseline justify-between gap-2 border-b border-border px-3.5 py-2.5">
          <p className="text-sm font-semibold text-foreground">Tarefas desta nota</p>
          {tasks.length > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {tasks.length - pending} de {tasks.length} concluídas
            </span>
          )}
        </div>

        {sorted.length > 0 ? (
          <ul className="max-h-72 overflow-y-auto p-1.5">
            <AnimatePresence initial={false}>
              {sorted.map((task) => (
                <motion.li
                  key={task.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/60">
                    <TaskCheckbox task={task} size="sm" onToggle={(origin) => onToggleDone(task, origin)} />
                    <button
                      type="button"
                      onClick={() => onOpen(task.id)}
                      className={cn(
                        'min-w-0 flex-1 truncate text-left text-sm transition-colors',
                        task.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground'
                      )}
                    >
                      {task.title}
                    </button>
                    <PriorityFlag priority={task.priority} />
                    {task.status !== 'done' && <DueChip task={task} />}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <p className="px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
            Nenhuma tarefa ainda. As que você criar aqui ficam ligadas a esta nota e aparecem também em
            Tarefas.
          </p>
        )}

        <form onSubmit={submit} className="border-t border-border p-2">
          <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 focus-within:border-ring">
            <Plus size={14} className="shrink-0 text-muted-foreground" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder='Nova tarefa — ex.: "Revisar amanhã !alta"'
              aria-label="Nova tarefa desta nota"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            />
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
