// invest.js: Investment Watchlist (added by Money). A dedicated list of LEGO sets and minifigs the collector is
// interested in as investments. It lives inside the Wishlists tab behind a "Wishlists | Investments" switch, so the
// bottom tab bar stays at 5 buttons. Loads after wishlists.js.
// Storage: its own localStorage key 'studInvestWatch' {v:1,items:[{iid,kind:'set'|'fig',id,name,buy,sell,note,links:[{url,label}],added,manual}]}.
// Isolation: this file only ever WRITES 'studInvestWatch'. It reads the catalog (SETS, FIGNAMES, figIds) and the cached
// BrickLink / BrickEconomy prices (studBLPrices, studBEValues, studBEFile) read-only. It never touches brickOwned,
// brickExtras, studCollBase, studCollEdits, studCollSources, studUserValues, studMissing, studParts, studBuilds,
// studSnapshots, studWishlists, or anything the score / achievement calculators read.
// Backed up by backup.js (KEYS) and synced by account.js (SYNC). Older backups without it restore fine.
(function(){
'use strict';
const LS='studInvestWatch',VIEW='studInvestView';
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};
const nid=()=>'iw_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const toast=m=>{try{if(window.StudCollEdit&&StudCollEdit.toast)return StudCollEdit.toast(m);}catch(e){}};

function money(v){
  if(v==null||!isFinite(v))return '';
  let cur='USD';try{const m=J('studMeta',null);if(m&&/^[A-Z]{3}$/.test(m.cur||''))cur=m.cur;}catch(e){}
  try{if(typeof window.money==='function')return window.money(v,cur);}catch(e){}
  try{return new Intl.NumberFormat('en-US',{style:'currency',currency:cur,minimumFractionDigits:2,maximumFractionDigits:2}).format(v);}catch(e){return v.toFixed(2)+' '+cur;}
}
function price(x){ // '' -> null, invalid -> undefined
  if(x==null)return null;const s=String(x).replace(/[$,\s]/g,'');if(!s)return null;
  const n=Number(s);if(!isFinite(n)||n<0||n>1e7)return undefined;return Math.round(n*100)/100;
}
const HOST_LABELS={'ebay.com':'eBay','bricklink.com':'BrickLink','facebook.com':'Facebook','mercari.com':'Mercari','whatnot.com':'Whatnot','offerup.com':'OfferUp','walmart.com':'Walmart','target.com':'Target','amazon.com':'Amazon','lego.com':'LEGO.com','brickeconomy.com':'BrickEconomy','stockx.com':'StockX','etsy.com':'Etsy','shopgoodwill.com':'ShopGoodwill','hibid.com':'HiBid'};
function cleanUrl(raw){
  let s=String(raw||'').trim();if(!s)return null;
  if(!/^https?:\/\//i.test(s)){
    if(/^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(s))s='https://'+s;
    else return undefined;
  }
  try{
    const u=new URL(s);
    if(u.protocol!=='http:'&&u.protocol!=='https:')return undefined;
    if(!u.hostname||!u.hostname.includes('.'))return undefined;
    return u.href.slice(0,600);
  }catch(e){return undefined;}
}
function defaultLinkLabel(url){
  try{
    const host=new URL(url).hostname.replace(/^www\./i,'').toLowerCase();
    for(const k of Object.keys(HOST_LABELS))if(host===k||host.endsWith('.'+k))return HOST_LABELS[k];
    return host.slice(0,40);
  }catch(e){return 'Source link';}
}
function normLinks(arr){
  if(!Array.isArray(arr))return [];
  const out=[],seen=new Set();
  for(const x of arr){
    if(out.length>=8)break;
    const raw=typeof x==='string'?x:(x&&x.url);
    const url=cleanUrl(raw);if(!url||seen.has(url))continue;
    seen.add(url);
    const lbl=typeof x==='object'&&x&&x.label?String(x.label).trim().slice(0,60):'';
    out.push({url,label:lbl||defaultLinkLabel(url)});
  }
  return out;
}
function normItem(it){
  if(!it||typeof it!=='object')return null;
  const kind=it.kind==='fig'?'fig':it.kind==='set'?'set':null;if(!kind)return null;
  const id=String(it.id||'').trim().slice(0,40);if(!id)return null;
  const b=price(it.buy),s=price(it.sell);
  return {iid:String(it.iid||nid()),kind,id,name:String(it.name||id).slice(0,160),buy:b===undefined?null:b,sell:s===undefined?null:s,
    note:String(it.note||'').slice(0,240),links:normLinks(it.links),added:+it.added||Date.now(),manual:!!it.manual};
}
function load(){
  const o=J(LS,null);if(!o||typeof o!=='object')return {v:1,items:[]};
  const seen=new Set(),items=[];
  (Array.isArray(o.items)?o.items:[]).forEach(x=>{const n=normItem(x);if(!n)return;const k=n.kind+'|'+n.id.toLowerCase();if(seen.has(k))return;seen.add(k);items.push(n);});
  return {v:1,items};
}
let DATA=load();
function save(){try{localStorage.setItem(LS,JSON.stringify(DATA));}catch(e){toast('This browser would not save the Investment Watchlist (storage full or blocked).');}}
const snap=()=>JSON.parse(JSON.stringify(DATA));

// ---------- catalog (read-only) ----------
let SIDX=null,FIDX=null;
function setIdx(){if(!SIDX&&typeof SETS!=='undefined')SIDX=Object.keys(SETS).map(k=>[k,k.toLowerCase(),String(SETS[k][0]).toLowerCase()]);return SIDX||[];}
function blOf(fid){
  try{if(typeof figIds==='function'){const r=figIds(fid);return r&&r.bl?String(r.bl):null;}}catch(e){}
  try{if(typeof FIGIDS==='undefined')return null;const raw=FIGIDS[String(fid).slice(4)];if(!raw)return null;const s=String(raw),i=s.indexOf(',');const bl=i<0?s:s.slice(0,i);return bl||null;}catch(e){return null;}
}
function figIdx(){if(!FIDX&&typeof FIGNAMES!=='undefined')FIDX=Object.keys(FIGNAMES).map(k=>{const bl=blOf(k);return [k,k.toLowerCase(),String(FIGNAMES[k]).toLowerCase(),bl?bl.toLowerCase():''];});return FIDX||[];}
function searchSets(q){
  q=q.trim().toLowerCase();if(!q)return [];if(q.length<2&&!/^\d/.test(q))return [];
  const toks=q.split(/\s+/).filter(Boolean),out=[],num=/^[0-9a-z]+(-\d+)?$/.test(q);
  for(const [k,kl,nm] of setIdx()){let s=-1;
    if(num&&(kl===q||kl===q+'-1'))s=0;else if(num&&kl.startsWith(q))s=1+(kl.length-q.length)/100;
    else if(toks.every(t=>nm.includes(t)||kl.startsWith(t)))s=2+(nm.startsWith(toks[0])?0:0.5);
    if(s>=0)out.push([s,k]);}
  out.sort((a,b)=>a[0]-b[0]||(a[0]>=2?(+SETS[b[1]][3]||0)-(+SETS[a[1]][3]||0):0)||(SETS[b[1]][1]-SETS[a[1]][1])||a[1].localeCompare(b[1],undefined,{numeric:true}));
  return out.slice(0,30).map(x=>x[1]);
}
function searchFigs(q){
  q=q.trim().toLowerCase();if(q.length<2)return [];
  const toks=q.split(/\s+/).filter(Boolean),out=[],qn=q.replace(/^fig-?/,'');
  for(const [k,kl,nm,bll] of figIdx()){let s=-1;
    if(kl===q||kl==='fig-'+qn||bll===q)s=0;else if((bll&&bll.startsWith(q))||(kl.startsWith('fig-'+qn)&&/^\d+$/.test(qn)))s=1;
    else if(toks.every(t=>nm.includes(t)))s=2+(nm.startsWith(toks[0])?0:0.5);
    if(s>=0)out.push([s,k]);}
  out.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1]));
  return out.slice(0,30).map(x=>x[1]);
}
// Exact lookup by ID. Returns {kind,id,name,manual:false} or null.
function lookupId(kind,raw){
  const s=String(raw||'').trim();if(!s)return null;
  try{
    if(kind==='set'){
      if(typeof SETS==='undefined')return null;
      for(const c of [s,s+'-1',s.toLowerCase(),s.toLowerCase()+'-1'])if(SETS[c])return {kind,id:c,name:SETS[c][0]||c,manual:false};
      return null;
    }
    if(typeof FIGNAMES==='undefined')return null;
    const low=s.toLowerCase();
    if(FIGNAMES[low])return {kind,id:low,name:FIGNAMES[low],manual:false};
    if(/^\d{6}$/.test(s)&&FIGNAMES['fig-'+s])return {kind,id:'fig-'+s,name:FIGNAMES['fig-'+s],manual:false};
    if(typeof figIds==='function'){const r=figIds(s);if(r&&r.fig&&FIGNAMES[r.fig]&&(String(r.bl||'').toLowerCase()===low||String(r.bo||'')===s))return {kind,id:r.fig,name:FIGNAMES[r.fig],manual:false};}
    const hit=figIdx().find(x=>x[3]&&x[3]===low);if(hit)return {kind,id:hit[0],name:FIGNAMES[hit[0]],manual:false};
  }catch(e){}
  return null;
}
function imgOf(it){
  if(it.kind==='set')return 'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(/-\d+$/.test(it.id)?it.id:it.id+'-1')+'.jpg';
  const bl=blOf(it.id);
  if(bl)return 'https://img.bricklink.com/ItemImage/MN/0/'+encodeURIComponent(bl)+'.png';
  return /^fig-/i.test(it.id)?'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(it.id)+'.jpg':'https://img.bricklink.com/ItemImage/MN/0/'+encodeURIComponent(it.id)+'.png';
}
function idLabel(it){
  if(it.kind==='set')return '#'+String(it.id).replace(/-\d+$/,'');
  const bl=blOf(it.id);return bl&&bl!==it.id?bl+' / '+it.id:it.id;
}

// ---------- market price lookup & display (never affects owned collection or portfolio totals) ----------
const pending=new Set();
const pkey=it=>(it.kind||'set')+':'+String(it.id||'');
function market(it){
  const bare=String(it.id).replace(/-\d+$/,'');
  const keys=it.kind==='fig'?['fig:'+it.id,'fig:'+(blOf(it.id)||'')]:[it.id,bare+'-1',bare];
  const P=J('studBLPrices',null);
  if(P&&typeof P==='object')for(const k of keys){const o=k&&P[k];if(!o)continue;
    const nv=o.N&&+o.N.v>0?+o.N.v:null,uv=o.U&&+o.U.v>0?+o.U.v:null;
    if(nv||uv){
      const label=nv&&uv?(money(nv)+' new · '+money(uv)+' used'):(nv?money(nv)+' new':money(uv)+' used');
      return {v:nv||uv,nv,uv,label,src:'BrickLink 6m sold'};
    }
  }
  const V=J('studBEValues',null);
  if(V&&typeof V==='object')for(const k of keys){const r=k&&V[k];if(r&&+r.v>0)return {v:+r.v,label:money(+r.v),src:'BrickEconomy'};}
  const F=J('studBEFile',null);
  if(F&&typeof F==='object'){
    const bag=it.kind==='fig'?(F.figs||{}):(F.sets||{});
    for(const k of keys.concat(it.kind==='fig'?[it.id]:[])){const e=k&&bag[k];if(!e)continue;
      const v=+e.vn||(+e.vq?+e.v/+e.vq:0)||+e.vu;if(v>0)return {v,label:money(v),src:(F.col||'BrickEconomy')+' file'};}
  }
  return null;
}
async function fetchPrices(list,force){
  if(!window.StudBL||typeof StudBL.fetchItems!=='function'||!StudBL.connected||!StudBL.connected())return {ok:false,reason:'not_connected'};
  const items=(list||[]).filter(it=>it&&it.id&&!pending.has(pkey(it)));
  if(!items.length)return {ok:true,good:0};
  items.forEach(it=>pending.add(pkey(it)));
  paint();
  let res={ok:false};
  try{res=await StudBL.fetchItems(items,force);}finally{items.forEach(it=>pending.delete(pkey(it)));paint();}
  return res;
}

// ---------- view state ----------
let view='wish',filter='all',sort='recent';
try{view=sessionStorage.getItem(VIEW)==='invest'?'invest':'wish';}catch(e){}
function hashIsInvest(){try{return decodeURIComponent((location.hash||'').slice(1))==='invest';}catch(e){return false;}}
if(hashIsInvest())view='invest';
function setView(v){view=v==='invest'?'invest':'wish';try{sessionStorage.setItem(VIEW,view);}catch(e){}applyView();}

function mount(){
  const tab=document.getElementById('tab-wish'),box=document.getElementById('wishbox');if(!tab||!box)return;
  if(!document.getElementById('iw-seg')){
    const seg=document.createElement('div');seg.id='iw-seg';seg.className='iw-seg';seg.setAttribute('role','tablist');seg.setAttribute('aria-label','Wishlists or Investment Watchlist');
    seg.innerHTML='<button type="button" role="tab" data-iw-view="wish" aria-controls="wishbox">Wishlists</button><button type="button" role="tab" data-iw-view="invest" aria-controls="invest">Investments</button>';
    tab.insertBefore(seg,box);
    seg.querySelectorAll('[data-iw-view]').forEach(b=>b.onclick=()=>setView(b.getAttribute('data-iw-view')));
  }
  if(!document.getElementById('invest')){const d=document.createElement('div');d.id='invest';d.hidden=true;tab.appendChild(d);}
  applyView();
}
function applyView(){
  const box=document.getElementById('wishbox'),inv=document.getElementById('invest'),seg=document.getElementById('iw-seg');if(!box||!inv)return;
  const on=view==='invest';
  box.hidden=on;inv.hidden=!on;
  if(seg)seg.querySelectorAll('[data-iw-view]').forEach(b=>{const s=b.getAttribute('data-iw-view')===view;b.setAttribute('aria-selected',s?'true':'false');});
  if(on)paint();
}

// ---------- potential ROI (watchlist-only, never touches owned collection) ----------
function calcROI(it,m){
  if(it.buy==null||!(it.buy>0))return null;
  let exit=null,basis='';
  if(it.sell!=null&&it.sell>0){exit=it.sell;basis='vs target sell';}
  else if(m&&m.v>0){
    exit=m.v;
    basis=m.nv?'vs BL new':(m.uv?'vs BL used':'vs market');
  }
  if(exit==null)return null;
  const profit=Math.round((exit-it.buy)*100)/100;
  const pct=(profit/it.buy)*100;
  return {exit,profit,pct,basis};
}
function fmtPct(p){
  const r=Math.abs(p)>=100?Math.round(p):Math.round(p*10)/10;
  return (r>0?'+':'')+r+'%';
}
function fmtSignedMoney(v){
  return (v>0?'+':v<0?'-':'')+money(Math.abs(v));
}

// ---------- rendering ----------
function sorted(items){
  const a=items.slice();
  if(sort==='name')a.sort((x,y)=>String(x.name).localeCompare(String(y.name),undefined,{sensitivity:'base'})||x.id.localeCompare(y.id,undefined,{numeric:true}));
  else if(sort==='buy')a.sort((x,y)=>(x.buy==null)-(y.buy==null)||(x.buy||0)-(y.buy||0)||y.added-x.added);
  else if(sort==='sell')a.sort((x,y)=>(x.sell==null)-(y.sell==null)||(y.sell||0)-(x.sell||0)||y.added-x.added);
  else if(sort==='roi')a.sort((x,y)=>{
    const rx=calcROI(x,market(x)),ry=calcROI(y,market(y));
    return (rx==null)-(ry==null)||((ry?ry.pct:0)-(rx?rx.pct:0))||y.added-x.added;
  });
  else a.sort((x,y)=>y.added-x.added);
  return a;
}
const fmtDate=t=>{try{return new Date(t).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});}catch(e){return '';}};
function paint(){
  const inv=document.getElementById('invest');if(!inv)return;
  const all=DATA.items,sets=all.filter(x=>x.kind==='set').length,figs=all.filter(x=>x.kind==='fig').length;
  const withBuy=all.filter(x=>x.buy!=null),budget=withBuy.reduce((s,x)=>s+x.buy,0);
  let roiBuy=0,roiProfit=0,roiCount=0;
  all.forEach(x=>{const r=calcROI(x,market(x));if(r){roiBuy+=x.buy;roiProfit+=r.profit;roiCount++;}});
  const shown=sorted(all.filter(x=>filter==='all'||x.kind===filter));
  const chip=(v,l)=>'<button type="button" class="iw-chip'+(filter===v?' on':'')+'" data-iw-filter="'+v+'" aria-pressed="'+(filter===v)+'">'+l+'</button>';
  const rows=shown.map(it=>{
    const m=market(it);
    const roi=calcROI(it,m);
    const bits=[];
    bits.push('<span><small>Target buy</small><b>'+(it.buy!=null?H(money(it.buy)):'<i>none</i>')+'</b></span>');
    bits.push('<span><small>Target sell</small><b>'+(it.sell!=null?H(money(it.sell)):'<i>none</i>')+'</b></span>');
    const busy=pending.has(pkey(it));
    const blOn=!!(window.StudBL&&StudBL.connected&&StudBL.connected());
    const mTxt=busy?'<i>Looking up…</i>':(m?H(m.label):'<i>'+(blOn?'not looked up yet':'connect BrickLink')+'</i>');
    bits.push('<span class="iw-mkt"><small>Market price</small><b>'+mTxt+'</b>'+(m&&!busy?'<small class="iw-src">'+H(m.src)+'</small>':'')+'</span>');
    if(roi){
      const cls=roi.profit>=0?'iw-roi-pos':'iw-roi-neg';
      bits.push('<span class="iw-roi"><small>Potential ROI</small><b class="'+cls+'">'+H(fmtPct(roi.pct))+'</b><small class="'+cls+'">'+H(fmtSignedMoney(roi.profit))+' · '+H(roi.basis)+'</small></span>');
    }else{
      const hint=it.buy==null||!(it.buy>0)?'set target buy':'needs price';
      bits.push('<span class="iw-roi"><small>Potential ROI</small><b><i>'+hint+'</i></b></span>');
    }
    const links=(it.links&&it.links.length)?'<div class="iw-links">'+it.links.map(l=>'<a class="iw-link" href="'+H(l.url)+'" target="_blank" rel="noopener noreferrer">'+H(l.label||defaultLinkLabel(l.url))+'</a>').join('')+'</div>':'';
    return '<li class="iw-it" data-iw-iid="'+H(it.iid)+'">'
      +'<span class="iw-im"><img alt="" loading="lazy" src="'+H(imgOf(it))+'" onerror="this.style.visibility=\'hidden\'"></span>'
      +'<div class="iw-tx"><b>'+H(it.name)+'</b><small>'+(it.kind==='fig'?'Minifig':'Set')+' / '+H(idLabel(it))+(it.manual?' / manual entry':'')+' / added '+H(fmtDate(it.added))+'</small>'
      +'<div class="iw-px">'+bits.join('')+'</div>'
      +(it.note?'<p class="iw-note">'+H(it.note)+'</p>':'')
      +links
      +'<div class="iw-acts"><button type="button" class="iw-btn" data-iw-edit="'+H(it.iid)+'">Edit</button><button type="button" class="iw-rm" data-iw-rm="'+H(it.iid)+'" aria-label="Remove '+H(it.name)+' from the Investment Watchlist">Remove</button></div>'
      +'</div></li>';
  }).join('');
  const empty=all.length?'<p class="iw-empty">No '+(filter==='fig'?'minifigs':'sets')+' on your Investment Watchlist yet.</p>'
    :'<p class="iw-empty">Nothing on your Investment Watchlist yet. Add a set or minifig you are watching as an investment. Watched items are never added to your collection.</p>';
  inv.innerHTML='<header class="iw-head"><h2>Investment Watchlist</h2><p class="muted">Sets and minifigs you are watching as investments. This list is kept separate from your collection: it never changes your collection counts, scores, achievements, or owned collection value.</p></header>'
    +'<div class="iw-sum" aria-label="Investment Watchlist summary (not part of your owned collection)">'
    +'<span><small>Watched sets</small><b data-iw-nsets>'+sets+'</b></span>'
    +'<span><small>Watched minifigs</small><b data-iw-nfigs>'+figs+'</b></span>'
    +'<span><small>Target buy total</small><b data-iw-budget>'+(withBuy.length?H(money(budget)):'none')+'</b></span>'
    +'<span><small>Potential ROI</small><b data-iw-roi class="'+(roiCount?(roiProfit>=0?'iw-roi-pos':'iw-roi-neg'):'')+'">'+(roiCount?H(fmtPct((roiProfit/roiBuy)*100)+' ('+fmtSignedMoney(roiProfit)+')'):'none')+'</b></span>'
    +'<p class="iw-sumnote">Watchlist only. Not counted in your owned collection or its value.</p></div>'
    +'<div class="iw-tools"><button type="button" class="iw-btn iw-add" data-iw-add="set">Add a set</button><button type="button" class="iw-btn iw-add" data-iw-add="fig">Add a minifig</button>'+(all.length?'<button type="button" class="iw-btn" data-iw-refresh>Refresh prices</button>':'')+'</div>'
    +'<div class="iw-ctl"><div class="iw-filters" role="group" aria-label="Show">'+chip('all','All')+chip('set','Sets')+chip('fig','Minifigs')+'</div>'
    +'<label class="iw-sort">Sort <select data-iw-sort aria-label="Sort the Investment Watchlist">'
    +[['recent','Recently added'],['roi','Potential ROI (high to low)'],['name','Name'],['buy','Target buy (low to high)'],['sell','Target sell (high to low)']].map(o=>'<option value="'+o[0]+'"'+(sort===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')
    +'</select></label></div>'
    +(rows?'<ul class="iw-ul">'+rows+'</ul>':empty);
  bind(inv);
}
function bind(inv){
  inv.querySelectorAll('[data-iw-add]').forEach(b=>b.onclick=()=>openAdd(b.getAttribute('data-iw-add')));
  const rb=inv.querySelector('[data-iw-refresh]');
  if(rb)rb.onclick=async()=>{const r=await fetchPrices(DATA.items,true);if(r.reason==='not_connected')toast('Connect your BrickLink keys on the Value tab to look up market prices.');else if(r.reason==='budget')toast('Today’s BrickLink lookup limit is used up.');else if(r.ok)toast(r.good?'Updated '+r.good+' market price'+(r.good===1?'':'s'):'Market prices are up to date.');};
  inv.querySelectorAll('[data-iw-filter]').forEach(b=>b.onclick=()=>{filter=b.getAttribute('data-iw-filter');paint();});
  const s=inv.querySelector('[data-iw-sort]');if(s)s.onchange=()=>{sort=s.value;paint();};
  inv.querySelectorAll('[data-iw-edit]').forEach(b=>b.onclick=()=>openEdit(b.getAttribute('data-iw-edit')));
  inv.querySelectorAll('[data-iw-rm]').forEach(b=>b.onclick=()=>remove(b.getAttribute('data-iw-rm')));
}

// ---------- sheets ----------
function sheet(label,inner){
  closeSheet();
  const bg=document.createElement('div');bg.className='modalbg no-swipe iw-bg';bg.id='iw-bg';
  bg.innerHTML='<div class="modal iw-sheet" role="dialog" aria-modal="true" aria-label="'+H(label)+'"><button type="button" class="mclose iw-close" aria-label="Close">X</button>'+inner+'</div>';
  bg.onclick=e=>{if(e.target===bg)closeSheet();};
  bg.querySelector('.iw-close').onclick=closeSheet;
  bg._esc=e=>{if(e.key==='Escape')closeSheet();};document.addEventListener('keydown',bg._esc);
  document.body.appendChild(bg);document.body.classList.add('ss-popup-open');return bg;
}
function closeSheet(){const bg=document.getElementById('iw-bg');if(!bg)return;document.removeEventListener('keydown',bg._esc);bg.remove();if(!document.querySelector('.modalbg'))document.body.classList.remove('ss-popup-open');}
function ask(title,body,goLabel,onGo){
  if(window.StudParts&&StudParts.showAsk)return StudParts.showAsk(title,body,goLabel,true,onGo);
  const bg=document.createElement('div');bg.className='pl-askbg';
  bg.innerHTML='<div class="pl-ask" role="dialog" aria-modal="true"><h2>'+H(title)+'</h2><p>'+H(body)+'</p><div class="pl-ask-go"><button type="button" class="pl-btn iw-yes">'+H(goLabel)+'</button><button type="button" class="pl-btn iw-no">Cancel</button></div></div>';
  document.body.appendChild(bg);bg.querySelector('.iw-yes').onclick=()=>{bg.remove();onGo();};bg.querySelector('.iw-no').onclick=()=>bg.remove();
}
function undo(msg,fn){
  if(window.StudParts&&StudParts.showUndo)return StudParts.showUndo(msg,fn);
  toast(msg);
}

const fieldsHTML=it=>'<div class="iw-fields">'
  +'<label>Target buy price (optional)<input type="text" inputmode="decimal" data-iw-buy maxlength="12" value="'+(it&&it.buy!=null?H(it.buy):'')+'" placeholder="e.g. 120"></label>'
  +'<label>Target sell / exit price (optional)<input type="text" inputmode="decimal" data-iw-sell maxlength="12" value="'+(it&&it.sell!=null?H(it.sell):'')+'" placeholder="e.g. 200"></label>'
  +'<label class="iw-wide">Note or thesis (optional)<input type="text" data-iw-note maxlength="240" value="'+H(it&&it.note||'')+'" placeholder="Why you are watching it"></label>'
  +'<div class="iw-wide iw-lbox"><span class="iw-lhead">Source links (optional)</span>'
  +'<div class="iw-llist" data-iw-llist></div>'
  +'<div class="iw-ladd">'
  +'<input type="url" inputmode="url" data-iw-lurl maxlength="600" placeholder="https://... (eBay, auction, listing)" aria-label="Source link URL">'
  +'<input type="text" data-iw-llbl maxlength="60" placeholder="Label (optional)" aria-label="Source link label">'
  +'<button type="button" class="iw-btn iw-ghost iw-lbtn" data-iw-ladd>Add link</button>'
  +'</div></div></div>';
function bindLinkEditor(root,initial,errEl){
  const list=normLinks(initial);
  root._iwLinks=list;
  const box=root.querySelector('[data-iw-llist]'),uIn=root.querySelector('[data-iw-lurl]'),lIn=root.querySelector('[data-iw-llbl]'),addBtn=root.querySelector('[data-iw-ladd]');
  function draw(){
    if(!box)return;
    box.innerHTML=list.map((l,i)=>'<div class="iw-lrow"><a href="'+H(l.url)+'" target="_blank" rel="noopener noreferrer">'+H(l.label)+'</a><button type="button" class="iw-lrm" data-iw-lrm="'+i+'" aria-label="Remove link '+H(l.label)+'">Remove</button></div>').join('');
    box.querySelectorAll('[data-iw-lrm]').forEach(b=>b.onclick=()=>{list.splice(+b.dataset.iwLrm,1);draw();});
  }
  function pushTyped(){
    const raw=(uIn&&uIn.value||'').trim();if(!raw)return {ok:true};
    const url=cleanUrl(raw);
    if(!url)return {err:'Enter a valid web link starting with https:// or a domain like ebay.com/...'};
    if(list.length>=8)return {err:'You can save up to 8 source links per item.'};
    const lbl=(lIn&&lIn.value||'').trim().slice(0,60)||defaultLinkLabel(url);
    if(!list.some(x=>x.url===url))list.push({url,label:lbl});
    if(uIn)uIn.value='';if(lIn)lIn.value='';
    draw();return {ok:true};
  }
  root._iwPushLink=pushTyped;
  if(addBtn)addBtn.onclick=()=>{const r=pushTyped();if(r.err&&errEl){errEl.textContent=r.err;errEl.hidden=false;}else if(errEl){errEl.hidden=true;}};
  if(uIn)uIn.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(addBtn)addBtn.click();}};
  if(lIn)lIn.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(addBtn)addBtn.click();}};
  draw();
}
function readFields(bg){
  const buy=price(bg.querySelector('[data-iw-buy]').value),sell=price(bg.querySelector('[data-iw-sell]').value);
  if(buy===undefined||sell===undefined)return {err:'Enter prices as numbers, like 120 or 89.99.'};
  if(typeof bg._iwPushLink==='function'){const lr=bg._iwPushLink();if(lr.err)return {err:lr.err};}
  const links=normLinks(bg._iwLinks||[]);
  return {buy,sell,note:bg.querySelector('[data-iw-note]').value.trim().slice(0,240),links};
}
const findSame=(kind,id)=>DATA.items.find(x=>x.kind===kind&&x.id.toLowerCase()===String(id).toLowerCase())||null;

function openAdd(kind){
  kind=kind==='fig'?'fig':'set';
  const bg=sheet('Add to Investment Watchlist','<h2 class="iw-sh">Add to Investment Watchlist</h2>'
    +'<p class="muted small">Search the catalog by number or name. Adding here never adds it to your collection.</p>'
    +'<div class="iw-kinds" role="group" aria-label="Set or minifig"><button type="button" data-iw-k="set">Set</button><button type="button" data-iw-k="fig">Minifig</button></div>'
    +'<input type="search" class="iw-in" data-iw-q autocomplete="off" enterkeyhint="search" aria-label="Search the catalog">'
    +'<div class="iw-res" aria-live="polite"></div><div class="iw-pick" hidden></div><p class="iw-err" role="alert" hidden></p>');
  const q=bg.querySelector('[data-iw-q]'),res=bg.querySelector('.iw-res'),pick=bg.querySelector('.iw-pick'),err=bg.querySelector('.iw-err');
  const setKind=k=>{kind=k;bg.querySelectorAll('[data-iw-k]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.iwK===k?'true':'false'));
    q.placeholder=k==='set'?'Set number or name, e.g. 75192 or Millennium Falcon':'Fig number or name, e.g. sw0001 or Luke Skywalker';pick.hidden=true;res.hidden=false;run();};
  bg.querySelectorAll('[data-iw-k]').forEach(x=>x.onclick=()=>{setKind(x.dataset.iwK);q.focus();});
  let tm=0;q.oninput=()=>{clearTimeout(tm);tm=setTimeout(run,120);};
  q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const ex=lookupId(kind,q.value);if(ex)return choose(ex);const f=res.querySelector('[data-iw-id]');if(f)f.click();}};
  function run(){
    const v=q.value.trim();err.hidden=true;
    if(!v){res.innerHTML='<p class="iw-empty">Type a '+(kind==='set'?'set number or name':'fig number or name')+'.</p>';return;}
    const ids=kind==='set'?searchSets(v):searchFigs(v);
    let html=ids.map(id=>{
      const name=kind==='set'?SETS[id][0]:FIGNAMES[id];
      const sub=kind==='set'?'#'+id.replace(/-\d+$/,'')+(SETS[id][1]?' / '+SETS[id][1]:''):idLabel({kind,id});
      const had=findSame(kind,id);
      return '<button type="button" class="iw-row" data-iw-id="'+H(id)+'"><img loading="lazy" alt="" src="'+H(imgOf({kind,id}))+'" onerror="this.style.visibility=\'hidden\'"><span><b>'+H(name)+'</b><small>'+H(sub)+(had?' / already watched':'')+'</small></span></button>';
    }).join('');
    const exact=lookupId(kind,v);
    if(!exact&&/^[0-9A-Za-z][0-9A-Za-z._-]{0,29}$/.test(v)){
      html+='<div class="iw-manual"><p class="muted small">Not in the catalog? Add <b>'+H(v)+'</b> by ID with your own name.</p><button type="button" class="iw-btn" data-iw-manual="'+H(v)+'">Add '+H(v)+' manually</button></div>';
    }
    res.innerHTML=html||'<p class="iw-empty">No '+(kind==='set'?'sets':'minifigs')+' match "'+H(v)+'".</p>';
    res.querySelectorAll('[data-iw-id]').forEach(r=>r.onclick=()=>{const id=r.dataset.iwId;choose({kind,id,name:kind==='set'?SETS[id][0]:FIGNAMES[id],manual:false});});
    const mb=res.querySelector('[data-iw-manual]');
    if(mb)mb.onclick=()=>choose({kind,id:kind==='fig'?mb.dataset.iwManual.toLowerCase():mb.dataset.iwManual,name:'',manual:true});
  }
  function choose(c){
    const had=findSame(c.kind,c.id);
    res.hidden=true;pick.hidden=false;err.hidden=true;
    pick.innerHTML='<div class="iw-chosen"><img alt="" src="'+H(imgOf(c))+'" onerror="this.style.visibility=\'hidden\'"><div><b>'+H(c.name||c.id)+'</b><small>'+(c.kind==='fig'?'Minifig':'Set')+' / '+H(idLabel(c))+(c.manual?' / manual entry':'')+'</small></div></div>'
      +(c.manual?'<label class="iw-mlab">Name<input type="text" class="iw-in" data-iw-mname maxlength="160" placeholder="Name of this '+(c.kind==='fig'?'minifig':'set')+'"></label>':'')
      +(had?'<p class="iw-warn">This is already on your Investment Watchlist. Saving updates its targets and note.</p>':'')
      +fieldsHTML(had)
      +'<div class="iw-go"><button type="button" class="iw-btn iw-add" data-iw-save>'+(had?'Save changes':'Add to watchlist')+'</button><button type="button" class="iw-btn iw-ghost" data-iw-back>Back to results</button></div>';
    bindLinkEditor(pick,had&&had.links,err);
    pick.querySelector('[data-iw-back]').onclick=()=>{pick.hidden=true;res.hidden=false;q.focus();};
    pick.querySelector('[data-iw-save]').onclick=()=>{
      const f=readFields(pick);if(f.err){err.textContent=f.err;err.hidden=false;return;}
      let name=c.name;
      if(c.manual){const n=pick.querySelector('[data-iw-mname]').value.trim();name=n||c.id;}
      if(had){had.buy=f.buy;had.sell=f.sell;had.note=f.note;had.links=f.links;save();closeSheet();paint();toast('Updated '+had.name+' on your Investment Watchlist');return;}
      const added=normItem({iid:nid(),kind:c.kind,id:c.id,name,buy:f.buy,sell:f.sell,note:f.note,links:f.links,added:Date.now(),manual:c.manual});
      DATA.items.push(added);
      save();closeSheet();paint();toast('Added '+(name||c.id)+' to your Investment Watchlist');
      fetchPrices([added],false);
    };
    if(c.manual){const first=pick.querySelector('[data-iw-mname]');if(first)setTimeout(()=>first.focus(),30);}
  }
  setKind(kind);setTimeout(()=>q.focus(),30);
}

function openEdit(iid){
  const it=DATA.items.find(x=>x.iid===iid);if(!it)return;
  const bg=sheet('Edit watched item','<h2 class="iw-sh">Edit watched '+(it.kind==='fig'?'minifig':'set')+'</h2>'
    +'<div class="iw-chosen"><img alt="" src="'+H(imgOf(it))+'" onerror="this.style.visibility=\'hidden\'"><div><b>'+H(it.name)+'</b><small>'+(it.kind==='fig'?'Minifig':'Set')+' / '+H(idLabel(it))+' / added '+H(fmtDate(it.added))+'</small></div></div>'
    +(it.manual?'<label class="iw-mlab">Name<input type="text" class="iw-in" data-iw-mname maxlength="160" value="'+H(it.name)+'"></label>':'')
    +fieldsHTML(it)+'<p class="iw-err" role="alert" hidden></p>'
    +'<div class="iw-go"><button type="button" class="iw-btn iw-add" data-iw-save>Save</button><button type="button" class="iw-btn iw-ghost" data-iw-cancel>Cancel</button></div>');
  const err=bg.querySelector('.iw-err');
  bindLinkEditor(bg,it.links,err);
  bg.querySelector('[data-iw-cancel]').onclick=closeSheet;
  bg.querySelector('[data-iw-save]').onclick=()=>{
    const f=readFields(bg);if(f.err){err.textContent=f.err;err.hidden=false;return;}
    it.buy=f.buy;it.sell=f.sell;it.note=f.note;it.links=f.links;
    const mn=bg.querySelector('[data-iw-mname]');if(mn&&mn.value.trim())it.name=mn.value.trim().slice(0,160);
    save();closeSheet();paint();toast('Saved '+it.name);
  };
}

function remove(iid){
  const it=DATA.items.find(x=>x.iid===iid);if(!it)return;
  ask('Remove from Investment Watchlist?','Remove "'+it.name+'" from your Investment Watchlist? Your collection is not affected. You can Undo for a few seconds.','Remove',()=>{
    const before=snap(),idx=DATA.items.findIndex(x=>x.iid===iid);if(idx<0)return;
    DATA.items.splice(idx,1);save();paint();
    undo('Removed '+it.name+' from the Investment Watchlist',()=>{DATA=before;save();paint();});
  });
}

// ---------- styles (compact controls matching the Wishlists buttons) ----------
const css=document.createElement('style');
css.textContent=[
'.iw-seg{display:flex;gap:0;margin:4px 0 12px;border:2px solid #05131D;border-radius:8px;overflow:hidden;width:100%;max-width:360px}',
'.iw-seg button{flex:1;margin:0;border:0;border-radius:0;background:#1B2A34;color:#F2F3F2;font-weight:800;font-size:14px;padding:7px 12px;min-height:36px;cursor:pointer}',
'.iw-seg button[aria-selected=true]{background:#F2CD37;color:#05131D}',
'#invest{padding:0 0 24px;min-width:0}',
'#invest[hidden],#wishbox[hidden]{display:none!important}',
'.iw-head h2{margin:0 0 4px;font-size:22px}',
'.iw-head .muted{margin:0 0 10px}',
'.iw-sum{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;background:#1B2A34;border:2px solid #05131D;border-left:6px solid #F2CD37;border-radius:8px;padding:8px 10px;margin:0 0 10px}',
'.iw-sum>span{display:flex;flex-direction:column;min-width:0}',
'.iw-sum small{font-size:11px;color:#A0A8B0;font-weight:700}',
'.iw-sum b{font-size:17px;overflow-wrap:anywhere}',
'.iw-sumnote{grid-column:1/-1;margin:2px 0 0;font-size:12px;color:#F2CD37;font-weight:700}',
'.iw-tools{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}',
'.iw-btn{margin:0;background:#F2CD37;color:#05131D;border:2px solid #05131D;border-radius:6px;padding:6px 10px;font-weight:800;cursor:pointer;min-height:36px;font-size:14px;box-shadow:inset 0 2px 0 #FFE68A,inset 0 -2px 0 #A8861A}',
'.iw-btn.iw-ghost{background:#E4E5E2;box-shadow:inset 0 2px 0 #fff,inset 0 -2px 0 #B0B1AE}',
'.iw-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:0 0 10px}',
'.iw-filters{display:flex;gap:4px;flex-wrap:wrap}',
'.iw-chip{margin:0;background:#1B2A34;color:#F2F3F2;border:2px solid #05131D;border-radius:999px;padding:4px 10px;font-weight:800;cursor:pointer;min-height:32px;font-size:13px}',
'.iw-chip.on{background:#F2CD37;color:#05131D}',
'.iw-sort{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700}',
'.iw-sort select{background:#0E2230;color:#F2F3F2;border:2px solid #6C6E68;border-radius:6px;padding:4px 6px;font:inherit;font-size:13px;min-height:32px;max-width:210px}',
'.iw-ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}',
'.iw-it{display:grid;grid-template-columns:52px minmax(0,1fr);gap:8px;align-items:start;background:#1B2A34;border:2px solid #05131D;border-radius:8px;padding:8px}',
'.iw-im{width:52px;height:52px;display:flex;align-items:center;justify-content:center;background:#0A1620;border-radius:4px}',
'.iw-im img{max-width:48px;max-height:48px}',
'.iw-tx{min-width:0}',
'.iw-tx>b{display:block;font-size:14px;overflow-wrap:anywhere}',
'.iw-tx>small{display:block;color:#A0A8B0;font-size:12px}',
'.iw-px{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:6px 0 0}',
'.iw-px>span{display:flex;flex-direction:column;min-width:0;background:#0E2230;border-radius:5px;padding:3px 6px}',
'.iw-px small{font-size:10.5px;color:#A0A8B0;font-weight:700}',
'.iw-px b{font-size:13px;overflow-wrap:anywhere}',
'.iw-px i{font-style:normal;color:#8A949C;font-weight:600}',
'.iw-px .iw-src{color:#A5CA18}',
'.iw-roi-pos{color:#A5CA18!important}',
'.iw-roi-neg{color:#FF8A7A!important}',
'.iw-note{margin:6px 0 0;font-size:13px;overflow-wrap:anywhere}',
'.iw-links{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 0}',
'.iw-link{display:inline-flex;align-items:center;background:#0E2230;color:#7CC6FE;border:1.5px solid #355770;border-radius:999px;padding:3px 9px;font-size:12px;font-weight:700;text-decoration:none;max-width:100%;overflow-wrap:anywhere}',
'.iw-link:hover{background:#153247;color:#F2CD37;border-color:#F2CD37}',
'.iw-lbox{display:flex;flex-direction:column;gap:5px}',
'.iw-lhead{font-size:12.5px;font-weight:700}',
'.iw-llist{display:flex;flex-direction:column;gap:4px}',
'.iw-lrow{display:flex;align-items:center;justify-content:space-between;gap:6px;background:#0E2230;border:1.5px solid #355770;border-radius:6px;padding:4px 8px}',
'.iw-lrow a{color:#7CC6FE;font-size:12.5px;font-weight:700;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
'.iw-lrm{margin:0;background:transparent;color:#FF8A7A;border:1px solid #FF8A7A;border-radius:4px;padding:2px 7px;font-size:11.5px;font-weight:700;cursor:pointer;flex:0 0 auto}',
'.iw-ladd{display:grid;grid-template-columns:minmax(0,1fr);gap:5px}',
'.iw-lbtn{justify-self:start;min-height:32px;padding:4px 10px;font-size:13px}',
'.iw-acts{display:flex;gap:6px;margin:6px 0 0}',
'.iw-rm{margin:0;background:transparent;color:#F2F3F2;border:1.5px solid #8A949C;border-radius:5px;padding:4px 8px;font-weight:700;cursor:pointer;font-size:12px;min-height:32px}',
'.iw-empty{color:#A0A8B0}',
'.iw-sheet{max-width:520px}',
'.iw-sh{margin:0 28px 6px 0;font-size:19px}',
'.iw-kinds{display:flex;gap:6px;margin:6px 0}',
'.iw-kinds button{margin:0;background:#1B2A34;color:#F2F3F2;border:2px solid #05131D;border-radius:6px;padding:5px 12px;font-weight:800;cursor:pointer;min-height:32px}',
'.iw-kinds button[aria-pressed=true]{background:#F2CD37;color:#05131D}',
'.iw-in{width:100%;box-sizing:border-box;background:#0E2230;color:#F2F3F2;border:2px solid #6C6E68;border-radius:6px;padding:8px;font:inherit;font-size:15px}',
'.iw-res{display:flex;flex-direction:column;gap:4px;margin:8px 0 0;max-height:46vh;overflow:auto}',
'.iw-row{display:grid;grid-template-columns:40px minmax(0,1fr);gap:8px;align-items:center;text-align:left;margin:0;background:#1B2A34;color:#F2F3F2;border:2px solid #05131D;border-radius:6px;padding:5px 8px;cursor:pointer;min-height:44px}',
'.iw-row img{max-width:38px;max-height:38px}',
'.iw-row b{display:block;font-size:14px}.iw-row small{display:block;color:#A0A8B0;font-size:12px}',
'.iw-manual{margin:6px 0 0;padding:6px 0 0;border-top:1px dashed #6C6E68}',
'.iw-chosen{display:grid;grid-template-columns:56px minmax(0,1fr);gap:10px;align-items:center;margin:4px 0 8px}',
'.iw-chosen img{max-width:54px;max-height:54px}',
'.iw-chosen b{display:block}.iw-chosen small{display:block;color:#A0A8B0;font-size:12px}',
'.iw-mlab{display:block;font-size:13px;font-weight:700;margin:0 0 6px}',
'.iw-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:6px 0}',
'.iw-fields label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;font-weight:700;min-width:0}',
'.iw-fields .iw-wide{grid-column:1/-1}',
'.iw-fields input{width:100%;box-sizing:border-box;background:#0E2230;color:#F2F3F2;border:2px solid #6C6E68;border-radius:6px;padding:6px 8px;font:inherit;font-size:15px;min-height:36px}',
'.iw-go{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0}',
'.iw-err{color:#FF8A7A;font-weight:700;margin:6px 0 0}',
'.iw-warn{color:#F2CD37;font-weight:700;font-size:13px;margin:4px 0}'
].join('\n');
document.head.appendChild(css);

function ready(){
  mount();
  window.addEventListener('studscore:tab',()=>{if(hashIsInvest()&&view!=='invest')setView('invest');else applyView();});
  window.addEventListener('hashchange',()=>{if(hashIsInvest()){setView('invest');try{if(window.StudTabs&&StudTabs.showTab)StudTabs.showTab('wish',{keepScroll:true});}catch(e){}}});
  window.addEventListener('storage',e=>{if(e.key===LS){DATA=load();if(view==='invest')paint();}});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
// wishlists.js repaints #wishbox on render; keep our switch in place and the right pane visible.
if(typeof render==='function'){const _r=render;render=function(){const r=_r.apply(this,arguments);try{mount();}catch(e){}return r;};try{window.render=render;}catch(e){}}

window.StudInvest={KEY:LS,get:()=>snap(),reload:()=>{DATA=load();paint();},paint,show:()=>setView('invest'),hide:()=>setView('wish'),view:()=>view,market,calcROI,fetchPrices,lookupId,openAdd};
})();
