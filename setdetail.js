// ---- Set / fig detail (added by Money): BrickLink + Brick Owl numbers on each minifig,
// a row of catalog link chips on each set and fig popup, and a value-over-time chart.
// Hooks the same way community.js does: wraps figMetaTxt, render, and watches the popup.
// Does not edit collection.js or lore.js. Does not change community prices.
// Fig numbers come from figids.js (Rebrickable set_mappings.csv). Missing IDs are omitted, never invented.
// Cards and All my stuff keep the plain ID line; popups turn those IDs into link chips
// (and move the bottom Rebrickable button up into the same row).
// Chart sources, first one with two or more points wins: checkpoints saved on this device
// (studSnapshots, skipped in the demo), then BrickLink prices saved by blsync.js, then ./prices.json history, then community.json.
(function(){
const E=s=>(typeof esc==='function'?esc:function(x){return String(x).replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));})(s==null?'':s);
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD=s=>{if(!s)return '';const p=String(s).split('-');return p[2]?`${MON[p[1]-1]} ${+p[2]}, ${p[0]}`:p[1]?`${MON[p[1]-1]} ${p[0]}`:p[0];};
const tOf=s=>{const p=String(s).split('-').map(Number);return Date.UTC(p[0],(p[1]||1)-1,p[2]||1);};
const money=(v,cur,whole)=>{try{return new Intl.NumberFormat('en-US',{style:'currency',currency:cur||'USD',maximumFractionDigits:whole?0:2,minimumFractionDigits:whole?0:2}).format(v);}catch(e){return (whole?Math.round(v):(+v).toFixed(2))+' '+(cur||'');}};
const isDemo=()=>{try{return !!JSON.parse(localStorage.getItem('studDemo')||'false');}catch(e){return false;}};
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};

let PRICES=null,COMM=null;

function idsOf(id){
  if(typeof figIds!=='function'||!id)return {fig:null,bl:null,bo:null};
  try{return figIds(id)||{fig:null,bl:null,bo:null};}catch(e){return {fig:null,bl:null,bo:null};}
}
// One labeled line. Only numbers we actually have.
function figIdsHTML(id){
  const rec=idsOf(id);const bits=[];
  if(rec.bl)bits.push('BrickLink '+E(rec.bl));
  if(rec.bo)bits.push('Brick Owl '+E(rec.bo));
  return bits.length?`<div class="muted figids">${bits.join(' · ')}</div>`:'';
}

// ---------- wrap figMetaTxt so cards, All my stuff, and the fig popup all show the numbers ----------
if(typeof figMetaTxt==='function'){
  const _fm=figMetaTxt;
  figMetaTxt=function(id){
    const ids=figIdsHTML(id);
    let base='';try{base=_fm.apply(this,arguments)||'';}catch(e){}
    return ids+base;
  };
}

// ---------- value history for one set or fig ----------
const FIG_SNAPS='studFigSnapshots';
const today=()=>{const d=new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
function figAliases(id){
  const out=[],seen=new Set();
  const add=k=>{if(!k)return;const s=String(k);if(seen.has(s))return;seen.add(s);out.push(s);
    const bare=s.replace(/^fig:/i,'');if(bare!==s&&!seen.has(bare)){seen.add(bare);out.push(bare);}
    const pref='fig:'+bare;if(!seen.has(pref)){seen.add(pref);out.push(pref);}};
  add(id);
  try{const r=idsOf(id.replace(/^fig:/i,''));if(r){add(r.fig);add(r.bl);add(r.bo);}}catch(e){}
  return out;
}
function snapVal(s,id){
  if(!s)return null;
  for(const k of figAliases(id)){
    if(s[k]!=null&&isFinite(+s[k]))return +s[k];
  }
  return null;
}
function dedupePts(pts){
  pts=pts.filter(p=>p&&p.v>0&&p.d).sort((a,b)=>a.t-b.t);
  const seen={},uniq=[];pts.forEach(p=>{if(seen[p.d]!=null)uniq[seen[p.d]]=p;else{seen[p.d]=uniq.length;uniq.push(p);}});
  return uniq;
}
function itemPoints(id,kind){
  if(!id)return {pts:[],src:'',cur:'USD',label:''};
  const isFig=kind==='fig'||(!kind&&(/^fig[:-]/i.test(String(id))||!(/-\d+$/.test(String(id)))));
  // 1. on-device checkpoints. collection.js snapshots sets only (it overwrites
  // today's snap with set keys). Fig unit prices are saved separately in
  // studFigSnapshots, and we also read any fig: keys that happen to be on a set snap.
  if(!isDemo()){
    const setSnaps=ld('studSnapshots',[]),figSnaps=ld(FIG_SNAPS,[]);
    const byDay={};
    const take=(rows,figOnly)=>{
      (rows||[]).forEach(x=>{
        if(!x||!x.s||!x.d)return;
        const v=isFig?snapVal(x.s,id):(x.s[id]!=null&&isFinite(+x.s[id])?+x.s[id]:null);
        if(v==null||!isFinite(v)||v<=0)return;
        const cur=x.cur||'USD';
        const prev=byDay[x.d];
        if(!prev||(figOnly&&!prev.fig))byDay[x.d]={t:tOf(x.d),d:x.d,v,cur,fig:!!figOnly};
      });
    };
    take(setSnaps,false);take(figSnaps,true);
    let pts=Object.values(byDay);
    if(isFig)pts=addTodayFig(pts,id);
    const cur=(pts[0]&&pts[0].cur)||'USD';
    const same=dedupePts(pts.filter(p=>(p.cur||'USD')===cur));
    if(same.length>=2)return {pts:same,src:'checkpoints',cur,label:'Checkpoints saved on this device, '+fmtD(same[0].d)+' to '+fmtD(same[same.length-1].d)+'.'};
  }
  // 1b. BrickLink sold averages saved on this device by blsync.js (one per day it refreshed), unit price
  if(!isDemo()&&window.StudBL&&typeof StudBL.history==='function'){
    const keys=isFig?figAliases(id).flatMap(k=>{const bare=String(k).replace(/^fig:/i,'');return ['fig:'+bare,bare];}):[id];
    let bh=[],cur='USD',seen=new Set();
    keys.forEach(key=>{
      if(seen.has(key))return;seen.add(key);
      let rows=[];try{rows=StudBL.history(key)||[];}catch(e){}
      if(rows.length>bh.length){bh=rows;try{const st=StudBL._state&&StudBL._state().P,o=st&&st[key];cur=(o&&((o.N&&o.N.cur)||(o.U&&o.U.cur)))||cur;}catch(e){}}
    });
    const pts=bh.map(p=>({t:tOf(p.d),d:p.d,v:p.v})).filter(p=>p.v>0);
    if(isFig){const more=addTodayFig(pts,id);if(more.length>pts.length)pts.splice(0,pts.length,...more);}
    if(pts.length>=2)return {pts,src:'bricklink',cur,label:'BrickLink sold averages saved on this device, '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
  }
  // 2. prices.json monthly history
  const rec=priceRec(id,isFig);
  if(rec&&Array.isArray(rec.history)&&rec.history.length){
    const cur=(PRICES&&PRICES.currency)||'USD';
    const pts=[];
    rec.history.forEach(row=>{
      if(!Array.isArray(row)||!row[0])return;
      const nv=num(row[1]),uv=num(row[2]);
      const v=nv||uv; // default sealed/new, else used — same fallback as the rest of the app
      if(v)pts.push({t:tOf(String(row[0])),d:String(row[0]),v});
    });
    if(pts.length>=2){
      const src=PRICES&&PRICES.source?PRICES.source:'price feed';
      return {pts,src:'prices',cur,label:'Monthly estimates from '+src+', '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
    }
  }
  // 3. community prices
  const ci=commItem(id,isFig);
  if(ci){
    const cur=(COMM&&COMM.currency)||'USD';
    const pick=ci.new&&Array.isArray(ci.new.history)&&ci.new.history.length>=2?ci.new:ci.used;
    const hist=(pick&&pick.history||[]).filter(h=>Array.isArray(h)&&h[1]>0&&(h[2]==null||h[2]>=3));
    const pts=hist.map(h=>({t:tOf(String(h[0])),d:String(h[0]),v:+h[1]})).sort((a,b)=>a.t-b.t);
    if(pts.length>=2){
      const src=COMM&&COMM.source?COMM.source:'StudScore community';
      return {pts,src:'community',cur,label:'Community prices from '+src+', '+fmtD(pts[0].d)+' to '+fmtD(pts[pts.length-1].d)+'.'};
    }
  }
  return {pts:[],src:'',cur:'USD',label:''};
}
function addTodayFig(pts,id){
  if(typeof figValueOf!=='function')return pts;
  let F={};try{F=(typeof allFigs==='function'?allFigs(owned,(typeof extras!=='undefined'&&extras)||null):{})||{};}catch(e){F={};}
  let f=F[id];if(!f){for(const k of figAliases(id)){if(F[k]){f=F[k];break;}}}
  let fv=null;try{fv=figValueOf(id,f);}catch(e){}
  if(!fv||!(fv.v>0)||fv.example)return pts;
  const d=today(),cur=fv.cur||'USD';
  if(pts.some(p=>p.d===d||p.d&&String(p.d).slice(0,10)===d))return pts;
  return dedupePts(pts.concat([{t:tOf(d),d,v:+fv.v,cur}]));
}
function num(v){v=parseFloat(v);return isFinite(v)&&v>0?v:0;}
function priceRec(id,isFig){
  if(!PRICES||!id)return null;
  const keys=isFig?figAliases(id):[id,String(id).toLowerCase()];
  const S=PRICES.sets,F=PRICES.figs;
  for(const k of keys){
    if(!isFig&&S){const s=S[k]||S[String(k).toLowerCase()];if(s)return s;}
    if(F){const f=F[k]||F[String(k).toLowerCase()]||F[String(k).replace(/^fig:/i,'')];if(f)return f;}
  }
  if(!isFig&&S){const s=S[id]||S[id.toLowerCase()];if(s)return s;}
  return null;
}
function commItem(id,isFig){
  if(!COMM||!COMM.items||!id)return null;
  const it=COMM.items;
  const keys=isFig?figAliases(id):[id,String(id).toLowerCase(),String(id).replace(/-1$/,'')];
  for(const k of keys){if(it[k])return it[k];if(it[String(k).toLowerCase()])return it[String(k).toLowerCase()];}
  return it[id]||it[id.toLowerCase()]||it[String(id).replace(/-1$/,'')]||null;
}
function saveFigCheckpoints(){
  if(isDemo()||typeof figValueOf!=='function')return;
  let F={};try{F=(typeof allFigs==='function'?allFigs(owned,(typeof extras!=='undefined'&&extras)||null):{})||{};}catch(e){return;}
  const s={},d=today();let n=0,cur=null;
  for(const id in F){
    let fv=null;try{fv=figValueOf(id,F[id]);}catch(e){}
    if(!fv||!(fv.v>0)||fv.example)continue;
    if(cur&&fv.cur&&fv.cur!==cur)continue;
    if(!cur)cur=fv.cur||'USD';
    s['fig:'+id]=+fv.v.toFixed(2);n++;
  }
  if(!n)return;
  const snaps=ld(FIG_SNAPS,[]);
  const e={d,cur:cur||'USD',s};
  if(snaps.length&&snaps[snaps.length-1].d===d)snaps[snaps.length-1]=e;else snaps.push(e);
  try{localStorage.setItem(FIG_SNAPS,JSON.stringify(snaps.slice(-730)));}catch(e){}
}

// ---------- two lines: New and Used ----------
// Source order (first with 2+ points on at least one line wins): BrickLink sold averages saved on this device (blsync.js,
// separate New and Used histories), prices.json monthly history (new, used), community prices (new, used). Only if none of those
// exist does it fall back to your saved value checkpoints, drawn on the line that matches the item's condition. Never a price-paid line.
const C_NEW='#F2CD37',C_USED='#36AEBF';
const pts2=(rows,key)=>(rows||[]).map(h=>({t:tOf(h.d),d:h.d,v:+h.v})).filter(p=>p.v>0&&isFinite(p.t)).sort((a,b)=>a.t-b.t);
function itemSeries(id,kind){
  const out={N:[],U:[],cur:'USD',src:'',label:''};
  if(!id)return out;
  const isFig=kind==='fig'||(!kind&&(/^fig[:-]/i.test(String(id))||!(/-\d+$/.test(String(id)))));
  const two=(s)=>Math.max(s.N.length,s.U.length)>=2;
  // 1. BrickLink (new and used each have their own saved history)
  if(!isDemo()&&window.StudBL&&typeof StudBL.history2==='function'){
    const keys=isFig?figAliases(id).flatMap(k=>{const bare=String(k).replace(/^fig:/i,'');return ['fig:'+bare,bare];}):[id];
    let best=null;const seen=new Set();
    keys.forEach(key=>{if(seen.has(key))return;seen.add(key);let h=null;try{h=StudBL.history2(key);}catch(e){}
      if(!h)return;const s={N:pts2(h.N),U:pts2(h.U),cur:h.cur||'USD'};
      if(!best||s.N.length+s.U.length>best.N.length+best.U.length)best=s;});
    if(best&&two(best)){
      const all=best.N.concat(best.U).sort((a,b)=>a.t-b.t);
      return {N:best.N,U:best.U,cur:best.cur,src:'bricklink',label:'BrickLink sold averages saved on this device, '+fmtD(all[0].d)+' to '+fmtD(all[all.length-1].d)+'.'};
    }
  }
  // 2. prices.json history rows: [month, new, used]
  const rec=priceRec(id,isFig);
  if(rec&&Array.isArray(rec.history)&&rec.history.length){
    const N=[],U=[];
    rec.history.forEach(row=>{if(!Array.isArray(row)||!row[0])return;const d=String(row[0]),nv=num(row[1]),uv=num(row[2]);
      if(nv)N.push({t:tOf(d),d,v:nv});if(uv)U.push({t:tOf(d),d,v:uv});});
    const s={N:N.sort((a,b)=>a.t-b.t),U:U.sort((a,b)=>a.t-b.t)};
    if(two(s)){const all=N.concat(U).sort((a,b)=>a.t-b.t),src=PRICES&&PRICES.source?PRICES.source:'price feed';
      return {N:s.N,U:s.U,cur:(PRICES&&PRICES.currency)||'USD',src:'prices',label:'Monthly estimates from '+src+', '+fmtD(all[0].d)+' to '+fmtD(all[all.length-1].d)+'.'};}
  }
  // 3. community prices
  const ci=commItem(id,isFig);
  if(ci){
    const h=x=>((x&&x.history)||[]).filter(r=>Array.isArray(r)&&r[1]>0&&(r[2]==null||r[2]>=3)).map(r=>({t:tOf(String(r[0])),d:String(r[0]),v:+r[1]})).sort((a,b)=>a.t-b.t);
    const s={N:h(ci.new),U:h(ci.used)};
    if(two(s)){const all=s.N.concat(s.U).sort((a,b)=>a.t-b.t),src=COMM&&COMM.source?COMM.source:'StudScore community';
      return {N:s.N,U:s.U,cur:(COMM&&COMM.currency)||'USD',src:'community',label:'Community prices from '+src+', '+fmtD(all[0].d)+' to '+fmtD(all[all.length-1].d)+'.'};}
  }
  // 4. fall back to this device's value checkpoints (one value per visit), on the item's own condition line
  const M=itemPoints(id,kind);
  if(M.pts.length>=2){
    let nu='N';try{if(window.StudBL&&StudBL.basisFor)nu=StudBL.basisFor(isFig?'fig:'+String(id).replace(/^fig:/i,''):id)==='U'?'U':'N';}catch(e){}
    const o={N:[],U:[],cur:M.cur,src:M.src,label:M.label+' This is one line, on the '+(nu==='N'?'New':'Used')+' side, because checkpoints don\'t split New from Used.'};
    o[nu]=M.pts.map(p=>({t:p.t,d:p.d,v:p.v}));return o;
  }
  return out;
}
const hasSeries=S=>!!S&&(S.N.length>=2||S.U.length>=2);
const lastOf=a=>a.length?a[a.length-1]:null;

function chartSVG(W,S){
  const cur=S.cur,H=W<400?170:200,pl=8,pr=W<400?48:58,pt=12,pb=22;
  const all=S.N.concat(S.U);if(all.length<2)return '';
  const vals=all.map(p=>p.v),ts=all.map(p=>p.t);
  let t0=Math.min(...ts),t1=Math.max(...ts);if(t1===t0){t0-=15*864e5;t1+=15*864e5;}
  let y0=Math.min(...vals),y1=Math.max(...vals);const py=(y1-y0)*.12||y1*.1||1;y0=Math.max(0,y0-py);y1+=py;
  const X=t=>pl+(t-t0)/(t1-t0)*(W-pl-pr),Y=v=>pt+(1-(v-y0)/(y1-y0))*(H-pt-pb);
  let g='';
  for(let i=0;i<=3;i++){const v=y0+(y1-y0)*i/3,y=Y(v);g+=`<line x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}" stroke="#2B3D4A"/><text x="${W-pr+4}" y="${y+4}" fill="#D5D7D3" font-size="11">${E(money(v,cur,1))}</text>`;}
  const lab=d=>MON[d.getUTCMonth()]+' '+d.getUTCFullYear();
  g+=`<text x="${pl}" y="${H-6}" fill="#D5D7D3" font-size="11">${lab(new Date(t0))}</text><text x="${W-pr}" y="${H-6}" fill="#D5D7D3" font-size="11" text-anchor="end">${lab(new Date(t1))}</text>`;
  const line=(pts,color,shape)=>{
    if(!pts.length)return '';let s='';
    if(pts.length>1){const d=pts.map((p,i)=>(i?'L':'M')+X(p.t).toFixed(1)+' '+Y(p.v).toFixed(1)).join(' ');
      s+=`<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;}
    if(pts.length<=40)pts.forEach(p=>{const x=X(p.t),y=Y(p.v);
      s+=shape==='sq'?`<rect x="${(x-3).toFixed(1)}" y="${(y-3).toFixed(1)}" width="6" height="6" rx="1" fill="${color}" stroke="#05131D" stroke-width="1"/>`
        :`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${color}" stroke="#05131D" stroke-width="1"/>`;});
    else s+=`<circle cx="${X(lastOf(pts).t).toFixed(1)}" cy="${Y(lastOf(pts).v).toFixed(1)}" r="3.4" fill="${color}" stroke="#05131D" stroke-width="1"/>`;
    return s;};
  g+=line(S.U,C_USED,'ci')+line(S.N,C_NEW,'sq');
  // crosshair group (hidden until you tap or drag)
  g+=`<g class="sd-cross" style="display:none"><line class="sd-cl" x1="0" x2="0" y1="${pt}" y2="${H-pb}" stroke="#F2F3F2" stroke-width="1.5" opacity=".85"/><circle class="sd-dn" r="5.5" fill="${C_NEW}" stroke="#F2F3F2" stroke-width="2" style="display:none"/><circle class="sd-du" r="5.5" fill="${C_USED}" stroke="#F2F3F2" stroke-width="2" style="display:none"/></g>`;
  return `<svg class="cx-svg sd-svg no-swipe" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-t0="${t0}" data-t1="${t1}" data-pl="${pl}" data-pr="${pr}" data-pt="${pt}" data-pb="${pb}" data-h="${H}" data-y0="${y0}" data-y1="${y1}" role="img" aria-label="Value history, New and Used lines. Touch or drag to read values.">${g}</svg>`;
}
function legendHTML(S){
  const one=(name,color,pts,shape)=>{const l=lastOf(pts);
    const sw=`<i class="sd-sw ${shape}" style="background:${color}"></i>`;
    return pts.length?`<span class="sd-lg">${sw}<b>${name}</b> <span class="sd-lgv">${E(money(l.v,S.cur))}</span></span>`
      :`<span class="sd-lg sd-lg-none">${sw}<b>${name}</b> <span class="sd-lgv">no data</span></span>`;};
  return `<div class="sd-legend" aria-label="Legend">${one('New',C_NEW,S.N,'sq')}${one('Used',C_USED,S.U,'ci')}</div>`;
}
function chartBlock(W,S){return chartSVG(W,S)+legendHTML(S);}

// ---------- Buy or Hold: an estimate from the price trend, not advice ----------
const DAYMS=864e5;
function valueAt(pts,t){
  if(!pts.length||t<pts[0].t||t>lastOf(pts).t)return null;
  for(let i=1;i<pts.length;i++){if(pts[i].t>=t){const a=pts[i-1],b=pts[i];return b.t===a.t?b.v:a.v+(b.v-a.v)*(t-a.t)/(b.t-a.t);}}
  return lastOf(pts).v;
}
function buyHold(S){
  const NO=(why)=>({call:null,label:'Not enough data',confidence:null,reason:why||'There isn\'t enough price history yet to say anything useful. Check back after more visits.',metrics:null});
  if(!S)return NO();
  // follow the item's own condition line when it has enough history, else the longer line
  let nu='N';try{if(S.src!=='checkpoints'&&window.StudBL&&StudBL.basisFor&&S.__key)nu=StudBL.basisFor(S.__key)==='U'?'U':'N';}catch(e){}
  const other=nu==='N'?'U':'N';let which=nu,pts=S[nu];
  if(!pts||pts.length<4||S[other].length>pts.length*2){if(S[other].length>(pts||[]).length){which=other;pts=S[other];}}
  pts=(pts||[]).filter(p=>p.v>0);
  const n=pts.length;if(n<4)return NO('Only '+n+' price point'+(n===1?'':'s')+' so far. A trend needs a few more.');
  const last=lastOf(pts),spanD=(last.t-pts[0].t)/DAYMS;
  if(spanD<60)return NO('The history only covers about '+Math.round(spanD)+' days. A trend needs at least two months.');
  const pct=(a,b)=>b>0?(a/b-1)*100:null;
  const v3=valueAt(pts,last.t-90*DAYMS),v6=valueAt(pts,last.t-180*DAYMS);
  const c3=v3!=null?pct(last.v,v3):null,c6=v6!=null?pct(last.v,v6):null;
  const avg=pts.reduce((a,p)=>a+p.v,0)/n,dev=pct(last.v,avg);
  const sd=Math.sqrt(pts.reduce((a,p)=>a+(p.v-avg)*(p.v-avg),0)/n),cv=avg>0?sd/avg:0;
  // trend per quarter: the 3-month change, blended with half the 6-month change when we have it
  const tr=c3!=null&&c6!=null?(c3+c6/2)/2:(c3!=null?c3:(c6!=null?c6/2:null));
  if(tr==null)return NO('The history is too thin to compare the last few months.');
  let call,reason;
  const f1=x=>(x>=0?'+':'')+x.toFixed(1)+'%';
  if(dev<=-8&&tr>=-1){call='Buy';reason=`The price is ${Math.abs(dev).toFixed(0)}% under its usual level and has stopped falling (${f1(tr)} lately).`;}
  else if(tr>=3&&dev>-8&&dev<10){call='Buy';reason=`Steady climb (${f1(tr)} lately) and still close to its usual level (${f1(dev)}), so it isn't stretched.`;}
  else if(tr<=-3){call='Hold';reason=`The price has been sliding (${f1(tr)} lately). Waiting may get a better price.`;}
  else if(dev>=20){call='Hold';reason=`The price is ${dev.toFixed(0)}% above its usual level. Better to hold than add more now.`;}
  else if(dev<=-8){call='Hold';reason=`The price is ${Math.abs(dev).toFixed(0)}% under its usual level but still drifting down (${f1(tr)} lately).`;}
  else{call='Hold';reason=`Little movement (${f1(tr)} lately) and close to its usual level (${f1(dev)}). No strong reason to buy more.`;}
  // confidence: how much history, how steady, and whether 3- and 6-month moves agree
  let lvl=n>=12&&spanD>=300&&cv<0.25?2:(n>=6&&spanD>=120?1:0);
  if(cv>=0.4)lvl=Math.max(0,lvl-1);
  if(c3!=null&&c6!=null&&Math.sign(c3)!==Math.sign(c6)&&Math.abs(c3)>2&&Math.abs(c6)>2)lvl=Math.max(0,lvl-1);
  const confidence=['Low','Medium','High'][lvl];
  return {call,label:call,confidence,reason,metrics:{points:n,spanDays:Math.round(spanD),change3m:c3,change6m:c6,vsAverage:dev,volatility:cv,line:which}};
}
function buyHoldHTML(S){
  const R=buyHold(S);const f=x=>x==null?'n/a':(x>=0?'+':'')+x.toFixed(1)+'%';
  if(!R.call)return `<div class="sd-bh sd-bh-none" data-call="none"><div class="sd-bh-h"><b>Buy or Hold</b> <span class="sd-bh-tag">Estimate</span></div><div class="sd-bh-call">Not enough data</div><p class="small">${E(R.reason)}</p><p class="muted small sd-bh-fine">A rough estimate from past prices, not financial advice.</p></div>`;
  const m=R.metrics;
  return `<div class="sd-bh sd-bh-${R.call.toLowerCase()}" data-call="${E(R.call)}" data-conf="${E(R.confidence)}"><div class="sd-bh-h"><b>Buy or Hold</b> <span class="sd-bh-tag">Estimate</span></div>
<div class="sd-bh-call">${E(R.call)} <span class="sd-bh-conf">${E(R.confidence)} confidence</span></div><p class="small">${E(R.reason)}</p>
<p class="muted small sd-bh-m">3 months ${E(f(m.change3m))} · 6 months ${E(f(m.change6m))} · vs average ${E(f(m.vsAverage))} · ${m.points} data points over ${m.spanDays} days</p>
<p class="muted small sd-bh-fine">A rough estimate from past prices, not financial advice. Prices can change at any time.</p></div>`;
}

const EMPTY='Value history builds up as you visit. Each visit with a value for this item saves a dated checkpoint on this device.';

function withKey(S,id,kind){const isFig=kind==='fig'||(!kind&&(/^fig[:-]/i.test(String(id))||!(/-\d+$/.test(String(id)))));
  try{Object.defineProperty(S,'__key',{value:isFig?'fig:'+String(id).replace(/^fig:/i,''):String(id),enumerable:false,configurable:true});}catch(e){}return S;}
function historyHTML(id,kind,width){
  const S=withKey(itemSeries(id,kind),id,kind);
  let h=`<h4>Value history</h4>`;
  if(hasSeries(S)){
    h+=`<div class="sd-chart no-swipe" data-id="${E(id)}" data-kind="${E(kind||'')}">${chartBlock(width||320,S)}</div>`;
    h+=`<p class="muted small">${E(S.label)} Values are estimates, not offers.</p>`;
    h+=buyHoldHTML(S);
  }else{
    h+=`<div class="sd-empty">${EMPTY}</div>`;
    h+=buyHoldHTML(null);
  }
  return h;
}

// Catalog URLs. Verified 2026-11-24:
//   BrickLink minifig ?M=aqu026 and set ?S=75192-1
//   Brick Owl /boid/349447 redirects to the minifig page; sets have no ID map, so search/catalog?query=
//   BrickEconomy /minifig/aqu026/ and /set/75192-1/ (trailing slash required on sets)
//   Rebrickable /minifigs/fig-…/ and /sets/75192-1/ (existing site links)
function catalogItems(id,kind){
  const items=[];
  if(!id)return items;
  if(kind==='fig'){
    const rec=idsOf(id);
    const fig=rec.fig||(/^fig-/i.test(id)?id:null);
    if(rec.bl)items.push({label:'BrickLink '+rec.bl,href:'https://www.bricklink.com/v2/catalog/catalogitem.page?M='+encodeURIComponent(rec.bl)});
    if(rec.bo)items.push({label:'Brick Owl '+rec.bo,href:'https://www.brickowl.com/boid/'+encodeURIComponent(rec.bo)});
    if(rec.bl)items.push({label:'BrickEconomy',href:'https://www.brickeconomy.com/minifig/'+encodeURIComponent(rec.bl)+'/'});
    if(fig)items.push({label:'Rebrickable',href:'https://rebrickable.com/minifigs/'+encodeURIComponent(fig)+'/'});
  }else{
    const num=String(id);
    items.push({label:'BrickLink '+num,href:'https://www.bricklink.com/v2/catalog/catalogitem.page?S='+encodeURIComponent(num)});
    items.push({label:'Brick Owl '+num,href:'https://www.brickowl.com/search/catalog?query='+encodeURIComponent(num)});
    items.push({label:'BrickEconomy',href:'https://www.brickeconomy.com/set/'+encodeURIComponent(num)+'/'});
    items.push({label:'Rebrickable',href:'https://rebrickable.com/sets/'+encodeURIComponent(num)+'/'});
  }
  return items;
}
function catalogChipsHTML(id,kind){
  const items=catalogItems(id,kind);
  if(!items.length)return '';
  return `<div class="chips sd-chips">${items.map(it=>`<a class="chip sd-chip" href="${E(it.href)}" target="_blank" rel="noopener">${E(it.label)}</a>`).join('')}</div>`;
}
function removeMovedCatalogBtns(body,items){
  if(!body)return;
  const hrefs=new Set((items||[]).map(it=>(it.href||'').toLowerCase()));
  [...body.querySelectorAll('a.btn')].forEach(a=>{
    const href=(a.getAttribute('href')||'').toLowerCase();
    const t=(a.textContent||'').replace(/\s+/g,' ').trim();
    const view=/^View on (Rebrickable|BrickLink|Brick Owl|BrickEconomy)$/i.test(t);
    const match=[...hrefs].some(h=>h&&href&&(h===href||href.replace(/\/$/,'')===h.replace(/\/$/,'')));
    if(view||match)a.remove();
  });
  body.querySelectorAll('.sd-links').forEach(el=>{if(!el.querySelector('a'))el.remove();});
}
function placeChipRow(body,html){
  if(!body||!html||body.querySelector('.sd-chips'))return;
  const old=body.querySelector('.figids');
  if(old){old.insertAdjacentHTML('beforebegin',html);old.remove();return;}
  const meta=body.querySelector('.meta');
  if(meta){meta.insertAdjacentHTML('afterend',html);return;}
  body.insertAdjacentHTML('afterbegin',html);
}

function modalInfo(modal){
  if(!modal)return null;
  // Set popups have the theme banner; fig popups do not.
  if(modal.querySelector('.tbanner.mban')){
    const img=modal.querySelector('img.mimg');
    const m=img&&/\/sets\/([^/?#]+)\.jpg/i.exec(img.src);
    let id=m?decodeURIComponent(m[1]):null;
    if(!id){const sp=modal.querySelector('.meta span');if(sp){const n=sp.textContent.replace(/^#/,'').trim();id=/\-\d+$/.test(n)?n:n+'-1';}}
    return id?{kind:'set',id}:null;
  }
  const sp=modal.querySelector('.mbody .meta span');
  const img=modal.querySelector('img.mimg');
  const id=(sp&&sp.textContent.trim())||(img&&img.getAttribute('alt'))||'';
  return id?{kind:'fig',id}:null;
}

function enhanceModal(modal){
  modal=modal||document.getElementById('setmodal');
  if(!modal)return;
  const info=modalInfo(modal);if(!info)return;
  const body=modal.querySelector('.mbody');if(!body)return;
  const first=modal.dataset.sd!=='1';
  if(first){
    modal.dataset.sd='1';
    // Catalog chips near the top (after .meta). In fig popups they replace the
    // plain BrickLink / Brick Owl ID line. The bottom "View on …" button moves up into this row.
    const items=catalogItems(info.id,info.kind);
    placeChipRow(body,catalogChipsHTML(info.id,info.kind));
    removeMovedCatalogBtns(body,items);
  }
  // Chart: after the Value block (h4 + following content), or at the end of the body.
  // Re-insert if a later hook rebuilt the body and wiped the chart.
  if(!body.querySelector('.sd-chart, .sd-empty, .sd-hist')){
    const w=Math.max(260,(body.clientWidth||320)-8);
    const h4=[...body.querySelectorAll('h4')].find(x=>/^value$/i.test(x.textContent.trim()));
    const box=document.createElement('div');box.className='sd-hist';box.innerHTML=historyHTML(info.id,info.kind,w);
    if(h4){
      let n=h4.nextElementSibling,last=h4;
      while(n&&n.tagName!=='H4'&&!n.classList.contains('sd-hist')&&n.tagName!=='A'&&!n.classList.contains('ce-edit')){last=n;n=n.nextElementSibling;}
      last.insertAdjacentElement('afterend',box);
    }else{
      const edit=body.querySelector('.ce-edit');
      const btn=body.querySelector('a.btn');
      if(edit)edit.insertAdjacentElement('afterend',box);
      else if(btn)btn.insertAdjacentElement('beforebegin',box);else body.appendChild(box);
    }
  }
}

function paintChart(modal){
  const el=(modal||document).querySelector('.sd-chart');
  if(!el||!el.dataset.id)return;
  const S=withKey(itemSeries(el.dataset.id,el.dataset.kind||undefined),el.dataset.id,el.dataset.kind||undefined);if(!hasSeries(S))return;
  const w=Math.max(260,(el.clientWidth||el.parentElement&&el.parentElement.clientWidth||320)-4);
  el._S=S;el.innerHTML=chartBlock(w,S);
}

let srcOpen=false;
function enhanceSources(){
  const h2=document.getElementById('cx-sources');
  if(!h2)return;
  let ul=h2.nextElementSibling;
  if(!(ul&&ul.tagName==='UL'))ul=h2.parentNode&&h2.parentNode.querySelector('ul.cx-note');
  if(ul&&!ul.querySelector('.sd-src')){
    const li=document.createElement('li');li.className='sd-src';
    li.innerHTML='Minifig BrickLink and Brick Owl numbers: <a href="https://rebrickable.com/downloads/" target="_blank" rel="noopener">Rebrickable</a> set_mappings.csv. A number is shown only when Rebrickable lists it.';
    const facts=[...ul.children].find(x=>/set facts/i.test(x.textContent));
    if(facts)facts.insertAdjacentElement('afterend',li);else ul.appendChild(li);
  }
  if(h2.closest('details.cx-src'))return;
  if(!ul||ul.tagName!=='UL')return;
  const box=document.createElement('details');box.className='cx-src';
  box.id='cx-sources';h2.removeAttribute('id');
  const sum=document.createElement('summary');sum.textContent='Sources and caveats';
  h2.parentNode.insertBefore(box,h2);
  box.appendChild(sum);box.appendChild(h2);box.appendChild(ul);
  box.open=!!srcOpen||location.hash==='#cx-sources';
  box.addEventListener('toggle',()=>{srcOpen=box.open;});
}

// Watch for the set/fig popup. The observer is async, so collection.js has already
// filled in the Value block (and app.js has wrapped the photo) by the time we run.
try{
  new MutationObserver(ms=>{
    for(const m of ms)for(const n of m.addedNodes){
      if(n.nodeType!==1)continue;
      const modal=n.id==='setmodal'?n:n.querySelector&&n.querySelector('#setmodal');
      if(modal)requestAnimationFrame(()=>{enhanceModal(modal);requestAnimationFrame(()=>paintChart(modal));});
    }
  }).observe(document.body,{childList:true});
}catch(e){}

if(typeof openSet==='function'){
  const _open=openSet;
  openSet=function(num){
    const r=_open.apply(this,arguments);
    requestAnimationFrame(()=>{enhanceModal();requestAnimationFrame(()=>paintChart());});
    return r;
  };
}
if(typeof openFig==='function'){
  const _openF=openFig;
  openFig=function(id){
    const r=_openF.apply(this,arguments);
    requestAnimationFrame(()=>{enhanceModal();requestAnimationFrame(()=>paintChart());});
    return r;
  };
}

function afterRender(){try{saveFigCheckpoints();}catch(e){}try{enhanceSources();}catch(e){}}
window.addEventListener('DOMContentLoaded',()=>{
  if(typeof render==='function'){const _r=render;render=function(){const r=_r.apply(this,arguments);afterRender();return r;};}
  afterRender();
});

// Load optional history feeds (404 is fine; tests may inject window.STUD_PRICES / STUD_COMMUNITY).
function useP(j){if(j&&typeof j==='object'&&j.sets&&typeof j.sets==='object'){PRICES=j;return true;}return false;}
function useC(j){if(j&&typeof j==='object'&&j.items&&typeof j.items==='object'){COMM=j;return true;}return false;}
if(window.STUD_PRICES)useP(window.STUD_PRICES);
else if(/^https?:$/.test(location.protocol))fetch('prices.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(useP).catch(()=>{});
if(window.STUD_COMMUNITY)useC(window.STUD_COMMUNITY);
else if(/^https?:$/.test(location.protocol))fetch('community.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(useC).catch(()=>{});


// ---------- tap / drag to read values (pointer events; horizontal drag only, vertical pans the page) ----------
const shortD=s=>fmtD(s);
function hideTips(except){document.querySelectorAll('.sd-tip').forEach(x=>{if(!except||!except.contains(x))x.remove();});
  document.querySelectorAll('.sd-cross').forEach(x=>{if(!except||!except.contains(x))x.style.display='none';});}
function showSet(el,ev){
  const svg=el.querySelector('svg.sd-svg');const S=el._S||(el._S=withKey(itemSeries(el.dataset.id,el.dataset.kind||undefined),el.dataset.id,el.dataset.kind||undefined));
  if(!svg||!S)return;
  const r=svg.getBoundingClientRect(),W=+svg.getAttribute('width'),sc=r.width?W/r.width:1;
  const t0=+svg.dataset.t0,t1=+svg.dataset.t1,pl=+svg.dataset.pl,pr=+svg.dataset.pr,H=+svg.dataset.h,pt=+svg.dataset.pt,pb=+svg.dataset.pb,y0=+svg.dataset.y0,y1=+svg.dataset.y1;
  const x=(ev.clientX-r.left)*sc,t=t0+(x-pl)/(W-pl-pr)*(t1-t0);
  const all=S.N.concat(S.U);if(!all.length)return;
  let best=all[0];all.forEach(p=>{if(Math.abs(p.t-t)<Math.abs(best.t-t))best=p;});
  const pn=S.N.find(p=>p.t===best.t),pu=S.U.find(p=>p.t===best.t);
  const X=tt=>pl+(tt-t0)/(t1-t0)*(W-pl-pr),Y=v=>pt+(1-(v-y0)/(y1-y0))*(H-pt-pb);
  const g=svg.querySelector('.sd-cross');if(!g)return;g.style.display='';
  const cl=g.querySelector('.sd-cl');cl.setAttribute('x1',X(best.t));cl.setAttribute('x2',X(best.t));
  const dn=g.querySelector('.sd-dn'),du=g.querySelector('.sd-du');
  [[dn,pn],[du,pu]].forEach(([c,p])=>{if(p){c.setAttribute('cx',X(p.t));c.setAttribute('cy',Y(p.v));c.style.display='';}else c.style.display='none';});
  let tip=el.querySelector('.sd-tip');
  if(!tip){tip=document.createElement('div');tip.className='sd-tip';tip.setAttribute('role','status');el.appendChild(tip);}
  const val=(p)=>p?E(money(p.v,S.cur)):'no reading';
  tip.innerHTML=`<b class="sd-tip-d">${E(shortD(best.d))}</b><span class="sd-tip-n"><i class="sd-sw sq" style="background:${C_NEW}"></i>New ${val(pn)}</span><span class="sd-tip-u"><i class="sd-sw ci" style="background:${C_USED}"></i>Used ${val(pu)}</span>`;
  const er=el.getBoundingClientRect(),px=(r.left-er.left)+X(best.t)/sc,tw=tip.offsetWidth||150;
  tip.style.left=Math.max(2,Math.min(er.width-tw-2,px-tw/2))+'px';tip.style.top='4px';
}
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest&&e.target.closest('.sd-chart');
  if(!el){hideTips();return;}
  if(e.pointerType==='mouse'&&e.button!==0)return;
  hideTips(el);el._act=true;try{el.setPointerCapture(e.pointerId);}catch(x){}
  showSet(el,e);
});
document.addEventListener('pointermove',e=>{
  const el=e.target.closest&&e.target.closest('.sd-chart');if(!el)return;
  if(el._act||e.pointerType==='mouse')showSet(el,e);
});
const endAct=e=>{const el=e.target.closest&&e.target.closest('.sd-chart');if(el)el._act=false;};
document.addEventListener('pointerup',endAct);document.addEventListener('pointercancel',endAct);
document.addEventListener('pointerleave',e=>{const el=e.target.closest&&e.target.closest&&e.target.closest('.sd-chart');if(el&&e.pointerType==='mouse'&&!el._act)hideTips();},true);

// The Value History chart in collection.js (#cx-chart) already redraws a crosshair when its date picker changes and shows
// totals under the chart. It only listens to taps and a mouse. Here a finger drag moves that same picker, without editing
// collection.js, and a small tooltip shows the date and totals. Vertical drags still scroll the page (touch-action: pan-y).
function cxTip(box){
  const dl=document.querySelector('#cx-props .cx-props');let tip=box.querySelector('.sd-tip');
  if(!dl){if(tip)tip.remove();return;}
  const dts=[...dl.children];const label=dts[0]?dts[0].textContent.trim():'';
  const rows=[];for(let i=2;i+1<dts.length&&rows.length<3;i+=2)rows.push(dts[i].textContent.trim()+' '+dts[i+1].textContent.trim());
  if(!tip){tip=document.createElement('div');tip.className='sd-tip sd-tip-cx';tip.setAttribute('role','status');box.appendChild(tip);}
  tip.innerHTML=`<b class="sd-tip-d">${E(label)}</b>`+rows.map(r=>`<span>${E(r)}</span>`).join('');
  const svg=box.querySelector('svg');if(!svg)return;
  const r=svg.getBoundingClientRect(),br=box.getBoundingClientRect(),W=+svg.getAttribute('width');
  const sel=svg.querySelector('line[stroke="#F2F3F2"]');const lx=sel?+sel.getAttribute('x1'):W/2;
  const tw=tip.offsetWidth||150,px=(r.left-br.left)+lx*(r.width/W);
  tip.style.left=Math.max(2,Math.min(br.width-tw-2,px-tw/2))+'px';tip.style.top='4px';
}
function cxPick(box,ev){
  const svg=box.querySelector('svg'),pick=document.getElementById('cx-pick');if(!svg||!pick)return;
  const r=svg.getBoundingClientRect(),W=+svg.getAttribute('width'),sc=r.width?W/r.width:1;
  const t0=+svg.dataset.t0,t1=+svg.dataset.t1,pl=+svg.dataset.pl,pr=+svg.dataset.pr;
  const t=t0+((ev.clientX-r.left)*sc-pl)/(W-pl-pr)*(t1-t0);
  let best=null,bd=Infinity;[...pick.options].forEach(o=>{const d=Math.abs(+o.value-t);if(d<bd){bd=d;best=o;}});
  if(best&&pick.value!==best.value){pick.value=best.value;pick.dispatchEvent(new Event('change',{bubbles:true}));}
  const nb=document.getElementById('cx-chart')||box;cxTip(nb);
}
document.addEventListener('pointerdown',e=>{
  const box=e.target.closest&&e.target.closest('#cx-chart');
  if(!box){document.querySelectorAll('#cx-chart .sd-tip').forEach(x=>x.remove());return;}
  if(e.pointerType==='mouse'&&e.button!==0)return;
  box.classList.add('no-swipe');box._act=true;try{box.setPointerCapture(e.pointerId);}catch(x){}
  cxPick(box,e);
});
document.addEventListener('pointermove',e=>{
  const box=e.target.closest&&e.target.closest('#cx-chart');if(!box||!box._act)return;cxPick(box,e);
});
const cxEnd=e=>{const box=e.target.closest&&e.target.closest('#cx-chart');if(box)box._act=false;};
document.addEventListener('pointerup',cxEnd);document.addEventListener('pointercancel',cxEnd);

const css=document.createElement('style');css.textContent=`
.figids{margin-top:3px;line-height:1.35}
.setinfo .figids,.modal .figids{color:#EDEEEC}
.modal .figids{margin:2px 0 8px;font-size:14px}
.cx-fn .figids{display:inline;margin:0;font-size:inherit;color:inherit}
.modal .sd-chips{margin:2px 0 10px}
.modal a.chip.sd-chip{color:#F2F3F2;text-decoration:none;display:inline-block;line-height:1.4}
.modal a.chip.sd-chip:hover,.modal a.chip.sd-chip:focus{color:#F2CD37}
.sd-hist{margin:10px 0 4px}
.sd-chart{position:relative;background:#05131D;border:2px solid #6C6E68;border-radius:8px;padding:6px;margin:6px 0;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.sd-svg{display:block;max-width:100%;touch-action:pan-y}
.cx-chart{position:relative;touch-action:pan-y}
.sd-sw{display:inline-block;width:12px;height:12px;border:1.5px solid #05131D;vertical-align:-1px;margin-right:5px;box-sizing:border-box}
.sd-sw.sq{border-radius:2px}.sd-sw.ci{border-radius:50%}
.sd-legend{display:flex;flex-wrap:wrap;gap:6px 16px;padding:6px 4px 2px;font-size:13px;color:#EDEEEC}
.sd-lg b{color:#F2F3F2}.sd-lgv{color:#D5D7D3}.sd-lg-none{opacity:.75}.sd-lg-none .sd-lgv{font-style:italic}
.sd-tip{position:absolute;z-index:3;pointer-events:none;background:#0A3463;color:#F2F3F2;border:2px solid #F2CD37;border-radius:8px;padding:5px 9px;font-size:12.5px;line-height:1.35;display:flex;flex-direction:column;gap:1px;max-width:92%;box-shadow:0 3px 10px rgba(0,0,0,.5);white-space:nowrap}
.sd-tip-d{color:#F2CD37}
.sd-bh{background:#05131D;border:2px solid #6C6E68;border-left-width:6px;border-radius:8px;padding:8px 12px;margin:8px 0}
.sd-bh-buy{border-left-color:#A5CA18}.sd-bh-hold{border-left-color:#F2CD37}.sd-bh-none{border-left-color:#6C6E68}
.sd-bh-h{font-size:13px;color:#D5D7D3}.sd-bh-tag{background:#6C6E68;color:#F2F3F2;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:800;margin-left:6px}
.sd-bh-call{font-size:22px;font-weight:800;margin:2px 0}.sd-bh-buy .sd-bh-call{color:#A5CA18}.sd-bh-hold .sd-bh-call{color:#F2CD37}
.sd-bh-conf{font-size:12px;font-weight:700;color:#D5D7D3;margin-left:6px}
.sd-bh p{margin:4px 0}.sd-bh-fine{font-size:12px}
.sd-empty{background:#05131D;border:2px dashed #6C6E68;border-radius:8px;padding:12px;font-size:14px;line-height:1.45;margin:8px 0;color:#EDEEEC}
.sd-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.sd-links .btn,.btn.sd-link{margin-top:8px}
details.cx-src{margin:16px 0 8px;background:#05131D;border:2px solid #6C6E68;border-radius:8px;padding:0;max-width:100%}
details.cx-src>summary{cursor:pointer;list-style:none;font-weight:800;color:#F2CD37;font-size:14px;letter-spacing:.2px;padding:8px 12px;display:flex;align-items:center;gap:8px}
details.cx-src>summary::-webkit-details-marker{display:none}
details.cx-src>summary::before{content:"";width:0;height:0;border-left:7px solid #F2CD37;border-top:5px solid transparent;border-bottom:5px solid transparent;transition:transform .15s;flex:0 0 auto}
details.cx-src[open]>summary::before{transform:rotate(90deg)}
details.cx-src>h2{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
details.cx-src ul.cx-note{margin:0;padding:8px 12px 12px;border-top:1px solid #2B3D4A}
details.cx-src[open]{border-color:#F2CD37}
`;document.head.appendChild(css);

if(typeof window!=='undefined')window.StudDetail={itemSeries,buyHold,buyHoldHTML,figIds:idsOf,figIdsHTML,catalogItems,catalogChipsHTML,itemPoints,enhanceModal,historyHTML,modalInfo,usePrices:useP,useCommunity:useC,figAliases,saveFigCheckpoints};
})();
