'use client'

import type { CitaDashboard } from '@/types'

// ============================================================
// CitasHoyWidget.tsx — Fase 17
// Lista de citas del dia (solo lectura).
//
// Las reservas quedan CONFIRMADAS apenas el cliente reserva, asi
// que aca no hay botones de "confirmar" ni "completar": solo se
// muestra la hora, el cliente, sus servicios y el estado.
// Cada cita se ve en dos filas (hora + estado arriba, nombre y
// servicios abajo) para que el nombre no se corte en pantallas
// angostas.
// ============================================================

const ESTADO_LABEL: Record<string, string> = {
  pendiente:  'Pendiente',
  confirmada: 'Confirmada',
  completada: 'Completada',
  cancelada:  'Cancelada',
}

const ESTADO_COLOR: Record<string, string> = {
  pendiente:  'bg-amber-100 text-amber-700',
  confirmada: 'bg-green-100 text-green-700',
  completada: 'bg-blue-100 text-blue-700',
  cancelada:  'bg-red-100 text-red-700',
}

function formatHora(h: string) {
  return h.slice(0, 5)
}

interface Props {
  citas: CitaDashboard[]
}

export function CitasHoyWidget({ citas }: Props) {
  if (citas.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        No hay citas programadas para hoy.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-border">
      {citas.map((cita) => (
        <li key={cita.id} className="py-4 space-y-1.5">
          {/* Hora + estado */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-mono text-muted-foreground whitespace-nowrap">
              {formatHora(cita.hora_inicio)} – {formatHora(cita.hora_fin)}
            </span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${ESTADO_COLOR[cita.estado] ?? ''}`}
            >
              {ESTADO_LABEL[cita.estado] ?? cita.estado}
            </span>
          </div>

          {/* Cliente + servicios (sin truncar) */}
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground break-words">{cita.cliente_nombre}</p>
            <p className="text-xs text-muted-foreground break-words">
              {cita.servicios_nombres.join(', ') || 'Sin servicios'}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
