// historian.js (phase 29): "Collection history" view with four Historian features, built on lore.js (LORE) and raredata.js (RAREDATA).
//   1. Your Shelf Through Time: owned sets by release year beside the LEGO milestones (LORE.milestones)
//   2. Wave & Lineup Checklists: progress per lineup (LORE.lineups)
//   3. Set Lineage & Trivia: a family chain and a trivia card inside the set popup (LORE.lineage, LORE.trivia); also browsable as "Families"
//   4. Rare Color & Era Radar: chrome / rare-color / era flags per owned set (RAREDATA, precomputed from Rebrickable's public CSVs)
// The view is reached from the "Collection history" buttons (Score and My Collection tabs) or the address #history. It has no tab-bar button.
// No emoji, no network calls, nothing leaves the device. Does not edit collection.js or lore.js.
(function(){
'use strict';
const H=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const LO=()=>(typeof LORE!=='undefined'&&LORE)||{};
const num=id=>String(id).replace(/-1$/,'');
const setInfo=id=>(typeof SETS!=='undefined'&&SETS[id])||null;
const ownedMap=()=>{try{return owned||{};}catch(e){return {};}};
const isOwned=id=>(ownedMap()[id]||0)>0;
const ownedIds=()=>Object.keys(ownedMap()).filter(k=>ownedMap()[k]>0&&setInfo(k));
const open=id=>{if(setInfo(id)&&typeof openSet==='function')openSet(id);};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');

// ---------- rare-color data (RAREDATA.masks: bitmask -> "setnum,setnum,...") ----------
let RM=null;
function rareMap(){
  if(RM)return RM;RM=new Map();
  if(typeof RAREDATA==='undefined'||!RAREDATA||!RAREDATA.masks)return RM;
  Object.keys(RAREDATA.masks).forEach(m=>{RAREDATA.masks[m].split(',').forEach(s=>{if(s)RM.set(/-\d+$/.test(s)?s:s+'-1',+m);});});
  return RM;
}
const FLAGS=()=>(typeof RAREDATA!=='undefined'&&RAREDATA&&RAREDATA.flags)||[];
const bitOf=key=>{const i=FLAGS().findIndex(f=>f[0]===key);return i<0?0:(1<<i);};
// Radar groups: one per question a collector asks. 'oldgray' covers the parts-confirmed and the by-year flag.
const GROUPS=[
  {k:'chrome',n:'Chrome parts',d:'Sets with at least one Chrome part (Silver, Gold, Blue, Green, Antique Brass, Pink, Black or Red).',t:'color',bits:['chrome']},
  {k:'sand',n:'Sand Red / Sand Purple',d:'Two colors that were only made for a few years (2001 to 2004) and are hard to find now.',t:'color',bits:['sand']},
  {k:'neon',n:'Neon trans colors',d:'Trans-Neon Green, Orange, Yellow or Red, or the opaque Neon Green and Neon Orange.',t:'color',bits:['neon']},
  {k:'maersk',n:'Maersk Blue',d:'The retired Maersk Blue, mostly from the 1970s to the 2000s.',t:'color',bits:['maersk']},
  {k:'clikits',n:'Clikits colors',d:'Parts in the Clikits pink and yellow, from the short-lived craft line.',t:'color',bits:['clikits']},
  {k:'vdt',n:'Vintage Dark Turquoise',d:'Sets from 1999 or earlier with Dark Turquoise parts.',t:'color',bits:['vdt']},
  {k:'oldgray',n:'Old Gray era',d:'Sets from 2003 or earlier with Light or Dark Gray parts. These grays yellow and darken over time. Sets with no part list on file are flagged by year alone.',t:'era',bits:['oldgray','oldgray_yr']},
  {k:'ggcc',n:'Great Gray Color Change',d:'2004: the year LEGO swapped Light and Dark Gray for the Bluish Grays.',t:'era',bits:['ggcc']},
  {k:'brittle',n:'Brittle Brown / Dark Red era',d:'Sets from 2008 to 2018 with Reddish Brown, Dark Red or Dark Brown parts. Collectors watch these colors for brittleness.',t:'era',bits:['brittle']}
];
GROUPS.forEach(g=>{g.mask=0;});
function prepGroups(){GROUPS.forEach(g=>{g.mask=g.bits.reduce((a,b)=>a|bitOf(b),0);});}
const groupsOf=id=>{const m=rareMap().get(id)||0;return m?GROUPS.filter(g=>m&g.mask):[];};
const byYearFlag=id=>{const m=rareMap().get(id)||0;return !!(m&bitOf('oldgray_yr'))&&!(m&bitOf('oldgray'));};
const pill=(g,id)=>`<span class="hs-pill hs-${g.t}">${H(g.n)}${g.k==='oldgray'&&id&&byYearFlag(id)?' (by year)':''}</span>`;

// ---------- state ----------
const st={pane:'timeline',tl:{show:'all',dec:'all'},lu:{cat:'all',sort:'pct',q:''},rr:{flag:'all'},openLu:new Set()};

// ---------- shared pieces ----------
function setRow(id,opts){
  opts=opts||{};const d=setInfo(id);if(!d)return `<div class="hs-row hs-off"><span class="hs-nm">${H(num(id))}</span></div>`;
  const own=isOwned(id);
  const state=opts.state==='none'?'':`<span class="hs-state">${own?'Owned':'Missing'}</span>`;
  return `<button type="button" class="hs-row ${own?'hs-own':'hs-miss'}" data-open="${H(id)}"><span class="hs-nm">${H(d[0])}</span><span class="hs-sub">#${H(num(id))} &middot; ${d[1]} &middot; ${(d[3]||0).toLocaleString()} pcs</span>${state}${opts.extra||''}</button>`;
}
const bar=(own,total)=>{const p=total?Math.floor(own/total*100):0;const pc=own===total&&total?100:p;
  return `<div class="hs-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${own}" aria-label="${own} of ${total} owned"><div style="width:${pc}%"></div></div>`;};
const pct=(own,total)=>total?(own===total?100:Math.floor(own/total*100)):0;
const emptyMsg=t=>`<p class="hs-empty">${t}</p>`;
const noSets=()=>ownedIds().length===0;
const NOSETS_MSG='No sets loaded yet. Load a collection on the Score tab and your sets will appear here. You can still look around below.';

// ---------- 1. Timeline ----------
function timelineHTML(){
  const L=LO(),ms=Array.isArray(L.milestones)?L.milestones:[];
  const mine=ownedIds().map(k=>({id:k,n:SETS[k][0],y:SETS[k][1],p:SETS[k][3]||0})).filter(s=>s.y>0);
  const ys=mine.map(s=>s.y),min=ys.length?Math.min(...ys):0,max=ys.length?Math.max(...ys):0;
  const over=ys.length?ms.filter(m=>m.year>=min&&m.year<=max).length:0;
  const sum=`<div class="hs-sum" id="hs-tl-sum"><div><b id="hs-tl-old">${ys.length?min:'-'}</b><span>Oldest set</span></div><div><b id="hs-tl-new">${ys.length?max:'-'}</b><span>Newest set</span></div><div><b id="hs-tl-span">${ys.length?plural(max-min,'year'):'-'}</b><span>Span</span></div><div><b id="hs-tl-ms">${ys.length?over:'-'}</b><span>Milestones overlapped</span></div></div>`;
  const decs=[];for(let d=1930;d<=2020;d+=10)decs.push(d);
  const f=st.tl;
  const showPills=[['all','Sets and milestones'],['sets','My sets only'],['ms','Milestones only']].map(([v,l])=>`<button type="button" class="hs-chip${f.show===v?' on':''}" data-tl-show="${v}" aria-pressed="${f.show===v}">${l}</button>`).join('');
  const decPills=[['all','All years']].concat(decs.map(d=>[String(d),d+'s'])).map(([v,l])=>`<button type="button" class="hs-chip${f.dec===v?' on':''}" data-tl-dec="${v}" aria-pressed="${f.dec===v}">${l}</button>`).join('');
  const inDec=y=>f.dec==='all'||Math.floor(y/10)*10===+f.dec;
  const years=new Map();const slot=y=>{if(!years.has(y))years.set(y,{m:[],s:[]});return years.get(y);};
  if(f.show!=='sets')ms.forEach(m=>{if(inDec(m.year))slot(m.year).m.push(m);});
  if(f.show!=='ms')mine.forEach(s=>{if(inDec(s.y))slot(s.y).s.push(s);});
  const keys=[...years.keys()].sort((a,b)=>a-b);
  let nS=0,nM=0;
  const body=keys.map(y=>{const g=years.get(y);nS+=g.s.length;nM+=g.m.length;
    const inSpan=ys.length&&y>=min&&y<=max;
    g.s.sort((a,b)=>a.n.localeCompare(b.n));
    return `<div class="hs-yr${inSpan?' in-span':''}" data-year="${y}"><div class="hs-yh">${y}</div><div class="hs-yb">${g.m.map(m=>`<div class="hs-ms"><span class="hs-tag">Milestone</span><b>${H(m.title)}</b><p>${H(m.note)}</p></div>`).join('')}${g.s.map(s=>setRow(s.id,{state:'none',extra:''})).join('')}</div></div>`;}).join('');
  const note=noSets()?emptyMsg(NOSETS_MSG):'';
  const cnt=`<p class="hs-count" id="hs-tl-count">Showing ${plural(nS,'set')} and ${plural(nM,'milestone')}.</p>`;
  return `${sum}${note}<div class="hs-filters"><div class="hs-chips" role="group" aria-label="Show">${showPills}</div><div class="hs-chips" role="group" aria-label="Decade">${decPills}</div></div>${cnt}<div class="hs-tl" id="hs-tl">${body||emptyMsg('Nothing in this decade for the current filter.')}</div>`;
}

// ---------- 2. Lineup checklists ----------
function lineupStats(){
  const L=LO(),lu=Array.isArray(L.lineups)?L.lineups:[];
  return lu.map(l=>{const sets=l.sets||[];const own=sets.filter(isOwned).length;return {l,total:sets.length,own,pc:pct(own,sets.length),done:sets.length>0&&own===sets.length};});
}
function lineupsHTML(){
  const all=lineupStats(),f=st.lu;
  const cats=[];all.forEach(x=>{if(x.l.category&&!cats.includes(x.l.category))cats.push(x.l.category);});
  const cc=c=>all.filter(x=>x.l.category===c).length;
  const catPills=[`<button type="button" class="hs-chip${f.cat==='all'?' on':''}" data-lu-cat="all" aria-pressed="${f.cat==='all'}">All (${all.length})</button>`].concat(cats.map(c=>`<button type="button" class="hs-chip${f.cat===c?' on':''}" data-lu-cat="${H(c)}" aria-pressed="${f.cat===c}">${H(c)} (${cc(c)})</button>`)).join('');
  const q=f.q.trim().toLowerCase();
  let rows=all.filter(x=>(f.cat==='all'||x.l.category===f.cat)&&(!q||[x.l.title,x.l.era,x.l.category,x.l.note].concat((x.l.sets||[]).map(id=>{const d=setInfo(id);return id+' '+num(id)+' '+(d?d[0]:'');})).join(' ').toLowerCase().includes(q)));
  rows.sort(f.sort==='az'?(a,b)=>a.l.title.localeCompare(b.l.title):f.sort==='miss'?(a,b)=>(a.total-a.own)-(b.total-b.own)||a.l.title.localeCompare(b.l.title):(a,b)=>b.pc-a.pc||b.own-a.own||a.l.title.localeCompare(b.l.title));
  const done=all.filter(x=>x.done).length;
  const uniq=new Set();all.forEach(x=>(x.l.sets||[]).forEach(id=>uniq.add(id)));const uo=[...uniq].filter(isOwned).length;
  const head=`<p class="hs-count" id="hs-lu-sum">${done} of ${all.length} lineups complete. You own ${uo} of ${uniq.size} listed sets.</p>`;
  const tools=`<div class="hs-tools"><label class="hs-lbl">Search<input type="search" id="hs-lu-q" value="${H(f.q)}" placeholder="Lineup or set name" autocomplete="off"></label><label class="hs-lbl">Sort<select id="hs-lu-sort"><option value="pct"${f.sort==='pct'?' selected':''}>Closest to done</option><option value="miss"${f.sort==='miss'?' selected':''}>Fewest missing</option><option value="az"${f.sort==='az'?' selected':''}>A to Z</option></select></label></div>`;
  const cards=rows.map(x=>{const l=x.l;
    const sets=(l.sets||[]).slice().sort((a,b)=>(isOwned(b)-isOwned(a)));
    return `<details class="hs-card${x.done?' hs-done':''}" data-lu="${H(l.id)}"${st.openLu.has(l.id)?' open':''}><summary><span class="hs-ct"><b>${H(l.title)}</b>${x.done?'<span class="hs-badge">Complete</span>':''}</span><span class="hs-cm">${H(l.category||'')}${l.era?' &middot; '+H(l.era):''}</span>${bar(x.own,x.total)}<span class="hs-prog"><b>${x.own}/${x.total}</b> owned &middot; ${x.pc}%</span></summary><div class="hs-cb">${l.note?`<p class="hs-note">${H(l.note)}</p>`:''}<div class="hs-list">${sets.map(id=>setRow(id)).join('')}</div></div></details>`;}).join('');
  return `${head}<div class="hs-filters"><div class="hs-chips" role="group" aria-label="Category">${catPills}</div></div>${tools}<div id="hs-lu-list">${cards||emptyMsg('No lineups match that search.')}</div>`;
}

// ---------- 3. Lineage / trivia ----------
function chainOf(id){const L=LO();return (Array.isArray(L.lineage)?L.lineage:[]).find(c=>(c.sets||[]).some(s=>s.id===id))||null;}
function chainHTML(c,cur){
  const items=(c.sets||[]).map((s,i)=>({s,i,y:(setInfo(s.id)&&setInfo(s.id)[1])||s.year||0})).sort((a,b)=>a.y-b.y||a.i-b.i);
  return `<ol class="hs-chain">${items.map(({s,y})=>{const d=setInfo(s.id),own=isOwned(s.id),is=s.id===cur;
    const role=H(s.role||'Variant');
    const inner=`<span class="hs-cy">${y||''}</span><span class="hs-role hs-r-${role.toLowerCase()}">${role}</span><span class="hs-nm">${H(d?d[0]:num(s.id))}</span><span class="hs-sub">#${H(num(s.id))}${own?'':''}</span><span class="hs-state">${own?'Owned':'Not owned'}</span>`;
    const cls=`hs-link${is?' hs-cur':''} ${own?'hs-own':'hs-miss'}`;
    return `<li>${is||!d?`<div class="${cls}"${is?' aria-current="true"':''}>${inner}${is?'<span class="hs-here">This set</span>':''}</div>`:`<button type="button" class="${cls}" data-open="${H(s.id)}">${inner}</button>`}</li>`;}).join('')}</ol>`;
}
function familiesHTML(){
  const L=LO(),ch=Array.isArray(L.lineage)?L.lineage:[];
  const cards=ch.map(c=>{const own=(c.sets||[]).filter(s=>isOwned(s.id)).length;
    return `<details class="hs-card" data-fam="${H(c.id)}"${st.openLu.has('fam:'+c.id)?' open':''}><summary><span class="hs-ct"><b>${H(c.title)}</b></span><span class="hs-cm">${plural((c.sets||[]).length,'set')} in the family</span>${bar(own,(c.sets||[]).length)}<span class="hs-prog"><b>${own}/${(c.sets||[]).length}</b> owned</span></summary><div class="hs-cb">${c.note?`<p class="hs-note">${H(c.note)}</p>`:''}${chainHTML(c,null)}</div></details>`;}).join('');
  return `<p class="hs-count">${plural(ch.length,'set family')}. Each one links an original set with its variants, remakes and updates. You will also see the family inside a set's popup.</p>${cards||emptyMsg('No set families available.')}`;
}
function popupCards(id){
  const L=LO(),c=chainOf(id);let out='';
  const rg=groupsOf(id);
  if(rg.length)out+=`<div class="hs-pills" id="hs-rarepills" aria-label="Rare color and era flags">${rg.map(g=>pill(g,id)).join('')}</div>`;
  if(c){const own=(c.sets||[]).filter(s=>isOwned(s.id)).length;
    out+=`<section class="hs-box" id="hs-lineage"><h4>Set lineage: ${H(c.title)}</h4>${c.note?`<p class="hs-note">${H(c.note)}</p>`:''}<p class="hs-count">${own} of ${(c.sets||[]).length} in your collection</p>${chainHTML(c,id)}</section>`;}
  const t=L.trivia&&L.trivia[id];
  if(t){const arr=Array.isArray(t)?t:[t];out+=`<section class="hs-box" id="hs-trivia"><h4>Historian Trivia</h4><ul>${arr.map(x=>`<li>${H(x)}</li>`).join('')}</ul></section>`;}
  return out;
}

// ---------- 4. Rare Color & Era Radar ----------
function radarHTML(){
  prepGroups();
  const ids=ownedIds(),f=st.rr;
  const hits=GROUPS.map(g=>({g,ids:ids.filter(id=>(rareMap().get(id)||0)&g.mask)}));
  const flagged=ids.filter(id=>(rareMap().get(id)||0)).length;
  const R=typeof RAREDATA!=='undefined'?RAREDATA:null;
  if(!R)return emptyMsg('Rare color data did not load.');
  const pills=[`<button type="button" class="hs-chip${f.flag==='all'?' on':''}" data-rr="all" aria-pressed="${f.flag==='all'}">Overview</button>`].concat(hits.map(({g,ids})=>`<button type="button" class="hs-chip${f.flag===g.k?' on':''}" data-rr="${g.k}" aria-pressed="${f.flag===g.k}">${H(g.n)} (${ids.length})</button>`)).join('');
  let body;
  if(f.flag==='all'){
    body=`<div class="hs-tiles">${hits.map(({g,ids})=>`<button type="button" class="hs-tile hs-${g.t}" data-rr="${g.k}"><b>${ids.length}</b><span class="hs-tn">${H(g.n)}</span><span class="hs-td">${H(g.d)}</span></button>`).join('')}</div>`;
  }else{
    const h=hits.find(x=>x.g.k===f.flag)||hits[0];
    const rows=h.ids.slice().sort((a,b)=>SETS[a][1]-SETS[b][1]||SETS[a][0].localeCompare(SETS[b][0]));
    body=`<p class="hs-count" id="hs-rr-count"><b>${H(h.g.n)}</b>: ${plural(rows.length,'of your sets')}. ${H(h.g.d)}</p><div class="hs-list" id="hs-rr-list">${rows.map(id=>setRow(id,{state:'none',extra:`<span class="hs-pills">${groupsOf(id).map(g=>pill(g,id)).join('')}</span>`})).join('')||emptyMsg(noSets()?NOSETS_MSG:'None of your sets have this flag.')}</div>`;
  }
  const head=`<p class="hs-count" id="hs-rr-sum">${plural(flagged,'set')} of your ${ids.length} ${ids.length===1?'is':'are'} flagged.</p>`;
  const foot=`<p class="hs-fine">Flags come from Rebrickable's public part lists (${(R.partlists||0).toLocaleString()} of ${(R.sets||0).toLocaleString()} sets have one on file). Sets with no part list are flagged by release year only, and only for the Old Gray era. These are collector hints, not condition reports.</p>`;
  return `${noSets()&&f.flag==='all'?emptyMsg(NOSETS_MSG):''}${head}<div class="hs-filters"><div class="hs-chips" role="group" aria-label="Flag">${pills}</div></div>${body}${foot}`;
}

// ---------- view shell ----------
const PANES=[['timeline','Timeline'],['lineups','Lineups'],['families','Families'],['radar','Rare colors']];
function paint(){
  const box=$('histbox');if(!box)return;
  const html={timeline:timelineHTML,lineups:lineupsHTML,families:familiesHTML,radar:radarHTML}[st.pane];
  let inner='';try{inner=html();}catch(e){inner=emptyMsg('Something went wrong drawing this section.');if(window.console)console.warn('historian',e);}
  const intro={timeline:'Your sets by release year, alongside the moments that shaped LEGO.',lineups:'Track every wave and lineup. Open one to see what you own and what is missing.',families:'Original sets and their variants, remakes and updates.',radar:'Spot chrome, hard-to-find colors and the eras collectors watch.'}[st.pane];
  box.innerHTML=`<div class="hs-seg" role="tablist" aria-label="Collection history sections">${PANES.map(([k,l])=>`<button type="button" role="tab" class="hs-segb${st.pane===k?' on':''}" data-pane="${k}" aria-selected="${st.pane===k}">${l}</button>`).join('')}</div><p class="hs-intro">${intro}</p><div class="hs-pane" data-pane-body="${st.pane}">${inner}</div>`;
}
function keepFocusPaint(sel){const y=window.scrollY;paint();if(sel){const el=document.querySelector(sel);if(el&&el.focus)try{el.focus({preventScroll:true});}catch(e){}}window.scrollTo(0,y);}

function onClick(e){
  const t=e.target;if(!t.closest)return;
  const o=t.closest('[data-open]');if(o){open(o.getAttribute('data-open'));return;}
  let b;
  if((b=t.closest('[data-pane]'))&&b.classList.contains('hs-segb')){st.pane=b.getAttribute('data-pane');paint();return;}
  if((b=t.closest('[data-tl-show]'))){st.tl.show=b.getAttribute('data-tl-show');keepFocusPaint('[data-tl-show="'+st.tl.show+'"]');return;}
  if((b=t.closest('[data-tl-dec]'))){st.tl.dec=b.getAttribute('data-tl-dec');keepFocusPaint('[data-tl-dec="'+st.tl.dec+'"]');return;}
  if((b=t.closest('[data-lu-cat]'))){st.lu.cat=b.getAttribute('data-lu-cat');keepFocusPaint('[data-lu-cat="'+CSS.escape(st.lu.cat)+'"]');return;}
  if((b=t.closest('[data-rr]'))){st.rr.flag=b.getAttribute('data-rr');const y=window.scrollY;paint();window.scrollTo(0,y);return;}
}
function onInput(e){
  const t=e.target;
  if(t.id==='hs-lu-q'){st.lu.q=t.value;const list=$('hs-lu-list');if(list){const tmp=document.createElement('div');tmp.innerHTML=lineupsHTML();const nl=tmp.querySelector('#hs-lu-list');if(nl)list.innerHTML=nl.innerHTML;}}
}
function onChange(e){const t=e.target;if(t.id==='hs-lu-sort'){st.lu.sort=t.value;keepFocusPaint('#hs-lu-sort');}}
function onToggle(e){const d=e.target;if(!d||!d.matches||!d.matches('details[data-lu],details[data-fam]'))return;const k=d.hasAttribute('data-lu')?d.getAttribute('data-lu'):'fam:'+d.getAttribute('data-fam');if(d.open)st.openLu.add(k);else st.openLu.delete(k);}

// ---------- set popup (lineage, trivia, rare pills) ----------
function modalSetId(modal){
  try{if(window.StudDetail&&StudDetail.modalInfo){const i=StudDetail.modalInfo(modal);if(i)return i.kind==='set'?i.id:null;}}catch(e){}
  const a=modal.querySelector('a.btn[href*="/sets/"]');const m=a&&a.getAttribute('href').match(/\/sets\/([^/?#]+)/);return m?decodeURIComponent(m[1]):null;
}
function enhanceModal(modal){
  if(!modal||!modal.isConnected||modal.getAttribute('data-hist'))return;
  const id=modalSetId(modal);if(!id||!setInfo(id))return;
  modal.setAttribute('data-hist','1');
  const html=popupCards(id);if(!html)return;
  const body=modal.querySelector('.mbody');if(!body)return;
  const tmp=document.createElement('div');tmp.innerHTML=html;
  const pills=tmp.querySelector('#hs-rarepills');
  if(pills){const meta=body.querySelector('.meta');if(meta)meta.insertAdjacentElement('afterend',pills);else body.insertBefore(pills,body.firstChild);}
  const rest=[...tmp.children];
  if(rest.length){
    const vh=[...body.querySelectorAll('h4')].find(h=>/^Value$/i.test(h.textContent.trim()));
    const anchor=vh||body.querySelector('a.btn');
    rest.forEach(n=>{if(anchor)body.insertBefore(n,anchor);else body.appendChild(n);});
  }
  modal.addEventListener('click',e=>{const o=e.target.closest&&e.target.closest('[data-open]');if(o&&modal.contains(o)){e.preventDefault();open(o.getAttribute('data-open'));}});
}
function watchModals(){
  const run=()=>{const m=$('setmodal');if(m)requestAnimationFrame(()=>requestAnimationFrame(()=>enhanceModal(m)));};
  new MutationObserver(ms=>{
    for(const r of ms){
      r.addedNodes.forEach(n=>{if(n.id==='setmodal')run();});
      r.removedNodes.forEach(n=>{if(n.id==='setmodal'&&isOpen())setTimeout(()=>{if(!$('setmodal'))keepFocusPaint();},0);});
    }
  }).observe(document.body,{childList:true});
  run();
}
const isOpen=()=>{const p=$('tab-history');return !!p&&!p.hidden;};

// ---------- entry points + routing ----------
function mountButtons(){
  const mk=(id,wrapFn)=>{if($(id))return;const b=document.createElement('button');b.type='button';b.id=id;b.className='hs-open';b.textContent='Collection history';b.onclick=()=>{if(typeof goTab==='function')goTab('history');else location.hash='history';};wrapFn(b);};
  mk('hist-open-score',b=>{const w=document.querySelector('.score-share-wrap');if(w)w.appendChild(b);});
  mk('hist-open-coll',b=>{const r=document.querySelector('#tab-coll .scl-collrow')||document.querySelector('#tab-coll .coll-seg');if(!r)return;if(r.classList.contains('scl-collrow'))r.appendChild(b);else{const p=document.createElement('p');p.className='hs-collrow';p.appendChild(b);r.after(p);}});
}
function injectCSS(){
  if($('hs-css'))return;const s=document.createElement('style');s.id='hs-css';
  s.textContent=`
#tab-history{min-width:0}
#hist-back{display:inline-block;margin:0 0 10px;background:transparent;color:#F2CD37;font-weight:800;border:0;padding:6px 0;cursor:pointer;font-size:14px}
.hs-open{display:inline-flex;align-items:center;justify-content:center;margin:10px 0 16px 8px;min-height:44px;padding:8px 18px;background:#0055BF;color:#F2F3F2;font-weight:800;border:2px solid #05131D;border-radius:8px;box-shadow:inset 0 3px 0 #3D82D9,inset 0 -3px 0 #003C87;cursor:pointer;font-size:16px}
.scl-collrow .hs-open{margin:0 0 0 8px}.hs-collrow{margin:8px 0 0}.hs-collrow .hs-open{margin:0}
#histbox,#histbox *{box-sizing:border-box;min-width:0}
#histbox{max-width:100%;overflow-wrap:anywhere}
.hs-seg{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.hs-segb{flex:1 1 70px;margin:0;padding:8px 6px;min-height:40px;background:#0A3463;color:#F2F3F2;border:2px solid #05131D;border-radius:8px;font-weight:800;font-size:14px;box-shadow:inset 0 2px 0 #3D82D9}
.hs-segb.on{background:#F2CD37;color:#05131D;box-shadow:inset 0 2px 0 #FFE68A}
.hs-intro{color:#D5D7D3;margin:6px 0 12px}
.hs-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:0 0 12px}
.hs-sum>div{background:#6C6E68;border-left:6px solid #F2CD37;border-radius:8px;padding:8px 10px}
.hs-sum b{display:block;font-size:22px;color:#F2CD37}.hs-sum span{font-size:12px;color:#F2F3F2;text-transform:uppercase;letter-spacing:.05em}
.hs-filters{display:flex;flex-direction:column;gap:8px;margin:0 0 10px}
.hs-chips{display:flex;flex-wrap:wrap;gap:6px}
.hs-chip{margin:0;padding:6px 12px;min-height:36px;background:#6B5A5A;color:#F2F3F2;border:2px solid #05131D;border-radius:18px;font-weight:700;font-size:13px}
.hs-chip.on{background:#A5CA18;color:#05131D}
.hs-count{color:#F2F3F2;margin:8px 0;font-size:14px}.hs-fine{color:#D5D7D3;font-size:12px;margin:14px 0 0}
.hs-empty{background:#6B5A5A;border-radius:8px;padding:12px;margin:8px 0;color:#F2F3F2}
.hs-tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}.hs-lbl{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#D5D7D3;flex:1 1 140px}
.hs-lbl input,.hs-lbl select{background:#6B5A5A;color:#F2F3F2;border:1px solid #6C6E68;border-radius:6px;padding:8px;font-size:15px;min-height:40px;width:100%}
.hs-tl{border-left:4px solid #0055BF;margin-left:6px;padding-left:10px}
.hs-yr{margin:0 0 14px;opacity:.78}.hs-yr.in-span{opacity:1}
.hs-yh{font-size:20px;font-weight:800;color:#F2CD37;margin:0 0 6px;position:relative}
.hs-yh::before{content:'';position:absolute;left:-19px;top:7px;width:12px;height:12px;border-radius:50%;background:#F2CD37;border:2px solid #05131D}
.hs-yb{display:flex;flex-direction:column;gap:6px}
.hs-ms{background:#0A3463;border:2px solid #0055BF;border-radius:8px;padding:8px 10px}.hs-ms p{margin:4px 0 0;font-size:14px;color:#F2F3F2}
.hs-tag{display:inline-block;margin-right:8px;font-size:11px;text-transform:uppercase;letter-spacing:.06em;background:#0055BF;color:#fff;border-radius:4px;padding:1px 6px;font-weight:800}
.hs-row,.hs-link{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;width:100%;margin:0;text-align:left;background:#6C6E68;color:#F2F3F2;border:0;border-left:6px solid #A5CA18;border-radius:8px;padding:8px 10px;font-weight:600;font-size:14px;cursor:pointer}
.hs-row.hs-miss,.hs-link.hs-miss{background:#3A3D3A;border-left:6px dashed #D5D7D3;color:#D5D7D3}
.hs-row.hs-off{cursor:default}
.hs-nm{font-weight:800;flex:1 1 150px}.hs-sub{font-size:12px;color:#EDEEEC;flex:1 1 100%}
.hs-row.hs-miss .hs-sub{color:#D5D7D3}
.hs-state{font-size:11px;text-transform:uppercase;letter-spacing:.06em;font-weight:800;border-radius:4px;padding:1px 6px;background:#A5CA18;color:#05131D}
.hs-miss .hs-state{background:transparent;color:#D5D7D3;border:1px solid #D5D7D3}
.hs-card{background:#6B5A5A;border-radius:10px;margin:0 0 8px;border:2px solid #05131D}
.hs-card>summary{list-style:none;cursor:pointer;padding:10px 12px;display:block}.hs-card>summary::-webkit-details-marker{display:none}
.hs-card>summary::after{content:'Show sets';float:right;font-size:12px;color:#F2CD37;font-weight:800}.hs-card[open]>summary::after{content:'Hide sets'}
.hs-ct{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:16px}.hs-cm{display:block;font-size:12px;color:#D5D7D3;margin:2px 0 6px}
.hs-badge{background:#A5CA18;color:#05131D;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;border-radius:4px;padding:1px 8px}
.hs-done{border-color:#A5CA18}
.hs-bar{height:10px;background:#05131D;border-radius:5px;overflow:hidden}.hs-bar div{height:100%;background:#A5CA18}
.hs-prog{display:block;font-size:13px;margin-top:4px}
.hs-cb{padding:0 12px 12px}.hs-note{margin:6px 0;font-size:14px;color:#F2F3F2}.hs-list{display:flex;flex-direction:column;gap:6px}
.hs-chain{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.hs-link{align-items:center}.hs-link .hs-nm{flex:1 1 120px}.hs-link .hs-sub{flex:0 1 auto}
.hs-cy{font-weight:800;color:#F2CD37;min-width:38px}
.hs-cur{outline:3px solid #F2CD37;cursor:default}.hs-here{font-size:11px;font-weight:800;text-transform:uppercase;color:#05131D;background:#F2CD37;border-radius:4px;padding:1px 6px}
.hs-role{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;border-radius:4px;padding:1px 6px;background:#F2F3F2;color:#05131D}
.hs-r-original{background:#F2CD37}.hs-r-remake{background:#3D82D9;color:#fff}.hs-r-update{background:#FE8A18}.hs-r-variant{background:#D5D7D3}
.hs-box{background:#6C6E68;border-left:6px solid #F2CD37;border-radius:8px;padding:8px 12px;margin:12px 0;color:#F2F3F2}
.hs-box h4{margin:0 0 6px;color:#F2CD37}.hs-box ul{margin:0;padding-left:18px}.hs-box li{margin:4px 0}
.hs-pills{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.hs-pill{display:inline-block;font-size:12px;font-weight:800;border-radius:12px;padding:2px 10px;border:2px solid #05131D}
.hs-pill.hs-color{background:#F2CD37;color:#05131D}.hs-pill.hs-era{background:#0055BF;color:#fff}
.hs-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.hs-tile{display:flex;flex-direction:column;gap:2px;margin:0;text-align:left;background:#6C6E68;color:#F2F3F2;border:0;border-left:6px solid #F2CD37;border-radius:8px;padding:10px;font-weight:600}
.hs-tile.hs-era{border-left-color:#3D82D9}.hs-tile b{font-size:26px;color:#F2CD37}.hs-tn{font-weight:800}.hs-td{font-size:12px;color:#EDEEEC}
.hs-row .hs-pills{flex:1 1 100%;margin:4px 0 0}
@media (max-width:480px){.hs-open{margin-left:0}.scl-collrow .hs-open{margin:8px 0 0}}
`;
  document.head.appendChild(s);
}
function init(){
  injectCSS();prepGroups();mountButtons();
  const box=$('histbox');
  if(box){box.addEventListener('click',onClick);box.addEventListener('input',onInput);box.addEventListener('change',onChange);box.addEventListener('toggle',onToggle,true);}
  const back=$('hist-back');if(back)back.addEventListener('click',e=>{e.preventDefault();if(typeof goTab==='function')goTab('score');else location.hash='score';});
  window.addEventListener('studscore:tab',e=>{mountButtons();if(e.detail&&e.detail.tab==='history')paint();});
  if(isOpen())paint();
  [400,1500,4000].forEach(ms=>setTimeout(mountButtons,ms));
  watchModals();
  window.StudHistorian={paint,state:st,rareFlags:id=>groupsOf(id).map(g=>g.k),chainOf,enhanceModal};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
