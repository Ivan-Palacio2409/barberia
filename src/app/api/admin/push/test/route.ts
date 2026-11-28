// ============================================================
// POST /api/admin/push/test
// Manda una notificación de prueba a los celulares del admin.
// Sirve para comprobar que la PWA + VAPID quedaron bien.
// Está bajo /api/admin para que el middleware refresque la sesión.
// ============================================================

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { enviarPushAdmin } from '@/lib/push/admin-push'

export const dynamic = 'force-dynamic'

export async function POST() {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const r = await enviarPushAdmin({
    title: 'Prueba de avisos',
    body: 'Si ves esto, las notificaciones del panel funcionan.',
    url: '/admin',
    tag: 'prueba-admin',
  })

  return NextResponse.json({ ok: r.enviadas > 0, ...r })
}
