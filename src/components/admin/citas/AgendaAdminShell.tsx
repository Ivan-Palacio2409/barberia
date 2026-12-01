// src/components/admin/citas/AgendaAdminShell.tsx
'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { marcarAsistencia } from '@/services/citas'
import { ModalAgregarCita } from './ModalAgregarCita'
import type { AgendaAdmin, CitaAgenda } from '@/services/agenda-admin'

// ============================================================
// AgendaAdminShell — sección "Citas" del panel admin.
//
// Orden pensado para entrar y ver lo importante de un vistazo:
//   1. Próxima cita (tarjeta destacada)
//   2. Pendientes de hoy (compacta: muestra pocas y el resto se despliega)
//   3. Completadas de hoy (con botón "No asistió")
//   4. Citas de mañana
// Los nombres nunca se cortan con "…": si no caben, saltan de línea.
// ============================================================

const MAX_PENDIENTES_VISIBLES = 4

function formatFecha(iso: string, hoy: string, manana: string): string {
  if (iso === hoy) return 'Hoy'
  if (iso === manana) return 'Mañana'
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

function Seccion({
  titulo,
  contador,
  children,
}: {
  titulo: string
  contador?: number
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {titulo}
        {contador !== undefined && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
            {contador}
          </span>
        )}
      </h2>
      {children}
    </section>
  )
}

function Vacio({ texto }: { texto: string }) {
  return <p className="py-3 text-center text-sm text-muted-foreground">{texto}</p>
}

// ── Fila compacta ─────────────────────────────────────────────
function FilaCita({
  cita,
  accion,
}: {
  cita: CitaAgenda
  accion?: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Link
        href={`/admin/citas/${cita.id}`}
        className="flex min-w-0 flex-1 items-start gap-3 hover:opacity-80"
      >
        <span className="w-[4.6rem] shrink-0 pt-0.5 font-mono text-sm text-muted-foreground">
          {cita.hora_inicio}
          <span className="block text-[11px] leading-none opacity-70">{cita.hora_fin}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium text-foreground">
            {cita.cliente_nombre}
            {cita.en_curso && (
              <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 align-middle text-[10px] font-semibold text-green-700">
                En curso
              </span>
            )}
          </span>
          <span className="block break-words text-xs text-muted-foreground">{cita.servicios}</span>
        </span>
      </Link>
      {accion}
    </li>
  )
}

export function AgendaAdminShell({ agenda }: { agenda: AgendaAdmin }) {
  const router = useRouter()
  const [verTodas, setVerTodas] = useState(false)
  const [pendiente, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [idActivo, setIdActivo] = useState<string | null>(null)
  const [agregando, setAgregando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const { hoy, manana, proxima, hoyPendientes, hoyCompletadas, mananaCitas, resumenHoy } = agenda

  const visibles = verTodas ? hoyPendientes : hoyPendientes.slice(0, MAX_PENDIENTES_VISIBLES)
  const ocultas = hoyPendientes.length - visibles.length

  function marcar(cita: CitaAgenda, asistio: boolean) {
    setErrorMsg(null)
    setIdActivo(cita.id)
    startTransition(async () => {
      const r = await marcarAsistencia(cita.id, cita.cliente_id, asistio, 'admin')
      if (!r) {
        setErrorMsg('No se pudo actualizar la cita. Intenta de nuevo.')
      } else {
        router.refresh()
      }
      setIdActivo(null)
    })
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Citas</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {resumenHoy.pendientes} por atender · {resumenHoy.completadas} completadas hoy
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setAviso(null)
              setAgregando(true)
            }}
            className="rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            + Agregar
          </button>
          <Link href="/admin/calendario" className="text-sm font-medium text-primary hover:underline">
            Ver calendario →
          </Link>
        </div>
      </header>

      {aviso && (
        <p role="status" className="rounded-lg border border-green-600/30 bg-green-50 px-3 py-2 text-sm text-green-700">
          {aviso}
        </p>
      )}

      {agregando && (
        <ModalAgregarCita
          onCerrar={() => setAgregando(false)}
          onCreada={() => {
            setAgregando(false)
            setAviso('Cita agregada correctamente.')
            router.refresh()
          }}
        />
      )}

      {errorMsg && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMsg}
        </p>
      )}

      {/* 1. Próxima cita */}
      <section className="rounded-xl border border-primary/40 bg-card p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">
          Próxima cita{proxima ? ` · ${formatFecha(proxima.fecha, hoy, manana)}` : ''}
        </p>
        {proxima ? (
          <Link href={`/admin/citas/${proxima.id}`} className="mt-1 block hover:opacity-90">
            <p className="text-2xl font-semibold text-foreground">
              {proxima.hora_inicio} – {proxima.hora_fin}
            </p>
            <p className="mt-0.5 break-words text-base font-medium text-foreground">{proxima.cliente_nombre}</p>
            <p className="break-words text-sm text-muted-foreground">{proxima.servicios}</p>
          </Link>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No hay citas próximas.</p>
        )}
      </section>

      {/* 2. Pendientes de hoy */}
      <Seccion titulo="Pendientes de hoy" contador={hoyPendientes.length}>
        {hoyPendientes.length === 0 ? (
          <Vacio texto="No te quedan citas por atender hoy." />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {visibles.map((c) => (
                <FilaCita key={c.id} cita={c} />
              ))}
            </ul>
            {(ocultas > 0 || verTodas) && hoyPendientes.length > MAX_PENDIENTES_VISIBLES && (
              <button
                type="button"
                onClick={() => setVerTodas((v) => !v)}
                className="mt-1 w-full rounded-lg py-2 text-sm font-medium text-primary hover:bg-muted"
              >
                {verTodas ? 'Ver menos' : `Ver ${ocultas} más`}
              </button>
            )}
          </>
        )}
      </Seccion>

      {/* 3. Completadas de hoy */}
      <Seccion titulo="Completadas de hoy" contador={hoyCompletadas.length}>
        {hoyCompletadas.length === 0 ? (
          <Vacio texto="Todavía no hay citas completadas hoy." />
        ) : (
          <ul className="divide-y divide-border">
            {hoyCompletadas.map((c) => (
              <FilaCita
                key={c.id}
                cita={c}
                accion={
                  c.estado === 'no_asistio' ? (
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                        No asistió
                      </span>
                      <button
                        type="button"
                        disabled={pendiente && idActivo === c.id}
                        onClick={() => marcar(c, true)}
                        className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
                      >
                        Sí asistió
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={pendiente && idActivo === c.id}
                      onClick={() => marcar(c, false)}
                      className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
                    >
                      No asistió
                    </button>
                  )
                }
              />
            ))}
          </ul>
        )}
      </Seccion>

      {/* 4. Mañana */}
      <Seccion titulo="Citas de mañana" contador={mananaCitas.length}>
        {mananaCitas.length === 0 ? (
          <Vacio texto="No hay citas agendadas para mañana." />
        ) : (
          <ul className="divide-y divide-border">
            {mananaCitas.map((c) => (
              <FilaCita key={c.id} cita={c} />
            ))}
          </ul>
        )}
      </Seccion>
    </>
  )
}
