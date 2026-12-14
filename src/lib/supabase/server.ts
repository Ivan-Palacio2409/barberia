// src/lib/supabase/server.ts
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { COOKIE_AUTH, esRutaAdmin, type ContextoAuth } from '@/lib/supabase/contexto'

// ============================================================
// Cliente Supabase — entorno de servidor (Server Components,
// Server Actions, Route Handlers).
//
// Sesiones separadas (ver contexto.ts): se lee la cookie del panel
// admin o la del sitio de clientes según la ruta de la petición
// (header x-pathname, que pone middleware.ts). Un Server Action se
// ejecuta con la URL de la página que lo llamó, así que desde el
// panel admin usa la sesión admin y desde el sitio la de cliente.
// Para rutas /api/* que no son /api/admin (ej. /api/push/*) se mira
// el Referer: si la llamada salió de una página del admin, es admin.
// Las rutas especiales (ej. /auth/callback) pasan el contexto a mano.
// ============================================================

async function resolverContexto(): Promise<ContextoAuth> {
  try {
    const h = await headers()
    const path = h.get('x-pathname') ?? ''
    if (esRutaAdmin(path)) return 'admin'
    if (path.startsWith('/api/')) {
      const referer = h.get('referer')
      if (referer) {
        try {
          if (esRutaAdmin(new URL(referer).pathname)) return 'admin'
        } catch {
          /* Referer inválido: se trata como cliente */
        }
      }
    }
  } catch {
    /* fuera de una petición: contexto cliente */
  }
  return 'cliente'
}

export async function createClient(contexto?: ContextoAuth) {
  const cookieStore = await cookies()
  const ctx = contexto ?? (await resolverContexto())

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: COOKIE_AUTH[ctx] },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // `setAll` puede fallar si se llama desde un Server Component.
            // Es seguro ignorarlo siempre que exista middleware.ts
            // refrescando la sesión en cada petición.
          }
        },
      },
    }
  )
}
