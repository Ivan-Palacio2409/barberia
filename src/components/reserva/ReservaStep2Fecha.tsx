// src/components/reserva/ReservaStep2Fecha.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useReserva } from '@/hooks/useReserva'
import { ROUTES } from '@/constants'

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab']
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

function isoToLocal(iso: string) {
  return new Date(iso + 'T12:00:00')
}

interface Props {
  fechasDisponibles: string[]
  /** true mientras se consultan los días disponibles */
  cargando?: boolean
  /** true si la consulta falló (red, límite de peticiones, etc.) */
  error?: boolean
  onReintentar?: () => void
  onNext: () => void
  onBack: () => void
}

export function ReservaStep2Fecha({
  fechasDisponibles,
  cargando = false,
  error = false,
  onReintentar,
  onNext,
  onBack,
}: Props) {
  const { fechaSeleccionada, setFecha, duracionTotal } = useReserva()

  const disponiblesSet = new Set(fechasDisponibles)

  // Mes en pantalla
  const hoy = new Date()
  const [viewYear, setViewYear] = useState(hoy.getFullYear())
  const [viewMonth, setViewMonth] = useState(hoy.getMonth())

  /** Navegar al mes anterior */
  const prevMonth = () => {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) }
    else setViewMonth(m => m - 1)
  }

  /** Navegar al mes siguiente */
  const nextMonth = () => {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) }
    else setViewMonth(m => m + 1)
  }

  // Celdas del mes
  const primerDia = new Date(viewYear, viewMonth, 1).getDay()
  const diasEnMes = new Date(viewYear, viewMonth + 1, 0).getDate()

  const celdas: (number | null)[] = [
    ...Array(primerDia).fill(null),
    ...Array.from({ length: diasEnMes }, (_, i) => i + 1),
  ]

  // Rellenar última fila a múltiplo de 7
  while (celdas.length % 7 !== 0) celdas.push(null)

  function isoDelDia(day: number) {
    return `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }

  // No retroceder antes del mes actual
  const esHoyOAntes =
    viewYear < hoy.getFullYear() ||
    (viewYear === hoy.getFullYear() && viewMonth <= hoy.getMonth())

  return (
    <div className="space-y-6">
      <div>
        <h2
          className="font-display text-3xl sm:text-4xl font-bold mb-1"
          style={{ color: 'var(--pub-text)' }}
        >
          Selecciona la Fecha
        </h2>
        <p className="text-sm" style={{ color: 'var(--pub-text-muted)' }}>
          Solo se muestran fechas con disponibilidad para tus servicios ({duracionTotal()} min).
        </p>
      </div>

      {/* Estado de carga — evita que el cliente crea que "no hay cupos"
          mientras todavía se están consultando los días disponibles. */}
      {cargando && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium"
          style={{ background: 'rgba(197,160,89,0.10)', color: 'var(--pub-gold-strong)' }}
        >
          <svg
            className="h-4 w-4 shrink-0 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
          </svg>
          <span>Buscando días disponibles…</span>
        </div>
      )}

      {/* Error de carga — con opción de reintentar */}
      {!cargando && error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
          style={{
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.25)',
            color: '#fca5a5',
          }}
        >
          <span>No pudimos cargar los días disponibles. Revisa tu conexión e intenta de nuevo.</span>
          {onReintentar && (
            <button
              type="button"
              onClick={onReintentar}
              className="shrink-0 rounded-full border px-4 py-2 text-sm font-semibold"
              style={{ borderColor: 'rgba(252,165,165,0.5)', color: '#fecaca' }}
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      {/* Calendario */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ borderColor: 'rgba(245, 245, 245,0.2)' }}
        aria-busy={cargando}
      >
        {/* Header mes */}
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ background: 'rgba(245, 245, 245,0.06)' }}
        >
          <button
            type="button"
            onClick={prevMonth}
            disabled={esHoyOAntes}
            aria-label="Mes anterior"
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors disabled:opacity-30"
            style={{ color: 'var(--pub-text-muted)' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <h3 className="font-semibold text-base" style={{ color: 'var(--pub-text)' }}>
            {MESES[viewMonth]} {viewYear}
          </h3>

          <button
            type="button"
            onClick={nextMonth}
            aria-label="Mes siguiente"
            className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
            style={{ color: 'var(--pub-text-muted)' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        {/* Encabezados días */}
        <div className="grid grid-cols-7 px-2 pt-3 pb-1">
          {DIAS_SEMANA.map((d) => (
            <div
              key={d}
              className="text-center text-[10px] font-semibold uppercase tracking-wider py-1"
              style={{ color: 'var(--pub-text-muted)' }}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Celdas */}
        <div className="grid grid-cols-7 gap-1 p-2 pb-4">
          {celdas.map((day, i) => {
            if (!day) return <div key={i} />

            // Mientras carga: círculos con "shimmer" en lugar de días
            // grises, para que no parezca que no hay disponibilidad.
            if (cargando) {
              return (
                <div
                  key={i}
                  aria-hidden="true"
                  className="aspect-square rounded-full animate-pulse"
                  style={{
                    background: 'rgba(197,160,89,0.16)',
                    animationDelay: `${(i % 7) * 90}ms`,
                  }}
                />
              )
            }

            const iso = isoDelDia(day)
            const disponible = disponiblesSet.has(iso)
            const seleccionado = fechaSeleccionada === iso
            const esHoy =
              hoy.getFullYear() === viewYear &&
              hoy.getMonth() === viewMonth &&
              hoy.getDate() === day

            return (
              <button
                key={i}
                type="button"
                aria-label={`${day} de ${MESES[viewMonth]}`}
                aria-pressed={seleccionado}
                disabled={!disponible}
                onClick={() => {
                  setFecha(iso)
                }}
                className="aspect-square rounded-full flex items-center justify-center text-sm font-medium transition-all duration-150 disabled:cursor-not-allowed"
                style={
                  seleccionado
                    ? {
                        background:
                          'linear-gradient(135deg, var(--pub-gold) 0%, var(--pub-gold-strong) 100%)',
                        color: 'var(--pub-on-gold)',
                        boxShadow: '0 3px 10px rgba(245, 245, 245,0.4)',
                      }
                    : disponible
                    ? esHoy
                      ? {
                          border: '2px solid var(--pub-gold)',
                          color: 'var(--pub-gold)',
                          fontWeight: 700,
                        }
                      : { color: 'var(--pub-text)' }
                    : { color: 'rgba(226,226,226,0.15)' }
                }
              >
                {day}
              </button>
            )
          })}
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs" style={{ color: 'var(--pub-text-muted)' }}>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full" style={{ background: 'linear-gradient(135deg, var(--pub-gold), var(--pub-gold-strong))' }} />
          Seleccionado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full border-2" style={{ borderColor: 'var(--pub-gold)' }} />
          Hoy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full" style={{ background: 'rgba(226,226,226,0.12)' }} />
          Sin disponibilidad
        </span>
      </div>

      {/* Sin ningún día disponible (ya terminó de cargar, sin error) */}
      {!cargando && !error && fechasDisponibles.length === 0 && (
        <div
          className="rounded-xl p-4 text-sm"
          style={{ background: 'rgba(245,245,245,0.06)', color: 'var(--pub-text-muted)' }}
        >
          Por ahora no hay días con cupo para esta duración.{' '}
          <Link
            href={ROUTES.listaEspera}
            className="font-semibold underline underline-offset-2"
            style={{ color: 'var(--pub-gold-strong)' }}
          >
            Únete a la lista de espera
          </Link>{' '}
          y te avisamos apenas se libere uno.
        </div>
      )}

      {/* Fecha seleccionada */}
      {fechaSeleccionada && (
        <div
          className="flex items-center gap-2 p-3 rounded-xl text-sm font-medium"
          style={{ background: 'rgba(245, 245, 245,0.08)', color: 'var(--pub-gold)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          {isoToLocal(fechaSeleccionada).toLocaleDateString('es-CO', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </div>
      )}

      {/* Navegacion */}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border transition-colors"
          style={{ borderColor: 'rgba(245, 245, 245,0.3)', color: 'var(--pub-text-muted)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Volver
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!fechaSeleccionada || cargando}
          className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold text-[var(--pub-on-gold)] transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            background: 'linear-gradient(135deg, var(--pub-gold) 0%, var(--pub-gold-strong) 100%)',
          }}
        >
          Elegir horario
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        </button>
      </div>
    </div>
  )
}