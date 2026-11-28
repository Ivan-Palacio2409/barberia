import { createClient } from '@/lib/supabase/server'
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
  const supabase = await createClient()

  const hoyStr = hoyISO()
  const inicioSemanaStr = sumarDias(hoyStr, -6) // últimos 7 días
  const inicioMesStr = `${hoyStr.slice(0, 8)}01`

  // ── Citas del día ─────────────────────────────────────────
  const { data: citasRaw, error: errCitasHoy } = await supabase
    .from('citas')
    .select(CITA_DASHBOARD_SELECT)
    .eq('fecha', hoyStr)
    .neq('estado', 'cancelada')
    .order('hora_inicio', { ascending: true })

  if (errCitasHoy) {
    logger.error('[getDashboardStats] citas de hoy:', errCitasHoy.message)
  }

  const citas_hoy: CitaDashboard[] = (
    (citasRaw ?? []) as unknown as RawCitaDashboardRow[]
  ).map(mapCitaDashboard)

  // ── Próximas citas (hoy más tarde + días siguientes) ──────
  // Antes la "próxima cita" solo miraba las citas de HOY, así que una
  // reserva para mañana nunca aparecía. Ahora se busca desde hoy en
  // adelante: las de hoy que ya pasaron de hora se descartan.
  const ahora = horaActualISO() // HH:mm en Bogotá
  const { data: proximasRaw, error: errProximas } = await supabase
    .from('citas')
    .select(CITA_DASHBOARD_SELECT)
    .gte('fecha', hoyStr)
    .in('estado', ['pendiente', 'confirmada'])
    .order('fecha', { ascending: true })
    .order('hora_inicio', { ascending: true })
    .limit(20)

  if (errProximas) {
    logger.error('[getDashboardStats] próximas citas:', errProximas.message)
  }

  const proximas_citas: CitaDashboard[] = (
    (proximasRaw ?? []) as unknown as RawCitaDashboardRow[]
  )
    .map(mapCitaDashboard)
    .filter((c) => c.fecha > hoyStr || c.hora_inicio.slice(0, 5) > ahora)
    .slice(0, 8)

  const proxima_cita: CitaDashboard | null = proximas_citas[0] ?? null

  // ── Conteo de citas semana / mes ──────────────────────────
  const { count: citas_semana_count, error: errSemana } = await supabase
    .from('citas')
    .select('id', { count: 'exact', head: true })
    .neq('estado', 'cancelada')
    .gte('fecha', inicioSemanaStr)
    .lte('fecha', hoyStr)

  if (errSemana) {
    logger.error('[getDashboardStats] citas de la semana:', errSemana.message)
  }

  const { count: citas_mes_count, error: errMes } = await supabase
    .from('citas')
    .select('id', { count: 'exact', head: true })
    .neq('estado', 'cancelada')
    .gte('fecha', inicioMesStr)
    .lte('fecha', hoyStr)

  if (errMes) {
    logger.error('[getDashboardStats] citas del mes:', errMes.message)
  }

  // ── Tasa de asistencia del mes (completadas vs completadas+no_asistio) ──
  const { data: asistenciaMes, error: errAsistencia } = await supabase
    .from('citas')
    .select('estado')
    .in('estado', ['completada', 'no_asistio'])
    .gte('fecha', inicioMesStr)
    .lte('fecha', hoyStr)

  if (errAsistencia) {
    logger.error('[getDashboardStats] tasa de asistencia:', errAsistencia.message)
  }

  const totalConAsistenciaConocida = (asistenciaMes ?? []).length
  const totalAsistio = (asistenciaMes ?? []).filter((c) => c.estado === 'completada').length
  const tasa_asistencia_mes = totalConAsistenciaConocida > 0
    ? Math.round((totalAsistio / totalConAsistenciaConocida) * 100)
    : 100

  // ── Top 3 servicios del mes ──────────────────────────────
  const { data: topRaw, error: errTop } = await supabase
    .from('cita_servicios')
    .select(`
      servicios ( nombre ),
      citas!inner ( fecha, estado )
    `)
    .gte('citas.fecha', inicioMesStr)
    .eq('citas.estado', 'completada')

  if (errTop) {
    logger.error('[getDashboardStats] top servicios:', errTop.message)
  }

  const counts: Record<string, number> = {}
  ;(topRaw ?? []).forEach((r: { servicios: { nombre: string } | { nombre: string }[] | null }) => {
    const nombre = primero(r.servicios)?.nombre
    if (nombre) counts[nombre] = (counts[nombre] ?? 0) + 1
  })

  const top_servicios: TopServicio[] = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))

  // ── Clientes nuevos del mes ──────────────────────────────
  const { count: clientes_nuevos_mes, error: errClientesNuevos } = await supabase
    .from('clientes')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', `${inicioMesStr}T00:00:00`)

  if (errClientesNuevos) {
    logger.error('[getDashboardStats] clientes nuevos del mes:', errClientesNuevos.message)
  }

  // ── Cancelaciones / inasistencias últimos 7 días ─────────
  const { count: cancelaciones_semana, error: errCancelaciones } = await supabase
    .from('citas')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'cancelada')
    .gte('fecha', inicioSemanaStr)

  if (errCancelaciones) {
    logger.error('[getDashboardStats] cancelaciones de la semana:', errCancelaciones.message)
  }

  const { count: no_asistio_semana, error: errNoAsistio } = await supabase
    .from('citas')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'no_asistio')
    .gte('fecha', inicioSemanaStr)

  if (errNoAsistio) {
    logger.error('[getDashboardStats] inasistencias de la semana:', errNoAsistio.message)
  }

  return {
    citas_hoy_count: citas_hoy.length,
    citas_semana_count: citas_semana_count ?? 0,
    citas_mes_count: citas_mes_count ?? 0,
    tasa_asistencia_mes,
    citas_hoy,
    proxima_cita,
    proximas_citas,
    top_servicios,
    clientes_nuevos_mes: clientes_nuevos_mes ?? 0,
    cancelaciones_semana: cancelaciones_semana ?? 0,
    no_asistio_semana: no_asistio_semana ?? 0,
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