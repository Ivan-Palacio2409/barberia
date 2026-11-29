// src/hooks/useAutoUpdate.ts
'use client'

// ============================================================
// src/hooks/useAutoUpdate.ts
// Actualiza solo la página cuando hay un despliegue nuevo, sin que
// el usuario tenga que refrescar ni limpiar caché.
//
// Cómo funciona:
//  1. Pregunta a /api/version qué despliegue está activo (al abrir, cada
//     minuto, al volver a la pestaña/app y al recuperar internet).
//  2. Si no coincide con el BUILD_ID de este JS -> recarga la página.
//  3. Si el usuario está escribiendo o en el flujo /reservar, NO le borra
//     lo que lleva: espera al siguiente cambio de pantalla (o a que vuelva
//     a la app) y entonces recarga.
//  4. Si el navegador no logra cargar un archivo de la versión anterior
//     (ChunkLoadError), recarga una vez.
//  5. Si el service worker nuevo toma el control, también refresca.
// Tiene un freno anti-bucle: máximo una recarga cada 30 s.
// ============================================================

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { BUILD_ID } from '@/lib/build-id'

const INTERVALO_MS = 60_000
const CLAVE_ULTIMA_RECARGA = 'app-ultima-recarga-auto'
const PATRON_CHUNK = /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i

function hayTrabajoEnCurso(): boolean {
  const el = document.activeElement as HTMLElement | null
  const escribiendo =
    !!el &&
    (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  return escribiendo || window.location.pathname.startsWith('/reservar')
}

function recargar() {
  try {
    const ultima = Number(sessionStorage.getItem(CLAVE_ULTIMA_RECARGA) ?? 0)
    if (Date.now() - ultima < 30_000) return // freno anti-bucle
    sessionStorage.setItem(CLAVE_ULTIMA_RECARGA, String(Date.now()))
  } catch {
    /* sin sessionStorage: se recarga igual */
  }
  window.location.reload()
}

export function useAutoUpdate() {
  const pathname = usePathname()
  const pendiente = useRef(false)
  const primerRender = useRef(true)

  // Hay versión nueva pero el usuario estaba ocupado: al cambiar de pantalla se aplica.
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false
      return
    }
    if (pendiente.current) recargar()
  }, [pathname])

  useEffect(() => {
    // En desarrollo no hay versión que comparar.
    if (BUILD_ID === 'dev') return

    const hayControladorAlInicio =
      'serviceWorker' in navigator && navigator.serviceWorker.controller !== null

    const comprobar = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' })
        if (!res.ok) return
        const { id } = (await res.json()) as { id?: string }
        if (!id || id === 'dev' || id === BUILD_ID) return

        if (hayTrabajoEnCurso()) {
          pendiente.current = true
          return
        }
        recargar()
      } catch {
        /* sin conexión: se vuelve a intentar luego */
      }
    }

    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      // Si había una versión pendiente y el usuario volvió a la app, se aplica ya.
      if (pendiente.current && !hayTrabajoEnCurso()) recargar()
      else void comprobar()
    }

    const alFallarChunk = (mensaje: string) => {
      if (PATRON_CHUNK.test(mensaje)) recargar()
    }
    const onError = (e: ErrorEvent) => alFallarChunk(String(e.message ?? ''))
    const onRejection = (e: PromiseRejectionEvent) =>
      alFallarChunk(String((e.reason as Error | undefined)?.message ?? e.reason ?? ''))

    const onControllerChange = () => {
      if (!hayControladorAlInicio) return // primera instalación: no hay nada viejo
      if (hayTrabajoEnCurso()) pendiente.current = true
      else recargar()
    }

    // Al restaurar la página desde la memoria rápida del navegador (botón atrás,
    // o una PWA que el sistema congeló), no se vuelve a ejecutar nada: sin esto
    // quedaba mostrando la versión con la que se congeló.
    const alRestaurar = (e: PageTransitionEvent) => {
      if (e.persisted) void comprobar()
    }

    void comprobar()
    const intervalo = window.setInterval(comprobar, INTERVALO_MS)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('pageshow', alRestaurar)
    window.addEventListener('online', comprobar)
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    }

    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('pageshow', alRestaurar)
      window.removeEventListener('online', comprobar)
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      }
    }
  }, [])
}
