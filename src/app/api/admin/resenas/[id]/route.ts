// ============================================================
// src/app/api/admin/resenas/[id]/route.ts — Fase 22
// Eliminar una resena (solo admin).
// Verificación con requireAdmin (token del navegador o cookies) +
// borrado con service role. Ver src/lib/supabase/admin-guard.ts.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/admin-guard'
import { createServiceRoleClient } from '@/lib/supabase/service-role'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  const { id } = await params
  const supabase = createServiceRoleClient()
  const { error } = await supabase.from('resenas').delete().eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}