// src/services/horarios.ts
import { createClient } from '@/lib/supabase/client'
import type { DiaBloqueado, HorarioEspecial, HorarioTrabajo } from '@/types'
import { logger } from '@/lib/logger'

// ============================================================
// SERVICIO: horarios_trabajo, dias_bloqueados y horarios_especiales
//
// Las LECTURAS siguen yendo directo desde el navegador (son
// públicas, cualquiera puede verlas — nunca dieron problema).
//
// Las ESCRITURAS (crear/actualizar/eliminar) pasan por rutas de
// API en /api/admin/*, que corren en el servidor y validan la
// sesión leyendo las cookies de la petición HTTP directamente
// (igual que middleware.ts). Antes se escribía directo desde el
// navegador con el cliente de Supabase, y esas escrituras venían
// fallando de forma intermitente con 401 / "row-level security
// policy" — el problema nunca se aisló con certeza (se
// investigaron Service Worker, cookies sobre IP de LAN,
// expiración de token) pero siempre apuntaba a algo del lado de
// la sesión del navegador. Moviendo la escritura al servidor se
// evita depender de eso.
// ============================================================

// Último mensaje de error devuelto por /api/admin/* (para mostrarlo en
// pantalla en vez de un genérico "No se pudo guardar").
let ultimoErrorApiAdmin: string | null = null
export function obtenerUltimoErrorApiAdmin(): string | null {
  return ultimoErrorApiAdmin
}

/** Token de acceso de la sesión actual del navegador (el cliente lo renueva solo). */
async function obtenerTokenAcceso(forzarRenovar = false): Promise<string | null> {
  try {
    const supabase = createClient()
    if (forzarRenovar) {
      const { data } = await supabase.auth.refreshSession()
      return data.session?.access_token ?? null
    }
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}

async function enviarPeticionAdmin(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body: unknown,
  token: string | null
): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body) headers['Content-Type'] = 'application/json'
  // El servidor valida este token contra Supabase Auth (ver admin-guard.ts).
  if (token) headers['Authorization'] = `Bearer ${token}`

  return fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  })
}

async function llamarApiAdmin<T>(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<T | null> {
  ultimoErrorApiAdmin = null
  let res: Response
  try {
    res = await enviarPeticionAdmin(url, method, body, await obtenerTokenAcceso())

    // Si el servidor dice 401 (token vencido justo en ese momento), se
    // renueva la sesión una vez y se reintenta automáticamente, en vez de
    // mostrarle "No autenticado" a la administradora.
    if (res.status === 401) {
      const tokenNuevo = await obtenerTokenAcceso(true)
      if (tokenNuevo) {
        res = await enviarPeticionAdmin(url, method, body, tokenNuevo)
      }
    }
  } catch {
    ultimoErrorApiAdmin = 'sin conexión con el servidor'
    logger.error(`Error de red en ${method} ${url}`)
    return null
  }

  let json: { data?: T; error?: string; ok?: boolean; motivo?: string } | null = null
  try {
    json = await res.json()
  } catch {
    // respuesta sin body (no debería pasar, pero no truena por esto)
  }

  if (!res.ok) {
    if (res.status === 401) {
      logger.error(`401 en ${method} ${url} — motivo:`, json?.motivo ?? '(sin motivo)')
      // La sesión ya no sirve (token revocado/vencido y no se pudo renovar).
      // Se cierra y se manda al login del admin para crear una sesión nueva,
      // en vez de dejar la pantalla fallando en silencio.
      if (typeof window !== 'undefined') {
        void createClient()
          .auth.signOut({ scope: 'local' })
          .finally(() => {
            window.location.href = '/admin/login'
          })
      }
    }
    ultimoErrorApiAdmin =
      res.status === 401
        ? 'tu sesión expiró, vuelve a iniciar sesión'
        : (json?.error ?? `HTTP ${res.status}`)
    logger.error(`Error en ${method} ${url}:`, ultimoErrorApiAdmin)
    return null
  }

  return (json?.data ?? (json as unknown as T)) ?? null
}

/** Para otros componentes del admin que llaman a /api/admin/* (ej. eliminar reseña). */
export async function llamarApiAdminGenerica<T>(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<T | null> {
  return llamarApiAdmin<T>(url, method, body)
}

export async function getHorariosTrabajo(soloActivos = true): Promise<HorarioTrabajo[]> {
  const supabase = createClient()

  let query = supabase
    .from('horarios_trabajo')
    .select('*')
    .order('dia_semana', { ascending: true })
    .order('bloque', { ascending: true })

  if (soloActivos) {
    query = query.eq('activo', true)
  }

  const { data, error } = await query

  if (error) {
    logger.error('Error al obtener los horarios de trabajo:', error.message)
    return []
  }

  return data as HorarioTrabajo[]
}

export async function getBloquesPorDia(diaSemana: number): Promise<HorarioTrabajo[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('horarios_trabajo')
    .select('*')
    .eq('dia_semana', diaSemana)
    .eq('activo', true)
    .order('bloque', { ascending: true })

  if (error) {
    logger.error('Error al obtener los bloques del día:', error.message)
    return []
  }

  return data as HorarioTrabajo[]
}

export async function actualizarHorario(
  id: string,
  data: Partial<Pick<HorarioTrabajo, 'hora_inicio' | 'hora_fin' | 'activo'>>
): Promise<HorarioTrabajo | null> {
  return llamarApiAdmin<HorarioTrabajo>(`/api/admin/horarios-trabajo/${id}`, 'PATCH', data)
}

/**
 * Crea (o reactiva) el bloque de mañana o tarde para un día
 * específico. Se usa cuando el admin activa un bloque que todavía
 * no existía en la base de datos (ej. agregar jornada de tarde a
 * un día que solo tenía mañana).
 */
export async function crearBloqueHorario(payload: {
  dia_semana: number
  bloque: 'manana' | 'tarde'
  hora_inicio: string
  hora_fin: string
}): Promise<HorarioTrabajo | null> {
  return llamarApiAdmin<HorarioTrabajo>('/api/admin/horarios-trabajo', 'POST', payload)
}

export async function eliminarBloqueHorario(id: string): Promise<boolean> {
  const res = await llamarApiAdmin<{ ok: boolean }>(
    `/api/admin/horarios-trabajo/${id}`,
    'DELETE'
  )
  return res !== null
}

// ── Días bloqueados ───────────────────────────────────────────

export async function getDiasBloqueados(): Promise<DiaBloqueado[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('dias_bloqueados')
    .select('*')
    .order('fecha', { ascending: true })

  if (error) {
    logger.error('Error al obtener los días bloqueados:', error.message)
    return []
  }

  return data as DiaBloqueado[]
}

export async function esFechaBloqueada(fecha: string): Promise<boolean> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('dias_bloqueados')
    .select('id')
    .eq('fecha', fecha)
    .maybeSingle()

  if (error) {
    logger.error('Error al verificar si la fecha está bloqueada:', error.message)
    return false
  }

  return data !== null
}

export async function bloquearFecha(
  fecha: string,
  motivo?: string
): Promise<DiaBloqueado | null> {
  return llamarApiAdmin<DiaBloqueado>('/api/admin/dias-bloqueados', 'POST', { fecha, motivo })
}

export async function desbloquearFecha(id: string): Promise<boolean> {
  const res = await llamarApiAdmin<{ ok: boolean }>(`/api/admin/dias-bloqueados/${id}`, 'DELETE')
  return res !== null
}

// ── Varios días a la vez ──────────────────────────────────────

export interface ResultadoBloqueoLote {
  bloqueados: DiaBloqueado[]
  /** Cuántas de las fechas enviadas ya estaban bloqueadas. */
  ya_bloqueados: number
  /** Citas pendientes/confirmadas que ya existen en esos días (siguen vigentes). */
  citas_afectadas: number
}

/** Bloquea todas las fechas dadas (YYYY-MM-DD) de una sola vez. */
export async function bloquearFechas(
  fechas: string[],
  motivo?: string
): Promise<ResultadoBloqueoLote | null> {
  return llamarApiAdmin<ResultadoBloqueoLote>('/api/admin/dias-bloqueados/lote', 'POST', { fechas, motivo })
}

/** Reabre (desbloquea) todos los días dados (por id) de una sola vez. */
export async function desbloquearFechas(ids: string[]): Promise<boolean> {
  const res = await llamarApiAdmin<{ ok: boolean }>('/api/admin/dias-bloqueados/lote', 'DELETE', { ids })
  return res !== null
}

// ── Horarios especiales ───────────────────────────────────────

export async function getHorariosEspeciales(): Promise<HorarioEspecial[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('horarios_especiales')
    .select('*')
    .order('fecha', { ascending: true })

  if (error) {
    logger.error('Error al obtener horarios especiales:', error.message)
    return []
  }

  return data as HorarioEspecial[]
}

export async function crearHorarioEspecial(
  payload: Pick<HorarioEspecial, 'fecha' | 'hora_inicio' | 'hora_fin' | 'motivo'>
): Promise<HorarioEspecial | null> {
  return llamarApiAdmin<HorarioEspecial>('/api/admin/horarios-especiales', 'POST', payload)
}

export async function actualizarHorarioEspecial(
  id: string,
  payload: Partial<Pick<HorarioEspecial, 'hora_inicio' | 'hora_fin' | 'motivo'>>
): Promise<HorarioEspecial | null> {
  return llamarApiAdmin<HorarioEspecial>(`/api/admin/horarios-especiales/${id}`, 'PATCH', payload)
}

export async function eliminarHorarioEspecial(id: string): Promise<boolean> {
  const res = await llamarApiAdmin<{ ok: boolean }>(
    `/api/admin/horarios-especiales/${id}`,
    'DELETE'
  )
  return res !== null
}