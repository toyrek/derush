// Passer de la partition à une nouvelle vidéo. Tous les décodages ont lieu
// avant la première écriture dans le projet. La vidéo source reste en place.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {nomImageAnimation} from './animations-ia.mjs';
import {verifierPlace} from './disque.mjs';
import {sonder,mesurerOndes} from './medias.mjs';
import {FFMPEG,lancer,effacer} from './outils.mjs';
import {montrer} from './plateforme.mjs';
import {marqueurPropre,nouvelId,slug,sequence} from './commun.mjs';
import {nouvelleVideoPreparee} from './sequences.mjs';
import {retenir,oublier,reponseVideo} from './cahier-realisation.mjs';
import {empreinteFilm} from './rendu-plateau.mjs';
import {compositionPlateau,nomPlan} from './plateau-hyperframes.mjs';
import {modele,accents,decoupage} from '../modeles/toiles/plateau/partition.js';
import {empaqueter} from './transfert-plateau.mjs';

async function preparerMedias(r,p){
  const fichiers=r.prises.map(({film,signature},i)=>({source:film,signature,nom:nomPlan(i),duree:p.plans[i].duree}));
  if(r.son)fichiers.push({source:r.son,signature:r.signatureSon,nom:'Bande-son.wav',duree:r.bilan.duree});
  for(const x of fichiers){
    if(await empreinteFilm(x.source)!==x.signature)throw Error('Un fichier du rendu a changé. Recalcule le film.');
    const m=x.info=await sonder(x.source,{videoCourte:true});
    if(Math.abs(x.duree-m.duree)>.002)throw Error('La durée d’un plan a changé. Recalcule le film.');
    m.duree=x.duree;
    if(m.type==='audio'){
      x.dessin=Buffer.from(JSON.stringify(await mesurerOndes({...m,chemin:x.source})));
    }else{
      const n=8,h=96,l=2*Math.round(h*m.largeur/m.hauteur/2);
      const filtre='fps='+n+'/'+Math.round(m.duree*p.fps)+'*'+p.fps+',scale='+l+':'+h+',tile='+n+'x1';
      const {out}=await lancer(FFMPEG,['-v','error','-i',x.source,'-an','-vf',filtre,'-frames:v','1','-q:v','4','-c:v','mjpeg','-f','image2pipe','pipe:1'],{dureeMax:90000});
      if(!out.length)throw Error('Les vignettes du plan manquent.');
      x.dessin=out;
      x.vignettes={n,pas:m.duree/n,l,h};
    }
  }
  return fichiers;
}
const voir=f=>fs.lstatSync(f,{throwIfNoEntry:false});
function dossier(parent,nom,crees,neuf=false){
  const f=path.join(parent,nom);
  if(neuf||!voir(f)){
    fs.mkdirSync(f);crees.push({f,st:voir(f)});
  }
  if(!voir(f)?.isDirectory()||fs.realpathSync(f)!==f)throw Error('Le dossier « '+nom+' » a été remplacé. Vérifie le projet.');
  return f;
}
function retirer(crees){
  for(const {f,st} of crees.reverse()){
    try{
      const present=voir(f);
      if(!present||st.dev!==present.dev||st.ino!==present.ino||fs.realpathSync(f)!==f)continue;
      if(st.isDirectory())fs.rmdirSync(f);
      else if(st.isFile())fs.unlinkSync(f);
    }catch{/* Un dossier qui a changé reste tel quel. */}
  }
}
function ajouter(P,x,rushes,medias,crees){
  let id;
  for(let i=0;i<10000;i++){
    const essai=nouvelId(P.d,'M');
    if(!/^M[1-9]\d{0,8}$/.test(essai))throw Error('Le numéro du média est incorrect.');
    if(!P.media(essai)&&!voir(path.join(medias,essai))){id=essai;break;}
  }
  if(!id)throw Error('Aucun numéro de média libre.');
  const d=dossier(medias,id,crees,true),video=x.info.type==='video',chemin=path.join(rushes,x.nom);
  fs.copyFileSync(x.source,chemin,fs.constants.COPYFILE_EXCL);
  crees.push({f:chemin,st:voir(chemin)});
  const f=path.join(d,video?'vignettes.jpg':'ondes.json');
  fs.writeFileSync(f,x.dessin,{flag:'wx'});
  crees.push({f,st:voir(f)});
  const m={...x.info,id,nom:x.nom,chemin,ajoute_le:new Date().toISOString(),origine:'illustration',etat:'pret',
    vignettes:x.vignettes??null,analyse:null,transcription:null,erreur:null,
    etapes:{proxy:false,ondes:!video,vignettes:video,analyse:false,mesures:false,incrustes:false,montage:false}};
  P.d.medias.push(m);
  return m;
}

// Même rangement et même retour arrière pour les plans du banc de dessin.
export {preparerMedias as preparerPrises,dossier as dossierRendu,retirer as retirerRendu,ajouter as ajouterPrise};

export async function poserPlateau(P,r,p,verifier){
  if(r.mode!=='film')throw Error('Calcule le film entier avant de le poser.');
  verifier();
  const fichiers=await preparerMedias(r,p);
  verifier();
  const racine=fs.realpathSync(P.racine),avant=P.d.medias.length,crees=[];
  let cahier;
  try{
    const cache=dossier(racine,'.derush',crees);
    const medias=dossier(cache,'medias',crees);
    const rushes=dossier(dossier(racine,'rushes',crees),'Mouvement-'+randomUUID(),crees,true);
    const coupe=decoupage(p);
    nouvelleVideoPreparee(P,{nom:p.nom},neuve=>{
      neuve.sortie=P.nettoyerSortie({preset:p.format,fps:p.fps,auto:false});
      neuve.marqueurs=[];
      for(const x of coupe.prises){
        const l=p.plans[x.i],m=ajouter(P,fichiers[x.i],rushes,medias,crees);
        const titre=l.titre||modele(l.scene).nom;
        const it=P.nettoyerItem({id:nouvelId(P.d,'P'),type:'plan',media:m.id,entree:0,sortie:m.duree,titre,
          notes:l.sousTitre,tags:['Studio mouvement',modele(l.scene).nom],sans_sous_titres:true,son:{actif:false}});
        if(!it)throw Error('Impossible de poser le plan '+(x.i+1)+'.');
        neuve.montage.push(it);
        const marqueur=marqueurPropre({id:nouvelId(P.d,'K'),t:x.accent/p.fps,nom:titre+(l.son==='silence'?'':' · '+accents[l.son]),couleur:'orange'});
        if(!marqueur)throw Error('Impossible de placer un repère du film.');
        neuve.marqueurs.push(marqueur);
      }
      if(r.son){
        const m=ajouter(P,fichiers.at(-1),rushes,medias,crees);
        const it=P.nettoyerSuperposition({id:nouvelId(P.d,'S'),media:m.id,entree:0,sortie:m.duree,debut:0,
          titre:'Bande-son · '+p.nom,son:{actif:true,gain_db:0,version:'original'}});
        if(!it)throw Error('Impossible de poser la bande-son.');
        neuve.superpositions.push(it);
      }
      const x=retenir(P,'plateau',null,{partition:p},neuve.id);
      cahier={id:neuve.id,revision:x.revision};
    });
  }catch(e){
    P.d.medias.splice(avant);
    if(cahier)try{oublier(P,'plateau',cahier.revision,cahier.id);}catch{/* Un autre brouillon a été créé entre-temps. */}
    retirer(crees);
    throw e;
  }
  return reponseVideo(P,{reperes:p.plans.length});
}

// Les trois documents passent par le serveur local. La fenêtre native n’a
// aucun téléchargement de page à autoriser. Le nom est choisi ici.
export function conserverDocument(P,p,{type,texte}){
  let nom,contenu;
  if(type==='reglages'){
    nom='Decoupage.json';contenu=JSON.stringify(p,null,2);
  }else if(type==='complet'){
    nom='Decoupage-complet.json';contenu=JSON.stringify(empaqueter(P,p));
  }else if(type==='direction'){
    if(typeof texte!=='string'||!texte.trim()||texte.length>65000)throw Error('Écris un message de 65 000 caractères au plus.');
    nom='Direction.txt';contenu=texte;
  }else throw Error('Choisis le document à conserver.');
  const crees=[],repertoire=(slug(p.nom)||'animation')+'-'+randomUUID().slice(0,8);
  try{
    const exports=dossier(fs.realpathSync(P.racine),'exports',crees);
    const d=dossier(exports,repertoire,crees,true);
    const f=path.join(d,nom);
    fs.writeFileSync(f,contenu,{flag:'wx'});
    return {nom,dossier:'exports/'+repertoire,chemin:path.join(P.racine,'exports',repertoire,nom)};
  }catch(e){retirer(crees);throw e;}
}

// Une copie explicite dans un nouveau dossier. Les prises de travail du studio
// expirent, cette copie reste. Aucun média n’est remis au service de publication.
export async function conserverPlateau(P,x,verifier,{ouvrir=false,hyperframes=false}={}){
  const r=x.r;
  if(await empreinteFilm(r.fichier)!==r.signature)throw Error('Le film a changé. Recalcule-le avant de le conserver.');
  const sources=[];
  if(hyperframes){
    if(r.mode!=='film')throw Error('Calcule le film entier avant de créer la composition HyperFrames.');
    for(const [i,t] of r.prises.entries())sources.push({nom:nomPlan(i),f:t.film,signature:t.signature});
    if(r.son)sources.push({nom:'Bande-son.wav',f:r.son,signature:r.signatureSon});
    for(const s of sources)if(await empreinteFilm(s.f)!==s.signature)throw Error('Un média a changé. Recalcule le film.');
  }
  verifier();
  const crees=[];
  const nom=(slug(x.nom)||'animation')+'-'+randomUUID().slice(0,8);
  let cible;
  try{
    const exports=dossier(fs.realpathSync(P.racine),'exports',crees);
    const d=dossier(exports,nom,crees,true);
    cible=path.join(d,r.mode==='alpha'?'Calque.mov':'Film.mp4');
    fs.copyFileSync(r.fichier,cible,fs.constants.COPYFILE_EXCL);
    crees.push({f:cible,st:voir(cible)});
    if(hyperframes){
      const medias=dossier(d,'assets',crees,true);
      for(const s of sources){
        const f=path.join(medias,s.nom);
        fs.copyFileSync(s.f,f,fs.constants.COPYFILE_EXCL);
        crees.push({f,st:voir(f)});
      }
      const f=path.join(d,'index.html');
      fs.writeFileSync(f,compositionPlateau(x.partition,!!r.son),{flag:'wx'});
      crees.push({f,st:voir(f)});
      cible=f;
    }
    const bilan={mode:r.mode,plan:r.indice===null?null:r.indice+1,...r.bilan,notes:x.notes,avis:x.avis};
    const fichiers=[['Planche.jpg',r.planche],['Relecture.json',JSON.stringify(bilan,null,2)],['Decoupage.json',JSON.stringify(x.partition,null,2)]];
    if(r.accents)fichiers.push(['Temps-forts.jpg',r.accents]);
    for(const [nom,donnees] of fichiers){
      const f=path.join(d,nom);
      fs.writeFileSync(f,donnees,{flag:'wx'});
      crees.push({f,st:voir(f)});
    }
  }catch(e){retirer(crees);throw e;}
  if(ouvrir)montrer(cible);
  return {dossier:'exports/'+nom};
}

// Un effet de Dérush suit la grille du film. Le temps choisi désigne son
// premier dessin. On ne décale ni ne coupe un effet qui dépasserait la fin.
export function positionCalque(P,r,p,image){
  if(r.mode!=='alpha')throw Error('Calcule d’abord le plan sur fond transparent.');
  const seq=sequence(P.d);
  if(!seq.images)throw Error('Place d’abord un plan sur la vidéo ouverte.');
  if(P.d.sortie.preset!==p.format||p.fps!==seq.fps)throw Error('Choisis le format et la cadence de la vidéo ouverte, puis recalcule le calque.');
  if(!Number.isSafeInteger(image)||image<0||image+r.bilan.images>seq.images)
    throw Error('Le calque doit tenir dans le montage. Avance son départ ou raccourcis le plan.');
  return {debut:image/p.fps,fin:(image+r.bilan.images)/p.fps};
}
const signatureImage=b=>createHash('sha256').update(b).digest('hex');
export async function preparerCalque(r,prog,signal){
  if(r.mode!=='alpha'||await empreinteFilm(r.fichier,signal)!==r.signature)
    throw Error('Le calque a changé. Recalcule-le avant de le poser.');
  if(r.calque)return;
  const chemin=fs.mkdtempSync(path.join(r.dossier,'calque-'));
  const images=r.bilan.images;
  try{
    await lancer(FFMPEG,['-nostdin','-v','error','-progress','pipe:1','-i',r.fichier,'-an','-c:v','libwebp',
      '-quality','94','-pix_fmt','yuva420p','-fps_mode','passthrough','-start_number','0',path.join(chemin,'a_%05d.webp')],
      {signal,dureeMax:600000,surStdout:b=>{
        const m=/frame=\s*(\d+)/.exec(b.toString());
        if(m)prog(.9*Number(m[1])/images);
      }});
    const signatures=[];
    let octets=0;
    if(fs.readdirSync(chemin).length!==images)throw Error('Le nombre d’images du calque a changé.');
    for(let i=0;i<images;i++){
      signal.throwIfAborted();
      const f=path.join(chemin,nomImageAnimation(i));
      if(!voir(f)?.isFile())throw Error('Une image du calque manque.');
      const b=await fs.promises.readFile(f);
      if(b.toString('ascii',8,12)!=='WEBP')throw Error('Une image du calque est illisible.');
      signatures.push(signatureImage(b));
      octets+=b.length;
    }
    signal.throwIfAborted();
    r.calque={chemin,signatures,octets};
    prog(1);
  }catch(e){await effacer(chemin);throw e;}
}

function identifiantAnimation(P,d){
  // Une animation manquante dans une autre vidéo garde aussi son identifiant.
  const pris=new Set(d?fs.readdirSync(d).map(n=>n.toUpperCase()):[]);
  for(const v of [P.d,...P.d.sequences])for(const i of v.indications??[])if(i.animation)pris.add(i.animation.id);
  for(let n=1;n<100000;n++)if(!pris.has('A'+n))return 'A'+n;
  throw Error('Ce projet contient trop d’animations.');
}
function copierCalque(r,ecrire){
  const {chemin,signatures,octets}=r.calque;
  if(!voir(chemin)?.isDirectory())throw Error('Les images du calque ne sont plus disponibles.');
  for(let i=0;i<r.bilan.images;i++){
    const fichier=nomImageAnimation(i),source=path.join(chemin,fichier),st=voir(source);
    if(!st?.isFile()||st.size>octets)throw Error('Une image du calque a changé.');
    const b=fs.readFileSync(source);
    if(signatureImage(b)!==signatures[i])throw Error('Une image du calque a changé.');
    ecrire(fichier,b);
  }
}

// L’essai utilise les mêmes WebP que la pose. Il ne réserve aucun identifiant
// du projet et la seule copie va dans le pack jetable du moteur.
export function calquePourEssai(P,r,p,image){
  const temps=positionCalque(P,r,p,image);
  const plan=p.plans[r.indice],{images,fps}=r.bilan;
  const nom=(plan.titre||modele(plan.scene).nom).slice(0,80);
  const animation={id:identifiantAnimation(P),nom,images,fps};
  const id=nouvelId({compteurs:{...P.d.compteurs}},'I');
  const indication={id,modele:'animation',...temps,animation,reglages:{}};
  return {indication,copier:d=>copierCalque(r,(nom,b)=>fs.writeFileSync(path.join(d,nom),b,{flag:'wx'}))};
}

export function superposerPlateau(P,r,p,image){
  const temps=positionCalque(P,r,p,image);
  if(!r.calque)throw Error('Prépare les images du calque avant de le poser.');
  const {octets}=r.calque;
  const place=verifierPlace(P.racine,{mini:octets+32*1024*1024,aussi:[]});
  if(!place.ok)throw Error(place.texte);
  const {images,fps,largeur,hauteur}=r.bilan,plan=p.plans[r.indice];
  const nom=(plan.titre||modele(plan.scene).nom).slice(0,80),crees=[];
  let cahier;
  try{
    const animations=dossier(fs.realpathSync(P.racine),'animations',crees);
    const id=identifiantAnimation(P,animations);
    const cible=dossier(animations,id,crees,true);
    const ecrire=(nom,b)=>{
      const f=path.join(cible,nom);
      fs.writeFileSync(f,b,{flag:'wx'});
      crees.push({f,st:voir(f)});
    };
    copierCalque(r,ecrire);
    const animation={id,nom,images,fps,largeur,hauteur,duree:images/fps,cree_le:new Date().toISOString()};
    ecrire('animation.json',JSON.stringify(animation,null,2));
    nouvelleVideoPreparee(P,{nom:'Avec calque · '+nom,copier:true},neuve=>{
      const it=P.nettoyerIndication({id:nouvelId(P.d,'I'),modele:'animation',...temps,animation});
      if(!it?.animation)throw Error('Impossible de poser le calque.');
      neuve.indications.push(it);
      const x=retenir(P,'plateau',null,{partition:p},neuve.id);
      cahier={id:neuve.id,revision:x.revision};
    });
  }catch(e){
    if(cahier)try{oublier(P,'plateau',cahier.revision,cahier.id);}catch{/* Le brouillon a changé. */}
    retirer(crees);
    throw e;
  }
  return reponseVideo(P,temps);
}
