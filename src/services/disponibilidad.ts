// src/services/disponibilidad.ts
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import {
  toMin,
  toTime,
  nombreDia,
  formatFechaLarga,
  calcularSlotsDelDia,
  type Jornada,
} from '@/lib/disponibilidad-utils'
import { hoyISO, horaActualISO, sumarDias } from '@/lib/date-utils'

// Re-exportadas para no romper otros imports server-side existentes
// (ej. server actions). Los Client Components deben importar estas
// funciones puras directamente de '@/lib/disponibilidad-utils',
// nunca de este archivo — ver el comentario en ese módulo.
export { toMin, toTime, nombreDia, formatFechaLarga }

// ============================================================
// Tipos locales
// ============================================================

interface HorarioTrabajo {
  dia_semana: number
  hora_inicio: string
  hora_fin: string
  activo: boolean
  bloque?: 'manana' | 'tarde'
}

interface HorarioEspecial {
  fecha: string
  hora_inicio: string
  hora_fin: string
  // La tabla horarios_especiales NO tiene columna `activo` (ver migración
  // 019). Se deja opcional por si en el futuro se agrega: si no existe,
  // el horario especial se considera activo.
  activo?: boolean
}

interface CitaOcupada {
  fecha: string
  hora_inicio: string
  hora_fin: string
}

// ============================================================
// Helpers
// ============================================================

/**
 * Cliente para LEER disponibilidad (corre solo en el servidor).
 *
 * Se prefiere el cliente de servicio (service role) porque la
 * disponibilidad necesita ver TODAS las citas para saber qué horas
 * ya están ocupadas, y un visitante anónimo no puede leer `citas`
 * por RLS (solo ve las suyas). Con el cliente anónimo, las horas
 * ya reservadas aparecían como libres, y cualquier error de una
 * política RLS (ej. recursión en `profiles`) terminaba en un 500.
 *
 * Solo se devuelven fechas y horas, nunca datos de clientes. Si no
 * está configurada SUPABASE_SERVICE_ROLE_KEY, se cae al cliente
 * normal para no romper el flujo.
 */
async function crearClienteLectura() {
  try {
    return createServiceRoleClient()
  } catch (e) {
    // IMPORTANTE: sin la clave de servicio, el cliente normal está limitado
    // por RLS y NO ve las citas de otras personas: todas las horas ya
    // reservadas salían como libres y se podía reservar encima de la cita de
    // otro cliente. En producción eso es un error de configuración y se
    // falla de forma visible (la pantalla muestra "Reintentar") en vez de
    // mostrar disponibilidad falsa. Solo en desarrollo se permite el respaldo.
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        '[disponibilidad] Falta SUPABASE_SERVICE_ROLE_KEY en el servidor: no se puede ' +
          'calcular la disponibilidad real. Configúrala en Vercel (Settings > Environment Variables). ' +
          String(e instanceof Error ? e.message : e),
      )
    }
    return await createClient()
  }
}

/** Hora actual de Bogotá en minutos desde medianoche (24:05 -> 5 por seguridad). */
function ahoraEnMinutos(): number {
  return toMin(horaActualISO()) % (24 * 60)
}

// ============================================================
// API pública
// ============================================================

/**
 * Devuelve las fechas disponibles (ISO YYYY-MM-DD) para los
 * próximos `diasAdelante` días dados la duración requerida.
 *
 * Lógica:
 * 1. Obtener horarios_trabajo activos (o horarios_especiales).
 * 2. Excluir dias_bloqueados.
 * 3. Para cada fecha candidata (HOY incluido) verificar si existe al
 *    menos un horario libre, con la MISMA función que usa la lista de
 *    horas (calcularSlotsDelDia). Para hoy, solo cuentan los horarios
 *    que todavía no han pasado.
 */
export async function getFechasDisponibles(
  duracionMinutos: number,
  diasAdelante = 60,
  // Al reagendar, la cita que se está moviendo NO debe contar como ocupada
  // (si no, el cliente no podría elegir otra hora del mismo día).
  excluirCitaId?: string,
): Promise<string[]> {
  const supabase = await crearClienteLectura()

  // Todo con strings YYYY-MM-DD ancladas a Bogotá (sin Date.toISOString,
  // que corre el día según la zona horaria del servidor).
  const hoyStr = hoyISO()
  const hastaISO = sumarDias(hoyStr, diasAdelante)
  const ahoraMin = ahoraEnMinutos()

  // Fetch en paralelo
  const [
    { data: horarios, error: errHorarios },
    { data: especiales, error: errEspeciales },
    { data: bloqueados, error: errBloqueados },
    { data: citas, error: errCitas },
    { data: config },
  ] = await Promise.all([
    supabase
      .from('horarios_trabajo')
      .select('dia_semana, hora_inicio, hora_fin, activo')
      .eq('activo', true),
    supabase
      .from('horarios_especiales')
      // select('*') a propósito: la tabla no tiene `activo`; pedirlo
      // por nombre hacía fallar toda la consulta (500) y el cliente veía
      // "No pudimos cargar los días disponibles".
      .select('*')
      .gte('fecha', hoyStr)
      .lte('fecha', hastaISO),
    supabase
      .from('dias_bloqueados')
      .select('fecha')
      .gte('fecha', hoyStr)
      .lte('fecha', hastaISO),
    (() => {
      let q = supabase
        .from('citas')
        .select('fecha, hora_inicio, hora_fin')
        .gte('fecha', hoyStr)
        .lte('fecha', hastaISO)
        .not('estado', 'eq', 'cancelada')
      if (excluirCitaId) q = q.neq('id', excluirCitaId)
      return q
    })(),
    supabase
      .from('configuracion_negocio')
      .select('tiempo_descanso_min')
      .limit(1)
      .single(),
  ])

  // Si la base falla NO se debe responder "no hay fechas": el cliente
  // creería que no hay cupo cuando en realidad hubo un error. Se lanza
  // para que la API responda 500 y la pantalla muestre "Reintentar".
  const errorBase = errHorarios ?? errEspeciales ?? errBloqueados ?? errCitas
  if (errorBase) {
    throw new Error(`[getFechasDisponibles] ${errorBase.message}`)
  }

  const tiempoDescanso: number = config?.tiempo_descanso_min ?? 15

  const diasBloqueadosSet = new Set<string>(
    (bloqueados ?? []).map((d) => d.fecha),
  )

  // Un día puede tener varios bloques activos (ej. mañana 08:00-13:00
  // y tarde 14:00-18:00 para jornada partida), por eso agrupamos en
  // un array en vez de quedarnos con un único horario por día.
  const horariosMap = new Map<number, Jornada[]>()
  for (const h of (horarios as HorarioTrabajo[] ?? [])) {
    const lista = horariosMap.get(h.dia_semana) ?? []
    lista.push({ inicio: toMin(h.hora_inicio), fin: toMin(h.hora_fin) })
    horariosMap.set(h.dia_semana, lista)
  }

  const especialesMap = new Map<string, HorarioEspecial>(
    (especiales as HorarioEspecial[] ?? []).map((e) => [e.fecha, e]),
  )

  // Agrupar citas ocupadas por fecha
  const citasPorFecha = new Map<string, Array<{ inicio: number; fin: number }>>()
  for (const c of (citas as CitaOcupada[] ?? [])) {
    const list = citasPorFecha.get(c.fecha) ?? []
    list.push({ inicio: toMin(c.hora_inicio), fin: toMin(c.hora_fin) })
    citasPorFecha.set(c.fecha, list)
  }

  const fechasDisponibles: string[] = []

  // i = 0 es HOY: antes el bucle arrancaba en mañana, y por eso hoy nunca
  // salía disponible aunque hubiera horas libres.
  for (let i = 0; i <= diasAdelante; i++) {
    const iso = sumarDias(hoyStr, i)
    if (diasBloqueadosSet.has(iso)) continue

    const diaSemana = new Date(`${iso}T12:00:00`).getDay() // 0=Dom … 6=Sab

    // Determinar jornadas del día: especial tiene prioridad
    const especial = especialesMap.get(iso)
    let jornadas: Jornada[] = []

    if (especial) {
      if (especial.activo !== false) {
        jornadas = [{ inicio: toMin(especial.hora_inicio), fin: toMin(especial.hora_fin) }]
      }
      // si especial.activo = false (solo si la columna existe) → día cerrado
    } else {
      jornadas = horariosMap.get(diaSemana) ?? []
    }

    if (jornadas.length === 0) continue

    const libres = calcularSlotsDelDia({
      jornadas,
      ocupados: citasPorFecha.get(iso) ?? [],
      duracion: duracionMinutos,
      paso: tiempoDescanso,
      desdeMin: i === 0 ? ahoraMin : undefined,
    })

    if (libres.length > 0) fechasDisponibles.push(iso)
  }

  return fechasDisponibles
}

// ============================================================
// Alias exportado para uso en Step 1 (pre-fetch sin duracion)
// ============================================================

// ============================================================
// Fase 11 — getSlotsDisponibles
// Dado una fecha ISO y la duración total de la cita, devuelve
// los slots de inicio disponibles en formato "HH:MM".
// ============================================================

export interface Slot {
  horaInicio: string // "HH:MM"
  horaFin: string    // "HH:MM"
}

export async function getSlotsDisponibles(
  fecha: string,
  duracionMinutos: number,
  // Al reagendar, la cita que se está moviendo NO cuenta como ocupada.
  excluirCitaId?: string,
): Promise<Slot[]> {
  const supabase = await crearClienteLectura()

  // QA fase 30: sin este guard, getSlotsDisponibles() (y por lo
  // tanto crearCitaCompleta, que re-valida contra esta misma
  // función) podía devolver slots "válidos" para una fecha ya
  // pasada, porque el cálculo solo mira horarios de trabajo y
  // citas existentes, nunca compara contra la fecha de hoy.
  const hoyStr = hoyISO()
  if (fecha < hoyStr) return []

  const diaSemana = new Date(fecha + 'T12:00:00').getDay()

  const [
    { data: horarios, error: errHorarios },
    { data: especiales, error: errEspeciales },
    { data: bloqueados, error: errBloqueados },
    { data: citas, error: errCitas },
    { data: config },
  ] = await Promise.all([
    supabase
      .from('horarios_trabajo')
      .select('dia_semana, hora_inicio, hora_fin, activo, bloque')
      .eq('dia_semana', diaSemana)
      .eq('activo', true)
      .order('hora_inicio', { ascending: true }),
    supabase
      .from('horarios_especiales')
      .select('*')
      .eq('fecha', fecha),
    supabase
      .from('dias_bloqueados')
      .select('fecha')
      .eq('fecha', fecha),
    (() => {
      let q = supabase
        .from('citas')
        .select('hora_inicio, hora_fin')
        .eq('fecha', fecha)
        .not('estado', 'eq', 'cancelada')
      if (excluirCitaId) q = q.neq('id', excluirCitaId)
      return q
    })(),
    supabase
      .from('configuracion_negocio')
      .select('tiempo_descanso_min')
      .limit(1)
      .single(),
  ])

  // Igual que en getFechasDisponibles: un error de base NO significa
  // "sin horarios" — se lanza para que la API/pantalla lo muestre como error.
  const errorBase = errHorarios ?? errEspeciales ?? errBloqueados ?? errCitas
  if (errorBase) {
    throw new Error(`[getSlotsDisponibles] ${errorBase.message}`)
  }

  // Día bloqueado → sin slots
  if (bloqueados && bloqueados.length > 0) return []

  const tiempoDescanso: number = config?.tiempo_descanso_min ?? 15

  // Determinar jornadas (especial tiene prioridad sobre semanal).
  // El día puede tener más de un bloque de trabajo (jornada partida:
  // mañana + tarde), así que se generan slots dentro de cada bloque
  // por separado — nunca se ofrece un slot que cruce el descanso.
  const especial = especiales?.[0]
  let jornadas: Jornada[] = []

  if (especial) {
    if (especial.activo !== false) {
      jornadas = [{ inicio: toMin(especial.hora_inicio), fin: toMin(especial.hora_fin) }]
    }
  } else {
    jornadas = ((horarios ?? []) as HorarioTrabajo[]).map((h) => ({
      inicio: toMin(h.hora_inicio),
      fin: toMin(h.hora_fin),
    }))
  }

  if (jornadas.length === 0) return []

  // Bloques ocupados
  const bloquesCitas = ((citas ?? []) as CitaOcupada[]).map((c) => ({
    inicio: toMin(c.hora_inicio),
    fin: toMin(c.hora_fin),
  }))
  bloquesCitas.sort((a, b) => a.inicio - b.inicio)

  // Para HOY se descartan los horarios que ya pasaron.
  const calculados = calcularSlotsDelDia({
    jornadas,
    ocupados: bloquesCitas,
    duracion: duracionMinutos,
    paso: tiempoDescanso,
    desdeMin: fecha === hoyStr ? ahoraEnMinutos() : undefined,
  })

  const slots: Slot[] = calculados.map((c) => ({
    horaInicio: toTime(c.inicio),
    horaFin: toTime(c.fin),
  }))

  return slots
}