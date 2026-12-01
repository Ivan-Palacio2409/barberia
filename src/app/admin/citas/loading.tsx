// src/app/admin/citas/loading.tsx
// Esqueleto de la sección Citas mientras llegan los datos (se ve al instante).

export default function CitasLoading() {
  return (
    <div className="mx-auto max-w-3xl space-y-5" role="status" aria-label="Cargando citas">
      <div className="h-8 w-32 animate-pulse rounded-lg bg-muted" />
      <div className="h-32 animate-pulse rounded-xl bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="h-20 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}
