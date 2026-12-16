// src/app/actions/reagendar-cita.ts
'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { getFechasDisponibles, getSlotsDisponibles } from '@/services/disponibilidad'
import { toMin, toTime } from '@/lib/disponibilidad-utils'
import {
  HORAS_MIN_PARA_REAGENDAR,
  instanteBogota,
  puedeReagendarCita,
} from '@/lib/citas/reglas'
import { hoyISO } from '@/lib/date-utils'
import { logger } from '@/lib/logger'
import { notificarAdminEvento } from '@/lib/push/admin-push'

// ============================================================
// Reagendar una cita (lado cliente).
//
// Antes el modal le pedía las horas a /api/disponibilidad, que en
// realidad devuelve FECHAS (no horas), por eso en pantalla salían
// "2026-12-13, 2026-12-14..." como si fueran horarios, y además esa
// ruta contaba la propia cita como ocupada. Ahora todo pasa por estas
// tres acciones, que:
//   - comprueban que la cita es del cliente con sesión,
//   - aplican la regla de las 12 horas (también acá en el servidor,
//     no solo en la pantalla),
//   - calculan fechas y horas con la MISMA lógica de la reserva
//     (getFechasDisponibles / getSlotsDisponibles), ignorando la
//     propia cita para que pueda moverla dentro del mismo día.
// ============================================================

const FECHA_REGEX = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/
const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/

export interface ReagendarResultado {
  ok: boolean
  error?: string
}

export interface FechasReagendarResultado extends ReagendarResultado {
  fechas?: string[]
}

export interface HorasReagendarResultado extends ReagendarResultado {
  horas?: string[]
}

interface CitaDelCliente {
  id: string
  cliente_id: string
  fecha: string
  hora_inicio: string
  hora_fin: string
  estado: string
}

type ContextoCita =
  | { ok: true; cita: CitaDelCliente; duracion: number; db: ReturnType<typeof createServiceRoleClient> }
  | { ok: false; error: string }

/** Verifica sesión + que la cita sea del cliente + que aún se pueda reagendar. */
async function cargarCitaReagendable(citaId: string): Promise<ContextoCita> {
  if (typeof citaId !== 'string' || citaId.length < 10) {
    return { ok: false, error: 'Cita inválida.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Debes iniciar sesión para reagendar.' }

  const db = createServiceRoleClient()

  const { data: cliente } = await db
    .from('clientes')
    .select('id')
    .eq('auth_user_id', user.id)
    .maybeSingle()
  if (!cliente) return { ok: false, error: 'No encontramos tu registro de cliente.' }

  const { data: cita } = await db
    .from('citas')
    .select('id, cliente_id, fecha, hora_inicio, hora_fin, estado')
    .eq('id', citaId)
    .eq('cliente_id', cliente.id)
    .maybeSingle()
  if (!cita) return { ok: false, error: 'No tienes permiso para reagendar esta cita.' }

  if (cita.estado !== 'pendiente' && cita.estado !== 'confirmada') {
    return { ok: false, error: 'Solo se pueden reagendar citas pendientes o confirmadas.' }
  }

  if (!puedeReagendarCita(cita.fecha, cita.hora_inicio)) {
    return {
      ok: false,
      error: `Ya no puedes reagendar esta cita: solo se puede hasta ${HORAS_MIN_PARA_REAGENDAR} horas antes de la hora de inicio.`,
    }
  }

  // La duración se toma de la propia cita (hora_fin - hora_inicio): es
  // exactamente el espacio que ocupa hoy y el que debe caber en el nuevo horario.
  const duracion = toMin(cita.hora_fin) - toMin(cita.hora_inicio)
  if (!duracion || duracion < 1) {
    return { ok: false, error: 'No pudimos calcular la duración de tu cita.' }
  }

  return { ok: true, cita: cita as CitaDelCliente, duracion, db }
}

// ── 1. Días con horarios libres ───────────────────────────────
export async function accionFechasParaReagendar(citaId: string): Promise<FechasReagendarResultado> {
  try {
    const ctx = await cargarCitaReagendable(citaId)
    if (!ctx.ok) return { ok: false, error: ctx.error }

    const fechas = await getFechasDisponibles(ctx.duracion, 60, ctx.cita.id)
    return { ok: true, fechas }
  } catch (e) {
    logger.error('[accionFechasParaReagendar]', e)
    return { ok: false, error: 'No pudimos cargar los días disponibles. Intenta de nuevo.' }
  }
}

// ── 2. Horas libres de un día ─────────────────────────────────
export async function accionHorasParaReagendar(
  citaId: string,
  fecha: string,
): Promise<HorasReagendarResultado> {
  try {
    if (!FECHA_REGEX.test(fecha)) return { ok: false, error: 'Fecha inválida.' }

    const ctx = await cargarCitaReagendable(citaId)
    if (!ctx.ok) return { ok: false, error: ctx.error }

    const slots = await getSlotsDisponibles(fecha, ctx.duracion, ctx.cita.id)
    return { ok: true, horas: slots.map((s) => s.horaInicio) }
  } catch (e) {
    logger.error('[accionHorasParaReagendar]', e)
    return { ok: false, error: 'No pudimos cargar los horarios. Intenta de nuevo.' }
  }
}

// ── 3. Reagendar ──────────────────────────────────────────────
export async function accionReagendarCita(
  citaId: string,
  nuevaFecha: string,
  nuevaHoraInicio: string,
): Promise<ReagendarResultado> {
  try {
    if (!FECHA_REGEX.test(nuevaFecha) || !HORA_REGEX.test(nuevaHoraInicio)) {
      return { ok: false, error: 'Fecha u hora inválida.' }
    }

    const ctx = await cargarCitaReagendable(citaId)
    if (!ctx.ok) return { ok: false, error: ctx.error }
    const { cita, duracion, db } = ctx

    if (nuevaFecha < hoyISO()) {
      return { ok: false, error: 'No puedes reagendar a una fecha pasada.' }
    }

    // Mismo horario que ya tiene: no hay nada que cambiar.
    if (nuevaFecha === cita.fecha && nuevaHoraInicio === cita.hora_inicio.slice(0, 5)) {
      return { ok: false, error: 'Elegiste el mismo horario que ya tienes. Escoge otro.' }
    }

    // El horario debe seguir libre (se vuelve a validar acá, no se confía en la pantalla).
    const slots = await getSlotsDisponibles(nuevaFecha, duracion, cita.id)
    if (!slots.some((s) => s.horaInicio === nuevaHoraInicio)) {
      return {
        ok: false,
        error: 'Ese horario ya no está disponible. Por favor elige otro.',
      }
    }

    const nuevaHoraFin = toTime(toMin(nuevaHoraInicio) + duracion)

    const { error: errorUpdate } = await db
      .from('citas')
      .update({
        fecha: nuevaFecha,
        hora_inicio: nuevaHoraInicio,
        hora_fin: nuevaHoraFin,
        // Reagendar mantiene la cita confirmada: ni el cliente ni el
        // admin deben volver a confirmarla.
        estado: 'confirmada',
      })
      .eq('id', cita.id)
      .eq('cliente_id', cita.cliente_id)

    if (errorUpdate) {
      logger.error('[accionReagendarCita] Error UPDATE cita:', errorUpdate.message, errorUpdate.code)
      const esConflicto =
        errorUpdate.code === '23P01' || errorUpdate.message?.toLowerCase().includes('ya existe una cita')
      return {
        ok: false,
        error: esConflicto
          ? 'Justo se ocupó ese horario. Por favor elige otro.'
          : 'No pudimos reagendar tu cita. Intenta de nuevo.',
      }
    }

    // ── Avisos (nunca bloquean el reagendamiento) ──────────────
    const { error: errorNotif } = await db.from('notificaciones').insert({
      cita_id: cita.id,
      cliente_id: cita.cliente_id,
      tipo: 'reagendamiento_cita',
      canal: 'whatsapp',
      destinatario: 'cliente',
      enviado: false,
      fecha_programada: new Date().toISOString(),
    })
    if (errorNotif) {
      logger.error('[accionReagendarCita] No se pudo registrar la notificación:', cita.id, errorNotif.message)
    }

    // Aviso al ADMIN: antes el reagendamiento solo dejaba una fila para el
    // cliente, así que a la administradora no le aparecía nada en la campanita.
    // Ahora se registra para el admin y se le manda el push al celular desde el
    // servidor (antes dependía de una llamada suelta del navegador del cliente).
    try {
      const { error: errorAviso } = await db.from('notificaciones').insert({
        cita_id: cita.id,
        cliente_id: cita.cliente_id,
        tipo: 'reagendamiento_cita',
        canal: 'whatsapp',
        destinatario: 'admin',
        enviado: false,
        fecha_programada: new Date().toISOString(),
      })
      if (errorAviso) {
        logger.error('[accionReagendarCita] No se pudo registrar el aviso al admin:', cita.id, errorAviso.message)
      }

      const { data: cli } = await db.from('clientes').select('nombre').eq('id', cita.cliente_id).maybeSingle()
      const nombre = (cli?.nombre as string | undefined) ?? 'Un cliente'
      const dia = new Date(`${nuevaFecha}T12:00:00Z`).toLocaleDateString('es-CO', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
      await notificarAdminEvento({
        titulo: 'Cita reagendada',
        cuerpo: `${nombre} movió su cita · ahora ${dia} a las ${nuevaHoraInicio}`,
        url: `/admin/citas/${cita.id}`,
        tag: `reagendada-${cita.id}-${nuevaFecha}-${nuevaHoraInicio}`,
      })
    } catch (e) {
      logger.error('[accionReagendarCita] No se pudo avisar al admin:', cita.id, e)
    }

    // El recordatorio de 24 h se programó para la fecha ANTERIOR: se borra el
    // que no se ha enviado y se programa de nuevo para el horario nuevo.
    try {
      await db
        .from('notificaciones')
        .delete()
        .eq('cita_id', cita.id)
        .eq('tipo', 'recordatorio_24_horas')
        .eq('enviado', false)

      const momento24h = instanteBogota(nuevaFecha, nuevaHoraInicio).getTime() - 24 * 60 * 60 * 1000
      if (momento24h > Date.now()) {
        await db.from('notificaciones').insert({
          cliente_id: cita.cliente_id,
          cita_id: cita.id,
          tipo: 'recordatorio_24_horas',
          canal: 'whatsapp',
          destinatario: 'cliente',
          fecha_programada: new Date(momento24h).toISOString(),
          enviado: false,
        })
      }
    } catch (e) {
      logger.error('[accionReagendarCita] No se pudo reprogramar el recordatorio:', cita.id, e)
    }

    return { ok: true }
  } catch (e) {
    logger.error('[accionReagendarCita]', e)
    return { ok: false, error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}
