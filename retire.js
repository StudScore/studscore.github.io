// retire.js (phase 30): Retirement Alerts. Reads window.RETIRE_DATA (retiredata.js, Brickset exitDate per set) and compares it with TODAY in the browser.
//   exitDate before today              -> "Retired" pill
//   today up to 122 days (4 months)    -> "Retiring soon" pill
//   further out                        -> no pill; the set popup shows "Expected retirement: <date>"
//   no date in the data                -> nothing at all (dates are never guessed)
// Shown on: Collection set cards, Wishlist set rows, the set popup, and a "Retiring soon watch" list (Wishlist, My Collection, Collection history).
// Credit: Brickset (brickset.com). No emoji, no network calls, nothing leaves the device. Does not edit collection.js or lore.js.
(function(){
'use strict';
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const SOON_DAYS=122, LAST_CHANCE='https://www.lego.com/en-us/categories/retiring-soon', LIMIT=5;
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let MAP=null;
function dates(){
  if(MAP)return MAP;MAP=new Map();
  const R=window.RETIRE_DATA;if(!R||!R.byDate)return MAP;
  Object.keys(R.byDate).forEach(d=>{R.byDate[d].split(',').forEach(s=>{if(s)MAP.set(/-\d+$/.test(s)?s:s+'-1',d);});});
  return MAP;
}
const dayNum=iso=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(iso||'');return m?Math.round(Date.UTC(+m[1],+m[2]-1,+m[3])/864e5):NaN;};
const todayNum=()=>{const n=new Date();return Math.round(Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())/864e5);};
const fmt=iso=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);return m?MONTHS[+m[2]-1]+' '+(+m[3])+', '+m[1]:iso;};
// status of one set: null (no date) or {id,date,days,state:'retired'|'soon'|'later'}
function statusOf(id){
  const d=dates().get(id);if(!d)return null;
  const n=dayNum(d);if(isNaN(n))return null;
  const days=n-todayNum();
  return {id,date:d,days,state:days<0?'retired':days<=SOON_DAYS?'soon':'later'};
}
const away=days=>{const a=Math.abs(days);
  const t=a===0?'today':a===1?'1 day':a<60?a+' days':a<730?Math.round(a/30.4)+' months':Math.round(a/365.25*10)/10+' years';
  return days===0?'today':days<0?t+' ago':'in '+t;};
const pillHTML=s=>s?(s.state==='retired'?'<span class="rt-pill rt-ret" data-rt="retired" title="Retired '+H(fmt(s.date))+' (Brickset)">Retired</span>':s.state==='soon'?'<span class="rt-pill rt-soon" data-rt="soon" title="Expected retirement '+H(fmt(s.date))+' (Brickset)">Retiring soon</span>':''):'';
const setInfo=id=>(typeof SETS!=='undefined'&&SETS[id])||null;
const ownedMap=()=>{try{return owned||{};}catch(e){return {};}};
const num=id=>String(id).replace(/-1$/,'');

// ---------- Collection cards ----------
function decorateCards(){
  document.querySelectorAll('#mysets .setcard[data-num]').forEach(c=>{
    const id=c.getAttribute('data-num'),st=statusOf(id),old=c.querySelector('.rt-pill'),want=st&&st.state!=='later'?st.state:'';
    if(old&&old.getAttribute('data-rt')===want)return;
    if(old)old.remove();if(!want)return;
    const info=c.querySelector('.setinfo');if(!info)return;
    const w=document.createElement('div');w.className='rt-wrap';w.innerHTML=pillHTML(st);info.appendChild(w);
  });
}
// ---------- Wishlist rows ----------
function wishSetIds(){
  const out={};try{const d=window.StudWish&&StudWish.get&&StudWish.get();(d&&d.lists||[]).forEach(l=>(l.items||[]).forEach(it=>{if(it.kind==='set'&&it.iid)out[it.iid]=it.id;}));}catch(e){}
  return out;
}
function decorateWish(){
  const rows=document.querySelectorAll('#wishbox li.wl-it');if(!rows.length)return;
  const map=wishSetIds();
  rows.forEach(li=>{
    const id=map[li.getAttribute('data-iid')],st=id?statusOf(id):null,old=li.querySelector('.rt-pill'),want=st&&st.state!=='later'?st.state:'';
    if(old&&old.getAttribute('data-rt')===want)return;
    if(old)old.remove();if(!want)return;
    const b=li.querySelector('.wl-tx b');if(!b)return;
    b.insertAdjacentHTML('afterend',pillHTML(st));
  });
}
// ---------- Set popup ----------
function modalSetId(modal){
  try{if(window.StudDetail&&StudDetail.modalInfo){const i=StudDetail.modalInfo(modal);if(i)return i.kind==='set'?i.id:null;}}catch(e){}
  const a=modal.querySelector('a[href*="/sets/"]');const m=a&&a.getAttribute('href').match(/\/sets\/([^/?#]+)/);return m?decodeURIComponent(m[1]):null;
}
function popupHTML(s){
  const tone=s.state==='retired'?'rt-ret':s.state==='soon'?'rt-soon':'rt-later';
  const label=s.state==='retired'?'Retired':s.state==='soon'?'Retiring soon':'';
  const when=s.state==='retired'?'Brickset lists this set as retired on '+fmt(s.date)+' ('+away(s.days)+').':
    s.state==='soon'?'Expected to leave LEGO.com on or around '+fmt(s.date)+' ('+away(s.days)+').':
    'Not urgent: about '+Math.round(s.days/30.4)+' months away ('+away(s.days)+').';
  return `<section class="rt-box ${tone}" id="rt-popup"><div class="rt-h"><span class="rt-lab">Expected retirement</span>${label?pillHTML(s):''}</div>
<p class="rt-d"><b>${H(fmt(s.date))}</b></p><p class="rt-s">${H(when)}</p>
${s.state==='soon'?`<p class="rt-s"><a class="rt-ll" href="${LAST_CHANCE}" target="_blank" rel="noopener noreferrer">See LEGO.com Last Chance (retiring soon)</a></p>`:''}
<p class="rt-cr">Dates from <a href="https://brickset.com/sets/${H(s.id)}" target="_blank" rel="noopener noreferrer">Brickset</a>. They are estimates and can change.</p></section>`;
}
function enhanceModal(modal){
  if(!modal||!modal.isConnected||modal.getAttribute('data-rt'))return;
  const id=modalSetId(modal);if(!id||!setInfo(id))return;
  modal.setAttribute('data-rt','1');
  const s=statusOf(id);if(!s)return;
  const body=modal.querySelector('.mbody');if(!body)return;
  const tmp=document.createElement('div');tmp.innerHTML=popupHTML(s);
  const meta=body.querySelector('.meta');
  if(meta)meta.insertAdjacentElement('afterend',tmp.firstElementChild);else body.insertBefore(tmp.firstElementChild,body.firstChild);
}
// ---------- Retiring soon watch ----------
// My Collection: owned sets retiring within 4 months. Wishlist tab: wishlisted sets retiring within 4 months that are NOT owned (owned + wishlisted shows only on My Collection).
// Collection history: combined owned + wishlist (unchanged).
const watchOpen={};     // mount id -> show all
function watchItems(scope){
  const seen=new Map(),own=ownedMap(),isOwn=id=>{if((own[id]||0)>0)return true;const b=String(id).replace(/-\d+$/,'');return Object.keys(own).some(k=>(own[k]||0)>0&&k.replace(/-\d+$/,'')===b);};
  if(scope!=='wish')Object.keys(ownedMap()).forEach(id=>{if(ownedMap()[id]>0&&setInfo(id)){const s=statusOf(id);if(s&&s.state==='soon')seen.set(id,{s,own:true,wish:false});}});
  const w=wishSetIds();Object.keys(w).forEach(iid=>{const id=w[iid];if(!setInfo(id))return;if(scope==='wish'&&isOwn(id))return;if(scope==='coll')return;const s=statusOf(id);if(!s||s.state!=='soon')return;const x=seen.get(id);if(x)x.wish=true;else seen.set(id,{s,own:false,wish:true});});
  return [...seen.values()].sort((a,b)=>a.s.days-b.s.days||setInfo(a.s.id)[0].localeCompare(setInfo(b.s.id)[0]));
}
function watchHTML(key){
  const items=watchItems(key);if(!items.length)return '';
  const all=!!watchOpen[key],shown=all?items:items.slice(0,LIMIT);
  const tag=x=>x.own&&x.wish?'Owned, wishlist':x.own?'Owned':'Wishlist';
  return `<h3 class="rt-wh">Retiring soon watch <span class="rt-n">${items.length}</span></h3>
<p class="rt-ws">${key==='wish'?'Sets on your wishlist':key==='coll'?'Sets you own':'Sets you own or want'} that Brickset expects to retire within 4 months.</p>
<ul class="rt-wl">${shown.map(x=>{const d=setInfo(x.s.id);return `<li><button type="button" class="rt-row" data-rt-open="${H(x.s.id)}"><span class="rt-nm">${H(d[0])}</span><span class="rt-sub">#${H(num(x.s.id))} &middot; ${H(fmt(x.s.date))} &middot; ${H(away(x.s.days))}</span><span class="rt-tag">${tag(x)}</span></button></li>`;}).join('')}</ul>
${items.length>LIMIT?`<button type="button" class="rt-more" data-rt-more="${H(key)}" aria-expanded="${all}">${all?'Show fewer':'Show all '+items.length}</button>`:''}
<p class="rt-cr">Dates from <a href="https://brickset.com" target="_blank" rel="noopener noreferrer">Brickset</a>. <a class="rt-ll" href="${LAST_CHANCE}" target="_blank" rel="noopener noreferrer">LEGO.com Last Chance</a></p>`;
}
const MOUNTS=[
  {key:'wish',id:'rt-watch-wish',host:()=>$('tab-wish'),place:(h,el)=>{const b=$('wishbox');if(b)b.before(el);else h.appendChild(el);}},
  {key:'coll',id:'rt-watch-coll',host:()=>$('tab-sets'),place:(h,el)=>{h.insertBefore(el,h.firstChild);}},
  {key:'hist',id:'rt-watch-hist',host:()=>$('tab-history'),place:(h,el)=>{const b=$('histbox');if(b)b.before(el);else h.appendChild(el);}}
];
function paintWatch(){
  MOUNTS.forEach(m=>{
    const host=m.host();if(!host)return;
    let el=$(m.id);
    if(!el){el=document.createElement('section');el.id=m.id;el.className='rt-watch';el.setAttribute('aria-label','Retiring soon watch');m.place(host,el);}
    const html=watchHTML(m.key);
    if(el.getAttribute('data-sig')!==html){el.innerHTML=html;el.setAttribute('data-sig',html);}
    el.hidden=!html;
  });
}
function refresh(){decorateCards();decorateWish();paintWatch();}
let timer=0;const later=()=>{clearTimeout(timer);timer=setTimeout(refresh,60);};

function onClick(e){
  const t=e.target;if(!t.closest)return;
  const o=t.closest('[data-rt-open]');if(o){if(typeof openSet==='function')openSet(o.getAttribute('data-rt-open'));return;}
  const m=t.closest('[data-rt-more]');if(m){const k=m.getAttribute('data-rt-more');watchOpen[k]=!watchOpen[k];paintWatch();const nb=document.querySelector('[data-rt-more="'+k+'"]');if(nb)try{nb.focus({preventScroll:true});}catch(x){}}
}
function injectCSS(){
  if($('rt-css'))return;const s=document.createElement('style');s.id='rt-css';
  s.textContent=`
.rt-pill{display:inline-block;max-width:100%;box-sizing:border-box;font-size:10px;line-height:1.3;font-weight:800;text-transform:uppercase;letter-spacing:.05em;border-radius:4px;padding:1px 6px;border:1px solid #05131D;white-space:nowrap}
.rt-pill.rt-soon{background:#FE8A18;color:#05131D}
.rt-pill.rt-ret{background:#D5D7D3;color:#05131D}
.rt-wrap{margin-top:4px}
#wishbox .rt-pill{margin-left:6px;vertical-align:middle}
.rt-watch{background:#6B5A5A;border-left:6px solid #FE8A18;border-radius:8px;padding:8px 12px 10px;margin:0 0 12px;color:#F2F3F2;min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}
.rt-watch[hidden]{display:none}
.rt-wh{margin:0;font-size:16px;color:#FE8A18}.rt-n{background:#FE8A18;color:#05131D;border-radius:10px;padding:0 8px;font-size:12px;margin-left:4px}
.rt-ws{margin:2px 0 8px;font-size:12px;color:#D5D7D3}
.rt-wl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.rt-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;width:100%;margin:0;text-align:left;background:#6C6E68;color:#F2F3F2;border:0;border-left:6px solid #FE8A18;border-radius:8px;padding:8px 10px;font-weight:600;font-size:14px;cursor:pointer;box-sizing:border-box}
.rt-nm{font-weight:800;flex:1 1 150px;min-width:0}.rt-sub{font-size:12px;color:#EDEEEC;flex:1 1 100%}
.rt-tag{font-size:11px;text-transform:uppercase;letter-spacing:.06em;font-weight:800;border-radius:4px;padding:1px 6px;background:#05131D;color:#F2F3F2}
.rt-more{margin:8px 0 0;padding:6px 12px;min-height:36px;background:#0A3463;color:#F2F3F2;border:2px solid #05131D;border-radius:8px;font-weight:800;font-size:13px}
.rt-cr{margin:8px 0 0;font-size:12px;color:#D5D7D3}.rt-cr a,.rt-ll{color:#F2CD37;font-weight:700}
.rt-box{background:#6C6E68;border-left:6px solid #D5D7D3;border-radius:8px;padding:8px 12px;margin:10px 0;color:#F2F3F2;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box}
.rt-box.rt-soon{border-left-color:#FE8A18}.rt-box.rt-later{border-left-color:#3D82D9}
.rt-h{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.rt-lab{font-size:12px;text-transform:uppercase;letter-spacing:.06em;font-weight:800;color:#F2CD37}
.rt-d{margin:4px 0 0;font-size:18px}.rt-s{margin:4px 0 0;font-size:14px}.rt-box .rt-cr{margin-top:6px}
`;
  document.head.appendChild(s);
}
function watchModals(){
  const run=()=>{const m=$('setmodal');if(m)requestAnimationFrame(()=>requestAnimationFrame(()=>enhanceModal(m)));};
  new MutationObserver(ms=>{for(const r of ms)r.addedNodes.forEach(n=>{if(n.id==='setmodal')run();});}).observe(document.body,{childList:true});
  run();
}
function observe(){
  [['mysets'],['wishbox']].forEach(([id])=>{const el=$(id);if(el)new MutationObserver(later).observe(el,{childList:true,subtree:true});});
  window.addEventListener('studscore:tab',()=>{later();});
  window.addEventListener('storage',later);
}
function init(){
  injectCSS();
  document.addEventListener('click',onClick);
  observe();watchModals();refresh();
  [500,2000].forEach(ms=>setTimeout(refresh,ms));
  window.StudRetire={statusOf,refresh,soonDays:SOON_DAYS,watchItems,count:()=>dates().size};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
