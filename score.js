// score.js: Score page tile size + achievement emblems (Batch 3 part B).
// Does not edit collection.js or lore.js. Wraps render() so the old detailed
// achievement list is replaced with an emblem grid and an expanding banner.
(function(){
'use strict';
const SIZE_LS='studScoreSize';
const DATES_LS='studAchDates';
const SIZES=['s','m','l'];
const H=s=>(typeof esc==='function'?esc:x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])))(s==null?'':s);
const CIRC=2*Math.PI*16; // ring r=16 in a 36 viewBox

function getSize(){
  try{const v=localStorage.getItem(SIZE_LS);if(SIZES.includes(v))return v;}catch(e){}
  return 'm';
}
function applySize(v,persist){
  v=SIZES.includes(v)?v:'m';
  document.documentElement.setAttribute('data-ss-score-size',v);
  document.querySelectorAll('[data-ss-size]').forEach(b=>{
    const on=b.getAttribute('data-ss-size')===v;
    b.setAttribute('aria-pressed',on?'true':'false');
  });
  if(persist!==false)try{localStorage.setItem(SIZE_LS,v);}catch(e){}
}

function loadDates(){
  try{const o=JSON.parse(localStorage.getItem(DATES_LS)||'null');if(o&&o.v===1&&o.d&&typeof o.d==='object')return o.d;}catch(e){}
  return {};
}
function saveDates(d){
  try{localStorage.setItem(DATES_LS,JSON.stringify({v:1,d:d}));}catch(e){}
}
function isoToday(){const d=new Date();const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function niceDate(iso){
  if(!iso||!/^\d{4}-\d{2}-\d{2}$/.test(iso))return '';
  const [y,m,da]=iso.split('-').map(Number);
  const dt=new Date(y,m-1,da);
  try{return dt.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}catch(e){return iso;}
}
function rememberDates(groups){
  const d=loadDates();let ch=false;const today=isoToday();
  groups.forEach(([sys,A])=>{
    (A||[]).forEach(a=>{
      if(!a||!a.unlocked||!a.id)return;
      const k=sys+':'+a.id;
      if(!d[k]){d[k]=today;ch=true;}
    });
  });
  if(ch)saveDates(d);
  return d;
}

function sysOf(sys){return sys==='FS'?'FS':sys==='bulk'?'':'SS';}
function pointsLabel(a,sys){
  if(a.nopoints||sys==='bulk')return 'no points';
  const u=a.sys||sysOf(sys)||'SS';
  return (a.g||0)+' '+u;
}
function medalInfo(a){return (typeof medal==='function')?medal(a):{bg:'#36AEBF',fg:'#05131D',name:'milestone'};}
function fracOf(a){
  if(a.goal==null||!(a.goal>0)||a.progress==null)return null;
  return {progress:a.progress,goal:a.goal,pct:Math.max(0,Math.min(1,a.progress/a.goal))};
}

function medalInner(a){
  if(a&&a.art)return `<span class="ach-medal">${a.art}</span>`; // Batch 5: inline LEGO-style SVG badges (ach5.js)
  const fb=`<svg class="ach-fb" viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="8" width="10" height="7" rx="1.4" fill="#CDAE2E" stroke="#05131D" stroke-width="1.2"/><rect x="22" y="8" width="10" height="7" rx="1.4" fill="#CDAE2E" stroke="#05131D" stroke-width="1.2"/><rect x="6" y="14" width="28" height="20" rx="3" fill="#F2CD37" stroke="#05131D" stroke-width="1.4"/><rect x="7.4" y="15.4" width="25.2" height="3" rx="1.2" fill="#F6DE7D"/></svg>`;
  if(/^th\d+$/.test(a.id)&&typeof themeIconSlug==='function'){
    const slug=themeIconSlug(a.id.slice(2));
    return `<span class="ach-medal theme-badge"><img class="tb-icon" src="badges/themes/${H(slug)}.webp" alt="" loading="lazy" onerror="this.onerror=null;this.src='badges/themes/generic.webp'"><img class="tb-frame" src="badges/theme_frame.webp" alt="" loading="lazy" onerror="this.remove()">${fb}</span>`;
  }
  return `<span class="ach-medal">${fb}<img src="badges/${H(a.id)}.webp" alt="" loading="lazy" onerror="this.style.display='none'"></span>`;
}
function ringSVG(a,unlocked){
  const f=fracOf(a);
  const pct=unlocked?1:(f?f.pct:0);
  const dash=CIRC.toFixed(2);
  const off=(CIRC*(1-pct)).toFixed(2);
  const stroke=unlocked?'#F2CD37':'#A5CA18';
  return `<svg class="ach-ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="ach-ring-track" cx="18" cy="18" r="16" fill="none" stroke-width="2.4"></circle><circle class="ach-ring-val" cx="18" cy="18" r="16" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${dash}" stroke-dashoffset="${off}" transform="rotate(-90 18 18)"></circle></svg>`;
}

function emblemButton(a,sys,dates){
  const unlocked=!!a.unlocked;
  const f=fracOf(a);
  const date=dates[sys+':'+a.id];
  const label=[a.title,unlocked?'unlocked':'locked'];
  if(!unlocked&&f)label.push(f.progress.toLocaleString()+' of '+f.goal.toLocaleString());
  const frac=(!unlocked&&f)?`<span class="ach-frac">${H(f.progress.toLocaleString())}/${H(f.goal.toLocaleString())}</span>`:'';
  return `<button type="button" class="ach-emb${unlocked?'':' locked'}" data-ach="${H(a.id)}" data-sys="${H(sys)}" aria-expanded="false" aria-controls="ach-banner-${H(sys)}" aria-label="${H(label.join(', '))}" title="${H(a.title)}"><span class="ach-face">${ringSVG(a,unlocked)}${medalInner(a)}</span>${frac}</button>`;
}

function bannerHTML(a,sys,dates){
  const unlocked=!!a.unlocked;
  const f=fracOf(a);
  const m=medalInfo(a);
  const date=dates[sys+':'+a.id];
  const bits=[];
  bits.push(`<div class="ach-ban-top"><span class="ach-ban-medal">${medalInner(a)}</span><div class="ach-ban-head"><h3>${H(a.title)}</h3><div class="ach-ban-meta"><span class="pill" style="background:${m.bg};color:${m.fg}">${H(pointsLabel(a,sys))}</span><span class="ach-ban-state">${unlocked?'Unlocked':'Locked'}${unlocked&&date?' · '+H(niceDate(date)):''}</span></div></div><button type="button" class="ach-ban-x" data-ach-close="${H(sys)}" aria-label="Close">${H('×')}</button></div>`);
  if(a.desc)bits.push(`<p class="ach-ban-desc">${H(a.desc)}</p><p class="ach-ban-how"><span class="ach-ban-k">How to earn it</span> ${H(a.desc)}</p>`);
  if(f)bits.push(`<div class="ach-ban-prog"><span class="ach-ban-k">Progress</span> <span class="bar"><span style="width:${(100*f.pct).toFixed(1)}%"></span></span> <span>${H(f.progress.toLocaleString())} / ${H(f.goal.toLocaleString())}</span></div>`);
  if(a.lore)bits.push(`<p class="ach-ban-lore"><span class="ach-ban-k">The story</span> ${H(a.lore)}</p>`);
  if(a.winner)bits.push(`<p class="ach-ban-rel"><span class="ach-ban-k">${/fig/i.test(sys)||/fig|minifig/i.test(a.desc||'')?'Related':'Related'}</span> ${H(a.winner)}</p>`);
  return bits.join('');
}

let openKey=null;
function closeAll(root){
  (root||document).querySelectorAll('.ach-emb[aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));
  (root||document).querySelectorAll('.ach-banner').forEach(b=>{b.hidden=true;b.innerHTML='';});
  openKey=null;
}
function openBanner(btn){
  const sys=btn.getAttribute('data-sys'),id=btn.getAttribute('data-ach');
  const key=sys+':'+id;
  const board=document.getElementById('scoreboard');
  const banner=document.getElementById('ach-banner-'+sys);
  if(!banner)return;
  if(openKey===key){closeAll(board);return;}
  closeAll(board);
  const A=listFor(sys)||[];
  const a=A.find(x=>x.id===id);if(!a)return;
  const dates=loadDates();
  banner.innerHTML=bannerHTML(a,sys,dates);
  banner.hidden=false;
  btn.setAttribute('aria-expanded','true');
  openKey=key;
  try{banner.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(e){}
}
function listFor(sys){
  try{
    const S=scores(typeof owned!=='undefined'?owned:null,typeof extras!=='undefined'?extras:null);
    if(sys==='SS')return S.ach||[];
    if(sys==='FS')return S.fach||[];
    if(sys==='bulk')return S.bulk||[];
  }catch(e){}
  return [];
}

function sectionTitle(sys,A,nm){
  const u=(A||[]).filter(a=>a.unlocked).length;
  const n=(A||[]).length;
  return `${nm} · ${u}/${n} unlocked`;
}
function buildSection(sys,A,nm,dates){
  if(!A||!A.length)return '';
  const grid=A.map(a=>emblemButton(a,sys,dates)).join('');
  return `<section class="ach-sec" data-ach-sec="${H(sys)}"><h3 class="ach-sec-h">${H(sectionTitle(sys,A,nm))}</h3><div class="ach-grid" role="list">${grid}</div><div class="ach-banner" id="ach-banner-${H(sys)}" hidden></div></section>`;
}

function enhance(){
  const el=document.getElementById('scoreboard');if(!el)return;
  const bsecs=el.querySelectorAll('details.bsec');
  if(!bsecs.length&&el.querySelector('.ach-sec'))return;
  if(!bsecs.length)return;
  let S=null;
  try{S=scores(typeof owned!=='undefined'?owned:null,typeof extras!=='undefined'?extras:null);}catch(e){return;}
  if(!S)return;
  const dates=rememberDates([['SS',S.ach],['FS',S.fach],['bulk',S.bulk]]);
  const keepOpen=openKey;
  bsecs.forEach(d=>d.remove());
  const order=S.lead==='FS'?['FS','SS']:['SS','FS'];
  const parts=[];
  order.forEach(sys=>{
    const A=sys==='SS'?S.ach:S.fach;
    const nm=sys==='SS'?'StudScore':'FigScore';
    if(A&&A.length)parts.push(buildSection(sys,A,nm,dates));
  });
  if(S.bulk&&S.bulk.length)parts.push(buildSection('bulk',S.bulk,'Bulk milestones',dates));
  if(parts.length)el.insertAdjacentHTML('beforeend',parts.join(''));
  bindBoard(el);
  if(keepOpen){
    const [sys,id]=keepOpen.split(':');
    const btn=el.querySelector(`.ach-emb[data-sys="${CSS.escape(sys)}"][data-ach="${CSS.escape(id)}"]`);
    if(btn){openKey=null;openBanner(btn);}
  }
}

function bindBoard(el){
  if(el._achBound)return;
  el._achBound=true;
  el.addEventListener('click',e=>{
    const x=e.target.closest&&e.target.closest('[data-ach-close]');
    if(x){e.preventDefault();closeAll(el);return;}
    const b=e.target.closest&&e.target.closest('.ach-emb');
    if(!b||!el.contains(b))return;
    e.preventDefault();openBanner(b);
  });
}

function bindTools(){
  const host=document.getElementById('score-tools');
  if(host&&!host._bound){
    host._bound=true;
    host.addEventListener('click',e=>{
      const b=e.target.closest&&e.target.closest('[data-ss-size]');
      if(!b)return;
      applySize(b.getAttribute('data-ss-size'),true);
    });
  }
  applySize(getSize(),false);
}

document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const board=document.getElementById('scoreboard');
  if(board&&openKey){closeAll(board);e.preventDefault();}
});

const css=document.createElement('style');
css.textContent=`
.score-tools{display:flex;justify-content:flex-end;align-items:center;margin:0 0 10px;gap:8px}
.ss-size{display:inline-flex;align-items:stretch;border:2px solid #05131D;border-radius:8px;overflow:hidden;background:#0A3463}
.ss-size-lbl{display:flex;align-items:center;padding:0 10px;color:#F2CD37;font-weight:800;font-size:11px;text-transform:uppercase;letter-spacing:.08em;background:#0A3463}
.ss-size button{min-width:44px;min-height:44px;padding:0 10px;background:#0A3463;color:#F2F3F2;border:0;border-left:2px solid #05131D;font-weight:800;font-size:15px;cursor:pointer;letter-spacing:.04em}
.ss-size button[aria-pressed="true"]{background:#F2CD37;color:#05131D;box-shadow:inset 0 3px 0 #FFE68A,inset 0 -3px 0 #A8861A}
.ss-size button:focus-visible{outline:3px solid #A5CA18;outline-offset:-3px}
html[data-ss-score-size="s"]{--ss-emb:52px;--ss-emb-gap:8px}
html[data-ss-score-size="m"]{--ss-emb:72px;--ss-emb-gap:10px}
html[data-ss-score-size="l"]{--ss-emb:96px;--ss-emb-gap:12px}
html[data-ss-score-size="s"] .score.lead .big{font-size:28px}
html[data-ss-score-size="s"] .score.sub .big{font-size:18px}
html[data-ss-score-size="s"] .score .bar.main{width:140px}
html[data-ss-score-size="s"] .score.sub .bar.main{width:100px}
html[data-ss-score-size="s"] .stats{font-size:13px;gap:6px 14px}
html[data-ss-score-size="m"] .score.lead .big{font-size:40px}
html[data-ss-score-size="m"] .score.sub .big{font-size:24px}
html[data-ss-score-size="m"] .score .bar.main{width:180px}
html[data-ss-score-size="m"] .score.sub .bar.main{width:130px}
html[data-ss-score-size="l"] .score.lead .big{font-size:48px}
html[data-ss-score-size="l"] .score.sub .big{font-size:28px}
html[data-ss-score-size="l"] .score .bar.main{width:220px}
html[data-ss-score-size="l"] .score.sub .bar.main{width:150px}
#tab-score .score .bar.main{max-width:100%}
#tab-score .banner,#tab-score .scores,#tab-score .score{max-width:100%}
.ach-sec{margin:16px 0 20px}
.ach-sec-h{margin:0 0 10px;color:#F2CD37;font-size:17px}
.ach-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--ss-emb,72px),1fr));gap:var(--ss-emb-gap,10px);align-items:start}
.ach-emb{appearance:none;-webkit-appearance:none;display:flex;flex-direction:column;align-items:center;gap:4px;margin:0;padding:2px;border:0;background:transparent;color:#F2F3F2;cursor:pointer;width:100%;min-height:44px;border-radius:10px}
.ach-emb:focus-visible{outline:3px solid #A5CA18;outline-offset:2px}
.ach-face{position:relative;width:var(--ss-emb,72px);height:var(--ss-emb,72px);flex:0 0 var(--ss-emb,72px);display:block}
.ach-ring{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}
.ach-ring-track{stroke:#05131D}
.ach-medal{position:absolute;inset:8%;border-radius:50%;overflow:hidden;background:#1d1d1d;display:flex;align-items:center;justify-content:center;z-index:1}
.ach-medal img{width:100%;height:100%;object-fit:contain;display:block;position:relative;z-index:1}
.ach-fb{width:78%;height:78%;display:block;position:absolute;z-index:0}
.ach-emb.locked .ach-medal{filter:grayscale(1) brightness(.72);opacity:.85}
.ach-emb.locked .ach-fb{filter:grayscale(1) brightness(.65)}
.ach-frac{font-size:10px;font-weight:700;color:#D4D7D3;line-height:1;letter-spacing:.02em}
.ach-banner{margin:12px 0 4px;background:#0A3463;color:#F2F3F2;border:2px solid #F2CD37;border-radius:10px;padding:12px 14px 14px;box-shadow:inset 0 3px 0 rgba(242,205,55,.25)}
.ach-ban-top{display:flex;align-items:flex-start;gap:10px}
.ach-ban-medal{position:relative;width:56px;height:56px;flex:0 0 56px;display:block}
.ach-ban-medal .ach-medal{inset:0;border-radius:8px}
.ach-ban-head{flex:1;min-width:0}
.ach-ban-head h3{margin:0 0 6px;color:#F2CD37;font-size:18px;line-height:1.2}
.ach-ban-meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ach-ban-state{font-size:13px;color:#D4D7D3}
.ach-ban-x{flex:0 0 44px;width:44px;height:44px;margin:-6px -6px 0 0;border:0;background:transparent;color:#F2CD37;font-size:28px;line-height:1;cursor:pointer;border-radius:8px}
.ach-ban-x:focus-visible{outline:3px solid #A5CA18}
.ach-ban-desc{margin:10px 0 0;font-size:15px}
.ach-ban-how,.ach-ban-rel,.ach-ban-prog{margin:8px 0 0;font-size:14px}
.ach-ban-k{display:block;color:#F2CD37;font-weight:800;font-size:11px;text-transform:uppercase;letter-spacing:.08em;margin-bottom:2px}
.ach-ban-prog{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ach-ban-prog .bar{flex:1 1 120px;max-width:240px;height:8px;background:#05131D;border-radius:4px;overflow:hidden;margin:0}
.ach-ban-prog .bar>span{display:block;height:100%;background:#F2CD37}
@media (max-width:600px){
  html[data-ss-score-size="l"] .score.lead .big{font-size:44px}
  html[data-ss-score-size="l"] .scores{gap:14px}
}
`;
document.head.appendChild(css);

function wrap(){
  if(typeof render!=='function'||render._scoreWrap)return;
  const _r=render;
  const wrapped=function(){const r=_r.apply(this,arguments);try{enhance();}catch(e){console.error('score',e);}return r;};
  wrapped._scoreWrap=true;
  render=wrapped;
}
bindTools();
wrap();
try{enhance();}catch(e){console.error('score',e);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{bindTools();wrap();try{enhance();}catch(e){console.error('score',e);}});
window.StudScoreUI={SIZE_LS,DATES_LS,getSize,applySize,enhance};
})();
