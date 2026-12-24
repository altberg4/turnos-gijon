# Pone el diseño V2 sobre la versión de compañeros que ya está en la web, sin traer nada más de src/
# (el retraso en el turno, v2.91, espera a que se compruebe). Uso: companeros.py web.html salida.html 2.97
import sys, re
ent, sal, ver = sys.argv[1:4]
h = open(ent).read(); K = 'try { aplicarTema(localStorage'
assert h.count(K) == 1 and h.count('</style>') == 1 and 'html[data-p]' not in h
h = h.replace(K, open('src/diseno.js').read() + '\n' + K).replace('</style>', '\n' + open('src/diseno.css').read() + '</style>')
h, n = re.subn(r"const VERSION = '[\d.]+'", f"const VERSION = '{ver}'", h); assert n == 1
open(sal, 'w').write(h)
