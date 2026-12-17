'use client'

import { FolderX } from 'lucide-react'

import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { colorClass } from '../colors'
import type { FolderWithCount } from '../types'

/** Valor da opção "Sem pasta" (o Select precisa de um texto, não de null). */
const NONE = '__none__'

interface FolderPickerProps {
  folders: FolderWithCount[]
  value: string | null
  onChange: (folderId: string | null) => void
  /** `breadcrumb` = estilo do caminho no topo da nota; `default` = campo com borda. */
  variant?: 'default' | 'breadcrumb'
}

/** Pasta da nota, com a bolinha de cor de cada pasta. */
export default function FolderPicker({ folders, value, onChange, variant = 'default' }: FolderPickerProps) {
  const breadcrumb = variant === 'breadcrumb'
  return (
    <Select
      aria-label="Pasta da nota"
      value={value ?? NONE}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
      size="sm"
      variant={breadcrumb ? 'ghost' : 'outline'}
      className={cn(breadcrumb ? 'max-w-[11rem] text-sm text-muted-foreground hover:text-foreground' : 'max-w-[12rem]')}
      options={[
        { value: NONE, label: 'Sem pasta', icon: <FolderX size={13} className="shrink-0 text-muted-foreground" /> },
        ...folders.map((folder) => ({
          value: folder.id,
          label: folder.name,
          icon: <span className={cn('size-2 shrink-0 rounded-full', colorClass(folder.color))} />,
        })),
      ]}
    />
  )
}
