/* Mapa do GTA 6 · camada sobre a app da checklist.
   Pontos ligados: ~/Dropbox/Bots/Obsidian/Lester/GTA6-mapa.json (via /api/mapa), marcados nas linhas .md pelo /api/toggle.
   Pontos de referência: mapa-referencia.json (Open GTA 6 Map, CC BY 4.0), marcados em /api/mapa/feito. */
(function(){
// Base: mapa do jogo do GTADB (GTA VI Map Tiles, CC BY 4.0, https://map.gtadb.org), guardado na app em tiles-gtadb/ (zoom 0–5).
// Mesmas unidades do Open GTA 6 Map (x,y 0–1024; GTADB = 32·x−16384, 16384−32·y), por isso os pontos não mudam.
const TILE='tiles-gtadb/day/{z}/{z},{y},{x}.jpg';
const SHOT='https://fbritoferreira.github.io/gta6/';
const CATS=[
 {k:'lista',n:'Da tua lista',c:'#ff4fa3'},
 {k:'operacoes',n:'Operações e cofres',c:'#ff5a4f'},
 {k:'cartas',n:'Cartas',c:'#ffd166'},
 {k:'coleccionaveis',n:'Coleccionáveis',c:'#4cc9f0'},
 {k:'actividades',n:'Actividades',c:'#06d6a0'},
 {k:'armas',n:'Armas',c:'#c77dff'},
 {k:'lojas',n:'Lojas e receptadores',c:'#9aa5b1'}];
const CHAPS=[
 {k:'cap1',n:'Cap. 1'},
 {k:'cap2',n:'Cap. 2'},
 {k:'cap3',n:'Cap. 3'},
 {k:'cap4',n:'Cap. 4'},
 {k:'cap5',n:'Cap. 5'},
 {k:'depois',n:'Depois do fim'},
 {k:'porconfirmar',n:'Por confirmar'}];
const CN=Object.fromEntries(CATS.map(c=>[c.k,c]));
const CATPT={operacoes:'Operação ilegal',lojas:'Loja',missoes:'Missão secundária',coleccionaveis:'Coleccionável'};
let map=null,leafletP=null,mapa=null,feitos={},ref=null,refP=null,layers={},markers=[],sel=null,opened=false;
let show=LS.get('mapaCamadas',{lista:true,operacoes:true,cartas:false,coleccionaveis:false,actividades:false,armas:false,lojas:false});
let showCh=Object.assign(Object.fromEntries(CHAPS.map(c=>[c.k,true])),LS.get('mapaCapitulos',{}));
let hideDone=LS.get('mapaEsconderFeitos',false);
const ZONAS=[
 {k:'todas',n:'Todas as zonas'},
 {k:'keylento',n:'Key Lento e as Keys',x:420,y:720,r:55},
 {k:'pelican',n:'Pelican Valley / Grassrivers',x:380,y:640,r:55},
 {k:'bobcat',n:'Bobcat Key e o oeste',x:300,y:590,r:45},
 {k:'gellhorn',n:'Port Gellhorn',x:310,y:400,r:55},
 {k:'vice',n:'Vice City e o porto',x:520,y:520,r:80}
];
let zona=LS.get('mapaZona','todas');
let soAgora=LS.get('mapaAgora',false);
function inZona(x,y){
 if(zona==='todas'||x==null||y==null)return zona==='todas';
 const z=ZONAS.find(a=>a.k===zona); if(!z||z.x==null)return true;
 const dx=x-z.x,dy=y-z.y; return (dx*dx+dy*dy)<=(z.r*z.r);
}
function capAgora(){
 if(typeof data==='undefined'||!data||!data.catalog)return null;
 const mains=Object.values(data.catalog.items).filter(it=>it.is_main||it.kind==='main');
 const first=mains.find(it=>!it.done);
 return first&&first.chap_n?('cap'+first.chap_n):null;
}

const $m=s=>document.querySelector(s);
const view=document.createElement('div');view.id='mapa';
view.innerHTML=`<div id="lmap"></div><button class="mtoggle" id="mtoggle" aria-controls="mpanel" aria-expanded="false">☰ Filtros</button><aside class="mpanel" id="mpanel" aria-label="Filtros do mapa"><div class="mph"><b>Filtros</b><span class="mcount" id="mcount"></span><button class="mx" id="mclose" aria-label="Recolher filtros">×</button></div><input class="search" id="mq" type="search" placeholder="Procurar no mapa…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Procurar no mapa"><div class="msec"><h4>Mostrar</h4><div class="mstate"><button class="chip" id="magora" aria-pressed="false">O que posso fazer agora</button><button class="chip" id="mhide" aria-pressed="false">Só por fazer</button><button class="chip" id="msem">Sem posição no mapa</button></div></div><div class="msec"><h4>Zona</h4><div class="mchips mzonas" id="mzonas" role="group" aria-label="Zona"></div></div><div class="msec"><h4>Categorias</h4><div class="mchips" id="mchips"></div></div><div class="msec"><h4>Missões por capítulo</h4><div class="mchips mchaps" id="mchaps" role="group" aria-label="Missões por capítulo"></div></div></aside><div id="msheet" role="dialog" aria-label="Detalhes"></div>`;
document.querySelector('main').appendChild(view);
function loadLeaflet(){
 if(leafletP)return leafletP;
 leafletP=new Promise((ok,ko)=>{const l=document.createElement('link');l.rel='stylesheet';l.href='vendor/leaflet.css';document.head.appendChild(l);
  const s=document.createElement('script');s.src='vendor/leaflet.js';s.onload=ok;s.onerror=()=>{leafletP=null;ko(new Error('leaflet'))};document.head.appendChild(s)});
 return leafletP;
}
async function loadRef(){if(!refP)refP=fetch('mapa-referencia.json').then(r=>r.json()).then(j=>ref=j.pontos).catch(e=>{refP=null;ref=[]});return refP}
async function loadMapa(){
 try{const r=await fetch('api/mapa',{cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);mapa=j.mapa;feitos=j.feitos||{}}
 catch(e){toast('Mapa: não consegui ler os pontos ('+e.message+')')}
}
// Mesma divisão do Roteiro (chName em index.html): Cap. 1–5, Depois do fim, Por confirmar.
function chapOf(srcKey,title){
 const t=title||'';
 if(/^capítulo por confirmar$/i.test(t))return 'porconfirmar';
 if(/^depois do fim$/i.test(t))return 'depois';
 const m=t.match(/^capítulo\s+(\d)/i);
 if(m&&+m[1]>=1&&+m[1]<=5)return 'cap'+m[1];
 if(/^armas secretas/i.test(t))return 'porconfirmar';
 if(srcKey==='checklist'&&t&&t!=='General')return 'cap1';
 return 'porconfirmar';
}
// liga cada linha do GTA6-mapa.json a um item da app (texto exacto, ou 'procura' se a linha mudou)
function resolve(){
 const out={};if(!data)return out;
 for(const s of data.sources){
  const items=[],ch=new Map();
  for(const sec of s.sections){
   const c=chapOf(s.key,sec.title);
   for(const i of sec.items){items.push(i);ch.set(i,c)}
  }
  out[s.key]={items,byText:new Map(items.map(i=>[i.text,i])),ch};
 }
 return out;
}
function itemsFor(p,R){
 return (p.linhas||[]).map(l=>{const S=R[l.fonte];if(!S)return {l,it:null};let it=S.byText.get(l.linha);
  if(!it&&l.procura){const h=S.items.filter(i=>i.text.includes(l.procura));if(h.length===1)it=h[0]}
  return {l,it}});
}
function chaptersFor(p,R){
 const set=new Set();
 for(const x of itemsFor(p,R)){
  if(!x.it)continue;
  const S=R[x.l.fonte];
  const c=S&&S.ch?S.ch.get(x.it):null;
  if(c)set.add(c);
 }
 if(!set.size)set.add('porconfirmar');
 return set;
}
function inChap(p,R){const set=chaptersFor(p,R);return CHAPS.some(c=>showCh[c.k]&&set.has(c.k))}
const doneP=(p,R)=>{const xs=itemsFor(p,R).filter(x=>x.it);return xs.length>0&&xs.every(x=>x.it.done)};
const pinIndex=()=>{const R=resolve(),m={};if(mapa)for(const p of mapa.pontos)for(const x of itemsFor(p,R))if(x.it)m[x.it.id]=p.id;return m};
function catStats(){
 const R=resolve(),st={};
 for(const c of CATS)st[c.k]={t:0,d:0};
 if(ref)for(const r of ref){if(!st[r.c])continue;st[r.c].t++;if(feitos[r.i])st[r.c].d++}
 if(mapa){st.lista.t=mapa.pontos.length;st.lista.d=mapa.pontos.filter(p=>doneP(p,R)).length}
 return st;
}
function chapStats(){
 const R=resolve(),st=Object.fromEntries(CHAPS.map(c=>[c.k,{t:0,d:0}]));
 if(!mapa)return st;
 for(const p of mapa.pontos){
  const set=chaptersFor(p,R),d=doneP(p,R);
  for(const c of set){if(st[c]){st[c].t++;if(d)st[c].d++}}
 }
 return st;
}
function chipLabel(n,s){return `${n} <small>${s.d}/${s.t} · faltam ${s.t-s.d}</small>`}
function chips(){
 const st=catStats(),cst=chapStats();
 $m('#mchips').innerHTML=CATS.map(c=>`<button class="mchip" data-k="${c.k}" aria-pressed="${!!show[c.k]}"><i style="background:${c.c}"></i>${chipLabel(c.n,st[c.k])}</button>`).join('');
 $m('#mchaps').innerHTML='<span class="mchlab">Missões</span>'+CHAPS.map(c=>`<button class="mchip" data-ch="${c.k}" aria-pressed="${!!showCh[c.k]}">${chipLabel(c.n,cst[c.k])}</button>`).join('');
 $m('#mhide').setAttribute('aria-pressed',hideDone);
 $m('#magora').setAttribute('aria-pressed',!!soAgora);
 if($m('#mzonas')) $m('#mzonas').innerHTML='<span class="mchlab">Zona</span>'+ZONAS.map(z=>`<button class="mchip" data-z="${z.k}" aria-pressed="${zona===z.k}">${z.n}</button>`).join('');

 let T=0,D=0;
 for(const c of CATS)if(show[c.k]){T+=st[c.k].t;D+=st[c.k].d}
 $m('#mcount').textContent=T?`${D} de ${T} · faltam ${T-D}`:'Nenhuma categoria ligada';
}
function draw(){
 if(!map)return;
 const R=resolve(),q=$m('#mq').value.trim().toLowerCase();
 for(const k in layers)layers[k].clearLayers();
 markers=[];
 const add=(k,pt,ll,o,label)=>{const mk=L.circleMarker(ll,Object.assign({bubblingMouseEvents:false},o)).addTo(layers[k]);mk.bindTooltip(label,{className:'mtip',direction:'top',offset:[0,-6]});mk.on('click',()=>openSheet(pt));markers.push(mk)};
 if(ref)for(const r of ref){
  if(!show[r.c])continue;
  const lp=listaForRef(r),xs=lp?itemsFor(lp,R):[],ok=xs.some(x=>x.it),d=ok?doneP(lp,R):!!feitos[r.i];
  if(d&&hideDone)continue;if(!inZona(r.x,r.y))continue;if(soAgora){const ca=capAgora();const chs=lp?chaptersFor(lp,R):new Set();if(ca&&chs.size&&![...chs].includes(ca))continue;}if(q&&!(r.n+' '+r.t+(lp?(' '+lp.nome):'')).toLowerCase().includes(q))continue;
  add(r.c,{t:'r',r},[-r.y,r.x],{radius:5.5,weight:1.5,color:d?'#555':'#0d0b14',fillColor:d?'#4a4452':CN[r.c].c,fillOpacity:d?.55:.95,opacity:1},(d?'✓ ':'')+esc(ok&&lp?lp.nome:r.n));
 }
 if(show.lista&&mapa)for(const p of mapa.pontos){
  if(!inChap(p,R))continue;
  const d=doneP(p,R);if(d&&hideDone)continue;if(!inZona(p.x,p.y))continue;if(soAgora){const ca=capAgora();const chs=chaptersFor(p,R);if(ca&&chs.size&&!chs.has(ca))continue;}if(q&&!(p.nome+' '+(p.resumo||'')).toLowerCase().includes(q))continue;
  add('lista',{t:'p',p},[-p.y,p.x],{radius:9,weight:3,color:d?'#6f6780':'#fff',fillColor:d?'#3a3345':'#ff4fa3',fillOpacity:d?.7:1,opacity:1},(d?'✓ ':'')+esc(p.nome));
 }
 chips();
 if(sel)openSheet(sel,true);
}
async function ensureMap(){
 await loadLeaflet();
 if(map)return;
 map=L.map('lmap',{crs:L.CRS.Simple,minZoom:0,maxZoom:7,zoomSnap:.25,preferCanvas:true,renderer:L.canvas({tolerance:10}),attributionControl:true,zoomControl:true,maxBounds:[[-1100,-80],[80,1100]]});
 L.tileLayer(TILE,{tileSize:256,minNativeZoom:0,maxNativeZoom:5,maxZoom:7,noWrap:true,bounds:[[-1024,0],[0,1024]],errorTileUrl:'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7',attribution:'Mapa: <a href="https://map.gtadb.org" target="_blank" rel="noopener">GTA VI Map Tiles (GTADB)</a> · Pontos: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noopener">Open GTA 6 Map</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'}).addTo(map);
 map.attributionControl.setPrefix(false);
 for(const c of CATS)layers[c.k]=L.layerGroup().addTo(map);
 const v=LS.get('mapaVista',null);
 if(v)map.setView(v.c,v.z);else map.fitBounds([[-775,215],[-230,610]]);
 map.on('moveend',()=>{if(map.getSize().y>100&&map.getZoom()>=1.5)LS.set('mapaVista',{c:[map.getCenter().lat,map.getCenter().lng],z:map.getZoom()})});
 map.on('click',()=>closeSheet());
}
function lineRow(x){const t=x.it?x.it.text:x.l.linha;const clean=String(t).replace(/\(\[[^\]]*\]\([^)]*\)[^)]*\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\*\*/g,'').split(' — ')[0].trim();
 const tg=x.l.fonte==='checklist'?'Checklist':'Roteiro';
 return `<div class="mline ${x.it&&x.it.done?'ok':''}"><span class="tg">${tg}</span><span>${x.it?(x.it.done?'✓ ':''):'(linha não encontrada) '}<b>${esc(clean.slice(0,160))}</b></span></div>`}
function listaForRef(r){
 if(!mapa||!r)return null;
 return mapa.pontos.find(p=>(p.ref||[]).includes(r.i))||null;
}
function videosFrom(xs){
 const vids=[],seen=new Set();
 if(typeof Missoes==='undefined')return vids;
 for(const x of xs){
  if(!x.it)continue;
  for(const v of (Missoes.parsed(x.it).videos||[])){
   if(!v||!v.id||seen.has(v.id))continue;
   const href=(typeof safeUrl==='function'?safeUrl(v.url):null);
   if(!href)continue;
   seen.add(v.id);vids.push(Object.assign({},v,{href}));
  }
 }
 return vids;
}
function embedSheet(v){
 const meta=(typeof VID==='object'&&VID)||{};
 const m=meta[v.id]||{};
 const kind=v.kind||(v.id&&/^\d{8,}$/.test(v.id)?'tt':(v.id&&v.id.length===11?'yt':'link'));
 const card=`<a class="vid" href="${esc(v.href)}" target="_blank" rel="noopener noreferrer"><span class="play">▶</span><span class="vt"><b>${esc(m.a||(kind==='tt'||kind==='tt-short'?'Vídeo TikTok':'Vídeo no YouTube'))}</b>${m.t?`<small>${esc(m.t)}</small>`:''}</span>${v.sp?'<span class="spoil">⚠ spoilers</span>':''}</a>`;
 if(v.sp)return card;
 const start=(v.t!=null&&Number(v.t)>0)?String(Math.floor(Number(v.t))):((String(v.url||v.href||'').match(/[?&]t=(\d+)/)||[])[1]);
 if(kind==='yt'&&v.id)return `<div class="embed yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(v.id)}${start?'?start='+start:''}" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;fullscreen" allowfullscreen loading="lazy" title="Vídeo"></iframe></div>`+card;
 if((kind==='tt'||kind==='tt-short')&&kind==='tt'&&v.id)return `<div class="embed tt"><iframe src="https://www.tiktok.com/embed/v2/${esc(v.id)}" allow="encrypted-media;fullscreen" allowfullscreen loading="lazy" title="Vídeo TikTok"></iframe></div>`+card;
 return card;
}
function sheetMedia(xs){
 const vids=videosFrom(xs);
 if(!vids.length)return `<p class="mnovid">vídeo: sem registo</p>`;
 return `<div class="msub">Vídeo</div><div class="mvids">${vids.map(embedSheet).join('')}</div>`;
}
function sheetSteps(xs,fallback){
 const steps=[],seen=new Set();
 if(typeof Missoes!=='undefined'){
  for(const x of xs){
   if(!x.it)continue;
   for(const s of (Missoes.parsed(x.it).steps||[])){
    if(!s||seen.has(s))continue;
    seen.add(s);steps.push(s);
   }
  }
 }
 if(!steps.length&&fallback&&fallback.length)steps.push(...fallback);
 if(!steps.length)return '';
 return `<div class="msub">Como fazer</div><ol class="mpass">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`;
}

function openSheet(pt,keep){
 sel=pt;const sh=$m('#msheet');let h='';
 if(pt.t==='p'){const p=pt.p,R=resolve(),xs=itemsFor(p,R),d=doneP(p,R),ok=xs.some(x=>x.it);
  h=`<div class="mh"><h3>${esc(p.nome)}</h3><button class="mx" data-a="x" aria-label="Fechar">×</button></div><div class="mtype">${esc(CATPT[p.categoria]||'Ponto')}${p.cofre?' · tem cofre':''}${d?' · feito':''}</div>`
   +(p.resumo?`<p class="mres">${esc(p.resumo)}</p>`:'')
   +sheetMedia(xs)
   +sheetSteps(xs,p.passos)
   +`<button class="mdone ${d?'is':''}" data-a="p" ${ok?'':'disabled'}>${d?'Desmarcar':'Marcar como feito'}</button>`
   +`<div class="msub">Na tua lista</div><div class="mlines">${xs.map(lineRow).join('')}</div>`;
 }else if(pt.t==='r'){const r=pt.r,lp=listaForRef(r),R=resolve(),xs=lp?itemsFor(lp,R):[],ok=xs.some(x=>x.it),d=ok?doneP(lp,R):!!feitos[r.i];
  h=`<div class="mh"><h3>${esc(ok&&lp?lp.nome:r.n)}</h3><button class="mx" data-a="x" aria-label="Fechar">×</button></div><div class="mtype">${esc(ok?(CATPT[lp.categoria]||r.t):r.t)}${d?' · feito':''}</div>`
   +(ok?'':(r.d?`<p class="mdesc">${esc(r.d)}</p>`:''))
   +(r.s?`<img class="mimg" loading="lazy" alt="" src="${esc(SHOT+r.s)}" onerror="this.remove()">`:'')
   +sheetMedia(xs)
   +(ok?sheetSteps(xs,lp.passos):'')
   +`<button class="mdone ${d?'is':''}" data-a="r">${d?'Desmarcar':'Marcar como feito'}</button>`
   +(ok?`<div class="msub">Na tua lista</div><div class="mlines">${xs.map(lineRow).join('')}</div>`:'');
 }else if(pt.t==='sem'){
  h=`<div class="mh"><h3>Sem posição no mapa</h3><button class="mx" data-a="x" aria-label="Fechar">×</button></div><p class="mres">Estes itens da tua lista ainda não têm uma posição confirmada. Não marquei nada à sorte: abre o mapa completo para procurar.</p><div class="mlist">${(mapa?mapa.sem_posicao:[]).map((s,i)=>`<button class="mrow" data-a="s" data-i="${i}">${esc(s.nome)}<small>${esc(s.motivo||'')}</small></button>`).join('')}</div>`;
 }else if(pt.t==='s'){const s=pt.s,R=resolve(),xs=itemsFor(s,R);
  h=`<div class="mh"><h3>${esc(s.nome)}</h3><button class="mx" data-a="x" aria-label="Fechar">×</button></div><div class="mtype">Sem posição confirmada</div><p class="mres">${esc(s.motivo||'')}</p>`
   +sheetMedia(xs)
   +sheetSteps(xs,s.passos)
   +(s.passos?`<div class="msub">Como fazer</div><ol class="mpass">${s.passos.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:'')
   +`<a class="mdone" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Abrir no mapa completo</a>`
   +`<button class="mrow" style="margin-top:8px;width:100%;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card)" data-a="sem">‹ Voltar à lista</button>`;
 }
 sh.innerHTML=h;sh.classList.add('on');if(!keep)sh.scrollTop=0;
}
function closeSheet(){sel=null;$m('#msheet').classList.remove('on')}
async function toggleP(p){
 const R=resolve(),xs=itemsFor(p,R).filter(x=>x.it),want=!doneP(p,R);
 const b=$m('#msheet .mdone');if(b)b.disabled=true;
 try{for(const x of xs){if(x.it.done===want)continue;
   const r=await fetch('api/toggle',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:x.it.id,done:want})});
   const j=await r.json();if(!r.ok)throw new Error(r.status===503?'o Mac está à espera do acesso à Dropbox':(j.error||r.status));x.it.done=j.done}
  toast(want?'Marcado como feito':'Desmarcado');
 }catch(e){toast('Não gravou: '+e.message)}
 await load(true);draw();
}
async function toggleR(r){
 const lp=listaForRef(r);
 if(lp){await toggleP(lp);return}
 const want=!feitos[r.i];
 try{const res=await fetch('api/mapa/feito',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.i,done:want})});
  const j=await res.json();if(!res.ok)throw new Error(j.error||res.status);feitos=j.feitos||feitos;toast(want?'Marcado como feito':'Desmarcado')}
 catch(e){toast('Não gravou: '+e.message)}
 draw();
}
$m('#msheet').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||!sel)return;const a=b.dataset.a;
 if(a==='x')closeSheet();else if(a==='p')toggleP(sel.p);else if(a==='r')toggleR(sel.r);
 else if(a==='s')openSheet({t:'s',s:mapa.sem_posicao[+b.dataset.i]});else if(a==='sem')openSheet({t:'sem'})});
$m('#mchips').addEventListener('click',e=>{const b=e.target.closest('.mchip');if(!b)return;show[b.dataset.k]=!show[b.dataset.k];LS.set('mapaCamadas',show);chips();draw()});
$m('#mchaps').addEventListener('click',e=>{const b=e.target.closest('.mchip');if(!b)return;showCh[b.dataset.ch]=!showCh[b.dataset.ch];LS.set('mapaCapitulos',showCh);chips();draw()});
$m('#mhide').onclick=()=>{hideDone=!hideDone;LS.set('mapaEsconderFeitos',hideDone);chips();draw()};
$m('#magora').onclick=()=>{soAgora=!soAgora;LS.set('mapaAgora',soAgora);chips();draw()};
$m('#mzonas').addEventListener('click',e=>{const b=e.target.closest('.mchip');if(!b||!b.dataset.z)return;zona=b.dataset.z;LS.set('mapaZona',zona);chips();draw();
 const z=ZONAS.find(a=>a.k===zona); if(map&&z&&z.x!=null) map.setView([-z.y,z.x], Math.max(map.getZoom(),3.5));
});

$m('#msem').onclick=()=>openSheet({t:'sem'});
{const pan=$m('#mpanel'),tg=$m('#mtoggle');const setP=o=>{pan.hidden=!o;tg.hidden=o;tg.setAttribute('aria-expanded',String(o));LS.set('mapaPainel',o)};setP(LS.get('mapaPainel',null)===null?innerWidth>=1000:!!LS.get('mapaPainel',false));tg.onclick=()=>setP(true);$m('#mclose').onclick=()=>setP(false);}
$m('#mq').addEventListener('input',()=>draw());
async function open(focus){
 opened=true;view.classList.add('on');LS.set('mapaAberto',true);tabsState();
 try{await ensureMap()}catch(e){toast('Não consegui carregar o mapa');return}
 map.invalidateSize();
 await new Promise(r=>setTimeout(r,60));
 map.invalidateSize();
 if(map.getZoom()<1.5)map.fitBounds([[-775,215],[-230,610]]);
 await Promise.all([mapa?null:loadMapa(),loadRef()]);
 chips();draw();
 if(focus&&mapa){const p=mapa.pontos.find(x=>x.id===focus);if(p){if(!show.lista){show.lista=true;chips();draw()}map.setView([-p.y,p.x],Math.max(map.getZoom(),4.5));openSheet({t:'p',p})}}
}
function close(){opened=false;view.classList.remove('on');LS.set('mapaAberto',false);closeSheet();tabsState()}
function tabsState(){
 const t=document.querySelector('#tabs');if(!t)return;
 let b=t.querySelector('[data-tab="mapa"]');
 if(!b){b=document.createElement('button');b.setAttribute('role','tab');b.dataset.tab='mapa';b.textContent='Mapa';t.appendChild(b)}
 t.classList.remove('hide');
 t.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',opened?String(x.dataset.tab==='mapa'):String(x.dataset.tab===tab)));
}
document.querySelector('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;
 if(b.dataset.tab==='mapa'){e.stopPropagation();open()}else if(opened)close()},true);
// 📍 nos itens da lista que têm ponto no mapa
function decorate(){
 if(!mapa)return;const idx=pinIndex();
 document.querySelectorAll('#list .it[data-id]').forEach(el=>{const pid=idx[el.dataset.id]||(el.dataset.peers||'').split(',').map(id=>idx[id]).find(Boolean);if(!pid||el.querySelector('a.pin'))return;
  const t=el.querySelector('.t');if(t)t.insertAdjacentHTML('beforeend',` <a class="pin" href="#mapa" data-pin="${esc(pid)}" aria-label="Ver no mapa">📍 Mapa</a>`)});
}
document.querySelector('#list').addEventListener('click',e=>{const a=e.target.closest('a.pin');if(!a)return;e.preventDefault();e.stopPropagation();open(a.dataset.pin)},true);
const _render=render;
render=function(){_render.apply(this,arguments);tabsState();decorate();if(opened&&map)draw()};
loadMapa().then(()=>{decorate()});
window.Mapa={open,close,decorate};
})();
