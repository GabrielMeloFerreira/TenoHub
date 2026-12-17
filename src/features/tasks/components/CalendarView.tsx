'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import {
  MONTHS_LONG,
  WEEKDAYS_SHORT,
  atNoon,
  isSameDay,
  monthGrid,
  toDate,
  toDateInputValue,
} from '../dates'
import type { NewTaskInput } from '../hooks/useTasks'
import type { Task } from '../types'
import QuickAdd from './QuickAdd'
import TaskListItem from './TaskListItem'

interface CalendarViewProps {
  tasks: Task[]
  onCreate: (input: NewTaskInput) => void
  onOpen: (id: string) => void
  onToggleDone: (task: Task, origin?: { x: number; y: number }) => void
}

const MAX_PER_CELL = 3

/** Calendário mensal das tarefas, pelo prazo. */
export default function CalendarView({ tasks, onCreate, onOpen, onToggleDone }: CalendarViewProps) {
  const [today] = useState(() => atNoon(new Date()))
  const [cursor, setCursor] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }))
  const [selected, setSelected] = useState<Date>(today)
  // Direção da última troca de mês: os dias entram deslizando desse lado.
  const [direction, setDirection] = useState(0)

  const days = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasks) {
      if (!task.dueAt) continue
      const key = toDateInputValue(task.dueAt)
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          Number(a.status === 'done') - Number(b.status === 'done') ||
          toDate(a.createdAt).getTime() - toDate(b.createdAt).getTime()
      )
    }
    return map
  }, [tasks])

  const selectedTasks = tasksByDay.get(toDateInputValue(selected)) ?? []

  function shiftMonth(delta: number) {
    setDirection(delta)
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  function goToday() {
    setDirection(Math.sign(today.getFullYear() * 12 + today.getMonth() - (cursor.year * 12 + cursor.month)))
    setCursor({ year: today.getFullYear(), month: today.getMonth() })
    setSelected(today)
  }

  return (
    // No celular a tela rola inteira (grade + tarefas do dia); no desktop, lado a lado.
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex min-w-0 flex-col px-4 pt-6 pb-4 md:px-8 lg:min-h-0 lg:flex-1">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl leading-tight font-normal tracking-tight text-foreground">
              Seu <em className="text-primary">calendário</em>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {/* Só o mês com maiúscula ("Dezembro de 2026"), não cada palavra. */}
              <span className="capitalize">{MONTHS_LONG[cursor.month]}</span> de {cursor.year} · prazos das tarefas
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mês anterior"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Próximo mês"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </header>

        <div
          role="grid"
          aria-label="Calendário"
          className="grid grid-cols-7 grid-rows-[auto_repeat(6,minmax(3.5rem,1fr))] overflow-hidden rounded-lg border border-border lg:min-h-0 lg:flex-1"
          style={{ '--slide-from': `${direction * 16}px` } as React.CSSProperties}
        >
          <div role="row" className="contents">
            {WEEKDAYS_SHORT.map((w) => (
              <div
                key={w}
                role="columnheader"
                className="border-b border-border bg-muted/40 py-1.5 text-center text-xs font-medium text-muted-foreground capitalize"
              >
                {w}
              </div>
            ))}
          </div>

          {days.map((day, i) => {
            const key = toDateInputValue(day)
            const list = tasksByDay.get(key) ?? []
            const inMonth = day.getMonth() === cursor.month
            const isToday = isSameDay(day, today)
            const isSelected = isSameDay(day, selected)

            return (
              <button
                // O mês entra junto: a chave inclui o mês aberto, então trocar de mês
                // recria as células (e a animação roda), inclusive as dos meses vizinhos.
                key={`${cursor.year}-${cursor.month}-${key}`}
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={`${day.getDate()} de ${MONTHS_LONG[day.getMonth()]}${list.length ? `, ${list.length} ${list.length === 1 ? 'tarefa' : 'tarefas'}` : ''}`}
                onClick={() => setSelected(day)}
                className={cn(
                  'flex min-h-0 flex-col justify-start gap-0.5 overflow-hidden border-border p-1 text-left transition-colors hover:bg-muted/60',
                  direction !== 0 && 'animate-slide-x',
                  i % 7 !== 6 && 'border-r',
                  i < 35 && 'border-b',
                  !inMonth && 'bg-muted/20 text-muted-foreground/60',
                  isSelected && 'bg-primary/10 ring-1 ring-primary/50 ring-inset'
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
                    isToday && 'bg-primary font-semibold text-primary-foreground'
                  )}
                >
                  {day.getDate()}
                </span>
                {list.slice(0, MAX_PER_CELL).map((task) => (
                  <span
                    key={task.id}
                    title={task.title}
                    className={cn(
                      'hidden truncate rounded px-1 text-[11px] leading-4 sm:block',
                      task.status === 'done'
                        ? 'text-muted-foreground line-through'
                        : task.status === 'doing'
                          ? 'bg-sky-500/15 text-foreground'
                          : 'bg-primary/15 text-foreground'
                    )}
                  >
                    {task.title}
                  </span>
                ))}
                {list.length > 0 && (
                  // Celular: um ponto por tarefa (até 3), sem texto.
                  <span aria-hidden="true" className="flex gap-0.5 px-1 sm:hidden">
                    {list.slice(0, 3).map((task) => (
                      <span
                        key={task.id}
                        className={cn(
                          'size-1.5 rounded-full',
                          task.status === 'done' ? 'bg-muted-foreground/50' : 'bg-primary'
                        )}
                      />
                    ))}
                  </span>
                )}
                {list.length > MAX_PER_CELL && (
                  <span className="hidden text-[10px] text-muted-foreground sm:block">
                    +{list.length - MAX_PER_CELL}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <aside
        aria-label="Tarefas do dia"
        className="flex shrink-0 flex-col border-t border-border lg:w-80 lg:border-t-0 lg:border-l"
      >
        <header className="shrink-0 px-5 pt-6 pb-4">
          <h3 className="text-sm font-semibold text-foreground">
            {isSameDay(selected, today)
              ? 'Hoje'
              : `${selected.getDate()} de ${MONTHS_LONG[selected.getMonth()]}`}
          </h3>
          <p className="mb-3 text-xs text-muted-foreground">
            {selectedTasks.length === 0
              ? 'Nenhuma tarefa neste dia.'
              : `${selectedTasks.length} ${selectedTasks.length === 1 ? 'tarefa' : 'tarefas'}`}
          </p>
          <QuickAdd onCreate={onCreate} defaultDue={selected} placeholder="Nova tarefa neste dia" />
        </header>
        {/* key: trocar de dia refaz a entrada da lista. */}
        <ul key={toDateInputValue(selected)} ref={staggerRef} data-entering="" className="stagger px-3 pb-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {selectedTasks.map((task) => (
            <TaskListItem key={task.id} task={task} onOpen={onOpen} onToggleDone={onToggleDone} compact />
          ))}
        </ul>
      </aside>
    </div>
  )
}
