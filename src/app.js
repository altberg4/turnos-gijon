{
const E = Engine;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DIAS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const LETRA = ['D','L','M','X','J','V','S'];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseISO = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate()+n); return iso(d); };
const COLOR = { LA:'var(--la)', OV:'var(--ov)', CU:'var(--cu)', GB:'var(--brand2)' };
// Festivos de Gijón (nacionales, Asturias y locales). Fuente: BOE, BOPA (vía cuestioneslaborales.es)
const FESTIVOS = {
  '2026-01-01':'Año Nuevo','2026-01-06':'Reyes','2026-02-17':'Antroxu (local)','2026-04-02':'Jueves Santo','2026-04-03':'Viernes Santo','2026-05-01':'Fiesta del Trabajo','2026-06-29':'San Pedro (local)','2026-08-15':'La Asunción','2026-09-08':'Día de Asturias','2026-10-12':'Fiesta Nacional','2026-11-02':'Todos los Santos (trasladado)','2026-12-07':'Constitución (trasladado)','2026-12-08':'Inmaculada','2026-12-25':'Navidad',
  '2027-01-01':'Año Nuevo','2027-01-06':'Reyes','2027-02-09':'Antroxu (local)','2027-03-25':'Jueves Santo','2027-03-26':'Viernes Santo','2027-05-01':'Fiesta del Trabajo','2027-06-29':'San Pedro (local)','2027-08-16':'La Asunción (trasladado)','2027-09-08':'Día de Asturias','2027-10-12':'Fiesta Nacional','2027-11-01':'Todos los Santos','2027-12-06':'Constitución','2027-12-08':'Inmaculada','2027-12-25':'Navidad'
};
const DESCANSO_MIN = 14*60, DESCANSO_ABS = 12*60;
const FRANJA = { M:'Mañana', I:'Intermedio', T:'Tarde' };
const TIPO_TXT = { TURNO:'Turno', SC:'Reserva (SC)', MIL:'Reserva', DESC:'Descanso', DD:'Descanso detraíble', VA:'Vacaciones', JT:'Jornada de transición', LZ:'Licencia de libre disposición', DC:'Descanso compensatorio', LT:'Licencia de traslado', RM:'Reconocimiento médico', F:'Formación', LIC:'Licencia o baja', OTRO:'Otro', VACIO:'Sin datos' };
const tipoTxt = o => o.k && o.k.salida ? 'Salida sin servicio' : o.tipo === 'LIC' ? o.k.nombre : o.tipo === 'VA' && o.k && o.k.anterior ? 'Vacaciones anteriores' : TIPO_TXT[o.tipo];

/* ---------- datos base ---------- */
const expand = g => { const t = {}; for (const k in g.tareas) { const x = g.tareas[k]; t[k] = { clave:k, dias:x.dias, pres:x.pres, fin:x.fin, ...(x.sal ? { salida:true } : {}), segs:(x.segs||[]).map(s=>({tipo:s.t,tren:s.n,orig:s.o,dest:s.d,dep:s.a,arr:s.b,nota:s.x||'',encender:!!s.e})) }; } return { vigor:g.vigor, titulo:g.titulo, ...(g.residencia ? { residencia:g.residencia } : {}), tareas:t, base:true }; };
const BASE = expand(JSON.parse(document.getElementById('grafico-base').textContent));
const BASE2 = expand(JSON.parse(document.getElementById('grafico-base2').textContent));
const BASE3 = expand(JSON.parse(document.getElementById('grafico-base3').textContent)); // Pravia, en vigor 26/01/2026
const BASE4 = expand(JSON.parse(document.getElementById('grafico-base4').textContent)); // El Berrón, en vigor 13/04/2026

const SOLO = !!window.__SOLO;
const VERSION = '2.91';
let S = { perfil:{ nombre:'', matricula:'' }, dias:{}, cambios:[], graficos:[] };
let vista = 'cal', mes = (() => { const d = new Date(); return { y:d.getFullYear(), m:d.getMonth() }; })(), sel = iso(new Date());

/* residencias: cada una con su cuadro de tareas. Gijón trae el suyo incluido */
const RESIDENCIAS = [['GIJON','Gijón'],['EL BERRON','El Berrón'],['LAVIANA','Laviana'],['PRAVIA','Pravia']];
const miRes = () => S.perfil.residencia || 'GIJON';
const resNom = (r = miRes()) => (RESIDENCIAS.find(x => x[0] === r) || [r, r])[1];
const resDe = g => g.residencia || 'GIJON';
const SIN_GRAFICO = { vigor: '0000-00-00', titulo: '', tareas: {}, vacio: true };
const graficos = () => [...[BASE, BASE2, BASE3, BASE4].filter(b => !S.graficos.some(g => g.vigor === b.vigor && resDe(g) === resDe(b))), ...S.graficos].filter(g => resDe(g) === miRes()).sort((a,b)=> a.vigor < b.vigor ? -1 : 1);
const graficoPara = f => { const L = graficos(); let g = null; for (const x of L) if (x.vigor <= f) g = x; return g || L[0] || SIN_GRAFICO; };
/* con un gráfico nuevo, los días que ya coinciden con él dejan de salir como "distinto del gráfico" */
function revisarDifiere() {
  let n = 0;
  for (const [f, r] of Object.entries(S.dias || {})) {
    if (!r || !r.override || !r.difiere) continue;
    const t = graficoPara(f).tareas[r.codigo];
    try {
      if (t && E.horasDe(t).join() === E.horasDe(r.override).join()) { r.override = null; r.difiere = false; n++; continue; }
      // v2.73: días del mensual leídos de menos (marcas de minutos juntas): misma presentación y fin,
      // sus trenes salen en el gráfico en el mismo orden y todas sus horas están en el gráfico -> es la misma tarea
      const o = r.override;
      if (t && o.origen === 'mensual' && !o.lect && o.pres === t.pres && o.fin === t.fin) {
        const hs = new Set(E.horasDe(t)), tg = E.trenesSeguidos(t), to = E.trenesSeguidos(o);
        let j = 0; for (const x of tg) if (x === to[j]) j++;
        if (j === to.length && o.segs.every(s => s.tipo === 'AC' || s.tipo === 'SC' || (hs.has(s.dep) && hs.has(s.arr)))) { r.override = null; r.difiere = false; n++; }
      }
    } catch {}
  }
  return n;
}

/* ---------- guardado: db por persona, si no localStorage ---------- */
const Store = {
  db: null, uid: null, puedeCompartir: false, cola: Promise.resolve(), sucio: new Set(), ultimo: {},
  base() { return `data/users/${this.uid}`; },
  async init() {
    try { if (SOLO && navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {}
    try { const l = localStorage.getItem('turnos-estado'); if (l) { Object.assign(S, JSON.parse(l)); if (revisarDifiere()) localStorage.setItem('turnos-estado', JSON.stringify(S)); } } catch {}
    render();
    try {
      const db = await claude.use('db'), user = await claude.use('user');
      const uid = user && await user.id();
      if (!db || !uid) return this.aviso();
      this.db = db; this.uid = uid;
      try { this.puedeCompartir = !!(await user.canEdit()); } catch {}
      const to = setTimeout(() => this.aviso('No se pudo conectar con tus datos guardados todavía.'), 10000);
      const snap = await db.doc(`${this.base()}/estado`).get();
      const años = await db.collection(this.base()).get();
      const comp = await db.doc('compartido/graficos').get();
      const priv = await db.doc(`${this.base()}/graficos`).get();
      clearTimeout(to);
      let dias = {};
      if (snap.exists) { const d = snap.data(); S.perfil = d.perfil || S.perfil; S.cambios = JSON.parse(d.cambios || '[]'); try { S.contactos = JSON.parse(d.contactos || '{}'); } catch {} try { S.residencia = JSON.parse(d.residencia || '{}'); } catch {} if (d.dias) { dias = JSON.parse(d.dias); this.sucio.add('migrar'); } }
      for (const doc of años.docs) if (/^anio-\d{4}$/.test(doc.id)) { const x = JSON.parse(doc.data().dias || '{}'); Object.assign(dias, x); this.ultimo[doc.id] = doc.data().dias; }
      if (snap.exists || años.docs.some(d => /^anio-/.test(d.id))) S.dias = dias;
      else if (Object.keys(S.dias).length) this.sucio.add('estado');
      const lista = [];
      if (comp.exists) for (const g of JSON.parse(comp.data().lista || '[]')) lista.push({ ...g, compartido: true });
      if (priv.exists) for (const g of JSON.parse(priv.data().lista || '[]')) if (!lista.some(x => x.vigor === g.vigor)) lista.push(g);
      S.graficos = lista;
      if (revisarDifiere()) this.sucio.add('estado');
      $('#modo').textContent = 'Guardado en tu cuenta';
      if (this.sucio.size) this.guardar(['estado']);
      render();
    } catch (e) { this.aviso(); }
  },
  aviso(t) { $('#modo').textContent = t || (SOLO ? 'Guardado en este móvil.' : 'Guardado solo en este navegador'); },
  guardar(que = ['estado']) {
    clearTimeout(this._tc); this._tc = setTimeout(() => subirCuadro().catch(() => {}), 4000);
    que.forEach(q => this.sucio.add(q));
    try { localStorage.setItem('turnos-estado', JSON.stringify(S)); } catch {}
    if (!this.db) return;
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      const pend = [...this.sucio]; this.sucio.clear();
      this.cola = this.cola.then(async () => {
        try {
          if (pend.includes('estado') || pend.includes('migrar')) {
            const porAño = {};
            for (const f in S.dias) (porAño['anio-' + f.slice(0,4)] = porAño['anio-' + f.slice(0,4)] || {})[f] = S.dias[f];
            for (const k of Object.keys(this.ultimo)) if (!porAño[k]) porAño[k] = {};
            for (const k in porAño) {
              const txt = JSON.stringify(porAño[k]);
              if (this.ultimo[k] === txt) continue;
              await this.db.doc(`${this.base()}/${k}`).set({ dias: txt });
              this.ultimo[k] = txt;
            }
            await this.db.doc(`${this.base()}/estado`).set({ perfil: S.perfil, cambios: JSON.stringify(S.cambios.slice(-600)), contactos: JSON.stringify(S.contactos || {}), residencia: JSON.stringify(S.residencia || {}) });
          }
          if (pend.includes('graficos')) {
            const comp = S.graficos.filter(g => g.compartido), priv = S.graficos.filter(g => !g.compartido);
            if (this.puedeCompartir) await this.db.doc('compartido/graficos').set({ lista: JSON.stringify(comp.map(({compartido, ...g}) => g)) });
            await this.db.doc(`${this.base()}/graficos`).set({ lista: JSON.stringify(priv) });
          }
          $('#modo').textContent = 'Guardado en tu cuenta';
        } catch (e) { $('#modo').textContent = 'No se pudo guardar en tu cuenta (' + (e && e.code || 'error') + '). Queda en este navegador.'; }
      });
    }, 600);
  }
};

/* ---------- SIV (número que se mete en el tren) y semidirectos a Laviana ---------- */
const SIV = { 'GB-OV': '3300', 'OV-GB': '3301', 'GB-LA': '3303', 'LA-GB': '3302', 'GB-LA SD': '3355', 'LA-GB SD': '3374' };
// SIV por número de tren (tabla de 2024): Cudillero (C4f), San Esteban (C7f, 705xx) y Ferrol (718xx): "tren:código" (diario) o "tren:laborable/sábados-domingos-festivos"
const SIV_CU = Object.fromEntries('70200:3322/ 70201:3331/ 70202:3324/ 70203:3333/3331 70204:/3332 70205:3333/ 70206:3396 70207:3333 70208:3396 70209:/3331 70210:3396 70211:3333 70212:3396 70213:3333 70214:3396 70215:3333 70216:3396 70217:3333 70218:3332 70219:3331 70220:3396 70221:3333 70222:3396 70223:3333 70224:3396 70225:3333 70226:3396 70227:3333 70228:3396 70229:3333 70230:3396 70231:3333 70232:3396 70233:3335 70234:3396 70235:3335/ 70236:3396 70237:3335 70238:3332 70250:3330 70251:3337 70252:3330 70253:3395/3339 70254:3394 70255:3395 70256:3334/3344 70300:3326/ 70301:3341/3393 70302:3328/ 70303:3343/3345 70304:3326/ 70305:3343/3345 70306:3338/3394 70307:3343/3339 70308:3340 70309:3341 70310:3340/3342 70311:3341/3393 70312:3340 70313:3341 70314:3340/3342 70315:3343/3345 70316:3328/3330 70317:3341 70318:/3326 70319:3341/3393 70320:3328/3392 70321:3341 70322:3344 70324:3334/3336 70326:3338/3394 70327:3343/3345 70328:/3326 70329:/3329 70500:3350/ 70501:3351/ 70502:3348/ 70503:/3351 70504:3348/ 70505:3347/3349 70506:3352/3348 70507:3347/ 70508:/3350 70509:3347 70510:3346 70511:3347 70512:3346/ 70513:3347/ 70514:3346 70515:3347 70516:3346 70517:3347 70518:3346/ 70519:3353/ 70520:3346 70521:3347 70522:3348/ 70523:3347/ 70524:3346 70525:3347 70526:3346 70527:3347 70528:3346/ 70529:3347/ 70530:3346 70531:3347 70532:3346 70533:3353 70534:3352 71811:1511 71813:1521 71830:1510 71832:1520'.split(' ').map(x => { const [t, c] = x.split(':'); return [t, c.includes('/') ? c.split('/') : [c, c]]; }));
// 70485 salía 3354 en la tabla de 2024, pero hoy es un GB→OV normal (3300): Alvaro, 12/12
const SIV_TREN = {};
function sivDe(s, fecha) {
  if (s.tipo !== 'T') return null;
  const k = s.orig + '-' + s.dest;
  const cu = SIV_CU[s.tren];
  if (cu) { const d = fecha ? parseISO(fecha).getDay() : 1, lab = d >= 1 && d <= 5 && !(fecha && FESTIVOS[fecha]); return { sd: false, siv: (lab ? cu[0] : cu[1]) || null }; }
  if (SIV_TREN[s.tren]) return { sd: false, siv: SIV_TREN[s.tren] };
  let dur = E.toMin(s.arr) - E.toMin(s.dep); if (dur < 0) dur += 1440;
  const sd = (k === 'GB-LA' || k === 'LA-GB') && dur <= 75; // semidirecto: 66-68 min; normal: 79-83 min
  return { sd, siv: SIV[k + (sd ? ' SD' : '')] || null };
}

/* ---------- resolver un día ---------- */
function plazoMil(fecha, codigo) {
  const h = +codigo.slice(1,3);
  return h < 14 ? new Date(parseISO(addDays(fecha,-1)).setHours(19,0,0,0)) : new Date(parseISO(fecha).setHours(10,0,0,0));
}
function resolver(fecha) {
  const r = S.dias[fecha] || {};
  const g = graficoPara(fecha);
  const k = E.clasificar(r.codigo, r.etiqueta, g);
  const o = { fecha, rec: r, k, tipo: k.tipo, codigo: r.codigo || '', tarea: null, an: null, flags: [] };
  if (r.override) o.tarea = r.override;
  else if (k.tipo === 'TURNO' || k.tipo === 'SC') o.tarea = k.tarea;
  else if (k.tipo === 'MIL') o.tarea = E.tareaMil(k);
  if ((k.tipo === 'TURNO') && !k.tarea && !r.override && r.origenDetalle !== 'la app anterior' && r.origen !== 'historico') o.flags.push(graficoPara(fecha).vacio ? { t:'Sin cuadro de tareas de '+resNom(), c:'w' } : { t:'La clave '+r.codigo+' no está en el gráfico', c:'b' });
  if (r.milOrig) {
    o.mil = r.milOrig;
    if (k.tipo !== 'MIL') o.milEstado = 'pinchado';
    else if (r.milEstado === 'librado') o.milEstado = 'librado';
    else if (r.milEstado === 'trabajado') o.milEstado = 'trabajado';
    else o.milEstado = new Date() > plazoMil(fecha, r.milOrig) ? 'librado' : 'pendiente';
    o.milAuto = k.tipo === 'MIL' && !r.milEstado && o.milEstado === 'librado';
  }
  if (r.ddOrig && k.tipo !== 'DD') o.ddPinchado = true;
  if (o.tarea) {
    o.an = E.analizar(o.tarea);
    const T0 = o.an.tramos[0];
    if (T0 && !o.an.esSC) {
      const b = E.toMin(o.tarea.pres); let ini = T0.ini;
      if (r.inicioCond) { ini = E.toMin(r.inicioCond); if (ini < b) ini += 1440; o.an = { ...o.an, maxConduccion: Math.max(0, T0.fin - ini) }; }
      o.cond = { ini: E.fmt(ini), limite: E.fmt(ini + E.LIMITE_CONDUCCION), real: !!r.inicioCond, corteRef: o.an.cortado && T0.fin < ini + E.LIMITE_CONDUCCION ? E.fmt(T0.fin) : null };
    }
    if (r.finReal) o.jornadaReal = (E.toMin(r.finReal) - E.toMin(o.tarea.pres) + 1440) % 1440;
    const jor = o.jornadaReal ?? o.an.jornada;
    o.trabaja = true; // un 7mil librado cuenta con su horario para todo (descanso, jornada)
    if (o.trabaja) {
      o.excesoPrevisto = Math.max(0, o.an.jornada - E.LIMITE_JORNADA);
      o.exceso = Math.max(0, jor - E.LIMITE_JORNADA);
      o.reclamar = o.jornadaReal != null ? Math.max(0, o.jornadaReal - Math.max(o.an.jornada, E.LIMITE_JORNADA)) : 0;
      const p = E.toMin(o.tarea.pres); o.franja = p < 690 ? 'M' : p < 900 ? 'I' : 'T';
      if (o.an.maxConduccion > E.LIMITE_CONDUCCION) o.flags.push({ t:'Conducción continuada de '+E.dur(o.an.maxConduccion), c:'b', kpi:true });
      if (o.reclamar) o.flags.push({ t:'Exceso de '+E.dur(o.reclamar)+' para reclamar a Programación (jornada real '+E.dur(jor)+')', ts:'Exceso de jornada: '+E.dur(o.reclamar), c:'b', kpi:true });
      if (o.excesoPrevisto) o.flags.push({ t:'Exceso de jornada previsto: '+E.dur(o.excesoPrevisto)+' (jornada '+E.dur(o.an.jornada)+'; ya previsto, no hay que reclamarlo)', ts:'Exceso de jornada: '+E.dur(o.excesoPrevisto), c:'w', kpi:true, menor:true });
    }
  }
  const dc = DESC_MAP[fecha];
  if (dc) { o.descanso = dc; if (dc.efectivo < DESCANSO_ABS) o.flags.push({ t:`Descanso de ${E.dur(dc.efectivo)} (mínimo 12 h)`, c:'b', kpi:true }); else if (dc.merma) o.flags.push({ t:`Descanso de ${E.dur(dc.efectivo)}: merma ${E.dur(dc.merma)}${dc.noCuenta?' (no se suma, 7mil librado)':''}`, c:'w', kpi:true }); }
  if (FESTIVOS[fecha]) o.festivo = FESTIVOS[fecha];
  if (r.difiere) o.flags.push({ t:'Distinto del gráfico: se usa '+(r.origenDetalle||'la asignación'), c:'w', menor:true });
  return o;
}
// cuenta como día trabajado para los 215
// regla de Alvaro (13/12): cuenta el día que en el ANUAL tiene clave asignada (también F y RM), aunque luego se cambie por LZ, baja, etc.
// si no hay anual cargado para ese día, se usa lo que hay ese día
const trabajado = o => o.rec.anual ? !/^(D|DD|VB)$/.test(o.rec.anual) : (o.tipo === 'LIC' && o.k.cuenta) || (o.tipo === 'TURNO' || o.tipo === 'SC' || o.tipo === 'JT' || o.tipo === 'MIL' || o.tipo === 'F' || o.tipo === 'RM' || o.tipo === 'LZ' || o.tipo === 'DC' || o.tipo === 'LT' || (o.tipo === 'OTRO' && o.rec.cuenta));

/* ---------- descanso entre jornadas ---------- */
let DESC_MAP = {};
function calcDescansos() {
  DESC_MAP = {};
  const fechas = Object.keys(S.dias).sort();
  let last = null, libres = 0, prevF = null;
  for (const f of fechas) {
    if (prevF && addDays(prevF, 1) !== f) { last = null; libres = 0; }
    prevF = f;
    const o = resolver(f);
    if (o.tarea) { // un 7mil librado se indica, pero su merma no se suma
      const d0 = parseISO(f).getTime(), pres = E.toMin(o.tarea.pres);
      const ini = d0 + pres*60000;
      let finM = E.toMin(o.rec.finReal || o.tarea.fin); if (finM < pres) finM += 1440;
      if (last) {
        const gap = Math.round((ini - last.fin)/60000), efectivo = gap - libres*1440;
        if (efectivo < DESCANSO_MIN) DESC_MAP[f] = { gap, efectivo, libres, desde: last.f, noCuenta: o.milEstado === 'librado' || last.librado, merma: efectivo >= DESCANSO_ABS ? DESCANSO_MIN - efectivo : DESCANSO_MIN - efectivo };
      }
      last = { f, fin: d0 + finM*60000, librado: o.milEstado === 'librado' }; libres = 0;
    } else if (o.tipo === 'DESC' || o.tipo === 'VA' || (o.tipo === 'LIC' && o.codigo !== 'SA') || o.tipo === 'LZ' || o.tipo === 'DC' || o.tipo === 'LT' || (o.tipo === 'DD' && !o.ddPinchado)) libres++;
    else if (o.tipo === 'JT' || o.tipo === 'F' || o.tipo === 'RM' || o.tipo === 'VACIO' || o.tipo === 'OTRO') { last = null; libres = 0; }
  }
}

/* ---------- ciclos de DD ---------- */
function ciclosDD(anio) {
  const fechas = Object.keys(S.dias).filter(f => f.startsWith(anio) && S.dias[f].ddOrig).sort();
  const ciclos = []; let cur = [];
  for (const f of fechas) { if (cur.length && addDays(cur[cur.length-1],1) !== f) { ciclos.push(cur); cur = []; } cur.push(f); }
  if (cur.length) ciclos.push(cur);
  return ciclos;
}
function avisosDD(anio) {
  const out = []; let total = 0;
  for (const c of ciclosDD(anio)) {
    const p = c.filter(f => resolver(f).ddPinchado);
    total += p.length;
    if (p.length > 1) out.push(`Ciclo del ${fechaCorta(c[0])}: te han pinchado ${p.length} DD (máximo 1 por ciclo).`);
    if (c.length === 3 && p.includes(c[1])) out.push(`El ${fechaCorta(c[1])} es el DD del medio del ciclo: no se puede pinchar.`);
    if (c.length !== 3) out.push(`El ciclo de DD del ${fechaCorta(c[0])} tiene ${c.length} días (lo normal son 3).`);
  }
  if (total > 4) out.push(`Llevas ${total} DD pinchados este año (máximo 4).`);
  return { avisos: out, total };
}
const fechaCorta = f => { const d = parseISO(f); return `${d.getDate()} de ${MESES[d.getMonth()]}`; };
const fechaLarga = f => { const d = parseISO(f); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };

/* ---------- vistas ---------- */
function render() {
  calcDescansos();
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-'+vista));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === vista));
  const t = $('#titulo'), st = $('#sub');
  if (vista === 'cal') { t.textContent = MESES[mes.m][0].toUpperCase()+MESES[mes.m].slice(1)+' '+mes.y; st.textContent = S.perfil.nombre || 'Mis turnos · ' + resNom(); renderCal(); renderPrevia(); }
  if (vista === 'dia') { const d = parseISO(sel); t.textContent = DIAS[d.getDay()].slice(0,3)+' '+d.getDate()+' '+MESES[d.getMonth()].slice(0,3); st.textContent = fechaLarga(sel)+' de '+d.getFullYear(); renderDia(); }
  if (vista === 'res') { t.textContent = 'Resumen ' + mes.y; st.textContent = 'Año natural'; renderRes(); }
  if (vista === 'dat') { t.textContent = 'Datos'; st.textContent = 'Gráficos, mensual, asignas y perfil'; renderDat(); }
  $('#prev').style.visibility = $('#next').style.visibility = (vista === 'cal' || vista === 'dia' || vista === 'res') ? 'visible' : 'hidden';
}

function horasTxt(o) {
  if (!o.tarea) return o.tipo === 'OTRO' ? (o.rec.etiqueta || '') : '';
  return o.tarea.pres + '\n' + o.tarea.fin;
}
function renderCal() {
  const hoy = iso(new Date());
  const first = new Date(mes.y, mes.m, 1), off = (first.getDay()+6)%7, n = new Date(mes.y, mes.m+1, 0).getDate();
  let h = '';
  for (let i = 0; i < off; i++) h += '<div class="d out"></div>';
  for (let d = 1; d <= n; d++) {
    const f = `${mes.y}-${pad(mes.m+1)}-${pad(d)}`, o = resolver(f);
    let code = o.codigo && /^\d{4}$/.test(o.codigo) ? o.codigo : ({DESC:'D',DD:'DD',VA:o.k&&o.k.anterior?'VAA':'VA',JT:'JT',VACIO:''}[o.tipo] ?? o.codigo);
    let sub = horasTxt(o);
    if (o.mil && o.milEstado === 'librado') sub = 'librado';
    if (o.mil && o.milEstado === 'pendiente') sub = o.tarea ? o.tarea.pres+'\n¿?' : '';
    if (o.mil && o.milEstado === 'trabajado') sub = o.tarea ? o.tarea.pres+'\nreserva' : '';
    let bar = '';
    if (o.tarea && o.tipo === 'TURNO') bar = '<span class="bar">' + o.tarea.segs.filter(s=>s.tipo==='T').map(s => `<i style="background:${COLOR[E.linea(s)]}"></i>`).join('') + '</span>';
    const fl = o.flags.find(x=>x.c==='b') ? '<span class="flag b">!</span>' : o.descanso ? '<span class="flag">z</span>' : o.rec.difiere ? '<span class="flag">≠</span>' : o.flags.some(x=>!x.menor) ? '<span class="flag">!</span>' : (o.ddPinchado ? '<span class="flag b">P</span>' : '');
    const cls = ['d','t-'+o.tipo, f===hoy?'hoy':'', f===sel?'sel':'', o.festivo?'fest':'', o.rec.origen==='manual'?'man':'', o.franja?'f-'+o.franja:''].join(' ');
    // diseño V2 (solo en la app de Claude): clave sin la cifra de la residencia (3408 -> 408), menos los 7mil
    if (esV2() && /^[1-6]\d{3}$/.test(code)) code = code.slice(1);
    const fr = o.franja ? `<i class="fr fr-${o.franja}" title="${FRANJA[o.franja]}">${o.franja}</i>` : '';
    h += `<button class="${cls}" data-f="${f}" aria-label="${esc(fechaLarga(f)+' '+code+(o.festivo?' festivo':''))}" aria-pressed="${f===sel}"><span class="n"><b>${d}</b></span>${fr}<span class="c">${esc(code)}</span><span class="h">${esc(sub)}</span>${bar}${fl}</button>`;
  }
  $('#cal').innerHTML = h;
  // banner de plazos 7mil
  const ahora = new Date(); const b = [];
  if (SOLO && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches)
    b.unshift('Ábrela desde el icono de tu pantalla de inicio (Compartir → Añadir a pantalla de inicio). En Safari o desde un enlace de WhatsApp los datos no se guardan en el mismo sitio y se pueden perder.');
  if (!graficos().length) b.push(`Aún no hay cuadro de tareas de ${resNom()}. Súbelo en Datos → "Gráfico de tareas nuevo (PDF)". Mientras tanto verás tus claves, pero sin horarios ni trenes.`);
  $('#banner').innerHTML = b.map(x=>`<div class="banner">${esc(x)}</div>`).join('');
  const vac = !Object.keys(S.dias).length;
  $('#vacio').style.display = vac ? 'block' : 'none';
}

function renderPrevia() {
  const o = resolver(sel), t = o.tarea, an = o.an, el = $('#previa');
  if (!sel.startsWith(`${mes.y}-${pad(mes.m+1)}`)) { el.innerHTML = ''; return; }
  let h = `<div class="card previa"><div class="ph"><div><b class="pd">${esc(fechaLarga(sel))}</b>${o.festivo?` <span class="chip fe">Festivo: ${esc(o.festivo)}</span>`:''}</div></div>`;
  const titulo = o.codigo && /^\d{4}$/.test(o.codigo) ? o.codigo : (tipoTxt(o) || 'Sin datos');
  h += `<div class="pr"><span class="pc">${esc(titulo)}</span><span class="note">${esc(tipoTxt(o)||'')}${o.franja?' · '+FRANJA[o.franja]:''}${o.mil?' · '+esc(o.mil)+' '+esc(o.milEstado):''}${o.ddPinchado?' · DD pinchado':''}</span></div>`;
  if (o.rec.origen === 'manual') { const c = S.cambios.filter(x => x.fecha === sel).pop(); h += `<p class="manp"><b>Cambiado a mano</b>${o.rec.anterior && o.rec.anterior.codigo ? ': antes tenías ' + esc(o.rec.anterior.codigo) : ''}${c ? ' · ' + esc(c.motivo) + (c.quien ? ' (' + esc(c.quien) + ')' : '') : ''}</p>`; }
  if (t && an) {
    const fila = (k, v) => `<div class="pf"><span>${k}</span><b>${v}</b></div>`;
    const lugar = e => esc(E.ST_NAME[e] || e);
    h += '<div class="pfs">';
    h += fila('Presentación', `${esc(t.pres)} · ${lugar(t.segs[0].orig)}`);
    h += fila(o.rec.finReal ? 'Finalización real' : 'Finalización', esc(o.rec.finReal || t.fin) + (o.rec.finReal ? ` <span class="note">(prevista ${esc(t.fin)})</span>` : ''));
    h += fila('Jornada', E.dur(o.jornadaReal ?? an.jornada));
    if (!an.esSC) {
      h += fila('Refrigerio', an.refrigerio ? `${E.fmt(an.refrigerio.desde)}–${E.fmt(an.refrigerio.hasta)} en ${lugar(an.refrigerio.est)} (${E.dur(an.refrigerio.min)})` : 'No');
      const otras = an.pausas.filter(x => x !== an.refrigerio && x.min > 25);
      for (const x of otras) h += fila('Otra parada', `${E.fmt(x.desde)}–${E.fmt(x.hasta)} en ${lugar(x.est)} (${E.dur(x.min)})`);
      h += fila('Trenes', t.segs.filter(x=>x.tipo==='T'||x.tipo==='V').map(x => `${x.tipo==='V'?'V':''}${esc(x.tren)}`).join(', '));
    }
    h += '</div>';
  } else if (o.rec.etiqueta) h += `<p class="note">${esc(o.rec.etiqueta)}</p>`;
  for (const f of o.flags) h += `<p class="${f.c==='b'?'bad':'warn'}" style="margin:4px 0"><b>${esc(f.ts||f.t)}</b></p>`;
  if (o.rec.nota) h += `<p class="note">Nota: ${esc(o.rec.nota)}</p>`;
  h += `<div class="acts"><button class="btn p" data-a="verdia">Ver día</button><button class="btn" data-a="cambiar">Cambiar turno</button>${o.rec.origen === 'manual' && o.rec.anterior ? '<button class="btn" data-a="deshacer">Deshacer cambio</button>' : ''}<button class="btn" data-a="residencia">Residencia</button></div></div>`;
  el.innerHTML = h;
}

function timeline(t, an) {
  const base = E.toMin(t.pres); let fin = E.toMin(t.fin); if (fin < base) fin += 1440;
  const W = Math.max(fin - base, 1), x = m => { let v = m; if (v < base - 60) v += 1440; return ((v - base)/W*100).toFixed(2); };
  let h = '<div class="tl" aria-hidden="true"><div class="ax"></div>';
  for (const s of t.segs) {
    const a = +x(E.toMin(s.dep)), b = +x(E.toMin(s.arr));
    h += `<div class="sg ${s.tipo}" style="left:${a}%;width:${Math.max(b-a,0.8)}%;background:${COLOR[E.linea(s)]}"></div>`;
  }
  if (an && an.refrigerio) { const a = +x(an.refrigerio.desde), b = +x(an.refrigerio.hasta); h += `<div class="rf" style="left:${a}%;width:${b-a}%"></div>`; }
  h += `<span class="tk" style="left:0;transform:none">${t.pres}</span><span class="tk" style="right:0;left:auto;transform:none">${t.fin}</span>`;
  return h + '</div>';
}
function meter(v, max) { const p = Math.min(100, v/max*100); return `<div class="meter"><i class="${v>max?'b':p>90?'w':''}" style="width:${p}%"></i></div>`; }

function renderDia() { $('#v-dia').innerHTML = htmlDia(false); marcarAhora(); }
function htmlDia(consulta) {
  const o = resolver(sel), r = o.rec, t = o.tarea, an = o.an;
  const g = graficoPara(sel);
  let chips = `<span class="chip">${esc(tipoTxt(o)||o.tipo)}</span>`;
  if (o.festivo) chips += ` <span class="chip fe">Festivo: ${esc(o.festivo)}</span>`;
  if (o.franja) chips += ` <span class="chip">${FRANJA[o.franja]}</span>`;
  if (r.origen && !consulta) chips += ` <span class="chip ${r.origen==='manual'?'man':''}">${esc({mensual:'Del mensual',asigna:'Del asigna',historico:'Cargado de la app anterior',anual:'Del anual',manual:'Cambiado a mano'+(r.anterior&&r.anterior.codigo?' (antes '+r.anterior.codigo+')':'')}[r.origen]||r.origen)}</span>`;
  if (o.mil) chips += ` <span class="chip ${o.milEstado==='librado'?'g':o.milEstado==='pinchado'?'r':'w'}">${esc(o.mil)} ${esc(o.milEstado)}${o.milAuto?' (automático)':''}</span>`;
  if (o.ddPinchado) chips += ` <span class="chip r">DD pinchado</span>`;
  let h = `<div class="card"><div class="dhead"><h2>${esc(o.codigo && /^\d{4}$/.test(o.codigo) ? o.codigo : (tipoTxt(o)||'Sin datos'))}</h2><div>${chips}</div></div>`;
  if (o.tipo === 'TURNO' && t && t.dias) h += `<p class="note">Tarea de ${esc(t.dias)} · gráfico en vigor desde ${esc(g.vigor.split('-').reverse().join('/'))}</p>`;
  for (const f of o.flags.filter(x => !x.kpi)) h += `<p class="${f.c==='b'?'bad':'warn'}"><b>${esc(f.t)}</b></p>`;
  if (r.etiqueta && !t) h += `<p class="note">${esc(r.etiqueta)}</p>`;
  if (t && an) {
    const jor = o.jornadaReal ?? an.jornada;
    h += `<div class="kpis">
      <div class="kpi"><label>Presentación</label><b>${esc(t.pres)}</b></div>
      <div class="kpi"><label>Finalización${r.finReal?' real':''}</label><b>${esc(r.finReal||t.fin)}</b>${r.finReal?`<div class="note">prevista ${esc(t.fin)}</div>`:''}</div>
      <div class="kpi"><label>Jornada (máx. 7:13)</label><b>${E.dur(jor)}</b>${meter(jor,E.LIMITE_JORNADA)}${o.exceso?`<div class="${o.reclamar?'bad':'warn'}">Exceso ${E.dur(o.exceso)}${o.reclamar?' · reclamar '+E.dur(o.reclamar):''}</div>`:''}</div>
      ${o.descanso?`<div class="kpi"><label>Descanso previo (mín. 14 h)</label><b class="${o.descanso.efectivo<DESCANSO_ABS?'bad':'warn'}">${E.dur(o.descanso.efectivo)}</b><div class="note">merma ${E.dur(o.descanso.merma)}</div></div>`:''}
      ${an.esSC ? '' : `<div class="kpi"><label>Conducción continuada${an.cortado?' hasta el refrigerio':''} (máx. 5:30)</label><b>${E.dur(an.maxConduccion)}</b>${meter(an.maxConduccion,E.LIMITE_CONDUCCION)}${o.cond?`<div class="note">desde las ${esc(o.cond.ini)}${o.cond.real?' (real)':''} · ${o.cond.corteRef?`refrigerio a las ${esc(o.cond.corteRef)}, antes de las 5:30`:`5:30 a las <b>${esc(o.cond.limite)}</b>`}</div>`:''}${an.cortado?`<div class="note">después: ${E.dur(an.tramos.slice(1).reduce((m,x)=>m+x.min,0))} sin límite</div>`:''}</div>
      <div class="kpi"><label>Refrigerio</label><b>${an.refrigerio ? E.dur(an.refrigerio.min) : 'No'}</b><div class="note">${an.refrigerio ? 'en '+esc(E.ST_NAME[an.refrigerio.est]||an.refrigerio.est)+' · '+E.fmt(an.refrigerio.desde)+'–'+E.fmt(an.refrigerio.hasta) : 'sin parada de 45 min'}</div></div>
      <div class="kpi"><label>Minutos Tren</label><b>${E.dur(an.conduccionTotal)}</b><div class="note">${an.viajero?'viajero '+E.dur(an.viajero)+' · ':''}${an.ac?'AC '+E.dur(an.ac):''}</div></div>`}
    </div>`;
    h += timeline(t, an);
    const rel = x => { let m = E.toMin(x) - E.toMin(t.pres); if (m < 0) m += 1440; return m; };
    const rt = consulta ? null : Ruta.enDia(sel);
    if (rt) for (const a of rt.avisos) h += `<p class="bad"><b>${esc(a)}</b></p>`;
    h += `<ul class="segs" data-f="${esc(sel)}" data-p="${esc(t.pres)}">`;
    h += `<li data-t="0"><span class="tm">${esc(t.pres)}</span><span class="tx"><b>Presentación</b> en ${esc(E.ST_NAME[t.segs[0].orig]||t.segs[0].orig)}<small>Toma</small></span><span></span></li>`;
    t.segs.forEach((s, i) => {
      if (i > 0) {
        const p = an.pausas.find(p => E.fmt(p.hasta) === s.dep && p.est === s.orig);
        if (p) h += `<li class="pz ${an.refrigerio===p?'ref':''}"><span></span><span>${an.refrigerio===p?'Refrigerio':'Parada'} de ${E.dur(p.min)} en ${esc(E.ST_NAME[p.est]||p.est)}</span><span></span></li>`;
      }
      const ln = E.linea(s), sv = sivDe(s, sel);
      const qu = s.tipo==='T' ? 'Conduces' : s.tipo==='V' ? (s.tren==='TX' ? 'En taxi' : 'De viajero') : s.tipo==='AC' ? 'Actividad complementaria' : 'Reserva';
      const ruta = s.orig === s.dest ? esc(E.ST_NAME[s.orig]||s.orig) : `${esc(E.ST_NAME[s.orig]||s.orig)} → ${esc(E.ST_NAME[s.dest]||s.dest)}`;
      h += `<li data-t="${rel(s.dep)}" data-a="${rel(s.arr)}"><span class="tm">${esc(s.dep)}</span><span class="tx"><b><span class="dot" style="background:${COLOR[ln]}"></span>${qu}</b> ${ruta}<small>llegada ${esc(s.arr)}${s.nota?' · '+esc(s.nota):''}</small>${rt && rt.seg[i] ? `<small class="rtd">${esc(rt.seg[i])}</small>` : ''}</span><span class="tr">${s.tren==='TX' ? 'Taxi' : s.tipo==='T'||s.tipo==='V' ? Ruta.boton(s, sel, (s.tipo==='V'?'V':'')+esc(s.tren)+(sv && sv.sd ? ' SD' : ''), consulta ? -1 : i)+(sv && sv.siv ? '<small class="siv">SIV '+esc(sv.siv)+'</small>' : '') : esc(s.tipo)}</span></li>`;
    });
    h += `<li data-t="${rel(r.finReal || t.fin)}"><span class="tm">${esc(r.finReal || t.fin)}</span><span class="tx"><b>Finalización</b><small>Deje</small></span><span></span></li></ul>`;
  } else if (o.tipo === 'VACIO') h += `<p class="note">No hay datos para este día. Importa tu mensual o pon la clave a mano.</p>`;
  if (consulta) return h + '</div>';
  h += `<div class="acts"><button class="btn p" data-a="cambiar">Cambiar turno</button>`;
  if (t && !(o.mil && o.milEstado !== 'pinchado' && o.milEstado !== 'trabajado')) { const tt = t; if (tt.segs.some(s => s.tipo === 'T')) h += `<button class="btn" data-a="iniciocond">Hora de inicio de conducción</button>`; h += `<button class="btn" data-a="finreal">Llegada del último tren</button>`; }
  if (o.mil && o.tipo === 'MIL') h += `<button class="btn ${o.milEstado==='librado'?'':'a'}" data-a="librado">Marcar librado</button><button class="btn" data-a="trabajado">Hice la reserva</button>${r.milEstado?'<button class="btn" data-a="milauto">Volver a automático</button>':''}`;
  if (r.origen === 'manual' && r.anterior) h += `<button class="btn" data-a="deshacer">Deshacer cambio</button>`;
  h += `<button class="btn" data-a="nota">${r.nota?'Editar nota':'Añadir nota'}</button></div>`;
  if (r.nota) h += `<p class="note"><b>Nota:</b> ${esc(r.nota)}</p>`;
  const hist = S.cambios.filter(c => c.fecha === sel);
  if (hist.length) h += '<p class="note"><b>Cambios:</b><br>' + hist.map(c => `${esc(c.de||'—')} → ${esc(c.a)} · ${esc(c.motivo)}${c.quien?' ('+esc(c.quien)+')':''} · ${esc(new Date(c.ts).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'}))}`).join('<br>') + '</p>';
  h += '</div>';
  return h;
}
/*RUTA*/
/* consultar una clave sin cambiar nada: se simula ese día con esa clave y se deshace */
function dlgConsulta(clave, fecha) {
  let c = String(clave || '').trim().toUpperCase();
  if (/^\d{3}$/.test(c)) c = '3' + c;
  const qe = $('#qerr');
  if (!/^\d{4}$/.test(c)) { if (qe) { qe.textContent = 'Pon una clave de 3 o 4 cifras.'; qe.hidden = false; } return; }
  if (qe) qe.hidden = true;
  const f = fecha || sel, guardado = S.dias[f], selAnt = sel, tengo = resolver(f);
  const g = graficoPara(f), t = g.tareas[c], ova = ovAsigna(c, f);
  S.dias[f] = { codigo: c, origen: 'consulta', ...(ova ? { override: { ...tareaRes(c, f), origen: 'asigna' } } : {}) }; sel = f; calcDescansos();
  let h, sigTxt = '';
  try {
    h = htmlDia(true);
    const sig = resolver(addDays(f, 1));
    if (sig.descanso && sig.descanso.desde === f) sigTxt = `<p class="${sig.descanso.efectivo < DESCANSO_ABS ? 'bad' : 'warn'}"><b>Con lo que tienes el ${esc(fechaCorta(addDays(f, 1)))} (${esc(sig.codigo || '')}): descanso de ${E.dur(sig.descanso.efectivo)}</b></p>`;
  } finally {
    if (guardado === undefined) delete S.dias[f]; else S.dias[f] = guardado;
    sel = selAnt; calcDescansos();
  }
  const letra = tengo.festivo ? 'D' : LETRA[parseISO(f).getDay()];
  const avisoDia = t && t.dias && !t.dias.includes(letra) ? `<p class="warn">Ojo: la ${esc(c)} es una tarea de ${esc(t.dias)} y el ${esc(fechaCorta(f))} es ${tengo.festivo ? 'festivo (van claves de D)' : esc(letra)}.</p>` : '';
  const ahora = tengo.codigo ? `<p class="note">Ese día tienes: <b>${esc(/^\d{4}$/.test(tengo.codigo) ? tengo.codigo : (tipoTxt(tengo) || tengo.codigo))}</b>${tengo.tarea ? ' (' + esc(tengo.tarea.pres) + '–' + esc(tengo.tarea.fin) + ')' : ''}. No se cambia nada.</p>` : '<p class="note">No se cambia nada en tu calendario.</p>';
  $('#sh-in').innerHTML = `<h3>Clave ${esc(c)} · ${esc(fechaLarga(f).toLowerCase())}</h3>${ahora}${avisoDia}${sigTxt}<div class="consulta">${h}</div><div class="acts"><button class="btn p" id="sh-no">Cerrar</button></div>`;
  $('#sheet').classList.add('on');
  $('#sh-no').onclick = () => $('#sheet').classList.remove('on');
}

function statsAnio(y) {
  const s = { merma:0, mermas:[], excPrev:0, reclamar:0, trab:0, trabHoy:0, turnos:0, sc:0, jt:0, milTot:0, milLib:0, milPin:0, milPend:0, milTrab:0, ddTot:0, ddPin:0, va:0, lic:0, lz:0, lza:0, dc:0, dca:0, lt:0, rm:0, f:0, desc:0, jornada:0, cond:0, exceso:0, excesos:[], sinDatos:0, alertas:0 };
  const hoy = iso(new Date());
  s.meses = new Set(Object.keys(S.dias).filter(f => f.startsWith(y)).map(f => f.slice(0,7))).size;
  for (const f of Object.keys(S.dias).filter(f => f.startsWith(y)).sort()) {
    const o = resolver(f);
    if (trabajado(o)) { s.trab++; if (f <= hoy) s.trabHoy++; }
    if (o.tipo === 'TURNO') s.turnos++; if (o.tipo === 'SC') s.sc++; if (o.tipo === 'JT') s.jt++;
    if (o.mil) { s.milTot++; s[{librado:'milLib',pinchado:'milPin',pendiente:'milPend',trabajado:'milTrab'}[o.milEstado]]++; }
    if (o.rec.ddOrig) { s.ddTot++; if (o.ddPinchado) s.ddPin++; }
    if (o.tipo === 'VA') s.va++; if (o.tipo === 'DESC') s.desc++;
    if (o.tipo === 'LZ') s[o.k.anterior?'lza':'lz']++; if (o.tipo === 'DC') s[o.k.anterior?'dca':'dc']++;
    if (o.tipo === 'LIC') s.lic++; if (o.tipo === 'LT') s.lt++; if (o.tipo === 'RM') s.rm++; if (o.tipo === 'F') s.f++;
    if (o.an) { s.jornada += o.jornadaReal ?? o.an.jornada; s.cond += o.an.conduccionTotal; }
    if (o.exceso) { s.exceso += o.exceso; s.excesos.push([f, o.exceso]); }
    if (o.excesoPrevisto) s.excPrev += o.excesoPrevisto;
    if (o.reclamar) s.reclamar += o.reclamar;
    if (o.descanso && !o.descanso.noCuenta) { s.merma += o.descanso.merma; s.mermas.push([f, o.descanso.merma]); }
    if (o.flags.some(x=>x.c==='b')) s.alertas++;
  }
  return s;
}
function renderRes() {
  const y = String(mes.y), s = statsAnio(y), dd = avisosDD(y);
  const deb = Math.max(0, s.trab - 215);
  let h = `<div class="card"><label class="note">Días trabajados en ${y} (cuenta cada día que en tu anual tiene clave asignada, también formación y RM, aunque luego lo cambies por LZ, una baja u otra licencia; sin anual cargado, cuenta lo que tengas ese día; no vacaciones ni descansos). Cada día por encima de 215 te lo deben.</label>
    <div class="big">${s.trab}<span style="font-size:.45em;color:var(--mute)"> / 215</span></div>
    <div class="prog"><i style="width:${Math.min(100,s.trab/215*100)}%"></i></div>
    <p class="note">Hay datos cargados de ${s.meses} mes${s.meses===1?'':'es'} de ${y}. Hasta hoy: <b>${s.trabHoy}</b>. ${deb ? `<b class="okc">Te deben ${deb} día${deb>1?'s':''}</b> por pasar de 215.` : `Faltan ${215 - s.trab} para llegar a 215 con lo que hay cargado.`}</p></div>`;
  h += `<div class="stats">
    <div class="card"><label class="note">7mil/8mil librados</label><div class="big">${s.milLib}</div><p class="note">grafiados <b>${s.milTot}</b> · pinchados <b>${s.milPin}</b> · reserva hecha <b>${s.milTrab}</b> · pendientes <b>${s.milPend}</b></p></div>
    <div class="card"><label class="note">DD pinchados</label><div class="big">${s.ddPin}<span style="font-size:.45em;color:var(--mute)"> / 4</span></div><p class="note">de ${s.ddTot} descansos detraíbles</p></div>
    <div class="card"><label class="note">Licencias LZ gastadas</label><div class="big">${s.lz}<span style="font-size:.45em;color:var(--mute)"> / 6</span></div><p class="note">quedan <b>${Math.max(0,6-s.lz)}</b>${s.lza?` · LZA del año pasado: <b>${s.lza}</b>`:''}</p></div>
    <div class="card"><label class="note">Descanso compensatorio</label><div class="big">${s.dc+s.dca}</div><p class="note">DC <b>${s.dc}</b> · DCA (del año pasado) <b>${s.dca}</b></p></div>
    <div class="card"><label class="note">Vacaciones</label><div class="big">${s.va}</div></div>
    <div class="card"><label class="note">Descansos</label><div class="big">${s.desc}</div></div>
  </div>`;
  h += `<div class="card"><table><tbody>
    <tr><td>Turnos con tarea</td><td class="n">${s.turnos}</td></tr>
    <tr><td>Reservas SC con clave</td><td class="n">${s.sc}</td></tr>
    <tr><td>Jornadas de transición</td><td class="n">${s.jt}</td></tr>
    <tr><td>Otras licencias y bajas</td><td class="n">${s.lic}</td></tr>
    <tr><td>Formación (F)</td><td class="n">${s.f}</td></tr>
    <tr><td>Reconocimiento médico (RM)</td><td class="n">${s.rm}</td></tr>
    <tr><td>Licencia de traslado (LT)</td><td class="n">${s.lt}</td></tr>
    <tr><td>Horas de jornada</td><td class="n">${E.dur(s.jornada)}</td></tr>
    <tr><td>Minutos Tren</td><td class="n">${E.dur(s.cond)} <span class="note">(${s.cond} min)</span></td></tr>
    <tr><td>Exceso de jornada total (sobre 7:13)</td><td class="n">${E.dur(s.exceso)}</td></tr>
    <tr><td>· ya previsto en el gráfico</td><td class="n">${E.dur(s.excPrev)}</td></tr>
    <tr><td>· por retrasos, para reclamar</td><td class="n ${s.reclamar?'bad':''}">${E.dur(s.reclamar)}</td></tr>
    <tr><td>Merma por descanso de menos de 14 h</td><td class="n ${s.merma?'warn':''}">${E.dur(s.merma)}</td></tr>
    <tr><td>Días con aviso (conducción o jornada)</td><td class="n">${s.alertas}</td></tr>
  </tbody></table>
  ${s.excesos.length ? '<p class="note">Excesos: ' + s.excesos.map(([f,m]) => `${fechaCorta(f)} (${E.dur(m)})`).join(', ') + '</p>' : ''}
  ${s.mermas.length ? '<p class="note">Mermas: ' + s.mermas.map(([f,m]) => `${fechaCorta(f)} (${E.dur(m)})`).join(', ') + '</p>' : ''}
  ${dd.avisos.map(a => `<p class="warn">${esc(a)}</p>`).join('')}</div>`;
  $('#v-res').innerHTML = h;
}

function renderDat() {
  const gs = graficos();
  let h = '';
  h += `<div class="card"><h3>Tu perfil</h3>
    <label class="f" for="pnom">Nombre tal como sale en los asignas</label><input id="pnom" type="text" value="${esc(S.perfil.nombre)}" placeholder="APELLIDOS, NOMBRE" autocomplete="off">
    <label class="f" for="pres">Residencia</label><select id="pres">${RESIDENCIAS.map(([k, n]) => `<option value="${k}"${miRes() === k ? ' selected' : ''}>${n}</option>`).join('')}</select>
    <label class="f" for="pmat">Matrícula (opcional)</label><input id="pmat" type="text" value="${esc(S.perfil.matricula)}" inputmode="numeric" autocomplete="off">
    <label class="f" for="ptel">Teléfono (opcional)</label><input id="ptel" type="tel" value="${esc(S.perfil.telefono||'')}" inputmode="tel" autocomplete="off">${SOLO || Store.puedeCompartir ? `
    <label class="f" for="pgrp">Contraseña de grupo (para recibir los semanales)</label><input id="pgrp" type="text" value="${esc(S.perfil.grupo||'')}" autocomplete="off" autocapitalize="off">` : ''}
    <div class="acts"><button class="btn p" data-a="perfil">Guardar perfil</button></div></div>`;
  h += renderCompartir();
  h += `<div class="card"><h3>Consultar un turno</h3><p class="note">Mira qué es una clave antes de aceptar un cambio. No toca tu calendario.</p>
    <div class="cons"><div><label class="f" for="qcl">Clave</label><input id="qcl" type="text" inputmode="numeric" maxlength="4" placeholder="3345" autocomplete="off"></div>
    <div><label class="f" for="qfe">Día</label><input id="qfe" type="date" value="${esc(sel)}"></div></div>
    <p class="note bad" id="qerr" hidden></p>
    <div class="acts"><button class="btn p" data-a="consulta">Ver turno</button></div></div>`;
  h += `<div class="card"><h3>Importar</h3>
    <p class="note">Mensual (Notifica): pone la clave de cada día y detecta los días que no coinciden con el gráfico. Cada carga nueva sustituye lo anterior, menos lo que hayas cambiado a mano.</p>
    <div class="acts"><label class="btn p">Mensual (PDF)<input type="file" accept="application/pdf" id="f-men" hidden></label>
    <label class="btn">Anual (PDF)<input type="file" accept="application/pdf" id="f-anu" hidden></label>
    ${!SOLO && Store.puedeCompartir && miRes() === 'GIJON' && Object.keys(S.residencia || {}).length ? '<button class="btn" data-a="reenviar">Reenviar semanal a compañeros</button>' : ''}${miRes() !== 'GIJON' ? '' : SOLO ? `<button class="btn" data-a="semanal">Buscar semanal nuevo</button>` : `<label class="btn">Asigna semanal o de puente (PDF)<input type="file" accept="application/pdf" id="f-asg" hidden></label>`}
    <label class="btn">Gráfico de tareas nuevo (PDF)<input type="file" accept="application/pdf" id="f-gra" hidden></label></div>
    <div class="prog" id="pr" hidden><i></i></div><div class="log" id="log" ${logTxt?'':'hidden'}>${esc(logTxt)}</div></div>`;
  h += renderContactos();
  h += `<div class="card"><h3>Apariencia</h3><button class="tema" data-a="tema" aria-label="${S.perfil.tema === 'pastel' ? 'Cambiar a modo morado' : 'Cambiar a modo claro'}"><span class="${S.perfil.tema === 'pastel' ? 'on' : ''}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg></span><span class="${S.perfil.tema === 'pastel' ? '' : 'on'}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg></span></button>${`<div class="swrow"><span>Diseño</span><span class="seg2">${['v1','v2'].map(v => `<button class="${(S.perfil.diseno || 'v1') === v ? 'on' : ''}" data-a="diseno" data-v="${v}" aria-pressed="${(S.perfil.diseno || 'v1') === v}">${v.toUpperCase()}</button>`).join('')}</span></div>`}<div class="swrow"><span>Transparencia</span><button class="sw ${S.perfil.cristal === false ? '' : 'on'}" data-a="cristal" role="switch" aria-checked="${S.perfil.cristal === false ? 'false' : 'true'}" aria-label="Transparencia"><i></i></button></div></div>`;
  h += `<div class="card" id="exp"></div>`;
  h += `<div class="card"><h3>Gráficos de tareas · ${esc(resNom())}</h3>${gs.length ? '' : `<p class="warn">Todavía no hay ningún cuadro de tareas de ${esc(resNom())}. Súbelo con "Gráfico de tareas nuevo (PDF)" en Importar.</p>`}<table><thead><tr><th>En vigor desde</th><th>Nombre</th><th class="n">Tareas</th><th></th></tr></thead><tbody>` +
    gs.map(g => `<tr><td>${esc(g.vigor.split('-').reverse().join('/'))}</td><td>${esc(g.titulo||'')}${g.base?' <span class="note">(incluido)</span>':g.compartido?' <span class="note">(para todos)</span>':' <span class="note">(solo tú)</span>'}</td><td class="n">${Object.keys(g.tareas).length}</td><td>${g.base || (g.compartido && !Store.puedeCompartir)?'':`<button class="btn s" data-a="borrag" data-v="${esc(g.vigor)}">Quitar</button>`}</td></tr>`).join('') +
    `</tbody></table><p class="note">Para cada día se usa el gráfico con la fecha de entrada en vigor más reciente que no sea posterior a ese día.</p></div>`;
  { const uc = S.perfil.ultimaCopia, ult = uc ? Math.floor((Date.now() - uc) / 864e5) : null;
  h += `<div class="card" id="bk"><h3>Copia de seguridad</h3><p class="note">${esc($('#modo').textContent)}${SOLO ? ' Tus datos solo están en este móvil: guarda una copia de vez en cuando (en Archivos, iCloud o mándatela por WhatsApp).' : ''}</p>
    <p class="note ${SOLO && Object.keys(S.dias).length && (ult === null || ult > 30) ? 'warn' : ''}">Última copia: ${ult === null ? 'ninguna' : ult === 0 ? 'hoy' : ult === 1 ? 'ayer' : 'hace ' + ult + ' días'}</p>
    <div class="acts"><button class="btn p" data-a="bkdesc">Descargar copia</button><label class="btn">Cargar copia<input type="file" accept=".json,application/json,text/plain" id="f-bk" hidden></label><button class="btn" data-a="borrar">Borrar mis días</button></div><p class="note" id="bkmsg"></p></div>`; }
  h += `<p class="note ver">Versión ${VERSION}${SOLO ? ' · para compañeros' : ' · en Claude'}</p>`;
  $('#v-dat').innerHTML = h;
  renderExport();
}

/* ---------- hoja (diálogo) ---------- */
function hoja(html, onOk) {
  $('#sh-in').innerHTML = html + `<div class="acts"><button class="btn p" id="sh-ok">Guardar</button><button class="btn" id="sh-no">Cancelar</button></div>`;
  $('#sheet').classList.add('on');
  const cerrar = () => $('#sheet').classList.remove('on');
  $('#sh-no').onclick = cerrar;
  $('#sh-ok').onclick = () => { if (onOk() !== false) { cerrar(); Store.guardar(); render(); } };
  const f = $('#sh-in input, #sh-in select'); if (f) setTimeout(() => f.focus(), 50);
}
/* deshacer: el día vuelve a como estaba antes del primer cambio a mano; si hay un asigna posterior para ese día, se aplica */
function deshacerManual(f) {
  const r = S.dias[f]; if (!r || r.origen !== 'manual' || !r.anterior) return;
  const ant = r.anterior, nuevo = { ...r };
  for (const k of ['codigo', 'override', 'difiere', 'origen', 'etiqueta', 'origenDetalle', 'milOrig']) { if (ant[k] === undefined || ant[k] === null || ant[k] === '') delete nuevo[k]; else nuevo[k] = ant[k]; }
  delete nuevo.anterior;
  if (!nuevo.codigo && !nuevo.origen) delete S.dias[f]; else S.dias[f] = nuevo;
  const yo = typeof normNom === 'function' ? normNom(S.perfil.nombre) : '';
  const fila = yo && ((S.residencia || {})[f] || []).find(([, n]) => normNom(n) === yo);
  if (fila && fila[0] !== (S.dias[f] || {}).codigo) aplicarAsigna({ [f]: { fecha: f, clave: fila[0] } }, new Set([f]), 'el semanal');
  S.cambios.push({ fecha: f, de: r.codigo, a: (S.dias[f] || {}).codigo || '', motivo: 'Deshecho', ts: Date.now() });
  Store.guardar(); render();
}
function setCodigo(fecha, codigo, motivo, quien, extra = {}) {
  const r = S.dias[fecha] = { ...(S.dias[fecha] || {}) };
  const antes = r.codigo || '';
  if (r.origen !== 'manual' || !r.anterior) r.anterior = { codigo: r.codigo, override: r.override, difiere: r.difiere, origen: r.origen, etiqueta: r.etiqueta, origenDetalle: r.origenDetalle, milOrig: r.milOrig };
  r.codigo = codigo; r.origen = 'manual'; r.override = null; r.difiere = false; r.etiqueta = extra.etiqueta || '';
  Object.assign(r, extra.campos || {});
  S.cambios.push({ fecha, de: antes, a: codigo, motivo, quien: quien || '', ts: Date.now() });
}
// códigos que van en el desplegable de "Cambiar", con su nombre entero
const OTROS_COD = [['DD','Descanso detraíble'],['DCA','Descanso compensatorio del año anterior'],['LZA','Licencia de libre disposición del año anterior'],['VAA','Vacaciones anteriores'],['JT','Jornada de transición'],['LT','Licencia de traslado'],...Object.entries(E.LICS).map(([c,v])=>[c,v[0]])].filter(([c]) => c !== 'DD').sort((a,b) => a[1].localeCompare(b[1],'es'));
const NOM_COD = Object.fromEntries([...OTROS_COD, ['DD','Descanso detraíble'], ['VA','Vacaciones'], ['LZ','Licencia de libre disposición'], ['DC','Descanso compensatorio'], ['F','Formación'], ['RM','Reconocimiento médico'], ['DESCANSO','Descanso']]);
function dlgCambiar() {
  const o = resolver(sel), letra = LETRA[parseISO(sel).getDay()], g = graficoPara(sel);
  const suger = Object.values(g.tareas).filter(t => t.dias.includes(letra)).map(t => t.clave).sort();
  const motivoDef = o.tipo === 'MIL' ? 'Pinchado en reserva' : o.tipo === 'DD' ? 'Pinchado en DD' : 'Programación';
  hoja(`<h3>Cambiar ${esc(fechaLarga(sel).toLowerCase())}</h3>
    <label class="f" for="cc">Clave o código (4 cifras, 7xxx/8xxx, Descanso, licencia o baja)</label>
    <input id="cc" type="text" value="${esc(o.codigo)}" autocomplete="off" autocapitalize="characters">
    <div class="picks" id="pk">${['Descanso','DD','VA','LZ','DC','F','RM'].map(c=>`<button data-c="${c}">${c}</button>`).join('')}</div>
    <label class="f" for="cl">Licencias y bajas</label><select id="cl"><option value="">Elegir…</option>${OTROS_COD.map(([c,n])=>`<option value="${esc(c)}">${esc(c)} · ${esc(n)}</option>`).join('')}</select>
    <p class="note">Tareas de ${letra} en el gráfico:</p><div class="picks" id="pk2">${suger.map(c=>`<button data-c="${c}">${c}</button>`).join('')}</div>
    <label class="f" for="cm">Motivo</label><select id="cm">${['Programación','Cambio con compañero','Pinchado en reserva','Pinchado en DD','Corrección','Otro'].map(m=>`<option ${m===motivoDef?'selected':''}>${m}</option>`).join('')}</select>
    <label class="f" for="cq">Compañero (si es un cambio)</label><input id="cq" type="text" autocomplete="off">
    <p class="note" id="cinfo"></p>`, () => {
      let c = $('#cc').value.trim().toUpperCase();
      if (c === 'DESCANSO' || c === 'DESC') c = 'LIBR';
      if (!/^(\d{4}|LIBR|DD|VAA?|V|JT|LZA?|DCA?|F|RM|LT)$/.test(c) && !E.LICS[c]) { $('#cinfo').innerHTML = '<span class="bad">Código no reconocido.</span>'; return false; }
      if (/^[0-6]\d{3}$|^9\d{3}$/.test(c) && !graficoPara(sel).tareas[c]) { if (!confirmInline()) return false; }
      setCodigo(sel, c, $('#cm').value, $('#cq').value.trim());
    });
  const info = () => { const c = $('#cc').value.trim().toUpperCase(), t = g.tareas[c]; $('#cinfo').textContent = t ? `${c}: ${t.pres}–${t.fin}, tarea de ${t.dias}` + (t.dias.includes(letra) ? '' : ` (ojo: hoy es ${letra})`) : NOM_COD[c] ? NOM_COD[c] : /^[78]\d{3}$/.test(c) ? `Reserva desde las ${c.slice(1,3)}:00, ${c.slice(3)} h` : ''; };
  $('#cc').oninput = info; info();
  $('#sh-in').querySelectorAll('.picks button').forEach(b => b.onclick = () => { $('#cc').value = b.dataset.c; $('#cl').value = ''; info(); });
  $('#cl').onchange = () => { if ($('#cl').value) { $('#cc').value = $('#cl').value; info(); } };
}
let avisoClave = false;
function confirmInline() { if (avisoClave) { avisoClave = false; return true; } $('#cinfo').innerHTML = '<span class="warn">Esa clave no está en el gráfico. Pulsa Guardar otra vez para ponerla igualmente.</span>'; avisoClave = true; return false; }

function dlgInicioCond() {
  const o = resolver(sel), s0 = o.tarea.segs.find(s => s.tipo === 'T');
  hoja(`<h3>Hora de inicio de conducción</h3><p class="note">Salida prevista del primer tren que conduces: ${esc(s0.dep)} (${esc(s0.tren)}). La conducción continuada cuenta desde aquí; la app te dice a qué hora se cumplen las 5:30.</p>
    <label class="f" for="ic">Hora real de salida del primer tren</label><div class="hrow"><input id="ic" type="time" value="${esc(o.rec.inicioCond||s0.dep)}"><button class="btn s" id="icq">Quitar</button></div>`, () => {
      const r = S.dias[sel] = { ...(S.dias[sel] || {}) };
      const v = $('#ic').value; r.inicioCond = v && v !== s0.dep ? v : null;
    });
  $('#icq').onclick = () => { $('#ic').value = ''; };
}
function dlgFinReal() {
  const o = resolver(sel), t = o.tarea, r0 = o.rec;
  const ult = t.segs[t.segs.length - 1].arr;
  const dejePrev = ((E.toMin(t.fin) - E.toMin(ult)) + 1440) % 1440; // normalmente 15 min (<<)
  const dejeIni = r0.deje ?? dejePrev;
  const llegIni = r0.llegadaReal || (r0.finReal ? E.fmt((E.toMin(r0.finReal) - dejeIni + 1440) % 1440) : ult);
  hoja(`<h3>Llegada del último tren</h3><p class="note">Llegada prevista ${esc(ult)} · fin previsto ${esc(t.fin)}. El deje se suma solo (${dejePrev} min); si un día es más, cámbialo abajo.</p>
    <label class="f" for="fr">Hora de llegada del último tren</label><div class="hrow"><input id="fr" type="time" value="${esc(llegIni)}"><button class="btn s" id="frq">Quitar</button></div>
    <label class="f" for="fd">Deje (minutos)</label><input id="fd" type="text" inputmode="numeric" value="${esc(String(dejeIni))}" autocomplete="off">
    <p class="note" id="frr"></p>
    <label class="f" for="fm">Motivo del retraso</label><input id="fm" type="text" value="${esc(r0.motivoRetraso||'')}" autocomplete="off">`, () => {
      const r = S.dias[sel] = { ...(S.dias[sel] || {}) };
      const v = $('#fr').value, d = Math.max(0, parseInt($('#fd').value, 10) || 0);
      if (!v) { r.finReal = null; r.llegadaReal = null; r.deje = null; }
      else { const fin = E.fmt((E.toMin(v) + d) % 1440); r.llegadaReal = v; r.deje = d !== dejePrev ? d : null; r.finReal = fin !== t.fin ? fin : null; if (!r.finReal && !r.deje && v === ult) r.llegadaReal = null; }
      r.motivoRetraso = $('#fm').value.trim();
    });
  const calc = () => { const v = $('#fr').value, d = Math.max(0, parseInt($('#fd').value, 10) || 0); $('#frr').innerHTML = v ? `Fin de turno: <b>${esc(E.fmt((E.toMin(v) + d) % 1440))}</b>` : 'Sin hora: se usa la prevista.'; };
  $('#fr').oninput = calc; $('#fd').oninput = calc; calc();
  $('#frq').onclick = () => { $('#fr').value = ''; calc(); };
}
function dlgNota() {
  const r = S.dias[sel] || {};
  hoja(`<h3>Nota del día</h3><label class="f" for="nt">Nota</label><textarea id="nt">${esc(r.nota||'')}</textarea>`, () => { S.dias[sel] = { ...(S.dias[sel]||{}), nota: $('#nt').value.trim() }; });
}

/* ---------- PDF ---------- */
let pdfLib = null;
function cargarPdfJs() {
  if (pdfLib) return pdfLib;
  pdfLib = new Promise((ok, ko) => {
    const a = document.createElement('script'); a.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    a.onload = () => { const b = document.createElement('script'); b.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; b.onload = () => ok(window.pdfjsLib); b.onerror = ko; document.head.appendChild(b); };
    a.onerror = ko; document.head.appendChild(a);
  });
  return pdfLib;
}
async function abrirPdf(file) {
  const lib = await cargarPdfJs();
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
}
async function textoPdf(doc, prog) {
  const P = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    P.push({ items: tc.items.map(it => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width })) });
    prog && prog(i / doc.numPages);
  }
  return P;
}
let logTxt = '';
const log = t => { logTxt += t + '\n'; const l = $('#log'); if (!l) return; l.hidden = false; l.textContent = logTxt; l.scrollTop = 1e9; };
const prog = p => { const e = $('#pr'); if (!e) return; e.hidden = false; e.firstElementChild.style.width = (p*100).toFixed(0) + '%'; };

async function importarMensual(file) {
  log('Leyendo ' + file.name + '…');
  const m = E.parseMensual(await textoPdf(await abrirPdf(file), prog));
  const fechas = Object.keys(m.dias).sort();
  if (!fechas.length) { log('No he encontrado días en este PDF. ¿Es un mensual (Notifica)?'); return; }
  if (m.nombre && !S.perfil.nombre) S.perfil.nombre = m.nombre;
  let n = 0, sal = 0, dif = 0;
  for (const f of fechas) {
    const d = m.dias[f], prev = S.dias[f] || {};
    if (prev.origen === 'manual') { sal++; continue; }
    let codigo = d.codigo, etiqueta = d.etiqueta;
    const rec = { ...prev, codigo, etiqueta, origen: 'mensual', override: null, difiere: false, origenDetalle: 'el mensual' };
    if (codigo === 'LIBR' && /detra/i.test(etiqueta)) { rec.codigo = 'DD'; rec.ddOrig = true; }
    if (/^[78]\d{3}$/.test(codigo)) rec.milOrig = codigo;
    const t = graficoPara(f).tareas[codigo];
    if (t && d.segs && E.difiere(t, d.segs)) {
      const ov = E.tareaDesdeMensual(d.segs, E.indiceTrenes(graficoPara(f), codigo));
      if (ov) {
        rec.override = ov; rec.difiere = true; dif++;
        const tg = t.segs.map(x=>x.tren).filter(x=>/\d/.test(x)), tm = ov.segs.map(x=>x.tren).filter(x=>/\d/.test(x));
        const qu = tg.filter(x=>!tm.includes(x)), pon = tm.filter(x=>!tg.includes(x));
        log(`${f} · ${codigo}: no coincide con el gráfico${t.pres!==ov.pres?` (presentación ${ov.pres} en vez de ${t.pres})`:''}${qu.length?`; en vez de ${qu.join(', ')} haces ${pon.join(', ')}`:''}. Uso el mensual.`);
      }
      else log(`${f} · ${codigo}: el mensual parece distinto del gráfico, pero no he podido leer el detalle. Revísalo.`);
    }
    S.dias[f] = rec; n++;
  }
  log(`Listo: ${n} días cargados del ${fechaCorta(fechas[0])} al ${fechaCorta(fechas[fechas.length-1])}. ${dif} distintos del gráfico. ${sal ? sal + ' días no se tocaron porque los cambiaste a mano.' : ''}`);
  const d0 = parseISO(fechas[0]); mes = { y: d0.getFullYear(), m: d0.getMonth() };
  Store.guardar(); renderDat();
}

/* ---------- copia de seguridad en archivo ---------- */
function datosCopia() { return { app: 'turnos-gijon', v: 1, fecha: new Date().toISOString(), version: VERSION, perfil: S.perfil, dias: S.dias, cambios: S.cambios, contactos: S.contactos || {}, residencia: S.residencia || {}, semanalesVistos: S.semanalesVistos || [], graficos: (S.graficos || []).filter(g => !g.base) }; }
const bkMsg = t => { const m = $('#bkmsg'); if (m) m.textContent = t; };
async function descargarCopia() {
  const hoy = iso(new Date()), name = `turnos-copia-${hoy}.json`, txt = JSON.stringify(datosCopia());
  const blob = new Blob([txt], { type: 'application/json' });
  const hecho = () => { S.perfil = { ...S.perfil, ultimaCopia: Date.now() }; Store.guardar(); renderDat(); bkMsg(`Copia guardada (${name}).`); };
  if (!SOLO) {
    const dl = await claude.use('downloads').catch(() => null);
    if (!dl) return bkMsg('Este visor no permite descargar archivos.');
    try { await dl.save({ filename: name, data: blob }); hecho(); } catch (e) { bkMsg('No se descargó la copia' + (e && e.code ? ` (${e.code})` : '') + '.'); }
    return;
  }
  try {
    const file = new File([txt], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Copia de mis turnos' }); hecho(); return; }
  } catch (e) { if (e && e.name === 'AbortError') return bkMsg('No se guardó la copia.'); }
  const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  hecho();
}
async function cargarCopia(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { return bkMsg('Ese archivo no es una copia de la app.'); }
  if (!d || !d.dias || typeof d.dias !== 'object') return bkMsg('Ese archivo no es una copia de la app.');
  const n = Object.keys(d.dias).length;
  hoja(`<h3>Cargar copia</h3><p>Copia del ${esc(d.fecha ? fechaCorta(d.fecha.slice(0, 10)) : '¿?')} con ${n} días. Sustituye tus días, cambios y perfil actuales por los de la copia.</p>`, () => {
    S.perfil = { ...S.perfil, ...(d.perfil || {}) }; S.dias = d.dias; S.cambios = d.cambios || [];
    if (d.contactos) S.contactos = d.contactos; if (d.residencia) S.residencia = d.residencia; if (d.semanalesVistos) S.semanalesVistos = d.semanalesVistos;
    const vig = new Set((S.graficos || []).map(g => resDe(g) + g.vigor)); let ng = 0; for (const g of d.graficos || []) if (g && g.vigor && g.tareas && !vig.has(resDe(g) + g.vigor)) { S.graficos.push(g); ng++; } if (ng) Store.guardar(['graficos']);
    if (S.perfil.tema !== undefined) aplicarTema(S.perfil.tema); if (S.perfil.cristal !== undefined) aplicarCristal(S.perfil.cristal); aplicarDiseno();
  });
  const ok = $('#sh-ok'); if (ok) ok.textContent = 'Cargar copia';
}

/* ---------- anual ("Desarrollo anual"): solo rellena días sin datos ---------- */
const MESES_AN = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
function parseAnual(pages) {
  const items = pages.flatMap(p => p.items).filter(it => it.s && it.s.trim());
  const txt = items.map(i => i.s).join(' ');
  const ya = /A[ñn]o\s*:\s*(\d{4})/i.exec(txt); if (!ya) return null;
  const anio = +ya[1];
  const nom = /DESARROLLO ANUAL DE:\s*([A-ZÁÉÍÓÚÑ ,.]+?)\s+MATR/i.exec(txt);
  const ley = k => { const m = new RegExp('Total d[ií]as de ' + k + '\\s*(\\d+)', 'i').exec(txt); return m ? +m[1] : null; };
  // filas por altura
  const filas = [];
  for (const it of items.slice().sort((a, b) => b.y - a.y)) {
    const f = filas.find(r => Math.abs(r.y - it.y) < 3); if (f) f.it.push(it); else filas.push({ y: it.y, it: [it] });
  }
  filas.forEach(r => r.it.sort((a, b) => a.x - b.x));
  const dias = {}; let y = anio, mesPrev = -1;
  for (let i = 0; i < filas.length; i++) {
    const r = filas[i], m = MESES_AN.indexOf(r.it[0].s.trim().toUpperCase());
    if (m < 0) continue;
    if (m <= mesPrev) y++; mesPrev = m;
    // números de día (pueden venir juntos en un trozo)
    const cols = [];
    for (const it of r.it.slice(1)) { const ns = it.s.trim().split(/\s+/).filter(x => /^\d\d$/.test(x)); const w = it.w / Math.max(ns.length, 1); ns.forEach((n, k) => cols.push({ d: +n, c: it.x + w * (k + .5) })); }
    const cod = filas[i + 1]; if (!cod || !cols.length) continue;
    const toks = [];
    for (const it of cod.it) { const ts = it.s.replace(/\s+/g, ' ').trim().match(/RMTC|\d{4}|DD|VB|[A-Z]+/g) || []; const w = it.w / Math.max(ts.length, 1); ts.forEach((t, k) => toks.push({ t, c: it.x + w * (k + .5) })); }
    for (const tk of toks) {
      let best = null; for (const c of cols) if (!best || Math.abs(c.c - tk.c) < Math.abs(best.c - tk.c)) best = c;
      if (best) dias[`${y}-${pad(m + 1)}-${pad(best.d)}`] = tk.t;
    }
  }
  return { anio, nombre: nom ? nom[1].trim() : '', dias, leyenda: { trabajo: ley('trabajo'), descanso: ley('descanso'), vacaciones: ley('vacaciones') } };
}
// en un ciclo de 3 DD con solo 2, el tercero se pinchó: el de al lado que deja una racha de trabajo más larga (semana de 6)
function ddPinchadosAnual(dias) {
  const trab = c => c && !/^(D|DD|VB)$/.test(c);
  const racha = f => { let n = 0; for (let d = f; trab(dias[d]); d = addDays(d, -1)) n++; for (let d = addDays(f, 1); trab(dias[d]); d = addDays(d, 1)) n++; return n; };
  const out = [], fs = Object.keys(dias).sort();
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i]; if (dias[f] !== 'DD' || dias[addDays(f, -1)] === 'DD') continue;
    let n = 0; while (dias[addDays(f, n)] === 'DD') n++;
    if (n !== 2) continue;
    const a = addDays(f, -1), b = addDays(f, 2), ra = trab(dias[a]) ? racha(a) : 0, rb = trab(dias[b]) ? racha(b) : 0;
    if (ra !== rb && Math.max(ra, rb) >= 6) out.push(ra > rb ? a : b);
  }
  return out;
}
async function importarAnual(file) {
  log('Leyendo anual ' + file.name + '…');
  const a = parseAnual(await textoPdf(await abrirPdf(file), prog));
  const fechas = a ? Object.keys(a.dias).sort() : [];
  if (!fechas.length) { log('No he reconocido el anual (falta "Año :" o los meses).'); return; }
  if (a.nombre && S.perfil.nombre && normNom(a.nombre) !== normNom(S.perfil.nombre)) log(`Ojo: este anual es de ${a.nombre}, y en tu perfil pone ${S.perfil.nombre}.`);
  if (a.nombre && !S.perfil.nombre) S.perfil.nombre = a.nombre.toUpperCase();
  // comprobación con la leyenda (solo el año, sin el enero siguiente)
  const c = { trabajo: 0, descanso: 0, vacaciones: 0 };
  for (const f of fechas) if (f.startsWith(String(a.anio))) { const t = a.dias[f]; if (t === 'D' || t === 'DD') c.descanso++; else if (t === 'VB') c.vacaciones++; else c.trabajo++; }
  const L = a.leyenda, ok = ['trabajo', 'descanso', 'vacaciones'].every(k => L[k] == null || L[k] === c[k]);
  log(ok ? `Leído bien: ${c.trabajo} días de trabajo, ${c.descanso} de descanso y ${c.vacaciones} de vacaciones, igual que la leyenda.` : `Ojo, no cuadra con la leyenda: leo ${c.trabajo}/${c.descanso}/${c.vacaciones} (trabajo/descanso/vacaciones) y la leyenda dice ${L.trabajo}/${L.descanso}/${L.vacaciones}. Revisa algunos días.`);
  const pinch = new Set(ddPinchadosAnual(a.dias));
  let n = 0, sal = 0;
  for (const f of fechas) {
    const prev = S.dias[f] || {}, t = a.dias[f];
    if (prev.codigo && prev.origen && prev.origen !== 'anual') { S.dias[f] = { ...prev, anual: t }; sal++; continue; } // manda lo que ya hay (mensual, asigna, a mano)
    const rec = { ...prev, anual: t, origen: 'anual', origenDetalle: 'el anual', override: null, difiere: false, etiqueta: '' };
    delete rec.ddOrig; delete rec.milOrig;
    if (t === 'D') { rec.codigo = 'LIBR'; rec.etiqueta = 'Descanso'; }
    else if (t === 'DD') { rec.codigo = 'DD'; rec.ddOrig = true; }
    else if (t === 'VB') rec.codigo = 'VA';
    else if (t === 'RMTC') rec.codigo = 'RM';
    else rec.codigo = t;
    if (/^[78]\d{3}$/.test(rec.codigo)) rec.milOrig = rec.codigo;
    if (pinch.has(f)) { rec.ddOrig = true; log(`${fechaCorta(f)}: ${t} es un DD pinchado (al ciclo le falta un DD).`); }
    S.dias[f] = rec; n++;
  }
  log(`Listo: ${n} días cargados del anual ${a.anio}${sal ? `; en ${sal} ya tenías datos del mensual, el semanal o a mano y no los cambio (sí apunto lo del anual para contar los 215)` : ''}.`);
  Store.guardar(); renderDat();
}

async function importarGrafico(file) {
  log('Leyendo gráfico ' + file.name + '…');
  const g = E.parseGrafico(await textoPdf(await abrirPdf(file), prog));
  const n = Object.keys(g.tareas).length;
  if (!n || !g.vigor) { log('No he reconocido el gráfico (sin tareas o sin fecha de entrada en vigor).'); return; }
  g.avisos.forEach(a => log('Aviso: ' + a));
  const res = miRes(), otra = RESIDENCIAS.find(([k, n]) => k !== res && new RegExp('^\\s*' + n.replace(/[óÓ]/g, '[oó]') + '\\b', 'i').test(g.titulo || ''));
  if (otra) log(`Ojo: el título dice "${g.titulo}", que parece de ${otra[1]}, y tu residencia es ${resNom()}. Lo guardo como de ${resNom()}; si no es tuyo, cambia la residencia en tu perfil, vuelve a cargarlo y quita este.`);
  S.graficos = S.graficos.filter(x => !(x.vigor === g.vigor && resDe(x) === res));
  S.graficos.push({ vigor: g.vigor, titulo: g.titulo, tareas: g.tareas, residencia: res, compartido: Store.puedeCompartir });
  log(`Gráfico de ${resNom()} en vigor desde ${g.vigor.split('-').reverse().join('/')}: ${n} tareas.${Store.puedeCompartir ? ' Lo verán todos los que usen la app.' : ' Solo lo ves tú.'}`);
  const ok = revisarDifiere(); if (ok) log(`${ok} días que salían como distintos del gráfico ya coinciden con este.`);
  Store.guardar(ok ? ['graficos', 'estado'] : ['graficos']);
  if (Store.puedeCompartir) publicarGraficos().catch(e => log('No se pudo enviar el gráfico a los compañeros (' + (e && (e.code || e.message) || 'error') + ').')); renderDat();
}

async function importarAsigna(file) {
  if (!S.perfil.nombre) { log('Pon primero tu nombre en el perfil, tal como sale en los asignas, para encontrar tu fila.'); return; }
  const sample = await claude.use('sample').catch(() => null);
  if (!sample) { log('La lectura de asignas escaneados necesita a Claude y no está disponible aquí. Puedes poner la clave del día a mano con "Cambiar turno".'); return; }
  const imgs = [];
  const doc = await abrirPdf(file);
  log(`Asigna de ${doc.numPages} páginas. Preparando imágenes…`);
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), vp = p.getViewport({ scale: 2 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    imgs.push(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)));
    prog(i / doc.numPages * 0.3);
  }
  let lim = 3;
  try { const L = await sample.limits(); if (L && L.images === false) { log('Aquí no se pueden enviar imágenes a Claude. Pon la clave a mano con "Cambiar turno".'); return; } if (L && typeof L.maxImages === 'number') lim = Math.max(1, Math.min(4, L.maxImages)); } catch {}
  // v2.79: una página por petición (con varias, Claude se saltaba páginas enteras); 3 a la vez y, si una
  // página vuelve sin filas, se repite una vez
  lim = 1;
  const encontrados = {}, fechasVistas = new Set(), todas = [], vacias = [];
  const leerPag = async (i, intento) => {
    const lote = imgs.slice(i, i + lim);
    log(`Leyendo página ${i+1}${intento ? ' (otra vez)' : ''}…`);
    const prompt = `Son páginas escaneadas de una "Asignación de fecha" de Renfe (residencia Gijón). Cada página tiene arriba "Asignación de fecha DD-MM-YYYY" y filas: a la izquierda la clave (4 cifras), encima de la barra el nombre del maquinista y un número de teléfono de 6 cifras. El eje superior va de 00 a 24 h. En cada fila hay trayectos: número de tren encima de la barra (V delante = viaje de viajero, también dibujado con trama xxxx), siglas de estación en los extremos (GB, OV, LA, EB, PR, AV, CU, CA) y debajo los minutos; la hora se deduce por la posición en el eje. La primera cifra de minutos es la presentación y la última la finalización. AC = actividad complementaria (rayado), SC = reserva (línea de barras inclinadas).
Busca SOLO la fila de: nombre "${S.perfil.nombre}" (el orden de nombre y apellidos puede variar).
Responde únicamente JSON: {"fechas":["YYYY-MM-DD", ...todas las fechas de cabecera de estas páginas], "filas":[{"fecha":"YYYY-MM-DD","clave":"3345","presentacion":"HH:MM","finalizacion":"HH:MM","trayectos":[{"tipo":"T|V|AC|SC","tren":"70220","orig":"GB","dest":"AV","salida":"HH:MM","llegada":"HH:MM"}]}]}. Si la persona no aparece en estas páginas, "filas" va vacío.
Además, en "todas" pon TODAS las filas asignadas de estas páginas (de todos los maquinistas, también la suya), con su horario y trayectos leídos igual que arriba: [{"fecha":"YYYY-MM-DD","clave":"3345","nombre":"APELLIDOS, NOMBRE","telefono":"912345","presentacion":"HH:MM","finalizacion":"HH:MM","trayectos":[{"tipo":"T|V|AC|SC","tren":"70220","orig":"GB","dest":"AV","salida":"HH:MM","llegada":"HH:MM"}]}]. Omite las filas sin nombre (claves sin asignar). Respuesta completa: {"fechas":[...],"filas":[...],"todas":[...]}. No inventes datos; si un número no se lee, pon "?".`;
    try {
      const res = await sample.json(prompt, { images: lote, modelTier: 'complex' });
      if (!(res.todas || []).length && !intento) return leerPag(i, 1);
      if (!(res.todas || []).length) vacias.push(i + 1);
      (res.fechas || []).forEach(f => fechasVistas.add(f));
      for (const fl of (res.filas || [])) if (fl && fl.fecha && fl.clave) encontrados[fl.fecha] = fl;
      for (const fl of (res.todas || [])) if (fl && fl.fecha && fl.clave && fl.nombre) {
        const ok = /^\d\d:\d\d$/.test(fl.presentacion || '') && /^\d\d:\d\d$/.test(fl.finalizacion || '') && Array.isArray(fl.trayectos) && !JSON.stringify(fl.trayectos).includes('?');
        const ov = ok ? { pres: fl.presentacion, fin: fl.finalizacion, segs: fl.trayectos.map(x => ({ tipo: x.tipo, tren: String(x.tren || '').replace(/^V/, ''), orig: x.orig, dest: x.dest, dep: x.salida, arr: x.llegada })) } : null;
        const t = graficoPara(fl.fecha).tareas[String(fl.clave)];
        const igual = ov && t && E.horasDe(t).join() === E.horasDe(ov).join();
        todas.push({ fecha: fl.fecha, clave: String(fl.clave), nombre: String(fl.nombre), telefono: /^0*$/.test(String(fl.telefono || '')) ? '' : String(fl.telefono), ...(ov && !igual ? { ov } : {}) });
      }
    } catch (e) {
      if (!intento && !(e && (e.code === 'not_granted'))) { await new Promise(r => setTimeout(r, 1500)); return leerPag(i, 1); }
      log(`No he podido leer la página ${i+1} (` + (e && (e.code || e.message) || 'error') + ').'); vacias.push(i + 1);
      if (e && e.code === 'not_granted') throw e;
    }
    hechas++; prog(0.3 + hechas / imgs.length * 0.7);
  };
  let hechas = 0, sig = 0;
  try { await Promise.all([0, 1, 2].map(async () => { while (sig < imgs.length) { const i = sig++; await leerPag(i, 0); } })); } catch { return; }
  if (vacias.length) log(`Ojo: no he sacado ninguna fila de la${vacias.length > 1 ? 's páginas' : ' página'} ${vacias.join(', ')}. Si faltan compañeros en Residencia, vuelve a cargar el semanal o pásamelo por el chat.`);
  const porDia = {}; for (const fl of todas) porDia[fl.fecha] = (porDia[fl.fecha] || 0) + 1;
  log('Filas leídas por día: ' + [...fechasVistas].sort().map(f => f.slice(8,10) + '/' + f.slice(5,7) + ' ' + (porDia[f] || 0)).join(' · '));
  aplicarAsigna(encontrados, fechasVistas, 'el asigna');
  guardarContactos(todas); guardarResidencia(todas);
  if (todas.length) publicarSemanal(file.name, [...fechasVistas].sort(), todas).catch(e => log('No se pudo dejar el semanal para los compañeros (' + (e && (e.code || e.message) || 'error') + ').'));
}

function aplicarAsigna(encontrados, fechasVistas, det) {
  let n = 0;
  for (const f of Object.keys(encontrados).sort()) {
    const fl = encontrados[f], prev = S.dias[f] || {};
    if (prev.origen === 'manual') { log(`${f}: lo cambiaste tú a mano (${prev.codigo}); no lo toco. El asigna dice ${fl.clave}.`); continue; }
    const rec = { ...prev, codigo: String(fl.clave), origen: 'asigna', origenDetalle: det, override: null, difiere: false };
    if (prev.milOrig && !/^[78]\d{3}$/.test(rec.codigo)) S.cambios.push({ fecha: f, de: prev.milOrig, a: rec.codigo, motivo: 'Pinchado en reserva (asigna)', ts: Date.now() });
    const t = graficoPara(f).tareas[rec.codigo];
    if (t && fl.ov && fl.ov.pres && Array.isArray(fl.ov.segs)) {
      const ov = { pres: fl.ov.pres, fin: fl.ov.fin, segs: fl.ov.segs.map(x => ({ nota: '', encender: false, ...x })), origen: 'asigna' };
      if (E.horasDe(t).join() !== E.horasDe(ov).join()) { rec.override = ov; rec.difiere = true; log(`${f} · ${rec.codigo}: el asigna no coincide con el gráfico; uso el asigna.`); }
    } else if (t && Array.isArray(fl.trayectos) && fl.trayectos.length && !fl.trayectos.some(x => /\?/.test(JSON.stringify(x)))) {
      const ov = { pres: fl.presentacion, fin: fl.finalizacion, segs: fl.trayectos.map(x => ({ tipo: x.tipo, tren: String(x.tren||'').replace(/^V/,''), orig: x.orig, dest: x.dest, dep: x.salida, arr: x.llegada, nota: '', encender: false })), origen: 'asigna' };
      const a = E.horasDe(t).join(), b = E.horasDe(ov).join();
      if (a !== b) { rec.override = ov; rec.difiere = true; log(`${f} · ${rec.codigo}: el asigna no coincide con el gráfico; uso el asigna.`); }
    }
    S.dias[f] = rec; n++;
    log(`${f}: ${rec.codigo}`);
  }
  // reservas 7mil sin fila en el asigna: libradas
  for (const f of fechasVistas) {
    const r = S.dias[f];
    if (r && r.milOrig && !encontrados[f] && r.origen !== 'manual' && /^[78]\d{3}$/.test(r.codigo)) { r.milEstado = 'librado'; log(`${f}: no apareces en el asigna, el ${r.milOrig} queda librado.`); }
  }
  log(`Listo: ${n} días actualizados desde ${det}.`);
  Store.guardar(); if (vista === 'dat') renderDat(); else render();
  return n;
}
/*SEMANAL*/
/*CUADROS*/

/* ---------- eventos ---------- */
let ultTap = 0;
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.v && t.parentElement.classList.contains('tabs')) {
    if (t.dataset.v === vista) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } // tocar la pestaña en la que ya estás → arriba del todo
    vista = t.dataset.v; render(); return;
  }
  if (t.classList.contains('d') && t.dataset.f) {
    const f = t.dataset.f, now = Date.now();
    if (f === sel && now - ultTap < 400) { vista = 'dia'; render(); window.scrollTo(0,0); ultTap = 0; return; }
    ultTap = now; sel = f; renderCal(); renderPrevia(); const pv = $('#previa .previa'); if (pv) { const r = pv.getBoundingClientRect(); if (r.top > innerHeight - 140) pv.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'end' }); } return;
  }
  if (t.dataset.a === 'verdia') { vista = 'dia'; render(); window.scrollTo(0,0); return; }
  const a = t.dataset.a;
  if (a === 'cambiar') dlgCambiar();
  if (a === 'residencia') dlgResidencia();
  if (a === 'consulta') dlgConsulta($('#qcl').value, $('#qfe').value || sel);
  if (a === 'diseno') { S.perfil = { ...S.perfil, diseno: t.dataset.v }; aplicarDiseno(); Store.guardar(); render(); return; }
  if (a === 'cristal') { S.perfil = { ...S.perfil, cristal: S.perfil.cristal === false }; aplicarCristal(S.perfil.cristal); Store.guardar(); render(); }
  if (a === 'tema') { S.perfil = { ...S.perfil, tema: S.perfil.tema === 'pastel' ? '' : 'pastel' }; aplicarTema(S.perfil.tema); Store.guardar(); render(); }
  if (a === 'finreal') dlgFinReal();
  if (a === 'iniciocond') dlgInicioCond();
  if (a === 'nota') dlgNota();
  if (a === 'librado' || a === 'trabajado') { S.dias[sel] = { ...S.dias[sel], milEstado: a }; Store.guardar(); render(); }
  if (a === 'milauto') { const r = { ...S.dias[sel] }; delete r.milEstado; S.dias[sel] = r; Store.guardar(); render(); }
  if (a === 'deshacer') deshacerManual(sel);
  if (a === 'perfil') { const grpViejo = S.perfil.grupo || ''; S.perfil = { ...S.perfil, nombre: $('#pnom').value.trim().toUpperCase(), matricula: $('#pmat').value.trim(), telefono: $('#ptel').value.trim(), residencia: $('#pres').value, ...($('#pgrp') ? { grupo: $('#pgrp').value.trim() } : {}) }; if (SOLO && S.perfil.grupo && miRes() === 'GIJON') setTimeout(() => recibirSemanal(true), 50); if (S.perfil.grupo && S.perfil.grupo !== grpViejo) cambioGrupo(grpViejo); calcDescansos(); Store.guardar(); render(); }
  if (a === 'reenviar') { logTxt = ''; reenviarSemanal().catch(e => log('No se pudo reenviar (' + (e && (e.code || e.message) || 'error') + ').')); }
  if (a === 'semanal') { logTxt = ''; recibirSemanal(false); }
  if (a === 'compartir') togglCompartir();
  if (a === 'borrag') { S.graficos = S.graficos.filter(g => !(g.vigor === t.dataset.v && resDe(g) === miRes())); revisarDifiere(); Store.guardar(['graficos', 'estado']); if (Store.puedeCompartir) publicarGraficos().catch(() => {}); render(); }
  if (a === 'bkdesc') descargarCopia();
  if (a === 'borrar') { hoja('<h3>Borrar mis días</h3><p>Se borran todos los días, cambios y notas. Los gráficos se quedan. No se puede deshacer.</p>', () => { S.dias = {}; S.cambios = []; }); const ok = $('#sh-ok'); ok.textContent = 'Borrar todo'; ok.className = 'btn rojo'; }
});
$('#prev').onclick = () => nav(-1); $('#next').onclick = () => nav(1);
function nav(d) {
  if (vista === 'dia') { sel = addDays(sel, d); const x = parseISO(sel); mes = { y: x.getFullYear(), m: x.getMonth() }; }
  else if (vista === 'res') mes = { y: mes.y + d, m: mes.m };
  else { const x = new Date(mes.y, mes.m + d, 1); mes = { y: x.getFullYear(), m: x.getMonth() }; }
  render();
}
$('#hoy').onclick = () => { const d = new Date(); mes = { y: d.getFullYear(), m: d.getMonth() }; sel = iso(d); render(); };
document.addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  if (e.target.id === 'f-bk') { cargarCopia(f).finally(() => { e.target.value = ''; }); return; }
  const fn = { 'f-anu': importarAnual, 'f-men': importarMensual, 'f-asg': importarAsigna, 'f-gra': importarGrafico }[e.target.id];
  if (fn) { logTxt = ''; $('#log') && ($('#log').textContent = ''); fn(f).catch(err => log('Error: ' + (err && err.message || err))).finally(() => { e.target.value = ''; }); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#sheet').classList.remove('on'); if (vista !== 'dat' && !$('#sheet').classList.contains('on') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'ArrowRight') nav(1); } });
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').classList.remove('on'); });
/* línea de "ahora" en la vista del día: baja a medida que avanza el turno */
function marcarAhora() {
  const ul = $('#v-dia .segs'); if (!ul) return;
  const old = ul.querySelector('.ahora'); if (old) old.remove();
  const inf = $('#v-dia .ahorainf'); if (inf) inf.remove();
  ul.querySelectorAll('li.pas').forEach(li => li.classList.remove('pas'));
  const ini = parseISO(ul.dataset.f); const [hh, mm] = ul.dataset.p.split(':').map(Number); ini.setHours(hh, mm, 0, 0);
  const now = (Date.now() - ini) / 60000;
  const L = [...ul.querySelectorAll('li[data-t]')], P = [];
  L.forEach(li => { const t0 = +li.dataset.t, y0 = li.offsetTop; P.push([t0, y0]); if (li.dataset.a != null) P.push([+li.dataset.a, y0 + li.offsetHeight]); });
  const fin = P[P.length - 1][0];
  if (!(now >= 0 && now <= fin)) return;
  let i = 0; while (i < P.length - 2 && P[i + 1][0] <= now) i++;
  const [t1, y1] = P[i], [t2, y2] = P[i + 1], top = t2 > t1 ? y1 + (now - t1) / (t2 - t1) * (y2 - y1) : y1;
  L.forEach(li => { const end = li.dataset.a != null ? +li.dataset.a : +li.dataset.t; if (end < now && li !== L[L.length - 1] && li !== L[0]) li.classList.add('pas'); });
  const q = Math.round(fin - now), d = document.createElement('div');
  d.className = 'ahora'; d.style.top = top + 'px';
  ul.appendChild(d);
  const p = document.createElement('p'); p.className = 'ahorainf';
  p.textContent = `Ahora ${E.fmt(E.toMin(ul.dataset.p) + Math.floor(now))} · quedan ${E.dur(q)}`;
  ul.before(p);
}
setInterval(() => { if (vista === 'dia' && !document.hidden) marcarAhora(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && vista === 'dia') marcarAhora(); });
/*EXPORT*/
window.__T = { S, Ruta, E, publicarSemanal, recibirSemanal, cifrarGrupo, descifrarGrupo, iniciarCuadros, subirCuadro, recibirCuadros, eventoDe, icsTxt, eventosRango, resolver, statsAnio, avisosDD, importarMensualItems: null, Store, setVista: v => { vista = v; render(); }, setSel: f => { sel = f; const x = parseISO(f); mes = { y: x.getFullYear(), m: x.getMonth() }; render(); } };
/* diseño V1 (el de siempre) o V2 (casillas tipo ficha), en las dos apps (V1 por defecto) */
const esV2 = () => S.perfil.diseno === 'v2';
function aplicarDiseno() {
  if (esV2()) document.documentElement.dataset.v2 = '1'; else delete document.documentElement.dataset.v2;
  try { localStorage.setItem('turnos-diseno', S.perfil.diseno || 'v1'); } catch {}
}
function aplicarCristal(on) {
  if (on === false) delete document.documentElement.dataset.glass; else document.documentElement.dataset.glass = '1';
  try { localStorage.setItem('turnos-cristal', on === false ? '0' : '1'); } catch {}
}
function aplicarTema(t) {
  if (t === 'pastel') document.documentElement.dataset.tema = 'pastel'; else delete document.documentElement.dataset.tema;
  if (t === 'pastel') document.documentElement.dataset.p2 = '1'; else delete document.documentElement.dataset.p2;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'pastel' ? '#c9b9df' : '#3b1235';
  try { localStorage.setItem('turnos-tema', t || ''); } catch {}
}
try { aplicarTema(localStorage.getItem('turnos-tema') || ''); aplicarCristal(localStorage.getItem('turnos-cristal') !== '0'); if (localStorage.getItem('turnos-diseno') === 'v2') document.documentElement.dataset.v2 = '1'; } catch {}
Store.init().then(() => { if (S.perfil.tema !== undefined) aplicarTema(S.perfil.tema); if (S.perfil.cristal !== undefined) aplicarCristal(S.perfil.cristal); aplicarDiseno(); render(); if (SOLO && S.perfil.grupo && miRes() === 'GIJON') recibirSemanal(true); iniciarCuadros(); });
}

/* ---------- animaciones (v2.78, estilo B) ---------- */
(function(){
  const H=document.documentElement, q=s=>document.querySelector(s);
  H.dataset.anim='b';
  let dir=0;
  addEventListener('click',e=>{const b=e.target.closest('#prev,#next');if(b)dir=b.id==='next'?1:-1;},true);
  // rebote al tocar
  addEventListener('pointerdown',e=>{const t=e.target.closest('.d:not(.out),.btn,.tabs button,.ib,.picks button');if(!t)return;t.classList.remove('tap');void t.offsetWidth;t.classList.add('tap');setTimeout(()=>t.classList.remove('tap'),450);},true);
  function replay(d){const c=q('#cal');if(!c)return;c.style.setProperty('--dir',d);
    [...c.children].forEach((el,k)=>{const r=Math.floor(k/7),col=k%7;el.style.setProperty('--i',H.dataset.anim==='b'?r+col:k);});
    c.classList.remove('entra');void c.offsetWidth;c.classList.add('entra');
    // v2.81: quitar la clase al acabar; si no, cada vez que se repinta el mes (al tocar un día) se repetía la cascada entera
    clearTimeout(replay.t);replay.t=setTimeout(()=>c.classList.remove('entra'),1400);}
  let ultimoMes='';
  new MutationObserver(()=>{const t=(q('.top h1')||{}).textContent||'';const cambia=t!==ultimoMes;ultimoMes=t;if(cambia){replay(dir);dir=0;}else{const c=q('#cal');clearTimeout(replay.t);c.classList.remove('entra');const d=c.querySelector('.d.sel');if(d){d.classList.add('pop');setTimeout(()=>d.classList.remove('pop'),500);}}}).observe(q('#cal'),{childList:true});
  new MutationObserver(()=>{const p=q('#previa .previa');if(p){p.classList.remove('entra');void p.offsetWidth;p.classList.add('entra');}}).observe(q('#previa'),{childList:true});
  document.querySelectorAll('.view').forEach(v=>new MutationObserver(()=>{if(v.classList.contains('on')&&!v.dataset.was){v.classList.remove('entra');void v.offsetWidth;v.classList.add('entra');}v.dataset.was=v.classList.contains('on')?'1':'';}).observe(v,{attributes:true,attributeFilter:['class']}));
})();
/* rebote al llegar arriba o abajo (sustituye al de iOS, que mueve también la cabecera) */
(function(){
  const M=document.querySelector('main'); if(!M) return;
  const SPRING='transform .55s cubic-bezier(.34,1.56,.64,1)';
  const red=matchMedia('(prefers-reduced-motion: reduce)');
  const fin=()=>innerHeight+scrollY>=document.documentElement.scrollHeight-1;
  let y0=null, base=0, tirando=0, tocando=false;
  const goma=d=>Math.sign(d)*90*(1-Math.exp(-Math.abs(d)/260));
  addEventListener('touchstart',e=>{ if(red.matches||e.touches.length>1||e.target.closest('.sheet'))return; tocando=true; y0=e.touches[0].clientY; base=null; tirando=0; M.style.transition='none'; },{passive:true});
  addEventListener('touchmove',e=>{ if(y0===null)return; const y=e.touches[0].clientY;
    const arriba=scrollY<=0&&y>y0, abajo=fin()&&y<y0;
    if(!arriba&&!abajo){ if(tirando){tirando=0;M.style.transform='';} y0=y; return; }
    if(base===null) base=y; tirando=goma(y-base); M.style.transform=`translateY(${tirando}px)`; },{passive:true});
  const suelta=()=>{ tocando=false; y0=null; if(tirando){ M.style.transition=SPRING; M.style.transform=''; tirando=0; } };
  addEventListener('touchend',suelta,{passive:true}); addEventListener('touchcancel',suelta,{passive:true});
  // con impulso: si el desplazamiento llega al borde con velocidad, un pequeño rebote
  let ly=scrollY, lt=performance.now(), v=0;
  addEventListener('scroll',()=>{ const t=performance.now(), dt=Math.max(1,t-lt); v=(scrollY-ly)/dt; ly=scrollY; lt=t;
    if(tocando||red.matches||Math.abs(v)<0.8) return;
    const borde=(v<0&&scrollY<=0)?1:(v>0&&fin())?-1:0; if(!borde) return;
    const a=Math.min(22,Math.abs(v)*9)*borde; v=0;
    M.animate([{transform:'translateY(0)'},{transform:`translateY(${a}px)`,offset:.35},{transform:'translateY(0)'}],{duration:520,easing:'cubic-bezier(.34,1.3,.64,1)'});
  },{passive:true});
})();
