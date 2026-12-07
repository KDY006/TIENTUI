import * as Primitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from './button'

export const Dialog = Primitive.Root
export const DialogTrigger = Primitive.Trigger
export const DialogClose = Primitive.Close

export function DialogContent({ children, title, description, className, ...props }:
  Omit<ComponentProps<typeof Primitive.Content>, 'title'> & { title: string; description?: ReactNode }) {
  // Preserve the invoking control for dialogs opened programmatically.
  const [previous] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null)
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="dialog-overlay" />
      <Primitive.Content
        className={cn('dialog-content', className)}
        {...(!description ? { 'aria-describedby': undefined } : {})}
        onCloseAutoFocus={event => {
          const target = previous?.isConnected && previous !== document.body
            ? previous : document.getElementById('main-content')
          if (!target) return
          event.preventDefault()
          target.focus()
        }}
        {...props}
      >
        <header className="dialog-heading">
          <Primitive.Title>{title}</Primitive.Title>
          {description && <Primitive.Description>{description}</Primitive.Description>}
          <Primitive.Close asChild><Button variant="ghost" size="icon" aria-label="Đóng"><X size={18} /></Button></Primitive.Close>
        </header>
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  )
}
