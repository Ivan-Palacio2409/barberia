// src/components/mis-citas/CitaCard.tsx
'use client'

import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { citaYaTieneResena } from '@/services/resenas'
import { marcarAsistencia } from '@/services/citas'
import { ModalResena } from './ModalResena'
import {
  DIAS_LIMITE_RESENA,
  HORAS_MIN_PARA_REAGENDAR,
  dentroPlazoResena,
  limiteResenaLegible,
  puedeReagendarCita,
} from '@/lib/citas/reglas'
import type { CitaConServicios, EstadoCita } from '@/types'

// ============================================================
// CitaCard.tsx — Fase 26 (+ flujo de asistencia post-cita)
//
// Reseñas (ajuste solicitado):
//  - En el historial, al tocar una cita COMPLETADA se abre un panel
//    con la opción "Dejar reseña".
//  - La reseña tiene caducidad: solo se puede dejar hasta
//    DIAS_LIMITE_RESENA días después de que terminó la cita (ver
//    src/lib/citas/reglas.ts). Pasado ese plazo el panel solo avisa
//    que ya venció. La base de datos repite la regla (migración 045).
//  - Una cita ya reseñada no se puede volver a reseñar.
//
// Reagendar (ajuste solicitado):
//  - Solo se puede hasta HORAS_MIN_PARA_REAGENDAR (12) horas antes de
//    la cita; con menos tiempo el botón queda desactivado.
// ============================================================

const ESTADO_CONFIG: Record<
  EstadoCita,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'destructive' | 'warning' | 'outline' | 'gold' }
> = {
  pendiente:  { label: 'Pendiente',  variant: 'warning' },
  confirmada: { label: 'Confirmada', variant: 'success' },
  completada: { label: 'Completada', variant: 'gold' },
  cancelada:  { label: 'Cancelada',  variant: 'destructive' },
  no_asistio: { label: 'No asististe', variant: 'outline' },
}

// ── Iconos SVG ───────────────────────────────────────────────
function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" />
    </svg>
  )
}

function ScissorsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
    </svg>
  )
}

function EditIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4Z" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

function StarIcon({ filled }: { filled?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  )
}

// ── Props ────────────────────────────────────────────────────
interface CitaCardProps {
  cita: CitaConServicios
  clienteId?: string          // necesario para confirmar asistencia
  onReagendar: (cita: CitaConServicios) => void
  onCancelar: (cita: CitaConServicios) => void
  /** Se llama después de registrar asistencia, para recargar la lista. */
  onAsistenciaActualizada?: () => void
}

// ── Utilidades de formato ────────────────────────────────────
function formatearFecha(fecha: string): string {
  const d = new Date(fecha + 'T00:00:00')
  return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function formatearHora(hora: string): string {
  const [h, m] = hora.split(':')
  const hNum = parseInt(h, 10)
  const ampm = hNum >= 12 ? 'pm' : 'am'
  const h12 = hNum % 12 || 12
  return `${h12}:${m} ${ampm}`
}

function formatearPrecio(precio?: number): string {
  if (!precio) return ''
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(precio)
}

// ── Componente principal ─────────────────────────────────────
export function CitaCard({ cita, clienteId, onReagendar, onCancelar, onAsistenciaActualizada }: CitaCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [yaReseno, setYaReseno] = useState<boolean | null>(null)
  const [panelResenaAbierto, setPanelResenaAbierto] = useState(false)
  const [modalResenaAbierto, setModalResenaAbierto] = useState(false)

  const finPaso = new Date(`${cita.fecha}T${cita.hora_fin}`).getTime() < Date.now()
  const estaAbierta = cita.estado === 'pendiente' || cita.estado === 'confirmada'
  const esActiva = estaAbierta && !finPaso
  // Una cita agendada cuya hora ya pasó se ve como "Completada" (en la base
  // de datos se actualiza sola, esto solo evita ver "Confirmada" mientras tanto).
  const estadoVisible: EstadoCita = estaAbierta && finPaso ? 'completada' : cita.estado
  const config = ESTADO_CONFIG[estadoVisible]
  const esCompletada = cita.estado === 'completada'
  // Ya pasó la hora y nadie confirmó si el cliente fue: puede responder
  // "Sí asistí" o "No asistí".
  const necesitaAsistencia =
    finPaso && (estaAbierta || (cita.estado === 'completada' && cita.asistio == null))
  // Marcada como "No asistió": puede corregirlo si fue un error.
  const puedeCorregirAsistencia = cita.estado === 'no_asistio'
  const [confirmandoAsistencia, setConfirmandoAsistencia] = useState(false)
  const [asistenciaEnviada, setAsistenciaEnviada] = useState(false)

  const confirmarAsistencia = async (asistio: boolean) => {
    if (!clienteId) return
    setConfirmandoAsistencia(true)
    const resultado = await marcarAsistencia(cita.id, clienteId, asistio, 'cliente')
    setConfirmandoAsistencia(false)
    if (resultado) {
      setAsistenciaEnviada(true)
      onAsistenciaActualizada?.()
    }
  }

  const servicios = cita.cita_servicios?.map((cs) => cs.servicio) ?? []

  // Verificar si ya tiene resena (solo para completadas)
  useEffect(() => {
    if (!esCompletada) return
    citaYaTieneResena(cita.id).then(setYaReseno)
  }, [cita.id, esCompletada])

  // ── Reseña con caducidad ────────────────────────────────────
  // Solo citas completadas; el plazo corre desde que terminó la cita.
  const dentroPlazo = dentroPlazoResena(cita.fecha, cita.hora_fin)
  const puedeDejarResena = esCompletada && yaReseno === false && dentroPlazo

  // ── Reagendar: solo hasta 12 horas antes ────────────────────
  const reagendarPermitido = puedeReagendarCita(cita.fecha, cita.hora_inicio)

  return (
    <>
      <article
        className={cn(
          'rounded-2xl border border-border bg-card transition-shadow hover:shadow-md',
          cita.estado === 'cancelada' && 'opacity-70'
        )}
      >
        {/* Cabecera — en citas completadas se puede tocar para dejar la reseña */}
        <div
          className={cn(
            'flex items-start justify-between gap-4 p-5 sm:p-6',
            esCompletada && 'cursor-pointer select-none'
          )}
          {...(esCompletada
            ? {
                role: 'button',
                tabIndex: 0,
                'aria-expanded': panelResenaAbierto,
                onClick: () => setPanelResenaAbierto((v) => !v),
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setPanelResenaAbierto((v) => !v)
                  }
                },
              }
            : {})}
        >
          <div className="flex flex-col gap-2 min-w-0">
            {/* Fecha y hora */}
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarIcon />
                <span className="capitalize">{formatearFecha(cita.fecha)}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <ClockIcon />
                <span>{formatearHora(cita.hora_inicio)} – {formatearHora(cita.hora_fin)}</span>
              </span>
            </div>

            {/* Servicios (resumen) */}
            {servicios.length > 0 && (
              <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <ScissorsIcon />
                <span className="truncate">
                  {servicios.length === 1
                    ? servicios[0].nombre
                    : `${servicios[0].nombre} + ${servicios.length - 1} mas`}
                </span>
              </div>
            )}

            {/* Precio */}
            {cita.precio_total && (
              <p className="text-sm font-semibold text-foreground">
                {formatearPrecio(cita.precio_total)}
              </p>
            )}

            {/* Pista para dejar reseña (solo si todavía se puede) */}
            {puedeDejarResena && !panelResenaAbierto && (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                <StarIcon />
                Toca para dejar tu reseña
              </p>
            )}
          </div>

          {/* Badge de estado */}
          <div className="shrink-0">
            <Badge variant={config.variant}>{config.label}</Badge>
          </div>
        </div>

        {/* Panel de reseña — al tocar una cita completada */}
        {esCompletada && panelResenaAbierto && (
          <div className="border-t border-border px-5 py-4 sm:px-6">
            {yaReseno === null ? (
              <p className="text-sm text-muted-foreground">Cargando...</p>
            ) : yaReseno ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <StarIcon filled />
                Ya dejaste tu reseña de esta cita. ¡Gracias!
              </p>
            ) : dentroPlazo ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Cuéntanos cómo te fue. Puedes dejar tu reseña hasta el{' '}
                  <span className="font-medium text-foreground">
                    {limiteResenaLegible(cita.fecha, cita.hora_fin)}
                  </span>.
                </p>
                <Button
                  size="sm"
                  onClick={() => setModalResenaAbierto(true)}
                  className="h-8 shrink-0 gap-1.5 text-xs"
                >
                  <StarIcon />
                  Dejar reseña
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                El plazo para dejar la reseña de esta cita ya venció (solo se puede hasta{' '}
                {DIAS_LIMITE_RESENA} días después de la cita).
              </p>
            )}
          </div>
        )}

        {/* Detalle expandible */}
        {expanded && servicios.length > 1 && (
          <div className="border-t border-border px-5 py-4 sm:px-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Servicios
            </p>
            <ul className="space-y-1.5">
              {servicios.map((s) => (
                <li key={s.id} className="flex items-center justify-between text-sm text-foreground">
                  <span>{s.nombre}</span>
                  <span className="text-muted-foreground">
                    {formatearPrecio(s.precio)} · {s.duracion_minutos} min
                  </span>
                </li>
              ))}
            </ul>
            {cita.notas && (
              <p className="mt-3 text-sm text-muted-foreground italic">
                Nota: {cita.notas}
              </p>
            )}
          </div>
        )}

        {/* Acciones */}
        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3 sm:px-6">
          {/* Expandir detalle si hay varios servicios */}
          {servicios.length > 1 && (
            <button
              onClick={() => setExpanded((v) => !v)}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              {expanded ? 'Ocultar detalle' : 'Ver detalle'}
            </button>
          )}
          {servicios.length <= 1 && <span />}

          <div className="flex items-center gap-2">
            {/* Badge: ya reseno */}
            {esCompletada && yaReseno === true && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <StarIcon filled />
                Resena enviada
              </span>
            )}

            {/* Confirmar asistencia — cuando ya paso la hora de la cita */}
            {necesitaAsistencia && !asistenciaEnviada && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground mr-1 hidden sm:inline">¿Asististe?</span>
                <Button
                  size="sm"
                  onClick={() => confirmarAsistencia(true)}
                  disabled={confirmandoAsistencia}
                  className="h-8 gap-1.5 text-xs bg-green-600 hover:bg-green-700 text-white"
                >
                  Sí asistí
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => confirmarAsistencia(false)}
                  disabled={confirmandoAsistencia}
                  className="h-8 gap-1.5 text-xs border-border/70 bg-card text-foreground hover:bg-muted/40"
                >
                  No asistí
                </Button>
              </div>
            )}
            {necesitaAsistencia && asistenciaEnviada && (
              <span className="text-xs text-muted-foreground">¡Gracias! Actualizando...</span>
            )}

            {/* Corregir un "No asistió" marcado por error */}
            {puedeCorregirAsistencia && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground mr-1 hidden sm:inline">¿Fue un error?</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => confirmarAsistencia(true)}
                  disabled={confirmandoAsistencia}
                  className="h-8 gap-1.5 text-xs border-border/70 bg-card text-foreground hover:bg-muted/40"
                >
                  Sí asistí
                </Button>
              </div>
            )}

            {/* Botones de accion (solo citas activas y antes de su hora) */}
            {esActiva && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onReagendar(cita)}
                  disabled={!reagendarPermitido}
                  title={
                    reagendarPermitido
                      ? undefined
                      : `Solo se puede reagendar hasta ${HORAS_MIN_PARA_REAGENDAR} horas antes de la cita`
                  }
                  className="h-8 gap-1.5 text-xs border-border/70 bg-card text-foreground hover:bg-muted/40"
                >
                  <EditIcon />
                  Reagendar
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => onCancelar(cita)}
                  className="h-8 gap-1.5 text-xs"
                >
                  <TrashIcon />
                  Cancelar
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Aviso: ya no se puede reagendar */}
        {esActiva && !reagendarPermitido && (
          <p className="border-t border-border px-5 py-2.5 text-xs text-muted-foreground sm:px-6">
            Ya no se puede reagendar esta cita: solo se permite hasta {HORAS_MIN_PARA_REAGENDAR} horas
            antes de la hora de inicio.
          </p>
        )}
      </article>

      {/* Modal para escribir la reseña */}
      {modalResenaAbierto && clienteId && (
        <ModalResena
          cita={cita}
          clienteId={clienteId}
          onClose={() => setModalResenaAbierto(false)}
          onSuccess={() => {
            setModalResenaAbierto(false)
            setYaReseno(true)
          }}
        />
      )}
    </>
  )
}