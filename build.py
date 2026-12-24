import json, os
s=open('src/shell.html').read()
g=open('grafico.slim.json').read().replace('<','\\u003c')
g2=open('grafico2.slim.json').read().replace('<','\\u003c')
g3=open('grafico3.slim.json').read().replace('<','\\u003c')
g4=open('grafico4.slim.json').read().replace('<','\\u003c')
app=open('src/app.js').read().replace('/*EXPORT*/',open('src/export.js').read()).replace('/*SEMANAL*/',open('src/semanal.js').read()).replace('/*CUADROS*/',open('src/cuadros.js').read()).replace('/*RUTA*/',open('src/ruta.js').read())
tpl=s.replace('/*GRAFICO*/',g).replace('/*GRAFICO2*/',g2).replace('/*GRAFICO3*/',g3).replace('/*GRAFICO4*/',g4).replace('/*ENGINE*/',open('src/engine.js').read()).replace('/*APP*/',app)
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
open('index.html','w').write(tpl.replace('/*CSS*/',css+'\n'+glass,1).replace('/*HORARIO*/',horario,1))
s=tpl.replace('/*CSS*/',css+'\n'+glass,1).replace('/*HORARIO*/','{}',1)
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
solo=s.replace('</head>',head,1).replace('<title>Mis turnos Gijón</title>','<title>Turnos Gijón</title>')
os.makedirs('solo',exist_ok=True)
open('solo/index.html','w').write(solo)
json.dump({"name":"Turnos Gijón","short_name":"Turnos","start_url":"./","display":"standalone","background_color":"#141015","theme_color":"#3b1533","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]},open('solo/manifest.json','w'),ensure_ascii=False)
print(len(s),len(solo))
