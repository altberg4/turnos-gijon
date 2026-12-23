/* ---------- cuadros compartidos: clave de cada día de quien lo active ----------
   Firestore (Firebase, plan gratuito) por REST, sin SDK. Cada uno escribe solo su documento
   residencias/{RES}/cuadros/{uid}, cifrado con la contraseña de grupo: en el servidor no se puede leer nada.
   La app de Claude no llega a Firebase: escribe su cuadro cifrado en la db y una tarea lo copia,
   y lee de la db los de los compañeros (compartido/cuadros-RES), que la tarea trae de Firebase. */
const FB = { key: 'AIzaSyCXn5l5utspmcdDhArAOtIwjRHC0Y2SQNc', proyecto: 'app-de-turnos-de-maquinista' }; // proyecto de Firebase de la app (no son secretos)
const fbOn = () => !!(FB.key && FB.proyecto);
const CUADRO_DIAS_ATRAS = 7, CUADRO_CADUCA = 60; // días
// separados por residencia: cada uno solo descarga los de la suya
const fbDocs = (res = miRes()) => `https://firestore.googleapis.com/v1/projects/${FB.proyecto}/databases/(default)/documents/residencias/${encodeURIComponent(res)}/cuadros`;
async function fbToken() {
  let a = {}; try { a = JSON.parse(localStorage.getItem('turnos-fb') || '{}'); } catch {}
  if (a.token && a.exp > Date.now() + 60000) return a;
  let r;
  if (a.refresh) {
    r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refresh) });
    if (r.ok) { const j = await r.json(); a = { uid: j.user_id, refresh: j.refresh_token, token: j.id_token, exp: Date.now() + (+j.expires_in) * 1000 }; }
  }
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
  return { v: 1, nombre: S.perfil.nombre, res: miRes(), desde, dias };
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
/* recibir: S.cuadros = [{nombre, act, dias}] de mi residencia, sin el mío */
async function recibirCuadros() {
  if (!S.perfil.grupo) return;
  let docs = [];
  if (!SOLO) {
    if (!Store.db) return;
    const d = await Store.db.doc('compartido/cuadros-' + miRes()).get();
    if (d.exists && d.data().lista) docs = JSON.parse(d.data().lista);
  } else {
    if (!fbOn()) return;
    const a = await fbToken();
    let tok = '';
    do {
      const r = await fetch(`${fbDocs()}?pageSize=300${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`, { headers: { Authorization: 'Bearer ' + a.token } });
      if (!r.ok) throw new Error('leer ' + r.status);
      const j = await r.json();
      for (const x of j.documents || []) docs.push({ cifrado: x.fields && x.fields.cifrado && x.fields.cifrado.stringValue, actualizado: x.fields && x.fields.actualizado && x.fields.actualizado.stringValue });
      tok = j.nextPageToken;
    } while (tok);
  }
  const lim = new Date(Date.now() - CUADRO_CADUCA * 864e5).toISOString(), yo = normNom(S.perfil.nombre), porNom = {};
  for (const d of docs) {
    if (!d || !d.cifrado || (d.actualizado || '') < lim) continue;
    let c; try { c = await descifrarGrupo(JSON.parse(d.cifrado), S.perfil.grupo); } catch { continue; }
    const k = normNom(c.nombre);
    if (!k || k === yo || (c.res || 'GIJON') !== miRes() || !c.dias) continue;
    if (!porNom[k] || porNom[k].act < d.actualizado) porNom[k] = { nombre: c.nombre, act: d.actualizado, dias: c.dias };
  }
  S.cuadros = Object.values(porNom);
  return S.cuadros.length;
}
/* filas de un día para Residencia: el asigna manda; los cuadros completan a quien no salga en él */
function filasDia(fecha) {
  const sem = ((S.residencia || {})[fecha] || []).map(x => [...x]), ya = new Set(sem.map(([, n]) => normNom(n))), libres = [];
  for (const c of S.cuadros || []) {
    const v = c.dias[fecha], k = normNom(c.nombre); if (!v || ya.has(k)) continue;
    if (/^\d{4}$/.test(v)) sem.push([v, c.nombre, null, 'cuadro']); else libres.push({ nombre: c.nombre, que: v });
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
    <p class="note">Los compañeros de ${esc(resNom())} con la contraseña de grupo verán tu nombre y la clave de cada día (desde hace una semana hasta donde tengas cargado). Descansos como D/DD; vacaciones, licencias y bajas salen solo como «libre», sin el motivo. Horas, notas y cambios no se comparten. Va cifrado. Al apagarlo se borra al momento.</p>
    <p class="note">${n ? `Ves el cuadro de ${n} compañero${n > 1 ? 's' : ''} en Residencia.` : 'Todavía no ves el cuadro de ningún compañero.'}${!SOLO ? ' En esta app se actualiza dos veces al día.' : ''}</p>
    <p class="note bad" id="cperr" hidden></p></div>`;
}
async function togglCompartir() {
  const err = t => { const e = $('#cperr'); if (e) { e.textContent = t; e.hidden = false; } };
  if (!S.perfil.compartir) {
    if (!S.perfil.nombre || !S.perfil.grupo) return err('Pon antes tu nombre y la contraseña de grupo en Tu perfil.');
    S.perfil = { ...S.perfil, compartir: true }; Store.guardar(); renderDat();
    try { await subirCuadro(true); } catch (e) { S.perfil = { ...S.perfil, compartir: false }; Store.guardar(); renderDat(); err('No se pudo compartir (sin conexión). Inténtalo otra vez.'); }
  } else {
    S.perfil = { ...S.perfil, compartir: false }; Store.guardar(); renderDat();
    try { await borrarCuadro(); } catch (e) { S.perfil = { ...S.perfil, compartir: true }; Store.guardar(); renderDat(); err('No se pudo borrar (sin conexión). Inténtalo otra vez.'); }
  }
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
}
/* cambiar la contraseña de grupo: lo publicado se vuelve a cifrar con la nueva (solo la app de Alvaro) */
async function cambioGrupo(viejo) {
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
