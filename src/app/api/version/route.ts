// ============================================================
// GET /api/version
// Devuelve el ID del despliegue que está sirviendo el servidor ahora.
// El navegador lo compara con el que trae embebido (ver useAutoUpdate).
// Nunca se cachea.
// ============================================================

import { NextResponse } from 'next/server'
import { BUILD_ID } from '@/lib/build-id'

export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json(
    { id: BUILD_ID },
    { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } },
  )
}
