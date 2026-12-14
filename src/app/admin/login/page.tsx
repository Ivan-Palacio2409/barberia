// src/app/admin/login/page.tsx
'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { BotonVolver } from '@/components/auth/BotonVolver'
import { esAppInstalada, marcarLoginDePestana } from '@/lib/pwa'
import { createClient } from '@/lib/supabase/client'

// ============================================================
// Google (solo iniciar sesión): el botón manda a /auth/callback con
// next=/admin. Ahí se verifica que la cuenta sea administrador; si no
// lo es, no se deja pasar (y si la cuenta se acababa de crear, se borra)
// y se vuelve aquí con ?error=no_admin para mostrar el aviso. Con
// correo y contraseña pasa lo mismo: una cuenta que no es admin se
// rechaza aquí mismo con un mensaje.
// ============================================================

const MSG_NO_ADMIN = 'Esta cuenta no tiene acceso al panel de administración.'

async function cuentaActualEsAdmin(): Promise<boolean> {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false
  const { data } = await supabase.from('profiles').select('rol').eq('id', user.id).maybeSingle()
  return data?.rol === 'administrador'
}

// ============================================================
// /admin/login — login dedicado para el panel administrativo.
//
// Antes /admin/login solo redirigía al login compartido de
// clientes (/login). A pedido: esta es una página totalmente
// aparte, con su propio formulario y estilo (tema oscuro/dorado
// del panel admin, sin link de registro; Google solo para iniciar sesión),
// en vez de compartir la de clientes.
//
// Usa el mismo useAuth().signIn() de siempre por debajo — el
// backend de autenticación es el mismo Supabase para ambos
// roles, lo único que cambia es la pantalla. La verificación de
// que la cuenta realmente tenga rol=administrador la sigue
// haciendo middleware.ts al entrar a /admin/dashboard (si no es
// admin, te saca de ahí) — este formulario no la duplica.
// ============================================================

export default function AdminLoginPage() {
  const { signIn, signOut, user, profile, loading } = useAuth()
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [googleCargando, setGoogleCargando] = useState(false)
  const [volvioDeGoogle, setVolvioDeGoogle] = useState(false)

  // Resultado del regreso desde Google (/auth/callback): ?error=... o ?ok=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const err = params.get('error')
    if (err === 'no_admin') {
      setError('Esta cuenta de Google no tiene acceso al panel. Solo puede iniciar sesión el administrador.')
    } else if (err === 'oauth') {
      setError('No se pudo iniciar sesión con Google. Intenta de nuevo.')
    }
    if (params.get('ok') === '1') setVolvioDeGoogle(true)
    if (err || params.get('ok')) window.history.replaceState(null, '', '/admin/login')
  }, [])

  // Admin que acaba de entrar con Google: marcar la pestaña y pasar al panel.
  useEffect(() => {
    if (volvioDeGoogle && !loading && user && profile?.rol === 'administrador') {
      marcarLoginDePestana()
      router.replace('/admin/citas')
    }
  }, [volvioDeGoogle, user, profile, loading, router])

  // Si ya hay sesión de admin activa, saltar directo a la sección Citas, pero SOLO
  // en la app instalada (ícono de inicio). En una pestaña normal del navegador
  // siempre se pide el login, aunque quede una sesión guardada.
  useEffect(() => {
    if (!loading && user && profile?.rol === 'administrador' && esAppInstalada()) {
      router.replace('/admin/citas')
    }
  }, [user, profile, loading, router])

  async function handleSubmit() {
    if (!email || !password) {
      setError('Correo y contraseña son obligatorios.')
      return
    }
    setError(null)
    setEnviando(true)
    const { error: err } = await signIn(email.trim(), password)
    if (err) {
      setEnviando(false)
      setError('Correo o contraseña incorrectos.')
      return
    }
    // La cuenta existe, pero ¿es administrador? Si no, no se deja pasar.
    if (!(await cuentaActualEsAdmin())) {
      await signOut()
      setEnviando(false)
      setError(MSG_NO_ADMIN)
      return
    }
    setEnviando(false)
    // Marca esta pestaña como "ya inició sesión" (ver AdminShell).
    marcarLoginDePestana()
    router.replace('/admin/citas')
  }

  async function handleGoogle() {
    setError(null)
    setGoogleCargando(true)
    const supabase = createClient()
    const callback = new URL('/auth/callback', window.location.origin)
    callback.searchParams.set('next', '/admin')
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callback.toString(),
        queryParams: { prompt: 'select_account' },
      },
    })
    if (err) {
      setGoogleCargando(false)
      setError('No se pudo iniciar sesión con Google. Intenta de nuevo.')
    }
    // Si no hay error, el navegador navega a Google y esta pantalla se descarga.
  }

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ background: 'var(--pub-bg)' }}
      >
        <div className="flex flex-col items-center gap-4">
          <div
            className="h-9 w-9 animate-spin rounded-full border-2"
            style={{ borderColor: 'var(--pub-gold-soft)', borderTopColor: 'var(--pub-gold)' }}
          />
          <p className="text-sm" style={{ color: 'var(--pub-text-dim)' }}>
            Verificando acceso...
          </p>
        </div>
      </div>
    )
  }

  return (
    <main
      className="flex min-h-screen items-center justify-center px-4 py-12"
      style={{ background: 'linear-gradient(135deg, var(--pub-surface) 0%, var(--pub-bg-soft) 100%)' }}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-8"
        style={{
          background: 'var(--pub-surface)',
          border: '1px solid var(--pub-border)',
        }}
      >
        {/* Volver al sitio público */}
        <div className="mb-4">
          <BotonVolver href="/" etiqueta="Volver al inicio" tono="oscuro" />
        </div>

        {/* Encabezado */}
        <div className="mb-6 text-center">
          <h1
            className="font-display text-2xl font-semibold uppercase tracking-widest"
            style={{ color: 'var(--pub-gold-strong)' }}
          >
            Barbería
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--pub-text-dim)' }}>
            Panel administrativo — acceso restringido
          </p>
        </div>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg px-4 py-3 text-sm"
            style={{ background: 'var(--pub-red-soft)', color: '#f0a99c' }}
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          {/* Email */}
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-medium" style={{ color: 'var(--pub-text-muted)' }}>
              Correo electrónico
            </label>
            <input
              id="email"
              name="admin-login-email"
              type="email"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              placeholder="admin@barberia.com"
              className="w-full rounded-lg px-3 py-2.5 text-sm outline-none transition-colors"
              style={{
                background: 'var(--pub-surface-2)',
                border: '1px solid var(--pub-border-strong)',
                color: 'var(--pub-text)',
              }}
            />
          </div>

          {/* Contraseña */}
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-medium" style={{ color: 'var(--pub-text-muted)' }}>
              Contraseña
            </label>
            <div className="relative">
              <input
                id="password"
                name="admin-login-password"
                type={mostrarPassword ? 'text' : 'password'}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError(null)
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                placeholder="••••••••"
                className="w-full rounded-lg px-3 py-2.5 pr-11 text-sm outline-none transition-colors"
                style={{
                  background: 'var(--pub-surface-2)',
                  border: '1px solid var(--pub-border-strong)',
                  color: 'var(--pub-text)',
                }}
              />
              <button
                type="button"
                onClick={() => setMostrarPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--pub-text-dim)' }}
                aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {mostrarPassword ? <OjoTachadoSvg /> : <OjoSvg />}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={enviando}
            className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: 'var(--pub-gold)', color: 'var(--pub-on-gold)' }}
          >
            {enviando ? (
              <>
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2"
                  style={{ borderColor: 'rgba(65,45,0,0.3)', borderTopColor: 'var(--pub-on-gold)' }}
                />
                Verificando...
              </>
            ) : (
              'Ingresar al panel'
            )}
          </button>

          {/* Separador */}
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1" style={{ background: 'var(--pub-border)' }} />
            <span className="text-xs" style={{ color: 'var(--pub-text-dim)' }}>o</span>
            <span className="h-px flex-1" style={{ background: 'var(--pub-border)' }} />
          </div>

          {/* Google — solo iniciar sesión */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleCargando || enviando}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg py-2.5 text-sm font-medium transition-colors hover:bg-[color:var(--pub-gold-soft)] disabled:opacity-60"
            style={{
              background: 'transparent',
              border: '1px solid var(--pub-border-strong)',
              color: 'var(--pub-text)',
            }}
          >
            <GoogleSvg />
            {googleCargando ? 'Redirigiendo a Google...' : 'Continuar con Google'}
          </button>
        </div>
      </div>
    </main>
  )
}

// ── Íconos ───────────────────────────────────────────────────

function OjoSvg() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function OjoTachadoSvg() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a20.6 20.6 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a20.5 20.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function GoogleSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.27a12 12 0 0 0 0 10.74l4-3.09Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.63l4 3.09C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  )
}
