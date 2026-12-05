// qr.js: a small QR Code encoder for StudScore share links (byte mode, error correction L or M, versions 1-40).
// Written for StudScore (no library, no network calls), following the QR Code spec (ISO/IEC 18004) and the
// well-known structure of Project Nayuki's MIT-licensed qrcodegen. API: StudQR.encode(text,{maxVersion}) ->
// {size, version, ecl, get(x,y)} or null when the text does not fit; StudQR.toCanvas(qr, canvas, scale, margin).
(function(){
'use strict';
const ECC=[ // codewords per block, [L, M][version]
 [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
 [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28]];
const BLK=[ // error-correction blocks, [L, M][version]
 [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
 [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49]];
const FMT={L:1,M:0},IDX={L:0,M:1};
const rawModules=v=>{let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;};
const dataCodewords=(v,e)=>Math.floor(rawModules(v)/8)-ECC[IDX[e]][v]*BLK[IDX[e]][v];
function gmul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x;}return z&255;}
function rsDivisor(deg){const r=new Array(deg).fill(0);r[deg-1]=1;let root=1;
  for(let i=0;i<deg;i++){for(let j=0;j<deg;j++){r[j]=gmul(r[j],root);if(j+1<deg)r[j]^=r[j+1];}root=gmul(root,2);}return r;}
function rsRemainder(data,div){const r=div.map(()=>0);for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>{r[i]^=gmul(c,f);});}return r;}
function utf8(s){return Array.from(new TextEncoder().encode(String(s)));}
function alignPos(v){if(v===1)return [];const n=Math.floor(v/7)+2,step=v===32?26:Math.ceil((v*4+4)/(n*2-2))*2,r=[6];
  for(let p=v*4+17-7;r.length<n;p-=step)r.splice(1,0,p);return r;}
function encode(text,opt){
  opt=opt||{};const bytes=utf8(text),maxV=Math.min(40,opt.maxVersion||40);
  let ver=0,ecl='M';
  for(const e of ['M','L']){for(let v=1;v<=maxV;v++){const cap=dataCodewords(v,e)*8,need=4+(v<=9?8:16)+bytes.length*8;if(need<=cap){ver=v;ecl=e;break;}}if(ver)break;}
  if(!ver)return null;
  // data bits
  const bits=[];const put=(val,n)=>{for(let i=n-1;i>=0;i--)bits.push((val>>>i)&1);};
  put(4,4);put(bytes.length,ver<=9?8:16);bytes.forEach(b=>put(b,8));
  const cap=dataCodewords(ver,ecl)*8;put(0,Math.min(4,cap-bits.length));put(0,(8-bits.length%8)%8);
  for(let p=0xEC;bits.length<cap;p^=0xEC^0x11)put(p,8);
  const data=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=(b<<1)|bits[i+j];data.push(b);}
  // error correction + interleave
  const nb=BLK[IDX[ecl]][ver],el=ECC[IDX[ecl]][ver],raw=Math.floor(rawModules(ver)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb);
  const div=rsDivisor(el),blocks=[];
  for(let i=0,k=0;i<nb;i++){const d=data.slice(k,k+shortLen-el+(i<nShort?0:1));k+=d.length;const e=rsRemainder(d,div);if(i<nShort)d.push(0);blocks.push(d.concat(e));}
  const all=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-el||j>=nShort)all.push(b[i]);});
  // matrix
  const size=ver*4+17,M=[],F=[];for(let y=0;y<size;y++){M.push(new Array(size).fill(false));F.push(new Array(size).fill(false));}
  const set=(x,y,d)=>{M[y][x]=d;F[y][x]=true;};
  for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  [[3,3],[size-4,3],[3,size-4]].forEach(([cx,cy])=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size)set(x,y,d!==2&&d!==4);}});
  const ap=alignPos(ver),na=ap.length;
  for(let i=0;i<na;i++)for(let j=0;j<na;j++){if((i===0&&j===0)||(i===0&&j===na-1)||(i===na-1&&j===0))continue;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(ap[i]+dx,ap[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);}
  const fmt=mask=>{const d=FMT[ecl]<<3|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);const b=((d<<10)|r)^0x5412,g=i=>((b>>>i)&1)===1;
    for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
    for(let i=0;i<8;i++)set(size-1-i,8,g(i));for(let i=8;i<15;i++)set(8,size-15+i,g(i));set(8,size-8,true);};
  fmt(0);
  if(ver>=7){let r=ver;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const b=ver<<12|r;
    for(let i=0;i<18;i++){const bit=((b>>>i)&1)===1,a=size-11+i%3,c=Math.floor(i/3);set(a,c,bit);set(c,a,bit);}}
  let i=0;
  for(let right=size-1;right>=1;right-=2){if(right===6)right=5;
    for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
      if(!F[y][x]&&i<all.length*8){M[y][x]=((all[i>>>3]>>>(7-(i&7)))&1)===1;i++;}}}
  const inv=(m,x,y)=>{switch(m){case 0:return (x+y)%2===0;case 1:return y%2===0;case 2:return x%3===0;case 3:return (x+y)%3===0;
    case 4:return (Math.floor(x/3)+Math.floor(y/2))%2===0;case 5:return x*y%2+x*y%3===0;case 6:return (x*y%2+x*y%3)%2===0;default:return ((x+y)%2+x*y%3)%2===0;}};
  const apply=m=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!F[y][x]&&inv(m,x,y))M[y][x]=!M[y][x];};
  const penalty=()=>{let p=0,dark=0;
    for(let a=0;a<2;a++)for(let u=0;u<size;u++){let run=1;for(let v=1;v<size;v++){const c=a?M[v][u]:M[u][v],q=a?M[v-1][u]:M[u][v-1];
      if(c===q){run++;if(run===5)p+=3;else if(run>5)p++;}else run=1;}}
    for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const c=M[y][x];if(c===M[y][x+1]&&c===M[y+1][x]&&c===M[y+1][x+1])p+=3;}
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(M[y][x])dark++;
    return p+Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;};
  let best=0,bp=Infinity;for(let m=0;m<8;m++){apply(m);fmt(m);const s=penalty();if(s<bp){bp=s;best=m;}apply(m);}
  apply(best);fmt(best);
  return {size,version:ver,ecl,mask:best,get:(x,y)=>x>=0&&y>=0&&x<size&&y<size&&M[y][x]};
}
function toCanvas(qr,cv,scale,margin){margin=margin==null?4:margin;scale=scale||4;const n=(qr.size+margin*2)*scale;cv.width=n;cv.height=n;
  const g=cv.getContext('2d');g.fillStyle='#FFFFFF';g.fillRect(0,0,n,n);g.fillStyle='#05131D';
  for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.get(x,y))g.fillRect((x+margin)*scale,(y+margin)*scale,scale,scale);return cv;}
const api={encode,toCanvas};
if(typeof window!=='undefined')window.StudQR=api;if(typeof module!=='undefined')module.exports=api;
})();
