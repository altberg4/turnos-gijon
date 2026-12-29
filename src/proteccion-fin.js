/* ---------- una pantalla que falla no tumba la app (v2.107.0): va detrás de los diseños, que sustituyen a render ---------- */
function pantallaRota(e) {
  const A = window.__ARR || {}; A.fallos = (A.fallos || 0) + 1; try { console.error(e); } catch {}
  const v = $('#v-' + vista); if (!v) return;
  const caja = vista === 'cal' ? $('#banner') : v;
  caja.innerHTML = `<div class="card" id="rota"><h3>Esta pantalla ha fallado</h3><p>Tus turnos siguen guardados. Prueba en otra pantalla o guarda una copia por si acaso.</p><div class="acts"><button class="btn p" data-a="bkdesc">Descargar copia</button>${A.puedeAnterior && A.puedeAnterior() ? '<button class="btn" id="rota-ant">Abrir la versión anterior</button>' : ''}</div><p class="note" id="bkmsg"></p></div>`;
  const b = $('#rota-ant'); if (b) b.onclick = A.anterior;
}
const renderR = render, renderDatR = renderDat, renderDiaR = renderDia;
render = function () { try { renderR(); } catch (e) { pantallaRota(e); } };
renderDat = function () { try { renderDatR(); } catch (e) { pantallaRota(e); } };
renderDia = function () { try { renderDiaR(); } catch (e) { pantallaRota(e); } };
if (window.__ARR && window.__ARR.segura) avisa('segura', 'La última versión ha fallado y estás usando la anterior. Tus turnos están bien. La próxima vez que abras la app volverá a probar con la nueva.');
