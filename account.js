// account.js: optional StudScore account (phase 32). Loads after backup.js and retire.js, before polish.js.
// Sign in with a 6-digit code sent to your email; your collection then saves to the cloud and follows you to other devices.
// Signed out, nothing changes: everything stays in this browser (localStorage) and Back up / Restore keep working.
// What syncs: an allow-list only (SYNC below), packed in the backup.js file format. BrickLink prices only if you opt in.
// Never synced: BrickLink / BrickEconomy keys, share-link revoke tokens, BrickLink parts lists, demo data, display settings.
// How: whole-collection snapshots with revision numbers. A save sends base_rev; if another device saved first, the Worker
//   answers 409 and you choose "Use this device" or "Use cloud copy" (or download both first). The Worker keeps 5 versions.
//   Saves run ~10 s after a change, on open, when you come back to the page, and when the connection returns.
// Local state 'studAcct' {token,email,rev,sha,saved,device,blPrices,paused} stays on this device (never synced or backed up).
// Endpoint: window.STUD_ACCT_ENDPOINT (tests point it at a local Worker), default the StudScore Worker.
(function(){
'use strict';
const EP=String(window.STUD_ACCT_ENDPOINT||'https://studscore-community.studscore.workers.dev').replace(/\/+$/,'');
const ST='studAcct',FORMAT='studscore-backup',OPT='studBLPrices';
const DEBOUNCE=+window.STUD_ACCT_DEBOUNCE||10000;
const SYNC=['brickOwned','brickExtras','studCollBase','studCollSources','studCollEdits','studMeta','studMetaFile','studMissing','studParts',
  'studWishlists','studInvestWatch','studFavorites','studBuilds','studAchDates','studAch5','studSnapshots','studFigSnapshots','studUserValues','studBEFile','studBEValues',OPT];
const NEVER=['studBrickLinkKeys','studBrickEconomyKey','studCollShares','studPartsChk','studDemo',ST];
const APP=(()=>{try{const s=document.currentScript&&document.currentScript.src;const m=/[?&]v=([^&]+)/.exec(s||'');return m?m[1]:'dev';}catch(e){return 'dev';}})();
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS=window.localStorage,P=Storage.prototype,_set=P.setItem,_rm=P.removeItem;
const get=k=>{try{return LS.getItem(k);}catch(e){return null;}};
const J=(k,d)=>{try{const v=JSON.parse(get(k)||'null');return v==null?d:v;}catch(e){return d;}};
const st=()=>J(ST,{})||{};
function setSt(o){const n=o===null?null:Object.assign(st(),o);try{if(n===null)_rm.call(LS,ST);else _set.call(LS,ST,JSON.stringify(n));}catch(e){}return n;}
const signedIn=()=>!!st().token;
const isDemo=()=>!!J('studDemo',false);
const toast=m=>{try{if(window.StudCollEdit&&StudCollEdit.toast)return StudCollEdit.toast(m);}catch(e){}try{alert(m);}catch(e){}};
const nice=iso=>{try{const d=new Date(iso);if(isNaN(d))return '';return d.toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}catch(e){return '';}};
function ago(iso){const t=Date.parse(iso);if(!t)return '';const m=Math.round((Date.now()-t)/60000);
  if(m<1)return 'just now';if(m<60)return `${m} min ago`;const h=Math.round(m/60);if(h<24)return `${h} hour${h>1?'s':''} ago`;return 'on '+nice(iso);}
function deviceName(){const u=navigator.userAgent||'';
  const os=/iPhone/.test(u)?'iPhone':(/iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1))?'iPad':/Android/.test(u)?(/Mobile/.test(u)?'Android phone':'Android tablet'):
    /Macintosh/.test(u)?'Mac':/Windows/.test(u)?'Windows PC':/CrOS/.test(u)?'Chromebook':/Linux/.test(u)?'Linux computer':'Browser';
  const br=/Edg\//.test(u)?'Edge':/Firefox\/|FxiOS/.test(u)?'Firefox':/CriOS|Chrome\//.test(u)?'Chrome':/Safari\//.test(u)?'Safari':'';
  return br?`${os} (${br})`:os;}

// LEGO-style icon (original SVG): a blue 2x1 brick with a cloud arrow
const IC=`<svg class="acct-ic" viewBox="0 0 24 22" aria-hidden="true"><rect x="4" y="1" width="6" height="4" rx="1" fill="#0055BF" stroke="#05131D" stroke-width="1.3"/><rect x="14" y="1" width="6" height="4" rx="1" fill="#0055BF" stroke="#05131D" stroke-width="1.3"/><rect x="1.5" y="4.5" width="21" height="16" rx="2" fill="#0055BF" stroke="#05131D" stroke-width="1.6"/><path d="M8 16.5h8.2a2.6 2.6 0 0 0 .3-5.2 3.6 3.6 0 0 0-6.9-.9A2.9 2.9 0 0 0 8 16.5z" fill="#F2F3F2" stroke="#05131D" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

// ---------- what's in a copy ----------
function summarize(data){const p=k=>{try{return JSON.parse(data[k]||'null');}catch(e){return null;}};
  const own=p('brickOwned')||{},ex=p('brickExtras')||{},ed=p('studCollEdits')||{},pr=p('studParts')||{},src=p('studCollSources')||[],wl=p('studWishlists');
  const sets=Object.values(own).filter(q=>+q>0).length,copies=Object.values(own).reduce((a,q)=>a+(+q>0?+q:0),0);
  const figs=Object.values((ex&&ex.figs)||{}).reduce((a,f)=>a+((f&&+f.qty)||0),0);
  const lists=wl&&typeof wl==='object'?(Array.isArray(wl.lists)?wl.lists.length:Object.keys(wl).length):0;
  return {sets,setCopies:copies,looseFigs:figs,edits:Object.keys(ed.sets||{}).length+Object.keys(ed.figs||{}).length,
    checklists:Object.keys(pr.sets||{}).length+Object.keys(pr.figs||{}).length,files:Array.isArray(src)?src.length:0,wishlists:lists};}
const hasStuff=s=>!!s&&(s.sets+s.looseFigs+s.edits+s.checklists+s.files>0);
function localData(){const s=st(),d={};for(const k of SYNC){if(k===OPT&&!s.blPrices)continue;const v=get(k);if(v!=null)d[k]=v;}return d;}
const localHas=()=>!isDemo()&&hasStuff(summarize(localData()));
function sumLine(s){if(!s)return 'nothing saved yet';const b=[`${s.sets||0} set${s.sets===1?'':'s'}`];
  if(s.looseFigs)b.push(`${s.looseFigs} loose minifig${s.looseFigs===1?'':'s'}`);if(s.edits)b.push(`${s.edits} edit${s.edits===1?'':'s'}`);
  if(s.files)b.push(`${s.files} loaded file${s.files===1?'':'s'}`);return b.join(', ');}

// ---------- packing (allow-list only, never keys) ----------
const canon=d=>JSON.stringify(Object.keys(d).sort().map(k=>[k,d[k]]));
async function sha(d){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canon(d)));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function secretsHere(){const out=[];const add=v=>{if(typeof v==='string'&&v.trim().length>=8)out.push(v.trim());};
  const bl=J('studBrickLinkKeys',null);if(bl&&typeof bl==='object')Object.values(bl).forEach(add);
  const be=get('studBrickEconomyKey');if(be){try{const v=JSON.parse(be);if(typeof v==='string')add(v);else if(v&&typeof v==='object')Object.values(v).forEach(add);}catch(e){add(be);}}
  const sh=J('studCollShares',null);if(Array.isArray(sh))sh.forEach(x=>{if(x&&typeof x==='object')['token','revoke','revoke_token'].forEach(f=>add(x[f]));});
  return out;}
async function pack(){const data=localData();
  for(const k of Object.keys(data))if(!SYNC.includes(k)||NEVER.includes(k))delete data[k];
  const sec=secretsHere();
  for(const k in data)for(const x of sec)if(data[k].includes(x))throw new Error('Something that looks like one of your API keys is in your collection data, so it was not uploaded.');
  const now=new Date(),pad=n=>String(n).padStart(2,'0');
  const file={format:FORMAT,version:1,created:now.toISOString(),date:`${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`,app:APP,keys:false,summary:summarize(data),data};
  const h=await sha(data);file.checksum={alg:'SHA-256',value:h};
  return {file,sha:h};}

// ---------- talking to the Worker ----------
async function api(method,path,body,auth){const s=st(),hd={};
  if(body!==undefined)hd['Content-Type']='application/json';if(auth!==false&&s.token)hd.Authorization='Bearer '+s.token;
  let r;try{r=await fetch(EP+path,{method,headers:hd,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});}
  catch(e){const x=new Error('You seem to be offline. Try again when you are connected.');x.offline=true;throw x;}
  let j={};try{j=await r.json();}catch(e){}
  if(r.status===401&&auth!==false&&j&&j.signed_out&&s.token){setSt(null);paint();toast('You were signed out. Your collection is still on this device.');}
  return {status:r.status,ok:r.ok&&j&&j.ok!==false,body:j||{}};}
const errText=r=>(r&&r.body&&r.body.error)?String(r.body.error).replace(/^./,c=>c.toUpperCase())+'.':'Something went wrong. Try again in a minute.';

// ---------- local undo copy (IndexedDB, so a big collection does not fill localStorage) ----------
function idb(){return new Promise((res,rej)=>{try{const q=indexedDB.open('studscore-acct',1);q.onupgradeneeded=()=>q.result.createObjectStore('undo');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);}catch(e){rej(e);}});}
async function undoPut(v){try{const db=await idb();await new Promise((res,rej)=>{const t=db.transaction('undo','readwrite');t.objectStore('undo').put(v,'last');t.oncomplete=res;t.onerror=()=>rej(t.error);});db.close();}catch(e){}}
async function undoGet(){try{const db=await idb();const v=await new Promise((res,rej)=>{const q=db.transaction('undo').objectStore('undo').get('last');q.onsuccess=()=>res(q.result||null);q.onerror=()=>rej(q.error);});db.close();return v;}catch(e){return null;}}
async function undoDrop(){try{const db=await idb();await new Promise(res=>{const t=db.transaction('undo','readwrite');t.objectStore('undo').delete('last');t.oncomplete=res;t.onerror=res;});db.close();}catch(e){}}

// ---------- applying a copy to this device ----------
let applying=false;
function writeAll(data){const s=st(),prev={};for(const k of SYNC.concat(['studDemo']))prev[k]=get(k);
  try{if(window.StudParts&&StudParts.resetAll)StudParts.resetAll();}catch(e){}
  try{if(window.StudCollEdit&&StudCollEdit.hold)StudCollEdit.hold();}catch(e){}
  applying=true;
  // Older cloud copies (saved before the Investment Watchlist existed) have no studInvestWatch: keep this device's list then.
  const keepWatch=(data&&typeof data==='object'&&'studInvestWatch' in data)?null:get('studInvestWatch');
  try{for(const k of SYNC){if(k===OPT&&!s.blPrices)continue;LS.removeItem(k);}LS.removeItem('studDemo');
    if(keepWatch!=null)LS.setItem('studInvestWatch',keepWatch);
    for(const k in data){if(!SYNC.includes(k)||typeof data[k]!=='string'||(k===OPT&&!s.blPrices))continue;LS.setItem(k,data[k]);}}
  catch(e){for(const k in prev){try{if(prev[k]==null)LS.removeItem(k);else LS.setItem(k,prev[k]);}catch(x){}}
    applying=false;throw new Error('This browser would not store the cloud copy (storage full or blocked). Nothing was changed.');}
  applying=false;}
async function applyCloud(r,msg){
  const f=r.file;if(!f||f.format!==FORMAT||!f.data||typeof f.data!=='object')throw new Error('The cloud copy could not be read.');
  if(localHas())await undoPut({saved:new Date().toISOString(),data:localData(),summary:summarize(localData())});
  writeAll(f.data);
  setSt({rev:r.rev,saved:r.saved,device:r.device,sha:null,adopt:true,paused:null});
  try{sessionStorage.setItem('studFreshMsg',msg||`Loaded your collection from the cloud (saved ${nice(r.saved)}${r.device?' on '+r.device:''})`);}catch(e){}
  location.reload();}

// ---------- sync ----------
let busy=false,timer=0,lastErr='',newer=null;
function schedule(ms){clearTimeout(timer);timer=setTimeout(()=>{sync('change');},ms==null?DEBOUNCE:ms);}
function changed(){if(!signedIn()||applying||isDemo())return;paint();schedule();}
P.setItem=function(k){const r=_set.apply(this,arguments);try{if(this===LS&&!applying&&SYNC.includes(k)&&(k!==OPT||st().blPrices))changed();}catch(e){}return r;};
P.removeItem=function(k){const r=_rm.apply(this,arguments);try{if(this===LS&&!applying&&SYNC.includes(k)&&(k!==OPT||st().blPrices))changed();}catch(e){}return r;};

async function push(base,p){
  const r=await api('PUT','/acct/sync',{base_rev:base,file:p.file,device:deviceName()});
  if(r.ok){setSt({rev:r.body.rev,saved:r.body.saved,device:deviceName(),sha:p.sha,paused:null});lastErr='';newer=null;return {ok:true};}
  if(r.status===409&&r.body.conflict)return {conflict:r.body};
  lastErr=errText(r);return {error:lastErr};}

async function sync(why){
  if(!signedIn()||busy)return;const s=st();
  if(isDemo()){paint();return;}
  if(s.paused){paint();return;}
  if(navigator.onLine===false){paint();return;}
  busy=true;clearTimeout(timer);paint('Syncing...');
  try{
    let p;try{p=await pack();}catch(e){lastErr=e.message;toast(e.message);return;}
    if(s.adopt){setSt({sha:p.sha,adopt:null});return;}   // first load after taking the cloud copy: this is the baseline
    if(p.sha!==s.sha){
      if(!s.rev&&!hasStuff(p.file.summary)&&!s.sha){setSt({sha:p.sha});return;}
      const r=await push(s.rev||0,p);
      if(r.conflict){setSt({paused:'conflict'});conflictSheet(r.conflict,'conflict');}
      else if(r.ok&&why==='manual')toast('Saved to the cloud.');
      return;}
    // nothing changed here: is there a newer copy from another device?
    const me=await api('GET','/acct/me');
    if(!me.ok){if(me.status!==401)lastErr=errText(me);return;}
    lastErr='';
    if(me.body.rev>(s.rev||0)){
      if(why==='open'){const g=await api('GET','/acct/sync');if(g.ok&&g.body.file)await applyCloud(g.body);return;}
      newer=me.body;}
    else{newer=null;if(why==='manual')toast('Up to date.');}
  }catch(e){lastErr=e.offline?'':String(e.message||e);if(why==='manual')toast(e.message||'Could not sync.');}
  finally{busy=false;paint();}}

// ---------- sheets (same look as backup.js) ----------
function sheet(id,label,inner){close(id);const bg=document.createElement('div');bg.className='modalbg no-swipe acct-bg';bg.id=id;
  bg.innerHTML=`<div class="modal ce-sheet acct-sheet" role="dialog" aria-modal="true" aria-label="${H(label)}"><button class="mclose" aria-label="Close">✕</button>${inner}</div>`;
  bg.onclick=e=>{if(e.target===bg)close(id);};document.body.appendChild(bg);bg.querySelector('.mclose').onclick=()=>close(id);
  document.body.classList.add('ss-popup-open');bg._esc=e=>{if(e.key==='Escape')close(id);};document.addEventListener('keydown',bg._esc);return bg;}
function close(id){const bg=document.getElementById(id);if(!bg)return;document.removeEventListener('keydown',bg._esc);bg.remove();
  if(!document.querySelector('.modalbg'))document.body.classList.remove('ss-popup-open');if(bg._onclose)bg._onclose();}
const head=t=>`<div class="ce-head">${IC}<h2>${H(t)}</h2></div>`;

function signInSheet(){
  const bg=sheet('acct-bg','Sign in',`${head('Sign in to StudScore')}<div class="ce-pick" style="padding-top:0">
<form class="acct-step" data-step="email" novalidate>
<p>Save your collection to the cloud and open it on your other devices. We email you a 6-digit code; no password.</p>
<label class="po-lab" for="acct-email">Email address</label>
<input class="acct-in" id="acct-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="254" required>
<p class="acct-err" role="alert" hidden></p>
<div class="ce-go"><button type="submit" class="ce-add">Email me a code</button></div>
<p class="muted small">Your BrickLink and BrickEconomy keys never leave this device. <a href="privacy.html">Privacy</a></p>
</form>
<form class="acct-step" data-step="code" novalidate hidden>
<p>We sent a code to <b class="acct-to"></b>. It works for 10 minutes.</p>
<label class="po-lab" for="acct-code">6-digit code</label>
<input class="acct-in acct-code" id="acct-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required>
<p class="acct-err" role="alert" hidden></p>
<div class="ce-go"><button type="submit" class="ce-add">Sign in</button><button type="button" class="ce-ghost" data-acct-resend>Send a new code</button><button type="button" class="ce-ghost" data-acct-back>Change email</button></div>
<p class="muted small">No email? Check spam, or wait a minute and send a new code.</p>
</form></div>`);
  const fe=bg.querySelector('[data-step=email]'),fc=bg.querySelector('[data-step=code]'),em=bg.querySelector('#acct-email'),cd=bg.querySelector('#acct-code');
  const err=(f,m)=>{const p=f.querySelector('.acct-err');p.textContent=m||'';p.hidden=!m;};
  let email='';
  async function ask(again){
    const v=(again?email:em.value).trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)){err(fe,'Type the email address you want to sign in with.');em.focus();return;}
    const btn=(again?bg.querySelector('[data-acct-resend]'):fe.querySelector('[type=submit]'));btn.disabled=true;
    try{const r=await api('POST','/acct/code',{email:v},false);
      if(!r.ok){err(again?fc:fe,errText(r));return;}
      email=v;err(fe,'');err(fc,'');fe.hidden=true;fc.hidden=false;bg.querySelector('.acct-to').textContent=v;cd.value='';
      if(r.body.dev_code){cd.value=r.body.dev_code;cd.dataset.dev='1';}   // local test Worker only (dev mode + localhost page)
      if(again)toast('Sent a new code.');setTimeout(()=>cd.focus(),30);}
    catch(e){err(again?fc:fe,e.message);}finally{btn.disabled=false;}}
  fe.onsubmit=e=>{e.preventDefault();ask(false);};
  bg.querySelector('[data-acct-resend]').onclick=()=>ask(true);
  bg.querySelector('[data-acct-back]').onclick=()=>{fc.hidden=true;fe.hidden=false;err(fc,'');setTimeout(()=>em.focus(),30);};
  cd.addEventListener('input',()=>{cd.value=cd.value.replace(/\D/g,'').slice(0,6);});
  fc.onsubmit=async e=>{e.preventDefault();const code=cd.value.trim();if(!/^\d{6}$/.test(code)){err(fc,'Type the 6 digits from the email.');return;}
    const btn=fc.querySelector('[type=submit]');btn.disabled=true;
    try{const r=await api('POST','/acct/verify',{email,code,device:deviceName()},false);
      if(!r.ok){err(fc,errText(r)+(r.body.left?` ${r.body.left} tr${r.body.left===1?'y':'ies'} left.`:''));return;}
      setSt(null);setSt({token:r.body.token,email:r.body.email,rev:0,sha:null,blPrices:false});
      close('acct-bg');paint();await firstMerge(r.body);}
    catch(e){err(fc,e.message);}finally{btn.disabled=false;}};
  setTimeout(()=>em.focus(),50);}

async function firstMerge(v){
  const here=localHas(),cloud=(v.rev||0)>0;
  if(!here&&!cloud){const p=await pack().catch(()=>null);setSt({rev:0,sha:p?p.sha:null});toast('Signed in. Your collection will save to the cloud as you add to it.');paint();return;}
  if(!here&&cloud){const g=await api('GET','/acct/sync');if(g.ok&&g.body.file){await applyCloud(g.body);return;}toast(errText(g));return;}
  if(here&&!cloud){uploadSheet();return;}
  setSt({rev:v.rev,paused:'first'});conflictSheet(v,'first');}

function uploadSheet(){const s=summarize(localData());
  const bg=sheet('acct-bg','Save to the cloud',`${head('Save this collection to the cloud?')}<div class="ce-pick" style="padding-top:0">
<p>Your account is empty. Save what this device has so it is safe and opens on your other devices.</p>
<p class="acct-sum"><b>This device:</b> ${H(sumLine(s))}</p>
<div class="ce-go"><button type="button" class="ce-add" data-acct-up>${IC}Save to cloud</button><button type="button" class="ce-ghost" data-acct-later>Not now</button></div></div>`);
  setSt({paused:'first'});
  bg.querySelector('[data-acct-later]').onclick=()=>close('acct-bg');
  bg.querySelector('[data-acct-up]').onclick=async e=>{e.target.disabled=true;
    try{const p=await pack();const r=await push(0,p);
      if(r.ok){close('acct-bg');toast('Saved to the cloud.');}else if(r.conflict){close('acct-bg');setSt({paused:'conflict'});conflictSheet(r.conflict,'conflict');}else toast(r.error);}
    catch(x){toast(x.message);}finally{e.target.disabled=false;paint();}};
  bg._onclose=paint;}

function conflictSheet(c,kind){const s=summarize(localData());
  const bg=sheet('acct-bg','Choose a copy',`${head(kind==='first'?'Which collection should we keep?':'Your collection changed on another device')}<div class="ce-pick" style="padding-top:0">
<p>${kind==='first'?'This device and your account both have a collection.':'The cloud copy was saved somewhere else since this device last synced.'} Pick one to keep on both. The other one stays in your account's last 5 versions${kind==='first'?'':' (or on this device until you choose)'}.</p>
<div class="acct-pair">
<div class="acct-copy"><b>This device</b><span>${H(sumLine(s))}</span></div>
<div class="acct-copy"><b>Cloud copy</b><span>${H(sumLine(c.summary))}</span><span class="muted small">Saved ${H(nice(c.saved))}${c.device?' on '+H(c.device):''}</span></div>
</div>
<div class="ce-go"><button type="button" class="ce-add" data-acct-mine>Use this device</button><button type="button" class="ce-add" data-acct-theirs>Use cloud copy</button></div>
<div class="ce-go"><button type="button" class="ce-ghost" data-acct-both>Download both backups first</button></div>
<p class="muted small">Until you choose, changes on this device are not synced.</p></div>`);
  const btns=[...bg.querySelectorAll('button[data-acct-mine],button[data-acct-theirs],button[data-acct-both]')],lock=on=>btns.forEach(b=>b.disabled=on);
  bg.querySelector('[data-acct-mine]').onclick=async()=>{lock(true);
    try{const p=await pack();const r=await push(c.rev,p);
      if(r.ok){setSt({paused:null});close('acct-bg');toast('Saved this device to the cloud.');}
      else if(r.conflict){close('acct-bg');conflictSheet(r.conflict,kind);}else toast(r.error);}
    catch(e){toast(e.message);}finally{lock(false);paint();}};
  bg.querySelector('[data-acct-theirs]').onclick=async()=>{lock(true);
    try{const g=await api('GET','/acct/sync');if(g.ok&&g.body.file)await applyCloud(g.body);else toast(errText(g));}
    catch(e){toast(e.message);}finally{lock(false);}};
  bg.querySelector('[data-acct-both]').onclick=async e=>{lock(true);
    try{if(window.StudBackup&&StudBackup.download&&localHas())await StudBackup.download(false);
      const g=await api('GET','/acct/sync');if(g.ok&&g.body.file)saveFile(`studscore-cloud-copy-${String(g.body.saved||'').slice(0,10)||'latest'}.json`,g.body.file);
      e.target.textContent='Downloaded both. Now pick one above.';}
    catch(x){toast(x.message);}finally{lock(false);}};
  bg._onclose=paint;}

function saveFile(name,obj){const txt=JSON.stringify(obj,null,1);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);window.__lastAcctFile={name,text:txt};}   // tests read this; nothing leaves the device

async function exportData(){const r=await api('GET','/acct/export');if(!r.ok){toast(errText(r));return;}
  if(!r.body.file){saveFile(`studscore-account-${new Date().toISOString().slice(0,10)}.json`,{format:'studscore-account',account:r.body.account});toast('Downloaded your account details. No collection is saved in the cloud yet.');return;}
  const f=Object.assign({},r.body.file);saveFile(`studscore-backup-${f.date||new Date().toISOString().slice(0,10)}-cloud.json`,f);
  toast('Downloaded your cloud copy. Restore from backup can open it.');}

function deleteSheet(){const s=st();
  const bg=sheet('acct-bg','Delete account',`${head('Delete your account')}<div class="ce-pick" style="padding-top:0">
<p>This removes your email address, all 5 saved versions and every sign-in from StudScore's servers. Your collection stays on this device.</p>
<p>To confirm, we email a code to <b>${H(s.email)}</b>.</p>
<div class="ce-go" data-del1><button type="button" class="ce-ghost" data-acct-delcode>Email me a code</button></div>
<form data-del2 hidden novalidate><label class="po-lab" for="acct-delc">6-digit code</label>
<input class="acct-in acct-code" id="acct-delc" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
<p class="acct-err" role="alert" hidden></p>
<div class="ce-go"><button type="submit" class="ce-add ce-danger">Delete my account</button><button type="button" class="ce-ghost" data-acct-cancel>Cancel</button></div></form></div>`);
  const f2=bg.querySelector('[data-del2]'),inp=bg.querySelector('#acct-delc'),er=f2.querySelector('.acct-err');
  bg.querySelector('[data-acct-cancel]').onclick=()=>close('acct-bg');
  bg.querySelector('[data-acct-delcode]').onclick=async e=>{e.target.disabled=true;
    try{const r=await api('POST','/acct/code',{email:s.email},false);if(!r.ok){toast(errText(r));return;}
      bg.querySelector('[data-del1]').hidden=true;f2.hidden=false;if(r.body.dev_code)inp.value=r.body.dev_code;setTimeout(()=>inp.focus(),30);}
    catch(x){toast(x.message);}finally{e.target.disabled=false;}};
  f2.onsubmit=async e=>{e.preventDefault();const code=inp.value.replace(/\D/g,'');if(code.length!==6){er.textContent='Type the 6 digits from the email.';er.hidden=false;return;}
    try{const r=await api('POST','/acct/delete',{code});if(!r.ok){er.textContent=errText(r);er.hidden=false;return;}
      setSt(null);close('acct-bg');paint();toast('Your account was deleted. Your collection is still on this device.');}
    catch(x){er.textContent=x.message;er.hidden=false;}};}

async function signOut(all){
  try{await api('POST','/acct/signout',all?{all:true}:{});}catch(e){}
  clearTimeout(timer);setSt(null);newer=null;lastErr='';paint();
  toast(all?'Signed out on every device. Your collection is still on this device.':'Signed out. Your collection is still on this device.');}

// ---------- the card at the top of the Score tab ----------
let undoInfo=null;
function statusText(){const s=st();
  if(isDemo())return 'Demo collection: not synced';
  if(s.paused==='conflict'||(s.paused==='first'&&s.rev))return 'Sync paused: choose a copy';
  if(s.paused==='first')return 'Not synced yet';
  if(navigator.onLine===false)return 'Offline: changes will sync when you are back online';
  if(lastErr)return 'Not synced: '+lastErr;
  if(newer)return `A newer copy from ${newer.device||'another device'} is in the cloud`;
  if(!s.saved)return 'Not synced yet';
  return 'Saved to cloud '+ago(s.saved);}
function paint(busyText){
  const tab=document.getElementById('tab-score');if(!tab)return;
  let c=document.getElementById('acct-card');
  if(!c){c=document.createElement('div');c.id='acct-card';c.className='acct-card';c.setAttribute('aria-label','Your StudScore account');}
  if(tab.firstElementChild!==c)tab.insertBefore(c,tab.firstElementChild);
  const s=st();
  if(!s.token){c.innerHTML=`${IC}<div class="acct-txt"><b>Save your collection to the cloud</b><span class="muted small">Sign in with your email to keep it safe and open it on your other devices.</span></div><button type="button" class="ce-ghost" data-acct="signin">Sign in</button>`;return;}
  const paused=s.paused&&(s.paused==='conflict'||s.rev||s.paused==='first');
  c.innerHTML=`${IC}<div class="acct-txt"><b class="acct-email">${H(s.email)}</b><span class="muted small acct-status" role="status">${H(busyText||statusText())}</span></div>
<div class="acct-btns">${paused?`<button type="button" class="ce-ghost" data-acct="choose">${s.paused==='first'&&!s.rev?'Save to cloud':'Choose a copy'}</button>`:newer?'<button type="button" class="ce-ghost" data-acct="loadnew">Load it</button>':`<button type="button" class="ce-ghost" data-acct="sync"${isDemo()?' disabled':''}>Sync now</button>`}<button type="button" class="ce-ghost" data-acct="export">Download my data</button><button type="button" class="ce-ghost" data-acct="signout">Sign out</button></div>
<details class="acct-more"><summary>More account options</summary>
<label class="acct-opt"><input type="checkbox" data-acct="blprices"${s.blPrices?' checked':''}> <span>Also sync BrickLink prices</span></label>
<p class="muted small">Your BrickLink and BrickEconomy keys and the parts lists fetched with them never leave this device. Display settings are not synced. The cloud keeps your last 5 versions.</p>
${undoInfo?`<p class="muted small">Before loading the cloud copy, this device had ${H(sumLine(undoInfo.summary))} (${H(nice(undoInfo.saved))}). <button type="button" class="po-link" data-acct="undo">Put that back</button></p>`:''}
<div class="acct-btns"><button type="button" class="ce-ghost" data-acct="signoutall">Sign out everywhere</button><button type="button" class="ce-ghost" data-acct="delete">Delete account</button></div>
</details>`;}

async function chooseNow(){const s=st();
  if(s.paused==='first'&&!s.rev){uploadSheet();return;}
  const me=await api('GET','/acct/me');if(!me.ok){toast(errText(me));return;}
  if(!me.body.rev){setSt({rev:0,paused:'first'});uploadSheet();return;}
  conflictSheet(me.body,s.paused==='first'?'first':'conflict');}

document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-acct]');if(!b||b.tagName==='INPUT')return;e.preventDefault();const a=b.dataset.acct;
  if(a==='signin')signInSheet();
  else if(a==='sync')sync('manual');
  else if(a==='choose')chooseNow();
  else if(a==='loadnew'){api('GET','/acct/sync').then(g=>{if(g.ok&&g.body.file)return applyCloud(g.body);toast(errText(g));}).catch(x=>toast(x.message));}
  else if(a==='export')exportData().catch(x=>toast(x.message));
  else if(a==='signout')signOut(false);
  else if(a==='signoutall')signOut(true);
  else if(a==='delete')deleteSheet();
  else if(a==='undo')undoBack();});
document.addEventListener('change',e=>{const b=e.target;if(!b||b.dataset.acct!=='blprices')return;setSt({blPrices:!!b.checked});
  toast(b.checked?'BrickLink prices will sync too.':'BrickLink prices stay on this device.');if(b.checked)schedule(500);});

async function undoBack(){const u=await undoGet();if(!u||!u.data)return;
  if(!confirm('Put back the collection this device had before the cloud copy? It then saves to the cloud as the newest version.'))return;
  try{writeAll(u.data);}catch(e){toast(e.message);return;}
  await undoDrop();setSt({sha:null,adopt:null,paused:null});
  try{sessionStorage.setItem('studFreshMsg','Put back the collection this device had before');}catch(e){}location.reload();}

const css=document.createElement('style');css.textContent=`
.acct-card{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;background:#0E2230;border:2px solid #0055BF;border-radius:10px;padding:8px 12px;margin:0 0 12px;font-size:14px}
.acct-ic{width:22px;height:20px;flex:none}
.acct-txt{flex:1 1 180px;min-width:0;display:flex;flex-direction:column;gap:1px}
.acct-txt b{overflow-wrap:anywhere}
.acct-btns{display:flex;flex-wrap:wrap;gap:6px;flex:0 1 auto}
.acct-card .ce-ghost{padding:6px 11px;font-size:13px}
.acct-more{flex:0 0 100%;font-size:13px}.acct-more summary{cursor:pointer;color:#C9D3DD}
.acct-more .acct-btns{margin-top:6px}
.acct-opt{display:flex;gap:8px;align-items:center;margin:8px 2px 2px}.acct-opt input{width:18px;height:18px;accent-color:#C91A09;flex:none}
.acct-in{width:100%;box-sizing:border-box;background:#1B2A34;color:#F2F3F2;border:1px solid #6C6E68;border-radius:6px;padding:8px 10px;font-size:16px}
.acct-code{letter-spacing:.3em;font-variant-numeric:tabular-nums;max-width:12em}
.acct-err{color:#FF8A7A;font-weight:700;margin:6px 0 0}
.acct-pair{display:flex;flex-wrap:wrap;gap:8px}.acct-copy{flex:1 1 150px;display:flex;flex-direction:column;gap:2px;border:1px solid #3A3D40;border-radius:8px;padding:8px 10px;background:#0E2230}
.acct-sheet .ce-go+.ce-go{margin-top:8px}
`;document.head.appendChild(css);

// keep the card first in the Score tab (blmatch.js moves the load box around)
function keepFirst(){const tab=document.getElementById('tab-score');if(!tab||!window.MutationObserver)return;
  new MutationObserver(()=>{const c=document.getElementById('acct-card');if(c&&tab.firstElementChild!==c)tab.insertBefore(c,tab.firstElementChild);}).observe(tab,{childList:true});}

window.StudAcct={ENDPOINT:EP,SYNC:SYNC.slice(),NEVER:NEVER.slice(),state:st,pack,sync,paint,summarize,deviceName,signedIn};
try{paint();keepFirst();}catch(e){console.error('account paint',e);}
undoGet().then(u=>{if(u&&Date.now()-Date.parse(u.saved)>30*864e5){undoDrop();u=null;}undoInfo=u&&signedIn()?u:null;if(undoInfo)paint();});   // kept 30 days
setInterval(()=>{if(signedIn()&&!busy)paint();},60000);
window.addEventListener('online',()=>{paint();sync('online');});
window.addEventListener('offline',()=>paint());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync('focus');});
window.addEventListener('pagehide',()=>{/* a pending save runs on the next open (the content check sees the change) */});
if(signedIn())setTimeout(()=>sync('open'),+window.STUD_ACCT_OPEN_DELAY||1500);
})();
