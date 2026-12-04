// Service worker del PWA. Objetivo: que la app abra al instante y que fuera de
// cobertura muestre su propia pantalla en vez del dinosaurio del navegador.
//
// Regla que no se rompe: /api/* NUNCA se cachea. Son datos personales y con
// token; servir una respuesta vieja sería peor que fallar.

const VERSION = 'v2'
const SHELL_CACHE = `shell-${VERSION}`
const ASSET_CACHE = `assets-${VERSION}`

const SHELL_FILES = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-maskable.svg',
  '/favicon.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Navegación: red primero para que una versión nueva entre sola; si no hay
  // red, el shell cacheado.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy))
          return response
        })
        .catch(() =>
          caches
            .match('/', { ignoreSearch: true })
            // Si tampoco está en caché hay que devolver algo igual: resolver a
            // undefined le da al navegador un error de red pelado.
            .then((hit) => hit || offlineResponse())
        )
    )
    return
  }

  // Los assets de Vite llevan hash en el nombre: si están, no cambian nunca.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request)
            .then((response) => {
              if (response.ok) {
                const copy = response.clone()
                caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy))
              }
              return response
            })
            .catch(() => unavailableResponse())
      )
    )
    return
  }

  event.respondWith(
    caches
      .match(request)
      .then((hit) => hit || fetch(request).catch(() => unavailableResponse()))
  )
})

// Toda rama del service worker tiene que terminar en una Response. Si alguna
// resuelve a undefined o rechaza, el navegador muestra su propio error de red
// y la app queda en blanco sin explicación.
function unavailableResponse() {
  return new Response('', {
    status: 504,
    statusText: 'Sin conexión con el servidor',
  })
}

function offlineResponse() {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8">
     <meta name="viewport" content="width=device-width,initial-scale=1">
     <title>Sin conexión</title>
     <style>
       body{font-family:system-ui,sans-serif;background:#F5F0E8;color:#374151;
            display:flex;min-height:100vh;align-items:center;justify-content:center;
            margin:0;padding:24px;text-align:center}
       h1{font-size:18px;margin:0 0 8px}
       p{font-size:14px;color:#6b7280;margin:0 0 20px;max-width:340px}
       button{background:#6C63FF;color:#fff;border:0;border-radius:8px;
              padding:10px 20px;font-size:14px;font-weight:600}
     </style></head><body><div>
     <h1>Sin conexión</h1>
     <p>No se pudo llegar al servidor. Revisá que la PC esté encendida y que
        estés conectado al tailnet.</p>
     <button onclick="location.reload()">Reintentar</button>
     </div></body></html>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  )
}
