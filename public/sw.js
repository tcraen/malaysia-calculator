const CACHE_PREFIX = 'my-calc-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const APP_SHELL = ['./', './index.html', './styles.css', './manifest.webmanifest', './sw.js', './web/app.js', './core/index.js', './core/calculator.js', './core/money.js', './core/rules.js', './core/scenarios.js', './core/types.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) await (await caches.open(CACHE_NAME)).put('./index.html', response.clone());
        return response;
      } catch {
        return (await caches.match('./index.html')) ?? Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok) await (await caches.open(CACHE_NAME)).put(event.request, response.clone());
    return response;
  })());
});
