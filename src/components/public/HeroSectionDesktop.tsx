'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ROUTES } from '@/constants'
import { ShaderBackground } from '@/components/public/ShaderBackground'

// ============================================================
// HeroSectionDesktop.tsx
//
// Versión del hero SOLO para escritorio (>= 1024px / breakpoint
// "lg" de Tailwind). Se renderiza siempre en el DOM pero se oculta
// con `hidden lg:flex`, y su hermano HeroSectionMobile.tsx hace lo
// inverso (`flex lg:hidden`) — así solo hay UN árbol visible a la
// vez y ajustar este archivo no puede romper el de móvil.
//
// FOTO PLACEHOLDER: reemplaza BARBER_PHOTO_URL por la foto real
// (Supabase Storage o /public).
//
// Rediseño (nov 2026):
//   - El wordmark gigante ahora dice "BARBERÍA" y es el <h1> de la
//     página; se eliminó el título pequeño duplicado de arriba.
//   - La frase "El arte de la peluquería clásica" pasó a ir debajo
//     del retrato, justo antes del botón (para quitarla, borra el
//     bloque marcado como "Frase").
//   - Todo el hero se dimensiona con el alto de la pantalla (dvh):
//     el retrato se ajusta para que el botón de reserva SIEMPRE
//     quede visible sin hacer scroll. Antes el retrato era tan alto
//     que empujaba el botón fuera de la pantalla.
//   - --wm es el tamaño de fuente del wordmark: el menor entre un %
//     del ancho y un % del alto, así nunca se sale ni crece de más.
//   - Retrato (nov 2026, rev. 2): ahora es mucho más grande. Se ancla al
//     fondo del hero y su alto (--ph) usa todo el espacio libre bajo el
//     navbar; el botón y la frase se fijan abajo, encima del torso. Se
//     quitó la máscara radial (el PNG ya tiene fondo transparente).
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

export function HeroSectionDesktop() {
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
            wordmarkRef.current.style.transform = `translateX(${p * 300}px) scale(${1 + p * 0.12})`
            wordmarkRef.current.style.opacity = `${Math.max(0, 1 - p * 1.3)}`
            wordmarkRef.current.style.filter = `blur(${p * 6}px)`
          }
          if (photoRef.current) {
            photoRef.current.style.transform = `translateY(${p * 160}px) scale(${1 - p * 0.22})`
            photoRef.current.style.opacity = `${Math.max(0, 1 - p * 1.2)}`
          }
          if (buttonRef.current) {
            buttonRef.current.style.transform = `translate(${-p * 150}px, ${p * 50}px) scale(${1 - p * 0.1})`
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
      className="hidden lg:flex lg:flex-col relative min-h-[100dvh] items-center justify-start overflow-hidden text-center"
      aria-label="Bienvenida"
      style={{
        background: 'var(--pub-bg)',
        // Tamaño del wordmark: ~87% del ancho, pero sin pasar del 33% del alto.
        ['--wm' as string]: 'min(17vw, 33dvh)',
        // Alto del retrato: TODO el espacio vertical que queda bajo el
        // navbar y la parte alta de las letras (el retrato las pisa, efecto
        // póster), menos el margen inferior donde vive el botón. Antes se
        // restaban 240px + 80% del wordmark y la foto quedaba en ~300px
        // (casi un tercio de lo que cabía); además estaba recortada por
        // una máscara radial que se comía brazos y hombros.
        ['--ph' as string]:
          'clamp(380px, min(calc(100dvh - 96px - var(--wm) * 0.3 - 72px), 58vw), 900px)',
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

      {/* Wordmark gigante: es el <h1> de la página. Usa el ancho real de
          la sección (w-full) para quedar centrado de verdad. */}
      <div
        className="relative z-10 flex w-full justify-center overflow-visible"
        // 96px = barra de navegación fija; el resto deja libre el acento de la Í.
        style={{ paddingTop: 'calc(96px + var(--wm) * 0.18)' }}
      >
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

      {/* Retrato del barbero. Va anclado al fondo de la sección y centrado,
          por encima del wordmark: la cabeza pisa las letras (efecto póster)
          y el torso se desvanece hacia abajo, detrás del botón.
          El contenedor exterior no recibe clics (pointer-events-none) para
          no tapar el botón; el interior es el que se anima con el scroll. */}
      <div
        className="pointer-events-none absolute inset-x-0 z-[15] flex justify-center"
        style={{ bottom: '72px' }}
      >
        <div
          ref={photoRef}
          className="relative shrink-0 will-change-transform"
          style={{
            height: 'var(--ph)',
            // Misma proporción que public/Hero.png (458 x 544)
            aspectRatio: '458 / 544',
          }}
        >
          {/* Resplandor de estudio detrás del retrato */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-24 -inset-y-10 -z-10"
            style={{
              background:
                'radial-gradient(ellipse 50% 58% at 50% 42%, rgba(233,193,118,0.34) 0%, rgba(154,74,62,0.18) 48%, transparent 76%)',
              filter: 'blur(40px)',
            }}
          />

          {/* Hero.png ya es un recorte con fondo transparente, así que NO
              necesita máscara radial (esa era la que lo achicaba y le
              cortaba los brazos). Solo se desvanece el borde inferior para
              fundirse con el fondo, y el drop-shadow dibuja una luz dorada
              siguiendo la silueta real (no un rectángulo). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BARBER_PHOTO_URL}
            alt="Barbero de BARBERÍA posando en el estudio"
            className="absolute inset-0 h-full w-full object-contain object-bottom"
            style={{
              filter:
                'grayscale(0.12) contrast(1.12) saturate(1.1) brightness(1) drop-shadow(0 0 26px rgba(233,193,118,0.24))',
              maskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 99%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 80%, transparent 99%)',
            }}
          />
        </div>
      </div>

      {/* Frase + botón de reserva (se animan juntos al hacer scroll).
          Van fijados al fondo del hero para que el botón SIEMPRE se vea
          sin hacer scroll, encima del torso del retrato. */}
      <div
        ref={buttonRef}
        className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center pb-8 will-change-transform"
      >
        {/* Frase: borra este bloque si prefieres no mostrarla */}
        <div className="flex items-center justify-center gap-4">
          <span aria-hidden="true" className="h-px w-10 pub-barberpole shrink-0" />
          <p
            className="text-sm font-semibold uppercase tracking-[0.3em] whitespace-nowrap"
            style={{ color: 'var(--pub-text-muted)' }}
          >
            El arte de la peluquería clásica
          </p>
          <span aria-hidden="true" className="h-px w-10 pub-barberpole shrink-0" />
        </div>

        {/* Botón principal de reserva: con icono de calendario, flecha que
            invita a avanzar y un halo dorado que pulsa suave (solo si el
            usuario no pidió reducir animaciones). */}
        <div className="relative mt-5">
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full opacity-60 blur-xl motion-safe:animate-pulse"
            style={{ background: 'linear-gradient(135deg, var(--pub-gold) 0%, var(--pub-gold-strong) 100%)' }}
          />
          <Link
            href={ROUTES.reservar}
            className="group relative inline-flex items-center justify-center gap-3 rounded-full font-bold uppercase transition-transform duration-200 hover:scale-[1.04] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--pub-gold-strong)]/50 px-12 py-5 text-base tracking-[0.12em]"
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