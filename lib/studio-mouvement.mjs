// Commandes locales de Réalisation. L’écran ne nomme aucun dossier. Un aperçu
// appartient au projet et à la vidéo qui l’ont demandé, pendant une heure.
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fiche,retenir,aJour,signatureMontage,verifierDepart,identiteProjet,empreinte} from './cahier-realisation.mjs';
import {effacer} from './outils.mjs';
import {scenes,modele,champsBrief,choixCamera,accents,musiques,partitionInitiale,partitionPropre,planInitial,planPropre} from '../modeles/toiles/plateau/partition.js';
import {importerPiece,piecePlateau,limitePiece} from './plateau-objets.mjs';
import {memoirePlateau,rendrePlateau} from './rendu-plateau.mjs';
import {consignePlateau,imaginerPlateau,relireAvecConseil} from './direction-plateau.mjs';
import {poserPlateau,conserverDocument,conserverPlateau,positionCalque,preparerCalque,calquePourEssai,superposerPlateau} from './pose-plateau.mjs';
import {exemples,exemplePlateau} from './exemples-plateau.mjs';
import {limiteTransfert,ouvrirCopie} from './transfert-plateau.mjs';
import {liste,phrase} from './avis-realisation.mjs';
import {reliefDisponible} from './viseur-plateau.mjs';

const apercus=new Map();
const dureeApercu=60*60*1000;
const enCours=(P,x)=>x?.P===P&&x.video===P.d.sequence&&x.projet===identiteProjet(P)&&x.fin>Date.now();
export function fichierPlateau(P,id){
  const x=apercus.get(id);
  if(!enCours(P,x))return null;
  try{
    const f=x.r.fichier,st=fs.lstatSync(f);
    if(st.isFile()&&fs.realpathSync(f)===x.chemin&&st.size===x.r.bilan.octets&&st.mtimeMs===x.modification)return f;
  }catch{/* Le dossier temporaire a pu être nettoyé. */}
  return null;
}
export function retirerPlateau(id){
  const x=apercus.get(id);
  if(!x)return;
  apercus.delete(id);
  clearTimeout(x.minuteur);
  return effacer(x.r.dossier);
}
const publicRendu=x=>({id:x.id,mode:x.r.mode,indice:x.r.indice,revision:x.revision,nom:x.nom,bilan:x.r.bilan,
  planche:x.r.planche.toString('base64'),accents:x.r.accents?.toString('base64'),avis:x.avis,notes:x.notes});
function temoins(P){
  return [...apercus.values()].filter(x=>enCours(P,x)&&fichierPlateau(P,x.id)).reverse();
}
function inscrire(P,revision,p,r){
  const id=randomUUID(),video=P.d.sequence,projet=identiteProjet(P);
  const x={id,P,video,projet,nom:p.nom,partition:p,r,revision,cle:empreinte(p),signature:signatureMontage(P),
    chemin:fs.realpathSync(r.fichier),modification:fs.lstatSync(r.fichier).mtimeMs,fin:Date.now()+dureeApercu,notes:[],avis:null};
  apercus.set(id,x);
  x.minuteur=setTimeout(()=>retirerPlateau(id),dureeApercu).unref();
  // Deux versions complètes restent comparables, même après un essai isolé.
  const comptes={};
  for(const a of temoins(P)){
    const k=a.r.indice===null?'films':'plans';
    comptes[k]=(comptes[k]??0)+1;
    if(comptes[k]>2)void retirerPlateau(a.id);
  }
  return publicRendu(x);
}
function notesPropres(a,bilan){
  if(!Array.isArray(a)||a.length>32)throw Error('Garde au plus 32 annotations pour cette version.');
  return a.map(n=>{
    if(!Number.isInteger(n?.image)||n.image<0||n.image>=bilan.images||!phrase(n.raison))throw Error('Précise l’image et le point à revoir.');
    return {image:n.image,raison:phrase(n.raison,260),geste:phrase(n.geste,260),reglee:n.reglee===true};
  });
}
function bibliotheque(P){
  const x=fiche(P,'motifs','projet'),motifs=[];
  for(const m of liste(x?.motifs).slice(0,32)){
    if(typeof m?.id!=='string'||!/^[a-f0-9-]{36}$/.test(m.id))continue;
    try{motifs.push({id:m.id,nom:phrase(m.nom,64),plan:planPropre(m.plan,60)});}catch{/* Un ancien modèle illisible est ignoré. */}
  }
  return {revision:x?.revision??null,motifs};
}
function gererMotifs(P,a){
  const b=bibliotheque(P);
  if(a.action==='plateau-garder'){
    const plan=planPropre(a.plan,60);
    if(b.motifs.length>=32)throw Error('Retire un modèle avant d’en conserver un autre.');
    b.motifs.unshift({id:randomUUID(),nom:phrase(a.nom,64)||plan.titre||modele(plan.scene).nom,plan});
  }else{
    if(a.confirme!==true||!b.motifs.some(m=>m.id===a.id))throw Error('Choisis le modèle à retirer.');
    b.motifs=b.motifs.filter(m=>m.id!==a.id);
  }
  return retenir(P,'motifs',a.revisionMotifs,{motifs:b.motifs},'projet');
}
function etat(P){
  const x=fiche(P,'plateau'),reference=fiche(P,'reference');
  const partition=x?partitionPropre(x.partition):partitionInitiale();
  const relief=reliefDisponible();
  if(!x){
    if(!relief){
      partition.plans=[planInitial('titre')];
      partition.nom=partition.plans[0].titre;
    }
    if(['vertical','horizontal','carre'].includes(P.d.sortie?.preset))partition.format=P.d.sortie.preset;
    if([24,25,30,50,60].includes(P.d.sortie?.fps))partition.fps=P.d.sortie.fps;
  }
  return {partition,exemples,relief,revision:x?.revision??null,scenes:scenes.map(s=>({...s,plan:planInitial(s.id)})),choixCamera,accents,musiques,champsBrief,
    limitePiece,limiteTransfert,couleurs:liste(reference?.couleurs).filter(c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)).slice(0,5),
    memoire:memoirePlateau(P),bibliotheque:bibliotheque(P),rendus:temoins(P).map(publicRendu)};
}
function lireRendu(P,id){
  if(!fichierPlateau(P,id))throw Error('Cette version a expiré ou a changé. Calcule-la de nouveau.');
  return apercus.get(id);
}

export async function commandePlateau(P,a,ctx){
  if(a.action==='plateau-etat')return {...etat(P),renduActif:ctx.renduActif};
  if(a.action==='plateau-exemple'){
    const partition=await exemplePlateau(P,a);
    verifierDepart(P,a,ctx);
    return {partition};
  }
  if(a.action==='plateau-voir-piece'){
    const x=piecePlateau(P,a);
    if(!x)throw Error('Choisis la pièce du plan.');
    return {piece:x.format==='png'?x.octets.toString('base64'):JSON.parse(x.octets)};
  }
  if(a.action==='plateau-piece'){
    const x=await importerPiece(P,a);
    verifierDepart(P,a,ctx);
    return x;
  }
  if(a.action==='plateau-garder'||a.action==='plateau-retirer')return gererMotifs(P,a);
  if(a.action==='plateau-vider'&&a.confirme===true)return memoirePlateau(P,{vider:true});
  if(a.action==='plateau-conserver'&&a.confirme===true){
    const x=lireRendu(P,a.id);
    return conserverPlateau(P,x,()=>{verifierDepart(P,a,ctx);lireRendu(P,a.id);},{ouvrir:a.montrer===true,hyperframes:a.hyperframes===true});
  }
  if(a.action==='plateau-notes'){
    const x=lireRendu(P,a.id);
    x.notes=notesPropres(a.notes,x.r.bilan);
    return {notes:x.notes};
  }
  if(a.action==='plateau-archive')return ouvrirCopie(P,a.copie,()=>verifierDepart(P,a,ctx));
  if(a.action==='plateau-lire'){
    const partition=partitionPropre(a.partition),absentes=[];
    partition.plans.forEach((plan,i)=>{
      try{piecePlateau(P,plan);}
      catch{absentes.push(i+1);plan.piece=null;}
    });
    return {partition,absentes};
  }
  if(a.action==='plateau-enregistrer'){
    const partition=partitionPropre(a.partition);
    const avant=aJour(P,'plateau',a.revision);
    if(avant&&empreinte(avant.partition)===empreinte(partition))return {partition,revision:avant.revision};
    return retenir(P,'plateau',a.revision,{partition});
  }
  const relire=()=>{
    verifierDepart(P,a,ctx);
    const actuel=aJour(P,'plateau',a.revision);
    if(!actuel)throw Error('Enregistre le découpage pour continuer.');
    return partitionPropre(actuel.partition);
  };
  const p=relire();
  if(a.action==='plateau-document'&&a.confirme===true)return conserverDocument(P,p,a);
  if(a.action==='plateau-calculer'){
    return ctx.lancer('Studio mouvement · rendu et relecture',async(prog,signal)=>{
      relire();
      const r=await rendrePlateau(P,p,{mode:a.mode,indice:a.indice,signal,prog});
      try{
        signal.throwIfAborted();relire();
        return {...inscrire(P,a.revision,p,r),memoire:memoirePlateau(P)};
      }catch(e){await effacer(r.dossier);throw e;}
    });
  }
  if(a.action==='plateau-idees'&&a.avis===true)return ctx.lancer('Studio mouvement · pistes de réalisation',async(prog,signal)=>{
    relire();prog(.1);
    const idees=await imaginerPlateau(p,signal);
    relire();prog(1);
    return {idees};
  });
  const x=a.id?lireRendu(P,a.id):null;
  if(x&&(x.revision!==a.revision||x.cle!==empreinte(p)))throw Error('Ce rendu précède les derniers changements. Recalcule le film.');
  if(a.action==='plateau-brief'){
    if(x&&x.r.indice!==null)throw Error('Choisis une version complète du film.');
    return {texte:consignePlateau(p,{bilan:x?.r.bilan,notes:[...(x?.notes??[]),...(x?.avis?.points??[])]})};
  }
  if(x&&a.action==='plateau-avis'&&a.avis===true)return ctx.lancer('Studio mouvement · lecture des neuf vues',async(prog,signal)=>{
    relire();lireRendu(P,a.id);prog(.1);
    const avis=await relireAvecConseil(p,x.r,signal);
    relire();lireRendu(P,a.id);x.avis=avis;prog(1);
    return {avis};
  });
  if(x&&a.confirme===true){
    const verifier=()=>{
      verifierDepart(P,a,ctx,{ecrire:true,signature:x.signature});
      relire();lireRendu(P,a.id);
    };
    if(a.action==='plateau-poser')return poserPlateau(P,x.r,p,verifier);
    if(a.action==='plateau-preparer-calque'||a.action==='plateau-essayer-calque'){
      verifier();
      const {debut,fin}=positionCalque(P,x.r,p,a.image);
      const essai=a.action==='plateau-essayer-calque';
      return ctx.lancer(essai?'Studio mouvement · aperçu sur le montage':'Studio mouvement · calque',async(prog,signal)=>{
        verifier();
        await preparerCalque(x.r,t=>prog(essai ? .15*t : t),signal);
        verifier();
        if(essai){
          const calque=calquePourEssai(P,x.r,p,a.image);
          return ctx.apercu(P,structuredClone(P.d),{de:debut,a:fin},t=>prog(.15+.85*t),{calque,signal,verifier});
        }
        return {pret:true};
      });
    }
    if(a.action==='plateau-superposer'){
      verifier();
      return superposerPlateau(P,x.r,p,a.image);
    }
  }
  throw Error('Choisis une action du Studio mouvement et confirme-la si nécessaire.');
}
