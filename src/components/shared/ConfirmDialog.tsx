'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// ============================================================
// ConfirmDialog.tsx
// Reemplazo del confirm() nativo del navegador.
//
// Uso (promesa, sin estado manual):
//   const { confirmar, dialogo } = useConfirm()
//   ...
//   if (!(await confirmar({ titulo: '...', descripcion: '...' }))) return
//   ...
//   return (<>{dialogo} ...</>)
//
// No usa portal a proposito: asi hereda las variables de tema
// (.admin-theme oscuro / tema claro del cliente) del lugar donde
// se renderiza.
// ============================================================

export type ConfirmVariant = 'danger' | 'warning' | 'default'

export interface ConfirmOptions {
  titulo: string
  descripcion?: ReactNode
  confirmarTexto?: string
  cancelarTexto?: string
  variante?: ConfirmVariant
}

interface ConfirmDialogProps extends ConfirmOptions {
  abierto: boolean
  cargando?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

function DialogIcon({ variante }: { variante: ConfirmVariant }) {
  const common = {
    width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  if (variante === 'danger') {
    return (
      <svg {...common}>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
    )
  }
  if (variante === 'warning') {
    return (
      <svg {...common}>
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  )
}

const ICON_STYLES: Record<ConfirmVariant, string> = {
  danger: 'bg-destructive/15 text-destructive ring-destructive/25',
  warning: 'bg-amber-500/15 text-amber-500 ring-amber-500/25',
  default: 'bg-primary/15 text-primary ring-primary/25',
}

const CONFIRM_STYLES: Record<ConfirmVariant, string> = {
  danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
  warning: 'bg-amber-500 text-black hover:bg-amber-500/90',
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
}

export function ConfirmDialog({
  abierto,
  titulo,
  descripcion,
  confirmarTexto = 'Confirmar',
  cancelarTexto = 'Cancelar',
  variante = 'default',
  cargando = false,
  onConfirmar,
  onCancelar,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!abierto) return
    cancelRef.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !cargando) onCancelar()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [abierto, cargando, onCancelar])

  if (!abierto) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={() => { if (!cargando) onCancelar() }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby={descripcion ? 'confirm-dialog-desc' : undefined}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={cn(
            'mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ring-8',
            ICON_STYLES[variante]
          )}
        >
          <DialogIcon variante={variante} />
        </div>

        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-foreground">
          {titulo}
        </h2>
        {descripcion && (
          <div id="confirm-dialog-desc" className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {descripcion}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancelar}
            disabled={cargando}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-border bg-transparent px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {cancelarTexto}
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={cargando}
            className={cn(
              'inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-60',
              CONFIRM_STYLES[variante]
            )}
          >
            {cargando ? 'Procesando...' : confirmarTexto}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Hook que imita `await confirm(...)` pero con el modal propio.
 * Devuelve `confirmar(opciones) => Promise<boolean>` y `dialogo`,
 * que debe renderizarse una vez dentro del componente.
 */
export function useConfirm() {
  const [opciones, setOpciones] = useState<ConfirmOptions | null>(null)
  const resolverRef = useRef<((v: boolean) => void) | null>(null)

  const confirmar = useCallback((o: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current?.(false)
      resolverRef.current = resolve
      setOpciones(o)
    })
  }, [])

  const cerrar = useCallback((valor: boolean) => {
    resolverRef.current?.(valor)
    resolverRef.current = null
    setOpciones(null)
  }, [])

  const handleCancelar = useCallback(() => cerrar(false), [cerrar])
  const handleConfirmar = useCallback(() => cerrar(true), [cerrar])

  const dialogo = (
    <ConfirmDialog
      abierto={opciones !== null}
      titulo={opciones?.titulo ?? ''}
      descripcion={opciones?.descripcion}
      confirmarTexto={opciones?.confirmarTexto}
      cancelarTexto={opciones?.cancelarTexto}
      variante={opciones?.variante}
      onConfirmar={handleConfirmar}
      onCancelar={handleCancelar}
    />
  )

  return { confirmar, dialogo }
}
