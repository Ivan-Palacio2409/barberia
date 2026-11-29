// ============================================================
// src/lib/sw-register.ts
// Registro ÚNICO del service worker, con la versión del despliegue.
//
// El bug que había: el SW se registraba una sola vez con
// /sw.js?v=<versión de ese día> y nunca se volvía a registrar, así que
// quedaba "pegado" a esa versión (con su caché vieja) para siempre.
// Ahora SE REGISTRA EN CADA CARGA con el BUILD_ID actual: si hay un
// despliegue nuevo, la URL cambia y el navegador instala el SW nuevo
// de inmediato. updateViaCache:'none' evita que el propio sw.js se
// quede en la caché HTTP.
// ============================================================

import { BUILD_ID } from '@/lib/build-id'

export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  try {
    return await navigator.serviceWorker.register(`/sw.js?v=${BUILD_ID}`, {
      scope: '/',
      updateViaCache: 'none',
    })
  } catch {
    return null // sin HTTPS / navegador sin soporte: se ignora
  }
}

/** Pide al navegador que busque una versión nueva del SW ya mismo. */
export async function buscarActualizacionSW(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg?.update()
  } catch {
    /* sin red: se intenta luego */
  }
}
