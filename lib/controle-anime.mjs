// Mesures locales sur les pixels. Ces repères invitent à revoir une transition et ne jugent pas le geste.
import {largeur,hauteur,octets} from '../public/poses-anime.js';

function ecart(a,b){
  let somme=0;
  for(let i=0;i<octets;i++)somme+=Math.abs(a[i]-b[i]);
  return somme/octets;
}
export function verifierIntervalles(poses){
  const ecarts=poses.slice(1).map((b,i)=>ecart(poses[i],b));
  const mediane=ecarts.slice().sort((a,b)=>a-b)[Math.floor(ecarts.length/2)];
  const reperes=[];
  for(const [i,n] of ecarts.entries()){
    if(n>Math.max(1.5,mediane*1.95))reperes.push({indice:i+1,raison:'ecart'});
    else if(n<.08&&mediane>=.5)reperes.push({indice:i+1,raison:'arret'});
  }
  return {ecarts:ecarts.map(v=>Math.round(v*100)/100),reperes};
}

// Le décor est protégé hors du rectangle qui réunit les fortes variations des deux clés.
// Une marge laisse de la place au geste. Le passage au fond se fait sur douze pixels.
export function cadreMobile(depart,arrivee){
  let x0=largeur,y0=hauteur,x1=-1,y1=-1;
  for(let y=0,i=0;y<hauteur;y++)for(let x=0;x<largeur;x++,i+=3){
    if(Math.max(Math.abs(depart[i]-arrivee[i]),Math.abs(depart[i+1]-arrivee[i+1]),Math.abs(depart[i+2]-arrivee[i+2]))<28)continue;
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
  }
  if(x1<0)return null;
  const marge=12;
  x0=Math.max(0,x0-marge);y0=Math.max(0,y0-marge);
  x1=Math.min(largeur-1,x1+marge);y1=Math.min(hauteur-1,y1+marge);
  if((x1-x0+1)*(y1-y0+1)>.91*largeur*hauteur)return null;
  return {x0,y0,x1,y1};
}
export function protegerDecor(poses,zone){
  if(!zone)return poses;
  const debut=poses[0],fin=poses.at(-1),{x0,y0,x1,y1}=zone;
  return poses.map((pose,n)=>{
    if(!n||n===poses.length-1)return pose;
    const copie=Buffer.from(pose),t=n/(poses.length-1);
    for(let y=0,i=0;y<hauteur;y++)for(let x=0;x<largeur;x++,i+=3){
      const distance=Math.max(x0-x,x-x1,y0-y,y-y1);
      if(distance<=0)continue;
      const a=Math.min(1,distance/12),poids=a*a*(3-2*a);
      for(let j=i;j<i+3;j++){
        const fond=debut[j]+(fin[j]-debut[j])*t;
        copie[j]=Math.round(pose[j]+(fond-pose[j])*poids);
      }
    }
    return copie;
  });
}
