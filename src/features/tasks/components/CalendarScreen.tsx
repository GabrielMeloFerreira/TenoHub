'use client'

import { useCallback } from 'react'

import type { Note } from '@/features/notes/types'
import { useUiStore } from '@/stores/ui-store'
import type { NewTaskInput } from '../hooks/useTasks'
import type { UpdateTaskVars } from '../query'
import type { Task, TaskColumn } from '../types'
import CalendarView from './CalendarView'

interface CalendarScreenProps {
  tasks: Task[]
  columns: TaskColumn[]
  notes: Note[]
  onCreate: (input: NewTaskInput) => void
  onUpdate: (vars: UpdateTaskVars, origin?: { x: number; y: number }) => void
  onOpenNote: (noteId: string) => void
}

/**
 * Tela própria do calendário (separada da tela de tarefas). O painel da tarefa é o do
 * app (AppShell): abrir uma tarefa aqui só marca qual está aberta.
 */
export default function CalendarScreen({ tasks, columns, notes, onCreate, onUpdate, onOpenNote }: CalendarScreenProps) {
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
        columns={columns}
        notes={notes}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onOpen={setOpenTaskId}
        onToggleDone={toggleDone}
        onOpenNote={onOpenNote}
      />
    </div>
  )
}
