'use client'

import { useActionState, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  FolderDown,
  KeyRound,
  Keyboard,
  LogOut,
  MessageSquareHeart,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Shield,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react'

import AvatarEditor from '@/features/account/components/AvatarEditor'
import DeleteAccount from '@/features/account/components/DeleteAccount'
import FeedbackForm from '@/features/account/components/FeedbackForm'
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
import { useUiStore, type SettingsSection } from '@/stores/ui-store'

interface SettingsViewProps {
  user: { name: string; email: string; avatarUrl: string | null; hasCustomAvatar: boolean }
  plan: PlanInfo
  onOpenPro: () => void
  /** Baixa todas as notas num .zip; devolve quantas foram. */
  onExportAll: () => Promise<number>
}

type SectionDef = {
  id: SettingsSection
  label: string
  description: string
  icon: typeof User
}

const SECTIONS: SectionDef[] = [
  { id: 'perfil', label: 'Perfil', description: 'Como você aparece no app.', icon: User },
  { id: 'aparencia', label: 'Aparência', description: 'Tema, cor de destaque, tamanho e fonte do texto.', icon: Palette },
  { id: 'notificacoes', label: 'Notificações', description: 'Lembretes de notas e tarefas neste aparelho.', icon: Bell },
  { id: 'aplicativo', label: 'Aplicativo', description: 'Instalar o Tenohub no celular ou no computador.', icon: Smartphone },
  { id: 'plano', label: 'Plano', description: 'Seu plano e o que o Pro oferece.', icon: Sparkles },
  { id: 'dados', label: 'Seus dados', description: 'Exportar e guardar uma cópia das suas notas e tarefas.', icon: FolderDown },
  { id: 'conta', label: 'Conta e segurança', description: 'Senha, sessão e exclusão da conta.', icon: Shield },
  { id: 'atalhos', label: 'Atalhos', description: 'Teclas que agilizam o dia a dia.', icon: Keyboard },
  { id: 'feedback', label: 'Enviar feedback', description: 'Problemas, ideias e elogios: tudo é lido.', icon: MessageSquareHeart },
]

const NAV_KEY = 'tenohub-settings-nav'

export default function SettingsView({ user, plan, onOpenPro, onExportAll }: SettingsViewProps) {
  // A prévia de um tema Pro vale só enquanto as configurações estão abertas.
  useEffect(() => endPreview, [])
  const section = useUiStore((s) => s.settingsSection)
  const setSection = useUiStore((s) => s.setSettingsSection)
  const [direction, setDirection] = useState(0)
  // Menu lateral recolhido: só os ícones (a escolha fica salva no aparelho).
  const [navCollapsed, setNavCollapsed] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência salva no aparelho
    setNavCollapsed(window.localStorage.getItem(NAV_KEY) === 'collapsed')
  }, [])
  const toggleNav = () =>
    setNavCollapsed((collapsed) => {
      window.localStorage.setItem(NAV_KEY, collapsed ? 'open' : 'collapsed')
      return !collapsed
    })
  const { signOut, pending: signingOut } = useSignOut()
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]

  function go(next: SettingsSection) {
    const from = SECTIONS.findIndex((s) => s.id === section)
    const to = SECTIONS.findIndex((s) => s.id === next)
    setDirection(Math.sign(to - from))
    setSection(next)
  }

  return (
    <div className="flex min-w-0 flex-1 overflow-hidden">
      {/* Navegação lateral (desktop). */}
      <nav
        aria-label="Seções das configurações"
        className={cn(
          'hidden shrink-0 flex-col gap-0.5 overflow-x-hidden overflow-y-auto border-r border-border p-3 transition-[width] duration-200 ease-out-soft md:flex',
          navCollapsed ? 'w-[3.75rem]' : 'w-60'
        )}
      >
        <div className={cn('flex items-center pt-1 pb-2', navCollapsed ? 'justify-center' : 'justify-between pl-2')}>
          {!navCollapsed && <h2 className="truncate text-lg font-semibold text-foreground">Configurações</h2>}
          <button
            type="button"
            onClick={toggleNav}
            title={navCollapsed ? 'Mostrar os nomes das seções' : 'Recolher o menu'}
            aria-label={navCollapsed ? 'Mostrar os nomes das seções' : 'Recolher o menu'}
            aria-pressed={navCollapsed}
            className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {navCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>
        <div ref={staggerRef} data-entering="" className="stagger flex flex-col gap-0.5">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={section === id ? 'page' : undefined}
              aria-label={navCollapsed ? label : undefined}
              title={navCollapsed ? label : undefined}
              className={cn(
                'relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm whitespace-nowrap transition-[background-color,color] duration-200',
                section === id
                  ? 'bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                id === 'feedback' && 'mt-2'
              )}
            >
              {/* Marcador que "acende" na seção aberta. */}
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-[scale,opacity] duration-300 ease-out-soft',
                  section === id ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'
                )}
              />
              <Icon size={16} className={cn('shrink-0', section === id && 'text-primary')} />
              {!navCollapsed && label}
            </button>
          ))}
        </div>
        <div className="mt-auto border-t border-border pt-3">
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            title={navCollapsed ? 'Sair da conta' : undefined}
            aria-label={navCollapsed ? 'Sair da conta' : undefined}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm whitespace-nowrap text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
          >
            <LogOut size={16} className="shrink-0" />
            {!navCollapsed && (signingOut ? 'Saindo…' : 'Sair da conta')}
          </button>
        </div>
      </nav>

      <div className="min-w-0 flex-1 overflow-y-auto">
        {/* Celular: seções em abas roláveis. */}
        <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur md:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-2">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={section === id ? 'page' : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors',
                  section === id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                )}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* key: cada seção entra deslizando do lado de onde veio. */}
        <section
          key={section}
          aria-labelledby="settings-title"
          className="mx-auto w-full max-w-2xl animate-slide-x px-4 py-6 md:px-8 md:py-8"
          style={{ '--slide-from': `${direction * 20}px` } as React.CSSProperties}
        >
          <header className="mb-6">
            <h3 id="settings-title" className="flex items-center gap-2 text-xl font-semibold text-foreground">
              <current.icon size={20} className="text-primary" />
              {current.label}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>
          </header>
          <SectionContent section={section} user={user} plan={plan} onOpenPro={onOpenPro} onExportAll={onExportAll} />
        </section>
      </div>
    </div>
  )
}

function SectionContent({
  section,
  user,
  plan,
  onOpenPro,
  onExportAll,
}: SettingsViewProps & { section: SettingsSection }) {
  switch (section) {
    case 'perfil':
      return <ProfileForm user={user} />
    case 'aparencia':
      return <AppearanceSettings isPro={plan.tier === 'pro'} />
    case 'notificacoes':
      return <NotificationSettings />
    case 'aplicativo':
      return <InstallCard />
    case 'plano':
      return <ProCard plan={plan} onOpenPro={onOpenPro} />
    case 'dados':
      return (
        <div className="flex flex-col gap-3">
          <ExportAllButton onExportAll={onExportAll} />
          <p className="text-xs text-muted-foreground">
            Um .zip com cada nota em Markdown (com pasta, tags e datas), as pastas do app como pastas, as
            imagens e todas as tarefas numa planilha (tarefas.csv). Abre no Obsidian, no VS Code, no Excel ou
            em qualquer editor. Para uma nota só, use o menu ⋯ da nota.
          </p>
        </div>
      )
    case 'conta':
      return <AccountSection />
    case 'atalhos':
      return <Shortcuts />
    case 'feedback':
      return <FeedbackForm />
  }
}

function ProfileForm({ user }: { user: SettingsViewProps['user'] }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(updateProfile, null)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <AvatarEditor name={user.name} avatarUrl={user.avatarUrl} hasCustomAvatar={user.hasCustomAvatar} />
        <p className="mt-2 truncate text-sm text-muted-foreground">{user.email}</p>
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
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-[0.97] disabled:opacity-50"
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
    </div>
  )
}

function AccountSection() {
  const { signOut, pending: signingOut } = useSignOut()
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">Senha</p>
        <Link
          href="/reset-password"
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted"
        >
          <KeyRound size={14} />
          Alterar senha
        </Link>
        <p className="mt-2 text-xs text-muted-foreground">Depois de alterar, você entra de novo com a nova senha.</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">Sessão</p>
        <button
          type="button"
          onClick={() => void signOut()}
          disabled={signingOut}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"
        >
          <LogOut size={14} />
          {signingOut ? 'Saindo…' : 'Sair desta conta'}
        </button>
        <p className="mt-2 text-xs text-muted-foreground">
          Ao sair, as notas guardadas neste navegador para uso offline são apagadas.
        </p>
      </div>
      <DeleteAccount />
    </div>
  )
}

function Shortcuts() {
  const mod = useIsMac() ? '⌘' : 'Ctrl'
  const shortcuts = [
    [`${mod} K`, 'Paleta de comandos: buscar, criar e navegar'],
    [`${mod} Alt N`, 'Nova nota'],
    [`${mod} B`, 'Mostrar/esconder a barra lateral'],
    [`${mod} \\`, 'Mostrar/recolher a lista de notas'],
    ['/', 'Filtrar a lista de notas por título'],
    ['Esc', 'Sair do modo foco'],
    ['F2', 'Renomear a pasta ou tag selecionada'],
  ]
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
      {shortcuts.map(([keys, label]) => (
        <div key={keys} className="contents">
          <dt>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-xs">{keys}</kbd>
          </dt>
          <dd className="text-muted-foreground">{label}</dd>
        </div>
      ))}
    </dl>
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
