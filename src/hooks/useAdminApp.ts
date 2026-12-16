// src/hooks/useAdminApp.ts
'use client'

// ============================================================
// src/hooks/useAdminApp.ts
// Estado de la PWA del admin: ¿está instalada?, ¿se puede instalar?
// y ¿están activos los avisos push en ESTE dispositivo?
// ============================================================

import { useCallback, useEffect, useState } from 'react'
import { guardarSuscripcionAdmin, eliminarSuscripcionAdmin } from '@/services/push-admin'
import { logger } from '@/lib/logger'
import { registrarServiceWorker } from '@/lib/sw-register'

export type AvisosEstado =
  | 'cargando'
  | 'sin_soporte'
  | 'requiere_instalar_ios' // iPhone/iPad: push solo funciona con la app añadida a inicio
  | 'sin_vapid'
  | 'denegado'
  | 'inactivo'
  | 'activo'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

async function obtenerRegistro(): Promise<ServiceWorkerRegistration> {
  // Siempre se registra con la versión actual (si ya está al día, no hace nada).
  await registrarServiceWorker()
  return navigator.serviceWorker.ready
}

export function useAdminApp() {
  const [instalada, setInstalada] = useState(false)
  const [esIOS, setEsIOS] = useState(false)
  const [eventoInstalar, setEventoInstalar] = useState<BeforeInstallPromptEvent | null>(null)
  const [avisos, setAvisos] = useState<AvisosEstado>('cargando')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ── Instalada / instalable ──────────────────────────────────
  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    const ios =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    setInstalada(standalone)
    setEsIOS(ios)

    const alPrompt = (e: Event) => {
      e.preventDefault()
      setEventoInstalar(e as BeforeInstallPromptEvent)
    }
    const alInstalar = () => {
      setInstalada(true)
      setEventoInstalar(null)
    }
    window.addEventListener('beforeinstallprompt', alPrompt)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPrompt)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [])

  // ── Estado de los avisos push ───────────────────────────────
  // Se revisa al abrir Y cada vez que la app vuelve al primer plano. Antes solo
  // se revisaba al abrir: una app que quedaba horas en segundo plano podía
  // perder su suscripción (el celular la renueva o la vence) y no se enteraba
  // hasta que alguien la cerrara y la abriera de nuevo -> reservas sin aviso.
  useEffect(() => {
    let montado = true
    let revisando = false
    let ultimaRevision = 0

    const revisar = async (esInicial: boolean) => {
      if (revisando) return
      revisando = true
      try {
        const standalone =
          window.matchMedia('(display-mode: standalone)').matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true
        const ios =
          /iphone|ipad|ipod/i.test(navigator.userAgent) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
          if (montado) setAvisos(ios && !standalone ? 'requiere_instalar_ios' : 'sin_soporte')
          return
        }
        if (!VAPID_PUBLIC_KEY) {
          if (montado) setAvisos('sin_vapid')
          return
        }
        if (Notification.permission === 'denied') {
          if (montado) setAvisos('denegado')
          return
        }
        try {
          const reg = await obtenerRegistro()
          const sub = await reg.pushManager.getSubscription()
          if (!montado) return
          if (sub) {
            // Re-sincroniza por si la fila se perdió (otro login, base limpiada...).
            // Antes el resultado se ignoraba: si el guardado fallaba, la app decía
            // "avisos activos" pero el servidor no tenía este celular y no llegaba
            // ningún aviso. Ahora, si falla estando con internet, se muestra el motivo.
            const r = await guardarSuscripcionAdmin(sub)
            if (!montado) return
            if (r.ok || !navigator.onLine) {
              setAvisos('activo')
              if (r.ok) setError(null)
            } else {
              setAvisos('inactivo')
              setError(`Este celular no quedó registrado para recibir avisos: ${r.error ?? 'error desconocido'}`)
            }
          } else if (Notification.permission === 'granted') {
            // AUTO-REPARACIÓN: el permiso ya estaba concedido pero el celular
            // perdió la suscripción (iOS la da de baja si se reinstala la app o
            // si el servicio push la vence). Se vuelve a crear sola, sin tocar nada.
            try {
              const nueva = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
              })
              const r = await guardarSuscripcionAdmin(nueva)
              if (!montado) return
              if (r.ok) {
                setAvisos('activo')
              } else {
                await nueva.unsubscribe()
                setAvisos('inactivo')
              }
            } catch (e) {
              logger.warn('[AdminApp] No se pudo re-suscribir automáticamente:', e)
              if (montado) setAvisos('inactivo')
            }
          } else if (montado) {
            setAvisos('inactivo')
          }
        } catch (e) {
          logger.error('[AdminApp] No se pudo leer la suscripción push:', e)
          // En una revisión posterior no se pisa un estado que ya era bueno.
          if (montado && esInicial) setAvisos('sin_soporte')
        }
      } finally {
        ultimaRevision = Date.now()
        revisando = false
      }
    }

    void revisar(true)

    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      // Freno: como mucho una revisión cada 30 s al ir y venir entre apps.
      if (Date.now() - ultimaRevision < 30_000) return
      void revisar(false)
    }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alVolver)

    return () => {
      montado = false
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alVolver)
    }
  }, [])

  const instalar = useCallback(async () => {
    if (!eventoInstalar) return
    await eventoInstalar.prompt()
    const { outcome } = await eventoInstalar.userChoice
    if (outcome === 'accepted') setInstalada(true)
    setEventoInstalar(null)
  }, [eventoInstalar])

  const activarAvisos = useCallback(async () => {
    setError(null)
    setOcupado(true)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') {
        setAvisos(permiso === 'denied' ? 'denegado' : 'inactivo')
        if (permiso !== 'denied') {
          setError('No se activaron los avisos porque el permiso no fue aceptado. Toca "Activar avisos" otra vez y elige "Permitir".')
        }
        return
      }
      const reg = await obtenerRegistro()
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
        }))
      const r = await guardarSuscripcionAdmin(sub)
      if (!r.ok) {
        await sub.unsubscribe()
        setError(r.error ?? 'No se pudo guardar la suscripción.')
        setAvisos('inactivo')
        return
      }
      setAvisos('activo')
    } catch (e) {
      logger.error('[AdminApp] Error al activar avisos:', e)
      const motivo = e instanceof Error && e.message ? ` Motivo: ${e.message}` : ''
      setError(`No se pudieron activar los avisos en este dispositivo.${motivo}`)
    } finally {
      setOcupado(false)
    }
  }, [])

  const desactivarAvisos = useCallback(async () => {
    setError(null)
    setOcupado(true)
    try {
      const reg = await obtenerRegistro()
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        const endpoint = sub.endpoint
        await sub.unsubscribe()
        await eliminarSuscripcionAdmin(endpoint)
      }
      setAvisos('inactivo')
    } catch (e) {
      logger.error('[AdminApp] Error al desactivar avisos:', e)
      setError('No se pudieron desactivar los avisos.')
    } finally {
      setOcupado(false)
    }
  }, [])

  return {
    instalada,
    esIOS,
    puedeInstalar: eventoInstalar !== null,
    avisos,
    ocupado,
    error,
    instalar,
    activarAvisos,
    desactivarAvisos,
  }
}
