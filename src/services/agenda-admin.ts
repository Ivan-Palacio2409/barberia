// src/services/agenda-admin.ts
import { createClient } from '@/lib/supabase/server'
import { clienteLecturaAdmin } from '@/lib/supabase/admin-lectura'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { hoyISO, horaActualISO, sumarDias } from '@/lib/date-utils'
import { aArray, primero } from '@/lib/supabase/relaciones'
import { logger } from '@/lib/logger'
import type { EstadoCita } from '@/types'

// ============================================================
// Agenda del administrador (sección "Citas") — solo servidor.
//
//  · autocompletarCitasVencidas(): las citas cuya hora de fin ya pasó se
//    marcan solas como "completada". Si el cliente no llegó, el admin usa el
//    botón "No asistió". No se envía solicitud de reseña automática: esa
//    sigue saliendo solo cuando el admin confirma la asistencia a mano.
//  · getAgendaAdmin(): próxima cita, pendientes de hoy, completadas de hoy
//    y citas de mañana, ya ordenadas para pintar.
//  · getResumenHoy(): contadores del día para el dashboard.
// ============================================================

const ESTADOS_ABIERTOS: EstadoCita[] = ['pendiente', 'confirmada']

// Evita repetir el UPDATE en cada render (varias pantallas lo llaman).
let ultimaAutocompletada = 0
const MIN_ENTRE_CORRIDAS_MS = 30_000

/** "HH:MM" de Bogotá (24:05 -> 00:05 por seguridad en motores viejos). */
function ahoraHHMM(): string {
  return horaActualISO().replace(/^24:/, '00:')
}

export async function autocompletarCitasVencidas(): Promise<void> {
  if (Date.now() - ultimaAutocompletada < MIN_ENTRE_CORRIDAS_MS) return
  ultimaAutocompletada = Date.now()

  try {
    const base = await createClient()
    let supabase = base
    try {
      // Con service role no depende de las políticas RLS ni de la sesión.
      supabase = createServiceRoleClient() as unknown as typeof base
    } catch {
      /* sin SUPABASE_SERVICE_ROLE_KEY: se usa la sesión del admin (RLS lo permite) */
    }

    const hoy = hoyISO()
    const ahora = `${ahoraHHMM()}:00`

    const [pasadas, deHoy] = await Promise.all([
      supabase.from('citas').update({ estado: 'completada' }).in('estado', ESTADOS_ABIERTOS).lt('fecha', hoy),
      supabase
        .from('citas')
        .update({ estado: 'completada' })
        .in('estado', ESTADOS_ABIERTOS)
        .eq('fecha', hoy)
        .lte('hora_fin', ahora),
    ])

    const error = pasadas.error ?? deHoy.error
    if (error) {
      ultimaAutocompletada = 0 // reintentar en el próximo render
      logger.error('[autocompletarCitasVencidas]', error.message)
    }
  } catch (e) {
    ultimaAutocompletada = 0
    logger.error('[autocompletarCitasVencidas] error inesperado:', e)
  }
}

// ── Tipos ────────────────────────────────────────────────────

export interface CitaAgenda {
  id: string
  fecha: string
  hora_inicio: string // HH:MM
  hora_fin: string // HH:MM
  estado: EstadoCita
  cliente_id: string
  cliente_nombre: string
  servicios: string
  /** true si la cita de hoy ya empezó y todavía no termina. */
  en_curso: boolean
}

export interface ResumenHoy {
  /** Citas de hoy sin contar canceladas. */
  total: number
  pendientes: number
  completadas: number
  canceladas: number
  noAsistio: number
}

export interface AgendaAdmin {
  hoy: string
  manana: string
  proxima: CitaAgenda | null
  hoyPendientes: CitaAgenda[]
  /** completadas + "no asistió" de hoy (las más recientes primero). */
  hoyCompletadas: CitaAgenda[]
  mananaCitas: CitaAgenda[]
  resumenHoy: ResumenHoy
}

const SELECT = `
  id,
  fecha,
  hora_inicio,
  hora_fin,
  estado,
  cliente_id,
  clientes ( nombre ),
  cita_servicios ( servicios ( nombre ) )
`

interface FilaCita {
  id: string
  fecha: string
  hora_inicio: string
  hora_fin: string
  estado: EstadoCita
  cliente_id: string
  clientes: { nombre: string } | { nombre: string }[] | null
  cita_servicios: { servicios: { nombre: string } | { nombre: string }[] | null }[] | null
}

function mapear(f: FilaCita, hoy: string, ahora: string): CitaAgenda {
  const ini = f.hora_inicio.slice(0, 5)
  const fin = f.hora_fin.slice(0, 5)
  return {
    id: f.id,
    fecha: f.fecha,
    hora_inicio: ini,
    hora_fin: fin,
    estado: f.estado,
    cliente_id: f.cliente_id,
    cliente_nombre: primero(f.clientes)?.nombre ?? 'Sin nombre',
    servicios:
      aArray(f.cita_servicios)
        .flatMap((cs) => aArray(cs.servicios).map((s) => s.nombre))
        .filter(Boolean)
        .join(', ') || 'Sin servicios',
    en_curso: f.fecha === hoy && ini <= ahora && fin > ahora,
  }
}

export async function getAgendaAdmin(): Promise<AgendaAdmin> {
  await autocompletarCitasVencidas()

  const supabase = await clienteLecturaAdmin()
  const hoy = hoyISO()
  const manana = sumarDias(hoy, 1)
  const ahora = ahoraHHMM()

  const { data, error } = await supabase
    .from('citas')
    .select(SELECT)
    .gte('fecha', hoy)
    .lte('fecha', manana)
    .order('fecha', { ascending: true })
    .order('hora_inicio', { ascending: true })

  if (error) logger.error('[getAgendaAdmin]', error.message)

  const filas = (data ?? []) as unknown as FilaCita[]

  const resumenHoy: ResumenHoy = { total: 0, pendientes: 0, completadas: 0, canceladas: 0, noAsistio: 0 }
  const hoyPendientes: CitaAgenda[] = []
  const hoyCompletadas: CitaAgenda[] = []
  const mananaCitas: CitaAgenda[] = []

  for (const f of filas) {
    const cita = mapear(f, hoy, ahora)

    if (f.fecha === hoy) {
      if (f.estado === 'cancelada') {
        resumenHoy.canceladas++
        continue
      }
      resumenHoy.total++

      if (f.estado === 'no_asistio') {
        resumenHoy.noAsistio++
        hoyCompletadas.push(cita)
      } else if (f.estado === 'completada') {
        resumenHoy.completadas++
        hoyCompletadas.push(cita)
      } else if (cita.hora_fin <= ahora) {
        // Ya terminó pero el UPDATE automático no alcanzó a correr (o falló):
        // se muestra como completada igualmente.
        resumenHoy.completadas++
        hoyCompletadas.push({ ...cita, estado: 'completada' })
      } else {
        resumenHoy.pendientes++
        hoyPendientes.push(cita)
      }
    } else if (f.estado !== 'cancelada') {
      mananaCitas.push(cita)
    }
  }

  // Las completadas más recientes arriba.
  hoyCompletadas.sort((a, b) => (a.hora_inicio < b.hora_inicio ? 1 : -1))

  // Próxima cita: la primera de hoy que aún no empieza; si no hay, la de mañana;
  // y si tampoco, la siguiente cita futura que exista.
  let proxima: CitaAgenda | null =
    hoyPendientes.find((c) => !c.en_curso && c.hora_inicio > ahora) ?? mananaCitas[0] ?? null

  if (!proxima) {
    const { data: futura } = await supabase
      .from('citas')
      .select(SELECT)
      .gt('fecha', manana)
      .in('estado', ESTADOS_ABIERTOS)
      .order('fecha', { ascending: true })
      .order('hora_inicio', { ascending: true })
      .limit(1)
    const fila = ((futura ?? []) as unknown as FilaCita[])[0]
    if (fila) proxima = mapear(fila, hoy, ahora)
  }

  return { hoy, manana, proxima, hoyPendientes, hoyCompletadas, mananaCitas, resumenHoy }
}

/** Contadores de hoy para el dashboard (una sola consulta liviana). */
export async function getResumenHoy(): Promise<ResumenHoy> {
  await autocompletarCitasVencidas()

  const supabase = await clienteLecturaAdmin()
  const { data, error } = await supabase.from('citas').select('estado').eq('fecha', hoyISO())
  if (error) logger.error('[getResumenHoy]', error.message)

  const r: ResumenHoy = { total: 0, pendientes: 0, completadas: 0, canceladas: 0, noAsistio: 0 }
  for (const c of (data ?? []) as { estado: EstadoCita }[]) {
    if (c.estado === 'cancelada') r.canceladas++
    else {
      r.total++
      if (c.estado === 'completada') r.completadas++
      else if (c.estado === 'no_asistio') r.noAsistio++
      else r.pendientes++
    }
  }
  return r
}
