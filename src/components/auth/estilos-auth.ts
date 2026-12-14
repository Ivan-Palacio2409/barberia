// src/components/auth/estilos-auth.ts
import type { CSSProperties } from 'react'

// ============================================================
// Estilos compartidos de las pantallas de acceso del CLIENTE
// (/login, /registro, /recuperar-contrasena).
//
// Antes usaban la paleta clara genérica (bg-secondary, grises de
// Tailwind, botón blanco de Google...), distinta del resto de la
// barbería: fondo oscuro y dorado. Ahora todo sale de las mismas
// variables --pub-* que usa el sitio y el login del admin, así no
// queda ningún blanco ni gris suelto.
// ============================================================

/** Fondo de pantalla completa. */
export const estiloPagina: CSSProperties = {
  background: 'linear-gradient(135deg, var(--pub-surface) 0%, var(--pub-bg-soft) 100%)',
}

/** Tarjeta que envuelve el formulario. */
export const estiloTarjeta: CSSProperties = {
  background: 'var(--pub-surface)',
  border: '1px solid var(--pub-border)',
}

export const estiloTitulo: CSSProperties = { color: 'var(--pub-gold-strong)' }
export const estiloTexto: CSSProperties = { color: 'var(--pub-text-muted)' }
export const estiloTextoSuave: CSSProperties = { color: 'var(--pub-text-dim)' }
export const estiloEnlace: CSSProperties = { color: 'var(--pub-gold-strong)' }

export const estiloInput: CSSProperties = {
  background: 'var(--pub-surface-2)',
  border: '1px solid var(--pub-border-strong)',
  color: 'var(--pub-text)',
}

export const estiloBotonPrincipal: CSSProperties = {
  background: 'var(--pub-gold)',
  color: 'var(--pub-on-gold)',
}

export const estiloBotonSecundario: CSSProperties = {
  background: 'transparent',
  border: '1px solid var(--pub-border-strong)',
  color: 'var(--pub-text)',
}

export const estiloError: CSSProperties = {
  background: 'var(--pub-red-soft)',
  color: '#f0a99c',
}

export const estiloSeparador: CSSProperties = { background: 'var(--pub-border-strong)' }

/** Clases comunes (solo geometría; los colores van por estilo). */
export const claseInput =
  'w-full rounded-lg px-3 py-2.5 text-sm outline-none transition-colors focus:ring-1 focus:ring-[color:var(--pub-gold)]'
export const claseTarjeta = 'w-full max-w-sm space-y-6 rounded-2xl p-8'
