// ach5.js: Batch 5 achievements (Builder track, Restorer, Era Collector, Sealed Vault, Fig Squad, and Cole's
// history badges incl. Team of Six), LEGO-style SVG badge art, a piece-count override table for sets Rebrickable
// lists with 0 parts, and the hand-checked Lost Theme list. Data and blurbs: cole-diffs/batch5/cole_achievements.md
// and bionicle_teams.md. Does not edit collection.js, lore.js or parts.js; it wraps compute()/computeFigs() from app.js.
(function(){
'use strict';
const LS='studAch5'; // {v:1,inc:{setNum:isoDate},res:{setNum:isoDate}} Restorer memory, this browser only

// ---------- piece-count overrides (sets Rebrickable lists with 0 parts; official counts only) ----------
// Applied only while the catalog still says 0, so a later Rebrickable count always wins.
const PIECE_OVERRIDES={
  '21375-1':{n:5363,src:'LEGO.com product page (Ideas 21375 Godzilla, 2026)'}
};
function applyOverrides(){
  if(typeof SETS==='undefined')return;
  for(const k in PIECE_OVERRIDES){const s=SETS[k];if(s&&!(s[3]>0))s[3]=PIECE_OVERRIDES[k].n;}
}
applyOverrides();

// ---------- data ----------
const REMAKES=[ // [originals (any one), remakes (any one), label]
  [['375-2'],['10305-1'],'Yellow Castle (375) + Lion Knights\u2019 Castle (10305)'],
  [['497-1','928-1'],['10497-1'],'Galaxy Explorer (497/928) + Galaxy Explorer (10497)'],
  [['6276-1'],['10320-1'],'Eldorado Fortress (6276) + Eldorado Fortress (10320)'],
  [['6285-1'],['21322-1'],'Black Seas Barracuda (6285) + Pirates of Barracuda Bay (21322)'],
  [['6335-1'],['60528-1'],'Indy Transport (6335) + F1 Truck (60528)'] // pending until 60528-1 is in data.js
];
const LICENSED=[606,752,724,317,270,772,269,617,695,696,763,689,608,766,748,607,246,770,264,602,792,577,785,775,669,776,603,796,747,717,601,272,158,680,690,570,561,764,575,654,682,768,765];
const TOA_MATA=['8531-1','8532-1','8533-1','8534-1','8535-1','8536-1'];
const BOHROK=['8560-1','8561-1','8562-1','8563-1','8564-1','8565-1'];
const RAHKSHI=['8587-1','8588-1','8589-1','8590-1','8591-1','8592-1'];
const RR_WAVE=['4910-1','4920-1','4930-1','4940-1','4950-1','4970-1','4980-1','4990-1'];
const SPACE_F=[130,128,129,132,136,133,142,145];
const CASTLE_F=[199,187,188,194,203,190,201];
// Lost Theme Hunter: top-level themes that ran 3 years or less, hand-checked Dec 3, 2026 (see cole-diffs/batch5/README.md).
// Left out: still running or too new (2024+), relaunched under another theme (Cars, Ghostbusters, Minions -> Despicable Me 4),
// promos or non-play lines (Universe, LEGO Originals, Modulex).
const LOST={464:'Time Cruisers',434:'Ninja',480:'Znap',442:'Rock Raiders',273:'Studios',386:'Dinosaurs',407:'Island Xtreme Stunts',
  463:'Spybotics',685:'Galidor',387:'Discovery',441:'Quatro',385:'Dino Attack / Dino 2010',317:'Avatar: The Last Airbender',717:'Speed Racer',
  439:'Power Miners',270:'Ben 10',315:'Atlantis',432:'Master Builder Academy',437:'Pharaoh\u2019s Quest',481:'Dino',558:'Monster Fighters',
  570:'Teenage Mutant Ninja Turtles',571:'Legends of Chima',575:'The Lone Ranger',580:'Mixels',590:'Fusion',603:'Scooby-Doo',604:'Dimensions',
  605:'Nexo Knights',606:'Angry Birds',617:'DC Super Hero Girls',625:'Unikitty!',654:'The Powerpuff Girls',669:'Overwatch',671:'Forma',
  676:'Hidden Side',680:'Stranger Things',682:'Trolls: World Tour',694:'Brick Sketches',713:'VIDIYO',724:'Avatar'};
// Team of Six (Cole, bionicle_teams.md). 8569-1 is a Krana pack (not in Toa Nuva); Protectors/Masters/Uniters match by number.
const TEAMS=[
  ['Toa Mata','8531 8532 8533 8534 8535 8536'],['Toa Nuva','8566 8567 8568 8570 8571 8572'],['Toa Metru','8601 8602 8603 8604 8605 8606'],
  ['Toa Hordika','8736 8737 8738 8739 8740 8741'],['Toa Inika','8727 8728 8729 8730 8731 8732'],['Toa Mahri','8910 8911 8912 8913 8914 8915'],
  ['Toa Nuva Phantoka + Mistika','8685 8686 8687 8688 8689 8690'],['Masters (2015)','70784 70785 70786 70787 70788 70789'],
  ['Uniters (2016)','71305 71306 71307 71308 71309 71311'],
  ['Bohrok','8560 8561 8562 8563 8564 8565'],['Bohrok-Kal','8573 8574 8575 8576 8577 8578'],['Rahkshi','8587 8588 8589 8590 8591 8592'],
  ['Vahki','8614 8615 8616 8617 8618 8619'],['Visorak','8742 8743 8744 8745 8746 8747'],['Piraka','8900 8901 8902 8903 8904 8905'],
  ['Barraki','8916 8917 8918 8919 8920 8921'],['Makuta (Phantoka + Mistika)','8691 8692 8693 8694 8695 8696']
].map(([n,s])=>({name:n,sets:s.split(' ').map(x=>x+'-1')}));
const SMALL_TEAMS=[
  ['Turaga','8540 8541 8542 8543 8544 8545'],['Bohrok Va','8550 8551 8552 8553 8554 8555'],['Matoran (Mask of Light)','8581 8582 8583 8584 8585 8586'],
  ['Metru Matoran','8607 8608 8609 8610 8611 8612'],['Voya Nui Matoran','8721 8722 8723 8724 8725 8726'],['Av-Matoran','8944 8945 8946 8947 8948 8949'],
  ['Agori','8972 8973 8974 8975 8976 8977'],['Glatorian','8978 8979 8980 8981 8982 8983'],['Glatorian Legends','8984 8985 8986 8987 8988 8989'],
  ['Protectors (2015)','70778 70779 70780 70781 70782 70783']
].map(([n,s])=>({name:n,sets:s.split(' ').map(x=>x+'-1')}));

const LORE={
  remake:'LEGO loves a comeback. The 2022 Lion Knights\u2019 Castle was a 90th-birthday tribute to the 1978 Yellow Castle, and the 2022 Galaxy Explorer brought back the classic 1979 spaceship with its iconic blue and gray.',
  licensed:'LEGO\u2019s first big license was Star Wars in 1999, and it changed the company forever. Now half the shelf has a movie or game behind it.',
  toamata:'In 2001 six Toa washed ashore on the island of Mata Nui in canisters, and kids everywhere started collecting masks. Bionicle helped pull LEGO back from the brink in the early 2000s.',
  rahkshi:'The six Rahkshi were the sons of Makuta and starred in the first Bionicle movie, Mask of Light (2003). Each one had a different power and color.',
  rock:'In 1999 a crew of miners crash-landed on a strange planet, hunting energy crystals. The theme only lasted a couple of years and even got its own PC game.',
  spacef:'Blacktron, M:Tron, Ice Planet, Spyrius and more. 80s and 90s Space was one long rivalry of cool color schemes and transparent canopies.',
  castlef:'Lions, Falcons, Black Knights, Wolfpack and Forestmen. Every 90s kid picked a side.',
  forest:'The Forestmen and Wolfpack were the outlaws of LEGO Castle, so their sets are full of hidden hideouts and sneaky gear.',
  lost:'Some of the best themes barely lasted. If you own one, you\u2019ve got a piece of LEGO history most collectors missed.',
  kaiju:'A 5,000-piece set is a whole weekend. LEGO Ideas 21375 Godzilla (2026) is 5,363 pieces and the biggest Ideas set ever.',
  ideas:'Every LEGO Ideas set started as a fan design that got 10,000 supporters before LEGO reviewed it.',
  bin:'For everyone whose collection started as a hand-me-down tub of 90s sets from an older brother or uncle.',
  trinity:'The holy trinity of the classic years. If you had one of these, you had a childhood.',
  pit:'Speed Champions started in 2015. In 2027 the F1 line puts the full grid of drivers on minifigs for the first time.',
  six:'Bionicle came in sixes. Fire, water, air, earth, ice and stone, from the first Toa washing ashore on Mata Nui in 2001 to the 2015 reboot. Collect a whole team and give them their spot on the shelf together.'
};

// ---------- LEGO-style badge art (inline SVG, no emoji) ----------
const C={black:'#05131D',yellow:'#F2CD37',red:'#C91A09',blue:'#0055BF',green:'#237841',lime:'#A5CA18',orange:'#FE8A18',azure:'#36AEBF',
  gray:'#A0A5A9',dgray:'#6C6E68',white:'#F2F3F2',tan:'#E4CD9E',brown:'#582A12',gold:'#AA7F2E',navy:'#0A3463',trans:'#6FD3E8',purple:'#81007B'};
const sh=(c,k)=>{const n=parseInt(c.slice(1),16);let r=n>>16,g=(n>>8)&255,b=n&255;const f=x=>Math.max(0,Math.min(255,Math.round(x*k)));return '#'+[f(r),f(g),f(b)].map(x=>x.toString(16).padStart(2,'0')).join('');};
function brick(x,y,w,h,col,studs){ // a front-view brick with studs on top
  let s='';const n=studs||Math.max(1,Math.round(w/8)),sw=Math.min(6,w/n-2);
  for(let i=0;i<n;i++){const cx=x+(i+.5)*w/n;s+=`<rect x="${(cx-sw/2).toFixed(1)}" y="${y-3}" width="${sw.toFixed(1)}" height="3.4" rx=".8" fill="${sh(col,.85)}" stroke="${C.black}" stroke-width=".8"/>`;}
  return s+`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.4" fill="${col}" stroke="${C.black}" stroke-width="1"/><rect x="${x+1.2}" y="${y+1.1}" width="${w-2.4}" height="1.6" rx=".8" fill="${sh(col,1.25)}"/>`;
}
const txt=(x,y,t,sz,col)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial Black,Arial,Helvetica,sans-serif" font-weight="900" font-size="${sz}" fill="${col||C.white}" stroke="${C.black}" stroke-width=".7" paint-order="stroke">${t}</text>`;
const MOTIF={
  rebuild:()=>brick(10,26,20,8,C.blue)+brick(14,15,12,8,C.yellow)+`<path d="M8 13a12 12 0 0 1 20-6" fill="none" stroke="${C.white}" stroke-width="2"/><path d="M28 3l1 5-5 0z" fill="${C.white}"/>`,
  bulk:()=>`<path d="M9 18h22l-3 16H12z" fill="${C.gray}" stroke="${C.black}" stroke-width="1.1"/>`+brick(12,14,6,4,C.red,1)+brick(19,12,6,4,C.yellow,1)+brick(25,14,5,4,C.blue,1),
  refurb:()=>brick(8,22,24,10,C.green)+`<path d="M12 8l6 6-2 2-6-6a4 4 0 0 1 2-5z" fill="${C.gray}" stroke="${C.black}" stroke-width=".9"/><path d="M17 13l11 9-2 2-11-9z" fill="${C.gray}" stroke="${C.black}" stroke-width=".9"/>`,
  count:t=>brick(8,22,24,11,C.orange)+brick(12,12,16,8,C.yellow)+txt(20,32,t,9),
  week:()=>`<circle cx="20" cy="20" r="11" fill="${C.white}" stroke="${C.black}" stroke-width="1.4"/><path d="M20 12v8l5 3" stroke="${C.black}" stroke-width="2" fill="none"/>`+txt(20,38,'7 DAYS',6,C.yellow),
  restore:()=>brick(8,20,24,12,C.tan)+`<path d="M12 14l5 5 10-11" fill="none" stroke="${C.lime}" stroke-width="3.2" stroke-linecap="round"/>`,
  decades:()=>[C.red,C.orange,C.yellow,C.lime,C.azure,C.blue].map((c,i)=>brick(5+i*5,30-i*3.5,5,4+i*3.5,c,1)).join(''),
  vault:()=>`<rect x="9" y="12" width="22" height="20" rx="2" fill="${C.red}" stroke="${C.black}" stroke-width="1.2"/><rect x="9" y="19" width="22" height="5" fill="${C.yellow}" stroke="${C.black}" stroke-width=".8"/><circle cx="20" cy="21.5" r="3.4" fill="${C.gold}" stroke="${C.black}" stroke-width=".8"/>`,
  fig:()=>`<rect x="13" y="7" width="14" height="13" rx="4" fill="${C.yellow}" stroke="${C.black}" stroke-width="1.1"/><rect x="16" y="4.5" width="8" height="3" rx="1" fill="${C.yellow}" stroke="${C.black}" stroke-width=".8"/><circle cx="17.5" cy="12.5" r="1.1" fill="${C.black}"/><circle cx="22.5" cy="12.5" r="1.1" fill="${C.black}"/><path d="M16.5 16q3.5 2.5 7 0" stroke="${C.black}" stroke-width="1" fill="none"/><path d="M11 21h18l3 13H8z" fill="${C.blue}" stroke="${C.black}" stroke-width="1.1"/>`,
  pair:()=>brick(5,18,13,14,C.gray)+brick(22,18,13,14,C.yellow)+`<path d="M18 25h4" stroke="${C.white}" stroke-width="2"/>`,
  star:()=>`<path d="M20 6l3.8 8.2 9 1-6.7 6.1 1.9 8.9L20 25.6 12 30.2l1.9-8.9L7.2 15.2l9-1z" fill="${C.yellow}" stroke="${C.black}" stroke-width="1.1"/>`+txt(20,38,'x5',7),
  mask:c=>`<path d="M10 10q10-6 20 0v11q-1 9-10 12-9-3-10-12z" fill="${c}" stroke="${C.black}" stroke-width="1.2"/><path d="M13 17l5 2-5 2zM27 17l-5 2 5 2z" fill="${C.black}"/><path d="M20 24v6" stroke="${C.black}" stroke-width="1.2"/>`,
  swarm:()=>[0,1,2,3,4,5].map(i=>{const a=i*Math.PI/3,x=20+11*Math.cos(a),y=20+11*Math.sin(a);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.3" fill="${[C.red,C.blue,C.white,C.green,C.dgray,C.orange][i]}" stroke="${C.black}" stroke-width=".9"/>`;}).join('')+`<circle cx="20" cy="20" r="4" fill="${C.gold}" stroke="${C.black}" stroke-width=".9"/>`,
  crystal:c=>`<path d="M20 5l8 10-8 20-8-20z" fill="${c||C.lime}" stroke="${C.black}" stroke-width="1.1"/><path d="M12 15h16M20 5v30" stroke="${sh(c||C.lime,.7)}" stroke-width=".9"/>`,
  rocket:()=>`<path d="M20 4q7 8 6 20H14q-1-12 6-20z" fill="${C.gray}" stroke="${C.black}" stroke-width="1.1"/><circle cx="20" cy="14" r="3" fill="${C.trans}" stroke="${C.black}" stroke-width=".8"/><path d="M14 24l-4 7 5-2zM26 24l4 7-5-2z" fill="${C.blue}" stroke="${C.black}" stroke-width=".9"/><path d="M17 25l3 8 3-8z" fill="${C.orange}"/>`,
  banner:c=>`<path d="M12 6v29" stroke="${C.brown}" stroke-width="2.2"/><path d="M13 7h17l-4 7 4 7H13z" fill="${c}" stroke="${C.black}" stroke-width="1.1"/>`,
  arrow:()=>`<path d="M8 30L30 10" stroke="${C.brown}" stroke-width="2.4"/><path d="M30 10l-7 1 6 6z" fill="${C.gray}" stroke="${C.black}" stroke-width=".8"/><path d="M8 30l1-6 5 5z" fill="${C.green}" stroke="${C.black}" stroke-width=".8"/>`,
  map:()=>`<path d="M7 11l9-3 8 3 9-3v21l-9 3-8-3-9 3z" fill="${C.tan}" stroke="${C.black}" stroke-width="1.1"/><path d="M14 22l4-4 3 3 5-6" fill="none" stroke="${C.red}" stroke-width="1.6" stroke-dasharray="2 1.5"/>`+txt(27,22,'X',7,C.red),
  kaiju:()=>`<path d="M9 34q1-12 7-17-1-6 4-9 5-2 7 3l3 1-3 2q2 5-1 9l3 11z" fill="${C.green}" stroke="${C.black}" stroke-width="1.1"/><path d="M14 16l-3-3M16 13l-2-4M19 10l-1-4" stroke="${C.trans}" stroke-width="1.6"/><circle cx="25" cy="12" r="1" fill="${C.yellow}"/>`,
  bulb:()=>`<circle cx="20" cy="16" r="9" fill="${C.yellow}" stroke="${C.black}" stroke-width="1.1"/>`+brick(15,25,10,8,C.gray,2),
  bin:()=>`<path d="M8 16h24l-2 18H10z" fill="${C.blue}" stroke="${C.black}" stroke-width="1.1"/>`+brick(10,12,6,4,C.red,1)+brick(17,10,6,6,C.yellow,1)+brick(24,12,6,4,C.white,1)+txt(20,30,'90s',8),
  ship:()=>`<path d="M7 26h26l-4 7H11z" fill="${C.brown}" stroke="${C.black}" stroke-width="1.1"/><path d="M20 6v20" stroke="${C.brown}" stroke-width="1.6"/><path d="M21 7q9 7 0 16z" fill="${C.white}" stroke="${C.black}" stroke-width=".9"/><path d="M19 9q-7 5 0 12z" fill="${C.white}" stroke="${C.black}" stroke-width=".9"/>`,
  tower:()=>brick(11,16,18,18,C.gray,3)+`<rect x="17" y="25" width="6" height="9" rx="3" fill="${C.black}"/>`,
  flag:()=>`<path d="M11 6v29" stroke="${C.black}" stroke-width="2"/><g stroke="${C.black}" stroke-width=".7">${[0,1,2,3].map(r=>[0,1,2,3].map(c=>`<rect x="${12+c*4.5}" y="${7+r*4}" width="4.5" height="4" fill="${(r+c)%2?C.black:C.white}"/>`).join('')).join('')}</g>`,
  six:()=>[0,1,2,3,4,5].map(i=>{const a=-Math.PI/2+i*Math.PI/3,x=20+11.5*Math.cos(a),y=20+11.5*Math.sin(a);return `<rect x="${(x-4.5).toFixed(1)}" y="${(y-4.5).toFixed(1)}" width="9" height="9" rx="2" fill="${[C.red,C.blue,C.green,C.dgray,C.white,C.brown][i]}" stroke="${C.black}" stroke-width=".9"/>`;}).join('')+txt(20,24,'6',11,C.yellow),
  smallsix:()=>[0,1,2,3,4,5].map(i=>brick(6+(i%3)*10,14+Math.floor(i/3)*12,8,7,[C.red,C.blue,C.green,C.tan,C.white,C.brown][i],1)).join('')
};
// medal frame by points: bronze 10, silver 25, gold 50, red 100
function frame(g){return g>=100?C.red:g>=50?'#C9A13B':g>=25?'#B4B6B8':'#B0701E';}
function art(motif,arg,g){
  const f=frame(g);
  return `<svg class="b5-art" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="19" fill="${f}" stroke="${C.black}" stroke-width="1.2"/><circle cx="20" cy="20" r="16.4" fill="${C.navy}" stroke="${sh(f,.7)}" stroke-width="1"/><g transform="translate(4 4) scale(.8)">${MOTIF[motif](arg)}</g></svg>`;
}

// ---------- helpers ----------
const ld=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}};
const isDemo=()=>{try{return localStorage.getItem('studDemo')==='true';}catch(e){return false;}};
const iso=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
function rootId(tid){let t=tid,n=0;while(typeof THEMES!=='undefined'&&THEMES[t]&&THEMES[t][1]!=null&&n<12){t=THEMES[t][1];n++;}return Number(t);}
function under(tid,top){let t=tid,n=0;while(t!=null&&n<12){if(Number(t)===top)return true;t=THEMES[t]?THEMES[t][1]:null;n++;}return false;}
const short=k=>String(k).replace(/-1$/,'');
const nm=k=>SETS[k]?`${short(k)} ${SETS[k][0]}`:short(k);
const ARTS={};
function mk(id,motif,arg,title,desc,g,progress,goal,winner,lore,extra){
  const a={id,icon:'',art:art(motif,arg,g),title,desc,g,unlocked:progress>=goal,progress:Math.min(progress,goal),goal,winner:winner||null,lore:lore||null,b5:true};
  ARTS[id]=a.art; // remembered for shared-collection pages (sharecoll.js), which show badge art without recomputing
  return Object.assign(a,extra||{});
}
function condOf(id){
  try{const e=window.StudCollEdit&&StudCollEdit.edits?StudCollEdit.edits():null;const r=e&&e.sets&&e.sets[id];if(r&&r.cond)return r.cond;}catch(e){}
  const m=ld('studMetaFile',null),c=m&&m.sets&&m.sets[id]&&m.sets[id].cond;
  if(c&&typeof c==='object'){const top=Object.entries(c).sort((a,b)=>b[1]-a[1])[0];return top?top[0]:null;}
  return typeof c==='string'?c:null;
}
// Restorer memory: a set seen as "Used, incomplete" that later passes the parts checklist (StudParts.isComplete).
function restorer(nums){
  const P=window.StudParts,o=ld(LS,null)||{};const st={v:1,inc:o.inc||{},res:o.res||{}};let ch=false;
  if(!isDemo()){
    for(const k of nums){
      const c=String(condOf(k)||'');let viaParts=null;
      try{viaParts=window.StudCollEdit&&StudCollEdit.usedCondFromParts?StudCollEdit.usedCondFromParts('set',k):null;}catch(e){}
      if((/incomplete/i.test(c)||/incomplete/i.test(viaParts||''))&&!st.inc[k]&&!st.res[k]){st.inc[k]=iso();ch=true;}
      let done=false;try{done=!!(P&&P.isComplete&&P.isComplete('set',k));}catch(e){}
      if(st.inc[k]&&done&&!st.res[k]){st.res[k]=iso();ch=true;}
    }
    if(ch)try{localStorage.setItem(LS,JSON.stringify(st));}catch(e){}
  }
  return Object.keys(st.res).filter(k=>nums.includes(k));
}
function builds(){
  let D=null;try{D=window.StudBuilds&&StudBuilds.get?StudBuilds.get():ld('studBuilds',null);}catch(e){}
  return (D&&Array.isArray(D.history))?D.history:[];
}
function daysBetween(a,b){const p=s=>{const [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d);};const x=(p(b)-p(a))/864e5;return isFinite(x)?Math.max(0,Math.round(x)):NaN;}

// ---------- StudScore (sets) ----------
function setAch(list){
  const have=new Set(list.map(s=>s.num));const nums=[...have];
  const own=k=>have.has(k);const cnt=arr=>arr.filter(own).length;
  const out=[];
  // Builder track
  const H=builds();const fin=H.filter(b=>b&&b.finish);
  const first=t=>fin.filter(b=>b.type===t).sort((a,b)=>String(a.finish).localeCompare(String(b.finish)))[0];
  const lblB=b=>b?`${b.set?short(b.set)+' ':''}${b.name||''}, finished ${b.finish}`.trim():null;
  const fr=first('Rebuilding'),fb=fin.filter(b=>b.type==='Out of bulk'||b.type==='Bulk build').sort((a,b)=>String(a.finish).localeCompare(String(b.finish)))[0],ff=first('Refurbishing');
  out.push(mk('b5_rebuild','rebuild',null,'Back Together','Finish your first rebuild (a Rebuilding build on the Building tab)',10,fr?1:0,1,lblB(fr)));
  out.push(mk('b5_bulk','bulk',null,'Bulk Sorter','Finish your first out of bulk build (an Out of bulk build on the Building tab)',10,fb?1:0,1,lblB(fb)));
  out.push(mk('b5_refurb','refurb',null,'Good as New','Finish your first refurbish (a Refurbishing build on the Building tab)',10,ff?1:0,1,lblB(ff)));
  [[5,10,'Weekend Builder'],[25,25,'Master Builder'],[100,50,'Build Machine']].forEach(([n,g,t])=>out.push(mk('b5_fin'+n,'count',String(n),t,`Finish ${n} builds on the Building tab`,g,fin.length,n,fin.length?`${fin.length} build${fin.length===1?'':'s'} finished`:null)));
  const fast=fin.filter(b=>{const s=SETS[b.set];const d=typeof b.days==='number'?b.days:daysBetween(b.start,b.finish);return s&&s[3]>=1000&&d<=7;}).sort((a,b)=>(SETS[b.set][3])-(SETS[a.set][3]))[0];
  out.push(mk('b5_week','week',null,'Speed Build','Finish a 1,000+ piece set within a week of starting it',25,fast?1:0,1,fast?`${nm(fast.set)}: ${SETS[fast.set][3].toLocaleString()} pcs in ${typeof fast.days==='number'?fast.days:daysBetween(fast.start,fast.finish)} days`:null));
  // Restorer
  const res=restorer(nums);
  out.push(mk('b5_restore','restore',null,'Restorer','Take a Used, incomplete set to Complete with its parts checklist',25,res.length?1:0,1,res.length?res.slice(0,3).map(nm).join(', ')+(res.length>3?` and ${res.length-3} more`:''):null));
  // Era collector
  const now=Math.floor(new Date().getFullYear()/10)*10,dec=[];for(let d=1970;d<=now;d+=10)dec.push(d);
  const got=new Set(list.map(s=>Math.floor(s.year/10)*10));const dh=dec.filter(d=>got.has(d));
  out.push(mk('b5_era','decades',null,'Era Collector',`Own a set from every decade, 1970s to the ${now}s`,100,dh.length,dec.length,dh.length?'Have: '+dh.map(d=>`${String(d).slice(2)}s`).join(', ')+(dh.length<dec.length?'. Missing: '+dec.filter(d=>!got.has(d)).map(d=>`${String(d).slice(2)}s`).join(', '):''):null));
  // Sealed vault
  let sealed=[];try{if(window.StudCollEdit&&StudCollEdit.isSealedItem)sealed=nums.filter(k=>StudCollEdit.isSealedItem('set',k));}catch(e){}
  out.push(mk('b5_sealed','vault',null,'Sealed Vault','Own 10 or more sealed sets',25,sealed.length,10,sealed.length?`${sealed.length} sealed set${sealed.length===1?'':'s'}`:null));
  // Remake Reunion (pairs whose sets are in the catalog)
  const live=REMAKES.filter(p=>p[0].concat(p[1]).every(k=>SETS[k]));const pend=REMAKES.filter(p=>!live.includes(p));
  const pairs=live.filter(p=>p[0].some(own)&&p[1].some(own));
  out.push(mk('b5_remake','pair',null,'Remake Reunion','Own a classic set and its modern remake: '+live.map(p=>p[2]).join('; ')+(pend.length?' (coming: '+pend.map(p=>p[2]).join('; ')+')':''),25,pairs.length?1:0,1,pairs.length?pairs.map(p=>p[2]).join('; '):null,LORE.remake));
  // Licensed to Build
  const lic=new Set();list.forEach(s=>{const r=rootId(SETS[s.num][2]);if(LICENSED.includes(r))lic.add(r);});
  out.push(mk('b5_licensed','star',null,'Licensed to Build','Own sets from 5 different licensed themes (Star Wars, Harry Potter, Marvel and more)',25,lic.size,5,lic.size?[...lic].map(r=>THEMES[r][0]).join(', '):null,LORE.licensed));
  // BIONICLE
  const tm=cnt(TOA_MATA),bo=cnt(BOHROK),rk=cnt(RAHKSHI);
  out.push(mk('b5_toamata','mask',C.red,'Toa Mata','Own all six 2001 Toa Mata: Pohatu, Onua, Gali, Tahu, Lewa and Kopaka',25,tm,6,tm?`${tm} of 6`:null,LORE.toamata));
  out.push(mk('b5_bohrok','swarm',null,'Bohrok Swarm','Own all six 2002 Bohrok: Pahrak, Nuhvok, Gahlok, Tahnok, Lehvak and Kohrak',50,bo,6,bo?`${bo} of 6`:null,LORE.toamata));
  out.push(mk('b5_rahkshi','mask',C.dgray,'Rahkshi Hunter','Own all six 2003 Rahkshi: Panrahk, Kurahk, Lerahk, Guurahk, Vorahk and Turahk',25,rk,6,rk?`${rk} of 6`:null,LORE.rahkshi));
  const best=T=>T.map(t=>({t,n:cnt(t.sets)})).sort((a,b)=>b.n-a.n)[0];
  const done=T=>T.filter(t=>t.sets.every(own));
  const t6=done(TEAMS),b6=best(TEAMS),s6=done(SMALL_TEAMS),bs=best(SMALL_TEAMS);
  out.push(mk('b5_six','six',null,'Team of Six','Own all six sets of any BIONICLE team (Toa Mata, Toa Nuva, Toa Metru, Bohrok, Rahkshi, Piraka, Barraki and more)',50,t6.length?6:b6.n,6,t6.length?t6.map(x=>x.t?x.t.name:x.name).join(', '):(b6.n?`Closest: ${b6.t.name}, ${b6.n} of 6`:null),LORE.six,{teams:t6.map(x=>x.name)}));
  out.push(mk('b5_six_small','smallsix',null,'Little Team of Six','Own all six small sets of a BIONICLE Matoran, Turaga, Agori, Glatorian or Protectors team',10,s6.length?6:bs.n,6,s6.length?s6.map(x=>x.name).join(', '):(bs.n?`Closest: ${bs.t.name}, ${bs.n} of 6`:null),LORE.six));
  // Rock Raiders
  const rr=list.filter(s=>rootId(SETS[s.num][2])===442),rw=cnt(RR_WAVE);
  out.push(mk('b5_rock','crystal',C.lime,'Rock Raider','Own any Rock Raiders set',10,rr.length?1:0,1,rr.length?rr.slice(0,3).map(s=>nm(s.num)).join(', '):null,LORE.rock));
  out.push(mk('b5_rockwave','crystal',C.yellow,'Full 1999 Wave','Own all eight 1999 Rock Raiders sets (4910 to 4990)',50,rw,8,rw?`${rw} of 8`:null,LORE.rock));
  // Space / Castle factions
  const fac=(F)=>{const s=new Set();list.forEach(x=>{const t=Number(SETS[x.num][2]);F.forEach(f=>{if(under(t,f))s.add(f);});});return [...s];};
  const sf=fac(SPACE_F),cf=fac(CASTLE_F);
  out.push(mk('b5_spacef','rocket',null,'Space Faction Pilot','Own sets from 3 classic Space factions (Classic Space, Blacktron I and II, Futuron, M:Tron, Ice Planet 2002, Spyrius, Unitron)',25,sf.length,3,sf.length?sf.map(t=>THEMES[t][0]).join(', '):null,LORE.spacef));
  out.push(mk('b5_castlef','banner',C.blue,'Castle Faction Banner','Own sets from 3 Castle factions (Lion Knights, Black Falcons, Black Knights, Forestmen, Wolfpack, Dragon Knights, Royal Knights)',25,cf.length,3,cf.length?cf.map(t=>THEMES[t][0]).join(', '):null,LORE.castlef));
  const fo=cf.filter(t=>t===194||t===203);
  out.push(mk('b5_forest','arrow',null,'Forest Outlaw','Own a Forestmen or Wolfpack set',10,fo.length?1:0,1,fo.length?fo.map(t=>THEMES[t][0]).join(', '):null,LORE.forest));
  // Lost themes
  const lt=new Set();list.forEach(s=>{const r=rootId(SETS[s.num][2]);if(LOST[r])lt.add(r);});
  out.push(mk('b5_lost','map',null,'Lost Theme Hunter','Own a set from a theme that ran 3 years or less (Time Cruisers, Znap, Galidor, Hidden Side and more)',25,lt.size?1:0,1,lt.size?[...lt].map(r=>LOST[r]).join(', '):null,LORE.lost));
  // Kaiju Class
  const kj=list.filter(s=>(SETS[s.num][3]||0)>=5000).sort((a,b)=>SETS[b.num][3]-SETS[a.num][3]);
  out.push(mk('b5_kaiju','kaiju',null,'Kaiju Class','Own a set with 5,000 or more pieces',50,kj.length?1:0,1,kj.length?`${nm(kj[0].num)}: ${SETS[kj[0].num][3].toLocaleString()} pcs`:null,LORE.kaiju));
  // Ideas, 90s bin, classic trinity, Pit Crew
  const ideas=list.filter(s=>rootId(SETS[s.num][2])===576);
  out.push(mk('b5_ideas','bulb',null,'Ideas Guy','Own a LEGO Ideas (or CUUSOO) set',10,ideas.length?1:0,1,ideas.length?ideas.slice(0,3).map(s=>nm(s.num)).join(', '):null,LORE.ideas));
  const nin=list.filter(s=>s.year>=1990&&s.year<=1999);
  out.push(mk('b5_bin','bin',null,'Big Brother\u2019s Bin','Own 5 or more sets from 1990 to 1999',25,nin.length,5,nin.length?`${nin.length} set${nin.length===1?'':'s'} from the 90s`:null,LORE.bin));
  [['b5_spacecadet','rocket',126,'Space Cadet','Space'],['b5_castlekid','tower',186,'Castle Kid','Castle'],['b5_pirate','ship',147,'Pirate\u2019s Life','Pirates']].forEach(([id,mo,top,t,th])=>{
    const L=list.filter(s=>s.year<2000&&under(Number(SETS[s.num][2]),top)).sort((a,b)=>a.year-b.year);
    out.push(mk(id,mo,null,t,`Own a ${th} set from before 2000`,10,L.length?1:0,1,L.length?`${nm(L[0].num)} (${L[0].year})`:null,LORE.trinity));});
  const sc=list.filter(s=>rootId(SETS[s.num][2])===601);
  out.push(mk('b5_pit','flag',null,'Pit Crew','Own a Speed Champions set',10,sc.length?1:0,1,sc.length?sc.slice(0,3).map(s=>nm(s.num)).join(', '):null,LORE.pit));
  out.forEach(a=>a.sys='SS');
  return out;
}

// ---------- FigScore: Fig Squad ----------
let CMF=null,BL2RB=null;
function cmfSeries(){
  if(CMF)return CMF;CMF=[];if(typeof THEMES==='undefined'||typeof SETS==='undefined'||typeof SETFIGS==='undefined')return CMF;
  const ser=Object.keys(THEMES).filter(t=>THEMES[t][1]==535);
  for(const sid of ser){const figs=new Set();for(const k in SETS){if(SETS[k][2]!=sid)continue;const f=SETFIGS[k];if(f&&f.length===1&&f[0][1]===1)figs.add(f[0][0]);}
    if(figs.size>=6)CMF.push({name:THEMES[sid][0],figs:[...figs]});}
  return CMF;
}
function rbId(id){ // BrickLink fig id -> Rebrickable fig-xxxxxx, via FIGIDS
  if(/^fig-/i.test(id))return id;
  if(!BL2RB){BL2RB={};if(typeof FIGIDS!=='undefined')for(const n in FIGIDS){const bl=String(FIGIDS[n]).split(',')[0];if(bl)BL2RB[bl.toLowerCase()]='fig-'+n;}}
  return BL2RB[String(id).toLowerCase()]||id;
}
function figAch(figs){
  const ids=Object.keys(figs||{});const th={};
  ids.forEach(k=>{const t=figs[k].theme||'Other';(th[t]=th[t]||new Set()).add(k);});
  const top=Object.entries(th).map(([t,s])=>[t,s.size]).sort((a,b)=>b[1]-a[1])[0];
  const have=new Set(ids.map(rbId));
  const full=cmfSeries().filter(s=>s.figs.every(f=>have.has(f)));
  const bestS=cmfSeries().map(s=>({s,n:s.figs.filter(f=>have.has(f)).length})).sort((a,b)=>b.n/b.s.figs.length-a.n/a.s.figs.length)[0];
  const n=top?top[1]:0,ok=n>=5||full.length>0;
  const win=full.length?`Full series: ${full.map(s=>s.name).join(', ')}`:(top?`${top[0]}: ${n} different figs`+(bestS&&bestS.n?`. Best series: ${bestS.s.name}, ${bestS.n} of ${bestS.s.figs.length}`:''):null);
  const a=mk('b5_figsquad','fig',null,'Fig Squad','Own 5 different minifigs from one theme, or a full Collectible Minifigures series',25,ok?5:Math.min(n,5),5,win);
  a.sys='FS';return [a];
}

// ---------- wrap app.js ----------
function wrap(){
  if(typeof compute!=='function'||compute._b5)return false;
  const _c=compute;
  compute=function(owned){const r=_c.apply(this,arguments);try{if(r&&r.list&&r.list.length)r.ach=r.ach.concat(setAch(r.list));}catch(e){console.error('ach5',e);}return r;};
  compute._b5=true;
  if(typeof computeFigs==='function'&&!computeFigs._b5){const _f=computeFigs;
    computeFigs=function(ex,owned){const r=_f.apply(this,arguments);try{if(r&&r.fach&&r.fach.length)r.fach=r.fach.concat(figAch(r.figs));}catch(e){console.error('ach5',e);}return r;};
    computeFigs._b5=true;}
  return true;
}
if(wrap()&&typeof render==='function'&&typeof owned!=='undefined'&&owned&&Object.keys(owned).length){try{render(owned);}catch(e){}}

// Builds and parts checklists change outside render(): refresh the board when you come back to the Score tab.
let lastSig='';
function sig(){try{const S=scores(typeof owned!=='undefined'?owned:{},typeof extras!=='undefined'?extras:null);return (S.ach||[]).concat(S.fach||[]).filter(a=>a.b5).map(a=>a.id+':'+a.progress+(a.unlocked?'u':'')).join('|');}catch(e){return '';}}
function maybeRefresh(){
  if(!/^#?(score)?$/.test(location.hash.replace(/^#/,'')))return;
  if(typeof owned==='undefined'||!owned||!Object.keys(owned).length)return;
  const s=sig();if(s&&s!==lastSig){const first=!lastSig;lastSig=s;if(!first&&typeof render==='function')try{render(owned);}catch(e){}}
}
window.addEventListener('hashchange',()=>setTimeout(maybeRefresh,30));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeRefresh();});
window.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{lastSig=sig();},0));

const css=document.createElement('style');
css.textContent=`.ach-medal .b5-art,.icon.medal .b5-art{width:100%;height:100%;display:block;position:relative;z-index:1}
.ach-ban-lore{margin:8px 0 0;font-size:14px;font-style:italic;color:#E9EAE7}`;
document.head.appendChild(css);

window.StudAch5={PIECE_OVERRIDES,LOST,TEAMS,SMALL_TEAMS,REMAKES,LICENSED,setAch,figAch,cmfSeries,art,artOf:id=>ARTS[id]||null};
})();
