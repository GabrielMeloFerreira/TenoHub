import { create } from 'zustand'

export type View = 'notes' | 'search' | 'trash' | 'tasks' | 'calendar' | 'settings' | 'pro'

/** Como a tela de tarefas mostra as tarefas. Lembrada entre visitas (localStorage). */
export type TaskView = 'list' | 'board' | 'timeline'
const TASK_VIEW_KEY = 'tenohub-task-view'
const TASK_VIEWS: TaskView[] = ['list', 'board', 'timeline']

export function readStoredTaskView(): TaskView | null {
  try {
    const value = localStorage.getItem(TASK_VIEW_KEY) as TaskView | null
    return value && TASK_VIEWS.includes(value) ? value : null
  } catch {
    return null
  }
}

/*
 * Preferências de layout das notas, por aparelho (localStorage): o que é confortável
 * num monitor grande não é no notebook.
 */
const NOTE_LIST_KEY = 'tenohub-note-list-collapsed'
const NOTE_WIDTH_KEY = 'tenohub-note-width'
const LIST_LAYOUT_KEY = 'tenohub-note-list-layout'
const NOTE_SORT_KEY = 'tenohub-note-sort'
const SIDEBAR_WIDTH_KEY = 'tenohub-sidebar-width'
const LIST_WIDTH_KEY = 'tenohub-note-list-width'
const TASKS_COMPACT_KEY = 'tenohub-tasks-compact'

/** Largura do texto da nota: coluna centralizada (padrão) ou a tela toda. */
export type NoteWidth = 'centered' | 'full'
/** Lista de notas em uma coluna ou em grade de duas. */
export type NoteListLayout = 'list' | 'grid'
/** Ordem da lista (as fixadas vêm sempre primeiro). */
export type NoteSort = 'updated' | 'created' | 'title'

/** Larguras dos painéis arrastáveis (px): padrão, mínimo e máximo. */
export const PANEL_WIDTHS = {
  sidebar: { initial: 256, min: 200, max: 400 },
  noteList: { initial: 320, min: 260, max: 640 },
} as const

function storedWidth(key: string, limits: { initial: number; min: number; max: number }) {
  const value = Number(localStorage.getItem(key))
  return value >= limits.min && value <= limits.max ? Math.round(value) : limits.initial
}

type StoredLayout = {
  noteListCollapsed: boolean
  noteWidth: NoteWidth
  noteListLayout: NoteListLayout
  noteSort: NoteSort
  sidebarWidth: number
  noteListWidth: number
  tasksCompact: boolean
}

export function readStoredNoteLayout(): StoredLayout {
  try {
    const sort = localStorage.getItem(NOTE_SORT_KEY)
    return {
      noteListCollapsed: localStorage.getItem(NOTE_LIST_KEY) === '1',
      noteWidth: localStorage.getItem(NOTE_WIDTH_KEY) === 'full' ? 'full' : 'centered',
      noteListLayout: localStorage.getItem(LIST_LAYOUT_KEY) === 'grid' ? 'grid' : 'list',
      noteSort: sort === 'created' || sort === 'title' ? sort : 'updated',
      sidebarWidth: storedWidth(SIDEBAR_WIDTH_KEY, PANEL_WIDTHS.sidebar),
      noteListWidth: storedWidth(LIST_WIDTH_KEY, PANEL_WIDTHS.noteList),
      tasksCompact: localStorage.getItem(TASKS_COMPACT_KEY) === '1',
    }
  } catch {
    return {
      noteListCollapsed: false,
      noteWidth: 'centered',
      noteListLayout: 'list',
      noteSort: 'updated',
      sidebarWidth: PANEL_WIDTHS.sidebar.initial,
      noteListWidth: PANEL_WIDTHS.noteList.initial,
      tasksCompact: false,
    }
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // sem storage: vale só nesta sessão
  }
}

/** Seção aberta nas Configurações. */
export type SettingsSection =
  | 'perfil'
  | 'aparencia'
  | 'notificacoes'
  | 'aplicativo'
  | 'plano'
  | 'dados'
  | 'conta'
  | 'atalhos'
  | 'feedback'

/** Qual recorte de notas a lista mostra na tela de notas. */
export type ListFilter =
  | { kind: 'all' }
  | { kind: 'favorites' }
  | { kind: 'folder'; id: string }
  | { kind: 'tag'; id: string }

type UiState = {
  view: View
  taskView: TaskView
  listFilter: ListFilter
  selectedNoteId: string | null
  /** Modo foco: esconde as barras laterais e deixa só o editor. */
  focusMode: boolean
  searchQuery: string
  /** Nota recém-criada: o editor põe o cursor no título ao abri-la. */
  focusRequest: string | null
  /** Tarefa aberta no painel de detalhes (tarefas e calendário). */
  openTaskId: string | null
  /** Paleta de comandos (Ctrl/⌘ K). */
  paletteOpen: boolean
  /** Lista de notas recolhida (desktop), para o editor ocupar a tela. */
  noteListCollapsed: boolean
  noteWidth: NoteWidth
  noteListLayout: NoteListLayout
  noteSort: NoteSort
  /** Larguras dos painéis arrastados (desktop). */
  sidebarWidth: number
  noteListWidth: number
  settingsSection: SettingsSection
  /** Tela de tarefas compacta: sem resumo nem título grande, mais espaço para a lista. */
  tasksCompact: boolean
  setTasksCompact: (compact: boolean) => void
  setView: (view: View) => void
  /** Abre as Configurações numa seção (ex.: "Enviar feedback" da paleta). */
  openSettings: (section: SettingsSection) => void
  setSettingsSection: (section: SettingsSection) => void
  setTaskView: (taskView: TaskView) => void
  setListFilter: (filter: ListFilter) => void
  selectNote: (id: string | null) => void
  setFocusMode: (on: boolean) => void
  setSearchQuery: (query: string) => void
  requestFocus: (noteId: string | null) => void
  setOpenTaskId: (id: string | null) => void
  setPaletteOpen: (open: boolean) => void
  setNoteListCollapsed: (collapsed: boolean) => void
  setNoteWidth: (width: NoteWidth) => void
  setNoteListLayout: (layout: NoteListLayout) => void
  setNoteSort: (sort: NoteSort) => void
  /** `persist: false` durante o arraste (grava só no fim). */
  setSidebarWidth: (width: number, persist?: boolean) => void
  setNoteListWidth: (width: number, persist?: boolean) => void
  reset: () => void
}

const initial = {
  view: 'notes' as View,
  taskView: 'list' as TaskView,
  listFilter: { kind: 'all' } as ListFilter,
  selectedNoteId: null,
  focusMode: false,
  searchQuery: '',
  focusRequest: null as string | null,
  openTaskId: null as string | null,
  paletteOpen: false,
  noteListCollapsed: false,
  noteWidth: 'centered' as NoteWidth,
  noteListLayout: 'list' as NoteListLayout,
  noteSort: 'updated' as NoteSort,
  sidebarWidth: PANEL_WIDTHS.sidebar.initial as number,
  noteListWidth: PANEL_WIDTHS.noteList.initial as number,
  settingsSection: 'perfil' as SettingsSection,
  tasksCompact: false,
}

export const useUiStore = create<UiState>((set) => ({
  ...initial,
  setView: (view) => set({ view }),
  openSettings: (settingsSection) => set({ view: 'settings', settingsSection }),
  setSettingsSection: (settingsSection) => set({ settingsSection }),
  setTasksCompact: (tasksCompact) => {
    store(TASKS_COMPACT_KEY, tasksCompact ? '1' : '0')
    set({ tasksCompact })
  },
  setTaskView: (taskView) => {
    try {
      localStorage.setItem(TASK_VIEW_KEY, taskView)
    } catch {
      // sem storage: vale só nesta sessão
    }
    set({ taskView })
  },
  // Escolher uma pasta/tag/filtro é querer ver a lista: reabre se estiver recolhida.
  setListFilter: (listFilter) => {
    store(NOTE_LIST_KEY, '0')
    set({ listFilter, view: 'notes', noteListCollapsed: false })
  },
  selectNote: (selectedNoteId) => set({ selectedNoteId }),
  setFocusMode: (focusMode) => set({ focusMode }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  requestFocus: (focusRequest) => set({ focusRequest }),
  setOpenTaskId: (openTaskId) => set({ openTaskId }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setNoteListCollapsed: (noteListCollapsed) => {
    store(NOTE_LIST_KEY, noteListCollapsed ? '1' : '0')
    set({ noteListCollapsed })
  },
  setNoteWidth: (noteWidth) => {
    store(NOTE_WIDTH_KEY, noteWidth)
    set({ noteWidth })
  },
  setNoteListLayout: (noteListLayout) => {
    store(LIST_LAYOUT_KEY, noteListLayout)
    set({ noteListLayout })
  },
  setNoteSort: (noteSort) => {
    store(NOTE_SORT_KEY, noteSort)
    set({ noteSort })
  },
  setSidebarWidth: (sidebarWidth, persist = true) => {
    if (persist) store(SIDEBAR_WIDTH_KEY, String(Math.round(sidebarWidth)))
    set({ sidebarWidth })
  },
  setNoteListWidth: (noteListWidth, persist = true) => {
    if (persist) store(LIST_WIDTH_KEY, String(Math.round(noteListWidth)))
    set({ noteListWidth })
  },
  reset: () => set(initial),
}))
