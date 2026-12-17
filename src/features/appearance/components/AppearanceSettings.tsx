'use client'

import { Check, Lock, Monitor } from 'lucide-react'
import { motion } from 'motion/react'

import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import {
  ACCENTS,
  EDITOR_FONTS,
  FONT_SCALE,
  THEMES,
  type Appearance,
  type ThemeChoice,
} from '../catalog'
import { useAppearance } from '../hooks'
import ProBadge from './ProBadge'

/** Mola dos anéis de seleção que deslizam de uma opção para a outra (layoutId). */
const SLIDE = { type: 'spring', stiffness: 520, damping: 38 } as const

/** Seção "Aparência" das configurações, no estilo dos temas do Discord. */
export default function AppearanceSettings({ isPro }: { isPro: boolean }) {
  const { appearance, saved, update } = useAppearance(isPro)
  const baseThemes = THEMES.filter((t) => t.tier === 'free')
  const proThemes = THEMES.filter((t) => t.tier === 'pro')

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h4 className="mb-2 text-xs font-medium text-muted-foreground">Tema</h4>
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {baseThemes.map((t) => (
            <ThemeTile
              key={t.id}
              label={t.name}
              selected={appearance.theme === t.id}
              onSelect={() => update({ theme: t.id })}
              preview={
                <span className="flex h-full w-full overflow-hidden rounded-md" style={{ background: t.swatch[0] }}>
                  <span className="h-full w-1/3" style={{ background: t.swatch[0], filter: 'brightness(0.92)' }} />
                  <span className="m-1.5 flex flex-1 flex-col gap-1 rounded p-1" style={{ background: t.swatch[1] }}>
                    <span className="h-1.5 w-3/4 rounded-full" style={{ background: t.swatch[2] }} />
                    <span className="h-1 w-1/2 rounded-full opacity-40" style={{ background: t.mode === 'dark' ? '#fff' : '#000' }} />
                  </span>
                </span>
              }
            />
          ))}
          <ThemeTile
            label="Sistema"
            selected={appearance.theme === 'system'}
            onSelect={() => update({ theme: 'system' })}
            preview={
              <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-md bg-[linear-gradient(135deg,#f8f5ee_50%,#1a1612_50%)]">
                <Monitor size={18} className="text-[#b4561f] drop-shadow" />
              </span>
            }
          />
        </div>
      </div>

      <div>
        <h4 className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          Temas de cor <ProBadge />
          {!isPro && <span className="font-normal">Clique para ver uma prévia</span>}
        </h4>
        <div role="radiogroup" aria-label="Temas de cor" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {proThemes.map((t) => (
            <ThemeTile
              key={t.id}
              label={t.name}
              locked={!isPro}
              selected={appearance.theme === t.id}
              onSelect={() => update({ theme: t.id as ThemeChoice })}
              preview={<span className="block h-full w-full rounded-md" style={{ background: t.gradient }} />}
            />
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-medium text-muted-foreground">Cor de destaque</h4>
        <div role="radiogroup" aria-label="Cor de destaque" className="flex flex-wrap items-center gap-2">
          {ACCENTS.filter((a) => a.id !== 'custom').map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={appearance.accent === a.id}
              aria-label={a.name}
              title={a.name}
              onClick={() => update({ accent: a.id })}
              className="group relative inline-flex size-8 items-center justify-center rounded-full"
            >
              {appearance.accent === a.id && <SelectionRing id="accent-ring" />}
              <motion.span
                className={cn(
                  'size-6 rounded-full',
                  !a.hex && 'bg-[conic-gradient(from_180deg,#c2632b,#4c79c9,#3a9a63,#855dbf,#d14c36,#c2632b)] opacity-70'
                )}
                style={a.hex ? { background: a.hex } : undefined}
                initial={false}
                animate={{ scale: appearance.accent === a.id ? 0.82 : 1 }}
                whileHover={{ scale: appearance.accent === a.id ? 0.88 : 1.12 }}
                whileTap={{ scale: 0.75 }}
                transition={{ type: 'spring', stiffness: 600, damping: 20 }}
              />
            </button>
          ))}
          <label
            title="Cor personalizada (Pro)"
            className={cn(
              'relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-2 pr-2.5 pl-1 text-xs text-muted-foreground',
              appearance.accent === 'custom' ? 'border-transparent' : 'border-border'
            )}
          >
            {appearance.accent === 'custom' && <SelectionRing id="accent-ring" inset="-inset-[2px]" />}
            <span className="size-6 rounded-full border border-border" style={{ background: appearance.customAccent }} />
            Personalizada
            {!isPro && <Lock size={11} />}
            <input
              type="color"
              aria-label="Cor personalizada"
              value={appearance.customAccent}
              onChange={(e) => update({ accent: 'custom', customAccent: e.target.value })}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            Tamanho do texto
            <span className="tabular-nums">{Math.round(saved.fontScale * 100)}%</span>
          </span>
          <input
            type="range"
            min={FONT_SCALE.min}
            max={FONT_SCALE.max}
            step={FONT_SCALE.step}
            value={saved.fontScale}
            onChange={(e) => update({ fontScale: Number(e.target.value) })}
            className="accent-primary"
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">Fonte das notas</span>
          <div role="radiogroup" aria-label="Fonte das notas" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {EDITOR_FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={saved.editorFont === f.id}
                onClick={() => update({ editorFont: f.id as Appearance['editorFont'] })}
                className={cn(
                  'relative rounded-md px-2 py-1.5 text-xs transition-colors',
                  saved.editorFont === f.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
                style={{ fontFamily: f.css }}
              >
                {saved.editorFont === f.id && (
                  <motion.span
                    layoutId="font-pill"
                    transition={SLIDE}
                    className="absolute inset-0 rounded-md bg-background shadow-xs"
                    style={{ borderRadius: 6 }}
                  />
                )}
                <span className="relative block text-base leading-none">Aa</span>
                <span className="relative">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
        <span>
          <span className="block text-sm text-foreground">Comemorar ao concluir tarefas</span>
          <span className="block text-xs text-muted-foreground">Um confete rápido quando uma tarefa vai para “concluída”.</span>
        </span>
        <Switch checked={saved.celebrate} onCheckedChange={(celebrate) => update({ celebrate })} />
      </label>
    </div>
  )
}

function ThemeTile({
  label,
  selected,
  locked,
  preview,
  onSelect,
}: {
  label: string
  selected: boolean
  locked?: boolean
  preview: React.ReactNode
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={locked ? `${label} (Pro — prévia)` : label}
      onClick={onSelect}
      className="group flex flex-col items-center gap-1.5 text-xs text-muted-foreground"
    >
      <motion.span
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.96 }}
        className={cn(
          'relative block h-14 w-full rounded-lg border-2 p-0.5 transition-colors',
          selected ? 'border-transparent' : 'border-border group-hover:border-muted-foreground/50'
        )}
      >
        {preview}
        {selected && (
          <motion.span
            layoutId="theme-ring"
            transition={SLIDE}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2px] rounded-lg border-2 border-primary"
            style={{ borderRadius: 8 }}
          />
        )}
        {selected && (
          <motion.span
            initial={{ scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.08 }}
            className="absolute -top-1.5 -right-1.5 inline-flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <Check size={10} strokeWidth={3} />
          </motion.span>
        )}
        {locked && !selected && (
          <span className="absolute right-1 bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-black/45 text-white">
            <Lock size={9} />
          </span>
        )}
      </motion.span>
      <span className={cn(selected && 'font-medium text-foreground')}>{label}</span>
    </button>
  )
}

/** Anel que marca a opção escolhida e desliza até a nova quando ela muda. */
function SelectionRing({ id, inset = 'inset-0' }: { id: string; inset?: string }) {
  return (
    <motion.span
      layoutId={id}
      transition={SLIDE}
      aria-hidden="true"
      className={cn('pointer-events-none absolute rounded-full border-2 border-foreground', inset)}
      style={{ borderRadius: 999 }}
    />
  )
}
