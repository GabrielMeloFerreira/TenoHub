import { describe, expect, it } from 'vitest'

import {
  dueReminders,
  formatReminderTime,
  fromDateTimeLocal,
  isReminderPending,
  reminderPresets,
  toDateTimeLocal,
} from './model'

// Terça, 15 de dezembro de 2026, 10:30 (hora local).
const NOW = new Date(2026, 11, 15, 10, 30)
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000)

describe('pendente / vencido', () => {
  it('sem horário não há lembrete', () => {
    expect(isReminderPending({ remindAt: null, remindedAt: null })).toBe(false)
  })

  it('avisado depois do horário = não pendente; horário novo vale de novo', () => {
    expect(isReminderPending({ remindAt: minutes(-10), remindedAt: minutes(-9) })).toBe(false)
    expect(isReminderPending({ remindAt: minutes(30), remindedAt: minutes(-9) })).toBe(true)
  })

  it('dueReminders: só vencidos, sem excluídos e sem tarefas concluídas, em ordem', () => {
    const due = dueReminders(
      [
        { id: 'n1', title: 'Nota', preview: 'texto da nota', remindAt: minutes(-5), remindedAt: null },
        { id: 'n2', title: 'Futuro', remindAt: minutes(5), remindedAt: null },
        { id: 'n3', title: 'Lixeira', remindAt: minutes(-5), remindedAt: null, deletedAt: NOW },
      ],
      [
        { id: 't1', title: 'Pagar', status: 'todo', dueAt: NOW, remindAt: minutes(-20), remindedAt: null },
        { id: 't2', title: 'Feita', status: 'done', dueAt: null, remindAt: minutes(-20), remindedAt: null },
      ],
      NOW
    )
    expect(due.map((d) => d.id)).toEqual(['t1', 'n1'])
    expect(due[0]).toMatchObject({ kind: 'task', title: 'Lembrete: Pagar', body: 'Prazo: Hoje', url: '/?tarefa=t1' })
    expect(due[1]).toMatchObject({ kind: 'note', title: 'Lembrete: Nota', body: 'texto da nota', url: '/?nota=n1' })
  })
})

describe('atalhos e formatação', () => {
  it('atalhos de uma terça de manhã', () => {
    const presets = reminderPresets(NOW)
    expect(presets.map((p) => p.id)).toEqual(['hour', 'evening', 'tomorrow', 'monday'])
    expect(presets.find((p) => p.id === 'monday')!.date).toEqual(new Date(2026, 11, 21, 9, 0))
    expect(presets.find((p) => p.id === 'tomorrow')!.date).toEqual(new Date(2026, 11, 16, 9, 0))
  })

  it('à noite não oferece "hoje às 18:00"; no domingo, segunda = amanhã (sem repetir)', () => {
    expect(reminderPresets(new Date(2026, 11, 15, 17, 30)).map((p) => p.id)).toEqual(['hour', 'tomorrow', 'monday'])
    expect(reminderPresets(new Date(2026, 11, 20, 10, 0)).map((p) => p.id)).toEqual(['hour', 'evening', 'tomorrow'])
  })

  it('formatação relativa', () => {
    expect(formatReminderTime(new Date(2026, 11, 15, 18, 0), NOW)).toBe('Hoje, 18:00')
    expect(formatReminderTime(new Date(2026, 11, 16, 9, 5), NOW)).toBe('Amanhã, 9:05')
    expect(formatReminderTime(new Date(2026, 11, 21, 9, 0), NOW)).toBe('seg, 21 dez, 9:00')
    expect(formatReminderTime(new Date(2027, 0, 4, 9, 0), NOW)).toBe('seg, 4 jan 2027, 9:00')
  })

  it('datetime-local ida e volta', () => {
    const d = new Date(2026, 11, 21, 9, 7)
    expect(toDateTimeLocal(d)).toBe('2026-12-21T09:07')
    expect(fromDateTimeLocal('2026-12-21T09:07')).toEqual(d)
    expect(fromDateTimeLocal('lixo')).toBeNull()
  })
})
