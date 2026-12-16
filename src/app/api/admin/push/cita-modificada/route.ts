// src/app/api/admin/push/cita-modificada/route.ts
// ============================================================
// POST /api/admin/push/cita-modificada
// Cuando el ADMIN reagenda o cancela la cita de un cliente, avisa al cliente:
//   · reagendada → registra el aviso en su campanita (notificaciones,
//                  destinatario 'cliente') y le manda push al celular.
//   · cancelada  → solo push (la fila de la campanita ya la crea
//                  cancelarCitaAdmin()).
// Está bajo /api/admin: solo entra un administrador y el middleware
// refresca la sesión.
// ============================================================

import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { enviarPushCliente } from '@/lib/push/cliente-push'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function diaLegible(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  try {
    const body = (await req.json().catch(() => ({}))) as { citaId?: string; evento?: string }
    const citaId = body.citaId ?? ''
    const evento = body.evento
    if (!UUID.test(citaId) || (evento !== 'reagendada' && evento !== 'cancelada')) {
      return NextResponse.json({ ok: false, error: 'Datos inválidos.' }, { status: 400 })
    }

    const db = createServiceRoleClient()
    const { data: cita } = await db
      .from('citas')
      .select('id, cliente_id, fecha, hora_inicio, estado')
      .eq('id', citaId)
      .maybeSingle()
    if (!cita) return NextResponse.json({ ok: false, error: 'Cita no encontrada.' }, { status: 404 })

    const dia = diaLegible(cita.fecha as string)
    const hora = String(cita.hora_inicio).slice(0, 5)

    if (evento === 'reagendada') {
      if (cita.estado === 'cancelada') {
        return NextResponse.json({ ok: false, error: 'La cita está cancelada.' }, { status: 409 })
      }
      const { error } = await db.from('notificaciones').insert({
        cita_id: cita.id,
        cliente_id: cita.cliente_id,
        tipo: 'reagendamiento_cita',
        canal: 'whatsapp',
        destinatario: 'cliente',
        enviado: false,
        fecha_programada: new Date().toISOString(),
      })
      if (error) logger.error('[cita-modificada] No se pudo registrar el aviso del cliente:', error.message)

      const r = await enviarPushCliente(cita.cliente_id as string, {
        title: 'Tu cita fue reagendada',
        body: `Tu cita ahora es el ${dia} a las ${hora}.`,
        url: '/cliente/mis-citas',
        tag: `reagendada-${cita.id}-${cita.fecha}-${hora}`,
      })
      return NextResponse.json({ ok: true, push: r })
    }

    if (cita.estado !== 'cancelada') {
      return NextResponse.json({ ok: false, error: 'La cita no está cancelada.' }, { status: 409 })
    }
    const r = await enviarPushCliente(cita.cliente_id as string, {
      title: 'Tu cita fue cancelada',
      body: `La barbería canceló tu cita del ${dia} a las ${hora}. Puedes reservar otro horario cuando quieras.`,
      url: '/cliente/mis-citas',
      tag: `cancelada-${cita.id}`,
    })
    return NextResponse.json({ ok: true, push: r })
  } catch (e) {
    logger.error('[api/admin/push/cita-modificada] error inesperado:', e)
    return NextResponse.json({ ok: false, error: 'Error inesperado.' }, { status: 500 })
  }
}
