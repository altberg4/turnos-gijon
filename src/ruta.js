/* ---------- hoja de ruta de un tren (Horarios 820, 821 y 870) ----------
   Se abre a pantalla completa al tocar el número del tren en la vista Día.
   Datos: trenes[n] = [[estación, minuto, C, T?]]; C: 0 no para, -1 parada momentánea, >0 minutos de parada;
   T: minutos de parada técnica, no incluidos en la hora. La hora es la de salida (en destino, la de llegada). */
const Ruta = (() => {
  let H = { estaciones: [], trenes: {} };
  const valido = h => h && Array.isArray(h.estaciones) && h.trenes && typeof h.trenes === 'object';
  // el horario es un documento interno: en la app de Claude viene dentro; en la de compañeros llega cifrado (horario.json) y se guarda en el móvil
  try { const h = JSON.parse(SOLO ? localStorage.getItem('turnos-horario') : $('#horario-821').textContent); if (valido(h)) H = h; } catch {}
  async function publicar() {
    if (SOLO || !Store.db || !S.perfil.grupo || !Object.keys(H.trenes).length) return;
    const ref = Store.db.doc('compartido/horario'), d = await ref.get();
    if (d.exists && d.data().cifrado) try { if (JSON.stringify(await descifrarGrupo(JSON.parse(d.data().cifrado), S.perfil.grupo)) === JSON.stringify(H)) return; } catch {}
    await ref.set({ cifrado: JSON.stringify(await cifrarGrupo(H, S.perfil.grupo)), actualizado: new Date().toISOString() });
  }
  async function recibir() {
    if (!SOLO || !S.perfil.grupo) return;
    const r = await fetch('horario.json', { cache: 'no-cache' }); if (!r.ok) return;
    const env = await r.json(); if (!env || !env.sal || localStorage.getItem('turnos-horario-s') === env.sal) return;
    const h = await descifrarGrupo(env, S.perfil.grupo); if (!valido(h)) return;
    H = h; localStorage.setItem('turnos-horario', JSON.stringify(h)); localStorage.setItem('turnos-horario-s', env.sal);
    if (vista === 'dia' && el.hidden) renderDia();
  }
  const sincronizar = () => { (SOLO ? recibir() : publicar()).catch(() => {}); };
  const EST = { GB:'Gijón-Sanz Crespo', AV:'Avilés', CA:'Candás', CU:'Cudillero', PR:'Pravia', OV:'Oviedo', TR:'Trubia', SE:'San Esteban',
    LA:'Laviana', EB:'El Berrón', PD:'Pola de Siero', NA:'Nava', LL:'Llanes', RI:'Ribadeo', CV:'Cadavedo', SO:'Soto de Luiña', IN:['Infiesto-Apeadero', 'Infiesto'] };
  // tramo que hace el trabajador: de la estación de origen a la de destino del segmento
  // el gráfico llama IN a las dos estaciones de Infiesto: vale la que cuadre con su hora (dep, arr)
  function tramo(tren, orig, dest, dep, arr) {
    const L = H.trenes[tren]; if (!L) return null;
    const pos = (c, h, fin) => {
      const P = [].concat(EST[c] || []).map(n => L.findIndex(x => H.estaciones[x[0]] === n)).filter(i => i >= 0), m = h ? E.toMin(h) : -1;
      return P.find(i => L[i][1] - (fin ? Math.max(0, L[i][2]) : 0) === m) ?? P[0] ?? -1;
    };
    const a = orig ? pos(orig, dep) : 0, b = dest ? pos(dest, arr, true) : L.length - 1;
    if (a < 0 || b <= a) return null;
    return L.slice(a, b + 1).map(([e, t, c, tec], j, R) => {
      const ini = j === 0, fin = j === R.length - 1, min = c > 0 ? c : 0;
      return { n: H.estaciones[e], c, tec: ini || fin ? 0 : tec || 0, extremo: ini || fin, para: ini || fin || c !== 0 || !!tec,
        hora: fin ? t - min : t, lle: ini ? t : t - min, sal: fin ? t - min : t + (tec || 0) };
    });
  }
  const boton = (s, fecha, txt, i = -1) => s.tren && tramo(s.tren, s.orig, s.dest, s.dep, s.arr)
    ? `<button class="rbtn" data-ruta="${esc(s.tren)}" data-o="${esc(s.orig)}" data-d="${esc(s.dest)}" data-h="${esc(s.dep || '')} ${esc(s.arr || '')}" data-f="${esc(fecha)}" data-l="${esc(E.linea(s))}" data-i="${i}" aria-label="Hoja de ruta del tren ${esc(s.tren)}">${txt}</button>` : txt;

  /* ---- el retraso a lo largo del turno (reglas de Alvaro, 23/12/2026) ----
     - La parada entre dos trenes absorbe el retraso; lo que no quepa sale tarde en el siguiente.
     - El refrigerio se respeta: siempre quedan 45 min, y lo que falte sale tarde en el siguiente.
     - De viajero o en taxi, igual: se cuenta con que te esperan.
     - Un retraso apuntado con el tren ya en marcha no cambia la hora a la que salió ([min, 1, venía] = apuntado antes de salir;
       si luego cambia lo que venía de antes, deja de valer y se vuelve a calcular).
     - {r, j} = sales con r minutos de retraso de la estación j del tramo. Un número suelto es el retraso con el que llegas al final.
     - Si vas tarde, las paradas largas se recortan hasta 1 min y el retraso baja con ellas (24/12/2026).
     - El retraso apuntado a mano en un tren (también 0, "Poner en hora") manda sobre el que venga de antes. */
  const PARADA = 1;   // minutos que se para como mucho cuando se va tarde
  // retraso al llegar (a) y al salir (d) de cada estación, sabiendo el de salida en la estación j (en la última, el de llegada)
  function perfil(D, r, j) {
    const F = D.length - 1, a = Array(F + 1).fill(r), d = a.slice(), rec = k => k === F || !k ? 0 : Math.max(0, D[k].sal - D[k].lle - PARADA);
    if (r <= 0) return { a, d };
    for (let k = j + 1; k <= F; k++) { a[k] = d[k - 1]; d[k] = Math.max(0, a[k] - rec(k)); }
    for (let k = j; k > 0; k--) { a[k] = d[k] + rec(k); d[k - 1] = a[k]; }
    a[0] = d[0];
    return { a, d };
  }
  // lo apuntado (número, [min, 1, venía] o {r, j}) como retraso y estación; F = última estación
  const lee = (m, F) => m == null ? [0, 0] : Array.isArray(m) ? [m[0], 0] : typeof m === 'object' ? [m.r, Math.min(m.j, F)] : [m, F];
  const clave = (s, i) => i + ' ' + s.tren + ' ' + s.orig;
  // van con el día (S.dias[f].ret), así se guardan en la cuenta como lo demás; los de un tren abierto suelto no se guardan
  const sueltos = {};
  const manuales = f => ({ ...sueltos, ...((S.dias[f] || {}).ret || {}) });
  function apunta(f, k, v) {
    if (IX < 0) { if (v == null) delete sueltos[k]; else sueltos[k] = v; return; }
    const x = { ...(S.dias[f].ret || {}) }, igual = JSON.stringify(x[k] ?? null) === JSON.stringify(v ?? null);
    if (igual) return;
    if (v == null) delete x[k]; else x[k] = v;
    const r = S.dias[f] = { ...S.dias[f], ret: x }; if (!Object.keys(x).length) delete r.ret;
    const lim = addDays(f, -7); for (const d of Object.keys(S.dias)) if (d < lim && S.dias[d].ret) delete S.dias[d].ret;
    Store.guardar();
  }
  // recorre el turno con los retrasos; cambio = {clave: min} prueba un retraso sin apuntarlo
  function turno(f, cambio) {
    const o = resolver(f), t = o.tarea; if (!t || !o.an || o.an.esSC) return null;
    const M = { ...manuales(f), ...(cambio || {}) }, base = E.toMin(t.pres), rf = o.an.refrigerio;
    const rel = h => { let m = E.toMin(h); while (m < base) m += 1440; return m; };
    const L = [], avisos = []; let ant = null;
    t.segs.forEach((s, i) => {
      const a = rel(s.dep), b = rel(s.arr), k = clave(s, i), x = { s, i, k, a, b, her: 0, refr: !!ant && !!rf && rf.hasta === a && rf.est === s.orig };
      if (ant) {
        x.her = Math.max(0, ant.fin + (x.refr ? E.MIN_REFRIGERIO : 0) - a);
      }
      let m = M[k]; if (Array.isArray(m) && m[2] !== x.her) m = null; const antes = Array.isArray(m); 
      const R = s.tren && (m != null || x.her) ? tramo(s.tren, s.orig, s.dest, s.dep, s.arr) : null, F = R ? R.length - 1 : 0;
      x.man = m == null ? null : lee(m, F)[0]; [x.ret, x.j] = m == null ? [x.her, 0] : lee(m, F);
      x.sale = a + (antes ? x.ret : x.her); x.fin = s.tipo === 'SC' ? b : b + (R ? perfil(R, x.ret, x.j).a[F] : x.ret);
      if (x.refr && ant.fin > ant.b && x.sale - ant.fin < E.MIN_REFRIGERIO) avisos.push(`El refrigerio se queda en ${E.dur(Math.max(0, x.sale - ant.fin))} (mínimo 0:45).`);
      L.push(x); ant = x;
    });
    // conducción continuada con las horas reales: la corta la primera parada de 45 min o más
    if (o.cond && L.some(x => x.ret)) {
      const lim = rel(o.cond.ini) + E.LIMITE_CONDUCCION; let cond = false, previa = null;
      for (const x of L) {
        if (previa && cond && x.sale - previa.fin >= E.MIN_REFRIGERIO) break;
        if (x.s.tipo === 'T') cond = true;
        if (cond && (x.s.tipo === 'T' || (x.s.tipo === 'AC' && previa && previa.s.tipo !== 'V')) && x.fin > lim) { if (x.b <= lim || x.fin > x.b) avisos.push(`Te pasas de las 5:30 de conducción continuada a las ${E.fmt(lim)}${x.s.tipo === 'T' ? ', en el ' + x.s.tren : ''}.`); break; }
        previa = x;
      }
    }
    const u = L[L.length - 1], prev = rel(t.fin) - u.b, deje = o.rec.deje ?? prev;
    return { o, t, L, avisos, llega: u.fin, llegaPrev: u.b, fin: u.fin + deje, finPrev: rel(t.fin) };
  }
  // exceso y merma si el turno acabara a esa hora, con las mismas cuentas que la vista Día y sin guardar nada
  function finalCon(f, fin) {
    const r = S.dias[f], sg = addDays(f, 1); let x;
    S.dias[f] = { ...r, finReal: E.fmt(fin) };
    try { calcDescansos(); const o = resolver(f), d = Object.values(DESC_MAP).find(z => z.desde === f); x = { exceso: o.exceso || 0, reclamar: o.reclamar || 0, desc: d || null }; }
    finally { S.dias[f] = r; calcDescansos(); }
    return x;
  }
  const nombre = s => s.tipo === 'AC' ? 'La actividad complementaria' : s.tren === 'TX' ? 'El taxi' : 'El ' + s.tren;
  // lo que se ve en la lista de la vista Día
  function enDia(f) {
    const T = turno(f); if (!T || !T.L.some(x => x.ret || x.her)) return null;
    // horas reales en minutos desde la presentación: con ellas se va apagando el turno, y no con las previstas
    const base = E.toMin(T.t.pres), hasta = T.o.rec.finReal ? null : T.fin - base;
    return { real: T.L.map(x => [x.sale - base, x.fin - base]), hasta, tarde: hasta !== null && T.fin !== T.finPrev ? E.fmt(T.fin) : '',
      avisos: T.avisos, seg: T.L.map(x => !x.ret ? (x.her ? `Puesto en hora (venía ${espera(x.her)} tarde)` : '') : x.man != null
      ? (x.fin === x.b ? 'Llega a su hora' : `${espera(Math.abs(x.fin - x.b))} de ${x.fin > x.b ? 'retraso' : 'adelanto'} · llega a las ${E.fmt(x.fin)}`) : `Sale a las ${E.fmt(x.sale)}, ${espera(x.ret)} tarde`) };
  }

  let D = [], R = [], F0 = '', IX = -1, KS = '', dia0 = 0, todas = false, ret = 0, ref = 0, marca = null, mov = false, ult = -1, reloj = 0, foco = null, y0 = null, ptrY = 0, raf = 0, sig = 0, cierre = 0, vivoAnt = null;
  const el = document.createElement('div');
  el.className = 'ruta'; el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  document.body.appendChild(el);
  const q = s => el.querySelector(s);
  const ahora = () => (Date.now() - dia0) / 60000;
  const espera = m => m < 60 ? m + ' min' : E.dur(m) + ' h';
  const suave = matchMedia('(prefers-reduced-motion: reduce)');
  const cy = i => { const l = q('ul').children[D.indexOf(R[i])]; return l.offsetTop + l.offsetHeight / 2; };
  const vivo = () => { const n = ahora(); return n >= 0 && n <= D[D.length - 1].lle + Math.max(0, ret) + 120; };
  const heredado = () => { const T = IX >= 0 ? turno(F0, { [KS]: null }) : null; return T ? T.L[IX].her : 0; };
  const leer = () => { if (IX >= 0) { const x = turno(F0).L[IX]; return [x.ret, x.j]; } return lee(manuales(F0)[KS], D.length - 1); };
  // hora real de llegada (lr) y de salida (sr) en cada estación, saliendo de D[ref] con ret minutos
  const calcula = () => { const P = perfil(D, ret, ref); D.forEach((x, k) => { x.a = P.a[k]; x.d = P.d[k]; x.lr = x.lle + x.a; x.sr = x.sal + x.d; }); reparte(); };
  /* Hay estaciones seguidas con el mismo minuto (Candás y Candás-Apeadero, 23:30): para saber por dónde vas se separan medio minuto.
     lv y sv son esas horas de llegada y salida; las que se escriben siguen siendo lr y sr. La estación que acabas de marcar cuenta
     desde el momento justo en que la marcaste (marca), así el botón se queda en ella y no salta a la siguiente. */
  const reparte = () => D.forEach((x, k) => {
    const p = D[k - 1]; x.lv = p ? Math.max(x.lr, p.sv + (x.lr - p.sr < 1 ? .5 : 0)) : x.lr; x.sv = Math.max(x.sr, x.lv);
    if (k === ref && marca !== null && Math.floor(marca) === x.sr) { x.lv = Math.min(x.lv, marca); x.sv = marca; }
  });
  const donde = (L, t) => { let i = 0; L.forEach((x, j) => { if (x.lv <= t) i = j; }); return i; };   // última estación a la que ya has llegado
  // antes de la hora de salida, el retraso es de salida; después, es de camino
  const valor = () => { const h = heredado(); return ret === h && (!ref || !ret) ? null : !ref && ahora() < D[0].sal + h ? [ret, 1, h] : ret ? { r: ret, j: ref } : 0; };
  const apuntar = () => apunta(F0, KS, valor());

  function abrir(b) {
    const { ruta, o, d, f, l } = b.dataset, t = tramo(ruta, o, d, ...(b.dataset.h || '').split(' ')); if (!t) return;
    D = t; F0 = f; IX = +(b.dataset.i ?? -1);
    const tur = IX >= 0 ? turno(f) : null; if (!tur || !tur.L[IX] || tur.L[IX].s.tren !== ruta) IX = -1;
    KS = IX >= 0 ? tur.L[IX].k : ['suelto', f, ruta, o].join(' ');
    if (IX >= 0 && D[0].hora < E.toMin(tur.t.pres) - 60) D = D.map(x => ({ ...x, hora: x.hora + 1440, lle: x.lle + 1440, sal: x.sal + 1440 }));   // trenes de después de medianoche
     dia0 = parseISO(f).setHours(0, 0, 0, 0); [ret, ref] = leer(); marca = null; mov = false; vivoAnt = null; foco = b; clearTimeout(cierre); el.classList.remove('sale'); el.classList.add('quieto');
    el.style.setProperty('--ln', COLOR[l]); el.setAttribute('aria-label', 'Hoja de ruta del tren ' + ruta);
    el.innerHTML = `<div class="rin"><div class="rcab"><button class="rcer" aria-label="Volver">‹</button><h2>${esc(ruta)}</h2><span>${esc(E.ST_NAME[o] || D[0].n)} → ${esc(E.ST_NAME[d] || D[D.length - 1].n)}</span><b class="rrel"></b></div>
      <div class="rsel"><i></i><button data-t="0">Solo paradas</button><button data-t="1">Todas las estaciones</button></div>
      <div class="rpx"><div><small></small><b></b></div><div><small></small><b></b></div><div class="rpar"><small>Paradas</small><b></b></div><span class="rfal"></span></div>
      <div class="rest"><span class="rret" aria-live="polite"></span><button class="rhora">Poner en hora</button><span class="rley"></span></div><div class="rcon"></div>
      <div class="rscr"><div class="rzona"><ul>${D.map(x => `<li class="${x.extremo ? 'fin' : x.para ? '' : 'no'}"><span class="h"></span><span class="r"></span><span class="n">${esc(x.n)}${!x.extremo && x.c > 0 ? ` <em data-c>${x.c} min</em>` : ''}${x.tec ? ` <em data-tec>técnica ${x.tec} min</em>` : ''}</span><span class="o"></span></li>`).join('')}</ul><div class="ryo"></div>
        <div class="rrail" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Por dónde vas"><i class="rasa"></i></div><div class="rglo"></div></div></div></div>`;
    q('.rcer').onclick = cerrar;
    el.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { const t = x.dataset.t === '1'; if (t === todas) return; todas = t; pinta(); sigue(); });
    q('.rhora').onclick = () => { ret = ret ? 0 : heredado(); ref = 0; marca = null; apuntar(); pinta(); centra(true); };
    q('.rcon').addEventListener('click', e => { if (e.target.closest('.rgua')) guardaLlegada(); });
    const s = q('.rrail');
    s.addEventListener('pointerdown', e => { s.setPointerCapture(e.pointerId); ult = -1; mov = true; s.classList.add('mov'); ptrY = e.clientY;
      const g = q('.rasa').getBoundingClientRect(); y0 = Math.abs(ptrY - g.top - g.height / 2) < 22 ? ptrY : null;   // tocar el botón sin moverlo no cambia nada
      if (y0 === null) { mueve(); arrastra(); } e.preventDefault(); });
    s.addEventListener('pointermove', e => { if (!mov) return; ptrY = e.clientY; if (y0 !== null) { if (Math.abs(ptrY - y0) < 5) return; y0 = null; arrastra(); } mueve(); });
    const fin = () => { if (!mov) return; mov = false; cancelAnimationFrame(raf); s.classList.remove('mov'); if (y0 === null) apuntar(); y0 = null; pinta(); };
    s.addEventListener('pointerup', fin); s.addEventListener('pointercancel', fin);
    s.addEventListener('keydown', e => { const p = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!p) return; e.preventDefault(); e.stopPropagation(); pon(Math.max(0, Math.min(R.length - 1, pinta() + p))); apuntar(); pinta(); });
    el.hidden = false; document.documentElement.classList.add('conruta');
    pinta(); centra(); el.focus({ preventScroll: true }); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('quieto')));
    clearInterval(reloj); reloj = setInterval(() => { if (!mov && !document.hidden) pinta(); }, 5000);
  }
  function cerrar() {
    if (el.hidden || el.classList.contains('sale')) return;
    clearInterval(reloj); cancelAnimationFrame(raf); cancelAnimationFrame(sig); mov = false;
    el.classList.add('sale'); cierre = setTimeout(() => { el.hidden = true; el.innerHTML = ''; el.classList.remove('sale'); }, suave.matches ? 0 : 200);
    document.documentElement.classList.remove('conruta'); if (vista === 'dia') renderDia(); if (foco && foco.isConnected) foco.focus({ preventScroll: true });
  }
  function pinta() {
    const now = ahora(), v = vivo(), F = D.length - 1; R = D.filter(x => todas || x.para);
    if (v !== vivoAnt) { vivoAnt = v; el.classList.toggle('fijo', !v); if (!v) ret = ref = 0; }
    calcula();
    el.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.t === '1') === todas));
    q('.rrel').textContent = v ? E.fmt(Math.floor(now)) : '';
    const i = v ? donde(R, now) : 0, va = v ? D[donde(D, now)].d : 0;   // va = el retraso que llevas ahora
    const ki = D.indexOf(R[i]), parado = now < R[i].sv || i === R.length - 1;
    el.classList.toggle('todas', todas); q('.rzona').style.maxHeight = R.length * 64 + 'px'; q('.rzona').style.minHeight = R.reduce((a, x) => a + (!todas ? 34 : x.para ? 32 : 24), 0) + 'px';
    [...q('ul').children].forEach((li, k) => {
      const x = D[k], pas = v && (k < ki || (k === ki && !parado) || (!R.includes(x) && x.sv <= now)), h = pas ? x.hora : Math.min(x.hora + x.a, x.sr), c = pas ? Math.max(0, x.c) : Math.min(Math.max(0, x.c), x.sr - x.lr);
      li.classList.toggle('ps', pas); li.classList.toggle('oc', !todas && !x.para); li.setAttribute('aria-hidden', !todas && !x.para);
      pon1(li.children[0], E.fmt(h)); pon1(li.children[3], h !== x.hora ? E.fmt(x.hora) : '');
      const ec = li.querySelector('[data-c]'), et = li.querySelector('[data-tec]'), tt = pas ? x.tec : x.sr - x.lr - c;
      if (ec) pon1(ec, c ? c + ' min' : ''); if (et) pon1(et, tt ? `técnica ${tt} min` : '');
    });
    const c = q('.rpx').children, tarj = (a1, a2, b1, b2) => { pon1(c[0].children[0], a1); pon1(c[0].children[1], a2); pon1(c[1].children[0], b1); pon1(c[1].children[1], b2); };
    if (!v) { tarj('Sale a las', E.fmt(D[0].hora), 'Llega a las', E.fmt(D[F].hora)); pon1(c[2].children[1], String(D.filter(x => !x.extremo && x.c !== 0).length)); c[3].hidden = true; return 0; }
    const nx = D.find(x => x.para && x.lv > now); c[3].hidden = !nx;
    if (nx) { tarj(nx === D[0] ? 'Sales de' : 'Próxima parada', nx.n, nx === D[0] ? 'a las' : 'llegas a las', E.fmt(nx.lr)); pon1(c[3], espera(Math.max(0, Math.ceil(nx.lv - now)))); }
    else tarj('Final del trayecto', D[F].n, 'a las', E.fmt(D[F].lr));
    q('.rret').textContent = va > 0 ? espera(va) + ' de retraso' : va < 0 ? espera(-va) + ' de adelanto' : 'En hora';
    q('.rret').classList.toggle('tarde', va > 0); { const h = ret ? 0 : heredado(); q('.rhora').hidden = !va && !h; q('.rhora').textContent = h ? `Volver a +${espera(h)}` : 'Poner en hora'; } q('.rley').textContent = ret ? 'Ajustar' : 'Desliza para ajustar';
    const s = q('.rrail'); s.setAttribute('aria-valuemin', 0); s.setAttribute('aria-valuemax', R.length - 1); s.setAttribute('aria-valuenow', i); s.setAttribute('aria-valuetext', R[i].n + ', ' + q('.rret').textContent);
    efectos();
    coloca(i, now, parado);   // al final, con todo ya escrito y medido
    return i;
  }
  // qué le pasa al resto del turno con este retraso
  function efectos() {
    if (mov) return;   // al soltar: si cambiara de alto mientras arrastras, la lista se movería bajo el dedo
    let h = '';
    const T = IX >= 0 ? turno(F0, { [KS]: valor() }) : null, r = T && T.o.rec;
    if (T) {
      const x = T.L[IX], sg = T.L[IX + 1], L = [], p = (t, c) => L.push(`<p${c ? ` class="${c}"` : ''}>${t}</p>`);
      if (ret && !ref && ret === x.her && IX) p(`Sales tarde por el retraso del ${esc(T.L[IX - 1].s.tren)}.`);
      if (sg && ret > 0) p(sg.ret > 0 ? `${esc(nombre(sg.s))} saldrá a las <b>${E.fmt(sg.sale)}</b>, ${espera(sg.ret)} tarde${sg.refr && sg.man == null ? ', para respetar los 45 min de refrigerio' : ''}.` : `${esc(nombre(sg.s))} sale a su hora.`);
      if (ret || x.her) T.avisos.forEach(a => p(esc(a), 'bad'));
      const ult = IX === T.L.length - 1, guardada = ult && r.llegadaReal === E.fmt(T.llega);
      if (T.fin !== T.finPrev && (ret || ult)) {
        const z = finalCon(F0, T.fin), d = z.desc;
        p(`Acabas a las <b>${E.fmt(T.fin)}</b> <span>(previsto ${E.fmt(T.finPrev)})</span>`);
        if (z.reclamar) p(`Exceso de jornada: <b>${E.dur(z.reclamar)}</b>`, 'warn');
        if (d) p(d.efectivo < DESCANSO_ABS ? `Descanso de <b>${E.dur(d.efectivo)}</b> hasta el turno siguiente (mínimo 12 h)` : `Merma con el turno siguiente: <b>${E.dur(d.merma)}</b>`, d.efectivo < DESCANSO_ABS ? 'bad' : 'warn');
      }
      if (guardada) p('Llegada guardada.', 'okc');
      else if (ult && (T.llega !== T.llegaPrev || r.finReal)) L.push(`<button class="rgua">Guardar llegada: ${E.fmt(T.llega)}</button>`);
      h = L.join('');
    }
    const c = q('.rcon'); if (c.dataset.h !== h) { c.dataset.h = h; c.innerHTML = h; }
  }
  // igual que "Llegada del último tren" en la vista Día
  function guardaLlegada() {
    const T = turno(F0, { [KS]: valor() }), r = S.dias[F0] = { ...(S.dias[F0] || {}) }, fin = E.fmt(T.fin);
    r.finReal = fin !== T.t.fin ? fin : null; r.llegadaReal = r.finReal ? E.fmt(T.llega) : null;
    Store.guardar(); render(); pinta();
  }
  // cambia un texto solo si es distinto, con un fundido corto
  function pon1(n, t) {
    if (n.textContent === t) return; const habia = n.textContent; n.textContent = t;
    if (habia && !suave.matches && !el.classList.contains('quieto')) n.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
  function coloca(i, t, parado) {
    let y = cy(i); if (!parado) y += (cy(i + 1) - y) * Math.min(1, (t - R[i].sv) / Math.max(R[i + 1].lv - R[i].sv, .5));
    q('.ryo').style.top = y + 'px'; if (!mov) q('.rasa').style.top = y + 'px';
  }
  // que se vea por dónde vas al abrir o cambiar de vista
  function centra(poco) { const z = q('.rscr'); z.scrollTo({ top: vivo() ? parseFloat(q('.ryo').style.top) - z.clientHeight * .4 : 0, behavior: poco && !suave.matches ? 'smooth' : 'auto' }); }
  // mientras las estaciones se abren o se cierran, el punto y el botón van pegados a la línea
  function sigue() {
    cancelAnimationFrame(sig); el.classList.add('sigue'); const t0 = performance.now();
    const paso = () => {
      if (el.hidden || !q('ul')) return;
      if (vivo() && !mov) { const t = ahora(), i = donde(R, t); coloca(i, t, t < R[i].sv || i === R.length - 1); centra(); }
      if (performance.now() - t0 < 420) sig = requestAnimationFrame(paso); else el.classList.remove('sigue');
    }; paso();
  }
  // sales de la estación j ahora mismo (en la última, llegas): el resto se calcula desde aquí
  function pon(j) {
    const fin = j === R.length - 1; ref = D.indexOf(R[j]); marca = ahora(); ret = Math.floor(marca) - (fin ? R[j].lle : R[j].sal); if (!j) ret = Math.max(ret, heredado());   // en el origen, como mucho sales con lo que traes
    pinta();
    q('.rasa').style.top = q('.rglo').style.top = cy(j) + 'px';
    q('.rglo').textContent = (fin ? 'Llegas a ' : 'Sales de ') + R[j].n + ' · ' + (ret > 0 ? '+' + espera(ret) : ret < 0 ? '−' + espera(-ret) : 'en hora');
  }
  function mueve() {
    const y = ptrY - q('.rzona').getBoundingClientRect().top; let j = 0, m = 1e9;
    R.forEach((_, k) => { const d = Math.abs(cy(k) - y); if (d < m) { m = d; j = k; } });
    if (j !== ult) { ult = j; pon(j); }
  }
  // con el dedo cerca del borde, la lista avanza sola
  function arrastra() {
    if (!mov) return;
    const z = q('.rscr'), b = z.getBoundingClientRect(), v = ptrY < b.top + 50 ? -5 : ptrY > b.bottom - 50 ? 5 : 0;
    if (v) { const a = z.scrollTop; z.scrollTop += v; if (z.scrollTop !== a) mueve(); }
    raf = requestAnimationFrame(arrastra);
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-ruta]'); if (b) abrir(b); });
  document.addEventListener('keydown', e => { if (el.hidden) return; if (e.key === 'Escape') cerrar(); if (e.key !== 'Tab' && !e.target.closest('.rrail')) e.stopPropagation(); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !el.hidden && !mov) pinta(); });
  addEventListener('resize', () => { if (!el.hidden && !mov) pinta(); });
  return { boton, tramo, turno, enDia, abrir, cerrar, sincronizar, trenes: () => Object.keys(H.trenes) };
})();
