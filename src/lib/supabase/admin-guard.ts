// src/lib/supabase/admin-guard.ts
// ============================================================
// lib/supabase/admin-guard.ts
//
// Verificación de admin para Route Handlers (API routes).
//
// Esta función SOLO verifica identidad/rol. No la uses para hacer
// la escritura en la base de datos — para eso, cada ruta crea su
// propio cliente con createServiceRoleClient() (service-role.ts),
// que ignora RLS.
//
// Cómo se identifica al usuario (en este orden):
//
//  1. Header `Authorization: Bearer <access_token>`. Lo manda el
//     navegador (ver llamarApiAdmin en services/horarios.ts) con el
//     token de SU sesión actual, que el cliente de Supabase del
//     navegador mantiene renovado. El token se valida contra el
//     servidor de Auth de Supabase (getUser(token)), no solo se lee.
//     Esto evita depender de que las cookies de la petición estén
//     sincronizadas justo cuando el token vence — la causa de los
//     401 "No autenticado" al guardar horarios.
//
//  2. Si no viene el header, se usan las cookies de la petición
//     (comportamiento anterior).
//
// El ROL siempre se lee de `profiles` con el cliente de servicio,
// así no depende de las políticas RLS de esa tabla.
// ============================================================

import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

type AdminGuardOk = { ok: true; userId: string }
type AdminGuardFail = { ok: false; response: NextResponse }

function noAutenticado(motivo: string): AdminGuardFail {
  return {
    ok: false,
    // `motivo` solo sirve para diagnosticar (se ve en la pestaña Network y
    // en la consola); no expone datos sensibles.
    response: NextResponse.json({ error: 'No autenticado', motivo }, { status: 401 }),
  }
}

/** Valida un access token contra Supabase Auth y devuelve el id del usuario. */
async function usuarioDesdeToken(
  token: string
): Promise<{ id: string | null; motivo: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return { id: null, motivo: 'faltan variables NEXT_PUBLIC_SUPABASE_* en el servidor' }

  const supabase = createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) {
    return { id: null, motivo: `token rechazado por Supabase: ${error?.message ?? 'sin usuario'}` }
  }
  return { id: data.user.id, motivo: '' }
}

/** Lee el rol del usuario; con service role (ignora RLS) y, si falta, con la sesión. */
async function rolDeUsuario(userId: string): Promise<string | null> {
  try {
    const service = createServiceRoleClient()
    const { data } = await service
      .from('profiles')
      .select('rol')
      .eq('id', userId)
      .maybeSingle()
    return (data?.rol as string | undefined) ?? null
  } catch {
    // Sin SUPABASE_SERVICE_ROLE_KEY: se intenta con la sesión por cookies.
    const supabase = await createClient()
    const { data } = await supabase
      .from('profiles')
      .select('rol')
      .eq('id', userId)
      .maybeSingle()
    return (data?.rol as string | undefined) ?? null
  }
}

export async function requireAdmin(): Promise<AdminGuardOk | AdminGuardFail> {
  let userId: string | null = null
  let motivo = 'el navegador no envió token y no hay sesión en las cookies'

  // 1. Token enviado por el navegador
  const cabeceras = await headers()
  const authHeader = cabeceras.get('authorization') ?? ''
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : ''

  if (token) {
    const r = await usuarioDesdeToken(token)
    userId = r.id
    if (!userId) motivo = r.motivo
  }

  // 2. Cookies de la petición (fallback)
  if (!userId) {
    const supabase = await createClient()
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()
    userId = user?.id ?? null
    if (!userId && !token) motivo = `cookies sin sesión válida: ${error?.message ?? 'sin usuario'}`
  }

  if (!userId) return noAutenticado(motivo)

  const rol = await rolDeUsuario(userId)

  if (rol !== 'administrador') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Acceso denegado' }, { status: 403 }),
    }
  }

  return { ok: true, userId }
}