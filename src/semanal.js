/* ---------- semanal compartido: cifrado con contraseña de grupo ---------- */
const b64 = u => { const a = new Uint8Array(u); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function claveGrupo(pass, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrarGrupo(obj, pass) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await claveGrupo(pass, sal);
  let txt = new TextEncoder().encode(JSON.stringify(obj)), gz = false;
  // v2.107.0: solo si no cabe en un documento (256 KiB, y en base64 crece un tercio) va comprimido; lo leen las apps desde esta versión
  if (txt.length * 4 / 3 > LIM_DOC && typeof CompressionStream !== 'undefined') { txt = await flujo(txt, new CompressionStream('gzip')); gz = true; }
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, txt);
  return { v: gz ? 2 : 1, ...(gz ? { gz: 1 } : {}), sal: b64(sal), iv: b64(iv), data: b64(data) };
}
async function descifrarGrupo(env, pass) {
  const k = await claveGrupo(pass, unb64(env.sal));
  const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, k, unb64(env.data));
  return JSON.parse(env.gz ? await deGz(new Uint8Array(txt)) : new TextDecoder().decode(txt));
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
  let env;
  try { const r = await fetch('semanal.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); env = await r.json(); }
  catch (e) { return say('Todavía no hay ningún semanal publicado, o no hay conexión.'); }
  let pack;
  try { pack = await descifrarGrupo(env, S.perfil.grupo); }
  catch { avisa('grupo', 'No puedo abrir los semanales: la contraseña de grupo ha cambiado o está mal. Pide la nueva en el grupo y ponla en Datos, Tu perfil.'); return say('La contraseña de grupo no es correcta. Si ha cambiado, pide la nueva en el grupo.'); }
  avisa('grupo', ''); if (!esObj(pack)) return;
  const ng = recibirGraficos(pack.graficos);
  if (ng) { revisarDifiere(); Store.guardar(['graficos', 'estado']); log(`Gráfico de tareas nuevo recibido (${ng}).`); if (vista !== 'dat') render(); else renderDat(); }
  if (!S.perfil.nombre) return say('Pon tu nombre en el perfil, tal como sale en los asignas, para encontrar tu fila.');
  const semanas = (Array.isArray(pack.semanas) ? pack.semanas : []).filter(w => w && w.id && Array.isArray(w.filas || []));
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
async function publicarSemanal(nombre, fechas, filas, forzar) {
  // v2.79: ya no depende de canEdit (en el iPhone a veces dice que no y el semanal no se enviaba sin avisar);
  // si no hay permiso, la escritura falla y se avisa en el registro
  if (SOLO || !Store.db) return;
  if (!S.perfil.grupo) { log('Para que les llegue a tus compañeros, pon la contraseña de grupo en tu perfil y vuelve a cargar el semanal.'); return; }
  const id = fechas.length ? fechas[0] + '_' + fechas[fechas.length - 1] : nombre;
  const fmt = f => f.split('-').reverse().slice(0, 2).join('/');
  const ref = Store.db.doc('compartido/semanal');
  let semanas = [];
  try { const d = await ref.get(); if (d.exists && d.data().cifrado) semanas = (await descifrarGrupo(JSON.parse(d.data().cifrado), S.perfil.grupo)).semanas || []; }
  catch (e) { if (!forzar) throw new Error('no he podido leer lo que ya tenían los compañeros y no quiero pisarlo; prueba otra vez o usa "Reenviar semanal a compañeros"'); }
  semanas = semanas.filter(w => w.id !== id);
  semanas.push({ id, titulo: fechas.length ? `del ${fmt(fechas[0])} al ${fmt(fechas[fechas.length - 1])}` : nombre, emitido: new Date().toISOString(), fechas, filas });
  // v2.87: solo semanas que acaban hace menos de 15 días (el documento tiene un límite de 256 KB)
  const corte = new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10);
  semanas = semanas.filter(w => !(w.fechas || []).length || w.fechas[w.fechas.length - 1] >= corte || w.id === id);
  semanas = semanas.sort((a, b) => a.id < b.id ? -1 : 1).slice(-8);
  const env = await cifrarGrupo({ semanas, graficos: graficosParaTodos() }, S.perfil.grupo);
  await ref.set({ cifrado: JSON.stringify(env), actualizado: new Date().toISOString() });
  log(`Semanal ${id} guardado para los compañeros (${filas.length} filas). Les llegará en la próxima copia a la web.`);
}
/* los gráficos "para todos" viajan con el semanal, así llegan también a la app de compañeros */
const graficosParaTodos = () => (S.graficos || []).filter(g => g.compartido && g.vigor && g.tareas).map(({ compartido, ...g }) => g);
async function publicarGraficos() {
  if (SOLO || !Store.db || !Store.puedeCompartir) return;
  if (!S.perfil.grupo) { log('Para que el gráfico les llegue a los compañeros, pon la contraseña de grupo en tu perfil y vuelve a cargarlo.'); return; }
  const ref = Store.db.doc('compartido/semanal');
  let semanas = [];
  try { const d = await ref.get(); if (d.exists && d.data().cifrado) semanas = (await descifrarGrupo(JSON.parse(d.data().cifrado), S.perfil.grupo)).semanas || []; } catch { return log('No he podido leer el semanal compartido (¿contraseña de grupo distinta?); el gráfico no se ha enviado a los compañeros.'); }
  const env = await cifrarGrupo({ semanas, graficos: graficosParaTodos() }, S.perfil.grupo);
  await ref.set({ cifrado: JSON.stringify(env), actualizado: new Date().toISOString() });
  log('Gráfico enviado a la app de compañeros: les llegará en la próxima copia a la web (14:47 o 21:47).');
}
function recibirGraficos(lista) {
  let n = 0;
  for (const g0 of Array.isArray(lista) ? lista : []) {
    const g = limpiarGrafico(g0); if (!g) continue;
    const i = S.graficos.findIndex(x => x.vigor === g.vigor && resDe(x) === resDe(g));
    const nuevo = { ...g, compartido: true };
    if (i >= 0) { if (JSON.stringify(S.graficos[i].tareas) === JSON.stringify(g.tareas)) continue; S.graficos[i] = nuevo; }
    else S.graficos.push(nuevo);
    n++;
  }
  return n;
}

/* reenviar a los compañeros la Residencia que tengo (con los horarios del asigna) desde hace 3 días */
async function reenviarSemanal() {
  const R = S.residencia || {}, C = S.contactos || {}, desde = addDays(iso(new Date()), -3);
  const fechas = Object.keys(R).filter(f => f >= desde).sort();
  if (!fechas.length) return log('No hay semanales recientes que reenviar.');
  const filas = [];
  for (const f of fechas) for (const [c, n, ov] of R[f]) filas.push({ fecha: f, clave: c, nombre: n, telefono: (C[normNom(n)] || {}).telefono || '', ...(ov ? { ov } : {}) });
  await publicarSemanal('reenvío', fechas, filas, true);
}
/* teléfonos de compañeros: salen junto al nombre en los asignas */
function guardarContactos(filas) {
  const C = S.contactos || {};
  for (const fl of filas) { if (!fl) continue; const k = normNom(fl.nombre), t = String(fl.telefono || '').replace(/\D/g, ''); if (k && t && !/^0+$/.test(t)) C[k] = { nombre: fl.nombre, telefono: t, visto: fl.fecha || '' }; }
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
  for (const fl of filas) if (fl && FE.test(fl.fecha) && fl.clave && fl.nombre) (nuevo[fl.fecha] = nuevo[fl.fecha] || []).push(tareaOk(fl.ov) ? [String(fl.clave), String(fl.nombre), fl.ov] : [String(fl.clave), String(fl.nombre)]);
  Object.assign(R, nuevo);
  const lim = addDays(iso(new Date()), -40);
  for (const f of Object.keys(R)) if (f < lim) delete R[f];
  S.residencia = R;
}
/* el asigna manda: si trae el horario de una clave ese día, se usa en vez del gráfico */
function ovAsigna(clave, fecha) {
  const r = ((S.residencia || {})[fecha] || []).find(x => x[0] === clave && tareaOk(x[2]));
  return r ? r[2] : null;
}
function tareaRes(clave, fecha) {
  const ov = ovAsigna(clave, fecha);
  if (ov) return { clave, pres: ov.pres, fin: ov.fin, segs: (ov.segs || []).map(x => ({ nota: '', encender: false, ...x })), asigna: true };
  const t = graficoPara(fecha).tareas[clave]; return t && !t.salida ? t : null;
}
function horarioClave(clave, fecha) {
  const t = tareaRes(clave, fecha);
  if (t) return { ini: t.pres, fin: t.fin };
  const m = /^[78](\d\d)(\d)$/.exec(clave);
  if (m) { const h = +m[1]; return { ini: pad(h) + ':00', fin: pad((h + +m[2]) % 24) + ':00' }; }
  return null;
}
/* ---- cambios de turno: descanso con cada compañero ---- */
function _hm(t) { return E.toMin(t); }
// horario absoluto (min desde las 00:00 de 'fecha') de una clave o de mi día
function _franja(clave, fecha, real) {
  const h = horarioClave(clave, fecha); if (!h) return null;
  let i = _hm(h.ini), f = _hm(real || h.fin); if (f <= i) f += 1440;
  return { i, f };
}
function _miFranja(fecha) {
  const o = resolver(fecha); if (!o.tarea || !(o.tipo === 'TURNO' || o.tipo === 'SC' || o.tipo === 'MIL')) return null;
  // un 7mil cuenta con su horario aunque esté librado: si cambias, el otro hereda esas horas
  let i = _hm(o.tarea.pres), f = _hm(o.rec.finReal || o.tarea.fin); if (f <= i) f += 1440;
  return { i, f, c: o.codigo };
}
function _filaDe(nombre, fecha) {
  const n = normNom(nombre), L = filasDia(fecha).filas;
  const x = L.find(([, nm]) => normNom(nm) === n); return x ? x[0] : undefined;
}
// descansos de una persona que haría 'clave' el día f, con sus días de antes/después
function _descansos(fr, ant, sig) {
  const r = [];
  if (fr && ant) r.push({ lado: 'antes', min: fr.i + 1440 - ant.f });
  if (fr && sig) r.push({ lado: 'después', min: sig.i + 1440 - fr.f });
  return r;
}
function _nivel(lst) { const m = Math.min(...lst.map(x => x.min)); return !lst.length ? 'ok' : m < DESCANSO_ABS ? 'no' : m < DESCANSO_MIN ? 'mer' : 'ok'; }
function evaluarCambio(clave, nombre, fecha) {
  const mio = _miFranja(fecha);
  const yo = _descansos(_franja(clave, fecha), _miFranja(addDays(fecha, -1)), _miFranja(addDays(fecha, 1)));
  const ca = _filaDe(nombre, addDays(fecha, -1)), cs = _filaDe(nombre, addDays(fecha, 1));
  const fa = ca ? _franja(ca, addDays(fecha, -1)) : null, fs = cs ? _franja(cs, addDays(fecha, 1)) : null;
  const el = mio ? _descansos(mio, fa, fs) : [];
  const todos = [...yo, ...el];
  return { yo, el, nivel: _nivel(todos), sinDatos: ca === undefined && cs === undefined, ca, cs };
}
function dlgResidencia() {
  if (miRes() !== 'GIJON' && !(S.cuadros || []).length) { $('#sh-in').innerHTML = `<h3>Residencia</h3><p class="note">De momento la app solo tiene los semanales de Gijón. Los de ${esc(resNom())} llegarán más adelante.</p><div class="acts"><button class="btn p" id="sh-no">Cerrar</button></div>`; $('#sheet').classList.add('on'); $('#sh-no').onclick = () => $('#sheet').classList.remove('on'); return; }
  const FD = filasDia(sel), L = FD.filas, yo = normNom(S.perfil.nombre);
  const filas = L.map(([c, n, , de]) => ({ c, n, cu: de === 'cuadro' || de === 'dup', dup: de === 'dup', h: horarioClave(c, sel), yo: yo && normNom(n) === yo }))
    .sort((a, b) => (a.h ? a.h.ini : '99') < (b.h ? b.h.ini : '99') ? -1 : (a.h ? a.h.ini : '99') > (b.h ? b.h.ini : '99') ? 1 : a.c.localeCompare(b.c));
  for (const x of filas) if (!x.yo && x.h) x.ev = evaluarCambio(x.c, x.n, sel);
  const body = filas.length
    ? `<ul class="resl">${filas.map((x, k) => `<li class="${x.yo ? 'yo' : x.ev ? 'c-' + x.ev.nivel : ''}"${x.yo || !x.h ? '' : ` data-k="${k}"`}><b>${esc(x.c)}</b><span class="hr">${x.h ? esc(x.h.ini) + '–' + esc(x.h.fin) : ''}</span><span class="nm">${esc(x.n)}${x.cu ? ` <i class="cu">${x.dup ? 'hay dos cuadros con este nombre' : 'cuadro'}</i>` : ''}</span></li>`).join('')}</ul>
      <p class="note resleg"><i class="c-ok"></i>Cambio posible <i class="c-mer"></i>Merma (12–14 h) <i class="c-no"></i>No da 12 h</p>
      <p class="note">Toca un compañero para ver su turno. Cuenta tu descanso y el suyo, antes y después.${filas.some(x => x.cu) ? ' «cuadro»: sale de su cuadro compartido, no del asigna.' : ''}</p>`
    : `<p class="note">No hay asigna de este día. Aparece cuando se carga el semanal o el de puente que lo incluye${(S.cuadros || []).length ? ', o cuando algún compañero comparte su cuadro' : ''}.</p>`;
  const lib = FD.libres.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const libH = lib.length ? `<p class="note resli"><b>Libran o descansan:</b> ${lib.map(x => esc(x.nombre) + (x.que === 'L' ? '' : ' (' + esc(x.que) + ')')).join(' · ')}</p>` : '';
  $('#sh-in').innerHTML = `<h3>Residencia · ${esc(fechaLarga(sel).toLowerCase())}</h3>${body}${libH}<div class="acts"><button class="btn p" id="sh-no">Cerrar</button></div>`;
  $('#sheet').classList.add('on');
  $('#sh-no').onclick = () => $('#sheet').classList.remove('on');
  $('#sh-in').querySelectorAll('.resl li[data-k]').forEach(li => li.onclick = () => dlgCompa(filas[+li.dataset.k]));
}
function dlgCompa(x) {
  const t = tareaRes(x.c, sel), ev = x.ev;
  const tr = t ? t.segs.filter(s => s.tipo === 'T' || s.tipo === 'V').map(s => `<li><b>${s.tren === 'TX' ? 'Taxi' : (s.tipo === 'V' ? 'V ' : '') + esc(s.tren)}</b><span>${esc(E.ST_NAME[s.orig] || s.orig)} → ${esc(E.ST_NAME[s.dest] || s.dest)}</span><span class="hr">${esc(s.dep)}–${esc(s.arr)}</span></li>`).join('') : '';
  const sc = t && t.segs.some(s => s.tipo === 'SC');
  const txt = (l, quien) => l.length ? l.map(d => `<span class="${d.min < DESCANSO_ABS ? 'bad' : d.min < DESCANSO_MIN ? 'warn' : 'okc'}">${E.dur(d.min)} ${d.lado}</span>`).join(' · ') : '<span class="note">sin turno al lado</span>';
  const mio = resolver(sel);
  const nivelTxt = { ok: 'Puedes cambiarlo', mer: 'Se puede, con merma', no: 'No da las 12 h' }[ev ? ev.nivel : 'ok'];
  $('#sh-in').innerHTML = `<h3>${esc(x.c)} · ${esc(x.n)}</h3>
    <p class="pr"><b class="cmp">${x.h ? esc(x.h.ini) + '–' + esc(x.h.fin) : ''}</b>${t ? `<span class="note">jornada ${E.dur(((_hm(t.fin) - _hm(t.pres)) + 1440) % 1440)}${t.asigna ? ' · horario del asigna' : ''}${x.cu ? ' · según su cuadro' : ''}</span>` : ''}</p>
    ${tr ? `<ul class="cmpt">${tr}</ul>` : sc ? '<p class="note">Reserva (SC)</p>' : ''}
    ${ev ? `<div class="pfs"><div class="pf"><span>Tu descanso con su turno</span><b>${txt(ev.yo)}</b></div>
      <div class="pf"><span>Su descanso con tu ${esc(mio.codigo || 'día')}</span><b>${ev.sinDatos ? '<span class="note">sin datos de sus días</span>' : txt(ev.el)}</b></div></div>
      <p class="c-txt c-${ev.nivel}">${nivelTxt}</p>` : ''}
    <div class="acts"><button class="btn" id="cp-v">Ver turno completo</button><button class="btn" id="cp-b">Volver</button><button class="btn p" id="sh-no">Cerrar</button></div>`;
  $('#sh-no').onclick = () => $('#sheet').classList.remove('on');
  $('#cp-b').onclick = () => dlgResidencia();
  $('#cp-v').onclick = () => dlgConsulta(x.c, sel);
}
