/*
 * Service worker do Tenohub (PWA).
 *
 * - Abre o app sem internet: a página principal é guardada a cada visita online
 *   (rede primeiro, cache como reserva). Os dados vêm do IndexedDB, que o app já usa.
 * - Arquivos estáticos com hash (/_next/static) e ícones: cache primeiro.
 * - /api, /auth e Server Actions (POST) nunca passam pelo cache.
 * - O logout apaga o cache da página (ela contém notas do usuário).
 * - Notificações: lembretes por Web Push e o clique que abre a nota/tarefa.
 */
const SHELL_CACHE = 'tenohub-shell-v1'
const STATIC_CACHE = 'tenohub-static-v1'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png']))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, STATIC_CACHE])
      for (const key of await caches.keys()) {
        if (key.startsWith('tenohub-') && !keep.has(key)) await caches.delete(key)
      }
      await self.clients.claim()
    })()
  )
})

function isStatic(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:woff2?|ttf|png|svg|ico|webp)$/.test(url.pathname)
  )
}

async function shellFirstNetwork(request) {
  const url = new URL(request.url)
  try {
    const response = await fetch(request)
    // Guarda só a página do app logado (redirecionamento = sem sessão).
    if (response.ok && !response.redirected && url.pathname === '/') {
      const cache = await caches.open(SHELL_CACHE)
      await cache.put('/', response.clone())
    }
    return response
  } catch {
    const cached = (await caches.match('/', { cacheName: SHELL_CACHE })) || (await caches.match(OFFLINE_URL))
    return cached || Response.error()
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(STATIC_CACHE)
    await cache.put(request, response.clone())
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  if (request.mode === 'navigate') {
    event.respondWith(shellFirstNetwork(request))
    return
  }
  if (isStatic(url)) event.respondWith(cacheFirst(request))
})

self.addEventListener('message', (event) => {
  if (event.data === 'clear-user-cache') {
    event.waitUntil(caches.delete(SHELL_CACHE))
  }
})

// Lembrete com o app fechado (Web Push, enviado por /api/cron/reminders).
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'Tenohub', body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Tenohub', {
      body: data.body || '',
      tag: data.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url || '/' },
    })
  )
})

// Clique na notificação (fim do foco, lembrete): traz o app para a frente e, se a
// notificação tem endereço (?nota=…, ?tarefa=…), abre o que ela aponta.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || null
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const client = all.find((c) => 'focus' in c)
      if (client) {
        if (url) client.postMessage({ type: 'open-url', url })
        return client.focus()
      }
      return self.clients.openWindow(url || '/')
    })()
  )
})
