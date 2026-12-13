// Une musique et un décor sonore écrits pour « Japon en train ». Aucun échantillon externe.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const rep=path.resolve(process.argv[2]||path.dirname(fileURLToPath(import.meta.url)));
const hz=48000, taille=hz*16, tour=Math.PI*2;
const {sin,cos,exp,min,max,tanh,abs,round}=Math;
const piste=()=>[new Float64Array(taille),new Float64Array(taille)];
const air=piste(), notes=piste(), ambiance=piste();
let graine=5356;
const alea=()=>{graine=(Math.imul(graine,1664525)+1013904223)>>>0;return graine/2147483648-1};
const hauteur=n=>440*2**((n-69)/12);
function jouer(cible,start,duree,volume,pan,signal){
 const deb=round(start*hz),n=round(duree*hz),g=cos((1+pan)*Math.PI*.25)*volume,d=sin((1+pan)*Math.PI*.25)*volume;
 for(let j=0;j<n&&deb+j<taille;j++){
  const t=j/hz,y=signal(t,j)*min(1,(n-j)/240,j/55);
  const i=deb+j;
  if(i>=0){cible[0][i]+=y*g;cible[1][i]+=y*d}
 }
}
function cloche(piste,debut,niveau,note,pan,facteur=1){
 const f=tour*hauteur(note);
 jouer(piste,debut,1.56*facteur,niveau,pan,(s)=>{
  const t=f*s,r=s/facteur;
  return (1-exp(-680*r))*(sin(t+.6*sin(2*t)*exp(-9*r))*.83*exp(-4.4*r)+sin(2.013*t)*.4*exp(-7.1*r)+sin(3.005*t)*.12*exp(-18*r)+sin(5.3*t)*.11*exp(-29*r)+alea()*.06*exp(-148*r))
 })
}
function percussion(debut,v){
 jouer(air,debut,.43,v,0,t=>tanh(1.47*sin(tour*(48*t+1.93*(1-exp(-39*t))))*exp(-10*t))+.31*alea()*exp(-277*t))
}
function balai(debut,v,duree,pan){
 let avant=0;
 jouer(air,debut,duree,v,pan,t=>{const a=alea(),y=a-avant;avant=a;return y*.60*exp(-7*t/duree)})
}
function frappe(debut,v){
 for(let a of [0,.013,.028]){
  let z=0;
  jouer(air,debut+a,.17,v,a*7,t=>{z=z*.56+alea()*.44;return (z+.12*sin(2*Math.PI*180*t))*exp(-33*t)})
 }
}
function basse(debut,dt,note,v){
 const f=tour*hauteur(note);
 jouer(air,debut,dt,v,0,s=>{const t=f*s;return (.92*sin(t-.13*sin(2*t))+.21*sin(2*t)+.06*sin(3*t))*min(1,30*s,16*(dt-s))*exp(-1.5*s)})
}
const accords=[[38,54,57,61,64],[37,52,56,59,64],[35,50,54,57,61],[33,49,52,56,59],[38,54,57,61,64],[37,52,56,59,64],[35,50,54,59,61],[33,49,52,56,61]];
for(let j=0;j<accords.length;j++){
 const [fond,...a]=accords[j],t=j*2;
 a.forEach((note,i)=>{
  let f=tour*hauteur(note);
  jouer(notes,t+.01*i,2.4,.122,.39*(i%2?1:-1),s=>(sin(f*s+.62*sin(2*f*s)*exp(-7*s))+.4*sin(f*s*1.003)+.31*sin(.5*f*s))*(1-exp(-54*s))*exp(-1.43*s));
  if(j<7)jouer(notes,t+1.25+i*.013,.48,.074,.38*cos(i*2),s=>sin(f*s+.59*sin(2*f*s)*exp(-4*s))*(1-exp(-72*s))*exp(-4.4*s))
 });
 percussion(t,.66);basse(t+.026,.74,fond,.31);
 if(j===7)continue;
 percussion(t+.773,.44);if(j>1)percussion(t+1.25,.57);
 basse(t+.78,.38,fond+12,.21);basse(t+1.26,.45,fond+7,.20);if(j%2)basse(t+1.773,.196,accords[j+1][0]+12,.175);
 frappe(t+.507,.245);frappe(t+1.52,.244);
 for(let k=0;k<8;k++){balai(t+k*.25+.021*(k%2),k%2?.103:.068,k%2?.134:.093,.48*cos(k*2))}
 if(j===1||j===3||j===5){balai(t+1.878,.08,.08,-.28);frappe(t+1.762,.09)}
}
for(const [d,n,v] of [[0,78,.31],[.267,81,.26],[.767,85,.27],[1.27,83,.19],[1.76,81,.26],[2,76,.32],[2.28,73,.24],[2.79,76,.25],[3.5,73,.17],[4,78,.31],[4.26,76,.22],[4.76,73,.23],[5.27,71,.17],[5.73,73,.19],[6,69,.31],[6.76,73,.27],[7.28,76,.24],[7.832,81,.21],[8,85,.31],[8.26,83,.242],[8.77,81,.27],[9.28,78,.22],[9.52,76,.21],[10,73,.32],[10.272,76,.21],[10.78,81,.27],[11.52,83,.26],[12,85,.29],[12.25,83,.28],[12.77,81,.24],[13.27,78,.22],[13.76,76,.21],[14,81,.34],[14.07,73,.18],[14.12,88,.19]]){
 cloche(notes,d,v,n,.3*cos(5*d),d>=14?1.6:1);
 cloche(notes,d+.374,v*.145,n,-.49*cos(5*d))
}
// Un petit espace stéréo pour les notes, sans retarder la pulsation.
for(let canal=0;canal<2;canal++){
 const b=notes[canal];
 for(let delai of [.079,.149,.213,.331]){
  const pas=round((delai+canal*.016)*hz);
  for(let i=pas;i<b.length;i++)b[i]+=b[i-pas]*.087
 }
 for(let i=0;i<taille;i++)air[canal][i]+=b[i]
}
// Ressac, passages de panneaux, tintements et rythme des bogies.
for(const pan of [-.67,.67]){
 let l=0,m=0;
 jouer(ambiance,0,16,.146,pan,t=>{
  const z=alea();l=.88*l+.12*z;m=.985*m+.015*z;return (l-m*.44)*(.81+.3*sin(t*2.7+pan))*(t>4&&t<12?.44:1)
 })
}
for(let t of [3,5,9,12]){
 for(const i of [1,-1]){
  let l=0,m=0;
  jouer(ambiance,t-.33+.05*i,.66,.67,.59*i,s=>{
   const z=alea(),r=sin(s*Math.PI/.66);l=.94*l+.06*z;m=m*.993+z*.007;
   return (l-m)*r**3+.2*sin(tour*(136*s-78*s*s))*r**7
  })
 }
}
for(let k=0;k<7;k++)cloche(ambiance,5.08+.308*k,.13,k%2?86:85,-.56,.52);
for(let k=0;k<6;k++){
 let t=5.61+.426*k;
 for(const d of [0,.118]){
  let l=0;
  jouer(ambiance,t+d,.125,.23,(k-3)*.2,s=>{l=.77*l+.23*alea();return (.61*sin(s*tour*104)+.73*l)*exp(-46*s)})
 }
}
for(let pan of [-.67,.67]){
 let l=0;
 jouer(ambiance,5.16+(pan+1)*.18,2.86,.8,pan,s=>{l=.99*l+.01*alea();return (l+.1*sin(tour*s*(103-s*2)))*sin(s*Math.PI/2.86)**1.5})
}
function sauver(nom,stereo,gain){
 const pcm=Buffer.alloc(taille*4+44);pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);
 pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(2,22);pcm.writeUInt32LE(hz,24);pcm.writeUInt32LE(hz*4,28);
 pcm.writeUInt16LE(4,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(taille*4,40);
 for(let i=0;i<taille;i++){
  const v=min(1,i/64,(taille-i)/(hz*.49));
  for(let c=0;c<2;c++)pcm.writeInt16LE(round(31498*tanh(stereo[c][i]*gain)*v),44+4*i+c*2)
 }
 fs.writeFileSync(path.join(rep,nom+'.wav'),pcm)
}
sauver('musique',air,1.08);sauver('ambiance',ambiance,1)
