import { unstable_cache } from 'next/cache'
import { createClient as createPublicClient } from '@supabase/supabase-js'
import type { CategoriaServicio, CatalogoEstilo, Resena, Servicio } from '@/types'
import { logger } from '@/lib/logger'

// ============================================================
// SERVICIO: home — datos para la página de inicio
//
// RENDIMIENTO: antes cada visita a "/" hacía varias consultas a
// Supabase en serie/paralelo (con cookies), y por eso entrar al
// inicio desde cualquier pantalla se sentía lento. Estos datos son
// públicos (los ve cualquier invitado) y cambian poco, así que ahora:
//   - se leen con un cliente anónimo SIN cookies (único modo de poder
//     cachearlos en el servidor), y
//   - se guardan 60 s con unstable_cache. Un cambio hecho en el panel
//     (servicios, reseñas, destacados) aparece en el inicio en menos
//     de un minuto.
// La página sigue renderizándose por petición (el CSP con nonce del
// middleware lo exige), pero ya no espera a la base de datos.
// ============================================================

const REVALIDAR_SEGUNDOS = 60

function supabasePublico() {
  return createPublicClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
}

/** Servicios activos agrupados por categoría */
export const getServiciosPorCategoriaHome = unstable_cache(
  async (): Promise<(CategoriaServicio & { servicios: Servicio[] })[]> => {
    const supabase = supabasePublico()

    const [catRes, srvRes] = await Promise.all([
      supabase.from('categorias_servicio').select('id, nombre').order('nombre', { ascending: true }),
      supabase.from('servicios').select('*').eq('activo', true).order('nombre', { ascending: true }),
    ])

    if (catRes.error || !catRes.data) return []
    if (srvRes.error || !srvRes.data) return []

    const servicios = srvRes.data as Servicio[]
    return catRes.data
      .map((cat) => ({
        ...cat,
        servicios: servicios.filter((s) => s.categoria_id === cat.id),
      }))
      .filter((cat) => cat.servicios.length > 0) as (CategoriaServicio & { servicios: Servicio[] })[]
  },
  ['home-servicios'],
  { revalidate: REVALIDAR_SEGUNDOS, tags: ['home'] },
)

/** Diseños del catálogo marcados como destacados */
export const getEstilosDestacadosHome = unstable_cache(
  async (limite: number = 8): Promise<CatalogoEstilo[]> => {
    const supabase = supabasePublico()

    const { data, error } = await supabase
      .from('catalogo_estilos')
      .select('*, categoria:categorias_servicio(*)')
      .eq('destacado', true)
      .limit(limite)

    if (error) {
      logger.error('Error al obtener diseños destacados:', error.message)
      return []
    }

    return data as unknown as CatalogoEstilo[]
  },
  ['home-estilos'],
  { revalidate: REVALIDAR_SEGUNDOS, tags: ['home'] },
)

/** Últimas N reseñas con datos del cliente */
export const getResenasDestacadasHome = unstable_cache(
  async (limite: number = 5): Promise<Resena[]> => {
    const supabase = supabasePublico()

    const { data, error } = await supabase
      .from('resenas')
      .select('*, cliente:clientes(nombre)')
      .order('created_at', { ascending: false })
      .limit(limite)

    if (error) {
      logger.error('Error al obtener reseñas:', error.message)
      return []
    }

    return data as unknown as Resena[]
  },
  ['home-resenas'],
  { revalidate: REVALIDAR_SEGUNDOS, tags: ['home'] },
)

/** Promedio de calificación de todas las reseñas */
export const getPromedioHome = unstable_cache(
  async (): Promise<number> => {
    const supabase = supabasePublico()

    const { data, error } = await supabase.from('resenas').select('puntuacion')

    if (error || !data || data.length === 0) return 0

    const suma = data.reduce((acc, r) => acc + (r.puntuacion as number), 0)
    return Math.round((suma / data.length) * 10) / 10
  },
  ['home-promedio'],
  { revalidate: REVALIDAR_SEGUNDOS, tags: ['home'] },
)
