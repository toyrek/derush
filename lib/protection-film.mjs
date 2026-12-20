// Détection locale, relecture puis export masqué sur une autre livraison.
// Le son est conservé. Aucun appel de modèle distant, aucun ajout aux originaux.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {lireMasques,positionMasque,rectanglePropre} from '../public/masques.js';
import {assemblerMasques,suivreZone} from './suivi-masques.mjs';
import {visionDisponible,lancerVision,lancerPython} from './moteurs.mjs';
import {MAC} from './plateforme.mjs';
import {lancer,FFMPEG,effacer,lireJson} from './outils.mjs';
import {verifierFilm} from './lecture-film.mjs';
import {sonderVideo} from './publication.mjs';
import {fichierLivre} from './livraison.mjs';
import {fiche,aJour,retenir,verifierDepart} from './cahier-realisation.mjs';

function plage(a,duree,max=60){
  if(!Number.isFinite(a.debut)||a.debut<0||!Number.isFinite(a.fin)||a.fin>duree+.02||a.fin-a.debut<.1||a.fin-a.debut>max+.001)
    throw Error('Choisis un passage de 0,1 à '+max+' secondes dans la livraison.');
  return {debut:a.debut,fin:Math.min(a.fin,duree)};
}

export async function analyserProtection(fichier,intervalle,prog,signal){
  if(!await visionDisponible())throw Error('Pour la détection, installe Vision dans les réglages. Le dessin manuel et son suivi restent disponibles.');
  const d=await fs.promises.mkdtemp(path.join(os.tmpdir(),'derush-zones-'));
  const {debut,fin}=intervalle,ips=4;
  try{
    await lancer(FFMPEG,['-nostdin','-v','error','-ss',String(debut),'-i',fichier,'-t',String(fin-debut),'-map','0:v:0','-an',
      '-vf',`fps=${ips}:round=up,scale=864:864:force_original_aspect_ratio=decrease`,'-q:v','3',path.join(d,'m-%05d.jpg')],{dureeMax:100000,signal});
    signal.throwIfAborted();prog(.1);
    let r;
    if(MAC){
      const vision=await lancerVision('cadrage',d,p=>prog(.1+.45*p));
      signal.throwIfAborted();
      r={images:vision?.images??[],plaques:false};
      const brut=path.join(d,'lecture.json');
      try{
        await lancerPython('controle.py',['lire',d,brut],p=>prog(.55+p*.4),{horsLigne:true,signal,dureeMax:300000});
        const lignes=lireJson(brut)?.images;
        if(!lignes)throw Error('Aucun texte lisible.');
        for(const [i,image] of r.images.entries())image.lignes=lignes[i]?.lignes??[];
      }catch{r.ocr_incomplet=true;}
    }else{
      const {out}=await lancerPython('vision_pc.py',['protection',d],p=>prog(.1+.85*p),{horsLigne:true,signal,dureeMax:420000});
      r=JSON.parse(out);
    }
    signal.throwIfAborted();
    if(!r.images?.length)throw Error('Aucune image lisible sur ce passage.');
    const masques=assemblerMasques(r.images,{debut,fin,ips});
    return {masques,images:r.images.length,ips,lecture_texte:!r.ocr_incomplet,plaques_visuelles:!!r.plaques};
  }finally{await effacer(d);}
}

async function suivre(fichier,a,duree,signal){
  const {debut,fin}=plage(a,duree,30);
  const boite=rectanglePropre(a.boite);
  if(!boite)throw Error('Dessine d’abord une zone à suivre.');
  const L=256,H=192,ips=8;
  const {out}=await lancer(FFMPEG,['-nostdin','-v','error','-ss',String(debut),'-i',fichier,'-t',String(fin-debut),'-map','0:v:0','-an',
    '-vf',`fps=${ips},scale=${L}:${H}`,'-pix_fmt','gray','-f','rawvideo','-'],{dureeMax:65000,signal});
  signal.throwIfAborted();
  const r=suivreZone(out,L,H,boite,{debut,ips});
  if(r.points.length<2)throw Error('Le point manque de contraste. Agrandis la zone ou ajoute tes repères à la main.');
  return r;
}

// Un flux de deux masques, côte à côte. Le masque opaque passe en dernier.
// L'intervalle de chaque image est couvert, y compris au début et à la fin du geste.
export function* imagesMasques(masques,{l,h,fps,duree},prog,signal){
  const n=Math.ceil(duree*fps)+1;
  for(let i=0;i<n;i++){
    signal?.throwIfAborted();
    const t=i/fps,matrice=Buffer.alloc(l*h*2);
    for(const m of masques){
      if(!m.retenu||t+1/fps<m.debut||t-1/fps>=m.fin)continue;
      const boites=[t-1/fps,t,t+1/fps].map(x=>positionMasque(m,x));
      const decalage=m.style==='opaque'?l:0;
      const x0=decalage+Math.max(0,Math.floor(Math.min(...boites.map(b=>b.x))*l)-1);
      const x1=decalage+Math.min(l,Math.ceil(Math.max(...boites.map(b=>b.x+b.l))*l)+1);
      const y0=Math.max(0,Math.floor(Math.min(...boites.map(b=>b.y))*h)-1);
      const y1=Math.min(h,Math.ceil(Math.max(...boites.map(b=>b.y+b.h))*h)+1);
      for(let y=y0;y<y1;y++)matrice.fill(255,y*2*l+x0,y*2*l+x1);
    }
    if(i%12===0)prog(.95*i/n);
    yield matrice;
  }
}
async function fabriquer(fichier,sortie,info,masques,prog,signal){
  const fps=info.fps,largeur=Math.ceil(info.largeur/2)*2,hauteur=Math.ceil(info.hauteur/2)*2;
  if(!(fps>0&&fps<=240&&largeur>=2&&hauteur>=2))throw Error('Format du film non pris en charge.');
  const l=Math.max(32,2*Math.round(256*Math.min(1,largeur/hauteur))),h=Math.max(32,2*Math.round(256*Math.min(1,hauteur/largeur)));
  const filtre=[
    `[0:v]fps=${fps},scale=${largeur}:${hauteur},setsar=1,format=yuv420p,split=3[clair][a][b]`,
    '[1:v]split=2[ga][gb]',
    `[ga]crop=${l}:${h}:0:0,scale=${largeur}:${hauteur}:flags=neighbor,format=gray[ma]`,
    `[gb]crop=${l}:${h}:${l}:0,scale=${largeur}:${hauteur}:flags=neighbor,format=gray[mb]`,
    `[a]gblur=sigma=${Math.max(12,Math.round(Math.min(largeur,hauteur)*.043))}:steps=2[flou]`,
    '[b]drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill[noir]',
    '[flou][ma]alphamerge[fa]','[noir][mb]alphamerge[fb]',
    '[clair][fa]overlay=shortest=1[partiel]','[partiel][fb]overlay=shortest=1[final]',
  ].join(';');
  const entree=Readable.from(imagesMasques(masques,{l,h,fps,duree:info.duree},prog,signal),{objectMode:false});
  await lancer(FFMPEG,['-nostdin','-hide_banner','-v','error','-i',fichier,
    '-f','rawvideo','-pixel_format','gray','-video_size',`${l*2}x${h}`,'-framerate',String(fps),'-i','pipe:0',
    '-filter_complex',filtre,'-map','[final]','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1',
    '-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',sortie],
    {signal,entree,silenceMax:Math.max(120000,info.duree*10000)});
}

export async function exporterProtege(P,film,masques,verifier,prog,signal){
  const source=verifierFilm(P,film),info=await sonderVideo(source);
  const zones=lireMasques(masques,info.duree).filter(m=>m.retenu);
  if(!zones.length)throw Error('Choisis au moins une zone à masquer.');
  const dossier=path.dirname(source),id=randomUUID(),nom='protection-'+id.slice(0,12)+'.mp4';
  const provisoire=path.join(dossier,'.masques-'+id+'.part.mp4'),destination=path.join(dossier,nom);
  try{
    verifier();
    await fabriquer(source,provisoire,info,zones,prog,signal);
    signal.throwIfAborted();
    const lu=await sonderVideo(provisoire);
    if(Math.abs(lu.duree-info.duree)>Math.max(.15,2/info.fps)||lu.son!==info.son)throw Error('Le résultat diffère en durée ou en son. Relis le MP4 original.');
    verifier();verifierFilm(P,film);signal.throwIfAborted();
    if(fs.existsSync(destination))throw Error('Le nom de livraison est déjà utilisé.');
    await fs.promises.rename(provisoire,destination);
    return {nom,revision:fichierLivre(P,nom),duree:lu.duree,masques:zones.length};
  }finally{await fs.promises.rm(provisoire,{force:true}).catch(()=>{});}
}

export async function commandeProtection(P,a,ctx){
  const fichier=verifierFilm(P,a.film);
  const nom='protection-'+a.film.revision;
  const verifier=()=>{verifierDepart(P,a,ctx);verifierFilm(P,a.film);};
  const info=await sonderVideo(fichier);
  verifier();
  if(a.action==='protection-etat')return {info,vision:await visionDisponible(),fiche:fiche(P,nom)};
  aJour(P,nom,a.revision);
  if(a.action==='protection-detecter')return ctx.lancer('Repérage local des zones sensibles',async(prog,signal)=>{
    const x=await analyserProtection(fichier,plage(a,info.duree),prog,signal);
    verifier();return x;
  });
  if(a.action==='protection-suivre')return ctx.lancer('Suivi de la zone dessinée',async(prog,signal)=>{
    const x=await suivre(fichier,a,info.duree,signal);
    verifier();return x;
  });
  if(a.action==='protection-enregistrer'){
    const masques=lireMasques(a.masques,info.duree);
    return retenir(P,nom,a.revision,{masques});
  }
  if(a.action!=='protection-exporter'||a.confirme!==true)throw Error('Vérifie les masques avant de créer une copie.');
  const r=aJour(P,nom,a.revision);
  if(!r)throw Error('Enregistre tes masques avant de créer une copie.');
  return ctx.lancer('Création de la copie masquée',(prog,signal)=>exporterProtege(P,a.film,r.masques,
    ()=>{verifier();aJour(P,nom,a.revision);},prog,signal));
}
