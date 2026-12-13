// src/lib/citas/reglas.ts
// ============================================================
// Reglas de negocio de las citas del CLIENTE (funciones puras, sin
// acceso a base de datos: se pueden importar tanto desde Client
// Components como desde Server Actions).
//
//  1. Reagendar: solo se puede hasta HORAS_MIN_PARA_REAGENDAR horas
//     antes de la hora de inicio de la cita. Con menos de 12 horas
//     ya no se puede reagendar.
//
//  2. Reseña: solo se puede dejar sobre una cita COMPLETADA y hasta
//     DIAS_LIMITE_RESENA días después de que terminó. Pasado ese
//     plazo la reseña "caduca" y ya no se puede escribir.
//
// Si cambias alguno de estos números, cambia también el valor en
// supabase/migrations/045_reagendar_12h_y_plazo_resena.sql (la base
// de datos repite la regla como segunda capa de seguridad).
//
// Colombia no tiene horario de verano, así que Bogotá es siempre UTC-5
// y es seguro armar las fechas con el sufijo fijo "-05:00" (así el
// cálculo da lo mismo en el navegador y en el servidor de Vercel, que
// corre en UTC).
// ============================================================

export const HORAS_MIN_PARA_REAGENDAR = 12
export const DIAS_LIMITE_RESENA = 3

const MS_HORA = 60 * 60 * 1000
const MS_DIA = 24 * MS_HORA

/** Convierte fecha "YYYY-MM-DD" + hora "HH:MM" o "HH:MM:SS" en un instante real (hora de Bogotá). */
export function instanteBogota(fecha: string, hora: string): Date {
  const hhmm = hora.slice(0, 5)
  return new Date(`${fecha}T${hhmm}:00-05:00`)
}

/** Horas que faltan para que empiece la cita (negativo si ya empezó). */
export function horasParaInicio(
  fecha: string,
  horaInicio: string,
  ahora: Date = new Date(),
): number {
  return (instanteBogota(fecha, horaInicio).getTime() - ahora.getTime()) / MS_HORA
}

/** ¿Todavía se puede reagendar? (faltan al menos 12 horas para la cita) */
export function puedeReagendarCita(
  fecha: string,
  horaInicio: string,
  ahora: Date = new Date(),
): boolean {
  return horasParaInicio(fecha, horaInicio, ahora) >= HORAS_MIN_PARA_REAGENDAR
}

/** Instante límite para dejar la reseña (fin de la cita + DIAS_LIMITE_RESENA días). */
export function limiteResena(fecha: string, horaFin: string): Date {
  return new Date(instanteBogota(fecha, horaFin).getTime() + DIAS_LIMITE_RESENA * MS_DIA)
}

/** ¿Sigue vigente el plazo para dejar reseña de esta cita? */
export function dentroPlazoResena(
  fecha: string,
  horaFin: string,
  ahora: Date = new Date(),
): boolean {
  return ahora.getTime() <= limiteResena(fecha, horaFin).getTime()
}

/** Texto legible del límite, ej. "jueves 17 de diciembre". */
export function limiteResenaLegible(fecha: string, horaFin: string): string {
  return limiteResena(fecha, horaFin).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Bogota',
  })
}

/** "14:30" o "14:30:00" -> "2:30 pm" */
export function formatearHora12(hora: string): string {
  const [h, m] = hora.slice(0, 5).split(':')
  const hNum = parseInt(h, 10)
  const ampm = hNum >= 12 ? 'pm' : 'am'
  const h12 = hNum % 12 || 12
  return `${h12}:${m} ${ampm}`
}
