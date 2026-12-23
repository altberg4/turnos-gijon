/* ---------- hoja de ruta de un tren (Horario 821) ----------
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
  const EST = { GB:'Gijón-Sanz Crespo', AV:'Avilés', CA:'Candás', CU:'Cudillero', PR:'Pravia', OV:'Oviedo', TR:'Trubia', SE:'San Esteban' };
  // tramo que hace el trabajador: de la estación de origen a la de destino del segmento
  function tramo(tren, orig, dest) {
    const L = H.trenes[tren]; if (!L) return null;
    const pos = c => L.findIndex(x => H.estaciones[x[0]] === EST[c]);
    const a = orig ? pos(orig) : 0, b = dest ? pos(dest) : L.length - 1;
    if (a < 0 || b <= a) return null;
    return L.slice(a, b + 1).map(([e, t, c, tec], j, R) => {
      const ini = j === 0, fin = j === R.length - 1, min = c > 0 ? c : 0;
      return { n: H.estaciones[e], c, tec: ini || fin ? 0 : tec || 0, extremo: ini || fin, para: ini || fin || c !== 0 || !!tec,
        hora: fin ? t - min : t, lle: ini ? t : t - min, sal: fin ? t - min : t + (tec || 0) };
    });
  }
  const boton = (s, fecha, txt) => s.tren && tramo(s.tren, s.orig, s.dest)
    ? `<button class="rbtn" data-ruta="${esc(s.tren)}" data-o="${esc(s.orig)}" data-d="${esc(s.dest)}" data-f="${esc(fecha)}" data-l="${esc(E.linea(s))}" aria-label="Hoja de ruta del tren ${esc(s.tren)}">${txt}</button>` : txt;

  let D = [], R = [], K = '', dia0 = 0, todas = false, ret = 0, mov = false, ult = -1, reloj = 0, foco = null, ptrY = 0, raf = 0, sig = 0, cierre = 0, vivoAnt = null;
  const el = document.createElement('div');
  el.className = 'ruta'; el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  document.body.appendChild(el);
  const q = s => el.querySelector(s);
  const ahora = () => (Date.now() - dia0) / 60000;
  const espera = m => m < 60 ? m + ' min' : E.dur(m) + ' h';
  const suave = matchMedia('(prefers-reduced-motion: reduce)');
  const cy = i => { const l = q('ul').children[D.indexOf(R[i])]; return l.offsetTop + l.offsetHeight / 2; };
  const vivo = () => { const n = ahora(); return n >= 0 && n <= D[D.length - 1].lle + Math.max(0, ret) + 120; };
  const leer = () => { try { const x = JSON.parse(localStorage.getItem('turnos-ruta') || '{}'); return x.k === K ? x.r : 0; } catch { return 0; } };
  const apuntar = () => { try { localStorage.setItem('turnos-ruta', JSON.stringify({ k: K, r: ret })); } catch {} };

  function abrir(b) {
    const { ruta, o, d, f, l } = b.dataset, t = tramo(ruta, o, d); if (!t) return;
    D = t; K = [f, ruta, o].join(' '); dia0 = parseISO(f).setHours(0, 0, 0, 0); ret = leer(); mov = false; vivoAnt = null; foco = b; clearTimeout(cierre); el.classList.remove('sale'); el.classList.add('quieto');
    el.style.setProperty('--ln', COLOR[l]); el.setAttribute('aria-label', 'Hoja de ruta del tren ' + ruta);
    el.innerHTML = `<div class="rin"><div class="rcab"><button class="rcer" aria-label="Volver">‹</button><h2>${esc(ruta)}</h2><span>${esc(E.ST_NAME[o] || D[0].n)} → ${esc(E.ST_NAME[d] || D[D.length - 1].n)}</span><b class="rrel"></b></div>
      <div class="rsel"><i></i><button data-t="0">Solo paradas</button><button data-t="1">Todas las estaciones</button></div>
      <div class="rpx"><div><small></small><b></b></div><div><small></small><b></b></div><div class="rpar"><small>Paradas</small><b></b></div><span class="rfal"></span></div>
      <div class="rest"><span class="rret" aria-live="polite"></span><button class="rhora">Poner en hora</button><span class="rley"></span></div>
      <div class="rscr"><div class="rzona"><ul>${D.map(x => `<li class="${x.extremo ? 'fin' : x.para ? '' : 'no'}"><span class="h"></span><span class="r"></span><span class="n">${esc(x.n)}${!x.extremo && x.c > 0 ? ` <em>${x.c} min</em>` : ''}${x.tec ? ` <em>técnica ${x.tec} min</em>` : ''}</span><span class="o"></span></li>`).join('')}</ul><div class="ryo"></div>
        <div class="rrail" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Por dónde vas"><i class="rasa"></i></div><div class="rglo"></div></div></div></div>`;
    q('.rcer').onclick = cerrar;
    el.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { const t = x.dataset.t === '1'; if (t === todas) return; todas = t; pinta(); sigue(); });
    q('.rhora').onclick = () => { ret = 0; apuntar(); pinta(); centra(true); };
    const s = q('.rrail');
    s.addEventListener('pointerdown', e => { s.setPointerCapture(e.pointerId); ult = -1; mov = true; s.classList.add('mov'); ptrY = e.clientY; mueve(); arrastra(); e.preventDefault(); });
    s.addEventListener('pointermove', e => { if (mov) { ptrY = e.clientY; mueve(); } });
    const fin = () => { if (!mov) return; mov = false; cancelAnimationFrame(raf); s.classList.remove('mov'); apuntar(); pinta(); };
    s.addEventListener('pointerup', fin); s.addEventListener('pointercancel', fin);
    s.addEventListener('keydown', e => { const p = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!p) return; e.preventDefault(); pon(Math.max(0, Math.min(R.length - 1, pinta() + p))); apuntar(); pinta(); });
    el.hidden = false; document.documentElement.classList.add('conruta');
    pinta(); centra(); el.focus({ preventScroll: true }); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('quieto')));
    clearInterval(reloj); reloj = setInterval(() => { if (!mov && !document.hidden) pinta(); }, 5000);
  }
  function cerrar() {
    if (el.hidden || el.classList.contains('sale')) return;
    clearInterval(reloj); cancelAnimationFrame(raf); cancelAnimationFrame(sig); mov = false;
    el.classList.add('sale'); cierre = setTimeout(() => { el.hidden = true; el.innerHTML = ''; el.classList.remove('sale'); }, suave.matches ? 0 : 200);
    document.documentElement.classList.remove('conruta'); if (foco && foco.isConnected) foco.focus({ preventScroll: true });
  }
  function pinta() {
    const now = ahora(), p = now - ret, v = vivo(), F = D.length - 1; R = D.filter(x => todas || x.para);
    if (v !== vivoAnt) { vivoAnt = v; el.classList.toggle('fijo', !v); if (!v) ret = 0; }
    el.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.t === '1') === todas));
    q('.rrel').textContent = v ? E.fmt(Math.floor(now)) : '';
    let i = 0; if (v) R.forEach((x, j) => { if (x.lle <= p) i = j; });   // última estación a la que ya has llegado
    const parado = p < R[i].sal || i === R.length - 1;
    el.classList.toggle('todas', todas); q('.rzona').style.maxHeight = R.length * 64 + 'px'; q('.rzona').style.minHeight = R.reduce((a, x) => a + (!todas ? 34 : x.para ? 32 : 24), 0) + 'px';
    [...q('ul').children].forEach((li, k) => {
      const x = D[k], pas = v && (x.sal < R[i].sal || (x === R[i] && !parado) || (!R.includes(x) && x.sal <= p));
      li.classList.toggle('ps', pas); li.classList.toggle('oc', !todas && !x.para); li.setAttribute('aria-hidden', !todas && !x.para);
      pon1(li.children[0], E.fmt(x.hora + (pas ? 0 : ret))); pon1(li.children[3], !pas && ret ? E.fmt(x.hora) : '');
    });
    const c = q('.rpx').children, tarj = (a1, a2, b1, b2) => { pon1(c[0].children[0], a1); pon1(c[0].children[1], a2); pon1(c[1].children[0], b1); pon1(c[1].children[1], b2); };
    if (!v) { tarj('Sale a las', E.fmt(D[0].hora), 'Llega a las', E.fmt(D[F].hora)); pon1(c[2].children[1], String(D.filter(x => !x.extremo && x.c !== 0).length)); c[3].hidden = true; return 0; }
    const nx = D.find(x => x.para && x.lle > p); c[3].hidden = !nx;
    if (nx) { tarj(nx === D[0] ? 'Sales de' : 'Próxima parada', nx.n, nx === D[0] ? 'a las' : 'llegas a las', E.fmt(nx.lle + ret)); pon1(c[3], espera(Math.max(0, Math.ceil(nx.lle + ret - now)))); }
    else tarj('Final del trayecto', D[F].n, 'a las', E.fmt(D[F].hora + ret));
    q('.rret').textContent = ret > 0 ? espera(ret) + ' de retraso' : ret < 0 ? espera(-ret) + ' de adelanto' : 'En hora';
    q('.rret').classList.toggle('tarde', ret > 0); q('.rhora').hidden = !ret; q('.rley').textContent = ret ? 'Ajustar' : 'Desliza para ajustar';
    const s = q('.rrail'); s.setAttribute('aria-valuemin', 0); s.setAttribute('aria-valuemax', R.length - 1); s.setAttribute('aria-valuenow', i); s.setAttribute('aria-valuetext', R[i].n + ', ' + q('.rret').textContent);
    coloca(i, p, parado);   // al final, con todo ya escrito y medido
    return i;
  }
  // cambia un texto solo si es distinto, con un fundido corto
  function pon1(n, t) {
    if (n.textContent === t) return; const habia = n.textContent; n.textContent = t;
    if (habia && !suave.matches && !el.classList.contains('quieto')) n.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  }
  function coloca(i, p, parado) {
    let y = cy(i); if (!parado) y += (cy(i + 1) - y) * Math.min(1, (p - R[i].sal) / Math.max(R[i + 1].lle - R[i].sal, .5));
    q('.ryo').style.top = y + 'px'; if (!mov) q('.rasa').style.top = y + 'px';
  }
  // que se vea por dónde vas al abrir o cambiar de vista
  function centra(poco) { const z = q('.rscr'); z.scrollTo({ top: vivo() ? parseFloat(q('.ryo').style.top) - z.clientHeight * .4 : 0, behavior: poco && !suave.matches ? 'smooth' : 'auto' }); }
  // mientras las estaciones se abren o se cierran, el punto y el botón van pegados a la línea
  function sigue() {
    cancelAnimationFrame(sig); el.classList.add('sigue'); const t0 = performance.now();
    const paso = () => {
      if (el.hidden || !q('ul')) return;
      if (vivo() && !mov) { const p = ahora() - ret; let i = 0; R.forEach((x, j) => { if (x.lle <= p) i = j; }); coloca(i, p, p < R[i].sal || i === R.length - 1); centra(); }
      if (performance.now() - t0 < 420) sig = requestAnimationFrame(paso); else el.classList.remove('sigue');
    }; paso();
  }
  // estás llegando a la estación j ahora mismo
  function pon(j) {
    ret = Math.floor(ahora()) - R[j].lle; pinta();
    q('.rasa').style.top = q('.rglo').style.top = cy(j) + 'px';
    q('.rglo').textContent = R[j].n + ' · ' + (ret > 0 ? '+' + espera(ret) : ret < 0 ? '−' + espera(-ret) : 'en hora');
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
  document.addEventListener('keydown', e => { if (el.hidden) return; if (e.key === 'Escape') cerrar(); if (e.key !== 'Tab') e.stopPropagation(); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !el.hidden && !mov) pinta(); });
  addEventListener('resize', () => { if (!el.hidden && !mov) pinta(); });
  return { boton, tramo, abrir, cerrar, sincronizar, trenes: () => Object.keys(H.trenes) };
})();
