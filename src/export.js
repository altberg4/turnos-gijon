/* ---------- exportar a calendario ---------- */
const EXP = { cals: null, cal: null, plan: null, msg: '' };
const NOMBRE_DIA = { DESC:'Descanso', DD:'DD', VA:'Vacaciones', JT:'JT', F:'Formación', RM:'RM', LT:'LT' };
function tituloEvento(o) {
  const c = o.codigo || '';
  if (/^3\d{3}$/.test(c)) return c.slice(1);           // como en tu calendario: 195, 196…
  if (o.tarea) return c;
  if (o.tipo === 'LZ' || o.tipo === 'DC' || o.tipo === 'LIC') return c;     // LZ, LZA, DC, DCA
  return NOMBRE_DIA[o.tipo] || c;
}
function notaEvento(o) {
  if (!o.tarea) return '';
  const st = s => E.ST_NAME[s] || s, partes = [];
  for (const s of o.tarea.segs || []) {
    if (s.tipo === 'T' && s.orig === 'GB') partes.push(`${st(s.dest)} ${s.dep}`);
    else if (s.tipo === 'V') partes.push(`viajero a ${st(s.dest)} ${s.dep}`);
  }
  if (!partes.length) for (const s of o.tarea.segs || []) if (s.tipo === 'T') { partes.push(`${st(s.orig)} ${s.dep}`); break; }
  const lin = [];
  if (partes.length) lin.push(partes.join(', '));
  if (o.an && o.an.refrigerio) lin.push(`Refrigerio ${E.fmt(o.an.refrigerio.desde)}–${E.fmt(o.an.refrigerio.hasta)} en ${st(o.an.refrigerio.est)}`);
  if (o.mil && o.milEstado === 'librado') lin.push('Reserva librada');
  if (o.mil && o.milEstado === 'pendiente') lin.push('Reserva: aún puede salir turno');
  return lin.join('\n');
}
function eventoDe(f) {
  const o = resolver(f);
  if (o.tipo === 'VACIO' || !o.codigo) return null;
  const ev = { fecha: f, summary: tituloEvento(o), description: notaEvento(o) };
  if (o.tarea) {
    const ini = o.tarea.pres, fin = o.rec.finReal || o.tarea.fin;
    const fFin = E.toMin(fin) < E.toMin(ini) ? addDays(f, 1) : f;
    ev.period = { type:'DATE_TIME', start:{ dateTime:`${f}T${ini}:00`, timeZone:'Europe/Madrid' }, end:{ dateTime:`${fFin}T${fin}:00`, timeZone:'Europe/Madrid' } };
  } else ev.period = { type:'DATE', start:{ date:f }, end:{ date:addDays(f, 1) } };
  return ev;
}
function mesesRango(desde, hasta) {
  const out = []; let [y, m] = desde.split('-').map(Number); const [y2, m2] = hasta.split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) { out.push(`${y}-${pad(m)}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
function eventosRango(desde, hasta) {
  const ev = [];
  for (const ym of mesesRango(desde, hasta)) {
    const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate();
    for (let d = 1; d <= n; d++) { const e = eventoDe(`${ym}-${pad(d)}`); if (e) ev.push(e); }
  }
  return ev;
}
/* .ics */
function icsTxt(evs) {
  const esc2 = s => String(s).replace(/\\/g,'\\\\').replace(/;/g,'\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
  const loc = (fecha, hora) => fecha.replace(/-/g,'') + 'T' + hora.replace(':','') + '00';
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const L = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mis turnos Gijon//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Turnos','X-WR-TIMEZONE:Europe/Madrid',
    'BEGIN:VTIMEZONE','TZID:Europe/Madrid','BEGIN:DAYLIGHT','TZOFFSETFROM:+0100','TZOFFSETTO:+0200','TZNAME:CEST','DTSTART:19700329T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU','END:DAYLIGHT','BEGIN:STANDARD','TZOFFSETFROM:+0200','TZOFFSETTO:+0100','TZNAME:CET','DTSTART:19701025T030000','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE'];
  for (const e of evs) {
    L.push('BEGIN:VEVENT', `UID:${e.fecha}@mis-turnos-gijon`, `DTSTAMP:${stamp}`, `SUMMARY:${esc2(e.summary)}`);
    if (e.period.type === 'DATE') L.push(`DTSTART;VALUE=DATE:${e.fecha.replace(/-/g,'')}`, `DTEND;VALUE=DATE:${e.period.end.date.replace(/-/g,'')}`, 'TRANSP:TRANSPARENT');
    else { const s = e.period.start.dateTime, en = e.period.end.dateTime; L.push(`DTSTART;TZID=Europe/Madrid:${loc(s.slice(0,10), s.slice(11,16))}`, `DTEND;TZID=Europe/Madrid:${loc(en.slice(0,10), en.slice(11,16))}`); }
    if (e.description) L.push(`DESCRIPTION:${esc2(e.description)}`);
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}
async function exportarIcs() {
  const { desde, hasta } = rangoExp(); const evs = eventosRango(desde, hasta);
  if (!evs.length) return expMsg('No hay días cargados en esos meses.');
  const dl = await claude.use('downloads').catch(() => null);
  const name = `turnos_${desde}${hasta !== desde ? '_' + hasta : ''}.ics`;
  if (!dl) {
    if (!SOLO) return expMsg('Este visor no permite descargar archivos.');
    const u = URL.createObjectURL(new Blob([icsTxt(evs)], { type: 'text/calendar' }));
    const l = document.createElement('a'); l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    return expMsg(`Archivo ${name} con ${evs.length} días. Ábrelo y el iPhone te ofrecerá añadirlos al calendario.`);
  }
  try { await dl.save({ filename: name, data: new Blob([icsTxt(evs)], { type: 'text/calendar' }) }); expMsg(`Archivo ${name} listo con ${evs.length} días. Ábrelo y el iPhone te ofrecerá añadirlos al calendario.`); }
  catch (e) { expMsg('No se descargó el archivo' + (e && e.code ? ` (${e.code})` : '') + '.'); }
}
/* Notion Calendar (tu calendario de Google "Turnos Alvaro") */
const NS = 'Notion';
const payloadDe = r => { let p = r && r.payload; if (typeof p === 'string') { try { p = JSON.parse(p); } catch {} } return p || {}; };
const errTxt = e => {
  const c = e && e.code;
  if (c === 'server_not_connected') return 'No tienes Notion conectado. Añádelo en claude.ai, Ajustes, Conectores.';
  if (c === 'needs_reauth') return 'Tu conexión con Notion ha caducado. Vuelve a conectarla en claude.ai, Ajustes, Conectores.';
  if (c === 'not_in_manifest' || c === 'approval_required') return 'Hace falta que permitas a la app usar Notion (claude.ai te lo pregunta al pulsar el botón).';
  if (c === 'not_granted' || c === 'capability_disabled') return 'Desde aquí no se puede usar Notion. Abre la app dentro de claude.ai.';
  if (c === 'tool_error') return 'Notion respondió con un error: ' + (e.message || '').slice(0, 160);
  return 'No se pudo hablar con Notion' + (c ? ` (${c})` : '') + '. Prueba otra vez en un momento.';
};
async function cargarCalendarios() {
  const mcp = await claude.use('mcp'); if (!mcp) return expMsg('Desde aquí no se puede usar Notion. Abre la app dentro de claude.ai.');
  expMsg('Buscando tus calendarios…');
  try {
    const p = payloadDe(await mcp.callTool(NS, 'notion-calendar-list-calendars', {}));
    const cals = [];
    for (const a of p.accounts || []) for (const c of a.calendars || []) if (!c.isReadOnly) cals.push({ accountId: c.accountId || a.accountId, calendarId: c.calendarId, name: c.name, prov: a.providerName || '' });
    EXP.cals = cals;
    const pref = S.perfil.calExport;
    EXP.cal = cals.find(c => pref && c.calendarId === pref) || cals.find(c => /turnos\s*alvaro/i.test(c.name)) || cals.find(c => /turnos/i.test(c.name) && c.prov === 'google') || cals.find(c => /turnos/i.test(c.name)) || null;
    expMsg(cals.length ? '' : 'No he encontrado calendarios donde se pueda escribir.');
  } catch (e) { expMsg(errTxt(e)); }
}
const mismoPeriodo = (a, b) => {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'DATE') return a.start.date === b.start.date && a.end.date === b.end.date;
  const t = x => Date.parse(x.dateTime.length <= 19 ? x.dateTime + '+01:00' : x.dateTime);
  // comparamos la hora local (Madrid) escrita, sin depender del offset
  const loc = x => x.dateTime.slice(0, 16);
  return (loc(a.start) === loc(b.start) && loc(a.end) === loc(b.end)) || (t(a.start) === t(b.start) && t(a.end) === t(b.end));
};
async function planNotion() {
  if (!EXP.cal) return expMsg('Elige primero el calendario.');
  const mcp = await claude.use('mcp'); if (!mcp) return expMsg('Desde aquí no se puede usar Notion.');
  const { desde, hasta } = rangoExp(), evs = eventosRango(desde, hasta);
  if (!evs.length) return expMsg('No hay días cargados en esos meses.');
  const exist = {};
  try {
    for (const ym of mesesRango(desde, hasta)) {
      expMsg(`Leyendo lo que ya tienes en ${MESES[+ym.slice(5)-1]}…`);
      const [y, m] = ym.split('-').map(Number), fin = new Date(y, m, 1);
      const p = payloadDe(await mcp.callTool(NS, 'notion-calendar-list-events', { timeMin: `${ym}-01T00:00:00+01:00`, timeMax: `${fin.getFullYear()}-${pad(fin.getMonth()+1)}-01T00:00:00+01:00`, timeZone: 'Europe/Madrid' }, { cache: false }));
      for (const a of p.accounts || []) for (const c of a.calendars || []) {
        if (c.calendarId !== EXP.cal.calendarId) continue;
        for (const ev of c.events || []) {
          const d = ev.period && (ev.period.type === 'DATE' ? ev.period.start.date : String(ev.period.start.dateTime || '').slice(0, 10));
          if (d && !exist[d]) exist[d] = ev;
        }
      }
    }
  } catch (e) { return expMsg(errTxt(e)); }
  const crear = [], cambiar = []; let iguales = 0;
  for (const e of evs) {
    const x = exist[e.fecha];
    if (!x) crear.push(e);
    else if (x.summary === e.summary && mismoPeriodo(x.period, e.period)) iguales++; // tus notas de la descripción no se tocan
    else cambiar.push({ e, x });
  }
  EXP.plan = { crear, cambiar, iguales, desde, hasta };
  expMsg('');
}
async function enviarNotion() {
  const P = EXP.plan; if (!P) return;
  const mcp = await claude.use('mcp'); if (!mcp) return;
  const cal = { accountId: EXP.cal.accountId, calendarId: EXP.cal.calendarId };
  let hechos = 0;
  try {
    for (let i = 0; i < P.crear.length; i += 50) {
      const lote = P.crear.slice(i, i + 50).map(e => ({ summary: e.summary, period: e.period, calendar: cal, disableConferencing: true, ...(e.description ? { description: e.description } : {}) }));
      expMsg(`Creando eventos… ${hechos}/${P.crear.length + P.cambiar.length}`);
      await mcp.callTool(NS, 'notion-calendar-create-events', { timeZone: 'Europe/Madrid', events: lote }, { cache: false });
      hechos += lote.length;
    }
    for (let i = 0; i < P.cambiar.length; i += 50) {
      const lote = P.cambiar.slice(i, i + 50).map(({ e, x }) => ({ updateType: 'UPDATE', event: { calendar: cal, eventId: x.eventId, eventSummary: x.summary }, update: { summary: e.summary, period: e.period, ...(x.description ? {} : e.description ? { description: e.description } : {}) } }));
      expMsg(`Actualizando eventos… ${hechos}/${P.crear.length + P.cambiar.length}`);
      await mcp.callTool(NS, 'notion-calendar-update-events', { timeZone: 'Europe/Madrid', updates: lote }, { cache: false });
      hechos += lote.length;
    }
    S.perfil.calExport = EXP.cal.calendarId; Store.guardar();
    EXP.plan = null;
    expMsg(`Listo: ${P.crear.length} creados, ${P.cambiar.length} actualizados y ${P.iguales} que ya estaban bien en "${EXP.cal.name}".`);
  } catch (e) {
    EXP.plan = null;
    expMsg(errTxt(e) + (hechos ? ` Se llegaron a enviar ${hechos}. Vuelve a pulsar Revisar para ver qué falta (no se duplica).` : ' Vuelve a pulsar Revisar para comprobar qué llegó a guardarse.'));
  }
}
function rangoExp() {
  const d = ($('#exd') && $('#exd').value) || `${mes.y}-${pad(mes.m+1)}`, h = ($('#exh') && $('#exh').value) || d;
  return h < d ? { desde: h, hasta: d } : { desde: d, hasta: h };
}
function expMsg(t) { EXP.msg = t; if (vista === 'dat') renderExport(); }
function renderExport() {
  const box = $('#exp'); if (!box) return;
  const prev = { d: $('#exd') && $('#exd').value, h: $('#exh') && $('#exh').value };
  const anios = [...new Set(Object.keys(S.dias).map(f => +f.slice(0, 4)))].concat([mes.y]);
  const y0 = Math.min(...anios), y1 = Math.max(...anios) + 1, opts = [];
  for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) opts.push(`${y}-${pad(m)}`);
  const cur = `${mes.y}-${pad(mes.m+1)}`, d = prev.d || cur, h = prev.h || cur;
  const sel = (id, v) => `<select id="${id}">${opts.map(o => `<option value="${o}" ${o===v?'selected':''}>${MESES[+o.slice(5)-1]} ${o.slice(0,4)}</option>`).join('')}</select>`;
  let x = `<h3>Exportar a calendario</h3>
    <div class="exr"><label class="f" for="exd">Desde</label>${sel('exd', d)}<label class="f" for="exh">Hasta</label>${sel('exh', h)}</div>
    <p class="note">Cada turno va de la presentación al fin con la clave como título (195, 7117…) y en la nota los destinos y el refrigerio. Si un evento ya existe, se corrige la clave o la hora pero tu nota se respeta. Descansos, DD, LZ, DC y vacaciones van como eventos de día entero.</p>
    <div class="acts"><button class="btn" data-a="exics">Descargar .ics (iPhone)</button></div>
    ${SOLO ? '' : '<h3 style="margin-top:14px">A tu calendario de Notion</h3>'}`;
  if (SOLO) {}
  else if (!EXP.cals) x += `<div class="acts"><button class="btn p" data-a="excals">Conectar con Notion</button></div>`;
  else {
    x += `<label class="f" for="excal">Calendario</label><select id="excal"><option value="">Elige uno…</option>${EXP.cals.map(c => `<option value="${esc(c.calendarId)}" ${EXP.cal && EXP.cal.calendarId===c.calendarId?'selected':''}>${esc(c.name)}${c.prov?' · '+esc(c.prov):''}</option>`).join('')}</select>
      <div class="acts"><button class="btn p" data-a="explan" ${EXP.cal?'':'disabled'}>Revisar</button></div>`;
    if (EXP.plan) {
      const P = EXP.plan;
      x += `<div class="plan"><p><b>${P.crear.length}</b> eventos nuevos · <b>${P.cambiar.length}</b> que cambian · <b>${P.iguales}</b> ya están bien</p>` +
        (P.cambiar.length ? `<p class="note">Cambian: ${P.cambiar.slice(0, 12).map(({ e, x: o }) => `${fechaCorta(e.fecha)} ${esc(o.summary || '?')} → ${esc(e.summary)}`).join(' · ')}${P.cambiar.length > 12 ? '…' : ''}</p>` : '') +
        (P.crear.length + P.cambiar.length ? `<div class="acts"><button class="btn p" data-a="exenv">Enviar a ${esc(EXP.cal.name)}</button><button class="btn" data-a="excan">Cancelar</button></div>` : '<p class="note">No hay nada que enviar.</p>') + `</div>`;
    }
  }
  if (EXP.msg) x += `<p class="note" role="status">${esc(EXP.msg)}</p>`;
  box.innerHTML = x;
}
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  const a = t.dataset.a;
  if (a === 'exics') exportarIcs();
  if (a === 'excals') cargarCalendarios();
  if (a === 'explan') { EXP.plan = null; planNotion(); }
  if (a === 'exenv') { t.disabled = true; enviarNotion(); }
  if (a === 'excan') { EXP.plan = null; expMsg(''); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'excal') { EXP.cal = (EXP.cals || []).find(c => c.calendarId === e.target.value) || null; EXP.plan = null; renderExport(); }
  if (e.target.id === 'exd' || e.target.id === 'exh') { EXP.plan = null; renderExport(); }
});
