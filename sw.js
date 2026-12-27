/* ZipAGitHub — service worker: permite instalarla, abrirla sin conexión
   y recibir un .zip desde "Compartir" en Android. */
const VERSION = 'zipagithub-v1';
const ARCHIVOS = ['./', 'index.html', 'app.js', 'core.js', 'manifest.json', 'logo.svg',
                  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'compartido').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;           // GitHub API: directo a la red

  // Zip recibido desde "Compartir"
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) {
    e.respondWith((async () => {
      const datos = await e.request.formData();
      const f = datos.get('zip');
      if (f) {
        const cache = await caches.open('compartido');
        await cache.put(new URL('compartido.zip', self.registration.scope).href,
          new Response(f, { headers: { 'X-Nombre': encodeURIComponent(f.name || 'compartido.zip') } }));
      }
      return Response.redirect(new URL('./?compartido=1', self.registration.scope).href, 303);
    })());
    return;
  }

  if (e.request.method !== 'GET') return;
  // Primero la red (así siempre tenés la última versión); si no hay conexión, la copia guardada
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
