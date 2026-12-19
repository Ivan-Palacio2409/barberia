// src/components/admin/citas/ModalReagendar.tsx
'use client'

import { useState, useEffect } from 'react'
import { reprogramarCita, buscarConflictoCita, getGrillaReagendar, type GrillaReagendar } from '@/services/citas'
import { TimeSelect, formatoHora12 } from '@/components/ui/time-select'
import { avisarClienteCitaModificada } from '@/lib/push/avisar-cliente'
import { hoyISO } from '@/lib/date-utils'
import { construirEnlaceWhatsApp, mensajeCitaReagendada } from '@/lib/whatsapp'
import type { Cita } from '@/types'

// ============================================================
// ModalReagendar.tsx — Fase 19
// Modal para reagendar una cita: selección de nueva fecha,
// hora de inicio y hora de fin con validación Zod-lite.
// ============================================================

interface Props {
  cita: Cita
  onClose: () => void
  onGuardado: () => void
}

function addHours(time: string, hours: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + hours * 60
  const nh = Math.floor(total / 60) % 24
  const nm = total % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

export function ModalReagendar({ cita, onClose, onGuardado }: Props) {
  const [fecha, setFecha] = useState(cita.fecha)
  const [inicio, setInicio] = useState(cita.hora_inicio.slice(0, 5))
  const [fin, setFin] = useState(cita.hora_fin.slice(0, 5))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  // Cita ya reagendada: se muestra el botón de WhatsApp antes de cerrar.
  const [reagendada, setReagendada] = useState<{ fecha: string; inicio: string; fin: string } | null>(null)

  // Duración original de la cita, para preservarla si cambia la hora de inicio.
  const duracionOriginalHoras = (() => {
    const [h1, m1] = cita.hora_inicio.slice(0, 5).split(':').map(Number)
    const [h2, m2] = cita.hora_fin.slice(0, 5).split(':').map(Number)
    return ((h2 * 60 + m2) - (h1 * 60 + m1)) / 60
  })()

  const duracionMin = Math.round(duracionOriginalHoras * 60)
  const [grilla, setGrilla] = useState<GrillaReagendar | null>(null)
  const [cargandoGrilla, setCargandoGrilla] = useState(true)
  const [errorGrilla, setErrorGrilla] = useState(false)

  // Carga las horas libres (según el intervalo configurado) cada vez que cambia la fecha.
  useEffect(() => {
    if (!fecha) return
    let activo = true
    setCargandoGrilla(true)
    setErrorGrilla(false)
    getGrillaReagendar(fecha, duracionMin, cita.id)
      .then((g) => {
        if (!activo) return
        setGrilla(g)
        // Si la hora elegida no está libre en esta fecha, se limpia para que el admin elija otra.
        if (!g.opciones.some((o) => o.hora === inicio && o.libre)) {
          setInicio('')
          setFin('')
        }
      })
      .catch(() => { if (activo) { setGrilla(null); setErrorGrilla(true) } })
      .finally(() => { if (activo) setCargandoGrilla(false) })
    return () => { activo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha])

  function handleInicioChange(nuevaInicio: string) {
    setInicio(nuevaInicio)
    setFin(addHours(nuevaInicio, duracionOriginalHoras))
    setError('')
  }

  function validar(): string {
    if (!fecha) return 'Selecciona una fecha.'
    // Comparar como texto YYYY-MM-DD (mismo formato). Con new Date(fecha) el día se
    // interpreta en UTC y en Colombia (UTC-5) "hoy" quedaba como "ayer".
    if (fecha < hoyISO()) return 'La fecha debe ser hoy o en el futuro.'
    if (!inicio) return 'Selecciona una hora.'
    if (inicio >= fin) return 'La hora de inicio debe ser anterior a la hora de fin.'
    return ''
  }

  async function handleGuardar() {
    const err = validar()
    if (err) { setError(err); return }
    setError('')
    setGuardando(true)
    try {
      // Verifica que el cupo esté libre (solo choca con citas activas de otros).
      const conflicto = await buscarConflictoCita(fecha, inicio + ':00', fin + ':00', cita.id)
      if (conflicto) {
        setError(
          `A esta hora no está disponible: ya hay una cita de ${conflicto.hora_inicio.slice(0, 5)} a ${conflicto.hora_fin.slice(0, 5)}.`,
        )
        return
      }
      await reprogramarCita(cita.id, fecha, inicio + ':00', fin + ':00')
      // Avisa al cliente (campanita + push al celular) del nuevo horario.
      avisarClienteCitaModificada(cita.id, 'reagendada')
      // No se cierra aún: se ofrece avisar también por WhatsApp (onGuardado se
      // llama al cerrar, para refrescar la pantalla de detalle).
      setReagendada({ fecha, inicio, fin })
    } catch {
      setError('No se pudo reagendar la cita. Verifica que el horario esté disponible.')
    } finally {
      setGuardando(false)
    }
  }

  // ── Vista de éxito: avisar por WhatsApp ────────────────────
  if (reagendada) {
    const enlaceWhatsApp = construirEnlaceWhatsApp(
      cita.cliente?.telefono,
      mensajeCitaReagendada({
        nombre: cita.cliente?.nombre ?? '',
        fecha: reagendada.fecha,
        hora: reagendada.inicio,
        horaFin: reagendada.fin,
        servicios: cita.servicios?.map((s) => s.nombre).filter(Boolean),
      }),
    )

    return (
      <div
        className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        onClick={onGuardado}
      >
        <div
          className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="space-y-1">
            <h2 className="text-lg font-display font-semibold">Cita reagendada</h2>
            <p className="text-sm text-muted-foreground">
              El cliente ya recibió el aviso en su campanita y, si activó los avisos, en su celular.
              Puedes avisarle también por WhatsApp con el mensaje ya escrito.
            </p>
          </div>

          {enlaceWhatsApp ? (
            <a
              href={enlaceWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] py-2.5 text-sm font-medium text-white hover:opacity-90 transition-opacity"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.5 3.5A11.4 11.4 0 0 0 2.2 17.3L1 23l5.8-1.5A11.4 11.4 0 0 0 12 23h0a11.4 11.4 0 0 0 8.5-19.5ZM12 21a9.4 9.4 0 0 1-4.8-1.3l-.3-.2-3.4.9.9-3.3-.2-.4A9.4 9.4 0 1 1 12 21Zm5.2-7c-.3-.1-1.7-.8-1.9-.9s-.5-.1-.7.1-.8.9-.9 1.1-.3.2-.6.1a7.7 7.7 0 0 1-3.8-3.3c-.3-.5.3-.5.8-1.5a.6.6 0 0 0 0-.5l-.9-2.1c-.2-.5-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.7 3.7 0 0 0-1.2 2.8 6.4 6.4 0 0 0 1.3 3.4 14.6 14.6 0 0 0 5.6 4.9c2.1.8 2.1.5 2.5.5a2.1 2.1 0 0 0 1.4-1 1.7 1.7 0 0 0 .1-1c-.1-.1-.3-.2-.6-.3Z" />
              </svg>
              Avisar por WhatsApp
            </a>
          ) : (
            <p className="text-xs text-red-600">
              Este cliente no tiene un teléfono válido registrado, no se puede abrir WhatsApp.
            </p>
          )}

          <button
            onClick={onGuardado}
            className="w-full py-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted/40 transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-card rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-display font-semibold">Reagendar cita</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Nueva fecha</label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => { setFecha(e.target.value); setError('') }}
              min={hoyISO()}
              className="w-full text-sm border border-border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Hora</label>

            {cargandoGrilla ? (
              <p className="text-sm text-muted-foreground py-3">Cargando horarios...</p>
            ) : grilla && !grilla.sinHorario ? (
              (() => {
                const libres = grilla.opciones.filter((o) => o.libre)
                if (libres.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground py-3">
                      No hay horarios disponibles este día. Elige otra fecha.
                    </p>
                  )
                }
                return (
                  <div className="grid grid-cols-3 gap-2">
                    {libres.map((o) => (
                      <button
                        key={o.hora}
                        type="button"
                        onClick={() => handleInicioChange(o.hora)}
                        className={
                          'rounded-lg border py-2 text-sm font-medium tabular-nums transition-colors ' +
                          (inicio === o.hora
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'border-border text-foreground hover:bg-muted/40')
                        }
                      >
                        {o.hora}
                      </button>
                    ))}
                  </div>
                )
              })()
            ) : (
              // Sin horario configurado, día bloqueado o error al cargar: selección manual.
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {errorGrilla
                    ? 'No se pudieron cargar los horarios. Elige la hora manualmente.'
                    : 'Ese día no tiene horario de atención configurado (o está bloqueado). Elige la hora manualmente.'}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <TimeSelect value={inicio} onChange={handleInicioChange} stepMinutes={grilla?.paso ?? 15} aria-label="Hora inicio" />
                  <TimeSelect value={fin} onChange={(v) => { setFin(v); setError('') }} stepMinutes={grilla?.paso ?? 15} aria-label="Hora fin" />
                </div>
              </div>
            )}

            {inicio && fin && grilla && !grilla.sinHorario && (
              <p className="text-xs text-muted-foreground pt-1">
                Termina a las {formatoHora12(fin)} ({duracionMin} min)
              </p>
            )}
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted/40 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleGuardar}
            disabled={guardando}
            className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {guardando ? 'Guardando...' : 'Reagendar'}
          </button>
        </div>
      </div>
    </div>
  )
}