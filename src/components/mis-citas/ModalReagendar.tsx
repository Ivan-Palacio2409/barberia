// src/components/mis-citas/ModalReagendar.tsx
'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { hoyISO } from '@/lib/date-utils'
import { toMin, toTime } from '@/lib/disponibilidad-utils'
import {
  HORAS_MIN_PARA_REAGENDAR,
  formatearHora12,
  puedeReagendarCita,
} from '@/lib/citas/reglas'
import { avisarAdminPush } from '@/lib/push/avisar-admin'
import {
  accionFechasParaReagendar,
  accionHorasParaReagendar,
  accionReagendarCita,
} from '@/app/actions/reagendar-cita'
import type { CitaConServicios } from '@/types'

// ============================================================
// ModalReagendar (cliente)
//
// Arreglos de esta versión:
//  - El calendario solo deja elegir DÍAS que de verdad tienen
//    horarios libres (el resto aparece apagado).
//  - Al elegir un día salen las HORAS libres ("9:00 am"), no fechas.
//  - La propia cita no cuenta como ocupada, así se puede mover a otra
//    hora del mismo día.
//  - Solo se puede reagendar hasta 12 horas antes de la cita (la regla
//    se valida acá y también en el servidor).
// ============================================================

// ── Iconos SVG ───────────────────────────────────────────────
function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

function ChevronLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

// ── Props ────────────────────────────────────────────────────
interface ModalReagendarProps {
  cita: CitaConServicios
  /** Ya no se usa: la acción del servidor identifica al cliente por su sesión. Se deja para no romper a quien lo pasa. */
  clienteId?: string
  onClose: () => void
  onSuccess: () => void
}

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

function buildCalendar(year: number, month: number): (string | null)[][] {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const weeks: (string | null)[][] = []
  let week: (string | null)[] = Array(firstDay).fill(null)

  for (let d = 1; d <= daysInMonth; d++) {
    week.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
    if (week.length === 7) { weeks.push(week); week = [] }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null)
    weeks.push(week)
  }
  return weeks
}

function fechaLegible(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
}

// ── Componente ───────────────────────────────────────────────
export function ModalReagendar({ cita, onClose, onSuccess }: ModalReagendarProps) {
  const hoy = hoyISO()
  const [anioHoy, mesHoy] = hoy.split('-').map(Number)

  const [viewYear, setViewYear] = useState(anioHoy)
  const [viewMonth, setViewMonth] = useState(mesHoy - 1)

  const [fechasDisponibles, setFechasDisponibles] = useState<Set<string>>(new Set())
  const [loadingFechas, setLoadingFechas] = useState(true)
  const [errorFechas, setErrorFechas] = useState<string | null>(null)

  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [horas, setHoras] = useState<string[]>([])
  const [selectedHora, setSelectedHora] = useState<string | null>(null)
  const [loadingHoras, setLoadingHoras] = useState(false)
  const [errorHoras, setErrorHoras] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Para ignorar respuestas viejas si el cliente cambia de día rápido.
  const tokenHoras = useRef(0)

  const aunSePuede = puedeReagendarCita(cita.fecha, cita.hora_inicio)
  const duracion = toMin(cita.hora_fin) - toMin(cita.hora_inicio)

  // ── Días disponibles ───────────────────────────────────────
  const cargarFechas = useCallback(async () => {
    setLoadingFechas(true)
    setErrorFechas(null)
    const r = await accionFechasParaReagendar(cita.id)
    if (r.ok && r.fechas) {
      setFechasDisponibles(new Set(r.fechas))
      // Abrir el calendario en el primer mes que tenga días libres.
      const primera = [...r.fechas].sort()[0]
      if (primera) {
        const [y, m] = primera.split('-').map(Number)
        setViewYear(y)
        setViewMonth(m - 1)
      }
    } else {
      setErrorFechas(r.error ?? 'No pudimos cargar los días disponibles.')
    }
    setLoadingFechas(false)
  }, [cita.id])

  useEffect(() => {
    if (aunSePuede) cargarFechas()
    else setLoadingFechas(false)
  }, [aunSePuede, cargarFechas])

  // ── Horas del día elegido ──────────────────────────────────
  const cargarHoras = useCallback(
    async (fecha: string) => {
      const token = ++tokenHoras.current
      setLoadingHoras(true)
      setErrorHoras(null)
      setHoras([])
      setSelectedHora(null)
      const r = await accionHorasParaReagendar(cita.id, fecha)
      if (token !== tokenHoras.current) return // llegó tarde, ya eligió otro día
      if (r.ok) setHoras(r.horas ?? [])
      else setErrorHoras(r.error ?? 'No pudimos cargar los horarios.')
      setLoadingHoras(false)
    },
    [cita.id],
  )

  const elegirDia = (iso: string) => {
    setError(null)
    setSelectedDate(iso)
    cargarHoras(iso)
  }

  // ── Navegación de meses (limitada a donde hay días libres) ─
  const { mesMin, mesMax } = useMemo(() => {
    const ordenadas = [...fechasDisponibles].sort()
    const toIdx = (iso: string) => {
      const [y, m] = iso.split('-').map(Number)
      return y * 12 + (m - 1)
    }
    return {
      mesMin: toIdx(hoy),
      mesMax: ordenadas.length ? toIdx(ordenadas[ordenadas.length - 1]) : toIdx(hoy),
    }
  }, [fechasDisponibles, hoy])

  const idxVista = viewYear * 12 + viewMonth
  const puedeRetroceder = idxVista > mesMin
  const puedeAvanzar = idxVista < mesMax

  const prevMonth = () => {
    if (!puedeRetroceder) return
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11) }
    else setViewMonth((m) => m - 1)
  }

  const nextMonth = () => {
    if (!puedeAvanzar) return
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0) }
    else setViewMonth((m) => m + 1)
  }

  // ── Confirmar ──────────────────────────────────────────────
  const handleConfirmar = async () => {
    if (!selectedDate || !selectedHora) return
    setSubmitting(true)
    setError(null)
    const r = await accionReagendarCita(cita.id, selectedDate, selectedHora)
    if (r.ok) {
      avisarAdminPush('cita_reagendada', cita.id)
      setSubmitting(false)
      onSuccess()
      return
    }
    setError(r.error ?? 'Ocurrió un error. Intenta de nuevo.')
    setSubmitting(false)
    // Si el horario se ocupó justo ahora, refrescar la lista de horas.
    if (selectedDate) cargarHoras(selectedDate)
  }

  const weeks = buildCalendar(viewYear, viewMonth)
  const horaFinNueva = selectedHora ? toTime(toMin(selectedHora) + duracion) : null

  return (
    /* Overlay */
    <div
      className="modal-light-card fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-6 py-4" style={{ borderColor: 'rgba(41, 36, 33,0.2)' }}>
          <h2 className="font-display text-lg font-semibold">Reagendar cita</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted transition-colors"
            aria-label="Cerrar"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Ya no se puede reagendar (menos de 12 horas) */}
          {!aunSePuede ? (
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              Ya no puedes reagendar esta cita: solo se puede hasta {HORAS_MIN_PARA_REAGENDAR} horas antes de la hora de inicio.
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Tu cita actual: <span className="font-medium text-foreground capitalize">{fechaLegible(cita.fecha)}</span> a las{' '}
                <span className="font-medium text-foreground">{formatearHora12(cita.hora_inicio)}</span>.
                Puedes reagendar hasta {HORAS_MIN_PARA_REAGENDAR} horas antes.
              </p>

              {/* Calendario */}
              {loadingFechas ? (
                <p className="text-sm text-muted-foreground py-8 text-center">Cargando días disponibles...</p>
              ) : errorFechas ? (
                <div className="space-y-3 text-center py-4">
                  <p className="text-sm text-destructive">{errorFechas}</p>
                  <Button variant="outline" size="sm" onClick={cargarFechas}>Reintentar</Button>
                </div>
              ) : fechasDisponibles.size === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No hay días con horarios disponibles en este momento. Intenta más tarde.
                </p>
              ) : (
                <div>
                  {/* Navegación mes */}
                  <div className="flex items-center justify-between mb-3">
                    <button
                      onClick={prevMonth}
                      disabled={!puedeRetroceder}
                      className="rounded-lg p-1.5 hover:bg-muted transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label="Mes anterior"
                    >
                      <ChevronLeftIcon />
                    </button>
                    <span className="font-medium text-sm">
                      {MESES[viewMonth]} {viewYear}
                    </span>
                    <button
                      onClick={nextMonth}
                      disabled={!puedeAvanzar}
                      className="rounded-lg p-1.5 hover:bg-muted transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label="Mes siguiente"
                    >
                      <ChevronRightIcon />
                    </button>
                  </div>

                  {/* Encabezados días */}
                  <div className="grid grid-cols-7 mb-1">
                    {DIAS.map((d) => (
                      <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">
                        {d}
                      </div>
                    ))}
                  </div>

                  {/* Celdas */}
                  {weeks.map((week, wi) => (
                    <div key={wi} className="grid grid-cols-7 gap-y-1">
                      {week.map((iso, di) => {
                        if (!iso) return <div key={di} />
                        const disponible = fechasDisponibles.has(iso)
                        const isSelected = iso === selectedDate
                        const dia = Number(iso.slice(8, 10))

                        return (
                          <button
                            key={di}
                            disabled={!disponible}
                            onClick={() => elegirDia(iso)}
                            aria-label={disponible ? `Elegir ${fechaLegible(iso)}` : `${fechaLegible(iso)} sin horarios`}
                            className={cn(
                              'h-9 w-full rounded-lg text-sm transition-colors',
                              !disponible && 'text-muted-foreground/40 cursor-not-allowed',
                              disponible && !isSelected && 'font-medium hover:bg-primary/10',
                              isSelected && 'font-semibold text-white'
                            )}
                            style={isSelected ? { background: '#292421' } : undefined}
                          >
                            {dia}
                          </button>
                        )
                      })}
                    </div>
                  ))}

                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Solo se pueden elegir los días con horarios disponibles.
                  </p>
                </div>
              )}

              {/* Horarios */}
              {selectedDate && (
                <div>
                  <p className="text-sm font-medium mb-2">
                    Horarios disponibles — <span className="capitalize">{fechaLegible(selectedDate)}</span>
                  </p>
                  {loadingHoras ? (
                    <p className="text-sm text-muted-foreground">Cargando horarios...</p>
                  ) : errorHoras ? (
                    <div className="space-y-2">
                      <p className="text-sm text-destructive">{errorHoras}</p>
                      <Button variant="outline" size="sm" onClick={() => cargarHoras(selectedDate)}>Reintentar</Button>
                    </div>
                  ) : horas.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No hay horarios disponibles para este día. Elige otro.</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {horas.map((h) => (
                        <button
                          key={h}
                          onClick={() => setSelectedHora(h)}
                          className={cn(
                            'rounded-lg border py-2 text-sm font-medium transition-colors',
                            selectedHora === h
                              ? 'border-transparent text-white'
                              : 'border-border hover:border-primary/40 hover:bg-primary/5'
                          )}
                          style={selectedHora === h ? { background: '#292421', borderColor: '#292421' } : undefined}
                        >
                          {formatearHora12(h)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Resumen de la nueva cita */}
              {selectedDate && selectedHora && horaFinNueva && (
                <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
                  <p className="text-xs text-muted-foreground mb-0.5">Tu nueva cita</p>
                  <p className="font-medium capitalize">{fechaLegible(selectedDate)}</p>
                  <p className="text-muted-foreground">
                    {formatearHora12(selectedHora)} – {formatearHora12(horaFinNueva)}
                  </p>
                </div>
              )}
            </>
          )}

          {/* Error */}
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 border-t px-6 py-4" style={{ borderColor: 'rgba(41, 36, 33,0.2)' }}>
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={submitting}>
            {aunSePuede ? 'Cancelar' : 'Cerrar'}
          </Button>
          {aunSePuede && (
            <Button
              className="flex-1"
              disabled={!selectedDate || !selectedHora || submitting}
              onClick={handleConfirmar}
            >
              {submitting ? 'Guardando...' : 'Confirmar cambio'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
