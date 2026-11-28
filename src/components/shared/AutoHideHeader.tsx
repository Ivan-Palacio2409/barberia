'use client'

// ============================================================
// src/components/shared/AutoHideHeader.tsx
// <header> que se esconde al bajar y reaparece al subir un poco.
// Lo usan el navbar del sitio público y el del panel admin
// (el del admin es Server Component, por eso la animación vive
// en este wrapper cliente y los hijos le llegan ya renderizados).
// ============================================================

import type { HTMLAttributes } from 'react'
import { useHideOnScroll } from '@/hooks/useHideOnScroll'
import { cn } from '@/lib/utils'

interface AutoHideHeaderProps extends HTMLAttributes<HTMLElement> {
  /** true = no ocultar (ej. mientras el menú móvil está abierto). */
  disabled?: boolean
}

export function AutoHideHeader({
  disabled = false,
  className,
  children,
  onFocusCapture,
  ...rest
}: AutoHideHeaderProps) {
  const { hidden, show } = useHideOnScroll({ disabled })

  return (
    <header
      {...rest}
      className={cn(
        className,
        'transition-transform duration-300 ease-out will-change-transform motion-reduce:transition-none',
        hidden && '-translate-y-full',
      )}
      // Si alguien navega con teclado (Tab) hacia la barra, que se vea.
      onFocusCapture={(e) => {
        show()
        onFocusCapture?.(e)
      }}
    >
      {children}
    </header>
  )
}
