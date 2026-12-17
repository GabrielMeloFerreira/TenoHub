import { z } from 'zod'

import { THEMES } from '@/features/appearance/catalog'
import { FREE_AUTOMATION_LIMIT } from '@/features/tasks/automations'

/*
 * Planos, preços e recursos do Tenohub Pro. Compartilhado entre a tela de assinatura e o
 * servidor (validação do checkout). Valores em centavos de real: mude os preços aqui.
 */

export const BILLING_CYCLES = ['monthly', 'yearly'] as const
export type BillingCycle = (typeof BILLING_CYCLES)[number]

export const PRO_PRICES: Record<BillingCycle, { label: string; totalCents: number; months: number }> = {
  monthly: { label: 'Mensal', totalCents: 2999, months: 1 },
  // 10% de desconto: R$ 26,99 por mês, cobrados de uma vez.
  yearly: { label: 'Anual', totalCents: 32388, months: 12 },
}

export const PAYMENT_METHODS = ['card', 'pix'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  card: 'Cartão de crédito',
  pix: 'Pix',
}

export const checkoutSchema = z.object({
  cycle: z.enum(BILLING_CYCLES, { error: 'Plano inválido.' }),
  method: z.enum(PAYMENT_METHODS, { error: 'Forma de pagamento inválida.' }),
})

export type CheckoutInput = z.infer<typeof checkoutSchema>

/** "R$ 19" para valores redondos, "R$ 15,83" quando há centavos. */
export function formatBRL(cents: number): string {
  const digits = cents % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100)
}

/** Quanto o plano sai por mês (o anual dividido por 12). */
export function monthlyEquivalentCents(cycle: BillingCycle): number {
  const { totalCents, months } = PRO_PRICES[cycle]
  return Math.round(totalCents / months)
}

/** Economia do anual em relação a 12 meses do mensal, em centavos. */
export function yearlySavingsCents(): number {
  return PRO_PRICES.monthly.totalCents * 12 - PRO_PRICES.yearly.totalCents
}

/** Desconto do anual sobre 12 meses do mensal, em % inteiro (ex.: 10). */
export function yearlyDiscountPercent(): number {
  return Math.round((yearlySavingsCents() / (PRO_PRICES.monthly.totalCents * 12)) * 100)
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

const PRO_THEME_COUNT = THEMES.filter((t) => t.tier === 'pro').length
const FREE_THEME_NAMES = joinNames(THEMES.filter((t) => t.tier === 'free').map((t) => t.name))

/** O que o Pro dá a mais (cartão nas configurações e topo da tela do Pro). */
export const PRO_PERKS = [
  `${PRO_THEME_COUNT} temas de cor com gradiente`,
  'Cor de destaque personalizada',
  'Automações ilimitadas',
  'Novos recursos Pro primeiro',
] as const

/** Tabela "Grátis × Pro". `true`/`false` = tem/não tem; texto = limite. */
export const PLAN_COMPARISON: { feature: string; free: boolean | string; pro: boolean | string }[] = [
  { feature: 'Notas, pastas, tags e tarefas', free: 'Ilimitadas', pro: 'Ilimitadas' },
  { feature: 'Uso offline e sincronização entre aparelhos', free: true, pro: true },
  { feature: 'Tarefas em lista, quadro, cronograma e calendário', free: true, pro: true },
  { feature: `Temas ${FREE_THEME_NAMES}`, free: true, pro: true },
  { feature: `${PRO_THEME_COUNT} temas de cor com gradiente`, free: false, pro: true },
  { feature: 'Cor de destaque personalizada', free: false, pro: true },
  { feature: 'Automações ativas', free: `Até ${FREE_AUTOMATION_LIMIT}`, pro: 'Ilimitadas' },
]
