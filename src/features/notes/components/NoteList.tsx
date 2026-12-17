'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownUp, Check, LayoutGrid, List, ListFilter, PanelLeftClose, Plus, Search, X } from 'lucide-react'

import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { normalize } from '@/features/search/search'
import { staggerRef } from '@/lib/stagger'
import { cn } from '@/lib/utils'
import { useUiStore, type NoteSort } from '@/stores/ui-store'
import {
  EMPTY_FILTERS,
  FLAG_LABELS,
  PERIOD_LABELS,
  activeFilterCount,
  matchesFilters,
  type NoteFilters,
  type NoteFlagFilter,
  type NotePeriod,
} from '../filters'
import { sortNotes } from '../sync/merge'
import type { Note } from '../types'
import NoteCard from './NoteCard'

interface NoteListProps {
  title: string
  notes: Note[]
  selectedId: string | null
  emptyText: string
  onSelectNote: (id: string) => void
  onCreateNote: () => void
  className?: string
  /** Largura no desktop (painel arrastável). */
  width?: number
  /** Esconde a lista (com uma nota aberta). Sem isto, o botão não aparece. */
  onCollapse?: () => void
}

const SORTS: { value: NoteSort; label: string }[] = [
  { value: 'updated', label: 'Editadas recentemente' },
  { value: 'created', label: 'Criadas recentemente' },
  { value: 'title', label: 'Título (A–Z)' },
]

/** Atalho "/" foca o filtro, como em muitos apps (fora de campos de texto). */
function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  return Boolean(el?.closest('input, textarea, [contenteditable="true"]'))
}

export default function NoteList({
  title,
  notes,
  selectedId,
  emptyText,
  onSelectNote,
  onCreateNote,
  className,
  width,
  onCollapse,
}: NoteListProps) {
  const layout = useUiStore((s) => s.noteListLayout)
  const setLayout = useUiStore((s) => s.setNoteListLayout)
  const sort = useUiStore((s) => s.noteSort)
  const setSort = useUiStore((s) => s.setNoteSort)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<NoteFilters>(EMPTY_FILTERS)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const filterCount = activeFilterCount(filters)

  function toggleFlag(flag: NoteFlagFilter) {
    setFilters((f) => ({
      ...f,
      flags: f.flags.includes(flag) ? f.flags.filter((x) => x !== flag) : [...f.flags, flag],
    }))
  }
  const setPeriod = (period: NotePeriod) => setFilters((f) => ({ ...f, period: f.period === period ? 'any' : period }))

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const shown = useMemo(() => {
    const q = normalize(query.trim())
    const sorted = sort === 'updated' ? notes : sortNotes(notes, sort)
    const now = new Date()
    return sorted.filter(
      (n) => (!q || normalize(n.title || 'Sem título').includes(q)) && (filterCount === 0 || matchesFilters(n, filters, now))
    )
  }, [notes, query, sort, filters, filterCount])

  const filtering = query.trim().length > 0 || filterCount > 0
  const count = filtering
    ? `${shown.length} de ${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}`
    : `${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}`

  return (
    // animate-enter-left: também quando a lista volta a aparecer (mostrar a lista
    // recolhida; no celular, voltar da nota).
    <div
      className={cn(
        'flex h-full w-full shrink-0 animate-enter-left flex-col border-r border-border md:w-(--list-w)',
        className
      )}
      style={{ '--list-w': `${width ?? 320}px` } as React.CSSProperties}
    >
      <header className="flex shrink-0 flex-col gap-3 p-4 pb-3">
        <div className="flex items-start justify-between gap-2 max-md:items-center">
          <div className="min-w-0">
            {/* No celular o cabeçalho do app já mostra o título. */}
            <h2 className="truncate text-lg font-semibold text-foreground max-md:sr-only">{title}</h2>
            <p className="text-xs text-muted-foreground tabular-nums">{count}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                title={'Esconder a lista de notas (Ctrl/⌘ \\)'}
                aria-label="Esconder a lista de notas"
                className="hidden rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
              >
                <PanelLeftClose size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={onCreateNote}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition-[opacity,scale] hover:opacity-90 active:scale-95"
            >
              <Plus size={14} />
              Nova
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 transition-colors focus-within:border-ring">
            <Search size={13} className="shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setQuery('')
                  e.currentTarget.blur()
                }
                // Enter abre a primeira nota filtrada.
                if (e.key === 'Enter' && shown[0]) onSelectNote(shown[0].id)
              }}
              placeholder="Filtrar por título"
              aria-label="Filtrar notas por título"
              className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                aria-label="Limpar filtro"
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X size={12} />
              </button>
            ) : (
              <kbd className="hidden rounded border border-border px-1 font-sans text-[10px] text-muted-foreground md:inline">/</kbd>
            )}
          </label>

          <Menu>
            <MenuTrigger
              title="Filtros"
              aria-label={filterCount ? `Filtros (${filterCount} ativos)` : 'Filtros'}
              className={cn(
                'relative rounded-md p-1.5 transition-colors hover:bg-muted',
                filterCount ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <ListFilter size={14} />
              {filterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex size-3.5 animate-pop items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
                  {filterCount}
                </span>
              )}
            </MenuTrigger>
            <MenuContent align="end" className="min-w-52">
              <MenuLabel>Mostrar só notas</MenuLabel>
              {(Object.keys(FLAG_LABELS) as NoteFlagFilter[]).map((flag) => (
                <MenuItem key={flag} closeOnClick={false} onClick={() => toggleFlag(flag)}>
                  <Check className={cn(!filters.flags.includes(flag) && 'invisible')} />
                  {FLAG_LABELS[flag]}
                </MenuItem>
              ))}
              <MenuSeparator />
              <MenuLabel>Editadas</MenuLabel>
              {(Object.keys(PERIOD_LABELS) as Exclude<NotePeriod, 'any'>[]).map((period) => (
                <MenuItem key={period} closeOnClick={false} onClick={() => setPeriod(period)}>
                  <Check className={cn(filters.period !== period && 'invisible')} />
                  {PERIOD_LABELS[period]}
                </MenuItem>
              ))}
              {filterCount > 0 && (
                <>
                  <MenuSeparator />
                  <MenuItem onClick={() => setFilters(EMPTY_FILTERS)}>
                    <X />
                    Limpar filtros
                  </MenuItem>
                </>
              )}
            </MenuContent>
          </Menu>

          <Menu>
            <MenuTrigger
              title="Ordenar"
              aria-label="Ordenar notas"
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowDownUp size={14} />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuLabel>Ordenar por</MenuLabel>
              {SORTS.map((s) => (
                <MenuItem key={s.value} onClick={() => setSort(s.value)}>
                  <Check className={cn(sort !== s.value && 'invisible')} />
                  {s.label}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>

          <div role="radiogroup" aria-label="Exibição" className="flex rounded-md bg-muted p-0.5">
            {(
              [
                ['list', List, 'Lista'],
                ['grid', LayoutGrid, 'Grade (2 colunas)'],
              ] as const
            ).map(([value, Icon, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={layout === value}
                aria-label={label}
                title={label}
                onClick={() => setLayout(value)}
                className={cn(
                  'rounded p-1 transition-[color,background-color,box-shadow] duration-200',
                  layout === value
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon size={13} />
              </button>
            ))}
          </div>
        </div>
        {filterCount > 0 && (
          <div className="-mt-1 flex flex-wrap gap-1.5">
            {[
              ...filters.flags.map((flag) => ({ key: flag, label: FLAG_LABELS[flag], remove: () => toggleFlag(flag) })),
              ...(filters.period === 'any'
                ? []
                : [{ key: filters.period, label: PERIOD_LABELS[filters.period], remove: () => setPeriod(filters.period) }]),
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.remove}
                aria-label={`Remover filtro ${chip.label}`}
                className="inline-flex animate-appear items-center gap-1 rounded-full bg-primary/12 py-0.5 pr-1.5 pl-2 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
              >
                {chip.label}
                <X size={11} />
              </button>
            ))}
          </div>
        )}
      </header>

      {/* key: trocar de pasta/tag/filtro ou de exibição refaz a cascata de entrada. */}
      <div
        key={`${title}-${layout}`}
        ref={staggerRef}
        data-entering=""
        className={cn(
          'stagger min-h-0 flex-1 overflow-y-auto px-3 pb-4',
          layout === 'grid' ? 'grid auto-rows-min grid-cols-2 content-start gap-2' : 'flex flex-col gap-2'
        )}
      >
        {notes.length === 0 ? (
          <p className="col-span-2 mt-8 px-4 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : shown.length === 0 ? (
          <div className="col-span-2 mt-8 flex flex-col items-center gap-2 px-4 text-center text-sm text-muted-foreground">
            <p>
              {query.trim() ? `Nenhuma nota com “${query.trim()}” no título` : 'Nenhuma nota com esses filtros'}
              {query.trim() && filterCount ? ' e esses filtros' : ''}.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setFilters(EMPTY_FILTERS)
              }}
              className="text-xs font-medium text-primary hover:underline"
            >
              Limpar busca e filtros
            </button>
          </div>
        ) : (
          shown.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              isSelected={note.id === selectedId}
              onSelect={onSelectNote}
              variant={layout === 'grid' ? 'tile' : 'row'}
            />
          ))
        )}
      </div>
    </div>
  )
}
