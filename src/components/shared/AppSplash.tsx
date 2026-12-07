// src/components/shared/AppSplash.tsx
'use client'

import { useEffect, useState } from 'react'

// ============================================================
// AppSplash — pantalla de carga que se ve en cuanto llega el HTML.
// Antes, al abrir la app desde el ícono, se veía una pantalla negra hasta que
// cargaba el CSS y React. Esto se pinta con estilos propios (sin depender de
// Tailwind ni de fuentes) y desaparece solo cuando la app ya está lista.
// ============================================================

export function AppSplash() {
  const [listo, setListo] = useState(false)

  useEffect(() => {
    // Un instante después de hidratar, para que no parpadee.
    const t = setTimeout(() => setListo(true), 150)
    return () => clearTimeout(t)
  }, [])

  if (listo) return null

  return (
    <div
      role="status"
      aria-label="Cargando"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        background: '#121414',
        color: '#9a8f80',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 14,
        letterSpacing: '0.03em',
      }}
    >
      <style>{`@keyframes app-splash-giro{to{transform:rotate(360deg)}}`}</style>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: '3px solid rgba(197,160,89,0.2)',
          borderTopColor: '#c5a059',
          animation: 'app-splash-giro 0.8s linear infinite',
        }}
      />
      <span>Cargando…</span>
    </div>
  )
}
