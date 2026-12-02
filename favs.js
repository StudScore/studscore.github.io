// favs.js: Favorites (sets, themes, figs) and a read-only missing-figs finder (batch 2 part one).
// Stored in localStorage studFavorites {sets:[],themes:[],figs:[]}; included in backups (backup.js KEYS).
// Hooks renderSets / renderFigs / set and fig popups. Does not edit collection.js or lore.js.
// Missing-figs data shape is grouped by set so part two can feed wishlists without a new format.
(function(){
'use strict';
const LS='studFavorites';
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STUD='<svg class="ff-stud" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.2" fill="currentColor" stroke="#05131D" stroke-width="1.8"/><circle cx="10" cy="10" r="3" fill="#FFE68A" stroke="#05131D" stroke-width="1.2"/></svg>';

function empty(){return {sets:[],themes:[],figs:[]};}
function load(){
  try{
    const o=JSON.parse(localStorage.getItem(LS)||'null');
    if(!o||typeof o!=='object')return empty();
    const arr=k=>Array.isArray(o[k])?o[k].map(String).filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i):[];
    return {sets:arr('sets'),themes:arr('themes'),figs:arr('figs')};
  }catch(e){return empty();}
}
function save(o){try{localStorage.setItem(LS,JSON.stringify({sets:o.sets.slice(),themes:o.themes.slice(),figs:o.figs.slice()}));}catch(e){}}
let FAV=load();
const bag=kind=>kind==='set'?'sets':kind==='theme'?'themes':'figs';

function figKeys(id){
  const out=[];const add=x=>{if(x!=null&&x!==''&&out.indexOf(String(x))<0)out.push(String(x));};
  add(id);
  try{if(typeof figIds==='function'){const r=figIds(id);if(r){add(r.fig);add(r.bl);if(r.bo!=null)add(r.bo);}}}catch(e){}
  return out;
}
function has(kind,id){
  const arr=FAV[bag(kind)];if(!arr||!arr.length)return false;
  if(kind!=='fig')return arr.indexOf(String(id))>=0;
  const keys=figKeys(id);
  return arr.some(x=>keys.indexOf(String(x))>=0);
}
function toggle(kind,id,on){
  id=String(id||'');if(!id)return has(kind,id);
  const k=bag(kind);const arr=FAV[k];
  const already=has(kind,id);
  const want=on==null?!already:!!on;
  if(want&&!already)arr.push(kind==='fig'?figKeys(id)[0]:id);
  if(!want&&already){
    if(kind==='fig'){const keys=figKeys(id);FAV.figs=arr.filter(x=>keys.indexOf(String(x))<0);}
    else FAV[k]=arr.filter(x=>x!==id);
  }
  save(FAV);return want;
}

function setThemeOf(num){
  try{if(typeof setTheme==='function')return setTheme(num);}catch(e){}
  try{if(typeof SETS!=='undefined'&&SETS[num]&&typeof THEMES!=='undefined'){const t=THEMES[SETS[num][2]];if(t)return t[0];}}catch(e){}
  return '';
}
function figThemeName(id){
  try{
    const figs=typeof allFigs==='function'?allFigs(typeof owned!=='undefined'?owned:{},typeof extras!=='undefined'?extras:null):{};
    if(figs[id]&&figs[id].theme)return figs[id].theme;
  }catch(e){}
  return '';
}

let setView='all',figView='all',lastSetList=null,expanding=false;

function favBtn(kind,id,extra){
  const on=has(kind,id);
  const label=(on?'Remove from favorites: ':'Favorite ')+(kind==='theme'?id:kind==='set'?'this set':'this minifig');
  return `<button type="button" class="ff-fav${extra?' '+extra:''}" data-ff="${H(kind)}" data-ff-id="${H(id)}" aria-pressed="${on?'true':'false'}" aria-label="${H(label)}" title="${H(label)}">${STUD}</button>`;
}

function bindFav(root){
  (root||document).querySelectorAll('.ff-fav').forEach(b=>{
    if(b._ff)return;b._ff=1;
    const go=e=>{e.preventDefault();e.stopPropagation();
      const kind=b.getAttribute('data-ff'),id=b.getAttribute('data-ff-id');
      const on=toggle(kind,id);
      refreshMarks();
      if(kind==='theme'||setView==='fav'||figView==='fav')refreshViews();
      else paintBtn(b,kind,id,on);
    };
    b.addEventListener('click',go);
    b.addEventListener('pointerdown',e=>e.stopPropagation());
  });
}
function paintBtn(b,kind,id,on){
  if(on==null)on=has(kind,id);
  b.setAttribute('aria-pressed',on?'true':'false');
  const label=(on?'Remove from favorites: ':'Favorite ')+(kind==='theme'?id:kind==='set'?'this set':'this minifig');
  b.setAttribute('aria-label',label);b.title=label;
}
function refreshMarks(){
  document.querySelectorAll('.ff-fav[data-ff]').forEach(b=>paintBtn(b,b.getAttribute('data-ff'),b.getAttribute('data-ff-id')));
}

function cardMatchesFav(kind,id,theme){
  if(has(kind,id))return true;
  if(theme&&has('theme',theme))return true;
  return false;
}

function favCount(which){return which==='sets'?FAV.sets.length+FAV.themes.length:FAV.figs.length+FAV.themes.length;}
function applyChip(b){
  const which=b.closest&&b.closest('#myfigs')?'figs':'sets';
  const v=b.getAttribute('data-ff-view');
  if(!v)return;
  if(which==='sets'){setView=v;refreshSets();}else{figView=v;if(typeof renderFigs==='function')renderFigs();else enhanceFigView();}
}
function injectChips(ctl,which){
  if(!ctl)return;
  const n=favCount(which);
  const view=which==='sets'?setView:figView;
  const miss=which==='sets';
  if(!ctl.querySelector('.ff-chips')){
    ctl.insertAdjacentHTML('beforeend',`<span class="ff-chips" role="group" aria-label="${which==='sets'?'Set view':'Minifig view'}">
<button type="button" class="ff-chip" data-ff-view="all" aria-pressed="${view==='all'?'true':'false'}">All</button>
<button type="button" class="ff-chip" data-ff-view="fav" aria-pressed="${view==='fav'?'true':'false'}">Favorites${n?` (${n})`:''}</button>
${miss?`<button type="button" class="ff-chip" data-ff-view="miss" aria-pressed="${view==='miss'?'true':'false'}">Missing figs</button>`:''}
</span>`);
  }
  ctl.querySelectorAll('[data-ff-view]').forEach(b=>{
    const v=b.getAttribute('data-ff-view');
    b.setAttribute('aria-pressed',v===view?'true':'false');
    if(v==='fav')b.textContent='Favorites'+(n?` (${n})`:'');
  });
}

function enhanceSetView(){
  const el=document.getElementById('mysets');if(!el)return;
  const ctl=el.querySelector('.setctl');
  if(ctl)injectChips(ctl,'sets');
  // Expand the 30-set cap when a filter needs every card.
  const more=document.getElementById('setmore');
  if(!expanding&&(setView==='fav'||setView==='miss')&&more&&/Show all/i.test(more.textContent||'')){
    expanding=true;try{more.click();}finally{expanding=false;}
  }
  el.querySelectorAll('.setcard[data-num]').forEach(c=>{
    const id=c.getAttribute('data-num');
    if(!c.querySelector(':scope > .ff-fav'))c.insertAdjacentHTML('beforeend',favBtn('set',id,'ff-card'));
    c.classList.toggle('ff-on',has('set',id));
  });
  // Theme headers: pin a data-theme and a favorite stud.
  const grid=el.querySelector('.sets');
  if(grid){
    let theme='';
    [...grid.children].forEach(n=>{
      if(n.classList.contains('setgroup')){
        theme=(n.getAttribute('data-theme')||n.textContent||'').trim();
        // if we already inserted a button, data-theme is set and text includes no button text if we used a label span
        if(!n.getAttribute('data-theme')){
          const name=theme;
          n.setAttribute('data-theme',name);
          n.innerHTML=`<span class="ff-thn">${H(name)}</span>${favBtn('theme',name,'ff-theme')}`;
        }
        n.classList.toggle('ff-on',has('theme',n.getAttribute('data-theme')));
        theme=n.getAttribute('data-theme');
      }else if(n.classList.contains('setcard')){
        const id=n.getAttribute('data-num');
        const th=theme||setThemeOf(id);
        n.setAttribute('data-theme',th);
      }
    });
    pinFavoriteThemes(grid);
  }
  bindFav(el);
  applySetView(el);
}

function pinFavoriteThemes(grid){
  if(!grid||setView!=='all')return;
  const sel=document.getElementById('setsort');
  if(sel&&sel.value!=='theme')return;
  if(!FAV.themes.length)return;
  const groups=[];let cur=null;
  [...grid.children].forEach(n=>{
    if(n.classList.contains('setgroup')){cur={head:n,cards:[]};groups.push(cur);}
    else if(cur)cur.cards.push(n);
  });
  if(!groups.length)return;
  const fav=groups.filter(g=>has('theme',g.head.getAttribute('data-theme')));
  const rest=groups.filter(g=>!has('theme',g.head.getAttribute('data-theme')));
  if(!fav.length)return;
  const ordered=fav.concat(rest);
  ordered.forEach(g=>{grid.appendChild(g.head);g.cards.forEach(c=>grid.appendChild(c));});
}

function applySetView(el){
  const grid=el.querySelector('.sets');
  let miss=el.querySelector('.ff-miss');
  if(setView==='miss'){
    if(grid)grid.hidden=true;
    const more=document.getElementById('setmore');if(more)more.hidden=true;
    if(!miss){miss=document.createElement('div');miss.className='ff-miss';el.appendChild(miss);}
    miss.hidden=false;paintMissing(miss);
    const h=el.querySelector('h3');if(h){const n=(StudFavs.missingFigs().sets||[]).length;h.textContent='Missing figs'+(n?` (${n} set${n===1?'':'s'})`:'');}
    return;
  }
  if(grid)grid.hidden=false;
  const more=document.getElementById('setmore');if(more)more.hidden=false;
  if(miss)miss.hidden=true;
  if(setView==='fav'){
    let shown=0,total=0;
    el.querySelectorAll('.setcard[data-num]').forEach(c=>{
      total++;
      const id=c.getAttribute('data-num'),th=c.getAttribute('data-theme')||setThemeOf(id);
      const on=cardMatchesFav('set',id,th);c.hidden=!on;if(on)shown++;
    });
    el.querySelectorAll('.setgroup').forEach(g=>{
      const th=g.getAttribute('data-theme');
      let any=has('theme',th);
      let n=g.nextElementSibling;
      while(n&&n.classList.contains('setcard')){if(!n.hidden)any=true;n=n.nextElementSibling;}
      g.hidden=!any;
    });
    const h=el.querySelector('h3');if(h)h.textContent=`Favorites (${shown})`;
    if(!shown){
      if(grid&&!grid.querySelector('.ff-empty'))grid.insertAdjacentHTML('afterbegin','<p class="ff-empty muted">No favorite sets or themes yet. Tap the yellow stud on a set or a theme heading to add one.</p>');
    }else{const e=el.querySelector('.ff-empty');if(e)e.remove();}
  }else{
    el.querySelectorAll('.setcard[data-num], .setgroup').forEach(n=>{n.hidden=false;});
    const e=el.querySelector('.ff-empty');if(e)e.remove();
  }
}

function enhanceFigView(){
  const el=document.getElementById('myfigs');if(!el)return;
  const ctl=el.querySelector('.setctl');
  if(ctl)injectChips(ctl,'figs');
  const more=document.getElementById('figmore');
  if(!expanding&&figView==='fav'&&more&&/Show all/i.test(more.textContent||'')){
    expanding=true;try{more.click();}finally{expanding=false;}
  }
  el.querySelectorAll('.figcard').forEach(c=>{
    const id=c.getAttribute('data-id')||((c.querySelector('img.setimg')||{}).alt)||'';
    if(!id)return;
    if(!c.querySelector(':scope > .ff-fav'))c.insertAdjacentHTML('beforeend',favBtn('fig',id,'ff-card'));
    c.classList.toggle('ff-on',has('fig',id));
    const th=c.getAttribute('data-theme')||figThemeName(id);
    if(th)c.setAttribute('data-theme',th);
  });
  const grid=el.querySelector('.sets');
  if(grid){
    [...grid.children].forEach(n=>{
      if(n.classList.contains('setgroup')&&!n.getAttribute('data-theme')){
        const name=(n.textContent||'').trim();
        n.setAttribute('data-theme',name);
        n.innerHTML=`<span class="ff-thn">${H(name)}</span>${favBtn('theme',name,'ff-theme')}`;
      }
      if(n.classList.contains('setgroup'))n.classList.toggle('ff-on',has('theme',n.getAttribute('data-theme')));
    });
    if(figView==='all'){
      const sel=document.getElementById('figsort');
      if(sel&&sel.value==='theme'&&FAV.themes.length){
        const groups=[];let cur=null;
        [...grid.children].forEach(n=>{
          if(n.classList.contains('setgroup')){cur={head:n,cards:[]};groups.push(cur);}
          else if(cur)cur.cards.push(n);
        });
        const fav=groups.filter(g=>has('theme',g.head.getAttribute('data-theme')));
        const rest=groups.filter(g=>!has('theme',g.head.getAttribute('data-theme')));
        if(fav.length)fav.concat(rest).forEach(g=>{grid.appendChild(g.head);g.cards.forEach(c=>grid.appendChild(c));});
      }
    }
  }
  bindFav(el);
  if(figView==='fav'){
    let shown=0;
    el.querySelectorAll('.figcard').forEach(c=>{
      const id=c.getAttribute('data-id')||((c.querySelector('img.setimg')||{}).alt)||'';
      const th=c.getAttribute('data-theme')||figThemeName(id);
      const on=cardMatchesFav('fig',id,th);c.hidden=!on;if(on)shown++;
    });
    el.querySelectorAll('.setgroup').forEach(g=>{
      let any=has('theme',g.getAttribute('data-theme'));
      let n=g.nextElementSibling;
      while(n&&n.classList.contains('figcard')){if(!n.hidden)any=true;n=n.nextElementSibling;}
      g.hidden=!any;
    });
    const h=el.querySelector('h3');if(h)h.textContent=`Favorites (${shown})`;
    if(!shown&&grid&&!grid.querySelector('.ff-empty'))grid.insertAdjacentHTML('afterbegin','<p class="ff-empty muted">No favorite minifigs or themes yet. Tap the yellow stud on a minifig or a theme heading to add one.</p>');
  }else{
    el.querySelectorAll('.figcard, .setgroup').forEach(n=>{n.hidden=false;});
    const e=el.querySelector('.ff-empty');if(e)e.remove();
  }
}

function refreshSets(){
  if(typeof renderSets==='function'&&lastSetList)renderSets(lastSetList);
  else enhanceSetView();
}
function refreshViews(){refreshSets();if(typeof renderFigs==='function')renderFigs();else enhanceFigView();}

// ---------- missing figs (read-only; reusable shape for wishlists) ----------
function setState(id){
  try{
    if(window.StudCollEdit){
      if(StudCollEdit.isNoFigs&&StudCollEdit.isNoFigs('set',id))return 'no-figs';
      if(StudCollEdit.isDone&&StudCollEdit.isDone('set',id))return 'complete';
    }
  }catch(e){}
  const P=window.StudParts;
  try{
    if(P&&P.isPartsCompleteExceptFigs&&P.isPartsCompleteExceptFigs('set',id))return 'no-figs';
    if(P&&P.isComplete&&P.isComplete('set',id))return 'complete';
    const s=P&&P.summary&&P.summary('set',id);
    if(s&&s.state==='missing'&&(s.f|0)>0)return 'incomplete';
  }catch(e){}
  return '';
}
function figLabel(id){
  try{if(typeof figName==='function'){const n=figName(id);if(n&&n!==id)return n;}}catch(e){}
  try{if(typeof FIGNAMES!=='undefined'&&FIGNAMES[id])return FIGNAMES[id];}catch(e){}
  return id;
}
function figPicture(id){
  try{if(typeof figImg==='function')return figImg(id);}catch(e){}
  return /^fig-/i.test(id)?`https://cdn.rebrickable.com/media/sets/${encodeURIComponent(id)}.jpg`:`https://img.bricklink.com/ItemImage/MN/0/${encodeURIComponent(id)}.png`;
}
function setMissingFigs(setId){
  const out=[];
  if(typeof SETFIGS==='undefined'||!SETFIGS[setId])return out;
  const qty=Math.max(1,(typeof owned!=='undefined'&&owned&&owned[setId])|0||1);
  let haveMap={};
  try{if(window.StudParts&&StudParts.figsOwned)haveMap=StudParts.figsOwned(setId,typeof curCond==='function'?curCond('set',setId):'')||{};}catch(e){}
  for(const row of SETFIGS[setId]){
    const fid=row[0],need=(row[1]|0)*qty,got=haveMap[fid]|0;
    if(got>=need)continue;
    out.push({id:fid,name:figLabel(fid),img:figPicture(fid),need,have:got,missing:need-got});
  }
  return out;
}
function missingFigs(){
  const sets=[];
  if(typeof owned==='undefined'||!owned)return {v:1,sets:sets};
  const nums=Object.keys(owned).filter(k=>owned[k]>0);
  nums.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  for(const id of nums){
    const state=setState(id);
    if(state!=='no-figs'&&state!=='incomplete')continue;
    const figs=setMissingFigs(id);
    if(!figs.length)continue;
    const name=(typeof SETS!=='undefined'&&SETS[id]&&SETS[id][0])||id;
    const missing=figs.reduce((a,f)=>a+f.missing,0);
    sets.push({set:id,name,state,missing,figs});
  }
  return {v:1,sets};
}
function missingFigRows(){
  const rows=[];
  for(const s of missingFigs().sets)for(const f of s.figs)rows.push({set:s.set,setName:s.name,state:s.state,id:f.id,name:f.name,img:f.img,need:f.need,have:f.have,missing:f.missing});
  return rows;
}

function paintMissing(box){
  const data=missingFigs();
  if(!data.sets.length){
    box.innerHTML='<p class="ff-empty muted">No missing minifigs right now. They show here, and on the live Missing figs list in Wishlists, once a set\'s Parts checklist is Incomplete or marked No figs, for minifigs not yet ticked as owned in that set.</p>';
    return;
  }
  box.innerHTML=data.sets.map(s=>{
    const st=s.state==='no-figs'?'No figs':'Incomplete';
    const img=typeof encodeURIComponent==='function'?`https://cdn.rebrickable.com/media/sets/${encodeURIComponent(s.set)}.jpg`:'';
    return `<section class="ff-sg" data-set="${H(s.set)}">
<div class="ff-srow"><button type="button" class="ff-shead" data-ff-open="${H(s.set)}"><img alt="" src="${H(img)}" onerror="this.style.visibility='hidden'"><span class="ff-sn"><b>${H(s.name)}</b><small>${H(s.set.replace(/-1$/,''))} · ${H(st)} · ${s.missing} missing</small></span></button>
<button type="button" class="ff-wl" data-wl-offer-set="${H(s.set)}" data-wl-name="${H(s.name)}" data-wl-img="${H(img)}">Wishlist</button></div>
<ul class="ff-fl">${s.figs.map(f=>`<li class="ff-fig" data-fig="${H(f.id)}"><img alt="" src="${H(f.img)}" onerror="this.style.visibility='hidden'"><span class="ff-fn"><b>${H(f.name)}</b><small>${H(f.id)}${f.missing>1?` · ×${f.missing} missing`:' · missing'}${f.need>1?` (${f.have} of ${f.need})`:''}</small></span>
<button type="button" class="ff-wl" data-wl-offer-fig="${H(f.id)}" data-wl-name="${H(f.name)}" data-wl-img="${H(f.img)}" data-wl-from="${H(s.set)}" data-wl-qty="${f.missing||1}">Wishlist</button></li>`).join('')}</ul>
</section>`;
  }).join('');
  box.querySelectorAll('[data-ff-open]').forEach(b=>b.onclick=()=>openSetSafe(b.getAttribute('data-ff-open')));
}

function openSetSafe(num){
  try{
    if(typeof openSet==='function')openSet(num);
    else if(window.openSet)window.openSet(num);
    else{
      const c=document.querySelector('#mysets .setcard[data-num="'+CSS.escape(num)+'"]');
      if(c)c.click();
    }
  }catch(e){}
}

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
  if(box.querySelector('.ff-fav[data-ff-pop]')){
    paintBtn(box.querySelector('.ff-fav[data-ff-pop]'),kind,id);
    return;
  }
  const btn=favBtn(kind,id,'ff-pop');
  const h2=box.querySelector('h2');
  if(h2)h2.insertAdjacentHTML('afterend',btn);
  else{
    const meta=box.querySelector('.mbody .meta');
    if(meta)meta.insertAdjacentHTML('beforebegin',btn);
  }
  const b=box.querySelector('.ff-fav[data-ff]');if(b)b.setAttribute('data-ff-pop','1');
  bindFav(box);
}

// ---------- hooks ----------
if(typeof renderSets==='function'){
  const _rs=renderSets;
  renderSets=function(list){if(list)lastSetList=list;const r=_rs.apply(this,arguments);try{enhanceSetView();}catch(e){console.error('favs sets',e);}return r;};
}
if(typeof renderFigs==='function'){
  const _rf=renderFigs;
  renderFigs=function(){const r=_rf.apply(this,arguments);try{enhanceFigView();}catch(e){console.error('favs figs',e);}return r;};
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
  }).observe(document.body,{childList:true,subtree:false});
}catch(e){}

// In case render already ran before this file (it does: app.js calls render() at load).
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-ff-view]');
  if(!b)return;
  e.preventDefault();
  applyChip(b);
});
if(document.getElementById('mysets')&&document.querySelector('#mysets .setcard, #mysets .setctl'))enhanceSetView();
if(document.getElementById('myfigs')&&document.querySelector('#myfigs .figcard, #myfigs .setctl'))enhanceFigView();

const css=document.createElement('style');
css.textContent=`
#mysets .sets[hidden],#mysets .setcard[hidden],#mysets .setgroup[hidden],#mysets .ff-miss[hidden],
#myfigs .sets[hidden],#myfigs .setcard[hidden],#myfigs .figcard[hidden],#myfigs .setgroup[hidden],
#setmore[hidden],#figmore[hidden]{display:none!important}
.ff-chips{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;margin-left:4px}
.ff-chip{background:#3A3D40;color:#F2F3F2;border:2px solid #05131D;border-radius:6px;padding:6px 10px;font-weight:800;font-size:13px;min-height:36px;margin:0;cursor:pointer}
.ff-chip[aria-pressed="true"]{background:#F2CD37;color:#05131D;box-shadow:inset 0 3px 0 #FFE68A,inset 0 -3px 0 #A8861A}
.setcard,.figcard{position:relative}
.ff-fav{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;margin:0;border:2px solid #05131D;border-radius:8px;background:#05131D;color:#6C6E68;cursor:pointer;z-index:4;box-shadow:0 1px 0 #05131D}
.ff-fav .ff-stud{width:18px;height:18px;display:block}
.ff-fav[aria-pressed="true"]{background:#F2CD37;color:#F2CD37}
.ff-fav.ff-card{position:absolute;right:6px;bottom:6px}
.ff-fav.ff-theme{width:28px;height:28px;margin-left:6px;vertical-align:middle;flex:0 0 auto}
.ff-fav.ff-pop{position:absolute;right:48px;top:8px}
.setgroup{display:flex;align-items:center;gap:4px}
.setgroup .ff-thn{min-width:0}
.ff-miss{margin-top:8px;display:flex;flex-direction:column;gap:12px}
.ff-sg{background:#1B2A34;border:2px solid #05131D;border-radius:10px;overflow:hidden}
.ff-srow{display:flex;align-items:stretch;background:#0A3463;border-bottom:2px solid #05131D;gap:0}
.ff-srow .ff-shead{flex:1;min-width:0;border-bottom:0}
.ff-srow .ff-wl{align-self:center;margin:0 8px 0 0;flex:0 0 auto}
.ff-shead{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#0A3463;color:#F2F3F2;border:0;border-bottom:2px solid #05131D;padding:8px 10px;margin:0;cursor:pointer;min-height:52px;border-radius:0}
.ff-shead img{width:44px;height:44px;object-fit:contain;background:#F2F3F2;border-radius:6px;border:1.5px solid #05131D;flex:0 0 auto}
.ff-sn{min-width:0;display:flex;flex-direction:column;gap:2px}
.ff-sn b{font-size:14px;overflow-wrap:anywhere}
.ff-sn small,.ff-fn small{font-size:12px;color:#E4E5E2}
.ff-fl{list-style:none;margin:0;padding:6px 8px 8px;display:flex;flex-direction:column;gap:6px}
.ff-fig{display:flex;align-items:center;gap:10px;background:#3A3D40;border:1.5px solid #05131D;border-radius:8px;padding:6px}
.ff-fig img{width:48px;height:48px;object-fit:contain;background:#F2F3F2;border-radius:6px;flex:0 0 auto}
.ff-fn{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.ff-wl{margin:0;padding:6px 8px;font-size:11px;font-weight:800;background:#F2CD37;color:#05131D;border:2px solid #05131D;border-radius:6px;white-space:nowrap;cursor:pointer;min-height:36px}
.ff-fn b{font-size:13px;overflow-wrap:anywhere;color:#F2F3F2}
.ff-empty{padding:8px 2px}
@media (min-width:800px){
  .ff-fav.ff-card{width:36px;height:36px}
  .ff-fav.ff-pop{right:52px;top:10px}
}
`;
document.head.appendChild(css);

window.StudFavs={
  load,save,get:()=>({sets:FAV.sets.slice(),themes:FAV.themes.slice(),figs:FAV.figs.slice()}),
  has,toggle,setView:v=>v==null?setView:(setView=v),figView:v=>v==null?figView:(figView=v),
  missingFigs,missingFigRows,setMissingFigs,enhanceSetView,enhanceFigView,enhancePopup,refresh:refreshViews
};
})();
