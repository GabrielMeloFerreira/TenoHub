'use client'

import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { ChevronRight } from 'lucide-react'

import { cn } from '@/lib/utils'

/*
 * Menu suspenso (base-ui) com o visual do app. Acessível por teclado: setas navegam,
 * Enter seleciona, Esc fecha.
 */

const Menu = MenuPrimitive.Root
const MenuTrigger = MenuPrimitive.Trigger

function MenuContent({
  className,
  align = 'end',
  side = 'bottom',
  sideOffset = 4,
  children,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, 'align' | 'side' | 'sideOffset'>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align={align} side={side} sideOffset={sideOffset} className="z-[100] outline-none">
        <MenuPrimitive.Popup
          className={cn(
            'min-w-44 origin-(--transform-origin) rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md outline-none',
            'transition-[transform,opacity] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0',
            className
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function MenuItem({
  className,
  destructive,
  ...props
}: MenuPrimitive.Item.Props & { destructive?: boolean }) {
  return (
    <MenuPrimitive.Item
      className={cn(
        'flex cursor-default items-center gap-2 rounded px-2 py-1.5 outline-none select-none',
        'data-highlighted:bg-muted data-disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground',
        destructive && 'text-destructive data-highlighted:bg-destructive/10 [&_svg]:text-destructive',
        className
      )}
      {...props}
    />
  )
}

function MenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return <MenuPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}

function MenuLabel({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div className={cn('px-2 pt-1 pb-0.5 text-xs text-muted-foreground', className)} {...props} />
  )
}

/** Submenu (ex.: "Mover para pasta ›"). Funciona no menu suspenso e no de botão direito. */
const MenuSubmenu = MenuPrimitive.SubmenuRoot

function MenuSubmenuTrigger({ className, children, ...props }: MenuPrimitive.SubmenuTrigger.Props) {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(
        'flex cursor-default items-center gap-2 rounded px-2 py-1.5 outline-none select-none',
        'data-highlighted:bg-muted data-popup-open:bg-muted data-disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground',
        className
      )}
      {...props}
    >
      {children}
      <ChevronRight className="ml-auto" />
    </MenuPrimitive.SubmenuTrigger>
  )
}

function MenuSubContent(props: React.ComponentProps<typeof MenuContent>) {
  return <MenuContent side="inline-end" align="start" sideOffset={2} {...props} />
}

export {
  Menu,
  MenuTrigger,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuLabel,
  MenuSubmenu,
  MenuSubmenuTrigger,
  MenuSubContent,
}
