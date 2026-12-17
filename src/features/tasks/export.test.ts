import { describe, expect, it } from 'vitest'

import { eventsToCsv, tasksToCsv } from './export'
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
      '"Pagar; ""boleto""";A fazer;A fazer;Alta;;2026-12-18 12:00;;;✓ pegar código | ○ pagar;"linha 1\nlinha 2";Contas;25;2026-12-01 09:05;'
    )
  })

  it('coluna "Repete" descreve a regra', () => {
    const weekly = { ...task, recurrence: { freq: 'weekly', interval: 1 } } as unknown as Task
    const line = tasksToCsv([weekly], [col], () => null).split('\r\n')[1]
    expect(line.endsWith(';Toda semana (sex)')).toBe(true)
  })
})

describe('eventsToCsv', () => {
  it('dia inteiro mostra só as datas; com hora, data e hora', () => {
    const base = { id: 'e', userId: 'u', noteId: null, columnId: null, description: '', checklist: [], focusMinutes: 0, status: 'todo' as const, priority: 0, sortOrder: 0, remindAt: null, remindedAt: null, completedAt: null, createdAt: new Date(2026, 11, 1, 10), updatedAt: new Date(2026, 11, 1), deletedAt: null, changedAt: new Date(2026, 11, 1), kind: 'event' as const, recurrence: null }
    const csv = eventsToCsv(
      [
        { ...base, title: 'Férias', allDay: true, location: '', startAt: new Date(2026, 11, 20, 12), dueAt: new Date(2026, 11, 27, 12) },
        { ...base, title: 'Reunião; cliente', allDay: false, location: 'Sala 2', startAt: new Date(2026, 11, 10, 14, 30), dueAt: new Date(2026, 11, 10, 15, 30) },
      ] as Task[],
      () => null
    )
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n')
    expect(lines[1]).toBe('Férias;Sim;2026-12-20;2026-12-27;;;;;2026-12-01 10:00;')
    expect(lines[2]).toBe('"Reunião; cliente";Não;2026-12-10 14:30;2026-12-10 15:30;Sala 2;;;;2026-12-01 10:00;')
  })
})
