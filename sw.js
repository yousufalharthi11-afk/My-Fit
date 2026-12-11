// MYFIT service worker: makes the app open and work with no internet.
// It only caches the app's own files. Your data lives in IndexedDB and is never touched here.
const CACHE = 'myfit-202612111341'
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png']
const NETWORK_TIMEOUT_MS = 3500

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  // Remove only OLD app caches (named myfit-…). IndexedDB data is unaffected.
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('myfit-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// Only store clean, successful, non-redirected responses (Safari rejects redirected ones for page loads).
const cacheable = (res) => res && res.ok && !res.redirected && res.type === 'basic'

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then((v) => { clearTimeout(t); resolve(v) }, (err) => { clearTimeout(t); reject(err) })
  })
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return

  // App page: network first (gets updates) but never wait more than a few seconds;
  // on a weak or missing connection the cached app opens instead.
  if (req.mode === 'navigate') {
    const network = fetch(req).then((res) => {
      if (cacheable(res)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)) }
      return res
    })
    e.respondWith(
      withTimeout(network, NETWORK_TIMEOUT_MS)
        .then((res) => (res.ok ? res : caches.match('./index.html').then((hit) => hit || res)))
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')).then((hit) => hit || network)),
    )
    return
  }
  // App files (icons, manifest): cache first.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (cacheable(res)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
    return res
  })))
})
