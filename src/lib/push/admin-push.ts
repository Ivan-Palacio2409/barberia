// ============================================================
// src/lib/push/admin-push.ts
// Envío de notificaciones Web Push a los celulares del ADMIN.
// SOLO servidor (usa web-push + service role key).
//
// Requiere:  npm i web-push && npm i -D @types/web-push
// y las variables NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
// y VAPID_SUBJECT (ver .env.example).
//
// Ninguna función de acá lanza errores: un push que falla nunca
// debe romper una reserva ni un cron.
// ============================================================

import webpush from 'web-push'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { logger } from '@/lib/logger'

export interface AdminPushPayload {
  title: string
  body: string
  /** Ruta a abrir al tocar la notificación. Por defecto /admin. */
  url?: string
  /** Notificaciones con el mismo tag se reemplazan entre sí. */
  tag?: string
}

export interface AdminPushResult {
  enviadas: number
  fallidas: number
  /** Motivo si no se pudo enviar nada (VAPID sin configurar, sin dispositivos...). */
  motivo?: string
}

const TIMEOUT_MS = 5000

let vapidListo = false
function configurarVapid(): boolean {
  if (vapidListo) return true
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT || `mailto:${process.env.ADMIN_EMAIL || 'admin@example.com'}`
  if (!pub || !priv) return false
  webpush.setVapidDetails(subject, pub, priv)
  vapidListo = true
  return true
}

async function enviar(payload: AdminPushPayload): Promise<AdminPushResult> {
  if (!configurarVapid()) {
    logger.warn('[push-admin] VAPID sin configurar — no se envía el aviso.')
    return { enviadas: 0, fallidas: 0, motivo: 'VAPID sin configurar' }
  }

  const supabase = createServiceRoleClient()
  const { data: subs, error } = await supabase
    .from('push_suscripciones_admin')
    .select('id, endpoint, p256dh, auth')

  if (error) {
    logger.error('[push-admin] No se pudieron leer las suscripciones:', error.message)
    return { enviadas: 0, fallidas: 0, motivo: error.message }
  }
  if (!subs || subs.length === 0) {
    return { enviadas: 0, fallidas: 0, motivo: 'Sin dispositivos suscritos' }
  }

  const cuerpo = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? '/admin',
    tag: payload.tag ?? 'barberia-admin',
    icon: '/icons/admin-192.png',
    badge: '/icons/admin-192.png',
  })

  let enviadas = 0
  let fallidas = 0
  const caducadas: string[] = []

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          cuerpo,
          { TTL: 60 * 60, urgency: 'high' },
        )
        enviadas++
      } catch (e) {
        fallidas++
        const status = (e as { statusCode?: number }).statusCode
        // 404 / 410: el celular ya no está suscrito (desinstaló la app, revocó el permiso...)
        if (status === 404 || status === 410) caducadas.push(s.id as string)
        else logger.warn('[push-admin] Falló un envío:', status, (e as Error).message)
      }
    }),
  )

  if (caducadas.length > 0) {
    await supabase.from('push_suscripciones_admin').delete().in('id', caducadas)
  }

  return { enviadas, fallidas }
}

/** Envía un push al admin. Nunca lanza; tiene tope de tiempo. */
export async function enviarPushAdmin(payload: AdminPushPayload): Promise<AdminPushResult> {
  try {
    return await Promise.race([
      enviar(payload),
      new Promise<AdminPushResult>((resolve) =>
        setTimeout(() => resolve({ enviadas: 0, fallidas: 0, motivo: 'timeout' }), TIMEOUT_MS),
      ),
    ])
  } catch (e) {
    logger.error('[push-admin] Error inesperado:', e)
    return { enviadas: 0, fallidas: 0, motivo: 'error' }
  }
}

/** Aviso de "nueva reserva" con el nombre del cliente y el horario. */
export async function notificarAdminNuevaReserva(datos: {
  citaId: string
  clienteId: string
  fecha: string // YYYY-MM-DD
  horaInicio: string // HH:MM
}): Promise<void> {
  try {
    const supabase = createServiceRoleClient()
    const { data: cliente } = await supabase
      .from('clientes')
      .select('nombre')
      .eq('id', datos.clienteId)
      .maybeSingle()

    const nombre = (cliente?.nombre as string | undefined) ?? 'Un cliente'
    const dia = new Date(`${datos.fecha}T12:00:00`).toLocaleDateString('es-CO', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })

    await enviarPushAdmin({
      title: 'Nueva reserva',
      body: `${nombre} · ${dia} a las ${datos.horaInicio.slice(0, 5)}`,
      url: `/admin/citas/${datos.citaId}`,
      tag: `reserva-${datos.citaId}`,
    })
  } catch (e) {
    logger.error('[push-admin] No se pudo avisar la nueva reserva:', e)
  }
}
