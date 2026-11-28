// src/lib/volver.ts
// ============================================================
// Helpers para el botón "volver": devolver a la persona EXACTAMENTE
// a la pantalla desde la que llegó (con su filtro, página, día del
// calendario, etc.), y no a una pantalla fija.
//
// La pantalla de origen viaja en el parámetro de URL `volver`
// (ej. /admin/clientes/123?volver=%2Fadmin%2Fcalendario%3Ffecha%3D2026-11-29).
// Como ese valor lo puede escribir cualquiera en la URL, SIEMPRE se
// valida antes de usarlo para evitar redirecciones a otros sitios
// (open redirect): solo se aceptan rutas internas que empiecen por
// el prefijo permitido.
// ============================================================

/**
 * Devuelve `valor` si es una ruta interna segura que empieza por
 * `prefijo`; de lo contrario devuelve `fallback`.
 */
export function rutaVolverSegura(
  valor: string | string[] | null | undefined,
  fallback: string,
  prefijo = '/admin'
): string {
  const v = Array.isArray(valor) ? valor[0] : valor
  if (!v || typeof v !== 'string') return fallback
  if (v.length > 400) return fallback
  if (!v.startsWith('/') || v.startsWith('//')) return fallback
  if (v.includes('\\') || /[\u0000-\u001f]/.test(v)) return fallback
  if (!(v === prefijo || v.startsWith(`${prefijo}/`) || v.startsWith(`${prefijo}?`))) return fallback
  return v
}

/** Agrega `?volver=<origen>` a una ruta. */
export function conVolver(ruta: string, origen: string): string {
  return `${ruta}${ruta.includes('?') ? '&' : '?'}volver=${encodeURIComponent(origen)}`
}

/** Rutas de autenticación: nunca son un buen destino para "volver". */
const RUTAS_AUTH = ['/login', '/registro', '/recuperar-contrasena', '/admin/login', '/auth']

/**
 * Destino del botón "volver" en las pantallas de inicio de sesión /
 * registro. Si venían de una página pública (parámetro `redirect`),
 * vuelve a ella; si no (o si es una zona protegida / de auth, que
 * volvería a pedir el login en bucle), vuelve al inicio.
 */
export function destinoVolverAuth(redirect: string | null | undefined): string {
  if (!redirect || !redirect.startsWith('/') || redirect.startsWith('//') || redirect.includes('\\')) return '/'
  if (redirect.startsWith('/cliente') || redirect.startsWith('/admin')) return '/'
  if (RUTAS_AUTH.some((r) => redirect === r || redirect.startsWith(`${r}/`) || redirect.startsWith(`${r}?`))) return '/'
  return redirect
}
