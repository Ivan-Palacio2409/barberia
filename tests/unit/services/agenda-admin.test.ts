// tests/unit/services/agenda-admin.test.ts
// Sección "Citas" del admin: clasificación de las citas de hoy / mañana y
// marcado automático de las que ya terminaron.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

let filas: unknown[] = []
const actualizaciones: Array<{ valores: unknown }> = []

function makeChain(tabla: string) {
  const chain: Record<string, unknown> = {}
  let esUpdate = false
  chain.update = (valores: unknown) => {
    esUpdate = true
    actualizaciones.push({ valores })
    return chain
  }
  for (const m of ['select', 'eq', 'neq', 'in', 'lt', 'lte', 'gt', 'gte', 'order', 'limit']) {
    chain[m] = () => chain
  }
  chain.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({ data: esUpdate || tabla !== 'citas' ? null : filas, error: null }).then(resolve)
  return chain
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({ from: (t: string) => makeChain(t) })),
}))
// Sin service role: el servicio cae al cliente de sesión.
vi.mock('@/lib/supabase/service-role', () => ({
  createServiceRoleClient: () => {
    throw new Error('sin service role')
  },
}))

const fila = (
  id: string,
  fecha: string,
  ini: string,
  fin: string,
  estado: string,
  nombre = 'Cliente ' + id,
) => ({
  id,
  fecha,
  hora_inicio: `${ini}:00`,
  hora_fin: `${fin}:00`,
  estado,
  cliente_id: 'c-' + id,
  clientes: { nombre },
  cita_servicios: [{ servicios: { nombre: 'Corte' } }],
})

describe('agenda-admin', () => {
  beforeEach(() => {
    vi.resetModules()
    actualizaciones.length = 0
    // Domingo 29-nov-2026, 5:05 p.m. en Bogotá = 22:05 UTC
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T22:05:00Z'))
    filas = [
      fila('a', '2026-11-29', '08:30', '09:00', 'completada'),
      fila('b', '2026-11-29', '15:30', '16:00', 'confirmada'), // ya terminó
      fila('c', '2026-11-29', '17:00', '17:30', 'confirmada'), // en curso
      fila('d', '2026-11-29', '17:30', '18:00', 'confirmada'), // pendiente
      fila('e', '2026-11-29', '10:00', '10:30', 'cancelada'),
      fila('f', '2026-11-30', '15:00', '15:30', 'confirmada'),
    ]
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('las citas que ya terminaron salen como completadas y las demás como pendientes', async () => {
    const { getAgendaAdmin } = await import('@/services/agenda-admin')
    const a = await getAgendaAdmin()

    expect(a.hoyPendientes.map((c) => c.id)).toEqual(['c', 'd'])
    expect(a.hoyCompletadas.map((c) => c.id).sort()).toEqual(['a', 'b'])
    expect(a.mananaCitas.map((c) => c.id)).toEqual(['f'])
    expect(a.resumenHoy).toEqual({ total: 4, pendientes: 2, completadas: 2, canceladas: 1, noAsistio: 0 })
  })

  it('la cita en curso se marca y NO es la "próxima"; la próxima es la siguiente que empieza', async () => {
    const { getAgendaAdmin } = await import('@/services/agenda-admin')
    const a = await getAgendaAdmin()

    expect(a.hoyPendientes[0].en_curso).toBe(true)
    expect(a.proxima?.id).toBe('d')
  })

  it('si no queda nada hoy, la próxima es la de mañana', async () => {
    filas = [fila('f', '2026-11-30', '15:00', '15:30', 'confirmada')]
    const { getAgendaAdmin } = await import('@/services/agenda-admin')
    const a = await getAgendaAdmin()

    expect(a.hoyPendientes).toEqual([])
    expect(a.proxima?.id).toBe('f')
  })

  it('lanza el UPDATE que marca como completadas las citas vencidas (pasadas y de hoy)', async () => {
    const { autocompletarCitasVencidas } = await import('@/services/agenda-admin')
    await autocompletarCitasVencidas()

    expect(actualizaciones).toHaveLength(2)
    expect(actualizaciones.every((u) => (u.valores as { estado: string }).estado === 'completada')).toBe(true)
  })

  it('no repite el UPDATE si se llama otra vez en menos de 30 s', async () => {
    const { autocompletarCitasVencidas } = await import('@/services/agenda-admin')
    await autocompletarCitasVencidas()
    await autocompletarCitasVencidas()

    expect(actualizaciones).toHaveLength(2)
  })

  it('getResumenHoy cuenta por estado', async () => {
    filas = [
      { estado: 'completada' },
      { estado: 'no_asistio' },
      { estado: 'confirmada' },
      { estado: 'cancelada' },
    ]
    const { getResumenHoy } = await import('@/services/agenda-admin')
    const r = await getResumenHoy()

    expect(r).toEqual({ total: 3, pendientes: 1, completadas: 1, canceladas: 1, noAsistio: 1 })
  })
})
