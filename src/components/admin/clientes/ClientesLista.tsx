'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import type { ClienteConFrecuencia } from '@/services/clientes'
import { conVolver } from '@/lib/volver'

// ============================================================
// ClientesLista.tsx — Fase 19
// Lista de clientes con buscador, badge "Cliente frecuente"
// y badge "Inactivo". Búsqueda server-side via query param.
//
// Rev. nov 2026:
//  - En celular la tabla se salía de la pantalla (columnas cortadas
//    y el enlace de la ficha no se veía). Ahora en pantallas chicas
//    cada cliente es una tarjeta con todos sus datos y un botón
//    "Ver cliente" visible; la tabla se conserva desde `md`.
//  - Las fechas "YYYY-MM-DD" se interpretaban como UTC y en Colombia
//    (UTC-5) se mostraban con UN DÍA de menos. Ahora se leen como
//    fecha local.
//  - "Ver cliente" lleva `?volver=` con esta misma pantalla (búsqueda
//    y página incluidas) para que al regresar quede donde estaba.
// ============================================================

interface Props {
  clientes: ClienteConFrecuencia[]
  queryInicial: string
  /** Página actual (1-indexed). Solo aplica cuando no hay búsqueda activa. */
  pagina?: number
  porPagina?: number
  /** Total de clientes que cumplen el filtro (para calcular si hay página siguiente). */
  total?: number
}

/** Convierte "YYYY-MM-DD" (o ISO con hora) a fecha corta, sin desfase de zona horaria. */
function formatFecha(fecha?: string | null): string {
  if (!fecha) return '—'
  const soloFecha = fecha.slice(0, 10)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(soloFecha) ? new Date(`${soloFecha}T12:00:00`) : new Date(fecha)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })
}

function Etiquetas({ cliente }: { cliente: ClienteConFrecuencia }) {
  if (!cliente.es_frecuente && !cliente.inactivo) return null
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {cliente.es_frecuente && (
        <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
          Frecuente
        </span>
      )}
      {cliente.inactivo && (
        <span className="inline-flex text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
          Inactivo
        </span>
      )}
    </div>
  )
}

export function ClientesLista({ clientes, queryInicial, pagina = 1, porPagina = 50, total = clientes.length }: Props) {
  const router = useRouter()
  const [query, setQuery] = useState(queryInicial)
  const [, startTransition] = useTransition()

  const mostrandoPaginacion = !query && total > porPagina
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina))

  // Pantalla actual (con búsqueda/página): es a donde debe volver la ficha.
  const origen = (() => {
    const params = new URLSearchParams()
    if (queryInicial.trim()) params.set('q', queryInicial.trim())
    else if (pagina > 1) params.set('page', String(pagina))
    return `/admin/clientes${params.toString() ? `?${params}` : ''}`
  })()

  function handleBuscar(valor: string) {
    setQuery(valor)
    startTransition(() => {
      const params = new URLSearchParams()
      if (valor.trim()) params.set('q', valor.trim())
      router.push(`/admin/clientes${params.toString() ? `?${params}` : ''}`)
    })
  }

  function irAPagina(nuevaPagina: number) {
    startTransition(() => {
      const params = new URLSearchParams()
      if (nuevaPagina > 1) params.set('page', String(nuevaPagina))
      router.push(`/admin/clientes${params.toString() ? `?${params}` : ''}`)
    })
  }

  const botonVer = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors'

  return (
    <div className="space-y-4">
      {/* Buscador */}
      <div className="relative w-full sm:max-w-sm">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>
        <input
          type="text"
          placeholder="Buscar por nombre, telefono o email..."
          value={query}
          onChange={(e) => handleBuscar(e.target.value)}
          className="w-full pl-9 pr-4 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      {clientes.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground text-sm">
          No se encontraron clientes.
        </div>
      ) : (
        <>
          {/* ── Celular / tablet chica: una tarjeta por cliente ── */}
          <ul className="space-y-3 md:hidden">
            {clientes.map((cliente) => (
              <li key={cliente.id} className="bg-card rounded-xl border border-border p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground break-words">{cliente.nombre}</p>
                    <p className="text-sm text-muted-foreground">{cliente.telefono}</p>
                    {cliente.email && (
                      <p className="text-xs text-muted-foreground break-all">{cliente.email}</p>
                    )}
                  </div>
                  <Etiquetas cliente={cliente} />
                </div>

                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-muted/40 px-2.5 py-2">
                    <dt className="text-muted-foreground">Última visita</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{formatFecha(cliente.fecha_ultima_visita)}</dd>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-2.5 py-2">
                    <dt className="text-muted-foreground">Visitas</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{cliente.total_citas}</dd>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-2.5 py-2">
                    <dt className="text-muted-foreground">Próxima cita</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{formatFecha(cliente.proxima_cita)}</dd>
                  </div>
                </dl>

                <Link href={conVolver(`/admin/clientes/${cliente.id}`, origen)} className={`${botonVer} w-full`}>
                  Ver cliente
                </Link>
              </li>
            ))}
          </ul>

          {/* ── Escritorio: tabla ── */}
          <div className="hidden md:block bg-card rounded-xl border border-border overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 border-b border-border">
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Nombre</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Teléfono</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Última visita</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Próxima cita</th>
                  <th className="text-center px-4 py-3 font-medium text-muted-foreground">Visitas</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clientes.map((cliente) => (
                  <tr key={cliente.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{cliente.nombre}</div>
                      {cliente.email && (
                        <div className="text-xs text-muted-foreground">{cliente.email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{cliente.telefono}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatFecha(cliente.fecha_ultima_visita)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatFecha(cliente.proxima_cita)}
                    </td>
                    <td className="px-4 py-3 text-center font-medium">{cliente.total_citas}</td>
                    <td className="px-4 py-3">
                      <Etiquetas cliente={cliente} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={conVolver(`/admin/clientes/${cliente.id}`, origen)} className={botonVer}>
                        Ver cliente
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Paginación (solo en el listado completo, no en resultados de búsqueda) */}
      {mostrandoPaginacion && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted-foreground">
            Página {pagina} de {totalPaginas}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => irAPagina(pagina - 1)}
              disabled={pagina <= 1}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted/40 transition-colors"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={() => irAPagina(pagina + 1)}
              disabled={pagina >= totalPaginas}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted/40 transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
