import { describe, expect, it } from 'vitest'

import { tasksToCsv } from './export'
import type { Task, TaskColumn } from './types'

const col = { id: 'c1', name: 'A fazer' } as TaskColumn
const task = {
  id: 't1',
  title: 'Pagar; "boleto"',
  columnId: 'c1',
  status: 'todo',
  priority: 3,
  startAt: null,
  dueAt: new Date(2026, 11, 18, 12, 0),
  remindAt: null,
  completedAt: null,
  checklist: [
    { id: 'a', text: 'pegar código', done: true },
    { id: 'b', text: 'pagar', done: false },
  ],
  description: 'linha 1\nlinha 2',
  noteId: 'n1',
  focusMinutes: 25,
  createdAt: new Date(2026, 11, 1, 9, 5),
} as unknown as Task

describe('tasksToCsv', () => {
  it('BOM, ";" como separador e campos especiais entre aspas', () => {
    const csv = tasksToCsv([task], [col], () => 'Contas')
    expect(csv.startsWith('\uFEFFTítulo;Coluna;Situação;')).toBe(true)
    const line = csv.split('\r\n')[1]
    expect(line).toBe(
      '"Pagar; ""boleto""";A fazer;A fazer;Alta;;2026-12-18 12:00;;;✓ pegar código | ○ pagar;"linha 1\nlinha 2";Contas;25;2026-12-01 09:05'
    )
  })
})
