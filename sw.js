// 首次打开后把全部文件存到本机，之后断网也能用。更新文件后请改 V 的值。
const V = 'sky-8c7835e444', F = ['./', 'app.js', 'astro.js', 'myths.js', 'sky.json', 'asteroids.json', 'cities.json', 'manifest.webmanifest', 'lib/three.min.js', 'lib/astronomy.min.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sky-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
