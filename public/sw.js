const CACHE = 'my-calc-shell-v1';
const ASSETS = ['./', './index.html', './styles.css', './manifest.webmanifest', './web/app.js', './core/index.js', './core/calculator.js', './core/money.js', './core/rules.js', './core/types.js];
self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS))));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request))));
