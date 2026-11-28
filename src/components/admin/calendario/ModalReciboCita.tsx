'use client'

import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import type { CitaCalendario } from '@/types'
import Link from 'next/link'
import { formatFechaLarga } from '@/lib/disponibilidad-utils'
import { conVolver } from '@/lib/volver'
import { construirEnlaceWhatsApp, mensajeCitaConfirmada } from '@/lib/whatsapp'

// ============================================================
// ModalReciboCita.tsx
// Recibo rápido de una cita: se abre al hacer clic en un bloque
// del calendario (CitaBloque), sin necesidad de navegar a la
// página completa de la cita. Todos los datos ya vienen en el
// objeto `cita` que usa el propio calendario, así que no hace
// falta una petición adicional al servidor.
//
// Fix: cada bloque de cita en la grilla (VistaDia/VistaSemana/
// VistaMes) vive dentro de un contenedor "absolute z-10" — eso
// crea su propio contexto de apilamiento. Como este modal antes
// se renderizaba como hijo directo de ese mismo bloque, su
// "z-50" solo se comparaba DENTRO de ese contexto local, no
// contra el resto de la página: otra celda del calendario
// (renderizada despues en el DOM, con su propio z-10) terminaba
// pintandose por ENCIMA del modal aunque tuviera un z-index
// mayor. Se soluciona con un portal a document.body para que el
// modal quede fuera de cualquier contexto de apilamiento de la
// grilla del calendario.
// ============================================================

interface Props {
  cita: CitaCalendario
  onClose: () => void
}

function formatPrecio(n: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(n)
}

function duracionMinutos(inicio: string, fin: string): number {
  const [h1, m1] = inicio.slice(0, 5).split(':').map(Number)
  const [h2, m2] = fin.slice(0, 5).split(':').map(Number)
  return (h2 * 60 + m2) - (h1 * 60 + m1)
}

export function ModalReciboCita({ cita, onClose }: Props) {
  const duracion = duracionMinutos(cita.hora_inicio, cita.hora_fin)

  // El portal solo puede montarse en el cliente, una vez que
  // document existe (evita mismatches de hidratacion en SSR).
  const [montado, setMontado] = useState(false)
  useEffect(() => setMontado(true), [])
  if (!montado) return null

  // Pantalla actual (con día y vista del calendario): a ella vuelve la ficha del cliente.
  const origen = `${window.location.pathname}${window.location.search}`
  const hrefCliente = conVolver(`/admin/clientes/${cita.cliente.id}`, origen)

  // Mensaje de confirmación listo para enviar por WhatsApp (solo si la cita sigue vigente)
  const enlaceWhatsApp =
    cita.estado === 'cancelada'
      ? null
      : construirEnlaceWhatsApp(
          cita.cliente.telefono,
          mensajeCitaConfirmada({
            nombre: cita.cliente.nombre,
            fecha: cita.fecha,
            hora: cita.hora_inicio,
            horaFin: cita.hora_fin,
            servicios: cita.servicios.map((s) => s.nombre),
            precioTotal: cita.precio_total,
          })
        )

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-display font-semibold text-foreground">Detalle de la cita</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="divide-y divide-border">
          <Fila icon={<IconCalendario />} label="FECHA">
            {formatFechaLarga(cita.fecha)}
          </Fila>

          <Fila icon={<IconReloj />} label="HORARIO">
            {cita.hora_inicio.slice(0, 5)} — {cita.hora_fin.slice(0, 5)} ({duracion} min)
          </Fila>

          <Fila icon={<IconPersona />} label="CLIENTE">
            <span className="block">{cita.cliente.nombre}</span>
            <span className="block text-muted-foreground font-normal">{cita.cliente.telefono}</span>
            <Link
              href={hrefCliente}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Ver cliente
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </Link>
          </Fila>

          <div className="py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              <IconTijeras />
              Servicios
            </div>
            <div className="space-y-1">
              {cita.servicios.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-sm text-foreground">
                  <span>{s.nombre}</span>
                  <span>{formatPrecio(s.precio)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-sm font-medium text-foreground">Total estimado</span>
          <span className="text-lg font-display font-semibold text-primary">
            {formatPrecio(cita.precio_total)}
          </span>
        </div>

        {cita.notas && (
          <p className="text-xs text-muted-foreground border-t border-border pt-3">
            <span className="font-medium">Notas: </span>
            {cita.notas}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          {enlaceWhatsApp && (
            <a
              href={enlaceWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              title="Abre el WhatsApp del cliente con los detalles de su cita"
              className="flex-1 py-2 rounded-lg border border-green-300 text-center text-sm font-medium text-green-700 hover:bg-green-50 transition-colors"
            >
              WhatsApp
            </a>
          )}
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── Fila con icono ──────────────────────────────────────────
function Fila({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3 first:pt-0">
      <span className="text-primary mt-0.5">{icon}</span>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="text-sm font-medium text-foreground">{children}</p>
      </div>
    </div>
  )
}

// ── Iconos ────────────────────────────────────────────────────
function IconCalendario() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}

function IconReloj() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  )
}

function IconPersona() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  )
}

function IconTijeras() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <line x1="20" y1="4" x2="8.12" y2="15.88" />
      <line x1="14.47" y1="14.48" x2="20" y2="20" />
      <line x1="8.12" y1="8.12" x2="12" y2="12" />
    </svg>
  )
}