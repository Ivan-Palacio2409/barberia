import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

const reload = vi.fn()

async function montar(idServidor: string) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_BUILD_ID', 'build-A')
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ id: idServidor }) })),
  )
  const { useAutoUpdate } = await import('@/hooks/useAutoUpdate')
  await act(async () => {
    renderHook(() => useAutoUpdate())
  })
}

describe('useAutoUpdate', () => {
  beforeEach(() => {
    reload.mockReset()
    sessionStorage.clear()
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload, pathname: '/' },
      writable: true,
      configurable: true,
    })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('recarga cuando el servidor tiene un despliegue distinto', async () => {
    await montar('build-B')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('no recarga si es la misma versión', async () => {
    await montar('build-A')
    expect(reload).not.toHaveBeenCalled()
  })

  it('no recarga mientras el usuario está en el flujo /reservar', async () => {
    window.location.pathname = '/reservar'
    await montar('build-B')
    expect(reload).not.toHaveBeenCalled()
  })

  it('no recarga en bucle (freno de 30 s)', async () => {
    sessionStorage.setItem('app-ultima-recarga-auto', String(Date.now()))
    await montar('build-B')
    expect(reload).not.toHaveBeenCalled()
  })
})
