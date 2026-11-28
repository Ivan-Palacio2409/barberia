// ============================================================
// src/lib/supabase/relaciones.ts
//
// PostgREST (Supabase) devuelve una relación embebida con shape
// distinto según la cardinalidad de la FK:
//   - muchos-a-uno  (citas -> clientes)        => objeto   { nombre: '...' }
//   - uno-a-muchos  (citas -> cita_servicios)  => arreglo  [{ ... }]
//
// Antes varios servicios asumían SIEMPRE un arreglo y leían
// `relacion?.[0]`. Cuando la relación llegaba como objeto, eso daba
// `undefined` y la UI mostraba "Sin nombre" y servicios vacíos aunque
// los datos sí existían en la base de datos.
//
// Estos helpers normalizan ambos shapes. Úsalos SIEMPRE al leer una
// relación embebida de Supabase.
// ============================================================

/** Devuelve la relación como arreglo, venga como objeto, arreglo o null. */
export function aArray<T>(rel: T | T[] | null | undefined): T[] {
  if (rel == null) return []
  return Array.isArray(rel) ? rel : [rel]
}

/** Devuelve el primer elemento de la relación (o null si no hay). */
export function primero<T>(rel: T | T[] | null | undefined): T | null {
  return aArray(rel)[0] ?? null
}