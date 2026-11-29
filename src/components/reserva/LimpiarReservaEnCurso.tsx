// src/components/reserva/LimpiarReservaEnCurso.tsx
'use client'

// ============================================================
// Se monta en la página del recibo (/reserva-confirmada/[citaId]).
// Borra la reserva en curso (servicios, fecha, hora, paso...) DESPUÉS de
// que el recibo ya está en pantalla. Antes se borraba en el paso 6, justo
// antes de navegar, y el asistente alcanzaba a mostrar el paso 1.
// No pinta nada.
// ============================================================

import { useEffect } from 'react'
import { useReserva } from '@/hooks/useReserva'

export function LimpiarReservaEnCurso() {
  useEffect(() => {
    useReserva.getState().reset()
  }, [])

  return null
}
