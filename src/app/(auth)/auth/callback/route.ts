// src/app/(auth)/auth/callback/route.ts
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { logger } from '@/lib/logger'

// ============================================================
// /auth/callback — Fase 7
// Intercambia el code de OAuth por una sesión de Supabase.
// Después de Google OAuth, Supabase redirige aquí con ?code=...
// El trigger handle_new_user se encarga de crear profiles y
// conciliar clientes automáticamente [C1, C2].
//
// Login de ADMIN con Google (next empieza con /admin):
//   Aquí SOLO se permite iniciar sesión, nunca crear cuenta.
//   Supabase crea el usuario antes de que podamos intervenir, así
//   que si la cuenta de Google no es administrador:
//     - se cierra la sesión,
//     - si la cuenta se acaba de crear en este mismo intento
//       (menos de 2 min), se borra junto con el cliente que el
//       trigger generó (para no dejar cuentas fantasma),
//     - se vuelve a /admin/login con ?error=no_admin y ese
//       formulario muestra el aviso.
//   Una cuenta que ya existía (por ejemplo un cliente real) nunca
//   se borra: solo se le cierra la sesión.
// ============================================================

const VENTANA_CUENTA_NUEVA_MS = 2 * 60_000

function rutaSegura(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/'
  return next
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // next: ruta de destino post-login (opcional, viene de redirectTo)
  const next = rutaSegura(searchParams.get('next'))
  const esFlujoAdmin = next.startsWith('/admin')

  if (code) {
    // Sesiones separadas: el login de admin guarda su sesión en la cookie del
    // panel admin y el de clientes en la del sitio público (ver contexto.ts).
    const supabase = await createClient(esFlujoAdmin ? 'admin' : 'cliente')
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      if (esFlujoAdmin) {
        const user = data.user
        const { data: profile } = await supabase
          .from('profiles')
          .select('rol')
          .eq('id', user.id)
          .maybeSingle()

        if (profile?.rol !== 'administrador') {
          const esCuentaNueva =
            Date.now() - new Date(user.created_at).getTime() < VENTANA_CUENTA_NUEVA_MS

          // scope local: solo cierra ESTA sesión, no las demás sesiones de la cuenta
          // (si era un cliente real, su sesión en el sitio público sigue intacta).
          await supabase.auth.signOut({ scope: 'local' })

          if (esCuentaNueva) {
            try {
              const admin = createServiceRoleClient()
              // El trigger crea una fila en clientes; se quita antes del usuario.
              await admin.from('clientes').delete().eq('auth_user_id', user.id)
              await admin.auth.admin.deleteUser(user.id)
            } catch (e) {
              logger.error('[auth/callback] No se pudo limpiar la cuenta no-admin recién creada:', e)
            }
          }

          return NextResponse.redirect(`${origin}/admin/login?error=no_admin`)
        }

        // Admin verificado: el login marca la pestaña (sessionStorage) y entra al panel.
        return NextResponse.redirect(`${origin}/admin/login?ok=1`)
      }

      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  // Error en el intercambio → redirigir al login con mensaje
  if (esFlujoAdmin) return NextResponse.redirect(`${origin}/admin/login?error=oauth`)
  return NextResponse.redirect(`${origin}/login?error=oauth`)
}
