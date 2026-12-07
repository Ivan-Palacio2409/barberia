// src/lib/push/avisar-admin.ts
// ============================================================
// Cliente (navegador): pide al servidor que mande el push al celular del
// admin. Nunca lanza ni bloquea: si falla, la reserva/cancelación sigue igual.
// ============================================================

export type EventoAdminPush = 'cita_cancelada' | 'cita_reagendada' | 'nueva_resena'

export function avisarAdminPush(evento: EventoAdminPush, citaId?: string): void {
  try {
    void fetch('/api/push/admin-evento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true, // sigue aunque la pantalla cambie enseguida
      body: JSON.stringify({ evento, citaId }),
    }).catch(() => {})
  } catch {
    /* el aviso es opcional */
  }
}
