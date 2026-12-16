// src/services/dashboard.ts
import { createClient } from '@/lib/supabase/server'
import { clienteLecturaAdmin } from '@/lib/supabase/admin-lectura'
import type { DashboardStats, CitaDashboard, TopServicio } from '@/types'
import { hoyISO, horaActualISO, sumarDias } from '@/lib/date-utils'
import { aArray, primero } from '@/lib/supabase/relaciones'
import { logger } from '@/lib/logger'

// ============================================================
// src/services/dashboard.ts — Fase 17 (rehecho: sin pagos)
// Consultas de servidor para el dashboard administrativo.
// Ya no rastrea ingresos/pagos: solo métricas operativas de citas
// (volumen, asistencia, servicios más pedidos, clientes nuevos).
// Solo se ejecuta en Server Components / Server Actions.
//
// Todas las fechas se calculan con date-utils (zona America/Bogota)
// y aritmética sobre strings YYYY-MM-DD, sin depender de la zona
// horaria del servidor (Vercel corre en UTC).
// ============================================================

// Select común para citas del dashboard (hoy + próximas).
const CITA_DASHBOARD_SELECT = `
  id,
  fecha,
  hora_inicio,
  hora_fin,
  estado,
  precio_total,
  clientes ( nombre ),
  cita_servicios (
    servicios ( nombre )
  )
`

interface RawCitaDashboardRow {
  id: string
  fecha: string
  hora_inicio: string
  hora_fin: string
  estado: string
  precio_total: number | string | null
  // Objeto o arreglo según la cardinalidad que infiera PostgREST.
  clientes: { nombre: string } | { nombre: string }[] | null
  cita_servicios:
    | { servicios: { nombre: string } | { nombre: string }[] | null }[]
    | null
}

function mapCitaDashboard(c: RawCitaDashboardRow): CitaDashboard {
  return {
    id: c.id,
    fecha: c.fecha,
    hora_inicio: c.hora_inicio,
    hora_fin: c.hora_fin,
    estado: c.estado as CitaDashboard['estado'],
    cliente_nombre: primero(c.clientes)?.nombre ?? 'Sin nombre',
    servicios_nombres: aArray(c.cita_servicios)
      .flatMap((cs) => aArray(cs.servicios).map((s) => s.nombre))
      .filter(Boolean),
    precio_total: Number(c.precio_total ?? 0),
  }
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const supabase = await clienteLecturaAdmin()

  const hoyStr = hoyISO()
  const inicioSemanaStr = sumarDias(hoyStr, -6) // últimos 7 días
  const inicioMesStr = `${hoyStr.slice(0, 8)}01`
  const ahora = horaActualISO() // HH:mm en Bogotá

  // RENDIMIENTO: antes eran 9 consultas una detrás de otra (9 viajes a la
  // base de datos en fila), y por eso el panel tardaba tanto en abrir.
  // Son independientes entre sí: se lanzan TODAS a la vez.
  const [
    citasHoyRes,
    proximasRes,
    semanaRes,
    mesRes,
    asistenciaRes,
    topRes,
    clientesNuevosRes,
    cancelacionesRes,
    noAsistioRes,
  ] = await Promise.all([
    // Citas del día
    supabase
      .from('citas')
      .select(CITA_DASHBOARD_SELECT)
      .eq('fecha', hoyStr)
      .neq('estado', 'cancelada')
      .order('hora_inicio', { ascending: true }),
    // Próximas citas (hoy más tarde + días siguientes)
    supabase
      .from('citas')
      .select(CITA_DASHBOARD_SELECT)
      .gte('fecha', hoyStr)
      .in('estado', ['pendiente', 'confirmada'])
      .order('fecha', { ascending: true })
      .order('hora_inicio', { ascending: true })
      .limit(20),
    // Conteo de citas de la semana
    supabase
      .from('citas')
      .select('id', { count: 'exact', head: true })
      .neq('estado', 'cancelada')
      .gte('fecha', inicioSemanaStr)
      .lte('fecha', hoyStr),
    // Conteo de citas del mes
    supabase
      .from('citas')
      .select('id', { count: 'exact', head: true })
      .neq('estado', 'cancelada')
      .gte('fecha', inicioMesStr)
      .lte('fecha', hoyStr),
    // Asistencia del mes (completadas vs completadas+no_asistio)
    supabase
      .from('citas')
      .select('estado')
      .in('estado', ['completada', 'no_asistio'])
      .gte('fecha', inicioMesStr)
      .lte('fecha', hoyStr),
    // Servicios del mes (para el top 3)
    supabase
      .from('cita_servicios')
      .select(`
        servicios ( nombre ),
        citas!inner ( fecha, estado )
      `)
      .gte('citas.fecha', inicioMesStr)
      .eq('citas.estado', 'completada'),
    // Clientes nuevos del mes
    supabase
      .from('clientes')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', `${inicioMesStr}T00:00:00`),
    // Cancelaciones últimos 7 días
    supabase
      .from('citas')
      .select('id', { count: 'exact', head: true })
      .eq('estado', 'cancelada')
      .gte('fecha', inicioSemanaStr),
    // Inasistencias últimos 7 días
    supabase
      .from('citas')
      .select('id', { count: 'exact', head: true })
      .eq('estado', 'no_asistio')
      .gte('fecha', inicioSemanaStr),
  ])

  // ── Citas del día ─────────────────────────────────────────
  if (citasHoyRes.error) {
    logger.error('[getDashboardStats] citas de hoy:', citasHoyRes.error.message)
  }
  const citas_hoy: CitaDashboard[] = (
    (citasHoyRes.data ?? []) as unknown as RawCitaDashboardRow[]
  ).map(mapCitaDashboard)

  // ── Próximas citas ────────────────────────────────────────
  // Antes la "próxima cita" solo miraba las citas de HOY, así que una
  // reserva para mañana nunca aparecía. Ahora se busca desde hoy en
  // adelante: las de hoy que ya pasaron de hora se descartan.
  if (proximasRes.error) {
    logger.error('[getDashboardStats] próximas citas:', proximasRes.error.message)
  }
  const proximas_citas: CitaDashboard[] = (
    (proximasRes.data ?? []) as unknown as RawCitaDashboardRow[]
  )
    .map(mapCitaDashboard)
    .filter((c) => c.fecha > hoyStr || c.hora_inicio.slice(0, 5) > ahora)
    .slice(0, 8)

  const proxima_cita: CitaDashboard | null = proximas_citas[0] ?? null

  // ── Conteo de citas semana / mes ──────────────────────────
  if (semanaRes.error) {
    logger.error('[getDashboardStats] citas de la semana:', semanaRes.error.message)
  }
  if (mesRes.error) {
    logger.error('[getDashboardStats] citas del mes:', mesRes.error.message)
  }

  // ── Tasa de asistencia del mes ────────────────────────────
  if (asistenciaRes.error) {
    logger.error('[getDashboardStats] tasa de asistencia:', asistenciaRes.error.message)
  }
  const asistenciaMes = asistenciaRes.data ?? []
  const totalConAsistenciaConocida = asistenciaMes.length
  const totalAsistio = asistenciaMes.filter((c) => c.estado === 'completada').length
  const tasa_asistencia_mes = totalConAsistenciaConocida > 0
    ? Math.round((totalAsistio / totalConAsistenciaConocida) * 100)
    : 100

  // ── Top 3 servicios del mes ──────────────────────────────
  if (topRes.error) {
    logger.error('[getDashboardStats] top servicios:', topRes.error.message)
  }
  const counts: Record<string, number> = {}
  ;(topRes.data ?? []).forEach((r: { servicios: { nombre: string } | { nombre: string }[] | null }) => {
    const nombre = primero(r.servicios)?.nombre
    if (nombre) counts[nombre] = (counts[nombre] ?? 0) + 1
  })

  const top_servicios: TopServicio[] = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))

  // ── Clientes nuevos / cancelaciones / inasistencias ──────
  if (clientesNuevosRes.error) {
    logger.error('[getDashboardStats] clientes nuevos del mes:', clientesNuevosRes.error.message)
  }
  if (cancelacionesRes.error) {
    logger.error('[getDashboardStats] cancelaciones de la semana:', cancelacionesRes.error.message)
  }
  if (noAsistioRes.error) {
    logger.error('[getDashboardStats] inasistencias de la semana:', noAsistioRes.error.message)
  }

  return {
    citas_hoy_count: citas_hoy.length,
    citas_semana_count: semanaRes.count ?? 0,
    citas_mes_count: mesRes.count ?? 0,
    tasa_asistencia_mes,
    citas_hoy,
    proxima_cita,
    proximas_citas,
    top_servicios,
    clientes_nuevos_mes: clientesNuevosRes.count ?? 0,
    cancelaciones_semana: cancelacionesRes.count ?? 0,
    no_asistio_semana: noAsistioRes.count ?? 0,
  }
}

// ── Confirmar cita (acción rápida desde dashboard) ──────────
export async function confirmarCitaAdmin(citaId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('citas')
    .update({ estado: 'confirmada' })
    .eq('id', citaId)
    .eq('estado', 'pendiente')
  if (error) throw new Error(error.message)
}

// ── Completar cita (acción rápida desde dashboard) ──────────
export async function completarCitaAdmin(citaId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('citas')
    .update({ estado: 'completada' })
    .eq('id', citaId)
    .in('estado', ['pendiente', 'confirmada'])
  if (error) throw new Error(error.message)
}