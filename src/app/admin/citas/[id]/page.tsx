// src/app/admin/citas/[id]/page.tsx
// ============================================================
// src/app/admin/citas/[id]/page.tsx — Fase 19
// Detalle de cita: datos del cliente, servicios + duración,
// badge de estado, imágenes de referencia (signed URLs),
// comentarios del cliente, historial del cliente y acciones:
// Confirmar / Completar / Reagendar / Cancelar.
//
// CORRECCION: los datos se leen con las variantes SSR
// (services/citas-ssr.ts). Antes se usaba el cliente de navegador
// desde este Server Component, no llegaba la sesión y siempre
// terminaba en "Página no encontrada".
// ============================================================

import { notFound } from 'next/navigation'
import { getCitaDetalleAdmin, getHistorialClienteSSR } from '@/services/citas-ssr'
import { autocompletarCitasVencidas } from '@/services/agenda-admin'
import { DetalleCitaShell } from '@/components/admin/citas/DetalleCitaShell'

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  const detalle = await getCitaDetalleAdmin(id)
  return {
    title: detalle
      ? `Cita ${detalle.cita.fecha} | Admin BARBERÍA`
      : 'Detalle de cita | Admin BARBERÍA',
  }
}

export default async function DetalleCitaPage({ params }: Props) {
  const { id } = await params

  // Las citas cuya hora ya pasó quedan como "completada" antes de pintar.
  await autocompletarCitasVencidas()

  const detalle = await getCitaDetalleAdmin(id)
  if (!detalle) notFound()

  const historial = await getHistorialClienteSSR(detalle.cita.cliente_id)

  return (
    <DetalleCitaShell
      cita={detalle.cita}
      historial={historial}
      imagenes={detalle.imagenes}
    />
  )
}
