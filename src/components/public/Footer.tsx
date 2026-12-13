// src/components/public/Footer.tsx
import Link from 'next/link'
import { ROUTES } from '@/constants'
import { getConfiguracionPublica, urlInstagram, urlTiktok } from '@/services/configuracion-publica'
import { getHorarioAtencionPublico } from '@/services/horarios-ssr'
import { construirEnlaceWhatsApp, mensajeContactoWeb, normalizarTelefonoWhatsApp } from '@/lib/whatsapp'

// ============================================================
// Footer — con llamado a la acción, datos de contacto y el
// horario real que el admin configuró en /admin/horarios.
// ============================================================

// Se usan solo si el admin todavía no cargó teléfono / dirección.
const TELEFONO_POR_DEFECTO = '573228409423'
const TELEFONO_POR_DEFECTO_VISIBLE = '+57 322 840 9423'
const DIRECCION_POR_DEFECTO = 'Barrio el volante'

const TITULO_COLUMNA = 'text-xs font-semibold uppercase tracking-[0.14em]'

function IconoWhatsApp({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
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
  // Abre el chat con el admin y el mensaje ya escrito.
  const enlaceWhatsApp =
    construirEnlaceWhatsApp(telefono, mensajeContactoWeb(config?.nombre)) ?? `https://wa.me/${TELEFONO_POR_DEFECTO}`

  // Solo se muestran los íconos de las redes que el admin
  // realmente configuró en /admin/configuracion — nada de
  // enlaces muertos apuntando a "#". WhatsApp siempre está
  // (con el mensaje ya cargado).
  const socialLinks = [
    { label: 'Instagram', href: urlInstagram(config?.redes_sociales?.instagram), icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    )},
    { label: 'WhatsApp', href: enlaceWhatsApp, icon: <IconoWhatsApp /> },
    { label: 'TikTok', href: urlTiktok(config?.redes_sociales?.tiktok), icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      </svg>
    )},
  ].filter((s): s is typeof s & { href: string } => !!s.href)

  return (
    <footer style={{ background: 'var(--pub-surface)', borderTop: '1px solid var(--pub-border)' }}>
      <div className="h-px pub-barberpole" aria-hidden="true" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 lg:pt-16 pb-8">
        {/* Llamado a la acción */}
        <div
          className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 rounded-2xl p-6 sm:p-8 mb-12"
          style={{ background: 'var(--pub-bg-soft)', border: '1px solid var(--pub-border-strong)' }}
        >
          <div className="space-y-1.5">
            <p className="font-display text-xl sm:text-2xl font-semibold" style={{ color: 'var(--pub-text)' }}>
              Tu próximo corte te está esperando
            </p>
            <p className="text-sm" style={{ color: 'var(--pub-text-muted)' }}>
              Reserva en minutos o escríbenos y te ayudamos a elegir tu horario.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              href={ROUTES.reservar}
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-semibold text-[var(--pub-on-gold)] transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, var(--pub-gold) 0%, var(--pub-gold-strong) 100%)' }}
            >
              Reservar cita
            </Link>
            <a
              href={enlaceWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-white transition-all hover:brightness-110"
              style={{
                background: 'linear-gradient(135deg, #1d7a5f 0%, #14573f 100%)',
                border: '1px solid rgba(233, 193, 118, 0.25)',
              }}
            >
              <IconoWhatsApp size={16} />
              Escribir por WhatsApp
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Marca */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <circle cx="16" cy="16" r="14.5" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <circle cx="11.5" cy="21.5" r="2" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <circle cx="20.5" cy="21.5" r="2" stroke="var(--pub-gold)" strokeWidth="1.3" />
                <path d="M13 20 L22 9.5 M19 20 L10 9.5" stroke="var(--pub-gold)" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span className="font-display text-base font-semibold" style={{ color: 'var(--pub-text)' }}>{nombre}</span>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--pub-text-muted)' }}>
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
                  className="tap-target rounded-lg border transition-colors hover:border-[var(--pub-gold)] hover:text-[var(--pub-gold)]"
                  style={{ borderColor: 'var(--pub-border-strong)', color: 'var(--pub-text-muted)' }}
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Explorar */}
          <div className="space-y-4">
            <h3 className={TITULO_COLUMNA} style={{ color: 'var(--pub-text-dim)' }}>Explorar</h3>
            <nav className="flex flex-col gap-2.5" aria-label="Pie de página">
              {[
                { href: ROUTES.servicios, label: 'Servicios' },
                { href: ROUTES.galeria, label: 'Galería' },
                { href: ROUTES.resenas, label: 'Reseñas' },
                { href: ROUTES.listaEspera, label: 'Lista de espera' },
                { href: ROUTES.reservar, label: 'Reservar cita' },
              ].map((l) => (
                <Link key={l.href} href={l.href} className="text-sm transition-colors hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-muted)' }}>
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Contacto */}
          <div className="space-y-4">
            <h3 className={TITULO_COLUMNA} style={{ color: 'var(--pub-text-dim)' }}>Contacto</h3>
            <ul className="space-y-3 text-sm" style={{ color: 'var(--pub-text-muted)' }}>
              <li className="flex items-start gap-2.5">
                <svg className="mt-0.5 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--pub-gold)" strokeWidth="1.8" aria-hidden="true">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{direccion}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <svg className="mt-0.5 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--pub-gold)" strokeWidth="1.8" aria-hidden="true">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.49 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.4 1.18H6.4a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21 16.92z" />
                </svg>
                <a href={enlaceLlamada} className="transition-colors hover:text-[var(--pub-text)]">
                  {telefonoVisible}
                </a>
              </li>
            </ul>
          </div>

          {/* Horarios + legal */}
          <div className="space-y-4">
            <h3 className={TITULO_COLUMNA} style={{ color: 'var(--pub-text-dim)' }}>Horarios</h3>
            {horarios && horarios.length > 0 ? (
              <dl className="space-y-2 text-sm">
                {horarios.map((h) => (
                  <div key={h.dia} className="flex flex-col">
                    <dt style={{ color: 'var(--pub-text-muted)' }}>{h.dia}</dt>
                    <dd className="font-medium" style={{ color: h.hora === 'Cerrado' ? 'var(--pub-text-dim)' : 'var(--pub-text)' }}>
                      {h.hora}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm" style={{ color: 'var(--pub-text-muted)' }}>
                Escríbenos por WhatsApp para confirmar los horarios.
              </p>
            )}
          </div>
        </div>

        <hr className="mt-12" style={{ borderColor: 'var(--pub-border)' }} />

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs" style={{ color: 'var(--pub-text-dim)' }}>
            © {year} {nombre}. Todos los derechos reservados.
          </p>
          <nav className="flex items-center gap-5" aria-label="Legal">
            <Link href={ROUTES.privacidad} className="text-xs transition-colors hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-dim)' }}>
              Política de Privacidad
            </Link>
            <Link href={ROUTES.terminos} className="text-xs transition-colors hover:text-[var(--pub-text)]" style={{ color: 'var(--pub-text-dim)' }}>
              Términos y Condiciones
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
