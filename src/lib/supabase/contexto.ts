// src/lib/supabase/contexto.ts
// ============================================================
// Contextos de sesión: el panel ADMIN y el panel de CLIENTE
// (sitio público + /cliente) tienen sesiones totalmente separadas.
//
// Antes los dos compartían la misma cookie de Supabase
// (sb-<proyecto>-auth-token): al abrir el panel admin en un
// navegador, el sitio de clientes arrancaba ya autenticado con esa
// misma cuenta (y viceversa), y cerrar sesión en uno cerraba o
// contaminaba al otro.
//
// Ahora cada contexto guarda su sesión en una cookie con nombre
// propio (storageKey distinto):
//   admin   → sb-admin-auth-token
//   cliente → sb-cliente-auth-token
// Así iniciar o cerrar sesión en un panel NO toca al otro.
// ============================================================

export type ContextoAuth = 'admin' | 'cliente'

export const COOKIE_AUTH: Record<ContextoAuth, string> = {
  admin: 'sb-admin-auth-token',
  cliente: 'sb-cliente-auth-token',
}

/** ¿La ruta pertenece al panel administrativo (páginas o API)? */
export function esRutaAdmin(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/api/admin' ||
    pathname.startsWith('/api/admin/')
  )
}

/** Contexto que corresponde a una ruta (todo lo que no es admin es cliente). */
export function contextoDeRuta(pathname: string | null | undefined): ContextoAuth {
  return esRutaAdmin(pathname) ? 'admin' : 'cliente'
}
