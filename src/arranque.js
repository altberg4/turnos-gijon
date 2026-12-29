/* Guardián del arranque: va el primero y no depende del resto. Si la app no llega a abrirse, no se queda en blanco:
   en la de compañeros abre la última versión que funcionó (sw.js la guarda) y, si tampoco, enseña una pantalla de rescate
   desde la que se pueden guardar los datos */
(function () {
  var A = window.__ARR = { ok: false, fallos: 0, err: '', segura: /[?&]segura=1/.test(location.search) }, puesto = false;
  A.crudo = function () { try { return localStorage.getItem('turnos-estado'); } catch (e) { return null; } };
  A.anterior = function () { location.replace('./?segura=1'); };
  A.guardar = function () {
    var t = A.crudo(); try { var o = JSON.parse(t); delete o.perfil.grupo; delete o.contactos; delete o.residencia; delete o.cuadros; delete o.cuadrosFuera; t = JSON.stringify(o); } catch (e) {}
    var n = 'turnos-rescate-' + new Date().toISOString().slice(0, 10) + '.json'; if (!t) return;
    var b = new Blob([t], { type: 'application/json' });
    try { var f = new File([b], n, { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function () {}); return; } } catch (e) {}
    var u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = n; document.body.appendChild(l); l.click(); l.remove();
  };
  A.puedeAnterior = function () { return !!(window.__SOLO && !A.segura && navigator.serviceWorker && navigator.serviceWorker.controller); };
  A.rescate = function () {
    if (A.ok || puesto) return; puesto = true;
    if (A.puedeAnterior()) return A.anterior();
    var d = document.createElement('div'); d.id = 'rescate';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#141318;color:#fff;font:17px/1.45 -apple-system,system-ui,sans-serif;padding:80px 24px 24px;overflow:auto';
    d.innerHTML = '<h1 style="font-size:24px;margin:0 0 10px">La app no ha podido abrirse</h1><p>Tus turnos no se han borrado. Prueba otra vez y, si sigue igual, guarda tus datos y avisa a Alvaro.</p>';
    var bt = function (t, f) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'display:block;width:100%;margin:12px 0;padding:14px;border:0;border-radius:12px;background:#3a3946;color:#fff;font:inherit;font-weight:600'; b.onclick = f; d.appendChild(b); };
    bt('Probar otra vez', function () { if (window.__SOLO) location.replace('./'); else location.reload(); });
    if (window.__SOLO && A.crudo()) bt('Guardar mis datos en un archivo', A.guardar);
    (document.body || document.documentElement).appendChild(d);
  };
  addEventListener('error', function (e) { if (!A.ok) A.err = String(e.message || ''); });
  document.addEventListener('DOMContentLoaded', function () { if (!A.ok) A.rescate(); });
})();
