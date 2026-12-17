'use client'

import { ContextMenu as ContextMenuPrimitive } from '@base-ui/react/context-menu'

import { cn } from '@/lib/utils'

/*
 * Menu do botão direito (base-ui), com o visual dos menus do app. No celular abre com um
 * toque longo. Os itens são os de `menu.tsx` (MenuItem, MenuSeparator, submenus...).
 *
 * O gatilho não tem caixa própria (display: contents): envolve o elemento sem mudar o
 * layout (grade, flex) e o menu abre onde o ponteiro está.
 */

const ContextMenu = ContextMenuPrimitive.Root

function ContextMenuTrigger({ className, ...props }: Omit<ContextMenuPrimitive.Trigger.Props, 'className'> & { className?: string }) {
  return <ContextMenuPrimitive.Trigger className={cn('contents', className)} {...props} />
}

function ContextMenuContent({
  className,
  children,
  ...props
}: Omit<ContextMenuPrimitive.Popup.Props, 'className'> & { className?: string }) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Positioner className="z-[100] outline-none">
        <ContextMenuPrimitive.Popup
          className={cn(
            'min-w-48 origin-(--transform-origin) rounded-md border border-border bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none',
            'transition-[transform,opacity] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0',
            className
          )}
          {...props}
        >
          {children}
        </ContextMenuPrimitive.Popup>
      </ContextMenuPrimitive.Positioner>
    </ContextMenuPrimitive.Portal>
  )
}

export { ContextMenu, ContextMenuTrigger, ContextMenuContent }
