/* ===== Diseño "ficha" (24/12/2026), en la app de Claude y en la de compañeros =====
   Barra y cabecera, vista Día (ficha), Resumen (año entero), Teléfonos y Datos (filas que se abren).
   Va con el diseño V2 (Apariencia > Diseño): html[data-p] está puesto solo en V2. En V1 cada función
   sustituida llama a la original de app.js, y la app queda como en la v2.91, menos los teléfonos */
const PR = document.documentElement;
const nuevo = () => PR.dataset.p === '1';
try { if (PULIDA || localStorage.getItem('turnos-diseno') === 'v2') PR.dataset.p = '1'; } catch {}
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', tren: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 10.5h12M8.5 20l1.5-3.5M15.5 20 14 16.5"/>',
  nota: '<path d="M5 19.5 6 15 16 5l3.5 3.5L9.500 18.500z"/>', persona: '<circle cx="12" cy="8.500" r="4"/><path d="M4.500 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"/>',
  grupo: '<circle cx="9" cy="9" r="3.500"/><path d="M2.500 19c.7-3.500 3.200-5 6.500-5s5.800 1.500 6.500 5M15.500 5.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .7 3.200 2.200 3.600 4.500"/>',
  tel: '<path d="M6 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 6 6l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5.500a2 2 0 0 1 2-2z"/>', baja: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>', cal: '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>',
  tabla: '<rect x="4" y="4.500" width="16" height="15" rx="3"/><path d="M4 9.500h16M4 14.500h16M10 9.500v10"/>', copia: '<path d="M4 8.500 12 4l8 4.500-8 4.500zM4 12.500l8 4.500 8-4.500M4 16.500l8 4.500 8-4.500"/>', fl: '<path d="m9 5.500 6.500 6.500L9 18.500"/>'
};
// el retraso en el turno es de la v2.91; sin él (compañeros) no se pinta nada
const retrasos = f => Ruta.enDia ? Ruta.enDia(f) : null;
const nomEst = e => esc(E.ST_NAME[e] || e);
const est = c => (/^\d{4}$/.test(c || '') ? c : null);
const ORIGEN = { mensual:'Del mensual', asigna:'Del asigna', historico:'De la app anterior', anual:'Del anual' };
const tipoFx = o => o.tipo === 'DESC' ? 'D' : o.tipo === 'DD' ? 'DD' : (o.codigo || '');
const claseFx = o => o.tipo === 'DESC' || (o.tipo === 'DD' && !o.ddPinchado) ? 'f-D' : o.franja ? 'f-' + o.franja : 'f-N';

/* cabecera: la misma ficha del mes, en grande */
function fxCab(o, consulta) {
  const r = o.rec, t = o.tarea, an = o.an, fin = r.finReal || (t && t.fin);
  const der = consulta ? '' : r.origen === 'manual' ? `Cambiado a mano${r.anterior && r.anterior.codigo ? ', antes ' + esc(r.anterior.codigo) : ''}` : esc(ORIGEN[r.origen] || '');
  const marc = [o.festivo ? `<em class="mk r">${esc(o.festivo)}</em>` : '', o.mil ? `<em class="mk">${esc(o.mil)} ${esc(o.milEstado)}</em>` : '', o.ddPinchado ? '<em class="mk r">DD pinchado</em>' : ''].join('');
  const cod = est(o.codigo) || tipoFx(o) || '–', nom = tipoTxt(o) || 'Sin datos';
  const izq = t ? (o.franja ? FRANJA[o.franja] : '') + (o.tipo === 'TURNO' ? '' : ' · ' + nom) : nom;
  let h = `<div class="fxh"><b>${esc(izq)}</b><span class="${r.origen === 'manual' ? 'mano' : ''}">${der}</span></div>`;
  if (!t) return h + `<div class="fxb"><div class="fx1"><strong class="fxc">${esc(cod)}</strong></div>${marc ? `<div class="mks">${marc}</div>` : ''}`;
  h += `<div class="fxb"><div class="fx1"><strong class="fxc">${esc(cod)}</strong><div class="fxt"><b>${esc(t.pres)}<i></i>${esc(fin)}</b>${r.finReal ? `<span>Fin previsto ${esc(t.fin)}</span>` : ''}</div></div>${marc ? `<div class="mks">${marc}</div>` : ''}`;
  return h;
}
/* barra del turno a escala, con las horas de cada tren */
// con retraso apuntado, los trenes y el refrigerio van a su hora real
function fxBarra(t, an, fin, rt) {
  const base = E.toMin(t.pres), rel = x => { let m = E.toMin(x) - base; if (m < -60) m += 1440; return m; };
  let W = E.toMin(fin) - base; if (W <= 0) W += 1440;
  if (rt && rt.hasta > W) { W = rt.hasta; fin = E.fmt(base + W); }
  const p = m => (m / W * 100).toFixed(2), rf = an.refrigerio;
  let h = `<div class="bz" data-w="${W}" aria-hidden="true"><div class="ax"></div>`;
  if (rf) {
    const i = rt ? t.segs.findIndex(s => pausaEn(an, s) === rf) : -1, a = i > 0 ? rt.real[i - 1][1] : rf.desde - base, m = i > 0 ? rt.real[i][0] - a : rf.min;
    if (m > 0) h += `<div class="brf" style="left:${p(a)}%;width:${p(m)}%"><span>${E.dur(m)}</span></div>`;
  }
  for (const [i, s] of t.segs.entries()) { const [a, b] = rt ? rt.real[i] : [rel(s.dep), rel(s.arr)]; h += `<div class="bs ${s.tipo}" style="left:${p(a)}%;width:max(4px,calc(${p(b - a)}% - 2px));--c:${COLOR[E.linea(s)]}"></div>`; }
  h += '<div class="bh">';
  for (let m = Math.ceil((base + W * .15) / 60) * 60; m < base + W * .86; m += 60) h += `<span style="left:${p(m - base)}%">${Math.floor(m / 60) % 24}</span>`;
  return h + `<span class="e0">${esc(t.pres)}</span><span class="e1">${esc(fin)}</span></div></div>`;
}
function relDe(t) { return x => { let m = E.toMin(x) - E.toMin(t.pres); if (m < 0) m += 1440; return m; }; }
const queHace = s => s.tipo === 'T' ? '' : s.tipo === 'V' ? (s.tren === 'TX' ? 'En taxi' : 'De viajero') : s.tipo === 'AC' ? 'Actividad complementaria' : 'Reserva';
function numTren(s, i, consulta) {
  const sv = sivDe(s, sel);
  if (s.tren === 'TX') return 'Taxi';
  if (s.tipo !== 'T' && s.tipo !== 'V') return '';
  return Ruta.boton(s, sel, (s.tipo === 'V' ? 'V' : '') + esc(s.tren) + (sv && sv.sd ? ' SD' : ''), consulta ? -1 : i) + (sv && sv.siv ? `<small>SIV ${esc(sv.siv)}</small>` : '');
}
const pausaEn = (an, s) => an.pausas.find(p => E.fmt(p.hasta) === s.dep && p.est === s.orig);

/* lista de trenes */
function fxLista(o, consulta) {
  const t = o.tarea, an = o.an, r = o.rec, rel = relDe(t), rt = consulta ? null : retrasos(sel);
  let h = `<ul class="segs fl" data-f="${esc(sel)}" data-p="${esc(t.pres)}">`;
  h += `<li class="ex" data-t="0"><span class="tm">${esc(t.pres)}</span><span class="tx">Presentación en ${nomEst(t.segs[0].orig)}</span><span></span></li>`;
  t.segs.forEach((s, i) => {
    const p = i > 0 && pausaEn(an, s), ref = p && an.refrigerio === p, q = queHace(s);
    const m = p && rt ? rt.real[i][0] - rt.real[i - 1][1] : null, queda = m !== null && m !== p.min ? ` · ${m > 0 ? 'queda en ' + E.dur(m) : 'sin parada'}` : '';
    if (p) h += `<li class="pz${ref ? ' ref' : ''}"><span></span><span>${ref ? 'Refrigerio' : 'Parada'} de ${E.dur(p.min)} en ${nomEst(p.est)}${queda}</span><span></span></li>`;
    const ruta = s.orig === s.dest ? nomEst(s.orig) : `${nomEst(s.orig)} <i class="fle">→</i> ${nomEst(s.dest)}`;
    h += `<li class="sg" data-t="${rt ? rt.real[i][0] : rel(s.dep)}" data-a="${rt ? rt.real[i][1] : rel(s.arr)}" style="--c:${COLOR[E.linea(s)]}"><span class="tm">${esc(s.dep)}</span><span class="tx"><b>${ruta}</b><small>${q ? q + ' · ' : ''}${s.tipo === 'SC' || s.tipo === 'AC' ? 'hasta las' : 'llega'} ${esc(s.arr)}${s.nota ? ' · ' + esc(s.nota) : ''}</small>${rt && rt.seg[i] ? `<small class="rtd">${esc(rt.seg[i])}</small>` : ''}</span><span class="tr">${numTren(s, i, consulta)}</span></li>`;
  });
  return h + `<li class="ex" data-t="${rt?.hasta ?? rel(r.finReal || t.fin)}"><span class="tm">${esc(r.finReal || t.fin)}</span><span class="tx">Fin del turno${rt && rt.tarde ? `<small class="rtd">Con el retraso, a las ${rt.tarde}</small>` : ''}</span><span></span></li></ul>`;
}
/* límites y cuentas: una línea por dato */
function fxDatos(o) {
  const t = o.tarea, an = o.an, jor = o.jornadaReal ?? an.jornada, g = graficoPara(sel);
  const lim = (k, v, max, nota) => { const p = Math.min(100, v / max * 100), c = v > max ? 'b' : p > 90 ? 'w' : ''; return `<div class="dl lim"><span>${k}</span><b class="${c === 'b' ? 'bad' : ''}">${E.dur(v)} <i>de ${E.dur(max)}</i></b><div class="lm"><i class="${c}" style="width:${p}%"></i></div>${nota ? `<small>${nota}</small>` : ''}</div>`; };
  const f = (k, v, nota) => `<div class="dl"><span>${k}</span><b>${v}</b>${nota ? `<small>${nota}</small>` : ''}</div>`;
  let h = '<div class="dls">' + lim('Jornada', jor, E.LIMITE_JORNADA, o.exceso ? `<em class="${o.reclamar ? 'bad' : 'warn'}">Exceso de ${E.dur(o.exceso)}${!o.reclamar ? '' : o.reclamar === o.exceso ? ' para reclamar' : ', ' + E.dur(o.reclamar) + ' para reclamar'}</em>` : '');
  if (!an.esSC) h += lim(`Conducción continuada`, an.maxConduccion, E.LIMITE_CONDUCCION, o.cond ? `Desde las ${esc(o.cond.ini)}${o.cond.real ? ' (real)' : ''}. ${o.cond.corteRef ? `La corta el refrigerio a las ${esc(o.cond.corteRef)}` : `Las 5:30 se cumplen a las ${esc(o.cond.limite)}`}${an.cortado ? `; después, ${E.dur(an.tramos.slice(1).reduce((m, x) => m + x.min, 0))} sin límite` : ''}` : '');
  if (o.descanso) h += f('Descanso previo', `<span class="${o.descanso.efectivo < DESCANSO_ABS ? 'bad' : 'warn'}">${E.dur(o.descanso.efectivo)}</span>`, `Mínimo 14 h, merma de ${E.dur(o.descanso.merma)}`);
  if (!an.esSC) { h += f('Refrigerio', an.refrigerio ? E.dur(an.refrigerio.min) : 'No', an.refrigerio ? `${nomEst(an.refrigerio.est)}, ${E.fmt(an.refrigerio.desde)}–${E.fmt(an.refrigerio.hasta)}` : '');
    h += f('Minutos Tren', E.dur(an.conduccionTotal), [an.viajero ? 'Viajero ' + E.dur(an.viajero) : '', an.ac ? 'AC ' + E.dur(an.ac) : ''].filter(Boolean).join(' · ')); }
  h += '</div>';
  if (o.tipo === 'TURNO' && t.dias) h += `<p class="pie">Tarea de ${esc(t.dias)}. Gráfico en vigor desde ${esc(g.vigor.split('-').reverse().join('/'))}.</p>`;
  return h;
}
function fxAcc(o) {
  const r = o.rec, t = o.tarea, L = [];
  if (t && !(o.mil && o.milEstado !== 'pinchado' && o.milEstado !== 'trabajado')) { if (t.segs.some(s => s.tipo === 'T')) L.push(['iniciocond', 'Inicio de conducción', IC.reloj]); L.push(['finreal', 'Llegada último tren', IC.tren]); }
  L.push(['nota', r.nota ? 'Editar nota' : 'Añadir nota', IC.nota]);
  let x = '';
  if (o.mil && o.tipo === 'MIL') x += `<button class="btn" data-a="librado">Marcar librado</button><button class="btn" data-a="trabajado">Hice la reserva</button>${r.milEstado ? '<button class="btn" data-a="milauto">Volver a automático</button>' : ''}`;
  if (r.origen === 'manual' && r.anterior) x += '<button class="btn" data-a="deshacer">Deshacer cambio</button>';
  return `<div class="fxa"><button class="btn p" data-a="cambiar">Cambiar turno</button><div class="trio n${L.length}">${L.map(([a, n, i]) => `<button data-a="${a}">${ico(i)}<span>${n}</span></button>`).join('')}</div>${x ? `<div class="mas">${x}</div>` : ''}</div>`;
}
const htmlDia0 = htmlDia;
htmlDia = function (consulta) {
  if (!nuevo()) return htmlDia0(consulta);
  const o = resolver(sel), r = o.rec, t = o.tarea, an = o.an;
  const rt = t && an && !consulta ? retrasos(sel) : null;
  let av = ''; for (const f of o.flags.filter(x => !x.kpi)) av += `<p class="${f.c === 'b' ? 'bad' : 'warn'}"><b>${esc(f.t)}</b></p>`;
  if (rt) for (const a of rt.avisos) av += `<p class="bad"><b>${esc(a)}</b></p>`;
  if (r.etiqueta && !t) av += `<p class="note">${esc(r.etiqueta)}</p>`;
  if (o.tipo === 'VACIO') av += '<p class="note">No hay datos para este día. Importa tu mensual o pon la clave a mano.</p>';
  let h = `<article class="card fx ${claseFx(o)}">${fxCab(o, consulta)}`;
  if (t && an) h += fxBarra(t, an, r.finReal || t.fin, rt);
  h += '</div>' + (av ? `<div class="fxv">${av}</div>` : '');
  if (r.nota && !consulta) h += `<p class="fxn">${esc(r.nota)}</p>`;
  if (t && an) h += `<div class="fxl">${fxLista(o, consulta)}</div>`;
  h += '</article>';
  if (t && an) h += `<section class="card fxd">${fxDatos(o)}</section>`;
  if (consulta) return h;
  h += fxAcc(o);
  const hist = S.cambios.filter(c => c.fecha === sel);
  if (hist.length) h += '<p class="note"><b>Cambios:</b><br>' + hist.map(c => `${esc(c.de || '—')} → ${esc(c.a)} · ${esc(c.motivo)}${c.quien ? ' (' + esc(c.quien) + ')' : ''} · ${esc(new Date(c.ts).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }))}`).join('<br>') + '</p>';
  return h;
};
/* "ahora" también en la barra */
const marcarAhora0 = marcarAhora;
marcarAhora = function () {
  marcarAhora0(); if (!nuevo()) return; const b = $('#v-dia .bz'), ul = $('#v-dia .segs'); if (!b || !ul) return;
  const v = b.querySelector('.bn'); if (v) v.remove();
  const ini = parseISO(ul.dataset.f), [hh, mm] = ul.dataset.p.split(':').map(Number); ini.setHours(hh, mm, 0, 0);
  const n = (Date.now() - ini) / 60000, W = +b.dataset.w; if (n < 0 || n > W) return;
  const d = document.createElement('div'); d.className = 'bn'; d.style.left = n / W * 100 + '%'; b.appendChild(d);
};

/* ---------- Resumen ---------- */
// una LZA apuntada en un año gasta una LZ del año anterior (en V1 y en V2)
const statsAnio0 = statsAnio;
statsAnio = function (y) {
  const s = statsAnio0(y), sig = String(+y + 1);
  s.lzSig = Object.keys(S.dias).filter(f => f.startsWith(sig) && S.dias[f].codigo === 'LZA').length; s.lz += s.lzSig;
  return s;
};
const diasTxt = n => n + (n === 1 ? ' día' : ' días');
const puntos = (n, max) => `<span class="pts" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const quinientas = `<details class="que"><summary>Qué cuenta como trabajado</summary><p>Cada día que en tu anual tiene clave asignada, también formación y RM, aunque luego lo cambies por LZ, una baja u otra licencia. Sin anual cargado, cuenta lo que tengas ese día. No cuentan vacaciones ni descansos. Cada día por encima de 215 te lo deben.</p></details>`;
function resMarcador(s, y) {
  const deb = Math.max(0, s.trab - 215), W = Math.max(215, s.trab), p = v => (v / W * 100).toFixed(2);
  const ya = Math.min(s.trabHoy, s.trab);
  return `<div class="mcn"><strong>${s.trab}</strong><span>días trabajados<br>en ${y}</span>${deb ? `<em>Te deben<b>${diasTxt(deb)}</b></em>` : ''}</div>
    <div class="mbar"><div><i class="h" style="width:${p(ya)}%"></i><i class="f" style="width:${p(s.trab - ya)}%"></i></div>${deb ? `<u style="left:${p(215)}%"></u>` : ''}</div>
    <div class="mley"><span><i class="h"></i>${ya} hasta hoy</span>${s.trab > ya ? `<span><i class="f"></i>${s.trab - ya} por delante</span>` : ''}<b>${deb ? 'Tope: 215' : s.trab === 215 ? 'Justo en 215' : `Faltan ${215 - s.trab} para 215`}</b></div>${s.meses < 12 ? `<p class="pie">Hay datos cargados de ${s.meses} ${s.meses === 1 ? 'mes' : 'meses'} de ${y}.</p>` : ''}`;
}
// las claves que no están en ningún gráfico cargado van como intermedio
const claseDia = o => o.tipo === 'F' ? 'M' : o.tipo === 'DESC' || (o.tipo === 'DD' && !o.ddPinchado) ? 'D' : o.tipo === 'VA' ? 'V' : o.mil && o.tipo === 'MIL' ? 'R' : o.franja ? o.franja : o.tipo === 'TURNO' ? 'I' : o.tipo === 'VACIO' ? 'N' : 'L';
function contar(y) {
  const m = Array.from({ length: 12 }, () => ({ M:0, I:0, T:0, R:0, L:0, D:0, V:0, N:0, jor:0, dias:[] }));
  for (let d = new Date(+y, 0, 1); d.getFullYear() === +y; d.setDate(d.getDate() + 1)) { const f = iso(d), o = resolver(f), c = claseDia(o), x = m[d.getMonth()]; x[c]++; if (o.an) x.jor += o.jornadaReal ?? o.an.jornada; x.dias.push([f, c]); }
  return m;
}
const NCL = { M:'Mañana y formación', I:'Intermedio', T:'Tarde', R:'7mil', L:'Licencias', D:'Descanso', V:'Vacaciones' };
function resAnio(y) {
  const m = contar(y), hoy = iso(new Date()), tot = {}; for (const x of m) for (const k in NCL) tot[k] = (tot[k] || 0) + x[k];
  return `<div class="anio">${m.map((x, i) => `<div class="am"><b>${MESES[i].slice(0, 3)}</b><div>${x.dias.map(([f, c]) => `<button class="k${c}${f === hoy ? ' hy' : ''}" data-ir="${f}" tabindex="-1" aria-label="${esc(fechaCorta(f))}"></button>`).join('')}</div></div>`).join('')}</div>
    <div class="aley">${Object.keys(NCL).filter(k => tot[k]).map(k => `<span><i class="k${k}"></i>${NCL[k]} <b>${tot[k]}</b></span>`).join('')}</div>`;
}
const renderRes0 = renderRes;
renderRes = function () {
  if (!nuevo()) return renderRes0();
  const y = String(mes.y), s = statsAnio(y), dd = avisosDD(y);
  const sig = String(+y + 1), lzSig = s.lzSig, lzT = s.lz;
  const lzNota = [lzSig ? `${lzSig} como LZA en ${sig}` : '', s.lza ? `Aparte, ${s.lza} LZA que ${s.lza === 1 ? 'gasta' : 'gastan'} de ${+y - 1}` : ''].filter(Boolean).join('. ');
  const fechas = L => L.slice(0, 4).map(([f, m]) => `${fechaCorta(f).replace(/ de (...).*/, ' $1')} (${E.dur(m)})`).join(', ') + (L.length > 4 ? ` y ${L.length - 4} más` : '');
  const fila = (k, v, nota, c) => `<div class="dl"><span>${k}</span><b class="${c || ''}">${v}</b>${nota ? `<small>${nota}</small>` : ''}</div>`;
  let h = `<section class="card mc">${resMarcador(s, y)}${resAnio(y)}${quinientas}</section>`;
  if (dd.avisos.length) h += `<div class="fxv sola">${dd.avisos.map(a => `<p class="warn"><b>${esc(a)}</b></p>`).join('')}</div>`;
  const ex = [];
  if (s.reclamar) ex.push(fila('Para reclamar, por retrasos', E.dur(s.reclamar), '', 'bad'));
  if (s.excPrev) ex.push(fila('Exceso ya previsto en el gráfico', E.dur(s.excPrev)));
  if (s.exceso) ex.push(fila('Exceso total sobre 7:13', E.dur(s.exceso), fechas(s.excesos)));
  if (s.merma) ex.push(fila('Merma de descanso (menos de 14 h)', E.dur(s.merma), fechas(s.mermas), 'warn'));
  if (s.alertas) ex.push(fila('Días con aviso', s.alertas, 'Por conducción o por jornada'));
  h += `<h3 class="gt">Excesos y mermas</h3><section class="card"><div class="dls">${ex.join('') || '<p class="pie">Nada apuntado este año.</p>'}</div></section>`;
  h += `<h3 class="gt">Libranzas</h3><section class="card"><div class="dls">
    <div class="dl cp"><span>LZ gastadas</span>${puntos(lzT, 6)}<b>${lzT} <i>de 6</i></b>${lzNota ? `<small>${lzNota}</small>` : ''}</div>
    <div class="dl cp"><span>DD pinchados</span>${puntos(s.ddPin, 4)}<b>${s.ddPin} <i>de 4</i></b></div>
    ${s.milTot ? `<div class="dl cp"><span>7mil librados</span><span></span><b>${s.milLib} <i>de ${s.milTot}</i></b>${[s.milPin ? 'Pinchados ' + s.milPin : '', s.milTrab ? 'reserva hecha ' + s.milTrab : '', s.milPend ? 'pendientes ' + s.milPend : ''].filter(Boolean).length ? `<small>${[s.milPin ? 'Pinchados ' + s.milPin : '', s.milTrab ? 'reserva hecha ' + s.milTrab : '', s.milPend ? 'pendientes ' + s.milPend : ''].filter(Boolean).join(' · ')}</small>` : ''}</div>` : ''}
  </div></section>`;
  const T = [['Turnos con tarea', s.turnos], ['Reservas SC con clave', s.sc], ['Descansos', s.desc], ['Vacaciones', s.va], ['Descanso compensatorio (DC)', s.dc], ['DCA, del año pasado', s.dca], ['Formación', s.f], ['Reconocimiento médico', s.rm], ['Jornadas de transición', s.jt], ['Licencia de traslado', s.lt], ['Otras licencias y bajas', s.lic], ...(s.milTot ? [] : [['7mil', 0]])];
  const cero = T.filter(x => !x[1]).map(x => x[0]);
  h += `<h3 class="gt">Tu año en números</h3><section class="card"><div class="dls">${fila('Horas de jornada', E.dur(s.jornada))}${fila('Minutos Tren', E.dur(s.cond), s.cond.toLocaleString('es-ES') + ' min')}${T.filter(x => x[1]).map(x => fila(x[0], x[1])).join('')}</div>${cero.length ? `<p class="pie">Sin ninguno: ${cero.map((c, i) => i ? c.replace(/^[A-ZÁ](?=[a-zá])/, m => m.toLowerCase()) : c).join(', ')}.</p>` : ''}</section>`;
  $('#v-res').innerHTML = h;
};
document.addEventListener('click', e => { const b = e.target.closest('[data-ir]'); if (!b) return; const d = parseISO(b.dataset.ir); mes = { y: d.getFullYear(), m: d.getMonth() }; if (!b.dataset.mes) sel = b.dataset.ir; vista = 'cal'; render(); scrollTo(0, 0); });

/* ---------- Teléfonos: maquinistas por residencia y teléfonos de interés (en V1 y en V2) ---------- */
// [[grupo, [[nombre, interno, exterior], ...]], ...]. Es un listado interno, como el horario: en la app de Claude viene
// dentro; en la de compañeros llega cifrado con la contraseña de grupo (telefonos.json) y se guarda en el móvil
let TELS = /*TELEFONOS*/[];
const telsValidos = t => Array.isArray(t) && t.length && t.every(g => Array.isArray(g) && Array.isArray(g[1]));
if (SOLO) try { const t = JSON.parse(localStorage.getItem('turnos-telefonos')); if (telsValidos(t)) TELS = t; } catch {}
async function publicarTels() {
  if (SOLO || !Store.db || !S.perfil.grupo || !TELS.length) return;
  const ref = Store.db.doc('compartido/telefonos'), d = await ref.get();
  if (d.exists && d.data().cifrado) try { if (JSON.stringify(await descifrarGrupo(JSON.parse(d.data().cifrado), S.perfil.grupo)) === JSON.stringify(TELS)) return; } catch {}
  await ref.set({ cifrado: JSON.stringify(await cifrarGrupo(TELS, S.perfil.grupo)), actualizado: new Date().toISOString() });
}
async function recibirTels() {
  if (!SOLO || !S.perfil.grupo) return;
  const r = await fetch('telefonos.json', { cache: 'no-cache' }); if (!r.ok) return;
  const env = await r.json(); if (!env || !env.sal || localStorage.getItem('turnos-telefonos-s') === env.sal) return;
  const t = await descifrarGrupo(env, S.perfil.grupo); if (!telsValidos(t)) return;
  TELS = t; localStorage.setItem('turnos-telefonos', JSON.stringify(t)); localStorage.setItem('turnos-telefonos-s', env.sal);
  const a = document.activeElement; if (vista === 'dat' && !(a && a.closest('#v-dat') && a.matches('input,select'))) render();
}
const sincronizar0 = Ruta.sincronizar;
Ruta.sincronizar = () => { sincronizar0(); (SOLO ? recibirTels() : publicarTels()).catch(() => {}); };
let telSec = 'maq';
const telNum = (n, q) => n ? `<a href="tel:${esc(String(n).replace(/[^\d+]/g, ''))}">${q ? `<small>${q}</small>` : ''}${esc(n)}</a>` : '';
renderContactos = function () {
  const q = normNom(contQ), va = n => !q || q.split(' ').every(w => normNom(n).includes(w));
  const L = Object.values(S.contactos || {}).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const orden = [...RESIDENCIAS].sort((a, b) => (b[0] === miRes()) - (a[0] === miRes())), faltan = [];
  const bloque = (t, filas, n) => `<h4 class="tlg">${t}${n ? `<span>${n}</span>` : ''}</h4><ul class="contl">${filas}</ul>`;
  const maq = orden.map(([k, n]) => {
    const R = L.filter(c => (c.residencia || 'GIJON') === k), V = R.filter(c => va(c.nombre));
    if (!R.length) faltan.push(n);
    return V.length ? bloque(n, V.map(c => `<li><span>${esc(c.nombre)}</span>${telNum(c.telefono)}</li>`).join(''), V.length) : '';
  }).join('');
  const int = TELS.map(([g, F]) => { const V = F.filter(f => va(f[0]) || va(g)); return V.length ? bloque(g, V.map(([n, i, x]) => `<li class="dos"><span>${esc(n)}</span><div>${telNum(i, 'Interno')}${telNum(x, 'Exterior')}</div></li>`).join('')) : ''; }).join('');
  const pie = faltan.length ? `<p class="note">Aún sin teléfonos: ${faltan.join(', ').replace(/, ([^,]*)$/, ' y $1')}. Los de Gijón salen de los asignas.</p>` : '';
  const cuerpo = q ? (maq + int || '<p class="note">Nada con ese nombre.</p>') : telSec === 'int' && TELS.length ? int : (maq || '<p class="note">Aparecerán aquí cuando se cargue un semanal: salen junto a cada nombre en el asigna.</p>') + (L.length ? pie : '');
  return `<div class="card" id="cont"><h3>Teléfonos</h3>
    ${q || !TELS.length ? '' : `<div class="seg3 seg22">${[['maq', 'Maquinistas'], ['int', 'De interés']].map(([k, n]) => `<button type="button" data-tels="${k}" aria-pressed="${telSec === k}">${n}</button>`).join('')}</div>`}
    <label class="f" for="contq">Buscar</label><input id="contq" type="search" value="${esc(contQ)}" placeholder="${TELS.length ? 'Persona, estación, CTC…' : 'Nombre o apellido'}" autocomplete="off">
    <div class="tlc">${cuerpo}</div></div>`;
};
document.addEventListener('click', e => { const b = e.target.closest('[data-tels]'); if (!b) return; telSec = b.dataset.tels; const c = $('#cont'); if (c) c.outerHTML = renderContactos(); });

/* ---------- Datos: ajustes con filas que se abren ---------- */
let abierta = '';
const renderDat0 = renderDat;
renderDat = function () {
  renderDat0(); if (!nuevo()) return;
  const v = $('#v-dat'), C = [...v.querySelectorAll('.card')], ver = v.querySelector('.ver');
  const por = t => C.find(c => (c.querySelector('h3') || {}).textContent && c.querySelector('h3').textContent.trim().startsWith(t));
  const uc = S.perfil.ultimaCopia, ult = uc ? Math.floor((Date.now() - uc) / 864e5) : null, gs = graficos(), nc = Object.keys(S.contactos || {}).length;
  const F = {
    perfil: ['Tu perfil', IC.persona, '', por('Tu perfil')], imp: ['Cargar turnos', IC.baja, '', por('Importar')], gra: ['Gráficos de tareas', IC.tabla, gs.length + (gs.length === 1 ? ' cargado' : ' cargados'), por('Gráficos')],
    comp: ['Compartir mi cuadro', IC.grupo, S.perfil.compartir ? 'Sí' : 'No', por('Compartir')], tel: ['Teléfonos', IC.tel, String(nc + TELS.reduce((t, g) => t + g[1].length, 0)), por('Teléfonos')],
    apa: ['Apariencia', IC.sol, { claro:'Claro', oscuro:'Oscuro', auto:'Automático' }[modoAp()], por('Apariencia')], exp: ['Llevar al calendario', IC.cal, '', por('Exportar')],
    bk: ['Copia de seguridad', IC.copia, ult === null ? 'Ninguna' : ult === 0 ? 'Hoy' : ult === 1 ? 'Ayer' : `Hace ${ult} días`, por('Copia'), ult === null || ult > 30]
  };
  const cons = por('Consultar'); v.innerHTML = '';
  const ap = F.apa[3]; { const b = ap.querySelector('.tema'); if (b) { const d = document.createElement('div'); d.className = 'seg3'; d.innerHTML = [['claro', 'Claro'], ['oscuro', 'Oscuro'], ['auto', 'Automático']].map(([k, n]) => `<button data-modo="${k}" aria-pressed="${modoAp() === k}">${n}</button>`).join(''); b.replaceWith(d); } }
  const grupo = (tit, ks) => { const w = document.createElement('div'); w.className = 'gp'; if (tit) w.innerHTML = `<h3 class="gt">${tit}</h3>`; const c = document.createElement('section'); c.className = 'card filas'; w.append(c);
    for (const k of ks) { const [n, i, d, cont, alerta] = F[k]; if (!cont) continue; const b = document.createElement('button'), on = abierta === k; b.type = 'button'; b.className = 'fila' + (k === 'perfil' ? ' yo' : ''); b.dataset.fila = k; b.setAttribute('aria-expanded', on);
      b.innerHTML = k === 'perfil' ? `<span class="ic">${ico(i)}</span><span class="nm">${esc(S.perfil.nombre || 'Pon tu nombre')}<small>${esc(resNom())}${S.perfil.grupo ? ' · recibes los semanales' : ' · sin contraseña de grupo'}</small></span><span class="fl">${ico(IC.fl)}</span>` : `<span class="ic">${ico(i)}</span><span class="nm">${n}</span><span class="vl${alerta ? ' warn' : ''}">${esc(d)}</span><span class="fl">${ico(IC.fl)}</span>`;
      const q = document.createElement('div'); q.className = 'dentro'; q.hidden = !on; q.append(cont); c.append(b, q); }
    v.append(w); };
  grupo('', ['perfil']);
  cons.classList.add('cta'); v.append(cons);
  grupo('Turnos', ['imp', 'gra', 'exp']); grupo('Compañeros', ['comp', 'tel']); grupo('App', ['apa', 'bk']);
  if (ver) v.append(ver);
};
document.addEventListener('click', e => { const b = e.target.closest('[data-fila]'); if (!b) return; const k = b.dataset.fila; abierta = abierta === k ? '' : k;
  document.querySelectorAll('[data-fila]').forEach(x => { const on = x.dataset.fila === abierta; x.setAttribute('aria-expanded', on); x.nextElementSibling.hidden = !on; }); });
/* Claro, Oscuro o Automático. El que hubiera elegido la luna sigue en oscuro, ahora también con el iPhone en claro */
const lsModo = k => { try { return localStorage.getItem(k); } catch { return null; } };
function modoAp() {
  if (S.perfil.modo) return S.perfil.modo;
  if (S.perfil.tema === undefined && lsModo('turnos-modo')) return lsModo('turnos-modo');
  return (S.perfil.tema ?? lsModo('turnos-tema')) === 'pastel' ? 'claro' : 'oscuro';
}
const sisOscuro = matchMedia('(prefers-color-scheme:dark)');
const aplicarTema0 = aplicarTema;
aplicarTema = function (t) {
  if (!nuevo()) { delete PR.dataset.modo; return aplicarTema0(t ?? S.perfil.tema ?? lsModo('turnos-tema') ?? ''); }
  const m = modoAp(), v = PR.dataset.theme, osc = m === 'oscuro' || (m === 'auto' && (v ? v === 'dark' : sisOscuro.matches));
  PR.dataset.modo = osc ? 'oscuro' : 'claro'; aplicarTema0(osc ? '' : 'pastel');
  try { localStorage.setItem('turnos-modo', m); } catch {}
};
sisOscuro.addEventListener('change', () => { if (nuevo()) aplicarTema(); });
new MutationObserver(() => { if (nuevo()) aplicarTema(); }).observe(PR, { attributes: true, attributeFilter: ['data-theme'] });
document.addEventListener('click', e => { const b = e.target.closest('[data-modo]'); if (!b || b === PR) return; const m = b.dataset.modo; S.perfil = { ...S.perfil, modo: m }; aplicarTema(); S.perfil.tema = PR.dataset.tema === 'pastel' ? 'pastel' : ''; Store.guardar(); render(); });

// la luna de V1 también cambia lo elegido en V2 (antes de que app.js guarde)
document.addEventListener('click', e => { if (!nuevo() && e.target.closest('[data-a=tema]')) S.perfil = { ...S.perfil, modo: S.perfil.tema === 'pastel' ? 'oscuro' : 'claro' }; }, true);

/* ---------- cabecera ---------- */
const render0 = render;
render = function () {
  render0();
  if (!nuevo()) { delete PR.dataset.vista; $('#hoy').hidden = false; return; }
  PR.dataset.vista = vista;
  if (vista === 'dia') { const d = parseISO(sel); $('#titulo').textContent = DIAS[d.getDay()] + ' ' + d.getDate(); $('#sub').textContent = MESES[d.getMonth()][0].toUpperCase() + MESES[d.getMonth()].slice(1) + ' ' + d.getFullYear(); }
  if (vista === 'dat') $('#sub').textContent = '';
  $('#hoy').hidden = vista === 'dat';
};
/* ---------- resumen del día en el mes (V2): Residencia y Cambiar turno a mano, junto a la clave ---------- */
const IC_CAMBIO = '<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>';
const renderPrevia0 = renderPrevia;
renderPrevia = function () {
  renderPrevia0(); if (!nuevo()) return;
  const c = $('#previa .previa'); if (!c) return;
  const ph = c.querySelector('.ph'), pr = c.querySelector('.pr'), pd = ph.querySelector('.pd'), pc = pr.querySelector('.pc'), nt = pr.querySelector('.note');
  const f = parseISO(sel); pd.textContent = `${DIAS[f.getDay()]} ${f.getDate()} ${MESES[f.getMonth()].slice(0, 3)}`;
  nt.textContent = nt.textContent.replace(/^Turno · /, ''); if (nt.textContent === pc.textContent || nt.textContent === 'Turno') nt.remove();
  const w = document.createElement('div'), i = document.createElement('div'), b = document.createElement('div');
  w.className = 'pcab'; i.className = 'iz'; b.className = 'par'; i.append(ph, pr);
  b.innerHTML = `<button type="button" data-a="residencia">${ico(IC.grupo)}<span>Residencia</span></button><button type="button" data-a="cambiar" aria-label="Cambiar turno">${ico(IC_CAMBIO)}<span>Cambiar</span></button>`;
  c.querySelectorAll('.acts [data-a=residencia],.acts [data-a=cambiar]').forEach(x => x.remove());
  w.append(i, b); c.prepend(w);
};

/* ---------- leyenda del mes en V2 (la de V1 está en shell.html) ---------- */
$('#v-cal .leg').insertAdjacentHTML('afterend', `<div class="leg2">${[
  [['fM', 'Mañana'], ['fI', 'Intermedio'], ['fT', 'Tarde']],
  [['fD', 'Descanso'], ['fDD', 'DD'], ['fVA', 'VA'], ['fSC', 'SC'], ['f7', '7mil/8mil']],
  [['fH', 'Hoy'], ['fF', 'Festivo', '8'], ['fMan', 'Cambiado a mano']],
  [['fl', 'GB–LA', '', 'la'], ['fl', 'GB–OV', '', 'ov'], ['fl', 'GB–CU', '', 'cu']],
  [['sg', 'Distinto del gráfico', '≠'], ['sg', 'Descanso de menos de 14 h', 'z'], ['sg', 'Aviso', '!'], ['sg r', 'DD pinchado', 'P']]
].map(g => `<div>${g.map(([c, t, x, l]) => `<span><i class="${c}"${l ? ` style="background:var(--${l})"` : ''} aria-hidden="true">${x || ''}</i>${t}</span>`).join('')}</div>`).join('')}</div>`);

/* ---------- V1 o V2 ---------- */
const ICT = { dia: IC.tren, dat: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.800"/><circle cx="8" cy="17" r="2.800"/>' }, ICT0 = {};
for (const v in ICT) ICT0[v] = $(`.tabs [data-v=${v}] svg`).outerHTML;
const iconos = () => { for (const v in ICT) $(`.tabs [data-v=${v}] svg`).outerHTML = nuevo() ? ico(ICT[v]) : ICT0[v]; };
iconos();
const aplicarDiseno0 = aplicarDiseno;
aplicarDiseno = function () {
  aplicarDiseno0();
  if (esV2()) PR.dataset.p = '1'; else delete PR.dataset.p;
  iconos(); aplicarTema();
};
