// src/lib/citas/index.ts
import { avisarAdminPush } from '@/lib/push/avisar-admin'
import { createClient } from '@/lib/supabase/client'
import type { CitaConServicios, EstadoCita, TipoNotificacion, CanalNotificacion } from '@/types'
import { logger } from '@/lib/logger'

// ============================================================
// Funciones de acceso a citas — Fase 13
// Se ejecutan en Client Components usando el cliente de browser.
// RLS en Supabase garantiza que cliente solo ve sus propias citas.
// ============================================================

// ── Obtener todas las citas del cliente autenticado ──────────
export async function getCitasByCliente(clienteId: string): Promise<CitaConServicios[]> {
  const supabase = createClient()

  const { data, error } = await supabase
    .from('citas')
    .select(`
      *,
      cita_servicios (
        id,
        servicio:servicios (
          id,
          nombre,
          precio,
          duracion_minutos,
          categoria_id
        )
      )
    `)
    .eq('cliente_id', clienteId)
    .order('fecha', { ascending: false })
    .order('hora_inicio', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as CitaConServicios[]
}

// ── Reagendar cita ───────────────────────────────────────────
// Ya NO se hace desde acá. Reagendar pasa por las acciones del servidor
// de src/app/actions/reagendar-cita.ts, que aplican la regla de las
// 12 horas, validan que el horario siga libre y ven la propia cita como
// no ocupada. (Antes esta función actualizaba la cita directo desde el
// navegador, sin ninguna de esas validaciones.)

// ── Cancelar cita ────────────────────────────────────────────
export async function cancelarCita(citaId: string, clienteId: string): Promise<void> {
  const supabase = createClient()

  const { data: cita, error: fetchError } = await supabase
    .from('citas')
    .select('id, cliente_id, estado')
    .eq('id', citaId)
    .eq('cliente_id', clienteId)
    .maybeSingle()

  if (fetchError || !cita) {
    throw new Error('No tienes permiso para cancelar esta cita.')
  }

  if (cita.estado === 'cancelada') {
    throw new Error('La cita ya está cancelada.')
  }

  if (cita.estado === 'completada') {
    throw new Error('No se puede cancelar una cita completada.')
  }

  const { error: updateError } = await supabase
    .from('citas')
    .update({ estado: 'cancelada' as EstadoCita })
    .eq('id', citaId)
    .eq('cliente_id', clienteId)

  if (updateError) throw new Error(updateError.message)

  // Insertar notificación de cancelación — al cliente y al admin,
  // solo por WhatsApp (sin email configurado en este proyecto).
  await insertarNotificacion(citaId, clienteId, 'cancelacion_cita', 'whatsapp', 'cliente')
  await insertarNotificacion(citaId, clienteId, 'cancelacion_cita', 'whatsapp', 'admin')
  avisarAdminPush('cita_cancelada', citaId)
}

// NOTA: getHorariosDisponibles() se eliminó. Llamaba a /api/disponibilidad,
// que devuelve FECHAS disponibles (no horas), y por eso el modal de reagendar
// mostraba fechas como si fueran horarios. Las horas libres de un día salen
// ahora de accionHorasParaReagendar() (src/app/actions/reagendar-cita.ts).

// ── Helper: insertar notificación ───────────────────────────
async function insertarNotificacion(
  citaId: string,
  clienteId: string,
  tipo: TipoNotificacion,
  canal: CanalNotificacion,
  destinatario: 'cliente' | 'admin' = 'cliente'
): Promise<void> {
  const supabase = createClient()
  const { error } = await supabase.from('notificaciones').insert({
    cita_id: citaId,
    cliente_id: clienteId,
    tipo,
    canal,
    destinatario,
    enviado: false,
    fecha_programada: new Date().toISOString(),
  })
  // QA fase 30 (M3): antes el error se ignoraba por completo, sin
  // registro. No se relanza (para no bloquear la operación
  // principal: reagendar/cancelar la cita ya se hizo), pero ahora
  // queda logueado para poder detectar el problema.
  if (error) {
    logger.error('[insertarNotificacion] No se pudo registrar la notificación:', tipo, citaId, error.message)
  }
}