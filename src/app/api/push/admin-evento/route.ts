// ============================================================
// POST /api/push/admin-evento
// Manda el aviso al CELULAR del admin cuando un cliente cancela o reagenda
// una cita, o deja una reseña. Antes esos avisos solo llegaban a la campanita
// del panel (se guardaban en la tabla notificaciones) pero nunca disparaban
// el push, por eso no sonaban en el teléfono.
//
// Seguridad: el cliente solo dice QUÉ pasó (y el id de la cita). El texto del
// aviso se arma aquí con datos de la base, y antes se comprueba que la cita
// sea de quien llama y que de verdad esté cancelada/reagendada.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { notificarAdminEvento } from '@/lib/push/admin-push'
import { checkRateLimit } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

type Evento = 'cita_cancelada' | 'cita_reagendada' | 'nueva_resena'
const EVENTOS: Evento[] = ['cita_cancelada', 'cita_reagendada', 'nueva_resena']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function diaLegible(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 })

    if (!checkRateLimit(`push-evento:${user.id}`).allowed) {
      return NextResponse.json({ ok: false, error: 'Demasiadas solicitudes.' }, { status: 429 })
    }

    const body = (await req.json().catch(() => ({}))) as { evento?: string; citaId?: string }
    const evento = body.evento as Evento
    if (!EVENTOS.includes(evento)) {
      return NextResponse.json({ ok: false, error: 'Evento inválido.' }, { status: 400 })
    }

    const db = createServiceRoleClient()

    const { data: cliente } = await db
      .from('clientes')
      .select('id, nombre')
      .eq('auth_user_id', user.id)
      .maybeSingle()
    if (!cliente) return NextResponse.json({ ok: false, error: 'Cliente no encontrado.' }, { status: 403 })

    const nombre = (cliente.nombre as string | null) ?? 'Un cliente'

    if (evento === 'nueva_resena') {
      const desde = new Date(Date.now() - 10 * 60 * 1000).toISOString()
      const { data: resena } = await db
        .from('resenas')
        .select('id, puntuacion')
        .eq('cliente_id', cliente.id)
        .gte('created_at', desde)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!resena) return NextResponse.json({ ok: false, error: 'Sin reseña reciente.' }, { status: 409 })

      const r = await notificarAdminEvento({
        titulo: 'Nueva reseña',
        cuerpo: `${nombre} dejó una reseña de ${resena.puntuacion} ★`,
        url: '/admin/resenas',
        tag: `resena-${resena.id}`,
      })
      return NextResponse.json({ ok: r.enviadas > 0, ...r })
    }

    // Eventos de cita: la cita tiene que ser de quien llama.
    const citaId = body.citaId ?? ''
    if (!UUID.test(citaId)) return NextResponse.json({ ok: false, error: 'Cita inválida.' }, { status: 400 })

    const { data: cita } = await db
      .from('citas')
      .select('id, cliente_id, fecha, hora_inicio, estado, updated_at')
      .eq('id', citaId)
      .maybeSingle()
    if (!cita || cita.cliente_id !== cliente.id) {
      return NextResponse.json({ ok: false, error: 'Cita no encontrada.' }, { status: 404 })
    }

    const hora = String(cita.hora_inicio).slice(0, 5)
    const dia = diaLegible(cita.fecha as string)

    if (evento === 'cita_cancelada') {
      if (cita.estado !== 'cancelada') {
        return NextResponse.json({ ok: false, error: 'La cita no está cancelada.' }, { status: 409 })
      }
      const r = await notificarAdminEvento({
        titulo: 'Cita cancelada',
        cuerpo: `${nombre} canceló su cita · ${dia} a las ${hora}`,
        url: `/admin/citas/${cita.id}`,
        tag: `cancelada-${cita.id}`,
      })
      return NextResponse.json({ ok: r.enviadas > 0, ...r })
    }

    // cita_reagendada
    if (cita.estado === 'cancelada' || cita.estado === 'completada' || cita.estado === 'no_asistio') {
      return NextResponse.json({ ok: false, error: 'La cita no está activa.' }, { status: 409 })
    }
    const r = await notificarAdminEvento({
      titulo: 'Cita reagendada',
      cuerpo: `${nombre} movió su cita · ahora ${dia} a las ${hora}`,
      url: `/admin/citas/${cita.id}`,
      tag: `reagendada-${cita.id}-${dia}-${hora}`,
    })
    return NextResponse.json({ ok: r.enviadas > 0, ...r })
  } catch (e) {
    logger.error('[api/push/admin-evento] error inesperado:', e)
    return NextResponse.json({ ok: false, error: 'Error inesperado.' }, { status: 500 })
  }
}
