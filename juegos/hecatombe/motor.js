"use strict";
const $=i=>document.getElementById(i),VW=384,VH=216,SU=197,Z=3,cv=$("c"),g=cv.getContext("2d");cv.width=VW*Z;cv.height=VH*Z;
const LETRA='"Jersey 10",system-ui,sans-serif',rnd=(a,b)=>a+Math.random()*(b-a),elige=a=>a[Math.random()*a.length|0],lim=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ───────── Quiénes son: lo que querrías tocar está acá ───────── */
const FICHAS={
 nora:{rol:"Facturas, pagos y mosaiquismo",esp:"Quilling",rem:"Hecho teselas",vel:1.02,fza:.96,frase:"Pagado y facturado."},
 gaston:{rol:"Mercado Libre y mangueras",esp:"Manguerazo",rem:"Publicado",vel:.96,fza:1.12,frase:"Vendido, y con envío gratis."},
 facu:{rol:"Control de pedidos",esp:"Cajonazo",rem:"Pedido completo",vel:1.03,fza:.98,frase:"Controlado. No falta nada."},
 juampi:{rol:"WhatsApp y auriculares",esp:"Martillazo",rem:"Llegó la barra",vel:1.06,fza:1.15,frase:"Te dejo en visto."},
 aldo:{rol:"El jefe",esp:"Bajada de sueldo",rem:"Traeme el auto",vel:.96,fza:.98,frase:"El lunes hablamos."},
 tom:{rol:"Miguelito y todo lo demás",esp:"¡Claudito!",rem:"Embalado y etiquetado",vel:.96,fza:1.08,frase:"Está en la 2.0. Recargá."}
};
const IDS=Object.keys(FICHAS),nom=id=>GENTE[id].nombre;
/* golpes: antes / activo / después (cuadros), alcance, altura [desde,hasta], daño, aturde, empuja */
const GOLPES={
 p:{a:4,b:4,c:7,al:60,y:[72,102],d:5,at:15,em:2.2,pz:["p0","p1"]},
 k:{a:7,b:5,c:11,al:66,y:[52,100],d:8,at:17,em:3.4,pz:["k0","k1"]},
 ap:{a:4,b:4,c:8,al:58,y:[48,78],d:4,at:14,em:2,pz:["ap0","ap1"],ag:1},
 ak:{a:6,b:5,c:14,al:66,y:[0,24],d:7,at:18,em:2.6,pz:["ak0","ak1"],ag:1,bajo:1,tira:1},
 sp:{a:4,b:12,c:4,al:50,y:[18,75],d:6,at:18,em:2.4,pz:["sp0","sp1"],aire:1},
 sk:{a:5,b:16,c:3,al:56,y:[-6,50],d:8,at:20,em:3,pz:["sk0","sk1"],aire:1}
};

/* ───────── Sprites precocinados ───────── */
const cocina=new Map();
function spr(id,pose,alt){const k=id+pose+(alt?1:0);let c=cocina.get(k);if(!c){c=document.createElement("canvas");c.width=W;c.height=H;dibujar(id,POSES[pose],alt).volcar(c.getContext("2d"));cocina.set(k,c);const b=document.createElement("canvas");b.width=W;b.height=H;const x=b.getContext("2d");x.drawImage(c,0,0);x.globalCompositeOperation="source-in";x.fillStyle="#fff";x.fillRect(0,0,W,H);c.blanco=b}return c}
function cabezaDe(id,tam=44){const s=spr(id,"q0"),c=document.createElement("canvas");c.width=c.height=tam;c.getContext("2d").drawImage(s,CX-20,id==="juampi"?20:PISO-Math.round(id==="nora"||id==="aldo"||id==="tom"?120:127),tam,tam,0,0,tam,tam);return c}

/* ───────── Sonido ───────── */
let ac=null,mudo=false;const audio=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.state==="suspended"&&ac.resume()}catch{}};
function bip(f,d=.08,t="square",v=.05,f2,cu=0){if(mudo||!ac)return;const o=ac.createOscillator(),a=ac.createGain(),n=ac.currentTime+cu;o.type=t;o.frequency.setValueAtTime(f,n);f2&&o.frequency.exponentialRampToValueAtTime(f2,n+d);a.gain.setValueAtTime(v,n);a.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(a).connect(ac.destination);o.start(n);o.stop(n+d)}
function ruido(d=.12,v=.16,fr=900){if(mudo||!ac)return;const n=ac.sampleRate*d|0,b=ac.createBuffer(1,n,ac.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=(Math.random()*2-1)*(1-i/n);const s=ac.createBufferSource(),f=ac.createBiquadFilter(),a=ac.createGain();f.type="lowpass";f.frequency.value=fr;a.gain.value=v;s.buffer=b;s.connect(f).connect(a).connect(ac.destination);s.start()}
const mel=(ns,p=.11,t="square")=>ns.forEach((f,i)=>f&&bip(f,p*1.3,t,.05,0,i*p));

/* ───────── Dibujo básico ───────── */
const R=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
function T(s,x,y,t=10,c="#fff6dc",al="center",borde="#120c14"){t*=1.28;g.font=`${t}px ${LETRA}`;g.textAlign=al;g.lineJoin="round";if(borde){g.lineWidth=Math.max(2,t/6);g.strokeStyle=borde;g.strokeText(s,x,y)}g.fillStyle=c;g.fillText(s,x,y)}
const linea=(ps,c,w)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin="round";g.beginPath();ps.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke()};
const tubo=(ps,w,a="#14161d",b="#2f3440",h="#59616f")=>{linea(ps,a,w+2);linea(ps,b,w);linea(ps.map(p=>[p[0]-.6,p[1]-w*.22]),h,Math.max(1,w*.22))};
function cajon(x,y,w=40,h=26,r=0){g.save();g.translate(x,y);g.rotate(r);const q=(c,a,b,d,e)=>{g.fillStyle=c;g.fillRect(a,b,d,e)};q("#07310f",-w/2-1,-h/2-1,w+2,h+2);q("#0f8a2c",-w/2,-h/2,w,h);q("#22b944",-w/2,-h/2,w,5);q("#5fe07a",-w/2,-h/2,w,1.5);q("#0a6a20",-w/2,h/2-4,w,4);for(let i=1;i<4;i++)q("#0b7525",-w/2+w*i/4-1,-h/2+6,2,h-10);q("#07310f",-w/6,-h/2+8,w/3,4);q("#5fe07a",-w/2,-h/2+5,1.5,h-9);g.restore()}
function etiqueta(x,y,w=22,h=15,r=0,s="FRÁGIL"){g.save();g.translate(x,y);g.rotate(r);g.fillStyle="#120c14";g.fillRect(-w/2-.7,-h/2-.7,w+1.4,h+1.4);g.fillStyle="#fbfaf5";g.fillRect(-w/2,-h/2,w,h);g.fillStyle="#120c14";for(let i=0;i<w-5;i+=2)g.fillRect(-w/2+2.5+i,-h/2+2,(i*7%3)?1:.6,h*.42);g.font=`700 ${Math.min(h*.33,w/s.length*1.45)}px system-ui`;g.textAlign="center";g.fillText(s,0,h/2-1.8);g.restore()}
function disco(x,y,r,gi){g.save();g.translate(x,y);g.fillStyle="#120c14";g.beginPath();g.ellipse(0,0,r+1.3,r+1.3,0,0,7);g.fill();for(const[q,c]of[[1,"#b9562c"],[.86,"#f08a4b"],[.7,"#ffd9b0"],[.62,"#e0703a"]]){g.fillStyle=c;g.beginPath();g.arc(0,0,r*q,0,7);g.fill()}
 g.rotate(gi);const u=r*.42;g.fillStyle="#fff6e8";g.beginPath();g.roundRect(-u,-u*.8,u*2,u*1.4,u*.35);g.fill();g.beginPath();g.moveTo(-u*.5,u*.5);g.lineTo(-u*.6,u*1.1);g.lineTo(u*.1,u*.5);g.fill();g.fillStyle="#7a2f14";g.fillRect(-u*.5,-u*.45,u*.25,u*.45);g.fillRect(u*.25,-u*.45,u*.25,u*.45);g.fillRect(-u*.35,u*.15,u*.7,u*.17);g.restore()}
/* martillo nórdico de amuleto: mango corto, cabeza en punta y trenza */
function martillo(x,y,e,r){g.save();g.translate(x,y);g.rotate(r);g.scale(e,e);const p=(c,...v)=>{g.fillStyle=c;g.beginPath();v.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.closePath();g.fill()};
 p("#120c14",[-4,-18],[4,-18],[4,2],[17,3],[18,12],[7,16],[0,21],[-7,16],[-18,12],[-17,3],[-4,2]);p("#8d7a4a",[-2.6,-16.6],[2.6,-16.6],[2.6,3.4],[-2.6,3.4]);p("#b9a468",[-2.6,-16.6],[-.8,-16.6],[-.8,3.4],[-2.6,3.4]);p("#a08c55",[-15.6,4.4],[15.6,4.4],[16.4,11],[6.4,14.6],[0,19],[-6.4,14.6],[-16.4,11]);p("#d9c88c",[-15.6,4.4],[15.6,4.4],[15.8,6.4],[-15.8,6.4]);
 g.strokeStyle="#5d4e2a";g.lineWidth=1;for(const s of[-1,1]){g.beginPath();for(let i=0;i<=20;i++){const a=-12+i*1.2;g[i?"lineTo":"moveTo"](a,10+Math.sin(i*.9)*1.9*s)}g.stroke()}g.strokeStyle="#120c14";g.lineWidth=1.4;g.beginPath();g.arc(0,-20,2.6,0,7);g.stroke();g.restore()}
/* sedán negro grande, sin marca */
function auto(x,y,d){g.save();g.translate(x,y);g.scale(d,1);const q=(c,...v)=>{g.fillStyle=c;v.forEach(([a,b,w,h])=>g.fillRect(a,b,w,h))},p=(c,...v)=>{g.fillStyle=c;g.beginPath();v.forEach((k,i)=>i?g.lineTo(...k):g.moveTo(...k));g.closePath();g.fill()};
 p("#05060a",[-92,-14],[-90,-36],[-58,-41],[-34,-62],[24,-62],[50,-41],[88,-34],[94,-26],[93,-12]);p("#171a24",[-90,-15],[-88,-34],[-57,-39],[-33,-60],[23,-60],[49,-39],[86,-32],[92,-25],[91,-13]);p("#2c3244",[-88,-33],[-57,-38],[49,-38],[86,-31],[86,-29],[-88,-30]);
 p("#7fa6bd",[-49,-40],[-30,-57],[-6,-57],[-6,-40]);p("#6d94ac",[-2,-40],[-2,-57],[21,-57],[41,-40]);p("#b9d6e4",[-44,-40],[-29,-54],[-25,-54],[-36,-40]);q("#8b93a5",[-88,-22,176,1.6]);q("#05060a",[-5,-40,2,26],[-20,-34,8,2],[16,-34,8,2]);q("#fff2b0",[84,-29,9,6]);q("#d8293a",[-91,-31,5,7]);q("#c4c8ce",[86,-22,7,8]);for(let i=0;i<3;i++)q("#5d6470",[87,-21+i*2.5,6,1]);
 for(const a of[-58,58]){g.fillStyle="#05060a";g.beginPath();g.arc(a,-11,14,0,7);g.fill();g.fillStyle="#c4c8ce";g.beginPath();g.arc(a,-11,8,0,7);g.fill();g.save();g.translate(a,-11);g.rotate(cua*.6);q("#4e5563",[-7,-1,14,2],[-1,-7,2,14]);g.restore()}g.restore()}

/* ───────── Escenarios ───────── */
function hacerFondo(k){const c=document.createElement("canvas");c.width=VW;c.height=VH;const x=c.getContext("2d");let sd=31+k*7;const az=()=>(sd=(sd*16807)%2147483647)/2147483647,q=(c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a|0,b|0,Math.max(1,w|0),Math.max(1,h|0))};
 const planta0=(a,b)=>{for(let i=0;i<14;i++){x.strokeStyle=["#4d9a55","#7dbb63","#33703d"][az()*3|0];x.lineWidth=1.3;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+rndf(-5,5),b-10,a+rndf(-10,10),b-rndf(2,13));x.stroke()}};
 const junta=(a,b,r,t)=>{x.strokeStyle=t;x.lineWidth=2;x.beginPath();x.ellipse(a,b,r,r*rndf(.7,1.1),0,0,7);x.stroke()},rndf=(a,b)=>a+az()*(b-a);
 const estante=(a,w,cols)=>{q("#20262f",a,14,w,146);for(let y=0;y<6;y++){const Y=18+y*24;q("#0f1319",a+2,Y,w-4,20);for(let X=a+3;X<a+w-8;){const an=8+az()*12,al=9+az()*9,co=cols[az()*cols.length|0];q(co[0],X,Y+20-al,Math.min(an,a+w-4-X),al);q(co[1],X,Y+20-al,Math.min(an,a+w-4-X),2);if(az()<.6)q("#efeae0",X+2,Y+24-al,Math.min(5,an-3),3);X+=an+1}q("#77808e",a,Y+20,w,3);q("#aeb6c2",a,Y+20,w,1)}for(const X of[a,a+w-4]){q("#c3cad3",X,12,4,150);for(let i=0;i<20;i++)q("#20262f",X+1,15+i*7,2,3)}};
 const azul=["#2f56a0","#5b86d6"],carton=["#a9794a","#cfa06b"],beige=["#cfc3a6","#eee4cc"],blanco=["#c9cdd2","#f4f5f6"],rojo=["#a8323c","#d9616a"],verde=["#138a31","#4bd069"];
 if(k===0){q("#d7d3c8",0,0,VW,VH);q("#a9a79f",0,0,VW,12);q("#8d8b84",0,11,VW,2);q("#f4fbff",20,3,120,4);q("#f4fbff",250,3,110,4);
  estante(0,84,[beige,carton,blanco,azul]);
  q("#cfcac2",88,14,132,120);for(let y=0;y<16;y++)for(let X=0;X<18;X++)q("#a5a099",91+X*7.2,18+y*7.2,1,1);
  for(let i=0;i<38;i++)junta(rndf(95,214),rndf(22,126),rndf(3,8),["#17191f","#2c303a","#7a4c2a","#3b6fa0","#a83a44","#1d7a4a"][az()*6|0]);
  for(const[a,b]of[[104,34],[134,30]]){x.strokeStyle="#17191f";x.lineWidth=3;x.strokeRect(a,b,20,34)}q("#3a6fa8",176,30,16,22);q("#c42f5b",196,84,8,34);q("#2f56a0",92,92,12,34);
  q("#5b626e",224,10,34,124);q("#474d58",227,14,28,118);q("#c3cad3",250,72,3,8);
  q("#6f747c",262,14,122,92);q("#bfe0f2",266,18,114,62);q("#e9c48e",266,30,44,50);q("#f4dcb4",272,36,10,12);q("#f4dcb4",290,36,10,12);q("#23262e",314,34,66,18);q("#e8e9ea",320,40,42,5);q("#f3c321",312,52,68,6);q("#8b6f4a",314,58,66,22);q("#23262e",322,62,16,18);q("#3f8a4c",266,18,30,14);q("#59ad66",272,16,16,10);q("#dfe3e6",266,80,114,22);q("#c7ccd0",266,86,114,2);q("#17191f",300,74,30,9);q("#f3c321",304,70,20,6);q("#6f747c",322,14,5,92);
  for(let i=0;i<14;i++){q("#ffd46b",264+i*8.6,12+Math.sin(i)*2,2,2)}
  q("#e4572e",228,120,10,14);q("#f4f5f6",229,125,8,3);
  q("#3f2f28",258,108,126,6);q("#6b5548",258,108,126,2);q("#a49a74",258,114,126,46);for(let y=0;y<2;y++)for(let X=0;X<4;X++){q("#7f7654",262+X*31,118+y*21,27,17);q("#bdb389",263+X*31,119+y*21,25,15);q("#5d553a",271+X*31,125+y*21,9,3)}
  q("#c9cdd2",330,86,26,22);q("#2b3f5c",333,89,20,14);q("#e7e9ec",338,104,14,4)}
 else if(k===2){ /* el patio: rejas y puerta a la izquierda, piletones en la esquina, galpón y plantas a la derecha */
  q("#e4e6e4",0,0,VW,VH);q("#8fa0b4",0,86,VW,76);const pela=(a,b,n,c)=>{for(let i=0;i<n;i++)q(elegir(c),a+rndf(-13,13),b+rndf(-9,9),2+az()*8,1+az()*5)},elegir=c=>c[az()*c.length|0],cal=["#cbb8a0","#d8cdbd","#b8b4ac","#a39a8c"],hum=["#8b857b","#6f6a62","#a8a298","#c9b29a"];
  for(const[a,w]of[[0,44],[52,66],[126,42]]){q("#4a4f57",a,0,w,42);for(let i=0;i<7;i++)q(["#6e7884","#363b43","#8a7a62","#5a636e"][az()*4|0],a+rndf(0,w-10),rndf(2,30),10,10);for(let X=a+2;X<a+w;X+=5)q("#dfe3e6",X,0,1.4,42);for(const Y of[12,26,40])q("#b9bfc6",a,Y,w,1.4)}
  q("#14171c",60,62,30,99);for(let i=0;i<6;i++){q("#2b3038",62,72+i*15,26,1.5);q("#6f5a42",64+az()*8,66+i*15,8,5);q("#8f8a7e",76,67+i*15,7,4)}q("#dfeaf2",63,68,9,2);q("#cdd3d8",91,60,14,102);q("#a7b0b8",91,60,2,102);q("#2b3f8c",91,152,14,6);q("#5d6470",102,106,2,8);
  q("#14171c",0,58,14,103);for(let i=0;i<7;i++){q("#aeb6c2",0,66+i*14,13,1.4);q("#d8c8a6",2,61+i*14,9,5)}q("#9fb0b4",14,58,24,104);for(let i=0;i<5;i++)for(let j=0;j<2;j++)q(i>2?"#c5b98c":"#6d8086",16+j*11,61+i*17,9,14);
  pela(50,140,16,cal);pela(118,120,30,cal);pela(118,70,14,hum);q("#7f4a30",112,44,4,14);q("#cfcbc0",112,58,4,60);q("#8a4a2a",112,118,5,42);q("#6e3a20",110,154,9,7);
  q("#3a3d44",129,96,2,64);q("#f3efe2",122,74,16,24);q("#c9a22c",124,76,12,2);x.strokeStyle="#c0303a";x.lineWidth=1.4;x.beginPath();x.arc(130,84,4,0,7);x.stroke();q("#c0303a",129,82,3,4);q("#c0303a",124,92,10,1.6);
  for(let i=0;i<7;i++){q(i%2?"#e9e7df":"#b9a58a",139+i*2,104,2,57)}q("#eceae2",152,104,11,57);q("#2f7fb0",139,97,14,7);q("#4b9bcc",146,95,14,8);
  pela(182,60,26,hum);pela(186,95,40,hum);pela(176,130,26,hum);x.strokeStyle="#3c424b";x.lineWidth=1.6;for(let i=0;i<4;i++){x.beginPath();x.ellipse(180+i,92,5+i*1.4,38-i*3,0,0,7);x.stroke()}for(const[a,c]of[[11,"#5b626e"],[9,"#c4c8ce"],[6,"#8b929d"],[2,"#3b404b"]]){x.fillStyle=c;x.beginPath();x.arc(180,60,a,0,7);x.fill()}
  q("#c2542f",196,112,48,10);for(let i=0;i<5;i++)q("#9c3f22",196+i*10,112,1,10);q("#9c3f22",196,117,48,1);for(const a of[198,224]){q("#8595a8",a-2,121,5,40);q("#e6e8e6",a+3,122,18,13);q("#b9bdbb",a+3,131,18,4);q("#6b5a4c",a+3,135,18,26);q("#a0705a",a+6,145,9,8)}q("#8595a8",243,121,5,40);
  for(let i=0;i<9;i++){const a=236+i*17;q(i%2?"#d9dad6":"#5f8f74",a,0,17,58);for(let j=0;j<5;j++)q(i%2?"#b9bbb7":"#4a7860",a+j*3.5+1,0,1,58);for(let j=0;j<4;j++)q("#6a5a4a",a+az()*15,rndf(50,57),1,2)}q("#cfd0cc",206,20,30,38);for(let j=0;j<8;j++)q("#aeb0ac",207+j*4,20,1,38);q("#8b5a52",272,58,104,8);q("#6e443e",272,64,104,2);
  q("#71868b",256,62,76,99);for(const a of[259,296])for(let i=0;i<9;i++){q("#8ea3a6",a,68+i*10,32,8);q("#5d7176",a,76+i*10,32,1.5)}q("#4c5d62",293,62,2,99);q("#0f1216",332,66,30,95);q("#2f4a50",335,128,12,3);q("#2f4a50",336,131,2,28);q("#2a2f36",350,100,9,1);q("#2a2f36",350,112,9,1);q("#2a2f36",350,124,9,1);pela(371,100,10,cal);
  x.strokeStyle="#5a5f58";x.lineWidth=1;x.beginPath();x.moveTo(205,0);x.lineTo(214,8);x.stroke();q("#6b7069",206,8,18,3);q("#8a9088",209,5,12,4);
  const planta=(a,b,n,h,c)=>{for(let i=0;i<n;i++){x.strokeStyle=c[az()*c.length|0];x.lineWidth=1.4;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+rndf(-h,h)*.6,b-h*rndf(.6,1.1),a+rndf(-h,h),b-h*rndf(.1,.9));x.stroke()}},vd=["#3f8a4c","#6cb56a","#2f6b3c","#a9cf7a"];
  planta(251,154,16,12,vd);q("#b8402f",247,153,8,8);planta(103,155,8,8,vd);q("#c0392b",100,154,7,7);planta(124,154,12,11,vd);q("#8fae3a",120,153,9,8);q("#d8293a",256,138,2,2);planta(374,128,34,28,vd);q("#a5522f",364,132,20,14);q("#8f949a",360,146,24,18);q("#b4b9be",360,146,24,2)}
 else if(k===3){ /* el frente */
  q("#b5583f",0,0,VW,VH);for(let y=0;y<22;y+=8)for(let X=-4+(y%16?4:0);X<VW;X+=8){q("#c96e52",X,y,3,7);q("#93422e",X+3.4,y,1,7)}q("#e9e4d6",250,0,86,9);for(let i=0;i<20;i++)q("#c9b27a",252+i*4.2,0,1,8);planta0(262,9);planta0(318,9);
  x.strokeStyle="#4a2f28";x.lineWidth=2;for(const[a,b]of[[74,86],[220,210],[346,322]]){x.beginPath();x.moveTo(a,0);x.lineTo(b,24);x.stroke()}
  for(let X=0;X<VW;X+=3)q(X%6?"#3a3230":"#574c48",X,21+(X%6?0:1),3,4);q("#62757f",2,25,VW-4,38);q("#70848e",2,25,VW-4,3);q("#4f606a",2,60,VW-4,3);
  x.font=`28px ${LETRA}`;x.lineWidth=4;x.lineJoin="round";x.strokeStyle="#2a2208";x.strokeText("Lamperti",16,53);x.fillStyle="#ffd21c";x.fillText("Lamperti",16,53);q("#e8ecee",112,57,262,1.3);
  const man=(a,b,f)=>f.forEach((z,j)=>[...z].forEach((c,i)=>{const o={r:"#c8202f",n:"#14161c",w:"#f1f2f0",a:"#1f7fc4",v:"#2f9a4a",y:"#f2c21c",g:"#2d3138",c:"#3f9ad0"}[c];if(o)q(o,a+i*2,b+j*2,2,2)}));
  man(120,34,["rrrrrrrrrrrrr","rwrrwrwrrwrrr","rrrrrrrrrrrrr","rwrrwrwrrwrrr","rwrrwrwrrwrrr","rrrrrrrrrrrrr"]);man(164,32,["nnnnnnn","nwwnnwn","nnwwwnn","nwwnwwn","nnwwnnn",".nnwnn.","..nnn.."]);man(198,33,[".aaaaaa.","aaa..aaa","aa.aa.aa","aa.aa.aa",".......","aaaaaaaa"]);man(236,32,["..aaaa..",".arrwvva","arrrwvwva","awrwwvvva","arrrwvwva",".arwwvva","..aaaa.."]);man(274,37,["gggggggggg","g.g..g..gg","gggggggggg","..g..g..g."]);man(312,32,["nnnnnnn","yyyyyrr","yynynrr","rrnnnyy",".rrnyy.","..rry.."]);man(340,38,["cccccccccccccc","c.c..cwwccc..c","cccccccccccccc"]);
  q("#e6dfd2",6,63,VW-12,7);for(let X=10;X<VW;X+=9)q("#cfc6b6",X,63,1,7);for(const a of[92,206,312])q("#fffbe8",a,65,8,2);
  for(let y=70;y<84;y+=4)for(let X=(y%8?0:-6);X<VW;X+=12){q("#8f3526",X,y,11,3);q("#a84a36",X,y,11,1)}q("#efebe2",2,84,VW-4,6);
  const marmol=(a,w)=>{q("#7f8583",a,90,w,71);for(let i=0;i<w*2;i++)q(az()<.5?"#989e9b":"#686e6c",a+az()*w,90+az()*71,1+az()*4,1);q("#5f6563",a,90,1,71)};marmol(0,20);marmol(64,22);marmol(258,24);marmol(362,22);
  q("#15181d",20,90,44,68);q("#8f9a86",25,95,36,56);q("#c9a26a",25,110,36,8);q("#5f7a52",25,124,36,8);for(let i=0;i<7;i++)q("#15181d",28+i*5,92,2,62);q("#c4c8ce",23,126,2,9);
  q("#7c828c",86,90,172,66);for(const[a,w]of[[91,56],[152,58]]){q("#171b22",a,94,w,56);for(let i=0;i<3;i++)for(let j=0;j<w/7;j++)q(["#3a4350","#8d2f38","#c9ccd0","#2f4a7a","#6a5a3c"][az()*5|0],a+2+j*7,99+i*9,5,6);q("#8f8873",a,130,w,16);for(let j=0;j<w/9;j++)q("#d3cdb8",a+2+j*9,132,6,12);x.fillStyle="#ffffff14";x.beginPath();x.moveTo(a+8,94);x.lineTo(a+26,94);x.lineTo(a+8,150);x.lineTo(a-0,150);x.fill()}
  q("#101318",213,93,42,65);for(let i=0;i<3;i++)q("#f4fbff",226+i*4,106+i*4,16,1.6);for(let i=0;i<5;i++)q("#4b5563",215+i*7,120+az()*8,5,7);q("#5a4a3e",214,134,28,4);q("#8f8873",214,138,28,14);for(let i=0;i<26;i++)q("#ffb454",222+az()*22,96+az()*9,1.4,1.4);q("#7c828c",250,92,5,66);
  x.font=`12px ${LETRA}`;x.fillStyle="#ffd21c";x.fillText("Lamperti",104,126);x.fillStyle="#7fb0ee";x.font=`700 9px system-ui`;x.fillText("70",112,135);for(let i=0;i<12;i++)q("#f1f2f0",120+i*7,97+Math.sin(i*.55)*3,5,5);q("#f1f2f0",190,112,15,9);q("#b8bcc0",192,114,11,1);q("#b8bcc0",192,117,9,1);q("#e4572e",127,134,5,14);q("#f1f2f0",127,139,5,3);planta0(142,148);man(156,124,["rrr.nn.aa.vr"]);man(160,128,["ry..gg..cc"]);
  q("#f1efe6",264,93,15,9);x.font="700 7px system-ui";x.fillStyle="#c8202f";x.fillText("1863",264.5,100.5);
  q("#6f7580",282,90,80,68);for(let i=0;i<5;i++){q("#7f8691",284+i*16,94,13,30);q("#7f8691",284+i*16,128,13,28);q("#565c66",297+i*16,90,1.6,68)}for(const[a,c]of[[17,"#c8452f"],[13,"#f1efe6"]]){x.fillStyle=c;x.beginPath();x.arc(326,112,a,0,7);x.fill()}q("#1a1d24",320,103,4,18);q("#1a1d24",320,103,12,4);q("#1a1d24",320,110,10,4);q("#1a1d24",320,117,12,4);x.strokeStyle="#c8452f";x.lineWidth=4;x.beginPath();x.moveTo(316,102);x.lineTo(336,122);x.stroke();
  q("#a7aba6",16,157,52,4);q("#a7aba6",82,154,178,4);q("#8a8f8b",82,158,178,4)}
 else{q("#8f949c",0,0,VW,VH);q("#777c85",0,0,VW,12);q("#f4fbff",60,4,90,4);q("#f4fbff",240,4,90,4);estante(0,96,[azul,beige,blanco,carton]);estante(100,92,[beige,beige,azul,rojo]);estante(196,90,[carton,azul,blanco,beige]);estante(290,94,[azul,blanco,carton,rojo]);
  for(const[a,b,n]of[[14,130,3],[330,126,3]])for(let i=0;i<n;i++){q("#07310f",a-1,b+4-i*13+13,42,15);q("#0f8a2c",a,b+5-i*13+13,40,13);q("#4bd069",a,b+5-i*13+13,40,3)}
  q("#a9794a",286,136,36,26);q("#cfa06b",286,136,36,4);q("#e6d3b0",301,136,6,26)}
 const piso=[[150,146,138],[150,146,138],[118,106,98],[178,170,156]][k],gr=[["#5a564f","#c9c4b8","#7d5a50","#3a3834","#aaa598"],0,["#8f8074","#5f544d","#a3927f","#6b6058"],["#c9c0ae","#a59c8c","#d8cfbd","#948b7c"]][k]||["#5a564f","#c9c4b8","#7d5a50","#3a3834","#aaa598"];
 for(let y=160;y<VH;y++){const f=(y-160)/56;q(`rgb(${piso.map(v=>v-f*18)})`,0,y,VW,1)}for(let i=0;i<900;i++)q(gr[az()*gr.length|0],az()*VW,162+az()*54,1+az()*(k===2?6:2),1);
 if(k===3)for(let i=0;i<34;i++){x.fillStyle=["#dccdb040","#8d847640","#e6dcc640"][az()*3|0];x.fillRect(az()*VW,[162,169,180][az()*3|0],26,9)}
 if(k===2){x.strokeStyle="#4a413b";x.lineWidth=1.4;for(const y of[170,184,204]){x.beginPath();x.moveTo(0,y+3);x.lineTo(VW,y-3);x.stroke()}x.strokeStyle="#5d524a";x.lineWidth=.8;for(let i=0;i<9;i++){let a=az()*VW,b=164+az()*40;x.beginPath();x.moveTo(a,b);for(let j=0;j<5;j++){a+=rndf(-8,14);b+=rndf(-1,7);x.lineTo(a,b)}x.stroke()}q("#1d1b1a",330,203,46,13);for(let i=0;i<11;i++)q("#7a7470",332+i*4,204,1.6,12)}
 else{x.strokeStyle=k===3?"#8d8474":"#6f6b63";x.lineWidth=1;for(const y of[166,178,196])x.strokeRect(-2,y,VW+4,0);for(let i=-8;i<=16;i++){x.beginPath();x.moveTo(192+(i-4)*34,160);x.lineTo(192+(i-4)*62,VH);x.stroke()}}if(k===3)for(let i=0;i<14;i++)q(["#8a9a3c","#b5752f","#6f8a3a"][az()*3|0],90+az()*180,162+az()*6,3,2);
 q("#00000030",0,160,VW,4);return c}
const FONDOS=[];const fondoDe=i=>FONDOS[i]||(FONDOS[i]=hacerFondo(i));

/* ───────── Estado ───────── */
let modo="menu",fase="",ft=0,F=[],objs=[],chispas=[],cartel=[],cua=0,temblor=0,pausaGolpe=0,reloj=60,ronda=1,fondo=0,cpu=1,nivel=1,escala=[],pelea=0,rem=null,oscuro=0,ganador=null;
const nuevo=(id,x,dir,n,alt)=>({id,x,y:0,vx:0,vy:0,dir,n,alt,hp:100,en:0,gan:0,est:"quieto",t:0,g:null,pego:0,combo:0,comboT:0,flash:0,ent:{},buf:{},giro:0,envuelto:0,fic:FICHAS[id]});
const otro=f=>F[1-F.indexOf(f)],suelo=f=>f.y<=0&&f.est!=="salto",agach=f=>f.est==="agachado"||(f.g&&f.g.ag)||f.bajoBloq||f.golpeAg;
const libre=f=>["quieto","agachado","salto"].includes(f.est)&&!f.g;
const LUGARES=["El mostrador","El depósito","El patio","El frente"];
function iniciarPelea(a,b,vsCpu,niv,lugar){[a,b].forEach(id=>["q0","p1","k1"].forEach(p=>spr(id,p)));F=[nuevo(a,130,1,0),nuevo(b,254,-1,1,a===b)];cpu=vsCpu;nivel=niv;ronda=1;fondo=lugar??(Math.random()*4)|0;ganador=null;rem=null;empezarRonda();modo="juego";ov.hidden=true;document.activeElement?.blur?.()}
function empezarRonda(){F.forEach((f,i)=>Object.assign(f,{x:i?254:130,y:0,vx:0,vy:0,dir:i?-1:1,hp:100,est:"quieto",t:0,g:null,flash:0,giro:0,envuelto:0,combo:0,golpeAg:0,bajoBloq:0,oculto:0,buf:{}}));objs=[];chispas=[];cartel=[];pausaGolpe=0;reloj=60;fase="intro";ft=0;oscuro=0;rem=null}

/* ───────── Entrada ───────── */
const TEC={KeyA:[0,"l"],KeyD:[0,"r"],KeyW:[0,"u"],Space:[0,"u"],KeyS:[0,"d"],ShiftLeft:[0,"d"],KeyQ:[0,"p"],KeyE:[0,"k"],KeyF:[0,"e"],KeyR:[0,"f"],
 ArrowLeft:[1,"l"],ArrowRight:[1,"r"],ArrowUp:[1,"u"],ArrowDown:[1,"d"],ShiftRight:[1,"d"],KeyI:[1,"p"],KeyO:[1,"k"],KeyP:[1,"e"],KeyL:[1,"f"]};
const man=[{},{}],tacto={};
const apretar=(n,k)=>{if(red.k){apretarRed(k);return}const f=F[cpu?0:n];if(f&&"pkeuf".includes(k))f.buf[k]=7};
addEventListener("keydown",e=>{if(e.target.tagName==="INPUT")return;if(e.code==="Escape"){e.preventDefault();modo==="juego"?pausar():modo==="pausa"?seguir():modo==="menu"&&cerrar();return}const t=TEC[e.code];if(!t||modo!=="juego")return;e.preventDefault();if(!man[t[0]][t[1]])apretar(...t);man[t[0]][t[1]]=1});
addEventListener("keyup",e=>{const t=TEC[e.code];if(t)man[t[0]][t[1]]=0});
addEventListener("blur",()=>{man[0]={};man[1]={};if(modo==="juego"&&!red.k&&!window.__p.bot)pausar()});
addEventListener("contextmenu",e=>e.preventDefault());
cv.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&modo==="juego"&&(cpu||red.k)){e.preventDefault();apretar(0,e.button===2?"k":"p")}});
const pad=$("pad"),nub=$("nub");let pid=null;
const padMov=e=>{const r=pad.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2),m=Math.hypot(x,y),q=m>1?1/m:1,a=Math.atan2(y,x);nub.style.transform=`translate(${x*q*34}px,${y*q*34}px)`;const ant=tacto.u;tacto.l=tacto.r=tacto.u=tacto.d=0;if(m>.3){const o=(Math.round(a/(Math.PI/4))+8)%8;if([7,0,1].includes(o))tacto.r=1;if([3,4,5].includes(o))tacto.l=1;if([1,2,3].includes(o))tacto.d=1;if([5,6,7].includes(o))tacto.u=1}if(tacto.u&&!ant)apretar(0,"u")};
const padFin=e=>{if(e&&e.pointerId!==pid)return;pid=null;tacto.l=tacto.r=tacto.u=tacto.d=0;nub.style.transform=""};
pad.addEventListener("pointerdown",e=>{pid=e.pointerId;padMov(e)});addEventListener("pointermove",e=>{e.pointerId===pid&&padMov(e)});addEventListener("pointerup",padFin);addEventListener("pointercancel",padFin);
for(const k of"pke")$("b"+k).addEventListener("pointerdown",e=>{e.preventDefault();apretar(0,k==="e"&&fase==="ultima"?"f":k)});
$("snd").onclick=()=>{mudo=!mudo;$("snd").textContent=mudo?"Mudo":"Son"};$("ps").onclick=()=>modo==="juego"&&pausar();
function leer(i){if(red.k)return red.ahora[i];if(window.__p.bot2||cpu&&i===1)return ia(F[i]);const o={};for(const k of"lrud")o[k]=cpu?(man[0][k]||man[1][k]||tacto[k]):(man[i][k]||(i===0&&tacto[k]));return o}

/* ───────── La máquina ───────── */
const NIV=[null,{esp:22,blo:.25,ata:.45,rem:.5},{esp:17,blo:.42,ata:.58,rem:.7},{esp:13,blo:.58,ata:.7,rem:.9},{esp:10,blo:.7,ata:.8,rem:1},{esp:8,blo:.8,ata:.88,rem:1}];
function ia(f){const r=otro(f),n=NIV[nivel],c=f.ia||(f.ia={t:0,o:{}}),d=Math.abs(f.x-r.x),ad=f.dir>0?"r":"l",at=f.dir>0?"l":"r";
 const peligro=(r.g&&d<92)||objs.some(o=>o.de===r&&o.pel&&Math.abs(o.x-f.x)<70);if(peligro&&!c.vio){c.vio=1;if(Math.random()<n.blo){c.t=16;c.o={[at]:1};if(r.g&&r.g.bajo||(r.g&&!r.g.aire&&Math.random()<.4))c.o.d=1}}if(!peligro)c.vio=0;
 if(--c.t>0)return c.o;c.t=n.esp+Math.random()*n.esp|0;c.o={};const z=Math.random();
 if(f.en>=100&&libre(f)&&suelo(f)&&d<200&&Math.random()<.4+n.ata*.5){f.buf.e=4;return c.o}
 if(d>104){if(z<.14){c.o={[ad]:1};f.buf.u=4;c.t=26}else if(z<.85)c.o={[ad]:1};return c.o}
 if(d>66){if(z<.5)c.o={[ad]:1};else if(z<.62){c.o={[ad]:1};f.buf.u=4;c.t=20}else if(z<.62+n.ata*.3)f.buf.k=4;else c.o={[at]:1};c.t=Math.min(c.t,12);return c.o}
 if(z<n.ata){const q=Math.random();if(q<.3)c.o={d:1};f.buf[q<.12||q>.62?"k":"p"]=5;if(Math.random()<n.ata*.6)c.seg=1}else if(z<.93)c.o={[at]:1};else{f.buf.u=4;c.o={[Math.random()<.5?ad:at]:1}}
 if(!suelo(f)&&d<70)f.buf[Math.random()<.5?"p":"k"]=4;return c.o}

/* ───────── Reglas ───────── */
function chispa(x,y,n=8,c=["#fff6dc","#ffc93c","#ff8a3c"]){for(let i=0;i<n;i++)chispas.push({x,y,vx:rnd(-3,3),vy:rnd(-3.4,1.5),t:0,d:rnd(12,24),c:elige(c),r:rnd(1.5,3.5),tu:Math.random()<.35})}
/* golpe: {d,at,em,bajo,aire,tira,y,especial} · devuelve "no" | "bloqueo" | "si" */
function pegar(de,a,q,px,py){
 if(a.est==="tirado"||a.est==="levanta"||a.inm>0||fase!=="pelea")return"no";
 const atras=a.dir>0?a.ent.l:a.ent.r,puede=suelo(a)&&!a.g&&["quieto","agachado","bloqueo"].includes(a.est)&&(atras||a.est==="bloqueo"),ab=!!a.ent.d;
 if(puede&&!(q.bajo&&!ab)&&!(q.aire&&ab)){a.est="bloqueo";a.t=0;a.dur=Math.round(q.at*.7);a.bajoBloq=ab;a.vx=-a.dir*q.em*1.1;a.hp=Math.max(1,a.hp-(q.especial?q.d*.2:0));de.en=Math.min(100,de.en+q.d*.5);a.en=Math.min(100,a.en+q.d*.5);chispa(px,py,4,["#9fd8ff","#e9f6ff"]);bip(240,.06,"square",.05,160);pausaGolpe=3;return"bloqueo"}
 a.combo=a.comboT>0?a.combo+1:1;a.comboT=36;const esc=Math.max(.4,1-(a.combo-1)*.12),d=q.d*de.fic.fza*esc;
 a.hp=Math.max(0,a.hp-d);if(!q.especial)de.en=Math.min(100,de.en+q.d*1.9);a.en=Math.min(100,a.en+q.d*1.2);a.g=null;a.flash=5;a.golpeAg=a.est==="agachado";
 const tira=q.tira||!suelo(a)||a.hp<=0||a.combo>7;a.est=tira?"cae":"golpeado";a.t=0;a.dur=Math.max(8,Math.round(q.at-(a.combo-1)*.8));a.vx=-a.dir*q.em*(tira?1.05:1);if(tira){a.vy=q.especial||a.hp<=0?4.6:3.2;a.y=Math.max(a.y,1)}
 chispa(px,py,q.d>7?12:7);ruido(.1,.2,q.d>7?700:1300);bip(q.d>7?150:220,.09,"square",.07,70);pausaGolpe=q.d>7?7:5;temblor=q.d>7?5:2;return"si"}
function lanzarEspecial(f){f.en=0;f.est="especial";f.t=0;f.g=null;f.vx=0;fase==="pelea"&&(oscuro=34);f.inm=34;cartel=[{s:f.fic.esp,t:0,d:60,f}];mel([392,523,784],.07);ESPECIAL[f.id].ini?.(f)}
function pasoPeleador(f,i){
 const r=otro(f);f.t++;if(f.flash>0)f.flash--;if(f.comboT>0&&f.est!=="golpeado"&&f.est!=="cae")f.comboT--;if(f.inm>0)f.inm--;if(f.envuelto>0)f.envuelto--;for(const k in f.buf)f.buf[k]>0&&f.buf[k]--;
 const e=f.ent=fase==="pelea"?leer(i):{};if(suelo(f)&&libre(f)&&f.est!=="salto")f.dir=r.x>=f.x?1:-1;
 if(f.est==="especial"){ESPECIAL[f.id].paso(f,r)}
 else if(f.g){const G=f.g,tot=G.a+G.b+G.c;f.gt++;if(f.gt>G.a&&f.gt<=G.a+G.b&&!f.pego){const dx=(r.x-f.x)*f.dir,al=alto(r),y0=f.y+G.y[0],y1=f.y+G.y[1];if(dx>-6&&dx<G.al+14&&y1>r.y&&y0<r.y+al){const s=pegar(f,r,G,f.x+f.dir*Math.min(dx-6,G.al),SU-lim((y0+y1)/2,r.y+6,r.y+al-6));if(s!=="no"){f.pego=1;f.vx-=f.dir*.8;f.conecto=s==="si"}}}
  if(f.conecto&&f.gt>G.a+1&&G.pz[0][G.pz[0].length-2]!=="k"&&suelo(f)){if(f.buf.k>0){golpe(f,e);}else if(f.buf.e>0&&f.en>=100){f.buf.e=0;lanzarEspecial(f)}}
  if(f.g===G&&f.gt>=tot){f.g=null;if(suelo(f))f.est=e.d?"agachado":"quieto"}}
 else if(libre(f)&&fase==="pelea"){
  if(f.est!=="salto"){f.est=e.d?"agachado":"quieto";const v=f.fic.vel*1.75;f.vx=e.d?0:e.r&&!e.l?v:e.l&&!e.r?-v:0;if(f.vx*f.dir<0)f.vx*=.8;
   if((f.buf.u>0||e.u)&&!e.d){f.buf.u=0;f.est="salto";f.vy=6.6;f.y=.1;f.vx=e.r?2.5*f.fic.vel:e.l?-2.3*f.fic.vel:0;bip(260,.1,"triangle",.05,480)}}
  if(f.buf.e>0&&f.en>=100&&suelo(f)){f.buf.e=0;lanzarEspecial(f)}else if(f.buf.p>0||f.buf.k>0)golpe(f,e)}
 else if(f.est==="golpeado"||f.est==="bloqueo"){f.vx*=.86;if(f.t>=f.dur&&!(f.envuelto>0)){f.est="quieto";f.golpeAg=0;f.bajoBloq=0}}
 else if(f.est==="cae"){f.giro=lim(f.giro+.11,0,Math.PI/2)}
 else if(f.est==="tirado"){f.vx*=.8;if(f.hp>0&&f.t>34){f.est="levanta";f.t=0}}
 else if(f.est==="levanta"){f.giro=Math.max(0,f.giro-.16);if(f.t>14){f.giro=0;f.est="quieto";f.inm=12}}
 else if(f.est!=="salto")f.vx*=.8;
 if(f.est==="salto"||f.y>0){f.vy-=.33;f.y+=f.vy;if(f.y<=0){f.y=0;f.vy=0;if(f.est==="cae"){f.est="tirado";f.t=0;f.giro=Math.PI/2;ruido(.12,.2,400);temblor=3}else if(f.est==="salto"){f.est="quieto";f.g=null}}}
 if(f.g&&suelo(f))f.vx*=.8;f.x=lim(f.x+f.vx,20,VW-20)}
const alto=f=>f.est==="tirado"?12:f.est==="agachado"||f.bajoBloq&&f.est==="bloqueo"||(f.g&&f.g.ag)?72:104;
function golpe(f,e){const k=f.buf.k>0?"k":"p";f.buf[k]=0;f.g=GOLPES[f.est==="salto"?"s"+k:e.d||f.est==="agachado"?"a"+k:k];f.gt=0;f.pego=0;f.conecto=0;if(suelo(f))f.vx=f.dir*1.1;bip(k==="p"?520:360,.05,"triangle",.05,180)}

/* ───────── Especiales ───────── */
const proy=(de,o)=>objs.push(Object.assign({de,t:0,pel:1,x:0,y:0},o));
const tocaP=(o,r,rx,y0,y1)=>Math.abs(o.x-r.x)<rx+13&&y1>r.y&&y0<r.y+alto(r);
const fin=(f,n)=>{if(f.t>=n&&f.est==="especial"){f.est="quieto";f.t=0}};
const ESPECIAL={
 nora:{pose:f=>f.t<36?"e0":"e1",paso(f){if(f.t===38){const co=["#e8485f","#ffc93c","#3fb9b7","#8a5bd1","#6cc987"];proy(f,{x:f.x+f.dir*40,y:70,paso(){this.x+=f.dir*3.3;this.r=6+Math.min(12,this.t*.35);const r=otro(f);if(tocaP(this,r,this.r,this.y-this.r,this.y+this.r)){const s=pegar(f,r,{d:15,at:58,em:1.4,especial:1},this.x,SU-this.y);if(s==="si"&&r.est==="golpeado")r.envuelto=56;if(s!=="no")this.fin=1}},ver(){for(let c=0;c<5;c++){const ps=[];for(let i=0;i<=26;i++){const a=i*.42+c*1.257-this.t*.35*f.dir,q=this.r*(1-i/30);ps.push([this.x+Math.cos(a)*q,SU-this.y+Math.sin(a)*q])}linea(ps,co[c],1.5)}}});mel([660,880,990],.05,"triangle")}fin(f,58)}},
 gaston:{pose:f=>f.t<56?"e2":f.t<72?"p1":"q0",paso(f,r){if(f.t>=36&&f.t<56&&f.t%7===0)bip(300,.08,"sawtooth",.04,180);if(f.t===58)f.pego=0;if(f.t>=58&&f.t<68&&!f.pego){const dx=(r.x-f.x)*f.dir,l=(f.t-56)*22+40;if(dx>0&&dx<Math.min(l,196)+10&&r.y<80){if(pegar(f,r,{d:21,at:26,em:4.4,tira:1,especial:1},r.x-f.dir*8,SU-r.y-64)!=="no")f.pego=1}}fin(f,88)},
  ver(f){const x=f.x,d=f.dir;if(f.t>=34&&f.t<56){const ps=[],a0=f.t*.55;for(let i=0;i<=20;i++){const a=a0+i*.3;ps.push([x+d*18+Math.cos(a)*(8+i*2.1)*d,SU-126+Math.sin(a)*(3+i*.6)])}tubo(ps,5)}else if(f.t>=56&&f.t<76){const l=f.t<66?Math.min(1,(f.t-55)/7):1-(f.t-66)/12,ps=[];for(let i=0;i<=22;i++){const q=i/22;ps.push([x+d*(52+q*150*l),SU-88+Math.sin(q*7-f.t*.9)*10*(1-q*.4)*(1.2-l*.7)+q*18])}tubo(ps,5);const u=ps[22];R("#c4c8ce",u[0]-3,u[1]-4,6,8)}}},
 facu:{pose:f=>f.t<36?"e0":f.t<74?"e1":"q0",ini:f=>{f.pego=0},paso(f,r){if(f.t>=36&&f.t<70){f.vx=f.dir*(f.pego?.6:5.6);if(!f.pego&&Math.abs(r.x-f.x)<62&&(r.x-f.x)*f.dir>0&&r.y<90){const s=pegar(f,r,{d:21,at:28,em:4.6,tira:1,especial:1},(f.x+r.x)/2+f.dir*10,SU-80);if(s!=="no")f.pego=1}}else f.vx=0;fin(f,86)},
  ver(f){if(f.t<36)cajon(f.x+f.dir*2,SU-142,46,28);else if(f.t<80)cajon(f.x+f.dir*(f.t<70?48:44),SU-82,46,28,f.dir*.08)}},
 juampi:{pose:f=>f.t<46?"e2":f.t<74?"e1":"q0",ini:f=>{f.pego=0},paso(f,r){if(f.t===36)mel([110,82],.1,"sawtooth");if(f.t>=50&&f.t<64){f.vx=f.dir*2.2;if(!f.pego&&f.t>50){const dx=(r.x-f.x)*f.dir;if(dx>-8&&dx<122&&r.y<100&&pegar(f,r,{d:22,at:28,em:4,tira:1,especial:1},r.x,SU-Math.min(100,r.y+60))!=="no")f.pego=1}}else f.vx=0;if(f.t===62){temblor=9;ruido(.3,.3,300);chispa(f.x+f.dir*78,SU-6,16,["#d9c88c","#fff6dc","#9fd8ff"])}fin(f,92)},
  ver(f){const d=f.dir;if(f.t<46){const e=f.t<14?.35:.35+Math.min(1,(f.t-14)/22)*1.75;martillo(f.x+d*22,SU-134-(e*12),e,Math.PI+Math.sin(f.t*.9)*.06);if(f.t>16)for(let i=0;i<3;i++){const a=f.x+d*22+rnd(-26,26),b=SU-150+rnd(-24,20);linea([[a,b],[a+rnd(-7,7),b+6],[a+rnd(-7,7),b+13]],"#bfe6ff",1)}}
   else if(f.t<84){const q=Math.min(1,(f.t-46)/14),a=-1.9+q*q*3.2,l=64;martillo(f.x+d*(26+Math.sin(a+.35)*l*.8),SU-78-Math.cos(a+.35)*l*.9+(q>=1?8:0),2.1,d*(a+Math.PI))}}},
 aldo:{pose:f=>f.t<60?"e2":"q0",paso(f,r){if(f.t===38){const X=r.x;proy(f,{x:X,y:230,paso(){this.y-=this.t<16?0:9.5;if(this.t<16)this.x+=(r.x-this.x)*.06;if(!this.dio&&this.y<95+r.y&&this.t>16){this.dio=1;if(tocaP(this,r,16,-5,130)){const s=pegar(f,r,{d:19,at:26,em:2,tira:1,especial:1},this.x,SU-90-r.y);if(s==="si"){r.en=0;cartel.push({s:"-30% de sueldo",t:0,d:60,x:r.x,y:SU-126,c:"#ff6b57"})}}}if(this.y<0){this.fin=1;temblor=6;ruido(.2,.25,300)}},
   ver(){const x=this.x,y=SU-Math.max(this.y,0);if(this.t<16){g.globalAlpha=.35;R("#ff3b2f",x-16,SU-2,32,5);g.globalAlpha=1}g.fillStyle="#120c14";g.beginPath();g.moveTo(x-13,y-78);g.lineTo(x+13,y-78);g.lineTo(x+13,y-28);g.lineTo(x+25,y-28);g.lineTo(x,y+2);g.lineTo(x-25,y-28);g.lineTo(x-13,y-28);g.fill();g.fillStyle="#d8293a";g.beginPath();g.moveTo(x-11,y-76);g.lineTo(x+11,y-76);g.lineTo(x+11,y-26);g.lineTo(x+20,y-26);g.lineTo(x,y-2);g.lineTo(x-20,y-26);g.lineTo(x-11,y-26);g.fill();R("#ff7d70",x-11,y-76,4,50);T("$",x+1,y-46,17,"#fff6dc","center",null)}})}if(f.t===54)bip(700,.4,"sawtooth",.05,120);fin(f,72)}},
 tom:{pose:f=>f.t<40?"e2":f.t<58?"p1":"q0",paso(f,r){if(f.t===4)cartel.push({s:"¡Claudito!",t:0,d:50,x:f.x,y:SU-128,c:"#ffb070"});if(f.t===42){proy(f,{x:f.x+f.dir*50,y:82,vx:f.dir*6.6,golpes:0,paso(){this.vx-=f.dir*.17;this.x+=this.vx;const v=this.vx*f.dir<0;if(v&&!this.v){this.v=1;this.ya=0}if(!this.ya&&tocaP(this,r,14,this.y-13,this.y+13)){const s=pegar(f,r,this.v?{d:10,at:22,em:-1.5,tira:1,especial:1}:{d:12,at:34,em:1.2,especial:1},this.x,SU-this.y);if(s!=="no")this.ya=1}if(this.t%8===0)bip(420,.05,"triangle",.03,620);if((v&&(this.x-f.x)*f.dir<16)||this.x<-30||this.x>VW+30||this.t>110){this.fin=1;f.est==="especial"&&(f.t=100)}},ver(){disco(this.x,SU-this.y,14,this.t*.5)}})}if(f.t===41)bip(300,.2,"triangle",.07,900);if(f.t>=100||(f.t>70&&!objs.some(o=>o.de===f)))fin(f,0)},
  ver(f){if(f.t<42)disco(f.x+f.dir*22,SU-(GENTE.tom.pierna<1?122:130),14,f.t*.1)}}
};

/* ───────── Remates: escenas cortas, sin sangre ───────── */
const REMATE={
 nora:{d:270,pose:t=>t<40?"e1":t<150?"q0":"v0",ini(m,G,P){const s=spr(P.id,"m0",P.alt),x=s.getContext("2d"),l=[];for(let y=0;y<H;y+=5)for(let a=0;a<W;a+=5){const d=x.getImageData(a,y,5,5).data;let n=0;for(let i=3;i<100;i+=4)n+=d[i]>0;if(n>5)l.push({a,b:y,x:P.x+(P.dir>0?a-CX:CX-a-5),y:SU-PISO+y,vx:rnd(-2.6,2.6),vy:rnd(-5,-1),dl:rnd(0,46)})}m.l=l;m.s=s;m.cx=G.x<192?275:109},
  ver(m,t,G,P){P.oculto=1;const e=.62,ox=m.cx-CX*e,oy=22;if(t>86){R("#4a2f14",m.cx-36,20,72,102);R("#d9a441",m.cx-34,22,68,98);R("#e9e2d0",m.cx-30,26,60,90)}
   for(const q of m.l){if(t>26&&t<92){q.x+=q.vx;q.y+=q.vy;q.vy+=.28;q.vx*=.985;if(q.y>SU+q.dl*.2){q.y=SU+q.dl*.2;q.vy=0;q.vx=0}}let x=q.x,y=q.y,z=5;if(t>=92+q.dl){const k=lim((t-92-q.dl)/26,0,1),s=k*k*(3-2*k);x+=(ox+q.a*e-x)*s;y+=(oy+q.b*e-6-y)*s-Math.sin(k*3.14)*26;z=5-s*2.3}g.drawImage(m.s,q.a,q.b,5,5,x,y,z*.92,z*.92)}
   if(t<26&&t%6<3)P.flash=2;if(t===26){ruido(.4,.3,3500);temblor=8}if(t===92)mel([523,587,659,784,880,1047],.12,"triangle");if(t>190){R("#d9a441",m.cx-30,123,60,13);T("Obra de Nora",m.cx,132,8,"#2a1a14","center",null)}}},
 gaston:{d:280,pose:t=>t<46?"e2":t<70?"e1":"v0",ver(m,t,G,P){
   if(t<112)atado(P,Math.min(1,t/44));if(t<44&&t%9===0)bip(200+t*4,.08,"sawtooth",.04);if(t===62){m.f=1;mel([1400,0,900],.05);ruido(.06,.1,6000)}if(t>=62&&t<72){g.globalAlpha=1-(t-62)/10;R("#fff",0,0,VW,VH);g.globalAlpha=1}
   if(t>74){const y=lim(-170+(t-74)*9,-170,16)+Math.sin(Math.min(1,(t-94)/8)*3)*4,x=G.x<192?214:22;R("#120c14",x-2,y-2,152,176);R("#fff",x,y,148,172);R("#ffe600",x,y,148,18);T("Publicar producto",x+8,y+12.5,9,"#2d3277","left",null);R("#eef0f3",x+8,y+24,132,84);g.save();g.beginPath();g.rect(x+8,y+24,132,84);g.clip();const s=spr(P.id,"m0",P.alt);g.drawImage(s,CX-46,PISO-128,92,92,x+30,y+18,92,92);tubo([[x+42,y+78],[x+76,y+72],[x+110,y+80]],6);tubo([[x+42,y+94],[x+76,y+88],[x+110,y+96]],6);g.restore();T(`${nom(P.id)}, usado, poco uso`,x+8,y+122,8.5,"#33363d","left",null);T("$ 1",x+8,y+140,16,"#1c1e24","left",null);T("Envío gratis",x+42,y+139,8.5,"#00904a","left",null);R("#3483fa",x+8,y+148,132,16);T("Comprar ahora",x+74,y+159.5,9,"#fff","center",null);
    if(t>158){const k=t<166?3-(t-158)/4:1;g.save();g.translate(x+74,y+74);g.rotate(-.25);g.scale(k,k);g.strokeStyle="#d8293a";g.lineWidth=3;g.strokeRect(-52,-15,104,28);T("VENDIDO",0,8,23,"#d8293a","center",null);g.restore();if(t===166){temblor=8;ruido(.2,.3,300);mel([784,1047],.1)}}}}},
 facu:{d:270,pose:t=>t<30?"e2":t<190?"q0":"v0",ini(m,G,P){m.l=[];for(let i=0;i<15;i++){const f=i/4|0;m.l.push({x:P.x+(i%4-1.5)*31+rnd(-4,4)+(f%2)*8,y:-30-i*8,des:24+i*7,fy:SU+4-13-f*25,r:rnd(-.09,.09)})}m.g={x:P.x,y:-90}},
  ver(m,t,G,P){for(const c of m.l){if(t<c.des)continue;const k=t-c.des;c.y=Math.min(c.fy,-20+k*k*.42);if(c.y===c.fy&&!c.ya){c.ya=1;ruido(.08,.18,500);temblor=3;P.flash=2;if(m.l.indexOf(c)>9)P.oculto=1}cajon(c.x,c.y,40,25,c.r*Math.min(1,k/12))}
   if(t>150){const k=t-150,y=Math.min(SU-128,-40+k*k*.5);cajon(P.x,y,74,42);if(y===SU-128&&!m.b){m.b=1;temblor=12;ruido(.35,.35,250)}}
   if(t>196){const k=Math.min(1,(t-196)/12),x=lim(P.x,60,VW-60);R("#120c14",x-52,56,104,34);R("#fbfaf5",x-50,58,100,30);T("Pedido controlado",x+10,77,8.5,"#1c1e24","center",null);linea([[x-42,73],[x-37,79],[x-37+10*k,79-13*k]],"#12a150",4);if(t===198)mel([660,880],.09)}}},
 juampi:{d:330,pose:t=>t<50?"e2":"v0",ini(m,G,P){const l=G.dir;m.l=[...Array(7)].map((_,i)=>({id:"hincha"+i%3,x:l>0?-30-i*24:VW+30+i*24,fx:P.x+(i-3)*17,ph:i*1.7}))},
  ver(m,t,G,P){if(t>44&&t<100){const x=lim(G.x,58,VW-58);R("#120c14",x-50,38,100,24);R("#dcf8c6",x-48,40,96,20);T("¡Muchachos, vengan!",x,54,9.5,"#1c3a22","center",null)}if(t===20)mel([880,0,880],.1);if(t===70||t===88||t===106)bip(110,.16,"sawtooth",.08,90);
   const pel=t>150&&t<262;for(const h of m.l){const ir=t<58?0:1;if(ir&&t<266){const d=h.fx-h.x;h.x+=lim(d*.12,-4.4,4.4)}if(t>=266)h.x-=G.dir*-5;const s=spr(h.id,t>=266||Math.abs(h.fx-h.x)>8?"c"+((t/5|0)%4):(t/7+h.ph|0)%2?"p1":"k1");const dd=t>=266?G.dir:h.fx<P.x?1:-1;if(!pel||Math.abs(h.fx-P.x)>30)img(s,h.x,0,dd)}
   if(pel){P.oculto=1;for(let i=0;i<13;i++){const a=i*2.4+t*.05,q=16+(i*37%26);g.fillStyle=i%2?"#e8e2d2":"#cfc7b4";g.beginPath();g.arc(P.x+Math.cos(a)*q*1.5,SU-44+Math.sin(a*1.3)*q,17+(i*13+t)%9,0,7);g.fill()}for(let i=0;i<5;i++){const a=t*.21+i*1.4,x=P.x+Math.cos(a)*50,y=SU-48+Math.sin(a*1.6)*36;R("#120c14",x-6,y-5,12,10);R(i%2?"#eeb08a":"#d8293a",x-5,y-4,10,8)}if(t%9===0){ruido(.07,.16,900);chispa(P.x+rnd(-40,40),SU-rnd(20,90),4);temblor=2}T(["¡Tomá!","¡Dale Rojo!","¡Pum!","¡Ole!"][(t/28|0)%4],P.x,SU-104,13,"#ffc93c")}
   if(t===262){P.oculto=0;P.est="tirado";P.giro=Math.PI/2;P.y=0}if(t>262)pajaritos(P,SU-20)}},
 aldo:{d:270,pose:t=>t<96?"e2":"v0",ver(m,t,G,P){const d=G.dir;if(t<96){const x=G.x+d*20,y=SU-124;R("#120c14",x-4,y-5,9,11);R("#2c3242",x-3,y-4,7,9);R("#c4c8ce",x-1,y-2,3,3);linea([[x,y+5],[x-3,y+11]],"#d9c88c",2);if(t===24||t===38)bip(1500,.07,"square",.05);if((t>22&&t<30)||(t>36&&t<44)){T("bip",x+d*18,y-6,10,"#ffc93c");linea([[x+d*7,y-3],[x+d*13,y-7]],"#ffc93c",1.4)}}
   if(t>60&&t<104){g.globalAlpha=Math.min(.5,(t-60)/60);g.fillStyle="#fff2b0";g.beginPath();const o=d>0?0:VW;g.moveTo(o,SU-40);g.lineTo(P.x,SU-90);g.lineTo(P.x,SU+8);g.fill();g.globalAlpha=1}if(t===64)bip(70,1,"sawtooth",.09,190);if(t===92)mel([420,0,420],.1);
   const k=t-98,x=d>0?-110+k*11:VW+110-k*11;if(k>0){auto(x,SU+8,d);if(!m.b&&(x+d*92-P.x)*d>0){m.b=1;temblor=14;ruido(.4,.4,350);bip(90,.3,"square",.1,40);chispa(P.x,SU-60,24)}}
   if(m.b){m.k=(m.k||0)+1;P.oculto=1;const q=Math.min(1,m.k/70),z=1-q*.93,X=P.x+d*q*(d>0?VW*.86-P.x:P.x-VW*.14),Y=SU-60-Math.sin(q*1.7)*118;if(q<1){g.save();g.translate(X,Y);g.rotate(d*m.k*.28);g.scale(z,z);g.drawImage(spr(P.id,"g0",P.alt),-CX,-PISO+60);g.restore();if(m.k===2)bip(900,.9,"triangle",.07,200)}else if(m.k<96){const u=8*(1-Math.abs(m.k-83)/13);linea([[X-u,Y],[X+u,Y]],"#fff",2);linea([[X,Y-u],[X,Y+u]],"#fff",2);if(m.k===74)bip(1800,.25,"triangle",.06,2600)}}}},
 tom:{d:290,pose:t=>t<96?(t/8|0)%2?"p1":"e1":t<150?"e1":t<196?"p1":"v0",ver(m,t,G,P){const h=t<100?0:1;
   if(t<128){const n=Math.min(9,t/10);for(let i=0;i<n;i++){const y=SU-14-i*10.5,w=i===8?13:20+(i%3);R("#6e4a22",P.x-w,y-5,w*2,10);R("#c8924f",P.x-w,y-4,w*2,8);R("#e6b878",P.x-w,y-4,w*2,2)}if(t<96){const a=t*.5;const x=P.x+Math.cos(a)*32,y=SU-14-n*10.5;linea([[P.x,y],[x,y]],"#e6b878",3);g.strokeStyle="#c8924f";g.lineWidth=4;g.beginPath();g.arc(x,y,5,0,7);g.stroke();if(t%8===0)ruido(.09,.07,5200)}}
   if(t>100){P.oculto=t>114;const k=Math.min(1,(t-100)/26),x=P.x+(t>226?(t-226)**1.55*G.dir:0),al=116*k,w=33;g.fillStyle="#05060a";g.beginPath();g.roundRect(x-w-1,SU+4-al-1,w*2+2,al+2,10);g.fill();g.fillStyle="#1b1f2b";g.beginPath();g.roundRect(x-w,SU+4-al,w*2,al,9);g.fill();for(let i=0;i<5;i++)if(al>30)linea([[x-24+i*11,SU-al+14+(i%2)*9],[x-29+i*12,SU-6-(i*7%16)]],i%2?"#2f3546":"#3d4559",2.4);if(k===1){linea([[x-8,SU-al+2],[x-13,SU-al-9]],"#1b1f2b",5);linea([[x+4,SU-al+2],[x+11,SU-al-8]],"#1b1f2b",5)}
    if(t>156){const z=t<164?2.4-(t-156)*.175:1;etiqueta(x,SU-62,46*z,32*z,-.07,"LAMPERTI");if(t===164){temblor=7;ruido(.12,.3,700)}}if(t>126&&t<210&&t%26<13&&!m.q)T("¡mmmf!",x+36*G.dir,SU-122,10,"#fff6dc");if(t===226)bip(120,.7,"sawtooth",.06,320);if(t>200&&t<232)T("¡Sale colecta!",192,60,15,"#ffc93c")}}}
};
function atado(P,k){const n=Math.ceil(k*7);for(let i=0;i<n;i++){const y=SU-34-i*9;tubo([[P.x-19,y],[P.x-6,y+4],[P.x+8,y+4],[P.x+19,y-1]],5)}}
function pajaritos(P,y){for(let i=0;i<3;i++){const a=cua*.09+i*2.09,x=P.x+Math.cos(a)*19,Y=y+Math.sin(a)*5;T("★",x,Y,8,"#ffc93c")}}

/* ───────── Un cuadro ───────── */
function decirCartel(s,o={}){cartel.push({s,t:0,d:60,...o})}
function paso(){cua++;if(modo!=="juego")return;ft++;cartel=cartel.filter(c=>++c.t<c.d);if(temblor>0)temblor-=.6;
 chispas=chispas.filter(c=>{c.x+=c.vx;c.y+=c.vy;c.vy+=.22;return++c.t<c.d});
 if(fase==="intro"){if(ft===1)decirCartel(ronda===3?"Último round":"Round "+ronda,{d:62,g:1});if(ft===12)mel([330,330,440],.13);if(ft===66)decirCartel("¡A pelear!",{d:38,g:1,c:"#ffc93c"});if(ft===66)bip(660,.3,"square",.06,880);if(ft>=88){fase="pelea";ft=0}F.forEach((f,i)=>pasoPeleador(f,i));return}
 if(fase==="remate"){rem.t++;const[Gn,P]=rem.q;if(Gn.t!==undefined)Gn.t++;if(rem.t>=rem.d){fase="fin";ft=0;decirCartel(`${nom(Gn.id)} gana`,{d:9999,g:1,c:"#ffc93c"});mel([523,659,784,1047,784,1047],.12)}return}
 if(pausaGolpe>0){pausaGolpe--;return}
 if(oscuro>0){oscuro--;const f=F.find(f=>f.est==="especial"&&f.inm>0);if(f){f.t++;f.inm--;if(f.t>=34)oscuro=0}return}
 F.forEach((f,i)=>pasoPeleador(f,i));
 const[a,b]=F,dx=b.x-a.x,mi=32;if(Math.abs(dx)<mi&&Math.abs(a.y-b.y)<70&&a.est!=="tirado"&&b.est!=="tirado"){const s=dx>=0?1:-1,e=(mi-Math.abs(dx))/2;a.x=lim(a.x-s*e,20,VW-20);b.x=lim(b.x+s*e,20,VW-20)}
 objs=objs.filter(o=>{o.t++;o.paso();return!o.fin&&o.t<240});
 if(fase==="pelea"){if(ft%60===0&&reloj>0)reloj--;const ko=F.some(f=>f.hp<=0);if(ko||reloj<=0){const p=a.hp===b.hp?null:a.hp<b.hp?a:b;ganador=p?otro(p):null;if(ganador)ganador.gan++;else F.forEach(f=>f.gan++);objs=[];fase="caida";ft=0;const u=F.some(f=>f.gan>=2);
   if(ko&&u&&ganador&&F.filter(f=>f.gan>=2).length===1){p.est="mareado";p.y=0;p.vy=0;p.giro=0;p.t=0;p.g=null;fase="ultima";decirCartel("¡Rematalo!",{d:240,g:1,c:"#ff6b57"});mel([196,185,175,165],.16,"sawtooth");ganador.est="quieto";ganador.g=null;ganador.buf={}}else{decirCartel(ko?"K.O.":"Se acabó el tiempo",{d:80,g:1,c:"#ff6b57"});bip(120,.5,"sawtooth",.08,50)}}}
 else if(fase==="ultima"){const G=ganador,P=otro(G);P.est="mareado";P.vx=0;const e=window.__p.bot2||cpu&&F.indexOf(G)===1?0:1;G.dir=P.x>=G.x?1:-1;if(e){const q=leer(F.indexOf(G));if(G.est==="quieto"){G.vx=0;if(q.l)G.x=lim(G.x-1.7,20,VW-20);if(q.r)G.x=lim(G.x+1.7,20,VW-20);G.anda=q.l||q.r}}
  const quiere=e?G.buf.f>0:ft===70&&Math.random()<NIV[nivel].rem;
  if(quiere){for(const f of F)f.buf={};rem={t:0,q:[G,P],m:{},r:REMATE[G.id],d:REMATE[G.id].d};G.dir=P.x>=G.x?1:-1;if(Math.abs(P.x-G.x)<96){G.x=lim(P.x-G.dir*104,34,VW-34);if(Math.abs(P.x-G.x)<96)P.x=lim(G.x+G.dir*104,40,VW-40)}P.x=lim(P.x,44,VW-44);P.dir=-G.dir;rem.r.ini?.(rem.m,G,P);G.est="remata";fase="remate";cartel=[{s:FICHAS[G.id].rem,t:0,d:44,g:1,c:"#ffc93c",y:44}]}
  else if(ft>250){P.est="cae";P.vy=3;P.y=1;P.vx=G.dir;fase="caida";ft=0;ganador.est="quieto"}}
 else if(fase==="caida"){if(ft===70&&ganador)ganador.est="gana";if(ft>150){if(F.some(f=>f.gan>=2)){fase="fin";ft=0;const e=F.every(f=>f.gan>=2);decirCartel(e||!ganador?"Empate":`${nom(ganador.id)} gana`,{d:9999,g:1,c:"#ffc93c"});if(ganador)ganador.est="gana"}else{ronda++;empezarRonda()}}}
 if(fase==="fin"&&ft===90)finPelea()}

/* ───────── Dibujo de la pelea ───────── */
function img(s,x,y,dir,giro=0,blanco){g.save();g.translate(Math.round(x),Math.round(SU-y));if(giro){g.translate(0,-10*(giro/1.57));g.rotate(-giro*dir)}g.scale(dir,1);g.drawImage(blanco?s.blanco:s,-CX,-PISO+(giro?giro/1.57*0:0));g.restore()}
function poseDe(f){const G=f.g;if(f.est==="especial")return ESPECIAL[f.id].pose(f);if(G)return f.gt<=G.a||f.gt>G.a+G.b+G.c*.45?G.pz[0]:G.pz[1];
 if(f.est==="golpeado")return f.golpeAg?"g1":"g0";if(["cae","tirado","levanta"].includes(f.est))return"g0";if(f.est==="bloqueo")return f.bajoBloq?"b1":"b0";if(f.est==="mareado")return(cua/18|0)%2?"m0":"m1";if(f.est==="gana")return(cua/14|0)%2?"v0":"v1";
 if(f.est==="salto")return"sa";if(f.est==="agachado")return(f.dir>0?f.ent.l:f.ent.r)&&otro(f)?.g?"b1":"ag";if(Math.abs(f.vx)>.6||f.anda){const n=(cua/6|0)%4;return"c"+(f.vx*f.dir<0?3-n:n)}return(cua/22|0)%2?"q0":"q1"}
function dibujar1(f){if(f.oculto)return;g.fillStyle="#00000055";g.beginPath();g.ellipse(f.x,SU+4,lim(30-f.y*.12,12,30),4,0,0,7);g.fill();const p=rem&&f===rem.q[0]?rem.r.pose(rem.t):poseDe(f);img(spr(f.id,p,f.alt),f.x,f.y,f.dir,f.giro,f.flash>0&&f.flash%2===1);
 if(f.envuelto>0){const co=["#e8485f","#ffc93c","#3fb9b7","#8a5bd1","#6cc987"];for(let i=0;i<8;i++){const y=SU-24-i*10;linea([[f.x-20,y+3],[f.x,y-3+Math.sin(cua*.2+i)*2],[f.x+20,y+2]],co[i%5],3)}}
 if(f.est==="mareado")pajaritos(f,SU-f.y-(GENTE[f.id].pierna<.95?116:126));if(f.est==="especial")ESPECIAL[f.id].ver?.(f)}
function barra(f,i){const w=146,x=i?VW-8-w:8,v=f.hp/100;f.hv=f.hv===undefined||f.hv<f.hp?f.hp:f.hv+(f.hp-f.hv)*.05;R("#120c14",x-1.5,9,w+3,11);R("#5e0d14",x,10.5,w,8);const p=(c,q)=>R(c,i?x:x+w*(1-q),10.5,w*q,8);p("#fff6dc",f.hv/100);p(v>.5?"#3fc46a":v>.25?"#ffc93c":"#ff5a3c",v);
 T(nom(f.id)+(red.k?i===red.yo?" (vos)":red.rival.nombre===NOMBRES[f.id]?"":` (${red.rival.nombre})`:""),i?x+w:x,29,9,"#fff6dc",i?"right":"left");for(let k=0;k<2;k++){const X=i?x+4+k*10:x+w-4-k*10;g.fillStyle="#120c14";g.beginPath();g.arc(X,26,4,0,7);g.fill();g.fillStyle=f.gan>k?"#ffc93c":"#4e5563";g.beginPath();g.arc(X,26,2.8,0,7);g.fill()}
 const ew=108,ex=i?VW-8-ew:8,ll=f.en>=100;R("#120c14",ex-1.5,VH-11.5,ew+3,8);R("#1d2750",ex,VH-10,ew,5);R(ll?(cua/6|0)%2?"#ffc93c":"#ff8a3c":"#5f9bcb",i?ex+ew*(1-f.en/100):ex,VH-10,ew*f.en/100,5);if(ll)T("¡Especial listo!",i?VW-8:8,VH-14,8.5,"#ffc93c",i?"right":"left");
 const r=otro(f);if(r.combo>1&&r.comboT>0)T(`${r.combo} golpes`,i?VW-10:10,52,13,"#ffc93c",i?"right":"left")}
function pintar(){g.setTransform(Z,0,0,Z,0,0);g.imageSmoothingEnabled=false;const s=temblor>0?temblor*.5:0;g.save();if(s)g.translate(rnd(-s,s),rnd(-s,s));g.drawImage(fondoDe(fondo),0,0);
 if(F.length){if(oscuro>0||fase==="remate"){g.fillStyle=fase==="remate"?"#0b0a1255":"#0b0a12a8";g.fillRect(-9,-9,VW+18,VH+18)}
  const o=[...F].sort((a,b)=>(a.g||a.est==="especial"?1:0)-(b.g||b.est==="especial"?1:0));if(rem)o.sort((a,b)=>a===rem.q[1]?-1:1);o.forEach(dibujar1);objs.forEach(o=>o.ver());if(rem&&fase!=="intro"){rem.r.ver(rem.m,fase==="remate"?rem.t:rem.d-1,...rem.q)}
  for(const c of chispas){if(c.tu)T("★",c.x,c.y,c.r*2.6,c.c,"center",null);else R(c.c,c.x,c.y,c.r,c.r)}}
 g.restore();if(F.length&&modo!=="menu"){F.forEach(barra);R("#120c14",VW/2-15,6,30,19);T(String(reloj).padStart(2,"0"),VW/2,21,15,reloj<=10?"#ff6b57":"#fff6dc","center",null)}
 for(const c of cartel){const q=Math.min(1,c.t/7);if(c.g){T(c.s,VW/2,c.y||92,26*(1.6-q*.6),c.c||"#fff6dc");if(fase==="ultima"&&(cua/12|0)%3&&!(cpu&&F.indexOf(ganador)===1)&&(!red.k||F.indexOf(ganador)===red.yo))T(matchMedia("(pointer:coarse)").matches?"Tocá Remate":!red.k&&F.indexOf(ganador)===1?"Apretá L":"Apretá R",VW/2,112,12,"#ffc93c")}else if(c.x)T(c.s,lim(c.x,46,VW-46),c.y-c.t*.25,11,c.c||"#fff6dc");else{R("#120c14cc",0,40,VW*q,24);T(c.s,VW/2*(2-q),57,17,"#ffc93c")}}
 if(red.k&&modo==="juego"){if(fase==="intro"){const f=F[red.yo];T("Vos",f.x,SU-134,12,"#ffc93c");T("▼",f.x,SU-126,8,"#ffc93c")}if(red.para&&performance.now()-red.para>600)T(`Esperando a ${red.rival.nombre}…`,VW/2,130,14,"#fff6dc")}
 const f=F[red.k?red.yo:0];if(f){const l=f.en>=100||(fase==="ultima"&&ganador===f),tx=fase==="ultima"&&ganador===f?"Remate":"Espe-<br>cial";if($("be").dataset.x!==tx){$("be").dataset.x=tx;$("be").innerHTML=tx}if($("be").dataset.l!==String(l)){$("be").dataset.l=l;$("be").classList.toggle("listo",l)}}}

/* ───────── Pantallas ───────── */
const ov=$("ov"),card=$("card"),enMarco=window.parent!==window;let guard={};try{guard=JSON.parse(localStorage.getItem("hecatombe")||"{}")}catch{}const salvar=()=>{try{localStorage.setItem("hecatombe",JSON.stringify(guard))}catch{}};
const pantalla=(h,ancha)=>{ov.hidden=false;card.className=ancha?"ancha":"";card.innerHTML=h;ov.scrollTop=0},on=(i,f)=>{$(i)&&($(i).onclick=()=>{audio();f()})};
function cerrar(){enMarco&&window.parent.postMessage("juego:cerrar","*")}
function demo(){const[a,b]=[...IDS].sort(()=>Math.random()-.5);F=[nuevo(a,120,1,0),nuevo(b,264,-1,1)]}
function inicio(){modo="menu";fase="";cartel=[];objs=[];rem=null;demo();pantalla(`<h1>Lamper Street Fighter</h1><p>Lamperti Repuestos, 70 años de rivalidad interna.</p><button class="go" id="b1">Torneo contra la máquina</button>${enMarco?'<button class="go sec" id="b4">Jugar contra otro</button>':""}<button class="go sec" id="b2">Dos en este teclado</button><button class="go sec" id="b3">Cómo se juega</button>${enMarco?'<button class="go sec" id="b9">Volver a Miguelito</button>':""}`);on("b1",()=>elegir("torneo"));on("b2",()=>elegir("dos"));on("b4",entrarRed);on("b3",ayuda);on("b9",cerrar);card.querySelector(".go").focus({preventScroll:true})}
function ayuda(){pantalla(`<h1>Cómo se juega</h1><table class="ay"><tr><th></th><th>Jugador 1</th><th>Jugador 2</th></tr><tr><td>Moverse</td><td>A y D</td><td>← y →</td></tr><tr><td>Saltar</td><td>Espacio o W</td><td>↑</td></tr><tr><td>Agacharse</td><td>Shift o S</td><td>↓</td></tr><tr><td>Piña</td><td>Q o clic</td><td>I</td></tr><tr><td>Patada</td><td>E o clic derecho</td><td>O</td></tr><tr><td>Especial</td><td>F</td><td>P</td></tr><tr><td>Remate</td><td>R</td><td>L</td></tr></table>
 <ul><li><b>Bloquear:</b> mantené para atrás. Agachate para frenar la barrida; parate para frenar los golpes en el aire.</li><li><b>Especial:</b> la barra de abajo se llena pegando y recibiendo.</li><li><b>Encadenar:</b> si la piña conecta, seguila con patada.</li><li><b>Remate:</b> al ganar el último round, apretá la tecla de remate antes de que se caiga.</li></ul><button class="go" id="b1">Listo</button>`);on("b1",inicio)}
function elegir(que){let a=null,sel=que==="red"?guard.con:guard.ult&&IDS.includes(guard.ult)?guard.ult:"nora";const ver=()=>{const f=FICHAS[sel];pantalla(`<h2>${que==="dos"?(a?"Jugador 2, elegí":"Jugador 1, elegí"):"Elegí tu peleador"}</h2><div id="gente">${IDS.map(i=>`<button data-i="${i}" class="${i===sel?"si":""}"><span class="cara"></span>${nom(i)}</button>`).join("")}</div><div id="fic"><div id="cuerpo"></div><div><h3>${nom(sel)}</h3><p>${f.rol}</p><p><b>Especial:</b> ${f.esp}</p><p><b>Remate:</b> ${f.rem}</p></div></div><button class="go" id="b1">Pelear con ${nom(sel)}</button><button class="go sec" id="b3">Volver</button>`,1);
  card.querySelectorAll("[data-i]").forEach(b=>{b.querySelector(".cara").append(cabezaDe(b.dataset.i));b.onclick=()=>{audio();sel=b.dataset.i;bip(520,.06);ver()}});const c=document.createElement("canvas");c.width=96;c.height=138;c.getContext("2d").drawImage(spr(sel,"q0"),CX-46,PISO-131,96,138,0,0,96,138);$("cuerpo").append(c);
  on("b1",()=>{if(que==="red"){guard.con=sel;salvar();red.estado="libre";soy();red.vista="lista";verLista();return}if(que==="dos"){if(!a){a=sel;sel=IDS.find(i=>i!==a);ver();return}iniciarPelea(a,sel,0,1);escala=[];return}guard.ult=sel;salvar();escala=IDS.filter(i=>i!==sel).sort(()=>Math.random()-.5);if(escala.includes("aldo"))escala=[...escala.filter(i=>i!=="aldo"),"aldo"];pelea=0;yo=sel;rival()});on("b3",que==="red"?()=>{red.estado="libre";soy();red.vista="lista";verLista()}:inicio)};ver()}
let yo="tom";
function rival(){const r=escala[pelea],lug=r==="aldo"?3:[2,0,3,1,2][pelea%5];modo="menu";F=[];pantalla(`<h2>Pelea ${pelea+1} de ${escala.length}</h2><div id="vs"><div class="v"></div><b>VS</b><div class="v"></div></div><p>${nom(yo)} contra ${nom(r)}${r==="aldo"&&pelea===escala.length-1?". El jefe, obviamente.":"."} ${LUGARES[lug]}.</p><button class="go" id="b1">Pelear</button><button class="go sec" id="b3">Menú</button>`,1);const v=card.querySelectorAll(".v");[yo,r].forEach((id,i)=>{const c=cabezaDe(id);if(i)c.style.transform="scaleX(-1)";v[i].append(c)});on("b1",()=>iniciarPelea(yo,r,1,Math.min(5,pelea+1),lug));on("b3",inicio);$("b1").focus({preventScroll:true})}
function finPelea(){cartel=[];if(red.k){finRed();return}const G=ganador,g1=G&&F.indexOf(G)===0;man[0]={};man[1]={};modo="fin";
 if(!cpu){const[a,b]=F.map(f=>f.id);pantalla(`<h2>${G?nom(G.id)+" gana":"Empate"}</h2>${G?`<p>«${FICHAS[G.id].frase}»</p>`:""}<button class="go" id="b1">Revancha</button><button class="go sec" id="b2">Cambiar peleadores</button><button class="go sec" id="b3">Menú</button>`);on("b1",()=>iniciarPelea(a,b,0,1,(fondo+1)%4));on("b2",()=>elegir("dos"))}
 else if(g1){pelea++;if(pelea>=escala.length){guard.camp=[...new Set([...(guard.camp||[]),yo])];salvar();pantalla(`<h1>¡Campeón!</h1><div id="vs"><div class="v"></div></div><p>${nom(yo)} le ganó a todos. «${FICHAS[yo].frase}»</p><p>Torneos ganados: ${guard.camp.map(nom).join(", ")}.</p><button class="go" id="b3">Menú</button>`);card.querySelector(".v").append(cabezaDe(yo));mel([523,523,523,659,784,659,784,1047],.14)}else{pantalla(`<h2>${nom(yo)} gana</h2><p>«${FICHAS[yo].frase}»</p><button class="go" id="b1">Siguiente rival</button><button class="go sec" id="b3">Menú</button>`);on("b1",rival)}}
 else{pantalla(`<h2>${G?"Perdiste":"Empate"}</h2>${G?`<p>${nom(G.id)}: «${FICHAS[G.id].frase}»</p>`:""}<button class="go" id="b1">Revancha</button><button class="go sec" id="b3">Menú</button>`);on("b1",()=>iniciarPelea(yo,escala[pelea],1,Math.min(5,pelea+1),fondo))}
 on("b3",inicio);$("b1")?.focus({preventScroll:true})}
function pausar(){if(red.k){pausaRed();return}modo="pausa";pantalla(`<h2>Pausa</h2><button class="go" id="b1">Seguir</button><button class="go sec" id="b3">Menú</button>`);on("b1",seguir);on("b3",inicio)}
function seguir(){modo="juego";ov.hidden=true;document.activeElement?.blur?.()}

/*RED*/

/* ───────── Bucle ───────── */
function medir(){const s=$("stage"),e=Math.min(s.clientWidth/VW,s.clientHeight/VH);cv.style.width=Math.floor(VW*e)+"px";cv.style.height=Math.floor(VH*e)+"px"}addEventListener("resize",medir);
let ant=0,acu=0;function cuadro(n){acu+=Math.min(.1,(n-ant)/1000);ant=n;let n1=0,ya=0;while(acu>=1/60){if(red.k&&modo==="juego"){if(!pasoRed()){acu=Math.min(acu,1/60);break}}else paso();acu-=1/60;n1=1;ya=0;if(fase==="remate"){pintar();ya=1}}if(red.k)mandarTeclas();if((n1||red.para)&&!ya)pintar();requestAnimationFrame(cuadro)}
window.__p={red,carteles:()=>cartel.map(c=>c.s),FICHAS,NIV,get e(){return{modo,fase,F,objs,rem,ronda,reloj,ganador,ft}},paso,pintar,iniciarPelea,IDS,apretar,man,set(k,v){if(k==="fase")fase=v;if(k==="ganador")ganador=v}};
inicio();medir();requestAnimationFrame(cuadro);document.fonts?.load?.(`12px "Jersey 10"`);
