// src/app/api/admin/dias-bloqueados/lote/route.ts
// ============================================================
// Bloquear / reabrir VARIOS días de una sola vez — solo admin.
//
//   POST   { fechas: ["2026-12-24", ...], motivo?: string }
//          -> bloquea todas esas fechas (las que ya estaban bloqueadas
//             se ignoran, no dan error).
//   DELETE { ids: ["<uuid>", ...] }
//          -> reabre (desbloquea) todos esos días.
//
// Antes solo se podía bloquear/reabrir un día a la vez. Verificación por
// sesión (cookies/token) + escritura con service role (bypassa RLS). Ver
// src/lib/supabase/admin-guard.ts.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { hoyISO } from '@/lib/date-utils'

const FECHA_REGEX = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_LOTE = 366

export async function POST(req: NextRequest) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const body = (await req.json().catch(() => null)) as { fechas?: unknown; motivo?: unknown } | null

  if (!body || !Array.isArray(body.fechas) || body.fechas.length === 0) {
    return NextResponse.json({ error: 'Debes enviar al menos una fecha.' }, { status: 400 })
  }
  if (body.fechas.length > MAX_LOTE) {
    return NextResponse.json({ error: `Máximo ${MAX_LOTE} días por vez.` }, { status: 400 })
  }

  const hoy = hoyISO()
  const fechas = [...new Set(body.fechas)]
  for (const f of fechas) {
    if (typeof f !== 'string' || !FECHA_REGEX.test(f)) {
      return NextResponse.json({ error: 'Hay una fecha con formato inválido.' }, { status: 400 })
    }
    if (f < hoy) {
      return NextResponse.json({ error: 'No se pueden bloquear fechas pasadas.' }, { status: 400 })
    }
  }

  const motivo =
    typeof body.motivo === 'string' && body.motivo.trim() ? body.motivo.trim().slice(0, 255) : null

  const supabase = createServiceRoleClient()

  // Las fechas que ya estaban bloqueadas se ignoran (fecha es UNIQUE).
  const { data, error } = await supabase
    .from('dias_bloqueados')
    .upsert(
      fechas.map((fecha) => ({ fecha, motivo })),
      { onConflict: 'fecha', ignoreDuplicates: true },
    )
    .select()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Aviso útil: bloquear un día NO cancela las citas que ya estén agendadas
  // en él. Se cuenta cuántas hay para avisarle al admin.
  const { count } = await supabase
    .from('citas')
    .select('id', { count: 'exact', head: true })
    .in('fecha', fechas)
    .in('estado', ['pendiente', 'confirmada'])

  return NextResponse.json({
    data: {
      bloqueados: data ?? [],
      ya_bloqueados: fechas.length - (data?.length ?? 0),
      citas_afectadas: count ?? 0,
    },
  })
}

export async function DELETE(req: NextRequest) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null

  if (!body || !Array.isArray(body.ids) || body.ids.length === 0) {
    return NextResponse.json({ error: 'Debes enviar al menos un día.' }, { status: 400 })
  }
  if (body.ids.length > MAX_LOTE) {
    return NextResponse.json({ error: `Máximo ${MAX_LOTE} días por vez.` }, { status: 400 })
  }

  const ids = [...new Set(body.ids)]
  if (!ids.every((id) => typeof id === 'string' && UUID_REGEX.test(id))) {
    return NextResponse.json({ error: 'Hay un identificador inválido.' }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const { error } = await supabase.from('dias_bloqueados').delete().in('id', ids as string[])

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
