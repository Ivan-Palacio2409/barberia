// src/services/citas-ssr.ts
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { BUCKETS } from '@/lib/supabase/storage'
import { logger } from '@/lib/logger'
import type { Cita } from '@/types'
import { clienteLecturaAdmin } from '@/lib/supabase/admin-lectura'

// ============================================================
// Variantes SERVER-SIDE de getCitaById y getHistorialCliente,
// para usar desde Server Components (ej. /admin/citas/[id]).
//
// CORRECCION: src/app/admin/citas/[id]/page.tsx (Server Component)
// llamaba a getCitaById() de services/citas.ts, que usa el cliente
// de NAVEGADOR. Ese cliente no tiene las cookies de la peticion
// cuando corre en el servidor, asi que auth.uid() quedaba vacio,
// RLS bloqueaba la fila y la funcion devolvia null -> notFound()
// -> "Pagina no encontrada" al tocar cualquier cita.
// Mismo problema ya corregido en clientes-ssr.ts.
//
// Las lecturas de datos usan la sesion del admin (RLS sigue
// decidiendo que puede ver). Las URLs firmadas de las fotos se
// generan en el servidor: asi las imagenes cargan solas, sin
// depender de politicas de storage en el navegador.
// ============================================================

const SELECT_CITA_COMPLETA = `
  *,
  cliente:clientes(*),
  cita_servicios(servicio:servicios(*)),
  estilos_referencia(*)
`

export interface CitaDetalleAdmin {
  cita: Cita
  /** id de estilos_referencia -> URL lista para mostrar */
  imagenes: Record<string, string>
}

export async function getCitaDetalleAdmin(id: string): Promise<CitaDetalleAdmin | null> {
  const supabase = await clienteLecturaAdmin()

  const { data, error } = await supabase
    .from('citas')
    .select(SELECT_CITA_COMPLETA)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    logger.error('Error al obtener la cita (SSR):', error.message)
    return null
  }
  if (!data) return null

  const cita = data as unknown as Cita
  const imagenes = await firmarImagenes(cita, supabase)
  return { cita, imagenes }
}

async function firmarImagenes(
  cita: Cita,
  sesion: Awaited<ReturnType<typeof createClient>>
): Promise<Record<string, string>> {
  const estilos = cita.estilos_referencia ?? []
  const mapa: Record<string, string> = {}
  if (estilos.length === 0) return mapa

  // Con service role firma sin depender de politicas de storage.
  // Es seguro: solo se firman rutas de una cita que la sesion del
  // admin ya pudo leer arriba (RLS).
  let storage = sesion.storage
  try {
    storage = createServiceRoleClient().storage as unknown as typeof sesion.storage
  } catch {
    /* sin SUPABASE_SERVICE_ROLE_KEY: se usa la sesion del admin */
  }

  await Promise.all(
    estilos.map(async (e) => {
      if (e.url_imagen.startsWith('http')) {
        mapa[e.id] = e.url_imagen
        return
      }
      const { data, error } = await storage
        .from(BUCKETS.ESTILOS_REFERENCIA)
        .createSignedUrl(e.url_imagen, 3600)
      if (error) {
        logger.error('No se pudo firmar la imagen de referencia:', error.message)
        return
      }
      if (data?.signedUrl) mapa[e.id] = data.signedUrl
    })
  )

  return mapa
}

export async function getHistorialClienteSSR(clienteId: string): Promise<Cita[]> {
  const supabase = await clienteLecturaAdmin()

  const { data, error } = await supabase
    .from('citas')
    .select(
      `
      *,
      cita_servicios(servicio:servicios(*)),
      estilos_referencia(*)
    `
    )
    .eq('cliente_id', clienteId)
    .order('fecha', { ascending: false })

  if (error) {
    logger.error('Error al obtener historial del cliente (SSR):', error.message)
    return []
  }

  return data as unknown as Cita[]
}
