// src/app/admin/citas/page.tsx
// ============================================================
// Sección "Citas": es lo primero que ve el admin al entrar.
// Próxima cita, pendientes de hoy, completadas de hoy y citas de mañana.
// ============================================================

import { getAgendaAdmin } from '@/services/agenda-admin'
import { AgendaAdminShell } from '@/components/admin/citas/AgendaAdminShell'
import { DashboardRealtime } from '@/components/admin/DashboardRealtime'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Citas | Admin BARBERÍA',
}

export default async function CitasAdminPage() {
  const agenda = await getAgendaAdmin()

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Se actualiza sola cuando entra/cambia una cita y cada minuto */}
      <DashboardRealtime />
      <AgendaAdminShell agenda={agenda} />
    </div>
  )
}
