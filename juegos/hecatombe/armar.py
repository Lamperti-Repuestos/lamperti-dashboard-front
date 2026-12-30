import re
import base64
import hashlib
fu='@font-face{font-family:"Jersey 10";src:url(data:font/woff2;base64,'+base64.b64encode(open('jersey-10-latin-400-normal.woff2','rb').read()).decode()+') format("woff2")}'
sp=open('sprites.js').read(); sp=sp[:sp.index('if(typeof module')]
sp=sp.replace('const R=(...t)=>','const RA=(...t)=>'); sp=re.sub(r'(?<![A-Za-z0-9_])R\((?="#)','RA(',sp).replace('R("#6a6975"','RA("#6a6975"')
motor=open('motor.js').read().replace('/*RED*/',open('red.js').read())
# Los dos que pelean tienen que tener el mismo juego: la versión sale del código
motor=motor.replace('/*VERSION*/',hashlib.sha1((sp+motor).encode()).hexdigest()[:10])
h=open('plantilla.html').read().replace('/*FUENTES*/',fu).replace('/*CODIGO*/',sp+'\n'+motor.replace('"use strict";',''))
open('../../public/hecatombe.html','w').write(h); print(len(h)//1024,'KB')
