// src/components/reserva/ReservaShell.tsx
'use client'

import { useEffect, useRef, useState } from 'react'
import { useReserva, consumirRetornoLogin } from '@/hooks/useReserva'
import { ReservaStepper } from './ReservaStepper'
import { ReservaResumen } from './ReservaResumen'
import { ReservaStep1Servicios } from './ReservaStep1Servicios'
import { ReservaStep2Fecha } from './ReservaStep2Fecha'
import { ReservaStep3Horario } from './ReservaStep3Horario'
import { ReservaStep4DatosCliente } from './ReservaStep4DatosCliente'
import { ReservaStep5Fotos } from './ReservaStep5Fotos'
import { ReservaStep6Confirmacion } from './ReservaStep6Confirmacion'
import type { CategoriaServicio, Servicio } from '@/types'

// ── Tipos ─────────────────────────────────────────────────────
interface CategoriaConServicios extends CategoriaServicio {
  servicios: Servicio[]
}

interface Props {
  categorias?: CategoriaConServicios[]
  fechasDisponibles?: string[]
}

// ── Shell principal ───────────────────────────────────────────
export function ReservaShell({ categorias = [], fechasDisponibles = [] }: Props) {
  const { paso, setPaso, duracionTotal } = useReserva()

  // Reinicio al entrar: si la persona salió de la reserva a mitad del
  // proceso y vuelve, empieza desde el paso 1 (se borra lo guardado). Única
  // excepción: vuelve de iniciar sesión desde el paso 4 (ver useReserva.ts).
  // Hasta decidirlo no se pinta el asistente, para no mostrar un instante el
  // paso viejo. El ref evita que el doble efecto de React Strict Mode (solo
  // en desarrollo) consuma la marca de retorno dos veces.
  const [listo, setListo] = useState(false)
  const inicioDecidido = useRef(false)
  useEffect(() => {
    if (!inicioDecidido.current) {
      inicioDecidido.current = true
      if (!consumirRetornoLogin()) useReserva.getState().reset()
    }
    setListo(true)
  }, [])

  const [cats] = useState<CategoriaConServicios[]>(categorias)
  const [fechas, setFechas] = useState<string[]>(fechasDisponibles)
  // Duración (min) para la que ya se cargaron las fechas. Mientras sea
  // distinta de la duración actual, se considera que está "cargando":
  // así el skeleton aparece desde el PRIMER render del paso 2 (antes,
  // `loading` empezaba en false y el calendario se veía unos instantes
  // todo gris —como "sin disponibilidad"— hasta que arrancaba el fetch).
  const [cargadoPara, setCargadoPara] = useState<number | null>(null)
  const [errorFechas, setErrorFechas] = useState(false)
  const [intento, setIntento] = useState(0)

  const duracion = duracionTotal()

  // Re-fetchar fechas cuando cambia duración y el usuario está en paso 2+
  useEffect(() => {
    if (duracion === 0) { setFechas([]); setCargadoPara(null); return }
    if (paso < 2) return

    const controller = new AbortController()
    setErrorFechas(false)

    fetch(`/api/disponibilidad?duracion=${duracion}`, { signal: controller.signal })
      .then((r) => {
        // 429 (rate limit) / 500 devuelven un objeto o [] — no son
        // una lista de fechas válida, se trata como error reintentable.
        if (!r.ok) {
          // Mostrar en consola la causa real que devuelve el servidor.
          return r
            .json()
            .catch(() => null)
            .then((body: { detail?: string; error?: string } | null) => {
              console.error(
                '[reserva] /api/disponibilidad falló:',
                r.status,
                body?.detail ?? body?.error ?? '(sin detalle)',
              )
              throw new Error(`HTTP ${r.status}`)
            })
        }
        return r.json()
      })
      .then((data: unknown) => {
        setFechas(Array.isArray(data) ? (data as string[]) : [])
        setCargadoPara(duracion)
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setFechas([])
        setErrorFechas(true)
        setCargadoPara(duracion)
      })

    return () => controller.abort()
  }, [duracion, paso, intento])

  const loadingFechas = duracion > 0 && paso >= 2 && cargadoPara !== duracion && !errorFechas

  const irA = (p: number) => setPaso(p)

  if (!listo) return <div className="min-h-screen" aria-busy="true" />

  return (
    <div className="min-h-screen pt-24 pb-20 lg:pt-28">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Stepper */}
        <div className="mb-8 max-w-3xl mx-auto">
          <ReservaStepper pasoActual={paso} />
        </div>

        {/* Layout: contenido + resumen lateral en desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-8 items-start">
          {/* Panel principal */}
          <div
            className="rounded-2xl border p-5 sm:p-8"
            style={{
              borderColor: 'var(--pub-border-strong)',
              background: 'linear-gradient(135deg, var(--pub-surface) 0%, var(--pub-bg-soft) 100%)',
            }}
          >
            {paso === 1 && (
              <ReservaStep1Servicios
                categorias={cats}
                onNext={() => irA(2)}
              />
            )}

            {paso === 2 && (
              <ReservaStep2Fecha
                fechasDisponibles={fechas}
                cargando={loadingFechas}
                error={errorFechas}
                onReintentar={() => setIntento((n) => n + 1)}
                onNext={() => irA(3)}
                onBack={() => irA(1)}
              />
            )}

            {/* Fase 11 — Paso 3: Horario */}
            {paso === 3 && (
              <ReservaStep3Horario
                onNext={() => irA(4)}
                onBack={() => irA(2)}
              />
            )}

            {/* Fase 11 — Paso 4: Datos del cliente + consentimiento [C2, C8] */}
            {paso === 4 && (
              <ReservaStep4DatosCliente
                onNext={() => irA(5)}
                onBack={() => irA(3)}
              />
            )}

            {/* Fase 12 — Paso 5: Fotos de referencia [C8] */}
            {paso === 5 && (
              <ReservaStep5Fotos
                onNext={() => irA(6)}
                onBack={() => irA(4)}
              />
            )}

            {/* Fase 12 — Paso 6: Confirmación + creación de cita */}
            {paso === 6 && (
              <ReservaStep6Confirmacion
                onBack={() => irA(5)}
              />
            )}
          </div>

          {/* Resumen lateral */}
          <div className="lg:sticky lg:top-28">
            <ReservaResumen />
          </div>
        </div>
      </div>
    </div>
  )
}