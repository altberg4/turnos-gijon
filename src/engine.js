/* Motor de turnos: parsers de PDF (a partir de items de texto de pdf.js) y cálculos. */
const Engine = (() => {
  const ST = ['GB','OV','LA','EB','PR','AV','CU','CA','SE','RI','TR','SO','CV','PD','NA','IN','LL'];
  const ST_NAME = {GB:'Gijón',OV:'Oviedo',LA:'Laviana',EB:'El Berrón',PR:'Pravia',AV:'Avilés',CU:'Cudillero',CA:'Candás',SE:'San Esteban',RI:'Ribadeo',TR:'Trubia',SO:'Soto de Luiña',CV:'Cadavedo',PD:'Pola de Siero',NA:'Nava',IN:'Infiesto',LL:'Llanes'};
  const toMin = s => { const [h,m] = s.split(':').map(Number); return h*60+m; };
  const fmt = m => { m = ((Math.round(m)%1440)+1440)%1440; return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); };
  const dur = m => { const s = m<0?'-':''; m=Math.abs(Math.round(m)); return s+Math.floor(m/60)+':'+String(m%60).padStart(2,'0'); };
  // tiempo relativo a la presentación (para turnos que pasan de medianoche)
  const rel = (t, base) => { let d = t - base; while (d < -60) d += 1440; return base + d; };

  // licencias y bajas (lista de Alvaro, 13/12/2026): código → [nombre, cuenta como trabajado si no hay anual]
  const LICS = { ACC:['Accidente',1], ENF:['Enfermo',1], DLA:['Descanso libre acuerdo',1], FS:['Formación sindical',1], HU:['Huelga',1], LF:['Licencia por fallecimiento',1], LM:['Licencia por matrimonio',1], LN:['Licencia por nacimiento',1], LS:['Licencia sindical',1], 'P/M':['Paternidad/maternidad',1], SA:['Sin asignar',1] };
  const LIMITE_CONDUCCION = 330, LIMITE_JORNADA = 433, MIN_REFRIGERIO = 45;

  /* ---------- Gráfico de tareas ---------- */
  // pages: [{items:[{s,x,y,w}]}]
  function parseGrafico(pages) {
    const out = { vigor: null, titulo: '', tareas: {} , avisos: [] };
    for (const pg of pages) {
      const it = pg.items.filter(i => i.s.trim());
      for (const i of it) {
        const m = i.s.match(/Entrada en vigor:\s*(\d\d)\/(\d\d)\/(\d{4})/);
        if (m) out.vigor = `${m[3]}-${m[2]}-${m[1]}`;
        if (!out.titulo && (/^(Gij[oó]n|El Berr[oó]n|Laviana|Pravia)\b.* - /i.test(i.s) || /^Pravia\s+\d/i.test(i.s.trim()) || /soterramiento/i.test(i.s))) out.titulo = i.s.trim();
      }
      const times = it.filter(i => i.x > 30 && i.x < 50 && /^\d\d:\d\d$/.test(i.s.trim())).sort((a,b)=>b.y-a.y);
      for (let k = 0; k + 1 < times.length; k += 2) {
        const top = times[k], bot = times[k+1];
        const inR = i => i.y <= top.y + 0.5 && i.y >= bot.y - 0.5;
        const clave = it.find(i => i.x < 32 && /^\d{4}$/.test(i.s.trim()) && inR(i));
        if (!clave) { out.avisos.push('Bloque sin clave en '+top.s); continue; }
        const dia = it.find(i => i.x >= 38 && i.x < 75 && /^[LMXJVSDF]+$/.test(i.s.trim()) && Math.abs(i.y - clave.y) < 2);
        const jor = it.find(i => i.x > 545 && /^\d\d:\d\d$/.test(i.s.trim()) && Math.abs(i.y - top.y) < 3);
        const body = it.filter(i => i.x >= 60 && i.x < 548 && inR(i) && i !== dia && !(i.x<75 && /^[LMXJVSDF]+$/.test(i.s.trim())));
        // agrupar en filas por y
        body.sort((a,b)=>b.y-a.y || a.x-b.x);
        const rows = [];
        for (const b of body) {
          const r = rows.find(r => Math.abs(r.y - b.y) < 2.2);
          if (r) r.items.push(b); else rows.push({y:b.y, items:[b]});
        }
        rows.sort((a,b)=>b.y-a.y);
        const lines = rows.map(r => r.items.sort((a,b)=>a.x-b.x).map(i=>i.s.trim()).join(' ').replace(/\s+/g,' '));
        const t = parseLineas(lines, top.s.trim(), bot.s.trim());
        t.clave = clave.s.trim(); t.dias = dia ? dia.s.trim() : ''; t.jornadaPdf = jor ? jor.s.trim() : null;
        if (t.jornadaPdf && toMin(t.jornadaPdf) !== ((toMin(t.fin)-toMin(t.pres)+1440)%1440)) out.avisos.push(`${t.clave}: jornada ${t.jornadaPdf} no cuadra con ${t.pres}-${t.fin}`);
        if (out.tareas[t.clave]) out.avisos.push('Clave repetida '+t.clave);
        out.tareas[t.clave] = t;
      }
    }
    return out;
  }

  function parseLineas(lines, pres, fin) {
    const segs = [];
    lines.forEach((ln, idx) => {
      let s = ln;
      const nota = (s.match(/\*([^*]+)\*/)||[])[1] || '';
      s = s.replace(/\*[^*]+\*/,'').trim();
      const enc = (s.match(/>/g)||[]).length;
      let times = s.match(/\d\d:\d\d/g) || [];
      const sts = (s.match(/\b(GB|OV|LA|EB|PR|AV|CU|CA|SE|RI|TR|SO|PD|NA|IN|LL)\b/g) || []);
      const tok = (s.match(/\b(V?J?\d{5}|V\d{5}|AC|SC|RVA|TX)\b\s*$/)||[])[1] || (s.match(/\b(V?\d{5}|AC|SC)\b/)||[])[1] || '';
      if (idx === 0 && times.length >= 3 && times[0] === pres) times = times.slice(1);
      if (idx === lines.length-1 && times.length >= 3 && times[times.length-1] === fin) times = times.slice(0,-1);
      // toma o deje a mitad de turno ("10:41 GB 10:56 >> 11:46 AV 70212"): la hora suelta no es del tren
      if (times.length >= 3 && /^\d\d:\d\d\s+[A-Z]{2}\b/.test(s)) times = times.slice(1);
      if (times.length >= 3) times = times.slice(0, 2);
      if (times.length < 2) return;
      let tipo = 'T', tren = tok;
      if (tok === 'TX') { tipo = 'V'; tren = 'TX'; } // viaje sin servicio en taxi (Pravia)
      else if (tok === 'AC') tipo = 'AC'; else if (tok === 'SC' || tok === 'RVA' || /\/\s*\//.test(s) || /\|\s*\|/.test(s)) { tipo = 'SC'; tren = 'SC'; }
      else if (/^V/.test(tok)) { tipo = 'V'; tren = tok.replace(/^VJ?/,''); }
      let orig = sts[0]||'', dest = sts[sts.length-1]||'';
      // en el PDF de Pravia "CA" vale para Candás (línea de Gijón) y para Cadavedo (línea de Ribadeo: trenes 718xx y taxis): Cadavedo pasa a CV
      if (/^718/.test(tren) || tren === 'TX') { if (orig === 'CA') orig = 'CV'; if (dest === 'CA') dest = 'CV'; }
      segs.push({ tipo, tren, orig, dest, dep: times[0], arr: times[1], nota, encender: idx===0 && enc>=3 });
    });
    return { pres, fin, segs };
  }

  /* ---------- Mensual (Notifica) ---------- */
  const MESES = null;
  function axisFor(items) {
    // etiquetas 0,01..23,0 en una misma y
    const cand = items.filter(i => /^(0|\d\d)$/.test(i.s.trim()));
    const byY = {};
    for (const c of cand) { const k = Math.round(c.y); (byY[k] = byY[k] || []).push(c); }
    let best = null;
    for (const k in byY) if (byY[k].length >= 20 && (!best || byY[k].length > best.length)) best = byY[k];
    if (!best) return null;
    best.sort((a,b)=>a.x-b.x);
    const first = best[0], last = best[best.length-1];
    const x0 = first.x + first.w/2, x24 = last.x + last.w/2;
    return { x0, pph: (x24 - x0)/24, y: first.y };
  }
  function parseMensual(pages) {
    const out = { nombre: '', desde: null, hasta: null, emitido: '', dias: {} };
    for (const pg of pages) {
      const it = pg.items.filter(i => i.s.trim()).map(i => ({...i, s: i.s.trim()}));
      for (const i of it) {
        const m = i.s.match(/Cuadro de servicio del \S+ (\d\d)\/(\d\d)\/(\d{4}) al \S+ (\d\d)\/(\d\d)\/(\d{4})/);
        if (m) { out.desde = `${m[3]}-${m[2]}-${m[1]}`; out.hasta = `${m[6]}-${m[5]}-${m[4]}`; }
        if (/^[A-ZÁÉÍÓÚÑ ]+, [A-ZÁÉÍÓÚÑ ]+$/.test(i.s) && !out.nombre) out.nombre = i.s;
        if (/^\w+ \d\d\/\d\d\/\d{4} \d\d:\d\d$/.test(i.s)) out.emitido = i.s;
      }
      const ax = axisFor(it);
      // filas de eje (arriba y abajo de la página): fuera
      const ejeY = {};
      for (const c of it.filter(i => /^(0|\d\d)$/.test(i.s))) { const k = Math.round(c.y); ejeY[k] = (ejeY[k]||0)+1; }
      const enEje = i => (ejeY[Math.round(i.y)]||0) >= 15;
      const fechas = it.filter(i => /^(Lunes|Martes|Mi[eé]rcoles|Jueves|Viernes|S[aá]bado|Domingo) \d\d\/\d\d\/\d{4}$/.test(i.s)).sort((a,b)=>b.y-a.y);
      fechas.forEach((f, k) => {
        const [d,mo,y] = f.s.split(' ')[1].split('/');
        const fecha = `${y}-${mo}-${d}`;
        const yTop = f.y + 9, yBot = k+1 < fechas.length ? fechas[k+1].y + 9 : -1e9;
        const zone = it.filter(i => i !== f && i.y < yTop && i.y > yBot && !enEje(i) && !/,/.test(i.s) && !/^(GIJ|E G A|Cuadro|GIRHE)/.test(i.s));
        const code = zone.find(i => i.x < 60 && /^(\d{4}|[A-Z]{2,4})$/.test(i.s));
        const etiqueta = zone.filter(i => /^[A-Za-zÁÉÍÓÚáéíóúñ ]{5,}$/.test(i.s) && i.x > 100).map(i=>i.s).join(' ');
        const dia = { fecha, codigo: code ? code.s : '', etiqueta, segs: null };
        if (ax && code && /^\d{4}$/.test(code.s)) dia.segs = reconstruir(zone.filter(i => i !== code), ax);
        if (out.dias[fecha] && !dia.codigo) return;
        out.dias[fecha] = dia;
      });
    }
    return out;
  }
  // fila gráfica del mensual -> tiempos, estaciones y etiquetas con su posición
  function reconstruir(zone, ax) {
    // pdf.js junta a veces en un solo texto marcas que van muy pegadas ("26404357", "PRSESEPRSE"):
    // se parten de dos en dos y a cada trozo se le da la x de sus letras dentro del texto
    const trozos = (i, re) => {
      const cw = i.w / i.s.length, out = [];
      for (const m of i.s.matchAll(re)) out.push({ s: m[0], x: i.x + cw*(m.index + 1), w: cw*2 });
      return out;
    };
    const mins = zone.filter(i => /^\d\d$/.test(i.s) || (/^\d\d(\s*\d\d)+$/.test(i.s) && i.s.match(/\d\d/g).every(m => +m < 60))).flatMap(i => i.s.length === 2 ? [i] : trozos(i, /\d\d/g).map(t => ({ s: t.s, x: t.x - t.w/2, w: t.w }))).sort((a,b)=>a.x-b.x);
    const sts = [];
    for (const i of zone.filter(i => /^((GB|OV|LA|EB|PR|AV|CU|CA|SE|RI|TR|SO)\s*)+$/.test(i.s))) sts.push(...trozos(i, /GB|OV|LA|EB|PR|AV|CU|CA|SE|RI|TR|SO/g).map(t => ({ s: t.s, x: t.x })));
    sts.sort((a,b)=>a.x-b.x);
    const labs = zone.filter(i => /^(V?\d{5}(\/\d\*?)?\*?|SC|AC|V\d{0,4})$/.test(i.s)).map(i => ({ s: i.s, x: i.x + i.w/2 })).sort((a,b)=>a.x-b.x);
    if (!mins.length) return null;
    const ts = mins.map(m => {
      const xc = m.x + m.w/2, approx = (xc - ax.x0)/ax.pph*60, mm = +m.s;
      let best = null;
      for (let h = 0; h <= 24; h++) { const t = h*60+mm; if (best === null || Math.abs(t-approx) < Math.abs(best-approx)) best = t; }
      return { t: fmt(best), x: xc };
    });
    return { tiempos: ts.map(t=>t.t), tx: ts.map(t=>t.x), estaciones: sts, etiquetas: labs.map(l=>l.s), lx: labs.map(l=>l.x) };
  }

  /* ---------- Cálculos ---------- */
  function analizar(t) {
    if (!t || !t.segs) return null;
    const base = toMin(t.pres);
    const S = t.segs.map(s => ({...s, a: rel(toMin(s.dep), base), b: rel(toMin(s.arr), base)}));
    const finM = rel(toMin(t.fin), base);
    const r = { jornada: finM - base, pausas: [], refrigerio: null, tramos: [], maxConduccion: 0, conduccionTotal: 0, viajero: 0, ac: 0, esSC: false };
    if (S.length === 1 && S[0].tipo === 'SC') { r.esSC = true; return r; }
    for (let i = 1; i < S.length; i++) {
      const p = { desde: S[i-1].b, hasta: S[i].a, est: S[i].orig, min: S[i].a - S[i-1].b };
      if (p.min > 0) r.pausas.push(p);
    }
    const largas = r.pausas.filter(p => p.min >= MIN_REFRIGERIO);
    if (largas.length) r.refrigerio = largas.reduce((a,b)=> b.min > a.min ? b : a);
    // conducción continuada: empieza con el primer tren conducido y solo la corta una parada de 45 min o más
    // en una estación (el viajero no corta). Tras el primer corte, el resto llega hasta el final sin límite.
    let cur = null, prevDrive = false;
    const cierra = () => { if (cur && cur.fin != null) { cur.min = cur.fin - cur.ini; r.tramos.push(cur); } cur = null; };
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (i > 0 && S[i].a - S[i-1].b >= MIN_REFRIGERIO) { cierra(); prevDrive = false; }
      if (s.tipo === 'T') { r.conduccionTotal += s.b - s.a; if (!cur) cur = { ini: s.a, fin: s.b }; cur.fin = s.b; prevDrive = true; }
      else if (s.tipo === 'AC') { r.ac += s.b - s.a; if (prevDrive && cur) cur.fin = s.b; }
      else if (s.tipo === 'V') { r.viajero += s.b - s.a; prevDrive = false; }
    }
    cierra();
    r.maxConduccion = r.tramos.length ? r.tramos[0].min : 0;
    r.maxTramo = r.tramos.reduce((m,x)=>Math.max(m,x.min),0);
    r.cortado = r.tramos.length > 1;
    return r;
  }

  /* ---------- Códigos de día ---------- */
  function clasificar(codigo, etiqueta, grafico) {
    const c = (codigo||'').toUpperCase();
    if (/^[78]\d{3}$/.test(c)) { const h = +c.slice(1,3), d = +c.slice(3); return { tipo: 'MIL', clave: c, inicio: fmt(h*60), fin: fmt(h*60+d*60), horas: d }; }
    if (c === 'LIBR' || c === 'DES' || c === 'D') return /detra/i.test(etiqueta||'') ? { tipo:'DD' } : { tipo:'DESC' };
    if (c === 'DD') return { tipo:'DD' };
    if (c === 'VA' || c === 'VAC' || c === 'V') return { tipo:'VA' };
    if (c === 'LZ' || c === 'LZA') return { tipo:'LZ', anterior: c === 'LZA' };
    if (c === 'DC' || c === 'DCA') return { tipo:'DC', anterior: c === 'DCA' };
    if (c === 'LT') return { tipo:'LT' };
    if (c === 'RM') return { tipo:'RM' };
    if (c === 'F') return { tipo:'F' };
    if (/^G\d{1,3}$/.test(c)) return { tipo:'TURNO', clave:c, tarea:null };
    if (c === 'JT') return { tipo:'JT' };
    if (c === 'VAA') return { tipo:'VA', anterior:true };
    if (LICS[c]) return { tipo:'LIC', codigo:c, nombre:LICS[c][0], cuenta:!!LICS[c][1] };
    if (/^\d{4}$/.test(c)) {
      const t = grafico && grafico.tareas[c];
      if (t && t.salida) return { tipo:'JT', clave:c, salida:true }; // El Berrón: salida sin servicio tras noche de maniobras (cuenta como trabajado, sin horario)
      if (t && t.segs.length === 1 && t.segs[0].tipo === 'SC') return { tipo:'SC', clave:c, tarea:t };
      return { tipo:'TURNO', clave:c, tarea:t || null };
    }
    return { tipo: c ? 'OTRO' : 'VACIO', etiqueta: etiqueta||c };
  }

  // tarea a partir de un 7mil o SC
  const tareaMil = k => ({ pres: k.inicio, fin: k.fin, segs: [{tipo:'SC',tren:'SC',orig:'GB',dest:'GB',dep:k.inicio,arr:k.fin}] });

  // lista de horas del gráfico (presentación, salidas, llegadas, fin) sin repetir
  function horasDe(t) {
    const h = [t.pres];
    for (const s of t.segs) { for (const x of [s.dep, s.arr]) if (h[h.length-1] !== x) h.push(x); }
    if (h[h.length-1] !== t.fin) h.push(t.fin);
    return h;
  }
  const trenesCand = l => { const m = l.replace(/^V/,'').match(/^(\d{5})(?:\/(\d))?/); if (!m) return []; const r = [m[1]]; if (m[2]) r.push(m[1].slice(0,4)+m[2]); return r; };
  // ¿el día del mensual difiere de la clave del gráfico? devuelve null si no se puede comparar
  function difiere(tarea, rec) {
    if (!tarea || !rec || !rec.tiempos.length) return false;
    const a = horasDe(tarea), b = rec.tiempos;
    const cruza = toMin(tarea.fin) < toMin(tarea.pres);
    if (cruza && b.length === a.length - 1 && a.slice(0,-1).join() === b.join()) return false;
    const trenes = trenesSeguidos(tarea);
    const labs = rec.etiquetas.filter(l => /\d{5}/.test(l));
    // mismos trenes, misma presentación y mismo fin: es el mismo turno aunque alguna marca de minutos se lea mal
    // (llegada y salida casi juntas en la misma estación, p. ej. 18|23 en Gijón)
    const finOk = b[b.length-1] === tarea.fin || (cruza && b[b.length-1] === a[a.length-2]);
    if (labs.length && labs.length === trenes.length && labs.every((l,i) => trenesCand(l).includes(trenes[i])) && b[0] === tarea.pres && finOk) return false;
    if (a.join() !== b.join()) return true;
    if (labs.length === trenes.length) return labs.some((l,i) => !trenesCand(l).includes(trenes[i]));
    return false;
  }
  // números de tren de la tarea; el mismo tren en tramos seguidos (70509 SE→PR y PR→OV) cuenta una vez,
  // porque en el mensual sale como una sola barra
  function trenesSeguidos(t) {
    const r = [];
    for (const s of t.segs) if (s.tipo === 'T' || s.tipo === 'V') { if (r[r.length-1] !== s.tren) r.push(s.tren); }
    return r;
  }
  // segmentos a partir del mensual (cuando el día no coincide con el gráfico)
  // idx: tren -> tramos del gráfico con ese número (primero los de la propia clave)
  function indiceTrenes(grafico, clave) {
    const idx = {}, T = (grafico && grafico.tareas) || {};
    const add = t => { for (const s of t.segs) if ((s.tipo === 'T' || s.tipo === 'V') && /\d{3,}/.test(s.tren)) (idx[s.tren] = idx[s.tren] || []).push(s); };
    if (clave && T[clave]) add(T[clave]);
    for (const k in T) if (k !== clave) add(T[k]);
    return idx;
  }
  function tareaDesdeMensual(rec, idx) {
    if (!rec || rec.tiempos.length < 3) return null;
    // primero, por los números de tren: el tramo del gráfico con ese número cuyas horas salen en el mensual
    // trae origen, destino y horas; así no dependemos de cada marca de minutos (las que van casi juntas,
    // como 18|23 en Gijón, se leen mal)
    if (idx) {
      const hay = new Set(rec.tiempos), segs = []; let ok = true;
      for (const lab of rec.etiquetas) {
        if (lab === 'AC' || lab === 'SC') { segs.push({ tipo: lab }); continue; }
        const v = /^V/.test(lab), num = v ? lab.slice(1) : lab;
        const cands = trenesCand(num).flatMap(n => idx[n] || []);
        const g = cands.find(c => hay.has(c.dep) && hay.has(c.arr)) || cands.find(c => hay.has(c.dep) || hay.has(c.arr));
        if (!g) { ok = false; break; }
        segs.push({ tipo: v ? 'V' : 'T', tren: g.tren, orig: g.orig, dest: g.dest, dep: g.dep, arr: g.arr, nota: '', encender: false });
        // el mismo tren sigue en otro tramo (pasa por una estación sin que se vea la hora en el mensual)
        let u = g;
        for (let n = 0; n < 4 && !hay.has(u.arr); n++) {
          const c = cands.find(c => c !== u && c.tren === u.tren && c.orig === u.dest && toMin(c.dep) >= toMin(u.arr) && toMin(c.dep) - toMin(u.arr) <= 15);
          if (!c) break;
          segs.push({ tipo: v ? 'V' : 'T', tren: c.tren, orig: c.orig, dest: c.dest, dep: c.dep, arr: c.arr, nota: '', encender: false });
          u = c;
        }
      }
      if (ok && segs.some(s => s.tren)) {
        for (let i = 0; i < segs.length; i++) if (!segs[i].tren) {
          const a = segs[i-1], b = segs[i+1], st = a ? a.dest : b ? b.orig : 'GB';
          segs[i] = { tipo: segs[i].tipo, tren: segs[i].tipo, orig: st, dest: st, dep: a ? a.arr : rec.tiempos[1], arr: b ? b.dep : rec.tiempos[rec.tiempos.length-2], nota: '', encender: false };
        }
        const pres = rec.tiempos[0], fin = rec.tiempos[rec.tiempos.length-1];
        const enOrden = segs.every((s,i) => i === 0 || toMin(s.dep) >= toMin(segs[i-1].arr) - 1 || toMin(s.dep) < 180);
        if (enOrden) return { pres, fin, segs, origen: 'mensual', lect: 2 };
      }
    }
    const T = rec.tiempos.map((t,i)=>({t, x: rec.tx[i]}));
    const pres = T.shift(), fin = T.pop();
    if (T.length % 2) return null;
    const near = x => rec.estaciones.reduce((b,s)=> !b || Math.abs(s.x-x) < Math.abs(b.x-x) ? s : b, null);
    const segs = [];
    for (let i = 0; i + 1 < T.length; i += 2) {
      const d = T[i], a = T[i+1];
      const li = rec.lx.findIndex((x,k) => x >= d.x - 6 && x <= a.x + 6 && !segs.some(s => s._li === k));
      const lab = li >= 0 ? rec.etiquetas[li] : '';
      let tipo = 'T', tren = lab;
      if (lab === 'AC') tipo = 'AC'; else if (lab === 'SC') tipo = 'SC'; else if (/^V/.test(lab)) { tipo = 'V'; tren = lab.slice(1); }
      tren = (trenesCand(tren)[0]) || tren;
      const o = near(d.x), de = near(a.x);
      segs.push({ tipo, tren, orig: o ? o.s : '', dest: de ? de.s : '', dep: d.t, arr: a.t, nota: '', encender: false, _li: li });
    }
    segs.forEach(s => delete s._li);
    return { pres: pres.t, fin: fin.t, segs, origen: 'mensual', lect: 2 };
  }

  function linea(seg) {
    const s = [seg.orig, seg.dest];
    if (s.includes('LA')) return 'LA';
    if (s.includes('OV') || s.includes('EB') || s.includes('SE') || s.includes('TR')) return 'OV';
    if (s.some(x => ['CU','PR','AV','CA','RI','SO','CV'].includes(x))) return 'CU';
    return 'GB';
  }

  return { LICS, ST, ST_NAME, toMin, fmt, dur, parseGrafico, parseMensual, analizar, clasificar, tareaMil, difiere, tareaDesdeMensual, indiceTrenes, horasDe, trenesSeguidos, trenesCand, linea, LIMITE_CONDUCCION, LIMITE_JORNADA, MIN_REFRIGERIO, axisFor };
})();
if (typeof module !== 'undefined') module.exports = Engine;
