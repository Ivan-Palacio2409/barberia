import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { countAlertasAdminNoLeidas } from '@/services/notificaciones-admin-ssr'
import { CampanaNotificaciones } from './CampanaNotificaciones'
import { CerrarSesionBoton } from './CerrarSesionBoton'
import { AdminMobileMenuButton } from './AdminMobileMenuButton'
import { hoyLegible } from '@/lib/date-utils'
import { AutoHideHeader } from '@/components/shared/AutoHideHeader'

// ============================================================
// AdminNavbar.tsx — Fase 24
// Barra superior con nombre del admin, campana de
// notificaciones pendientes y acceso rapido al perfil.
// Server Component — los datos se leen en el servidor.
// Fixed con auto-ocultado: desaparece al bajar y reaparece apenas se
// sube un poco (AutoHideHeader), igual que el sitio público. En escritorio
// arranca a la derecha del sidebar (lg:left-60 = ancho w-60 del sidebar).
// ============================================================

export async function AdminNavbar() {
  const supabase = await createClient()
  // getSession lee la sesión de la cookie (sin viajar a Supabase Auth). Aquí
  // solo se usa para mostrar el nombre; la seguridad real es RLS + middleware.
  const { data: { session } } = await supabase.auth.getSession()
  const userId = session?.user?.id

  // El nombre y el contador de alertas son independientes: se piden a la vez.
  const nombrePromise = (async () => {
    if (!userId) return null
    const { data: profile } = await supabase
      .from('profiles')
      .select('nombre')
      .eq('id', userId)
      .maybeSingle()
    return (profile?.nombre as string | undefined) ?? null
  })()
  const [nombre, pendientes] = await Promise.all([nombrePromise, countAlertasAdminNoLeidas()])
  const nombreAdmin = nombre ?? 'Administrador'

  const hoy = hoyLegible()

  return (
    <>
    {/* La barra es fixed (el scroll de la página sí la mueve; sticky fallaba por el
        overflow-x:hidden de html/body). Este bloque reserva el alto que ocupa. */}
    <div aria-hidden="true" className="h-14 shrink-0" />
    <AutoHideHeader className="fixed top-0 left-0 right-0 lg:left-60 z-40 h-14 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 border-b border-border flex items-center justify-between gap-2 px-3 sm:px-6">
      <div className="flex items-center gap-2 min-w-0">
        <AdminMobileMenuButton />
        <p className="text-sm text-muted-foreground capitalize truncate">{hoy}</p>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Campana de notificaciones pendientes — Fase 28: en vivo */}
        <CampanaNotificaciones pendientesInicial={pendientes} />

        <span className="hidden sm:inline text-sm text-foreground font-medium">{nombreAdmin}</span>

        {/* Avatar / perfil */}
        <Link
          href="/admin/configuracion"
          className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary hover:bg-primary/20 transition-colors shrink-0"
          title="Configuracion"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </Link>

        <CerrarSesionBoton />
      </div>
    </AutoHideHeader>
    </>
  )
}