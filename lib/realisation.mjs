// Outils de réalisation de la fenêtre. Aucune de ces routes n'est servie au téléphone.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {creerVideo,etatRendu} from './rendu.mjs';
import {sequence,cleProjetFenetre} from './commun.mjs';
import {donneesSequence} from './sequences.mjs';
import {listerVideos} from './publication.mjs';
import {analyser,nettoyer} from './journal.mjs';
import {lorsDuneLivraison} from './livraison.mjs';
import {fiche,retenir} from './cahier-realisation.mjs';
import {comparerFilms,examinerBrief,verifierFilm} from './lecture-film.mjs';
import {donnerAvisBrief,phrase} from './avis-realisation.mjs';
import {fragmentsDuProjet} from './fragments-rendu.mjs';
import {commandeInternationale} from './versions-internationales.mjs';
import {commandeTournage} from './assistant-tournage.mjs';
import {commandeProtection} from './protection-film.mjs';
import {commandeMemoire} from './memoire-montage.mjs';
import {commandeCarte} from './carte-trajet.mjs';
import {commandeAnime,fichierAnime} from './atelier-anime.mjs';
import {commandePlateau,fichierPlateau} from './studio-mouvement.mjs';
import {commandeReference} from './inspiration.mjs';
import {commandeSources} from './sources-recit.mjs';
import {commandeScenario} from './scenario.mjs';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {effacer,lireJson,ecrireJson} from './outils.mjs';

const apercus=new Map(), calculs=new Map();
const cle=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const identite=P=>[fs.realpathSync(P.racine),P.d.espace??null,P.d.sequence];
const contexteBrief=P=>cle([P.d.brief,P.d.sortie,P.d.langue,...identite(P)]);
const fichierBilan=(P,film)=>path.join(DOSSIER_SUPPORT,'realisation','controles',cle([...identite(P),film.revision])+'.json');
const courant=(P,c)=>c?.P===P && c.sequence===P.d.sequence &&
  (!c.action?.startsWith('anime-')||c.espace===(P.d.espace??null));

export function diagnostiquer(P,message=''){
  const manquants=P.d.medias.filter(m=>!m.chemin||!fs.existsSync(m.chemin));
  const pistes=analyser([{message:nettoyer(phrase(message,3000))}]).map(({cause,geste})=>({
    cause,geste,action:/quota|connectée/i.test(cause)?'connexions':/disque est plein/i.test(cause)?'cache':/déplacé/i.test(cause)?'medias':'reglages'}));
  if(/Timeout while extracting frame|time(?:d)? out|delayRender/i.test(message))pistes.unshift({
    cause:'Une image prend trop de temps à calculer.',geste:'Vérifie le passage à la tête de lecture avant de relancer le rendu.',action:'apercu'});
  if(manquants.length)pistes.unshift({cause:manquants.length===1?'1 média introuvable':manquants.length+' médias introuvables',geste:manquants.slice(0,6).map(m=>m.nom).join(' · '),action:'medias'});
  if(!etatRendu().ok)pistes.push({cause:'Le moteur de rendu est absent ou incomplet.',geste:'Vérifie « Fabriquer la vidéo » dans les réglages.',action:'reglages'});
  if(!P.d.montage.length)pistes.push({cause:'La vidéo ouverte est vide.',geste:'Propose une première coupe à partir de tes rushes.',action:'coupe'});
  if(!pistes.length && message)pistes.push({cause:'Cette panne demande une vérification.',geste:'Essaie le passage en cause et regarde les réglages du moteur.',action:'apercu'});
  return pistes;
}

// L'adresse temporaire reste attachée au projet et à la vidéo qui l'ont demandée.
export function fichierApercu(P,id) {
  const x=apercus.get(id);
  if(!x)return fichierPlateau(P,id)??fichierAnime(P,id);
  if(!courant(P,x)||x.fin<Date.now()||!fs.lstatSync(x.fichier,{throwIfNoEntry:false})?.isFile())return null;
  return x.fichier;
}
export function retirerApercu(id){
  const x=apercus.get(id);
  if(x){apercus.delete(id);return effacer(x.dossier);}
}

function travail(P,file,nom,fn,action){
  const id=randomUUID(),controle=new AbortController();
  const x={P,sequence:P.d.sequence,espace:P.d.espace??null,controle,action};
  if([...calculs.values()].some(t=>courant(P,t)&&!t.fini))throw Error('Une opération de réalisation est déjà en cours pour cette vidéo.');
  calculs.set(id,x);
  x.tache=file.ajouter(nom,async prog=>{
    try {
      controle.signal.throwIfAborted();
      if(!courant(P,x))throw Error('La vidéo a changé depuis la demande.');
      const avancer=(p,detail)=>{
        if((action==='plateau-calculer'||action.startsWith('anime-')||action.startsWith('longue-'))&&typeof detail==='string')x.detail=detail;
        prog(p);
      };
      x.reponse=await fn(avancer,controle.signal);
      controle.signal.throwIfAborted();
      return {id};
    }finally{
      // L’historique de la file garde la tâche. Libérer les images et les plans capturés.
      fn=null;
      x.fini=true;
      setTimeout(()=>calculs.delete(id),15*60000).unref();
    }
  },{type:'realisation',projet:cleProjetFenetre(P.racine),sequence:P.d.sequence});
  return {travail:id};
}

async function apercu(P,d,a,prog,{calque,signal,verifier}={}) {
  const fps=d.sortie.fps, duree=sequence(d).duree;
  const de=Math.max(0,Math.round(a.de*fps)/fps),fin=Math.min(duree,Math.round(a.a*fps)/fps);
  if(!Number.isFinite(a.de)||!Number.isFinite(a.a)||fin-de>30.001 || fin-de<1.5/fps)
    throw Error('Choisis un passage du montage de deux images à trente secondes.');
  if(!etatRendu().ok)throw Error('Installe le moteur de rendu dans Réglages pour voir l’aperçu final.');
  const id=randomUUID(),dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-apercu-'));
  const fichier=path.join(dossier,'extrait.mp4');
  try{
    const resultat=await creerVideo(P,{donnees:d,essai:{id,fichier,calque,signal},echelle:calque ? .5 : 1,passage:{de,a:fin}},prog);
    signal?.throwIfAborted();
    verifier?.();
    for(const [k,x] of apercus)if(x.P===P)retirerApercu(k);
    apercus.set(id,{P,sequence:d.sequence,dossier,fichier,fin:Date.now()+30*60000});
    setTimeout(()=>retirerApercu(id),30*60000).unref();
    return resultat;
  }catch(e){await effacer(dossier);throw e;}
}

function lireBilan(P,film){
  verifierFilm(P,film);
  const x=lireJson(fichierBilan(P,film));
  return x?.contexte===contexteBrief(P)?x:null;
}

const nomSuivi='verification-livraisons';
const controlesEnCours=new Set();
function controleActif(P,f){
  return [...controlesEnCours].some(x=>courant(P,x)&&x.film.revision===f.revision);
}

// La case est propre à une vidéo et à son espace. Le premier contrôle ne prend
// aucun forfait et n'écrase pas une relecture manuelle passée entre-temps.
export function suivreLesLivraisons(file,actif){
  let ouvert=true;
  const retirer=lorsDuneLivraison((P,sequence,film)=>{
    if(!ouvert||!actif(P)||sequence!==P.d.sequence)return;
    const choix=fiche(P,nomSuivi);
    if(!choix?.actif||controleActif(P,film)||lireBilan(P,film))return;
    const contexte=contexteBrief(P),suivi={P,film,sequence};
    const actuel=()=>ouvert&&actif(P)&&courant(P,suivi)&&contexte===contexteBrief(P)&&
      fiche(P,nomSuivi)?.revision===choix.revision&&!lireBilan(P,film);
    controlesEnCours.add(suivi);
    file.ajouter('Contrôle automatique du brief',async prog=>{
      try{
        if(!actuel())return;
        const bilan=await examinerBrief(P,{film},prog);
        if(!actuel())return;
        delete bilan.phrases;
        ecrireJson(fichierBilan(P,film),{...bilan,consignes:'',automatique:true,contexte,revision:randomUUID()});
        return {ecarts:bilan.lignes.filter(l=>l.etat==='écart').length,a_verifier:bilan.lignes.filter(l=>l.etat==='à vérifier').length};
      }finally{controlesEnCours.delete(suivi);}
    },{type:'controle-brief',projet:cleProjetFenetre(P.racine),sequence});
  });
  return ()=>{ouvert=false;retirer();};
}

export async function commandeRealisation(P,a,{file,projectionPrivee,actif=()=>true,occupe=()=>false}={}) {
  if(!actif()||a?.projet_attendu!==cleProjetFenetre(P.racine)||a.video_attendue!==P.d.sequence)
    throw Error('Le projet ou la vidéo a changé. Rouvre Réalisation.');
  const lancer=(nom,fn)=>travail(P,file,nom,fn,a.action);
  const ctx={lancer,actif,occupe,file,apercu};
  if(typeof a.action!=='string')throw Error('Commande de réalisation inconnue.');
  if(a.action.startsWith('projection-')&&projectionPrivee)return projectionPrivee.agir(P,a);
  if(a.action.startsWith('international-'))return commandeInternationale(P,a,ctx);
  if(a.action.startsWith('longue-')){
    const {commandeLongue}=await import('./ecriture-longue.mjs');
    return commandeLongue(P,a,ctx);
  }
  if(a.action.startsWith('scenario-'))return commandeScenario(P,a,ctx);
  if(a.action.startsWith('reference-'))return commandeReference(P,a,ctx);
  if(a.action.startsWith('sources-'))return commandeSources(P,a,ctx);
  if(a.action==='plateau-etat'){
    const enCours=[...calculs].find(([,x])=>courant(P,x)&&x.action==='plateau-calculer'&&!x.fini);
    ctx.renduActif=enCours?.[0]??null;
  }
  if(a.action.startsWith('plateau-'))return commandePlateau(P,a,ctx);
  if(a.action.startsWith('anime-')){
    const suivi=[...calculs].find(([,x])=>courant(P,x)&&x.action.startsWith('anime-')&&!x.fini);
    ctx.enCours=suivi?{id:suivi[0],action:suivi[1].action}:null;
    return commandeAnime(P,a,ctx);
  }
  if(a.action.startsWith('carte-'))return commandeCarte(P,a,ctx);
  if(a.action.startsWith('memoire-'))return commandeMemoire(P,a);
  if(a.action.startsWith('protection-'))return commandeProtection(P,a,ctx);
  if(a.action.startsWith('tournage-'))return commandeTournage(P,a,ctx);
  switch(a.action){
    case 'etat': {
      const films=listerVideos(P).map(({nom,titre,revision,duree})=>({nom,titre,revision,duree}));
      const dernier=file.etat().recents.find(x=>x.etat==='erreur' && ['rendu','export','realisation','controle-brief'].includes(x.meta?.type) && x.meta.projet===a.projet_attendu && x.meta.sequence===P.d.sequence);
      const erreur=phrase(a.erreur,1000)||phrase(dernier?.erreur,1000);
      const cache=await fragmentsDuProjet(P);
      const suivi=fiche(P,nomSuivi)??{actif:false,revision:null};
      return {films,cache,suivi,erreur:nettoyer(erreur),pistes:diagnostiquer(P,erreur),travail_actif:[...calculs].find(([,x])=>courant(P,x)&&!x.fini)?.[0]??null};
    }
    case 'vider':
      if(file.etat().en_cours||occupe())throw Error('Attends la fin du travail en cours.');
      return fragmentsDuProjet(P,{vider:true});
    case 'suivre':
    case 'arreter': {
      const x=calculs.get(a.id);
      if(!courant(P,x))throw Error('Ce travail n’est plus disponible pour cette vidéo.');
      if(a.action==='arreter')x.controle.abort();
      const {etat,progression,erreur}=x.tache;
      return {etat,progression,...(x.detail?{detail:x.detail}:{}),erreur:erreur?nettoyer(erreur):null,resultat:etat==='fini'?x.reponse:null};
    }
    case 'apercu': {
      const d=donneesSequence(P,P.d.sequence);
      return lancer('Aperçu du rendu',prog=>apercu(P,d,a,prog));
    }
    case 'comparer':return lancer('Recherche des retouches',prog=>comparerFilms(P,a,prog));
    case 'suivi-brief':
      if(typeof a.actif!=='boolean')throw Error('Choisis si tu veux vérifier les prochaines livraisons.');
      return retenir(P,nomSuivi,a.revision,{actif:a.actif});
    case 'bilan':return {bilan:lireBilan(P,a.film),en_cours:controleActif(P,a.film)};
    case 'viser': {
      const f=a.film,x=lireBilan(P,f),l=x?.lignes?.find(r=>r.numero===a.numero);
      if(!l||a.revision!==x.revision)throw Error('Ce contrôle a changé. Relis le brief.');
      if(!['validé','à reprendre',''].includes(a.choix))throw Error('Choix inconnu.');
      l.decision=a.choix;
      x.revision=randomUUID();
      ecrireJson(fichierBilan(P,f),x);
      return x;
    }
    case 'brief': {
      const contexte=contexteBrief(P);
      const verifier=()=>{
        if(!actif()||a.video_attendue!==P.d.sequence||contexte!==contexteBrief(P))throw Error('Le brief ou le montage a changé. Recommence le contrôle.');
        verifierFilm(P,a.film);
      };
      return lancer('Lecture du brief',async(prog,signal)=>{
        verifier();
        let bilan=await examinerBrief(P,a,prog);
        verifier(); prog(.8);
        if(a.avis===true)bilan=await donnerAvisBrief(P,a.film,bilan,signal);
        verifier();
        delete bilan.phrases;
        const ancien=lireBilan(P,a.film);
        for(const ligne of bilan.lignes){
          const avant=ancien?.lignes?.find(x=>x.numero===ligne.numero&&x.type===ligne.type&&x.demande===ligne.demande);
          if(avant?.decision)ligne.decision=avant.decision;
        }
        const x={...bilan,consignes:phrase(a.consignes,6000),contexte,revision:randomUUID()};
        ecrireJson(fichierBilan(P,a.film),x);
        return x;
      });
    }
    default:throw Error('Commande de réalisation inconnue.');
  }
}
