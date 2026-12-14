// src/hooks/useReserva.ts
'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Servicio } from '@/types'

// ============================================================
// Tipos del estado de reserva
// ============================================================

export interface ServicioSeleccionado {
  servicio: Servicio
  cantidad: number
}

export interface DatosCliente {
  nombre: string
  telefono: string
  email: string
  /** null = invitado; string = auth_user_id si autenticado */
  authUserId: string | null
  clienteId: string | null
}

export interface ReservaState {
  // Paso actual (1–6)
  paso: number

  // Paso 1 — servicios
  serviciosSeleccionados: ServicioSeleccionado[]

  // Paso 2 — fecha
  fechaSeleccionada: string | null   // ISO "YYYY-MM-DD"

  // Paso 3 — hora
  horaInicio: string | null          // "HH:MM"
  horaFin: string | null             // "HH:MM"

  // Paso 4 — datos del cliente
  datosCliente: DatosCliente | null

  // Paso 5 — fotos y consentimiento de fotografías [C8]
  notasAdicionales: string
  fotosReferencia: File[]
  consentimientoFotos: boolean

  // Aviso transitorio para el paso 3 (ej. "ese horario ya se ocupó").
  // No se guarda en sessionStorage.
  avisoHorario: string | null

  // Acciones
  setPaso: (paso: number) => void
  toggleServicio: (servicio: Servicio) => void
  setFecha: (fecha: string) => void
  setHorario: (inicio: string, fin: string) => void
  setDatosCliente: (datos: DatosCliente) => void
  setNotas: (notas: string) => void
  addFoto: (file: File) => void
  removeFoto: (index: number) => void
  setConsentimientoFotos: (valor: boolean) => void
  setAvisoHorario: (aviso: string | null) => void
  /** Borra lo que depende de la cuenta (datos del cliente) y no deja pasar del paso 4. */
  limpiarDatosCuenta: () => void
  reset: () => void

  // Computed helpers
  duracionTotal: () => number
  precioTotal: () => number
}

const INITIAL: Omit<
  ReservaState,
  | 'setPaso'
  | 'toggleServicio'
  | 'setFecha'
  | 'setHorario'
  | 'setDatosCliente'
  | 'setNotas'
  | 'addFoto'
  | 'removeFoto'
  | 'setConsentimientoFotos'
  | 'setAvisoHorario'
  | 'limpiarDatosCuenta'
  | 'reset'
  | 'duracionTotal'
  | 'precioTotal'
> = {
  paso: 1,
  serviciosSeleccionados: [],
  fechaSeleccionada: null,
  horaInicio: null,
  horaFin: null,
  datosCliente: null,
  notasAdicionales: '',
  fotosReferencia: [],
  consentimientoFotos: false,
  avisoHorario: null,
}

// ============================================================
// Reserva en curso: se reinicia al salir de la sección.
//
// Antes la reserva (paso, servicios, fecha, hora) quedaba guardada en
// sessionStorage y, al volver a /reservar, el asistente seguía donde se
// había dejado. Ahora, al entrar a /reservar siempre se empieza desde el
// paso 1 (ReservaShell llama a reset()), con UNA excepción: cuando la
// persona sale a iniciar sesión DESDE el paso 4 (Google o el enlace
// "Iniciar sesión") y vuelve a /reservar ya autenticada. Ese viaje se
// marca con marcarRetornoLogin() justo antes de salir y se consume al
// volver con consumirRetornoLogin().
// ============================================================
const CLAVE_RETORNO_LOGIN = 'reserva-retorno-login'

export function marcarRetornoLogin(): void {
  try {
    sessionStorage.setItem(CLAVE_RETORNO_LOGIN, String(Date.now()))
  } catch {
    /* sin sessionStorage: la reserva empezará de cero al volver */
  }
}

/** true (una sola vez) si la persona vuelve de iniciar sesión desde la reserva. */
export function consumirRetornoLogin(): boolean {
  try {
    const marca = Number(sessionStorage.getItem(CLAVE_RETORNO_LOGIN) ?? 0)
    sessionStorage.removeItem(CLAVE_RETORNO_LOGIN)
    // La marca vence a los 15 min: si la persona abandonó el login, no se
    // arrastra una reserva vieja.
    return marca > 0 && Date.now() - marca < 15 * 60_000
  } catch {
    return false
  }
}

export const useReserva = create<ReservaState>()(
  persist(
    (set, get) => ({
  ...INITIAL,

  setPaso: (paso) => set({ paso }),

  toggleServicio: (servicio) =>
    set((state) => {
      const exists = state.serviciosSeleccionados.find(
        (s) => s.servicio.id === servicio.id,
      )
      if (exists) {
        return {
          serviciosSeleccionados: state.serviciosSeleccionados.filter(
            (s) => s.servicio.id !== servicio.id,
          ),
        }
      }
      return {
        serviciosSeleccionados: [
          ...state.serviciosSeleccionados,
          { servicio, cantidad: 1 },
        ],
      }
    }),

  setFecha: (fecha) =>
    set({ fechaSeleccionada: fecha, horaInicio: null, horaFin: null }),

  setHorario: (inicio, fin) => set({ horaInicio: inicio, horaFin: fin }),

  setDatosCliente: (datos) => set({ datosCliente: datos }),

  setNotas: (notas) => set({ notasAdicionales: notas }),

  setConsentimientoFotos: (valor) => set({ consentimientoFotos: valor }),

  addFoto: (file) =>
    set((state) => ({
      fotosReferencia:
        state.fotosReferencia.length < 5
          ? [...state.fotosReferencia, file]
          : state.fotosReferencia,
    })),

  removeFoto: (index) =>
    set((state) => ({
      fotosReferencia: state.fotosReferencia.filter((_, i) => i !== index),
    })),

  setAvisoHorario: (aviso) => set({ avisoHorario: aviso }),

  limpiarDatosCuenta: () =>
    set((state) => ({
      datosCliente: null,
      paso: Math.min(state.paso, 4),
    })),

  reset: () => set({ ...INITIAL }),

  duracionTotal: () =>
    get().serviciosSeleccionados.reduce(
      (acc, s) => acc + s.servicio.duracion_minutos * s.cantidad,
      0,
    ),

  precioTotal: () =>
    get().serviciosSeleccionados.reduce(
      (acc, s) => acc + s.servicio.precio * s.cantidad,
      0,
    ),
    }),
    {
      name: 'reserva-en-curso',
      // sessionStorage (no localStorage): la reserva en curso no debe
      // sobrevivir entre pestañas/sesiones distintas, solo a la
      // navegación completa que ocurre al iniciar sesión con Google
      // (Supabase redirige fuera del sitio y vuelve por /auth/callback,
      // lo que reinicia el estado de memoria de Zustand). Gracias a
      // esto, cuando la persona vuelve ya autenticada, la reserva
      // sigue exactamente donde iba (servicios, fecha, hora y paso).
      // En cualquier otro caso ReservaShell la reinicia al entrar.
      storage: createJSONStorage(() => sessionStorage),
      // `fotosReferencia` contiene objetos File — no son serializables
      // a JSON, así que se excluyen del guardado (si el usuario ya
      // había adjuntado fotos y la navegación las descarta, se le
      // pedirá adjuntarlas de nuevo en el paso 5, que es lo único
      // que no puede sobrevivir a un login con Google).
      partialize: (state) => ({
        paso: state.paso,
        serviciosSeleccionados: state.serviciosSeleccionados,
        fechaSeleccionada: state.fechaSeleccionada,
        horaInicio: state.horaInicio,
        horaFin: state.horaFin,
        datosCliente: state.datosCliente,
        notasAdicionales: state.notasAdicionales,
        consentimientoFotos: state.consentimientoFotos,
      }),
    }
  )
)