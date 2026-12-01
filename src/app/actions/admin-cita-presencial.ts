// src/app/actions/admin-cita-presencial.ts
'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { getFechasDisponibles, getSlotsDisponibles } from '@/services/disponibilidad'
import { logger } from '@/lib/logger'

// ============================================================
// Cita presencial: el cliente le avisó al barbero en persona y el admin
// la agenda desde Citas → "Agregar". Pide nombre, correo (opcional),
// fecha disponible y hora disponible. Usa el servicio activo (Corte) para
// la duración y el precio, y re-valida el horario en el servidor.
// ============================================================

export interface ServicioPresencial {
  id: string
  nombre: string
  duracion_minutos: number
  precio: number
}

interface ClienteDB {
  from: ReturnType<typeof createServiceRoleClient>['from']
}

/** Cliente con permisos de escritura: service role y, si falta, la sesión del admin (RLS). */
async function clienteEscritura(): Promise<ClienteDB> {
  try {
    return createServiceRoleClient()
  } catch {
    return (await createClient()) as unknown as ClienteDB
  }
}

async function servicioActivo(): Promise<ServicioPresencial | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('servicios')
    .select('id, nombre, duracion_minutos, precio')
    .eq('activo', true)
    .order('nombre')
    .limit(1)
    .maybeSingle()
  if (!data) return null
  return {
    id: data.id as string,
    nombre: (data.nombre as string) ?? 'Servicio',
    duracion_minutos: Number(data.duracion_minutos ?? 30),
    precio: Number(data.precio ?? 0),
  }
}

/** Servicio activo + fechas con horas libres (para llenar el selector de fecha). */
export async function actionDisponibilidadPresencial(): Promise<{
  servicio?: ServicioPresencial
  fechas?: string[]
  error?: string
}> {
  const guard = await requireAdmin()
  if (!guard.ok) return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }

  try {
    const servicio = await servicioActivo()
    if (!servicio) return { error: 'No hay un servicio activo. Actívalo en Servicios.' }
    const fechas = await getFechasDisponibles(servicio.duracion_minutos)
    return { servicio, fechas }
  } catch (e) {
    logger.error('[actionDisponibilidadPresencial]', e)
    return { error: 'No se pudo cargar la disponibilidad. Intenta de nuevo.' }
  }
}

/** Horas libres de una fecha (para llenar el selector de hora). */
export async function actionSlotsPresencial(
  fecha: string
): Promise<{ horas?: string[]; error?: string }> {
  const guard = await requireAdmin()
  if (!guard.ok) return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: 'Fecha inválida.' }

  try {
    const servicio = await servicioActivo()
    if (!servicio) return { error: 'No hay un servicio activo.' }
    const slots = await getSlotsDisponibles(fecha, servicio.duracion_minutos)
    return { horas: slots.map((s) => s.horaInicio) }
  } catch (e) {
    logger.error('[actionSlotsPresencial]', e)
    return { error: 'No se pudieron cargar las horas. Intenta de nuevo.' }
  }
}

export interface CitaPresencialInput {
  nombre: string
  email?: string
  fecha: string
  hora: string // HH:MM
}

export async function actionCrearCitaPresencial(
  input: CitaPresencialInput
): Promise<{ citaId?: string; error?: string }> {
  const guard = await requireAdmin()
  if (!guard.ok) return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }

  const nombre = input.nombre.trim().replace(/\s+/g, ' ')
  const email = (input.email ?? '').trim().toLowerCase()

  if (nombre.length < 2) return { error: 'Escribe el nombre del cliente.' }
  if (nombre.length > 100) return { error: 'El nombre es demasiado largo.' }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'El correo no es válido (puedes dejarlo vacío).' }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha)) return { error: 'Elige una fecha.' }
  if (!/^\d{2}:\d{2}$/.test(input.hora)) return { error: 'Elige una hora.' }

  try {
    const servicio = await servicioActivo()
    if (!servicio) return { error: 'No hay un servicio activo. Actívalo en Servicios.' }

    // Re-validar: otra persona pudo reservar esa hora mientras el admin llenaba el formulario.
    const slots = await getSlotsDisponibles(input.fecha, servicio.duracion_minutos)
    if (!slots.some((s) => s.horaInicio === input.hora)) {
      return { error: 'Esa hora ya no está disponible. Elige otra.' }
    }
    const horaFin = slots.find((s) => s.horaInicio === input.hora)!.horaFin

    const db = await clienteEscritura()

    // Cliente: si el correo ya existe se reutiliza; si no, se crea uno sin cuenta.
    let clienteId: string | null = null
    if (email) {
      const { data: existente } = await db
        .from('clientes')
        .select('id')
        .eq('email', email)
        .limit(1)
        .maybeSingle()
      clienteId = (existente?.id as string | undefined) ?? null
    }

    if (!clienteId) {
      const { data: nuevo, error: errCliente } = await db
        .from('clientes')
        .insert({
          auth_user_id: null,
          nombre,
          telefono: '', // la columna es obligatoria; el cliente presencial no deja teléfono
          email: email || null,
        })
        .select('id')
        .single()
      if (errCliente || !nuevo) {
        logger.error('[actionCrearCitaPresencial] cliente:', errCliente?.message)
        return { error: 'No se pudo guardar el cliente. Intenta de nuevo.' }
      }
      clienteId = nuevo.id as string
    }

    const { data: cita, error: errCita } = await db
      .from('citas')
      .insert({
        cliente_id: clienteId,
        fecha: input.fecha,
        hora_inicio: `${input.hora}:00`,
        hora_fin: `${horaFin}:00`,
        estado: 'confirmada',
        precio_total: servicio.precio,
        notas: 'Cita agregada por el administrador (cliente presencial)',
      })
      .select('id')
      .single()

    if (errCita || !cita) {
      const choque = (errCita?.message ?? '').toLowerCase().includes('horario')
      logger.error('[actionCrearCitaPresencial] cita:', errCita?.message)
      return {
        error: choque
          ? 'Ya existe una cita en ese horario. Elige otra hora.'
          : 'No se pudo crear la cita. Intenta de nuevo.',
      }
    }

    const { error: errServicio } = await db
      .from('cita_servicios')
      .insert({ cita_id: cita.id, servicio_id: servicio.id })
    if (errServicio) {
      // Sin servicio la cita queda incompleta: se deshace para no dejar basura.
      await db.from('citas').delete().eq('id', cita.id)
      logger.error('[actionCrearCitaPresencial] cita_servicios:', errServicio.message)
      return { error: 'No se pudo asociar el servicio. Intenta de nuevo.' }
    }

    revalidatePath('/admin/citas')
    revalidatePath('/admin')
    revalidatePath('/admin/calendario')
    return { citaId: cita.id as string }
  } catch (e) {
    logger.error('[actionCrearCitaPresencial] error inesperado:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}
