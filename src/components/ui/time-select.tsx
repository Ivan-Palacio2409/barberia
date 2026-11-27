// src/components/ui/time-select.tsx
'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

// ============================================================
// TimeSelect — selector de hora propio (reemplaza <input type="time">)
//
// Por qué existe: el <input type="time"> nativo dibuja su propio icono
// de reloj y sus propios segmentos (hora : minutos a. m./p. m.) con un
// ancho mínimo que depende del navegador. En pantallas angostas (tarjetas
// de horario en móvil) el campo se cortaba: el icono quedaba a medias,
// el texto "06:00 p. m." se apretaba y los campos saltaban de línea.
//
// Este componente es un <select> nativo (en móvil abre el selector de
// ruedas del sistema, en escritorio la lista) con las horas mostradas en
// formato de 12 horas, un icono propio que siempre queda completo y un
// ancho que se adapta al contenedor.
//
// El valor que entra y sale es siempre "HH:MM" (24 h), igual que
// <input type="time">, así que es un reemplazo directo.
// ============================================================

const pad = (n: number) => String(n).padStart(2, '0')

/** "14:30" o "14:30:00" -> "14:30" */
export function normalizarHora(valor: string): string {
  return (valor ?? '').slice(0, 5)
}

/** "14:30" -> "2:30 p. m." */
export function formatoHora12(hhmm: string): string {
  const [hStr, mStr] = normalizarHora(hhmm).split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${pad(m)} ${sufijo}`
}

function generarOpciones(desdeMin: number, hastaMin: number, pasoMin: number): string[] {
  const out: string[] = []
  for (let t = desdeMin; t <= hastaMin; t += pasoMin) {
    out.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`)
  }
  return out
}

export interface TimeSelectProps {
  /** "HH:MM" (también acepta "HH:MM:SS") */
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  className?: string
  id?: string
  'aria-label'?: string
  /** Primera hora ofrecida, "HH:MM". Por defecto 05:00 */
  min?: string
  /** Última hora ofrecida, "HH:MM". Por defecto 23:00 */
  max?: string
  /** Salto entre opciones en minutos. Por defecto 15 */
  stepMinutes?: number
}

const aMinutos = (hhmm: string) => {
  const [h, m] = normalizarHora(hhmm).split(':').map(Number)
  return h * 60 + m
}

export const TimeSelect = React.forwardRef<HTMLSelectElement, TimeSelectProps>(
  (
    {
      value,
      onChange,
      onBlur,
      disabled,
      className,
      id,
      min = '05:00',
      max = '23:00',
      stepMinutes = 15,
      'aria-label': ariaLabel,
    },
    ref,
  ) => {
    const actual = normalizarHora(value)

    const opciones = React.useMemo(() => {
      const base = generarOpciones(aMinutos(min), aMinutos(max), stepMinutes)
      // Si el valor guardado no cae en la grilla (p. ej. 08:10 o una
      // hora fuera de rango), se agrega para no mostrar un campo vacío
      // ni cambiarlo sin querer.
      if (actual && !base.includes(actual)) {
        base.push(actual)
        base.sort()
      }
      return base
    }, [actual, min, max, stepMinutes])

    return (
      <div className={cn('relative min-w-0', className)}>
        <select
          ref={ref}
          id={id}
          value={actual}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={cn(
            'h-11 w-full min-w-0 appearance-none rounded-md border border-input bg-background',
            'pl-3 pr-9 text-sm tabular-nums text-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'transition-colors',
          )}
        >
          {opciones.map((o) => (
            <option key={o} value={o}>
              {formatoHora12(o)}
            </option>
          ))}
        </select>

        {/* Icono de reloj propio: siempre completo, no recibe clics */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 14" />
        </svg>
      </div>
    )
  },
)
TimeSelect.displayName = 'TimeSelect'