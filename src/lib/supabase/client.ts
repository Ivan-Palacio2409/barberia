// src/lib/supabase/client.ts
import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { COOKIE_AUTH, contextoDeRuta, type ContextoAuth } from '@/lib/supabase/contexto'

// ============================================================
// Cliente Supabase — entorno de navegador (Client Components)
//
// Sesiones separadas: el panel admin (/admin/*) y el sitio de
// clientes usan cookies de sesión distintas (ver contexto.ts).
// El contexto se decide por la ruta actual del navegador, así que
// los ~60 lugares que llaman createClient() no cambian.
//
// createBrowserClient() solo cachea UN cliente global; como ahora
// hay dos sesiones se desactiva ese singleton (isSingleton: false)
// y se guarda un cliente por contexto acá mismo.
// ============================================================

const clientes: Partial<Record<ContextoAuth, SupabaseClient>> = {}

export function createClient(contexto?: ContextoAuth): SupabaseClient {
  const ctx: ContextoAuth =
    contexto ??
    (typeof window !== 'undefined' ? contextoDeRuta(window.location.pathname) : 'cliente')

  const existente = clientes[ctx]
  if (existente) return existente

  const nuevo = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      isSingleton: false,
      cookieOptions: { name: COOKIE_AUTH[ctx] },
    }
  )

  // En el servidor (SSR de Client Components) no se cachea: cada render
  // debe tener su propio cliente, sin compartir estado entre peticiones.
  if (typeof window !== 'undefined') clientes[ctx] = nuevo
  return nuevo
}
