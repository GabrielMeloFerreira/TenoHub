'use client'

import { useState, useSyncExternalStore } from 'react'
import {
  Calendar,
  CheckSquare,
  LogOut,
  NotebookText,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import ProBadge from '@/features/appearance/components/ProBadge'
import { useSignOut } from '@/features/auth/hooks/useSignOut'
import type { PlanInfo } from '@/lib/plan'
import type { ListFilter, View } from '@/stores/ui-store'
import UserAvatar from './UserAvatar'

const noopSubscribe = () => () => {}
const detectMac = () => /Mac|iPhone|iPad/.test(navigator.platform)

/** true no macOS/iOS (para mostrar ⌘ em vez de Ctrl). No SSR, false. */
export function useIsMac() {
  return useSyncExternalStore(noopSubscribe, detectMac, () => false)
}

interface NavSidebarProps {
  view: View
  listFilter: ListFilter
  user: { name: string; email: string; avatarUrl: string | null }
  plan: PlanInfo
  onOpenPro: () => void
  counts: { all: number; favorites: number; openTasks: number }
  folders: React.ReactNode
  tags: React.ReactNode
  onChangeView: (view: View) => void
  onChangeFilter: (filter: ListFilter) => void
  onCreateNote: () => void
  onOpenPalette: () => void
  /** Sessão de foco em andamento (painel estilo "conectado em voz" do Discord). */
  focusPanel?: React.ReactNode
  /** Largura no desktop (arrastável). */
  width?: number
}

export default function NavSidebar({
  view,
  listFilter,
  user,
  plan,
  onOpenPro,
  counts,
  folders,
  tags,
  onChangeView,
  onChangeFilter,
  onCreateNote,
  onOpenPalette,
  focusPanel,
  width,
}: NavSidebarProps) {
  const { isMobile, setOpenMobile, setOpen } = useSidebar()
  const { signOut, pending: signingOut } = useSignOut()
  const mac = useIsMac()

  // No celular a barra é uma gaveta: fecha ao navegar.
  const go = (fn: () => void) => () => {
    fn()
    if (isMobile) setOpenMobile(false)
  }

  const notesActive = (kind: ListFilter['kind']) => view === 'notes' && listFilter.kind === kind

  return (
    <Sidebar
      collapsible={isMobile ? 'offcanvas' : 'none'}
      className="h-svh shrink-0 border-r border-border"
      style={width ? ({ '--sidebar-width': `${width}px` } as React.CSSProperties) : undefined}
    >
      <SidebarHeader className="p-3">
        <div className="flex items-center gap-2">
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
          <div className="flex min-w-0 flex-1 flex-col text-sm">
            <span className="truncate font-medium text-foreground">{user.name}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              {plan.tier === 'pro' ? (
                <>
                  <ProBadge />
                  {plan.trialDaysLeft !== null && (
                    <span className="truncate">· {plan.trialDaysLeft} dias de teste</span>
                  )}
                  {plan.courtesy && <span className="truncate">· cortesia</span>}
                </>
              ) : (
                <span className="truncate" title={user.email}>
                  {user.email}
                </span>
              )}
            </span>
          </div>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              title="Esconder a barra lateral (Ctrl/⌘ B)"
              aria-label="Esconder a barra lateral"
              className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={go(onOpenPalette)}
          className="mt-3 inline-flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Search size={15} />
          <span className="flex-1 text-left">Buscar em tudo…</span>
          <kbd className="hidden rounded border border-border px-1 font-sans text-[10px] md:inline">
            {mac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={go(onCreateNote)}>
                  <Plus />
                  <span>Nova nota</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={notesActive('all')}
                  onClick={go(() => onChangeFilter({ kind: 'all' }))}
                >
                  <NotebookText />
                  <span>Todas as notas</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>{counts.all}</SidebarMenuBadge>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={notesActive('favorites')}
                  onClick={go(() => onChangeFilter({ kind: 'favorites' }))}
                >
                  <Star />
                  <span>Favoritas</span>
                </SidebarMenuButton>
                {counts.favorites > 0 && <SidebarMenuBadge>{counts.favorites}</SidebarMenuBadge>}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === 'tasks'}
                  onClick={go(() => onChangeView('tasks'))}
                >
                  <CheckSquare />
                  <span>Tarefas</span>
                </SidebarMenuButton>
                {counts.openTasks > 0 && <SidebarMenuBadge>{counts.openTasks}</SidebarMenuBadge>}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={view === 'calendar'}
                  onClick={go(() => onChangeView('calendar'))}
                >
                  <Calendar />
                  <span>Calendário</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupContent>{folders}</SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupContent>{tags}</SidebarGroupContent>
        </SidebarGroup>

        {/* Dentro da área que rola: em telas baixas (celular) não cobre pastas e tags;
            com espaço sobrando, o mt-auto o leva para o fim da barra. */}
        {plan.tier !== 'pro' && (
          <div className="mt-auto pt-2">
            <UpgradeCard onOpen={go(onOpenPro)} />
          </div>
        )}
      </SidebarContent>

      {focusPanel}

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive={view === 'trash'} onClick={go(() => onChangeView('trash'))}>
              <Trash2 />
              <span>Lixeira</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={view === 'settings'}
              onClick={go(() => onChangeView('settings'))}
            >
              <Settings />
              <span>Configurações</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => void signOut()} disabled={signingOut}>
              <LogOut />
              <span>{signingOut ? 'Saindo…' : 'Sair'}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

const UPGRADE_DISMISSED = 'tenohub-upgrade-dismissed'
const subscribeNoop = () => () => {}

/** Convite discreto para o Pro (do mock do Tenohub). Some quando fechado. */
function UpgradeCard({ onOpen }: { onOpen: () => void }) {
  const dismissedAtLoad = useSyncExternalStore(
    subscribeNoop,
    () => localStorage.getItem(UPGRADE_DISMISSED) === '1',
    () => true
  )
  const [dismissed, setDismissed] = useState(false)
  if (dismissedAtLoad || dismissed) return null

  return (
    <div className="relative mx-2 mb-1 overflow-hidden rounded-xl bg-[linear-gradient(160deg,var(--primary),#9a3f18)] p-3 text-white shadow-sm">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_100%_0%,rgba(255,255,255,.22),transparent_60%)]" />
      <button
        type="button"
        aria-label="Fechar convite do Pro"
        onClick={() => {
          localStorage.setItem(UPGRADE_DISMISSED, '1')
          setDismissed(true)
        }}
        className="absolute top-1.5 right-1.5 rounded p-0.5 text-white/70 hover:text-white"
      >
        <X size={12} />
      </button>
      <p className="relative text-xs font-semibold">Tenohub Pro</p>
      <p className="relative mt-0.5 mb-2 text-[11px] leading-snug text-white/85">
        Temas exclusivos, cor de destaque e automações ilimitadas.
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="relative rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#6b2f0f] hover:bg-white"
      >
        Conhecer o Pro
      </button>
    </div>
  )
}
