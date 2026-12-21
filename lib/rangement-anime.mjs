// Une exportation crée son propre dossier. Une pose crée sa propre vidéo et son propre brouillon.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {nouvelId,marqueurPropre} from './commun.mjs';
import {montrer,ouvrirSceneToonz} from './plateforme.mjs';
import {nouvelleVideoPreparee} from './sequences.mjs';
import {retenir,oublier,reponseVideo} from './cahier-realisation.mjs';
import {dossierRendu,retirerRendu,preparerPrises,ajouterPrise} from './pose-plateau.mjs';
import {empreinteFilm} from './rendu-plateau.mjs';
import {effacer} from './outils.mjs';
import {verifierPlace} from './disque.mjs';
import {dossierAnime,etatAnime} from './moteurs-anime.mjs';
import {feuilleDisque,feuilleFenetre} from './feuille-anime.mjs';
import {sortirDessins} from './film-anime.mjs';
import {projetToonz,parentToonz,sceneToonz} from './scene-toonz.mjs';
import {largeur,hauteur,durees,rappelsDessin} from '../public/poses-anime.js';

function espace(P){
  const libre=verifierPlace(P.racine);
  if(!libre.ok)throw Error(libre.texte);
}
export async function poserAnime(P,p,r,verifier){
  verifier();espace(P);
  const {duree}=r.bilan;
  const fichiers=await preparerPrises(r,{plans:[{duree}],fps:p.fps});
  verifier();
  const crees=[],avant=P.d.medias.length;
  let cahier;
  try{
    const racine=fs.realpathSync(P.racine);
    const medias=dossierRendu(dossierRendu(racine,'.derush',crees),'medias',crees);
    const rushes=dossierRendu(dossierRendu(racine,'rushes',crees),'Dessin-'+randomUUID(),crees,true);
    nouvelleVideoPreparee(P,{nom:p.nom},neuve=>{
      neuve.sortie=P.nettoyerSortie({preset:'horizontal',fps:p.fps,auto:false});
      const film=ajouterPrise(P,{...fichiers[0],nom:'Animation.mp4'},rushes,medias,crees);
      const plan=P.nettoyerItem({id:nouvelId(P.d,'P'),type:'plan',media:film.id,entree:0,sortie:duree,titre:p.nom,
        tags:['Dessin animé'],sans_sous_titres:true,son:{actif:false}});
      if(!plan)throw Error('Le plan n’a pas pu être posé.');
      neuve.montage.push(plan);
      const {debuts}=durees(p.dessins);
      neuve.marqueurs=[];
      for(let i=0;i<debuts.length;i++){
        const accent=!!r.son&&i===p.accent;
        if(!accent&&i>0&&!p.dessins[i-1].coupe)continue;
        const repere=marqueurPropre({id:nouvelId(P.d,'K'),t:debuts[i]/p.fps,couleur:'orange',
          nom:(accent?'Son':'Plan')+' · dessin '+(i+1)});
        if(!repere)throw Error('Repère de dessin incorrect.');
        neuve.marqueurs.push(repere);
      }
      if(r.son){
        const m=ajouterPrise(P,fichiers[1],rushes,medias,crees);
        const piste=P.nettoyerSuperposition({id:nouvelId(P.d,'S'),media:m.id,entree:0,sortie:duree,debut:0,
          titre:p.son==='envol'?'Battement d’ailes':p.son==='carillon'?'Carillon':'Trait de pinceau',son:{actif:true,gain_db:0,version:'original'}});
        if(!piste)throw Error('La piste de son n’a pas pu être placée.');
        neuve.superpositions.push(piste);
      }
      const x=retenir(P,'anime',null,{plan:feuilleDisque(p)},neuve.id);
      cahier={id:neuve.id,revision:x.revision};
    });
  }catch(e){
    P.d.medias.splice(avant);
    if(cahier)try{oublier(P,'anime',cahier.revision,cahier.id);}catch{/* Un autre brouillon a pris sa place. */}
    retirerRendu(crees);throw e;
  }
  return reponseVideo(P,{dessins:p.dessins.length});
}

export async function exporterAnime(P,p,r,verifier,{ouvrir=false,montrerDossier=false,signal}={}){
  verifier();espace(P);
  if(ouvrir&&!etatAnime().opentoonz)throw Error('OpenToonz est absent. Tu peux conserver la scène et l’ouvrir sur un autre ordinateur.');
  const temporaire=fs.mkdtempSync(path.join(os.tmpdir(),'derush-dessins-'));
  const nom='Dessin-'+randomUUID().slice(0,10),crees=[];
  let scene;
  try{
    await sortirDessins(p,temporaire,signal);
    if(r){
      for(const [f,h] of [[r.fichier,r.signature],[r.son,r.signatureSon]]){
        if(f&&await empreinteFilm(f,signal)!==h)throw Error('Le rendu a changé. Recalcule-le avant de le conserver.');
      }
    }
    signal?.throwIfAborted();verifier();
    const d=dossierRendu(dossierRendu(fs.realpathSync(P.racine),'exports',crees),nom,crees,true);
    const ecrire=(rep,base,b)=>{
      const f=path.join(rep,base);
      fs.writeFileSync(f,b,{flag:'wx'});crees.push({f,st:fs.lstatSync(f)});
      return f;
    };
    const copier=(rep,base,source)=>{
      const f=path.join(rep,base);
      fs.copyFileSync(source,f,fs.constants.COPYFILE_EXCL);crees.push({f,st:fs.lstatSync(f)});
    };
    const images=dossierRendu(d,'images',crees,true),scenes=dossierRendu(d,'scenes',crees,true);
    const {images:total,debuts}=durees(p.dessins);
    const feuille=p.dessins.map((x,i)=>{
      const fichier='Dessin.'+String(i+1).padStart(4,'0')+'.png',f=path.join(temporaire,fichier);
      if(!fs.lstatSync(f).isFile())throw Error('Le dessin '+(i+1)+' manque.');
      copier(images,fichier,f);
      return {fichier,debut:debuts[i]+1,duree:x.duree,coupe:x.coupe,...rappelsDessin(x)};
    });
    ecrire(d,nom+'_otprj.xml',projetToonz);
    ecrire(scenes,'scenes.xml',parentToonz);
    scene=ecrire(scenes,'Dessin.tnz',sceneToonz({largeur,hauteur,fps:p.fps,expositions:feuille.map(x=>x.duree)}));
    const {dessins,...reglages}=p;
    ecrire(d,'Plan.derush.json',JSON.stringify({format:'derush-dessin',version:1,plan:feuilleFenetre(p)}));
    ecrire(d,'Feuille.json',JSON.stringify({version:1,reglages,largeur,hauteur,images:total,dessins:feuille,rendu:r?.bilan??null},null,2));
    if(r){
      copier(d,'Film.mp4',r.fichier);
      const {jpeg,...planche}=r.planche;
      ecrire(d,'Relecture.jpg',jpeg);
      const point=r.son?{dessin:p.accent+1,image:debuts[p.accent],echantillon:debuts[p.accent]*48000/p.fps}:null;
      ecrire(d,'Relecture.json',JSON.stringify({version:1,film:'Film.mp4',sha256:r.signature,controle:r.bilan,
        premiereImage:0,premierDessin:1,repereSon:point,planche,remarques:r.notes},null,2));
      if(r.son)copier(d,'Ponctuation.wav',r.son);
    }
    ecrire(d,'Lecture.txt',[
      p.nom,'',dessins.length+' dessins · '+total+' images à '+p.fps+' i/s · '+largeur+' × '+hauteur,
      'Ouvre scenes/Dessin.tnz dans OpenToonz. Chaque case garde sa durée de pose.',
      'Garde le dossier entier si tu changes d’ordinateur.',
      'Dans Dérush, choisis Dessin animé → Ouvrir des dessins puis Plan.derush.json pour reprendre le plan entier.',
      'Après correction, sélectionne les PNG du dossier images dans Dérush, sous Dessin animé → Reprendre les PNG.',
      'Les numéros relient chaque dessin à sa case. Feuille.json garde les durées, les coupes et les réglages.',
      ...dessins.flatMap((d,i)=>(d.rappels??[]).map(t=>'À revoir · dessin '+(i+1)+' · '+t)),
      r?'Film.mp4 contient le rendu vérifié.':'Cette copie contient les dessins de travail.',
      r?'Relecture.jpg est extraite du film. Relecture.json situe les vues et les remarques, à partir de l’image 0.':'',
      ...r?.notes.map(n=>'Image '+n.image+' · dessin '+n.dessin+' · '+n.texte)??[],
      r?.son?'Le son est livré séparément dans Ponctuation.wav et intégré au film.':'',
    ].join('\n'));
  }catch(e){retirerRendu(crees);throw e;}
  finally{await effacer(temporaire);}
  const lance=ouvrir&&ouvrirSceneToonz(path.join(dossierAnime,'opentoonz'),scene);
  if(montrerDossier||ouvrir&&!lance)montrer(scene);
  return {dossier:'exports/'+nom,lance};
}
