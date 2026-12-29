// Turnos Gijón: funciona sin cobertura, y también si la web falla, se borra o se publica una versión rota
const C = 'turnos-v2', APP = './index.html', BUENA = './buena.html';
const FIJOS = ['./manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];
const DATOS = /\/(semanal|horario|telefonos)\.json$/;
const pagina = t => new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
// ¿es la app entera? (no un error de GitHub, ni el portal de una wifi, ni una descarga a medias)
const entera = t => t.includes('id="v-cal"') && t.trimEnd().endsWith('<!--fin-app-->');
const sobre = t => { try { const j = JSON.parse(t); return !!(j && j.sal && j.iv && j.data); } catch { return false; } };
const guarda = async (k, r) => { try { await (await caches.open(C)).put(k, r); } catch {} };
const lee = async k => (await caches.open(C)).match(k);
const plazo = (p, ms) => new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('plazo')), ms); p.then(x => { clearTimeout(t); ok(x); }, e => { clearTimeout(t); ko(e); }); });

self.addEventListener('install', e => e.waitUntil((async () => {
  const t = await (await fetch(APP, { cache: 'reload' })).text(); if (!entera(t)) throw new Error('app incompleta');
  await guarda(APP, pagina(t)); const c = await caches.open(C); await Promise.all(FIJOS.map(f => c.add(f).catch(() => {})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // lo ya descargado con la versión de antes (semanal, trenes, teléfonos) se conserva
  for (const k of await caches.keys()) if (k !== C) { const v = await caches.open(k); for (const f of ['./semanal.json', './horario.json', './telefonos.json']) { const m = await v.match(f, { ignoreSearch: true }); if (m && !(await lee(f))) await guarda(f, m); } await caches.delete(k); }
  await self.clients.claim();
})()));
// la app avisa cuando ha arrancado bien: esa versión queda guardada como la buena
self.addEventListener('message', e => { const m = e.data || {}; if (m.t !== 'arranca' || !m.v) return;
  e.waitUntil((async () => { const r = await lee(APP); if (!r) return; const t = await r.text(); if (entera(t) && t.includes(`const VERSION = '${m.v}'`)) await guarda(BUENA, pagina(t)); })()); });

async function app(r, u) {
  if (u.searchParams.get('segura') === '1') { const b = await lee(BUENA); if (b) return b; }
  const guardada = (await lee(APP)) || (await lee(BUENA));
  const red = fetch(r).then(async res => { const t = await res.clone().text(); if (!res.ok || !entera(t)) return guardada ? Promise.reject(new Error('no vale')) : res; await guarda(APP, pagina(t)); return pagina(t); });
  if (!guardada) return red;
  red.catch(() => {});
  try { return await plazo(red, 5000); } catch { return guardada; }   // con poca cobertura no se espera más
}
async function datos(r, k) {
  const red = fetch(r).then(async res => { const t = await res.text(); if (!res.ok || !sobre(t)) throw new Error('no vale'); const j = () => new Response(t, { headers: { 'Content-Type': 'application/json' } }); await guarda(k, j()); return j(); });
  red.catch(() => {});
  try { return await plazo(red, 10000); } catch { return (await lee(k)) || new Response('', { status: 504 }); }
}
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), propia = u.origin === location.origin;
  if (propia) {
    if (r.mode === 'navigate') return e.respondWith(app(r, u));
    if (DATOS.test(u.pathname)) return e.respondWith(datos(r, './' + u.pathname.split('/').pop()));
    return e.respondWith(fetch(r).then(res => { if (!res.ok) throw new Error(res.status); guarda(r, res.clone()); return res; }).catch(async () => (await (await caches.open(C)).match(r, { ignoreSearch: true })) || new Response('', { status: 504 })));
  }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok || (res.type === 'opaque' && u.hostname === 'fonts.googleapis.com')) guarda(r, res.clone()); return res; })));
});
