import { describe, expect, it } from 'vitest'

import {
  advanceRecurringTask,
  dayKey,
  describeRecurrence,
  nextOccurrence,
  nextReminderAt,
  occurrencesBetween,
  presetOf,
  presetRecurrence,
  type Recurrence,
} from './recurrence'

const keys = (dates: Date[]) => dates.map(dayKey)
const d = (y: number, m: number, day: number, h = 12, min = 0) => new Date(y, m - 1, day, h, min)

describe('ocorrências', () => {
  it('todo dia e a cada 3 dias, mantendo a hora', () => {
    const start = d(2026, 12, 10, 9, 30)
    const daily = occurrencesBetween(start, { freq: 'daily', interval: 1 }, d(2026, 12, 12), d(2026, 12, 14))
    expect(keys(daily)).toEqual(['2026-12-12', '2026-12-13', '2026-12-14'])
    expect([daily[0].getHours(), daily[0].getMinutes()]).toEqual([9, 30])
    expect(keys(occurrencesBetween(start, { freq: 'daily', interval: 3 }, start, d(2026, 12, 20)))).toEqual([
      '2026-12-10',
      '2026-12-13',
      '2026-12-16',
      '2026-12-19',
    ])
  })

  it('semanal em vários dias, a cada 2 semanas', () => {
    const start = d(2026, 12, 7) // segunda
    const rule: Recurrence = { freq: 'weekly', interval: 2, weekdays: [1, 3] }
    expect(keys(occurrencesBetween(start, rule, start, d(2026, 12, 31)))).toEqual([
      '2026-12-07',
      '2026-12-09',
      '2026-12-21',
      '2026-12-23',
    ])
  })

  it('dias úteis pulam o fim de semana', () => {
    const rule = presetRecurrence('workdays', d(2026, 12, 11))
    expect(keys(occurrencesBetween(d(2026, 12, 11), rule, d(2026, 12, 11), d(2026, 12, 15)))).toEqual([
      '2026-12-11',
      '2026-12-14',
      '2026-12-15',
    ])
  })

  it('mensal no dia 31 cai no último dia dos meses curtos (sem escorregar depois)', () => {
    const start = d(2027, 1, 31)
    const rule = presetRecurrence('monthly', start)
    expect(keys(occurrencesBetween(start, rule, start, d(2027, 4, 30)))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('anual em 29/fev vira 28/fev nos anos comuns', () => {
    const start = d(2028, 2, 29)
    const rule = presetRecurrence('yearly', start)
    expect(keys(occurrencesBetween(start, rule, start, d(2032, 12, 31)))).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ])
  })

  it('respeita "até", "N vezes" e datas puladas', () => {
    const start = d(2026, 12, 1)
    expect(keys(occurrencesBetween(start, { freq: 'daily', interval: 1, until: '2026-12-03' }, start, d(2026, 12, 31)))).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ])
    expect(occurrencesBetween(start, { freq: 'weekly', interval: 1, count: 3 }, start, d(2027, 12, 31))).toHaveLength(3)
    expect(
      keys(occurrencesBetween(start, { freq: 'daily', interval: 1, exdates: ['2026-12-02'] }, start, d(2026, 12, 3)))
    ).toEqual(['2026-12-01', '2026-12-03'])
  })

  it('próxima ocorrência e fim da série', () => {
    const start = d(2026, 12, 1, 9)
    expect(dayKey(nextOccurrence(start, { freq: 'weekly', interval: 1 }, d(2026, 12, 1, 10))!)).toBe('2026-12-08')
    expect(nextOccurrence(start, { freq: 'daily', interval: 1, count: 2 }, d(2026, 12, 2, 10))).toBeNull()
  })
})

describe('lembrete de evento que repete', () => {
  it('passa para a próxima repetição com a mesma antecedência', () => {
    const start = d(2026, 12, 7, 15) // seg 15h, toda semana
    const rule: Recurrence = { freq: 'weekly', interval: 1 }
    const next = nextReminderAt(start, rule, d(2026, 12, 14, 14, 50)) // tocou 10 min antes da 2ª
    expect(next).toEqual(d(2026, 12, 21, 14, 50))
    // "1 dia antes" de um evento semanal
    expect(nextReminderAt(start, rule, d(2026, 12, 13, 15))).toEqual(d(2026, 12, 20, 15))
    // série acabou
    expect(nextReminderAt(start, { ...rule, count: 2 }, d(2026, 12, 14, 14, 50))).toBeNull()
  })
})

describe('textos e atalhos', () => {
  const start = d(2026, 12, 17) // quinta
  it.each([
    [{ freq: 'daily', interval: 1 }, 'Todo dia'],
    [{ freq: 'daily', interval: 2 }, 'A cada 2 dias'],
    [{ freq: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] }, 'Dias úteis (seg a sex)'],
    [{ freq: 'weekly', interval: 1 }, 'Toda semana (qui)'],
    [{ freq: 'weekly', interval: 2, weekdays: [1, 3] }, 'A cada 2 semanas (seg, qua)'],
    [{ freq: 'monthly', interval: 1, day: 10 }, 'Todo mês no dia 10'],
    [{ freq: 'yearly', interval: 1 }, 'Todo ano em 17 dez'],
    [{ freq: 'daily', interval: 1, until: '2027-01-31' }, 'Todo dia · até 31 jan 2027'],
    [{ freq: 'weekly', interval: 1, count: 5 }, 'Toda semana (qui) · 5 vezes'],
  ] as [Recurrence, string][])('%j → %s', (rule, text) => {
    expect(describeRecurrence(rule, start)).toBe(text)
  })

  it('reconhece os atalhos e o que é personalizado', () => {
    expect(presetOf(presetRecurrence('weekly', start), start)).toBe('weekly')
    expect(presetOf(presetRecurrence('workdays', start), start)).toBe('workdays')
    expect(presetOf({ freq: 'weekly', interval: 2 }, start)).toBeNull()
    expect(presetOf(null, start)).toBeNull()
  })
})

describe('concluir tarefa que repete', () => {
  const now = d(2026, 12, 17, 18)
  const base = {
    startAt: null,
    remindAt: null,
    checklist: [{ id: 'a', text: 'x', done: true }],
  }

  it('vai para a próxima data, com início e lembrete juntos e checklist zerado', () => {
    const next = advanceRecurringTask(
      {
        ...base,
        dueAt: d(2026, 12, 17),
        startAt: d(2026, 12, 15),
        remindAt: d(2026, 12, 17, 9),
        recurrence: { freq: 'weekly', interval: 1 },
      },
      now
    )!
    expect(dayKey(next.dueAt)).toBe('2026-12-24')
    expect(dayKey(next.startAt!)).toBe('2026-12-22')
    expect(next.remindAt).toEqual(d(2026, 12, 24, 9))
    expect(next.checklist[0].done).toBe(false)
    expect(next.completedAt).toBe(now)
  })

  it('atrasada: feita hoje, a próxima é depois de hoje (nem no passado, nem hoje de novo)', () => {
    const daily = advanceRecurringTask({ ...base, dueAt: d(2026, 12, 10), recurrence: { freq: 'daily', interval: 1 } }, now)!
    expect(dayKey(daily.dueAt)).toBe('2026-12-18')
    // A cada 2 dias a partir do dia 15: 17 seria hoje, então 19.
    const everyOther = advanceRecurringTask({ ...base, dueAt: d(2026, 12, 15), recurrence: { freq: 'daily', interval: 2 } }, now)!
    expect(dayKey(everyOther.dueAt)).toBe('2026-12-19')
    // Toda semana, atrasada uma semana: a próxima quinta.
    const weekly = advanceRecurringTask({ ...base, dueAt: d(2026, 12, 10), recurrence: { freq: 'weekly', interval: 1 } }, now)!
    expect(dayKey(weekly.dueAt)).toBe('2026-12-24')
  })

  it('"N vezes" conta para baixo e termina na última', () => {
    const rule: Recurrence = { freq: 'daily', interval: 1, count: 2 }
    const next = advanceRecurringTask({ ...base, dueAt: d(2026, 12, 17), recurrence: rule }, now)!
    expect(next.recurrence.count).toBe(1)
    expect(advanceRecurringTask({ ...base, dueAt: next.dueAt, recurrence: next.recurrence }, now)).toBeNull()
  })

  it('"até" uma data: depois dela, conclui de vez', () => {
    expect(
      advanceRecurringTask({ ...base, dueAt: d(2026, 12, 17), recurrence: { freq: 'daily', interval: 1, until: '2026-12-17' } }, now)
    ).toBeNull()
  })
})
