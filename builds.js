// builds.js: Building tab — active builds, history, progress photos (IndexedDB), Built stamp (batch 3 part A).
// Metadata in localStorage studBuilds; photo blobs in IndexedDB studscore-builds (not written into backups).
// Does not edit collection.js or lore.js.
(function(){
'use strict';
const LS='studBuilds';
const DB_NAME='studscore-builds';
const STORE='photos';
const TYPES=['Out of bulk','Out of the box','Rebuilding','Refurbishing','MOC','Other'];
const OLD_TYPES={'Bulk build':'Out of bulk'};   // phase 33: renamed; builds saved under the old name keep their type
const UNDO_MS=8000;
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nid=p=>(p||'bd')+'_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);

function empty(){return {v:1,active:[],history:[]};}
function normOne(b,hist){
  if(!b||typeof b!=='object')return null;
  const set=normSet(b.set||b.id||'');if(!set&&!String(b.name||'').trim())return null;
  const bt=OLD_TYPES[b.type]||b.type;
  const type=TYPES.indexOf(bt)>=0?bt:'Other';
  const start=isoDate(b.start)||isoDate(Date.now());
  const photos=Array.isArray(b.photos)?b.photos.map(p=>typeof p==='string'?p:(p&&p.id)).filter(Boolean):[];
  const out={id:String(b.id||nid('bd')),set,name:String(b.name||setName(set)||set).slice(0,160),type,start,notes:String(b.notes||'').slice(0,2000),photos};
  if(hist){out.finish=isoDate(b.finish)||isoDate(Date.now());out.days=daysTaken(out.start,out.finish);}
  return out;
}
function load(){
  try{
    const o=JSON.parse(localStorage.getItem(LS)||'null');
    if(!o||typeof o!=='object')return empty();
    return {v:1,active:(o.active||[]).map(x=>normOne(x,false)).filter(Boolean),history:(o.history||[]).map(x=>normOne(x,true)).filter(Boolean)};
  }catch(e){return empty();}
}
function save(){try{localStorage.setItem(LS,JSON.stringify(DATA));}catch(e){}}
let DATA=load();

function isoDate(v){
  if(!v)return '';
  if(typeof v==='number'){const d=new Date(v);if(isNaN(d))return '';return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  const s=String(v).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';
}
function pad(n){return String(n).padStart(2,'0');}
function daysTaken(start,finish){
  const a=Date.parse(start+'T00:00:00'),b=Date.parse(finish+'T00:00:00');
  if(!isFinite(a)||!isFinite(b))return 1;
  return Math.max(1,Math.round((b-a)/864e5)+1);
}
function niceDate(iso){
  try{const d=new Date(iso+'T00:00:00');if(isNaN(d))return iso;
    return d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});}catch(e){return iso||'';}
}
function shortDate(iso){
  try{const d=new Date(iso+'T00:00:00');if(isNaN(d))return iso;
    return d.toLocaleDateString(undefined,{year:'2-digit',month:'numeric',day:'numeric'});}catch(e){return iso||'';}
}
function normSet(id){
  id=String(id||'').trim();if(!id)return '';
  if(/^\d+$/.test(id)){const a=id+'-1';try{if(typeof SETS!=='undefined'&&SETS[a])return a;}catch(e){}return a;}
  return id;
}
function setName(num){
  try{if(typeof SETS!=='undefined'&&SETS[num]&&SETS[num][0])return SETS[num][0];}catch(e){}
  return String(num||'');
}
function setImg(num){return 'https://cdn.rebrickable.com/media/sets/'+encodeURIComponent(num||'')+'.jpg';}
function condOf(id){try{if(typeof curCond==='function')return curCond('set',id)||'';}catch(e){}return '';}
function ownedSet(id){try{return !!(typeof owned!=='undefined'&&owned&&owned[id]>0);}catch(e){return false;} }
function byId(id){return DATA.active.find(x=>x.id===id)||DATA.history.find(x=>x.id===id)||null;}

// ----- IndexedDB photos -----
function openDb(){return new Promise((res,rej)=>{try{
  const r=indexedDB.open(DB_NAME,1);
  r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);}
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('idb'));
}catch(e){rej(e);}});}
async function photoGet(id){
  try{const db=await openDb();return await new Promise((res,rej)=>{const q=db.transaction(STORE,'readonly').objectStore(STORE).get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error);});}catch(e){return null;}
}
async function photoPut(id,blob){
  const db=await openDb();return new Promise((res,rej)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).put(blob,id);q.onsuccess=()=>res();q.onerror=()=>rej(q.error);});
}
async function photoDel(id){
  try{const db=await openDb();await new Promise((res,rej)=>{const q=db.transaction(STORE,'readwrite').objectStore(STORE).delete(id);q.onsuccess=()=>res();q.onerror=()=>rej(q.error);});}catch(e){}
}
function wipePhotos(){try{indexedDB.deleteDatabase(DB_NAME);}catch(e){}}
const urlCache=new Map();
async function photoURL(id){
  if(urlCache.has(id))return urlCache.get(id);
  const blob=await photoGet(id);if(!blob)return '';
  const u=URL.createObjectURL(blob);urlCache.set(id,u);return u;
}
function compressFile(file){return new Promise((res,rej)=>{
  const im=new Image();const src=URL.createObjectURL(file);
  im.onload=()=>{try{
    const max=1280,w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
    const sc=Math.min(1,max/Math.max(w,h,1));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*sc));c.height=Math.max(1,Math.round(h*sc));
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    c.toBlob(b=>{URL.revokeObjectURL(src);if(!b)return rej(new Error('compress'));res(b);},'image/jpeg',0.72);
  }catch(e){URL.revokeObjectURL(src);rej(e);}};
  im.onerror=()=>{URL.revokeObjectURL(src);rej(new Error('image'));};
  im.src=src;
});}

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
  const b=document.createElement('div');b.id='pl-undo';b.className='pl-undo';b.setAttribute('role','status');
  b.innerHTML=`<span>${H(msg)}</span><button type="button" class="pl-btn pl-undo-btn">Undo</button>`;
  document.body.appendChild(b);
  const t=setTimeout(()=>{b.remove();},UNDO_MS);
  b.querySelector('.pl-undo-btn').onclick=()=>{clearTimeout(t);b.remove();if(fn)fn();};
}
function snapshot(){return JSON.parse(JSON.stringify(DATA));}
function restore(s){DATA=s;save();paint();try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(e){}}

function startBuild(fields){
  const b=normOne({id:nid('bd'),set:fields.set,name:fields.name,type:fields.type||'Out of the box',start:fields.start||isoDate(Date.now()),notes:fields.notes||'',photos:[]},false);
  if(!b)return null;
  if(DATA.active.some(x=>x.set&&x.set===b.set)){/* allow more than one build of the same set */}
  DATA.active.unshift(b);save();paint();return b;
}
function updateBuild(id,patch){
  const b=DATA.active.find(x=>x.id===id);if(!b)return;
  if(patch.name!=null)b.name=String(patch.name).slice(0,160);
  if(patch.type!=null&&TYPES.indexOf(patch.type)>=0)b.type=patch.type;
  if(patch.start!=null)b.start=isoDate(patch.start)||b.start;
  if(patch.notes!=null)b.notes=String(patch.notes).slice(0,2000);
  if(patch.set!=null){b.set=normSet(patch.set);if(!b.name||b.name===setName(b.set))b.name=setName(b.set)||b.set;}
  save();paint();
}
function deleteBuild(id){
  const b=byId(id);if(!b)return;
  ask('Delete this build?','This removes “'+(b.name||b.set)+'” and its progress photos from this device. You can Undo for a few seconds.','Delete',true,()=>{
    const snap=snapshot();const photos=(b.photos||[]).slice();
    DATA.active=DATA.active.filter(x=>x.id!==id);
    DATA.history=DATA.history.filter(x=>x.id!==id);
    save();paint();try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(e){}
    showUndo('Build deleted',()=>{restore(snap);});
    // photos stay in IDB during the undo window; sweep after
    setTimeout(()=>{if(!byId(id))photos.forEach(photoDel);},UNDO_MS+50);
  });
}
function finishBuild(id){
  const b=DATA.active.find(x=>x.id===id);if(!b)return;
  ask('Mark this build as finished?','It moves to Build history with today’s date and the days it took. The set card gets a Built stamp. You can Undo for a few seconds.','Finished',false,()=>{
    const snap=snapshot();
    const finish=isoDate(Date.now());
    const rec=normOne(Object.assign({},b,{finish}),true);
    DATA.active=DATA.active.filter(x=>x.id!==id);
    DATA.history.unshift(rec);
    save();paint();try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(e){}
    showUndo('Moved to Build history',()=>{restore(snap);try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(e){}});
  });
}
async function addPhotos(id,files){
  const b=byId(id);if(!b||!files||!files.length)return;
  for(const f of files){
    try{
      const blob=await compressFile(f);
      const pid=nid('ph');
      await photoPut(pid,blob);
      b.photos=b.photos||[];b.photos.push(pid);
    }catch(e){console.error('build photo',e);}
  }
  save();paint();
}
async function removePhoto(id,pid){
  const b=byId(id);if(!b)return;
  b.photos=(b.photos||[]).filter(x=>x!==pid);save();
  const u=urlCache.get(pid);if(u){URL.revokeObjectURL(u);urlCache.delete(pid);}
  await photoDel(pid);paint();
}

function builtLabel(setId){
  setId=normSet(setId);
  const recs=DATA.history.filter(x=>x.set===setId).sort((a,b)=>String(b.finish).localeCompare(String(a.finish)));
  if(!recs.length)return null;
  const iso=recs[0].finish;
  return {text:'Built '+shortDate(iso),title:'Built '+niceDate(iso)+(recs.length>1?' · '+recs.length+' finishes':'')};
}

function progressOf(setId){
  const P=window.StudParts;if(!P||!setId)return {pct:0,label:'No checklist yet',n:0,m:0,started:false};
  let s=null,started=false;
  try{started=!!(P.started&&P.started('set',setId,condOf(setId)));s=P.summary('set',setId,condOf(setId));}catch(e){}
  if(!started||!s||s.n==null)return {pct:0,label:'Start the parts checklist to track progress',n:0,m:0,started:false};
  const have=Math.max(0,(s.n|0)-(s.m|0)),n=s.n|0,pct=n?Math.round(have/n*100):0;
  return {pct,label:have.toLocaleString()+' of '+n.toLocaleString()+' parts',n,m:s.m|0,started:true};
}
async function ensureProgress(setId){
  const P=window.StudParts;if(!P||!P.load||!setId)return progressOf(setId);
  try{await P.load('set',setId);}catch(e){}
  try{if(P.summary)P.summary('set',setId,condOf(setId));}catch(e){}
  return progressOf(setId);
}

function favSets(){try{const F=window.StudFavs&&StudFavs.get();return (F&&F.sets||[]).map(String);}catch(e){return [];}}
function wishSets(){
  try{
    const W=window.StudWish&&StudWish.get();if(!W)return [];
    const out=[];(W.lists||[]).forEach(l=>(l.items||[]).forEach(it=>{if(it.kind==='set'&&it.id&&out.indexOf(it.id)<0)out.push(it.id);}));
    return out;
  }catch(e){return [];}
}

function typeOpts(cur){return TYPES.map(t=>`<option value="${H(t)}"${t===cur?' selected':''}>${H(t)}</option>`).join('');}

function paint(){
  const box=document.getElementById('buildbox');if(!box)return;
  const active=DATA.active,hist=DATA.history;
  box.innerHTML=`<header class="bd-head"><h2>Building</h2>
    <button type="button" class="bd-add" data-bd-new aria-label="Start a new build">+</button>
  </header>
  <div id="bd-active">${active.length?'':emptyHTML()}</div>
  ${hist.length?`<details class="bd-hist" id="bd-hist"${active.length?'':' open'}><summary>Build history <small>${hist.length}</small></summary><div id="bd-history"></div></details>`:''}`;
  renderList(box.querySelector('#bd-active'),active,false);
  const h=box.querySelector('#bd-history');if(h)renderList(h,hist,true);
  bind(box);
  refreshProgress();
  fillPhotos(box);
}
function emptyHTML(){
  const fav=favSets().filter(id=>!DATA.active.some(b=>b.set===id)).slice(0,6);
  const wish=wishSets().filter(id=>!DATA.active.some(b=>b.set===id)&&fav.indexOf(id)<0).slice(0,6);
  const card=id=>`<button type="button" class="bd-sug" data-bd-sug="${H(id)}"><span class="bd-im"><img alt="" src="${H(setImg(id))}" onerror="this.style.visibility='hidden'"></span><span><b>${H(setName(id)||id)}</b><small>#${H(String(id).replace(/-\d+$/,''))}</small></span></button>`;
  return `<div class="bd-empty"><p>No builds in progress. Start one with the + button, or from a set’s <b>Start building</b> button.</p>
    ${fav.length?`<h3>From your favorites</h3><div class="bd-sugs">${fav.map(card).join('')}</div>`:''}
    ${wish.length?`<h3>From your wishlists</h3><div class="bd-sugs">${wish.map(card).join('')}</div>`:''}
  </div>`;
}
function renderList(el,list,hist){
  if(!el)return;
  if(!list.length&&!hist)return;
  el.insertAdjacentHTML('beforeend', list.map(b=>{
    const pg=progressOf(b.set);
    const ph=(b.photos||[]).map(id=>`<span class="bd-ph" data-ph="${H(id)}"><img alt="" data-bd-src="${H(id)}"><button type="button" class="bd-phx" data-bd-phx="${H(b.id)}" data-pid="${H(id)}" aria-label="Remove photo">×</button></span>`).join('');
    return `<article class="bd-card" data-bd="${H(b.id)}">
      <div class="bd-top">
        <span class="bd-im">${b.set?`<img alt="" src="${H(setImg(b.set))}" onerror="this.style.visibility='hidden'">`:''}</span>
        <div class="bd-tx">
          <h3>${H(b.name||b.set)}</h3>
          <p class="bd-meta"><span class="bd-type">${H(b.type)}</span> · started ${H(niceDate(b.start))}${hist?` · finished ${H(niceDate(b.finish))} · ${b.days} day${b.days===1?'':'s'}`:''}</p>
          ${hist?'':`<div class="bd-bar" title="${H(pg.label)}"><span style="width:${pg.pct}%"></span></div><small class="bd-plab" data-bd-prog="${H(b.set)}">${H(pg.label)}</small>`}
        </div>
      </div>
      ${b.notes?`<p class="bd-notes">${H(b.notes)}</p>`:''}
      <div class="bd-photos">${ph}${hist?'':`<label class="bd-addph">Add photo<input type="file" accept="image/*" multiple data-bd-files="${H(b.id)}"></label>`}</div>
      ${hist?'':`<div class="bd-acts">
        <button type="button" class="bd-btn" data-bd-edit="${H(b.id)}">Edit</button>
        <button type="button" class="bd-btn" data-bd-done="${H(b.id)}">Finished</button>
        <button type="button" class="bd-btn danger" data-bd-del="${H(b.id)}">Delete</button>
      </div>`}
    </article>`;
  }).join(''));
}
async function fillPhotos(root){
  const imgs=[...(root||document).querySelectorAll('img[data-bd-src]')];
  for(const im of imgs){
    const u=await photoURL(im.getAttribute('data-bd-src'));
    if(u)im.src=u;
  }
}
async function refreshProgress(){
  const need=[...new Set(DATA.active.map(b=>b.set).filter(Boolean))];
  for(const id of need){
    const pg=await ensureProgress(id);
    document.querySelectorAll('[data-bd-prog="'+CSS.escape(id)+'"]').forEach(el=>{
      el.textContent=pg.label;
      const bar=el.previousElementSibling;
      if(bar&&bar.classList.contains('bd-bar')){const sp=bar.querySelector('span');if(sp)sp.style.width=pg.pct+'%';bar.title=pg.label;}
    });
  }
}

function bind(box){
  const neu=box.querySelector('[data-bd-new]');if(neu)neu.onclick=()=>openEditor(null);
  box.querySelectorAll('[data-bd-edit]').forEach(b=>b.onclick=()=>openEditor(b.getAttribute('data-bd-edit')));
  box.querySelectorAll('[data-bd-del]').forEach(b=>b.onclick=()=>deleteBuild(b.getAttribute('data-bd-del')));
  box.querySelectorAll('[data-bd-done]').forEach(b=>b.onclick=()=>finishBuild(b.getAttribute('data-bd-done')));
  box.querySelectorAll('[data-bd-sug]').forEach(b=>b.onclick=()=>openEditor(null,{set:b.getAttribute('data-bd-sug')}));
  box.querySelectorAll('[data-bd-files]').forEach(inp=>{
    inp.onchange=()=>{const id=inp.getAttribute('data-bd-files');if(inp.files&&inp.files.length)addPhotos(id,inp.files);inp.value='';};
  });
  box.querySelectorAll('[data-bd-phx]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();removePhoto(b.getAttribute('data-bd-phx'),b.getAttribute('data-pid'));});
}

function ownedOptions(){
  const out=[];
  try{
    if(typeof owned!=='undefined'&&owned){
      Object.keys(owned).filter(k=>owned[k]>0).sort((a,b)=>setName(a).localeCompare(setName(b))).forEach(k=>{
        out.push(`<option value="${H(k)}">${H(setName(k)||k)} (#${H(String(k).replace(/-\d+$/,''))})</option>`);
      });
    }
  }catch(e){}
  return out.join('');
}

function openEditor(id,preset){
  const b=id?byId(id):null;
  const pre=preset||{};
  const set0=b?b.set:(pre.set||'');
  const name0=b?b.name:(setName(set0)||'');
  const type0=b?b.type:(pre.type||'Out of the box');
  const start0=b?b.start:(pre.start||isoDate(Date.now()));
  const notes0=b?b.notes:'';
  const opts=ownedOptions();
  const bg=document.createElement('div');bg.id='bd-edit';bg.className='pl-askbg';
  bg.innerHTML=`<div class="pl-ask bd-sheet" role="dialog" aria-modal="true" aria-labelledby="bd-ed-t">
    <h2 id="bd-ed-t">${b?'Edit build':'Start building'}</h2>
    <label class="wl-lab" for="bd-ed-own">Owned set</label>
    <select id="bd-ed-own" class="wl-in"><option value="">Choose an owned set…</option>${opts}</select>
    <label class="wl-lab" for="bd-ed-num">Or enter a set number</label>
    <input id="bd-ed-num" class="wl-in" type="text" inputmode="numeric" placeholder="e.g. 10497 or 10497-1" value="${H(set0)}">
    <label class="wl-lab" for="bd-ed-name">Name</label>
    <input id="bd-ed-name" class="wl-in" type="text" maxlength="160" value="${H(name0)}">
    <label class="wl-lab" for="bd-ed-type">Build type</label>
    <select id="bd-ed-type" class="wl-in">${typeOpts(type0)}</select>
    <label class="wl-lab" for="bd-ed-start">Start date</label>
    <input id="bd-ed-start" class="wl-in" type="date" value="${H(start0)}">
    <label class="wl-lab" for="bd-ed-notes">Notes</label>
    <textarea id="bd-ed-notes" class="wl-in" rows="3" maxlength="2000">${H(notes0)}</textarea>
    <div class="pl-ask-go"><button type="button" class="pl-btn pl-ask-yes">${b?'Save':'Start'}</button><button type="button" class="pl-btn pl-ask-no">Cancel</button></div>
  </div>`;
  document.body.appendChild(bg);
  const own=bg.querySelector('#bd-ed-own'),num=bg.querySelector('#bd-ed-num'),nm=bg.querySelector('#bd-ed-name');
  if(set0)own.value=set0;
  own.onchange=()=>{if(!own.value)return;num.value=own.value;if(!nm.value||nm.value===setName(set0))nm.value=setName(own.value)||own.value;};
  num.onchange=()=>{const v=normSet(num.value);if(v){num.value=v;if(!nm.value||nm.value===setName(set0))nm.value=setName(v)||v;}};
  const no=()=>bg.remove();
  bg.querySelector('.pl-ask-no').onclick=no;
  bg.addEventListener('click',e=>{if(e.target===bg)no();});
  bg.querySelector('.pl-ask-yes').onclick=()=>{
    const set=normSet(num.value||own.value);
    if(!set){num.focus();return;}
    const fields={set,name:nm.value.trim()||setName(set)||set,type:bg.querySelector('#bd-ed-type').value,start:bg.querySelector('#bd-ed-start').value,notes:bg.querySelector('#bd-ed-notes').value};
    bg.remove();
    if(b)updateBuild(b.id,fields);
    else{const made=startBuild(fields);if(made)try{if(typeof showTab==='function'){if(location.hash!=='#build')location.hash='build';else showTab('build');} }catch(e){}}
  };
}

function offerStart(setId,name){
  setId=normSet(setId);
  const existing=DATA.active.find(x=>x.set===setId);
  if(existing){
    ask('Already building this set','“'+(existing.name||setId)+'” is already on the Building tab. Open it?','Open',false,()=>{
      try{if(typeof showTab==='function'){if(location.hash!=='#build')location.hash='build';else showTab('build');}}catch(e){}
    });
    return;
  }
  openEditor(null,{set:setId,name:name||setName(setId)});
}

function enhancePopup(modal){
  modal=modal||document.getElementById('setmodal');
  if(!modal)return;
  const box=modal.querySelector('.modal')||modal;
  if(!box.querySelector('.tbanner.mban'))return; // sets only
  if(box.querySelector('[data-bd-start]'))return;
  let id=null;
  const img=box.querySelector('img.mimg');
  const m=img&&/\/sets\/([^/?#]+)\.jpg/i.exec(img.src);
  id=m?decodeURIComponent(m[1]):null;
  if(!id){const sp=box.querySelector('.meta span');if(sp){const n=sp.textContent.replace(/^#/,'').trim();id=/-\d+$/.test(n)?n:n+'-1';}}
  if(!id)return;
  const host=box.querySelector('.wl-popacts')||box.querySelector('.mbody .meta');
  if(!host)return;
  const btn=document.createElement('button');
  btn.type='button';btn.className='wl-addpop';btn.setAttribute('data-bd-start','1');btn.textContent='Start building';
  const name=(box.querySelector('h2')&&box.querySelector('h2').textContent)||id;
  btn.onclick=e=>{e.preventDefault();e.stopPropagation();offerStart(id,name);};
  if(host.classList.contains('wl-popacts'))host.appendChild(btn);
  else host.insertAdjacentElement('afterend',btn);
}

const css=document.createElement('style');
css.textContent=`
#tab-build{padding:8px 0 28px}
.bd-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 12px}
.bd-head h2{margin:0;font-size:22px}
.bd-add{width:44px;height:44px;margin:0;border-radius:22px;background:#F2CD37;color:#05131D;border:2px solid #05131D;font-weight:800;font-size:26px;line-height:1;cursor:pointer;box-shadow:inset 0 3px 0 #FFE68A,inset 0 -3px 0 #A8861A}
.bd-empty{background:#1B2A34;border:2px solid #05131D;border-radius:10px;padding:14px}
.bd-empty h3{margin:14px 0 8px;font-size:14px;color:#F2CD37}
.bd-sugs{display:flex;flex-direction:column;gap:6px}
.bd-sug{display:flex;align-items:center;gap:10px;width:100%;margin:0;text-align:left;background:#0A1620;color:#F2F3F2;border:2px solid #05131D;border-radius:8px;padding:6px 8px;cursor:pointer}
.bd-sug b{display:block;font-size:14px}.bd-sug small{color:#A0A8B0}
.bd-card{background:#1B2A34;border:2px solid #05131D;border-radius:10px;padding:10px;margin:0 0 12px}
.bd-top{display:grid;grid-template-columns:72px minmax(0,1fr);gap:10px;align-items:start}
.bd-im{width:72px;height:54px;display:flex;align-items:center;justify-content:center;background:#0A1620;border-radius:6px;overflow:hidden}
.bd-im img{max-width:70px;max-height:52px}
.bd-tx h3{margin:0 0 4px;font-size:16px}
.bd-meta{margin:0 0 8px;font-size:12px;color:#A0A8B0}
.bd-type{font-weight:800;color:#F2CD37}
.bd-bar{height:8px;background:#0A1620;border:1px solid #05131D;border-radius:99px;overflow:hidden}
.bd-bar span{display:block;height:100%;background:#A5CA18;width:0}
.bd-plab{display:block;margin-top:4px;font-size:11px;color:#A0A8B0}
.bd-notes{margin:8px 0 0;font-size:14px;white-space:pre-wrap}
.bd-photos{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0;align-items:center}
.bd-ph{position:relative;width:72px;height:72px;background:#0A1620;border-radius:6px;overflow:hidden;border:1px solid #05131D}
.bd-ph img{width:100%;height:100%;object-fit:cover}
.bd-phx{position:absolute;top:2px;right:2px;width:22px;height:22px;margin:0;padding:0;border-radius:11px;background:#05131D;color:#fff;border:1px solid #F2F3F2;font-weight:800;cursor:pointer;line-height:1}
.bd-addph{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:6px 10px;background:transparent;color:#F2CD37;border:1.5px dashed #F2CD37;border-radius:6px;font-weight:800;font-size:12px;cursor:pointer}
.bd-addph input{display:none}
.bd-acts{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}
.bd-btn{margin:0;background:#F2CD37;color:#05131D;border:2px solid #05131D;border-radius:6px;padding:6px 10px;font-weight:800;cursor:pointer;min-height:36px;box-shadow:inset 0 2px 0 #FFE68A,inset 0 -2px 0 #A8861A}
.bd-btn.danger{background:#C91A09;color:#F2F3F2;box-shadow:inset 0 2px 0 rgba(255,255,255,.25),inset 0 -2px 0 #7A1008}
.bd-hist{margin:16px 0 0}
.bd-hist>summary{cursor:pointer;font-weight:800;color:#F2CD37;font-size:16px}
.bd-hist small{color:#A0A8B0}
.bd-sheet{max-width:26rem}
.bd-sheet textarea.wl-in{min-height:4.5em;resize:vertical}
`;
document.head.appendChild(css);

if(typeof openSet==='function'){
  const _os=openSet;openSet=function(){const r=_os.apply(this,arguments);requestAnimationFrame(()=>enhancePopup());return r;};
  try{window.openSet=openSet;}catch(e){}
}
try{
  new MutationObserver(ms=>{
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1)continue;
      const bg=n.id==='setmodal'?n:(n.querySelector&&n.querySelector('#setmodal'));
      if(bg)requestAnimationFrame(()=>enhancePopup(bg));
    }
  }).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}

window.addEventListener('studscore:tab',e=>{if(!e.detail)return;if(e.detail.tab==='build')paint();if(e.detail.tab==='coll'){try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(err){}}});
if(typeof render==='function'){
  const _r=render;
  render=function(){const r=_r.apply(this,arguments);try{if(document.getElementById('tab-build')&&!document.getElementById('tab-build').hidden)paint();}catch(e){}return r;};
  try{window.render=render;}catch(e){}
}

function ready(){if(document.getElementById('buildbox'))paint();try{if(window.StudCollEdit&&typeof StudCollEdit.decorate==='function')StudCollEdit.decorate();}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();

window.StudBuilds={
  get:()=>JSON.parse(JSON.stringify(DATA)),
  start:startBuild,update:updateBuild,remove:deleteBuild,finish:finishBuild,
  offerStart,paint,builtLabel,wipePhotos,KEY:LS,TYPES,enhancePopup,progressOf,ensureProgress
};
})();
