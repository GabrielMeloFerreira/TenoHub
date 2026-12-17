import { describe, expect, it } from 'vitest'

import {
  agendaGroups,
  compareEvents,
  dayLabel,
  eventDayKeys,
  expandEvents,
  ghostTasks,
  rescheduleEventTo,
  rescheduleTo,
  unscheduledTasks,
  weekDays,
} from './calendar-model'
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
    kind: 'task',
    allDay: false,
    location: '',
    recurrence: null,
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

describe('eventos', () => {
  const ev = (over: Partial<Task>) => task({ kind: 'event', ...over })

  it('ocupam do dia do início ao do fim', () => {
    const e = ev({ startAt: new Date(2026, 11, 30, 12), dueAt: new Date(2027, 0, 2, 12), allDay: true })
    expect(eventDayKeys(e)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(eventDayKeys(ev({ startAt: new Date(2026, 11, 10, 14), dueAt: new Date(2026, 11, 10, 15) }))).toEqual(['2026-12-10'])
  })

  it('remarcar mantém a hora e a duração', () => {
    const e = ev({ startAt: new Date(2026, 11, 10, 14, 30), dueAt: new Date(2026, 11, 10, 16) })
    const patch = rescheduleEventTo(e, new Date(2026, 11, 12, 12))!
    expect([patch.startAt.getDate(), patch.startAt.getHours(), patch.startAt.getMinutes()]).toEqual([12, 14, 30])
    expect([patch.dueAt.getDate(), patch.dueAt.getHours()]).toEqual([12, 16])
    expect(rescheduleEventTo(e, new Date(2026, 11, 10, 8))).toBeNull()
  })

  it('dia inteiro primeiro, depois pela hora', () => {
    const list = [
      ev({ title: '15h', startAt: new Date(2026, 11, 10, 15) }),
      ev({ title: 'dia todo', startAt: new Date(2026, 11, 10, 12), allDay: true }),
      ev({ title: '9h', startAt: new Date(2026, 11, 10, 9) }),
    ].sort(compareEvents)
    expect(list.map((e) => e.title)).toEqual(['dia todo', '9h', '15h'])
  })

  it('na agenda: nunca atrasados; o passado some, o que ainda acontece aparece', () => {
    const groups = agendaGroups(
      [task({ title: 'atrasada', dueAt: new Date(2026, 11, 8, 12) })],
      now,
      14,
      [
        ev({ title: 'ontem', startAt: new Date(2026, 11, 9, 10), dueAt: new Date(2026, 11, 9, 11) }),
        ev({ title: 'viagem', startAt: new Date(2026, 11, 8, 12), dueAt: new Date(2026, 11, 12, 12), allDay: true }),
        ev({ title: 'sábado', startAt: new Date(2026, 11, 12, 20), dueAt: new Date(2026, 11, 12, 22) }),
      ]
    )
    expect(groups.map((g) => [g.label, g.tasks.map((t) => t.title), g.events.map((e) => e.title)])).toEqual([
      ['Atrasadas', ['atrasada'], []],
      ['Hoje', [], ['viagem']],
      ['sábado, 12 dez', [], ['sábado']],
    ])
  })
})

describe('repetição no calendário', () => {
  it('evento que repete vira um item por dia, com o mesmo horário e duração', () => {
    const e = task({
      kind: 'event',
      startAt: new Date(2026, 11, 7, 15),
      dueAt: new Date(2026, 11, 7, 16, 30),
      recurrence: { freq: 'weekly', interval: 1, exdates: ['2026-12-21'] },
    })
    const items = expandEvents([e], new Date(2026, 11, 1), new Date(2026, 11, 31))
    expect(items.map((i) => i.occurrence)).toEqual(['2026-12-07', '2026-12-14', '2026-12-28'])
    expect(toDateInputValue(items[1].startAt!)).toBe('2026-12-14')
    expect(items[1].dueAt).toEqual(new Date(2026, 11, 14, 16, 30))
  })

  it('tarefa que repete mostra as próximas datas (sem a atual)', () => {
    const t = task({ dueAt: new Date(2026, 11, 10, 12), recurrence: { freq: 'weekly', interval: 1 } })
    expect(ghostTasks([t], new Date(2026, 11, 31)).map((g) => g.occurrence)).toEqual(['2026-12-17', '2026-12-24', '2026-12-31'])
    expect(ghostTasks([{ ...t, status: 'done' }], new Date(2026, 11, 31))).toEqual([])
  })
})
