// src/components/admin/AdminShell.tsx
'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AdminSidebarProvider } from './AdminSidebarContext'
import { AdminAppPrompt } from './AdminAppPrompt'
import { esAppInstalada, hayLoginDePestana } from '@/lib/pwa'

// ============================================================
// AdminShell.tsx
//
// AdminSidebar es un Client Component, pero AdminNavbar es un
// Server Component ASYNC (usa next/headers a traves de
// @/lib/supabase/server para leer la sesion). Un Client
// Component no puede importar y renderizar directamente un
// Server Component async -- eso es justo el error de build
// "You're importing a component that needs next/headers" que
// salio al probar la primera version de este archivo (que hacia
// `import { AdminNavbar } from './AdminNavbar'` aca adentro).
//
// La forma correcta de mezclar esto es el patron de "slots": el
// Server Component padre (admin/layout.tsx) renderiza
// <AdminSidebar /> y <AdminNavbar /> y los pasa como PROPS
// (ya resueltos) a este Client Component, que solo decide, con
// usePathname(), si los muestra o no. Este componente nunca los
// importa ni los ejecuta -- solo los recibe listos.
//
// Por que segue resolviendo el bug original (sidebar/login
// superpuestos): el pathname se lee con el hook usePathname(),
// que SI se re-evalua en cada navegacion del lado del cliente
// (a diferencia de headers() en un Server Component, que no se
// re-ejecuta si Next.js reusa el layout entre navegaciones). Que
// las props sidebar/navbar vengan de un render "viejo" del
// layout no importa: son siempre el mismo sidebar/navbar (no
// dependen de la ruta actual), asi que no hay nada "stale" que
// se note.
// ============================================================

const CLAVE_ENTRADA = 'admin-entrada-citas'

interface AdminShellProps {
  children: React.ReactNode
  sidebar: React.ReactNode
  navbar: React.ReactNode
}

export function AdminShell({ children, sidebar, navbar }: AdminShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  // 'verificando' es lo que se pinta en el servidor y en el primer render del
  // cliente (así no hay desajuste de hidratación ni se alcanza a ver el panel).
  const [acceso, setAcceso] = useState<'verificando' | 'ok'>('verificando')

  // ── Regla de acceso al panel ───────────────────────────────
  //  · App instalada (ícono de inicio): la sesión guardada basta -> entra directo.
  //  · Pestaña normal del navegador: SIEMPRE pasa por el login, aunque el
  //    navegador conserve una sesión. Tras iniciar sesión en esa pestaña
  //    (marca en sessionStorage) puede navegar el panel con normalidad.
  // Es una regla de comodidad/privacidad en el cliente; la seguridad real
  // sigue siendo middleware.ts + las políticas RLS de Supabase.
  useEffect(() => {
    if (pathname === '/admin/login') return
    if (esAppInstalada() || hayLoginDePestana()) {
      setAcceso('ok')

      // Primera pantalla de cada sesión de la app: SIEMPRE "Citas". Los íconos
      // de inicio ya instalados (sobre todo en iPhone) siguen abriendo /admin,
      // así que desde acá se manda a /admin/citas. La marca vive en
      // sessionStorage: recargar el dashboard después no vuelve a redirigir,
      // pero abrir la app de nuevo sí.
      try {
        const yaEntro = sessionStorage.getItem(CLAVE_ENTRADA) === '1'
        sessionStorage.setItem(CLAVE_ENTRADA, '1')
        if (!yaEntro && pathname === '/admin') router.replace('/admin/citas')
      } catch {
        /* sin sessionStorage: se queda donde abrió */
      }
      return
    }
    router.replace('/admin/login')
  }, [pathname, router])

  if (pathname === '/admin/login') {
    return <>{children}</>
  }

  if (acceso !== 'ok') {
    return (
      <div className="admin-theme flex min-h-screen items-center justify-center bg-background">
        <div
          role="status"
          aria-label="Verificando acceso"
          className="h-9 w-9 animate-spin rounded-full border-2 border-border border-t-primary"
        />
      </div>
    )
  }

  return (
    <AdminSidebarProvider>
      <div className="admin-theme flex min-h-screen bg-background">
        {sidebar}

        {/* Sin overflow-hidden aquí: si no, el navbar sticky no se queda fijo al hacer scroll */}
        <div className="flex-1 flex flex-col min-w-0">
          {navbar}
          <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6">
            <AdminAppPrompt variant="banner" />
            {children}
          </main>
        </div>
      </div>
    </AdminSidebarProvider>
  )
}