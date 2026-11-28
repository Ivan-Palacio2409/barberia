// src/components/admin/lista-espera/ModalWhatsApp.tsx
'use client'

import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { construirEnlaceWhatsApp, normalizarTelefonoWhatsApp } from '@/lib/whatsapp'

// ============================================================
// ModalWhatsApp.tsx
// Se abre después de "Agendar cita" o "Avisar que hay cupo" en la
// lista de espera (y desde el calendario / detalle de cita). Muestra
// el mensaje ya redactado para el cliente; la administradora puede
// ajustarlo y pulsar "Abrir WhatsApp": se abre el chat de ESE cliente
// con el texto precargado y solo queda darle "Enviar".
//
// Por qué un botón y no abrir WhatsApp automáticamente: los
// navegadores bloquean las ventanas que se abren después de una
// llamada asíncrona (la acción del servidor). Con un clic directo
// del usuario nunca se bloquea.
// ============================================================

interface Props {
  titulo: string
  resumen: string
  nombre: string
  telefono: string
  mensaje: string
  onClose: () => void
}

export function ModalWhatsApp({ titulo, resumen, nombre, telefono, mensaje, onClose }: Props) {
  const [texto, setTexto] = useState(mensaje)
  const [copiado, setCopiado] = useState(false)
  // El portal solo se monta en el cliente (evita desajustes de hidratación)
  const [montado, setMontado] = useState(false)
  useEffect(() => setMontado(true), [])

  // Cerrar con Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!montado) return null

  const enlace = construirEnlaceWhatsApp(telefono, texto)
  const numero = normalizarTelefonoWhatsApp(telefono)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      // Sin permiso de portapapeles: el texto sigue visible para copiarlo a mano
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-2xl bg-card p-6 shadow-xl max-h-[92dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-semibold text-foreground">{titulo}</h2>
            {resumen && <p className="mt-0.5 text-sm text-muted-foreground">{resumen}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Destinatario */}
        <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enviar a</p>
          <p className="mt-0.5 font-medium text-foreground">{nombre}</p>
          <p className="text-muted-foreground">
            {telefono}
            {numero && <span className="text-xs"> · WhatsApp +{numero}</span>}
          </p>
        </div>

        {/* Mensaje editable */}
        <div className="space-y-1.5">
          <label htmlFor="mensaje-whatsapp" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Mensaje (puedes editarlo)
          </label>
          <textarea
            id="mensaje-whatsapp"
            rows={9}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        {!enlace && (
          <p role="alert" className="rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">
            El teléfono de este cliente no parece un número válido, así que no se puede abrir WhatsApp.
            Corrígelo en su ficha de cliente.
          </p>
        )}

        {/* Acciones */}
        <div className="flex flex-col gap-2 sm:flex-row">
          {enlace ? (
            <a
              href={enlace}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-green-700"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.2-3.58.94.96-3.49-.22-.36a9.44 9.44 0 0 1-1.45-5.04c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.9.99 6.69 2.78a9.4 9.4 0 0 1 2.77 6.7c0 5.22-4.25 9.46-9.47 9.46zM20.52 3.45A11.4 11.4 0 0 0 12.05 0C5.73 0 .59 5.14.59 11.45c0 2.02.53 3.99 1.53 5.73L.5 23.5l6.46-1.69a11.44 11.44 0 0 0 5.09 1.2h.01c6.32 0 11.46-5.14 11.46-11.46 0-3.06-1.19-5.94-3.36-8.1z" />
              </svg>
              Abrir WhatsApp
            </a>
          ) : (
            <span className="inline-flex flex-1 cursor-not-allowed items-center justify-center rounded-lg bg-muted px-4 py-2.5 text-sm font-medium text-muted-foreground">
              Abrir WhatsApp
            </span>
          )}
          <button
            type="button"
            onClick={copiar}
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            {copiado ? 'Copiado' : 'Copiar mensaje'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
