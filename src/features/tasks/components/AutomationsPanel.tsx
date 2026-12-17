'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, Plus, Trash2, TriangleAlert, Zap } from 'lucide-react'

import { NativeSelect } from '@/components/ui/native-select'
import { Switch as AppSwitch } from '@/components/ui/switch'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import ProBadge from '@/features/appearance/components/ProBadge'
import { cn } from '@/lib/utils'
import {
  FREE_AUTOMATION_LIMIT,
  automationIsBroken,
  describeAction,
  describeTrigger,
  type Automation,
  type AutomationAction,
  type AutomationTrigger,
} from '../automations'
import type { TaskColumn } from '../types'

interface AutomationsPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  automations: Automation[]
  columns: TaskColumn[]
  isPro: boolean
  onCreate: (rule: { trigger: AutomationTrigger; action: AutomationAction }) => void
  onToggle: (id: string, enabled: boolean) => void
  onDelete: (id: string) => void
}

type TriggerType = AutomationTrigger['type']
type ActionType = AutomationAction['type']

const TRIGGERS: { type: TriggerType; label: string }[] = [
  { type: 'moved_to_column', label: 'a tarefa entrar na coluna…' },
  { type: 'created', label: 'uma tarefa for criada' },
  { type: 'checklist_completed', label: 'o checklist for todo concluído' },
  { type: 'priority_set', label: 'a prioridade virar…' },
]

const ACTIONS: { type: ActionType; label: string }[] = [
  { type: 'move_to_column', label: 'mover para a coluna…' },
  { type: 'set_priority', label: 'definir a prioridade…' },
  { type: 'set_due_if_empty', label: 'definir o prazo (se não tiver)…' },
  { type: 'set_start_today', label: 'marcar o início como hoje' },
  { type: 'complete_checklist', label: 'marcar todo o checklist como feito' },
]

const PRIORITIES = [
  { value: 1, label: 'Baixa' },
  { value: 2, label: 'Média' },
  { value: 3, label: 'Alta' },
  { value: 4, label: 'Urgente' },
]

const DUE_DAYS = [
  { value: 0, label: 'hoje' },
  { value: 1, label: 'amanhã' },
  { value: 3, label: 'daqui a 3 dias' },
  { value: 7, label: 'daqui a 1 semana' },
]

const selectClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring'

/** Automações "quando X, então Y", no estilo das do ClickUp (mais simples). */
export default function AutomationsPanel({
  open,
  onOpenChange,
  automations,
  columns,
  isPro,
  onCreate,
  onToggle,
  onDelete,
}: AutomationsPanelProps) {
  const activeCount = automations.filter((a) => a.enabled).length
  const atLimit = !isPro && activeCount >= FREE_AUTOMATION_LIMIT

  const suggestions = useMemo(() => {
    const done = columns.find((c) => c.category === 'done')
    const doing = columns.find((c) => c.category === 'doing')
    const list: { trigger: AutomationTrigger; action: AutomationAction }[] = []
    if (done) list.push({ trigger: { type: 'checklist_completed' }, action: { type: 'move_to_column', columnId: done.id } })
    if (doing) list.push({ trigger: { type: 'moved_to_column', columnId: doing.id }, action: { type: 'set_start_today' } })
    if (done) list.push({ trigger: { type: 'moved_to_column', columnId: done.id }, action: { type: 'complete_checklist' } })
    if (doing) list.push({ trigger: { type: 'priority_set', priority: 4 }, action: { type: 'move_to_column', columnId: doing.id } })
    list.push({ trigger: { type: 'created' }, action: { type: 'set_due_if_empty', days: 1 } })
    // Some as que já existem.
    const key = (r: { trigger: unknown; action: unknown }) => JSON.stringify([r.trigger, r.action])
    const existing = new Set(automations.map(key))
    return list.filter((s) => !existing.has(key(s)))
  }, [columns, automations])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <header className="border-b border-border px-6 pt-6 pb-5">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Zap size={18} className="text-amber-500" />
            Automações
          </SheetTitle>
          <SheetDescription className="mt-1">
            Deixe o Tenohub fazer o trabalho repetitivo: quando algo acontece numa tarefa, ele faz o passo
            seguinte sozinho.
          </SheetDescription>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            {isPro ? (
              <>
                <ProBadge /> Automações ilimitadas
              </>
            ) : (
              <>
                {activeCount}/{FREE_AUTOMATION_LIMIT} ativas no plano grátis · <ProBadge /> ilimitadas
              </>
            )}
          </p>
        </header>

        <div className="flex flex-col gap-8 px-6 py-6">
          <section>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Suas automações</h3>
            {automations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Nenhuma automação ainda. Comece por uma sugestão abaixo.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {automations.map((rule) => {
                  const broken = automationIsBroken(rule, columns)
                  return (
                    <li
                      key={rule.id}
                      className={cn(
                        'flex items-start gap-3 rounded-xl border border-border bg-card p-4',
                        !rule.enabled && 'opacity-60'
                      )}
                    >
                      <Zap size={15} className={cn('mt-0.5 shrink-0', rule.enabled ? 'text-amber-500' : 'text-muted-foreground')} />
                      <p className="min-w-0 flex-1 text-sm leading-relaxed text-foreground">
                        Quando {describeTrigger(rule.trigger, columns)},{' '}
                        <span className="text-muted-foreground">então</span> {describeAction(rule.action, columns)}.
                        {broken && (
                          <span className="mt-1 flex items-center gap-1 text-xs text-destructive">
                            <TriangleAlert size={12} /> A coluna desta automação foi apagada.
                          </span>
                        )}
                      </p>
                      <Switch
                        checked={rule.enabled}
                        disabled={!rule.enabled && atLimit}
                        label={rule.enabled ? 'Desativar' : 'Ativar'}
                        onChange={(v) => onToggle(rule.id, v)}
                      />
                      <button
                        type="button"
                        onClick={() => onDelete(rule.id)}
                        aria-label="Excluir automação"
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {suggestions.length > 0 && (
            <section>
              <h3 className="mb-3 text-sm font-semibold text-foreground">Sugestões</h3>
              <ul className="flex flex-col gap-2">
                {suggestions.map((s, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      disabled={atLimit}
                      onClick={() => onCreate(s)}
                      className="flex w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1 text-muted-foreground">
                        Quando <span className="text-foreground">{describeTrigger(s.trigger, columns)}</span>, então{' '}
                        <span className="text-foreground">{describeAction(s.action, columns)}</span>
                      </span>
                      <Plus size={15} className="shrink-0 text-primary" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Builder columns={columns} disabled={atLimit} onCreate={onCreate} />

          {atLimit && (
            <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-foreground">
              Você chegou ao limite de {FREE_AUTOMATION_LIMIT} automações ativas do plano grátis. Desative uma ou
              conheça o <strong>Tenohub Pro</strong> para ter quantas quiser.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Builder({
  columns,
  disabled,
  onCreate,
}: {
  columns: TaskColumn[]
  disabled: boolean
  onCreate: (rule: { trigger: AutomationTrigger; action: AutomationAction }) => void
}) {
  const [triggerType, setTriggerType] = useState<TriggerType>('moved_to_column')
  const [triggerColumn, setTriggerColumn] = useState(columns[0]?.id ?? '')
  const [triggerPriority, setTriggerPriority] = useState(4)
  const [actionType, setActionType] = useState<ActionType>('set_start_today')
  const [actionColumn, setActionColumn] = useState(columns[columns.length - 1]?.id ?? '')
  const [actionPriority, setActionPriority] = useState(3)
  const [actionDays, setActionDays] = useState(1)

  function build(): { trigger: AutomationTrigger; action: AutomationAction } | null {
    let trigger: AutomationTrigger
    if (triggerType === 'moved_to_column') {
      if (!triggerColumn) return null
      trigger = { type: 'moved_to_column', columnId: triggerColumn }
    } else if (triggerType === 'priority_set') trigger = { type: 'priority_set', priority: triggerPriority }
    else trigger = { type: triggerType }

    let action: AutomationAction
    if (actionType === 'move_to_column') {
      if (!actionColumn) return null
      action = { type: 'move_to_column', columnId: actionColumn }
    } else if (actionType === 'set_priority') action = { type: 'set_priority', priority: actionPriority }
    else if (actionType === 'set_due_if_empty') action = { type: 'set_due_if_empty', days: actionDays }
    else action = { type: actionType }
    return { trigger, action }
  }

  const rule = build()
  // Uma regra que move para a própria coluna que a dispara não faz nada.
  const pointless =
    rule?.trigger.type === 'moved_to_column' &&
    rule.action.type === 'move_to_column' &&
    rule.trigger.columnId === rule.action.columnId

  return (
    <section className="rounded-2xl border border-border bg-muted/20 p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">Criar automação</h3>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Quando…</span>
          <NativeSelect wrapperClassName="w-full" value={triggerType} onChange={(e) => setTriggerType(e.target.value as TriggerType)} className={selectClass}>
            {TRIGGERS.map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        {triggerType === 'moved_to_column' && (
          <NativeSelect wrapperClassName="w-full" aria-label="Coluna do gatilho" value={triggerColumn} onChange={(e) => setTriggerColumn(e.target.value)} className={selectClass}>
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {triggerType === 'priority_set' && (
          <NativeSelect wrapperClassName="w-full" aria-label="Prioridade do gatilho" value={triggerPriority} onChange={(e) => setTriggerPriority(Number(e.target.value))} className={selectClass}>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        )}

        <div className="flex items-center gap-2 py-1 text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <ArrowRight size={14} />
          <span className="h-px flex-1 bg-border" />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Então…</span>
          <NativeSelect wrapperClassName="w-full" value={actionType} onChange={(e) => setActionType(e.target.value as ActionType)} className={selectClass}>
            {ACTIONS.map((a) => (
              <option key={a.type} value={a.type}>
                {a.label}
              </option>
            ))}
          </NativeSelect>
        </label>
        {actionType === 'move_to_column' && (
          <NativeSelect wrapperClassName="w-full" aria-label="Coluna de destino" value={actionColumn} onChange={(e) => setActionColumn(e.target.value)} className={selectClass}>
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {actionType === 'set_priority' && (
          <NativeSelect wrapperClassName="w-full" aria-label="Prioridade" value={actionPriority} onChange={(e) => setActionPriority(Number(e.target.value))} className={selectClass}>
            {[{ value: 0, label: 'Sem prioridade' }, ...PRIORITIES].map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        )}
        {actionType === 'set_due_if_empty' && (
          <NativeSelect wrapperClassName="w-full" aria-label="Prazo" value={actionDays} onChange={(e) => setActionDays(Number(e.target.value))} className={selectClass}>
            {DUE_DAYS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </NativeSelect>
        )}

        <button
          type="button"
          disabled={disabled || !rule || pointless}
          onClick={() => rule && onCreate(rule)}
          className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
        >
          <Zap size={14} />
          Criar automação
        </button>
        {pointless && <p className="text-xs text-muted-foreground">Escolha uma coluna de destino diferente.</p>}
      </div>
    </section>
  )
}

/** Interruptor animado do app, com o recuo que o layout deste painel usa. */
function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onChange: (value: boolean) => void
}) {
  return <AppSwitch checked={checked} disabled={disabled} aria-label={label} onCheckedChange={onChange} className="mt-0.5" />
}
