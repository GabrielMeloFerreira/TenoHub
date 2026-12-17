import { describe, expect, it } from 'vitest'

import { agendaGroups, dayLabel, rescheduleTo, unscheduledTasks, weekDays } from './calendar-model'
import { toDateInputValue } from './dates'
import type { Task } from './types'

const now = new Date(2026, 11, 10, 15, 30) // qui, 10/12/2026

let seq = 0
function task(over: Partial<Task>): Task {
  seq++
  return {
    id: `t${seq}`,
    userId: 'u',
    noteId: null,
    columnId: null,
    title: `Tarefa ${seq}`,
    description: '',
    checklist: [],
    focusMinutes: 0,
    status: 'todo',
    priority: 0,
    sortOrder: seq,
    startAt: null,
    dueAt: null,
    remindAt: null,
    remindedAt: null,
    completedAt: null,
    createdAt: new Date(2026, 11, 1, 10, seq),
    updatedAt: new Date(2026, 11, 1),
    deletedAt: null,
    changedAt: new Date(2026, 11, 1),
    ...over,
  } as Task
}

describe('weekDays', () => {
  it('domingo a sábado da semana da data', () => {
    const days = weekDays(now).map((d) => toDateInputValue(d))
    expect(days).toEqual([
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ])
  })
})

describe('rescheduleTo', () => {
  it('tarefa sem data ganha prazo no dia, ao meio-dia', () => {
    const patch = rescheduleTo(task({}), new Date(2026, 11, 20, 8))!
    expect(toDateInputValue(patch.dueAt)).toBe('2026-12-20')
    expect(patch.dueAt.getHours()).toBe(12)
    expect(patch).not.toHaveProperty('startAt')
  })

  it('o início anda junto com o prazo (mesma duração)', () => {
    const t = task({ startAt: new Date(2026, 11, 8, 12), dueAt: new Date(2026, 11, 10, 12) })
    const patch = rescheduleTo(t, new Date(2026, 11, 15, 12))!
    expect(toDateInputValue(patch.dueAt)).toBe('2026-12-15')
    expect(toDateInputValue(patch.startAt!)).toBe('2026-12-13')
  })

  it('soltar no mesmo dia não muda nada', () => {
    expect(rescheduleTo(task({ dueAt: new Date(2026, 11, 10, 12) }), new Date(2026, 11, 10, 9))).toBeNull()
  })
})

describe('agendaGroups', () => {
  it('atrasadas primeiro, depois um grupo por dia dentro do horizonte; só em aberto', () => {
    const tasks = [
      task({ title: 'atrasada', dueAt: new Date(2026, 11, 8, 12) }),
      task({ title: 'hoje', dueAt: new Date(2026, 11, 10, 12) }),
      task({ title: 'hoje urgente', dueAt: new Date(2026, 11, 10, 12), priority: 4 }),
      task({ title: 'amanhã', dueAt: new Date(2026, 11, 11, 12) }),
      task({ title: 'quarta', dueAt: new Date(2026, 11, 16, 12) }),
      task({ title: 'longe', dueAt: new Date(2027, 0, 30, 12) }),
      task({ title: 'feita', dueAt: new Date(2026, 11, 10, 12), status: 'done' }),
      task({ title: 'sem data' }),
    ]
    const groups = agendaGroups(tasks, now, 14)
    expect(groups.map((g) => [g.label, g.tone, g.tasks.map((t) => t.title)])).toEqual([
      ['Atrasadas', 'overdue', ['atrasada']],
      ['Hoje', 'today', ['hoje urgente', 'hoje']],
      ['Amanhã', 'default', ['amanhã']],
      ['quarta, 16 dez', 'default', ['quarta']],
    ])
  })
})

describe('unscheduledTasks', () => {
  it('em aberto e sem prazo, mais prioritárias primeiro', () => {
    const tasks = [
      task({ title: 'baixa', priority: 1 }),
      task({ title: 'alta', priority: 3 }),
      task({ title: 'feita', status: 'done' }),
      task({ title: 'com data', dueAt: new Date(2026, 11, 12, 12) }),
    ]
    expect(unscheduledTasks(tasks).map((t) => t.title)).toEqual(['alta', 'baixa'])
  })
})

describe('dayLabel', () => {
  it('dia da semana sem "-feira" e data curta', () => {
    expect(dayLabel(new Date(2026, 11, 23, 12))).toBe('quarta, 23 dez')
    expect(dayLabel(new Date(2026, 11, 26, 12))).toBe('sábado, 26 dez')
  })
})
