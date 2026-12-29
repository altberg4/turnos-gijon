/* ===== Diseño pulido (28/12/2026): la V1 de las dos apps =====
   Es el V2 (html[data-p]) con otra piel: html[data-q] y pulido.css. Con V2 elegido no se pone data-q y nada cambia */
const pulido = () => PR.dataset.q === '1';
const ponPulido = v2 => { if (v2) delete PR.dataset.q; else PR.dataset.q = '1'; };
try { ponPulido(localStorage.getItem('turnos-diseno') === 'v2'); } catch {}

/* menú de píldora y botón de hoy (en V2 la píldora es display:contents y el botón no se ve) */
const barraP = $('.tabs'), pil = document.createElement('div'), hoyb = document.createElement('button');
pil.className = 'pil'; pil.append(...barraP.children);
hoyb.className = 'hoyb'; hoyb.type = 'button'; barraP.append(pil, hoyb);
// siempre a la vista Día de hoy, estés donde estés
hoyb.onclick = () => { if (vista !== 'dia') $('.tabs [data-v=dia]').click(); $('#hoy').click(); window.scrollTo(0, 0); };
const ponHoy = () => { const d = new Date().getDate(); if (hoyb.dataset.d === String(d)) return; hoyb.dataset.d = d; hoyb.innerHTML = `<b>${d}</b>Hoy`; hoyb.setAttribute('aria-label', 'Ir a hoy, día ' + d); };
ponHoy();
document.addEventListener('visibilitychange', () => { if (!document.hidden) ponHoy(); });
const render1 = render;
render = function () { render1(); ponHoy(); };

const aplicarTema1 = aplicarTema;
aplicarTema = function (t) {
  aplicarTema1(t); if (!pulido()) return;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = PR.dataset.modo === 'claro' ? '#e6e6ed' : '#131318';
};
const aplicarDiseno1 = aplicarDiseno;
aplicarDiseno = function () { ponPulido(S.perfil.diseno === 'v2'); aplicarDiseno1(); };
// los nombres largos (licencias, bajas…) van más pequeños para no llegar a los botones
const renderPrevia1 = renderPrevia;
renderPrevia = function () { renderPrevia1(); const c = $('#previa .pcab .pc'); if (c) c.classList.toggle('lt', c.textContent.trim().length > 7); };
