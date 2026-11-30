/* Versão estática (amigo): sem servidor. Vistos só neste aparelho (localStorage). */
(function(){
window.GTA6_STATIC = true;
const K='gta6.vistosLocais', KF='gta6.mapaFeitos';
const rd=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const MAP={'api/checklist':'data/checklist.json','api/itens':'data/itens.json','api/guias':'data/guias.json','api/videos':'data/videos.json','api/mapa':'data/mapa.json'};
const realFetch=window.fetch.bind(window);
let peersOf=null;
function json(obj,code){return new Response(JSON.stringify(obj),{status:code||200,headers:{'Content-Type':'application/json'}})}
function applyDone(j){
  const v=rd(K,{});
  peersOf={};
  for(const [id,it] of Object.entries(j.catalog.items)){
    const ids=[id,...(it.peers||[]).map(p=>p.id)];
    peersOf[id]=ids; for(const p of ids) peersOf[p]=ids;
    const d=ids.some(x=>v[x]===true) && !ids.some(x=>v[x]===false && x===id);
    it.done=!!ids.find(x=>x in v) ? !!v[ids.find(x=>x in v)] : false;
    for(const p of it.peers||[]) p.done=it.done;
  }
  for(const s of j.sources||[]) for(const sec of s.sections||[]) for(const i of sec.items||[]){
    const ids=peersOf[i.id]||[i.id]; const k=ids.find(x=>x in v); i.done=k?!!v[k]:false;
  }
  return j;
}
window.fetch=async function(input,init){
  const url=typeof input==='string'?input:input.url;
  const path=url.replace(location.origin,'').replace(/^\/+/,'').replace(/\?.*$/,'').replace(/^.*?(api\/)/,'$1');
  const method=(init&&init.method||'GET').toUpperCase();
  if(method==='POST' && path==='api/toggle'){
    const b=JSON.parse(init.body||'{}'); const v=rd(K,{});
    for(const id of (peersOf&&peersOf[b.id])||[b.id]) v[id]=!!b.done;
    wr(K,v); return json({id:b.id,done:!!b.done,synced:[]});
  }
  if(method==='POST' && path==='api/mapa/feito'){
    const b=JSON.parse(init.body||'{}'); const f=rd(KF,{});
    if(b.done) f[b.id]=new Date().toISOString(); else delete f[b.id];
    wr(KF,f); return json({feitos:f});
  }
  if(method==='GET' && MAP[path]){
    const r=await realFetch(MAP[path]); const j=await r.json();
    if(path==='api/checklist') return json(applyDone(j));
    if(path==='api/mapa') return json({mapa:j.mapa||j,feitos:rd(KF,{})});
    return json(j);
  }
  return realFetch(input,init);
};
})();
