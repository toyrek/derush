// Projection locale du trajet. Seuls les contours projetés, les légendes et les
// étapes relatives sont rangés dans la timeline, sans les coordonnées GPS.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {lirePrise} from './drive-medias.mjs';
import {rushDuProjet,nouvelId,sequence,borner} from './commun.mjs';
import {phrase,liste} from './avis-realisation.mjs';
import {fichierLocal,verifierDepart,signatureMontage,reponseVideo,empreinte} from './cahier-realisation.mjs';
import {nouvelleVideoPreparee} from './sequences.mjs';

let littoral;
function terres(){
  if(!littoral)littoral=JSON.parse(gunzipSync(fs.readFileSync(new URL('./terres.json.gz',import.meta.url)))).map(d=>{
    let x=0,y=0;
    const points=[];
    for(let i=0;i<d.length;i+=2){x+=d[i];y+=d[i+1];points.push([x/1000,y/1000]);}
    return points;
  });
  return littoral;
}
function valider(d){
  if(!Array.isArray(d)||d.length<2||d.length>30)throw Error('Indique de deux à trente étapes.');
  return d.map(p=>{
    if(!phrase(p?.nom,45)||!Number.isFinite(p.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lon)||Math.abs(p.lon)>180)
      throw Error('Vérifie le nom, la latitude et la longitude de chaque étape.');
    return {nom:phrase(p.nom,45),lat:p.lat,lon:p.lon};
  });
}
function decouper(points,axe,limite,vers){
  const garde=[];
  let a=points.at(-1);
  for(const b of points){
    const avant=vers*a[axe]>=vers*limite,apres=vers*b[axe]>=vers*limite;
    if(avant!==apres){
      const f=(limite-a[axe])/(b[axe]-a[axe]);
      garde.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);
    }
    if(apres)garde.push(b);
    a=b;
  }
  return garde;
}

export function tracerCarte(lieux,format){
  const etapes=valider(lieux);
  for(let k=1;k<etapes.length;k++)etapes[k].lon+=360*Math.round((etapes[k-1].lon-etapes[k].lon)/360);
  const x=etapes.map(p=>p.lon),y=etapes.map(p=>p.lat);
  const latitude=(Math.max(...y)+Math.min(...y))*.5,longitude=(Math.max(...x)+Math.min(...x))*.5;
  const cos=Math.max(.16,Math.cos(latitude*Math.PI/180));
  const rapport=borner(format.largeur/format.hauteur,.25,4);
  const l=Math.max(.18,(Math.max(...x)-Math.min(...x))*cos/.7,(Math.max(...y)-Math.min(...y))*rapport/.55);
  const h=l/rapport;
  const projeter=(lon,lat)=>[5000+10000*(lon-longitude)*cos/l,4950-10000*(lat-latitude)/h];
  const points=etapes.map(p=>{const [u,v]=projeter(p.lon,p.lat);return {nom:p.nom,x:Math.round(u),y:Math.round(v)};});
  if(points.every(p=>p.x===points[0].x&&p.y===points[0].y))throw Error('Choisis au moins deux lieux distincts.');
  const continents=[];
  const centre=360*Math.round(longitude/360);
  for(const decalage of [centre,centre-360,centre+360]){
    for(const anneau of terres()){
      let polygone=anneau.map(([lon,lat])=>projeter(lon+decalage,lat));
      for(const [axe,seuil,vers] of [[0,0,1],[0,10000,-1],[1,0,1],[1,10000,-1]]){
        polygone=decouper(polygone,axe,seuil,vers);
        if(polygone.length<3)break;
      }
      if(polygone.length>=3)continents.push(polygone);
    }
  }
  // Limite la taille de l'effet, même pour un vol intercontinental.
  let pas=6,terresProjetees,total;
  do{
    total=0;
    terresProjetees=continents.map(p=>{
      const ligne=[];
      for(const [x,y] of p){
        if(!ligne.length||Math.hypot(x-ligne.at(-2),y-ligne.at(-1))>=pas)ligne.push(Math.round(x),Math.round(y));
      }
      total+=ligne.length;
      return ligne;
    }).filter(p=>p.length>=6);
    pas*=1.6;
  }while(total>20000);
  return {points,terres:terresProjetees};
}

async function localiser(P,a,prog,signal){
  const lot=P.d.medias.filter(m=>rushDuProjet(P.d,m)&&liste(a.medias).includes(m.id));
  if(!lot.length||lot.length>500)throw Error('Choisis entre 1 et 500 vidéos.');
  const points=[];
  let absents=0;
  for(const [i,m] of lot.entries()){
    signal.throwIfAborted();
    try{
      const meta=await lirePrise(fichierLocal(m).chemin,'video');
      if(meta?.g){
        const [lat,lon]=meta.g.split(',').map(Number);
        points.push({lat,lon,media:m.id,video:m.nom,instant:meta.i??i,nom:''});
      }
    }catch{absents++;}
    prog((i+1)/lot.length);
  }
  const tries=points.sort((a,b)=>a.instant-b.instant);
  return {propositions:tries.filter((p,i)=>!i||p.lat!==tries[i-1].lat||p.lon!==tries[i-1].lon),examines:lot.length,localises:points.length,absents};
}

export function commandeCarte(P,a,ctx){
  if(a.action==='carte-gps')return ctx.lancer('Coordonnées de tournage',(prog,signal)=>localiser(P,a,prog,signal));
  if(a.action==='carte-etat')return {medias:P.d.medias.filter(m=>rushDuProjet(P.d,m)).map(({id,nom})=>({id,nom}))};
  const trace=tracerCarte(a.lieux,P.d.sortie);
  const signature=empreinte([trace,signatureMontage(P)]);
  if(a.action==='carte-voir')return {trace,signature};
  if(a.action!=='carte-poser'||a.confirme!==true||a.signature!==signature)throw Error('Regarde la carte et confirme les étapes avant de les ajouter.');
  verifierDepart(P,a,ctx,{ecrire:true});
  if(!Number.isFinite(a.debut)||a.debut<0||!Number.isFinite(a.duree)||a.duree<.5||a.duree>90||
    a.debut+a.duree>sequence(P.d).duree+.001)throw Error('Place la carte dans le montage pour une durée de 0,5 à 90 secondes.');
  nouvelleVideoPreparee(P,{nom:'Itinéraire · '+trace.points.at(-1).nom,copier:true},v=>{
    const i=P.nettoyerIndication({id:nouvelId(P.d,'I'),modele:'itineraire',debut:a.debut,fin:a.debut+a.duree,
      reglages:{trace,texte:phrase(a.texte,80),theme:a.theme==='papier'?'papier':'nuit'}});
    if(!i?.reglages.trace)throw Error('La carte n’a pas pu être préparée.');
    v.indications.push(i);
  });
  return reponseVideo(P);
}
