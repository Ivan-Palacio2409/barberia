// src/app/actions/admin-calendario.ts
'use server'

import { revalidatePath } from 'next/cache'
import { crearCitaManual, getCitasByRango } from '@/services/calendario'
import type { CitaCalendario, NuevaCitaManualInput } from '@/types'

// ============================================================
// src/app/actions/admin-calendario.ts — Fase 18
// Server Actions para el calendario administrativo.
// ============================================================

export async function actionCrearCitaManual(
  input: NuevaCitaManualInput
): Promise<{ citaId?: string; error?: string }> {
  try {
    const citaId = await crearCitaManual(input)
    revalidatePath('/admin/calendario')
    revalidatePath('/admin')
    return { citaId }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error al crear la cita.' }
  }
}

// Carga bajo demanda de un rango de citas: el calendario trae al abrir
// "mes anterior + 2 meses siguientes"; al navegar más lejos pide acá el
// resto (antes, pasado ese rango el calendario se veía vacío aunque
// hubiera citas). La autorización la resuelve RLS con la sesión.
export async function actionGetCitasRango(
  desde: string,
  hasta: string
): Promise<{ citas?: CitaCalendario[]; error?: string }> {
  const formato = /^\d{4}-\d{2}-\d{2}$/
  if (!formato.test(desde) || !formato.test(hasta) || desde > hasta) {
    return { error: 'Rango de fechas inválido.' }
  }
  try {
    const citas = await getCitasByRango(desde, hasta)
    return { citas }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error al cargar las citas.' }
  }
}