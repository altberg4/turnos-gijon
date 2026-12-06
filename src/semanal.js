/* ---------- semanal compartido: cifrado con contraseña de grupo ---------- */
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function claveGrupo(pass, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrarGrupo(obj, pass) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await claveGrupo(pass, sal);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, sal: b64(sal), iv: b64(iv), data: b64(data) };
}
async function descifrarGrupo(env, pass) {
  const k = await claveGrupo(pass, unb64(env.sal));
  const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, k, unb64(env.data));
  return JSON.parse(new TextDecoder().decode(txt));
}
const normNom = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const normMat = t => String(t || '').replace(/\D/g, '').replace(/^0+/, '');
function esMiFila(fl) {
  const n = normNom(S.perfil.nombre);
  return !!n && normNom(fl.nombre) === n;
}
async function recibirSemanal(silencioso) {
  const say = t => { if (!silencioso || vista === 'dat') log(t); };
  if (!S.perfil.grupo) return say('Pon la contraseña de grupo en tu perfil.');
  if (!S.perfil.nombre) return say('Pon tu nombre en el perfil, tal como sale en los asignas, para encontrar tu fila.');
  let env;
  try { const r = await fetch('semanal.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); env = await r.json(); }
  catch (e) { return say('Todavía no hay ningún semanal publicado, o no hay conexión.'); }
  let pack;
  try { pack = await descifrarGrupo(env, S.perfil.grupo); }
  catch { return say('La contraseña de grupo no es correcta.'); }
  const semanas = (pack.semanas || []).filter(w => w && w.id);
  for (const w of [...semanas].sort((a, b) => (a.emitido || '') < (b.emitido || '') ? -1 : 1)) guardarResidencia(w.filas || []);
  Store.guardar();
  const vistos = new Set(S.semanalesVistos || []);
  const nuevas = silencioso ? semanas.filter(w => !vistos.has(w.id + '@' + (w.emitido || ''))) : semanas;
  if (!nuevas.length) return say('No hay semanales nuevos.');
  let total = 0;
  for (const w of nuevas.sort((a, b) => (a.emitido || '') < (b.emitido || '') ? -1 : 1)) {
    const enc = {}, fechas = new Set(w.fechas || []);
    for (const fl of (w.filas || [])) if (fl && fl.fecha && fl.clave && esMiFila(fl)) enc[fl.fecha] = fl;
    log(`Semanal ${w.titulo || w.id}: ${Object.keys(enc).length} días tuyos.`);
    total += aplicarAsigna(enc, fechas, 'el semanal');
    guardarContactos(w.filas || []);
    vistos.add(w.id + '@' + (w.emitido || ''));
  }
  S.semanalesVistos = [...vistos].slice(-60);
  Store.guardar();
  if (silencioso && total && vista !== 'dat') render();
}
/* publicar (versión de Claude): guarda la tabla cifrada en compartido/semanal; una tarea la copia a GitHub */
async function publicarSemanal(nombre, fechas, filas) {
  if (SOLO || !Store.db || !Store.puedeCompartir) return;
  if (!S.perfil.grupo) { log('Para que les llegue a tus compañeros, pon la contraseña de grupo en tu perfil y vuelve a cargar el semanal.'); return; }
  const id = fechas.length ? fechas[0] + '_' + fechas[fechas.length - 1] : nombre;
  const fmt = f => f.split('-').reverse().slice(0, 2).join('/');
  const ref = Store.db.doc('compartido/semanal');
  let semanas = [];
  try { const d = await ref.get(); if (d.exists && d.data().cifrado) semanas = (await descifrarGrupo(JSON.parse(d.data().cifrado), S.perfil.grupo)).semanas || []; } catch {}
  semanas = semanas.filter(w => w.id !== id);
  semanas.push({ id, titulo: fechas.length ? `del ${fmt(fechas[0])} al ${fmt(fechas[fechas.length - 1])}` : nombre, emitido: new Date().toISOString(), fechas, filas });
  semanas = semanas.sort((a, b) => a.id < b.id ? -1 : 1).slice(-8);
  const env = await cifrarGrupo({ semanas }, S.perfil.grupo);
  await ref.set({ cifrado: JSON.stringify(env), actualizado: new Date().toISOString() });
  log(`Semanal ${id} guardado para los compañeros (${filas.length} filas). Les llegará en la próxima copia a la web.`);
}

/* teléfonos de compañeros: salen junto al nombre en los asignas */
function guardarContactos(filas) {
  const C = S.contactos || {};
  for (const fl of filas) { const k = normNom(fl.nombre), t = String(fl.telefono || '').replace(/\D/g, ''); if (k && t && !/^0+$/.test(t)) C[k] = { nombre: fl.nombre, telefono: t, visto: fl.fecha || '' }; }
  S.contactos = C;
}
let contQ = '';
function renderContactos() {
  const L = Object.values(S.contactos || {}).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (!L.length) return `<div class="card"><h3>Teléfonos de compañeros</h3><p class="note">Aparecerán aquí cuando se cargue un semanal: salen junto a cada nombre en el asigna.</p></div>`;
  const q = normNom(contQ), V = q ? L.filter(c => q.split(' ').every(w => normNom(c.nombre).includes(w))) : L;
  return `<div class="card" id="cont"><h3>Teléfonos de compañeros</h3>
    <label class="f" for="contq">Buscar</label><input id="contq" type="search" value="${esc(contQ)}" placeholder="Nombre o apellido" autocomplete="off">
    <ul class="contl">${V.map(c => `<li><span>${esc(c.nombre)}</span><b>${esc(c.telefono)}</b></li>`).join('') || '<li class="note">Nadie con ese nombre.</li>'}</ul>
    <p class="note">${L.length} compañeros, sacados de los asignas.</p></div>`;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'contq') return;
  contQ = e.target.value; const box = $('#cont'); if (!box) return;
  const pos = e.target.selectionStart; box.outerHTML = renderContactos();
  const i = $('#contq'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} }
});

/* residencia: turno de cada compañero por día, sacado de los asignas */
function guardarResidencia(filas) {
  const R = S.residencia || {}, nuevo = {};
  for (const fl of filas) if (fl && fl.fecha && fl.clave && fl.nombre) (nuevo[fl.fecha] = nuevo[fl.fecha] || []).push([String(fl.clave), String(fl.nombre)]);
  Object.assign(R, nuevo);
  const lim = addDays(iso(new Date()), -40);
  for (const f of Object.keys(R)) if (f < lim) delete R[f];
  S.residencia = R;
}
function horarioClave(clave, fecha) {
  const t = graficoPara(fecha).tareas[clave];
  if (t) return { ini: t.pres, fin: t.fin };
  const m = /^[78](\d\d)(\d)$/.exec(clave);
  if (m) { const h = +m[1]; return { ini: pad(h) + ':00', fin: pad((h + +m[2]) % 24) + ':00' }; }
  return null;
}
function dlgResidencia() {
  const L = (S.residencia || {})[sel] || [], yo = normNom(S.perfil.nombre);
  const filas = L.map(([c, n]) => ({ c, n, h: horarioClave(c, sel) }))
    .sort((a, b) => (a.h ? a.h.ini : '99') < (b.h ? b.h.ini : '99') ? -1 : (a.h ? a.h.ini : '99') > (b.h ? b.h.ini : '99') ? 1 : a.c.localeCompare(b.c));
  const body = filas.length
    ? `<ul class="resl">${filas.map(x => `<li${yo && normNom(x.n) === yo ? ' class="yo"' : ''}><b>${esc(x.c)}</b><span class="hr">${x.h ? esc(x.h.ini) + '–' + esc(x.h.fin) : ''}</span><span class="nm">${esc(x.n)}</span></li>`).join('')}</ul><p class="note">${filas.length} turnos, ordenados por hora de presentación. Sacado del asigna.</p>`
    : `<p class="note">No hay asigna de este día. Aparece cuando se carga el semanal o el de puente que lo incluye.</p>`;
  $('#sh-in').innerHTML = `<h3>Residencia · ${esc(fechaLarga(sel).toLowerCase())}</h3>${body}<div class="acts"><button class="btn p" id="sh-no">Cerrar</button></div>`;
  $('#sheet').classList.add('on');
  $('#sh-no').onclick = () => $('#sheet').classList.remove('on');
}
