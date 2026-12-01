// src/components/admin/calendario/CitaBloque.tsx
'use client'

import { useState } from 'react'
import type { CitaCalendario, EstadoCita } from '@/types'
import { ModalReciboCita } from './ModalReciboCita'

// ============================================================
// CitaBloque.tsx — Fase 18
// Bloque de color que representa una cita en las vistas.
//
// Fix: antes navegaba de una a /admin/citas/[id] al hacer clic.
// Ahora abre un recibo rápido (ModalReciboCita) con los datos que
// el propio calendario ya tiene cargados — sin salir de la vista
// del calendario. Desde el recibo se puede entrar al detalle
// completo si hace falta reagendar o cancelar.
// ============================================================

const ESTADO_BG: Record<EstadoCita, string> = {
  pendiente:  'bg-amber-100 border-amber-400 text-amber-800',
  confirmada: 'bg-green-100 border-green-500 text-green-800',
  completada: 'bg-blue-100 border-blue-500 text-blue-800',
  cancelada:  'bg-red-100 border-red-400 text-red-700',
  no_asistio: 'bg-stone-200 border-stone-400 text-stone-700',
}

interface Props {
  cita: CitaCalendario
  compact?: boolean
  /**
   * Bloque bajito (citas cortas): hora, cliente y servicio en UNA sola línea.
   * Antes el servicio caía en una segunda línea que no cabía y se montaba
   * sobre la cita de abajo.
   */
  lineaUnica?: boolean
}

export function CitaBloque({ cita, compact = false, lineaUnica = false }: Props) {
  const [abierto, setAbierto] = useState(false)

  return (
    <>
      <button
        onClick={() => setAbierto(true)}
        className={`h-full w-full overflow-hidden rounded border border-l-4 px-2 text-left text-xs leading-tight shadow-sm transition-opacity hover:opacity-80 ${
          lineaUnica ? 'flex items-center py-0' : 'py-1'
        } ${ESTADO_BG[cita.estado]}`}
        title={`${cita.cliente.nombre} — ${cita.hora_inicio.slice(0, 5)}`}
      >
        {lineaUnica ? (
          <span className="block w-full truncate font-medium">
            {cita.hora_inicio.slice(0, 5)} {cita.cliente.nombre}
            <span className="font-normal opacity-75"> · {cita.servicios.map((s) => s.nombre).join(', ')}</span>
          </span>
        ) : (
          <>
            <span className="block truncate font-medium">
              {cita.hora_inicio.slice(0, 5)} {cita.cliente.nombre}
            </span>
            {!compact && (
              <span className="block truncate opacity-75">
                {cita.servicios.map((s) => s.nombre).join(', ')}
              </span>
            )}
          </>
        )}
      </button>

      {abierto && (
        <ModalReciboCita cita={cita} onClose={() => setAbierto(false)} />
      )}
    </>
  )
}