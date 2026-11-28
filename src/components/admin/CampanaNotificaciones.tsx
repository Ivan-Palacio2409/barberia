// src/components/admin/CampanaNotificaciones.tsx
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  getAlertasAdminClient,
  countAlertasAdminNoLeidasClient,
  marcarAlertasAdminLeidasClient,
  type AlertaAdmin,
} from '@/services/notificaciones-admin'
import { useNotificacionesAdminRealtime } from '@/hooks/useNotificacionesAdminRealtime'
import { cn } from '@/lib/utils'

// ============================================================
// CampanaNotificaciones.tsx — Fase 28, reescrito jul 2026
//
// QA jul 2026: antes esta campana era solo un link a
// /admin/notificaciones y su contador ("pendientes") en realidad
// contaba TODA la cola de envios pendientes (recordatorios,
// confirmaciones, etc.) — no tenia nada que ver con "avisos nuevos
// para la administradora". Ahora:
//
//   1. Es un dropdown (como la campana del cliente): al hacer clic
//      se ven las notificaciones ahi mismo, sin salir de la pagina.
//   2. Solo avisa de 3 eventos: nueva reserva, cancelacion de una
//      reserva, y nueva resena (los unicos que pidio la
//      administradora).
//   3. El estado "leida" se guarda en la base de datos (columna
//      notificaciones.leida, migracion 042): al abrir la campana se
//      marcan como leidas ahi mismo, y esto persiste aunque se
//      recargue la pagina o se cierre sesion. El contador solo
//      vuelve a subir cuando llega una alerta realmente nueva.
// ============================================================

const TIPOS_LABEL: Record<string, string> = {
  nueva_reserva_admin: 'Nueva reserva',
  cancelacion_cita: 'Reserva cancelada',
  nueva_resena_admin: 'Nueva reseña',
}

function formatRelativo(s: string) {
  const diff = Date.now() - new Date(s).getTime()
  const m = Math.floor(diff / 60000)
  const h = Math.floor(diff / 3600000)
  const d = Math.floor(diff / 86400000)
  if (m < 1) return 'Ahora mismo'
  if (m < 60) return `Hace ${m} min`
  if (h < 24) return `Hace ${h}h`
  return `Hace ${d}d`
}

interface CampanaNotificacionesProps {
  pendientesInicial: number
}

export function CampanaNotificaciones({ pendientesInicial }: CampanaNotificacionesProps) {
  const [alertas, setAlertas] = useState<AlertaAdmin[]>([])
  const [noLeidas, setNoLeidas] = useState(pendientesInicial)
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  // Posición vertical del panel en móvil (px desde el borde superior de
  // la pantalla), calculada al abrir a partir de la campana. La barra
  // superior no es `sticky`, así que no se puede asumir una altura fija.
  const [topMovil, setTopMovil] = useState(60)
  const recargaPendiente = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cargar = useCallback(async () => {
    const [lista, conteo] = await Promise.all([
      getAlertasAdminClient(10),
      countAlertasAdminNoLeidasClient(),
    ])
    setAlertas(lista)
    setNoLeidas(conteo)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const recargar = useCallback(() => {
    if (recargaPendiente.current) clearTimeout(recargaPendiente.current)
    recargaPendiente.current = setTimeout(cargar, 400)
  }, [cargar])

  // Cualquier cambio en notificaciones puede afectar las alertas del
  // admin (nueva reserva, cancelacion, resena) — recargamos. Al
  // (re)conectar el canal tambien se recarga, por si llego algo
  // mientras la conexion estaba caida.
  useNotificacionesAdminRealtime(
    () => recargar(),
    () => recargar()
  )

  // Respaldo por si Realtime no entrega el evento (conexion caida,
  // Realtime sin habilitar, token vencido...): se vuelve a consultar
  // cuando la pestana recupera el foco y cada 30 s mientras esta
  // visible. Asi una reserva nueva siempre llega a la campana.
  useEffect(() => {
    function alVolver() {
      if (document.visibilityState === 'visible') recargar()
    }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    const intervalo = setInterval(() => {
      if (document.visibilityState === 'visible') cargar()
    }, 30_000)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
      clearInterval(intervalo)
    }
  }, [cargar, recargar])

  // Cerrar al hacer click fuera
  useEffect(() => {
    function handleClick(e: MouseEvent | TouchEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    // Si la página se desplaza (fuera del propio panel), se cierra:
    // en móvil el panel es `fixed` y quedaría separado de la campana.
    function handleScroll(e: Event) {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return
      setOpen(false)
    }
    if (open) {
      document.addEventListener('mousedown', handleClick)
      document.addEventListener('touchstart', handleClick)
      document.addEventListener('keydown', handleKey)
      window.addEventListener('scroll', handleScroll, true)
    }
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('touchstart', handleClick)
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [open])

  async function handleAbrir() {
    const nuevoEstado = !open
    if (nuevoEstado && botonRef.current) {
      setTopMovil(Math.round(botonRef.current.getBoundingClientRect().bottom + 10))
    }
    setOpen(nuevoEstado)
    if (nuevoEstado && noLeidas > 0) {
      // Marcar como leidas en la base de datos de inmediato (optimista
      // en la UI) para que quede persistido aunque se recargue la
      // pagina o se cierre sesion.
      setAlertas(prev => prev.map(a => ({ ...a, leida: true })))
      setNoLeidas(0)
      await marcarAlertasAdminLeidasClient()
    }
  }

  return (
    <div ref={panelRef} className="relative">
      <button
        ref={botonRef}
        onClick={handleAbrir}
        className="relative w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        aria-label={noLeidas > 0 ? `${noLeidas} notificaciones nuevas` : 'Notificaciones'}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {noLeidas > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-white text-[10px] font-bold flex items-center justify-center leading-none">
            {noLeidas > 99 ? '99+' : noLeidas}
          </span>
        )}
      </button>

      {open && (
        // Móvil y tablet pequeña (< md = 768px): panel fijo bajo la barra
        // superior, con 12px de margen a cada lado.
        // OJO: en este proyecto `sm` NO es 640px sino 390px (ver
        // tailwind.config.ts). Antes el dropdown anclado a la campana
        // (`absolute right-0 w-80`) arrancaba en `sm`, así que en un
        // celular de ~400-500px de ancho se aplicaba en vez del panel
        // fijo y se salía por la izquierda (texto cortado). Ahora el
        // dropdown anclado solo se usa desde `md`.
        <div
          role="dialog"
          aria-label="Notificaciones"
          style={{ '--campana-top': `${topMovil}px` } as React.CSSProperties}
          className="fixed inset-x-3 top-[var(--campana-top)] z-50 overflow-hidden rounded-2xl border border-border bg-card shadow-xl md:absolute md:inset-x-auto md:right-0 md:top-11 md:w-80 md:shadow-lg"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Notificaciones</p>
            <Link
              href="/admin/notificaciones"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Ver todas
            </Link>
          </div>

          {alertas.length === 0 ? (
            <div className="py-10 text-center">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-2 text-muted-foreground">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <p className="text-xs text-muted-foreground">Sin notificaciones aún</p>
            </div>
          ) : (
            <ul className="max-h-[min(20rem,60vh)] divide-y divide-border overflow-y-auto overscroll-contain">
              {alertas.map(a => (
                <li
                  key={a.id}
                  className={cn('px-4 py-3 flex items-start gap-3', !a.leida && 'bg-muted/50')}
                >
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-primary/10">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="break-words text-sm leading-snug text-foreground">
                      {TIPOS_LABEL[a.tipo] ?? a.tipo}
                      {a.cliente?.nombre ? ` — ${a.cliente.nombre}` : ''}
                    </p>
                    <p className="text-xs mt-0.5 text-muted-foreground">
                      {formatRelativo(a.fecha_programada)}
                    </p>
                  </div>
                  {!a.leida && (
                    <span className="w-2 h-2 rounded-full shrink-0 mt-1.5 bg-primary" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}