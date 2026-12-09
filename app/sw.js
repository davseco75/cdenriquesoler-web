/* ============================================================
   Service worker · App de la afición
   Tres estrategias distintas a propósito:
     · shell propio (html/css/js) → RED PRIMERO. Si fuera caché primero,
       un cambio de diseño no llegaría nunca a quien la tenga instalada.
     · datos /data/*.json        → RED PRIMERO con respaldo en caché.
       Así el calendario siempre está fresco, pero sin cobertura se ve.
     · imágenes                  → CACHÉ PRIMERO. Nombres estables y
       pesadas: no tiene sentido volver a bajarlas.
   Al tocar cualquier fichero, subir CACHE.
   ============================================================ */
const CACHE = 'ces-fan-v6';
const SHELL = [
  './','./index.html','./app.css','./app.js','./manifest.webmanifest',
  './icons/icon-192.png','./icons/icon-512.png',
  '../logo.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // addAll es atómico: si una sola falla, no se instala nada. Una a una.
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('ces-fan-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const esImagen = u => /\.(png|jpe?g|webp|svg|ico|gif|avif)$/i.test(u.pathname);
const esDatos  = u => u.pathname.includes('/data/') && u.pathname.endsWith('.json');
// Clave de caché sin query: los datos llevan ?ts= y las navegaciones
// pueden llevar cualquier cosa. Guardando por ruta limpia, la caché no
// crece una entrada por visita.
const limpia = u => new Request(u.origin + u.pathname, { method: 'GET' });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // nada de terceros

  // ── Imágenes: caché primero ──
  if (esImagen(url)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put(req, c)); }
        return res;
      }).catch(() => hit))
    );
    return;
  }

  // ── Datos y shell: red primero, caché de respaldo ──
  // Los datos y las navegaciones se guardan por ruta limpia; el resto
  // (app.css?v=N, app.js?v=N) conserva su query, que ES su identidad.
  const porRuta = esDatos(url) || req.mode === 'navigate';
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) {
        const copia = res.clone();
        caches.open(CACHE).then(c => c.put(porRuta ? limpia(url) : req, copia)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(porRuta ? limpia(url) : req, { ignoreSearch: true })
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
    )
  );
});
