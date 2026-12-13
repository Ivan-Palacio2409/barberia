// src/services/horarios-ssr.ts
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { armarHorarioAtencion, type FilaHorarioAtencion } from '@/lib/horario-atencion'
import type { HorarioTrabajo } from '@/types'

// ============================================================
// Horario de atención para el sitio público (Footer y
// ContactSection, que son Server Components).
//
// Lee horarios_trabajo — la misma tabla que el admin edita en
// /admin/horarios — así lo que se ve en la web siempre coincide
// con lo que el admin configuró (ej. domingo de 8:00 am a
// 1:00 pm). La lectura es pública por RLS.
//
// Devuelve null si la consulta falla, para que la web no muestre
// un "Cerrado" falso por un error de red.
// ============================================================

export async function getHorarioAtencionPublico(): Promise<FilaHorarioAtencion[] | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('horarios_trabajo')
    .select('*')
    .eq('activo', true)

  if (error) {
    logger.error('Error al obtener el horario de atención:', error.message)
    return null
  }

  return armarHorarioAtencion((data ?? []) as HorarioTrabajo[])
}
