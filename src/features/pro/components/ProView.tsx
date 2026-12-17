'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, CreditCard, ExternalLink, Info, Lock, Minus, QrCode, ShieldCheck, Sparkles, X } from 'lucide-react'

import ProBadge from '@/features/appearance/components/ProBadge'
import type { BillingInfo, PlanInfo } from '@/lib/plan'
import { cn } from '@/lib/utils'
import {
  BILLING_CYCLES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  PLAN_COMPARISON,
  PRO_PERKS,
  PRO_PRICES,
  formatBRL,
  monthlyEquivalentCents,
  yearlyDiscountPercent,
  yearlySavingsCents,
  type BillingCycle,
  type PaymentMethod,
} from '../catalog'
import { openBillingPortal, startCheckout } from '../server/actions'

export type CheckoutReturn = 'sucesso' | 'cancelado'

interface ProViewProps {
  plan: PlanInfo
  billing: BillingInfo
  /** Voltando da página de pagamento do Stripe (?checkout=…). */
  checkoutReturn?: CheckoutReturn | null
  onDismissCheckoutReturn?: () => void
  /** Leva às configurações, onde dá para ver os temas Pro em prévia. */
  onTryThemes: () => void
}

const longDate = (date: Date) =>
  new Date(date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

/**
 * Tela do Tenohub Pro: escolha do plano, forma de pagamento e resumo. O pagamento é na
 * página do Stripe (startCheckout); a volta cai aqui com ?checkout=sucesso|cancelado.
 */
export default function ProView({ plan, billing, checkoutReturn, onDismissCheckoutReturn, onTryThemes }: ProViewProps) {
  const paying = plan.tier === 'pro' && plan.trialDaysLeft === null && !plan.courtesy
  const trialing = plan.tier === 'pro' && plan.trialDaysLeft !== null

  return (
    <div className="@container min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
        <Hero />

        {checkoutReturn && (
          <CheckoutReturnBanner status={checkoutReturn} paying={paying} onDismiss={onDismissCheckoutReturn} />
        )}

        {plan.courtesy ? (
          <>
            <StatusCard
              title="Você é Pro · cortesia"
              text={
                plan.courtesy.until
                  ? `Seu Pro foi liberado de presente até ${longDate(plan.courtesy.until)}. Para continuar depois disso, é só assinar abaixo.`
                  : 'Seu Pro foi liberado de presente e não expira. Todos os recursos Pro estão liberados, sem pagar nada.'
              }
            />
            {plan.courtesy.until && <Checkout enabled={billing.enabled} />}
          </>
        ) : paying ? (
          billing.method === 'card' ? (
            <StatusCard
              title="Você é Pro"
              text={`Assinatura no cartão${billing.periodEnd ? `, renova em ${longDate(billing.periodEnd)}` : ''}. Obrigado por apoiar o Tenohub!`}
            >
              <ManageButton />
            </StatusCard>
          ) : billing.method === 'pix' ? (
            <>
              <StatusCard
                title="Você é Pro"
                text={`Pago com Pix${billing.periodEnd ? `, vale até ${longDate(billing.periodEnd)}` : ''}. Para continuar depois disso, pague outro período: ele soma ao que falta.`}
              />
              <Checkout enabled={billing.enabled} onlyPix />
            </>
          ) : (
            <StatusCard title="Você é Pro" text="Obrigado por apoiar o Tenohub! Todos os recursos Pro estão liberados." />
          )
        ) : (
          <>
            {trialing && (
              <StatusCard
                title={`Você está no teste do Pro · ${plan.trialDaysLeft} ${plan.trialDaysLeft === 1 ? 'dia restante' : 'dias restantes'}`}
                text="Assine para continuar com os recursos Pro quando o teste acabar."
              />
            )}
            <Checkout enabled={billing.enabled} />
          </>
        )}

        <Comparison />

        {plan.tier !== 'pro' && (
          <p className="mt-4 text-sm text-muted-foreground">
            Quer ver antes de assinar?{' '}
            <button type="button" onClick={onTryThemes} className="font-medium text-primary underline-offset-2 hover:underline">
              Experimente os temas Pro em prévia
            </button>{' '}
            nas Configurações.
          </p>
        )}
      </div>
    </div>
  )
}

function Hero() {
  return (
    <header className="relative overflow-hidden rounded-2xl bg-[linear-gradient(160deg,var(--primary),#9a3f18)] px-6 py-8 text-white shadow-md md:px-10 md:py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_70%_at_100%_0%,rgba(255,255,255,.24),transparent_60%)]" />
      <div className="relative">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-white/80 uppercase">
          <Sparkles size={14} /> Tenohub Pro
        </p>
        <h2 className="mt-2 font-serif text-3xl leading-tight md:text-4xl">
          Deixe o Tenohub com a <em>sua</em> cara.
        </h2>
        <p className="mt-2 max-w-xl text-sm text-white/85 md:text-base">
          Temas com gradiente, cor de destaque do seu jeito e automações sem limite. Notas e tarefas continuam
          ilimitadas em qualquer plano.
        </p>
        <ul className="mt-5 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {PRO_PERKS.map((perk) => (
            <li key={perk} className="flex items-center gap-2">
              <Check size={14} className="shrink-0" />
              {perk}
            </li>
          ))}
        </ul>
      </div>
    </header>
  )
}

function StatusCard({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div role="status" className="mt-6 flex flex-wrap items-start gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
      <ProBadge className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  )
}

/** Portal de cobrança do Stripe (trocar cartão, faturas, cancelar). */
function ManageButton() {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null)
            try {
              const result = await openBillingPortal()
              if (result.ok) window.location.assign(result.url)
              else setError(result.message)
            } catch {
              setError('Não foi possível falar com o servidor.')
            }
          })
        }
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-60"
      >
        <ExternalLink size={13} />
        {pending ? 'Abrindo…' : 'Gerenciar assinatura'}
      </button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

/**
 * Volta do Stripe. Sucesso: o webhook pode levar alguns segundos (no Pix, até o banco
 * confirmar), então recarrega o plano do servidor algumas vezes até virar Pro.
 */
function CheckoutReturnBanner({
  status,
  paying,
  onDismiss,
}: {
  status: CheckoutReturn
  paying: boolean
  onDismiss?: () => void
}) {
  const router = useRouter()
  const [attempts, setAttempts] = useState(0)
  const waiting = status === 'sucesso' && !paying && attempts < 15

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => {
      router.refresh()
      setAttempts((n) => n + 1)
    }, 3000)
    return () => clearTimeout(timer)
  }, [waiting, attempts, router])

  const [title, text] =
    status === 'cancelado'
      ? ['Pagamento cancelado', 'Nada foi cobrado. Você pode tentar de novo quando quiser.']
      : paying
        ? ['Pronto, você é Pro! 🎉', 'Os temas Pro, a cor de destaque e as automações ilimitadas já estão liberados.']
        : waiting
          ? ['Pagamento recebido, liberando o Pro…', 'Isso leva alguns segundos (no Pix, até o banco confirmar).']
          : ['Ainda confirmando o pagamento', 'Assim que o Stripe confirmar, o Pro é liberado — pode fechar esta tela. Se demorar, fale com a gente.']

  return (
    <div
      role="status"
      className={cn(
        'mt-6 flex animate-rise items-start gap-3 rounded-xl border p-4 text-sm',
        status === 'cancelado' ? 'border-border bg-muted/40' : 'border-emerald-500/40 bg-emerald-500/5'
      )}
    >
      {status === 'sucesso' && !paying && waiting ? (
        <span className="mt-1 size-3 shrink-0 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
      ) : status === 'cancelado' ? (
        <Info size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
      ) : (
        <Check size={16} className="mt-0.5 shrink-0 text-emerald-500" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-muted-foreground">{text}</p>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Fechar aviso" className="rounded p-0.5 text-muted-foreground hover:text-foreground">
          <X size={14} />
        </button>
      )}
    </div>
  )
}

/** Cartão de opção com um radio nativo escondido (teclado e leitor de tela funcionam). */
function OptionCard({
  name,
  value,
  checked,
  onSelect,
  children,
}: {
  name: string
  value: string
  checked: boolean
  onSelect: () => void
  children: React.ReactNode
}) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
        checked ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50'
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} className="sr-only" />
      {checked && (
        <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check size={12} strokeWidth={3} />
        </span>
      )}
      {children}
    </label>
  )
}

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <legend className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
      <span className="flex size-5 items-center justify-center rounded-full bg-muted text-xs">{n}</span>
      {children}
    </legend>
  )
}

const METHOD_INFO: Record<PaymentMethod, { icon: typeof CreditCard; hint: string; form: string }> = {
  card: {
    icon: CreditCard,
    hint: 'Renova automaticamente',
    form: 'Você vai para a página segura do Stripe para informar o cartão. A assinatura renova sozinha; cancele quando quiser em "Gerenciar assinatura".',
  },
  pix: {
    icon: QrCode,
    hint: 'Pague pelo app do banco',
    form: 'Você vai para a página segura do Stripe com o QR Code e o copia e cola. O Pix vale pelo período escolhido, sem renovação automática: perto do fim, é só pagar outro.',
  },
}

function Checkout({ enabled, onlyPix = false }: { enabled: boolean; onlyPix?: boolean }) {
  const [cycle, setCycle] = useState<BillingCycle>('yearly')
  const [method, setMethod] = useState<PaymentMethod>(onlyPix ? 'pix' : 'card')
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const price = PRO_PRICES[cycle]
  const discount = yearlyDiscountPercent()

  function choose<T>(set: (v: T) => void, value: T) {
    set(value)
    setNotice(null)
  }

  function handleSubscribe() {
    setNotice(null)
    startTransition(async () => {
      try {
        const result = await startCheckout({ cycle, method })
        // Página de pagamento do Stripe; a volta cai em /?tela=pro&checkout=…
        if (result.ok) window.location.assign(result.url)
        else setNotice(result.message)
      } catch {
        setNotice('Não foi possível falar com o servidor. Verifique a conexão e tente de novo.')
      }
    })
  }

  return (
    <div className="mt-8 grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-8">
        <fieldset>
          <StepTitle n={1}>Escolha o plano</StepTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {BILLING_CYCLES.map((c) => {
              const p = PRO_PRICES[c]
              return (
                <OptionCard key={c} name="cycle" value={c} checked={cycle === c} onSelect={() => choose(setCycle, c)}>
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {p.label}
                    {c === 'yearly' && discount > 0 && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                        {discount}% de desconto
                      </span>
                    )}
                  </span>
                  <span className="text-2xl font-semibold text-foreground">
                    {formatBRL(p.totalCents)}
                    <span className="text-sm font-normal text-muted-foreground">/{c === 'monthly' ? 'mês' : 'ano'}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {c === 'yearly' ? `Equivale a ${formatBRL(monthlyEquivalentCents(c))}/mês` : 'Cobrado todo mês'}
                  </span>
                </OptionCard>
              )
            })}
          </div>
        </fieldset>

        <fieldset>
          <StepTitle n={2}>Forma de pagamento</StepTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {PAYMENT_METHODS.filter((m) => !onlyPix || m === 'pix').map((m) => {
              const { icon: Icon, hint } = METHOD_INFO[m]
              return (
                <OptionCard key={m} name="method" value={m} checked={method === m} onSelect={() => choose(setMethod, m)}>
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <Icon size={18} className="text-muted-foreground" />
                    {PAYMENT_METHOD_LABELS[m]}
                  </span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </OptionCard>
              )
            })}
          </div>
        </fieldset>

        <fieldset>
          <StepTitle n={3}>
            Pagamento
            {!enabled && (
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                em breve
              </span>
            )}
          </StepTitle>
          <div className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
            <Lock size={16} className="mt-0.5 shrink-0" />
            <p>{enabled ? METHOD_INFO[method].form : 'O pagamento ainda está sendo configurado.'}</p>
          </div>
        </fieldset>
      </div>

      <aside className="h-fit rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm @3xl:sticky @3xl:top-0">
        <h3 className="text-sm font-semibold">Resumo</h3>
        <dl className="mt-4 flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Plano</dt>
            <dd className="text-right">Tenohub Pro · {price.label}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Pagamento</dt>
            <dd className="text-right">{PAYMENT_METHOD_LABELS[method]}</dd>
          </div>
          {cycle === 'yearly' && yearlySavingsCents() > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Economia</dt>
              <dd className="text-right text-green-600 dark:text-green-400">
                {formatBRL(yearlySavingsCents())} no ano
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
          <span className="text-sm font-medium">Total</span>
          <span className="text-2xl font-semibold">{formatBRL(price.totalCents)}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {method === 'pix'
            ? `Pagamento único: libera ${cycle === 'yearly' ? '12 meses' : '1 mês'} de Pro.`
            : `${cycle === 'yearly' ? 'Cobrado uma vez por ano.' : 'Cobrado todo mês.'} Cancele quando quiser.`}
        </p>

        <button
          type="button"
          onClick={handleSubscribe}
          disabled={pending}
          className="mt-5 w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-60"
        >
          {pending
            ? 'Abrindo o pagamento…'
            : method === 'pix'
              ? `Pagar ${formatBRL(price.totalCents)} com Pix`
              : `Assinar por ${formatBRL(price.totalCents)}`}
        </button>

        {notice && (
          <p role="status" className="mt-3 rounded-md border border-border bg-muted px-3 py-2 text-xs text-foreground">
            {notice}
          </p>
        )}

        <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
          <ShieldCheck size={13} className="mt-px shrink-0" />
          {enabled
            ? 'Pagamento processado pelo Stripe. O Tenohub não vê nem guarda os dados do seu cartão.'
            : 'O pagamento ainda está sendo integrado: por enquanto nenhuma cobrança é feita.'}
        </p>
      </aside>
    </div>
  )
}

function Cell({ value }: { value: boolean | string }) {
  if (value === true)
    return (
      <>
        <Check size={16} className="mx-auto text-primary" aria-hidden="true" />
        <span className="sr-only">Incluído</span>
      </>
    )
  if (value === false)
    return (
      <>
        <Minus size={16} className="mx-auto text-muted-foreground/50" aria-hidden="true" />
        <span className="sr-only">Não incluído</span>
      </>
    )
  return <span className="text-xs font-medium text-foreground">{value}</span>
}

function Comparison() {
  return (
    <section className="mt-10">
      <h3 className="text-base font-semibold text-foreground">Grátis × Pro</h3>
      <div className="mt-3 overflow-hidden rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">
                Recurso
              </th>
              <th scope="col" className="w-20 px-2 py-2.5 text-center font-medium sm:w-28">
                Grátis
              </th>
              <th scope="col" className="w-20 px-2 py-2.5 text-center font-medium sm:w-28">
                <ProBadge />
              </th>
            </tr>
          </thead>
          <tbody>
            {PLAN_COMPARISON.map((row) => (
              <tr key={row.feature} className="border-t border-border">
                <th scope="row" className="px-4 py-2.5 text-left font-normal text-foreground">
                  {row.feature}
                </th>
                <td className="px-2 py-2.5 text-center">
                  <Cell value={row.free} />
                </td>
                <td className="px-2 py-2.5 text-center">
                  <Cell value={row.pro} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
