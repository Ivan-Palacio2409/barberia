// src/components/auth/BotonVolver.tsx
import Link from 'next/link'

// ============================================================
// BotonVolver.tsx
// Enlace "Volver" para las pantallas de inicio de sesión, registro y
// recuperación de contraseña, que antes no tenían forma de regresar.
// Es un <Link> (no un botón con router.back()) para que SIEMPRE
// lleve a un destino conocido y no dependa del historial del
// navegador, que al saltar entre login <-> registro se vuelve un
// laberinto de pantallas de auth.
// ============================================================

interface Props {
  href: string
  etiqueta?: string
  /** 'claro' para las pantallas de cliente; 'oscuro' para el login de admin. */
  tono?: 'claro' | 'oscuro'
  className?: string
}

export function BotonVolver({ href, etiqueta = 'Volver', tono = 'claro', className = '' }: Props) {
  const estilo =
    tono === 'oscuro'
      ? { color: 'var(--pub-text-muted)' }
      : undefined
  return (
    <Link
      href={href}
      aria-label={etiqueta}
      style={estilo}
      className={
        `inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-medium transition-colors ` +
        (tono === 'oscuro'
          ? 'hover:bg-[color:var(--pub-gold-soft)]'
          : 'text-gray-500 hover:bg-black/[0.04] hover:text-gray-800') +
        (className ? ` ${className}` : '')
      }
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
      </svg>
      {etiqueta}
    </Link>
  )
}
