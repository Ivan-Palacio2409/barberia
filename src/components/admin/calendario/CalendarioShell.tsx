// src/components/admin/calendario/CalendarioShell.tsx
'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { CitaCalendario } from '@/types'
import { useCitasRealtime } from '@/hooks/useCitasRealtime'
import { VistaDia } from './VistaDia'
import { VistaSemana } from './VistaSemana'
import { VistaMes } from './VistaMes'
import { ModalNuevaCita } from './ModalNuevaCita'
import { hoyISO, sumarDias } from '@/lib/date-utils'
import { actionGetCitasRango } from '@/app/actions/admin-calendario'

// ============================================================
// CalendarioShell.tsx — Fase 18
// Contenedor principal del calendario. Maneja el estado de
// vista y las actualizaciones Realtime.
// ============================================================

type Vista = 'dia' | 'semana' | 'mes'

interface Props {
  citasIniciales: CitaCalendario[]
  fechaInicial: string
  /** Vista con la que abre (por defecto "dia"). Viene de la URL al regresar de otra pantalla. */
  vistaInicial?: Vista
  /** Rango (YYYY-MM-DD) que ya viene cargado desde el servidor */
  rangoInicial?: { desde: string; hasta: string }
}

// ── Helpers de fecha (YYYY-MM-DD, sin depender de la zona horaria) ──
const pad2 = (n: number) => String(n).padStart(2, '0')

function inicioMes(iso: string) {
  return `${iso.slice(0, 8)}01`
}

function finMes(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return `${y}-${pad2(m)}-${pad2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`
}

/** Suma meses conservando el día; si no existe (31 -> mes de 30), usa el último día del mes. */
function sumarMeses(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = total % 12
  const ultimo = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  return `${ny}-${pad2(nm + 1)}-${pad2(Math.min(d, ultimo))}`
}

export function CalendarioShell({ citasIniciales, fechaInicial, vistaInicial, rangoInicial }: Props) {
  const router = useRouter()
  // La vista por defecto es "Día" (lo que la administradora usa más).
  const [vista, setVista] = useState<Vista>(vistaInicial ?? 'dia')
  const [fechaActual, setFechaActual] = useState(fechaInicial)
  const [citas, setCitas] = useState<CitaCalendario[]>(citasIniciales)
  const [slotSeleccionado, setSlotSeleccionado] = useState<{ fecha: string; hora: string } | null>(null)
  const [modalAbierto, setModalAbierto] = useState(false)
  const [cargandoRango, setCargandoRango] = useState(false)
  const rangoCargado = useRef(
    rangoInicial ?? { desde: inicioMes(sumarMeses(fechaInicial, -1)), hasta: finMes(sumarMeses(fechaInicial, 1)) },
  )

  // ── Carga bajo demanda: si se navega fuera del rango ya cargado ──
  useEffect(() => {
    const necesitaDesde = sumarDias(inicioMes(fechaActual), -7)
    const necesitaHasta = sumarDias(finMes(fechaActual), 7)
    const { desde, hasta } = rangoCargado.current
    if (necesitaDesde >= desde && necesitaHasta <= hasta) return

    let cancelado = false
    const pedirDesde = inicioMes(sumarMeses(fechaActual, -1))
    const pedirHasta = finMes(sumarMeses(fechaActual, 1))
    setCargandoRango(true)
    actionGetCitasRango(pedirDesde, pedirHasta).then((res) => {
      if (cancelado) return
      setCargandoRango(false)
      if (!res.citas) return
      rangoCargado.current = {
        desde: pedirDesde < desde ? pedirDesde : desde,
        hasta: pedirHasta > hasta ? pedirHasta : hasta,
      }
      const nuevas = res.citas
      setCitas((prev) => {
        const porId = new Map(prev.map((c) => [c.id, c]))
        for (const c of nuevas) porId.set(c.id, c)
        return [...porId.values()].sort(
          (a, b) => a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio),
        )
      })
    })
    return () => { cancelado = true }
  }, [fechaActual])

  // ── Recordar día y vista en la URL ──────────────────────────
  // replaceState (no router.replace) para no volver a pedir datos al
  // servidor en cada clic. Así, al abrir "Ver cliente" desde una cita y
  // pulsar "volver", el calendario regresa al mismo día y vista.
  useEffect(() => {
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('fecha', fechaActual)
      url.searchParams.set('vista', vista)
      window.history.replaceState(window.history.state, '', url)
    } catch {
      // Sin acceso a la URL: el calendario funciona igual, solo no recuerda la posición
    }
  }, [fechaActual, vista])

  // ── Realtime: aplicar cambios sin recargar ─────────────────
  useCitasRealtime(useCallback((citaCambio, eventType) => {
    setCitas((prev) => {
      if (eventType === 'DELETE') {
        return prev.filter((c) => c.id !== citaCambio.id)
      }
      if (eventType === 'INSERT') {
        const nueva = citaCambio as CitaCalendario
        if (prev.find((c) => c.id === nueva.id)) return prev
        return [...prev, nueva].sort((a, b) =>
          a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio)
        )
      }
      // UPDATE
      return prev.map((c) =>
        c.id === citaCambio.id ? { ...c, ...(citaCambio as Partial<CitaCalendario>) } : c
      )
    })
  }, []))

  function abrirModal(fecha?: string, hora?: string) {
    setSlotSeleccionado(fecha ? { fecha, hora: hora ?? '08:00' } : null)
    setModalAbierto(true)
  }

  function onCitaCreada() {
    setModalAbierto(false)
    router.refresh()
  }

  function navegar(delta: number) {
    if (vista === 'dia') setFechaActual(sumarDias(fechaActual, delta))
    else if (vista === 'semana') setFechaActual(sumarDias(fechaActual, delta * 7))
    else setFechaActual(sumarMeses(fechaActual, delta))
  }

  const labelBase = new Date(fechaActual + 'T12:00:00').toLocaleDateString('es-CO', {
    weekday: vista === 'dia' ? 'long' : undefined,
    month: 'long',
    year: 'numeric',
    day: vista === 'dia' ? 'numeric' : undefined,
  })
  // Solo la primera letra en mayúscula ("Jueves, 26 de noviembre de 2026");
  // antes `capitalize` ponía mayúscula en cada palabra ("26 De Noviembre De").
  const labelFecha = labelBase.charAt(0).toUpperCase() + labelBase.slice(1)

  return (
    <div className="flex flex-col gap-4">
      {/* ── Toolbar ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-xl px-4 py-3">
        {/* Navegacion */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => navegar(-1)}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            aria-label="Anterior"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <button
            onClick={() => setFechaActual(hoyISO())}
            className="px-3 h-8 text-sm rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
          >
            Hoy
          </button>

          <button
            onClick={() => navegar(1)}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            aria-label="Siguiente"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>

          <span className="ml-1 text-sm font-medium text-foreground">{labelFecha}</span>
        </div>

        {/* Selector de vista + boton nueva cita */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border overflow-hidden text-sm">
            {(['dia', 'semana', 'mes'] as Vista[]).map((v) => (
              <button
                key={v}
                onClick={() => setVista(v)}
                className={`px-3 py-1.5 capitalize transition-colors ${
                  vista === v
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card text-muted-foreground hover:bg-muted'
                }`}
              >
                {v === 'dia' ? 'Dia' : v === 'semana' ? 'Semana' : 'Mes'}
              </button>
            ))}
          </div>

          <button
            onClick={() => abrirModal()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-sm rounded-lg hover:bg-primary/90 transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Nueva cita
          </button>
        </div>
      </div>

      {/* ── Leyenda de estados ──────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-muted-foreground">
        {[
          { color: 'bg-amber-400', label: 'Pendiente' },
          { color: 'bg-green-500', label: 'Confirmada' },
          { color: 'bg-blue-500', label: 'Completada' },
          { color: 'bg-red-400', label: 'Cancelada' },
        ].map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm ${s.color}`} />
            {s.label}
          </span>
        ))}
      </div>

      {/* ── Vista ───────────────────────────────────────────── */}
      <div className="relative bg-card border border-border rounded-xl overflow-hidden" aria-busy={cargandoRango}>
        {cargandoRango && (
          <div className="absolute right-3 top-3 z-40 rounded-full bg-card/90 px-3 py-1 text-xs text-muted-foreground shadow">
            Cargando citas…
          </div>
        )}
        {vista === 'dia' && (
          <VistaDia
            fecha={fechaActual}
            citas={citas.filter((c) => c.fecha === fechaActual)}
            onSlotClick={(hora) => abrirModal(fechaActual, hora)}
          />
        )}
        {vista === 'semana' && (
          <VistaSemana
            fechaRef={fechaActual}
            citas={citas}
            onSlotClick={abrirModal}
          />
        )}
        {vista === 'mes' && (
          <VistaMes
            fechaRef={fechaActual}
            citas={citas}
            onDiaClick={(fecha) => { setFechaActual(fecha); setVista('dia') }}
          />
        )}
      </div>

      {/* ── Modal nueva cita ─────────────────────────────────── */}
      {modalAbierto && (
        <ModalNuevaCita
          slotInicial={slotSeleccionado}
          onCreada={onCitaCreada}
          onCerrar={() => setModalAbierto(false)}
        />
      )}
    </div>
  )
}