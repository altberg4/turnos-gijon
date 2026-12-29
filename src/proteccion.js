/* ---------- protección contra fallos (v2.107.0) ---------- */
const HM = /^([01]?\d|2[0-3]):[0-5]\d$/, FE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const esObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
// una tarea con horas que faltan o mal leídas dejaba la app en blanco: si no está entera, no se usa
const tareaOk = t => esObj(t) && HM.test(t.pres) && HM.test(t.fin) && Array.isArray(t.segs) && t.segs.length > 0 && t.segs.every(s => esObj(s) && HM.test(s.dep) && HM.test(s.arr) && typeof s.orig === 'string' && typeof s.dest === 'string' && /^(T|V|AC|SC)$/.test(s.tipo));
function limpiarGrafico(g) {
  if (!esObj(g) || !FE.test(g.vigor || '') || !esObj(g.tareas)) return null;
  const tareas = {}; for (const k in g.tareas) { const t = g.tareas[k]; if (/^[A-Z0-9]{1,6}$/i.test(k) && esObj(t) && (tareaOk(t) || t.salida)) tareas[k] = { ...t, clave: k, dias: String(t.dias || ''), segs: t.segs || [] }; }
  return Object.keys(tareas).length ? { ...g, tareas } : null;
}
function limpiarDias(d) {
  const out = {}; if (!esObj(d)) return out;
  for (const f in d) { const r = d[f]; if (!FE.test(f) || !esObj(r)) continue;
    const x = out[f] = { ...r }; if (x.codigo != null && typeof x.codigo !== 'string') x.codigo = String(x.codigo);
    if (x.override && !tareaOk(x.override)) { x.override = null; x.difiere = false; }
    for (const k of ['finReal', 'llegadaReal', 'inicioCond']) if (x[k] && !HM.test(x[k])) x[k] = null;
    if (x.ret && !esObj(x.ret)) delete x.ret; }
  return out;
}
function limpiarEstado(e) {
  if (!esObj(e)) return null;
  const o = { ...e, perfil: { nombre: '', matricula: '', ...(esObj(e.perfil) ? e.perfil : {}) }, dias: limpiarDias(e.dias), cambios: Array.isArray(e.cambios) ? e.cambios.filter(esObj) : [], graficos: (Array.isArray(e.graficos) ? e.graficos : []).map(limpiarGrafico).filter(Boolean) };
  if (typeof o.perfil.nombre !== 'string') o.perfil.nombre = '';
  if (e.contactos !== undefined) { o.contactos = {}; if (esObj(e.contactos)) for (const k in e.contactos) { const c = e.contactos[k]; if (esObj(c) && c.nombre) o.contactos[k] = { ...c, nombre: String(c.nombre), telefono: String(c.telefono || '').replace(/[^\d+]/g, '') }; } }
  if (e.residencia !== undefined) { o.residencia = {}; if (esObj(e.residencia)) for (const f in e.residencia) if (FE.test(f) && Array.isArray(e.residencia[f])) o.residencia[f] = e.residencia[f].filter(x => Array.isArray(x) && x[0] && x[1]).map(x => x[2] && !tareaOk({ ...x[2] }) ? [String(x[0]), String(x[1])] : [String(x[0]), String(x[1]), ...x.slice(2)]); }
  for (const k of ['cuadros', 'cuadrosFuera']) if (e[k] !== undefined) o[k] = Array.isArray(e[k]) ? e[k].filter(c => esObj(c) && esObj(c.dias) && typeof c.nombre === 'string') : [];
  return o;
}
/* textos grandes: un documento de la cuenta admite 256 KiB; por encima de LIM se comprime */
const LIM_DOC = 240000;
const tamano = t => new TextEncoder().encode(t).length;
const flujo = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
const aGz = t => flujo(new TextEncoder().encode(t), new CompressionStream('gzip'));
const deGz = async u => new TextDecoder().decode(await flujo(u, new DecompressionStream('gzip')));
const encoge = async t => tamano(t) <= LIM_DOC || typeof CompressionStream === 'undefined' ? t : 'gz:' + b64(await aGz(t));
const estira = async t => typeof t === 'string' && t.startsWith('gz:') ? deGz(unb64(t.slice(3))) : t;

/* copias automáticas. Compañeros: IndexedDB del móvil (aparte de localStorage). Claude: documentos privados de la cuenta.
   Una por día (las 7 últimas), 'antes' (justo antes de borrar, cargar una copia o importar) y, en el móvil, 'ultima' */
const Copias = {
  _p: null,
  abre() {
    return this._p = this._p || new Promise((ok, ko) => { const r = indexedDB.open('turnos-copias', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ko(r.error || new Error('bloqueada')); }).catch(e => { this._p = null; throw e; });
  },
  async op(modo, fn) { const d = await this.abre(); return new Promise((ok, ko) => { const t = d.transaction('c', modo), r = fn(t.objectStore('c')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ko(t.error); }); },
  col() { return Store.db.collection(`${Store.base()}/copias/partes`); },
  async pon(id, datos) {
    if (SOLO) return this.op('readwrite', s => s.put(datos, id));
    if (!Store.db) return;
    const txt = await encoge(JSON.stringify(datos)), n = Math.ceil(txt.length / 200000);   // casi todo ASCII: 200.000 letras caben de sobra
    if (n > 5) return;
    for (let i = 0; i < n; i++) await this.col().doc(`${id}-${i}`).set({ t: txt.slice(i * 200000, (i + 1) * 200000), i, n, id, fecha: datos.fecha });
  },
  async lee(id) {
    if (SOLO) return this.op('readonly', s => s.get(id));
    if (!Store.db) return null;
    const P = []; let f = null; for (let i = 0, n = 1; i < n; i++) { const d = await this.col().doc(`${id}-${i}`).get(); if (!d.exists) return null; const x = d.data(); if (f && f !== x.fecha) return null; f = x.fecha; n = x.n; P.push(x.t); }
    return JSON.parse(await estira(P.join('')));
  },
  async lista() {
    if (SOLO) { const ks = await this.op('readonly', s => s.getAllKeys()), L = []; for (const id of ks || []) if (id !== 'ultima') { const x = await this.lee(id); if (x) L.push({ id, fecha: x.fecha, dias: Object.keys(x.dias || {}).length }); } return L; }
    if (!Store.db) return [];
    const q = await this.col().get(); return q.docs.map(d => d.data()).filter(x => x.i === 0).map(x => ({ id: x.id, fecha: x.fecha }));
  },
  datos() { return { ...datosCopia(), ts: S.ts || 0 }; },
  hay: () => Object.keys(S.dias || {}).length > 0,   // nunca se guarda una copia vacía encima de una buena
  async diaria() {
    const h = iso(new Date()), marca = h + (SOLO ? '' : Store.uid);
    if (!this.hay()) return; try { if (localStorage.getItem('turnos-copia-dia') === marca) return; } catch {}
    await this.pon('d' + parseISO(h).getDay(), this.datos());
    const m = h.slice(0, 7); let mm = ''; try { mm = localStorage.getItem('turnos-copia-mes'); } catch {}
    if (mm !== m) await this.pon('m' + (+h.slice(5, 7) % 3), this.datos());   // y una por mes, las 3 últimas
    try { localStorage.setItem('turnos-copia-dia', marca); localStorage.setItem('turnos-copia-mes', m); } catch {}
  },
  antes() { return this.hay() ? this.pon('antes', this.datos()).catch(() => {}) : Promise.resolve(); },
  espejo() { if (!SOLO || !this.hay()) return; clearTimeout(this._t); this._t = setTimeout(() => this.espejoYa(), 1500); },
  espejoYa() { clearTimeout(this._t); if (SOLO && this.hay()) this.pon('ultima', { ...S, fecha: new Date().toISOString() }).catch(() => {}); }
};
async function pintaCopias() {
  let L = []; try { L = await Copias.lista(); } catch {}
  const b = $('#autoc'); if (!b) return;
  L.sort((x, y) => x.fecha < y.fecha ? 1 : -1);
  b.innerHTML = `<p class="note"><b>Copias automáticas.</b> ${L.length ? 'Si borras algo sin querer, vuelve a una de estas.' : 'La primera se guarda al tener días cargados.'}${SOLO ? ' Están en este móvil: si pierdes el teléfono o quitas la app, se van con ella.' : ''}</p>` +
    L.map(x => `<div class="swrow"><span>${esc(new Date(x.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}${x.id === 'antes' ? ' <small class="note">(antes de un cambio grande)</small>' : ''}</span><button class="btn s" data-recu="${esc(x.id)}">Recuperar</button></div>`).join('');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-recu]'); if (!b) return;
  let d = null; try { d = await Copias.lee(b.dataset.recu); } catch {}
  if (!d) return bkMsg('No he podido leer esa copia.');
  pideCopia(d);
});
/* preguntar antes de seguir; sin respuesta, no */
function pregunta(titulo, texto, si) {
  return new Promise(ok => {
    $('#sh-in').innerHTML = `<h3>${esc(titulo)}</h3><p>${esc(texto)}</p><div class="acts"><button class="btn" id="pr-no">Cancelar</button><button class="btn p" id="pr-si">${esc(si)}</button></div>`;
    const H = $('#sheet'); H.classList.add('on');
    const ob = new MutationObserver(() => { if (!H.classList.contains('on')) fin(false); });
    const fin = r => { ob.disconnect(); H.classList.remove('on'); ok(r); };
    ob.observe(H, { attributes: true, attributeFilter: ['class'] });
    $('#pr-no').onclick = () => fin(false); $('#pr-si').onclick = () => fin(true);
  });
}
/* avisos que se ven arriba del mes */
const Avisos = {};
const avisa = (k, t) => { if ((Avisos[k] || '') === (t || '')) return; if (t) Avisos[k] = t; else delete Avisos[k]; if (vista === 'cal' && window.__ARR && window.__ARR.ok) renderCal(); };
