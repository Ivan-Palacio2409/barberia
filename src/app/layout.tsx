// src/app/layout.tsx
// ============================================================
// src/app/layout.tsx — Fase 29
// Layout raiz con metadatos completos para PWA y SEO.
// Incluye manifest, theme-color, viewport y apple-touch-icon.
// ============================================================

import type { Metadata, Viewport } from 'next'
import '@fontsource/playfair-display/400.css'
import '@fontsource/playfair-display/600.css'
import '@fontsource/playfair-display/700.css'
import '@fontsource/playfair-display/400-italic.css'
import '@fontsource/playfair-display/600-italic.css'
import '@fontsource/playfair-display/700-italic.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import { validateEnv } from '@/lib/env'

// Validar variables de entorno en startup — falla rapido si falta alguna
if (process.env.NODE_ENV !== 'test') validateEnv()

import { PWAUpdateToast } from '@/components/shared/PWAUpdateToast'
import { AppSplash } from '@/components/shared/AppSplash'
import { startupImages } from '@/lib/splash'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import './globals.css'

// ── Tipografía de marca — sistema "Aureum & Onyx" (DESIGN.md) ──
// Playfair Display (titulares) e Inter (texto) se incluyen en el proyecto con
// @fontsource: el build ya no descarga nada de Google Fonts (antes, si esa
// descarga fallaba, el despliegue entero fallaba). Las variables conservan los
// mismos nombres que usa tailwind.config.ts.
const FUENTES_VARS = {
  '--font-display': "'Playfair Display'",
  '--font-sans': "'Inter'",
} as React.CSSProperties

// ── Viewport separado (Next.js 14+ requiere export independiente) ─
export const viewport: Viewport = {
  themeColor: '#1C1A17',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

// ── Metadatos globales ────────────────────────────────────────
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? 'https://barberia-peluqueria.vercel.app'
  ),
  title: {
    default: 'BARBERÍA — Peluquería',
    template: '%s | BARBERÍA',
  },
  description:
    'Reserva tu cita de peluquería de forma fácil y rápida. Cortes, barba, color y tratamientos capilares con un solo estilista, en Colombia.',
  keywords: [
    'peluquería',
    'barbería',
    'corte de cabello',
    'corte de barba',
    'tintura',
    'tratamiento capilar',
    'reservas online',
    'BARBERÍA',
    'peluquero',
  ],
  authors: [{ name: 'BARBERÍA' }],
  creator: 'BARBERÍA',
  publisher: 'BARBERÍA',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // ── Open Graph ───────────────────────────────────────────────
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    siteName: 'BARBERÍA',
    title: 'BARBERÍA — Peluquería',
    description:
      'Reserva tu cita de peluquería en minutos. Cortes, barba, color y tratamientos capilares.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'BARBERÍA — Peluquería',
      },
    ],
  },
  // ── Twitter / X ──────────────────────────────────────────────
  twitter: {
    card: 'summary_large_image',
    title: 'BARBERÍA — Peluquería',
    description:
      'Reserva tu cita de peluquería en minutos. Cortes, barba, color y tratamientos capilares.',
    images: ['/og-image.png'],
  },
  // ── PWA / Manifest ───────────────────────────────────────────
  manifest: '/manifest.webmanifest',
  // ── Apple (PWA en iOS) ───────────────────────────────────────
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BARBERÍA',
    startupImage: startupImages('cliente'),
  },
  // ── Iconos ───────────────────────────────────────────────────
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/icons/favicon.ico',
  },
}

// ── Layout ───────────────────────────────────────────────────
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Fondo oscuro desde el primer pintado: evita el destello/pantalla negra al abrir la app.
    <html lang="es" suppressHydrationWarning style={{ backgroundColor: '#121414' }}>
      <body style={FUENTES_VARS} className="font-sans antialiased">
        <AppSplash />
        <ErrorBoundary>{children}</ErrorBoundary>
        <PWAUpdateToast />
      </body>
    </html>
  )
}