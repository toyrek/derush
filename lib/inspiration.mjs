// Une référence donne un rythme et une direction de réalisation. Aucun de ses plans
// ne rejoint le montage proposé. Les échantillons disparaissent après la lecture.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {EXT_VIDEOS,arrondi} from './commun.mjs';
import {visionDisponible,lancerVision} from './moteurs.mjs';
import {echelleDuCadre} from './cadrage.mjs';
import {sonderVideo,mesurerCoupes} from './publication.mjs';
import {FFMPEG,lancer,effacer} from './outils.mjs';
import {avisRealisation,phrase,liste} from './avis-realisation.mjs';
import {fiche,retenir,oublier,aJour,fichierLocal,verifierDepart} from './cahier-realisation.mjs';

const nom='reference';
const references=P=>[...P.d.references.filter(x=>EXT_VIDEOS.test(x.chemin)),...P.d.medias.filter(m=>m.type==='video')];
const mediane=a=>{
  const x=[...a].sort((a,b)=>a-b),k=Math.floor(x.length/2);
  return x.length?arrondi(x.length%2?x[k]:(x[k-1]+x[k])/2,2):0;
};
export function couleursDuFilm(rgb){
  const groupes=new Map();
  for(let i=0;i+2<rgb.length;i+=3){
    const r=rgb[i],v=rgb[i+1],b=rgb[i+2];
    const cle=(r>>5)*64+(v>>5)*8+(b>>5);
    const x=groupes.get(cle)??[0,0,0,0];
    x[0]+=r;x[1]+=v;x[2]+=b;x[3]++;
    groupes.set(cle,x);
  }
  const couleurs=[];
  for(const x of [...groupes.values()].sort((a,b)=>b[3]-a[3])){
    const teinte=x.slice(0,3).map(n=>Math.round(n/x[3]));
    if(couleurs.some(t=>Math.hypot(...t.map((n,k)=>n-teinte[k]))<48))continue;
    couleurs.push(teinte);
    if(couleurs.length===5)break;
  }
  return couleurs.map(x=>'#'+x.map(n=>n.toString(16).padStart(2,'0')).join(''));
}

export function mesurerRythme(duree,coupes){
  const bornes=[0,...coupes.filter(x=>x>0&&x<duree),duree];
  const plans=bornes.slice(1).map((fin,i)=>({debut:bornes[i],fin,duree:fin-bornes[i]}));
  const etapes=['Ouverture','Développement','Conclusion'].map((role,i)=>{
    const debut=duree*[0,.18,.82][i],fin=duree*[.18,.82,1][i];
    const lot=plans.filter(p=>p.debut<fin&&p.fin>debut);
    return {role,debut:arrondi(debut,2),fin:arrondi(fin,2),plans:lot.length,mediane:mediane(lot.map(p=>p.duree))};
  });
  return {plans:plans.length,mediane:mediane(plans.map(p=>p.duree)),etapes};
}

async function inspirer(P,a,prog,signal) {
  const x=references(P).find(m=>m.id===a.id);
  if(!x)throw Error('Choisis une vidéo importée ou un fichier de référence.');
  const {chemin,signature}=fichierLocal(x);
  const {duree,largeur,hauteur}=await sonderVideo(chemin);
  if(!largeur||!hauteur||duree<.2||duree>7200)throw Error('Choisis une vidéo lisible de deux heures au plus.');
  const analyse=mesurerRythme(duree,await mesurerCoupes(chemin,{signal}));
  prog(.3);
  const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-inspiration-'));
  const convertir=async args=>(await lancer(FFMPEG,['-v','error','-nostdin',...args],{signal,dureeMax:240000})).out;
  try {
    const n=Math.min(24,Math.max(3,Math.floor(duree*2)));
    await convertir(['-i',chemin,'-map','0:v:0','-an','-vf',`fps=${n}/${duree}:round=up,scale=480:480:force_original_aspect_ratio=decrease`,
      '-frames:v',String(n),'-q:v','4',path.join(dossier,'p-%03d.jpg')]);
    const entree=['-i',path.join(dossier,'p-%03d.jpg')];
    const couleurs=couleursDuFilm(await convertir([...entree,'-vf','scale=32:32','-f','rawvideo','-pix_fmt','rgb24','-']));
    prog(.55);
    let cadre=[];
    if(await visionDisponible()){
      try {cadre=(await lancerVision('cadrage',dossier,p=>prog(.55+p*.23)))?.images??[];}
      catch{ /* les mesures de couleurs et de rythme restent accessibles */ }
    }
    const echelles={rapproche:0,moyen:0,large:0,indetermine:0};
    for(const image of cadre)echelles[echelleDuCadre([image])||'indetermine']++;
    const mesures={id:x.id,nom:x.nom,signature,largeur,hauteur,duree,...analyse,couleurs,echelles,echantillons:fs.readdirSync(dossier).length};
    const rythme=analyse.etapes.map(e=>e.role.toLowerCase()+' autour de '+e.mediane+' s par plan').join(', ');
    const direction='Partir de mes propres images. '+rythme.charAt(0).toUpperCase()+rythme.slice(1)+'. Palette indicative '+couleurs.join(', ')+'.';
    let avis=null;
    if(a.avis===true){
      const image=await convertir([...entree,'-vf','scale=240:240:force_original_aspect_ratio=decrease,pad=240:240:(ow-iw)/2:(oh-ih)/2,tile=4x6',
        '-frames:v','1','-c:v','mjpeg','-f','image2pipe','-']);
      const {id,nom,signature,...donnees}=mesures;
      avis=await avisRealisation({images:[image],signal,donnees,
        question:'La planche se lit dans le sens habituel, les cases vides sont en fin de planche. Analyse le cadrage, les couleurs, la mise en place, le tournant et la chute dans la limite de ces images. Distingue l’observation des hypothèses. Donne une consigne générale pour un autre sujet avec les seules images du créateur, sans copier une scène ni reprendre la formulation du modèle. JSON {"recit":"…","cadre":"…","direction":"…"}',
        valider:t=>{
          if(!phrase(t?.direction))throw Error('La direction artistique est restée vide.');
          return {recit:phrase(t.recit,900),cadre:phrase(t.cadre),direction:phrase(t.direction,1200)};
        }});
    }
    signal.throwIfAborted();
    if(signature!==fichierLocal(references(P).find(m=>m.id===x.id)).signature)throw Error('La référence a changé pendant la lecture.');
    return {...mesures,avis,direction:avis?.direction??direction};
  }finally{await effacer(dossier);}
}

export function commandeReference(P,a,ctx){
  if(a.action==='reference-etat')return {reference:fiche(P,nom),videos:references(P).map(({id,nom})=>({id,nom}))};
  const r=aJour(P,nom,a.revision);
  if(a.action==='reference-oublier'){oublier(P,nom,a.revision);return {ok:true};}
  if(a.action==='reference-direction'&&r&&phrase(a.direction))return retenir(P,nom,a.revision,{...r,direction:phrase(a.direction,1500)});
  if(a.action!=='reference-analyser')throw Error('Choisis une vidéo et une direction.');
  return ctx.lancer('Rythme, couleurs et récit',async(prog,signal)=>{
    const x=await inspirer(P,a,prog,signal);
    verifierDepart(P,a,ctx);
    return retenir(P,nom,a.revision,x);
  });
}
