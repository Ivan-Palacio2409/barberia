'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { suscribirCambiosTabla } from '@/lib/supabase/realtime'

// ============================================================
// DashboardRealtime.tsx
// El dashboard (/admin) es un Server Component: sus datos solo se
// leen al cargar la página. Este componente (sin UI) vuelve a pedir
// los datos del servidor — router.refresh() — cuando:
//   1. Entra, cambia o se cancela una cita (Realtime sobre `citas`).
//   2. La pestaña vuelve a estar visible o recupera el foco.
//   3. Pasa 1 minuto (respaldo por si Realtime está caído; también
//      hace que "próxima cita" avance sola cuando pasa la hora).
// router.refresh() conserva el estado del cliente y el scroll.
// ============================================================

const INTERVALO_RESPALDO_MS = 60_000

export function DashboardRealtime() {
  const router = useRouter()
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refrescar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    // Agrupa ráfagas de eventos (cita + servicios + notificaciones).
    temporizador.current = setTimeout(() => router.refresh(), 500)
  }, [router])

  useEffect(() => {
    const cancelar = suscribirCambiosTabla({
      tabla: 'citas',
      nombreCanal: 'admin-dashboard-citas',
      onCambio: refrescar,
    })

    function alVolver() {
      if (document.visibilityState === 'visible') refrescar()
    }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)

    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, INTERVALO_RESPALDO_MS)

    return () => {
      cancelar()
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
      clearInterval(intervalo)
      if (temporizador.current) clearTimeout(temporizador.current)
    }
  }, [refrescar, router])

  return null
}