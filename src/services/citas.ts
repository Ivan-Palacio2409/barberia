// src/services/citas.ts
import { createClient } from '@/lib/supabase/client'
import { avisarClienteCitaModificada } from '@/lib/push/avisar-cliente'
import type { Cita, CitaServicio, EstiloReferencia, EstadoCita } from '@/types'
import { logger } from '@/lib/logger'
import { toMin, toTime, calcularSlotsDelDia, type Jornada } from '@/lib/disponibilidad-utils'
import { hoyISO, horaActualISO } from '@/lib/date-utils'

// ============================================================
// SERVICIO: citas
// CRUD de citas, gestión de servicios asociados (tabla puente
// cita_servicios) y de las imágenes de referencia adjuntas.
// ============================================================

const SELECT_CITA_COMPLETA = `
  *,
  cliente:clientes(*),
  cita_servicios(servicio:servicios(*)),
  estilos_referencia(*)
`

export async function getCitasByCliente(clienteId: string): Promise<Cita[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .select(SELECT_CITA_COMPLETA)
    .eq('cliente_id', clienteId)
    .order('fecha', { ascending: false })

  if (error) {
    logger.error('Error al obtener las citas del cliente:', error.message)
    return []
  }

  return data as unknown as Cita[]
}

export async function getCitasPorFecha(fecha: string): Promise<Cita[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .select(SELECT_CITA_COMPLETA)
    .eq('fecha', fecha)
    .neq('estado', 'cancelada')
    .order('hora_inicio', { ascending: true })

  if (error) {
    logger.error('Error al obtener las citas del día:', error.message)
    return []
  }

  return data as unknown as Cita[]
}

export async function getCitaById(id: string): Promise<Cita | null> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .select(SELECT_CITA_COMPLETA)
    .eq('id', id)
    .single()

  if (error) {
    logger.error('Error al obtener la cita:', error.message)
    return null
  }

  return data as unknown as Cita
}

export async function actualizarEstadoCita(
  id: string,
  estado: EstadoCita
): Promise<Cita | null> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .update({ estado })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    logger.error('Error al actualizar el estado de la cita:', error.message)
    return null
  }

  return data as Cita
}

// ── Asistencia post-cita ──────────────────────────────────────
// Se llama cuando ya pasó la hora estimada de fin de la cita y el
// cliente o el admin confirman si hubo asistencia. Si asistió, se
// programa de inmediato la solicitud de reseña.
export async function marcarAsistencia(
  citaId: string,
  clienteId: string,
  asistio: boolean,
  confirmadoPor: 'cliente' | 'admin'
): Promise<Cita | null> {
  const supabase = createClient()

  const nuevoEstado: EstadoCita = asistio ? 'completada' : 'no_asistio'

  const { data, error } = await supabase
    .from('citas')
    .update({
      estado: nuevoEstado,
      asistio,
      asistencia_confirmada_por: confirmadoPor,
      asistencia_confirmada_at: new Date().toISOString(),
    })
    .eq('id', citaId)
    .select()
    .single()

  if (error) {
    logger.error('Error al registrar asistencia:', error.message)
    return null
  }

  if (asistio) {
    const { error: errorNotif } = await supabase.from('notificaciones').insert({
      cliente_id: clienteId,
      cita_id: citaId,
      tipo: 'solicitud_resena',
      canal: 'whatsapp',
      destinatario: 'cliente',
      fecha_programada: new Date().toISOString(),
      enviado: false,
    })

    if (errorNotif) {
      logger.error('No se pudo programar la solicitud de reseña:', errorNotif.message)
    } else {
      await supabase
        .from('citas')
        .update({ resena_solicitada: true, resena_solicitada_at: new Date().toISOString() })
        .eq('id', citaId)
    }
  }

  return data as Cita
}

// Grilla de horas de inicio para reagendar (ayuda al admin).
// Usa el MISMO intervalo (configuracion_negocio.tiempo_descanso_min) y las
// mismas jornadas que la reserva del cliente, así las horas ofrecidas son
// siempre las que el negocio configuró (ej. cada 20 o 30 min).
export interface OpcionHoraReagendar {
  hora: string // "HH:MM"
  libre: boolean
}

export interface GrillaReagendar {
  paso: number
  opciones: OpcionHoraReagendar[]
  // true si el día está bloqueado o no tiene jornada configurada
  sinHorario: boolean
}

export async function getGrillaReagendar(
  fecha: string,
  duracionMin: number,
  excluirCitaId: string
): Promise<GrillaReagendar> {
  const supabase = createClient()
  const diaSemana = new Date(fecha + 'T12:00:00').getDay()

  const [horarios, especiales, bloqueados, citas, config] = await Promise.all([
    supabase.from('horarios_trabajo').select('hora_inicio, hora_fin').eq('dia_semana', diaSemana).eq('activo', true),
    supabase.from('horarios_especiales').select('*').eq('fecha', fecha),
    supabase.from('dias_bloqueados').select('fecha').eq('fecha', fecha),
    supabase
      .from('citas')
      .select('hora_inicio, hora_fin')
      .eq('fecha', fecha)
      .neq('id', excluirCitaId)
      .not('estado', 'in', '(cancelada,no_asistio)'),
    supabase.from('configuracion_negocio').select('tiempo_descanso_min').limit(1).maybeSingle(),
  ])

  const errorBase = horarios.error ?? especiales.error ?? bloqueados.error ?? citas.error
  if (errorBase) {
    logger.error('Error al cargar la grilla de reagendar:', errorBase.message)
    throw errorBase
  }

  const pasoConfig = Number(
    (config.data as { tiempo_descanso_min?: number | null } | null)?.tiempo_descanso_min ?? 0
  )
  const paso: number = pasoConfig > 0 ? pasoConfig : 15

  type FilaHorario = { hora_inicio: string; hora_fin: string; activo?: boolean }
  const especial = (especiales.data as FilaHorario[] | null)?.[0]
  let jornadas: Jornada[] = []
  if (bloqueados.data && bloqueados.data.length > 0) {
    jornadas = []
  } else if (especial) {
    if (especial.activo !== false) {
      jornadas = [{ inicio: toMin(especial.hora_inicio), fin: toMin(especial.hora_fin) }]
    }
  } else {
    jornadas = ((horarios.data ?? []) as FilaHorario[]).map((h) => ({ inicio: toMin(h.hora_inicio), fin: toMin(h.hora_fin) }))
  }

  if (jornadas.length === 0) return { paso, opciones: [], sinHorario: true }

  // Si es hoy, se descartan las horas que ya pasaron.
  const desdeMin = fecha === hoyISO() ? toMin(horaActualISO()) % (24 * 60) : undefined
  const ocupados = ((citas.data ?? []) as FilaHorario[]).map((c) => ({ inicio: toMin(c.hora_inicio), fin: toMin(c.hora_fin) }))

  const todas = calcularSlotsDelDia({ jornadas, ocupados: [], duracion: duracionMin, paso, desdeMin })
  const libres = new Set(calcularSlotsDelDia({ jornadas, ocupados, duracion: duracionMin, paso, desdeMin }).map((x) => x.inicio))

  return {
    paso,
    sinHorario: false,
    opciones: todas.map((x) => ({ hora: toTime(x.inicio), libre: libres.has(x.inicio) })),
  }
}

// Busca si el horario propuesto choca con otra cita activa del mismo día.
// Dos citas chocan cuando inicio < fin_otra Y fin > inicio_otra.
// La cita que se está reagendando se excluye (no choca consigo misma).
// Devuelve la cita que choca, o null si el cupo está libre.
export async function buscarConflictoCita(
  fecha: string,
  hora_inicio: string,
  hora_fin: string,
  excluirCitaId: string
): Promise<{ hora_inicio: string; hora_fin: string } | null> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .select('hora_inicio, hora_fin')
    .eq('fecha', fecha)
    .neq('id', excluirCitaId)
    .not('estado', 'in', '(cancelada,no_asistio)')
    .lt('hora_inicio', hora_fin)
    .gt('hora_fin', hora_inicio)
    .limit(1)

  if (error) {
    logger.error('Error al verificar disponibilidad:', error.message)
    throw error
  }

  return data && data.length > 0 ? data[0] : null
}

export async function reprogramarCita(
  id: string,
  fecha: string,
  hora_inicio: string,
  hora_fin: string
): Promise<Cita | null> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .update({ fecha, hora_inicio, hora_fin })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    logger.error('Error al reprogramar la cita:', error.message)
    throw error
  }

  return data as Cita
}

export async function cancelarCita(id: string): Promise<Cita | null> {
  return actualizarEstadoCita(id, 'cancelada')
}

// ── Cancelar cita desde el admin (H5) ──────────────────────────
// A diferencia de actualizarEstadoCita() (genérica, sin notificar),
// esta función SÍ notifica al cliente por WhatsApp de que su cita
// fue cancelada por el negocio. Se usa desde el panel de
// administración en vez de cancelarCita()/actualizarEstadoCita().
export async function cancelarCitaAdmin(id: string, clienteId: string): Promise<Cita | null> {
  const cita = await actualizarEstadoCita(id, 'cancelada')
  if (!cita) return null

  const supabase = createClient()
  const { error } = await supabase.from('notificaciones').insert({
    cita_id: id,
    cliente_id: clienteId,
    tipo: 'cancelacion_cita',
    canal: 'whatsapp',
    destinatario: 'cliente',
    enviado: false,
    fecha_programada: new Date().toISOString(),
  })

  if (error) {
    logger.error('Error al registrar la notificación de cancelación (admin):', error.message)
  }

  // Además de la campanita, el cliente recibe el aviso en su celular.
  avisarClienteCitaModificada(id, 'cancelada')

  return cita
}

export async function getServiciosDeCita(citaId: string): Promise<CitaServicio[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('cita_servicios')
    .select('*, servicio:servicios(*)')
    .eq('cita_id', citaId)

  if (error) {
    logger.error('Error al obtener los servicios de la cita:', error.message)
    return []
  }

  return data as CitaServicio[]
}

export async function agregarEstiloReferencia(
  citaId: string,
  urlImagen: string
): Promise<EstiloReferencia | null> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('estilos_referencia')
    .insert({ cita_id: citaId, url_imagen: urlImagen })
    .select()
    .single()

  if (error) {
    logger.error('Error al agregar el diseño de referencia:', error.message)
    return null
  }

  return data as EstiloReferencia
}

export async function eliminarEstiloReferencia(id: string): Promise<boolean> {
  const supabase = createClient()

  const { error } = await supabase.from('estilos_referencia').delete().eq('id', id)

  if (error) {
    logger.error('Error al eliminar el diseño de referencia:', error.message)
    return false
  }

  return true
}