// src/app/actions/autocompletar-citas.ts
'use server'

import { autocompletarCitasVencidas } from '@/services/agenda-admin'

// ============================================================
// Server Action: pasa a "completada" toda cita agendada cuya
// hora de fin ya pasó.
//
// Antes esto solo corría cuando el admin abría su panel, así que
// el cliente veía su cita como "Confirmada" mucho después de
// haberla tenido. Ahora "Mis citas" la llama al cargar.
//
// Es inofensiva si la llama cualquiera: solo completa citas que
// ya terminaron (si el cliente no llegó, él o el admin la pasan
// a "No asistió" a mano).
// ============================================================

export async function actionAutocompletarCitasVencidas(): Promise<void> {
  await autocompletarCitasVencidas()
}
