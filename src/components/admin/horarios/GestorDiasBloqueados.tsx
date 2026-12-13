// src/components/admin/horarios/GestorDiasBloqueados.tsx
'use client'

import { useMemo, useState } from 'react'
import type { DiaBloqueado } from '@/types'
import {
  bloquearFechas,
  desbloquearFechas,
  obtenerUltimoErrorApiAdmin,
} from '@/services/horarios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { hoyISO, hoyDate, sumarDias } from '@/lib/date-utils'

// ============================================================
// GestorDiasBloqueados — selección múltiple
//
// Antes el admin tenía que bloquear (o reabrir) los días UNO POR UNO:
// clic en el día, botón, esperar, siguiente día... Ahora:
//
//  - Cada clic en un día lo agrega o quita de la SELECCIÓN. Se puede
//    seleccionar la cantidad de días que quiera, aunque sean de meses
//    distintos (la selección se mantiene al cambiar de mes).
//  - "Seleccionar rango": primer clic = inicio, segundo clic = fin, y
//    quedan marcados todos los días de en medio (ideal para vacaciones).
//  - "Todo el mes": marca todos los días que aún no han pasado.
//  - Un solo botón bloquea todos los días libres seleccionados y otro
//    reabre todos los ya bloqueados que estén seleccionados.
//
//  - Día normal            = día en el que se trabaja.
//  - Día bloqueado (rojo)  = día libre / festivo / vacaciones.
//  - Día seleccionado      = resaltado, a la espera de la acción.
//  - Los días pasados no se pueden modificar.
// ============================================================

interface Props {
  dias: DiaBloqueado[]
  onActualizado: () => void
}

const DIAS_SEMANA = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

function toISODate(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function formatoCorto(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y.slice(2)}`
}

/** Todas las fechas entre a y b (inclusive), sin importar el orden en que lleguen. */
function fechasEntre(a: string, b: string): string[] {
  const [desde, hasta] = a <= b ? [a, b] : [b, a]
  const lista: string[] = []
  let actual = desde
  // Tope de seguridad: nunca más de ~2 años en un solo rango.
  for (let i = 0; i < 740 && actual <= hasta; i++) {
    lista.push(actual)
    actual = sumarDias(actual, 1)
  }
  return lista
}

export function GestorDiasBloqueados({ dias, onActualizado }: Props) {
  const hoy = hoyISO()

  const [mesRef, setMesRef] = useState(() => {
    const d = hoyDate()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [modoRango, setModoRango] = useState(false)
  const [inicioRango, setInicioRango] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const mapaBloqueados = useMemo(() => {
    const m = new Map<string, DiaBloqueado>()
    dias.forEach((d) => m.set(d.fecha, d))
    return m
  }, [dias])

  const celdas = useMemo(() => {
    const anio = mesRef.getFullYear()
    const mes = mesRef.getMonth()
    const primerDiaSemana = new Date(anio, mes, 1).getDay()
    const totalDias = new Date(anio, mes + 1, 0).getDate()

    const lista: { fecha: string | null; dia: number | null }[] = []
    for (let i = 0; i < primerDiaSemana; i++) lista.push({ fecha: null, dia: null })
    for (let d = 1; d <= totalDias; d++) lista.push({ fecha: toISODate(anio, mes, d), dia: d })
    return lista
  }, [mesRef])

  // La selección se divide según lo que se puede hacer con cada día.
  const seleccionOrdenada = useMemo(() => [...seleccion].sort(), [seleccion])
  const libresSel = useMemo(
    () => seleccionOrdenada.filter((f) => !mapaBloqueados.has(f)),
    [seleccionOrdenada, mapaBloqueados],
  )
  const bloqueadosSel = useMemo(
    () => seleccionOrdenada.filter((f) => mapaBloqueados.has(f)),
    [seleccionOrdenada, mapaBloqueados],
  )

  function cambiarMes(delta: number) {
    setMesRef((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  function limpiarMensajes() {
    setError('')
    setAviso('')
  }

  function limpiarSeleccion() {
    setSeleccion(new Set())
    setInicioRango(null)
    setMotivo('')
    limpiarMensajes()
  }

  function clicEnDia(fecha: string) {
    limpiarMensajes()

    if (modoRango) {
      if (!inicioRango) {
        // Primer clic: queda como inicio del rango.
        setInicioRango(fecha)
        setSeleccion((prev) => new Set(prev).add(fecha))
        return
      }
      // Segundo clic: se marcan todos los días de en medio (menos los pasados).
      const rango = fechasEntre(inicioRango, fecha).filter((f) => f >= hoy)
      setSeleccion((prev) => {
        const nueva = new Set(prev)
        rango.forEach((f) => nueva.add(f))
        return nueva
      })
      setInicioRango(null)
      return
    }

    setSeleccion((prev) => {
      const nueva = new Set(prev)
      if (nueva.has(fecha)) nueva.delete(fecha)
      else nueva.add(fecha)
      return nueva
    })
  }

  function seleccionarTodoElMes() {
    limpiarMensajes()
    const anio = mesRef.getFullYear()
    const mes = mesRef.getMonth()
    const totalDias = new Date(anio, mes + 1, 0).getDate()
    setSeleccion((prev) => {
      const nueva = new Set(prev)
      for (let d = 1; d <= totalDias; d++) {
        const f = toISODate(anio, mes, d)
        if (f >= hoy) nueva.add(f)
      }
      return nueva
    })
  }

  function alternarModoRango() {
    setModoRango((v) => !v)
    setInicioRango(null)
    limpiarMensajes()
  }

  async function confirmarBloqueo() {
    if (libresSel.length === 0) return
    setGuardando(true)
    limpiarMensajes()
    const resultado = await bloquearFechas(libresSel, motivo.trim() || undefined)
    setGuardando(false)

    if (!resultado) {
      setError(
        `No se pudieron bloquear los días${obtenerUltimoErrorApiAdmin() ? `: ${obtenerUltimoErrorApiAdmin()}` : '.'}`,
      )
      return
    }

    const n = resultado.bloqueados.length + resultado.ya_bloqueados
    let mensaje = `Se bloque${n === 1 ? 'ó' : 'aron'} ${n} día${n === 1 ? '' : 's'}.`
    if (resultado.citas_afectadas > 0) {
      mensaje += ` Ojo: ya hay ${resultado.citas_afectadas} cita${resultado.citas_afectadas === 1 ? '' : 's'} agendada${resultado.citas_afectadas === 1 ? '' : 's'} en esos días (siguen vigentes). Revísalas en Citas.`
    }

    // Se quitan de la selección solo los días ya procesados; los bloqueados
    // que seguían seleccionados para reabrir se conservan.
    setSeleccion((prev) => {
      const nueva = new Set(prev)
      libresSel.forEach((f) => nueva.delete(f))
      return nueva
    })
    setMotivo('')
    setAviso(mensaje)
    onActualizado()
  }

  async function confirmarDesbloqueo() {
    if (bloqueadosSel.length === 0) return
    setGuardando(true)
    limpiarMensajes()
    const ids = bloqueadosSel
      .map((f) => mapaBloqueados.get(f)?.id)
      .filter((id): id is string => Boolean(id))
    const ok = await desbloquearFechas(ids)
    setGuardando(false)

    if (!ok) {
      setError(
        `No se pudieron reabrir los días${obtenerUltimoErrorApiAdmin() ? `: ${obtenerUltimoErrorApiAdmin()}` : '. Intenta de nuevo.'}`,
      )
      return
    }

    const n = ids.length
    setSeleccion((prev) => {
      const nueva = new Set(prev)
      bloqueadosSel.forEach((f) => nueva.delete(f))
      return nueva
    })
    setAviso(`Se reabri${n === 1 ? 'ó' : 'eron'} ${n} día${n === 1 ? '' : 's'}.`)
    onActualizado()
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      {/* Calendario */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => cambiarMes(-1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            aria-label="Mes anterior"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <span className="text-sm font-medium text-foreground">
            {MESES[mesRef.getMonth()]} de {mesRef.getFullYear()}
          </span>
          <button
            onClick={() => cambiarMes(1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            aria-label="Mes siguiente"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        {/* Herramientas de selección */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={alternarModoRango}
            aria-pressed={modoRango}
            className={[
              'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
              modoRango
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-foreground hover:bg-muted',
            ].join(' ')}
          >
            {modoRango ? 'Rango activado' : 'Seleccionar rango'}
          </button>
          <button
            type="button"
            onClick={seleccionarTodoElMes}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            Todo el mes
          </button>
          {seleccion.size > 0 && (
            <button
              type="button"
              onClick={limpiarSeleccion}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Limpiar selección
            </button>
          )}
        </div>

        {modoRango && (
          <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {inicioRango
              ? `Inicio: ${formatoCorto(inicioRango)}. Ahora toca el último día del rango.`
              : 'Toca el primer día del rango y luego el último.'}
          </p>
        )}

        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-1">
          {DIAS_SEMANA.map((d, i) => <div key={i} className="py-1">{d}</div>)}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {celdas.map((c, i) => {
            if (!c.fecha) return <div key={i} />

            const bloqueado = mapaBloqueados.has(c.fecha)
            const pasado = c.fecha < hoy
            const esHoy = c.fecha === hoy
            const seleccionado = seleccion.has(c.fecha)

            let estilo: string
            if (pasado) {
              estilo = 'text-muted-foreground/40 cursor-not-allowed'
            } else if (seleccionado) {
              estilo = bloqueado
                ? 'bg-destructive text-white ring-2 ring-destructive/40'
                : 'bg-primary text-primary-foreground ring-2 ring-primary/40'
            } else if (bloqueado) {
              estilo = 'bg-destructive/15 text-destructive hover:bg-destructive/25'
            } else {
              estilo = 'text-foreground hover:bg-muted'
            }

            return (
              <button
                key={c.fecha}
                type="button"
                disabled={pasado}
                aria-pressed={seleccionado}
                onClick={() => clicEnDia(c.fecha as string)}
                className={[
                  'aspect-square rounded-lg text-sm font-medium transition-colors flex items-center justify-center relative',
                  estilo,
                  esHoy && !seleccionado ? 'ring-1 ring-primary/50' : '',
                ].join(' ')}
              >
                {c.dia}
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-destructive/25" /> Día libre / festivo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-border" /> Día de trabajo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Seleccionado
          </span>
        </div>
      </div>

      {/* Panel de la selección */}
      <div className="rounded-xl border border-border bg-card p-4 h-fit">
        {seleccion.size === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Toca los días del calendario que quieras bloquear (marcarlos como no laborados) o reabrir.
              Puedes seleccionar todos los que necesites, incluso de meses distintos.
            </p>
            <p className="text-xs text-muted-foreground">
              Para vacaciones o varios días seguidos usa <span className="font-medium text-foreground">Seleccionar rango</span>.
            </p>
            {aviso && <p className="text-xs text-foreground">{aviso}</p>}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">
              {seleccion.size} día{seleccion.size === 1 ? '' : 's'} seleccionado{seleccion.size === 1 ? '' : 's'}
            </p>

            {/* Lista de días elegidos */}
            <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
              {seleccionOrdenada.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => clicEnDia(f)}
                  title="Quitar de la selección"
                  className={[
                    'rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-70',
                    mapaBloqueados.has(f)
                      ? 'bg-destructive/15 text-destructive'
                      : 'bg-primary/10 text-primary',
                  ].join(' ')}
                >
                  {formatoCorto(f)} ✕
                </button>
              ))}
            </div>

            {libresSel.length > 0 && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Motivo (opcional)</label>
                  <Input
                    type="text"
                    placeholder="Ej. Festivo, vacaciones..."
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                </div>
                <Button onClick={confirmarBloqueo} disabled={guardando} className="w-full">
                  {guardando
                    ? 'Guardando...'
                    : `Bloquear ${libresSel.length} día${libresSel.length === 1 ? '' : 's'}`}
                </Button>
              </div>
            )}

            {bloqueadosSel.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {bloqueadosSel.length} de los seleccionados ya {bloqueadosSel.length === 1 ? 'está bloqueado' : 'están bloqueados'}.
                </p>
                <Button
                  onClick={confirmarDesbloqueo}
                  disabled={guardando}
                  variant="outline"
                  className="w-full"
                >
                  {guardando
                    ? 'Guardando...'
                    : `Reabrir ${bloqueadosSel.length} día${bloqueadosSel.length === 1 ? '' : 's'}`}
                </Button>
              </div>
            )}

            {aviso && <p className="text-xs text-foreground">{aviso}</p>}
            {error && <p className="text-xs text-destructive">{error}</p>}

            <button
              type="button"
              onClick={limpiarSeleccion}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Cancelar selección
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
