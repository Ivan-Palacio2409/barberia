// src/app/(public)/loading.tsx
// ============================================================
// Pantalla de carga del sitio público. Está DENTRO del layout (public), así
// que la barra de navegación ya se ve y solo el contenido muestra el
// indicador. Antes se usaba el loading de la raíz: toda la pantalla quedaba
// negra con un círculo diminuto (sobre todo al abrir la app desde el ícono).
// ============================================================

export default function PublicLoading() {
  return (
    <div
      role="status"
      aria-label="Cargando"
      className="flex min-h-[70vh] flex-col items-center justify-center gap-4"
    >
      <div
        className="h-11 w-11 animate-spin rounded-full border-[3px]"
        style={{ borderColor: 'rgba(197,160,89,0.2)', borderTopColor: 'var(--pub-gold)' }}
      />
      <p className="text-sm tracking-wide" style={{ color: 'var(--pub-text-muted)' }}>
        Cargando…
      </p>
    </div>
  )
}
