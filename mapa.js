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
let soAgora=LS.get('mapaAgora',false);
let zona='todas';
let ZDATA=null, zoneLayer=null;
let setPainel=()=>{};
const zMemo=new Map();

function migrateZona(z){
  if(!z||z==='todas')return 'todas';
  if(ZDATA&&ZDATA.migrate&&ZDATA.migrate[z])return ZDATA.migrate[z];
  return z;
}
function walkTree(fn,nodes,depth,parent){
  (nodes||(ZDATA&&ZDATA.tree)||[]).forEach(n=>{
    fn(n,depth||0,parent);
    if(n.kids)walkTree(fn,n.kids,(depth||0)+1,n);
  });
}
function ancestors(k){
  const by={};
  walkTree((n,d,par)=>{by[n.k]=par&&par.k;});
  const out=[k];
  let c=k;
  while(by[c]){out.push(by[c]);c=by[c]}
  return out;
}
function descendants(k){
  const out=new Set([k]);
  let grab=false,depth0=0;
  walkTree((n,d)=>{
    if(n.k===k){grab=true;depth0=d;out.add(n.k);return;}
    if(grab){
      if(d>depth0)out.add(n.k);
      else grab=false;
    }
  });
  return out;
}
function pip(x,y,ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/((yj-yi)||1e-18)+xi))inside=!inside;
  }
  return inside;
}
function inDistrict(x,y,d){
  const b=d.bbox;
  if(x<b[0]||y<b[1]||x>b[2]||y>b[3])return false;
  return d.rings.some(r=>r.length>=3&&pip(x,y,r));
}
const TEXTZ=[
  [/mount kalaga|\bkalaga\b/i,'kalaga'],
  [/grassrivers|pelican valley|buckskin swamp/i,'grassrivers'],
  [/watson bay/i,'watson-bay'],
  [/key lento/i,'key-lento'],
  [/port gellhorn|\bgellhorn\b/i,'gellhorn'],
  [/allied crystal/i,'allied-crystal'],
  [/\bambrosia\b/i,'ambrosia'],
  [/\bhamlet\b/i,'hamlet'],
  [/\bcapri\b/i,'capri'],
  [/waning sands/i,'waning-sands'],
  [/ocean beach/i,'ocean-beach'],
  [/washington beach/i,'washington-beach'],
  [/vice beach/i,'vice-beach'],
  [/little cuba/i,'little-cuba'],
  [/gloriana key/i,'gloriana-key'],
  [/bobcat key/i,'bobcat-key'],
  [/maroon key/i,'maroon-key'],
  [/abismo key/i,'abismo-key'],
  [/lummox county/i,'lummox'],
  [/leonard county/i,'leonard'],
  [/kelly county/i,'kelly'],
  [/mariana county/i,'mariana'],
  [/vice-dale county|vice dale county/i,'vicedale'],
  [/vice city/i,'vice']
];
function nearestSeed(x,y,parent){
  if(!ZDATA||!ZDATA.seeds)return null;
  let best=null,bestD=100;
  const max=10*10;
  for(const s of ZDATA.seeds){
    if(parent&&s.p!==parent)continue;
    const dx=s.x-x,dy=s.y-y,d=dx*dx+dy*dy;
    if(d<bestD&&d<=max){bestD=d;best=s.z}
  }
  return best;
}
let _distOrder=null;
function districtAt(x,y){
  if(!ZDATA||x==null||y==null)return null;
  if(!_distOrder)_distOrder=Object.entries(ZDATA.districts).sort((a,b)=>a[1].area-b[1].area);
  for(const [k,d] of _distOrder){if(inDistrict(x,y,d))return k;}
  return null;
}
function zoneOf(x,y,ids,text){
  if(!ZDATA)return ['todas'];
  const ck=(x!=null&&y!=null)?(Math.round(x*1000)+','+Math.round(y*1000)):'';
  if(ck&&zMemo.has(ck))return zMemo.get(ck);
  let leaf=null;
  const d=districtAt(x,y);
  if(d){
    leaf=d;
    const nb=nearestSeed(x,y,d);
    if(nb)leaf=nb;
  }
  if(!leaf&&ids){
    for(const id of ids){if(ZDATA.byId[id]){leaf=ZDATA.byId[id];break}}
  }
  if(!leaf&&text){
    for(const [re,k] of TEXTZ){if(re.test(text)){leaf=k;break}}
  }
  if(!leaf){const miss=['sem'];if(ck)zMemo.set(ck,miss);return miss}
  const keys=ancestors(leaf);
  if(ck)zMemo.set(ck,keys);
  return keys;
}
function inZona(x,y,ids,text){
  if(zona==='todas')return true;
  if(x==null||y==null)return zona==='sem';
  const keys=zoneOf(x,y,ids,text);
  if(zona==='sem')return keys[0]==='sem';
  return keys.includes(zona);
}
async function loadZonas(){
  if(ZDATA)return ZDATA;
  const r=await fetch('mapa-zonas.json');
  ZDATA=await r.json();
  zona=migrateZona(LS.get('mapaZona','todas'));
  const known=new Set(['todas','sem']);
  walkTree(n=>known.add(n.k));
  if(!known.has(zona))zona='todas';
  return ZDATA;
}

function capAgora(){
 if(typeof data==='undefined'||!data||!data.catalog)return null;
 const mains=Object.values(data.catalog.items).filter(it=>it.is_main||it.kind==='main');
 const first=mains.find(it=>!it.done);
 if(!first||first.chap_n==null)return null;
 const n=+first.chap_n;
 if(n>=1&&n<=5)return 'cap'+n;
 if(n===6)return 'depois';
 return 'porconfirmar';
}
const $m=s=>document.querySelector(s);
const view=document.createElement('div');view.id='mapa';
view.innerHTML=`<div id="lmap"></div>
<button class="mtoggle" id="mtoggle" aria-controls="mpanel" aria-expanded="false">Filtros<span class="mdot" id="mdot" hidden></span></button>
<aside class="mpanel" id="mpanel" hidden aria-label="Filtros do mapa">
  <div class="mph"><b>Filtros</b><button class="mx" id="mclose" aria-label="Fechar filtros">×</button></div>
  <input class="search" id="mq" type="search" placeholder="Procurar no mapa…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Procurar no mapa">
  <label class="mzwrap"><span class="mlab">Zona</span><select id="mzona" aria-label="Zona"></select></label>
  <div class="mcats" id="mchips" role="group" aria-label="Categorias"></div>
  <div class="mquick">
    <button class="chip" id="mhide" aria-pressed="false">Só por fazer</button>
    <button class="chip" id="magora" aria-pressed="false">Agora</button>
  </div>
  <button type="button" class="mlink" id="msem">Sem posição no mapa</button>
  <div class="mchrow"><span class="mlab">Capítulos</span><span class="msec-tools"><button type="button" data-all="chaps" data-on="1">Todos</button><button type="button" data-all="chaps" data-on="0">Nenhum</button></span></div>
  <div class="mchaps" id="mchaps" role="group" aria-label="Capítulos"></div>
  <button type="button" class="mlimpa" id="mlimpa">Limpar filtros</button>
  <p class="msummary" id="msummary"></p>
</aside>
<div id="msheet" role="dialog" aria-label="Detalhes"></div>`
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
function defaultShow(){return {lista:true,operacoes:true,cartas:false,coleccionaveis:false,actividades:false,armas:false,lojas:false}}
function defaultCh(){return Object.fromEntries(CHAPS.map(c=>[c.k,true]))}
function filtersDirty(){
  const def=defaultShow();
  if(zona!=='todas')return true;
  if(hideDone||soAgora)return true;
  if(($m('#mq').value||'').trim())return true;
  for(const c of CATS)if(!!show[c.k]!==!!def[c.k])return true;
  for(const c of CHAPS)if(showCh[c.k]===false)return true;
  return false;
}
function zoneStats(){
  const st={todas:{t:0,d:0},sem:{t:0,d:0}};
  walkTree(n=>{st[n.k]={t:0,d:0}});
  const R=resolve(),q=($m('#mq')&&$m('#mq').value||'').trim().toLowerCase();
  const bump=(keys,d)=>{
    if(keys[0]==='sem'){st.sem.t++;if(d)st.sem.d++;return}
    st.todas.t++;if(d)st.todas.d++;
    for(const k of new Set(keys)){if(!st[k])st[k]={t:0,d:0};st[k].t++;if(d)st[k].d++}
  };
  if(ref)for(const r of ref){
    if(!show[r.c])continue;
    const lp=listaForRef(r),xs=lp?itemsFor(lp,R):[],ok=xs.some(x=>x.it),d=ok?doneP(lp,R):!!feitos[r.i];
    if(d&&hideDone)continue;
    if(soAgora){const ca=capAgora();const chs=lp?chaptersFor(lp,R):new Set();if(ca&&chs.size&&![...chs].includes(ca))continue;}
    if(q&&!(r.n+' '+r.t+(lp?(' '+lp.nome):'')).toLowerCase().includes(q))continue;
    bump(zoneOf(r.x,r.y,[r.i,...((lp&&lp.ref)||[])],r.n+' '+(r.t||'')+' '+(lp?lp.nome:'')),d);
  }
  if(show.lista&&mapa)for(const p of mapa.pontos){
    if(!inChap(p,R))continue;
    const d=doneP(p,R);if(d&&hideDone)continue;
    if(soAgora){const ca=capAgora();const chs=chaptersFor(p,R);if(ca&&chs.size&&!chs.has(ca))continue;}
    if(q&&!(p.nome+' '+(p.resumo||'')).toLowerCase().includes(q))continue;
    bump(zoneOf(p.x,p.y,p.ref||[],p.nome+' '+(p.resumo||'')),d);
  }
  return st;
}
function zoneHas(st,n){
  if((st[n.k]||{}).t)return true;
  return (n.kids||[]).some(ch=>zoneHas(st,ch));
}
function renderZonas(){
  const sel=$m('#mzona'); if(!sel||!ZDATA)return;
  const st=zoneStats();
  const parts=['<option value="todas">Todas as zonas'+(st.todas.t?` (${st.todas.d}/${st.todas.t})`:'')+'</option>'];
  const walk=(n,prefix)=>{
    if(!zoneHas(st,n))return;
    const s=st[n.k]||{t:0,d:0};
    const label=(prefix?prefix+' · ':'')+n.n+(s.t?` (${s.d}/${s.t})`:'');
    parts.push(`<option value="${esc(n.k)}">${esc(label)}</option>`);
    (n.kids||[]).forEach(ch=>walk(ch, n.k===ch.k?prefix:n.n));
  };
  (ZDATA.tree||[]).forEach(n=>{
    if(!zoneHas(st,n))return;
    parts.push(`<optgroup label="${esc(n.n)}">`);
    const s=st[n.k]||{t:0,d:0};
    parts.push(`<option value="${esc(n.k)}">${esc(n.n+(s.t?` (${s.d}/${s.t})`:''))}</option>`);
    (n.kids||[]).forEach(ch=>walk(ch,''));
    parts.push('</optgroup>');
  });
  if(st.sem&&st.sem.t)parts.push(`<option value="sem">Sem zona (${st.sem.d}/${st.sem.t})</option>`);
  sel.innerHTML=parts.join('');
  sel.value=zona;
  if(sel.value!==zona){zona='todas';sel.value='todas'}
}
function summaryText(){
  const bits=[];
  if(zona!=='todas'){
    let nome=zona==='sem'?'Sem zona':zona;
    walkTree(n=>{if(n.k===zona)nome=n.n});
    bits.push(nome);
  }
  const on=CATS.filter(c=>show[c.k]).map(c=>c.n);
  if(on.length&&on.length<CATS.length)bits.push(on.join(', '));
  if(CHAPS.some(c=>!showCh[c.k]))bits.push('capítulos filtrados');
  if(soAgora)bits.push('só o que posso agora');
  if(hideDone)bits.push('só por fazer');
  const q=($m('#mq').value||'').trim();
  if(q)bits.push('pesquisa «'+q+'»');
  return bits.length?bits.join(' · '):'Tudo visível';
}
function chips(){
  const st=catStats(),cst=chapStats();
  if($m('#mchips'))$m('#mchips').innerHTML=CATS.map(c=>`<button type="button" class="mcat" data-k="${c.k}" aria-pressed="${!!show[c.k]}"><i style="background:${c.c}"></i><span class="mn">${esc(c.n)}</span><small>${st[c.k].d}/${st[c.k].t}</small></button>`).join('');
  const short={cap1:'1',cap2:'2',cap3:'3',cap4:'4',cap5:'5',depois:'Fim',porconfirmar:'?'};
  if($m('#mchaps'))$m('#mchaps').innerHTML=CHAPS.map(c=>`<button type="button" class="mchip" data-ch="${c.k}" aria-pressed="${!!showCh[c.k]}" title="${esc(c.n)}">${short[c.k]||c.n}</button>`).join('');
  if($m('#mhide'))$m('#mhide').setAttribute('aria-pressed',hideDone);
  if($m('#magora'))$m('#magora').setAttribute('aria-pressed',!!soAgora);
  renderZonas();
  let T=0,D=0;
  for(const c of CATS)if(show[c.k]){T+=st[c.k].t;D+=st[c.k].d}
  if($m('#msummary'))$m('#msummary').textContent=(T?`${D} de ${T} visíveis`:'Nenhuma categoria ligada')+(filtersDirty()?' · '+summaryText():'');
  if($m('#mlimpa'))$m('#mlimpa').hidden=$m('#mlimpa').disabled=!filtersDirty();
  if($m('#mdot'))$m('#mdot').hidden=!filtersDirty();
}
function draw(){
  if(!map)return;
  const R=resolve(),q=(($m('#mq')&&$m('#mq').value)||'').trim().toLowerCase();
  for(const k in layers)layers[k].clearLayers();
  markers=[];
  const add=(k,pt,ll,o,label)=>{const mk=L.circleMarker(ll,Object.assign({bubblingMouseEvents:false},o)).addTo(layers[k]);mk.bindTooltip(label,{className:'mtip',direction:'top',offset:[0,-6]});mk.on('click',()=>openSheet(pt));markers.push(mk)};
  if(ref)for(const r of ref){
    if(!show[r.c])continue;
    const lp=listaForRef(r),xs=lp?itemsFor(lp,R):[],ok=xs.some(x=>x.it),d=ok?doneP(lp,R):!!feitos[r.i];
    if(d&&hideDone)continue;if(!inZona(r.x,r.y,[r.i,...((lp&&lp.ref)||[])],r.n+' '+(r.t||'')+' '+(lp?lp.nome:'')))continue;if(soAgora){const ca=capAgora();const chs=lp?chaptersFor(lp,R):new Set();if(ca&&chs.size&&![...chs].includes(ca))continue;}if(q&&!(r.n+' '+r.t+(lp?(' '+lp.nome):'')).toLowerCase().includes(q))continue;
    add(r.c,{t:'r',r},[-r.y,r.x],{radius:5.5,weight:1.5,color:d?'#555':'#0d0b14',fillColor:d?'#4a4452':CN[r.c].c,fillOpacity:d?.55:.95,opacity:1},(d?'✓ ':'')+esc(ok&&lp?lp.nome:r.n));
  }
  if(show.lista&&mapa)for(const p of mapa.pontos){
    if(!inChap(p,R))continue;
    const d=doneP(p,R);if(d&&hideDone)continue;if(!inZona(p.x,p.y,p.ref||[],p.nome+' '+(p.resumo||'')))continue;if(soAgora){const ca=capAgora();const chs=chaptersFor(p,R);if(ca&&chs.size&&!chs.has(ca))continue;}if(q&&!(p.nome+' '+(p.resumo||'')).toLowerCase().includes(q))continue;
    add('lista',{t:'p',p},[-p.y,p.x],{radius:9,weight:3,color:d?'#6f6780':'#fff',fillColor:d?'#3a3345':'#ff4fa3',fillOpacity:d?.7:1,opacity:1},(d?'✓ ':'')+esc(p.nome));
  }
  paintZone();
  chips();
  if(sel)openSheet(sel,true);
}
function zoneBounds(k){
  if(k==='todas'||k==='sem'||!ZDATA||typeof L==='undefined')return null;
  const keys=descendants(k);
  const pts=[];
  for(const id of keys){
    const d=ZDATA.districts[id];
    if(d&&d.bbox)pts.push([-d.bbox[3],d.bbox[0]],[-d.bbox[1],d.bbox[2]]);
  }
  if(pts.length)return L.latLngBounds(pts);
  const rb=ZDATA.regionBbox&&ZDATA.regionBbox[k];
  if(rb)return L.latLngBounds([[-rb[3],rb[0]],[-rb[1],rb[2]]]);
  return null;
}
function paintZone(){
  if(!map||typeof L==='undefined')return;
  if(zoneLayer){map.removeLayer(zoneLayer);zoneLayer=null}
  if(!ZDATA||zona==='todas'||zona==='sem')return;
  const own=ZDATA.districts[zona];
  const keys=own&&own.rings&&own.rings.length?new Set([zona]):descendants(zona);
  const grp=L.layerGroup();
  for(const id of keys){
    const d=ZDATA.districts[id];
    if(!d)continue;
    for(const ring of d.rings){
      if(ring.length<3)continue;
      L.polygon(ring.map(p=>[-p[1],p[0]]),{color:'#ff4fa3',weight:1.5,fillColor:'#ff4fa3',fillOpacity:.08,interactive:false,renderer:map.options.renderer}).addTo(grp);
    }
  }
  zoneLayer=grp.addTo(map);
}
function goToZona(k){
  if(!map||k==='todas'||k==='sem')return;
  const b=zoneBounds(k);
  if(b&&b.isValid()){map.fitBounds(b,{padding:[40,40],maxZoom:5.5,animate:true});return}
  if(markers.length){
    const b2=L.latLngBounds(markers.map(m=>m.getLatLng()));
    if(b2.isValid())map.fitBounds(b2,{padding:[40,40],maxZoom:5.5,animate:true});
  }
}
function attachSmoothZoom(map){
  if(map.scrollWheelZoom)map.scrollWheelZoom.disable();
  const el=map.getContainer();
  let on=false,goal=0,cur=0,centerPt=null,anchor=null,mouse=null,raf=0,to=0,moved=false;
  function centerAt(z){
    const delta=mouse.subtract(centerPt);
    return map.unproject(map.project(anchor,z).subtract(delta),z);
  }
  function tick(){
    if(!on){raf=0;return}
    cur=cur+(goal-cur)*0.32;
    if(Math.abs(goal-cur)<0.0008)cur=goal;
    cur=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),cur));
    const c=centerAt(cur);
    if(!moved){map._moveStart(true,false);moved=true}
    map._move(c,cur,{pinch:true,round:false});
    raf=requestAnimationFrame(tick);
  }
  function end(){
    on=false;
    if(raf){cancelAnimationFrame(raf);raf=0}
    const z=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),goal));
    cur=z;
    if(mouse&&centerPt&&anchor)map._move(centerAt(z),z,{pinch:true,round:false});
    map._moveEnd(true);
    moved=false;
  }
  function onWheel(e){
    if(e.target&&e.target.closest&&e.target.closest('.mpanel,#msheet,input,select,textarea,.leaflet-control'))return;
    e.preventDefault();
    e.stopPropagation();
    let dy=e.deltaY;
    if(e.deltaMode===1)dy*=16;
    else if(e.deltaMode===2)dy*=100;
    if(!on){
      on=true;moved=false;
      cur=map.getZoom();goal=cur;
      centerPt=map.getSize().divideBy(2);
      mouse=map.mouseEventToContainerPoint(e);
      anchor=map.containerPointToLatLng(mouse);
      if(map._panAnim)map._panAnim.stop();
      map._stop();
      raf=requestAnimationFrame(tick);
    }
    // ~220 px por nível: a pinça do Mac (ctrlKey, deltas pequenos) fica contínua
    goal-=dy/220;
    goal=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),goal));
    clearTimeout(to);
    to=setTimeout(end,140);
  }
  el.addEventListener('wheel',onWheel,{passive:false});
  map._smoothWheel=true;
  window.__smoothZoom=true;
}

async function ensureMap(){
  await loadLeaflet();
  await loadZonas();
  if(map)return;
  map=L.map('lmap',{
    crs:L.CRS.Simple,
    minZoom:0,maxZoom:7,
    zoomSnap:0,zoomDelta:0.5,
    zoomAnimation:true,fadeAnimation:true,markerZoomAnimation:false,
    preferCanvas:true,renderer:L.canvas({padding:0.5,tolerance:10}),
    attributionControl:true,zoomControl:true,
    bounceAtZoomLimits:false,
    scrollWheelZoom:false,
    maxBounds:[[-1100,-80],[80,1100]],
    maxBoundsViscosity:0.8
  });
  L.tileLayer(TILE,{
    tileSize:256,minNativeZoom:0,maxNativeZoom:5,maxZoom:7,noWrap:true,
    bounds:[[-1024,0],[0,1024]],
    keepBuffer:4,updateWhenZooming:false,updateWhenIdle:true,
    errorTileUrl:'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    attribution:'Mapa: <a href="https://map.gtadb.org" target="_blank" rel="noopener">GTA VI Map Tiles (GTADB)</a> · Zonas e pontos: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noopener">Open GTA 6 Map</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
  }).addTo(map);
  map.attributionControl.setPrefix(false);
  attachSmoothZoom(map);
  window.__lmap=map;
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
$m('#mchips').addEventListener('click',e=>{const b=e.target.closest('.mcat,[data-k]');if(!b||!b.dataset.k)return;show[b.dataset.k]=!show[b.dataset.k];LS.set('mapaCamadas',show);draw()});
$m('#mchaps').addEventListener('click',e=>{const b=e.target.closest('.mchip');if(!b)return;showCh[b.dataset.ch]=!showCh[b.dataset.ch];LS.set('mapaCapitulos',showCh);chips();draw()});
$m('#mhide').onclick=()=>{hideDone=!hideDone;LS.set('mapaEsconderFeitos',hideDone);chips();draw()};
$m('#magora').onclick=()=>{soAgora=!soAgora;LS.set('mapaAgora',soAgora);chips();draw()};
$m('#mzona').addEventListener('change',()=>{
  zona=$m('#mzona').value||'todas';
  LS.set('mapaZona',zona);draw();goToZona(zona);
});
$m('#msem').onclick=()=>openSheet({t:'sem'});
$m('#mpanel').addEventListener('click',e=>{
  const all=e.target.closest('[data-all]');
  if(all){e.preventDefault();e.stopPropagation();
    if(all.dataset.all==='chaps'){const on=all.dataset.on==='1';for(const c of CHAPS)showCh[c.k]=on;LS.set('mapaCapitulos',showCh);draw()}
  }
});
$m('#mlimpa').onclick=()=>{
  zona='todas';hideDone=false;soAgora=false;show=defaultShow();showCh=defaultCh();
  $m('#mq').value='';
  LS.set('mapaZona',zona);LS.set('mapaEsconderFeitos',false);LS.set('mapaAgora',false);LS.set('mapaCamadas',show);LS.set('mapaCapitulos',showCh);
  draw();
  if(map)map.fitBounds([[-775,215],[-230,610]]);
};
{const pan=$m('#mpanel'),tg=$m('#mtoggle');
 setPainel=o=>{pan.hidden=!o;tg.hidden=!!o;tg.setAttribute('aria-expanded',String(!!o));if(o)chips()};
 setPainel(false);
 tg.onclick=()=>setPainel(true);$m('#mclose').onclick=()=>setPainel(false);}
let mqT=0;
$m('#mq').addEventListener('input',()=>{clearTimeout(mqT);mqT=setTimeout(()=>draw(),180)});
$m('#mq').addEventListener('search',()=>{clearTimeout(mqT);draw()});

function syncHdr(){
  const top=document.getElementById('top');
  if(top)document.documentElement.style.setProperty('--hdr',top.offsetHeight+'px');
}
function lockPage(on){
  syncHdr();
  document.documentElement.classList.toggle('mapa-on',!!on);
}
window.addEventListener('resize',()=>{if(!opened)return;syncHdr();if(map)map.invalidateSize({animate:false})});
function onWheelLock(e){
  if(!opened)return;
  if(e.target.closest('#lmap,.leaflet-container,.mpanel,#msheet,.leaflet-control'))return;
  e.preventDefault();
}
function onTouchLock(e){
  if(!opened)return;
  if(e.target.closest('#lmap,.leaflet-container,.mpanel,#msheet'))return;
  e.preventDefault();
}

async function open(focus){
  opened=true;view.classList.add('on');LS.set('mapaAberto',true);tabsState();lockPage(true);
  document.addEventListener('wheel',onWheelLock,{passive:false,capture:true});
  document.addEventListener('touchmove',onTouchLock,{passive:false,capture:true});
  try{await ensureMap()}catch(e){toast('Não consegui carregar o mapa');return}
  const size=()=>{if(map)map.invalidateSize({animate:false})};
  size();
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  size();
  await new Promise(r=>setTimeout(r,60));
  size();
  if(map.getZoom()<1.5)map.fitBounds([[-775,215],[-230,610]]);
  await Promise.all([mapa?null:loadMapa(),loadRef()]);
  chips();draw();
  if(focus&&mapa){const p=mapa.pontos.find(x=>x.id===focus);if(p){if(!show.lista){show.lista=true;chips();draw()}map.setView([-p.y,p.x],Math.max(map.getZoom(),4.5));openSheet({t:'p',p})}}
}
function close(){
  opened=false;view.classList.remove('on');LS.set('mapaAberto',false);closeSheet();tabsState();lockPage(false);
  document.removeEventListener('wheel',onWheelLock,{capture:true});
  document.removeEventListener('touchmove',onTouchLock,{capture:true});
}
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
