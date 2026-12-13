'use client'

// src/components/public/BackToTop.tsx
// Botón "Volver arriba" del footer. Es un Client Component aparte
// para que el Footer siga siendo Server Component (lee Supabase).

import { ArrowUp } from 'lucide-react'

export function BackToTop() {
  function subir() {
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducir ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={subir}
      aria-label="Volver arriba"
      className="group inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-all hover:border-[var(--pub-gold)] hover:text-[var(--pub-gold-strong)]"
      style={{ borderColor: 'var(--pub-border-strong)', color: 'var(--pub-text-muted)' }}
    >
      Volver arriba
      <ArrowUp size={14} className="transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
    </button>
  )
}