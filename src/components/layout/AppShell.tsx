'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Calendar,
  CheckSquare,
  Coffee,
  ChartGantt,
  Download,
  FilePlus,
  FolderDown,
  LogOut,
  MessageSquareHeart,
  Moon,
  MoveHorizontal,
  NotebookText,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  SquareKanban,
  Star,
  Sun,
  Timer,
  TimerOff,
  Trash2,
} from 'lucide-react'

import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { useSignOut } from '@/features/auth/hooks/useSignOut'
import CommandPalette, { type Command } from '@/features/command/CommandPalette'
import FocusPanel, { useFocusSession } from '@/features/focus/FocusPanel'
import { startFocus, stopFocus } from '@/features/focus/store'
import { saveAppearance } from '@/features/appearance/store'
import { resumePendingUploads } from '@/features/images/upload'
import { themeById } from '@/features/appearance/catalog'
import { parseQuickTask } from '@/features/tasks/quick-add'
import { useInstallState } from '@/features/pwa/InstallCard'
import { promptInstall } from '@/features/pwa/install'
import type { Appearance } from '@/features/appearance/catalog'
import PreviewBanner from '@/features/appearance/components/PreviewBanner'
import { useAppearanceState, useAppearanceSync } from '@/features/appearance/hooks'
import FolderList from '@/features/folders/components/FolderList'
import { useFolders } from '@/features/folders/hooks/useFolders'
import type { FolderWithCount } from '@/features/folders/types'
import NoteEditor from '@/features/notes/components/NoteEditor'
import NoteList from '@/features/notes/components/NoteList'
import { useNotes } from '@/features/notes/hooks/useNotes'
import { sortNotes } from '@/features/notes/sync/merge'
import type { Note } from '@/features/notes/types'
import SearchPanel from '@/features/search/components/SearchPanel'
import ProView, { type CheckoutReturn } from '@/features/pro/components/ProView'
import SettingsView from '@/features/settings/components/SettingsView'
import TagList from '@/features/tags/components/TagList'
import { useTags } from '@/features/tags/hooks/useTags'
import type { NoteTagLink, Tag } from '@/features/tags/types'
import CalendarScreen from '@/features/tasks/components/CalendarScreen'
import NoteTasksButton from '@/features/tasks/components/NoteTasksButton'
import { TaskActionsProvider, type TaskActions } from '@/features/tasks/components/TaskContextMenu'
import { NoteActionsProvider, type NoteActions } from '@/features/notes/components/NoteContextMenu'
import CreateItemDialog, { type CreateKind } from '@/features/tasks/components/CreateItemDialog'
import EventDetail from '@/features/tasks/components/EventDetail'
import TaskDetail from '@/features/tasks/components/TaskDetail'
import TasksView from '@/features/tasks/components/TasksView'
import { useTasks } from '@/features/tasks/hooks/useTasks'
import type { Automation } from '@/features/tasks/automations'
import type { Task, TaskColumn } from '@/features/tasks/types'
import TrashView from '@/features/trash/components/TrashView'
import { exportAllNotes } from '@/features/notes/export/download'
import { useReminderNotifier } from '@/features/reminders/useReminderNotifier'
import GlobalContextMenu, { type GlobalMenuActions } from './GlobalContextMenu'
import BreakDialog from '@/features/focus/BreakDialog'
import { openBreak } from '@/features/focus/break'
import { mutate } from '@/lib/mutate'
import type { BillingInfo, PlanInfo } from '@/lib/plan'
import { mutationKeys, queryKeys } from '@/lib/query-keys'
import { toast } from '@/lib/toast'
import {
  PANEL_WIDTHS,
  readStoredNoteLayout,
  readStoredTaskView,
  useUiStore,
  type ListFilter,
  type View,
} from '@/stores/ui-store'
import NavSidebar from './NavSidebar'
import ResizeHandle from './ResizeHandle'

export type AppUser = { name: string; email: string; avatarUrl: string | null; hasCustomAvatar: boolean }

interface AppShellProps {
  initialNotes: Note[]
  initialFolders: FolderWithCount[]
  initialTags: Tag[]
  initialNoteTagLinks: NoteTagLink[]
  initialTasks: Task[]
  initialColumns: TaskColumn[]
  initialAutomations: Automation[]
  appearance: Appearance | null
  plan: PlanInfo
  billing: BillingInfo
  user: AppUser
}

const viewTitles: Record<View, string> = {
  notes: 'Notas',
  search: 'Buscar',
  trash: 'Lixeira',
  tasks: 'Tarefas',
  calendar: 'Calendário',
  settings: 'Configurações',
  pro: 'Tenohub Pro',
}

export default function AppShell({
  initialNotes,
  initialFolders,
  initialTags,
  initialNoteTagLinks,
  initialTasks,
  initialColumns,
  initialAutomations,
  appearance,
  plan,
  billing,
  user,
}: AppShellProps) {
  const qc = useQueryClient()
  const isPro = plan.tier === 'pro'
  useAppearanceSync(appearance, isPro)
  const notesApi = useNotes(initialNotes)
  const foldersApi = useFolders(initialFolders)
  const tagsApi = useTags(initialTags, initialNoteTagLinks)
  const tasksApi = useTasks({
    tasks: initialTasks,
    columns: initialColumns,
    automations: initialAutomations,
  })

  const view = useUiStore((s) => s.view)
  const taskView = useUiStore((s) => s.taskView)
  const setTaskView = useUiStore((s) => s.setTaskView)
  const listFilter = useUiStore((s) => s.listFilter)
  const selectedNoteId = useUiStore((s) => s.selectedNoteId)
  const focusMode = useUiStore((s) => s.focusMode)
  const searchQuery = useUiStore((s) => s.searchQuery)
  const setView = useUiStore((s) => s.setView)
  const setListFilter = useUiStore((s) => s.setListFilter)
  const selectNote = useUiStore((s) => s.selectNote)
  const setFocusMode = useUiStore((s) => s.setFocusMode)
  const setSearchQuery = useUiStore((s) => s.setSearchQuery)
  const noteListCollapsed = useUiStore((s) => s.noteListCollapsed)
  const setNoteListCollapsed = useUiStore((s) => s.setNoteListCollapsed)
  const noteWidth = useUiStore((s) => s.noteWidth)
  const setNoteWidth = useUiStore((s) => s.setNoteWidth)

  // open = barra lateral aberta no desktop (Ctrl/⌘ B alterna; no celular vira gaveta).
  const { isMobile, setOpenMobile, open: sidebarOpen, setOpen: setSidebarOpen } = useSidebar()
  const sidebarWidth = useUiStore((s) => s.sidebarWidth)
  const setSidebarWidth = useUiStore((s) => s.setSidebarWidth)
  const noteListWidth = useUiStore((s) => s.noteListWidth)
  const setNoteListWidth = useUiStore((s) => s.setNoteListWidth)

  const {
    notes,
    createNote,
    updateContent,
    flushNote,
    setFavorite,
    setPinned,
    setShare,
    setReminder,
    moveNote,
    trashNote,
  } = notesApi
  const { folders } = foldersApi
  const { tags, noteIdsByTagId, getTagsForNote, addTagToNote } = tagsApi

  // ── Dados derivados ──────────────────────────────────────────────────────────
  const sortedNotes = useMemo(() => sortNotes(notes), [notes])

  const folderCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const n of notes) if (n.folderId) map.set(n.folderId, (map.get(n.folderId) ?? 0) + 1)
    return map
  }, [notes])

  const tagCounts = useMemo(() => {
    const active = new Set(notes.map((n) => n.id))
    const map = new Map<string, number>()
    for (const [tagId, ids] of noteIdsByTagId) {
      let count = 0
      for (const id of ids) if (active.has(id)) count++
      map.set(tagId, count)
    }
    return map
  }, [notes, noteIdsByTagId])

  const favoritesCount = useMemo(() => notes.filter((n) => n.isFavorite).length, [notes])
  const openTasks = useMemo(
    () => tasksApi.tasks.filter((t) => t.status !== 'done').length,
    [tasksApi.tasks]
  )

  const visibleNotes = useMemo(() => {
    switch (listFilter.kind) {
      case 'favorites':
        return sortedNotes.filter((n) => n.isFavorite)
      case 'folder':
        return sortedNotes.filter((n) => n.folderId === listFilter.id)
      case 'tag': {
        const ids = noteIdsByTagId.get(listFilter.id)
        return ids ? sortedNotes.filter((n) => ids.has(n.id)) : []
      }
      default:
        return sortedNotes
    }
  }, [sortedNotes, listFilter, noteIdsByTagId])

  const { listTitle, emptyText } = useMemo(() => {
    switch (listFilter.kind) {
      case 'favorites':
        return { listTitle: 'Favoritas', emptyText: 'Nenhuma favorita. Use a estrela no topo da nota.' }
      case 'folder':
        return {
          listTitle: folders.find((f) => f.id === listFilter.id)?.name ?? 'Pasta',
          emptyText: 'Pasta vazia. Arraste notas para cá ou crie uma nova.',
        }
      case 'tag':
        return {
          listTitle: `#${tags.find((t) => t.id === listFilter.id)?.name ?? 'tag'}`,
          emptyText: 'Nenhuma nota com esta tag.',
        }
      default:
        return { listTitle: `Notas de ${user.name}`, emptyText: 'Nenhuma nota ainda.' }
    }
  }, [listFilter, folders, tags, user.name])

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  )
  const selectedNoteTags = useMemo(
    () => (selectedNoteId ? getTagsForNote(selectedNoteId) : []),
    [getTagsForNote, selectedNoteId]
  )
  /** Tarefas criadas a partir da nota aberta (botão "Tarefas" no topo da nota). */
  const selectedNoteTasks = useMemo(
    () => (selectedNoteId ? tasksApi.tasks.filter((t) => t.noteId === selectedNoteId && !t.deletedAt) : []),
    [tasksApi.tasks, selectedNoteId]
  )
  // Painel da tarefa: um só para o app todo (abre por cima de Tarefas, Calendário ou de
  // uma nota).
  const openTaskId = useUiStore((s) => s.openTaskId)
  const openItem = useMemo(
    () =>
      openTaskId
        ? (tasksApi.tasks.find((t) => t.id === openTaskId) ?? tasksApi.events.find((t) => t.id === openTaskId) ?? null)
        : null,
    [openTaskId, tasksApi.tasks, tasksApi.events]
  )
  const openTask = openItem?.kind === 'event' ? null : openItem
  const openEvent = openItem?.kind === 'event' ? openItem : null
  // Tela de criação de tarefa/evento (calendário, botão direito, …).
  const [creating, setCreating] = useState<{ kind: CreateKind; date: Date | null } | null>(null)
  const openCreate = useCallback((kind: CreateKind, date: Date | null = null) => setCreating({ kind, date }), [])
  // Lembretes de tarefas e de eventos.
  const remindable = useMemo(() => [...tasksApi.tasks, ...tasksApi.events], [tasksApi.tasks, tasksApi.events])

  const tagNamesOf = useCallback(
    (noteId: string) => getTagsForNote(noteId).map((t) => t.name),
    [getTagsForNote]
  )

  // ── Ações ────────────────────────────────────────────────────────────────────
  const closeMobileNav = useCallback(() => {
    if (isMobile) setOpenMobile(false)
  }, [isMobile, setOpenMobile])

  const handleSelectNote = useCallback(
    (id: string) => {
      const current = useUiStore.getState().selectedNoteId
      if (current && current !== id) flushNote(current)
      selectNote(id)
    },
    [flushNote, selectNote]
  )

  const handleOpenNote = useCallback(
    (id: string) => {
      handleSelectNote(id)
      setListFilter({ kind: 'all' })
    },
    [handleSelectNote, setListFilter]
  )

  const handleCreateNote = useCallback(() => {
    const state = useUiStore.getState()
    if (state.selectedNoteId) flushNote(state.selectedNoteId)

    // A nota nasce no recorte que está aberto: na pasta, com a tag, como favorita.
    const filter = state.view === 'notes' ? state.listFilter : ({ kind: 'all' } as ListFilter)
    const note = createNote(filter.kind === 'folder' ? filter.id : null)
    if (filter.kind === 'tag') {
      const tag = tags.find((t) => t.id === filter.id)
      if (tag) addTagToNote(note.id, tag.name)
    }
    if (filter.kind === 'favorites') setFavorite(note.id, true)

    state.requestFocus(note.id)
    selectNote(note.id)
    if (state.view !== 'notes') setView('notes')
  }, [flushNote, createNote, tags, addTagToNote, setFavorite, selectNote, setView])

  const handleTrash = useCallback(
    (id: string) => {
      const note = notes.find((n) => n.id === id)
      trashNote(id)
      if (useUiStore.getState().selectedNoteId === id) selectNote(null)
      toast('Nota movida para a lixeira', {
        description: note?.title ? `"${note.title}"` : undefined,
        action: {
          label: 'Desfazer',
          onClick: () => {
            if (note) {
              qc.setQueryData<Note[]>(queryKeys.notes.list(), (prev = []) => [
                { ...note, deletedAt: null },
                ...prev.filter((n) => n.id !== id),
              ])
            }
            mutate(qc, mutationKeys.notes.restore, { id })
          },
        },
      })
    },
    [notes, trashNote, selectNote, qc]
  )

  const handleChangeFilter = useCallback(
    (filter: ListFilter) => {
      setListFilter(filter)
      closeMobileNav()
    },
    [setListFilter, closeMobileNav]
  )

  /** Baixa todas as notas (ativas) num .zip com Markdown e imagens. */
  const handleExportAll = useCallback(
    () =>
      exportAllNotes(
        sortedNotes,
        (folderId) => (folderId ? (folders.find((f) => f.id === folderId)?.name ?? null) : null),
        tagNamesOf,
        { list: tasksApi.tasks, columns: tasksApi.columns, events: tasksApi.events }
      ),
    [sortedNotes, folders, tagNamesOf, tasksApi.tasks, tasksApi.columns, tasksApi.events]
  )

  /** Abre a tela do Pro (planos e assinatura). */
  const openPro = useCallback(() => {
    setView('pro')
    closeMobileNav()
  }, [setView, closeMobileNav])

  const toggleFocusMode = useCallback(
    () => setFocusMode(!useUiStore.getState().focusMode),
    [setFocusMode]
  )

  // Visão de tarefas e layout das notas da última visita (neste aparelho).
  useEffect(() => {
    const stored = readStoredTaskView()
    useUiStore.setState({ ...(stored ? { taskView: stored } : {}), ...readStoredNoteLayout() })
    // Imagens que ficaram sem enviar (aba fechada, sem rede): tenta de novo.
    void resumePendingUploads()
  }, [])

  const toggleNoteList = useCallback(
    () => setNoteListCollapsed(!useUiStore.getState().noteListCollapsed),
    [setNoteListCollapsed]
  )
  const toggleNoteWidth = useCallback(
    () => setNoteWidth(useUiStore.getState().noteWidth === 'full' ? 'centered' : 'full'),
    [setNoteWidth]
  )

  // Volta da página de pagamento do Stripe (?checkout=sucesso|cancelado): aviso na tela do Pro.
  const [checkoutReturn, setCheckoutReturn] = useState<CheckoutReturn | null>(null)

  // Ações do menu do botão direito (notas e tarefas em qualquer tela).
  const noteActions = useMemo<NoteActions>(
    () => ({
      folders,
      open: (id) => {
        setView('notes')
        handleSelectNote(id)
      },
      setPinned,
      setFavorite,
      move: moveNote,
      trash: handleTrash,
    }),
    [folders, setView, handleSelectNote, setPinned, setFavorite, moveNote, handleTrash]
  )
  const taskActions = useMemo<TaskActions>(
    () => ({
      columns: tasksApi.columns,
      open: (id) => useUiStore.getState().setOpenTaskId(id),
      update: tasksApi.updateTask,
      remove: tasksApi.deleteTask,
    }),
    [tasksApi.columns, tasksApi.updateTask, tasksApi.deleteTask]
  )

  /** Abre uma nota ou tarefa (clique no lembrete, na notificação ou no aviso). */
  const openReminder = useCallback(
    ({ kind, id }: { kind: 'note' | 'task'; id: string }) => {
      if (kind === 'note') {
        setView('notes')
        handleOpenNote(id)
      } else {
        // Evento abre no calendário; tarefa, na tela de tarefas.
        const isEvent = (qc.getQueryData<Task[]>(queryKeys.tasks.list()) ?? []).some((t) => t.id === id && t.kind === 'event')
        setView(isEvent ? 'calendar' : 'tasks')
        useUiStore.getState().setOpenTaskId(id)
      }
    },
    [setView, handleOpenNote, qc]
  )

  useReminderNotifier({ notes, tasks: remindable, onOpen: openReminder })

  /**
   * Endereços que abrem algo no app: atalhos do ícone instalado (?tela=tarefas,
   * ?acao=nova-nota…) e notificações de lembrete (?nota=<id>, ?tarefa=<id>).
   */
  const openFromUrl = useCallback(
    (search: string) => {
      const params = new URLSearchParams(search)
      const tela = params.get('tela')
      const acao = params.get('acao')
      const nota = params.get('nota')
      const tarefa = params.get('tarefa')
      const checkout = params.get('checkout')
      if (checkout === 'sucesso' || checkout === 'cancelado') setCheckoutReturn(checkout)
      if (tela === 'tarefas') setView('tasks')
      else if (tela === 'calendario') setView('calendar')
      else if (tela === 'pro') setView('pro')
      if (acao === 'nova-nota') handleCreateNote()
      if (nota) openReminder({ kind: 'note', id: nota })
      if (tarefa) openReminder({ kind: 'task', id: tarefa })
      return Boolean(tela || acao || nota || tarefa || checkout)
    },
    [setView, handleCreateNote, openReminder]
  )

  useEffect(() => {
    // O endereço só existe no navegador: lido uma vez, na abertura.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openFromUrl(window.location.search)) window.history.replaceState(null, '', '/')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura
  }, [])

  // Clique numa notificação com o app já aberto: o service worker manda o endereço.
  useEffect(() => {
    const open = (url: unknown) => {
      if (typeof url !== 'string') return
      openFromUrl(new URL(url, window.location.origin).search)
    }
    const onWorkerMessage = (e: MessageEvent) => {
      if (e.data?.type === 'open-url') open(e.data.url)
    }
    const onWindowEvent = (e: Event) => open((e as CustomEvent).detail)
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
    window.addEventListener('tenohub:open-url', onWindowEvent)
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
      window.removeEventListener('tenohub:open-url', onWindowEvent)
    }
  }, [openFromUrl])

  // ── Atalhos de teclado ───────────────────────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey
      if (mod && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const { paletteOpen, setPaletteOpen } = useUiStore.getState()
        setPaletteOpen(!paletteOpen)
      } else if (mod && e.altKey && e.code === 'KeyN') {
        e.preventDefault()
        handleCreateNote()
      } else if (mod && !e.altKey && e.key === '\\') {
        // Ctrl/⌘ \ : recolhe ou mostra a lista de notas (como no Notion).
        e.preventDefault()
        toggleNoteList()
      } else if (e.key === 'Escape' && useUiStore.getState().focusMode) {
        setFocusMode(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setView, setFocusMode, handleCreateNote, toggleNoteList])

  // ── Paleta de comandos ───────────────────────────────────────────────────────
  const paletteOpen = useUiStore((s) => s.paletteOpen)
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen)
  const setOpenTaskId = useUiStore((s) => s.setOpenTaskId)
  const focusSession = useFocusSession()
  const appearanceState = useAppearanceState()
  const installState = useInstallState()
  const { signOut } = useSignOut()

  const commands = useMemo<Command[]>(() => {
    const goTasks = (v: 'list' | 'board' | 'timeline') => () => {
      setTaskView(v)
      setView('tasks')
    }
    // Tema efetivo agora (considera "Sistema"); só existe no navegador.
    const dark =
      appearanceState.saved.theme === 'system'
        ? typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
        : themeById(appearanceState.saved.theme).mode === 'dark'
    const list: Command[] = [
      { id: 'new-note', label: 'Nova nota', icon: FilePlus, group: 'Ações', shortcut: 'Ctrl Alt N', run: handleCreateNote },
      { id: 'go-notes', label: 'Todas as notas', icon: NotebookText, group: 'Ir para', run: () => setListFilter({ kind: 'all' }) },
      { id: 'go-favorites', label: 'Favoritas', icon: Star, group: 'Ir para', run: () => setListFilter({ kind: 'favorites' }) },
      { id: 'go-tasks', label: 'Tarefas · Lista', icon: CheckSquare, group: 'Ir para', keywords: 'todo afazeres', run: goTasks('list') },
      { id: 'go-board', label: 'Tarefas · Quadro', icon: SquareKanban, group: 'Ir para', keywords: 'kanban planner', run: goTasks('board') },
      { id: 'go-timeline', label: 'Tarefas · Cronograma', icon: ChartGantt, group: 'Ir para', keywords: 'gantt timeline', run: goTasks('timeline') },
      { id: 'go-calendar', label: 'Calendário', icon: Calendar, group: 'Ir para', run: () => setView('calendar') },
      { id: 'go-trash', label: 'Lixeira', icon: Trash2, group: 'Ir para', run: () => setView('trash') },
      { id: 'go-settings', label: 'Configurações', icon: Settings, group: 'Ir para', keywords: 'tema aparência conta', run: () => setView('settings') },
      { id: 'break', label: 'Fazer uma pausa (5 min, com minigame)', icon: Coffee, group: 'Ações', keywords: 'pomodoro descanso intervalo jogo bolhas respirar', run: () => openBreak(5) },
      { id: 'feedback', label: 'Enviar feedback', icon: MessageSquareHeart, group: 'Ações', keywords: 'sugestão bug problema ideia contato suporte', run: () => useUiStore.getState().openSettings('feedback') },
      { id: 'go-pro', label: isPro ? 'Meu plano Pro' : 'Assinar o Tenohub Pro', icon: Sparkles, group: 'Ir para', keywords: 'pro plano assinatura pagamento upgrade premium', run: openPro },
      {
        id: 'toggle-theme',
        label: dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro',
        icon: dark ? Sun : Moon,
        group: 'Aparência',
        keywords: 'tema claro escuro dark light',
        run: () => saveAppearance(qc, { theme: dark ? 'paper' : 'dark' }),
      },
      {
        id: 'toggle-note-list',
        label: noteListCollapsed ? 'Mostrar a lista de notas' : 'Recolher a lista de notas',
        icon: noteListCollapsed ? PanelLeftOpen : PanelLeftClose,
        group: 'Aparência',
        shortcut: 'Ctrl \\',
        keywords: 'painel esconder expandir editor maior',
        run: () => {
          if (useUiStore.getState().view !== 'search') setView('notes')
          toggleNoteList()
        },
      },
      {
        id: 'toggle-note-width',
        label: noteWidth === 'full' ? 'Texto da nota centralizado' : 'Texto da nota em largura total',
        icon: MoveHorizontal,
        group: 'Aparência',
        keywords: 'largura largo centralizar coluna',
        run: toggleNoteWidth,
      },
      focusSession
        ? { id: 'focus-stop', label: 'Encerrar a sessão de foco', icon: TimerOff, group: 'Foco', run: () => stopFocus(qc) }
        : { id: 'focus-start', label: 'Iniciar foco de 25 min', icon: Timer, group: 'Foco', keywords: 'pomodoro', run: () => startFocus(null, 25) },
      {
        id: 'export-all',
        label: 'Exportar todas as notas (.zip)',
        icon: FolderDown,
        group: 'Ações',
        keywords: 'backup baixar markdown md zip exportar',
        run: () => void handleExportAll().catch(() => toast('Não foi possível exportar as notas.', { type: 'error' })),
      },
      { id: 'sign-out', label: 'Sair da conta', icon: LogOut, group: 'Ações', keywords: 'logout', run: () => void signOut() },
    ]
    if (installState === 'available') {
      list.splice(1, 0, {
        id: 'install',
        label: 'Instalar o Tenohub como app',
        icon: Download,
        group: 'Ações',
        keywords: 'pwa instalar aplicativo celular',
        run: () => void promptInstall(),
      })
    }
    return list
  }, [handleCreateNote, setListFilter, setTaskView, setView, qc, focusSession, signOut, appearanceState.saved.theme, installState, isPro, openPro, noteListCollapsed, noteWidth, toggleNoteList, toggleNoteWidth, handleExportAll])

  const handlePaletteCreateTask = useCallback(
    (text: string) => {
      const parsed = parseQuickTask(text)
      tasksApi.createTask({ title: parsed.title, dueAt: parsed.dueAt, priority: parsed.priority ?? 0 })
      toast('Tarefa criada', { description: parsed.title })
    },
    [tasksApi]
  )

  const handlePaletteCreateNote = useCallback(
    (title: string) => {
      handleCreateNote()
      const id = useUiStore.getState().selectedNoteId
      if (id) updateContent(id, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: title }] }, { type: 'paragraph' }] })
    },
    [handleCreateNote, updateContent]
  )

  const palette = (
    <CommandPalette
      open={paletteOpen}
      onOpenChange={setPaletteOpen}
      commands={commands}
      notes={sortedNotes}
      tasks={tasksApi.tasks}
      tagNamesOf={tagNamesOf}
      onOpenNote={handleOpenNote}
      onOpenTask={(id) => {
        setView('tasks')
        setOpenTaskId(id)
      }}
      onCreateNote={handlePaletteCreateNote}
      onCreateTask={handlePaletteCreateTask}
      onFullSearch={(q) => {
        setSearchQuery(q)
        setView('search')
      }}
    />
  )

  const noteOpenOnMobile = isMobile && selectedNote !== null && (view === 'notes' || view === 'search')
  // Modo foco só faz sentido com uma nota aberta.
  const inFocus = focusMode && !isMobile && selectedNote !== null && (view === 'notes' || view === 'search')
  // Lista recolhida só no desktop e com nota aberta (sem nota, a lista é o que há para ver).
  const listHidden = inFocus || (noteListCollapsed && !isMobile && selectedNote !== null)

  const editor = (
    <NoteEditor
      note={selectedNote}
      folders={folders}
      noteTags={selectedNoteTags}
      focusMode={inFocus}
      listCollapsed={noteListCollapsed}
      onToggleList={inFocus || isMobile ? undefined : toggleNoteList}
      noteWidth={noteWidth}
      onToggleWidth={toggleNoteWidth}
      onChangeContent={updateContent}
      onFlush={flushNote}
      onMove={moveNote}
      onSetFavorite={setFavorite}
      onSetPinned={setPinned}
      onSetShare={setShare}
      onSetReminder={setReminder}
      onTrash={handleTrash}
      onAddTag={tagsApi.addTagToNote}
      onRemoveTag={tagsApi.removeTagFromNote}
      tagSuggestions={tagsApi.suggestionsForNote}
      onToggleFocusMode={toggleFocusMode}
      onBack={() => selectNote(null)}
      onCreateNote={handleCreateNote}
      // O cabeçalho do celular some com a nota aberta: o tempo do foco vem para cá.
      topBarExtra={isMobile ? <FocusPanel compact /> : undefined}
      tasksButton={
        selectedNote && (
          <NoteTasksButton
            noteId={selectedNote.id}
            tasks={selectedNoteTasks}
            onCreate={tasksApi.createTask}
            onToggleDone={(task, origin) =>
              tasksApi.updateTask({ id: task.id, status: task.status === 'done' ? 'todo' : 'done' }, origin)
            }
            onOpen={(id) => useUiStore.getState().setOpenTaskId(id)}
          />
        )
      }
    />
  )

  // Alça da lista de notas/busca. Arrastar bem para a esquerda recolhe a lista, mas só com
  // uma nota aberta (sem nota, a lista é o que há para ver).
  const listHandle = (
    <ResizeHandle
      label="Largura da lista de notas"
      width={noteListWidth}
      min={PANEL_WIDTHS.noteList.min}
      max={PANEL_WIDTHS.noteList.max}
      initial={PANEL_WIDTHS.noteList.initial}
      onResize={setNoteListWidth}
      onCollapse={selectedNote ? () => setNoteListCollapsed(true) : undefined}
    />
  )

  let content: React.ReactNode
  switch (view) {
    case 'search':
      content = (
        <>
          {!listHidden && (
            <>
              <SearchPanel
                notes={sortedNotes}
                query={searchQuery}
                selectedId={selectedNoteId}
                tagNamesOf={tagNamesOf}
                onQueryChange={setSearchQuery}
                onSelectNote={handleSelectNote}
                onClose={() => setView('notes')}
                className={selectedNote ? 'hidden md:flex' : undefined}
                width={noteListWidth}
              />
              {listHandle}
            </>
          )}
          {editor}
        </>
      )
      break
    case 'trash':
      content = <TrashView />
      break
    case 'tasks':
      content = (
        <TasksView
          tasks={tasksApi.tasks}
          columns={tasksApi.columns}
          automations={tasksApi.automations}
          notes={notes}
          isPro={isPro}
          view={taskView}
          onChangeView={setTaskView}
          onCreate={tasksApi.createTask}
          onUpdate={tasksApi.updateTask}
          onCreateColumn={tasksApi.createColumn}
          onUpdateColumn={tasksApi.updateColumn}
          onDeleteColumn={tasksApi.deleteColumn}
          onCreateAutomation={tasksApi.createAutomation}
          onToggleAutomation={tasksApi.setAutomationEnabled}
          onDeleteAutomation={tasksApi.deleteAutomation}
        />
      )
      break
    case 'calendar':
      content = (
        <CalendarScreen
          tasks={tasksApi.tasks}
          events={tasksApi.events}
          notes={notes}
          onRequestCreate={openCreate}
          onUpdate={tasksApi.updateTask}
          onOpenNote={(id) => {
            setView('notes')
            handleOpenNote(id)
          }}
        />
      )
      break
    case 'settings':
      content = <SettingsView user={user} plan={plan} onOpenPro={openPro} onExportAll={handleExportAll} />
      break
    case 'pro':
      content = (
        <ProView
          plan={plan}
          billing={billing}
          checkoutReturn={checkoutReturn}
          onDismissCheckoutReturn={() => setCheckoutReturn(null)}
          onTryThemes={() => setView('settings')}
        />
      )
      break
    default:
      content = (
        <>
          {!listHidden && (
            <>
              <NoteList
                title={listTitle}
                notes={visibleNotes}
                selectedId={selectedNoteId}
                emptyText={emptyText}
                onSelectNote={handleSelectNote}
                onCreateNote={handleCreateNote}
                className={selectedNote ? 'hidden md:flex' : undefined}
                width={noteListWidth}
                // Só com uma nota aberta (sem nota, a lista é o que há para ver).
                onCollapse={selectedNote && !isMobile ? toggleNoteList : undefined}
              />
              {listHandle}
            </>
          )}
          {editor}
        </>
      )
  }

  const selectedFolderId = listFilter.kind === 'folder' ? listFilter.id : null
  const selectedTagId = listFilter.kind === 'tag' ? listFilter.id : null

  // Botão direito nas áreas sem menu próprio.
  const appearanceTheme = appearanceState.saved.theme
  const globalMenu = useMemo<GlobalMenuActions>(() => {
    const dark =
      appearanceTheme === 'system'
        ? typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
        : themeById(appearanceTheme).mode === 'dark'
    return {
      newNote: handleCreateNote,
      newTask: () => openCreate('task'),
      newEvent: () => openCreate('event'),
      search: () => setPaletteOpen(true),
      go: (target) => {
        if (target === 'notes') setListFilter({ kind: 'all' })
        else setView(target)
      },
      sidebarOpen: isMobile ? false : sidebarOpen,
      toggleSidebar: () => (isMobile ? setOpenMobile(true) : setSidebarOpen(!sidebarOpen)),
      dark,
      toggleTheme: () => saveAppearance(qc, { theme: dark ? 'paper' : 'dark' }),
    }
  }, [appearanceTheme, handleCreateNote, openCreate, setPaletteOpen, setListFilter, setView, isMobile, sidebarOpen, setOpenMobile, setSidebarOpen, qc])

  return (
    <NoteActionsProvider value={noteActions}>
    <TaskActionsProvider value={taskActions}>
      <PreviewBanner onSeePro={openPro} />
      {palette}
      {/* Barra lateral fechada (arrastada até sumir ou Ctrl/⌘ B): um trilho fino para reabrir. */}
      {!inFocus && !isMobile && !sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          title="Mostrar a barra lateral (Ctrl/⌘ B)"
          aria-label="Mostrar a barra lateral"
          className="group flex w-3 shrink-0 animate-appear items-start justify-center border-r border-border bg-sidebar pt-3 transition-[width,background-color] duration-200 hover:w-9 hover:bg-sidebar-accent"
        >
          <PanelLeft size={16} className="text-muted-foreground opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
        </button>
      )}
      {!inFocus && (isMobile || sidebarOpen) && (
        <NavSidebar
          width={isMobile ? undefined : sidebarWidth}
          view={view}
          listFilter={listFilter}
          user={user}
          plan={plan}
          onOpenPro={openPro}
          counts={{ all: notes.length, favorites: favoritesCount, openTasks }}
          onChangeView={setView}
          onChangeFilter={handleChangeFilter}
          onCreateNote={handleCreateNote}
          onOpenPalette={() => setPaletteOpen(true)}
          focusPanel={<FocusPanel />}
          folders={
            <FolderList
              folders={folders}
              counts={folderCounts}
              selectedId={view === 'notes' ? selectedFolderId : null}
              onCreate={foldersApi.createFolder}
              onRename={foldersApi.renameFolder}
              onSetColor={foldersApi.setFolderColor}
              onDelete={foldersApi.deleteFolder}
              onSelect={(id) => handleChangeFilter({ kind: 'folder', id })}
              onMoveNote={moveNote}
              onReorder={foldersApi.reorderFolders}
            />
          }
          tags={
            <TagList
              tags={tags}
              counts={tagCounts}
              selectedId={view === 'notes' ? selectedTagId : null}
              onSelect={(id) => handleChangeFilter({ kind: 'tag', id })}
              onRename={tagsApi.renameTag}
              onDelete={tagsApi.deleteTag}
            />
          }
        />
      )}
      {!inFocus && !isMobile && sidebarOpen && (
        <ResizeHandle
          label="Largura da barra lateral"
          width={sidebarWidth}
          min={PANEL_WIDTHS.sidebar.min}
          max={PANEL_WIDTHS.sidebar.max}
          initial={PANEL_WIDTHS.sidebar.initial}
          onResize={setSidebarWidth}
          onCollapse={() => setSidebarOpen(false)}
        />
      )}

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Celular com nota aberta: a barra da nota (com o "voltar") já é o cabeçalho;
            mostrar este também empilharia dois cabeçalhos. */}
        {isMobile && !noteOpenOnMobile && (
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-2">
            <SidebarTrigger className="size-8" />
            <span className="truncate text-sm font-medium text-foreground">
              {view === 'notes' ? listTitle : viewTitles[view]}
            </span>
            <FocusPanel compact />
          </div>
        )}
        {/* key: cada tela entra com um fade. Notas e busca contam como a mesma tela para
            o editor não ser recriado ao alternar entre elas. */}
        <div
          key={view === 'search' ? 'notes' : view}
          className="relative flex min-h-0 min-w-0 flex-1 animate-view-in overflow-hidden"
        >
          {content}
        </div>
      </main>

      <TaskDetail
        task={openTask}
        columns={tasksApi.columns}
        notes={notes}
        onClose={() => useUiStore.getState().setOpenTaskId(null)}
        onUpdate={(id, patch, origin) => tasksApi.updateTask({ id, ...patch }, origin)}
        onDelete={tasksApi.deleteTask}
        onOpenNote={(noteId) => {
          useUiStore.getState().setOpenTaskId(null)
          setView('notes')
          handleOpenNote(noteId)
        }}
      />
      <EventDetail
        event={openEvent}
        notes={notes}
        onClose={() => useUiStore.getState().setOpenTaskId(null)}
        onUpdate={(id, patch) => tasksApi.updateTask({ id, ...patch })}
        onDelete={tasksApi.deleteTask}
        onOpenNote={(noteId) => {
          useUiStore.getState().setOpenTaskId(null)
          setView('notes')
          handleOpenNote(noteId)
        }}
      />
      <CreateItemDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        kind={creating?.kind ?? 'task'}
        date={creating?.date ?? null}
        columns={tasksApi.columns}
        onCreate={tasksApi.createTask}
      />
      <GlobalContextMenu actions={globalMenu} />
      <BreakDialog />
    </TaskActionsProvider>
    </NoteActionsProvider>
  )
}
