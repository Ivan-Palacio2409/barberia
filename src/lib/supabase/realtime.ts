import { createClient } from '@/lib/supabase/client'

// ============================================================
// src/lib/supabase/realtime.ts
// Suscripción Realtime (postgres_changes) a una tabla, pensada para
// tablas protegidas por RLS (citas, notificaciones: solo las ve el
// administrador).
//
// PROBLEMA QUE RESUELVE: si el canal se suscribe ANTES de que el
// navegador haya cargado la sesión (justo después de iniciar sesión
// o recargar), Realtime se conecta con la llave anónima. Para RLS el
// usuario es "anon", no el admin, y la base de datos NO envía ningún
// evento: nunca llega nada, sin error visible. Por eso la campana del
// admin no avisaba de una reserva nueva hasta cerrar sesión y volver
// a entrar (que recarga la lista desde cero).
//
// Aquí se espera la sesión y se le entrega el token a Realtime antes
// de suscribirse. Cada suscripción usa un nombre de canal único para
// que varios componentes puedan escuchar la misma tabla sin chocar.
// ============================================================

export type EventoCambio = 'INSERT' | 'UPDATE' | 'DELETE'

interface Opciones<T> {
  tabla: string
  nombreCanal: string
  onCambio: (fila: Partial<T>, evento: EventoCambio) => void
  /** Se llama cuando el canal queda conectado (o se reconecta). */
  onConectado?: () => void
}

let contador = 0

export function suscribirCambiosTabla<T = Record<string, unknown>>({
  tabla,
  nombreCanal,
  onCambio,
  onConectado,
}: Opciones<T>): () => void {
  const supabase = createClient()
  let cancelado = false
  let canal: ReturnType<typeof supabase.channel> | null = null

  contador += 1
  const nombreUnico = `${nombreCanal}-${contador}`

  void (async () => {
    // 1. Asegurar que Realtime use el token del usuario, no el anon.
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session?.access_token) {
        supabase.realtime.setAuth(data.session.access_token)
      }
    } catch {
      // Si falla, se suscribe igual; el respaldo (polling) cubre el hueco.
    }
    if (cancelado) return

    // 2. Suscribirse.
    canal = supabase
      .channel(nombreUnico)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tabla },
        (payload) => {
          const evento = payload.eventType as EventoCambio
          const fila = (payload.new ?? payload.old ?? {}) as Partial<T>
          onCambio(fila, evento)
        }
      )
      .subscribe((estado) => {
        if (estado === 'SUBSCRIBED') onConectado?.()
        if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') {
          console.warn(`[realtime] canal ${nombreUnico} (${tabla}): ${estado}`)
        }
      })
  })()

  // 3. Si el token se renueva (o el usuario inicia sesión después de
  //    montar el componente), actualizar la autenticación del canal.
  const { data: suscripcionAuth } = supabase.auth.onAuthStateChange((_evento, sesion) => {
    if (sesion?.access_token) supabase.realtime.setAuth(sesion.access_token)
  })

  return () => {
    cancelado = true
    suscripcionAuth.subscription.unsubscribe()
    if (canal) supabase.removeChannel(canal)
  }
}