// ============================================================
// src/app/admin/layout.tsx — Fase 17 (+ PWA del admin)
// Layout del panel de administracion con sidebar y navbar.
// Protegido por middleware: solo profiles.rol = 'administrador'.
//
// /admin/login es una pagina aparte, con su propio diseño de
// pantalla completa (ver src/app/admin/login/page.tsx) -- no
// debe llevar el sidebar ni el navbar del panel.
//
// Este layout (Server Component) sigue renderizando
// <AdminSidebar /> y <AdminNavbar /> aca (AdminNavbar es un
// Server Component async que lee la sesion con next/headers,
// por eso tiene que ejecutarse en un Server Component), pero les
// pasa el control de "mostrarse o no" a AdminShell (Client
// Component), que decide con usePathname() -- ver el comentario
// largo en AdminShell.tsx para el porque completo.
//
// PWA del admin: todo lo que cuelga de /admin declara su PROPIO
// manifest (manifest-admin.webmanifest, scope /admin). Asi, instalar
// la app desde el panel instala "Admin" (con su icono y su start_url
// en /admin) y no el sitio publico de los clientes.
// ============================================================

import { Suspense } from 'react'
import type { Metadata, Viewport } from 'next'
import { AdminShell } from '@/components/admin/AdminShell'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { AdminNavbar } from '@/components/admin/AdminNavbar'
import { startupImages } from '@/lib/splash'

export const metadata: Metadata = {
  title: 'Panel Admin | BARBERÍA',
  robots: { index: false, follow: false },
  manifest: '/manifest-admin.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Admin',
    statusBarStyle: 'black',
    startupImage: startupImages('admin'),
  },
  icons: {
    icon: [
      { url: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/admin-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/admin-apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#121414',
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    // La barra superior consulta la base de datos; va en Suspense para que
    // NO frene el resto de la pantalla (menú y contenido salen de una vez).
    <AdminShell
      sidebar={<AdminSidebar />}
      navbar={
        <Suspense fallback={<div aria-hidden="true" className="h-14 shrink-0" />}>
          <AdminNavbar />
        </Suspense>
      }
    >
      {children}
    </AdminShell>
  )
}
