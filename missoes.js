// Apresentação das missões: título fechado; ao tocar abre vídeos, passos numerados e loot/extras.
// Só lê o texto que vem dos .md (não muda os dados).
(function(G){
const SRC_W=/PowerPyx|AskNPC|GameWith|\bVice\b|GTA Addict|NerdsChalk|Games Wiki|GTA6Heists|\bIGN\b|Polygon|KeenGamer|Notebook|Sportskeeda|Game ?Rant|Eurogamer|Dexerto|Fandom|ALLGTA|Rockstar Intel|Push Square|GTA6\.md/;
const MUST_RE=/⚠\uFE0F?\s*PERD[ÍI]VEL|imperd[íi]vel|missable|só nesta missão|sem volta/i;
const ABBR=/^(dr|sr|sra|cap|av|st|mr|mrs|n\.º|vs|etc|nº)$/i;
const ytId=u=>{const m=String(u).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);return m?m[1]:null};
const ttInfo=u=>{const m=String(u).match(/tiktok\.com\/@[^/\s]+\/video\/(\d+)/);if(m)return {kind:'tt',id:m[1],url:u};const s=String(u).match(/(?:vm\.tiktok\.com|tiktok\.com\/t)\/([A-Za-z0-9]+)/);return s?{kind:'tt-short',id:s[1],url:u}:null};
function protect(s){const keep=[];s=s.replace(/\((?:[^()]|\([^()]*\))*\)|«[^»]*»/g,m=>{keep.push(m);return '\u0001'+(keep.length-1)+'\u0002'});
 return [s,t=>t.replace(/\u0001(\d+)\u0002/g,(_,i)=>keep[+i])]}
function splitTop(s,re){const [p,un]=protect(s);return p.split(re).map(x=>un(x).trim()).filter(Boolean)}
function sentences(s){const [p,un]=protect(s);const out=[];let last=0;const re=/([.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÀÃÕÇ«"0-9])/g;let m;
 while((m=re.exec(p))){const w=(p.slice(last,m.index).match(/(\S+)$/)||[,''])[1];if(ABBR.test(w))continue;
  if(/[0-9]$/.test(p.slice(0,m.index))&&/^[0-9]/.test(p.slice(re.lastIndex)))continue;
  out.push(p.slice(last,m.index+1));last=re.lastIndex}
 out.push(p.slice(last));return out.map(x=>un(x).trim()).filter(Boolean)}
function stripSrc(s){return s.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g,m=>{const inner=m.trim().slice(1,-1);
  return SRC_W.test(inner.replace(/Vice City/g,''))&&!/[\d$%]/.test(inner)?'':m}).replace(/(?:^|\s)Fontes?:[^.]*(\.|$)/g,'').trim()}
const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const trimEnd=s=>s.replace(/[\s.;,]+$/,'');
function classify(t){
 let m;
 if(/^Troféu:\s*sem registo/i.test(t))return {skip:true};
 if((m=t.match(/^Troféus?:\s*(.*)$/i)))return {k:'Troféu',c:'trofeu',v:m[1]};
 let rec=false;if((m=t.match(/^Recompensa:\s*(.*)$/i))){t=cap(m[1]);rec=true}
 if(/^(Fazer já|Não se perde|Qualquer altura|Podes acabar|Começar no Cap|Depois do (1\.º|primeiro) dia$)/i.test(t))return {k:'Quando',c:'quando',v:t};
 if((m=t.match(/^Opini[ãa]o:\s*(.*)$/i)))return {k:'Opinião',c:'dica',v:m[1]};
 if(/^⚖/.test(t))return {k:'Atenção',c:'aviso',v:t.replace(/^⚖\uFE0F?\s*/,'')};
 if((m=t.match(/^(Nota|Atenção|Aviso):?\s+(.*)$/i)))return {k:cap(m[1].toLowerCase()),c:'aviso',v:m[2]};
 if(/\bbloqueia\b/i.test(t)&&!/desbloqueia/i.test(t))return {k:'Bloqueia',c:'bloqueia',v:t};
 if(/troféu/i.test(t))return {k:'Troféu',c:'trofeu',v:t};
 if(/\d\s?%/.test(t))return {k:'Progresso',c:'progresso',v:t};
 if(/\$/.test(t))return {k:'Dinheiro',c:'dinheiro',v:t};
 if(/^compra\b/i.test(t))return {k:'Comprar',c:'comprar',v:t};
 if(/desbloqueia|^abrem?\s/i.test(t))return {k:'Desbloqueia',c:'desbloqueia',v:t};
 if(/c[óo]digos?\s+\d/i.test(t))return {k:'Código',c:'codigo',v:t};
 return rec?{k:'Loot',c:'loot',v:t}:null}
function stepsFrom(str){ // "1) a 2) b 3) c" -> [a,b,c], só com numeração seguida
 const marks=[];let n=1;const re=/(?:^|\s)(\d{1,2})\)\s+/g;let m;
 while((m=re.exec(str))){if(+m[1]===n){marks.push([m.index,re.lastIndex]);n++}}
 return marks.map((x,i)=>trimEnd(str.slice(x[1],i+1<marks.length?marks[i+1][0]:str.length).trim())).filter(Boolean)}
function links(s,videos){
 const add=(u,sp)=>{const id=ytId(u);if(id){if(!videos.some(v=>v.id===id))videos.push({url:u,id,kind:'yt',sp:!!sp});return true}
  const tt=ttInfo(u);if(tt){if(!videos.some(v=>v.id===tt.id||v.url===tt.url))videos.push({url:tt.url,id:tt.id,kind:tt.kind,sp:!!sp});return true}return false};
 s=s.replace(/\s*\(\s*\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)(\s*⚠\s*spoilers)?\s*\)/gi,(m,l,u,sp)=>add(u,sp)?'':' ('+l+')');
 return s.replace(/\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g,(m,l,u)=>add(u,false)?'':l);
}
const SEP=/\s+[—·]\s+/;
function parseItem(it){
 const videos=[];
 let s=links(it.text,videos);
 const tips=(it.tips||[]).map(t=>links(t.replace(/^💡\s*/,''),videos));
 const must=MUST_RE.test(it.text+' '+(it.tips||[]).join(' '));
 s=stripSrc(s.replace(/\s*·?\s*⚠\uFE0F?\s*PERD[ÍI]VEL\b/gi,'').replace(/\s*⚠\s*spoilers/gi,''));
 s=s.replace(/^\s*Opcional\s*·\s*/i,'');
 let title,rest;const b=s.match(/^\*\*(.+?)\*\*\s*(.*)$/);
 if(b){title=b[1];rest=b[2]}else{
  const [p,un]=protect(s);let i=p.length;
  for(const re of [/\s—\s/,/\s·\s/,/(?:^|\s)1\)\s/]){const k=p.search(re);if(k>=0&&k<i)i=k}
  let j=i;const mm=p.slice(i).match(/^\s·\s#[^—·]*/);if(mm)j=i+mm[0].length;
  title=un(p.slice(0,j));rest=un(p.slice(j))}
 title=title.replace(/\s*\(v[íi]deo:\s*sem registo\)/gi,'').replace(/[:\s]+$/,'').trim();
 if(title.length>70){const [p,un]=protect(title);const k=p.indexOf(': ');if(k>8){rest=un(p.slice(k+2))+(rest?' · '+rest:'');title=un(p.slice(0,k))}}
 rest=rest.replace(/^\s*[—·:]\s*/,'').trim();
 let steps=[],lead=[],info=[];
 const [pr,unr]=protect(rest);const k1=pr.search(/(?:^|\s)1\)\s/);
 let pre=rest;
 if(k1>=0){pre=unr(pr.slice(0,k1));steps=stepsFrom(pr.slice(k1)).map(unr);
  if(!steps.length)pre=rest;
  else if(pre.trim()&&!/[—·]\s*$/.test(pre)){const segs=splitTop(pre,SEP),last=segs.pop()||'';pre=segs.join(' · ');
   if(/^Loot:/i.test(last))info.push(last);else if(/^Zona\b/i.test(last)||/:$/.test(last))lead.push(last.replace(/:$/,''));else info.push(last)}}
 info=splitTop(pre,SEP).concat(info);
 for(const t0 of tips){const t=stripSrc(t0);const [tp,unt]=protect(t);const k=tp.search(/(?:^|\s)1\)\s/);const st=k>=0?stepsFrom(tp.slice(k)).map(unt):[];
  if(st.length&&!steps.length){steps=st;if(tp.slice(0,k).trim())info.push(unt(tp.slice(0,k)).trim())}else info.push(t)}
 const extras=[],instr=[];
 for(const seg of info){
  const lm=seg.match(/^(?:Loot|Recompensa):\s*(.*)$/i);
  if(lm){for(const x of splitTop(lm[1],/\s*;\s*|,\s+/)){const v=cap(trimEnd(x));if(!v)continue;const c=classify(v)||{k:'Loot',c:'loot',v};if(c.skip)continue;c.v=cap(c.v);extras.push(c)}continue}
  for(const sen of sentences(seg))for(const part of splitTop(sen,/\s*;\s+|\s+→\s+/)){const v=cap(trimEnd(part));if(!v)continue;
   const c=classify(v);if(c&&c.skip)continue;if(c){c.v=cap(trimEnd(c.v));extras.push(c)}else instr.push(v)}
 }
 if(steps.length)for(const v of instr)extras.push({k:'Dica',c:'dica',v});else steps=instr;
 return {title:title||it.text,must,videos,steps,lead,extras}
}
const memo=new Map();
function parsed(it){const key=it.id+'\n'+it.text+'\n'+(it.tips||[]).join('\n');let p=memo.get(it.id);if(!p||p.key!==key){p={key,v:parseItem(it)};memo.set(it.id,p)}return p.v}
const hasDet=P=>!!(P.videos.length||P.steps.length||P.extras.length);
G.Missoes={parseItem,parsed,hasDet,ytId,ttInfo};
if(typeof module!=='undefined')module.exports=G.Missoes;
})(typeof window!=='undefined'?window:globalThis);
