// polish.js (Batch Polish): Help / FAQ sheet, Privacy & Terms links, footer and Settings entry points, phone tap-target sizes,
// and accessible names for controls that only had a placeholder or an icon. Loads last. Does not edit collection.js or lore.js.
(function(){
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BRICK='<svg class="po-brick" viewBox="0 0 32 28" width="30" height="26" aria-hidden="true" focusable="false"><rect x="5" y="2" width="8" height="5" rx="1.2" fill="#CDAE2E" stroke="#05131D" stroke-width="1.2"/><rect x="19" y="2" width="8" height="5" rx="1.2" fill="#CDAE2E" stroke="#05131D" stroke-width="1.2"/><rect x="2" y="6" width="28" height="19" rx="2" fill="#F2CD37" stroke="#05131D" stroke-width="1.6"/><rect x="3.4" y="7.4" width="25" height="3" rx="1.2" fill="#F6DE7D"/><rect x="3.4" y="21.6" width="25" height="2.2" rx="1" fill="#A98F26"/></svg>';

// ---------- Help / FAQ ----------
const FAQ=[
 ['Getting started',`<p>On the <b>Score</b> tab, open <b>Load your collection</b>. You can:</p>
<ul><li><b>Upload a file</b>: a Rebrickable or Brickset set list, or a BrickLink inventory or wanted list (CSV or XML). BrickLink exports sets and minifigs as separate files. Upload one, then the other, and choose <b>Add to my collection</b> so the second file adds to the first.</li>
<li><b>Paste set numbers</b>, like 10497, 75192-1, then tap <b>Show my board</b>.</li>
<li><b>Try a demo collection</b> to look around. The demo is never saved or shared. Tap <b>Start my own</b> when you are ready.</li>
<li><b>Restore from backup</b> to bring back a backup file, even on a cleared browser.</li></ul>
<p>After that, use <b>My Collection</b> to add or edit sets and minifigs one at a time. Everything stays on this device.</p>`],
 ['Connecting BrickLink keys',`<p>On the <b>Value</b> tab, open <b>Connect BrickLink</b>. StudScore uses your own BrickLink API keys to fill in what your items sold for over the last 6 months.</p>
<ol><li>Use a BrickLink account you are comfortable with. A separate free account with no store is the safest choice, because a token can manage that account.</li>
<li>Register as a consumer on BrickLink's API page and add an access token. Use <b>0.0.0.0</b> for the IP address and mask.</li>
<li>Paste the four values, tap <b>Test connection</b>, then <b>Sync now</b>.</li></ol>
<p>Your keys are saved only on this device and sent only to StudScore's price helper over HTTPS for each lookup. The helper does not store or log them. Use <b>Disconnect / forget my keys</b> to remove them. There is a daily lookup limit, and a few items may wait for your next visit.</p>
<p>In a set or minifig card, <b>Match BrickLink price</b> fills that item's value with the BrickLink price for its condition, just as if you had typed it. You can edit it or tap Undo.</p>`],
 ['Backups and the reminder',`<p>Unless you sign in, your collection lives only in this browser, so make a backup now and then. Tap <b>Back up</b> (in My Collection, or <b>Back up my collection</b> under Loaded files on the Score tab). It downloads a file to your device. Keep it somewhere safe, not only on this phone. API keys are left out unless you tick the box to include them.</p>
<p>To restore, use <b>Restore from backup</b> on the Score tab. Restoring replaces what is saved on that device.</p>
<p>If you have made edits and have not backed up for 14 days, StudScore shows a small reminder. <b>Not now</b> hides it for 14 days. Signed out, a backup file is also how you move to a new phone.</p>`],
 ['Accounts and cloud sync',`<p>Accounts are optional. At the top of the <b>StudScore</b> tab, tap <b>Sign in</b> and type your email. StudScore emails you a 6-digit code (no password). Once signed in, your collection saves to the cloud a few seconds after each change and opens on any device where you sign in.</p>
<p>On a new phone, just sign in: your collection comes down from the cloud. If a device and the cloud both have a collection, StudScore asks which one to keep (<b>Use this device</b> or <b>Use cloud copy</b>) and never mixes them silently. The cloud keeps your last 5 versions.</p>
<p>Your BrickLink and BrickEconomy keys never sync, and neither do display settings. BrickLink prices sync only if you tick <b>Also sync BrickLink prices</b>. <b>Download my data</b>, <b>Sign out everywhere</b> and <b>Delete account</b> are under the account card. Details are in <a href="privacy.html">Privacy &amp; Terms</a>.</p>`],
 ['Community prices and sharing',`<p>On the <b>Value</b> tab, <b>Share my prices anonymously</b> is off until you turn it on. If you do, StudScore sends only prices you paid or sold for that are in your uploaded files: item number, new or used, price, currency, month, and paid or sold. It never sends your name, notes, quantities, totals, your collection, prices you typed, or anything looked up from BrickLink or BrickEconomy.</p>
<p>A community price shows in the app only after 3 or more different people report the same item. Read the full details in <a href="privacy.html">Privacy &amp; Terms</a>.</p>`],
 ['Wishlists',`<p>The <b>Wishlists</b> tab has two live lists that build themselves: <b>Missing parts</b> (from the parts checklists you started) and <b>Missing figs</b> (minifigs not yet ticked in sets marked Incomplete or No figs). They are read-only. Tap <b>Copy to a wishlist</b> to save a snapshot you can edit.</p>
<p>Make your own lists with <b>New wishlist</b>, then rename, add sets or minifigs, change quantities and notes, and search inside a list. You can also pick <b>Add to wishlist</b> when adding a set or minifig, on a set or fig card, and in search results. A wishlist item is never counted as owned.</p>`],
 ['The Building tab',`<p>The raised center tab keeps track of builds in progress. Tap <b>+</b>, or <b>Start building</b> on a set card, then choose the set, a build type (like out of the box, out of bulk, rebuilding, refurbishing or your own creation), a start date and notes. Each build card shows a progress bar and lets you add photos as you go.</p>`],
 ['Buy or Hold (an estimate)',`<p>On a set or minifig card, <b>Buy or Hold</b> is a rough guess based on past prices: the 3-month and 6-month trend, how the latest price compares with the long-run average, and how many price points there are. It shows a confidence level and a short reason. With too little history it says <b>Not enough data</b>.</p>
<p>It is an estimate, not financial advice. Prices change, and a trend can turn at any time.</p>`]
];
function helpHTML(){
  return `<div class="modal ce-sheet po-help" role="dialog" aria-modal="true" aria-labelledby="po-help-t"><button class="mclose" type="button" aria-label="Close help">✕</button>
<div class="ce-head">${BRICK}<h2 id="po-help-t">Help / FAQ</h2></div>
<div class="ce-pick po-help-body" style="padding-top:0"><p class="muted small">Short answers. StudScore is a free, unofficial fan app, and values are estimates, not financial advice.</p>
${FAQ.map((q,i)=>`<details class="po-q"${i===0?' open':''}><summary>${H(q[0])}</summary><div class="po-qa">${q[1]}</div></details>`).join('')}
<p class="po-help-foot"><a class="po-link" href="privacy.html">Privacy &amp; Terms</a></p></div></div>`;
}
let lastFocus=null;
function closeHelp(){const bg=document.getElementById('po-help-bg');if(!bg)return;document.removeEventListener('keydown',bg._esc);bg.remove();
  if(!document.querySelector('.modalbg'))document.body.classList.remove('ss-popup-open');
  if(lastFocus&&document.contains(lastFocus)){try{lastFocus.focus();}catch(e){}}lastFocus=null;
  if(/^#help$/.test(location.hash)){try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}}}
function openHelp(){
  if(document.getElementById('po-help-bg'))return;
  lastFocus=document.activeElement;
  const bg=document.createElement('div');bg.className='modalbg no-swipe';bg.id='po-help-bg';bg.innerHTML=helpHTML();
  bg.onclick=e=>{if(e.target===bg)closeHelp();};
  document.body.appendChild(bg);bg.querySelector('.mclose').onclick=closeHelp;
  document.body.classList.add('ss-popup-open');
  bg._esc=e=>{if(e.key==='Escape')closeHelp();};document.addEventListener('keydown',bg._esc);
  setTimeout(()=>{const c=bg.querySelector('.mclose');if(c)c.focus();},40);
}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-po-help]');if(t){e.preventDefault();openHelp();}});
function hashHelp(){if(/^#help$/.test(location.hash))openHelp();}
window.addEventListener('hashchange',hashHelp);
window.addEventListener('DOMContentLoaded',()=>setTimeout(hashHelp,200));

// ---------- Settings entry points (Value tab) ----------
function aboutHTML(){return `<div id="po-about" class="po-about"><h3>Help, privacy and terms</h3><p class="muted small">StudScore is free and unofficial. Your data stays on this device.</p><div class="po-about-go"><button type="button" class="ce-add" data-po-help>Help / FAQ</button><a class="po-btnlink" href="privacy.html">Privacy &amp; Terms</a></div></div>`;}
function mountAbout(){
  const host=document.getElementById('tab-value');if(!host)return;
  let box=document.getElementById('po-about');
  if(box&&box===host.lastElementChild)return;
  if(box)box.remove();
  host.insertAdjacentHTML('beforeend',aboutHTML());
}
let aboutT=0;
function scheduleAbout(){clearTimeout(aboutT);aboutT=setTimeout(()=>{if(obs)obs.disconnect();try{mountAbout();}finally{watch();}},60);}
let obs=null;
function watch(){const host=document.getElementById('tab-value');if(!host)return;if(!obs)obs=new MutationObserver(()=>{const b=document.getElementById('po-about');if(!b||b!==host.lastElementChild)scheduleAbout();});obs.observe(host,{childList:true});}

// ---------- accessible names ----------
const NAMES={'#setsort':'Sort sets by','#cx-thf':'Filter sets by theme','#cx-q':'Search sets by number or name','#figsort':'Sort minifigs by'};
function nameOf(el){
  if((el.getAttribute('aria-label')||'').trim())return true;
  if(el.getAttribute('aria-labelledby'))return true;
  if(el.labels&&el.labels.length)return true;
  if((el.getAttribute('title')||'').trim())return true;
  if(el.tagName==='BUTTON'||el.tagName==='A'||el.tagName==='SUMMARY'||el.getAttribute('role')==='button'){
    const c=el.cloneNode(true);c.querySelectorAll('[aria-hidden=true]').forEach(x=>x.remove());
    if((c.textContent||'').replace(/[\s\u2715\u00d7]/g,'').length)return true;
    const im=el.querySelector('img[alt]');if(im&&im.alt.trim())return true;
  }
  return false;
}
function fixNames(root){
  (root||document).querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,button,a[href]').forEach(el=>{
    if(nameOf(el))return;
    let n='';
    for(const k in NAMES){if(el.matches(k)){n=NAMES[k];break;}}
    if(!n&&el.placeholder)n=el.placeholder;
    if(!n&&(el.tagName==='SELECT')){const pl=el.closest('label');n=pl?pl.textContent.trim():'';}
    if(!n&&el.classList.contains('mclose'))n='Close';
    if(!n&&el.tagName==='BUTTON'){const s=el.querySelector('svg title');if(s)n=s.textContent;}
    if(n)el.setAttribute('aria-label',n);
  });
  // selects that only had a nearby <label> without for=: name them from that label
  (root||document).querySelectorAll('.setctl select:not([aria-label])').forEach(sl=>{const l=sl.parentElement&&sl.parentElement.querySelector('label');if(l)sl.setAttribute('aria-label',l.textContent.trim());});
}
let nameT=0;
function scheduleNames(){clearTimeout(nameT);nameT=setTimeout(()=>{try{fixNames(document);}catch(e){}},80);}
try{new MutationObserver(scheduleNames).observe(document.body,{childList:true,subtree:true});}catch(e){}

// ---------- polish styles (no 44px tap-target overrides) ----------
const css=document.createElement('style');css.id='po-css';css.textContent=`
.po-lab{display:block;font-weight:700;font-size:14px;margin:10px 0 2px;color:#F2F3F2}
.po-newhere{margin:6px 0 0}
.po-link{background:none;border:0;padding:0 2px;margin:0;color:#A5CA18;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;box-shadow:none}
#site-foot{font-size:13px;color:#D5D7D3;margin-top:24px;line-height:1.5}
#site-foot p{margin:8px 0}
.foot-links{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}
.foot-link,.po-btnlink{display:inline-flex;align-items:center;justify-content:center;padding:8px 14px;margin:0;background:#3A3D40;color:#F2F3F2;font:inherit;font-size:15px;font-weight:700;text-decoration:none;border:1px solid #6C6E68;border-radius:6px;cursor:pointer;box-shadow:none}
.po-btnlink{background:#3A3D40}
.po-about{background:#0A3463;border:2px solid #6C6E68;border-radius:10px;padding:10px 14px;margin:16px 0}
.po-about h3{margin:0 0 4px;color:#A5CA18;font-size:17px}
.po-about-go{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.po-about-go .ce-add{margin:0}
.po-help{max-width:560px}
.po-help .ce-head h2{font-size:20px}
.po-help .po-brick{flex:0 0 auto}
.po-q{display:block!important;background:#05131D;border:2px solid #05131D;border-left:6px solid #A5CA18;border-radius:8px;margin:8px 0;overflow:hidden}
.po-q>summary{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:800;font-size:16px;color:#F2F3F2;cursor:pointer;list-style:none}
.po-q>summary::-webkit-details-marker{display:none}
.po-q>summary::after{content:"+";margin-left:auto;color:#F2CD37;font-size:22px;font-weight:800;line-height:1}
.po-q[open]>summary::after{content:"\\2212"}
.po-q[open]{border-left-color:#F2CD37}
.po-qa{padding:0 12px 10px;font-size:15px;line-height:1.5}
.po-qa ul,.po-qa ol{padding-left:20px;margin:6px 0}
.po-qa li{margin:4px 0}
.po-qa a,.po-help-foot a{color:#F2CD37}
.po-help-foot{margin:12px 0 4px}
.fig-q{background:#6B5A5A;color:#F2F3F2;border:1px solid #6C6E68;border-radius:6px;padding:7px;font-size:14px;max-width:100%;min-width:0;flex:1 1 150px}
`;
document.head.appendChild(css);

function boot(){fixNames(document);mountAbout();watch();}
if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',boot);else boot();
window.StudPolish={openHelp,closeHelp,fixNames};
})();
