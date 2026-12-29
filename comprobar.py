#!/usr/bin/env python3
"""Antes de subir algo a la web: comprobar.py <archivo>...   Sale con error, y no hay que subir nada, si algo no está entero.
  semanal/horario/telefonos.json: sobre cifrado completo.  index.html: app entera, sin horario ni teléfonos en claro."""
import base64, json, os, re, sys
mal = 0
for f in sys.argv[1:]:
    t, e = open(f, encoding='utf8').read(), []
    if f.endswith('.json') and os.path.basename(f) != 'manifest.json':
        try:
            j = json.loads(t); s, i, d = (base64.b64decode(j[k], validate=True) for k in ('sal', 'iv', 'data'))
            if len(s) != 16 or len(i) != 12 or len(d) < 100: e.append('sobre cifrado incompleto')
            if set(j) - {'v', 'gz', 'sal', 'iv', 'data'}: e.append('lleva algo sin cifrar')
        except Exception as x: e.append('no es un sobre cifrado (%s)' % type(x).__name__)
    elif f.endswith('index.html'):
        if not t.rstrip().endswith('<!--fin-app-->') or 'id="v-cal"' not in t: e.append('app incompleta')
        if 'Content-Security-Policy' not in t: e.append('sin la defensa contra código ajeno (CSP)')
        if not re.search(r"const VERSION = '\d+\.\d+\.\d+'", t): e.append('sin número de versión')
        if 'window.__SOLO=true' not in t: e.append('es la app de Claude, no la de compañeros')
        if '<script type="application/json" id="horario-821">{}</script>' not in t: e.append('lleva el horario de trenes en claro')
        if not re.search(r'let TELS = (/\*TELEFONOS\*/)?\[\];', t): e.append('lleva teléfonos en claro')
    print(f, 'BIEN' if not e else 'MAL: ' + '; '.join(e)); mal += bool(e)
sys.exit(1 if mal else 0)
