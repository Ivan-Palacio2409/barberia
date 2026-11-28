-- supabase/migrations/043_lista_espera_hora_solicitada.sql
-- ============================================================
-- Migración 043: lista_espera.hora_solicitada
--
-- POR QUÉ: el formulario de lista de espera, el panel admin y la
-- acción "Agendar cita" leen y escriben la columna
-- `hora_solicitada` (la hora exacta que pidió el cliente, para crear
-- la cita en ese horario y armar el mensaje de WhatsApp). Ninguna
-- migración anterior la creaba: si la base no la tiene, anotarse en
-- la lista o darle "Agendar cita" falla con
-- "column hora_solicitada does not exist".
--
-- Es idempotente: si la columna ya existe, no hace nada.
-- Ejecutar en Supabase -> SQL Editor.
-- ============================================================

ALTER TABLE public.lista_espera
  ADD COLUMN IF NOT EXISTS hora_solicitada TIME;

COMMENT ON COLUMN public.lista_espera.hora_solicitada IS
  'Hora que pidió el cliente (opcional; solicitudes antiguas no la tienen). Se usa al agendar la cita desde la lista de espera.';
