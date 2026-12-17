'use client'

import { Check } from 'lucide-react'

import { formatBRL, monthlyEquivalentCents, PRO_PERKS } from '@/features/pro/catalog'
import type { PlanInfo } from '@/lib/plan'

/** Cartão do plano Pro (configurações). Leva à tela do Pro, onde fica a assinatura. */
export default function ProCard({ plan, onOpenPro }: { plan: PlanInfo; onOpenPro: () => void }) {
  const isPro = plan.tier === 'pro'
  return (
    <div
      id="pro"
      className="relative overflow-hidden rounded-xl bg-[linear-gradient(160deg,var(--primary),#9a3f18)] p-5 text-white shadow-md"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_100%_0%,rgba(255,255,255,.22),transparent_60%)]" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-serif text-2xl leading-tight">
            Tenohub <em>Pro</em>
          </h3>
          <p className="mt-1 text-sm text-white/85">
            {isPro
              ? plan.trialDaysLeft !== null
                ? `Você está no teste do Pro · ${plan.trialDaysLeft} ${plan.trialDaysLeft === 1 ? 'dia restante' : 'dias restantes'}`
                : plan.courtesy
                  ? `Você é Pro por cortesia${plan.courtesy.until ? ` até ${new Date(plan.courtesy.until).toLocaleDateString('pt-BR')}` : ''}. Aproveite!`
                  : 'Você é Pro. Obrigado por apoiar o Tenohub!'
              : 'Deixe o Tenohub com a sua cara.'}
          </p>
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {PRO_PERKS.map((p) => (
              <li key={p} className="flex items-center gap-2">
                <Check size={14} className="shrink-0" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col items-end gap-1">
          {!isPro && (
            <span className="text-sm">
              a partir de <strong className="text-xl">{formatBRL(monthlyEquivalentCents('yearly'))}</strong>/mês
            </span>
          )}
          <button
            type="button"
            onClick={onOpenPro}
            className="rounded-md bg-white/95 px-3 py-1.5 text-sm font-semibold text-[#6b2f0f] hover:bg-white"
          >
            {isPro ? 'Ver meu plano' : 'Ver planos'}
          </button>
        </div>
      </div>
    </div>
  )
}
