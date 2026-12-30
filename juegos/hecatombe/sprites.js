/* Peleadores de Lamperti: cada uno es un esqueleto + rasgos propios. Se dibuja píxel por píxel, con luz de arriba a la izquierda. */
const W=190,H=156,PISO=146,CX=90;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const R=(...t)=>t.map(hex); // rampa: oscuro -> claro (4 tonos)
const PIEL={clara:R("#8a4a36","#c97f5e","#eeb08a","#ffd3b0"),rosada:R("#8f4a3c","#d0846a","#f3b797","#ffdcc2"),trigo:R("#7c4329","#b9754c","#dfa077","#f6c69c"),tostada:R("#7e4632","#bd7a59","#e4a581","#fbcba8")};
const TELA={negro:R("#0d0f16","#1b1f2b","#2c3242","#454d63"),grisO:R("#1f222b","#343945","#4e5563","#6f7787"),gris:R("#3b404b","#626978","#8b93a1","#b3bac5"),grisC:R("#5d6470","#8b929d","#b4bac2","#d9dde2"),
 azul:R("#0f1530","#1d2750","#2f3d74","#4a5c9c"),jean:R("#141c30","#25324f","#3a4c74","#5a709c"),jeanC:R("#33586b","#5a8798","#86b1bd","#b5d6dc"),blanco:R("#7b7a86","#b3b1b8","#dedcdc","#fbfaf5"),
 petroleo:R("#0b3047","#125074","#1c719b","#3a9bc2"),rojo:R("#5e0d14","#a01722","#d8293a","#f7606a"),suela:R("#8d929c","#c4c8ce","#eceef0","#ffffff"),celeste:R("#24496f","#3b71a3","#5f9bcb","#93c4e6"),zapa:R("#22303d","#3b5163","#5d7a8d","#8aa7b6")};
const PELO={negro:R("#0c0a10","#1d1820","#332a35","#54465a"),castO:R("#1a0f0f","#321c1a","#54302a","#7d4d42"),cast:R("#2f1a10","#5a3420","#845231","#b07a4c"),rojizo:R("#4a200f","#84401d","#b96a34","#e3a062"),cana:R("#55555c","#85858c","#b0b0b6","#dadade")};
const CONTORNO=hex("#120c14");

class Lienzo{
 constructor(w=W,h=H){this.w=w;this.h=h;this.p=new Array(w*h).fill(null)}
 set(x,y,c){x|=0;y|=0;if(x>=0&&y>=0&&x<this.w&&y<this.h)this.p[y*this.w+x]=c}
 get(x,y){return x>=0&&y>=0&&x<this.w&&y<this.h?this.p[y*this.w+x]:null}
 /* pinta una pieza: `dentro(x,y)` devuelve null o la normal [nx,ny]; el borde de cada pieza queda en el tono más oscuro */
 pieza(x0,y0,x1,y1,dentro,rampa,{textura,borde=true}={}){
  const m=new Map();for(let y=Math.floor(y0);y<=y1;y++)for(let x=Math.floor(x0);x<=x1;x++){const n=dentro(x+.5,y+.5);if(n)m.set(y*1000+x,n)}
  for(const[k,n]of m){const x=k%1000,y=Math.floor(k/1000);const b=borde&&(!m.has(k-1)||!m.has(k+1)||!m.has(k+1000)||!m.has(k-1000));
   const l=-n[0]*.62-n[1]*.6;let t=l>.5?3:l>-.12?2:l>-.62?1:0;if(b)t=Math.max(0,Math.min(t,l>.35?1:0));
   let r=rampa;if(textura){const q=textura(x,y,t,n);if(q===false)continue;if(q){if(typeof q[0]==="number"&&q.length===3){this.set(x,y,q);continue}r=q}}
   this.set(x,y,r[t])}}
 capsula(ax,ay,ra,bx,by,rb,rampa,o){const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy||1,m=Math.max(ra,rb)+1;
  this.pieza(Math.min(ax,bx)-m,Math.min(ay,by)-m,Math.max(ax,bx)+m,Math.max(ay,by)+m,(x,y)=>{const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/L)),r=ra+(rb-ra)*t,u=(x-ax-dx*t)/r,v=(y-ay-dy*t)/r;return u*u+v*v<=1?[u,v]:null},rampa,o)}
 /* varios tramos como una sola pieza: sin costura en la rodilla */
 cadena(ps,rampa,o){const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),m=Math.max(...ps.map(p=>p[2]))+1;
  this.pieza(Math.min(...xs)-m,Math.min(...ys)-m,Math.max(...xs)+m,Math.max(...ys)+m,(x,y)=>{let mejor=null,d=9;for(let i=0;i+1<ps.length;i++){const[ax,ay,ra]=ps[i],[bx,by,rb]=ps[i+1],dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),q=ra+(rb-ra)*t,u=(x-ax-dx*t)/q,v=(y-ay-dy*t)/q,e=u*u+v*v;if(e<=1&&e<d){d=e;mejor=[u,v*.7]}}return mejor},rampa,o)}
 /* polígono suavizado: normal según qué tan cerca del borde lateral está */
 poli(pts,rampa,o={}){const ys=pts.map(p=>p[1]),xs=pts.map(p=>p[0]);const y0=Math.min(...ys),y1=Math.max(...ys);
  const corte=y=>{const c=[];for(let i=0;i<pts.length;i++){const[a,b]=pts[i],[d,e]=pts[(i+1)%pts.length];if((b<=y&&e>y)||(e<=y&&b>y))c.push(a+(y-b)/(e-b)*(d-a))}return c.sort((a,b)=>a-b)};
  this.pieza(Math.min(...xs),y0,Math.max(...xs),y1,(x,y)=>{const c=corte(y);for(let i=0;i+1<c.length;i+=2)if(x>=c[i]&&x<=c[i+1]){const u=(x-c[i])/(c[i+1]-c[i]||1)*2-1;return[u*(o.vol??1),((y-y0)/(y1-y0)*2-1)*(o.volY??.35)]}return null},rampa,o)}
 elipse(x,y,a,b,rampa,o){this.pieza(x-a-1,y-b-1,x+a+1,y+b+1,(i,j)=>{const u=(i-x)/a,v=(j-y)/b;return u*u+v*v<=1?[u,v]:null},rampa,o)}
 pix(x,y,filas,pal){filas.forEach((f,j)=>[...f].forEach((c,i)=>{if(pal[c])this.set(x+i,y+j,pal[c])}))}
 contorno(){const q=[];for(let y=0;y<this.h;y++)for(let x=0;x<this.w;x++)if(!this.get(x,y)&&(this.get(x-1,y)||this.get(x+1,y)||this.get(x,y-1)||this.get(x,y+1)))q.push([x,y]);for(const[x,y]of q)this.set(x,y,CONTORNO)}
 volcar(g,ox=0,oy=0,z=1){for(let y=0;y<this.h;y++)for(let x=0;x<this.w;x++){const c=this.get(x,y);if(c){g.fillStyle=`rgb(${c})`;g.fillRect(ox+x*z,oy+y*z,z,z)}}}
}
const grano=(x,y)=>{const s=Math.sin(x*12.9898+y*78.233)*43758.5453;return s-Math.floor(s)};

/* ---- Quién es quién ---- */
const GENTE={
 nora:{nombre:"NORA",pierna:.9,torso:.95,hombro:12.5,cintura:11,cadera:12.5,brazo:.94,gord:1,piel:PIEL.rosada,remera:TELA.petroleo,pant:TELA.negro,zapa:TELA.grisO,suela:TELA.gris},
 gaston:{nombre:"GASTÓN",pierna:1,torso:1,hombro:16.5,cintura:14,cadera:13,brazo:1.03,gord:1.14,piel:PIEL.trigo,remera:TELA.gris,pant:TELA.negro,zapa:TELA.negro,suela:TELA.suela},
 facu:{nombre:"FACU",pierna:1.01,torso:1,hombro:13.5,cintura:10.5,cadera:11,brazo:1.03,gord:.86,piel:PIEL.clara,remera:TELA.grisO,pant:TELA.gris,corto:1,media:TELA.celeste,zapa:TELA.zapa,suela:TELA.gris},
 juampi:{nombre:"JUAMPI",pierna:1,torso:1,hombro:15,cintura:12.5,cadera:12,brazo:1.02,gord:1,piel:PIEL.rosada,remera:TELA.grisC,pant:TELA.jeanC,zapa:TELA.blanco,suela:TELA.suela},
 aldo:{nombre:"ALDO",pierna:.91,torso:.96,hombro:13.5,cintura:11,cadera:11,brazo:.95,gord:.92,piel:PIEL.tostada,remera:TELA.grisO,pant:TELA.jean,zapa:TELA.negro,suela:TELA.grisO},
 tom:{nombre:"TOMÁS",pierna:.9,torso:.97,hombro:16,cintura:16,cadera:14.5,brazo:.95,gord:1.16,piel:PIEL.clara,remera:TELA.azul,pant:TELA.jean,zapa:TELA.negro,suela:TELA.suela},
 hincha0:{nombre:"",pierna:.98,torso:1,hombro:15,cintura:13,cadera:12,brazo:1,gord:1.05,piel:PIEL.trigo,remera:TELA.rojo,pant:TELA.azul,zapa:TELA.blanco,suela:TELA.suela,pelo:PELO.negro},
 hincha1:{nombre:"",pierna:.93,torso:.97,hombro:14,cintura:15,cadera:13,brazo:.97,gord:1.12,piel:PIEL.rosada,remera:TELA.rojo,pant:TELA.negro,zapa:TELA.negro,suela:TELA.suela,pelo:PELO.cast},
 hincha2:{nombre:"",pierna:.96,torso:1,hombro:13,cintura:11,cadera:11,brazo:1,gord:.92,piel:PIEL.tostada,remera:TELA.rojo,pant:TELA.jean,zapa:TELA.rojo,suela:TELA.suela,pelo:PELO.castO}
};
/* Pose: h=[corre, baja] cadera; l=inclinación; ft/fd=[x, altura, ángulo] pie de atrás / de adelante; mt/md=mano de atrás / de adelante desde el hombro; c=cabeza */
const GUARDIA={h:[0,0],l:3,ft:[-18,0,0],fd:[18,0,0],mt:[-3,28],md:[22,7],c:[0,0]};
function ik(a,b,l1,l2,s){let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.01;const m=(l1+l2)*.995;if(d>m){dx*=m/d;dy*=m/d;d=m}const q=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-q*q));return[[a[0]+dx*q/d-dy/d*h*s,a[1]+dy*q/d+dx/d*h*s],[a[0]+dx,a[1]+dy]]}

function dibujar(id,pose=GUARDIA,alt){
 const p=alt?{...GENTE[id],remera:GENTE[id].remera===TELA.petroleo?TELA.rojo:TELA.petroleo}:GENTE[id],c=new Lienzo(),P=p.pierna,T=p.torso,B=p.brazo,G=p.gord,h=[CX+pose.h[0],PISO-7-46*P+pose.h[1]*P];
 const pie=(x,y,g=0)=>{const co=Math.cos(g),se=Math.sin(g),z=(a,b)=>[x+a*co-b*se,y+a*se+b*co];
  c.poli([[-5,-3],[4,-4],[8,0],[14,2],[16,5],[16,6],[-6,6],[-6,1]].map(q=>z(...q)),p.zapa,{vol:.7,volY:.8});
  for(let i=-6;i<=15;i+=.5){c.set(...z(i,5),p.suela[2]);c.set(...z(i,6),p.suela[1])}
  if(id==="facu"||id==="juampi"||id==="gaston")for(let i=0;i<3;i++)c.set(...z(4+i*2,-1+i*.7),p.suela[2]);
  if(id==="juampi"){c.set(...z(2,3),TELA.rojo[2]);c.set(...z(4,3),TELA.rojo[2]);c.set(...z(3,2),TELA.rojo[2])}};
 const pierna=(ox,f)=>{const a=[h[0]+ox,h[1]],[r,t]=ik(a,[CX+f[0]*P,PISO-7-f[1]*P],24.6*P,24.6*P,-1);
  if(p.corto){c.capsula(...r,4.6*G,...t,3.4,p.piel);const l=Math.hypot(r[0]-t[0],r[1]-t[1]);c.capsula(t[0]+(r[0]-t[0])*8/l,t[1]+(r[1]-t[1])*8/l,3.9,...t,3.7,p.media);pie(Math.round(t[0]),Math.round(t[1]),f[2]);
   const m=[a[0]+(r[0]-a[0])*.95,a[1]+(r[1]-a[1])*.95],q=[-(r[1]-a[1]),r[0]-a[0]],L=Math.hypot(...q),n=[q[0]/L,q[1]/L],u=[-n[1]*-1,n[0]*-1];
   c.poli([[a[0]+n[0]*8+u[0]*-3,a[1]+n[1]*8-u[1]*3],[a[0]-n[0]*8-u[0]*3,a[1]-n[1]*8-u[1]*3],[m[0]-n[0]*8,m[1]-n[1]*8],[m[0]+n[0]*8,m[1]+n[1]*8]],p.pant,{vol:.9,volY:.2});c.elipse(a[0],a[1],8,7,p.pant,{borde:false});
   const k=[a[0]+(m[0]-a[0])*.55,a[1]+(m[1]-a[1])*.55];c.pix(Math.round(k[0]-3),Math.round(k[1]-2),["aaaaaaa","abbbbba","aaaaaaa","abbbbba","abbbbba","aaaaaaa"],{a:p.pant[0],b:p.pant[1]});return}
  pie(Math.round(t[0]),Math.round(t[1]),f[2]);
  const an=id==="gaston"?4.2:4.9;c.cadena([[...a,8*G],[...r,6.2*G],[...t,an]],p.pant);
  if(id!=="nora"&&id!=="gaston"){c.set(r[0]-2,r[1]-1,p.pant[3]);c.set(r[0]-1,r[1],p.pant[3]);c.set(r[0]+1,r[1]+1,p.pant[0]);c.set(r[0]+2,r[1]+1,p.pant[0])}
  if(id==="gaston"&&!f[2])for(let i=-4;i<=4;i++)c.set(t[0]+i,t[1]-3,p.pant[0])};
 pierna(5,pose.fd);pierna(-5,pose.ft);

 const s=[h[0]+pose.l*T,h[1]-(35-Math.abs(pose.l)*.18)*T],hx=p.hombro,ct=[(s[0]+h[0])/2,(s[1]+h[1])/2];
 const ho=[s[0]-hx+2,s[1]+3],hd=[s[0]+hx-3,s[1]+3];
 const puño=(x,y)=>{c.elipse(x,y,4.6,4.4,p.piel);for(let i=0;i<3;i++)c.set(x+2,y-2+i*2,p.piel[0]);c.set(x+3,y-2,p.piel[3])};
 const brazo=(o,k,lado)=>{const[e,m]=ik(o,[o[0]+k[0]*B,o[1]+k[1]*B],19.5*B,16.5*B,1);
  const tinta=id==="juampi"&&lado==="t"?(x,y,t)=>{const f=grano(x>>1,y>>1);return f<.66?R("#2b2f3a","#454b57","#6d6f76","#8d8880"):null}:null;
  c.capsula(...e,4.1*G,...m,3.2,p.piel,{textura:tinta});puño(...m.map(Math.round));
  if(id==="tom"&&lado==="t"){const x=Math.round((e[0]+m[0])/2),y=Math.round((e[1]+m[1])/2);c.pix(x-3,y-2,[".rr..","rRrr.",".rrg.","..gg."],{r:hex("#c23a3f"),R:hex("#ef6a62"),g:hex("#4c7f4b")})}
  const reloj=(f,col)=>{const x=e[0]+(m[0]-e[0])*f,y=e[1]+(m[1]-e[1])*f,dx=m[0]-e[0],dy=m[1]-e[1],l=Math.hypot(dx,dy);for(let i=-3;i<=3;i++)for(let j=0;j<2;j++)c.set(x-dy/l*i+dx/l*j,y+dx/l*i+dy/l*j,col[Math.abs(i)>2?0:j])};
  if(id==="nora")reloj(.68,lado==="t"?[hex("#8d97a5"),hex("#e8edf2")]:[hex("#2f7d62"),hex("#69c7a0")]);if(id==="aldo"&&lado==="d")reloj(.66,[hex("#0f1118"),hex("#3a4152")]);if(id==="juampi"&&lado==="d")reloj(.74,[hex("#3a1c18"),hex("#7a3f33")]);
  if(id==="nora"){c.capsula(...o,6.4,...e,6.8,TELA.blanco);return}
  c.capsula(...o,5.2*G,...e,4.4*G,p.piel);
  const q=[o[0]+(e[0]-o[0])*.72,o[1]+(e[1]-o[1])*.72];c.capsula(...o,5.7*G,...q,5.8*G,p.remera,{textura:id==="gaston"?rayas:null});
  if(id==="gaston"){const dx=q[0]-o[0],dy=q[1]-o[1],l=Math.hypot(dx,dy);for(let i=-6;i<=6;i++){const x=q[0]+dx/l*4.5-dy/l*i,y=q[1]+dy/l*4.5+dx/l*i;if(c.get(x,y))c.set(x,y,p.remera[1])}}};
 const rayas=(x,y)=>{const f=((y+Math.round((x-s[0])*(x-s[0])*.004))%7+7)%7;return f===0?TELA.blanco:f===3||f===4?TELA.grisO:null};

 /* pelo largo que cae por detrás */
 const cb=[s[0]+3+pose.c[0],s[1]-4+pose.c[1]]; // base del cuello
 if(id==="facu")c.poli([[cb[0]-13,cb[1]-20],[cb[0]+4,cb[1]-20],[cb[0]+6,cb[1]+16],[cb[0]-5,cb[1]+20],[cb[0]-14,cb[1]+17]],PELO.castO,{textura:(x)=>x%3?null:R("#120a0a","#241312","#3c211d","#5a352d")});
 brazo(hd,pose.md,"d");
 /* torso */
 const cz=p.cintura,cd=p.cadera,panza=id==="tom"?3.2:id==="gaston"?1.2:0;
 const tor=[[s[0]-5,s[1]-3],[s[0]+5,s[1]-3],[s[0]+hx-3,s[1]],[s[0]+hx-1,s[1]+7],[ct[0]+cz+panza,ct[1]+4],[h[0]+cd+panza*.6,h[1]+3],[h[0]+cd-1,h[1]+6],[h[0]-cd+1,h[1]+6],[h[0]-cd,h[1]+3],[ct[0]-cz,ct[1]+3],[s[0]-hx+1,s[1]+7],[s[0]-hx+3,s[1]]];
 c.poli(tor,p.remera,{textura:id==="gaston"?rayas:id==="facu"?(x,y,t)=>grano(x,y*1.7)>.955?p.remera[3]:null:null});
 /* pliegues */
 for(let i=0;i<6;i++){c.set(h[0]-cd+4+i,h[1]-1-i*.5,p.remera[1]);c.set(h[0]+cd-4-i,h[1]-4+i*.4,p.remera[0])}
 const px=Math.round(ct[0]+3),py=Math.round(ct[1]-3);
 if(id==="facu"){const b=p.remera[3],q=TELA.grisC[3];for(let a=0;a<40;a++){const t=a/40*6.283;c.set(px+Math.cos(t)*7.5,py+Math.sin(t)*7.5,b)}c.pix(px-9,py-2,["wwwwwwwwwwwwwwwwwww","w..w.w.w...w.w.w..w","w..www.w...www.w..w","wwwwwwwwwwwwwwwwwww"],{w:q,".":p.remera[0]})}
 if(id==="tom"){const q=hex("#cfe3dc");for(let a=0;a<44;a++){if(a%5===4)continue;const t=a/44*6.283;c.set(px+Math.cos(t)*9,py+Math.sin(t)*9,q)}c.pix(px-5,py-4,["bbbbbbbbbb","bwbwbwbwwb","bwbwbwbwbb","bbbbbbbbbb","rrrrrrrrrr","rwwrwrwrwr","rwrwrwrwwr","rrrrrrrrrr"],{b:hex("#3f73bd"),w:q,r:hex("#cf3a4e")})}
 if(id==="nora")c.pix(px-3,py-1,["aaaaaa","ababaa","aabaab","abaaba","aababa",".abaa."],{a:hex("#3fb9b7"),b:hex("#1f8aa0")});
 if(id==="juampi")for(let i=0;i<9;i++)c.set(s[0]-2+i,s[1]+[0,1,2,3,3,3,2,1,0][i],hex("#e5b93f"));
 /* cuello y escote */
 const cu=[cb[0],cb[1]+2];c.capsula(cu[0],cu[1]-7,5*Math.min(G,1.05),cu[0]-1,cu[1]+1,5.2*Math.min(G,1.05),p.piel,{borde:false});
 for(let i=-4;i<=5;i++)c.set(cu[0]+i,cu[1]-4,p.piel[1]),c.set(cu[0]+i,cu[1]-5,p.piel[1]);
 if(id==="aldo"){c.pix(Math.round(cu[0]-4),Math.round(cu[1]+1),["ssssssss",".ssssss.","..ssss..","...ss..."],{s:p.piel[2]});}
 else if(id==="nora")c.pix(Math.round(cu[0]-5),Math.round(cu[1]+1),["ssssssssss",".ssssssss.","..ssssss..","...ssss..."],{s:p.piel[2]});
 else if(id==="gaston"){c.pix(Math.round(cu[0]-7),Math.round(cu[1]-2),["cc.........cc","ccc.......ccc",".cccs...sccc.","..ccccsccccc.","....ccdcc....",".....cdc.....","......d......"],{c:p.remera[1],s:p.piel[1],d:p.remera[0]})}
 else for(let i=-6;i<=6;i++)c.set(cu[0]+i,cu[1]+3-Math.abs(i)*.45,p.remera[0]);
 if(id==="juampi")for(let i=-4;i<=5;i++)c.set(cu[0]+i,cu[1]+1-Math.abs(i)*.4,hex("#e8c25a"));
 if(id==="nora"){ // chal abierto con flecos
  const bl=TELA.blanco,yb=h[1]+9;const f=(x,y)=>x%5===0?R("#6a6975","#9b99a3","#c4c2c6","#e6e4e0"):null;
  c.poli([[s[0]-4,s[1]-5],[s[0]-hx,s[1]-1],[s[0]-hx-3,s[1]+14],[h[0]-cd-4,yb],[h[0]-cd+7,yb],[s[0]-4,s[1]+15]],bl,{textura:f});
  c.poli([[s[0]+6,s[1]-5],[s[0]+hx,s[1]-1],[s[0]+hx+1,s[1]+14],[h[0]+cd+3,yb],[h[0]+cd-4,yb],[s[0]+9,s[1]+15]],bl,{textura:f});
  for(let i=0;i<4;i++){for(const x of[h[0]-cd-3+i*3,h[0]+cd-3+i*2])for(let j=0;j<5+i%2;j++)c.set(x,yb+j,bl[j%2?2:1])}}

 cabeza(c,id,p,Math.round(cb[0]+2),Math.round(cb[1]-3));
 brazo(ho,pose.mt,"t");
 c.contorno();return c}

/* Cabeza en 3/4 mirando a la derecha. x,y = mentón */
function cabeza(c,id,p,x,y){
 const s=p.piel,an=id==="tom"?1.5:id==="gaston"?.5:id==="aldo"||id==="facu"?-.7:0;
 const pelo={nora:PELO.rojizo,gaston:PELO.negro,facu:PELO.castO,juampi:PELO.cast,aldo:PELO.cana,tom:PELO.negro}[id]||p.pelo;
 const barba={gaston:PELO.negro,tom:PELO.negro,juampi:PELO.cast}[id];
 if(id==="nora")for(const[a,b,r]of[[-10,-18,7],[-12,-10,6.5],[-11,-3,6],[-6,1,5],[10,-4,4.5],[11,-10,4.5]])c.elipse(x+a,y+b,r,r,pelo,{textura:rulo(pelo)});
 if(id==="tom")c.elipse(x-4,y-21,9.5,9.5,pelo,{textura:rulo(pelo)});
 // cráneo y cara
 c.poli([[x-9-an,y-23],[x-5,y-27],[x+4,y-27],[x+9+an*.6,y-23],[x+9.5+an*.6,y-14],[x+9+an,y-7],[x+7,y-2],[x+3,y+1],[x-2,y+1],[x-6-an,y-3],[x-9-an,y-10]],s,{vol:.85,volY:.5});
 // oreja
 if(id!=="facu"&&id!=="nora"){c.elipse(x-8-an,y-12,2.4,3.4,s);c.set(x-8-an,y-12,s[0])}
 const ojo=hex("#2a1a18"),bl=hex("#fdf6ee"),ce=barba?barba[1]:pelo[0];
 // barba antes que las facciones
 if(id==="gaston")c.poli([[x-8.5,y-13],[x-6,y-12],[x-4,y-8],[x+1,y-9],[x+7,y-9],[x+9,y-10],[x+9.5,y-5],[x+7,y+2],[x+2,y+4],[x-4,y+2],[x-8,y-4]],barba,{vol:.8,volY:.4,textura:(i,j)=>grano(i,j)>.8?R("#1d1820","#332a35","#54465a","#6b5a70"):null});
 if(id==="tom"){const m=(a,b,f)=>a.map((v,q)=>Math.round(v*(1-f)+b[q]*f));
  for(let b=-13;b<=2;b++)for(let a=-11;a<=11;a++){const q=c.get(x+a,y+b),k=s.indexOf(q);if(k<0||b>1)continue;const lado=a<-5-(b>-7?(-7-b)*.75:0)||a>9,abajo=b>-2+Math.abs(a-3)*-.12;if(lado||abajo)c.set(x+a,y+b,m(q,barba[1],(a+b)%2?.62:.42))}
  for(let a=1;a<=5;a++)c.set(x+a,y-1,m(s[1],barba[1],a%2?.5:.3))}
 if(id==="juampi")for(let j=-10;j<=1;j++)for(let i=-9;i<=9;i++){const d=j>-3?1:i<-4||i>7;if(d&&c.get(x+i,y+j)&&s.includes(c.get(x+i,y+j))&&(i+j)%2===0||(d&&grano(x+i,j)>.6&&s.includes(c.get(x+i,y+j))))c.set(x+i,y+j,barba[2])}
 // ojos
 const oy=y-14;
 const O=(a,w,pu)=>{for(let i=0;i<w;i++){c.set(x+a+i,oy-2,ojo);c.set(x+a+i,oy-1,bl);c.set(x+a+i,oy,bl);c.set(x+a+i,oy+1,s[1])}
  for(let j=-1;j<=0;j++)for(let i=0;i<2;i++)c.set(x+a+pu+i,oy+j,IRIS);if(id==="aldo"||id==="nora")for(let i=0;i<w-1;i++)c.set(x+a+i,oy+3,s[1])};
 const IRIS=hex({nora:"#4a2f1c",juampi:"#4f6b5a",aldo:"#3f4d55"}[id]||"#2a1712");
 O(-2,4,2);O(6,3,1);
 const cej=id==="nora"?pelo[1]:id==="aldo"?hex("#7d6f68"):ce;for(let i=-3;i<=1;i++)c.set(x+i,oy-4+(i>0?1:0),cej);for(let i=6;i<=8;i++)c.set(x+i,oy-4+(i<7?1:0),cej);
 if(id==="gaston"||id==="tom"){for(let i=-4;i<=0;i++)c.set(x+i,oy-5+(i>-1?1:0),cej);for(let i=7;i<=9;i++)c.set(x+i,oy-5,cej)}
 // nariz y boca
 c.pix(x+3,oy-1,[".l","ml","ml","mhl","mhl","dddm"].map(f=>f),{m:s[1],l:s[3],h:s[3],d:s[0]});if(id==="aldo"||id==="facu"){c.set(x+6,oy+3,s[3]);c.set(x+6,oy+4,s[1])}
 const by=y-4;
 if(id==="tom"){const o=s[1].map((v,q)=>Math.round(v*.45+barba[1][q]*.55)),o2=s[1].map((v,q)=>Math.round(v*.65+barba[1][q]*.35));for(let i=0;i<=7;i++)c.set(x+i,by-2,i%2?o:o2);for(let i=1;i<=6;i++)c.set(x+i,by-1,i%2?o2:o);c.set(x,by-1,o);c.set(x+7,by-1,o);for(let i=1;i<=6;i++)c.set(x+i,by,hex("#b0605a"));for(let i=2;i<=5;i++)c.set(x+i,by+1,hex("#d58a7a"))}
 else if(id==="gaston"){for(let i=0;i<=7;i++){c.set(x+i,by-2,barba[1]);c.set(x+i,by-1+(i===0||i===7?0:0),barba[i%3?1:2])}c.set(x-1,by-1,barba[1]);c.set(x-1,by,barba[1]);c.set(x+8,by-1,barba[1]);for(let i=1;i<=6;i++)c.set(x+i,by,hex("#c56b62"))}
 else{for(let i=1;i<=6;i++)c.set(x+i,by,hex(id==="nora"?"#a8444a":"#8e4a40"));for(let i=2;i<=5;i++)c.set(x+i,by+1,hex(id==="nora"?"#d8716e":"#d38f7c"));if(id==="nora"){c.set(x,by-1,s[0]);c.set(x+7,by-1,s[0])}}
 if(id==="facu"||id==="juampi")for(let i=1;i<=6;i++)if((i+(id==="juampi"))%2===0||id==="juampi")c.set(x+i,by-2,id==="facu"?s[0]:barba[2]);
 if(id==="facu"){c.set(x+3,by+3,s[0]);c.set(x+4,by+3,s[0])}
 if(id==="aldo"){c.set(x-1,by-3,s[1]);c.set(x-1,by-2,s[1]);c.set(x-2,by-1,s[1]);c.set(x-2,by,s[1]);for(let i=-4;i<=6;i++){c.set(x+i,y-20,s[i%2?1:2])}c.set(x-4,by-4,s[1]);c.set(x-5,by-3,s[1])}
 // lentes de Nora
 if(id==="nora"){const m=hex("#d9e6ee"),v=hex("#8fa3b3");for(let i=-4;i<=3;i++){c.set(x+i,oy-3,v);c.set(x+i,oy+3,m)}for(let j=-2;j<=2;j++){c.set(x-4,oy+j,v);c.set(x+3,oy+j,v)}for(let i=5;i<=9;i++){c.set(x+i,oy-3,v);c.set(x+i,oy+3,m)}for(let j=-2;j<=2;j++)c.set(x+9,oy+j,v);c.set(x+4,oy-1,v);c.set(x-3,oy-1,hex("#ffffff"));for(let i=-8;i<-4;i++)c.set(x+i,oy-2,v);c.set(x+8,oy-2,hex("#ffffff"))}
 // pelo de adelante
 if(id==="nora"){for(const[a,b,r]of[[-7,-27,6],[-1,-29,6],[5,-28,5],[9,-24,4.5],[-11,-22,5.5],[11,-18,4],[-9,-15,4.5],[2,-26,4],[-10,-7,4.5],[11.5,-13,3]])c.elipse(x+a,y+b,r,r*.92,pelo,{textura:rulo(pelo)})}
 if(id==="tom"){for(const[a,b,r]of[[-8,-24,4.8],[-4,-28,4.8],[3,-28.5,4.8],[8,-26,4],[-9.5,-19,3.6],[1,-26,3.6],[6.5,-24,2.8],[-4,-24.5,3.4],[10,-22.5,2.4]])c.elipse(x+a,y+b,r,r*.92,pelo,{textura:rulo(pelo)});c.capsula(x-9.5,y-17,1.6,x-9.3,y-13,1.2,pelo)}
 if(id==="gaston"){c.poli([[x-10,y-13],[x-11,y-22],[x-7,y-29],[x+1,y-31],[x+8,y-29],[x+10,y-25],[x+9.5,y-23.5],[x+6,y-26],[x+3,y-24.5],[x-1,y-26],[x-5,y-24],[x-6,y-17],[x-7,y-12]],pelo,{vol:.9,volY:.9,textura:(i,j)=>i<x-6&&j>y-19&&grano(i,j)>.55?R("#3a3138","#54465a","#776a78","#8d8090"):null})}
 if(id==="gaston"){const f=s[2].map((v,q)=>Math.round(v*.5+pelo[2][q]*.5));for(let b=-26;b<=-22;b++)for(let a=-5;a<=9;a++)if(s.includes(c.get(x+a,y+b))&&(a+b*2)%3===0&&(b<-23||a<-2||a>6))c.set(x+a,y+b,f)}
 if(p.pelo)c.poli([[x-10,y-12],[x-11,y-22],[x-7,y-29],[x+1,y-31],[x+8,y-29],[x+10,y-24],[x+6,y-23],[x-1,y-24],[x-5,y-21],[x-7,y-12]],pelo,{vol:.9,volY:.9});
 if(id==="juampi"){c.poli([[x-10,y-11],[x-11,y-20],[x-6,y-22],[x-6,y-16],[x-7,y-11]],pelo);
  c.poli([[x-12,y-18],[x-12,y-25],[x-7,y-31],[x+1,y-32],[x+8,y-29],[x+10.5,y-23],[x+10,y-20],[x+3,y-21],[x-5,y-20]],TELA.rojo,{vol:.9,volY:.9,textura:(i,j)=>i<x-3&&(i+j)%3===0?R("#4a0a10","#7d121b","#b01f2d","#d8424e"):null});
  for(let i=-10;i<=10;i++)c.set(x+i,y-20-Math.round((1-(i*i)/110)*1.6),TELA.rojo[0]);
  c.poli([[x-11,y-20],[x-22,y-15],[x-23,y-13],[x-19,y-12],[x-10,y-16]],TELA.rojo,{volY:1});c.set(x-2,y-32,TELA.rojo[3]);
  c.pix(x-10,y-27,["wwwwww","wrrrrw","wwwwww","wrrrrw",".wrrw.","..ww.."],{w:hex("#fbfaf5"),r:TELA.rojo[1]});c.pix(x-9,y-11,["kk","kk",".k"],{k:hex("#16161d")})}
 if(id==="facu"){const t=(i)=>i%3?null:R("#120a0a","#241312","#3c211d","#5a352d");
  c.poli([[x-2,y-30],[x+5,y-29],[x+10,y-24],[x+12,y-14],[x+13,y+3],[x+10.5,y+16],[x+7.5,y+8],[x+8,y-4],[x+8.5,y-15],[x+6,y-22],[x+1,y-25]],pelo,{textura:t});
  c.poli([[x+2,y-30],[x-6,y-30],[x-11,y-25],[x-12.5,y-12],[x-13,y+6],[x-9,y+19],[x-3,y+15],[x-4,y+2],[x-6,y-9],[x-5,y-18],[x-1,y-25]],pelo,{textura:t})}
 if(id==="aldo"){c.poli([[x-8,y-11],[x-10,y-14],[x-10.5,y-22],[x-8,y-24],[x-6.5,y-20],[x-6,y-15]],pelo,{textura:(i,j)=>(i+j)%2?PELO.cana:R("#77777f","#a5a5ac","#cfcfd4","#ececef")});c.set(x-2,y-26,s[3]);c.set(x-1,y-26,s[3]);c.set(x-3,y-25,s[3]);c.set(x,y-25,s[3]);}
}
const rulo=r=>(x,y,t)=>{const f=Math.sin(x*1.15+Math.sin(y*.9)*1.6)+Math.cos(y*1.05+x*.35);return f>1.05?r[Math.min(3,t+1)]:f<-1.15?r[Math.max(0,t-1)]:null};
const PI=Math.PI,POSES=(()=>{const g=GUARDIA,v=(o,b=g)=>({...b,...o}),ag=v({h:[-2,21],l:7,ft:[-20,0,0],fd:[19,0,0],mt:[2,24],md:[20,6]}),sa=v({h:[0,-3],l:4,ft:[-14,17,.35],fd:[13,23,.1],mt:[-6,22],md:[18,2]});return{
 q0:g,q1:v({h:[0,1.6],mt:[-2,27],md:[22,8]}),
 c0:v({ft:[-17,0,0],fd:[17,0,0]}),c1:v({h:[0,-1],ft:[-6,5,.25],fd:[10,0,0]}),c2:v({h:[0,-1],ft:[8,2,0],fd:[-4,0,0]}),c3:v({ft:[15,0,0],fd:[-15,1,.2]}),
 ag,sa,
 p0:v({l:-1,md:[8,12]}),p1:v({h:[4,1],l:10,ft:[-19,0,0],md:[37,-1],mt:[-8,22]}),
 k0:v({h:[2,-1],l:-3,fd:[22,24,.2],ft:[-6,0,0],md:[16,12]}),k1:v({h:[4,-2],l:-12,ft:[-4,0,0],fd:[50,58,-.35],md:[14,14],mt:[-12,22]}),
 ap0:v({md:[8,10]},ag),ap1:v({l:11,md:[37,2]},ag),
 ak0:v({fd:[24,5,0],l:2},ag),ak1:v({h:[-6,23],l:-6,fd:[50,1,-.1],ft:[-16,0,0],md:[12,16],mt:[-16,20]},ag),
 sp0:v({md:[8,6]},sa),sp1:v({l:9,md:[28,24]},sa),
 sk0:v({fd:[18,24,0]},sa),sk1:v({l:-6,h:[0,-4],ft:[-10,26,.4],fd:[40,20,.45],mt:[-12,16]},sa),
 b0:v({l:-4,md:[7,-9],mt:[24,-6],c:[-1,2]}),b1:v({l:-1,md:[7,-9],mt:[24,-4],c:[-1,2]},ag),
 g0:v({h:[-3,1],l:-12,md:[14,20],mt:[-14,17],c:[-4,2]}),g1:v({l:-6,md:[12,18],mt:[-12,17],c:[-3,2]},ag),
 m0:v({l:-5,md:[6,33],mt:[-5,33],c:[-3,3]}),m1:v({l:9,h:[0,2],md:[9,33],mt:[1,33],c:[3,3]}),
 e0:v({h:[-2,3],l:-4,md:[10,-28],mt:[-9,-29]}),e1:v({h:[4,2],l:9,ft:[-20,0,0],md:[36,-4],mt:[27,3]}),e2:v({l:0,md:[16,-31]}),
 v0:v({l:0,ft:[-13,0,0],fd:[13,0,0],md:[13,-33],mt:[-13,-33]}),v1:v({l:0,ft:[-13,0,0],fd:[13,0,0],md:[16,-30],mt:[-16,-30],h:[0,1]})}})();
if(typeof module!=="undefined")module.exports={dibujar,GENTE,W,H,PISO,POSES};
