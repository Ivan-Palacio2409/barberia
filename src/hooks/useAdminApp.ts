'use client'

// ============================================================
// src/hooks/useAdminApp.ts
// Estado de la PWA del admin: ¿está instalada?, ¿se puede instalar?
// y ¿están activos los avisos push en ESTE dispositivo?
// ============================================================

import { useCallback, useEffect, useState } from 'react'
import { guardarSuscripcionAdmin, eliminarSuscripcionAdmin } from '@/services/push-admin'
import { logger } from '@/lib/logger'
import { BUILD_ID } from '@/lib/build-id'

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
  const existente = await navigator.serviceWorker.getRegistration()
  if (!existente) await navigator.serviceWorker.register(`/sw.js?v=${BUILD_ID}`, { scope: '/' })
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
  useEffect(() => {
    let cancelado = false
    ;(async () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
      const ios =
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (!cancelado) setAvisos(ios && !standalone ? 'requiere_instalar_ios' : 'sin_soporte')
        return
      }
      if (!VAPID_PUBLIC_KEY) {
        if (!cancelado) setAvisos('sin_vapid')
        return
      }
      if (Notification.permission === 'denied') {
        if (!cancelado) setAvisos('denegado')
        return
      }
      try {
        const reg = await obtenerRegistro()
        const sub = await reg.pushManager.getSubscription()
        if (cancelado) return
        if (sub) {
          setAvisos('activo')
          // Re-sincroniza por si la fila se perdió (otro login, base limpiada...)
          void guardarSuscripcionAdmin(sub)
        } else {
          setAvisos('inactivo')
        }
      } catch (e) {
        logger.error('[AdminApp] No se pudo leer la suscripción push:', e)
        if (!cancelado) setAvisos('sin_soporte')
      }
    })()
    return () => {
      cancelado = true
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
      setError('No se pudieron activar los avisos en este dispositivo.')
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
