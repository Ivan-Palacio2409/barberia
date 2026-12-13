-- supabase/migrations/045_reagendar_12h_y_plazo_resena.sql
-- ============================================================
-- Migración 045: reglas del cliente repetidas en la base de datos
--
-- Ejecutar UNA VEZ en el SQL Editor de Supabase.
-- Es seguro correrlo más de una vez (CREATE OR REPLACE / DROP IF EXISTS).
--
-- La app (src/lib/citas/reglas.ts y src/app/actions/reagendar-cita.ts)
-- ya aplica estas reglas. Esta migración las repite en la base de datos
-- como SEGUNDA capa de seguridad: así un cliente no puede saltárselas
-- llamando a Supabase directo desde la consola del navegador.
--
--   1. REAGENDAR: un cliente solo puede cambiar la fecha/hora de su cita
--      hasta 12 horas antes de la hora de inicio.
--
--   2. RESEÑAS:  un cliente solo puede dejar reseña de una cita suya
--      COMPLETADA y hasta 3 días después de que terminó. Pasado ese plazo
--      la reseña caduca. (Si cambias los "3 days" de abajo, cambia también
--      DIAS_LIMITE_RESENA en src/lib/citas/reglas.ts.)
--
-- No afecta a la administradora ni a las conexiones internas del servidor
-- (service role): esas quedan exentas, igual que en la migración 032.
-- ============================================================

-- ── 1. Reagendar: mínimo 12 horas de anticipación ─────────────
-- Es la misma función de la migración 032 (enforce_client_cita_update)
-- con UN bloque nuevo: el de las 12 horas.
CREATE OR REPLACE FUNCTION public.enforce_client_cita_update()
RETURNS TRIGGER AS $$
DECLARE
  v_es_admin boolean;
BEGIN
  -- Conexiones de service role (sin JWT de usuario) y administradoras
  -- no tienen restricciones adicionales aquí (RLS ya las cubre).
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.rol = 'administrador'
  ) INTO v_es_admin;

  IF v_es_admin THEN
    RETURN NEW;
  END IF;

  -- Un cliente no puede tocar el precio, reasignar la cita ni
  -- editar las notas (esas son del negocio).
  IF NEW.precio_total IS DISTINCT FROM OLD.precio_total THEN
    RAISE EXCEPTION 'No tienes permiso para modificar el precio de la cita.';
  END IF;

  IF NEW.cliente_id IS DISTINCT FROM OLD.cliente_id THEN
    RAISE EXCEPTION 'No tienes permiso para reasignar esta cita.';
  END IF;

  IF NEW.notas IS DISTINCT FROM OLD.notas THEN
    RAISE EXCEPTION 'No tienes permiso para modificar las notas de la cita.';
  END IF;

  -- No se puede tocar una cita ya completada.
  IF OLD.estado = 'completada' THEN
    RAISE EXCEPTION 'No se puede modificar una cita completada.';
  END IF;

  -- Solo puede llevarla a 'pendiente' (reagendar) o 'cancelada'.
  -- Nunca puede auto-confirmarse ni auto-completarse.
  IF NEW.estado NOT IN ('pendiente', 'cancelada') THEN
    RAISE EXCEPTION 'No tienes permiso para cambiar la cita a ese estado.';
  END IF;

  -- No se puede reagendar hacia una fecha pasada.
  IF NEW.fecha < CURRENT_DATE THEN
    RAISE EXCEPTION 'No se puede reagendar a una fecha pasada.';
  END IF;

  -- NUEVO: reagendar (cambiar fecha u hora) solo hasta 12 horas antes de la
  -- cita ORIGINAL. Cancelar no se ve afectado: ahí la fecha/hora no cambian.
  IF (NEW.fecha       IS DISTINCT FROM OLD.fecha
   OR NEW.hora_inicio IS DISTINCT FROM OLD.hora_inicio
   OR NEW.hora_fin    IS DISTINCT FROM OLD.hora_fin) THEN
    IF ((OLD.fecha + OLD.hora_inicio) AT TIME ZONE 'America/Bogota') - now() < interval '12 hours' THEN
      RAISE EXCEPTION 'Solo puedes reagendar hasta 12 horas antes de la cita.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_enforce_client_cita_update ON citas;

CREATE TRIGGER trigger_enforce_client_cita_update
  BEFORE UPDATE ON citas
  FOR EACH ROW EXECUTE FUNCTION enforce_client_cita_update();

-- ── 2. Reseñas: solo de citas completadas y dentro de 3 días ──
CREATE OR REPLACE FUNCTION public.enforce_resena_plazo()
RETURNS TRIGGER AS $$
DECLARE
  v_es_admin boolean;
  v_cita     RECORD;
BEGIN
  -- Service role (sin JWT de usuario) y administradora: sin restricción.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.rol = 'administrador'
  ) INTO v_es_admin;

  IF v_es_admin THEN
    RETURN NEW;
  END IF;

  -- Un cliente siempre reseña UNA CITA (sin cita no habría plazo que validar).
  IF NEW.cita_id IS NULL THEN
    RAISE EXCEPTION 'Debes elegir la cita que vas a reseñar.';
  END IF;

  SELECT c.cliente_id, c.estado, c.fecha, c.hora_fin
    INTO v_cita
    FROM citas c
   WHERE c.id = NEW.cita_id;

  IF NOT FOUND OR v_cita.cliente_id IS DISTINCT FROM NEW.cliente_id THEN
    RAISE EXCEPTION 'Esa cita no existe o no es tuya.';
  END IF;

  IF v_cita.estado <> 'completada' THEN
    RAISE EXCEPTION 'Solo puedes dejar reseña de una cita completada.';
  END IF;

  -- La palabra "plazo" del mensaje la usa la app para mostrar el aviso
  -- amigable de "reseña vencida" (ver ModalResena.tsx).
  IF now() > ((v_cita.fecha + v_cita.hora_fin) AT TIME ZONE 'America/Bogota') + interval '3 days' THEN
    RAISE EXCEPTION 'El plazo para dejar la reseña de esta cita venció (solo se puede hasta 3 días después de la cita).';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_enforce_resena_plazo ON resenas;

CREATE TRIGGER trigger_enforce_resena_plazo
  BEFORE INSERT ON resenas
  FOR EACH ROW EXECUTE FUNCTION enforce_resena_plazo();

COMMENT ON FUNCTION public.enforce_resena_plazo IS
  'Un cliente solo puede reseñar una cita suya completada, hasta 3 días después de que terminó.';
