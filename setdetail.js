// ---- Set / fig detail (added by Money): BrickLink + Brick Owl numbers on each minifig,
// a row of catalog link chips on each set and fig popup, and a value-over-time chart.
// Hooks the same way community.js does: wraps figMetaTxt, render, and watches the popup.
// Does not edit collection.js or lore.js. Does not change community prices.
// Fig numbers come from figids.js (Rebrickable set_mappings.csv). Missing IDs are omitted, never invented.
// Cards and All my stuff keep the plain ID line; popups turn those IDs into link chips
// (and move the bottom Rebrickable button up into the same row).
// Chart sources, first one with two or more points wins: checkpoints saved on this device
// (studSnapshots, skipped in the demo), then BrickLink prices saved by blsync.js, then ./prices.json history, then community.json.
(function(){
const E=s=>(typeof esc==='function'?esc:function(x){return String(x).replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));})(s==null?'':s);
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD=s=>{if(!s)return '';const p=String(s).split('-');return p[2]?`${MON[p[1]-1]} ${+p[2]}, ${p[0]}`:p[1]?`${MON[p[1]-1]} ${p[0]}`:p[0];};
const tOf=s=>{const p=String(s).split('-').map(Number);return Date.UTC(p[0],(p[1]||1)-1,p[2]||1);};
const money=(v,cur,whole)=>{try{return new Intl.NumberFormat('en-US',{style:'currency',currency:cur||'USD',maximumFractionDigits:whole?0:2,minimumFractionDigits:whole?0:2}).format(v);}catch(e){return (whole?Math.round(v):(+v).toFixed(2))+' '+(cur||'');}};
const isDemo=()=>{try{return !!JSON.parse(localStorage.getItem('studDemo')||'false');}catch(e){return false;}};
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};

let PRICES=null,COMM=null;

function idsOf(id){
  if(typeof figIds!=='function'||!id)return {fig:null,bl:null,bo:null};
  try{return figIds(id)||{fig:null,bl:null,bo:null};}catch(e){return {fig:null,bl:null,bo:null};}
}
// One labeled line. Only numbers we actually have.
function figIdsHTML(id){
  const rec=idsOf(id);const bits=[];
  if(rec.bl)bits.push('BrickLink '+E(rec.bl));
  if(rec.bo)bits.push('Brick Owl '+E(rec.bo));
  return bits.length?`<div class="muted figids">${bits.join(' · ')}</div>`:'';
}

// ---------- wrap figMetaTxt so cards, All my stuff, and the fig popup all show the numbers ----------
if(typeof figMetaTxt==='function'){
  const _fm=figMetaTxt;
  figMetaTxt=function(id){
    const ids=figIdsHTML(id);
    let base='';try{base=_fm.apply(this,arguments)||'';}catch(e){}
    return ids+base;
  };
}

// ---------- value history for one set or fig ----------
const FIG_SNAPS='studFigSnapshots';
const today=()=>{const d=new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
function figAliases(id){
  const out=[],seen=new Set();
  const add=k=>{if(!k)return;const s=String(k);if(seen.has(s))return;seen.add(s);out.push(s);
    const bare=s.replace(/^fig:/i,'');if(bare!==s&&!seen.has(bare)){seen.add(bare);out.push(bare);}
    const pref='fig:'+bare;if(!seen.has(pref)){seen.add(pref);out.push(pref);}};
  add(id);
  try{const r=idsOf(id.replace(/^fig:/i,''));if(r){add(r.fig);add(r.bl);add(r.bo);}}catch(e){}
  return out;
}
function snapVal(s,id){
  if(!s)return null;
  for(const k of figAliases(id)){
    if(s[k]!=null&&isFinite(+s[k]))return +s[k];
  }
  return null;
}
function dedupePts(pts){
  pts=pts.filter(p=>p&&p.v>0&&p.d).sort((a,b)=>a.t-b.t);
  const seen={},uniq=[];pts.forEach(p=>{if(seen[p.d]!=null)uniq[seen[p.d]]=p;else{seen[p.d]=uniq.length;uniq.push(p);}});
  return uniq;
}
function itemPoints(id,kind){
  if(!id)return {pts:[],src:'',cur:'USD',label:''};
  const isFig=kind==='fig'||(!kind&&(/^fig[:-]/i.test(String(id))||!(/-\d+$/.test(String(id)))));
  // 1. on-device checkpoints. collection.js snapshots sets only (it overwrites
  // today's snap with set keys). Fig unit prices are saved separately in
  // studFigSnapshots, and we also read any fig: keys that happen to be on a set snap.
  if(!isDemo()){
    const setSnaps=ld('studSnapshots',[]),figSnaps=ld(FIG_SNAPS,[]);
    const byDay={};
    const take=(rows,figOnly)=>{
      (rows||[]).forEach(x=>{
        if(!x||!x.s||!x.d)return;
        const v=isFig?snapVal(x.s,id):(x.s[id]!=null&&isFinite(+x.s[id])?+x.s[id]:null);
        if(v==null||!isFinite(v)||v<=0)return;
        const cur=x.cur||'USD';
        const prev=byDay[x.d];
        if(!prev||(figOnly&&!prev.fig))byDay[x.d]={t:tOf(x.d),d:x.d,v,cur,fig:!!figOnly};
      });
    };
    take(setSnaps,false);take(figSnaps,true);
    let pts=Object.values(byDay);
    if(isFig)pts=addTodayFig(pts,id);
    const cur=(pts[0]&&pts[0].cur)||'USD';
    const same=dedupePts(pts.filter(p=>(p.cur||'USD')===cur));
    if(same.length>=2)return {pts:same,src:'checkpoints',cur,label:'Checkpoints saved on this device, '+fmtD(same[0].d)+' to '+fmtD(same[same.length-1].d)+'.'};
  }
  // 1b. BrickLink sold averages saved on this device by blsync.js (one per day it refreshed), unit price
  if(!isDemo()&&window.StudBL&&typeof StudBL.history==='function'){
    const keys=isFig?figAliases(id).flatMap(k=>{const bare=String(k).replace(/^fig:/i,'');return ['fig:'+bare,bare];}):[id];
    let bh=[],cur='USD',seen=new Set();
    keys.forEach(key=>{
      if(seen.has(key))return;seen.add(key);
      let rows=[];try{rows=StudBL.history(key)||[];}catch(e){}
      if(rows.length>bh.length){bh=rows;try{const st=StudBL._state&&StudBL._state().P,o=st&&st[key];cur=(o&&((o.N&&o.N.cur)||(o.U&&o.U.cur)))||cur;}catch(e){}}
    });
    const pts=bh.map(p=>({t:tOf(p.d),d:p.d,v:p.v})).filter(p=>p.v>0);
    if(isFig){const more=addTodayFig(pts,id);if(more.length>pts.length)pts.splice(0,pts.length,...more);}
    if(pts.length>=2)return {pts,src:'bricklink',cur,label:'BrickLink sold averages saved on this device, '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
  }
  // 2. prices.json monthly history
  const rec=priceRec(id,isFig);
  if(rec&&Array.isArray(rec.history)&&rec.history.length){
    const cur=(PRICES&&PRICES.currency)||'USD';
    const pts=[];
    rec.history.forEach(row=>{
      if(!Array.isArray(row)||!row[0])return;
      const nv=num(row[1]),uv=num(row[2]);
      const v=nv||uv; // default sealed/new, else used — same fallback as the rest of the app
      if(v)pts.push({t:tOf(String(row[0])),d:String(row[0]),v});
    });
    if(pts.length>=2){
      const src=PRICES&&PRICES.source?PRICES.source:'price feed';
      return {pts,src:'prices',cur,label:'Monthly estimates from '+src+', '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
    }
  }
  // 3. community prices
  const ci=commItem(id,isFig);
  if(ci){
    const cur=(COMM&&COMM.currency)||'USD';
    const pick=ci.new&&Array.isArray(ci.new.history)&&ci.new.history.length>=2?ci.new:ci.used;
    const hist=(pick&&pick.history||[]).filter(h=>Array.isArray(h)&&h[1]>0&&(h[2]==null||h[2]>=3));
    const pts=hist.map(h=>({t:tOf(String(h[0])),d:String(h[0]),v:+h[1]})).sort((a,b)=>a.t-b.t);
    if(pts.length>=2){
      const src=COMM&&COMM.source?COMM.source:'StudScore community';
      return {pts,src:'community',cur,label:'Community prices from '+src+', '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
    }
  }
  return {pts:[],src:'',cur:'USD',label:''};
}
function addTodayFig(pts,id){
  if(typeof figValueOf!=='function')return pts;
  let F={};try{F=(typeof allFigs==='function'?allFigs(owned,(typeof extras!=='undefined'&&extras)||null):{})||{};}catch(e){F={};}
  let f=F[id];if(!f){for(const k of figAliases(id)){if(F[k]){f=F[k];break;}}}
  let fv=null;try{fv=figValueOf(id,f);}catch(e){}
  if(!fv||!(fv.v>0)||fv.example)return pts;
  const d=today(),cur=fv.cur||'USD';
  if(pts.some(p=>p.d===d||p.d&&String(p.d).slice(0,10)===d))return pts;
  return dedupePts(pts.concat([{t:tOf(d),d,v:+fv.v,cur}]));
}
function num(v){v=parseFloat(v);return isFinite(v)&&v>0?v:0;}
function priceRec(id,isFig){
  if(!PRICES||!id)return null;
  const keys=isFig?figAliases(id):[id,String(id).toLowerCase()];
  const S=PRICES.sets,F=PRICES.figs;
  for(const k of keys){
    if(!isFig&&S){const s=S[k]||S[String(k).toLowerCase()];if(s)return s;}
    if(F){const f=F[k]||F[String(k).toLowerCase()]||F[String(k).replace(/^fig:/i,'')];if(f)return f;}
  }
  if(!isFig&&S){const s=S[id]||S[id.toLowerCase()];if(s)return s;}
  return null;
}
function commItem(id,isFig){
  if(!COMM||!COMM.items||!id)return null;
  const it=COMM.items;
  const keys=isFig?figAliases(id):[id,String(id).toLowerCase(),String(id).replace(/-1$/,'')];
  for(const k of keys){if(it[k])return it[k];if(it[String(k).toLowerCase()])return it[String(k).toLowerCase()];}
  return it[id]||it[id.toLowerCase()]||it[String(id).replace(/-1$/,'')]||null;
}
function saveFigCheckpoints(){
  if(isDemo()||typeof figValueOf!=='function')return;
  let F={};try{F=(typeof allFigs==='function'?allFigs(owned,(typeof extras!=='undefined'&&extras)||null):{})||{};}catch(e){return;}
  const s={},d=today();let n=0,cur=null;
  for(const id in F){
    let fv=null;try{fv=figValueOf(id,F[id]);}catch(e){}
    if(!fv||!(fv.v>0)||fv.example)continue;
    if(cur&&fv.cur&&fv.cur!==cur)continue;
    if(!cur)cur=fv.cur||'USD';
    s['fig:'+id]=+fv.v.toFixed(2);n++;
  }
  if(!n)return;
  const snaps=ld(FIG_SNAPS,[]);
  const e={d,cur:cur||'USD',s};
  if(snaps.length&&snaps[snaps.length-1].d===d)snaps[snaps.length-1]=e;else snaps.push(e);
  try{localStorage.setItem(FIG_SNAPS,JSON.stringify(snaps.slice(-730)));}catch(e){}
}

function chartSVG(W,pts,cur){
  const H=W<400?160:190,pl=8,pr=W<400?48:58,pt=12,pb=22;
  if(!pts||pts.length<2)return '';
  const vals=pts.map(p=>p.v),ts=pts.map(p=>p.t);
  let t0=Math.min(...ts),t1=Math.max(...ts);if(t1===t0){t0-=15*864e5;t1+=15*864e5;}
  let y0=Math.min(...vals),y1=Math.max(...vals);const py=(y1-y0)*.12||y1*.1||1;y0=Math.max(0,y0-py);y1+=py;
  const X=t=>pl+(t-t0)/(t1-t0)*(W-pl-pr),Y=v=>pt+(1-(v-y0)/(y1-y0))*(H-pt-pb);
  let g='';
  for(let i=0;i<=3;i++){const v=y0+(y1-y0)*i/3,y=Y(v);g+=`<line x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}" stroke="#2B3D4A"/><text x="${W-pr+4}" y="${y+4}" fill="#D5D7D3" font-size="11">${E(money(v,cur,1))}</text>`;}
  const lab=d=>MON[d.getUTCMonth()]+' '+d.getUTCFullYear();
  g+=`<text x="${pl}" y="${H-6}" fill="#D5D7D3" font-size="11">${lab(new Date(t0))}</text><text x="${W-pr}" y="${H-6}" fill="#D5D7D3" font-size="11" text-anchor="end">${lab(new Date(t1))}</text>`;
  const d=pts.map((p,i)=>(i?'L':'M')+X(p.t).toFixed(1)+' '+Y(p.v).toFixed(1)).join(' ');
  g+=`<path d="${d} L${X(pts[pts.length-1].t).toFixed(1)} ${H-pb} L${X(pts[0].t).toFixed(1)} ${H-pb} Z" fill="#A5CA18" opacity=".16"/>`;
  g+=`<path d="${d}" fill="none" stroke="#A5CA18" stroke-width="2.5" stroke-linejoin="round"/>`;
  pts.forEach(p=>{g+=`<rect x="${(X(p.t)-3).toFixed(1)}" y="${(Y(p.v)-3).toFixed(1)}" width="6" height="6" rx="1" fill="#F2CD37" stroke="#05131D" stroke-width="1"/>`;});
  return `<svg class="cx-svg sd-svg no-swipe" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Value history">${g}</svg>`;
}

const EMPTY='Value history builds up as you visit. Each visit with a value for this item saves a dated checkpoint on this device.';

function historyHTML(id,kind,width){
  const M=itemPoints(id,kind);
  let h=`<h4>Value history</h4>`;
  if(M.pts.length>=2){
    h+=`<div class="sd-chart no-swipe" data-id="${E(id)}" data-kind="${E(kind||'')}">${chartSVG(width||320,M.pts,M.cur)}</div>`;
    h+=`<p class="muted small">${E(M.label)} Values are estimates, not offers.</p>`;
  }else{
    h+=`<div class="sd-empty">${EMPTY}</div>`;
  }
  return h;
}

// Catalog URLs. Verified 2026-11-24:
//   BrickLink minifig ?M=aqu026 and set ?S=75192-1
//   Brick Owl /boid/349447 redirects to the minifig page; sets have no ID map, so search/catalog?query=
//   BrickEconomy /minifig/aqu026/ and /set/75192-1/ (trailing slash required on sets)
//   Rebrickable /minifigs/fig-…/ and /sets/75192-1/ (existing site links)
function catalogItems(id,kind){
  const items=[];
  if(!id)return items;
  if(kind==='fig'){
    const rec=idsOf(id);
    const fig=rec.fig||(/^fig-/i.test(id)?id:null);
    if(rec.bl)items.push({label:'BrickLink '+rec.bl,href:'https://www.bricklink.com/v2/catalog/catalogitem.page?M='+encodeURIComponent(rec.bl)});
    if(rec.bo)items.push({label:'Brick Owl '+rec.bo,href:'https://www.brickowl.com/boid/'+encodeURIComponent(rec.bo)});
    if(rec.bl)items.push({label:'BrickEconomy',href:'https://www.brickeconomy.com/minifig/'+encodeURIComponent(rec.bl)+'/'});
    if(fig)items.push({label:'Rebrickable',href:'https://rebrickable.com/minifigs/'+encodeURIComponent(fig)+'/'});
  }else{
    const num=String(id);
    items.push({label:'BrickLink '+num,href:'https://www.bricklink.com/v2/catalog/catalogitem.page?S='+encodeURIComponent(num)});
    items.push({label:'Brick Owl '+num,href:'https://www.brickowl.com/search/catalog?query='+encodeURIComponent(num)});
    items.push({label:'BrickEconomy',href:'https://www.brickeconomy.com/set/'+encodeURIComponent(num)+'/'});
    items.push({label:'Rebrickable',href:'https://rebrickable.com/sets/'+encodeURIComponent(num)+'/'});
  }
  return items;
}
function catalogChipsHTML(id,kind){
  const items=catalogItems(id,kind);
  if(!items.length)return '';
  return `<div class="chips sd-chips">${items.map(it=>`<a class="chip sd-chip" href="${E(it.href)}" target="_blank" rel="noopener">${E(it.label)}</a>`).join('')}</div>`;
}
function removeMovedCatalogBtns(body,items){
  if(!body)return;
  const hrefs=new Set((items||[]).map(it=>(it.href||'').toLowerCase()));
  [...body.querySelectorAll('a.btn')].forEach(a=>{
    const href=(a.getAttribute('href')||'').toLowerCase();
    const t=(a.textContent||'').replace(/\s+/g,' ').trim();
    const view=/^View on (Rebrickable|BrickLink|Brick Owl|BrickEconomy)$/i.test(t);
    const match=[...hrefs].some(h=>h&&href&&(h===href||href.replace(/\/$/,'')===h.replace(/\/$/,'')));
    if(view||match)a.remove();
  });
  body.querySelectorAll('.sd-links').forEach(el=>{if(!el.querySelector('a'))el.remove();});
}
function placeChipRow(body,html){
  if(!body||!html||body.querySelector('.sd-chips'))return;
  const old=body.querySelector('.figids');
  if(old){old.insertAdjacentHTML('beforebegin',html);old.remove();return;}
  const meta=body.querySelector('.meta');
  if(meta){meta.insertAdjacentHTML('afterend',html);return;}
  body.insertAdjacentHTML('afterbegin',html);
}

function modalInfo(modal){
  if(!modal)return null;
  // Set popups have the theme banner; fig popups do not.
  if(modal.querySelector('.tbanner.mban')){
    const img=modal.querySelector('img.mimg');
    const m=img&&/\/sets\/([^/?#]+)\.jpg/i.exec(img.src);
    let id=m?decodeURIComponent(m[1]):null;
    if(!id){const sp=modal.querySelector('.meta span');if(sp){const n=sp.textContent.replace(/^#/,'').trim();id=/\-\d+$/.test(n)?n:n+'-1';}}
    return id?{kind:'set',id}:null;
  }
  const sp=modal.querySelector('.mbody .meta span');
  const img=modal.querySelector('img.mimg');
  const id=(sp&&sp.textContent.trim())||(img&&img.getAttribute('alt'))||'';
  return id?{kind:'fig',id}:null;
}

function enhanceModal(modal){
  modal=modal||document.getElementById('setmodal');
  if(!modal)return;
  const info=modalInfo(modal);if(!info)return;
  const body=modal.querySelector('.mbody');if(!body)return;
  const first=modal.dataset.sd!=='1';
  if(first){
    modal.dataset.sd='1';
    // Catalog chips near the top (after .meta). In fig popups they replace the
    // plain BrickLink / Brick Owl ID line. The bottom "View on …" button moves up into this row.
    const items=catalogItems(info.id,info.kind);
    placeChipRow(body,catalogChipsHTML(info.id,info.kind));
    removeMovedCatalogBtns(body,items);
  }
  // Chart: after the Value block (h4 + following content), or at the end of the body.
  // Re-insert if a later hook rebuilt the body and wiped the chart.
  if(!body.querySelector('.sd-chart, .sd-empty, .sd-hist')){
    const w=Math.max(260,(body.clientWidth||320)-8);
    const h4=[...body.querySelectorAll('h4')].find(x=>/^value$/i.test(x.textContent.trim()));
    const box=document.createElement('div');box.className='sd-hist';box.innerHTML=historyHTML(info.id,info.kind,w);
    if(h4){
      let n=h4.nextElementSibling,last=h4;
      while(n&&n.tagName!=='H4'&&!n.classList.contains('sd-hist')&&n.tagName!=='A'&&!n.classList.contains('ce-edit')){last=n;n=n.nextElementSibling;}
      last.insertAdjacentElement('afterend',box);
    }else{
      const edit=body.querySelector('.ce-edit');
      const btn=body.querySelector('a.btn');
      if(edit)edit.insertAdjacentElement('afterend',box);
      else if(btn)btn.insertAdjacentElement('beforebegin',box);else body.appendChild(box);
    }
  }
}

function paintChart(modal){
  const el=(modal||document).querySelector('.sd-chart');
  if(!el||!el.dataset.id)return;
  const M=itemPoints(el.dataset.id,el.dataset.kind||undefined);if(M.pts.length<2)return;
  const w=Math.max(260,(el.clientWidth||el.parentElement&&el.parentElement.clientWidth||320)-4);
  el.innerHTML=chartSVG(w,M.pts,M.cur);
}

let srcOpen=false;
function enhanceSources(){
  const h2=document.getElementById('cx-sources');
  if(!h2)return;
  let ul=h2.nextElementSibling;
  if(!(ul&&ul.tagName==='UL'))ul=h2.parentNode&&h2.parentNode.querySelector('ul.cx-note');
  if(ul&&!ul.querySelector('.sd-src')){
    const li=document.createElement('li');li.className='sd-src';
    li.innerHTML='Minifig BrickLink and Brick Owl numbers: <a href="https://rebrickable.com/downloads/" target="_blank" rel="noopener">Rebrickable</a> set_mappings.csv. A number is shown only when Rebrickable lists it.';
    const facts=[...ul.children].find(x=>/set facts/i.test(x.textContent));
    if(facts)facts.insertAdjacentElement('afterend',li);else ul.appendChild(li);
  }
  if(h2.closest('details.cx-src'))return;
  if(!ul||ul.tagName!=='UL')return;
  const box=document.createElement('details');box.className='cx-src';
  box.id='cx-sources';h2.removeAttribute('id');
  const sum=document.createElement('summary');sum.textContent='Sources and caveats';
  h2.parentNode.insertBefore(box,h2);
  box.appendChild(sum);box.appendChild(h2);box.appendChild(ul);
  box.open=!!srcOpen||location.hash==='#cx-sources';
  box.addEventListener('toggle',()=>{srcOpen=box.open;});
}

// Watch for the set/fig popup. The observer is async, so collection.js has already
// filled in the Value block (and app.js has wrapped the photo) by the time we run.
try{
  new MutationObserver(ms=>{
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1)continue;
      const modal=n.id==='setmodal'?n:n.querySelector&&n.querySelector('#setmodal');
      if(modal)requestAnimationFrame(()=>{enhanceModal(modal);requestAnimationFrame(()=>paintChart(modal));});
    }
  }).observe(document.body,{childList:true});
}catch(e){}

if(typeof openSet==='function'){
  const _open=openSet;
  openSet=function(num){
    const r=_open.apply(this,arguments);
    requestAnimationFrame(()=>{enhanceModal();requestAnimationFrame(()=>paintChart());});
    return r;
  };
}
if(typeof openFig==='function'){
  const _openF=openFig;
  openFig=function(id){
    const r=_openF.apply(this,arguments);
    requestAnimationFrame(()=>{enhanceModal();requestAnimationFrame(()=>paintChart());});
    return r;
  };
}

function afterRender(){try{saveFigCheckpoints();}catch(e){}try{enhanceSources();}catch(e){}}
window.addEventListener('DOMContentLoaded',()=>{
  if(typeof render==='function'){const _r=render;render=function(){const r=_r.apply(this,arguments);afterRender();return r;};}
  afterRender();
});

// Load optional history feeds (404 is fine; tests may inject window.STUD_PRICES / STUD_COMMUNITY).
function useP(j){if(j&&typeof j==='object'&&j.sets&&typeof j.sets==='object'){PRICES=j;return true;}return false;}
function useC(j){if(j&&typeof j==='object'&&j.items&&typeof j.items==='object'){COMM=j;return true;}return false;}
if(window.STUD_PRICES)useP(window.STUD_PRICES);
else if(/^https?:$/.test(location.protocol))fetch('prices.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(useP).catch(()=>{});
if(window.STUD_COMMUNITY)useC(window.STUD_COMMUNITY);
else if(/^https?:$/.test(location.protocol))fetch('community.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(useC).catch(()=>{});

const css=document.createElement('style');css.textContent=`
.figids{margin-top:3px;line-height:1.35}
.setinfo .figids,.modal .figids{color:#EDEEEC}
.modal .figids{margin:2px 0 8px;font-size:14px}
.cx-fn .figids{display:inline;margin:0;font-size:inherit;color:inherit}
.modal .sd-chips{margin:2px 0 10px}
.modal a.chip.sd-chip{color:#F2F3F2;text-decoration:none;display:inline-block;line-height:1.4}
.modal a.chip.sd-chip:hover,.modal a.chip.sd-chip:focus{color:#F2CD37}
.sd-hist{margin:10px 0 4px}
.sd-chart{background:#05131D;border:2px solid #6C6E68;border-radius:8px;padding:6px;margin:6px 0;touch-action:pan-y}
.sd-svg{display:block;max-width:100%}
.sd-empty{background:#05131D;border:2px dashed #6C6E68;border-radius:8px;padding:12px;font-size:14px;line-height:1.45;margin:8px 0;color:#EDEEEC}
.sd-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.sd-links .btn,.btn.sd-link{margin-top:8px}
details.cx-src{margin:16px 0 8px;background:#05131D;border:2px solid #6C6E68;border-radius:8px;padding:0;max-width:100%}
details.cx-src>summary{cursor:pointer;list-style:none;font-weight:800;color:#F2CD37;font-size:14px;letter-spacing:.2px;padding:8px 12px;display:flex;align-items:center;gap:8px}
details.cx-src>summary::-webkit-details-marker{display:none}
details.cx-src>summary::before{content:"";width:0;height:0;border-left:7px solid #F2CD37;border-top:5px solid transparent;border-bottom:5px solid transparent;transition:transform .15s;flex:0 0 auto}
details.cx-src[open]>summary::before{transform:rotate(90deg)}
details.cx-src>h2{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
details.cx-src ul.cx-note{margin:0;padding:8px 12px 12px;border-top:1px solid #2B3D4A}
details.cx-src[open]{border-color:#F2CD37}
`;document.head.appendChild(css);

if(typeof window!=='undefined')window.StudDetail={figIds:idsOf,figIdsHTML,catalogItems,catalogChipsHTML,itemPoints,enhanceModal,historyHTML,modalInfo,usePrices:useP,useCommunity:useC,figAliases,saveFigCheckpoints};
})();
