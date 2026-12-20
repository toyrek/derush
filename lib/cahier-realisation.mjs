// Les brouillons locaux restent attachés au projet, à son espace et à sa vidéo.
// Aucun chemin fourni par la fenêtre ou par l'IA ne sert de destination.
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {ecrireJson,lireJson} from './outils.mjs';
import {listerSequences} from './sequences.mjs';
import {EXT_VIDEOS,EXT_IMAGES,EXT_SONS,sequence} from './commun.mjs';

export const empreinte=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const identiteProjet=P=>empreinte([fs.realpathSync(P.racine),P.d.espace??null]);
const adresse=(P,nom,video)=>path.join(DOSSIER_SUPPORT,'realisation','cahiers',identiteProjet(P),empreinte([nom,video??P.d.sequence])+'.json');
export const fiche=(P,nom,video)=>lireJson(adresse(P,nom,video))??null;
export function aJour(P,nom,revision,video) {
  const x=fiche(P,nom,video);
  if((x?.revision??null)!==(revision??null))throw Error('Une autre modification a été enregistrée. Rouvre cette rubrique.');
  return x;
}
export function retenir(P,nom,revision,donnees,video){
  aJour(P,nom,revision,video);
  const x={...donnees,revision:randomUUID()};
  ecrireJson(adresse(P,nom,video),x);
  return x;
}
export function oublier(P,nom,revision,video){
  aJour(P,nom,revision,video);
  fs.rmSync(adresse(P,nom,video),{force:true});
}
export const signatureMontage=P=>empreinte([P.d.sequence,P.d.sortie,P.d.montage,P.d.indications,P.d.superpositions]);
export function verifierDepart(P,a,ctx,{ecrire=false,signature=null}={}){
  if(!ctx.actif()||a.video_attendue!==P.d.sequence||signature&&signature!==signatureMontage(P))
    throw Error('Le montage a changé. Rouvre la rubrique.');
  if(ecrire&&ctx.occupe())throw Error('Attends la fin du travail en cours.');
}

export function fichierLocal(m,types=['video']){
  const chemin=m?.chemin;
  const type=m?.type??'video';
  if(typeof chemin!=='string'||!path.isAbsolute(chemin)||!types.includes(type)||chemin.includes('\0')||
    !(type==='image'?EXT_IMAGES:type==='audio'?EXT_SONS:EXT_VIDEOS).test(chemin))throw Error('Choisis un média du projet.');
  let st;
  try { st=fs.lstatSync(chemin); } catch { /* déplacé */ }
  if(!st?.isFile())throw Error('Le fichier de « '+String(m.nom??'ce plan').slice(0,100)+' » a été déplacé ou remplacé.');
  return {chemin,signature:empreinte([m.id,fs.realpathSync(chemin),st.size,st.mtimeMs,m.duree,m.fps])};
}

export function reponseVideo(P,resultat={}){
  return {projet:P.d,sequence:P.d.sequence,sequences:listerSequences(P),
    resultat:{duree_s:sequence(P.d).duree,plans:P.d.montage.length,...resultat}};
}

// Une transcription de rush peut être longue. Ne garder que les mots horodatés attendus.
export function motsDuMedia(P,id){
  if(!/^M\d{1,9}$/.test(id)||!P.media(id))return [];
  const dossier=path.join(P.cache,'medias',id),chemin=path.join(dossier,'mots.json');
  try{
    const st=fs.lstatSync(chemin);
    if(!st.isFile()||st.size>32000000||!fs.realpathSync(chemin).startsWith(fs.realpathSync(P.racine)+path.sep))return [];
    const mots=lireJson(chemin)?.mots;
    return Array.isArray(mots)?mots.filter(w=>typeof w?.t==='string'&&Number.isFinite(w.d)&&Number.isFinite(w.f)&&w.f>=w.d):[];
  }catch{return [];}
}
