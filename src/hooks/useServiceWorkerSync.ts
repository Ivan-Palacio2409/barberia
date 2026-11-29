'use client'

// ============================================================
// src/hooks/useServiceWorkerSync.ts
// Mantiene el service worker registrado y al día en TODAS las pantallas:
//   · registra (con la versión actual) al abrir cualquier página,
//   · busca una versión nueva al volver a la app, al recuperar internet
//     y cada 15 minutos.
// Antes solo se registraba al abrir el panel admin y nunca se
// actualizaba — ver src/lib/sw-register.ts.
// ============================================================

import { useEffect } from 'react'
import { registrarServiceWorker, buscarActualizacionSW } from '@/lib/sw-register'

const CADA_MS = 15 * 60_000

export function useServiceWorkerSync() {
  useEffect(() => {
    void registrarServiceWorker()

    const alVolver = () => {
      if (document.visibilityState === 'visible') void buscarActualizacionSW()
    }
    const alConectar = () => void buscarActualizacionSW()

    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    const intervalo = window.setInterval(() => void buscarActualizacionSW(), CADA_MS)

    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
      window.clearInterval(intervalo)
    }
  }, [])
}
