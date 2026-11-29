// src/components/admin/lista-espera/ListaEsperaAdminShell.tsx
'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { EstadoBadge } from '@/components/lista-espera/EstadoBadge'
import {
  actionNotificarListaEspera,
  actionConvertirListaEspera,
  actionCancelarListaEspera,
  actionRestaurarListaEspera,
} from '@/app/actions/lista-espera-admin'
import type { ListaEsperaConCliente } from '@/services/lista-espera-admin'
import type { EstadoListaEspera } from '@/types'
import { ModalWhatsApp } from './ModalWhatsApp'
import { useConfirm } from '@/components/shared/ConfirmDialog'
import {
  construirEnlaceWhatsApp,
  mensajeCitaAgendada,
  mensajeCupoDisponible,
} from '@/lib/whatsapp'

// ============================================================
// ListaEsperaAdminShell.tsx — Fase 23
// Panel admin de lista de espera: tabla, filtros, acciones.
// ============================================================

interface ListaEsperaAdminShellProps {
  solicitudes: ListaEsperaConCliente[]
  resumen: {
    en_espera: number
    notificado: number
    convertido: number
    cancelado: number
    total: number
  }
}

type FiltroEstado = EstadoListaEspera | 'todas'

const FILTROS: { id: FiltroEstado; label: string }[] = [
  { id: 'todas',      label: 'Todas' },
  { id: 'en_espera',  label: 'En espera' },
  { id: 'notificado', label: 'Avisadas' },
  { id: 'convertido', label: 'Agendadas' },
  { id: 'cancelado',  label: 'Canceladas' },
]

function formatFecha(s: string) {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-CO', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

function formatHora(h?: string | null) {
  if (!h) return null
  const [hh, mm] = h.slice(0, 5).split(':').map(Number)
  const sufijo = hh >= 12 ? 'p. m.' : 'a. m.'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${h12}:${String(mm).padStart(2, '0')} ${sufijo}`
}

function formatFechaCorta(s: string) {
  return new Date(s).toLocaleDateString('es-CO', {
    day: 'numeric', month: 'short',
  })
}

// Mensaje de WhatsApp según el estado de la solicitud (para el botón
// "WhatsApp" de cada fila): si ya está agendada se confirma la cita;
// si no, se avisa que hay cupo.
function mensajeParaSolicitud(s: ListaEsperaConCliente): string {
  const datos = { nombre: s.cliente.nombre, fecha: s.fecha_solicitada, hora: s.hora_solicitada }
  return s.estado === 'convertido' ? mensajeCitaAgendada(datos) : mensajeCupoDisponible(datos)
}

// Datos del modal de WhatsApp que se abre tras una acción
interface ModalWhatsAppState {
  titulo: string
  resumen: string
  nombre: string
  telefono: string
  mensaje: string
}

// Boton de accion individual
function AccionBtn({
  label,
  onClick,
  variant = 'default',
  disabled = false,
  title,
}: {
  label: string
  onClick: () => void
  variant?: 'default' | 'success' | 'danger' | 'muted'
  disabled?: boolean
  title?: string
}) {
  const styles = {
    default:  'border-primary/30 text-primary hover:bg-primary/5',
    success:  'border-green-300 text-green-700 hover:bg-green-50',
    danger:   'border-red-300 text-red-600 hover:bg-red-50',
    muted:    'border-border text-muted-foreground hover:bg-muted',
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
        styles[variant]
      )}
    >
      {label}
    </button>
  )
}

export function ListaEsperaAdminShell({
  solicitudes: inicial,
  resumen,
}: ListaEsperaAdminShellProps) {
  const [solicitudes, setSolicitudes] = useState(inicial)
  const [filtro, setFiltro] = useState<FiltroEstado>('todas')
  const [busqueda, setBusqueda] = useState('')
  const [accionId, setAccionId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [modalWhatsApp, setModalWhatsApp] = useState<ModalWhatsAppState | null>(null)
  const [, startTransition] = useTransition()
  const { confirmar, dialogo } = useConfirm()

  const filtradas = solicitudes.filter(s => {
    const okEstado = filtro === 'todas' || s.estado === filtro
    const okBusqueda = !busqueda ||
      s.cliente.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      s.cliente.telefono.includes(busqueda) ||
      s.fecha_solicitada.includes(busqueda)
    return okEstado && okBusqueda
  })

  function actualizarEstado(id: string, nuevoEstado: EstadoListaEspera) {
    setSolicitudes(prev =>
      prev.map(s => s.id === id ? { ...s, estado: nuevoEstado } : s)
    )
  }

  async function ejecutarAccion<R extends { error?: string }>(
    id: string,
    accion: () => Promise<R>,
    nuevoEstado: EstadoListaEspera,
    onExito?: (resultado: R) => void
  ) {
    setAccionId(id)
    setErrorMsg(null)
    const result = await accion()
    if (result.error) {
      setErrorMsg(result.error)
    } else {
      startTransition(() => actualizarEstado(id, nuevoEstado))
      onExito?.(result)
    }
    setAccionId(null)
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Lista de espera</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Personas que quisieron reservar un día u hora que ya estaba lleno.
        </p>
      </div>

      {/* Explicación — qué es esta lista y qué hace cada botón */}
      <div className="rounded-xl border border-border bg-card p-4 text-sm">
        <p className="font-medium text-foreground">
          Las reservas normales no pasan por aquí: quedan confirmadas al instante.
        </p>
        <p className="mt-1 text-muted-foreground">
          Esta lista es solo para quien pidió un horario sin cupo. Si se libera un espacio, tú decides:
        </p>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          <li className="flex gap-2">
            <span className="mt-0.5 shrink-0 rounded-md border border-primary/30 px-2 py-0.5 text-xs font-medium text-primary">
              Avisar que hay cupo
            </span>
            <span>abre su WhatsApp con un mensaje listo para avisarle que se liberó espacio. No crea ninguna cita.</span>
          </li>
          <li className="flex gap-2">
            <span className="mt-0.5 shrink-0 rounded-md border border-green-300 px-2 py-0.5 text-xs font-medium text-green-700">
              Agendar cita
            </span>
            <span>crea la cita ya confirmada en el calendario, en la fecha y hora que pidió, y abre su WhatsApp con los detalles listos para enviarle.</span>
          </li>
        </ul>
      </div>

      {/* Error global */}
      {errorMsg && (
        <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {errorMsg}
        </div>
      )}

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'En espera',  value: resumen.en_espera,  color: 'text-amber-600',  bg: 'bg-amber-50'  },
          { label: 'Avisadas',    value: resumen.notificado, color: 'text-blue-600',   bg: 'bg-blue-50'   },
          { label: 'Agendadas',   value: resumen.convertido, color: 'text-green-600',  bg: 'bg-green-50'  },
          { label: 'Canceladas',  value: resumen.cancelado,  color: 'text-red-500',    bg: 'bg-red-50'    },
        ].map(c => (
          <div key={c.label} className="bg-card rounded-xl border border-border p-4">
            <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center mb-2', c.bg)}>
              <span className={cn('text-sm font-bold', c.color)}>{c.value}</span>
            </div>
            <p className="text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Filtros + busqueda */}
      <div className="flex flex-wrap gap-3 items-center">
        {/* Busqueda */}
        <div className="relative flex-1 min-w-48">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Buscar por nombre, telefono o fecha..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-card focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>

        {/* Filtros estado */}
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map(f => (
            <button
              key={f.id}
              onClick={() => setFiltro(f.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                filtro === f.id
                  ? 'bg-primary text-white border-primary'
                  : 'bg-card text-muted-foreground border-border hover:border-primary/40'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-muted-foreground ml-auto">
          {filtradas.length} {filtradas.length === 1 ? 'solicitud' : 'solicitudes'}
        </span>
      </div>

      {/* Tabla / Lista */}
      {filtradas.length === 0 ? (
        <div className="bg-card rounded-xl border border-border py-16 text-center">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto text-muted-foreground mb-3">
            <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" />
            <line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
          </svg>
          <p className="text-sm text-muted-foreground">No hay solicitudes con este filtro.</p>
        </div>
      ) : (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          {/* Cabecera tabla — solo en desktop */}
          <div className="hidden md:grid md:grid-cols-[1fr_140px_120px_180px_160px] gap-4 px-5 py-3 bg-muted/30 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wide">
            <span>Cliente</span>
            <span>Fecha solicitada</span>
            <span>Estado</span>
            <span>Servicios deseados</span>
            <span className="text-right">Acciones</span>
          </div>

          <div className="divide-y divide-border">
            {filtradas.map(s => {
              const enProgreso = accionId === s.id
              return (
                <div
                  key={s.id}
                  className={cn(
                    'px-5 py-4 transition-colors',
                    enProgreso && 'opacity-60 pointer-events-none',
                    'md:grid md:grid-cols-[1fr_140px_120px_180px_160px] md:gap-4 md:items-center'
                  )}
                >
                  {/* Cliente */}
                  <div className="mb-3 md:mb-0">
                    <p className="font-medium text-sm text-foreground">{s.cliente.nombre}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{s.cliente.telefono}</p>
                    {s.cliente.email && (
                      <p className="text-xs text-muted-foreground truncate max-w-[200px]">{s.cliente.email}</p>
                    )}
                  </div>

                  {/* Fecha */}
                  <div className="mb-3 md:mb-0">
                    <p className="text-sm text-foreground font-medium hidden md:block">
                      {formatFechaCorta(s.fecha_solicitada)}
                    </p>
                    <p className="text-xs text-muted-foreground md:hidden">
                      Fecha: {formatFecha(s.fecha_solicitada)}
                    </p>
                    {formatHora(s.hora_solicitada) && (
                      <p className="text-xs font-medium text-foreground mt-0.5">
                        Hora: {formatHora(s.hora_solicitada)}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Recibida: {formatFechaCorta(s.created_at)}
                    </p>
                  </div>

                  {/* Estado */}
                  <div className="mb-3 md:mb-0">
                    <EstadoBadge estado={s.estado} />
                  </div>

                  {/* Servicios */}
                  <div className="mb-3 md:mb-0">
                    {s.servicios_deseados ? (
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                        {s.servicios_deseados}
                      </p>
                    ) : (
                      <span className="text-xs text-muted-foreground/50 italic">No especificados</span>
                    )}
                  </div>

                  {/* Acciones */}
                  <div className="flex flex-wrap gap-1.5 md:justify-end">
                    {/* Ver cliente */}
                    <Link
                      href={`/admin/clientes/${s.cliente.id}?volver=${encodeURIComponent('/admin/lista-espera')}`}
                      className="px-2.5 py-1 rounded-md text-xs font-medium border border-border text-muted-foreground hover:bg-muted transition-colors"
                    >
                      Ver cliente
                    </Link>

                    {/* WhatsApp — abre el chat del cliente con el mensaje listo.
                        Sirve para reenviar el aviso las veces que haga falta. */}
                    {s.estado !== 'cancelado' && (() => {
                      const enlace = construirEnlaceWhatsApp(s.cliente.telefono, mensajeParaSolicitud(s))
                      return enlace ? (
                        <a
                          href={enlace}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={s.estado === 'convertido'
                            ? 'Abre el WhatsApp del cliente con los detalles de su cita.'
                            : 'Abre el WhatsApp del cliente para avisarle que hay cupo.'}
                          className="px-2.5 py-1 rounded-md text-xs font-medium border border-green-300 text-green-700 hover:bg-green-50 transition-colors"
                        >
                          WhatsApp
                        </a>
                      ) : (
                        <span
                          title="El teléfono de este cliente no parece válido."
                          className="px-2.5 py-1 rounded-md text-xs font-medium border border-border text-muted-foreground/50 cursor-not-allowed"
                        >
                          WhatsApp
                        </span>
                      )
                    })()}

                    {/* Avisar que hay cupo — solo si en_espera */}
                    {s.estado === 'en_espera' && (
                      <AccionBtn
                        label="Avisar que hay cupo"
                        title="Abre el WhatsApp del cliente con un mensaje avisando que se liberó espacio. No crea la cita."
                        variant="default"
                        disabled={enProgreso}
                        onClick={() => ejecutarAccion(
                          s.id,
                          () => actionNotificarListaEspera(s.id),
                          'notificado',
                          () => setModalWhatsApp({
                            titulo: 'Cupo avisado',
                            resumen: `${formatFecha(s.fecha_solicitada)}${formatHora(s.hora_solicitada) ? ` · ${formatHora(s.hora_solicitada)}` : ''}`,
                            nombre: s.cliente.nombre,
                            telefono: s.cliente.telefono,
                            mensaje: mensajeCupoDisponible({
                              nombre: s.cliente.nombre,
                              fecha: s.fecha_solicitada,
                              hora: s.hora_solicitada,
                            }),
                          })
                        )}
                      />
                    )}

                    {/* Agendar cita — si en_espera o notificado */}
                    {(s.estado === 'en_espera' || s.estado === 'notificado') && (
                      <AccionBtn
                        label="Agendar cita"
                        title="Crea la cita confirmada en el calendario con la fecha y hora que pidió el cliente y abre su WhatsApp con los detalles."
                        variant="success"
                        disabled={enProgreso}
                        onClick={async () => {
                          const hora = formatHora(s.hora_solicitada)
                          const ok = await confirmar({
                            titulo: 'Agendar cita',
                            descripcion: (
                              <>
                                ¿Agendar la cita de <strong className="text-foreground">{s.cliente.nombre}</strong> el{' '}
                                {formatFecha(s.fecha_solicitada)}{hora ? ` a las ${hora}` : ''}?
                                <br /><br />
                                Quedará confirmada en el calendario y se abrirá su WhatsApp con los detalles para que se los envíes.
                              </>
                            ),
                            confirmarTexto: 'Agendar',
                            variante: 'default',
                          })
                          if (!ok) return
                          void ejecutarAccion(
                            s.id,
                            () => actionConvertirListaEspera(s.id),
                            'convertido',
                            (resultado) => {
                              const c = resultado.cita
                              const horaIni = c?.hora_inicio ?? s.hora_solicitada
                              setModalWhatsApp({
                                titulo: 'Cita agendada',
                                resumen: `${formatFecha(s.fecha_solicitada)}${formatHora(horaIni) ? ` · ${formatHora(horaIni)}` : ''}`,
                                nombre: s.cliente.nombre,
                                telefono: s.cliente.telefono,
                                mensaje: mensajeCitaAgendada({
                                  nombre: s.cliente.nombre,
                                  fecha: c?.fecha ?? s.fecha_solicitada,
                                  hora: horaIni,
                                  horaFin: c?.hora_fin,
                                  servicios: c?.servicios,
                                  precioTotal: c?.precio_total,
                                }),
                              })
                            }
                          )
                        }}
                      />
                    )}

                    {/* Cancelar — si activa */}
                    {(s.estado === 'en_espera' || s.estado === 'notificado') && (
                      <AccionBtn
                        label="Cancelar"
                        variant="danger"
                        disabled={enProgreso}
                        onClick={() => ejecutarAccion(
                          s.id,
                          () => actionCancelarListaEspera(s.id),
                          'cancelado'
                        )}
                      />
                    )}

                    {/* Restaurar — si cancelado */}
                    {s.estado === 'cancelado' && (
                      <AccionBtn
                        label="Restaurar"
                        variant="muted"
                        disabled={enProgreso}
                        onClick={() => ejecutarAccion(
                          s.id,
                          () => actionRestaurarListaEspera(s.id),
                          'en_espera'
                        )}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Mensaje de WhatsApp listo para enviar (tras Agendar / Avisar cupo) */}
      {modalWhatsApp && (
        <ModalWhatsApp
          {...modalWhatsApp}
          onClose={() => setModalWhatsApp(null)}
        />
      )}

      {dialogo}
    </div>
  )
}