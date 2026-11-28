-- supabase/migrations/044_push_suscripciones_admin.sql
-- ============================================================
-- Migración 044: suscripciones Web Push del ADMIN (PWA)
--
-- La tabla push_suscripciones (028) cuelga de `clientes`; el admin
-- no es un cliente, así que sus celulares se guardan aparte, atados
-- a auth.users. Un mismo admin puede tener varios dispositivos.
--
-- Solo el propio administrador puede leer / crear / borrar SUS
-- suscripciones. El envío de las notificaciones lo hace el servidor
-- con la service role key (ignora RLS), por eso no hace falta una
-- política de lectura global.
--
-- Idempotente. Ejecutar en Supabase -> SQL Editor.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.push_suscripciones_admin (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_susc_admin_user
  ON public.push_suscripciones_admin (user_id);

ALTER TABLE public.push_suscripciones_admin ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_push_select_own" ON public.push_suscripciones_admin;
DROP POLICY IF EXISTS "admin_push_insert_own" ON public.push_suscripciones_admin;
DROP POLICY IF EXISTS "admin_push_update_own" ON public.push_suscripciones_admin;
DROP POLICY IF EXISTS "admin_push_delete_own" ON public.push_suscripciones_admin;

CREATE POLICY "admin_push_select_own" ON public.push_suscripciones_admin
  FOR SELECT USING (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.rol = 'administrador')
  );

CREATE POLICY "admin_push_insert_own" ON public.push_suscripciones_admin
  FOR INSERT WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.rol = 'administrador')
  );

-- UPDATE: lo necesita el upsert cuando el mismo celular se vuelve a suscribir.
CREATE POLICY "admin_push_update_own" ON public.push_suscripciones_admin
  FOR UPDATE USING (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.rol = 'administrador')
  ) WITH CHECK (user_id = auth.uid());

CREATE POLICY "admin_push_delete_own" ON public.push_suscripciones_admin
  FOR DELETE USING (user_id = auth.uid());

COMMENT ON TABLE public.push_suscripciones_admin IS
  'Dispositivos del administrador suscritos a Web Push (PWA admin). Migración 044.';
