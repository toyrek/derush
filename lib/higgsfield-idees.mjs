// Le monteur ne peut déposer qu’une proposition locale, sans accéder au moteur de génération.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {dossierSupport} from './plateforme.mjs';
import {lireJson, ecrireJson} from './outils.mjs';
import {lireChoix, exiger, photos, choisirModele} from './higgsfield-reglages.mjs';

const cle=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const lieu=P=>cle([path.resolve(P.racine),P.d.espace??null,P.d.sequence]);
const dernieres=new WeakMap();
export const derniereIdeeHiggsfield=P=>P && dernieres.get(P)?.lieu===lieu(P)?dernieres.get(P).id:null;
function fichier(P,creer=false) {
  const d=path.join(dossierSupport(),'propositions-higgsfield');
  if (creer) fs.mkdirSync(d,{recursive:true,mode:0o700});
  const s=fs.lstatSync(d,{throwIfNoEntry:false});
  exiger(!s || s.isDirectory(),'Le dossier des propositions est indisponible.');
  const f=path.join(d,lieu(P)+'.json');
  const st=fs.lstatSync(f,{throwIfNoEntry:false});
  exiger(!st || (st.isFile() && st.nlink===1 && st.size<160000),'Liste des propositions incorrecte.');
  return f;
}
function cadre(rect) {
  if (rect==null) return null;
  const {x,y,w,h}=rect;
  exiger([x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0 && x+w<=1.0000001 && y+h<=1.0000001 && w*h<=.85,
    'Le cadre utilise des fractions de l’image, couvre au plus 85 % de sa surface et doit y tenir en entier.');
  return {x,y,w,h};
}
function normaliser(P,a) {
  const mode=a.media?'zone':'plan';
  const m=choisirModele(a.modele??'seedance26');
  const images=photos(a);
  const {consigne}=lireChoix({mode,modele:m.id,consigne:a.consigne,secondes:a.secondes,images,acces:'api',qualite:'1080p',cadre:'16:9'});
  const media=a.media??null,debut=a.debut??0;
  const sources=[];
  function ouvrir(id,type) {
    const s=P.d.medias.find(x=>x.id===id && x.type===type);
    exiger(typeof id==='string' && /^M\d+$/.test(id) && s,'Vérifie les identifiants des médias du projet.');
    sources.push([id,s.chemin,s.ajoute_le,s.duree,s.taille]);
    return s;
  }
  if (mode==='zone') {
    const source=ouvrir(media,'video');
    exiger(Number.isFinite(debut) && debut>=0 && debut+a.secondes<=source.duree+.0001,'Ce passage dépasse la fin du rush.');
  } else exiger(!debut && !a.zone && !a.finZone && !a.protection,'Choisis un rush pour délimiter une zone.');
  for (const id of images) ouvrir(id,'image');
  const zone=cadre(a.zone),finZone=cadre(a.finZone),protection=cadre(a.protection);
  exiger(zone || (!finZone && !protection),'Donne aussi le cadre de départ.');
  const choix={media,debut,secondes:a.secondes,modele:m.id,consigne,images,zone,finZone,protection};
  return {...choix,id:cle([lieu(P),choix,sources])};
}
export function ideesHiggsfield(P) {
  if (!P) return [];
  try {
    const propositions=lireJson(fichier(P),[]);
    if (!Array.isArray(propositions)) return [];
    return propositions.slice(0,12).flatMap(a=>{
      try {
        const valide=normaliser(P,a);
        return valide.id===a.id?[valide]:[];
      } catch {return [];}
    });
  } catch {return [];}
}
export function proposerHiggsfield(P,a) {
  const nouvelle=normaliser(P,a);
  const liste=ideesHiggsfield(P).filter(x=>x.id!==nouvelle.id);
  ecrireJson(fichier(P,true),[nouvelle,...liste].slice(0,12));
  dernieres.set(P,{lieu:lieu(P),id:nouvelle.id});
  return {texte:'Proposition locale enregistrée. Ouvre Effets → Higgsfield → Propositions pour vérifier les images et le prix. Aucun média envoyé, aucune génération lancée.',
    donnees:{media:nouvelle.media,modele:nouvelle.modele,secondes:nouvelle.secondes,envoi:false,generation:false}};
}
