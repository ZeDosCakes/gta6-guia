/* GTA 6 app · ecrã Agora, roteiro por capítulos, colecções e vistos partilhados. */
(function(){
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const LS = {
  get(k, d){ try{ const v=localStorage.getItem('gta6.'+k); return v==null?d:JSON.parse(v);}catch(e){return d;} },
  set(k, v){ try{ localStorage.setItem('gta6.'+k, JSON.stringify(v)); }catch(e){} }
};
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove('on'), 2400); }
window.LS=LS; window.esc=esc; window.toast=toast;

const params=new URLSearchParams(location.search);
const MODO = window.GTA6_STATIC || params.get('modo')==='local' || LS.get('modo','servidor')==='local' ? 'local' : 'servidor';
if(params.get('modo')) LS.set('modo', params.get('modo')==='local'?'local':'servidor');

let data=null, itensExtra=null, guias=[], videosMeta={}, cem=null;
let tab='todo'; // usado pelo mapa.js
let view='agora';
let todoOnly=LS.get('soPorFazer', false);
let openIds=new Set();
const pending={};

window.tab=tab;
Object.defineProperty(window,'data',{get:()=>data,set:v=>{data=v;}});
window.pending=pending;

function ringHTML(d,t,size=48){
  const p=t?d/t:0, r=(size/2)-5, c=2*Math.PI*r, sw=5;
  return `<svg width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="rg"><stop offset="0" stop-color="#ff4fa3"/><stop offset="1" stop-color="#ffa34d"/></linearGradient></defs>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#2a2636" stroke-width="${sw}"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="url(#rg)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-p)}" transform="rotate(-90 ${size/2} ${size/2})"/></svg>
    <div class="pct">${Math.round(p*100)}%<small>${d}/${t}</small></div>`;
}

function catalogItems(){
  return data && data.catalog && data.catalog.items ? data.catalog.items : {};
}
function allItems(){ return Object.values(catalogItems()); }
function itemById(id){ return catalogItems()[id] || null; }

function extraOf(it){
  if(!itensExtra) return null;
  return itensExtra[it.id] || (it.peers||[]).map(p=>itensExtra[p.id]).find(Boolean) || null;
}

function badgesHTML(it){
  const b=it.badges||[];
  return `<span class="badges">${b.map(x=>`<span class="badge ${/perd/i.test(x)?'perd':(/100/.test(x)?'pct':'')}">${esc(x)}</span>`).join('')}</span>`;
}

function safeUrl(u){
  try{ const x=new URL(u, location.href); if(x.protocol==='https:'||x.protocol==='http:') return x.href; }catch(e){}
  return null;
}

function fmtTime(t){ t=Math.floor(Number(t)||0); if(t<=0) return ''; const m=Math.floor(t/60), s=t%60; return m+':'+String(s).padStart(2,'0'); }
function videoStart(v, href){
  if(v && v.t!=null && String(v.t)!=='' && Number(v.t)>0) return String(Math.floor(Number(v.t)));
  const m=String((v&&(v.url||v.href))||href||'').match(/[?&]t=(\d+)/);
  return m?m[1]:'';
}
function embedVideo(v){
  if(!v) return '';
  const href=safeUrl(v.url||v.href);
  if(!href) return '';
  const id=v.id||'';
  const meta=videosMeta[id]||{};
  const kind=v.kind||(/^\d{8,}$/.test(id)?'tt':(id.length===11?'yt':'link'));
  const canal=v.canal||meta.a||(kind==='tt'||kind==='tt-short'?'TikTok':'YouTube');
  const title=v.titulo||meta.t||(kind==='tt'||kind==='tt-short'?'Vídeo TikTok':'Vídeo no YouTube');
  const start=videoStart(v, href);
  const when=fmtTime(start);
  const card=`<a class="vid" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><span class="play">▶</span><span class="vt"><b>${esc(title)}</b><small>${esc(canal)}${when?' · '+when:''}</small></span>${v.sp?'<span class="spoil">⚠ spoilers</span>':''}</a>`;
  if(v.sp) return card;
  if(kind==='yt'&&id) return `<div class="embed yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}${start?'?start='+start:''}" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture;fullscreen" allowfullscreen loading="lazy" title="Vídeo"></iframe></div>`+card;
  if(kind==='tt'&&id) return `<div class="embed tt"><iframe src="https://www.tiktok.com/embed/v2/${esc(id)}" allow="encrypted-media;fullscreen" allowfullscreen loading="lazy" title="Vídeo TikTok"></iframe></div>`+card;
  return card;
}

function detHTML(it){
  const P = typeof Missoes!=='undefined' ? Missoes.parsed(it) : {videos:it.videos||[],steps:[],extras:[],title:it.title};
  const ex=extraOf(it);
  const vids=[];
  const seen=new Set();
  const add=v=>{ if(!v||!v.id||seen.has(v.id))return; seen.add(v.id); vids.push(v); };
  if(ex && ex.video) add(ex.video);
  for(const v of (P.videos||[])) add(v);
  const steps=(P.steps&&P.steps.length?P.steps:(ex&&ex.passos)||[]);
  const tips=it.tips||(ex&&ex.dicas)||[];
  let h='<div class="det">';
  if(it.spoiler || (ex&&ex.spoiler)) h+='<p class="note">O detalhe pode ter spoilers — abre só se quiseres.</p>';
  if(vids.length) h+=`<div class="msub">Vídeo</div>`+vids.map(embedVideo).join('');
  else h+=`<p class="note">vídeo: sem registo</p>`;
  if(steps.length) h+=`<div class="msub">Como fazer</div><ol class="mpass">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`;
  if(tips.length) h+=`<div class="dicas">${tips.map(t=>`<p>${esc(String(t).replace(/^💡\s*/,''))}</p>`).join('')}</div>`;
  if(it.liga){
    const nm=ids=>(ids||[]).map(i=>itemById(i)).filter(Boolean).map(x=>`${x.done?'✓ ':''}${esc((x.title||'').slice(0,60))}`).join(' · ');
    if((it.liga.filhos||[]).length) h+=`<p class="note">Inclui (marca em conjunto): ${nm(it.liga.filhos)}</p>`;
    if((it.liga.pais||[]).length) h+=`<p class="note">Faz parte de: ${nm(it.liga.pais)}</p>`;
  }
  h+='</div>';
  return h;
}

function itemHTML(it, q){
  const P = typeof Missoes!=='undefined' ? Missoes.parsed(it) : {title:it.title||it.text,videos:[],steps:[]};
  const done=!!it.done;
  const has=typeof Missoes!=='undefined' ? Missoes.hasDet(P) : true;
  const open=openIds.has(it.id);
  const peers=(it.peers||[]).map(p=>p.id).join(',');
  return `${it.label&&q===''?`<div class="grp">${esc(it.label)}</div>`:''}<div class="it ${it.depth||(!it.is_main&&it.kind==='extra')?'sub':''} ${it.is_main?'main':''} ${it.id in pending?'pending':''} ${has?'hasdet':''} ${open?'open':''}" aria-checked="${done}" data-id="${it.id}" data-peers="${esc(peers)}"><span class="box" role="checkbox" tabindex="0" aria-checked="${done}" aria-label="Marcar como feito"></span><span class="txt ttl" ${has?`role="button" tabindex="0" aria-expanded="${open}"`:''}><span class="t">${esc(P.title||it.title||'')}${badgesHTML(it)}</span>${has?'<span class="chev" aria-hidden="true">›</span>':''}</span></div>${open?detHTML(it):''}`;
}

function mainsOf(items){ return items.filter(it=>it.is_main || it.kind==='main'); }

function currentChapter(items){
  const mains=mainsOf(items).filter(it=>it.chap_n>=1 && it.chap_n<=5);
  const firstOpen=mains.find(it=>!it.done);
  if(firstOpen) return firstOpen.chap_n||1;
  const last=mains.filter(it=>it.done).slice(-1)[0];
  return (last && last.chap_n) || 1;
}

function nextMain(items){
  return mainsOf(items).find(it=>!it.done) || null;
}

function beforeAdvance(items, nxt){
  const cap=nxt ? (nxt.chap_n||1) : currentChapter(items);
  const ordem = (extraOf(nxt||{})||{}).rota;
  return items.filter(it=>{
    if(it.done) return false;
    const perd=(it.badges||[]).some(b=>/perd/i.test(b)) || it.kind!=='main' && /⚠/.test(it.text||'');
    if(!perd) return false;
    const ch=it.chap_n|| (extraOf(it)||{}).capitulo;
    if(ch && ch>cap) return false;
    if(ordem && extraOf(it) && extraOf(it).rota && extraOf(it).rota.ordem>ordem.ordem) return false;
    return true;
  }).slice(0,8);
}

function worthNow(items, nxt){
  const cap=nxt ? (nxt.chap_n||1) : currentChapter(items);
  return items.filter(it=>{
    if(it.done || it.is_main) return false;
    const ch=it.chap_n || (extraOf(it)||{}).capitulo;
    if(ch && ch!==cap) return false;
    if(/fazer já|não se perde|cap\.?\s*1/i.test(it.text||'')) return true;
    return it.kind==='extra' && ch===cap;
  }).slice(0,6);
}

function renderAgora(){
  const items=allItems();
  const nxt=nextMain(items);
  const cap=currentChapter(items);
  const capItems=items.filter(it=>it.chap_n===cap);
  const capMains=mainsOf(capItems);
  const md=capMains.filter(it=>it.done).length;
  const before=nxt?beforeAdvance(items,nxt):[];
  const extra=nxt?worthNow(items,nxt):[];
  const tot=items.length, done=items.filter(it=>it.done).length;
  const P=nxt && typeof Missoes!=='undefined' ? Missoes.parsed(nxt) : null;

  let nextCard='';
  if(nxt){
    nextCard=`<article class="card next-card">
      <p class="kicker">Próximo passo · Capítulo ${cap}</p>
      <h2 class="next-title">${esc((P&&P.title)||nxt.title||nxt.text)}</h2>
      <p class="meta">${nxt.is_main?'Missão da história':'Tarefa'} · toca para ver os passos e o vídeo, sem spoilers no título.</p>
      <div class="row-btns">
        <button class="btn" data-open="${esc(nxt.id)}">Abrir</button>
        <button class="btn ghost" data-done="${esc(nxt.id)}">${nxt.done?'Por fazer':'Marcar como feito'}</button>
      </div>
    </article>`;
  } else {
    nextCard=`<article class="card next-card"><p class="kicker">Próximo passo</p><h2 class="next-title">A história que está na app está feita.</h2><p class="meta">Podes continuar nas colecções, no mapa, ou no que falta para os 100%.</p></article>`;
  }

  const miss = before.length?`<article class="card"><h2 class="warn">Antes de avançar</h2><p class="meta">Isto pode perder-se se segueres já para a frente. Confirma se ainda te interessa.</p>${before.map(it=>itemHTML(it,'-')).join('')}</article>`:'';
  const vale = extra.length?`<article class="card"><h2>Vale a pena agora</h2><p class="meta">Side missions, armas e extras deste capítulo, no momento certo.</p>${extra.map(it=>itemHTML(it,'-')).join('')}</article>`:'';

  const dicasCap1 = (cap===1 && nxt)?`<article class="card"><h2>Dicas para agora</h2>
    <ul>
      <li>Se ainda não fizeste o <b>No Flushers</b>, dá stamina permanente — convém cedo.</li>
      <li>O laboratório em Grassrivers (Experimental Drug) dá vida máxima permanente.</li>
      <li>Mete o dinheiro nas Family Savings (ou gasta-o) antes do Tourist Trap: no salto de capítulo podes perdê-lo.</li>
      <li>Na Gear Up, a Mediator a 450 $ é a melhor escolha de arma; não faças falta de comprar armas caras sem conta Buck Me.</li>
      <li>A estação de Pelican Valley (Crabshack VF5) e o Hunter's Laird 350 (se aparecer o acidente de caça) valem a pena já no Cap. 1.</li>
    </ul>
    <p class="note">São opiniões de quem montou o roteiro, não obrigações. O detalhe de cada uma está no Roteiro.</p>
  </article>`:'';

  $('#view-agora').innerHTML = `<div class="grid">
    <div>${nextCard}${miss}${vale}${dicasCap1}</div>
    <aside>
      <article class="card">
        <h2>Progresso</h2>
        <div class="bars">
          <div class="bar"><span class="t">Nesta app</span><span class="n">${done}/${tot}</span><i><em style="width:${tot?100*done/tot:0}%"></em></i></div>
          <div class="bar"><span class="t">História, cap. ${cap}</span><span class="n">${md}/${capMains.length||0}</span><i><em style="width:${capMains.length?100*md/capMains.length:0}%"></em></i></div>
        </div>
        <p class="note">Os 100% oficiais têm mais categorias do que as que já estão na lista (corridas, acrobacias, animais…). O que fizeres agora já conta; o ecrã do jogo só aparece depois da história.</p>
        <div class="row-btns"><button class="btn ghost" data-go="mais">Ver as categorias dos 100%</button></div>
      </article>
    </aside>
  </div>`;
}

function chName(n, title){
  if(n===1) return 'Capítulo 1 · Just Like Paradise';
  if(n===2) return 'Capítulo 2 · Paradise Lost';
  if(n===3) return 'Capítulo 3 · Tits Ass Drug Money';
  if(n===4) return 'Capítulo 4 · Vice City, Baby';
  if(n===5) return 'Capítulo 5 · Top of the World, Ma';
  if(n===6) return 'Depois do fim';
  return title||'Por confirmar';
}

function capShort(n){
  if(n>=1&&n<=5) return 'Cap. '+n;
  if(n===6) return 'Após o fim';
  if(n===7) return 'Colecções';
  if(n===9) return 'Sem capítulo';
  return 'Outros';
}
function capLong(n, title){
  if(n===7) return 'Coleccionáveis';
  if(n===9) return 'Por confirmar';
  const f=chName(n,title);
  return f.replace(/^Capítulo \d+ · /,'');
}
function rowHTML(it,q){
  let h=itemHTML(it,q);
  for(const cid of (it.liga&&it.liga.filhos)||[]){
    const c=itemById(cid); if(!c) continue;
    h+=itemHTML(c,q).replace('class="it ','class="it sub nested ');
  }
  return h;
}

const isMainIt=it=>!!(it.is_main||it.kind==='main');
const isPerd=it=>(it.badges||[]).some(b=>/perd/i.test(b));
const GRUPOS=['Cartas','Revistas e livros','Armas','Carros e veículos','Relógios','Roupa','Coleccionáveis','Operações e assaltos','Troféus e desafios','Actividades e outros'];
function grupoOf(it){
  const e=extraOf(it)||{}, tp=e.tipo||'', t=(it.title||'').trim();
  if(tp==='carta'||/^carta\b/i.test(t)) return 'Cartas';
  if(/^(revistas?|livros?)\b|revistas?,? (e )?livros/i.test(t)) return 'Revistas e livros';
  if(/relógio/i.test(t)) return 'Relógios';
  if(tp==='arma'||/\b(sniper|pistola|espingarda|metralhadora|laird|nipper|kalinga|cockroach|m306|comshot|arpão|faca|rockets?|gun|armas?)\b/i.test(t)) return 'Armas';
  if(tp==='veiculo'||tp==='carro'||/\b(maibatsu|übermacht|progen|vapid|albany|classique|invetero|granforma|truffade|carros?|supercarros|veículos?|garagens?)\b/i.test(t)) return 'Carros e veículos';
  if(/^(roupas?|fato|chapéu)\b/i.test(t)) return 'Roupa';
  if(it.kind==='collectible'||tp==='coleccionavel'||/marco waink|meditaç|etiquetas|murais/i.test(t)) return 'Coleccionáveis';
  if(tp==='operacao'||/\b(cofres?|bancos?|assaltos?|payday|smash|kolts)\b/i.test(t)) return 'Operações e assaltos';
  if(tp==='trofeu'||(it.badges||[]).includes('Troféu')) return 'Troféus e desafios';
  return 'Actividades e outros';
}
function transitionOf(mains){ return mains.find(isPerd)||mains[mains.length-1]||null; }
function chapterBody(n, all, vis, query, empty){
  const mains=all.filter(isMainIt);
  const tr=(n>=1&&n<=5)?transitionOf(mains):null;
  const perdAll=tr?all.filter(it=>!isMainIt(it)&&isPerd(it)):[];
  const perdSet=new Set(perdAll.map(it=>it.id));
  let out='';
  for(const it of vis.filter(isMainIt)){
    if(tr && perdAll.length && it.id===tr.id){
      const pd=perdAll.filter(x=>x.done).length, open=LS.get('perd-'+n,false);
      const P=typeof Missoes!=='undefined'?Missoes.parsed(tr):null;
      const rows=(todoOnly?perdAll.filter(x=>!x.done):perdAll).map(x=>rowHTML(x,'-')).join('');
      out+=`<div class="perd ${open?'open':''}"><button class="perdbar" data-perd="${n}" aria-expanded="${open}"><span class="pw">⚠</span><span class="pt">Antes de «${esc((P&&P.title)||tr.title)}»: ${perdAll.length-pd?`${perdAll.length-pd} perdíve${perdAll.length-pd===1?'l':'is'} por fazer`:'perdíveis todos feitos'}</span><span class="ct">${pd}/${perdAll.length}</span><span class="chev">${open?'▴':'▾'}</span></button><div class="perdbody">${rows||'<p class="note">Nada por fazer aqui.</p>'}</div></div>`;
    }
    out+=rowHTML(it,query);
  }
  const rest=vis.filter(it=>!isMainIt(it)&&!perdSet.has(it.id));
  if(rest.length){
    const by=new Map();
    for(const it of rest){ const g=grupoOf(it); if(!by.has(g)) by.set(g,[]); by.get(g).push(it); }
    const restAll=all.filter(it=>!isMainIt(it)&&!perdSet.has(it.id));
    out+=`<div class="optsh"><h3>Opcionais do capítulo</h3><span class="ct">${restAll.filter(x=>x.done).length}/${restAll.length}</span></div>`;
    for(const g of GRUPOS){
      const L=by.get(g); if(!L) continue;
      const sid='g'+n+'-'+g, closed=LS.get('fecha-'+sid,false);
      const gAll=restAll.filter(it=>grupoOf(it)===g);
      out+=`<div class="gsec ${closed?'closed':''}"><div class="sh gsh" data-sid="${esc(sid)}"><h4>${esc(g)}</h4><span class="ct">${gAll.filter(x=>x.done).length}/${gAll.length}</span><span class="chev">${closed?'▾':'▴'}</span></div><div class="sbody">${L.map(it=>rowHTML(it,'-')).join('')}</div></div>`;
    }
  }
  return out+empty;
}
function renderRoteiro(q){
  const items=allItems();
  const query=(q||$('#q').value||'').trim().toLowerCase();
  const byCap=new Map();
  const isChild=new Set(Object.keys((data.catalog.links||{}).pais||{}));
  for(const it of items){
    if(it.kind==='collectible' && !it.chap_n) continue;
    if(isChild.has(it.id)) continue;
    const n=it.chap_n||8;
    if(!byCap.has(n)) byCap.set(n, []);
    byCap.get(n).push(it);
  }
  const caps=[...byCap.keys()].sort((a,b)=>a-b);
  let sel=LS.get('roteiroCap', null);
  if(sel===null || (sel!=='tudo' && !byCap.has(sel))){
    sel=caps.find(n=>n<=6 && byCap.get(n).some(it=>!it.done)) ?? caps[0];
  }
  const nav=caps.map(n=>{
    const its=byCap.get(n), d=its.filter(it=>it.done).length, pct=its.length?Math.round(100*d/its.length):0;
    const on=!query && sel===n;
    return `<button class="cap ${on?'on':''}" data-cap="${n}" aria-current="${on?'true':'false'}"><span class="cn">${esc(capShort(n))}</span><span class="cl">${esc(capLong(n, its[0]&&its[0].chapter))}</span><span class="cc">${d}/${its.length}</span><span class="cb"><i style="width:${pct}%"></i></span></button>`;
  }).join('') + `<button class="cap ${!query&&sel==='tudo'?'on':''}" data-cap="tudo"><span class="cn">Tudo</span><span class="cl">Ver tudo</span><span class="cc">${items.filter(it=>it.done).length}/${items.length}</span></button>`;
  $('#caps').innerHTML=nav;
  const show = query || sel==='tudo' ? caps : [sel];
  const body=[];
  if(query) body.push(`<p class="note">A procurar em todos os capítulos.</p>`);
  for(const n of show){
    let its=byCap.get(n);
    if(query) its=its.filter(it=>((it.title||'')+' '+(it.text||'')+' '+((it.liga&&it.liga.filhos)||[]).map(c=>{const x=itemById(c);return x?x.title:''}).join(' ')).toLowerCase().includes(query));
    const vis=todoOnly?its.filter(it=>!it.done):its;
    if((query||show.length>1) && !vis.length) continue;
    const all=byCap.get(n), d=all.filter(it=>it.done).length;
    const sid='ch-'+n;
    const empty = !vis.length ? `<p class="note">${todoOnly?'Nada por fazer neste capítulo.':'Sem itens.'}</p>` : '';
    const inner = query ? vis.map(it=>rowHTML(it,query)).join('')+empty : chapterBody(n, all, vis, query, empty);
    body.push(`<section class="sec" id="${sid}"><div class="sh capsh"><h2>${esc(chName(n, all[0]&&all[0].chapter))}</h2><span class="ct">${d}/${all.length}</span></div><div class="sbody">${inner}</div></section>`);
  }
  $('#list').innerHTML=body.join('')||'<p class="note">Sem resultados.</p>';
  if(window.Mapa && Mapa.decorate) try{ Mapa.decorate(); }catch(e){}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('#caps .cap'); if(!b) return;
  const v=b.dataset.cap; LS.set('roteiroCap', v==='tudo'?'tudo':Number(v));
  const q=$('#q'); if(q&&q.value){ q.value=''; }
  renderRoteiro(); window.scrollTo({top:0});
});

function renderMais(){
  const cats=(cem&&cem.categorias)||[];
  const nota=(cem&&cem.nota)||'Os números das categorias são os oficiais dos 100%. A app ainda não mede todas.';
  let g='';
  if(guias.length){
    g=`<article class="card"><h2>Guias do SubscribeForTacos</h2><p class="meta">Vídeos bons para o panorama (capítulos, dinheiro, definições). Compilações não substituem o vídeo do item exacto — esse fica em cada ficha, com instante quando o há.</p>
      ${guias.map(v=>embedVideo({kind:'yt',id:v.id,url:v.url,canal:v.canal,titulo:v.titulo})+`<p class="note">${esc(v.quando||'')}</p>`).join('')}
    </article>`;
  }
  const amigo=`<article class="card"><h2>Passar a um amigo (iPad ou iPhone)</h2>
    <p>A forma mais simples, sem contas novas e sem pagar, é instalar esta página no ecrã principal (Safari → Partilhar → Adicionar ao ecrã principal). Funciona offline depois da primeira visita.</p>
    <p>Os vistos do amigo ficam só neste aparelho, separados dos teus, se abrires a app com o modo local. No teu Mac, os vistos continuam ligados à checklist do Obsidian.</p>
    <p class="note">Uma app na App Store ou no TestFlight exige conta de programador (99 USD/ano) e o teu ok. Nada foi publicado.</p>
    <div class="row-btns">
      <button class="btn ghost" id="modo-local">Usar vistos só neste aparelho</button>
      ${window.GTA6_STATIC?'':'<button class="btn ghost" id="modo-servidor">Voltar aos teus vistos (Mac)</button>'}
    </div>
    <p class="note" id="modo-estado">Modo actual: ${MODO==='local'?'só neste aparelho':'servidor (os teus vistos)'}</p>
  </article>`;
  $('#view-mais').innerHTML = `<article class="card"><h2>O que falta para os 100%</h2><p class="meta">${esc(nota)}</p><ul class="cem">${cats.map(c=>`<li><span>${esc(c.n)}</span><span>${c.alvo}${c.de?' de '+c.de:''}${c.unidade?' '+c.unidade:''}</span></li>`).join('')}</ul></article>${g}${amigo}`;
}

function setView(name, focus){
  if(name==='coleccoes'){ LS.set('roteiroCap',7); name='roteiro'; }
  view=name;
  $$('#tabbar button').forEach(b=>b.setAttribute('aria-current', b.dataset.view===name?'page':null));
  $$('.view').forEach(v=>v.classList.toggle('on', v.id==='view-'+name));
  tab = name==='roteiro'?'todo':name;
  window.tab=tab;
  if(name==='mapa'){ if(window.Mapa) Mapa.open(focus); }
  else { if(window.Mapa) Mapa.close(); }
  if(name==='agora') renderAgora();
  if(name==='roteiro') renderRoteiro();
  if(name==='mais') renderMais();
}

function applyLocalDone(){
  if(MODO!=='local') return;
  const local=LS.get('vistosLocais', {});
  for(const it of allItems()){
    if(it.id in local) it.done=!!local[it.id];
    for(const p of it.peers||[]) if(p.id in local) it.done=!!local[p.id];
  }
}

/* Ligações roteiro <-> colecções (igual ao cascade_plan do servidor): pai = E dos filhos. */
function cascadePlan(start, done){
  const L=(data&&data.catalog&&data.catalog.links)||{}, fil=L.filhos||{}, pais=L.pais||{};
  const st={}; for(const it of allItems()) st[it.id]=!!it.done;
  const plan=[[start,!!done]], q=[start]; st[start]=!!done;
  const setv=(c,v)=>{ if(st[c]===undefined||st[c]===v) return; st[c]=v; plan.push([c,v]); q.push(c); };
  while(q.length){
    const n=q.shift(), d=st[n];
    if(d){
      for(const c of fil[n]||[]) setv(c,true);
      for(const pa of pais[n]||[]) if((fil[pa]||[]).every(x=>st[x])) setv(pa,true);
    }else{
      for(const c of fil[n]||[]) setv(c,false);
      for(const pa of pais[n]||[]) setv(pa,false);
    }
  }
  return plan;
}

async function toggleDone(id, done){
  const it=itemById(id);
  if(!it) return;
  if(MODO==='local'){
    const local=LS.get('vistosLocais', {});
    for(const [cid,d] of cascadePlan(it.id,done)){
      const x=itemById(cid); if(!x) continue;
      local[cid]=d;
      for(const p of x.peers||[]) local[p.id]=d;
      x.done=d;
    }
    LS.set('vistosLocais', local);
    render();
    toast(done?'Marcado neste aparelho.':'Por fazer neste aparelho.');
    return;
  }
  pending[id]=true;
  render();
  try{
    const r=await fetch('api/toggle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,done})});
    const j=await r.json();
    if(!r.ok) throw new Error(j.error||r.status);
    if(j.catalog) data.catalog=j.catalog;
    else {
      const x=itemById(id); if(x) x.done=done;
      for(const p of (it.peers||[])){ const y=itemById(p.id); if(y) y.done=done; }
    }
    // refresh catalog if present
    if(!j.catalog) await refreshCatalog();
  }catch(e){
    toast('Não deu para gravar o visto ('+e.message+')');
  }
  delete pending[id];
  render();
}

async function refreshCatalog(){
  const r=await fetch('api/checklist',{cache:'no-store'});
  const j=await r.json();
  if(!r.ok) throw new Error(j.error||r.status);
  data=j;
  applyLocalDone();
}

function render(){
  const items=allItems();
  const done=items.filter(it=>it.done).length;
  const tot=items.length||1;
  $('#gring').innerHTML=ringHTML(done, tot);
  const cap=currentChapter(items);
  const nxt=nextMain(items);
  const nxtT = nxt && typeof Missoes!=='undefined' ? Missoes.parsed(nxt).title : (nxt&&nxt.title)||'';
  $('#sub').textContent = nxt ? `Cap. ${cap} · a seguir: ${nxtT}` : `Cap. ${cap} · ${done}/${items.length} na app`;
  $('#todo').setAttribute('aria-pressed', todoOnly);
  if(view==='agora') renderAgora();
  if(view==='roteiro') renderRoteiro();
  if(view==='mais') renderMais();
}
window.render=render;
window.GTA6={setView,extraOf,itemById,allItems};
window.load=async function(){ try{ await refreshCatalog(); }catch(e){} render(); };

function onListClick(e){
  const pb=e.target.closest('[data-perd]');
  if(pb){ const k='perd-'+pb.dataset.perd; LS.set(k, !LS.get(k,false)); render(); return; }
  const go=e.target.closest('[data-go]');
  if(go){ setView(go.dataset.go); return; }
  const open=e.target.closest('[data-open]');
  if(open){
    openIds.add(open.dataset.open);
    setView('roteiro');
    setTimeout(()=>{ const el=document.querySelector('.it[data-id="'+open.dataset.open+'"]'); if(el) el.scrollIntoView({block:'center'}); }, 50);
    return;
  }
  const md=e.target.closest('[data-done]');
  if(md){
    const it=itemById(md.dataset.done);
    if(it) toggleDone(it.id, !it.done);
    return;
  }
  const box=e.target.closest('.box');
  const itel=e.target.closest('.it');
  if(box && itel){
    e.preventDefault();
    toggleDone(itel.dataset.id, itel.getAttribute('aria-checked')!=='true');
    return;
  }
  const ttl=e.target.closest('.ttl');
  if(ttl && itel){
    if(openIds.has(itel.dataset.id)) openIds.delete(itel.dataset.id); else openIds.add(itel.dataset.id);
    render();
  }
  const sh=e.target.closest('.sh[data-sid]');
  if(sh && sh.dataset.sid){
    const sid=sh.dataset.sid;
    const cur=LS.get('fecha-'+sid, false);
    LS.set('fecha-'+sid, !cur);
    render();
  }
}

$('#list').addEventListener('click', onListClick);
$('#view-agora').addEventListener('click', onListClick);
$('#view-mais').addEventListener('click', e=>{
  if(e.target.id==='modo-local'){ LS.set('modo','local'); location.search='?modo=local'; }
  if(e.target.id==='modo-servidor'){ LS.set('modo','servidor'); location.search='?modo=servidor'; }
  onListClick(e);
});
$('#todo').onclick=()=>{ todoOnly=!todoOnly; LS.set('soPorFazer', todoOnly); render(); };
let qT=0;$('#q').addEventListener('input',()=>{ clearTimeout(qT); qT=setTimeout(()=>{ if(view==='roteiro') renderRoteiro(); },160); });
$('#tabbar').addEventListener('click', e=>{
  const b=e.target.closest('button[data-view]');
  if(!b) return;
  setView(b.dataset.view);
});

function setSync(ok, txt){
  $('#sync').classList.toggle('off', !ok);
  $('#synctxt').textContent=txt;
}

async function boot(){
  try{
    setSync(true, 'A carregar…');
    const [a,b,c,d]=await Promise.allSettled([
      fetch('api/checklist',{cache:'no-store'}).then(r=>r.json()),
      fetch('api/itens',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
      fetch('api/guias',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
      fetch('api/videos',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
    ]);
    if(a.status!=='fulfilled') throw a.reason||new Error('checklist');
    data=a.value;
    applyLocalDone();
    if(b.status==='fulfilled' && b.value){
      const raw=b.value.itens||b.value;
      if(Array.isArray(raw)) itensExtra=Object.fromEntries(raw.map(x=>[x.id,x]));
      else if(raw && typeof raw==='object') itensExtra=raw;
      cem=b.value.cem_por_cento||cem;
    }
    if(c.status==='fulfilled' && c.value) guias=c.value.guias||c.value||[];
    if(d.status==='fulfilled' && d.value) videosMeta=d.value.videos||d.value||{};
    const mv=document.getElementById('mapa'); if(mv && mv.parentElement.id!=='view-mapa') $('#view-mapa').appendChild(mv);
    setSync(true, MODO==='local'?'Neste aparelho':'Ligado');
    const hash=(location.hash||'').replace('#','');
    setView(['agora','roteiro','mapa','coleccoes','mais'].includes(hash)?hash:'agora');
    render();
  }catch(e){
    setSync(false, 'Sem ligação');
    $('#sub').textContent='Não consegui carregar a lista.';
    toast('Falha a carregar: '+e.message);
  }
}
boot();
})();
