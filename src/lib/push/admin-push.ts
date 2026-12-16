// src/lib/push/admin-push.ts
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

import * as webpushModule from 'web-push'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { logger } from '@/lib/logger'

// FIX (error "Cannot read properties of undefined (reading 'setVapidDetails')"):
// web-push es un paquete CommonJS. En el servidor de Vercel el import por defecto
// (`import webpush from 'web-push'`) llegaba como undefined, y por eso ningún aviso
// salía. Se toma `default` si existe y, si no, el propio módulo.
type WebPush = typeof import('web-push')
export const webpush: WebPush =
  (webpushModule as unknown as { default?: WebPush }).default ?? (webpushModule as unknown as WebPush)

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
  /** Un texto por cada envío fallido (código HTTP del servicio push + mensaje). Sirve para diagnosticar. */
  detalle?: string[]
}

const TIMEOUT_MS = 5000

/**
 * El "subject" de VAPID debe ser mailto:correo o una URL https. Apple (iPhone)
 * rechaza el aviso con 403 si viene mal escrito (sin "mailto:", con espacios,
 * o un dominio de ejemplo), y Android lo deja pasar: por eso en el iPhone no
 * llegaba nada aunque la campanita sí mostrara el aviso. Aquí se normaliza.
 */
function subjectVapid(): string {
  const crudo = (process.env.VAPID_SUBJECT ?? '').trim()
  const correo = (process.env.ADMIN_EMAIL ?? '').trim()
  const sitio = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim()

  const candidatos = [crudo, correo, sitio]
  for (const c of candidatos) {
    if (!c) continue
    if (/^https:\/\/[^\s]+$/i.test(c) && !/localhost|127\.0\.0\.1/i.test(c)) return c
    const sinEsquema = c.replace(/^mailto:/i, '').trim()
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sinEsquema) && !/@example\.(com|org|net)$/i.test(sinEsquema)) {
      return `mailto:${sinEsquema}`
    }
  }
  return 'https://barberiacamilo.vercel.app'
}

let vapidListo = false
export function configurarVapid(): boolean {
  if (vapidListo) return true
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv) return false
  webpush.setVapidDetails(subjectVapid(), pub.trim(), priv.trim())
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
  const detalle: string[] = []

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
        if (status === 404 || status === 410) {
          caducadas.push(s.id as string)
          detalle.push(`${status}: el dispositivo ya no está suscrito (se eliminó)`)
        } else {
          const msg = (e as { body?: string; message?: string }).body || (e as Error).message
          logger.warn('[push-admin] Falló un envío:', status, msg)
          detalle.push(`${status ?? 'sin código'}: ${String(msg).slice(0, 160)}`)
        }
      }
    }),
  )

  if (caducadas.length > 0) {
    await supabase.from('push_suscripciones_admin').delete().in('id', caducadas)
  }

  return { enviadas, fallidas, ...(detalle.length > 0 ? { detalle } : {}) }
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
    // Se devuelve el motivo real (antes solo "error"): si falta
    // SUPABASE_SERVICE_ROLE_KEY o la clave VAPID es inválida, el botón
    // "Enviar prueba" del panel lo muestra y se sabe qué arreglar.
    const detalle = e instanceof Error ? e.message : String(e)
    return { enviadas: 0, fallidas: 0, motivo: `error: ${detalle}`.slice(0, 200) }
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

/** Aviso de "nueva solicitud en lista de espera" con el nombre del cliente y lo que pidió. */
export async function notificarAdminListaEspera(datos: {
  listaEsperaId: string
  clienteId: string
  fecha: string // YYYY-MM-DD
  hora?: string | null // HH:MM(:SS)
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
    const hora = datos.hora ? ` a las ${datos.hora.slice(0, 5)}` : ''

    await enviarPushAdmin({
      title: 'Lista de espera',
      body: `${nombre} pidió turno · ${dia}${hora}`,
      url: '/admin/lista-espera',
      tag: `espera-${datos.listaEsperaId}`,
    })
  } catch (e) {
    logger.error('[push-admin] No se pudo avisar la solicitud de lista de espera:', e)
  }
}

/** Aviso genérico (cancelación, reagendamiento, reseña...). Nunca lanza. */
export async function notificarAdminEvento(datos: {
  titulo: string
  cuerpo: string
  url: string
  tag: string
}): Promise<AdminPushResult> {
  return enviarPushAdmin({ title: datos.titulo, body: datos.cuerpo, url: datos.url, tag: datos.tag })
}
