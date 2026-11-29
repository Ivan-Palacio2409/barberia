'use client'

// ============================================================
// src/components/shared/PWAUpdateToast.tsx
// Antes mostraba un aviso "Nueva versión disponible - Actualizar".
// Ahora la actualización es AUTOMÁTICA: este componente (montado en el
// layout raíz) solo activa useAutoUpdate y no pinta nada. Se conserva
// el nombre para no tocar el layout ni los imports existentes.
// ============================================================

import { useAutoUpdate } from '@/hooks/useAutoUpdate'
import { useServiceWorkerSync } from '@/hooks/useServiceWorkerSync'

export function PWAUpdateToast() {
  useAutoUpdate()
  useServiceWorkerSync()
  return null
}
