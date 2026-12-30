/* ───────── Dos máquinas ─────────
   Cada una manda sus teclas y las dos calculan la misma pelea, cuadro por cuadro. La tecla de ahora vale para dentro
   de `dem` cuadros: ese es el tiempo que tiene para llegar a la otra. Si no llegó, se espera; nunca se adivina.
   El servidor presenta a los dos; después se conectan directo (en la misma red es casi instantáneo) y si no se puede, pasa por él. */
const VERSION="/*VERSION*/",BITS="lrudpkef",NOMBRES={nora:"Nora",gaston:"Gastón",facu:"Facu",juampi:"Juampi",aldo:"Aldo",tom:"Tomás"},ESPERA_MAX=15000;
const miId=(crypto.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36));
const red={en:0,ws:null,lista:[],k:null,rival:null,dc:null,pc:null,estado:"libre"};
const limpio=s=>String(s??"").replace(/[&<>"]/g,"");
let conexion=null;const pedirConexion=()=>conexion||(conexion=new Promise((ok,mal)=>{const t=setTimeout(()=>{conexion=null;mal(Error("Miguelito no contestó."))},4000);addEventListener("message",function f(e){if(e.source!==window.parent||e.origin!==location.origin||e.data?.tipo!=="juego:conexion")return;clearTimeout(t);removeEventListener("message",f);ok(e.data)});window.parent.postMessage({tipo:"juego:pedir-conexion"},location.origin)}));
const presente=()=>({nombre:NOMBRES[guard.soy]||"",con:guard.con||"nora",estado:red.estado,ver:VERSION});
function soy(estado){if(estado)red.estado=estado;if(red.ws?.readyState===1)red.ws.send(JSON.stringify({t:"soy",...presente()}))}
async function conectar(){if(red.ws&&red.ws.readyState<2||!red.en)return;let c;try{c=await pedirConexion()}catch(e){red.error=e.message;verLista();return}
 if(!red.en||red.ws&&red.ws.readyState<2)return;const w=red.ws=new WebSocket(c.url.replace(/^http/,"ws")+"/pelea/sala");
 w.onopen=()=>{red.error=null;w.send(JSON.stringify({t:"hola",auth:c.auth,id:miId,...presente()}))};
 w.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==="quienes"){red.lista=m.lista.filter(j=>j.id!==miId);red.listo=1;verLista()}else if(m.t==="de")recibir(m.de,m.d)};
 w.onclose=e=>{if(red.ws!==w)return;red.ws=null;red.listo=0;if(!red.en)return;if(e.code===4401){red.error="La sesión de Miguelito venció. Volvé a entrar.";verLista();return}red.error="Sin conexión con el servidor. Reintento solo.";verLista();setTimeout(conectar,1500)}}
function decir(a,d,soloServidor){if(!a)return;if(!soloServidor&&red.dc?.readyState==="open"&&a===red.rival?.id){red.dc.send(JSON.stringify(d));return}if(red.ws?.readyState===1)red.ws.send(JSON.stringify({a,d}))}
function salirRed(){soltar();red.en=0;red.estado="libre";const w=red.ws;red.ws=null;red.listo=0;w?.close()}
function soltar(){clearTimeout(red.plazo);clearInterval(red.lat);const{pc,dc}=red;red.pc=red.dc=null;red.k=null;red.rival=null;red.pend=null;red.reta=null;red.otra=red.otraEl=red.midiendo=red.para=0;try{dc?.close();pc?.close()}catch{}}

/* Pantallas */
function entrarRed(){red.en=1;if(!guard.soy){quienSos();return}red.vista="lista";modo="menu";if(!F.length)demo();conectar();verLista()}
function quienSos(){red.vista="quien";pantalla(`<h2>¿Quién sos?</h2><p>Así te ven los demás en la lista.</p><div id="gente">${IDS.map(i=>`<button data-i="${i}"><span class="cara"></span>${NOMBRES[i]}</button>`).join("")}</div><button class="go sec" id="b3">Volver</button>`,1);
 card.querySelectorAll("[data-i]").forEach(b=>{b.querySelector(".cara").append(cabezaDe(b.dataset.i));b.onclick=()=>{audio();guard.soy=b.dataset.i;guard.con=guard.con||b.dataset.i;salvar();soy();entrarRed()}});on("b3",()=>{salirRed();inicio()})}
function verLista(){if(red.vista!=="lista"||modo==="juego")return;const L=red.lista;pantalla(`<h2>Jugar contra otro</h2><p>Sos <b>${NOMBRES[guard.soy]}</b> y peleás con <b>${nom(guard.con)}</b>.</p>
 ${red.error?`<p class="mal">${red.error}</p>`:!red.listo?"<p>Conectando…</p>":L.length?`<div id="gentered">${L.map((j,i)=>`<div class="fila"><span class="cara" data-c="${i}"></span><div><b>${limpio(j.nombre)||"Alguien"}</b><span>${j.ver!==VERSION?"Tiene otra versión: recarguen los dos":j.estado==="libre"?`Esperando, con ${IDS.includes(j.con)?nom(j.con):"?"}`:"Peleando"}</span></div>${j.ver===VERSION&&j.estado==="libre"?`<button data-d="${i}">Desafiar</button>`:""}</div>`).join("")}</div>`:`<p>Todavía no hay nadie más. Quedate en esta pantalla: cuando otro entre a «Jugar contra otro» aparece acá.</p>`}
 <button class="go sec" id="b1">Cambiar de peleador</button><button class="go sec" id="b2">No soy ${NOMBRES[guard.soy]}</button><button class="go sec" id="b3">Menú</button>`,1);
 card.querySelectorAll("[data-c]").forEach(e=>{const j=L[e.dataset.c];e.append(cabezaDe(IDS.includes(j.con)?j.con:"nora"))});card.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{audio();desafiar(L[b.dataset.d])});
 on("b1",()=>{red.vista="elegir";soy("eligiendo");elegir("red")});on("b2",quienSos);on("b3",()=>{salirRed();inicio()})}
function aLista(aviso){soltar();red.estado="libre";soy();modo="menu";fase="";cartel=[];objs=[];rem=null;demo();red.vista="lista";if(aviso){red.vista="aviso";pantalla(`<h2>${limpio(aviso)}</h2><button class="go" id="b1">Volver a la lista</button>`);on("b1",()=>{red.vista="lista";verLista()});$("b1").focus({preventScroll:true})}else verLista()}
function esperando(txt,boton,fn){red.vista="espera";pantalla(`<h2>${txt}</h2><button class="go sec" id="b3">${boton}</button>`);on("b3",fn)}
function desafiar(j){red.rival={id:j.id,nombre:limpio(j.nombre),con:j.con};red.reta="yo";red.estado="ocupado";soy();decir(j.id,{t:"desafio",nombre:NOMBRES[guard.soy],con:guard.con});esperando(`Desafiaste a ${red.rival.nombre}. Esperando que acepte…`,"Cancelar",()=>{decir(red.rival?.id,{t:"cancela"},1);aLista()});red.plazo=setTimeout(()=>{decir(red.rival?.id,{t:"cancela"},1);aLista("No contestó")},30000)}
function meDesafian(de,d){const n=limpio(d.nombre),con=IDS.includes(d.con)?d.con:"nora";red.rival={id:de,nombre:n,con};red.reta="el";red.estado="ocupado";soy();red.vista="reto";mel([523,659,784,659,784],.1);pantalla(`<h2>${n} te desafía</h2><div id="vs"><div class="v"></div><b>VS</b><div class="v"></div></div><p>${nom(con)} contra ${nom(guard.con)}.</p><button class="go" id="b1">Aceptar</button><button class="go sec" id="b3">Ahora no</button>`,1);
 const v=card.querySelectorAll(".v");[con,guard.con].forEach((id,i)=>{const c=cabezaDe(id);if(i)c.style.transform="scaleX(-1)";v[i].append(c)});on("b1",aceptar);on("b3",()=>{decir(de,{t:"no"},1);aLista()});$("b1").focus({preventScroll:true})}
function aceptar(){clearTimeout(red.plazo);decir(red.rival.id,{t:"acepto",con:guard.con},1);enlazar(false)}

/* Conexión directa entre las dos; si en 4 segundos no sale, por el servidor */
function enlazar(llamo){red.estado="peleando";soy();red.llamo=llamo;red.ecos=[];esperando(`Conectando con ${red.rival.nombre}…`,"Cancelar",()=>{decir(red.rival?.id,{t:"chau"},1);aLista()});clearTimeout(red.plazo);red.plazo=setTimeout(()=>{decir(red.rival?.id,{t:"chau"},1);aLista("No se pudo conectar")},20000);
 const id=red.rival.id;try{const pc=red.pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});red.hielo=[];pc.onicecandidate=e=>e.candidate&&red.pc===pc&&decir(id,{t:"hielo",c:e.candidate.toJSON()},1);
  const canal=c=>{c.onopen=()=>{if(red.pc!==pc)return;red.dc=c;if(llamo&&!red.k)medirIda()};c.onmessage=e=>red.pc===pc&&recibir(id,JSON.parse(e.data));c.onclose=()=>{if(red.dc===c)red.dc=null}};
  if(llamo){canal(pc.createDataChannel("pelea"));pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>decir(id,{t:"sdp",s:pc.localDescription.toJSON()},1)).catch(()=>{})}else pc.ondatachannel=e=>canal(e.channel)}catch{red.pc=null}
 if(llamo)setTimeout(()=>{if(red.rival?.id===id&&!red.k&&!red.midiendo)medirIda()},4000)}
async function sdp(s){const pc=red.pc,id=red.rival.id;if(!pc)return;try{await pc.setRemoteDescription(s);for(const c of red.hielo.splice(0))pc.addIceCandidate(c).catch(()=>{});if(s.type==="offer"){await pc.setLocalDescription(await pc.createAnswer());decir(id,{t:"sdp",s:pc.localDescription.toJSON()},1)}}catch{}}
/* Cuánto tarda una tecla en llegar: de ahí sale la demora de la pelea */
function medirIda(){clearInterval(red.lat);red.midiendo=1;red.ecos=[];let n=0;const id=red.rival.id;red.lat=setInterval(()=>{if(red.rival?.id!==id){clearInterval(red.lat);return}if(red.ecos.length>=10||n>=24&&red.ecos.length>=3){clearInterval(red.lat);red.midiendo=0;const e=[...red.ecos].sort((a,b)=>a-b),peor=e[Math.floor(e.length*.8)];empezar({k:miId.slice(0,6)+Date.now().toString(36),lugar:Math.random()*4|0,dem:lim(Math.ceil(peor/2/16.67)+2,3,15)});return}if(n<40){n++;decir(id,{t:"eco",h:performance.now()})}},60)}
function empezar(o){const m={t:"va",...o,a:guard.con,b:red.rival.con};decir(red.rival.id,m);arranca(m,0)}
function arranca(m,yo){clearTimeout(red.plazo);const antes=red.pend||[];Object.assign(red,{k:m.k,yo,dem:m.dem,n:0,mias:Array(m.dem).fill(0),suyas:Array(m.dem).fill(0),env:0,pres:0,para:0,pide:0,hash:{},otra:0,otraEl:0,pend:null,vista:"pelea",midiendo:0,max:0});man[0]={};man[1]={};iniciarPelea(m.a,m.b,0,1,m.lugar);for(const d of antes)recibir(red.rival.id,d)}

function recibir(de,d){if(!d)return;const mio=red.rival?.id===de;
 if(d.t==="desafio"){if(red.reta==="yo"&&mio){if(miId<de)return;red.rival.con=IDS.includes(d.con)?d.con:"nora";aceptar();return}if(red.vista!=="lista"||red.rival){decir(de,{t:"no",ocupado:1},1);return}meDesafian(de,d);return}
 if(!mio){if(d.t==="acepto")decir(de,{t:"chau"},1);return}const r=red.rival;
 if(d.t==="acepto"){if(red.reta==="yo"&&red.vista==="espera"){r.con=IDS.includes(d.con)?d.con:"nora";enlazar(true)}}
 else if(d.t==="no"){if(!red.k)aLista(d.ocupado?`${r.nombre} está ocupado`:`${r.nombre} no quiso`)}
 else if(d.t==="cancela"){if(red.vista==="reto")aLista(`${r.nombre} canceló`)}
 else if(d.t==="sdp")sdp(d.s);
 else if(d.t==="hielo"){if(red.pc)red.pc.remoteDescription?red.pc.addIceCandidate(d.c).catch(()=>{}):red.hielo.push(d.c)}
 else if(d.t==="eco")decir(de,{t:"oce",h:d.h});
 else if(d.t==="oce")red.ecos.push(performance.now()-d.h);
 else if(d.t==="va")arranca(d,1);
 else if(d.t==="chau")aLista(modo==="juego"&&!F.some(f=>f.gan>=2)?`${r.nombre} abandonó. Ganaste.`:`${r.nombre} se fue`);
 else if(d.t==="otra"){if(d.k!==red.k)return;red.otraEl=1;revancha()}
 else if(d.k!==red.k){if("ih".includes(d.t))(red.pend||(red.pend=[])).push(d)}
 else if(d.t==="i"){for(let i=0;i<d.v.length;i++)red.suyas[d.n+i]??=d.v[i]}
 else if(d.t==="falta"){const v=red.mias.slice(d.n);if(v.length)decir(de,{t:"i",k:red.k,n:d.n,v})}
 else if(d.t==="h"){red.hash["r"+d.n]=d.h;cotejar(d.n)}}
function cotejar(n){const a=red.hash["m"+n],b=red.hash["r"+n];if(a===undefined||b===undefined)return;delete red.hash["m"+n];delete red.hash["r"+n];if(a!==b){decir(red.rival.id,{t:"chau"});aLista("Las dos pantallas dejaron de coincidir. Vuelvan a pelear.")}}

/* Un cuadro en red: devuelve falso si todavía falta la tecla del otro */
function pasoRed(){const n=red.n;if(red.mias.length<=n+red.dem){let b=red.pres;red.pres=0;for(let i=0;i<4;i++){const c=BITS[i];if(man[0][c]||man[1][c]||tacto[c])b|=1<<i}red.mias.push(b)}
 if(red.suyas[n]===undefined){const h=performance.now();if(!red.para)red.para=red.pide=h;red.max=Math.max(red.max,h-red.para);if(h-red.pide>800){red.pide=h;decir(red.rival.id,{t:"falta",k:red.k,n},1);if(red.dc)decir(red.rival.id,{t:"falta",k:red.k,n})}
  if(h-red.para>ESPERA_MAX){const q=red.rival.nombre;decir(red.rival.id,{t:"chau"},1);aLista(`Se cortó con ${q}. Ganaste.`)}return false}
 red.para=0;const t=[red.mias[n],red.suyas[n]];if(red.yo)t.reverse();red.ahora=t.map(b=>({l:b&1,r:b&2,u:b&4,d:b&8}));
 F.forEach((f,i)=>{for(let j=2;j<8;j++)if(j!==3&&t[i]&(j===2?256:1<<j))f.buf[BITS[j]]=7});red.n++;
 paso();if(n%60===0&&modo==="juego"){const h=[fase,reloj,ronda,...F.flatMap(f=>[f.x,f.y,f.hp,f.en].map(v=>Math.round(v*100)))].join();red.hash["m"+n]=h;decir(red.rival.id,{t:"h",k:red.k,n,h});cotejar(n)}return true}
function mandarTeclas(){if(red.k&&red.mias.length>red.env){decir(red.rival.id,{t:"i",k:red.k,n:red.env,v:red.mias.slice(red.env)});red.env=red.mias.length}}
const apretarRed=k=>{if(modo==="juego"&&ov.hidden)red.pres|=k==="u"?256:1<<BITS.indexOf(k)};
function pausaRed(){if(!ov.hidden){ov.hidden=true;return}pantalla(`<h2>La pelea sigue</h2><p>Contra otra persona no hay pausa.</p><button class="go" id="b1">Seguir peleando</button><button class="go sec" id="b3">Abandonar</button>`);on("b1",()=>{ov.hidden=true;document.activeElement?.blur?.()});on("b3",()=>{decir(red.rival.id,{t:"chau"});setTimeout(()=>aLista(),60)})}
function finRed(){modo="fin";red.vista="fin";const G=ganador,mia=G&&F.indexOf(G)===red.yo;pantalla(`<h2>${!G?"Empate":mia?`Le ganaste a ${red.rival.nombre}`:`Te ganó ${red.rival.nombre}`}</h2>${G?`<p>${nom(G.id)}: «${FICHAS[G.id].frase}»</p>`:""}<button class="go" id="b1">Revancha</button><button class="go sec" id="b3">Volver a la lista</button>`);
 on("b1",()=>{red.otra=1;decir(red.rival.id,{t:"otra",k:red.k});$("b1").textContent=`Esperando a ${red.rival.nombre}…`;$("b1").disabled=true;revancha()});on("b3",()=>{decir(red.rival.id,{t:"chau"});setTimeout(()=>aLista(),60)});$("b1").focus({preventScroll:true})}
function revancha(){if(red.vista!=="fin")return;if(red.otra&&red.otraEl){if(red.llamo&&!red.midiendo)medirIda()}else if(red.otraEl&&$("b1"))$("b1").textContent=`${red.rival.nombre} quiere revancha. Dale`}
addEventListener("pagehide",()=>{if(red.rival)decir(red.rival.id,{t:"chau"},1)});
