import json, os
s=open('src/shell.html').read()
g=open('grafico.slim.json').read().replace('<','\\u003c')
g2=open('grafico2.slim.json').read().replace('<','\\u003c')
g3=open('grafico3.slim.json').read().replace('<','\\u003c')
g4=open('grafico4.slim.json').read().replace('<','\\u003c')
app=open('src/app.js').read().replace('/*EXPORT*/',open('src/export.js').read()).replace('/*SEMANAL*/',open('src/semanal.js').read()).replace('/*CUADROS*/',open('src/cuadros.js').read()).replace('/*RUTA*/',open('src/ruta.js').read())
app=app.replace('/*PROTECCION*/',open('src/proteccion.js').read())
tpl=s.replace('/*ARRANQUE*/',open('src/arranque.js').read()).replace('/*GRAFICO*/',g).replace('/*GRAFICO2*/',g2).replace('/*GRAFICO3*/',g3).replace('/*GRAFICO4*/',g4).replace('/*ENGINE*/',open('src/engine.js').read()).replace('/*APP*/',app)
css=open('src/app.css').read()
import re
def scope(c):
  # cada regla de glass.css solo vale con html[data-glass] (Apariencia > Transparencia)
  c=re.sub(r'/\*.*?\*/','',c,flags=re.S); out=[]
  for blk in c.split('}'):
    if '{' not in blk: continue
    sel,body=blk.split('{',1); ss=[]
    for x in sel.split(','):
      x=x.strip()
      if x.startswith(':root'): ss.append(':root[data-glass]'+x[5:])
      elif x.startswith('body'): ss.append('html[data-glass] '+x)
      else: ss.append('html[data-glass] '+x)
    out.append(','.join(ss)+'{'+body+'}')
  return '\n'.join(out)
glass=scope(open('src/glass.css').read()) if os.path.exists('src/glass.css') else ''
# horario de trenes: documento interno, solo dentro de la app de Claude; nunca en la de compañeros ni en el repositorio
horario=open('horario-trenes.json').read().replace('<','\\u003c') if os.path.exists('horario-trenes.json') else '{}'
# diseño "ficha" (V2, diseno.js y diseno.css), en las dos apps
# teléfonos de interés: listado interno, en claro solo en la app de Claude; a los compañeros les llega cifrado (telefonos.json de gh-pages)
tels=open('telefonos.json').read() if os.path.exists('telefonos.json') else '[]'
K='try { aplicarTema(localStorage'
assert tpl.count(K)==1
mia=tpl.replace(K,open('src/diseno.js').read().replace('/*TELEFONOS*/[]',tels)+'\n'+open('src/pulido.js').read()+'\n'+open('src/proteccion-fin.js').read()+'\n'+K)
open('index.html','w').write(mia.replace('/*CSS*/',css+'\n'+glass+'\n'+open('src/diseno.css').read()+'\n'+open('src/pulido.css').read(),1).replace('/*HORARIO*/',horario,1))
s=tpl.replace(K,open('src/diseno.js').read()+'\n'+open('src/pulido.js').read()+'\n'+open('src/proteccion-fin.js').read()+'\n'+K).replace('/*CSS*/',css+'\n'+glass+'\n'+open('src/diseno.css').read()+'\n'+open('src/pulido.css').read(),1).replace('/*HORARIO*/','{}',1)
# versión independiente (sin Claude) para compañeros
head='''<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Turnos">
<meta name="theme-color" content="#3b1533">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icon-180.png">
<script>window.__SOLO=true;if(!window.claude)window.claude={use:async()=>null};if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));</script>
</head>'''
solo=s.replace('</head>',head.replace('<script>','<script>if(top!==self)document.documentElement.style.display="none";',1),1).replace('<title>Mis turnos Gijón</title>','<title>Turnos Gijón</title>')
# la de compañeros solo ejecuta su propio código (huella de cada script) y solo habla con su web y con Firebase
import hashlib, base64
hs=' '.join("'sha256-%s'"%base64.b64encode(hashlib.sha256(x.encode()).digest()).decode() for x in re.findall(r'<script>(.*?)</script>',solo,flags=re.S))
csp=("default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src 'self' "+hs+"; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; "
 "img-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com")
solo=solo.replace('<meta charset="utf-8">','<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="'+csp+'">\n<meta name="referrer" content="no-referrer">',1)
os.makedirs('solo',exist_ok=True)
open('solo/index.html','w',newline='').write(solo)
json.dump({"name":"Turnos Gijón","short_name":"Turnos","start_url":"./","display":"standalone","background_color":"#141015","theme_color":"#3b1533","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]},open('solo/manifest.json','w'),ensure_ascii=False)
print(len(s),len(solo))
