// Les images d’une feuille sont des pixels RVB de taille fixe. Aucun chemin, SVG, code ou nom
// de moteur relu depuis une feuille ne sert à ouvrir un fichier ou à lancer une commande.
import {deflateRawSync,inflateRawSync} from 'node:zlib';
import {fiche,retenir,aJour} from './cahier-realisation.mjs';
import {largeur,hauteur,octets,limitePlan,rappelsDessin,reglerFeuille} from '../public/poses-anime.js';

export const limiteFeuille=limitePlan;
function exiger(ok,texte){if(!ok)throw Error(texte);}
export function decoderRvb(s){
  const erreur='Le dessin doit mesurer '+largeur+' × '+hauteur+' pixels.';
  exiger(typeof s==='string'&&s.length===octets*4/3,erreur);
  const b=Buffer.from(s,'base64');
  exiger(b.length===octets&&b.toString('base64')===s,erreur);
  return b;
}
export function verifierFeuille(p,depuisDisque=false){
  return reglerFeuille(p,(d,i)=>{
    let rvb;
    if(depuisDisque){
      try{
        if(typeof d.z!=='string'||d.z.length>octets*1.5)throw Error();
        rvb=inflateRawSync(Buffer.from(d.z,'base64'),{maxOutputLength:octets});
        if(rvb.length!==octets)throw Error();
      }catch{throw Error('Dessin '+(i+1)+' illisible dans le brouillon.');}
    }else rvb=decoderRvb(d.rvb);
    return {rvb};
  });
}
export function feuilleFenetre(p){
  return {...p,dessins:p.dessins.map(d=>({...d,rvb:d.rvb.toString('base64')}))};
}
export function feuilleDisque(p){
  return {...p,dessins:p.dessins.map(d=>({duree:d.duree,coupe:d.coupe,...rappelsDessin(d),z:deflateRawSync(d.rvb,{level:1}).toString('base64')}))};
}
export function feuilleAnime(P,revision){
  const x=revision===undefined?fiche(P,'anime'):aJour(P,'anime',revision);
  if(!x)return {revision:null,plan:null};
  return {revision:x.revision,plan:verifierFeuille(x.plan,true)};
}
export function sauverAnime(P,revision,plan){
  const p=verifierFeuille(plan);
  const x=retenir(P,'anime',revision,{plan:feuilleDisque(p)});
  return {revision:x.revision};
}
