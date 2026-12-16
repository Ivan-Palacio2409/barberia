// src/app/api/push/send/route.ts
// ============================================================
// POST /api/push/send
// Envía un push REAL al celular de un cliente (solo administradores).
//
// Antes este endpoint solo SIMULABA el envío: el código con web-push estaba
// comentado y respondía "enviadas" sin mandar nada. Ahora usa
// enviarPushCliente() (lib/push/cliente-push.ts), que sí envía.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { enviarPushCliente } from '@/lib/push/cliente-push'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()

    // Solo admin puede usar este endpoint
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 })

    const { data: profile } = await supabase
      .from('profiles')
      .select('rol')
      .eq('id', user.id)
      .single()

    if (profile?.rol !== 'administrador') {
      return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 })
    }

    const { cliente_id, title, body, url } = await req.json()

    if (!cliente_id || !title || !body) {
      return NextResponse.json({ error: 'Faltan campos requeridos.' }, { status: 400 })
    }

    const r = await enviarPushCliente(String(cliente_id), {
      title: String(title).slice(0, 80),
      body: String(body).slice(0, 240),
      url: typeof url === 'string' && url.startsWith('/') ? url : '/cliente/mis-citas',
    })

    return NextResponse.json({ ok: r.enviadas > 0, ...r })
  } catch {
    return NextResponse.json({ error: 'Error interno.' }, { status: 500 })
  }
}
