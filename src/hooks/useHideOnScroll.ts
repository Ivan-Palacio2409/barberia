'use client'

// ============================================================
// src/hooks/useHideOnScroll.ts
// Devuelve `hidden = true` cuando el usuario baja haciendo scroll
// y `false` apenas sube un poco (patrón "headroom").
//
//  - Baja más de `downThreshold` px  -> se oculta.
//  - Sube más de `upThreshold` px    -> aparece de inmediato.
//  - Cerca del tope de la página (`topOffset`) siempre es visible.
//  - Ignora el "rebote" de iOS en los extremos de la página.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react'

interface Options {
  /** Px hacia abajo (acumulados) antes de ocultar. */
  downThreshold?: number
  /** Px hacia arriba (acumulados) antes de mostrar. Pequeño = aparece "de una". */
  upThreshold?: number
  /** Mientras el scroll esté por encima de este valor, siempre visible. */
  topOffset?: number
  /** true = forzar visible (ej. menú móvil abierto). */
  disabled?: boolean
}

export function useHideOnScroll({
  downThreshold = 10,
  upThreshold = 3,
  topOffset = 80,
  disabled = false,
}: Options = {}) {
  const [hidden, setHidden] = useState(false)
  const lastY = useRef(0)
  const acumulado = useRef(0)
  const ticking = useRef(false)

  useEffect(() => {
    lastY.current = window.scrollY

    const actualizar = () => {
      ticking.current = false
      // En iOS scrollY puede ser negativo durante el rebote superior.
      const y = Math.max(window.scrollY, 0)

      if (y <= topOffset) {
        acumulado.current = 0
        lastY.current = y
        setHidden(false)
        return
      }

      // Rebote inferior de iOS: se ignora para no mostrar la barra por error.
      const alFinal = y + window.innerHeight >= document.documentElement.scrollHeight - 1
      if (alFinal) {
        lastY.current = y
        return
      }

      const delta = y - lastY.current
      lastY.current = y
      if (delta === 0) return

      // Si cambia la dirección, se reinicia el acumulado.
      if (Math.sign(delta) !== Math.sign(acumulado.current)) acumulado.current = 0
      acumulado.current += delta

      if (acumulado.current > downThreshold) {
        setHidden(true)
        acumulado.current = 0
      } else if (acumulado.current < -upThreshold) {
        setHidden(false)
        acumulado.current = 0
      }
    }

    const onScroll = () => {
      if (ticking.current) return
      ticking.current = true
      window.requestAnimationFrame(actualizar)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [downThreshold, upThreshold, topOffset])

  const show = useCallback(() => setHidden(false), [])

  return { hidden: disabled ? false : hidden, show }
}
