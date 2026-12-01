// tests/unit/components/AdminShell.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const replace = vi.fn()
let pathname = '/admin'

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace }),
}))
vi.mock('@/components/admin/AdminAppPrompt', () => ({ AdminAppPrompt: () => null }))
vi.mock('@/components/admin/AdminSidebarContext', () => ({
  AdminSidebarProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

import { AdminShell } from '@/components/admin/AdminShell'

function simularModo(standalone: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: standalone && q.includes('standalone'),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

const montar = () =>
  render(
    <AdminShell sidebar={<aside>side</aside>} navbar={<nav>nav</nav>}>
      <p>Dashboard</p>
    </AdminShell>,
  )

describe('AdminShell — acceso al panel', () => {
  beforeEach(() => {
    replace.mockReset()
    sessionStorage.clear()
    pathname = '/admin'
  })

  it('pestaña de navegador sin login de esta pestaña -> manda al login y no muestra el panel', () => {
    simularModo(false)
    montar()
    expect(replace).toHaveBeenCalledWith('/admin/login')
    expect(screen.queryByText('Dashboard')).toBeNull()
  })

  it('pestaña de navegador que ya inició sesión -> muestra el panel', () => {
    simularModo(false)
    sessionStorage.setItem('admin-login-pestana', '1')
    sessionStorage.setItem('admin-entrada-citas', '1') // ya entró antes: sin redirección a Citas
    montar()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  it('app instalada -> entra directo sin pasar por el login', () => {
    simularModo(true)
    sessionStorage.setItem('admin-entrada-citas', '1') // ya entró antes: sin redirección a Citas
    montar()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  it('en /admin/login muestra la página sin redirigir', () => {
    simularModo(false)
    pathname = '/admin/login'
    montar()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  describe('primera pantalla = Citas', () => {
    it('app instalada que abre /admin por primera vez en la sesión -> va a /admin/citas', () => {
      simularModo(true)
      montar()
      expect(replace).toHaveBeenCalledWith('/admin/citas')
    })

    it('si ya entró antes en esta sesión, /admin (dashboard) no vuelve a redirigir', () => {
      simularModo(true)
      sessionStorage.setItem('admin-entrada-citas', '1')
      montar()
      expect(replace).not.toHaveBeenCalled()
      expect(screen.getByText('Dashboard')).toBeTruthy()
    })

    it('abrir directo /admin/citas no redirige y deja marcada la entrada', () => {
      simularModo(true)
      pathname = '/admin/citas'
      montar()
      expect(replace).not.toHaveBeenCalled()
      expect(sessionStorage.getItem('admin-entrada-citas')).toBe('1')
    })
  })
})
