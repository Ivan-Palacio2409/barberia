// src/app/api/admin/push/renovar/route.ts
// ============================================================
// POST /api/admin/push/renovar
// Lo llama el service worker cuando el navegador renueva la suscripción
// push del celular (evento "pushsubscriptionchange"): guarda la nueva y
// borra la anterior, sin que nadie tenga que abrir el panel.
// Está bajo /api/admin para que el middleware refresque la sesión.
// ============================================================

import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

export const dynamic = 'force-dynamic'

interface Cuerpo {
  suscripcion?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  endpointAnterior?: string | null
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  let cuerpo: Cuerpo
  try {
    cuerpo = (await req.json()) as Cuerpo
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  }

  const endpoint = cuerpo.suscripcion?.endpoint
  const p256dh = cuerpo.suscripcion?.keys?.p256dh
  const auth = cuerpo.suscripcion?.keys?.auth
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: 'Suscripción incompleta' }, { status: 400 })
  }

  const supabase = createServiceRoleClient()

  const { error } = await supabase.from('push_suscripciones_admin').upsert(
    {
      user_id: guard.userId,
      endpoint,
      p256dh,
      auth,
      user_agent: (req.headers.get('user-agent') ?? '').slice(0, 250) || null,
    },
    { onConflict: 'user_id,endpoint' },
  )
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // La dirección anterior ya no sirve: se elimina para no acumular dispositivos muertos.
  if (cuerpo.endpointAnterior && cuerpo.endpointAnterior !== endpoint) {
    await supabase
      .from('push_suscripciones_admin')
      .delete()
      .eq('user_id', guard.userId)
      .eq('endpoint', cuerpo.endpointAnterior)
  }

  return NextResponse.json({ ok: true })
}
