/** Plano do usuário (compartilhado entre servidor e cliente). */
export type PlanInfo = {
  tier: 'free' | 'pro'
  /** Em teste grátis do Pro: dias que faltam. */
  trialDaysLeft: number | null
  /** Pro de cortesia (liberado pelo dono, sem pagamento). `until` null: não expira. */
  courtesy: { until: Date | null } | null
}

/** Cobrança do Pro (tela do Pro). */
export type BillingInfo = {
  /** Pagamento online configurado no servidor (Stripe). */
  enabled: boolean
  /** Como o Pro atual foi pago: assinatura no cartão ou período no Pix (null: teste, manual ou nada). */
  method: 'card' | 'pix' | null
  /** Cartão: próxima renovação. Pix: até quando o período pago vale. */
  periodEnd: Date | null
}
