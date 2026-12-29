/* ---------- cuadros compartidos: clave de cada día de quien lo active ----------
   Firestore (Firebase, plan gratuito) por REST, sin SDK. Cada uno escribe solo su documento
   residencias/{RES}/cuadros/{uid}, cifrado con la contraseña de grupo: en el servidor no se puede leer nada.
   La app de Claude no llega a Firebase: escribe su cuadro cifrado en la db y una tarea lo copia,
   y lee de la db los de los compañeros (compartido/cuadros-RES), que la tarea trae de Firebase. */
const FB = { key: 'AIzaSyCXn5l5utspmcdDhArAOtIwjRHC0Y2SQNc', proyecto: 'app-de-turnos-de-maquinista' }; // proyecto de Firebase de la app (no son secretos)
const fbOn = () => !!(FB.key && FB.proyecto);
const CUADRO_DIAS_ATRAS = 7, CUADRO_CADUCA = 60; // días
// separados por residencia. Los de las demás solo sirven para la búsqueda de trenes, y solo si su dueño ya sabe que los ven (todas)
const fbDocs = (res = miRes()) => `https://firestore.googleapis.com/v1/projects/${FB.proyecto}/databases/(default)/documents/residencias/${encodeURIComponent(res)}/cuadros`;
// una sola petición a la vez: al abrir se pedían tres cuentas y el cuadro podía quedar a nombre de una que ya no se guardaba, sin poder borrarlo
let _fbt = null;
const fbToken = () => _fbt = _fbt || fbToken1().finally(() => { _fbt = null; });
async function fbToken1() {
  let a = {}; try { a = JSON.parse(localStorage.getItem('turnos-fb') || '{}'); } catch {}
  if (a.token && a.exp > Date.now() + 60000) return a;
  let r;
  if (a.refresh) {
    r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refresh) });
    if (r.ok) { const j = await r.json(); a = { uid: j.user_id, refresh: j.refresh_token, token: j.id_token, exp: Date.now() + (+j.expires_in) * 1000 }; }
  }
  // cuenta nueva solo si no había o Firebase dice que ya no vale; si es un fallo pasajero, se espera (si no, el cuadro viejo quedaría huérfano)
  if (r && !r.ok) { const m = await r.json().then(j => j.error && j.error.message || '').catch(() => ''); if (!/TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN/.test(m)) throw new Error('auth ' + r.status); }
  if (!r || !r.ok) {
    r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
    if (!r.ok) throw new Error('auth ' + r.status);
    const j = await r.json(); a = { uid: j.localId, refresh: j.refreshToken, token: j.idToken, exp: Date.now() + (+j.expiresIn) * 1000 };
  }
  localStorage.setItem('turnos-fb', JSON.stringify(a));
  return a;
}
/* lo que se comparte: nombre y clave de cada día; descansos D/DD; todo lo demás, "L" (libre, sin motivo) */
function claveCompartida(fecha) {
  const r = S.dias[fecha]; if (!r || !r.codigo) return null;
  const o = resolver(fecha);
  if (o.tipo === 'TURNO' || o.tipo === 'SC' || o.tipo === 'MIL') return o.codigo;
  if (o.tipo === 'DESC') return 'D';
  if (o.tipo === 'DD') return 'DD';
  if (o.tipo === 'VACIO') return null;
  return 'L';
}
function miCuadro() {
  const desde = addDays(iso(new Date()), -CUADRO_DIAS_ATRAS), dias = {};
  for (const f of Object.keys(S.dias || {}).filter(f => f >= desde).sort()) { const c = claveCompartida(f); if (c) dias[f] = c; }
  return { v: 1, nombre: S.perfil.nombre, res: miRes(), desde, dias, ...(S.perfil.compartirTodas ? { todas: true } : {}) };
}
let _subiendo = null;
async function subirCuadro(forzar) {
  if (!S.perfil.compartir || !S.perfil.grupo || !S.perfil.nombre) return;
  const c = miCuadro(), h = JSON.stringify([c, S.perfil.grupo.length]), resPrev = localStorage.getItem('turnos-fb-r');
  if (!forzar && localStorage.getItem('turnos-fb-h') === h && Date.now() - (+localStorage.getItem('turnos-fb-t') || 0) < 864e5) return;
  const env = JSON.stringify(await cifrarGrupo(c, S.perfil.grupo)), act = new Date().toISOString();
  if (!SOLO) {
    if (!Store.db) return;
    await Store.db.doc(`${Store.base()}/micuadro`).set({ cifrado: env, actualizado: act, res: c.res }); // res en claro: la tarea lo pone en su carpeta
  } else {
    if (!fbOn()) return;
    const a = await fbToken();
    if (resPrev && resPrev !== c.res) { const d = await fetch(`${fbDocs(resPrev)}/${a.uid}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + a.token } }); if (!d.ok && d.status !== 404) throw new Error('mover ' + d.status); }
    const r = await fetch(`${fbDocs(c.res)}/${a.uid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.token }, body: JSON.stringify({ fields: { cifrado: { stringValue: env }, actualizado: { stringValue: act } } }) });
    if (!r.ok) throw new Error('subir ' + r.status);
  }
  localStorage.setItem('turnos-fb-h', h); localStorage.setItem('turnos-fb-t', String(Date.now())); localStorage.setItem('turnos-fb-r', c.res);
}
async function borrarCuadro() {
  localStorage.removeItem('turnos-fb-h');
  if (!SOLO) { if (Store.db) await Store.db.doc(`${Store.base()}/micuadro`).delete(); return; }
  if (!fbOn()) return;
  let a = {}; try { a = JSON.parse(localStorage.getItem('turnos-fb') || '{}'); } catch {}
  if (!a.refresh) return;
  a = await fbToken();
  const r = await fetch(`${fbDocs(localStorage.getItem('turnos-fb-r') || miRes())}/${a.uid}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + a.token } });
  if (!r.ok && r.status !== 404) throw new Error('borrar ' + r.status);
}
/* recibir, sin el mío: S.cuadros = [{nombre, act, dias}] de mi residencia; S.cuadrosFuera = [{…, res}] de las demás, solo los que llevan 'todas' */
async function recibirCuadros() {
  if (!S.perfil.grupo) return;
  let docs = [];
  if (!SOLO) {
    if (!Store.db) return;
    const d = await Store.db.doc('compartido/cuadros-' + miRes()).get();
    if (d.exists && d.data().lista) docs = JSON.parse(d.data().lista);
    for (let i = 2; d.exists && i <= Math.min(9, +d.data().partes || 1); i++) { const x = await Store.db.doc(`compartido/cuadros-${miRes()}-${i}`).get(); if (x.exists && x.data().lista) docs = docs.concat(JSON.parse(x.data().lista)); }
  } else {
    if (!fbOn()) return;
    const a = await fbToken();
    const leer = async res => { let tok = ''; do {
      const r = await fetch(`${fbDocs(res)}?pageSize=300${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`, { headers: { Authorization: 'Bearer ' + a.token } });
      if (!r.ok) throw new Error('leer ' + r.status);
      const j = await r.json();
      for (const x of j.documents || []) docs.push({ id: String(x.name || '').split('/').pop(), cifrado: x.fields && x.fields.cifrado && x.fields.cifrado.stringValue, actualizado: x.fields && x.fields.actualizado && x.fields.actualizado.stringValue });
      tok = docs.length < 1200 ? j.nextPageToken : '';
    } while (tok); };
    await leer(miRes());
    await Promise.all(RESIDENCIAS.map(x => x[0]).filter(r => r !== miRes()).map(r => leer(r).catch(() => {})));   // si falla otra residencia, la mía sigue
  }
  const lim = new Date(Date.now() - CUADRO_CADUCA * 864e5).toISOString(), man = new Date(Date.now() + 864e5).toISOString(), yo = normNom(S.perfil.nombre), porNom = {}, fuera = {};
  // cualquiera puede escribir en Firebase aunque no tenga la contraseña: primero los que ya se han abierto otras veces, lo que no se abre
  // no se vuelve a probar, y como mucho 15 s (descifrar cuesta, y con mil documentos basura el móvil se quedaba pillado)
  const ls = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
  const mem = (x => x && x.g === S.perfil.grupo && esObj(x.b) && esObj(x.m) ? x : { g: S.perfil.grupo, b: {}, m: {} })(ls('turnos-vistos')), nm = d => d.id + '@' + d.actualizado, b2 = {}, m2 = {}, t0 = Date.now();
  docs = docs.filter(d => d && typeof d.cifrado === 'string' && d.cifrado.length < 100000 && typeof d.actualizado === 'string' && d.actualizado >= lim && d.actualizado <= man && !(d.id && mem.m[nm(d)] && (m2[nm(d)] = 1)))
    .sort((x, y) => !!mem.b[y.id] - !!mem.b[x.id] || (x.actualizado < y.actualizado ? 1 : -1));
  let corto = false;
  for (const d of docs) {
    if (Date.now() - t0 > 15000) { corto = true; break; }
    let c; try { c = await descifrarGrupo(JSON.parse(d.cifrado), S.perfil.grupo); if (d.id) b2[d.id] = 1; } catch { if (d.id) m2[nm(d)] = 1; continue; }
    if (!esObj(c) || !esObj(c.dias) || typeof c.nombre !== 'string' || c.nombre.length > 80) continue;
    const k = normNom(c.nombre);
    const res = c.res || 'GIJON'; if (!k || k === yo || !c.dias) continue;
    if (res !== miRes()) { const q = res + '|' + k; if (c.todas === true && (!fuera[q] || fuera[q].act < d.actualizado)) fuera[q] = { nombre: c.nombre, act: d.actualizado, dias: c.dias, res }; continue; }
    // dos cuadros vivos con el mismo nombre y claves distintas: puede ser alguien haciéndose pasar por otro
    const o = porNom[k], choca = o && Math.abs(Date.parse(o.act) - Date.parse(d.actualizado)) < 3 * 864e5 && Object.keys(c.dias).some(f => o.dias[f] && o.dias[f] !== c.dias[f]);
    if (!o || o.act < d.actualizado) porNom[k] = { nombre: c.nombre, act: d.actualizado, dias: c.dias }; if (choca || (o && o.dup)) porNom[k].dup = true;
  }
  if (SOLO) ls('turnos-vistos', { g: S.perfil.grupo, b: b2, m: Object.fromEntries(Object.entries(m2).slice(-1500)) });
  if (corto) for (const c of S.cuadros || []) { const k = normNom(c.nombre); if (!porNom[k]) porNom[k] = c; }
  S.cuadros = Object.values(porNom); S.cuadrosFuera = Object.values(fuera);
  return S.cuadros.length;
}
/* filas de un día para Residencia: el asigna manda; los cuadros completan a quien no salga en él */
function filasDia(fecha) {
  const sem = ((S.residencia || {})[fecha] || []).map(x => [...x]), ya = new Set(sem.map(([, n]) => normNom(n))), libres = [];
  for (const c of S.cuadros || []) {
    const v = c.dias[fecha], k = normNom(c.nombre); if (!v || ya.has(k)) continue;
    if (/^\d{4}$/.test(v)) sem.push([v, c.nombre, null, c.dup ? 'dup' : 'cuadro']); else libres.push({ nombre: c.nombre, que: v });
  }
  return { filas: sem, libres };
}
/* Datos → tarjeta del interruptor */
const compartirDisponible = () => SOLO ? fbOn() : !!Store.db;
function renderCompartir() {
  if (!compartirDisponible()) return '';
  const on = !!S.perfil.compartir, n = (S.cuadros || []).length;
  return `<div class="card"><h3>Compartir con la residencia</h3>
    <div class="swrow"><span>Compartir mi cuadro</span><button class="sw ${on ? 'on' : ''}" data-a="compartir" role="switch" aria-checked="${on}" aria-label="Compartir mi cuadro"><i></i></button></div>
    <p class="note">Los compañeros de ${esc(resNom())} con la contraseña de grupo verán tu nombre y la clave de cada día (desde hace una semana hasta donde tengas cargado). Los de las demás residencias verán tu nombre al buscar un tren que lleves tú. Descansos como D/DD; vacaciones, licencias y bajas salen solo como «libre», sin el motivo. Horas, notas y cambios no se comparten. Va cifrado. Al apagarlo se borra al momento.</p>
    <p class="note">${n ? `Ves el cuadro de ${n} compañero${n > 1 ? 's' : ''} en Residencia.` : 'Todavía no ves el cuadro de ningún compañero.'}${!SOLO ? ' En esta app se actualiza los viernes.' : ''}</p>
    <p class="note bad" id="cperr" hidden></p></div>`;
}
async function togglCompartir() {
  const err = t => { const e = $('#cperr'); if (e) { e.textContent = t; e.hidden = false; } };
  if (!S.perfil.compartir) {
    if (!S.perfil.nombre || !S.perfil.grupo) return err('Pon antes tu nombre y la contraseña de grupo en Tu perfil.');
    S.perfil = { ...S.perfil, compartir: true, compartirTodas: true }; Store.guardar(); renderDat();
    try { await subirCuadro(true); } catch (e) { S.perfil = { ...S.perfil, compartir: false }; Store.guardar(); renderDat(); err('No se pudo compartir (sin conexión). Inténtalo otra vez.'); }
  } else {
    S.perfil = { ...S.perfil, compartir: false }; Store.guardar(); renderDat();
    try { await borrarCuadro(); } catch (e) { S.perfil = { ...S.perfil, compartir: true }; Store.guardar(); renderDat(); err('No se pudo borrar (sin conexión). Inténtalo otra vez.'); }
  }
}
/* quien ya compartía lo activó solo para su residencia: hasta que no pulsa Entendido, las demás no lo ven */
function avisoTodas() {
  if (!S.perfil.compartir || S.perfil.compartirTodas || !S.perfil.grupo || !S.perfil.nombre || !compartirDisponible() || $('#sheet').classList.contains('on')) return;
  $('#sh-in').innerHTML = `<h3>Tu cuadro, también para otras residencias</h3>
    <p>Compartes tu cuadro con los compañeros de ${esc(resNom())}. Ahora se puede buscar un tren y ver quién lo lleva, y eso funciona entre residencias.</p>
    <p>Si sigues compartiendo, los compañeros de Gijón, El Berrón, Laviana y Pravia con la contraseña de grupo podrán ver tu nombre en los trenes que lleves.</p>
    <p class="note">Vacaciones, licencias y bajas siguen saliendo solo como «libre». Puedes dejar de compartir cuando quieras en Datos.</p>
    <div class="acts"><button class="btn" id="tt-no">Dejar de compartir</button><button class="btn p" id="tt-si">Entendido</button></div>`;
  $('#sheet').classList.add('on'); $('#sh-in').scrollTop = 0;
  const fin = () => { $('#sheet').classList.remove('on'); if (vista === 'dat') renderDat(); };
  $('#tt-si').onclick = () => { S.perfil = { ...S.perfil, compartirTodas: true }; Store.guardar(); fin(); subirCuadro(true).catch(() => {}); };
  $('#tt-no').onclick = () => { fin(); togglCompartir().then(() => { if (S.perfil.compartir) { vista = 'dat'; render(); } }); };
}
/* contador anónimo de usuarios: cada móvil apunta su id al azar y el día que abrió la app (una vez al día, sin datos) */
function contarUso() {
  if (!SOLO) return;
  const hoy = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem('turnos-visto') === hoy) return;
  fbToken().then(a => fetch(`https://firestore.googleapis.com/v1/projects/${FB.proyecto}/databases/(default)/documents/usuarios/${a.uid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.token }, body: JSON.stringify({ fields: { visto: { stringValue: hoy } } }) }))
    .then(r => { if (r.ok) localStorage.setItem('turnos-visto', hoy); }).catch(() => {});
}
function iniciarCuadros() {
  contarUso();
  Ruta.sincronizar();
  if (!S.perfil.grupo) return;
  recibirCuadros().then(n => { if (n != null) { calcDescansos(); if (vista === 'dat') renderDat(); } }).catch(() => {});
  subirCuadro().catch(() => {});
  avisoTodas();
}
/* cambiar la contraseña de grupo: lo publicado se vuelve a cifrar con la nueva (solo la app de Alvaro) */
async function cambioGrupo(viejo) {
  if (!SOLO && (S.perfil.grupo.length < 14 || new Set(S.perfil.grupo).size < 7)) log('Esa contraseña de grupo es fácil de adivinar, y con ella se abren los semanales que hay en la web. Mejor cuatro palabras al azar o 14 letras y números.');
  if (S.perfil.compartir) subirCuadro(true).catch(() => {});
  if (SOLO || !viejo || !Store.db || !Store.puedeCompartir) { iniciarCuadros(); return; }
  Ruta.sincronizar();
  const ref = Store.db.doc('compartido/semanal');
  try {
    const d = await ref.get(); if (!d.exists || !d.data().cifrado) return;
    const pack = await descifrarGrupo(JSON.parse(d.data().cifrado), viejo);
    await ref.set({ cifrado: JSON.stringify(await cifrarGrupo(pack, S.perfil.grupo)), actualizado: new Date().toISOString() });
    log('Contraseña de grupo cambiada: el semanal y los gráficos se han vuelto a cifrar con la nueva. Llegarán a la web en la próxima copia.');
  } catch { log('Contraseña de grupo cambiada, pero no he podido volver a cifrar el semanal: vuelve a cargarlo o usa "Reenviar semanal a compañeros".'); }
  iniciarCuadros();
}
