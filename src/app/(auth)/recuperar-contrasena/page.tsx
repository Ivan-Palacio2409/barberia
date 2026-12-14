// src/app/(auth)/recuperar-contrasena/page.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/client'
import { BotonVolver } from '@/components/auth/BotonVolver'
import {
  estiloPagina, estiloTarjeta, estiloTitulo, estiloTexto, estiloTextoSuave, estiloEnlace,
  estiloInput, estiloBotonPrincipal, estiloBotonSecundario, estiloError, estiloSeparador,
  claseInput, claseTarjeta,
} from '@/components/auth/estilos-auth'

// ============================================================
// /recuperar-contrasena — Fase 7
// ============================================================

const schema = z.object({
  email: z.string().email('Ingresa un correo válido'),
})

type FormValues = z.infer<typeof schema>

export default function RecuperarContrasenaPage() {
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true)
    setServerError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/cliente/perfil/cambiar-contrasena`,
    })
    if (error) {
      setServerError('No se pudo enviar el correo. Intenta de nuevo.')
      setSubmitting(false)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4" style={estiloPagina}>
        <div className={`${claseTarjeta} text-center`} style={estiloTarjeta}>
          <EmailSvg />
          <h2 className="font-display text-2xl font-semibold uppercase tracking-widest" style={estiloTitulo}>
            Correo enviado
          </h2>
          <p className="text-sm" style={estiloTexto}>
            Si el correo está registrado, recibirás un enlace para restablecer tu
            contraseña. Revisa también la carpeta de spam.
          </p>
          <Link
            href="/login"
            className="inline-block text-sm hover:underline" style={estiloEnlace}
          >
            Volver al inicio de sesión
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12" style={estiloPagina}>
      <div className={claseTarjeta} style={estiloTarjeta}>
        <BotonVolver href="/login" etiqueta="Volver al inicio de sesión" tono="oscuro" />

        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold uppercase tracking-widest" style={estiloTitulo}>
            Recuperar contraseña
          </h1>
          <p className="mt-1 text-sm" style={estiloTexto}>
            Ingresa tu correo y te enviamos un enlace para restablecerla
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError && (
            <div role="alert" className="rounded-lg px-4 py-3 text-sm" style={estiloError}>
              {serverError}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="email" className="block text-sm font-medium" style={estiloTexto}>
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              className={claseInput} style={estiloInput}
              {...register('email')}
            />
            {errors.email && (
              <p className="text-xs" style={{ color: '#f0a99c' }}>{errors.email.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg py-2.5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60" style={estiloBotonPrincipal}
          >
            {submitting ? 'Enviando...' : 'Enviar enlace de recuperación'}
          </button>
        </form>

        <p className="text-center text-sm" style={estiloTexto}>
          Recordaste tu contraseña?{' '}
          <Link href="/login" className="font-medium hover:underline" style={estiloEnlace}>
            Inicia sesión
          </Link>
        </p>
      </div>
    </main>
  )
}

function EmailSvg() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" className="mx-auto" aria-hidden>
      <rect x="2" y="4" width="20" height="16" rx="3" stroke="#c5a059" strokeWidth="1.5" />
      <path d="M2 8l10 6 10-6" stroke="#c5a059" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
