'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import { FolderDown, KeyRound, LogOut } from 'lucide-react'

import UserAvatar from '@/components/layout/UserAvatar'
import { useIsMac } from '@/components/layout/NavSidebar'
import { authInputClass, Notice } from '@/features/auth/components/form'
import { useSignOut } from '@/features/auth/hooks/useSignOut'
import { updateProfile, type AuthState } from '@/features/auth/server/actions'
import AppearanceSettings from '@/features/appearance/components/AppearanceSettings'
import ProCard from '@/features/appearance/components/ProCard'
import { endPreview } from '@/features/appearance/store'
import InstallCard from '@/features/pwa/InstallCard'
import NotificationSettings from '@/features/reminders/components/NotificationSettings'
import type { PlanInfo } from '@/lib/plan'
import { staggerRef } from '@/lib/stagger'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

interface SettingsViewProps {
  user: { name: string; email: string; avatarUrl: string | null }
  plan: PlanInfo
  onOpenPro: () => void
  /** Baixa todas as notas num .zip; devolve quantas foram. */
  onExportAll: () => Promise<number>
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-6 last:border-b-0">
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  )
}

export default function SettingsView({ user, plan, onOpenPro, onExportAll }: SettingsViewProps) {
  // A prévia de um tema Pro vale só enquanto as configurações estão abertas.
  useEffect(() => endPreview, [])
  const [state, formAction, pending] = useActionState<AuthState, FormData>(updateProfile, null)
  const { signOut, pending: signingOut } = useSignOut()
  const mac = useIsMac()
  const mod = mac ? '⌘' : 'Ctrl'

  const shortcuts = [
    [`${mod} K`, 'Paleta de comandos: buscar, criar e navegar'],
    [`${mod} Alt N`, 'Nova nota'],
    [`${mod} B`, 'Mostrar/esconder a barra lateral'],
    [`${mod} \\`, 'Mostrar/recolher a lista de notas'],
    ['Esc', 'Sair do modo foco'],
    ['F2', 'Renomear a pasta ou tag selecionada'],
  ]

  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div ref={staggerRef} data-entering="" className="stagger mx-auto w-full max-w-2xl px-4 py-6 md:px-8">
        <h2 className="text-lg font-semibold text-foreground">Configurações</h2>

        <Section title="Perfil">
          <div className="mb-4 flex items-center gap-3">
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} className="size-12" />
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium text-foreground">{user.name}</p>
              <p className="truncate text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <form action={formAction} className="flex max-w-sm flex-col gap-2">
            <label htmlFor="profile-name" className="text-xs text-muted-foreground">
              Nome de exibição
            </label>
            <div className="flex gap-2">
              <input
                id="profile-name"
                name="name"
                defaultValue={user.name}
                required
                maxLength={80}
                className={cn(authInputClass, 'min-w-0 flex-1')}
              />
              <button
                type="submit"
                disabled={pending}
                className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {pending ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
            <Notice
              notice={
                state?.error
                  ? { type: 'error', text: state.error }
                  : state?.success
                    ? { type: 'success', text: state.success }
                    : null
              }
            />
          </form>
        </Section>

        <Section title="Aparência">
          <AppearanceSettings isPro={plan.tier === 'pro'} />
        </Section>

        <Section title="Notificações">
          <NotificationSettings />
        </Section>

        <Section title="Aplicativo">
          <InstallCard />
        </Section>

        <Section title="Plano">
          <ProCard plan={plan} onOpenPro={onOpenPro} />
        </Section>

        <Section title="Seus dados">
          <ExportAllButton onExportAll={onExportAll} />
          <p className="mt-2 text-xs text-muted-foreground">
            Um .zip com cada nota em Markdown (com pasta, tags e datas), as pastas do app como
            pastas e as imagens junto. Abre no Obsidian, no VS Code ou em qualquer editor de
            texto. Para uma nota só, use o menu ⋯ da nota.
          </p>
        </Section>

        <Section title="Segurança">
          <Link
            href="/reset-password"
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
          >
            <KeyRound size={14} />
            Alterar senha
          </Link>
          <p className="mt-2 text-xs text-muted-foreground">
            Depois de alterar, você entra de novo com a nova senha.
          </p>
        </Section>

        <Section title="Atalhos de teclado">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {shortcuts.map(([keys, label]) => (
              <div key={keys} className="contents">
                <dt>
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-xs">
                    {keys}
                  </kbd>
                </dt>
                <dd className="text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Sessão">
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            <LogOut size={14} />
            {signingOut ? 'Saindo…' : 'Sair desta conta'}
          </button>
          <p className="mt-2 text-xs text-muted-foreground">
            Ao sair, as notas guardadas neste navegador para uso offline são apagadas.
          </p>
        </Section>
      </div>
    </div>
  )
}

function ExportAllButton({ onExportAll }: { onExportAll: () => Promise<number> }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          const count = await onExportAll()
          toast(count === 1 ? '1 nota exportada' : `${count} notas exportadas`)
        } catch {
          toast('Não foi possível exportar as notas.', { type: 'error' })
        } finally {
          setBusy(false)
        }
      }}
      className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-60"
    >
      <FolderDown size={14} className={busy ? 'animate-pulse' : undefined} />
      {busy ? 'Preparando o arquivo…' : 'Exportar todas as notas (.zip)'}
    </button>
  )
}
