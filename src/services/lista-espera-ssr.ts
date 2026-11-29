// ============================================================
// src/services/lista-espera-ssr.ts
// Auditoría enterprise: mismo problema que servicios-ssr.ts —
// crearClienteEInscribirse() usaba el cliente de servidor
// (next/headers) pero vivía en services/lista-espera.ts, archivo
// que también importan Client Components (InscripcionCard.tsx,
// FormularioAutenticado.tsx). Se separa a su propio módulo,
// consumido únicamente por app/actions/lista-espera.ts ('use server').
// ============================================================

import { createClient as createServerClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { notificarAdminListaEspera } from '@/lib/push/admin-push'

export interface InscribirseInvitadoParams {
  nombre: string
  telefono: string
  email?: string
  fecha_solicitada: string
  hora_solicitada?: string
  servicios_deseados?: string
}

export async function crearClienteEInscribirse(
  params: InscribirseInvitadoParams
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createServerClient()

  // 1. Buscar cliente existente por email o teléfono
  let clienteId: string | null = null

  if (params.email) {
    const { data, error: errBusquedaEmail } = await supabase
      .from('clientes')
      .select('id')
      .eq('email', params.email)
      .maybeSingle()
    if (errBusquedaEmail) {
      logger.error('Error al buscar cliente por email:', errBusquedaEmail.message)
    }
    clienteId = data?.id ?? null
  }

  if (!clienteId) {
    const { data, error: errBusquedaTelefono } = await supabase
      .from('clientes')
      .select('id')
      .eq('telefono', params.telefono)
      .maybeSingle()
    if (errBusquedaTelefono) {
      logger.error('Error al buscar cliente por teléfono:', errBusquedaTelefono.message)
    }
    clienteId = data?.id ?? null
  }

  // 2. Si no existe, crear cliente invitado
  if (!clienteId) {
    const { data: nuevo, error: errCliente } = await supabase
      .from('clientes')
      .insert({
        nombre: params.nombre,
        telefono: params.telefono,
        email: params.email ?? null,
      })
      .select('id')
      .single()

    if (errCliente || !nuevo) {
      return { ok: false, error: 'No se pudo registrar el cliente.' }
    }
    clienteId = nuevo.id
  }

  // 3. Inscribir en lista de espera
  const { data: inscripcion, error } = await supabase
    .from('lista_espera')
    .insert({
      cliente_id: clienteId,
      fecha_solicitada: params.fecha_solicitada,
      hora_solicitada: params.hora_solicitada ?? null,
      servicios_deseados: params.servicios_deseados ?? null,
    })
    .select('id')
    .single()

  if (error) {
    return { ok: false, error: 'No se pudo crear la solicitud.' }
  }

  // 4. Push al celular del admin (PWA). Nunca lanza ni bloquea la inscripción.
  if (inscripcion?.id) {
    await notificarAdminListaEspera({
      listaEsperaId: inscripcion.id as string,
      clienteId: clienteId as string,
      fecha: params.fecha_solicitada,
      hora: params.hora_solicitada,
    })
  }

  return { ok: true }
}