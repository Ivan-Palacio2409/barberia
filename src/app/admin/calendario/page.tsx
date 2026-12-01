// src/app/admin/calendario/page.tsx
// ============================================================
// src/app/admin/calendario/page.tsx — Fase 18
// Calendario de citas con vistas dia / semana / mes y
// actualizacion en tiempo real via Supabase Realtime.
// Server Component: carga inicial de citas del mes.
// ============================================================

import { getCitasByRango } from '@/services/calendario'
import { autocompletarCitasVencidas } from '@/services/agenda-admin'
import { CalendarioShell } from '@/components/admin/calendario'
import { hoyDate, hoyISO } from '@/lib/date-utils'

export const metadata = {
  title: 'Calendario | Admin BARBERÍA',
}

// Cargar rango amplio (mes anterior + 2 meses siguientes) para
// que las 3 vistas tengan datos sin recargar.
function getRango(): { desde: string; hasta: string } {
  const hoy = hoyDate()
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    .toISOString()
    .slice(0, 10)
  const hasta = new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0)
    .toISOString()
    .slice(0, 10)
  return { desde, hasta }
}

interface Props {
  searchParams: Promise<{ fecha?: string; vista?: string }>
}

export default async function CalendarioPage({ searchParams }: Props) {
  const { desde, hasta } = getRango()
  // Las citas que ya terminaron se marcan solas como completadas antes de leerlas.
  await autocompletarCitasVencidas()
  const citas = await getCitasByRango(desde, hasta)
  const hoy = hoyISO()

  // Al volver desde la ficha de un cliente la URL trae ?fecha=...&vista=...
  // para que el calendario quede en el mismo día y vista donde estaba.
  const sp = await searchParams
  const fechaValida = typeof sp.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) && !Number.isNaN(new Date(`${sp.fecha}T12:00:00`).getTime())
  const fechaInicial = fechaValida ? (sp.fecha as string) : hoy
  const vistaInicial = sp.vista === 'semana' || sp.vista === 'mes' || sp.vista === 'dia' ? sp.vista : undefined

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Calendario</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Vistas dia, semana y mes. Se actualiza en tiempo real.
        </p>
      </div>

      <CalendarioShell
        citasIniciales={citas}
        fechaInicial={fechaInicial}
        vistaInicial={vistaInicial}
        rangoInicial={{ desde, hasta }}
      />
    </div>
  )
}