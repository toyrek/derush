// Une seule piste pour toutes les prises. Un accent commence exactement à
// l’échantillon indiqué dans le découpage. Les fins des sons traversent les coupes.
import {aleatoire,decoupage} from './partition.js';

const hz=48000,tour=2*Math.PI;
const note=n=>440*2**((n-69)/12);
const mesures=[
  [38,57,62,64,69],[34,53,60,62,65],[41,57,60,65,69],[36,55,60,64,67],
];
// Les reprises laissent passer plus d’air entre les notes, puis répondent
// une octave au-dessus. La fin de la phrase garde la place des sons de plans.
const motifs=[
  [2,4,0,1,3,2,1,4,3,1,0,4,2,3,4,2],
  [4,0,2,3,0,0,1,0,2,0,0,1,3,0,4,0],
  [2,1,3,0,4,3,1,0,1,4,3,0,2,0,0,0],
];

export function melangerSon(p,{images=decoupage(p).images}={}){
  const coupe=decoupage(p);
  if(!Number.isInteger(images)||images<1||images>coupe.images||images>90*p.fps)throw Error('Durée de son incorrecte.');
  const musique=p.musique!=='aucune'&&p.niveauMusique!==0;
  if(!musique&&coupe.prises.every(x=>x.son==='silence'||x.accent>=images||p.plans[x.i].niveauSon===0))return null;
  let niveau=(p.niveauMusique??100)/100;
  const n=Math.round(images*hz/p.fps),piste=new Float32Array(2*n);
  const temps=60/p.bpm,rythme=p.musique==='rythmee';
  function jouer(depart,duree,volume,pan,onde){
    const fin=Math.min(n,depart+Math.round(hz*duree));
    volume*=niveau;
    const g=volume*Math.sqrt((1-pan)*.5),d=volume*Math.sqrt((1+pan)*.5);
    for(let i=depart;i<fin;i++){
      const t=(i-depart)/hz;
      const v=onde(t)*Math.min(1,(duree-t)*85);
      piste[2*i]+=g*v;piste[2*i+1]+=d*v;
    }
  }
  function caisse(depart,force){
    jouer(depart,.4,force,0,t=>Math.sin(tour*(48*t+2.7*(1-Math.exp(-45*t))))*Math.exp(-14*t));
  }
  function corde(depart,frequence,duree,force,pan){
    const k=frequence*tour;
    jouer(depart,duree,force,pan,t=>{
      const v=t*k;
      const envoi=(1-Math.exp(-10*t))*Math.min(1,(duree-t)*2.5);
      return envoi*(Math.sin(v)+.52*Math.sin(1.004*v)+.19*Math.sin(2*v)+.07*Math.sin(3.008*v));
    });
  }
  function cloche(depart,frequence,force,pan){
    const k=frequence*tour;
    jouer(depart,1.58,force,pan,t=>{
      const bord=Math.exp(-9*t)*.34*Math.sin(2.012*k*t)+Math.exp(-18*t)*.13*Math.sin(4.09*k*t);
      return (Math.exp(-3.45*t)*Math.sin(k*t)+bord)*(1-Math.exp(-390*t));
    });
  }
  const bruit=germe=>{
    const hasard=aleatoire(germe);
    let lent=0,vif=0;
    return ()=>{
      const x=hasard()*2-1;
      lent+=.052*(x-lent);vif+=.45*(x-vif);
      return vif-lent;
    };
  };
  if(musique){
    const pas=temps*hz;
    for(let k=0;k*pas*.5<n;k++){
      const depart=Math.round(k*.5*pas),accord=mesures[Math.floor(k/8)%4];
      if(k%8===0){
        corde(depart,note(accord[0]),temps*4.25,.126,0);
        for(let i=1;i<=3;i++)corde(depart,note(accord[i]),temps*4.55,.041,i===2?.52:-.48);
      }
      const phrase=Math.floor(k/32)%motifs.length;
      const motif=motifs[phrase],indice=motif[k%motif.length];
      if(indice&&(rythme||k%8!==5)){
        const freq=note(accord[indice]+((rythme&&k%3===0)||(phrase===2&&k%8===0)?12:0));
        const cote=k%3===0?-.41:.45;
        cloche(depart,freq,k%4===0?.146:.084,cote);
        cloche(depart+Math.round(.75*pas),freq,.029,-cote);
      }
      if(rythme){
        if(k%2===0)caisse(depart,k%4===0?.26:.18);
        else{
          const blanc=bruit(k+91);
          jouer(depart,.18,.135,k%4===1?.4:-.4,t=>blanc()*Math.exp(-43*t));
        }
      }
    }
  }
  for(const x of coupe.prises){
    const d=x.echantillon;
    niveau=(p.plans[x.i].niveauSon??100)/100;
    if(d>=n||x.son==='silence'||!niveau)continue;
    const vent=bruit(p.graine+p.plans[x.i].variation);
    if(x.son==='declic'){
      jouer(d,.089,.51,-.08,t=>(vent()+Math.sin(7400*t)*.58)*Math.exp(-100*t));
      jouer(d+1296,.095,.34,.2,t=>vent()*Math.exp(-63*t));
      cloche(d,880,.077,.32);
    }else if(x.son==='pulse'){
      caisse(d,.46);cloche(d,587.33,.23,-.16);cloche(d+2880,880,.105,.34);
    }else if(x.son==='eclat'){
      jouer(d,1.33,.64,0,t=>Math.sin(tour*(41*t+4.9*(1-Math.exp(-75*t))))*Math.exp(-5*t));
      jouer(d,.89,.64,-.26,t=>vent()*(.65*Math.exp(-10*t)+.28*Math.exp(-5*t)));
      jouer(d+1050,.82,.39,.39,t=>vent()*Math.exp(-7*t));
      cloche(d+900,1174.66,.08,.51);
    }else if(x.son==='envol'){
      cloche(d,880,.16,.08);
      let air=0;
      jouer(d,.94,.32,-.37,t=>{
        air+=(.048+.21*t)*(vent()-air);
        return air*Math.sin(3.32*t)**2;
      });
      cloche(d+4320,1174.66,.117,.4);
    }
  }
  // Quelques réflexions courtes et croisées ouvrent l’espace derrière les notes.
  const retards=[.043,.071,.121,.192].map(x=>2*Math.round(hz*x));
  for(let i=retards.at(-1);i<piste.length;i+=2){
    piste[i]+=.17*piste[i-retards[1]+1]+.084*piste[i-retards[3]+1];
    piste[i+1]+=.14*piste[i-retards[0]]+.112*piste[i-retards[2]];
  }
  let crete=0;
  for(const v of piste)crete=Math.max(crete,Math.abs(v));
  const gain=Math.min(1.48,.8/Math.max(.001,crete)),b=new Int16Array(2*n);
  for(let i=0;i<n;i++){
    const f=32767*gain*Math.min(1,(n-i-1)/((musique?.33:.025)*hz),i/114);
    b[2*i]=Math.round(piste[2*i]*f);
    b[2*i+1]=Math.round(piste[2*i+1]*f);
  }
  return b;
}

// Un plan isolé garde la musique à sa place et les résonances du plan d’avant.
// La fenêtre et l’export coupent le même tableau d’échantillons stéréo.
export function extraitSon(p,indice,images){
  const prise=decoupage(p).prises[indice];
  const n=images??prise?.images;
  if(!prise||!Number.isInteger(n)||n<1||n>prise.images)throw Error('Choisis un extrait du plan.');
  const son=melangerSon(p);
  if(!son)return null;
  const borne=i=>2*Math.round(i*hz/p.fps);
  const piste=son.slice(borne(prise.debut),borne(prise.debut+n));
  return piste.some(v=>v!==0)?piste:null;
}
