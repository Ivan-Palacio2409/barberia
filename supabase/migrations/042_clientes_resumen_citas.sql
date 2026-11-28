-- supabase/migrations/042_clientes_resumen_citas.sql
-- ============================================================
-- Migración 042 (versión corregida): get_clientes_con_frecuencia()
--
-- POR QUÉ: la lista de clientes del panel solo mostraba las citas
-- COMPLETADAS. Un cliente con una cita agendada para mañana aparecía
-- con "Última visita: —" y "0 visitas".
--
-- Esta versión agrega, calculado en SQL:
--   citas_agendadas -> citas pendiente/confirmada/completada
--   proxima_cita    -> fecha de su próxima cita pendiente/confirmada (>= hoy, hora Bogotá)
-- y rellena fecha_ultima_visita con la última cita completada si el
-- campo guardado en `clientes` está vacío.
--
-- QUÉ SE BLINDÓ respecto a la versión anterior (por si fallaba en tu base):
--   1. Borra TODAS las versiones previas de la función (cualquier firma),
--      no solo (integer, integer). Así no choca con una versión vieja
--      ni con "cannot change return type of existing function".
--   2. Castea cada columna al tipo exacto que declara RETURNS TABLE. Si en
--      tu base `clientes.created_at` es TIMESTAMPTZ (y no TIMESTAMP), antes
--      fallaba al llamarla con "structure of query does not match".
--   3. #variable_conflict use_column: evita "column reference is ambiguous"
--      entre las columnas de salida y las de las tablas.
--   4. 'no_asistio' ya no cuenta como cita agendada.
--   5. "inactivo" usa la fecha de Bogotá, no la del servidor (UTC).
--   6. Se quita el permiso a PUBLIC/anon; solo `authenticated` (y además la
--      función verifica que sea administrador).
--
-- Es idempotente: se puede ejecutar varias veces.
-- Ejecutar en Supabase -> SQL Editor.
-- NOTA: el editor de Supabase muestra un aviso de "operación destructiva"
-- por el DROP FUNCTION. Es normal: solo borra la función vieja, no datos.
-- Dale "Run this query".
-- ============================================================

-- 1. Borrar cualquier versión anterior de la función, sin importar su firma
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS firma
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_clientes_con_frecuencia'
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.firma;
  END LOOP;
END
$$;

-- 2. Crear la función nueva
CREATE FUNCTION public.get_clientes_con_frecuencia(
  p_limit  integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id                  uuid,
  auth_user_id        uuid,
  nombre              varchar,
  telefono            varchar,
  email               varchar,
  fecha_ultima_visita date,
  observaciones       text,
  created_at          timestamp,
  updated_at          timestamp,
  total_citas         bigint,
  es_frecuente        boolean,
  inactivo            boolean,
  total_count         bigint,
  citas_agendadas     bigint,
  proxima_cita        date
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_hoy date := (now() AT TIME ZONE 'America/Bogota')::date;
BEGIN
  -- Misma regla que la política RLS "clientes_admin_all": solo
  -- la administradora puede ver el listado completo de clientes.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles pr
    WHERE pr.id = auth.uid() AND pr.rol = 'administrador'
  ) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  RETURN QUERY
  WITH stats AS (
    SELECT
      ci.cliente_id                                                         AS s_cliente_id,
      COUNT(*) FILTER (WHERE ci.estado = 'completada')                      AS s_completadas,
      MAX(ci.fecha) FILTER (WHERE ci.estado = 'completada')                 AS s_ultima_completada,
      COUNT(*) FILTER (
        WHERE ci.estado IN ('pendiente', 'confirmada', 'completada')
      )                                                                     AS s_agendadas,
      MIN(ci.fecha) FILTER (
        WHERE ci.estado IN ('pendiente', 'confirmada')
          AND ci.fecha >= v_hoy
      )                                                                     AS s_proxima
    FROM public.citas ci
    GROUP BY ci.cliente_id
  )
  SELECT
    c.id::uuid,
    c.auth_user_id::uuid,
    c.nombre::varchar,
    c.telefono::varchar,
    c.email::varchar,
    COALESCE(c.fecha_ultima_visita, s.s_ultima_completada)::date,
    c.observaciones::text,
    c.created_at::timestamp,
    c.updated_at::timestamp,
    COALESCE(s.s_completadas, 0)::bigint,
    (COALESCE(s.s_completadas, 0) >= 3)::boolean,
    (s.s_ultima_completada IS NULL
      OR s.s_ultima_completada < (v_hoy - 60))::boolean,
    COUNT(*) OVER ()::bigint,
    COALESCE(s.s_agendadas, 0)::bigint,
    s.s_proxima::date
  FROM public.clientes c
  LEFT JOIN stats s ON s.s_cliente_id = c.id
  ORDER BY c.nombre ASC
  LIMIT p_limit OFFSET p_offset;
END;
$$;

-- 3. Permisos: solo usuarios autenticados (la función además exige rol admin)
REVOKE ALL ON FUNCTION public.get_clientes_con_frecuencia(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_clientes_con_frecuencia(integer, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_clientes_con_frecuencia(integer, integer) TO authenticated;

COMMENT ON FUNCTION public.get_clientes_con_frecuencia(integer, integer) IS
  'Lista paginada de clientes con total_citas/es_frecuente/inactivo, citas_agendadas y proxima_cita calculados en SQL. Solo administradora. Migración 042.';
