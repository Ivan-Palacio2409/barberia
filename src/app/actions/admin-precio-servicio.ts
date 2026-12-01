// src/app/actions/admin-precio-servicio.ts
'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'

// ============================================================
// Configuración → precio del servicio.
// El admin escribe el precio que quiera; se guarda en servicios.precio.
// Las citas nuevas usan el precio nuevo; las ya creadas conservan el
// que tenían (citas.precio_total), así el historial no cambia.
// ============================================================

const PRECIO_MAXIMO = 10_000_000

export async function actionActualizarPrecioServicio(
  servicioId: string,
  precio: number
): Promise<{ ok: boolean; error?: string }> {
  const guard = await requireAdmin()
  if (!guard.ok) return { ok: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }

  if (!servicioId) return { ok: false, error: 'Servicio inválido.' }
  if (!Number.isFinite(precio) || precio < 0 || precio > PRECIO_MAXIMO) {
    return { ok: false, error: 'El precio no es válido.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('servicios')
    .update({ precio: Math.round(precio) })
    .eq('id', servicioId)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    logger.error('[actionActualizarPrecioServicio]', error?.message ?? 'sin filas actualizadas')
    return { ok: false, error: 'No se pudo guardar el precio. Intenta de nuevo.' }
  }

  // La portada guarda los servicios en caché 60 s: se invalida para que el
  // precio nuevo se vea de inmediato en el sitio público.
  revalidateTag('home')
  revalidatePath('/')
  revalidatePath('/servicios')
  revalidatePath('/reservar')
  revalidatePath('/admin/servicios')
  return { ok: true }
}
