// ============================================================
// src/lib/build-id.ts
// Identificador del despliegue. next.config.ts lo fija al construir
// (commit de Vercel) y queda "grabado" tanto en el JS que recibe el
// navegador como en el servidor. Si ambos difieren, el usuario tiene
// una versión vieja abierta -> useAutoUpdate la recarga.
// ============================================================

export const BUILD_ID: string = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev'
