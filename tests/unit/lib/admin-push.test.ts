import { describe, it, expect, vi, beforeEach } from 'vitest'

const sendNotification = vi.fn()
const setVapidDetails = vi.fn()
vi.mock('web-push', () => ({ default: { sendNotification, setVapidDetails } }))

const borrados: string[][] = []
let suscripciones: Array<{ id: string; endpoint: string; p256dh: string; auth: string }> = []

vi.mock('@/lib/supabase/service-role', () => ({
  createServiceRoleClient: () => ({
    from: (tabla: string) => ({
      select: () => {
        if (tabla === 'clientes') {
          return { eq: () => ({ maybeSingle: async () => ({ data: { nombre: 'Ana Pérez' } }) }) }
        }
        return Promise.resolve({ data: suscripciones, error: null })
      },
      delete: () => ({
        in: async (_col: string, ids: string[]) => {
          borrados.push(ids)
          return { error: null }
        },
      }),
    }),
  }),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

describe('admin-push', () => {
  beforeEach(() => {
    vi.resetModules()
    sendNotification.mockReset()
    setVapidDetails.mockReset()
    borrados.length = 0
    suscripciones = [
      { id: '1', endpoint: 'https://push.example/a', p256dh: 'k1', auth: 'a1' },
      { id: '2', endpoint: 'https://push.example/b', p256dh: 'k2', auth: 'a2' },
    ]
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'pub'
    process.env.VAPID_PRIVATE_KEY = 'priv'
    process.env.VAPID_SUBJECT = 'mailto:x@y.com'
  })

  it('sin VAPID no envía ni lanza error', async () => {
    delete process.env.VAPID_PRIVATE_KEY
    const { enviarPushAdmin } = await import('@/lib/push/admin-push')
    const r = await enviarPushAdmin({ title: 't', body: 'b' })
    expect(r.enviadas).toBe(0)
    expect(sendNotification).not.toHaveBeenCalled()
  })

  it('envía a todos los dispositivos del admin', async () => {
    sendNotification.mockResolvedValue({})
    const { enviarPushAdmin } = await import('@/lib/push/admin-push')
    const r = await enviarPushAdmin({ title: 'Nueva reserva', body: 'x', url: '/admin/citas/9' })
    expect(r).toMatchObject({ enviadas: 2, fallidas: 0 })
    expect(sendNotification).toHaveBeenCalledTimes(2)
    const payload = JSON.parse(sendNotification.mock.calls[0][1])
    expect(payload).toMatchObject({ title: 'Nueva reserva', url: '/admin/citas/9' })
  })

  it('borra las suscripciones caducadas (410) y no lanza', async () => {
    sendNotification
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
    const { enviarPushAdmin } = await import('@/lib/push/admin-push')
    const r = await enviarPushAdmin({ title: 't', body: 'b' })
    expect(r).toMatchObject({ enviadas: 1, fallidas: 1 })
    expect(borrados).toEqual([['2']])
  })

  it('notificarAdminNuevaReserva arma el mensaje con nombre, día y hora', async () => {
    sendNotification.mockResolvedValue({})
    const { notificarAdminNuevaReserva } = await import('@/lib/push/admin-push')
    await notificarAdminNuevaReserva({ citaId: 'c1', clienteId: 'u1', fecha: '2026-12-01', horaInicio: '15:30' })
    const payload = JSON.parse(sendNotification.mock.calls[0][1])
    expect(payload.title).toBe('Nueva reserva')
    expect(payload.body).toContain('Ana Pérez')
    expect(payload.body).toContain('15:30')
    expect(payload.url).toBe('/admin/citas/c1')
  })
})