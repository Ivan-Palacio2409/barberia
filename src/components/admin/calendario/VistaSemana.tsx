// src/components/admin/calendario/VistaSemana.tsx
'use client'

import { useEffect, useRef } from 'react'
import type { CitaCalendario } from '@/types'
import { hoyISO, sumarDias } from '@/lib/date-utils'
import { CitaBloque } from './CitaBloque'

// ============================================================
// VistaSemana.tsx — Fase 18, corregido
// Vista semanal: 7 columnas (lun–dom) con grilla de horas.
//
// Bug corregido (se veía "bugueado" en móvil): la cabecera de días y
// la grilla eran dos contenedores distintos, y la grilla tenía su
// propio `overflow-y-auto` (lo que en CSS vuelve auto también el eje
// X). Resultado: cabecera y grilla se desplazaban por separado — la
// cabecera mostraba JUE–DOM mientras la grilla mostraba otra parte, la
// columna de horas se perdía y aparecía una barra de scroll suelta.
//
// Ahora hay UN solo contenedor con scroll (X e Y), cabecera pegada
// arriba (sticky), columna de horas pegada a la izquierda (sticky) y
// ambas usan exactamente las mismas columnas de grid, así que siempre
// quedan alineadas.
// ============================================================

const HORA_INICIO = 7
const HORA_FIN = 21
const SLOT_H = 56
const PAD = 10 // margen superior para que la etiqueta de la primera hora no se corte
const ANCHO_HORAS = 56
const ANCHO_DIA = 84
const COLUMNAS = `${ANCHO_HORAS}px repeat(7, minmax(${ANCHO_DIA}px, 1fr))`
const DIAS_ES = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab']

/** Lunes de la semana que contiene a `fechaRef` (YYYY-MM-DD), sin depender de la zona horaria. */
function lunesDe(fechaRef: string): string {
  const [y, m, d] = fechaRef.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = domingo
  return sumarDias(fechaRef, -((dow + 6) % 7))
}

function diasSemana(fechaRef: string): string[] {
  const lunes = lunesDe(fechaRef)
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
}

function partes(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return { diaSemana: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), dia: d }
}

function horas(): string[] {
  const arr: string[] = []
  for (let h = HORA_INICIO; h <= HORA_FIN; h++) {
    arr.push(`${String(h).padStart(2, '0')}:00`)
  }
  return arr
}

function horaEnPx(hora: string): number {
  const [h, m] = hora.split(':').map(Number)
  return PAD + (h - HORA_INICIO) * SLOT_H + (m / 60) * SLOT_H
}

function duracionEnPx(inicio: string, fin: string): number {
  return Math.max(horaEnPx(fin) - horaEnPx(inicio), 20)
}

interface Props {
  fechaRef: string
  citas: CitaCalendario[]
  onSlotClick: (fecha: string, hora: string) => void
}

export function VistaSemana({ fechaRef, citas, onSlotClick }: Props) {
  const dias = diasSemana(fechaRef)
  const totalH = (HORA_FIN - HORA_INICIO + 1) * SLOT_H + PAD
  const hoy = hoyISO()
  const scrollRef = useRef<HTMLDivElement>(null)

  // Al abrir (o cambiar de semana): llevar la vista a la columna de
  // "hoy" (o a la fecha de referencia) y a la primera cita del día /
  // las 8:00, para no quedar mirando una zona vacía de la grilla.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const idx = Math.max(0, dias.indexOf(dias.includes(hoy) ? hoy : fechaRef))
    const objetivoX = ANCHO_HORAS + idx * ANCHO_DIA - (el.clientWidth - ANCHO_HORAS) / 2 + ANCHO_DIA / 2
    el.scrollLeft = Math.max(0, objetivoX)

    const primeraHora = citas
      .filter((c) => dias.includes(c.fecha))
      .map((c) => c.hora_inicio.slice(0, 5))
      .sort()[0]
    el.scrollTop = Math.max(0, horaEnPx(primeraHora ?? '08:00') - 20)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fechaRef])

  return (
    <div ref={scrollRef} className="max-h-[70vh] overflow-auto overscroll-contain">
      <div style={{ minWidth: ANCHO_HORAS + ANCHO_DIA * 7 }}>
        {/* Cabecera de días — pegada arriba al hacer scroll vertical */}
        <div
          className="sticky top-0 z-30 grid border-b border-border bg-card"
          style={{ gridTemplateColumns: COLUMNAS }}
        >
          <div className="sticky left-0 z-10 bg-card" />
          {dias.map((fecha) => {
            const { diaSemana, dia } = partes(fecha)
            const esHoy = fecha === hoy
            return (
              <div key={fecha} className="py-2 text-center">
                <p className="text-[10px] uppercase text-muted-foreground">{DIAS_ES[diaSemana]}</p>
                <p
                  className={`mx-auto mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-sm font-medium ${
                    esHoy ? 'bg-primary text-primary-foreground' : 'text-foreground'
                  }`}
                >
                  {dia}
                </p>
              </div>
            )
          })}
        </div>

        {/* Grilla */}
        <div className="grid" style={{ gridTemplateColumns: COLUMNAS, height: totalH }}>
          {/* Horas — pegadas a la izquierda al hacer scroll horizontal */}
          <div className="sticky left-0 z-20 border-r border-border bg-card">
            <div className="relative" style={{ height: totalH }}>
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
          </div>

          {/* Columnas por día */}
          {dias.map((fecha) => {
            const citasDia = citas.filter((c) => c.fecha === fecha)
            const esHoy = fecha === hoy
            return (
              <div
                key={fecha}
                className={`relative border-r border-border/50 ${esHoy ? 'bg-primary/[0.04]' : ''}`}
                style={{ height: totalH }}
              >
                {horas().map((h) => (
                  <div
                    key={h}
                    style={{ top: horaEnPx(h) }}
                    className="absolute inset-x-0 border-t border-border/40"
                  />
                ))}

                {horas().map((h) => (
                  <button
                    key={h}
                    type="button"
                    style={{ top: horaEnPx(h), height: SLOT_H }}
                    className="absolute inset-x-0 transition-colors hover:bg-primary/5"
                    onClick={() => onSlotClick(fecha, h)}
                    aria-label={`Nueva cita ${fecha} ${h}`}
                  />
                ))}

                {citasDia.map((cita) => (
                  <div
                    key={cita.id}
                    style={{
                      top: horaEnPx(cita.hora_inicio),
                      height: duracionEnPx(cita.hora_inicio, cita.hora_fin),
                      left: 2,
                      right: 2,
                    }}
                    className="absolute z-10"
                  >
                    <CitaBloque cita={cita} compact />
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}