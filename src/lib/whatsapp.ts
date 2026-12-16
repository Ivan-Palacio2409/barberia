// src/lib/whatsapp.ts
// ============================================================
// Enlaces "click-to-chat" de WhatsApp (https://wa.me/...) con el
// mensaje ya escrito. Funciona en cliente y en servidor (sin
// dependencias de Next).
//
// POR QUÉ: los avisos automáticos (tabla `notificaciones`) solo se
// envían si hay credenciales de WhatsApp Cloud API Y un cron que
// llame a /api/notificaciones/procesar. Ninguna de las dos cosas
// existe hoy, así que esos avisos quedaban en "pendiente" y el
// cliente nunca recibía nada. Con click-to-chat la administradora
// abre el chat del cliente en su WhatsApp con el mensaje listo y
// solo le da "Enviar". No requiere API, tokens ni costo.
// ============================================================

const NOMBRE_NEGOCIO = 'BARBERÍA'

/**
 * Normaliza un teléfono a formato internacional sin "+" ni espacios,
 * que es lo que exige wa.me. Un celular colombiano de 10 dígitos
 * (ej. 3001234567) recibe el indicativo 57; si el número ya trae
 * indicativo (más de 10 dígitos) se respeta tal cual.
 * Devuelve null si no parece un número válido.
 */
export function normalizarTelefonoWhatsApp(telefono: string | null | undefined): string | null {
  if (!telefono) return null
  let digitos = telefono.replace(/\D/g, '')
  if (digitos.startsWith('00')) digitos = digitos.slice(2)
  if (digitos.length === 10) return `57${digitos}`
  if (digitos.length >= 11 && digitos.length <= 15) return digitos
  return null
}

/** Enlace que abre el chat con ese número y el texto precargado. null si el teléfono no sirve. */
export function construirEnlaceWhatsApp(
  telefono: string | null | undefined,
  mensaje: string
): string | null {
  const numero = normalizarTelefonoWhatsApp(telefono)
  if (!numero) return null
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}

/**
 * Mensaje que ya sale escrito cuando un visitante toca el botón de
 * WhatsApp del sitio: le llega a la administradora para que el
 * cliente solo tenga que darle "Enviar".
 */
export function mensajeContactoWeb(nombreNegocio?: string | null): string {
  const negocio = nombreNegocio?.trim() || NOMBRE_NEGOCIO
  return `Hola, te escribo desde la página web de ${negocio}. Me gustaría agendar una cita, ¿qué horarios tienen disponibles? ¡Gracias!`
}

// ── Formato de fecha / hora para los mensajes ────────────────
function fechaLarga(fechaISO: string): string {
  const d = new Date(`${fechaISO}T12:00:00`)
  const texto = d.toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function hora12(hora: string): string {
  const [hh, mm] = hora.slice(0, 5).split(':').map(Number)
  const sufijo = hh >= 12 ? 'p. m.' : 'a. m.'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${h12}:${String(mm).padStart(2, '0')} ${sufijo}`
}

function formatoCOP(valor: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(valor)
}

function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] || ''
}

interface DatosMensaje {
  nombre: string
  fecha: string // YYYY-MM-DD
  hora?: string | null // HH:mm o HH:mm:ss
  horaFin?: string | null
  servicios?: string[]
  precioTotal?: number | null
}

/** Mensaje cuando la cita ya quedó agendada y confirmada. */
export function mensajeCitaAgendada(d: DatosMensaje): string {
  const lineas = [
    `Hola ${primerNombre(d.nombre)}, te escribimos de ${NOMBRE_NEGOCIO}. ¡Buenas noticias! Se liberó un espacio y tu cita quedó *confirmada*:`,
    '',
    `📅 ${fechaLarga(d.fecha)}`,
  ]
  if (d.hora) {
    lineas.push(`🕐 ${hora12(d.hora)}${d.horaFin ? ` a ${hora12(d.horaFin)}` : ''}`)
  }
  if (d.servicios && d.servicios.length > 0) {
    lineas.push(`✂️ ${d.servicios.join(', ')}`)
  }
  if (d.precioTotal && d.precioTotal > 0) {
    lineas.push(`💵 Total estimado: ${formatoCOP(d.precioTotal)} (se paga en el local)`)
  }
  lineas.push('', 'Si no puedes asistir o necesitas cambiarla, avísanos por aquí. ¡Te esperamos!')
  return lineas.join('\n')
}

/**
 * Mensaje de confirmación genérico: la cita ya está agendada y se le
 * envía al cliente con los detalles (sirve también para reenviarla).
 */
export function mensajeCitaConfirmada(d: DatosMensaje): string {
  const lineas = [
    `Hola ${primerNombre(d.nombre)}, te escribimos de ${NOMBRE_NEGOCIO}. Tu cita quedó *confirmada*:`,
    '',
    `📅 ${fechaLarga(d.fecha)}`,
  ]
  if (d.hora) {
    lineas.push(`🕐 ${hora12(d.hora)}${d.horaFin ? ` a ${hora12(d.horaFin)}` : ''}`)
  }
  if (d.servicios && d.servicios.length > 0) {
    lineas.push(`✂️ ${d.servicios.join(', ')}`)
  }
  if (d.precioTotal && d.precioTotal > 0) {
    lineas.push(`💵 Total estimado: ${formatoCOP(d.precioTotal)} (se paga en el local)`)
  }
  lineas.push('', 'Si no puedes asistir o necesitas cambiarla, avísanos por aquí. ¡Te esperamos!')
  return lineas.join('\n')
}

/** Mensaje cuando la barbería cambió (reagendó) la cita del cliente. */
export function mensajeCitaReagendada(d: DatosMensaje): string {
  const lineas = [
    `Hola ${primerNombre(d.nombre)}, te escribimos de ${NOMBRE_NEGOCIO}. Reagendamos tu cita; ahora quedó así:`,
    '',
    `📅 ${fechaLarga(d.fecha)}`,
  ]
  if (d.hora) {
    lineas.push(`🕐 ${hora12(d.hora)}${d.horaFin ? ` a ${hora12(d.horaFin)}` : ''}`)
  }
  if (d.servicios && d.servicios.length > 0) {
    lineas.push(`✂️ ${d.servicios.join(', ')}`)
  }
  lineas.push('', 'Si este nuevo horario no te sirve, respóndenos por aquí y buscamos otro. ¡Gracias por tu comprensión!')
  return lineas.join('\n')
}

/** Mensaje cuando se liberó un cupo pero la cita aún NO está agendada. */
export function mensajeCupoDisponible(d: DatosMensaje): string {
  const cuando = d.hora
    ? `el ${fechaLarga(d.fecha)} a las ${hora12(d.hora)}`
    : `el ${fechaLarga(d.fecha)}`
  return [
    `Hola ${primerNombre(d.nombre)}, te escribimos de ${NOMBRE_NEGOCIO}. Se liberó un espacio para ${cuando}, que era lo que habías pedido.`,
    '',
    '¿Aún lo quieres? Respóndenos por aquí y te confirmamos la cita.',
  ].join('\n')
}