// ============================================================
// src/lib/pwa.ts
// Utilidades para saber si la página corre como app instalada.
// ============================================================

/**
 * Clave de sessionStorage que se pone al iniciar sesión en el panel admin
 * desde una pestaña normal del navegador. Vive solo mientras la pestaña
 * esté abierta: al entrar de nuevo por el link se vuelve a pedir el login.
 */
export const CLAVE_LOGIN_PESTANA = 'admin-login-pestana'

/**
 * true = la página se abrió desde el ícono de inicio (app instalada /
 * PWA), false = es una pestaña normal del navegador. Solo en el cliente.
 */
export function esAppInstalada(): boolean {
  if (typeof window === 'undefined') return false
  const modos = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
  const porCss = modos.some((m) => window.matchMedia(`(display-mode: ${m})`).matches)
  // iOS (Safari "Añadir a pantalla de inicio") usa navigator.standalone
  const porIOS = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return porCss || porIOS
}

/** true si en esta pestaña ya se inició sesión en el panel admin. */
export function hayLoginDePestana(): boolean {
  try {
    return sessionStorage.getItem(CLAVE_LOGIN_PESTANA) === '1'
  } catch {
    return false
  }
}

export function marcarLoginDePestana(): void {
  try {
    sessionStorage.setItem(CLAVE_LOGIN_PESTANA, '1')
  } catch {
    /* sin sessionStorage: se pedirá login en cada carga completa */
  }
}
