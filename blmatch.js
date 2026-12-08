// blmatch.js (phase 27): "Match complete collection with BrickLink" + move the Score tab's load panel to the bottom when a collection is loaded.
// Matching = the per-item "Match BrickLink price" (blsync.js) for every set and minifig: the saved BrickLink "last 6 months sold" price for the
// item's condition becomes your own price (studUserValues), exactly like one typed by hand. Missing BrickLink prices are looked up first, in
// batches of 20, through the existing StudBL.lookup (same daily budget of 600 lookups on this device).
// Rules kept: BrickLink data and matched values stay on this device; typed/matched values never enter community sharing or share links; keys stay
// out of backups unless opted in. Nothing here reads or sends keys except through StudBL.lookup.
(function(){
'use strict';
const JOB='studBLMatch',UV='studUserValues';
const GAP_MS=1500;          // pause between Worker requests (each carries up to 20 items)
const RUN_LOOKUPS=400;     // most BrickLink lookups one run may use, so the daily 600 keeps some for the normal sync
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isDemo=()=>{try{return localStorage.getItem('studDemo')==='true';}catch(e){return false;}};
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
const money=(v,cur)=>{try{return new Intl.NumberFormat('en-US',{style:'currency',currency:cur||'USD'}).format(v);}catch(e){return (+v).toFixed(2)+' '+(cur||'');}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
function plan(rematch){
  const all=items(),todo=[],skipped=[];
  all.forEach(it=>{if(!rematch&&hasOwn(it.key))skipped.push(it);else todo.push(it);});
  return {all,todo,skipped};
}
function needsLookup(it){const m=BL().matchPrice(it);return !m.ok&&m.why==='none';}

// ---------- job state (saved so an interrupted run can resume) ----------
let job=ld(JOB,null),running=false,paused=false,cancelled=false;
const saveJob=()=>{if(job)sv(JOB,job);else try{localStorage.removeItem(JOB);}catch(e){}};
function newJob(rematch){const p=plan(rematch);return {v:1,rematch:!!rematch,queue:p.todo.map(it=>({key:it.key,type:it.type,no:it.no,nu:it.nu})),i:0,total:p.todo.length,skipHave:p.skipped.length,
  matched:0,lookups:0,runLookups:0,fails:[],state:'running',started:Date.now()};}
const byKey=()=>{const m={};items().forEach(it=>{m[it.key]=it;});return m;};

// ---------- applying a match: same result as the per-item button (your own price, studUserValues) ----------
function applyMatch(it,m){
  const u=userVals();const old=u[it.key]||null;
  u[it.key]={v:+(+m.v).toFixed(2),cur:m.cur||'USD',d:today()};
  sv(UV,u);
  job.matched++;(job.undo=job.undo||[]).push([it.key,old]);
}
function undoJob(){
  if(!job||!job.undo)return 0;const u=userVals();let n=0;
  job.undo.forEach(([k,old])=>{if(old)u[k]=old;else delete u[k];n++;});
  sv(UV,u);job.undo=[];job.state='undone';saveJob();refreshValues();return n;
}
// collection.js keeps your own prices in memory from page load, so new ones show after a reload (Cole hook: StudCollection.reloadUser()).
function refreshValues(){
  try{if(window.StudCollection&&typeof StudCollection.reloadUser==='function'){StudCollection.reloadUser();if(typeof render==='function')render(owned);return true;}}catch(e){}
  return false;
}
const coleHook=()=>!!(window.StudCollection&&typeof StudCollection.reloadUser==='function');

// ---------- the run ----------
async function run(){
  if(running||!job)return;running=true;paused=false;cancelled=false;job.state='running';job.runLookups=0;saveJob();paint();
  const map=byKey(),tried=new Set();const batchN=BL().BATCH||20;
  try{
    while(job.i<job.queue.length){
      if(paused||cancelled)break;
      // 1) lookups: items in this window with no saved BrickLink price, while connected and within budgets
      const win=job.queue.slice(job.i,job.i+batchN).map(q=>map[q.key]).filter(Boolean);
      const need=win.filter(it=>needsLookup(it)&&!tried.has(it.key));
      if(need.length&&BL().connected()){
        const left=BL().budget();
        if(!left||job.runLookups>=RUN_LOOKUPS){job.state='capped';break;}
        const n=Math.min(need.length,left,RUN_LOOKUPS-job.runLookups,batchN);
        need.slice(0,n).forEach(it=>tried.add(it.key));
        const r=await BL().lookup(need.slice(0,n));
        job.lookups+=n;job.runLookups+=n;
        if(r&&!r.ok&&r.error&&/OAUTH|TOKEN|SIGNATURE|CONSUMER|401|403/i.test(String(r.error))){job.state='auth';job.err=String(r.error).slice(0,120);break;}
        if(r&&!r.ok&&/budget/i.test(String(r.error||''))){job.state='capped';break;}
        await sleep(GAP_MS);
        continue; // re-check the same window now that prices are saved
      }
      // 2) match each item in the window
      for(const q of job.queue.slice(job.i,job.i+batchN)){
        if(paused||cancelled)break;
        const it=map[q.key];job.i++;
        if(!it){job.fails.push({label:q.key,why:'no longer in your collection'});continue;}
        if(!job.rematch&&hasOwn(it.key)){job.skipHave++;continue;}
        const m=BL().matchPrice(it);
        if(m.ok){applyMatch(it,m);continue;}
        let why;
        if(m.why==='cur')why=`BrickLink price is in ${m.cur}, your collection uses ${BL().wantCur()}`;
        else if(!BL().connected())why='BrickLink is not connected';
        else{const r=BL().rec&&BL().rec(it.key,it.nu);why=r&&r.err?'lookup failed: '+String(r.err).slice(0,80):`no ${it.nu==='N'?'new':'used'} sales on BrickLink in the last 6 months`;}
        job.fails.push({label:label(it),why});
      }
      saveJob();
      if(job.matched)refreshValues(); // after each batch: values and totals update on screen
      paint();
    }
    if(cancelled)job.state='cancelled';else if(paused&&job.state==='running')job.state='paused';
    else if(job.i>=job.queue.length&&['running','capped'].includes(job.state))job.state='done';
  }catch(e){job.state='error';job.err=String(e&&e.message||e).slice(0,120);}
  running=false;job.pendingReload=job.matched>0&&!coleHook();saveJob();
  if(job.matched)refreshValues();
  paint();
}

// ---------- UI ----------
function budgetLine(){const b=BL();const left=b&&b.budget?b.budget():0,max=b&&b.DAILY_BUDGET||600;
  return `BrickLink lookups left today on this device: ${left} of ${max}. One run uses at most ${RUN_LOOKUPS}, and up to 20 items per request, one request every ${GAP_MS/1000} s.`;}
function summaryHTML(){
  if(!job)return '';
  const st=job.state,done=job.i,left=Math.max(0,job.queue.length-job.i);
  const head={running:'Matching…',paused:'Paused',cancelled:'Cancelled',done:'Finished',capped:'Stopped at the lookup limit',auth:'Stopped: BrickLink did not accept your keys',error:'Stopped by an error',undone:'Undone'}[st]||st;
  let h=`<div class="blm-sum" role="status" aria-live="polite"><b>${H(head)}</b> ${done} of ${job.queue.length} checked · <b>${job.matched}</b> matched`;
  if(job.skipHave)h+=` · ${job.skipHave} already had your own price (skipped)`;
  if(job.fails.length)h+=` · ${job.fails.length} not matched`;
  if(left&&st!=='running')h+=` · ${left} left`;
  h+='</div>';
  if(st==='capped')h+=`<p class="muted small">Today's BrickLink lookups are used up for this run. Tap Resume ${BL().budget()?'now':'tomorrow'} to continue where it stopped.</p>`;
  if(job.err&&(st==='auth'||st==='error'))h+=`<p class="muted small">${H(job.err)}</p>`;
  if(job.fails.length)h+=`<details class="blm-fails"><summary>Items not matched (${job.fails.length})</summary><ul>${job.fails.map(f=>`<li><b>${H(f.label)}</b> <span class="muted small">${H(f.why)}</span></li>`).join('')}</ul></details>`;
  if(job.matched&&job.pendingReload&&st!=='running')h+=`<p class="blm-reload">Matched prices are saved on this device and show after a reload. <button type="button" id="blm-rl">Reload now</button></p>`;
  if(job.undo&&job.undo.length&&st!=='running')h+=`<p><button type="button" id="blm-undo" class="blm-ghost">Undo this run (${job.undo.length})</button></p>`;
  return h;
}
function progressHTML(){
  if(!job||!job.queue)return '';
  const pct=job.queue.length?Math.round(job.i/job.queue.length*100):100;
  let h=`<div class="blm-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>`;
  h+=summaryHTML();
  h+='<div class="blm-acts">';
  if(job.state==='running')h+='<button type="button" id="blm-pause">Pause</button><button type="button" id="blm-cancel" class="blm-ghost">Cancel</button>';
  else if(['paused','capped','auth','error'].includes(job.state)&&job.i<job.queue.length)h+='<button type="button" id="blm-resume" class="blm-go">Resume</button><button type="button" id="blm-cancel" class="blm-ghost">Cancel</button>';
  else h+='<button type="button" id="blm-new" class="blm-ghost">New run</button>';
  h+='</div>';
  return h;
}
function setupHTML(){
  const b=BL(),conn=b&&b.connected&&b.connected();
  const p=plan(false),pa=plan(true);
  const nl=p.todo.filter(needsLookup).length;
  let h=`<p class="muted small">Copies the BrickLink "last 6 months sold" price for each item's condition into <b>your own price</b>, the same as pressing <b>Match BrickLink price</b> on each item. By default every item is updated, including prices you set yourself. Untick the box to only fill items with no own price yet. Prices and matches stay on this device.</p>`;
  if(isDemo())return h+'<p class="blm-warn">Matching is off in the demo collection.</p>';
  if(!conn)h+=`<p class="blm-warn">BrickLink isn't connected. Saved BrickLink prices can still be matched; connect BrickLink on the Value tab to look up the rest.</p>`;
  h+=`<p id="blm-counts"><b>${pa.todo.length}</b> item${pa.todo.length===1?'':'s'} will be updated (${p.skipped.length} already have your own price and will be replaced). ${pa.todo.filter(needsLookup).length} need a BrickLink lookup.</p>`;
  h+=`<label class="blm-opt"><input type="checkbox" id="blm-rematch" checked> <span>Update all, replacing prices I already set (${pa.todo.length} items)</span></label>`;
  h+=`<p class="muted small">${H(budgetLine())}</p>`;
  h+=`<button type="button" id="blm-start" class="blm-go"${pa.todo.length?'':' disabled'}>Start matching</button>`;
  if(job&&job.queue&&job.i<job.queue.length&&job.state!=='done')h+=`<p class="muted small">An earlier run stopped at ${job.i} of ${job.queue.length}.</p>`;
  return h;
}
function bodyHTML(){
  if(job&&job.queue&&job.state!=='setup')return progressHTML();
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
  // an interrupted run (tab closed mid-way) shows as paused so it can be resumed
  if(job&&job.state==='running'&&!running){job.state='paused';saveJob();}
  paint();setTimeout(()=>{const c=bg.querySelector('.mclose');if(c)c.focus();},40);
}
function paint(){
  const body=document.getElementById('blm-body');if(!body)return;
  body.innerHTML=bodyHTML();
  const on=(id,fn)=>{const b=body.querySelector('#'+id);if(b)b.onclick=fn;};
  on('blm-start',()=>{const rm=body.querySelector('#blm-rematch');job=newJob(rm&&rm.checked);saveJob();run();});
  on('blm-pause',()=>{paused=true;});
  const rm=body.querySelector('#blm-rematch');
  if(rm)rm.onchange=()=>{const p=plan(false),pa=plan(true),all=rm.checked;const todo=all?pa.todo:p.todo,nl=todo.filter(needsLookup).length;
    const c=body.querySelector('#blm-counts');if(c)c.innerHTML=all?`<b>${todo.length}</b> item${todo.length===1?'':'s'} will be updated (${p.skipped.length} already have your own price and will be replaced). ${nl} need a BrickLink lookup.`
      :`<b>${todo.length}</b> item${todo.length===1?'':'s'} to match (${p.skipped.length} already have your own price and will be skipped). ${nl} need a BrickLink lookup.`;
    const st=body.querySelector('#blm-start');if(st)st.disabled=!todo.length;};
  on('blm-resume',()=>{run();});
  on('blm-cancel',()=>{if(running){cancelled=true;}else{job.state='cancelled';saveJob();paint();}});
  on('blm-new',()=>{job=null;saveJob();paint();});
  on('blm-undo',()=>{undoJob();if(!coleHook()){job.pendingReload=true;saveJob();}paint();});
  on('blm-rl',()=>{try{sessionStorage.setItem('studBLMatchShow','1');}catch(e){}location.reload();});
  paintButtons();
}
window.addEventListener('beforeunload',()=>{if(running&&job){job.state='paused';saveJob();}});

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
window.StudBLMatch={openSheet,plan,run:()=>run(),job:()=>job,undoJob,RUN_LOOKUPS,GAP_MS};
})();
