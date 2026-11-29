// src/lib/disponibilidad-utils.ts
// ============================================================
// src/lib/disponibilidad-utils.ts
// Auditoría enterprise: mismo problema que servicios-ssr.ts, pero
// al revés — estas son funciones PURAS (sin acceso a base de
// datos) que vivían en services/disponibilidad.ts junto a
// getSlotsDisponibles()/getFechasDisponibles(), que sí usan el
// cliente de servidor (next/headers). Varios Client Components del
// flujo de reserva (ReservaResumen.tsx, ReservaStep3Horario.tsx,
// ReservaStep6Confirmacion.tsx) solo necesitan formatFechaLarga(),
// pero al importarla desde services/disponibilidad.ts arrastraban
// next/headers al bundle de cliente y rompían el build de
// producción.
//
// services/disponibilidad.ts importa estas mismas funciones desde
// acá para su uso interno — no se duplicó lógica.
// ============================================================

/** Convierte "HH:MM" a minutos desde medianoche */
export function toMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** Convierte minutos a "HH:MM" */
export function toTime(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Devuelve el nombre de día en español abreviado para un ISO date.
 */
export function nombreDia(iso: string): string {
  const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
  const d = new Date(iso + 'T12:00:00')
  return dias[d.getDay()]
}

/**
 * Formatea ISO date a "D de Mes" en español.
 */
export function formatFechaLarga(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}


// ============================================================
// Cálculo de horarios libres de un día (función PURA).
//
// La usan getFechasDisponibles() (¿el día tiene al menos un horario
// libre?) y getSlotsDisponibles() (¿cuáles son esos horarios?). Antes
// cada una tenía su propia lógica y no coincidían: un día podía salir
// "disponible" en el calendario y no tener horarios, o al revés. Con una
// sola función, el calendario y la lista de horas siempre dicen lo mismo.
// ============================================================

export interface Jornada {
  inicio: number // minutos desde medianoche
  fin: number
}

export interface BloqueOcupado {
  inicio: number
  fin: number
}

export interface SlotCalculado {
  inicio: number
  fin: number
}

/**
 * Devuelve los horarios de inicio posibles de un día.
 *
 * - Un horario se genera cada `paso` minutos dentro de cada jornada y solo
 *   si la cita completa cabe en la jornada y no choca con otra cita.
 * - `desdeMin` (solo para HOY): descarta los horarios que ya pasaron. Se
 *   pasa la hora actual de Bogotá en minutos; un horario es válido solo si
 *   empieza DESPUÉS de esa hora.
 */
export function calcularSlotsDelDia(opts: {
  jornadas: Jornada[]
  ocupados: BloqueOcupado[]
  duracion: number
  paso: number
  desdeMin?: number
}): SlotCalculado[] {
  const { jornadas, ocupados, duracion, desdeMin } = opts
  // Un paso de 0 (o negativo) dejaba el while sin avanzar: bucle infinito.
  const paso = opts.paso > 0 ? opts.paso : 15

  const slots: SlotCalculado[] = []

  for (const jornada of jornadas) {
    let cursor = jornada.inicio

    while (cursor + duracion <= jornada.fin) {
      const fin = cursor + duracion
      const yaPaso = desdeMin !== undefined && cursor <= desdeMin
      const choca = ocupados.some((b) => cursor < b.fin && fin > b.inicio)

      if (!yaPaso && !choca) slots.push({ inicio: cursor, fin })

      cursor += paso
    }
  }

  return slots
}
