// Guarda o app no celular para abrir sem internet.
const CACHE = 'diarias-v1';
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './fonts/barlow-400.woff2',
  './fonts/barlow-600.woff2',
  './fonts/barlow-condensed-600.woff2',
  './fonts/barlow-condensed-700.woff2'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Abre na hora com a cópia guardada e atualiza em segundo plano quando houver internet.
    const rede = fetch(req).then(async r => {
      if (r && r.ok) {
        const copia = r.clone();
        const c = await caches.open(CACHE);
        await c.put('./index.html', copia);
      }
      return r;
    }).catch(() => null);
    e.waitUntil(rede);
    e.respondWith(
      caches.match('./index.html').then(guardado => guardado || rede.then(r => r || new Response(
        'Sem internet. Abra o app uma vez com internet para ele ficar guardado no celular.',
        {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}}
      )))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(guardado => guardado || fetch(req).then(async r => {
      if (r && r.ok) {
        const copia = r.clone();
        const c = await caches.open(CACHE);
        await c.put(req, copia);
      }
      return r;
    }))
  );
});
