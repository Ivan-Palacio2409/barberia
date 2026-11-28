'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/constants'
import { ShaderBackground } from '@/components/public/ShaderBackground'

// ============================================================
// HeroSectionMobile.tsx
//
// Versión del hero SOLO para móvil/tablet chico (< 1024px, por
// debajo del breakpoint "lg" de Tailwind). Se renderiza siempre en
// el DOM pero se oculta con `flex lg:hidden` — su hermano
// HeroSectionDesktop.tsx hace lo inverso (`hidden lg:flex`), así
// solo hay UN árbol visible a la vez y ajustar este archivo no
// puede romper el de escritorio.
//
// FOTO PLACEHOLDER: reemplaza BARBER_PHOTO_URL por la foto real
// (Supabase Storage o /public).
//
// Rediseño (nov 2026): igual que el de escritorio — el wordmark dice
// "BARBERÍA" y es el <h1>, se quitó el título pequeño de arriba, la
// frase va debajo del retrato y el botón es más grande y siempre
// visible (el retrato se ajusta al alto de la pantalla).
// ============================================================

const BARBER_PHOTO_URL = '/Hero.png'

const IconCalendario = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
)

const IconFlecha = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1">
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
)

export function HeroSectionMobile() {
  const sectionRef = useRef<HTMLElement>(null)
  const wordmarkRef = useRef<HTMLHeadingElement>(null)
  const photoRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) return

    // Curva de aceleración: arranca suave y acelera hacia el final,
    // para que el movimiento se sienta más intencional/dramático.
    const easeInCubic = (t: number) => t * t * t

    let ticking = false
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(() => {
          ticking = false
          const section = sectionRef.current
          if (!section) return
          const rect = section.getBoundingClientRect()
          // Se completa al 78% del alto de la sección para que todo
          // haya desaparecido justo antes de terminar de pasar el scroll.
          const raw = Math.min(Math.max(-rect.top / (rect.height * 0.78), 0), 1)
          const p = easeInCubic(raw)

          if (wordmarkRef.current) {
            wordmarkRef.current.style.transform = `translateX(${p * 220}px) scale(${1 + p * 0.12})`
            wordmarkRef.current.style.opacity = `${Math.max(0, 1 - p * 1.3)}`
            wordmarkRef.current.style.filter = `blur(${p * 6}px)`
          }
          if (photoRef.current) {
            photoRef.current.style.transform = `translateY(${p * 130}px) scale(${1 - p * 0.22})`
            photoRef.current.style.opacity = `${Math.max(0, 1 - p * 1.2)}`
          }
          if (buttonRef.current) {
            buttonRef.current.style.transform = `translate(${-p * 110}px, ${p * 40}px) scale(${1 - p * 0.1})`
            buttonRef.current.style.opacity = `${Math.max(0, 1 - p * 1.4)}`
          }
        })
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <section
      ref={sectionRef}
      className="flex lg:hidden flex-col relative min-h-[100dvh] items-center justify-start overflow-hidden text-center"
      aria-label="Bienvenida"
      style={{
        background: 'var(--pub-bg)',
        // Tamaño del wordmark: ~85% del ancho, sin pasar del 11% del alto.
        ['--wm' as string]: 'min(16.5vw, 11dvh)',
      } as React.CSSProperties}
    >
      {/* Fondo animado en WebGL — humo dorado sutil reactivo al mouse */}
      <ShaderBackground />

      {/* Resplandor rojo/dorado ambiental */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 78%, rgba(154,74,62,0.35) 0%, transparent 65%), ' +
            'radial-gradient(ellipse 60% 40% at 18% 90%, rgba(154,74,62,0.28) 0%, transparent 70%), ' +
            'radial-gradient(ellipse 60% 40% at 82% 90%, rgba(154,74,62,0.28) 0%, transparent 70%), ' +
            'radial-gradient(ellipse 50% 35% at 50% 30%, rgba(233,193,118,0.12) 0%, transparent 70%)',
        }}
      />

      {/* Degradado inferior para fundir el hero con la sección siguiente */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 z-10"
        style={{ background: 'linear-gradient(to top, var(--pub-bg) 0%, transparent 100%)' }}
      />

      <div
        className="relative z-10 mx-auto max-w-5xl px-4 w-full flex-1 flex flex-col items-center"
        // 5rem = barra de navegación fija; el resto deja libre el acento de la Í.
        style={{ paddingTop: 'calc(5rem + var(--wm) * 0.18)' }}
      >
        {/* Bloque gráfico: wordmark gigante (<h1>) + retrato superpuesto */}
        <div className="relative w-full flex flex-col items-center">
          <div className="flex w-full justify-center overflow-visible">
            <h1
              ref={wordmarkRef}
              className="font-display select-none leading-[0.82] tracking-tight text-center will-change-transform"
              style={{
                fontSize: 'var(--wm)',
                color: 'var(--pub-gold-strong)',
                fontWeight: 700,
                opacity: 0.92,
                whiteSpace: 'nowrap',
              }}
            >
              BARBERÍA
            </h1>
          </div>

          {/* Retrato del barbero, superpuesto sobre el wordmark */}
          <div
            ref={photoRef}
            className="relative mx-auto shrink-0 will-change-transform"
            style={{
              aspectRatio: '3 / 4.3',
              // Alto = lo que sobra de pantalla tras navbar, wordmark, frase y botón
              // (máx. 430px => ancho máx. 300px).
              height: 'clamp(240px, min(calc(100dvh - 250px - var(--wm) * 0.8), 430px), 430px)',
              marginTop: 'calc(var(--wm) * -0.2)',
            }}
          >
            {/* QA (jul 2026): resplandor de estudio detrás del retrato —
                le da profundidad y un acabado "poster" en vez del recorte
                plano que había antes. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-10 -inset-y-12 -z-10"
              style={{
                background:
                  'radial-gradient(ellipse 55% 60% at 50% 38%, rgba(233,193,118,0.35) 0%, rgba(154,74,62,0.18) 45%, transparent 75%)',
                filter: 'blur(30px)',
              }}
            />

            {/* QA (jul 2026, revisión 3): el contenedor con overflow-hidden
                + esquinas redondeadas seguía leyéndose como "un cuadro"
                porque el borde, aunque curvo, es una forma geométrica dura.
                Se reemplaza por una máscara CSS (mask-image) con un
                degradado radial: la foto se disuelve a transparencia total
                de forma orgánica, sin ningún borde recto ni curvo, y lo que
                se ve detrás es el fondo animado real de la sección (no un
                parche de color sólido). Se define tanto `maskImage` como
                `WebkitMaskImage` por compatibilidad. */}
            <div
              className="absolute inset-0"
              style={{
                maskImage:
                  'radial-gradient(ellipse 58% 62% at 50% 40%, black 45%, rgba(0,0,0,0.7) 62%, transparent 88%)',
                WebkitMaskImage:
                  'radial-gradient(ellipse 58% 62% at 50% 40%, black 45%, rgba(0,0,0,0.7) 62%, transparent 88%)',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={BARBER_PHOTO_URL}
                alt="Barbero posando en el estudio"
                className="absolute inset-0 h-full w-full object-cover"
                style={{
                  filter: 'grayscale(0.18) contrast(1.18) saturate(1.15) brightness(0.98)',
                }}
              />

              {/* Grading de color cálido sutil, sin oscurecer tanto como antes */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(12,15,15,0.45) 0%, rgba(154,74,62,0.14) 42%, transparent 72%)',
                  mixBlendMode: 'multiply',
                }}
              />
              {/* Luz de borde (rim light) dorada para separar la silueta del fondo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  boxShadow: 'inset 0 0 40px 6px rgba(233,193,118,0.14)',
                  mixBlendMode: 'screen',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Frase + botón de reserva — anclados al pie, siempre visibles */}
      <div
        ref={buttonRef}
        className="relative z-10 mt-auto pb-8 flex flex-col items-center w-full px-4 will-change-transform"
      >
        {/* Frase: borra este bloque si prefieres no mostrarla */}
        <div className="flex items-center justify-center gap-2">
          <span aria-hidden="true" className="h-px w-5 pub-barberpole shrink-0" />
          <p
            className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] whitespace-nowrap"
            style={{ color: 'var(--pub-text-muted)' }}
          >
            El arte de la peluquería clásica
          </p>
          <span aria-hidden="true" className="h-px w-5 pub-barberpole shrink-0" />
        </div>

            {/* Botón principal de reserva: más grande, con icono de calendario,
                flecha que invita a avanzar y un halo dorado que pulsa suave
                (solo si el usuario no pidió reducir animaciones). */}
            <div className="relative mt-4 w-[min(100%,21rem)]">
              <span
                aria-hidden="true"
                className="absolute -inset-1.5 rounded-full opacity-60 blur-xl motion-safe:animate-pulse"
                style={{ background: 'linear-gradient(135deg, var(--pub-gold) 0%, var(--pub-gold-strong) 100%)' }}
              />
              <Link
                href={ROUTES.reservar}
                className="group relative inline-flex items-center justify-center gap-3 rounded-full font-bold uppercase transition-transform duration-200 hover:scale-[1.04] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--pub-gold-strong)]/50 w-full px-8 py-4 text-base tracking-[0.1em]"
                style={{
                  background: 'linear-gradient(135deg, var(--pub-gold-strong) 0%, var(--pub-gold) 100%)',
                  color: 'var(--pub-on-gold)',
                  boxShadow: '0 12px 36px rgba(233,193,118,0.45), inset 0 1px 0 rgba(255,255,255,0.35)',
                }}
              >
                {IconCalendario}
                Reservar mi cita
                {IconFlecha}
              </Link>
            </div>
      </div>
    </section>
  )
}