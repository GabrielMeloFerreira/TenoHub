'use client'

import { useCallback } from 'react'

import type { Note } from '@/features/notes/types'
import { useUiStore } from '@/stores/ui-store'
import type { UpdateTaskVars } from '../query'
import type { Task } from '../types'
import CalendarView from './CalendarView'
import type { CreateKind } from './CreateItemDialog'

interface CalendarScreenProps {
  tasks: Task[]
  events: Task[]
  notes: Note[]
  onUpdate: (vars: UpdateTaskVars, origin?: { x: number; y: number }) => void
  /** Abre a tela de criação (que é do app, AppShell) no dia escolhido. */
  onRequestCreate: (kind: CreateKind, date: Date | null) => void
  onOpenNote: (noteId: string) => void
}

/**
 * Tela própria do calendário (separada da tela de tarefas). O painel da tarefa/evento e a
 * tela de criação são do app (AppShell): daqui só se pede para abrir.
 */
export default function CalendarScreen({ tasks, events, notes, onUpdate, onRequestCreate, onOpenNote }: CalendarScreenProps) {
  const setOpenTaskId = useUiStore((s) => s.setOpenTaskId)

  const toggleDone = useCallback(
    (task: Task, origin?: { x: number; y: number }) =>
      onUpdate({ id: task.id, status: task.status === 'done' ? 'todo' : 'done' }, origin),
    [onUpdate]
  )

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <CalendarView
        tasks={tasks}
        events={events}
        notes={notes}
        onUpdate={onUpdate}
        onRequestCreate={onRequestCreate}
        onOpen={setOpenTaskId}
        onToggleDone={toggleDone}
        onOpenNote={onOpenNote}
      />
    </div>
  )
}
