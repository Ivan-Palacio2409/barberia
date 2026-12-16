// src/components/admin/AdminAppPrompt.tsx
'use client'

// ============================================================
// src/components/admin/AdminAppPrompt.tsx
// Instalar el panel como app en el celular + activar los avisos
// push de nuevas reservas.
//
//   variant="banner" -> franja compacta arriba del panel (se puede cerrar)
//   variant="card"   -> tarjeta completa (Configuración)
// ============================================================

import { useEffect, useState } from 'react'
import { useAdminApp } from '@/hooks/useAdminApp'
import { createClient } from '@/lib/supabase/client'

const CLAVE_CERRADO = 'admin-app-prompt-cerrado'

const BTN_PRIMARIO =
  'inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50'
const BTN_SECUNDARIO =
  'inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50'

export function AdminAppPrompt({ variant }: { variant: 'banner' | 'card' }) {
  const app = useAdminApp()
  const [cerrado, setCerrado] = useState(true) // true hasta leer localStorage (evita parpadeo)
  const [prueba, setPrueba] = useState<string | null>(null)

  useEffect(() => {
    try {
      // sessionStorage: si lo cierras, vuelve a aparecer la próxima vez que
      // abras la app (antes quedaba oculto para siempre y los avisos podían
      // quedar sin activar sin que nadie se diera cuenta).
      setCerrado(sessionStorage.getItem(CLAVE_CERRADO) === '1')
    } catch {
      setCerrado(false)
    }
  }, [])

  const cerrar = () => {
    setCerrado(true)
    try {
      sessionStorage.setItem(CLAVE_CERRADO, '1')
    } catch {
      /* sin storage: solo se cierra por esta visita */
    }
  }

  const enviarPrueba = async () => {
    setPrueba('Enviando…')
    try {
      // En la app instalada (iPhone) el servidor a veces no recibe la cookie de
      // sesión en las llamadas a /api/*: por eso se manda también el token de
      // acceso, igual que hacen el resto de llamadas del panel (llamarApiAdmin).
      const { data } = await createClient().auth.getSession()
      const token = data.session?.access_token
      const res = await fetch('/api/admin/push/test', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
      const respuesta = await res.json()
      const extra = Array.isArray(respuesta.detalle) && respuesta.detalle.length > 0 ? ` (${respuesta.detalle.join(' | ')})` : ''
      setPrueba(
        respuesta.ok
          ? 'Enviada. Debería llegarte en unos segundos.'
          : `No se envió${respuesta.motivo ? `: ${respuesta.motivo}` : respuesta.error ? `: ${respuesta.error}` : '.'}${extra}`,
      )
    } catch {
      setPrueba('No se pudo enviar la prueba.')
    }
  }

  const iosSinInstalar = app.esIOS && !app.instalada
  const puedeActivar = app.avisos === 'inactivo'

  // ── Banner ──────────────────────────────────────────────────
  if (variant === 'banner') {
    const hayAlgoPendiente =
      (app.puedeInstalar && !app.instalada) || puedeActivar || app.avisos === 'requiere_instalar_ios'
    if (cerrado || app.avisos === 'cargando' || !hayAlgoPendiente) return null

    return (
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
        <p className="min-w-0 flex-1 text-foreground">
          {iosSinInstalar
            ? 'Para recibir avisos en tu iPhone: en Safari toca Compartir → "Añadir a pantalla de inicio" y abre la app desde ahí.'
            : 'Instala el panel en tu celular y recibe un aviso cuando entre una reserva nueva.'}
        </p>
        <div className="flex items-center gap-2">
          {app.puedeInstalar && !app.instalada && (
            <button type="button" onClick={app.instalar} className={BTN_PRIMARIO}>
              Instalar app
            </button>
          )}
          {puedeActivar && !iosSinInstalar && (
            <button type="button" onClick={app.activarAvisos} disabled={app.ocupado} className={BTN_SECUNDARIO}>
              Activar avisos
            </button>
          )}
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="rounded-md px-2 py-1 text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
        {app.error && <p className="basis-full text-sm text-destructive">{app.error}</p>}
      </div>
    )
  }

  // ── Tarjeta ─────────────────────────────────────────────────
  const textoAvisos: Record<typeof app.avisos, string> = {
    cargando: 'Comprobando…',
    sin_soporte: 'Este navegador no permite notificaciones push.',
    requiere_instalar_ios:
      'En iPhone/iPad los avisos solo funcionan con la app instalada: en Safari toca Compartir → "Añadir a pantalla de inicio" y ábrela desde ahí.',
    sin_vapid: 'Faltan las claves VAPID en el servidor (NEXT_PUBLIC_VAPID_PUBLIC_KEY).',
    denegado:
      'Bloqueaste las notificaciones. Actívalas de nuevo desde los ajustes del navegador o de la app para este sitio.',
    inactivo: 'Desactivados en este dispositivo.',
    activo: 'Activos en este dispositivo.',
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold text-foreground">App en tu celular</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Instala el panel como una app y recibe avisos de nuevas reservas, aunque tengas el navegador cerrado.
        </p>
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">Instalación</p>
        <p className="text-sm text-muted-foreground">
          {app.instalada
            ? 'Ya estás usando la app instalada.'
            : app.puedeInstalar
              ? 'Lista para instalar.'
              : iosSinInstalar
                ? 'En Safari: Compartir → "Añadir a pantalla de inicio".'
                : 'Si tu navegador lo permite, usa el menú ⋮ → "Instalar app" / "Añadir a pantalla de inicio".'}
        </p>
        {app.puedeInstalar && !app.instalada && (
          <button type="button" onClick={app.instalar} className={BTN_PRIMARIO}>
            Instalar app
          </button>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">Avisos de nuevas reservas</p>
        <p className="text-sm text-muted-foreground">{textoAvisos[app.avisos]}</p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {app.avisos === 'inactivo' && (
            <button type="button" onClick={app.activarAvisos} disabled={app.ocupado} className={BTN_PRIMARIO}>
              Activar avisos
            </button>
          )}
          {app.avisos === 'activo' && (
            <>
              <button type="button" onClick={enviarPrueba} className={BTN_SECUNDARIO}>
                Enviar prueba
              </button>
              <button type="button" onClick={app.desactivarAvisos} disabled={app.ocupado} className={BTN_SECUNDARIO}>
                Desactivar
              </button>
            </>
          )}
        </div>
        {prueba && <p className="text-sm text-muted-foreground">{prueba}</p>}
        {app.error && <p className="text-sm text-destructive">{app.error}</p>}
      </div>
    </section>
  )
}
