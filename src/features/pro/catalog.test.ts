import { describe, expect, it } from 'vitest'

import {
  checkoutSchema,
  formatBRL,
  monthlyEquivalentCents,
  PLAN_COMPARISON,
  PRO_PRICES,
  yearlyDiscountPercent,
  yearlySavingsCents,
} from './catalog'

// O Intl usa espaço não separável depois do "R$".
const brl = (cents: number) => formatBRL(cents).replace(/\s/g, ' ')

describe('preços do Pro', () => {
  it('formata em reais, sem centavos quando o valor é redondo', () => {
    expect(brl(1900)).toBe('R$ 19')
    expect(brl(19000)).toBe('R$ 190')
    expect(brl(1583)).toBe('R$ 15,83')
    expect(brl(123456)).toBe('R$ 1.234,56')
  })

  it('o anual sai mais barato por mês que o mensal', () => {
    expect(monthlyEquivalentCents('monthly')).toBe(PRO_PRICES.monthly.totalCents)
    expect(monthlyEquivalentCents('yearly')).toBeLessThan(PRO_PRICES.monthly.totalCents)
    expect(yearlySavingsCents()).toBeGreaterThan(0)
  })

  it('R$ 29,99 por mês; anual com 10% de desconto (R$ 26,99/mês)', () => {
    expect(brl(PRO_PRICES.monthly.totalCents)).toBe('R$ 29,99')
    expect(brl(PRO_PRICES.yearly.totalCents)).toBe('R$ 323,88')
    expect(brl(monthlyEquivalentCents('yearly'))).toBe('R$ 26,99')
    expect(yearlyDiscountPercent()).toBe(10)
    expect(brl(yearlySavingsCents())).toBe('R$ 36')
  })

  it('a tabela de comparação não repete recurso', () => {
    const names = PLAN_COMPARISON.map((r) => r.feature)
    expect(new Set(names).size).toBe(names.length)
  })
})

describe('checkoutSchema', () => {
  it('aceita plano e forma de pagamento conhecidos', () => {
    expect(checkoutSchema.safeParse({ cycle: 'yearly', method: 'pix' }).success).toBe(true)
  })

  it('recusa valores desconhecidos com mensagem em português', () => {
    const cycle = checkoutSchema.safeParse({ cycle: 'weekly', method: 'card' })
    expect(cycle.success).toBe(false)
    expect(cycle.error?.issues[0]?.message).toBe('Plano inválido.')

    const method = checkoutSchema.safeParse({ cycle: 'monthly', method: 'boleto' })
    expect(method.error?.issues[0]?.message).toBe('Forma de pagamento inválida.')
  })
})
