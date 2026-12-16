// src/lib/supabase/admin-lectura.ts
// ============================================================
// Cliente de LECTURA para las pantallas del panel admin (solo servidor).
//
// POR QUÉ: las páginas de /admin leían la agenda con el cliente de sesión
// (cookie del navegador + políticas RLS). Si esa sesión llega al servidor
// vencida o sin renovar, Supabase responde como usuario anónimo y RLS devuelve
// 0 filas SIN dar error: el panel decía "No hay citas" aunque la reserva
// existiera (y la campanita, que lee desde el navegador, sí la mostrara).
//
// Es seguro porque /admin/* solo se renderiza si middleware.ts ya comprobó
// que quien llama es profiles.rol = 'administrador' (no se puede saltar ni
// falsificar el header x-pathname: el middleware lo reescribe).
// SOLO para lecturas de páginas /admin. No lo uses en rutas públicas ni de
// cliente, ni en Client Components.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

type ClienteSesion = Awaited<ReturnType<typeof createClient>>

export async function clienteLecturaAdmin(): Promise<ClienteSesion> {
  try {
    return createServiceRoleClient() as unknown as ClienteSesion
  } catch {
    // Sin SUPABASE_SERVICE_ROLE_KEY: se usa la sesión del admin (RLS).
    return createClient()
  }
}
