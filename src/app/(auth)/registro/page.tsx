// src/app/(auth)/registro/page.tsx
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { useAuth } from '@/hooks/useAuth'
import { registroSchema } from '@/lib/validations'
import { BotonVolver } from '@/components/auth/BotonVolver'
import { destinoVolverAuth } from '@/lib/volver'
import {
  estiloPagina, estiloTarjeta, estiloTitulo, estiloTexto, estiloTextoSuave, estiloEnlace,
  estiloInput, estiloBotonPrincipal, estiloBotonSecundario, estiloError, estiloSeparador,
  claseInput, claseTarjeta,
} from '@/components/auth/estilos-auth'

// ============================================================
// /registro — Fase 7
// Nombre, teléfono (10 dígitos colombiano), email, contraseña.
// El trigger handle_new_user crea profiles + concilia clientes.
//
// Auditoría fase 30: antes tenía un esquema local que duplicaba
// registroSchema (lib/validations). El único cambio de
// comportamiento real es el teléfono: el esquema centralizado
// (telefonoColombiano) exige que empiece por 3, como los
// celulares colombianos reales; el esquema local aceptaba
// cualquier secuencia de 10 dígitos (incluyendo fijos), lo cual
// no tiene sentido para un campo que se usa para WhatsApp/SMS.
//
// Flujo en dos pasos (para que sea más intuitivo entrar con Google):
//   Paso 1: solo "Nombre completo" + botón "Siguiente".
//   Paso 2: aparecen teléfono, correo y contraseñas y el botón pasa
//           a ser "Crear cuenta".
// Los términos, "o continúa con Google" y "Inicia sesión" se ven
// SIEMPRE, en los dos pasos, debajo del botón.
// ============================================================

const schema = registroSchema

type FormValues = z.infer<typeof schema>

export default function RegistroPage() {
  const { signUp, signInWithGoogle } = useAuth()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') ?? '/'
  const [serverError, setServerError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [paso, setPaso] = useState<1 | 2>(1)

  const {
    register,
    handleSubmit,
    trigger,
    setFocus,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  // Paso 1 -> valida solo el nombre y muestra el resto del formulario.
  // Paso 2 -> validación completa y creación de la cuenta.
  const alEnviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (paso === 1) {
      const nombreValido = await trigger('nombre')
      if (nombreValido) {
        setPaso(2)
        setTimeout(() => setFocus('telefono'), 0)
      }
      return
    }
    await handleSubmit(onSubmit)(e)
  }

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true)
    setServerError(null)
    const { error } = await signUp(
      values.email,
      values.password,
      values.nombre,
      values.telefono
    )
    if (error) {
      setServerError('No se pudo crear la cuenta. El correo puede estar en uso.')
      setSubmitting(false)
      return
    }
    setSuccess(true)
  }

  const handleGoogle = async () => {
    setServerError(null)
    const { error } = await signInWithGoogle(redirect)
    if (error) setServerError('No se pudo iniciar con Google. Intenta de nuevo.')
  }

  if (success) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4" style={estiloPagina}>
        <div className={`${claseTarjeta} text-center`} style={estiloTarjeta}>
          <CheckCircleSvg />
          <h2 className="font-display text-2xl font-semibold uppercase tracking-widest" style={estiloTitulo}>
            Cuenta creada
          </h2>
          <p className="text-sm" style={estiloTexto}>
            Te enviamos un correo de confirmación. Revisa tu bandeja de entrada y sigue
            el enlace para activar tu cuenta.
          </p>
          <Link
            href={`/login?redirect=${encodeURIComponent(redirect)}`}
            className="inline-block rounded-lg px-6 py-2.5 text-sm font-medium hover:opacity-90" style={estiloBotonPrincipal}
          >
            Ir al inicio de sesión
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12" style={estiloPagina}>
      <div className={claseTarjeta} style={estiloTarjeta}>
        {/* Volver a la pantalla desde la que se llegó (o al inicio) */}
        <BotonVolver
          tono="oscuro"
          href={destinoVolverAuth(redirect)}
          etiqueta={destinoVolverAuth(redirect) === '/' ? 'Volver al inicio' : 'Volver'}
        />

        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold uppercase tracking-widest" style={estiloTitulo}>
            Crea tu cuenta
          </h1>
          <p className="mt-1 text-sm" style={estiloTexto}>
            Regístrate para reservar citas fácilmente
          </p>
        </div>

        <form onSubmit={alEnviar} noValidate className="space-y-4">
          {serverError && (
            <div role="alert" className="rounded-lg px-4 py-3 text-sm" style={estiloError}>
              {serverError}
            </div>
          )}

          {/* Nombre */}
          <Field label="Nombre completo" error={errors.nombre?.message}>
            <input
              type="text"
              autoComplete="name"
              placeholder="Ana García"
              className={inputClass} style={inputStyle}
              {...register('nombre')}
            />
          </Field>

          {paso === 2 && (
            <>
            {/* Teléfono */}
            <Field label="Teléfono (10 dígitos)" error={errors.telefono?.message}>
              <input
                type="tel"
                autoComplete="tel"
                placeholder="3001234567"
                maxLength={10}
                className={inputClass} style={inputStyle}
                {...register('telefono')}
              />
            </Field>

            {/* Email */}
            <Field label="Correo electrónico" error={errors.email?.message}>
              <input
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                className={inputClass} style={inputStyle}
                {...register('email')}
              />
            </Field>

            {/* Contraseña */}
            <Field label="Contraseña" error={errors.password?.message}>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres"
                className={inputClass} style={inputStyle}
                {...register('password')}
              />
            </Field>

            {/* Confirmar contraseña */}
            <Field label="Confirmar contraseña" error={errors.confirmPassword?.message}>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Repite tu contraseña"
                className={inputClass} style={inputStyle}
                {...register('confirmPassword')}
              />
            </Field>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg py-2.5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60" style={estiloBotonPrincipal}
          >
            {paso === 1 ? 'Siguiente' : submitting ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>

          {/* Aviso legal */}
          <p className="text-xs" style={estiloTextoSuave}>
            Al registrarte aceptas nuestros{' '}
            <Link href="/terminos" className="underline hover:opacity-80" style={estiloEnlace} target="_blank">
              Términos y Condiciones
            </Link>{' '}
            y nuestra{' '}
            <Link href="/privacidad" className="underline hover:opacity-80" style={estiloEnlace} target="_blank">
              Política de Privacidad
            </Link>
            .
          </p>
        </form>

        <div className="relative flex items-center gap-3">
          <div className="h-px flex-1" style={estiloSeparador} />
          <span className="text-xs" style={estiloTextoSuave}>o continúa con</span>
          <div className="h-px flex-1" style={estiloSeparador} />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          className="flex w-full items-center justify-center gap-3 rounded-lg py-2.5 text-sm font-medium transition-colors hover:bg-[color:var(--pub-gold-soft)]" style={estiloBotonSecundario}
        >
          <GoogleSvg />
          Continuar con Google
        </button>

        <p className="text-center text-sm" style={estiloTexto}>
          Ya tienes cuenta?{' '}
          <Link
            href={`/login?redirect=${encodeURIComponent(redirect)}`}
            className="font-medium hover:underline" style={estiloEnlace}
          >
            Inicia sesión
          </Link>
        </p>
      </div>
    </main>
  )
}

// ── Helpers ──────────────────────────────────────────────────

const inputClass = claseInput
const inputStyle = estiloInput

function Field({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium" style={estiloTexto}>{label}</label>
      {children}
      {error && <p className="text-xs" style={{ color: '#f0a99c' }}>{error}</p>}
    </div>
  )
}

function GoogleSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z" />
      <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z" />
    </svg>
  )
}

function CheckCircleSvg() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" className="mx-auto" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="#c5a059" strokeWidth="1.5" />
      <path d="M8 12l3 3 5-5" stroke="#c5a059" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}