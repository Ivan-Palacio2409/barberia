// src/lib/horario-atencion.ts
import type { HorarioTrabajo } from '@/types'

// ============================================================
// Convierte los bloques de horarios_trabajo (lo que el admin
// configura en /admin/horarios) en filas listas para mostrar en
// el sitio público: "Lunes a viernes — 8:00 am – 6:00 pm".
//
// - Soporta jornada partida (bloque mañana + bloque tarde).
// - Agrupa días seguidos con el mismo horario.
// - Los días sin bloques activos se muestran como "Cerrado".
// ============================================================

export interface FilaHorarioAtencion {
  dia: string
  hora: string
}

// Orden de presentación: lunes primero, domingo al final.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]

const NOMBRE_DIA: Record<number, string> = {
  0: 'Domingo',
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
}

// Cuando un día va solo se usa el plural ("Sábados", "Domingos").
const NOMBRE_DIA_SOLO: Record<number, string> = {
  0: 'Domingos',
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábados',
}

/** "13:00:00" -> "1:00 pm"; 12:00 en punto -> "12:00 m". */
export function formatearHoraAtencion(hora: string): string {
  const [hh, mm] = hora.slice(0, 5).split(':').map(Number)
  if (hh === 12 && mm === 0) return '12:00 m'
  const sufijo = hh >= 12 ? 'pm' : 'am'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${h12}:${String(mm).padStart(2, '0')} ${sufijo}`
}

function textoDia(bloques: HorarioTrabajo[]): string {
  const activos = bloques
    .filter((b) => b.activo)
    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))

  if (activos.length === 0) return 'Cerrado'

  // Si un bloque empieza justo cuando termina el anterior se unen
  // (ej. 8:00–12:00 + 12:00–6:00 => 8:00–6:00).
  const tramos: { inicio: string; fin: string }[] = []
  for (const b of activos) {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && b.hora_inicio.slice(0, 5) <= ultimo.fin.slice(0, 5)) {
      if (b.hora_fin.slice(0, 5) > ultimo.fin.slice(0, 5)) ultimo.fin = b.hora_fin
    } else {
      tramos.push({ inicio: b.hora_inicio, fin: b.hora_fin })
    }
  }

  return tramos
    .map((t) => `${formatearHoraAtencion(t.inicio)} – ${formatearHoraAtencion(t.fin)}`)
    .join(' · ')
}

function etiquetaRacha(dias: number[]): string {
  if (dias.length === 1) return NOMBRE_DIA_SOLO[dias[0]]
  const primero = NOMBRE_DIA[dias[0]]
  const ultimo = NOMBRE_DIA[dias[dias.length - 1]].toLowerCase()
  return dias.length === 2 ? `${primero} y ${ultimo}` : `${primero} a ${ultimo}`
}

export function armarHorarioAtencion(horarios: HorarioTrabajo[]): FilaHorarioAtencion[] {
  const porDia = new Map<number, HorarioTrabajo[]>()
  for (const h of horarios) {
    porDia.set(h.dia_semana, [...(porDia.get(h.dia_semana) ?? []), h])
  }

  const dias = ORDEN_DIAS.map((d) => ({ dia: d, texto: textoDia(porDia.get(d) ?? []) }))

  const filas: FilaHorarioAtencion[] = []
  let racha: number[] = []
  let textoRacha = ''

  const cerrarRacha = () => {
    if (racha.length > 0) filas.push({ dia: etiquetaRacha(racha), hora: textoRacha })
    racha = []
  }

  for (const d of dias) {
    if (racha.length > 0 && d.texto === textoRacha) {
      racha.push(d.dia)
    } else {
      cerrarRacha()
      racha = [d.dia]
      textoRacha = d.texto
    }
  }
  cerrarRacha()

  return filas
}
