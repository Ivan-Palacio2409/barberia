// public/sw.js
// ============================================================
// public/sw.js — Service Worker FORMA (reescrito: SIN caché de la app)
//
// POR QUÉ SE REESCRIBIÓ
// Antes este SW guardaba en caché las páginas HTML y los archivos de
// /_next/static. Cuando la red fallaba un instante (muy común en el
// celular) devolvía una copia VIEJA del panel: de ahí la "versión
// vieja con fallos" y que el panel no pidiera login. Además el nombre
// de la caché quedaba fijo con la versión del primer registro, así que
// esas copias viejas nunca se borraban.
//
// AHORA
//   · Páginas y archivos de la app: SIEMPRE de la red (los archivos de
//     /_next/static ya son inmutables: los cachea el navegador solo).
//   · Única copia local: /offline.html (pantalla de "sin conexión").
//   · Al activarse, borra TODAS las cachés viejas.
//   · Avisos push (reservas y lista de espera) y clic en el aviso.
// ============================================================

const OFFLINE_CACHE = 'forma-offline-v3'
const OFFLINE_URL = '/offline.html'

// ── Mensajes desde la página ──────────────────────────────────
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

// ── Instalación ───────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .catch(() => {})
  )
  self.skipWaiting()
})

// ── Activación: borra toda caché vieja ────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      const viejas = keys.filter((k) => k !== OFFLINE_CACHE)
      await Promise.all(viejas.map((k) => caches.delete(k)))
      // Navigation preload: la petición de la página sale en paralelo al
      // arranque del SW (en iPhone el arranque en frío del SW es lento).
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable()
        } catch {
          /* no soportado: no pasa nada */
        }
      }
      await self.clients.claim()

      // MIGRACIÓN (una sola vez): si había cachés de un service worker anterior,
      // las ventanas que sigan abiertas pudieron cargarse con páginas o archivos
      // VIEJOS de esa caché (el panel "viejo con fallos"). Ese JS viejo no sabe
      // actualizarse solo, así que se recargan ahora. Las siguientes veces ya no
      // hay cachés viejas y esto no hace nada. Se respeta el asistente de
      // reservas para no interrumpir a alguien que está reservando.
      if (viejas.length > 0) {
        const ventanas = await self.clients.matchAll({ type: 'window' })
        await Promise.all(
          ventanas
            .filter((v) => !new URL(v.url).pathname.startsWith('/reservar'))
            .map((v) => v.navigate(v.url).catch(() => {}))
        )
      }
    })()
  )
})

// ── Fetch: solo páginas, y solo para el aviso "sin conexión" ──
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.mode !== 'navigate') return // todo lo demás va directo a la red

  event.respondWith(
    (async () => {
      try {
        const precargada = await event.preloadResponse
        if (precargada) return precargada
        return await fetch(request)
      } catch {
        const cache = await caches.open(OFFLINE_CACHE)
        const offline = await cache.match(OFFLINE_URL)
        return (
          offline ??
          new Response('Sin conexión', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        )
      }
    })()
  )
})

// ── Push ──────────────────────────────────────────────────────
// iOS exige mostrar una notificación por CADA push; si alguna vez no se
// muestra, Safari termina dando de baja la suscripción. Por eso siempre
// se muestra algo, aunque el mensaje llegue vacío o dañado.
self.addEventListener('push', (event) => {
  let payload = {}
  if (event.data) {
    try {
      payload = event.data.json()
    } catch {
      payload = { body: event.data.text() }
    }
  }

  const title = payload.title || 'FORMA'
  const options = {
    body: payload.body || 'Tienes un aviso nuevo.',
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    tag: payload.tag || 'forma-notif',
    renotify: true,
    data: { url: payload.url || '/cliente/mis-citas' },
    actions: payload.actions || [],
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

// ── El navegador cambió la suscripción push ───────────────────
// Chrome/Firefox/Safari pueden renovar la suscripción por su cuenta. Si el
// servidor se queda con la dirección vieja, los avisos dejan de llegar hasta
// que alguien abra el panel. Acá se crea la nueva y se manda al servidor sin
// necesidad de abrir la app. Si falla (sesión vencida, sin red), la propia app
// la repara la próxima vez que se abra o vuelva al primer plano.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const vieja = event.oldSubscription || null
        const clave = vieja && vieja.options ? vieja.options.applicationServerKey : null
        const nueva =
          event.newSubscription ||
          (clave
            ? await self.registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: clave,
              })
            : null)
        if (!nueva) return

        await fetch('/api/admin/push/renovar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            suscripcion: nueva.toJSON(),
            endpointAnterior: vieja ? vieja.endpoint : null,
          }),
        })
      } catch {
        /* se repara al abrir la app */
      }
    })()
  )
})

// ── Clic en la notificación ───────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const url = (event.notification.data && event.notification.data.url) || '/cliente/mis-citas'

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const delOrigen = windowClients.filter(
        (c) => c.url.includes(self.location.origin) && 'focus' in c
      )
      // Para avisos del admin se prefiere una ventana que ya esté en /admin
      // (la PWA instalada); si no hay, cualquier ventana del sitio.
      const esAdmin = url.startsWith('/admin')
      const destino =
        (esAdmin && delOrigen.find((c) => new URL(c.url).pathname.startsWith('/admin'))) ||
        delOrigen[0]

      if (destino) {
        return destino.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : undefined))
      }
      if (clients.openWindow) return clients.openWindow(url)
    })
  )
})
