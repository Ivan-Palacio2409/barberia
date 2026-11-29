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
    montar()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  it('app instalada -> entra directo sin pasar por el login', () => {
    simularModo(true)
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
})
