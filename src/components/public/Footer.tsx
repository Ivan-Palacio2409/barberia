// src/components/public/Footer.tsx
import Link from 'next/link'
import {
  ArrowUpRight,
  CalendarCheck,
  Clock,
  Hourglass,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Wallet,
} from 'lucide-react'
import { ROUTES } from '@/constants'
import { getConfiguracionPublica, urlInstagram, urlTiktok } from '@/services/configuracion-publica'
import { getHorarioAtencionPublico } from '@/services/horarios-ssr'
import { construirEnlaceWhatsApp, mensajeContactoWeb, normalizarTelefonoWhatsApp } from '@/lib/whatsapp'
import { BackToTop } from '@/components/public/BackToTop'

// ============================================================
// Footer — franja de beneficios, marca, navegación, contacto,
// el horario real que el admin configuró en /admin/horarios y
// un wordmark grande de remate.
// ============================================================

// Se usan solo si el admin todavía no cargó teléfono / dirección.
const TELEFONO_POR_DEFECTO = '573228409423'
const TELEFONO_POR_DEFECTO_VISIBLE = '+57 322 840 9423'
const DIRECCION_POR_DEFECTO = 'Barrio el volante'

const TITULO_COLUMNA = 'text-xs font-semibold uppercase tracking-[0.18em]'

// Franja de beneficios — solo cosas que el sitio realmente ofrece.
const BENEFICIOS = [
  { icono: CalendarCheck, titulo: 'Reserva en línea', texto: 'Agenda tu cita en minutos, a cualquier hora.' },
  { icono: MessageCircle, titulo: 'Atención por WhatsApp', texto: 'Resuelve dudas o ajusta tu cita directo con nosotros.' },
  { icono: Hourglass, titulo: 'Lista de espera', texto: '¿Sin cupo? Anótate y te avisamos si se libera uno.' },
  { icono: Wallet, titulo: 'Pagas en el local', texto: 'Sin pagos anticipados: pagas al terminar tu servicio.' },
] as const

function TikTokIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.17 8.17 0 0 0 4.77 1.52V6.78a4.85 4.85 0 0 1-1-.09z" />
    </svg>
  )
}

/** Cuadrito dorado donde van los íconos de contacto. */
function IconoContacto({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
      style={{
        background: 'var(--pub-gold-soft)',
        borderColor: 'rgba(197, 160, 89, 0.25)',
        color: 'var(--pub-gold-strong)',
      }}
    >
      {children}
    </span>
  )
}

export async function Footer() {
  const year = new Date().getFullYear()
  const [config, horarios] = await Promise.all([
    getConfiguracionPublica(),
    getHorarioAtencionPublico(),
  ])

  const nombre = 'BARBERÍA'
  const telefono = config?.telefono?.trim() || TELEFONO_POR_DEFECTO
  const telefonoVisible = config?.telefono?.trim() || TELEFONO_POR_DEFECTO_VISIBLE
  const direccion = config?.direccion?.trim() || DIRECCION_POR_DEFECTO
  const enlaceLlamada = `tel:+${normalizarTelefonoWhatsApp(telefono) ?? TELEFONO_POR_DEFECTO}`
  const enlaceMapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`
  // Abre el chat con el admin y el mensaje ya escrito.
  const enlaceWhatsApp =
    construirEnlaceWhatsApp(telefono, mensajeContactoWeb(config?.nombre)) ?? `https://wa.me/${TELEFONO_POR_DEFECTO}`

  // Solo se muestran las redes que el admin realmente configuró en
  // /admin/configuracion — nada de enlaces muertos. WhatsApp siempre está.
  const socialLinks = [
    { label: 'Instagram', href: urlInstagram(config?.redes_sociales?.instagram), icon: <Instagram size={18} aria-hidden="true" /> },
    { label: 'WhatsApp', href: enlaceWhatsApp, icon: <MessageCircle size={18} aria-hidden="true" /> },
    { label: 'TikTok', href: urlTiktok(config?.redes_sociales?.tiktok), icon: <TikTokIcon /> },
  ].filter((s): s is typeof s & { href: string } => !!s.href)

  const navegacion = [
    { href: ROUTES.servicios, label: 'Servicios' },
    { href: ROUTES.galeria, label: 'Galería' },
    { href: ROUTES.resenas, label: 'Reseñas' },
    { href: ROUTES.listaEspera, label: 'Lista de espera' },
  ]

  return (
    <footer
      className="relative overflow-hidden"
      style={{ background: 'var(--pub-surface-lowest)', borderTop: '1px solid var(--pub-border)' }}
    >
      {/* Hairline dorado + halo de luz arriba */}
      <div className="h-px pub-barberpole" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[48rem] max-w-full -translate-x-1/2 pub-glow-gold"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 lg:pt-20">
        {/* ── Franja de beneficios ─────────────────────────── */}
        <ul
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border"
          style={{ borderColor: 'var(--pub-border-strong)', background: 'var(--pub-border-strong)' }}
        >
          {BENEFICIOS.map(({ icono: Icono, titulo, texto }) => (
            <li
              key={titulo}
              className="flex items-start gap-4 p-5 sm:p-6"
              style={{ background: 'linear-gradient(135deg, var(--pub-surface) 0%, var(--pub-bg-soft) 100%)' }}
            >
              <IconoContacto>
                <Icono size={18} aria-hidden="true" />
              </IconoContacto>
              <div className="space-y-1">
                <p className="text-sm font-semibold" style={{ color: 'var(--pub-text)' }}>{titulo}</p>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--pub-text-muted)' }}>{texto}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* ── Columnas principales ─────────────────────────── */}
        <div className="mt-14 lg:mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8">
          {/* Marca */}
          <div className="space-y-6 lg:col-span-4">
            <Link href={ROUTES.home} className="inline-flex items-center gap-3" aria-label={`${nombre} — inicio`}>
              <svg width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <circle cx="16" cy="16" r="14.5" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <circle cx="11.5" cy="21.5" r="2" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <circle cx="20.5" cy="21.5" r="2" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <path d="M13 20 L22 9.5 M19 20 L10 9.5" stroke="var(--pub-gold)" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span className="font-display text-2xl font-semibold tracking-tight" style={{ color: 'var(--pub-gold-strong)' }}>
                {nombre}
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed" style={{ color: 'var(--pub-text-muted)' }}>
              Tu peluquería de confianza. Cortes y barba con la atención que mereces.
            </p>
            <div className="flex items-center gap-3">
              {socialLinks.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  className="flex h-11 w-11 items-center justify-center rounded-full border transition-all hover:-translate-y-0.5 hover:border-[var(--pub-gold)] hover:bg-[var(--pub-gold-soft)] hover:text-[var(--pub-gold-strong)]"
                  style={{ borderColor: 'var(--pub-border-strong)', color: 'var(--pub-text-muted)' }}
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Explorar */}
          <div className="space-y-5 lg:col-span-2">
            <h3 className={TITULO_COLUMNA} style={{ color: 'var(--pub-gold)' }}>Explorar</h3>
            <nav className="flex flex-col gap-3" aria-label="Pie de página">
              {navegacion.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="group inline-flex w-fit items-center gap-1.5 text-sm transition-colors hover:text-[var(--pub-text)]"
                  style={{ color: 'var(--pub-text-muted)' }}
                >
                  {l.label}
                  <ArrowUpRight
                    size={13}
                    className="-translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </Link>
              ))}
              <Link
                href={ROUTES.reservar}
                className="group inline-flex w-fit items-center gap-1.5 text-sm font-semibold transition-colors hover:brightness-110"
                style={{ color: 'var(--pub-gold-strong)' }}
              >
                Reservar cita
                <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </nav>
          </div>

          {/* Contacto */}
          <div className="space-y-5 lg:col-span-3">
            <h3 className={TITULO_COLUMNA} style={{ color: 'var(--pub-gold)' }}>Contacto</h3>
            <ul className="space-y-4 text-sm">
              <li>
                <a href={enlaceMapa} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3">
                  <IconoContacto><MapPin size={17} aria-hidden="true" /></IconoContacto>
                  <span>
                    <span className="block text-[11px] uppercase tracking-wider" style={{ color: 'var(--pub-text-dim)' }}>Visítanos</span>
                    <span className="transition-colors group-hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-muted)' }}>{direccion}</span>
                  </span>
                </a>
              </li>
              <li>
                <a href={enlaceLlamada} className="group flex items-center gap-3">
                  <IconoContacto><Phone size={17} aria-hidden="true" /></IconoContacto>
                  <span>
                    <span className="block text-[11px] uppercase tracking-wider" style={{ color: 'var(--pub-text-dim)' }}>Llámanos</span>
                    <span className="transition-colors group-hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-muted)' }}>{telefonoVisible}</span>
                  </span>
                </a>
              </li>
              <li>
                <a href={enlaceWhatsApp} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3">
                  <IconoContacto><MessageCircle size={17} aria-hidden="true" /></IconoContacto>
                  <span>
                    <span className="block text-[11px] uppercase tracking-wider" style={{ color: 'var(--pub-text-dim)' }}>WhatsApp</span>
                    <span className="transition-colors group-hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-muted)' }}>Escríbenos ahora</span>
                  </span>
                </a>
              </li>
            </ul>
          </div>

          {/* Horarios */}
          <div className="space-y-5 lg:col-span-3">
            <h3 className={`${TITULO_COLUMNA} flex items-center gap-2`} style={{ color: 'var(--pub-gold)' }}>
              <Clock size={14} aria-hidden="true" />
              Horarios
            </h3>
            {horarios && horarios.length > 0 ? (
              <dl className="text-sm">
                {horarios.map((h) => {
                  const cerrado = h.hora === 'Cerrado'
                  return (
                    <div
                      key={h.dia}
                      className="flex items-baseline justify-between gap-4 border-b py-2.5 first:pt-0 last:border-b-0"
                      style={{ borderColor: 'var(--pub-border)' }}
                    >
                      <dt style={{ color: 'var(--pub-text-muted)' }}>{h.dia}</dt>
                      <dd
                        className="text-right font-medium"
                        style={{ color: cerrado ? 'var(--pub-text-dim)' : 'var(--pub-text)' }}
                      >
                        {h.hora}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            ) : (
              <p className="text-sm" style={{ color: 'var(--pub-text-muted)' }}>
                Escríbenos por WhatsApp para confirmar los horarios.
              </p>
            )}
          </div>
        </div>

        {/* ── Barra inferior ───────────────────────────────── */}
        <div
          className="mt-14 lg:mt-20 flex flex-col-reverse items-center gap-5 border-t pt-6 md:flex-row md:justify-between"
          style={{ borderColor: 'var(--pub-border)' }}
        >
          <p className="text-xs text-center md:text-left" style={{ color: 'var(--pub-text-dim)' }}>
            © {year} {nombre}. Todos los derechos reservados.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
            <nav className="flex items-center gap-5" aria-label="Legal">
              <Link href={ROUTES.privacidad} className="text-xs transition-colors hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-dim)' }}>
                Política de Privacidad
              </Link>
              <Link href={ROUTES.terminos} className="text-xs transition-colors hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-dim)' }}>
                Términos y Condiciones
              </Link>
            </nav>
            <BackToTop />
          </div>
        </div>
      </div>

      {/* ── Wordmark gigante de remate ─────────────────────── */}
      <div
        aria-hidden="true"
        className="relative mt-6 select-none overflow-hidden text-center font-display font-semibold uppercase leading-[0.8] tracking-tight"
        style={{
          fontSize: 'clamp(3.5rem, 15.5vw, 13rem)',
          paddingTop: '0.08em',
          background: 'linear-gradient(180deg, rgba(233, 193, 118, 0.28) 0%, rgba(233, 193, 118, 0.04) 70%, transparent 100%)',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: 'transparent',
        }}
      >
        {nombre}
      </div>
    </footer>
  )
}