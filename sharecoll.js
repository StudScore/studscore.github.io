// sharecoll.js (phase 26): "Share my collection" - a read-only link, a QR code and a picture of your collection.
// You choose what goes in: sets, minifigs, badges, scores, and (off unless you turn it on) an estimated total value.
// A snapshot holds only set numbers and quantities, minifig ids and quantities, unlocked badge ids/titles/points, the
// score numbers and counts, and (opt-in) one value total. It never reads or includes BrickLink or BrickEconomy keys,
// notes, storage locations, photos, typed values (including Match BrickLink), values looked up from BrickLink, or files.
// Storage: short links live on the StudScore Worker (POST /share, revoke token kept on this device). Until that route is
// deployed, or if it can't be reached, the snapshot goes inside the link itself (#c=...), which needs no server at all.
// Requests are sent as text/plain so they are 'simple' requests: no CORS preflight, and a Worker without the route just says 404.
(function(){
'use strict';
const VER=1,LS='studCollShares',MAX_LINKS=30,MAX_SHORT=24*1024,MAX_HASH=32000,QR_MAX_VER=25;
const LIM={sets:5000,figs:5000,badges:400,title:40};
const endpoint=()=>String(typeof window.STUD_SHARE_ENDPOINT==='string'?window.STUD_SHARE_ENDPOINT:'https://studscore-community.studscore.workers.dev').replace(/\/+$/,'');
const H=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ld=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const isDemo=()=>{try{return localStorage.getItem('studDemo')==='true';}catch(e){return false;}};
const iso=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
const plain=s=>String(s==null?'':s).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&[a-z#0-9]+;/gi,'').replace(/[\u0000-\u001f]/g,'').trim();
const SET_RE=/^[0-9A-Za-z]{1,16}(-\d{1,3})?$/,FIG_RE=/^[0-9A-Za-z._-]{1,24}$/,BID_RE=/^[A-Za-z0-9_-]{1,40}$/,CUR_RE=/^[A-Z]{3}$/;
const short=k=>String(k).replace(/-1$/,'');
const full=k=>/-\d+$/.test(k)?k:k+'-1';
const BRICK='<svg class="scl-brick" viewBox="0 0 40 30" width="34" height="26" aria-hidden="true" focusable="false"><rect x="7" y="2" width="9" height="6" rx="1.5" fill="#0055BF" stroke="#05131D" stroke-width="1.2"/><rect x="24" y="2" width="9" height="6" rx="1.5" fill="#0055BF" stroke="#05131D" stroke-width="1.2"/><rect x="3" y="7" width="34" height="20" rx="2.5" fill="#0055BF" stroke="#05131D" stroke-width="1.4"/><rect x="5" y="9" width="30" height="3" rx="1.5" fill="#3D82D9"/></svg>';

// ---------- snapshot (what goes into a link) ----------
function valueTotal(){
  // Opt-in only. Leaves out every set whose value you typed (including Match BrickLink) or that came from BrickLink lookups.
  if(isDemo()||!window.StudValue||typeof StudValue.summary!=='function')return null;
  const typed=ld('studUserValues',{})||{},sub={};let of=0;
  for(const k in owned){if(typeof SETS==='undefined'||!SETS[k])continue;of++;if(typed[k])continue;
    let bl=null;try{bl=window.StudBL&&StudBL.value&&(StudBL.value(k,'new')||StudBL.value(k,'used'));}catch(e){}if(bl)continue;sub[k]=owned[k];}
  let r=null;try{r=StudValue.summary(sub);}catch(e){}try{StudValue.summary(owned);}catch(e){}
  if(!r||r.total==null||!(r.total>0)||!CUR_RE.test(r.cur||''))return null;
  return {total:Math.round(r.total),cur:r.cur,n:r.n|0,of};
}
function build(opt){
  const S=scores(owned,extras),snap={v:VER,d:iso()};
  const t=plain(opt.title).slice(0,LIM.title);if(t)snap.t=t;if(isDemo())snap.demo=1;
  if(opt.sets){snap.s=Object.keys(owned).filter(k=>SETS[k]&&SET_RE.test(k)&&owned[k]>0).sort((a,b)=>(SETS[b][1]-SETS[a][1])||a.localeCompare(b)).slice(0,LIM.sets)
    .map(k=>short(k)+(owned[k]>1?'*'+Math.min(9999,owned[k]|0):'')).join(',');}
  if(opt.figs){const A=allFigs(owned,extras);snap.f=Object.keys(A).filter(id=>FIG_RE.test(id)&&A[id].qty>0).slice(0,LIM.figs)
    .map(id=>id+(A[id].qty>1?'*'+Math.min(9999,A[id].qty|0):'')).join(',');}
  if(opt.badges){snap.b=[...(S.ach||[]),...(S.fach||[])].filter(a=>a.unlocked&&BID_RE.test(a.id)).sort((a,b)=>(b.g||0)-(a.g||0)).slice(0,LIM.badges)
    .map(a=>[a.id,a.g|0,plain(a.title).slice(0,60),a.sys==='FS'?1:0]);}
  if(opt.score){snap.sc=[S.ss|0,S.ssMax|0,S.fs|0,S.fsMax|0];snap.st=[(S.list||[]).length,S.pieces|0,Object.keys(S.themeCount||{}).length,S.figTotal|0];}
  if(opt.values){const v=valueTotal();if(v)snap.val=[v.total,v.cur,v.n,v.of];}
  return snap;
}
// ---------- encoding: JSON -> deflate (when the browser has it) -> base64url, prefixed z (deflated) or j (plain) ----------
const b64u=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const unb64u=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
async function pipe(u8,stream){const r=new Response(new Blob([u8]).stream().pipeThrough(stream));return new Uint8Array(await r.arrayBuffer());}
async function encode(snap){const raw=new TextEncoder().encode(JSON.stringify(snap));
  if(typeof CompressionStream==='function'){try{return 'z'+b64u(await pipe(raw,new CompressionStream('deflate-raw')));}catch(e){}}
  return 'j'+b64u(raw);}
async function decode(str){
  if(typeof str!=='string'||str.length<2||str.length>200000||!/^[zj][A-Za-z0-9_-]+$/.test(str))throw new Error('bad');
  let u=unb64u(str.slice(1));
  if(str[0]==='z'){if(typeof DecompressionStream!=='function')throw new Error('old');u=await pipe(u,new DecompressionStream('deflate-raw'));}
  if(u.length>2000000)throw new Error('big');
  return clean(JSON.parse(new TextDecoder().decode(u)));
}
// Untrusted input on the viewing side: keep only known fields with the right shapes.
function clean(o){
  if(!o||typeof o!=='object'||o.v!==VER)throw new Error('bad');
  const n=(x,max)=>{x=Number(x);return isFinite(x)&&x>=0?Math.min(Math.floor(x),max||1e9):0;};
  const list=(s,re,max)=>typeof s!=='string'?null:s.split(',').slice(0,max).map(x=>{const m=x.split('*');return [m[0],m[1]?Math.max(1,n(m[1],9999)):1];}).filter(x=>re.test(x[0]));
  const r={d:/^\d{4}-\d{2}-\d{2}$/.test(o.d)?o.d:'',t:typeof o.t==='string'?plain(o.t).slice(0,LIM.title):'',demo:!!o.demo};
  r.s=list(o.s,SET_RE,LIM.sets);r.f=list(o.f,FIG_RE,LIM.figs);
  r.b=Array.isArray(o.b)?o.b.slice(0,LIM.badges).filter(x=>Array.isArray(x)&&BID_RE.test(String(x[0]))).map(x=>[String(x[0]),n(x[1],1000),plain(x[2]).slice(0,60),x[3]?1:0]):null;
  r.sc=Array.isArray(o.sc)&&o.sc.length===4?o.sc.map(x=>n(x)):null;
  r.st=Array.isArray(o.st)&&o.st.length===4?o.st.map(x=>n(x)):null;
  r.val=Array.isArray(o.val)&&o.val.length===4&&CUR_RE.test(o.val[1])?[n(o.val[0],1e10),o.val[1],n(o.val[2]),n(o.val[3])]:null;
  return r;
}
// ---------- links on this device ----------
const links=()=>{const a=ld(LS,[]);return Array.isArray(a)?a.filter(x=>x&&x.url):[];};
const saveLinks=a=>sv(LS,a.slice(-MAX_LINKS));
const base=()=>location.origin+location.pathname;
async function postShort(d){
  if(!/^https?:$/.test(location.protocol)||d.length>MAX_SHORT||!endpoint())return null;
  const ac=typeof AbortController==='function'?new AbortController():null,tm=setTimeout(()=>{if(ac)ac.abort();},7000);
  try{const r=await fetch(endpoint()+'/share',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({d}),signal:ac?ac.signal:undefined,credentials:'omit'});
    if(!r.ok)return null;const j=await r.json();if(!j||!/^[A-Za-z0-9]{8}$/.test(j.id)||!/^[A-Za-z0-9]{32}$/.test(j.token))return null;return j;}
  catch(e){return null;}finally{clearTimeout(tm);}
}
async function makeLink(opt){
  const snap=build(opt),d=await encode(snap);
  const what=['sets','figs','badges','score','values'].filter(k=>opt[k]&&(k!=='values'||snap.val));
  const rec={made:iso(),what,t:snap.t||''};
  const sh=await postShort(d);
  if(sh){Object.assign(rec,{k:'s',id:sh.id,tok:sh.token,url:base()+'#s='+sh.id,exp:sh.expires||''});}
  else{if(d.length>MAX_HASH)return {error:'This collection is too big to fit in a link. Turn off Minifigs or Sets and try again.'};
    Object.assign(rec,{k:'c',id:d.slice(1,9),url:base()+'#c='+d});}
  saveLinks(links().concat([rec]));
  return {rec,snap};
}
async function revoke(rec){
  if(rec.k==='s'){
    try{const r=await fetch(endpoint()+'/share/'+encodeURIComponent(rec.id)+'/revoke',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({token:rec.tok}),credentials:'omit'});
      const j=await r.json().catch(()=>null);if(!r.ok||!j||!j.ok)return {ok:false,msg:'Could not turn this link off right now. Check your connection and try again.'};}
    catch(e){return {ok:false,msg:'Could not turn this link off right now. Check your connection and try again.'};}
  }
  saveLinks(links().filter(x=>!(x.k===rec.k&&x.id===rec.id&&x.url===rec.url)));
  return {ok:true,msg:rec.k==='s'?'Link turned off. Anyone who opens it now sees that it was turned off.':
    'Removed from this device. This kind of link carries the snapshot inside it, so copies already sent keep working. Short links can be turned off completely.'};
}
// ---------- QR + picture ----------
function qrFor(url){return window.StudQR?StudQR.encode(url,{maxVersion:QR_MAX_VER}):null;}
function frameCol(g){return g>=100?'#C91A09':g>=50?'#C9A13B':g>=25?'#B4B6B8':g>0?'#B0701E':'#36AEBF';}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
function studRow(g,y,h,col,lite){g.fillStyle=col;g.fillRect(0,y,1080,h);for(let x=45;x<1080;x+=90)for(let yy=y+h/2-22;yy<y+h;yy+=90){
  g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.arc(x+3,yy+3,26,0,7);g.fill();g.fillStyle=lite;g.beginPath();g.arc(x,yy,26,0,7);g.fill();g.fillStyle=col;g.beginPath();g.arc(x+2,yy+2,22,0,7);g.fill();}}
function fit(g,t,max){t=String(t);while(t.length>1&&g.measureText(t).width>max)t=t.slice(0,-2)+'\u2026';return t;}
async function picture(snap,url){
  const W=1080,Hh=1350,cv=document.createElement('canvas');cv.width=W;cv.height=Hh;const g=cv.getContext('2d');
  const F='system-ui,Segoe UI,Arial,sans-serif';
  g.fillStyle='#05131D';g.fillRect(0,0,W,Hh);studRow(g,0,150,'#720E0F','#8A1A1B');
  g.fillStyle='#F2F3F2';g.font=`900 64px ${F}`;g.textBaseline='alphabetic';g.fillText(fit(g,snap.t||'My brick collection',W-120),60,250);
  g.fillStyle='#A5CA18';g.font=`700 32px ${F}`;g.fillText((snap.demo?'Demo collection \u00b7 ':'')+'Shared from StudScore \u00b7 '+(snap.d||''),60,300);
  let y=350;
  const sets=snap.s?snap.s.split(',').filter(Boolean):[],figs=snap.f?snap.f.split(',').filter(Boolean):[];
  if(snap.sc){const tile=(x,lbl,v,mx,bg,fg,code)=>{rr(g,x,y,450,190,18);g.fillStyle=bg;g.fill();g.lineWidth=5;g.strokeStyle='#05131D';g.stroke();
      g.fillStyle=fg;g.font=`800 30px ${F}`;g.fillText(lbl,x+28,y+52);g.font=`900 76px ${F}`;g.fillText(v.toLocaleString()+' '+code,x+28,y+132);g.font=`700 26px ${F}`;g.fillText('of '+mx.toLocaleString(),x+28,y+170);};
    tile(60,'StudScore',snap.sc[0],snap.sc[1],'#F2CD37','#05131D','SS');tile(570,'FigScore',snap.sc[2],snap.sc[3],'#36AEBF','#05131D','FS');y+=230;}
  const st=snap.st||[sets.length,0,0,figs.length];
  const stats=[[st[0],'sets'],[st[1],'pieces'],[st[3],'minifigs'],[snap.b?snap.b.length:st[2],snap.b?'badges':'themes']].filter(x=>x[0]>0);
  if(stats.length){g.font=`900 54px ${F}`;stats.forEach((s,i)=>{const x=60+i*250;g.fillStyle='#F2F3F2';g.font=`900 52px ${F}`;g.fillText(s[0].toLocaleString(),x,y+52);g.fillStyle='#D5D7D3';g.font=`700 28px ${F}`;g.fillText(s[1],x,y+90);});y+=140;}
  if(snap.val){g.fillStyle='#F2F3F2';g.font=`800 34px ${F}`;let m;try{m=new Intl.NumberFormat(undefined,{style:'currency',currency:snap.val[1],maximumFractionDigits:0}).format(snap.val[0]);}catch(e){m=snap.val[1]+' '+snap.val[0];}
    g.fillText('Estimated value '+m,60,y+20);g.fillStyle='#D5D7D3';g.font=`600 24px ${F}`;g.fillText(`${snap.val[2]} of ${snap.val[3]} sets \u00b7 an estimate, not an offer`,60,y+56);y+=96;}
  if(snap.b&&snap.b.length){const top=snap.b.slice(0,6);top.forEach((b,i)=>{const cx=150+(i%3)*330,cy=y+80+Math.floor(i/3)*200;
      g.fillStyle=frameCol(b[1]);g.beginPath();g.arc(cx,cy,62,0,7);g.fill();g.lineWidth=4;g.strokeStyle='#05131D';g.stroke();g.fillStyle='#0A3463';g.beginPath();g.arc(cx,cy,50,0,7);g.fill();
      g.fillStyle='#F2CD37';rr(g,cx-28,cy-10,56,30,5);g.fill();g.stroke();g.fillRect(cx-20,cy-20,14,10);g.fillRect(cx+6,cy-20,14,10);
      g.fillStyle='#F2F3F2';g.font=`800 24px ${F}`;g.textAlign='center';g.fillText(fit(g,b[2]||b[0],300),cx,cy+96);g.textAlign='left';});
    y+=80+Math.ceil(top.length/3)*200;}
  const qr=url?qrFor(url):null,qs=300,qx=W-60-qs,qy=Hh-60-qs;
  if(qr){const c=document.createElement('canvas');StudQR.toCanvas(qr,c,Math.max(1,Math.floor(qs/(qr.size+8))),4);rr(g,qx-10,qy-10,qs+20,qs+20,14);g.fillStyle='#FFFFFF';g.fill();g.imageSmoothingEnabled=false;g.drawImage(c,qx,qy,qs,qs);}
  g.fillStyle='#A5CA18';g.font=`800 30px ${F}`;g.fillText(qr?'Scan to see the collection':'Open the link to see the collection',60,Hh-150);
  g.fillStyle='#D5D7D3';g.font=`600 22px ${F}`;g.fillText('StudScore is a free, unofficial fan app.',60,Hh-100);
  return await new Promise(res=>cv.toBlob(b=>res(b),'image/png'));
}
// ---------- the "Share my collection" sheet ----------
let lastFocus=null,curBlobUrl=null;
function rowHTML(id,label,hint,on){return `<label class="scl-opt"><input type="checkbox" id="${id}"${on?' checked':''}><span class="scl-opt-t"><b>${label}</b>${hint?`<span class="muted small">${hint}</span>`:''}</span></label>`;}
function linksHTML(){const L=links().slice().reverse();if(!L.length)return '<p class="muted small">No shared links yet.</p>';
  return '<ul class="scl-links">'+L.map((r,i)=>`<li><span class="scl-lk"><b>${H(r.t||'My brick collection')}</b><span class="muted small">${H(r.made)} \u00b7 ${r.k==='s'?'short link':'link with snapshot inside'} \u00b7 ${H((r.what||[]).join(', '))}</span></span><button type="button" class="scl-off" data-i="${L.length-1-i}">Turn off</button></li>`).join('')+'</ul>';}
function sheetHTML(){
  const demo=isDemo();
  return `<div class="modal ce-sheet scl-sheet" role="dialog" aria-modal="true" aria-labelledby="scl-t"><button class="mclose" type="button" aria-label="Close sharing">\u2715</button>
<div class="ce-head">${BRICK}<h2 id="scl-t">Share my collection</h2></div>
<div class="ce-pick">
<p class="muted small">Pick what to show. People with the link see a read-only page. Keys, notes, locations, photos and values you typed are never included.${demo?' This is the demo collection.':''}</p>
<label class="po-lab" for="scl-title">Title (optional)</label>
<input type="text" id="scl-title" maxlength="${LIM.title}" placeholder="My brick collection" autocomplete="off">
<fieldset class="scl-set"><legend>Show</legend>
${rowHTML('scl-sets','Sets','Set numbers and how many',true)}${rowHTML('scl-figs','Minifigs','Minifig numbers and how many',true)}
${rowHTML('scl-badges','Badges','Badges you have unlocked',true)}${rowHTML('scl-score','Scores','StudScore, FigScore and counts',true)}
${rowHTML('scl-values','Values','Off unless you turn it on. One estimated total from your file and price guides. Leaves out values you typed, matched or looked up from BrickLink.',false)}
</fieldset>
<button type="button" id="scl-make" class="scl-btn">Make link</button>
<p id="scl-msg" class="muted small" role="status" aria-live="polite"></p>
<div id="scl-out" hidden>
<label class="po-lab" for="scl-url">Your link</label>
<div class="scl-urlrow"><input type="text" id="scl-url" readonly><button type="button" id="scl-copy">Copy</button></div>
<p id="scl-kind" class="muted small"></p>
<div class="scl-qrwrap"><canvas id="scl-qr" aria-label="QR code for your link" role="img"></canvas><p id="scl-noqr" class="muted small" hidden>This link is too long for a QR code. Copy or share it instead.</p></div>
<img id="scl-pic" alt="Preview picture of your shared collection">
<div class="scl-acts"><button type="button" id="scl-share" class="scl-btn">Share</button><a id="scl-save" class="scl-btnlink" download="my-studscore-collection.png" href="#">Save picture</a><button type="button" id="scl-open">Open link</button><button type="button" id="scl-revoke" class="scl-danger">Turn off this link</button></div>
</div>
<h3 class="scl-h3">Your shared links</h3><div id="scl-links">${linksHTML()}</div>
</div></div>`;
}
function closeSheet(){const bg=document.getElementById('scl-bg');if(!bg)return;document.removeEventListener('keydown',bg._esc);bg.remove();
  if(curBlobUrl){URL.revokeObjectURL(curBlobUrl);curBlobUrl=null;}
  if(!document.querySelector('.modalbg'))document.body.classList.remove('ss-popup-open');
  if(lastFocus&&document.contains(lastFocus)){try{lastFocus.focus();}catch(e){}}lastFocus=null;}
function openSheet(){
  if(document.getElementById('scl-bg'))return;lastFocus=document.activeElement;
  const bg=document.createElement('div');bg.className='modalbg no-swipe';bg.id='scl-bg';bg.innerHTML=sheetHTML();
  bg.onclick=e=>{if(e.target===bg)closeSheet();};document.body.appendChild(bg);document.body.classList.add('ss-popup-open');
  bg.querySelector('.mclose').onclick=closeSheet;bg._esc=e=>{if(e.key==='Escape')closeSheet();};document.addEventListener('keydown',bg._esc);
  const $=id=>bg.querySelector('#'+id),msg=t=>{$('scl-msg').textContent=t;};
  let cur=null,file=null;
  const refreshLinks=()=>{$('scl-links').innerHTML=linksHTML();};
  $('scl-links').addEventListener('click',async e=>{const b=e.target.closest('.scl-off');if(!b)return;const r=links()[+b.dataset.i];if(!r)return;b.disabled=true;
    const res=await revoke(r);msg(res.msg);if(cur&&cur.url===r.url&&res.ok){$('scl-out').hidden=true;cur=null;}refreshLinks();});
  $('scl-make').onclick=async()=>{
    const opt={title:$('scl-title').value,sets:$('scl-sets').checked,figs:$('scl-figs').checked,badges:$('scl-badges').checked,score:$('scl-score').checked,values:$('scl-values').checked};
    if(!opt.sets&&!opt.figs&&!opt.badges&&!opt.score&&!opt.values){msg('Pick at least one thing to show.');return;}
    $('scl-make').disabled=true;msg('Making your link\u2026');
    try{const r=await makeLink(opt);if(r.error){msg(r.error);return;}
      cur=r.rec;$('scl-out').hidden=false;$('scl-url').value=cur.url;
      $('scl-kind').textContent=cur.k==='s'?'Short link. You can turn it off at any time.':'This link carries the snapshot inside it (short links are not switched on yet), so it works without any server. Copies already sent keep working even after you remove it here.';
      const qr=qrFor(cur.url);$('scl-qr').hidden=!qr;$('scl-noqr').hidden=!!qr;if(qr)StudQR.toCanvas(qr,$('scl-qr'),Math.max(2,Math.floor(232/(qr.size+8))),4);
      const blob=await picture(r.snap,cur.url);if(curBlobUrl)URL.revokeObjectURL(curBlobUrl);curBlobUrl=blob?URL.createObjectURL(blob):null;
      file=blob&&typeof File==='function'?new File([blob],'my-studscore-collection.png',{type:'image/png'}):null;
      if(curBlobUrl){$('scl-pic').src=curBlobUrl;$('scl-save').href=curBlobUrl;}
      msg(opt.values&&!r.snap.val?'Link ready. No value estimate was available, so values were left out.':'Link ready.');refreshLinks();}
    catch(e){console.error('sharecoll',e);msg('Something went wrong making the link. Please try again.');}
    finally{$('scl-make').disabled=false;}};
  $('scl-copy').onclick=async()=>{const u=$('scl-url');try{await navigator.clipboard.writeText(u.value);msg('Link copied.');}catch(e){u.select();try{document.execCommand('copy');msg('Link copied.');}catch(x){msg('Select the link and copy it.');}}};
  $('scl-open').onclick=()=>{if(cur)window.open(cur.url,'_blank','noopener');};
  $('scl-share').onclick=async()=>{if(!cur)return;const data={title:'My StudScore collection',text:cur.t||'My brick collection',url:cur.url};
    try{if(file&&navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({...data,files:[file]});
      else if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(cur.url);msg('Sharing isn\u2019t available here, so the link was copied.');}}catch(e){}};
  $('scl-revoke').onclick=async()=>{if(!cur)return;$('scl-revoke').disabled=true;const res=await revoke(cur);msg(res.msg);$('scl-revoke').disabled=false;if(res.ok){$('scl-out').hidden=true;cur=null;}refreshLinks();};
  setTimeout(()=>{const c=bg.querySelector('.mclose');if(c)c.focus();},40);
}
// ---------- the read-only page for people who open a link ----------
const SHOW=60;
function medalSVG(g){const f=frameCol(g);return `<svg class="b5-art" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="19" fill="${f}" stroke="#05131D" stroke-width="1.2"/><circle cx="20" cy="20" r="16" fill="#0A3463"/><rect x="13" y="14" width="5" height="3" rx="1" fill="#F2CD37" stroke="#05131D" stroke-width=".8"/><rect x="22" y="14" width="5" height="3" rx="1" fill="#F2CD37" stroke="#05131D" stroke-width=".8"/><rect x="11" y="16.5" width="18" height="10" rx="1.6" fill="#F2CD37" stroke="#05131D" stroke-width="1"/></svg>`;}
function badgeArt(b){
  const art=window.StudAch5&&StudAch5.artOf?StudAch5.artOf(b[0]):null;if(art)return art;
  if(/^th\d+$/.test(b[0])&&typeof themeIconSlug==='function'){const slug=themeIconSlug(b[0].slice(2));
    return `<span class="scl-tb"><img src="badges/themes/${H(slug)}.webp" alt="" loading="lazy" onerror="this.onerror=null;this.src='badges/themes/generic.webp'"></span>`;}
  return `<span class="scl-tb" data-g="${b[1]}"><img src="badges/${H(b[0])}.webp" alt="" loading="lazy" onerror="this.parentNode.innerHTML=window.__sclMedal(+this.parentNode.dataset.g)"></span>`;
}
window.__sclMedal=g=>medalSVG(g);
function rootName(tid){let t=tid,n=0;while(typeof THEMES!=='undefined'&&THEMES[t]&&THEMES[t][1]!=null&&n<12){t=THEMES[t][1];n++;}return THEMES&&THEMES[t]?THEMES[t][0]:'Other';}
function listSection(id,title,rows){if(!rows.length)return '';
  const head=rows.slice(0,SHOW),rest=rows.slice(SHOW);
  return `<section class="scl-sec" id="${id}" aria-labelledby="${id}-h"><h2 id="${id}-h" class="scl-sh">${title} <span class="muted">(${rows.length.toLocaleString()})</span></h2><ul class="scl-list">${head.join('')}</ul>${rest.length?`<ul class="scl-list" id="${id}-more" hidden>${rest.join('')}</ul><button type="button" class="scl-more" data-more="${id}-more">Show all ${rows.length.toLocaleString()}</button>`:''}</section>`;}
function viewHTML(s){
  const sets=(s.s||[]).map(([k,q])=>{const f=full(k),S=typeof SETS!=='undefined'?SETS[f]:null;return {k:short(k),q,name:S?S[0]:'',year:S?S[1]:0,pcs:S?S[3]:0,theme:S?rootName(S[2]):''};});
  const figs=(s.f||[]).map(([id,q])=>({id,q,name:typeof figName==='function'?figName(id):id}));
  const pcs=sets.reduce((a,x)=>a+x.pcs*x.q,0);
  let h=`<header class="scl-vhead studs"><div class="scl-vtitle">${BRICK}<div><h1>${H(s.t||'A brick collection')}</h1><p>${s.demo?'Demo collection \u00b7 ':''}Shared from StudScore${s.d?' \u00b7 '+H(s.d):''} \u00b7 read-only</p></div></div></header><div class="scl-vbody">`;
  if(s.sc)h+=`<div class="scl-scores"><div class="scl-score ss"><span>StudScore</span><b>${s.sc[0].toLocaleString()} SS</b><small>of ${s.sc[1].toLocaleString()}</small></div><div class="scl-score fs"><span>FigScore</span><b>${s.sc[2].toLocaleString()} FS</b><small>of ${s.sc[3].toLocaleString()}</small></div></div>`;
  const st=s.st||[sets.length,pcs,new Set(sets.map(x=>x.theme)).size,figs.reduce((a,x)=>a+x.q,0)];
  const stat=[[st[0],'sets'],[st[1],'pieces'],[st[2],'themes'],[st[3],'minifigs']].filter(x=>x[0]>0);
  if(stat.length)h+=`<div class="scl-stats">${stat.map(x=>`<div><b>${x[0].toLocaleString()}</b> ${x[1]}</div>`).join('')}</div>`;
  if(s.val){let m;try{m=new Intl.NumberFormat(undefined,{style:'currency',currency:s.val[1],maximumFractionDigits:0}).format(s.val[0]);}catch(e){m=s.val[1]+' '+s.val[0];}
    h+=`<p class="scl-val"><b>Estimated value ${H(m)}</b><span class="muted small">${s.val[2]} of ${s.val[3]} sets valued. An estimate, not an offer or financial advice.</span></p>`;}
  if(s.b&&s.b.length)h+=`<section class="scl-sec" aria-labelledby="scl-b-h"><h2 id="scl-b-h" class="scl-sh">Badges <span class="muted">(${s.b.length})</span></h2><div class="scl-badges">${s.b.map(b=>`<div class="scl-badge">${badgeArt(b)}<span>${H(b[2]||b[0])}</span>${b[1]?`<small>${b[1]} ${b[3]?'FS':'SS'}</small>`:''}</div>`).join('')}</div></section>`;
  h+=listSection('scl-s','Sets',sets.map(x=>`<li><b>${H(x.k)}</b> ${H(x.name||'')}${x.q>1?` <span class="scl-q">\u00d7${x.q}</span>`:''}<span class="muted small">${[x.theme,x.year||'',x.pcs?x.pcs.toLocaleString()+' pcs':''].filter(Boolean).map(H).join(' \u00b7 ')}</span></li>`));
  h+=listSection('scl-f','Minifigs',figs.map(x=>`<li><b>${H(x.id)}</b> ${x.name&&x.name!==x.id?H(x.name):''}${x.q>1?` <span class="scl-q">\u00d7${x.q}</span>`:''}</li>`));
  h+=`<div class="scl-vfoot"><button type="button" id="scl-home" class="scl-btn">Open StudScore</button><p class="muted small">This is a snapshot someone chose to share. StudScore is a free, unofficial fan app. LEGO\u00ae is a trademark of the LEGO Group, which does not sponsor, authorize or endorse StudScore.</p></div></div>`;
  return h;
}
function msgHTML(t){return `<header class="scl-vhead studs"><div class="scl-vtitle">${BRICK}<div><h1>Shared collection</h1></div></div></header><div class="scl-vbody"><p class="scl-vmsg">${H(t)}</p><div class="scl-vfoot"><button type="button" id="scl-home" class="scl-btn">Open StudScore</button></div></div>`;}
function shareHash(){const m=/^#(c|s)=([A-Za-z0-9_-]+)$/.exec(location.hash||'');return m?{k:m[1],v:m[2]}:null;}
let viewing=null;
function closeView(clearHash){const v=document.getElementById('scl-view');if(v)v.remove();document.documentElement.classList.remove('scl-viewing');viewing=null;
  if(clearHash){try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}if(typeof routeHash==='function')try{routeHash(false);}catch(e){}}}
async function openView(){
  const sh=shareHash();if(!sh){if(viewing)closeView(false);return;}
  const key=sh.k+sh.v;if(viewing===key)return;viewing=key;
  let v=document.getElementById('scl-view');if(!v){v=document.createElement('div');v.id='scl-view';v.className='no-swipe';v.setAttribute('role','region');v.setAttribute('aria-label','Shared collection');document.body.appendChild(v);}
  document.documentElement.classList.add('scl-viewing');v.innerHTML=msgHTML('Loading the collection\u2026');window.scrollTo(0,0);
  let snap=null,err='';
  try{
    if(sh.k==='c')snap=await decode(sh.v);
    else{if(!/^[A-Za-z0-9]{8}$/.test(sh.v))throw new Error('bad');
      const r=await fetch(endpoint()+'/share/'+sh.v,{credentials:'omit'});
      if(r.status===404){err='This collection link was turned off by its owner or has expired.';}
      else if(!r.ok){err='Could not load this collection right now. Please try again later.';}
      else{const j=await r.json();snap=await decode(j&&j.d);}}
  }catch(e){err=err||(e&&e.message==='old'?'This browser is too old to open this link. Try an up-to-date browser.':'This link looks damaged or incomplete.');}
  if(viewing!==key)return;
  v.innerHTML=snap?viewHTML(snap):msgHTML(err||'This link looks damaged or incomplete.');
  v.addEventListener('click',e=>{const m=e.target.closest('[data-more]');if(m){const l=document.getElementById(m.dataset.more);if(l)l.hidden=false;m.remove();return;}
    if(e.target.closest('#scl-home'))closeView(true);});
}
// ---------- buttons, styles ----------
function mountButtons(){
  const wrap=document.querySelector('.score-share-wrap');
  if(wrap&&!document.getElementById('scl-open-score')){const b=document.createElement('button');b.type='button';b.id='scl-open-score';b.className='scl-open needs-data';b.textContent='Share my collection';b.onclick=openSheet;wrap.appendChild(b);}
  const seg=document.querySelector('#tab-coll .coll-seg');
  if(seg&&!document.getElementById('scl-open-coll')){const p=document.createElement('p');p.className='scl-collrow needs-data';p.innerHTML='<button type="button" id="scl-open-coll" class="scl-open">Share my collection</button>';seg.after(p);p.firstChild.onclick=openSheet;}
}
const css=document.createElement('style');css.id='scl-css';css.textContent=`
/* Value tab: the "Help, privacy and terms" card already has Help / FAQ and Privacy & Terms, so hide the footer's duplicate row there */
html:has(#tab-value:not([hidden])) #site-foot .foot-links{display:none}
.scl-open{display:inline-flex;align-items:center;justify-content:center;margin:10px 0 16px 8px;min-height:44px;padding:8px 18px;background:#0055BF;color:#F2F3F2;font-weight:800;border:2px solid #05131D;border-radius:8px;box-shadow:inset 0 3px 0 #3D82D9,inset 0 -3px 0 #003C87;cursor:pointer;font-size:16px}
.scl-collrow{margin:8px 0 0}.scl-collrow .scl-open{margin:0}
.scl-sheet .scl-brick{flex:0 0 auto}
.scl-sheet input[type=text]{width:100%;box-sizing:border-box;font-size:16px;padding:9px 10px;border-radius:6px;border:2px solid #6C6E68;background:#F2F3F2;color:#05131D}
.scl-set{border:2px solid #6C6E68;border-radius:10px;margin:12px 0;padding:6px 10px 8px}.scl-set legend{font-weight:800;color:#A5CA18;padding:0 4px}
.scl-opt{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid #1B2A34;cursor:pointer}.scl-opt:last-child{border-bottom:0}
.scl-opt input{width:22px;height:22px;margin:2px 0 0;accent-color:#A5CA18;flex:0 0 auto}.scl-opt-t{display:flex;flex-direction:column;gap:2px}
.scl-btn{background:#F2CD37;color:#05131D;font-weight:800;border:2px solid #05131D;border-radius:6px;box-shadow:inset 0 3px 0 #FFE68A,inset 0 -3px 0 #A8861A}
.scl-btnlink{display:inline-flex;align-items:center;justify-content:center;padding:8px 14px;margin:6px 6px 0 0;background:#A5CA18;color:#111;font-weight:700;border-radius:6px;text-decoration:none}
.scl-danger{background:#6B5A5A;color:#F2F3F2}
.scl-urlrow{display:flex;gap:6px;align-items:center}.scl-urlrow input{flex:1;min-width:0}.scl-urlrow button{margin:0}
.scl-qrwrap{margin:10px 0;text-align:center}#scl-qr{background:#fff;border-radius:8px;max-width:240px;width:100%;height:auto;image-rendering:pixelated}
#scl-pic{display:block;width:100%;max-width:340px;margin:8px auto;border-radius:10px;border:2px solid #6C6E68}
.scl-acts{display:flex;flex-wrap:wrap;gap:0;justify-content:center}
.scl-h3{margin:16px 0 4px;color:#A5CA18;font-size:17px}.scl-links{list-style:none;margin:0;padding:0}
.scl-links li{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid #1B2A34}
.scl-lk{display:flex;flex-direction:column;min-width:0;overflow-wrap:anywhere}.scl-off{flex:0 0 auto;margin:0;background:#6B5A5A;color:#F2F3F2}
html.scl-viewing body>header,html.scl-viewing #tabs,html.scl-viewing main{display:none!important}
html.scl-viewing body{padding-bottom:0}
#scl-view{min-height:100vh;background:#05131D;color:#F2F3F2}
.scl-vhead{padding:18px 14px 16px;border-bottom:4px solid #05131D}.scl-vtitle{display:flex;gap:12px;align-items:center;background:rgba(5,19,29,.82);border-radius:10px;padding:10px 12px}
.scl-vtitle h1{margin:0;font-size:22px;line-height:1.2;overflow-wrap:anywhere}.scl-vtitle p{margin:2px 0 0;font-size:13px;color:#A5CA18;font-weight:700}
.scl-vbody{max-width:760px;margin:0 auto;padding:12px 14px 28px}
.scl-scores{display:flex;gap:10px}.scl-score{flex:1;border:3px solid #05131D;border-radius:10px;padding:10px 12px;color:#05131D;box-shadow:inset 0 3px 0 rgba(255,255,255,.45),inset 0 -3px 0 rgba(0,0,0,.25)}
.scl-score.ss{background:#F2CD37}.scl-score.fs{background:#36AEBF}.scl-score span{display:block;font-weight:800;font-size:14px}.scl-score b{display:block;font-size:26px;font-weight:900}.scl-score small{font-weight:700}
.scl-stats{display:flex;flex-wrap:wrap;gap:8px 16px;margin:12px 0;font-size:15px}.scl-stats b{font-size:19px}
.scl-val{display:flex;flex-direction:column;gap:2px;background:#0A3463;border:2px solid #6C6E68;border-radius:10px;padding:10px 12px;margin:10px 0}
.scl-sec{margin:16px 0}.scl-sh{font-size:18px;margin:0 0 8px;color:#A5CA18}
.scl-badges{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px}
.scl-badge{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;font-size:13px;font-weight:700;background:#1B2A34;border-radius:10px;padding:8px 4px}
.scl-badge .b5-art,.scl-tb{width:56px;height:56px;display:block}.scl-tb img{width:56px;height:56px;object-fit:contain}.scl-badge small{color:#D5D7D3}
.scl-list{list-style:none;margin:0;padding:0}.scl-list li{padding:8px 10px;border-left:6px solid #C91A09;background:#1B2A34;border-radius:6px;margin:0 0 6px;overflow-wrap:anywhere}
.scl-list li .muted{display:block}.scl-q{color:#F2CD37;font-weight:800}
#scl-f .scl-list li{border-left-color:#F2CD37}
.scl-vmsg{font-size:17px;background:#0A3463;border:2px solid #6C6E68;border-radius:10px;padding:14px}
.scl-vfoot{margin-top:20px}
`;
document.head.appendChild(css);
mountButtons();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountButtons);
window.addEventListener('hashchange',()=>{if(shareHash()||viewing)openView();});
// Hide the app straight away when a share link is opened, then draw the page once the app has finished its first render
if(shareHash())document.documentElement.classList.add('scl-viewing');
const startView=()=>setTimeout(()=>{if(shareHash())openView();else document.documentElement.classList.remove('scl-viewing');},0);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startView);else startView();
window.StudShareColl={build,encode,decode,makeLink,revoke,links,picture,openSheet,openView,valueTotal,endpoint,LIMITS:{...LIM,MAX_SHORT,MAX_HASH,QR_MAX_VER}};
})();
