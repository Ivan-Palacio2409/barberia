// src/lib/push/avisar-cliente.ts
// ============================================================
// Navegador del ADMIN: pide al servidor que avise al CLIENTE (campanita
// + push al celular) de que su cita fue reagendada o cancelada por la
// barbería. Nunca lanza ni bloquea: si falla, el cambio de la cita ya
// quedó hecho.
// ============================================================

export type EventoCitaParaCliente = 'reagendada' | 'cancelada'

export function avisarClienteCitaModificada(citaId: string, evento: EventoCitaParaCliente): void {
  try {
    void fetch('/api/admin/push/cita-modificada', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true, // sigue aunque la pantalla cambie enseguida
      body: JSON.stringify({ citaId, evento }),
    }).catch(() => {})
  } catch {
    /* el aviso es opcional */
  }
}
