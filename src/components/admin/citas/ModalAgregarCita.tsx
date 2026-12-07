// src/components/admin/citas/ModalAgregarCita.tsx
'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  actionCrearCitaPresencial,
  actionDisponibilidadPresencial,
  actionSlotsPresencial,
  type ServicioPresencial,
} from '@/app/actions/admin-cita-presencial'
import { hoyISO, sumarDias } from '@/lib/date-utils'

// ============================================================
// ModalAgregarCita — Citas → "Agregar".
// Para el cliente que avisó en persona: nombre, correo (opcional),
// fecha disponible y hora disponible. Solo se ofrecen fechas y horas libres.
// ============================================================

interface Props {
  onCerrar: () => void
  onCreada: () => void
}

function etiquetaFecha(iso: string): string {
  const hoy = hoyISO()
  const texto = new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  if (iso === hoy) return `Hoy · ${texto}`
  if (iso === sumarDias(hoy, 1)) return `Mañana · ${texto}`
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

export function ModalAgregarCita({ onCerrar, onCreada }: Props) {
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [fecha, setFecha] = useState('')
  const [hora, setHora] = useState('')

  const [servicio, setServicio] = useState<ServicioPresencial | null>(null)
  const [fechas, setFechas] = useState<string[]>([])
  const [horas, setHoras] = useState<string[]>([])
  const [cargandoFechas, setCargandoFechas] = useState(true)
  const [cargandoHoras, setCargandoHoras] = useState(false)
  const [error, setError] = useState('')
  const [guardando, startGuardar] = useTransition()

  // Al abrir: servicio activo y fechas con cupo.
  useEffect(() => {
    let vivo = true
    actionDisponibilidadPresencial().then((r) => {
      if (!vivo) return
      if (r.error) setError(r.error)
      setServicio(r.servicio ?? null)
      setFechas(r.fechas ?? [])
      setCargandoFechas(false)
    })
    return () => {
      vivo = false
    }
  }, [])

  // Al elegir fecha: horas libres de ese día.
  useEffect(() => {
    if (!fecha) {
      setHoras([])
      return
    }
    let vivo = true
    setCargandoHoras(true)
    setHora('')
    actionSlotsPresencial(fecha).then((r) => {
      if (!vivo) return
      if (r.error) setError(r.error)
      setHoras(r.horas ?? [])
      setCargandoHoras(false)
    })
    return () => {
      vivo = false
    }
  }, [fecha])

  function guardar() {
    setError('')
    if (nombre.trim().length < 2) return setError('Escribe el nombre del cliente.')
    if (!fecha) return setError('Elige una fecha.')
    if (!hora) return setError('Elige una hora.')

    startGuardar(async () => {
      const r = await actionCrearCitaPresencial({ nombre, email, fecha, hora })
      if (r.error) {
        setError(r.error)
        // La hora pudo ocuparse: se recargan las horas libres.
        const nuevas = await actionSlotsPresencial(fecha)
        setHoras(nuevas.horas ?? [])
        setHora('')
        return
      }
      onCreada()
    })
  }

  const campo =
    'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Agregar cita"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col rounded-t-2xl bg-card shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Agregar cita</h2>
            {servicio && (
              <p className="text-xs text-muted-foreground">
                {servicio.nombre} · {servicio.duracion_minutos} min · {COP.format(servicio.precio)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <label htmlFor="pc-nombre" className="text-xs font-medium text-muted-foreground">
              Nombre del cliente
            </label>
            <input
              id="pc-nombre"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Carlos Pérez"
              maxLength={100}
              autoComplete="off"
              className={campo}
            />
          </div>

          <div>
            <label htmlFor="pc-email" className="text-xs font-medium text-muted-foreground">
              Correo <span className="font-normal">(opcional)</span>
            </label>
            <input
              id="pc-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              autoComplete="off"
              className={campo}
            />
          </div>

          <div>
            <label htmlFor="pc-fecha" className="text-xs font-medium text-muted-foreground">
              Fecha disponible
            </label>
            {cargandoFechas ? (
              <div className="mt-1 h-10 animate-pulse rounded-lg bg-muted" />
            ) : fechas.length === 0 ? (
              <p className="mt-1 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
                No hay fechas con horas libres. Revisa Horarios.
              </p>
            ) : (
              <select
                id="pc-fecha"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className={campo}
              >
                <option value="">Elige una fecha…</option>
                {fechas.map((f) => (
                  <option key={f} value={f}>
                    {etiquetaFecha(f)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <span className="text-xs font-medium text-muted-foreground">Hora disponible</span>
            {!fecha ? (
              <p className="mt-1 text-sm text-muted-foreground">Primero elige la fecha.</p>
            ) : cargandoHoras ? (
              <div className="mt-1 grid grid-cols-4 gap-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : horas.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">No quedan horas libres ese día.</p>
            ) : (
              <div className="mt-1 grid grid-cols-4 gap-2">
                {horas.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHora(h)}
                    aria-pressed={hora === h}
                    className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
                      hora === h
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-border bg-transparent px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || cargandoFechas || !servicio}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {guardando ? 'Guardando…' : 'Agregar cita'}
          </button>
        </div>
      </div>
    </div>
  )
}
