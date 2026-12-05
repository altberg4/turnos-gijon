// Turnos Gijón: funciona sin cobertura con lo último descargado
const C = 'turnos-v1';
const BASE = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const propia = u.origin === location.origin;
  const fuentes = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname) || u.hostname === 'cdnjs.cloudflare.com';
  if (!propia && !fuentes) return;
  if (propia) {
    // red primero (para recibir cambios y semanales), y si no hay cobertura, lo guardado
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); const key = u.pathname.endsWith('semanal.json') ? './semanal.json' : r; caches.open(C).then(c => c.put(key, cp)); } return res; })
      .catch(() => caches.match(u.pathname.endsWith('semanal.json') ? './semanal.json' : r, { ignoreSearch: true }).then(m => m || caches.match('./index.html'))));
  } else {
    // fuentes y librerías: lo guardado primero
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); return res; })));
  }
});
