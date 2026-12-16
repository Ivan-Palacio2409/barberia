// src/lib/push/cliente-push.ts
// ============================================================
// Envío de notificaciones Web Push al CELULAR DEL CLIENTE.
// SOLO servidor (web-push + service role key).
//
// Antes /api/push/send solo SIMULABA el envío (el código real estaba
// comentado), así que ningún cliente recibió nunca un aviso en el
// teléfono. Esta función hace el envío de verdad a las suscripciones
// guardadas en push_suscripciones (las que crea el cliente al activar
// los avisos en su perfil).
//
// Nunca lanza: un push que falla no debe romper un reagendamiento.
// ============================================================

import webpush from 'web-push'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { configurarVapid } from '@/lib/push/admin-push'
import { logger } from '@/lib/logger'

export interface ClientePushPayload {
  title: string
  body: string
  /** Ruta a abrir al tocar el aviso. Por defecto /cliente/mis-citas. */
  url?: string
  tag?: string
}

export interface ClientePushResult {
  enviadas: number
  fallidas: number
  motivo?: string
}

const TIMEOUT_MS = 5000

async function enviar(clienteId: string, payload: ClientePushPayload): Promise<ClientePushResult> {
  if (!configurarVapid()) {
    logger.warn('[push-cliente] VAPID sin configurar — no se envía el aviso.')
    return { enviadas: 0, fallidas: 0, motivo: 'VAPID sin configurar' }
  }

  const supabase = createServiceRoleClient()
  const { data: subs, error } = await supabase
    .from('push_suscripciones')
    .select('id, endpoint, p256dh, auth')
    .eq('cliente_id', clienteId)

  if (error) {
    logger.error('[push-cliente] No se pudieron leer las suscripciones:', error.message)
    return { enviadas: 0, fallidas: 0, motivo: error.message }
  }
  if (!subs || subs.length === 0) {
    return { enviadas: 0, fallidas: 0, motivo: 'El cliente no tiene avisos activados en su celular' }
  }

  const cuerpo = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? '/cliente/mis-citas',
    tag: payload.tag ?? 'barberia-cliente',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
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
          { TTL: 60 * 60 * 24, urgency: 'high' },
        )
        enviadas++
      } catch (e) {
        fallidas++
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) caducadas.push(s.id as string)
        else logger.warn('[push-cliente] Falló un envío:', status, (e as Error).message)
      }
    }),
  )

  if (caducadas.length > 0) {
    await supabase.from('push_suscripciones').delete().in('id', caducadas)
  }

  return { enviadas, fallidas }
}

/** Envía un push a todos los celulares suscritos de un cliente. Nunca lanza. */
export async function enviarPushCliente(
  clienteId: string,
  payload: ClientePushPayload,
): Promise<ClientePushResult> {
  try {
    return await Promise.race([
      enviar(clienteId, payload),
      new Promise<ClientePushResult>((resolve) =>
        setTimeout(() => resolve({ enviadas: 0, fallidas: 0, motivo: 'timeout' }), TIMEOUT_MS),
      ),
    ])
  } catch (e) {
    logger.error('[push-cliente] Error inesperado:', e)
    const detalle = e instanceof Error ? e.message : String(e)
    return { enviadas: 0, fallidas: 0, motivo: `error: ${detalle}`.slice(0, 200) }
  }
}
