import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {ffmpeg} from './outils.mjs';
import {ajouterMedia} from './medias.mjs';
import {outilsEditoriaux} from './atelier-editorial.mjs';
import {fichierLivre} from './livraison.mjs';
import {ecrireJson} from './outils.mjs';
const nom='Wikimedia_Foundation_Interview_with_Chief_of_Finance_and_Administration_Garfield_Byrd_October_7%2C_2011.webm';
const source='https://commons.wikimedia.org/wiki/File:'+nom;
const empreinte='6cd1fb1f42617eaac91bdd79795648c9cd1e18d5ca6012addfa1cebe39595b49';
const verifier=(b)=>createHash('sha256').update(b).digest('hex')===empreinte;
let chargement=null;
export async function sourceDemonstration() {
  if(chargement)return chargement;
  chargement=(async()=>{
    const dossier=path.join(DOSSIER_SUPPORT,'demonstration'), f=path.join(dossier,'interview.webm');
    if(fs.existsSync(f) && verifier(fs.readFileSync(f)))return f;
    const r=await fetch('https://upload.wikimedia.org/wikipedia/commons/6/69/'+nom,{redirect:'error',headers:{'User-Agent':'Derush/13 (montage video, exemple Wikimedia Commons)'},signal:AbortSignal.timeout(120000)});
    if(!r.ok)throw new Error('Le téléchargement de l’interview a échoué ('+r.status+').');
    const b=Buffer.from(await r.arrayBuffer());if(!verifier(b))throw new Error('L’interview disponible a changé. La copie a été écartée.');
    fs.mkdirSync(dossier,{recursive:true});const tmp=f+'.'+randomUUID()+'.tmp';fs.writeFileSync(tmp,b);fs.renameSync(tmp,f);return f;
  })().finally(()=>{chargement=null;});return chargement;
}
export async function preparerDemonstration(P,original,file) {
  const dossier=path.join(P.racine,'rushes');fs.mkdirSync(dossier,{recursive:true});
  const ages=[[22,10],[75,10]];
  const medias=[];
  for(const [i,[de,duree]] of ages.entries()){
    const f=path.join(dossier,'Interview – extrait '+(i+1)+'.mp4');
    await ffmpeg(['-y','-v','error','-ss',String(de),'-i',original,'-t',String(duree),'-vf','scale=640:-2','-c:v','libx264','-preset','veryfast','-crf','23','-c:a','aac',f]);
    medias.push(await ajouterMedia(P,f,file));
  }
  const brief='Monte une introduction de douze secondes à partir de ces deux extraits. Garde la voix naturelle et indique les coupes.';
  P.appliquer({langue:'en',brief:{objectif:brief},sortie:{preset:'horizontal',largeur:1280,hauteur:720,fps:30},montage:medias.map((m,i)=>({id:'P'+(i+1),type:'plan',media:m.id,entree:1,sortie:7,titre:'Réponse '+(i+1)})),compteurs:{P:2}});
  const E=outilsEditoriaux(()=>P);
  for(const m of medias)E.crediter_media({media:m.id,auteur:'Victor Grigas (Vgrigas)',source,licence:'CC BY-SA 3.0 · https://creativecommons.org/licenses/by-sa/3.0/ · extrait recadré à 640 pixels'});
  E.ecrire_storyboard({cartes:medias.map((m,i)=>({media:m.id,de:1,a:7,texte:'Réponse '+(i+1)}))});
  const rendus=path.join(P.racine,'vidéos'),video='interview-exemple.mp4';fs.mkdirSync(rendus,{recursive:true});
  const temporaire=path.join(rendus,'.interview-'+randomUUID()+'.mp4');
  try {
    await ffmpeg(['-y','-v','error',...medias.flatMap((m)=>['-ss','1','-t','6','-i',m.chemin]),'-filter_complex','[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]','-map','[v]','-map','[a]','-c:v','libx264','-preset','veryfast','-c:a','aac','-metadata','artist=Victor Grigas / Wikimedia Commons','-metadata','copyright=CC BY-SA 3.0',temporaire]);
    fs.renameSync(temporaire,path.join(rendus,video));
  }finally{fs.rmSync(temporaire,{force:true});}
  ecrireJson(path.join(rendus,'interview-exemple.json'),{revision:fichierLivre(P,video),duree:12,passages:medias.map((m,i)=>({plan:'P'+(i+1),media:m.id,debut:i*6,fin:(i+1)*6,source:1,vitesse:1}))});
  fs.writeFileSync(path.join(dossier,'Crédits.txt'),'Interview de Garfield Byrd, 7 octobre 2011. Victor Grigas / Wikimedia Commons.\n'+source+'\nCC BY-SA 3.0 : https://creativecommons.org/licenses/by-sa/3.0/\nDeux extraits (22–32 s et 75–85 s), réduits à 640 pixels et réencodés. Les extraits sont distribués sous la même licence.\n');
  return {titre:P.d.titre,brief,medias:medias.map((m)=>m.id),video};
}
