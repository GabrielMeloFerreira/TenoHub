'use client'

import { useState, useTransition } from 'react'
import { Bug, CheckCircle2, Heart, Lightbulb, MessageSquare, Send } from 'lucide-react'

import { newId } from '@/lib/id'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/ui-store'
import { sendFeedback } from '../server/actions'
import { FEEDBACK_MAX, type FeedbackKind } from '../server/schema'

const KINDS: { value: FeedbackKind; label: string; icon: typeof Bug; hint: string }[] = [
  { value: 'bug', label: 'Problema', icon: Bug, hint: 'O que aconteceu e o que você esperava? Em qual tela?' },
  { value: 'idea', label: 'Ideia', icon: Lightbulb, hint: 'O que faria o Tenohub ficar melhor para você?' },
  { value: 'praise', label: 'Elogio', icon: Heart, hint: 'Conta o que você mais gosta: ajuda a saber o que manter.' },
  { value: 'other', label: 'Outro', icon: MessageSquare, hint: 'Pode escrever à vontade.' },
]

/** Configurações › Enviar feedback. Vai para a tabela `feedback` (lida no painel do Supabase). */
export default function FeedbackForm() {
  const [kind, setKind] = useState<FeedbackKind>('idea')
  const [message, setMessage] = useState('')
  const [allowContact, setAllowContact] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()
  const hint = KINDS.find((k) => k.value === kind)!.hint

  if (sent) {
    return (
      <div className="flex animate-rise flex-col items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-6 py-8 text-center">
        <CheckCircle2 size={32} className="animate-pop text-emerald-500" />
        <p className="text-sm font-semibold text-foreground">Obrigado! Recebemos seu feedback.</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          Cada mensagem é lida. {allowContact ? 'Se precisarmos de mais detalhes, respondemos por e-mail.' : ''}
        </p>
        <button
          type="button"
          onClick={() => {
            setSent(false)
            setMessage('')
          }}
          className="mt-1 text-xs font-medium text-primary hover:underline"
        >
          Mandar outro
        </button>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          try {
            const result = await sendFeedback({
              id: newId(),
              kind,
              message,
              allowContact,
              context: {
                screen: useUiStore.getState().view,
                userAgent: navigator.userAgent.slice(0, 400),
                viewport: `${window.innerWidth}x${window.innerHeight}`,
              },
            })
            if (result.ok) setSent(true)
            else setError(result.message)
          } catch {
            setError('Não foi possível enviar agora. Verifique a conexão e tente de novo.')
          }
        })
      }}
    >
      <div role="radiogroup" aria-label="Tipo de feedback" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {KINDS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-medium transition-[border-color,background-color,color,scale] duration-200 active:scale-[0.97]',
              kind === value
                ? 'border-primary bg-primary/8 text-foreground ring-1 ring-primary'
                : 'border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            )}
          >
            <Icon size={18} className={cn(kind === value && 'text-primary')} />
            {label}
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">{hint}</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, FEEDBACK_MAX))}
          rows={6}
          required
          placeholder="Escreva aqui…"
          className="resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring"
        />
        <span className="self-end text-[11px] text-muted-foreground tabular-nums">
          {message.length}/{FEEDBACK_MAX}
        </span>
      </label>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={allowContact}
          onChange={(e) => setAllowContact(e.target.checked)}
          className="size-4 accent-[var(--primary)]"
        />
        Pode me responder por e-mail
      </label>

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending || message.trim().length < 5}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
        >
          <Send size={14} className={cn(pending && 'animate-pulse')} />
          {pending ? 'Enviando…' : 'Enviar feedback'}
        </button>
      </div>
    </form>
  )
}
