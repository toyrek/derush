// Une balade imaginaire, entièrement dessinée pour Dérush
const c=document.querySelector('canvas'),g=c.getContext('2d',{alpha:false}), W=1280,H=720;
const PI=Math.PI, tour=PI*2, sin=Math.sin,cos=Math.cos,lim=x=>Math.min(1,Math.max(0,x)), cub=x=>1-(1-lim(x))**3, doux=x=>lim(x)**2*(3-2*lim(x)),rnd=i=>{const z=sin((i+137)*1321.097)*213259.341;return z-Math.floor(z)};
const blanc='#fff4d9',rouge='#ff473c', encre='#092e42',vert='#0a615d',nuit='#102842';
const rect=(x,y,w,h,k,r=0)=>{g.fillStyle=k;if(r){g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}else g.fillRect(x,y,w,h)};
function forme(k,...pts){g.fillStyle=k;g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();g.fill()}
function rond(x,y,r,k,ry=r){g.beginPath();g.ellipse(x,y,r,ry,0,0,tour);g.fillStyle=k;g.fill()}
function ligne(k,l,...pts){g.beginPath();g.strokeStyle=k;g.lineWidth=l;g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.stroke()}
function courbe(k,l,...pts){g.beginPath();g.strokeStyle=k;g.lineWidth=l;g.moveTo(...pts.slice(0,2));g.bezierCurveTo(...pts.slice(2));g.stroke()}
function texte(t,x,y,tai,font,k,align='left',espace=0){g.save();g.fillStyle=k;g.font=tai+'px '+font;g.letterSpacing=espace+'px';g.textAlign=align;g.fillText(t,x,y);g.restore()}
function repere(x,y,z,f,rot=0){g.save();g.translate(x,y);g.scale(z,z);if(rot)g.rotate(rot);f();g.restore()}
function masque(x,y,w,h,r,fn){g.save();g.beginPath();g.roundRect(x,y,w,h,r);g.clip();fn();g.restore()}
function degrade(y,z,...cl){const d=g.createLinearGradient(0,y,0,z);cl.forEach((v,i)=>d.addColorStop(i/(cl.length-1),v));return d}
function lueur(x,y,r,k){let d=g.createRadialGradient(x,y,0,x,y,r);d.addColorStop(0,k);d.addColorStop(1,k.slice(0,7)+'00');rond(x,y,r,d)}
const JAPON='"Yu Gothic","Meiryo","Noto Sans CJK JP",sans-serif';
const papier=document.createElement('canvas');papier.width=500;papier.height=500;
const ctx=papier.getContext('2d'), pix=ctx.createImageData(500,500);
for(let z=0;z<pix.data.length;z+=4){pix.data[z]=pix.data[z+1]=pix.data[z+2]=Math.round(rnd(z)*255);pix.data[z+3]=32}ctx.putImageData(pix,0,0);
function grain(){g.save();g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation="overlay";rect(0,0,1920,1080,g.createPattern(papier,'repeat'));g.restore()}
function oiseau(x,y,s,t,k=encre){
 repere(x,y,s,()=>{let z=sin(t*5)*5-7;courbe(k,2.4,-20,z-4,-10,z*.8,-6,-6,0,0);courbe(k,2.4,0,0,7,-7,14,z-5,24,z-2)},sin(t*1.6)*.18)
}
function ciel(t,h=390,fin=false,sx=925,sy=262,r=157){
 rect(-160,-160,1630,h+200,fin?degrade(0,h,'#233c76','#876998','#e38084','#ffb478','#ffd785'):degrade(0,h,'#057faa','#43bcd2','#91dfdf','#f3e5b3'));
 lueur(sx,sy,r*2.7,fin?'#ff8b5788':'#ffe6ad7d');
 rond(sx,sy,r,fin?'#ffed9f':'#fc5238');
 for(let i=0;i<20;i++){
  const x=-330+(rnd(i*72+194)*1690+t*9)%1700,y=rnd(620+i)*h*.86+20,s=30+135*rnd(i+2092);
  const k=fin?(i%4?'#ffc4985c':'#d99ebb65'):i%4?'#fff5d982':'#ffedd285';
  rect(x,y,s*1.32,2.5,k,1.2);
  if(i%3===0)rect(x+s*.4,y+11,s*.63,1.7,k,1.2);
  if(i%3===2){
   rond(x+.23*s,y,s*.2,k,3+s*.085);
   rond(x+s*.49,y-3,s*.36,k,4+s*.11);
   rond(x+.83*s,y,s*.18,k,s*.06);
  }
 }
}
function fuji(x,y,s,k='#166587',neige='#fff0cc',base='#244f6b'){
 repere(x,y,s,()=>{
  forme(k,-468,264,-287,193,-216,157,-175,128,-123,91,-78,51,-42,5,-27,4,-21,0,-12,4,0,1,13,5,24,1,40,4,54,23,85,58,136,97,186,131,259,173,330,210,468,264);
  forme(base,-24,14,-99,121,-76,110,-136,184,-82,139,-135,224,145,228,70,152,132,174,70,112,29,55,43,86,0,28);
  forme(neige,-166,122,-122,89,-72,45,-42,5,-29,5,-22,0,-10,5,0,1,13,5,24,1,40,4,56,25,83,56,106,73,137,99,63,59,96,98,36,51,48,74,25,50,53,111,8,66,2,42,-8,57,-4,88,-22,61,-42,91,-30,54,-66,90,-58,66,-108,113,-79,74);
  forme('#497d966b',-25,10,-55,57,-15,34,4,19,18,40,21,26,31,32,28,13,7,17,0,11);
  for(let i=0;i<18;i++){
   let x=(rnd(i+789)-.5)*200;
   let y=110+rnd(i+543)*45;
   ligne('#ffdbc028',2,x,y,x*1.58,y+59);
  }
 })
}
function cote(t,h,k,sx=0,haut=35){
 for(let p=0;p<2;p++){
  let a=[-220,h+12];
  for(let i=-5;i<72;i++){
   let x=i*24-sx;
   let y=h-5-haut*(.21+sin(i*.144+p)**2*.27+sin(i*.26+p)*.28+.17*rnd(i+211*p));
   a.push(x,y);
  } a.push(1550,h+12);
  forme(k[p],...a)
 }
}
function mer(t,h=390,fin=false,sx=920){
 rect(-100,h,1580,900-h,fin?degrade(h,720,'#f89d68','#a66a82','#534d7b','#153557'):degrade(h,720,'#6dd5cf','#12abb9','#006f99','#024768'));
 rect(-80,h,1440,2.7,fin?'#ffe9a8':'#ffe9bf');
 for(let i=1;i<930;i++){
  const z=rnd(i*3),x=(rnd(i*3+1)*1590+t*(3+z*13))%1590-155,y=h+5+z**1.67*(810-h)+1.2*sin(2*t+i);
  const ell=(.3+z)*(3+rnd(i*3+2)*52)*(.78+.18*cos(t*3+i));
  const reflet=Math.abs(x-sx)<(80+z*260)*rnd(i+302);
  let k=reflet?(i%3===0?'#fffbd9fc':'#ffecb6af'):i%3===1?(fin?'#452e6480':'#00507159'):(fin?'#f9c39665':'#c6fff370');
  rect(x,y,ell,.7+z*1.6,k);
  if(reflet&&sin(t*5+i*30)>.82){
   let a=sin(t*5+i*30)**14*(2+z*8);
   forme(blanc,x,y-a*1.5,x+a*.22,y-a*.18,x+a,y,x+a*.2,y+a*.25,x,y+a*1.5,x-a*.21,y+a*.24,x-a,y,x-a*.3,y-a*.21)
  }
 }
}
function bateau(x,y,s,t,fin=false){
 repere(x,y+sin(t*2)*2,s,()=>{
  forme(encre,-40,0,48,0,29,10,-26,10);
  forme(fin?'#ffb17a':'#fff9e4',-1,-85,-34,-6,-1,-6);
  forme(fin?'#fe8156':'#f55a3c',4,-73,4,-6,36,-6);
  rect(-1,-93,2,93,encre);
  forme(rouge,-2,-92,-2,-83,-17,-89);
  rect(-28,15,66,1.7,'#fffada');
 },sin(t*1.6)*.044)
}
function poteau(x,y,z,k=encre){
 repere(x,y,z,()=>{
  rect(-6,-18,12,651,k); rect(-52,10,104,5,k);rect(-42,45,84,5,k);
  for(let dx of [-47,-20,22,47]){
   rect(dx-2,-2,4,17,k);rect(dx-5,-4,10,7,k,2);
  }
  rect(4,74,27,51,k,5);rect(6,76,6,45,'#ffb36465');rect(-37,76,25,35,k,5);
  ligne(k,2,-45,13,0,45,45,13);ligne(k,3,33,45,0,78,-33,45);
 })
}
function feuilles(x,y,s,k,t,graine){
 repere(x,y,s,()=>{
 for(let j=0;j<39;j++){
  const a=rnd(3*j+graine)*tour,r=rnd(3*j+graine+1)*70;const dx=cos(a)*r,dy=sin(a)*r*.69;
  rond(dx,dy,13+rnd(3*j+graine+2)*20,k);
  for(let m=0;m<3;m++){
   let e=3*j+m+822;
   repere(dx+29*cos(e),dy+29*sin(e),1,()=>{forme(k,-10,0,-5,-4,15,0,-1,5)},e+.16*sin(2*t+j))
  }
 }
 })
}
function pin(x,y,s,k,t){
 repere(x,y,s,()=>{
  forme(k,0,10,7,-84,18,-116,15,-160,21,-115,13,-84,13,10);
  for(let i=0;i<4;i++){let dx=[-43,60,-26,21][i];let dy=-88-24*i;
  ligne(k,6,12,dy+29,dx/2,dy+9,dx,dy);
  repere(dx,dy,1,()=>{g.scale(1,.48);feuilles(0,0,.7-i*.06,k,t,i+280)})}
 })
}
function rochers(t,h,k,dx){
 for(let i=0;i<47;i++){
  let x=i*36-200-dx,y=h+24*sin(i*.38)+rnd(i)*32;
  forme(k,x-60,y+52,x-25,y+1,x+13,y-17,x+56,y+33,x+80,820,x-70,820)
 }
}
function cables(x0,y0,dx,dy,chute,e,k){
 for(let l of [0,11,45]){
  courbe(k,e,x0,y0+l,x0+dx*.33,y0+l+chute,x0+dx*.66,y0+l+dy+chute,x0+dx,y0+l+dy)
 }
}
function etoile(x,y,s,k){repere(x,y,s,()=>{forme(k,0,-1,.21,-.24,.8,0,.2,.22,0,1,-.23,.22,-.8,0,-.2,-.26)})}
function poussiere(t){
 for(let i=0;i<70;i++){let x=rnd(i+452)*W+18*cos(t*1.4+i),y=(rnd(i*3+230)*1000+1000-16*t)%900;
 rond(x,y,.5+rnd(i)*1.5,'#fffde670')}
}
