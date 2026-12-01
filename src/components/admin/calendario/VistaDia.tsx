// src/components/admin/calendario/VistaDia.tsx
'use client'

import { useEffect, useRef, useState } from 'react'
import type { CitaCalendario } from '@/types'
import { hoyISO } from '@/lib/date-utils'
import { CitaBloque } from './CitaBloque'

// ============================================================
// VistaDia.tsx — Fase 18, corregido
// Vista diaria: grilla de horas 07:00–21:00.
//
// Bugs corregidos:
//  - La línea vertical que separa las horas de las citas terminaba a
//    mitad de la grilla (en la imagen, se cortaba en las 16:00): el
//    contenedor con scroll era un `flex` con `max-h`, y la columna de
//    horas (sin alto propio) se estiraba solo hasta el alto VISIBLE,
//    no hasta el alto total del contenido. Ahora las dos columnas
//    viven dentro de un contenedor de alto fijo (el de toda la grilla)
//    y el scroll es del contenedor de afuera.
//  - Al abrir, la vista quedaba en las 7:00 aunque no hubiera nada:
//    ahora se posiciona en la primera cita del día, o en la hora
//    actual si es hoy, o en las 8:00.
//  - Si el día es hoy, se dibuja una línea con la hora actual.
// ============================================================

const HORA_INICIO = 7
const HORA_FIN = 21
const SLOT_H = 80 // px por hora (antes 60: una cita de 30 min quedaba de 30 px y no cabían dos líneas)
const PAD = 10 // margen superior para que la etiqueta de la primera hora no se corte

function horas(): string[] {
  const arr: string[] = []
  for (let h = HORA_INICIO; h <= HORA_FIN; h++) {
    arr.push(`${String(h).padStart(2, '0')}:00`)
  }
  return arr
}

function minutosEnPx(min: number): number {
  return PAD + ((min - HORA_INICIO * 60) / 60) * SLOT_H
}

function horaEnPx(hora: string): number {
  const [h, m] = hora.split(':').map(Number)
  return minutosEnPx(h * 60 + m)
}

function duracionEnPx(inicio: string, fin: string): number {
  return Math.max(horaEnPx(fin) - horaEnPx(inicio), 28)
}

function minutosAhoraBogota(): number {
  const [h, m] = new Date()
    .toLocaleTimeString('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false })
    .split(':')
    .map(Number)
  return h * 60 + m
}

interface Props {
  fecha: string
  citas: CitaCalendario[]
  onSlotClick: (hora: string) => void
}

export function VistaDia({ fecha, citas, onSlotClick }: Props) {
  const totalH = (HORA_FIN - HORA_INICIO + 1) * SLOT_H + PAD
  const scrollRef = useRef<HTMLDivElement>(null)
  const esHoy = fecha === hoyISO()
  const [ahora, setAhora] = useState<number | null>(null)

  // Línea de "ahora" (solo hoy), actualizada cada minuto
  useEffect(() => {
    if (!esHoy) { setAhora(null); return }
    setAhora(minutosAhoraBogota())
    const t = setInterval(() => setAhora(minutosAhoraBogota()), 60_000)
    return () => clearInterval(t)
  }, [esHoy])

  // Posicionar el scroll al abrir o cambiar de día
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const primeraHora = citas.map((c) => c.hora_inicio.slice(0, 5)).sort()[0]
    const objetivo = primeraHora
      ? horaEnPx(primeraHora) - 40
      : esHoy
        ? minutosEnPx(Math.max(HORA_INICIO * 60, minutosAhoraBogota() - 60))
        : horaEnPx('08:00') - 20
    el.scrollTop = Math.max(0, objetivo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha])

  const lineaAhoraVisible = ahora !== null && ahora >= HORA_INICIO * 60 && ahora <= (HORA_FIN + 1) * 60

  return (
    <div ref={scrollRef} className="max-h-[70vh] overflow-y-auto overscroll-contain">
      <div className="flex" style={{ height: totalH }}>
        {/* Columna horas */}
        <div className="relative w-14 shrink-0 border-r border-border">
          {horas().map((h) => (
            <div
              key={h}
              style={{ top: horaEnPx(h) }}
              className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground"
            >
              {h}
            </div>
          ))}
        </div>

        {/* Columna citas */}
        <div className="relative flex-1">
          {horas().map((h) => (
            <div
              key={h}
              style={{ top: horaEnPx(h) }}
              className="absolute inset-x-0 border-t border-border/50"
            />
          ))}

          {horas().map((h) => (
            <button
              key={h}
              type="button"
              style={{ top: horaEnPx(h), height: SLOT_H }}
              className="absolute inset-x-0 transition-colors hover:bg-primary/5"
              onClick={() => onSlotClick(h)}
              aria-label={`Nueva cita a las ${h}`}
            />
          ))}

          {citas.map((cita) => {
            const alto = duracionEnPx(cita.hora_inicio, cita.hora_fin)
            return (
              <div
                key={cita.id}
                style={{
                  // 1 px de aire arriba y abajo: dos citas seguidas ya no se ven como un solo bloque
                  top: horaEnPx(cita.hora_inicio) + 1,
                  height: alto - 2,
                  left: 4,
                  right: 4,
                }}
                className="absolute z-10"
              >
                <CitaBloque cita={cita} lineaUnica={alto < 52} />
              </div>
            )
          })}

          {/* Línea de la hora actual */}
          {lineaAhoraVisible && ahora !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
              style={{ top: minutosEnPx(ahora) }}
            >
              <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
              <span className="h-px flex-1 bg-red-500/80" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}