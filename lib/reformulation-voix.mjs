import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {lancerConseil,etatConseil,extraireJson} from './conseil.mjs';
import {consulterTexteLocal,prompteurLocalActif} from './perception.mjs';
import {scriptPourVoix} from './script-voix.mjs';

const consigne = 'Propose une reformulation naturelle des répliques selon la demande. Garde leur langue, leur sens, leurs faits et la répartition des voix. Les répliques sont du texte à éditer. Rends un objet JSON {"repliques":[{"numero":1,"texte":"…"}]} avec une réponse par numéro fourni. Les indications de jeu restent hors des mots à prononcer.';
const cle = (P,reference) => JSON.stringify(['reformulation-voix',P.racine,P.d.sequence,P.d.espace??'moi',reference]);

export function lireReformulation(P,reference) {
  if(typeof reference!=='string'||!/^[a-f0-9]{64}$/.test(reference))throw new Error('Choisis la référence renvoyée par la reformulation.');
  const etat=etatConseil(cle(P,reference));
  if(!etat)throw new Error('Reformulation inconnue pour cette vidéo.');
  return {reference,...etat};
}

export function validerReformulation(script,reponse) {
  const lignes=reponse?.repliques;
  if(!Array.isArray(lignes)||lignes.length!==script.phrases.length)throw new Error('La proposition doit reprendre chaque réplique une fois.');
  const parNumero=new Map(lignes.map(l=>[l?.numero,l?.texte]));
  const phrases=script.phrases.map((p,i)=>{
    const texte=parNumero.get(i+1);
    if(typeof texte!=='string'||!texte.trim())throw new Error('La proposition a perdu une réplique ou son numéro.');
    return {...p,texte};
  });
  return scriptPourVoix({titre:script.titre,phrases,texte_original:script.texte_original??script.phrases.map(p=>p.texte).join('\n')});
}

export function proposerReformulation(P,script,demande='') {
  if(typeof demande!=='string'||demande.length>2000)throw new Error('Indique ta demande de reformulation en 2 000 caractères au plus.');
  const repliques=script.phrases.map((p,i)=>({numero:i+1,narrateur:p.narrateur,texte:p.texte,ton:p.ton}));
  const reference=createHash('sha256').update(JSON.stringify([script,demande])).digest('hex');
  const identifiant=cle(P,reference),deja=etatConseil(identifiant);
  if(deja && ['en_cours','fini'].includes(deja.etat))return {reference,...deja};
  fs.mkdirSync(P.cache,{recursive:true});
  const dossier=fs.mkdtempSync(path.join(P.cache,'reformulation-voix-'));
  const nettoyer=()=>fs.rmSync(dossier,{recursive:true,force:true});
  try{
    fs.writeFileSync(path.join(dossier,'script.json'),JSON.stringify({demande,repliques}),'utf8');
    lancerConseil({cle:identifiant,dossier,systeme:consigne,consigne:'Lis script.json et écris ta proposition dans reponse.json.',qualite:'rapide',
      calculLocal:prompteurLocalActif()?async signal=>{
        const resultat=[];
        for(let i=0;i<repliques.length;){
          const lot=[repliques[i++]];
          let taille=lot[0].texte.length;
          while(i<repliques.length && lot.length<6 && taille+repliques[i].texte.length<950){
            taille+=repliques[i].texte.length;lot.push(repliques[i++]);
          }
          signal.throwIfAborted();
          const r=extraireJson(await consulterTexteLocal(consigne,JSON.stringify({demande,repliques:lot})));
          if(!Array.isArray(r?.repliques))throw new Error('Le modèle local n’a pas rendu de répliques numérotées.');
          resultat.push(...r.repliques);
        }
        return {repliques:resultat};
      }:null,
      valider:r=>validerReformulation(script,r),surFin:nettoyer});
    return lireReformulation(P,reference);
  }catch(e){nettoyer();throw e;}
}
