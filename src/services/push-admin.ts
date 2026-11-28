import { createClient } from '@/lib/supabase/client'

// ============================================================
// src/services/push-admin.ts
// Guarda / elimina las suscripciones Web Push del ADMIN
// (tabla push_suscripciones_admin, migración 044). Corre en el
// navegador; la política RLS solo deja tocar las filas propias
// de un usuario con rol 'administrador'.
// ============================================================

export async function guardarSuscripcionAdmin(
  suscripcion: PushSubscription,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sin sesión.' }

  const json = suscripcion.toJSON()
  const keys = (json.keys ?? {}) as Record<string, string>
  if (!json.endpoint || !keys.p256dh || !keys.auth) {
    return { ok: false, error: 'Suscripción incompleta.' }
  }

  const { error } = await supabase.from('push_suscripciones_admin').upsert(
    {
      user_id: user.id,
      endpoint: json.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 250) : null,
    },
    { onConflict: 'user_id,endpoint' },
  )

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function eliminarSuscripcionAdmin(
  endpoint: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sin sesión.' }

  const { error } = await supabase
    .from('push_suscripciones_admin')
    .delete()
    .eq('user_id', user.id)
    .eq('endpoint', endpoint)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}
