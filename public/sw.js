// Deixa o app abrir sem internet. Os dados (/api) ficam por conta de lib/offline.ts.
const CACHE = 'lista-facil-v2'
const PAGES = ['/', '/shop', '/edit', '/camera']
const WAIT = 3000 // troca de tela com internet muito ruim

// Guarda a tela só depois de guardar os arquivos que ela usa
async function savePage(cache, page, res) {
  const html = await res.clone().text()
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? [])]
  await Promise.all(assets.map(async url => (await cache.match(url)) || cache.add(url)))
  await cache.put(page, res)
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    for (const page of PAGES) {
      const res = await fetch(page, { cache: 'reload' })
      if (!res.ok) throw new Error(`${page}: ${res.status}`)
      await savePage(cache, page, res)
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

function timedFetch(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), WAIT)
    fetch(request).then(
      res => { clearTimeout(timer); resolve(res) },
      err => { clearTimeout(timer); reject(err) },
    )
  })
}

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  // Troca de tela do Next: se demorar, falha logo e ele recarrega a página (que vem do cache)
  if (request.headers.get('RSC')) {
    event.respondWith(timedFetch(request))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const saved = await cache.match(url.pathname)
      // Abre na hora com a cópia guardada e atualiza para a próxima vez
      const fresh = fetch(request).then(res => {
        if (res.ok) event.waitUntil(savePage(cache, url.pathname, res.clone()).catch(() => {}))
        return res
      })
      if (!saved) return fresh
      event.waitUntil(fresh.catch(() => {}))
      return saved
    })())
    return
  }

  if (url.pathname.startsWith('/_next/static/') || /\.(png|ico|webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const saved = await cache.match(request)
      if (saved) return saved
      const res = await fetch(request)
      if (res.ok) await cache.put(request, res.clone())
      return res
    })())
  }
})
