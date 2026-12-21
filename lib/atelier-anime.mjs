// Une seule feuille active par vidéo. Un calcul produit une proposition ou un aperçu,
// sans écrire dans le projet et sans décider à la place du dessinateur.
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {aJour,identiteProjet,signatureMontage,verifierDepart} from './cahier-realisation.mjs';
import {effacer} from './outils.mjs';
import {etatAnime} from './moteurs-anime.mjs';
import {feuilleAnime,feuilleFenetre,sauverAnime} from './feuille-anime.mjs';
import {verifierIntervalles,cadreMobile,protegerDecor} from './controle-anime.mjs';
import {interpolerAnime,rendreAnime} from './film-anime.mjs';
import {retirerRendu} from './pose-plateau.mjs';
import {poserAnime,exporterAnime} from './rangement-anime.mjs';
import {durees,raisonInterdite} from '../public/poses-anime.js';

const resultats=new Map(),duree=3600000;
let nettoyage=false;
const ici=(P,x)=>x?.P===P&&x.video===P.d.sequence&&x.projet===identiteProjet(P);
const actuel=(P,x,revision)=>ici(P,x)&&x.fin>Date.now()&&x.revision===revision&&x.signature===signatureMontage(P);
export function fichierAnime(P,id){
  const x=resultats.get(id);
  if(!x?.r||!ici(P,x)||x.fin<=Date.now()||x.signature!==signatureMontage(P))return null;
  try{
    const f=x.r.fichier,st=fs.lstatSync(f);
    if(st.isFile()&&fs.realpathSync(f)===x.chemin&&st.size===x.r.bilan.octets&&st.mtimeMs===x.modification)return f;
  }catch{/* Le système a pu nettoyer les aperçus. */}
  return null;
}
export function retirerAnime(id){
  const x=resultats.get(id);
  if(!x)return;
  resultats.delete(id);clearTimeout(x.minuteur);
  if(x.pieces)retirerRendu(x.pieces);
}
function resume(x){
  const {id,revision,r}=x;
  if(!r)return {id,revision,indice:x.indice,zone:x.zone,mesure:x.mesure};
  const {jpeg,...planche}=r.planche;
  return {id,revision,bilan:r.bilan,planche:{...planche,jpeg:jpeg.toString('base64')},notes:r.notes};
}
function retenir(P,contexte,contenu){
  const id=randomUUID(),x={P,id,...contexte,...contenu,fin:Date.now()+duree};
  if(x.r){
    x.chemin=fs.realpathSync(x.r.fichier);
    x.modification=fs.lstatSync(x.r.fichier).mtimeMs;
    // À la fermeture du logiciel, enlever uniquement les pièces encore à leur place.
    const {dossier,fichier,son,prises}=x.r;
    const fichiers=new Set([dossier,fichier,son,...prises.map(p=>p.film)].filter(Boolean));
    x.pieces=Array.from(fichiers,f=>{
      const st=fs.lstatSync(f);
      if(fs.realpathSync(f)!==f||!(f===dossier?st.isDirectory():st.isFile()))throw Error('Le dossier de l’aperçu a changé.');
      return {f,st};
    });
    if(!nettoyage){
      nettoyage=true;
      process.once('exit',()=>{for(const id of resultats.keys())retirerAnime(id);});
    }
  }
  for(const a of resultats.values())if(ici(P,a)&&!!a.r===!!x.r)retirerAnime(a.id);
  resultats.set(id,x);
  x.minuteur=setTimeout(()=>retirerAnime(id),duree).unref();
  return resume(x);
}

export async function commandeAnime(P,a,ctx){
  if(a.action==='anime-etat'){
    const {revision,plan}=feuilleAnime(P);
    const etat={revision,plan:plan?feuilleFenetre(plan):null,moteurs:etatAnime(),rendu:null,proposition:null,enCours:ctx.enCours};
    for(const x of resultats.values())if(actuel(P,x,revision)){
      if(!x.r)etat.proposition=resume(x);
      else if(fichierAnime(P,x.id))etat.rendu=resume(x);
    }
    return etat;
  }
  if(ctx.enCours)throw Error('Le calcul de cette vidéo est encore en cours.');
  if(a.action==='anime-enregistrer'){
    const resultat=sauverAnime(P,a.revision,a.plan);
    for(const x of resultats.values())if(ici(P,x))retirerAnime(x.id);
    return resultat;
  }
  if(typeof a.revision!=='string'||!a.revision)throw Error('Enregistre tes dessins avant de continuer.');
  const {revision,plan}=feuilleAnime(P,a.revision);
  if(!plan)throw Error('La feuille de dessin est introuvable.');
  const contexte={revision,projet:identiteProjet(P),video:P.d.sequence,signature:signatureMontage(P)};
  function verifier(){
    verifierDepart(P,a,ctx,{ecrire:a.action==='anime-poser',signature:contexte.signature});
    if(identiteProjet(P)!==contexte.projet)throw Error('L’espace de travail a changé.');
    aJour(P,'anime',revision);
  }
  const x=resultats.get(a.id);
  switch(a.action){
    case 'anime-intervalles':{
      const raison=raisonInterdite(plan,a.indice);
      if(raison)throw Error(raison);
      if(!etatAnime().tooncrafter)throw Error('ToonCrafter n’est pas installé.');
      return ctx.lancer('Dessin des intervalles',async(prog,signal)=>{
        verifier();
        const {intervalles,mesure}=await interpolerAnime(plan,a.indice,prog,signal);
        signal.throwIfAborted();verifier();
        const zone=cadreMobile(plan.dessins[a.indice].rvb,plan.dessins[a.indice+1].rvb);
        return retenir(P,contexte,{indice:a.indice,intervalles,mesure,zone});
      });
    }
    case 'anime-proposition':
    case 'anime-ecarter':{
      if(!actuel(P,x,revision)||!x.intervalles)throw Error('Cette proposition a expiré. Tes clés restent intactes.');
      if(a.action==='anime-ecarter'){retirerAnime(a.id);return {ok:true};}
      const poses=[plan.dessins[x.indice].rvb,...x.intervalles.map(s=>Buffer.from(s,'base64')),plan.dessins[x.indice+1].rvb];
      const decor=!!x.zone&&a.decor===true;
      const resultat=decor?protegerDecor(poses,x.zone):poses;
      const intervalles=decor?resultat.slice(1,-1).map(d=>d.toString('base64')):x.intervalles;
      return {...resume(x),intervalles,decor,controle:verifierIntervalles(resultat)};
    }
    case 'anime-calculer':
      return ctx.lancer('Rendu du dessin animé',async(prog,signal)=>{
        verifier();
        const r=await rendreAnime(plan,prog,signal);
        try{
          signal.throwIfAborted();verifier();
          return retenir(P,contexte,{r});
        }catch(e){await effacer(r.dossier);throw e;}
      });
    case 'anime-annoter':{
      if(!actuel(P,x,revision)||!fichierAnime(P,a.id))throw Error('La vidéo à relire a changé.');
      const {images,indice}=durees(plan.dessins);
      if(!Number.isInteger(a.image)||a.image<0||a.image>=images||typeof a.texte!=='string'||a.texte.length>320)
        throw Error('Choisis une image et une remarque courte.');
      const texte=a.texte.replace(/[\x00-\x1f\x7f]/g,' ').trim();
      const notes=x.r.notes.filter(n=>n.image!==a.image);
      if(texte)notes.push({image:a.image,dessin:indice(a.image)+1,seconde:a.image/plan.fps,texte});
      x.r.notes=notes.sort((a,b)=>a.image-b.image);
      return {notes:x.r.notes};
    }
    case 'anime-poser':
    case 'anime-exporter':{
      if(a.confirme!==true)throw Error('Confirme cette opération.');
      const poser=a.action==='anime-poser';
      if((poser||a.id!=null)&&(!actuel(P,x,revision)||!fichierAnime(P,a.id)))
        throw Error('Cet aperçu a expiré ou le montage a changé. Recalcule le film.');
      const controle=()=>{
        verifier();
        if(x&&!fichierAnime(P,a.id))throw Error('Le film a été remplacé pendant la préparation.');
      };
      if(poser)return poserAnime(P,plan,x.r,controle);
      return exporterAnime(P,plan,x?.r,controle,{ouvrir:a.ouvrir===true,montrerDossier:a.montrer===true});
    }
    default:throw Error('Commande de dessin inconnue.');
  }
}
