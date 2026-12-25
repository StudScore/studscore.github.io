// wishlists.js: Wishlists tab, live Missing parts and Missing figs lists,
// add-to-wishlist hooks (sets, figs, parts), catalog Add a set / Add a minifig, and
// set-popup Instructions links. Stored in localStorage studWishlists
// (user lists only; auto lists are built live and are not written into backups).
// Included in backups (backup.js KEYS) and Start-fresh (FRESH.all.keys).
// Does not edit collection.js or lore.js. Does not re-host or proxy LEGO PDFs.
(function(){
'use strict';
const LS='studWishlists';
const AUTO='missing-parts';
const AUTO_FIGS='missing-figs';
const UNDO_MS=8000;
let preferList=null;
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function nid(p){return (p||'wl')+'_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function empty(){return {v:1,lists:[],order:[],autoGroup:'set',autoFigGroup:'set'};}
function load(){
  try{
    const o=JSON.parse(localStorage.getItem(LS)||'null');
    if(!o||typeof o!=='object')return empty();
    const lists=Array.isArray(o.lists)?o.lists.map(normList).filter(Boolean):[];
    const seen=new Set();const order=[];
    (Array.isArray(o.order)?o.order:[]).concat(lists.map(l=>l.id)).forEach(id=>{
      if(id&&id!==AUTO&&!seen.has(id)&&lists.some(l=>l.id===id)){seen.add(id);order.push(id);}
    });
    const autoGroup=/^(set|theme|none)$/.test(o.autoGroup)?o.autoGroup:'set';
    const autoFigGroup=/^(set|theme|none)$/.test(o.autoFigGroup)?o.autoFigGroup:'set';
    return {v:1,lists,order,autoGroup,autoFigGroup};
  }catch(e){return empty();}
}
function normList(l){
  if(!l||typeof l!=='object'||!l.id||l.id===AUTO||l.id===AUTO_FIGS||l.auto)return null;
  const items=Array.isArray(l.items)?l.items.map(normItem).filter(Boolean):[];
  return {id:String(l.id),name:String(l.name||'Wishlist').slice(0,80),group:/^(set|theme|none)$/.test(l.group)?l.group:'set',items,created:+l.created||Date.now(),updated:+l.updated||Date.now()};
}
function normItem(it){
  if(!it||typeof it!=='object')return null;
  const kind=it.kind==='fig'?'fig':it.kind==='set'?'set':'part';
  const id=String(it.id||it.no||'').trim();if(!id)return null;
  const qty=Math.max(1,parseInt(it.qty,10)||1);
  return {iid:String(it.iid||nid('it')),kind,id,name:String(it.name||id).slice(0,160),color:kind==='part'?String(it.color||''):'',colorId:kind==='part'?(it.colorId==null?'':String(it.colorId)):'',rgb:kind==='part'?String(it.rgb||''):'',img:String(it.img||''),qty,note:String(it.note||'').slice(0,240),from:String(it.from||'')};
}
function save(){try{localStorage.setItem(LS,JSON.stringify(DATA));}catch(e){}}
let DATA=load();
let sel=AUTO,missRows=[],missFigRows=[],missLoading=false,missErr='',undoT=0,undoFn=null,undoEl=null;
function isAuto(id){return id===AUTO||id===AUTO_FIGS;}
function wishOpen(){const t=document.getElementById('tab-wish');return !!(t&&!t.hidden);}

function listById(id){return DATA.lists.find(l=>l.id===id)||null;}
function setNameOf(num){
  try{if(typeof SETS!=='undefined'&&SETS[num]&&SETS[num][0])return SETS[num][0];}catch(e){}
  return String(num||'');
}
function themeOfSet(num){
  try{if(typeof setTheme==='function'){const t=setTheme(num);if(t)return t;}}catch(e){}
  try{if(typeof SETS!=='undefined'&&SETS[num]&&typeof THEMES!=='undefined'){const t=THEMES[SETS[num][2]];if(t)return t[0];}}catch(e){}
  return '';
}
function figThemeOf(id){
  try{
    const figs=typeof allFigs==='function'?allFigs(typeof owned!=='undefined'?owned:{},typeof extras!=='undefined'?extras:null):{};
    if(figs[id]&&figs[id].theme)return figs[id].theme;
  }catch(e){}
  return '';
}
function condOf(kind,id){
  try{if(typeof curCond==='function')return curCond(kind,id)||'';}catch(e){}
  return '';
}
function itemTheme(it){
  if(it.kind==='set')return themeOfSet(it.id)||'Other';
  if(it.from)return themeOfSet(it.from)||'Other';
  if(it.kind==='fig')return figThemeOf(it.id)||'Other';
  return 'Other';
}
function itemSet(it){
  if(it.kind==='set')return it.id;
  return it.from||'';
}
function itemImg(it){
  if(it.img)return it.img;
  if(it.kind==='set')return 'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(it.id)+'.jpg';
  if(it.kind==='fig'){
    try{if(typeof figImg==='function')return figImg(it.id);}catch(e){}
    return /^fig-/i.test(it.id)?'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(it.id)+'.jpg':'https://img.bricklink.com/ItemImage/MN/0/'+encodeURIComponent(it.id)+'.png';
  }
  return '';
}
function itemLabel(it){
  if(it.kind==='set')return (it.name||setNameOf(it.id)||it.id)+' · #'+String(it.id).replace(/-\d+$/,'');
  if(it.kind==='fig')return (it.name||it.id)+' · '+it.id;
  return (it.name||it.id)+(it.color?' · '+it.color:'')+' · '+it.id;
}

function ask(title,body,goLabel,destructive,onGo){
  if(window.StudParts&&StudParts.showAsk)return StudParts.showAsk(title,body,goLabel,destructive,onGo);
  const bg=document.createElement('div');bg.id='pl-ask';bg.className='pl-askbg';
  bg.innerHTML=`<div class="pl-ask" role="dialog" aria-modal="true" aria-labelledby="pl-ask-t"><h2 id="pl-ask-t">${H(title)}</h2><p>${H(body)}</p><div class="pl-ask-go"><button type="button" class="pl-btn pl-ask-yes${destructive?' pl-ask-clr':''}">${H(goLabel)}</button><button type="button" class="pl-btn pl-ask-no">Cancel</button></div></div>`;
  document.body.appendChild(bg);
  const yes=()=>{bg.remove();onGo();},no=()=>bg.remove();
  bg.querySelector('.pl-ask-yes').onclick=yes;bg.querySelector('.pl-ask-no').onclick=no;
  bg.addEventListener('click',e=>{if(e.target===bg)no();});
}
function showUndo(msg,fn){
  if(window.StudParts&&StudParts.showUndo)return StudParts.showUndo(msg,fn);
  clearTimeout(undoT);if(undoEl)undoEl.remove();
  undoFn=fn;
  const b=document.createElement('div');b.id='pl-undo';b.className='pl-undo';b.setAttribute('role','status');
  b.innerHTML=`<span>${H(msg)}</span><button type="button" class="pl-btn pl-undo-btn">Undo</button>`;
  document.body.appendChild(b);undoEl=b;
  b.querySelector('.pl-undo-btn').onclick=()=>{clearTimeout(undoT);b.remove();undoEl=null;const f=undoFn;undoFn=null;if(f)f();};
  undoT=setTimeout(()=>{if(undoEl)undoEl.remove();undoEl=null;undoFn=null;},UNDO_MS);
}

function createList(name,items){
  const l={id:nid('wl'),name:String(name||'Wishlist').trim().slice(0,80)||'Wishlist',group:'set',items:(items||[]).map(normItem).filter(Boolean),created:Date.now(),updated:Date.now()};
  DATA.lists.push(l);DATA.order.push(l.id);save();return l;
}
function renameList(id,name){
  const l=listById(id);if(!l)return;
  l.name=String(name||l.name).trim().slice(0,80)||l.name;l.updated=Date.now();save();
}
function moveList(id,dir){
  const o=DATA.order,i=o.indexOf(id);if(i<0)return;
  const j=i+dir;if(j<0||j>=o.length)return;
  o.splice(i,1);o.splice(j,0,id);save();
}
function snapshot(){return JSON.parse(JSON.stringify(DATA));}
function restore(s){DATA=s;save();paint();}

function deleteList(id){
  const l=listById(id);if(!l)return;
  ask('Delete this wishlist?','This removes “'+l.name+'” and every item on it. You can Undo for a few seconds.','Delete',true,()=>{
    const snap=snapshot();
    DATA.lists=DATA.lists.filter(x=>x.id!==id);
    DATA.order=DATA.order.filter(x=>x!==id);
    if(sel===id)sel=AUTO;
    save();paint();
    showUndo('Wishlist deleted',()=>restore(snap));
  });
}


// ---------- market price lookup & display for sets/minifigs (read-only cache; never affects owned totals) ----------
const wlPending=new Set();
const wlPKey=it=>(it.kind||'set')+':'+String(it.id||'');
function wlMoney(v){try{return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);}catch(e){return '$'+Number(v).toFixed(2);}}
function wlBlOf(id){try{if(typeof figIds==='function'){const r=figIds(id);if(r&&r.bl)return String(r.bl);}}catch(e){}return null;}
function wlMarket(it){
  if(!it||(it.kind!=='set'&&it.kind!=='fig'))return null;
  const bare=String(it.id||'').replace(/-\d+$/,'');
  const keys=it.kind==='fig'?['fig:'+it.id,'fig:'+(wlBlOf(it.id)||'')]:[it.id,bare+'-1',bare];
  let P=null;try{P=JSON.parse(localStorage.getItem('studBLPrices')||'null');}catch(e){}
  if(P&&typeof P==='object')for(const k of keys){const o=k&&P[k];if(!o)continue;
    const nv=o.N&&+o.N.v>0?+o.N.v:null,uv=o.U&&+o.U.v>0?+o.U.v:null;
    if(nv||uv){
      const label=nv&&uv?(wlMoney(nv)+' new · '+wlMoney(uv)+' used'):(nv?wlMoney(nv)+' new':wlMoney(uv)+' used');
      return {v:nv||uv,label,src:'BrickLink'};
    }
  }
  let V=null;try{V=JSON.parse(localStorage.getItem('studBEValues')||'null');}catch(e){}
  if(V&&typeof V==='object')for(const k of keys){const r=k&&V[k];if(r&&+r.v>0)return {v:+r.v,label:wlMoney(+r.v),src:'BrickEconomy'};}
  let F=null;try{F=JSON.parse(localStorage.getItem('studBEFile')||'null');}catch(e){}
  if(F&&typeof F==='object'){
    const bag=it.kind==='fig'?(F.figs||{}):(F.sets||{});
    for(const k of keys.concat(it.kind==='fig'?[it.id]:[])){const e=k&&bag[k];if(!e)continue;
      const v=+e.vn||(+e.vq?+e.v/+e.vq:0)||+e.vu;if(v>0)return {v,label:wlMoney(v),src:F.col||'BrickEconomy'};}
  }
  return null;
}
async function wlFetchPrices(items,force){
  if(!window.StudBL||typeof StudBL.fetchItems!=='function'||!StudBL.connected||!StudBL.connected())return {ok:false,reason:'not_connected'};
  const todo=(items||[]).filter(it=>it&&(it.kind==='set'||it.kind==='fig')&&it.id&&!wlPending.has(wlPKey(it)));
  if(!todo.length)return {ok:true,good:0};
  todo.forEach(it=>wlPending.add(wlPKey(it)));
  paint(true);
  let res={ok:false};
  try{res=await StudBL.fetchItems(todo,force);}finally{todo.forEach(it=>wlPending.delete(wlPKey(it)));paint(true);}
  return res;
}

function addItems(listId,items){
  const l=listById(listId);if(!l)return null;
  items=(items||[]).map(normItem).filter(Boolean);
  for(const it of items){
    const ex=l.items.find(x=>x.kind===it.kind&&x.id===it.id&&(x.color||'')===(it.color||'')&&(x.from||'')===(it.from||''));
    if(ex){ex.qty+=it.qty;if(it.note&&!ex.note)ex.note=it.note;}
    else l.items.push(it);
  }
  l.updated=Date.now();save();
  const toFetch=items.filter(it=>it.kind==='set'||it.kind==='fig');if(toFetch.length)wlFetchPrices(toFetch,false);
  return l;
}
function setItem(listId,iid,patch){
  const l=listById(listId);if(!l)return;
  const it=l.items.find(x=>x.iid===iid);if(!it)return;
  if(patch.qty!=null)it.qty=Math.max(1,parseInt(patch.qty,10)||1);
  if(patch.note!=null)it.note=String(patch.note).slice(0,240);
  l.updated=Date.now();save();
}
function removeItems(listId,iids,many){
  const l=listById(listId);if(!l)return;
  iids=iids.filter(id=>l.items.some(x=>x.iid===id));
  if(!iids.length)return;
  const go=()=>{
    const snap=snapshot();
    l.items=l.items.filter(x=>iids.indexOf(x.iid)<0);
    l.updated=Date.now();save();paint();
    showUndo(iids.length===1?'Item removed':iids.length+' items removed',()=>restore(snap));
  };
  if(many||iids.length>1){
    ask('Remove these items?','Remove '+iids.length+' item'+(iids.length===1?'':'s')+' from “'+l.name+'”. You can Undo for a few seconds.','Remove',true,go);
  }else go();
}

function groupMode(id){
  if(id===AUTO)return DATA.autoGroup||'set';
  if(id===AUTO_FIGS)return DATA.autoFigGroup||'set';
  return (listById(id)||{}).group||'set';
}
function setGroup(id,g){
  if(!/^(set|theme|none)$/.test(g))return;
  if(id===AUTO)DATA.autoGroup=g;
  else if(id===AUTO_FIGS)DATA.autoFigGroup=g;
  else{const l=listById(id);if(!l)return;l.group=g;l.updated=Date.now();}
  save();paint();
}

function startedMissingSets(){
  const out=[];
  if(typeof owned==='undefined'||!owned)return out;
  const P=window.StudParts;if(!P||!P.summary)return out;
  for(const k of Object.keys(owned)){
    if(!(owned[k]>0))continue;
    let s;try{s=P.summary('set',k,condOf('set',k));}catch(e){continue;}
    if(s&&(s.m|0)>0&&s.state==='missing')out.push({id:k,name:setNameOf(k),theme:themeOfSet(k),missing:s.m|0});
  }
  return out;
}
async function buildMissing(){
  const P=window.StudParts;if(!P||!P.missingLots)return [];
  const sets=startedMissingSets(),rows=[];
  for(const s of sets){
    let lots=[];try{lots=await P.missingLots('set',s.id,condOf('set',s.id));}catch(e){console.error('missingLots',s.id,e);}
    for(const L of lots){
      rows.push(normItem({kind:'part',id:L.id,name:L.name,color:L.color,colorId:L.colorId,rgb:L.rgb,img:L.img,qty:L.qty,from:s.id}));
    }
  }
  return rows.filter(Boolean);
}
let missReq=0;
async function refreshMissing(){
  if(missLoading)return;
  const req=++missReq;
  missLoading=true;paint(true);
  try{
    const rows=await buildMissing();
    if(req!==missReq)return;
    missRows=rows;missErr='';
  }catch(e){if(req===missReq)missErr='Could not load some parts lists.';console.error(e);}
  missLoading=false;if(req===missReq)paint(true);
}

function copyMissingTo(listId,name){
  const items=missRows.map(it=>({...it,iid:nid('it')}));
  if(!items.length)return null;
  let l=listId?listById(listId):null;
  if(!l)l=createList(name||('Missing parts — '+new Date().toLocaleDateString()),items);
  else addItems(l.id,items);
  sel=l.id;save();paint();return l;
}
function addMissingFigsTo(listId,name){
  // Kept for compatibility; the UI no longer offers this button. Auto Missing figs is live.
  const items=buildMissingFigs();
  if(!items.length)return {empty:true};
  let l=listId?listById(listId):null;
  if(!l)l=createList(name||('Missing figs — '+new Date().toLocaleDateString()),items);
  else addItems(l.id,items);
  sel=l.id;save();paint();return l;
}
function buildMissingFigs(){
  const F=window.StudFavs;if(!F||!F.missingFigRows)return [];
  let rows=[];try{rows=F.missingFigRows()||[];}catch(e){return [];}
  return rows.map(r=>normItem({kind:'fig',id:r.id,name:r.name||r.id,img:r.img||'',qty:Math.max(1,r.missing|0),from:r.set||''})).filter(Boolean);
}
function refreshFigMissing(){missFigRows=buildMissingFigs();return missFigRows;}
function copyMissingFigsTo(listId,name){
  const items=missFigRows.map(it=>({...it,iid:nid('it')}));
  if(!items.length)return null;
  let l=listId?listById(listId):null;
  if(!l)l=createList(name||('Missing figs — '+new Date().toLocaleDateString()),items);
  else addItems(l.id,items);
  sel=l.id;save();paint();return l;
}
function lookupSet(raw){
  const s=String(raw||'').trim();if(!s)return null;
  try{
    if(typeof SETS==='undefined'||!SETS)return null;
    const cands=[];
    if(SETS[s])cands.push(s);
    if(!/-\d+$/.test(s)){const k=s+'-1';if(SETS[k])cands.push(k);}
    const id=cands[0];if(!id)return null;
    return {id,name:SETS[id][0]||id,img:'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(id)+'.jpg'};
  }catch(e){return null;}
}
function addSetToList(listId,raw){
  const l=listById(listId);if(!l)return {err:'nolist'};
  const found=lookupSet(raw);
  if(!found)return {err:'notfound'};
  addItems(l.id,[{kind:'set',id:found.id,name:found.name,img:found.img,qty:1}]);
  paint();
  try{if(window.StudCollEdit&&StudCollEdit.toast)StudCollEdit.toast('Added '+found.name+' to “'+l.name+'”');}catch(e){}
  return {ok:true,set:found,list:l};
}
function openCatalogAdd(kind,listId){
  preferList=listId&&!isAuto(listId)?listId:null;
  try{
    if(window.StudCollEdit&&typeof StudCollEdit.openAdd==='function')StudCollEdit.openAdd(kind||'set');
    else preferList=null;
  }catch(e){preferList=null;}
}

function groupItems(items,mode){
  if(mode==='none')return [{key:'_',title:'',items:items.slice()}];
  const map=new Map();
  for(const it of items){
    let key,title;
    if(mode==='theme'){title=itemTheme(it)||'Other';key='th:'+title;}
    else{
      const sid=itemSet(it);
      if(sid){key='set:'+sid;title=(setNameOf(sid)||sid)+' · #'+String(sid).replace(/-\d+$/,'');}
      else{key='loose';title='Not from a set';}
    }
    if(!map.has(key))map.set(key,{key,title,items:[]});
    map.get(key).items.push(it);
  }
  return Array.from(map.values()).sort((a,b)=>a.title.localeCompare(b.title));
}

function goTabWish(){
  try{if(typeof showTab==='function')showTab('wish');else location.hash='wish';}catch(e){try{location.hash='wish';}catch(_){ }}
}

function promptSheet(title,body,value,goLabel,onGo){
  const bg=document.createElement('div');bg.id='wl-ask';bg.className='pl-askbg';
  bg.innerHTML=`<div class="pl-ask" role="dialog" aria-modal="true" aria-labelledby="wl-ask-t"><h2 id="wl-ask-t">${H(title)}</h2><p>${H(body)}</p>
<label class="wl-lab" for="wl-ask-in">Name</label>
<input id="wl-ask-in" class="wl-in" type="text" maxlength="80" value="${H(value||'')}">
<div class="pl-ask-go"><button type="button" class="pl-btn pl-ask-yes">${H(goLabel)}</button><button type="button" class="pl-btn pl-ask-no">Cancel</button></div></div>`;
  document.body.appendChild(bg);
  const inp=bg.querySelector('#wl-ask-in');
  const go=()=>{const v=inp.value.trim();bg.remove();if(v)onGo(v);};
  const no=()=>bg.remove();
  bg.querySelector('.pl-ask-yes').onclick=go;
  bg.querySelector('.pl-ask-no').onclick=no;
  bg.addEventListener('click',e=>{if(e.target===bg)no();});
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go();}if(e.key==='Escape')no();});
  setTimeout(()=>{inp.focus();inp.select();},30);
}

function offer(item){
  const pref=(item&&item.listId)||preferList;
  preferList=null;
  item=normItem(item);if(!item)return;
  const lists=DATA.lists.slice();
  const bg=document.createElement('div');bg.id='wl-offer';bg.className='pl-askbg';
  const opts=lists.map(l=>`<option value="${H(l.id)}"${pref&&l.id===pref?' selected':''}>${H(l.name)}</option>`).join('');
  bg.innerHTML=`<div class="pl-ask wl-offer" role="dialog" aria-modal="true" aria-labelledby="wl-off-t">
<h2 id="wl-off-t">Add to wishlist</h2>
<p>${H(itemLabel(item))}</p>
<label class="wl-lab" for="wl-off-list">Wishlist</label>
<select id="wl-off-list" class="wl-in">${opts}<option value="__new__"${lists.length?'':' selected'}>New wishlist…</option></select>
<label class="wl-lab wl-newlab" for="wl-off-name"${lists.length?' hidden':''}>New list name</label>
<input id="wl-off-name" class="wl-in wl-newlab" type="text" maxlength="80" value="Wishlist" ${lists.length?'hidden':''}>
<label class="wl-lab" for="wl-off-qty">Quantity</label>
<input id="wl-off-qty" class="wl-in" type="number" min="1" step="1" value="${item.qty}">
<label class="wl-lab" for="wl-off-note">Note (optional)</label>
<input id="wl-off-note" class="wl-in" type="text" maxlength="240" value="${H(item.note||'')}">
<div class="pl-ask-go"><button type="button" class="pl-btn pl-ask-yes">Add</button><button type="button" class="pl-btn pl-ask-no">Cancel</button></div></div>`;
  document.body.appendChild(bg);
  const selEl=bg.querySelector('#wl-off-list');
  if(pref&&[...selEl.options].some(o=>o.value===pref))selEl.value=pref;
  const toggle=()=>{const n=selEl.value==='__new__';bg.querySelectorAll('.wl-newlab').forEach(el=>{if(el.tagName==='INPUT')el.hidden=!n;else el.hidden=!n;});};
  selEl.onchange=toggle;toggle();
  const no=()=>bg.remove();
  bg.querySelector('.pl-ask-no').onclick=no;
  bg.addEventListener('click',e=>{if(e.target===bg)no();});
  bg.querySelector('.pl-ask-yes').onclick=()=>{
    const qty=Math.max(1,parseInt(bg.querySelector('#wl-off-qty').value,10)||1);
    const note=bg.querySelector('#wl-off-note').value.trim();
    item.qty=qty;item.note=note;item.iid=nid('it');
    let l=null;
    if(selEl.value==='__new__'){
      const nm=bg.querySelector('#wl-off-name').value.trim()||'Wishlist';
      l=createList(nm,[item]);
    }else{
      l=addItems(selEl.value,[item]);
    }
    bg.remove();
    if(l){try{if(window.StudCollEdit&&StudCollEdit.toast)StudCollEdit.toast('Added to “'+l.name+'”');}catch(e){}}
    paint();
  };
}

function instNum(setId){return String(setId||'').replace(/-\d+$/,'');}
function instUrls(setId){
  const n=instNum(setId),full=/-\d+$/.test(String(setId))?String(setId):String(setId)+'-1';
  return {
    lego:'https://www.lego.com/en-us/service/building-instructions/'+encodeURIComponent(n),
    mocs:'https://rebrickable.com/sets/'+encodeURIComponent(full)+'/mocs/'
  };
}
// CORS / framing test (p17, from this box, set 10497):
//   https://www.lego.com/en-us/service/building-instructions/{num} returns 200 HTML
//   with X-Frame-Options: SAMEORIGIN and CSP frame-ancestors 'self' *.lego.com.
//   No Access-Control-Allow-Origin for a third-party origin, so an in-app iframe
//   or fetch of LEGO's page or PDFs is blocked. We only link out. We never proxy
//   or re-host official PDFs.

function enhancePopup(modal){
  modal=modal||document.getElementById('setmodal');
  if(!modal)return;
  const box=modal.querySelector('.modal')||modal;
  let kind=null,id=null;
  if(box.querySelector('.tbanner.mban')){
    kind='set';
    const img=box.querySelector('img.mimg');
    const m=img&&/\/sets\/([^/?#]+)\.jpg/i.exec(img.src);
    id=m?decodeURIComponent(m[1]):null;
    if(!id){const sp=box.querySelector('.meta span');if(sp){const n=sp.textContent.replace(/^#/,'').trim();id=/-\d+$/.test(n)?n:n+'-1';}}
  }else{
    kind='fig';
    const sp=box.querySelector('.mbody .meta span');
    const img=box.querySelector('img.mimg');
    id=(sp&&sp.textContent.trim())||(img&&img.getAttribute('alt'))||'';
  }
  if(!kind||!id)return;
  const meta=box.querySelector('.mbody .meta');
  if(meta&&!box.querySelector('.wl-popacts')){
    const acts=document.createElement('div');acts.className='wl-popacts';
    let html=`<button type="button" class="wl-addpop" data-wl-pop>Add to wishlist</button>`;
    if(kind==='set'){
      const u=instUrls(id);
      html+=`<a class="wl-inst" href="${H(u.lego)}" target="_blank" rel="noopener noreferrer">Instructions</a>`;
      html+=`<a class="wl-mocs" href="${H(u.mocs)}" target="_blank" rel="noopener noreferrer">MOCs and alternates on Rebrickable</a>`;
    }
    acts.innerHTML=html;
    meta.insertAdjacentElement('afterend',acts);
    acts.querySelector('[data-wl-pop]').onclick=e=>{
      e.preventDefault();e.stopPropagation();
      const name=(box.querySelector('h2')&&box.querySelector('h2').textContent)||id;
      const img=box.querySelector('img.mimg');
      offer({kind,id,name,img:img&&img.src||'',qty:1});
    };
  }
}

// Search inside Wishlists (Batch Polish): filters the items of whichever list is open; the same words stay applied when you switch lists.
let wq='';
function wlMatch(it,qs){
  const hay=[it.name,it.id,it.color,it.note,it.kind,it.from&&(setNameOf(it.from)||it.from),itemTheme(it)].filter(Boolean).join(' ').toLowerCase();
  return qs.every(t=>hay.indexOf(t)>=0);
}
function paint(skipMiss){
  const box=document.getElementById('wishbox');if(!box)return;
  if(!isAuto(sel)&&!listById(sel))sel=AUTO;
  if(sel===AUTO_FIGS)refreshFigMissing();
  const mode=groupMode(sel);
  const lists=DATA.order.map(listById).filter(Boolean);
  const nav=`<div class="wl-nav" role="list">
<button type="button" class="wl-navi${sel===AUTO?' on':''}" data-wl-sel="${AUTO}" role="listitem" aria-current="${sel===AUTO?'true':'false'}"><span class="wl-navn">Missing parts</span><small>Live · read-only</small></button>
<button type="button" class="wl-navi${sel===AUTO_FIGS?' on':''}" data-wl-sel="${AUTO_FIGS}" role="listitem" aria-current="${sel===AUTO_FIGS?'true':'false'}"><span class="wl-navn">Missing figs</span><small>Live · read-only</small></button>
${lists.map((l,i)=>`<div class="wl-navrow${sel===l.id?' on':''}" role="listitem">
<button type="button" class="wl-navi${sel===l.id?' on':''}" data-wl-sel="${H(l.id)}" aria-current="${sel===l.id?'true':'false'}"><span class="wl-navn">${H(l.name)}</span><small>${wq.trim()?l.items.filter(x=>wlMatch(x,wq.trim().toLowerCase().split(/\s+/))).length+' of '+l.items.length+' match':l.items.length+' item'+(l.items.length===1?'':'s')}</small></button>
<span class="wl-ord"><button type="button" data-wl-up="${H(l.id)}" ${i===0?'disabled':''} aria-label="Move “${H(l.name)}” up">↑</button><button type="button" data-wl-dn="${H(l.id)}" ${i===lists.length-1?'disabled':''} aria-label="Move “${H(l.name)}” down">↓</button></span>
</div>`).join('')}
<button type="button" class="wl-new" data-wl-new>New wishlist</button>
</div>`;

  let items=[],readonly=false,title='Missing parts',sub='Built live from every set’s parts checklist (counts still needed, by part and color).';
  if(sel===AUTO){
    readonly=true;items=missRows;
    if(missLoading)sub='Loading inventories for sets that still need parts…';
    else if(missErr)sub=missErr;
    else if(!items.length)sub='No missing parts right now. Start a parts checklist on a set and leave some parts unchecked, and they will show up here.';
  }else if(sel===AUTO_FIGS){
    readonly=true;title='Missing figs';items=missFigRows;
    sub='Built live from sets whose parts checklist is Incomplete or No figs, for minifigs not yet ticked as owned.';
    if(!items.length)sub='No missing minifigs right now. They show up here once a set’s parts checklist is Incomplete or marked No figs, for minifigs not yet ticked as owned in that set.';
  }else{
    const l=listById(sel);if(l){title=l.name;items=l.items;sub=l.items.length+' item'+(l.items.length===1?'':'s')+'.';}
  }
  const totalN=items.length,qs=wq.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(qs.length){items=items.filter(it=>wlMatch(it,qs));if(totalN&&!items.length)sub='No items match “'+wq.trim()+'”.';}
  const groups=groupItems(items,mode);
  const tools=`<div class="wl-tools">
<div class="wl-group" role="group" aria-label="Group items">
<span>Group by</span>
<button type="button" class="wl-chip${mode==='set'?' on':''}" data-wl-group="set">Set</button>
<button type="button" class="wl-chip${mode==='theme'?' on':''}" data-wl-group="theme">Theme</button>
<button type="button" class="wl-chip${mode==='none'?' on':''}" data-wl-group="none">None</button>
</div>
${readonly?`<button type="button" class="wl-btn" data-wl-copy ${items.length?'':'disabled'}>Copy to a wishlist</button>`:
`<button type="button" class="wl-btn" data-wl-addset>Add a set</button>
<button type="button" class="wl-btn" data-wl-addfig>Add a minifig</button>${items.some(x=>x.kind==='set'||x.kind==='fig')?'<button type="button" class="wl-btn" data-wl-refpx>Refresh prices</button>':''}
<button type="button" class="wl-btn" data-wl-ren>Rename</button>
<button type="button" class="wl-btn danger" data-wl-clear ${items.length?'':'disabled'}>Clear items</button>
<button type="button" class="wl-btn danger" data-wl-del>Delete list</button>`}
</div>`;

  const body=(qs.length&&totalN&&!items.length)?`<p class="wl-empty">${H(sub)}</p>`:groups.map(g=>`<section class="wl-g">${g.title?`<h3 class="wl-gh">${H(g.title)} <small>${g.items.length}</small></h3>`:''}
<ul class="wl-ul">${g.items.map(it=>{
  const sw=it.kind==='part'&&it.rgb?`<span class="wl-sw" style="background:#${H(String(it.rgb).replace(/^#/,''))}"></span>`:'';
  const im=itemImg(it);
  const src=im?`<img alt="" loading="lazy" src="${H(im)}" onerror="this.style.visibility='hidden'">`:'<span class="wl-ph"></span>';
  return `<li class="wl-it" data-iid="${H(it.iid||'')}">
${readonly?'':`<label class="wl-pick"><input type="checkbox" data-wl-pick="${H(it.iid)}" aria-label="Select ${H(it.name||it.id)}"></label>`}
<span class="wl-im">${src}</span>
<div class="wl-tx"><b>${H(it.name||it.id)}</b><small>${sw}${H(it.kind==='part'?(it.color?(it.color+' · '):'')+it.id:it.kind==='fig'?it.id:('#'+String(it.id).replace(/-\d+$/,'')))}${it.from&&it.kind!=='set'?' · from '+H(setNameOf(it.from)||it.from):''}</small>${(it.kind==='set'||it.kind==='fig')?(()=>{const busy=wlPending.has(wlPKey(it)),m=wlMarket(it);if(busy)return '<small class="wl-mkt">Market: looking up…</small>';if(m)return '<small class="wl-mkt">Market: <b>'+H(m.label)+'</b> ('+H(m.src)+')</small>';return '';})():''}
${readonly?'':`<input type="text" class="wl-note" data-wl-note="${H(it.iid)}" maxlength="240" placeholder="Note" value="${H(it.note||'')}">`}
${readonly&&it.note?`<small class="wl-noted">${H(it.note)}</small>`:''}
</div>
${readonly?`<span class="wl-qtyro">×${it.qty}</span>`:`<div class="wl-q"><button type="button" data-wl-d="${H(it.iid)}" data-d="-1" aria-label="One less">−</button><output>${it.qty}</output><button type="button" data-wl-d="${H(it.iid)}" data-d="1" aria-label="One more">+</button></div>
<button type="button" class="wl-rm" data-wl-rm="${H(it.iid)}" aria-label="Remove ${H(it.name||it.id)}">Remove</button>`}
</li>`;}).join('')}</ul></section>`).join('')||`<p class="wl-empty">${H(sub)}</p>`;

  const intro=isAuto(sel)?sub:'Make lists of sets, minifigs, and parts you want. Missing parts and Missing figs are always built live from your checklists.';
  box.innerHTML=`<header class="wl-head"><h2>Wishlists</h2><p class="muted">${H(intro)}</p></header>
<div class="wl-layout">${nav}<div class="wl-main"><div class="wl-mainh"><h3>${H(title)}</h3>${tools}</div>
<div class="wl-find"><input type="search" id="wl-q" class="wl-in" placeholder="Search this list" aria-label="Search this wishlist" autocomplete="off" enterkeyhint="search" value="${H(wq)}"><span class="muted small" aria-live="polite">${qs.length?items.length+' of '+totalN:totalN+' item'+(totalN===1?'':'s')}</span></div>
${readonly&&missLoading?'<p class="wl-load">Loading…</p>':''}
${sel!==AUTO?`<div class="wl-bulk" hidden><button type="button" class="wl-btn danger" data-wl-rmsel>Remove selected</button></div>`:''}
${body}</div></div>`;

  bind(box);
  if(!skipMiss&&sel===AUTO&&!missLoading)refreshMissing();
}

function bind(box){
  const wqi=box.querySelector('#wl-q');
  if(wqi)wqi.oninput=()=>{wq=wqi.value;const pos=wqi.selectionStart;paint(true);const n=document.getElementById('wl-q');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}};
  box.querySelectorAll('[data-wl-sel]').forEach(b=>b.onclick=()=>{sel=b.getAttribute('data-wl-sel');paint();});
  box.querySelectorAll('[data-wl-up]').forEach(b=>b.onclick=()=>{moveList(b.getAttribute('data-wl-up'),-1);paint();});
  box.querySelectorAll('[data-wl-dn]').forEach(b=>b.onclick=()=>{moveList(b.getAttribute('data-wl-dn'),1);paint();});
  const neu=box.querySelector('[data-wl-new]');
  if(neu)neu.onclick=()=>promptSheet('New wishlist','Give this list a name.','Wishlist','Create',n=>{const l=createList(n,[]);sel=l.id;paint();});
  box.querySelectorAll('[data-wl-group]').forEach(b=>b.onclick=()=>setGroup(sel,b.getAttribute('data-wl-group')));
  const ren=box.querySelector('[data-wl-ren]');
  if(ren)ren.onclick=()=>{const l=listById(sel);if(!l)return;promptSheet('Rename wishlist','Choose a new name for this list.',l.name,'Rename',n=>{renameList(l.id,n);paint();});};
  const del=box.querySelector('[data-wl-del]');if(del)del.onclick=()=>deleteList(sel);
  const clr=box.querySelector('[data-wl-clear]');
  if(clr)clr.onclick=()=>{const l=listById(sel);if(!l||!l.items.length)return;removeItems(l.id,l.items.map(x=>x.iid),true);};
  const copy=box.querySelector('[data-wl-copy]');
  if(copy)copy.onclick=()=>{
    if(sel===AUTO){
      if(!missRows.length)return;
      promptSheet('Copy missing parts','This takes a snapshot of the parts still needed and puts them on a new editable wishlist.','Missing parts','Create list',n=>{copyMissingTo(null,n);});
    }else if(sel===AUTO_FIGS){
      if(!missFigRows.length)return;
      promptSheet('Copy missing figs','This takes a snapshot of the minifigs still missing and puts them on a new editable wishlist. It is separate from the live Missing figs list.','Missing figs','Create list',n=>{copyMissingFigsTo(null,n);});
    }
  };
  const addset=box.querySelector('[data-wl-addset]');
  if(addset)addset.onclick=()=>openCatalogAdd('set',sel);
  const addfig=box.querySelector('[data-wl-addfig]');
  if(addfig)addfig.onclick=()=>openCatalogAdd('fig',sel);
  const rpx=box.querySelector('[data-wl-refpx]');
  if(rpx)rpx.onclick=async()=>{const l=listById(sel);if(!l)return;const r=await wlFetchPrices(l.items,true);if(window.StudCollEdit&&StudCollEdit.toast){if(r.reason==='not_connected')StudCollEdit.toast('Connect your BrickLink keys on the Value tab to look up market prices.');else if(r.reason==='budget')StudCollEdit.toast('Today’s BrickLink lookup limit is used up.');else if(r.ok)StudCollEdit.toast(r.good?'Updated '+r.good+' market price'+(r.good===1?'':'s'):'Market prices are up to date.');}};
  box.querySelectorAll('[data-wl-d]').forEach(b=>b.onclick=()=>{
    const iid=b.getAttribute('data-wl-d'),d=+b.getAttribute('data-d');
    const l=listById(sel);if(!l)return;
    const it=l.items.find(x=>x.iid===iid);if(!it)return;
    const q=it.qty+d;
    if(q<1){removeItems(sel,[iid],false);return;}
    setItem(sel,iid,{qty:q});paint();
  });
  box.querySelectorAll('[data-wl-note]').forEach(inp=>{
    inp.onchange=()=>setItem(sel,inp.getAttribute('data-wl-note'),{note:inp.value});
  });
  box.querySelectorAll('[data-wl-rm]').forEach(b=>b.onclick=()=>removeItems(sel,[b.getAttribute('data-wl-rm')],false));
  const updateBulk=()=>{
    const n=box.querySelectorAll('[data-wl-pick]:checked').length;
    const bar=box.querySelector('.wl-bulk');if(bar)bar.hidden=!n;
  };
  box.querySelectorAll('[data-wl-pick]').forEach(c=>c.onchange=updateBulk);
  const rmsel=box.querySelector('[data-wl-rmsel]');
  if(rmsel)rmsel.onclick=()=>{
    const ids=[...box.querySelectorAll('[data-wl-pick]:checked')].map(c=>c.getAttribute('data-wl-pick'));
    removeItems(sel,ids,ids.length>1);
  };
}

const css=document.createElement('style');
css.textContent=`
#tab-wish{padding:8px 0 24px}
.wl-head h2{margin:0 0 4px;font-size:22px}
.wl-head .muted{margin:0 0 12px}
.wl-layout{display:grid;grid-template-columns:minmax(180px,240px) minmax(0,1fr);gap:16px;align-items:start}
.wl-nav{display:flex;flex-direction:column;gap:6px;background:#1B2A34;border:2px solid #05131D;border-radius:10px;padding:8px}
.wl-navi,.wl-new{display:flex;flex-direction:column;align-items:flex-start;gap:1px;width:100%;margin:0;background:transparent;color:#F2F3F2;border:2px solid transparent;border-radius:6px;padding:8px 10px;text-align:left;cursor:pointer;font-weight:700}
.wl-navi small{font-weight:600;color:#A0A8B0;font-size:11px}
.wl-navi.on,.wl-navrow.on .wl-navi{background:#F2CD37;color:#05131D;border-color:#05131D}
.wl-navi.on small{color:#3A2E08}
.wl-navrow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px;align-items:center}
.wl-ord{display:flex;flex-direction:column;gap:2px}
.wl-ord button{width:28px;height:22px;margin:0;padding:0;font-size:11px;font-weight:800;background:#0A3463;color:#fff;border:1.5px solid #05131D;border-radius:4px;cursor:pointer}
.wl-ord button:disabled{opacity:.35;cursor:default}
.wl-new{border:1.5px dashed #F2CD37;color:#F2CD37;align-items:center;font-weight:800}
.wl-main{min-width:0}
.wl-mainh{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;margin-bottom:10px}
.wl-mainh h3{margin:0;font-size:18px;flex:1 1 auto}
.wl-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.wl-group{display:flex;align-items:center;gap:4px;font-size:12px;font-weight:700}
.wl-chip{margin:0;background:#1B2A34;color:#F2F3F2;border:2px solid #05131D;border-radius:999px;padding:4px 10px;font-weight:800;cursor:pointer;min-height:32px}
.wl-chip.on{background:#F2CD37;color:#05131D}
.wl-btn{margin:0;background:#F2CD37;color:#05131D;border:2px solid #05131D;border-radius:6px;padding:6px 10px;font-weight:800;cursor:pointer;min-height:36px;box-shadow:inset 0 2px 0 #FFE68A,inset 0 -2px 0 #A8861A}
.wl-btn.danger{background:#C91A09;color:#F2F3F2;box-shadow:inset 0 2px 0 rgba(255,255,255,.25),inset 0 -2px 0 #7A1008}
.wl-btn:disabled{opacity:.45;cursor:default}
.wl-bulk{margin:0 0 8px}
.wl-g{margin:0 0 14px}
.wl-gh{margin:0 0 6px;font-size:14px;color:#F2CD37}
.wl-gh small{color:#A0A8B0;font-weight:700}
.wl-ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.wl-it{display:grid;grid-template-columns:auto 52px minmax(0,1fr) auto auto;gap:8px;align-items:center;background:#1B2A34;border:2px solid #05131D;border-radius:8px;padding:8px}
.wl-it:has(.wl-pick){}
.wl-pick{display:flex;align-items:center;justify-content:center;min-width:28px}
.wl-im{width:52px;height:52px;display:flex;align-items:center;justify-content:center;background:#0A1620;border-radius:4px}
.wl-im img{max-width:48px;max-height:48px}
.wl-ph{display:block;width:24px;height:24px;background:#F2CD37;border-radius:3px;border:1.5px solid #05131D}
.wl-tx{min-width:0}
.wl-tx b{display:block;font-size:14px}
.wl-tx small{display:block;color:#A0A8B0;font-size:12px}
.wl-sw{display:inline-block;width:10px;height:10px;border:1px solid #05131D;border-radius:2px;margin-right:4px;vertical-align:middle}
.wl-note{width:100%;margin:4px 0 0;background:#0A1620;color:#F2F3F2;border:1.5px solid #33424C;border-radius:4px;padding:4px 6px;font:inherit;font-size:13px}
.wl-q{display:flex;align-items:center;gap:4px}
.wl-q button{width:32px;height:32px;margin:0;font-weight:800;background:#0A3463;color:#fff;border:2px solid #05131D;border-radius:4px;cursor:pointer}
.wl-q output{min-width:1.6em;text-align:center;font-weight:800}
.wl-qtyro{font-weight:800}
.wl-rm{margin:0;background:transparent;color:#F2F3F2;border:1.5px solid #8A949C;border-radius:5px;padding:4px 8px;font-weight:700;cursor:pointer;font-size:12px}
.wl-empty,.wl-load{color:#A0A8B0}
.wl-find{display:flex;align-items:center;gap:10px;margin:8px 0 6px}.wl-find .wl-in{border-color:#6C6E68;background:#0E2230}.wl-find .wl-in{flex:1 1 auto;width:auto;min-width:0}.wl-find .muted{white-space:nowrap}
.wl-popacts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 12px}
.wl-addpop,.wl-inst,.wl-mocs{display:inline-flex;align-items:center;justify-content:center;margin:0;padding:8px 12px;min-height:40px;border-radius:6px;font-weight:800;font-size:14px;text-decoration:none;cursor:pointer;border:2px solid #05131D;color:#05131D;background:#F2CD37;box-shadow:inset 0 2px 0 #FFE68A,inset 0 -2px 0 #A8861A}
.wl-inst,.wl-mocs{background:#E4E5E2;box-shadow:inset 0 2px 0 #fff,inset 0 -2px 0 #B0B1AE}
.wl-lab{display:block;margin:8px 0 4px;font-weight:700;font-size:13px;color:#F2CD37}
.wl-in{width:100%;box-sizing:border-box;background:#0A1620;color:#F2F3F2;border:2px solid #05131D;border-radius:6px;padding:8px;font:inherit;font-size:15px}
.wl-thadd{margin:0;padding:5px 8px;font-size:11px;font-weight:800;background:#F2CD37;color:#05131D;border:2px solid #05131D;border-radius:6px;cursor:pointer;min-height:32px}
@media (max-width:700px){
  .wl-layout{grid-template-columns:1fr}
  .wl-nav{flex-direction:row;flex-wrap:wrap}
  .wl-navi{width:auto;flex:1 1 140px}
  .wl-navrow{flex:1 1 180px}
  .wl-it{grid-template-columns:auto 44px minmax(0,1fr);grid-template-areas:'pick im tx' 'pick im q' 'pick im rm'}
  .wl-pick{grid-area:pick}.wl-im{grid-area:im}.wl-tx{grid-area:tx}.wl-q,.wl-qtyro{grid-area:q}.wl-rm{grid-area:rm;justify-self:start}
}
`;
document.head.appendChild(css);

window.addEventListener('studscore:tab',e=>{if(e.detail&&e.detail.tab==='wish')paint();});
if(typeof render==='function'){
  const _r=render;
  render=function(){const r=_r.apply(this,arguments);try{if(document.getElementById('tab-wish')&&!document.getElementById('tab-wish').hidden)paint();enhanceThemeMiss();}catch(e){}return r;};
  try{window.render=render;}catch(e){}
}
if(typeof openSet==='function'){
  const _os=openSet;openSet=function(){const r=_os.apply(this,arguments);requestAnimationFrame(()=>enhancePopup());return r;};
  try{window.openSet=openSet;}catch(e){}
}
if(typeof openFig==='function'){
  const _of=openFig;openFig=function(){const r=_of.apply(this,arguments);requestAnimationFrame(()=>enhancePopup());return r;};
  try{window.openFig=openFig;}catch(e){}
}
try{
  new MutationObserver(ms=>{
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1)continue;
      const bg=n.id==='setmodal'?n:(n.querySelector&&n.querySelector('#setmodal'));
      if(bg)requestAnimationFrame(()=>enhancePopup(bg));
    }
    requestAnimationFrame(()=>enhanceThemeMiss());
  }).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}

function offerFromEl(b){
  if(!b)return;
  const kind=b.hasAttribute('data-wl-offer-fig')?'fig':'set';
  const id=b.getAttribute('data-wl-offer-fig')||b.getAttribute('data-wl-offer-set');
  if(!id)return;
  const name=b.getAttribute('data-wl-name')||id;
  const img=b.getAttribute('data-wl-img')||'';
  const qty=Math.max(1,parseInt(b.getAttribute('data-wl-qty'),10)||1);
  const from=b.getAttribute('data-wl-from')||'';
  offer({kind,id,name,img,qty,from});
}
function bindOfferClicks(){
  if(bindOfferClicks._on)return;
  bindOfferClicks._on=1;
  document.addEventListener('click',e=>{
    const b=e.target.closest&&e.target.closest('[data-wl-offer-set],[data-wl-offer-fig]');
    if(!b)return;
    e.preventDefault();e.stopPropagation();
    offerFromEl(b);
  },true);
}
function enhanceThemeMiss(root){
  const scope=root&&root.querySelectorAll?root:document;
  const nodes=[];
  if(scope.matches&&scope.matches('.cx-th .cx-miss'))nodes.push(scope);
  try{scope.querySelectorAll('.cx-th .cx-miss').forEach(n=>nodes.push(n));}catch(e){}
  nodes.forEach(div=>{
    div.querySelectorAll('button[data-open]:not([data-wl-ready])').forEach(b=>{
      b.setAttribute('data-wl-ready','1');
      const id=b.getAttribute('data-open');if(!id)return;
      let name=id,img='';
      try{if(typeof SETS!=='undefined'&&SETS[id]){name=SETS[id][0]||id;img='https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(id)+'.jpg';}}catch(e){}
      const w=document.createElement('button');
      w.type='button';w.className='wl-thadd';
      w.setAttribute('data-wl-offer-set',id);
      w.setAttribute('data-wl-name',name);
      if(img)w.setAttribute('data-wl-img',img);
      w.setAttribute('aria-label','Add '+name+' to a wishlist');
      w.textContent='Wishlist';
      b.insertAdjacentElement('afterend',w);
    });
  });
}

function hookLive(){
  try{
    if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function'&&!StudCollEdit.decorate._wl){
      const _d=StudCollEdit.decorate;
      const w=function(){const r=_d.apply(this,arguments);try{if(wishOpen()&&sel===AUTO_FIGS){refreshFigMissing();paint(true);}}catch(e){}return r;};
      w._wl=1;StudCollEdit.decorate=w;
    }
  }catch(e){}
}
function ready(){bindOfferClicks();hookLive();enhanceThemeMiss();if(document.getElementById('wishbox'))paint();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();

window.StudWish={
  get:()=>JSON.parse(JSON.stringify(DATA)),
  set:(o)=>{DATA=load();if(o&&typeof o==='object'){DATA=Object.assign(empty(),{lists:(o.lists||[]).map(normList).filter(Boolean),order:Array.isArray(o.order)?o.order.filter(Boolean):[],autoGroup:/^(set|theme|none)$/.test(o.autoGroup)?o.autoGroup:'set',autoFigGroup:/^(set|theme|none)$/.test(o.autoFigGroup)?o.autoFigGroup:'set'});}save();paint();},
  offer,addItems,createList,deleteList,renameList,moveList,removeItems,setItem,copyMissingTo,copyMissingFigsTo,addSetToList,lookupSet,openCatalogAdd,addMissingFigsTo,refreshMissing,refreshFigMissing,paint,enhancePopup,instUrls,AUTO,AUTO_FIGS,KEY:LS,
  missingRows:()=>missRows.slice(),missingFigRows:()=>missFigRows.slice(),select:(id)=>{sel=id||AUTO;paint();},selected:()=>sel
};
})();
