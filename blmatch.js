// blmatch.js (phase 27; phase 28: copies the saved BrickLink prices, no lookups): "Match complete collection with BrickLink"
// + move the Score tab's load panel to the bottom when a collection is loaded.
// Phase 28: one press copies the BrickLink price the app ALREADY has saved for every set and minifig (the price its BrickLink box shows)
// into "Your own estimate" (studUserValues), replacing prices you set yourself. No BrickLink lookups, no batches, no daily budget used.
// Items with no saved BrickLink price are skipped and listed. Undo puts back the previous own prices.
// Rules kept: BrickLink data and matched values stay on this device; typed/matched values never enter community sharing or share links.
(function(){
'use strict';
const JOB='studBLMatch',UV='studUserValues';
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isDemo=()=>{try{return localStorage.getItem('studDemo')==='true';}catch(e){return false;}};
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
const money=(v,cur)=>{try{return new Intl.NumberFormat('en-US',{style:'currency',currency:cur||'USD'}).format(v);}catch(e){return (+v).toFixed(2)+' '+(cur||'');}};
const BL=()=>window.StudBL||null;

// ---------- items ----------
function label(it){
  if(it.type==='SET'){const s=typeof SETS!=='undefined'&&SETS[it.key];return it.key.replace(/-1$/,'')+(s?' '+s[0]:'');}
  const id=it.key.slice(4);let n='';try{n=typeof figName==='function'?figName(id):'';}catch(e){}
  return (n&&n!==id?n+' ':'')+'('+id+')';
}
function items(){const b=BL();if(!b||!b.wanted)return [];try{return b.wanted();}catch(e){return [];}}
const userVals=()=>ld(UV,{})||{};
const hasOwn=k=>{const u=userVals()[k];return !!(u&&u.v>0);};
let job=ld(JOB,null);
const saveJob=()=>{if(job)sv(JOB,job);else try{localStorage.removeItem(JOB);}catch(e){}};
function applyMatch(it,m){
  const u=userVals();const old=u[it.key]||null;
  u[it.key]={v:+(+m.v).toFixed(2),cur:m.cur||'USD',d:today()};
  sv(UV,u);
  job.matched++;job.undo.push([it.key,old]);
}

// ---------- one press: copy the saved BrickLink price into your own price, for every set and minifig ----------
// No BrickLink lookups here: it uses exactly the price the app already has saved, the one each item's BrickLink box shows
// (blsync.js blLine reads the same record: same item, same condition, r.v). Items with no saved BrickLink price are skipped and listed.
function savedPrice(it){const m=BL()&&BL().matchPrice?BL().matchPrice(it):{ok:false,why:'none'};return m;}
function counts(){const all=items();let have=0,own=0;all.forEach(it=>{if(savedPrice(it).ok)have++;if(hasOwn(it.key))own++;});return {all:all.length,have,none:all.length-have,own};}
function runAll(){
  const all=items();
  job={v:2,queue:all.map(it=>({key:it.key})),i:all.length,total:all.length,matched:0,same:0,replaced:0,fails:[],undo:[],state:'done',started:Date.now()};
  all.forEach(it=>{
    const m=savedPrice(it);
    if(!m.ok){job.fails.push({label:label(it),why:m.why==='cur'?`saved BrickLink price is in ${m.cur}, your collection uses ${BL().wantCur()}`:`no saved BrickLink ${it.nu==='N'?'new':'used'} price yet`});return;}
    const old=userVals()[it.key]||null;
    if(old&&+old.v===+(+m.v).toFixed(2)&&(old.cur||'USD')===(m.cur||'USD')){job.same++;return;} // already that price
    applyMatch(it,m);if(old)job.replaced++;
  });
  job.pendingReload=job.matched>0&&!coleHook();saveJob();
  if(job.matched)refreshValues();
  paint();
}
function undoJob(){
  if(!job||!job.undo)return 0;const u=userVals();let n=0;
  job.undo.forEach(([k,old])=>{if(old)u[k]=old;else delete u[k];n++;});
  sv(UV,u);job.undo=[];job.state='undone';saveJob();
  if(n){job.pendingReload=!refreshValues();saveJob();}
  return n;
}
// collection.js keeps your own prices in memory from page load; Cole's StudCollection.reloadUser() re-reads them, then we re-render.
function refreshValues(){
  try{if(coleHook()){StudCollection.reloadUser();if(typeof render==='function')render(owned);return true;}}catch(e){}
  return false;
}
const coleHook=()=>!!(window.StudCollection&&typeof StudCollection.reloadUser==='function');

// ---------- UI ----------
function summaryHTML(){
  if(!job)return '';
  if(job.state==='undone')return `<div class="blm-sum" role="status" aria-live="polite"><b>Undone.</b> Your prices are back to what they were before.</div><div class="blm-acts"><button type="button" id="blm-new" class="blm-ghost">Back</button></div>`;
  let h=`<div class="blm-sum" role="status" aria-live="polite"><b>Done.</b> <b>${job.matched}</b> estimate${job.matched===1?'':'s'} set to the saved BrickLink price`;
  if(job.replaced)h+=` (${job.replaced} replaced a price you had)`;
  if(job.same)h+=` · ${job.same} already had it`;
  if(job.fails.length)h+=` · ${job.fails.length} skipped`;
  h+='</div>';
  if(job.fails.length)h+=`<details class="blm-fails"><summary>Skipped items (${job.fails.length})</summary><ul>${job.fails.map(f=>`<li><b>${H(f.label)}</b> <span class="muted small">${H(f.why)}</span></li>`).join('')}</ul></details>`;
  if(job.matched&&job.pendingReload)h+=`<p class="blm-reload">Saved on this device. Your estimates show after a reload. <button type="button" id="blm-rl">Reload now</button></p>`;
  h+='<div class="blm-acts">';
  if(job.undo&&job.undo.length)h+=`<button type="button" id="blm-undo" class="blm-ghost">Undo (${job.undo.length})</button>`;
  h+='<button type="button" id="blm-new" class="blm-ghost">Back</button></div>';
  return h;
}
function setupHTML(){
  const c=counts();
  let h=`<p class="muted small">Copies the BrickLink price the app already has saved for each set and minifig (the price in its BrickLink box) into <b>Your own estimate</b>, the same as pressing <b>Match BrickLink price</b> on each item. Prices you set yourself are replaced. It does not look up new prices; the app's normal BrickLink refresh keeps the saved prices current. Everything stays on this device.</p>`;
  if(isDemo())return h+'<p class="blm-warn">Matching is off in the demo collection.</p>';
  h+=`<p id="blm-counts"><b>${c.have}</b> of ${c.all} item${c.all===1?'':'s'} ${c.all===1?'has':'have'} a saved BrickLink price and will be updated${c.own?` (${c.own} already have your own price, which will be replaced)`:''}.${c.none?` ${c.none} have no saved BrickLink price and will be skipped.`:''}</p>`;
  h+=`<button type="button" id="blm-start" class="blm-go"${c.have?'':' disabled'}>Update all estimates</button>`;
  return h;
}
function bodyHTML(){
  if(job&&job.v===2&&job.state!=='setup')return summaryHTML();
  return setupHTML();
}
let lastFocus=null;
function closeSheet(){const bg=document.getElementById('blm-bg');if(!bg)return;document.removeEventListener('keydown',bg._esc);bg.remove();
  if(!document.querySelector('.modalbg'))document.body.classList.remove('ss-popup-open');
  if(lastFocus&&document.contains(lastFocus)){try{lastFocus.focus();}catch(e){}}lastFocus=null;}
function openSheet(){
  if(document.getElementById('blm-bg'))return;lastFocus=document.activeElement;
  const bg=document.createElement('div');bg.className='modalbg no-swipe';bg.id='blm-bg';
  bg.innerHTML=`<div class="modal ce-sheet blm-sheet" role="dialog" aria-modal="true" aria-labelledby="blm-t"><button class="mclose" type="button" aria-label="Close matching">\u2715</button>
<div class="ce-head"><h2 id="blm-t">Match complete collection with BrickLink</h2></div><div class="ce-pick" id="blm-body"></div></div>`;
  bg.onclick=e=>{if(e.target===bg)closeSheet();};document.body.appendChild(bg);document.body.classList.add('ss-popup-open');
  bg.querySelector('.mclose').onclick=closeSheet;bg._esc=e=>{if(e.key==='Escape')closeSheet();};document.addEventListener('keydown',bg._esc);
  if(job&&job.v!==2)job=null; // p27 saved a lookup run; p28 is one instant press, so start fresh
  paint();setTimeout(()=>{const c=bg.querySelector('.mclose');if(c)c.focus();},40);
}
function paint(){
  const body=document.getElementById('blm-body');if(!body)return;
  body.innerHTML=bodyHTML();
  const on=(id,fn)=>{const b=body.querySelector('#'+id);if(b)b.onclick=fn;};
  on('blm-start',()=>{runAll();});
  on('blm-new',()=>{job=null;saveJob();paint();});
  on('blm-undo',()=>{undoJob();if(!coleHook()){job.pendingReload=true;saveJob();}paint();});
  on('blm-rl',()=>{try{sessionStorage.setItem('studBLMatchShow','1');}catch(e){}location.reload();});
  paintButtons();
}

// ---------- buttons (same size as the neighbouring collection-bar buttons) ----------
const LABEL='Match complete collection with BrickLink';
function paintButtons(){
  const coll=document.getElementById('scl-open-coll');
  let row=coll&&coll.parentNode;
  if(row&&!document.getElementById('blm-open-coll')){const b=document.createElement('button');b.type='button';b.id='blm-open-coll';b.className='needs-data blm-open';b.textContent=LABEL;b.onclick=openSheet;coll.insertAdjacentElement('afterend',b);}
  const val=document.getElementById('bl-connect');
  if(val&&!document.getElementById('blm-open-value')){const anchor=val.querySelector('#blc-status')||val;const p=document.createElement('p');p.className='blm-valrow';
    p.innerHTML=`<button type="button" id="blm-open-value" class="blm-valbtn">${LABEL}</button>`;anchor.insertAdjacentElement('beforebegin',p);p.firstChild.onclick=openSheet;}
}
const css=document.createElement('style');css.id='blm-css';css.textContent=`
.blm-open{margin:8px 0 0 0;background:#0A3463;color:#F2CD37;border:2px solid #F2CD37;font-size:13.3333px;font-weight:800;padding:9px 12px;border-radius:6px;min-height:44px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;max-width:100%}
.blm-valrow{margin:8px 0}.blm-valbtn{margin:0}
.blm-sheet h2{font-size:19px}
.blm-opt{display:flex;gap:10px;align-items:flex-start;margin:10px 0;cursor:pointer}.blm-opt input{width:22px;height:22px;margin:0;accent-color:#A5CA18;flex:0 0 auto}
.blm-go{background:#F2CD37;color:#05131D;font-weight:800;border:2px solid #05131D;border-radius:6px}
.blm-ghost{background:#6B5A5A;color:#F2F3F2}
.blm-warn{background:#05131D;border-left:4px solid #F2CD37;padding:8px 10px;border-radius:4px}
.blm-bar{height:14px;border:2px solid #05131D;border-radius:7px;background:#1B2A34;overflow:hidden;margin:6px 0}.blm-bar span{display:block;height:100%;background:#A5CA18}
.blm-sum{background:#0A3463;border:2px solid #6C6E68;border-radius:8px;padding:8px 10px;margin:8px 0}
.blm-fails ul{padding-left:18px;margin:6px 0}.blm-fails li{margin:3px 0}
.blm-acts{display:flex;flex-wrap:wrap}
.blm-reload{background:#05131D;border-left:4px solid #A5CA18;padding:8px 10px;border-radius:4px}
#p27-loadfoot{margin-top:18px}
`;document.head.appendChild(css);

// ---------- Score tab: load panel + "Loaded: ..." line go to the bottom once a collection is loaded ----------
const isNote=c=>c.tagName==='P'&&/^Loaded:/.test(c.textContent.trim());
function loadedNote(){const sb=document.getElementById('scoreboard');if(!sb)return null;
  const n=[...sb.children].find(isNote);if(!n)return null;
  // scoreboard was redrawn: it made a fresh "Loaded:" line, so drop the older copy we moved to the bottom earlier
  const foot=document.getElementById('p27-loadfoot');if(foot)[...foot.children].forEach(c=>{if(c!==n&&isNote(c))c.remove();});
  return n;}
function arrangeScore(){
  const tab=document.getElementById('tab-score'),ib=document.getElementById('importbox');if(!tab||!ib)return;
  const src=document.getElementById('ce-sources'),note=loadedNote();
  let foot=document.getElementById('p27-loadfoot');
  const loaded=!document.body.classList.contains('nodata');
  if(loaded){
    if(!foot){foot=document.createElement('div');foot.id='p27-loadfoot';}
    if(foot.parentNode!==tab||foot.nextElementSibling)tab.appendChild(foot);
    [ib,src,note].forEach(el=>{if(el&&el.parentNode!==foot)foot.appendChild(el);});
    // keep the order inside the foot: load box, loaded files, Loaded: line
    if(src&&ib.nextElementSibling!==src)ib.insertAdjacentElement('afterend',src);
    if(note&&note.parentNode===foot&&foot.lastElementChild!==note)foot.appendChild(note);
  }else if(foot){
    // nothing loaded: put things back at the top, in the original order (load box, loaded files, then the size control)
    tab.insertBefore(ib,tab.firstElementChild);
    if(src)ib.insertAdjacentElement('afterend',src);
    const sb=document.getElementById('scoreboard');
    [...foot.children].forEach(c=>{if(isNote(c)&&sb&&[...sb.children].some(isNote)){c.remove();return;}if(sb)sb.insertBefore(c,sb.firstChild);});
    foot.remove();
  }
}
let arrT=0;const arrangeSoon=()=>{clearTimeout(arrT);arrT=setTimeout(()=>{try{arrangeScore();}catch(e){}try{paintButtons();}catch(e){}},30);};
function start(){
  arrangeSoon();
  const tab=document.getElementById('tab-score');
  try{new MutationObserver(arrangeSoon).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});}catch(e){}
  try{if(sessionStorage.getItem('studBLMatchShow')){sessionStorage.removeItem('studBLMatchShow');openSheet();}}catch(e){}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.StudBLMatch={openSheet,run:runAll,job:()=>job,undoJob};
})();
