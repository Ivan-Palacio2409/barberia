'use client'

import { useEffect, useRef } from 'react'
import type { Notificacion } from '@/types'
import { suscribirCambiosTabla } from '@/lib/supabase/realtime'

// ============================================================
// useNotificacionesAdminRealtime.ts — Fase 28
// Suscripcion Realtime a cambios en la tabla `notificaciones`,
// para el panel admin. RLS garantiza que el canal solo entrega
// filas a usuarios con rol administrador (ver migracion 027).
//
// REQUISITO: Realtime habilitado en Supabase para la tabla
// "notificaciones" (migracion 027: ALTER PUBLICATION
// supabase_realtime ADD TABLE notificaciones).
//
// Este hook lo usan a la vez NotificacionesAdminShell y
// CampanaNotificaciones (presente en TODAS las paginas del admin).
// suscribirCambiosTabla() genera un nombre de canal unico por
// suscripcion, asi que pueden coexistir sin chocar.
//
// jul 2026: la suscripcion ahora espera la sesion del usuario antes
// de conectar (ver lib/supabase/realtime.ts). Antes se conectaba
// como "anon" y RLS no entregaba ningun evento al admin.
// ============================================================

type RealtimeHandler = (
  notificacion: Partial<Notificacion>,
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
) => void

export function useNotificacionesAdminRealtime(
  onCambio: RealtimeHandler,
  onConectado?: () => void
) {
  const handlerRef = useRef(onCambio)
  handlerRef.current = onCambio
  const conectadoRef = useRef(onConectado)
  conectadoRef.current = onConectado

  useEffect(() => {
    return suscribirCambiosTabla<Notificacion>({
      tabla: 'notificaciones',
      nombreCanal: 'admin-notificaciones-realtime',
      onCambio: (fila, evento) => handlerRef.current(fila, evento),
      onConectado: () => conectadoRef.current?.(),
    })
  }, [])
}