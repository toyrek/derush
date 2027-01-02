// Une proposition déjà refusée ou transmise ne doit pas revenir comme neuve au redémarrage.
// Rien ici ne vaut autorisation. Les bons temporaires ne quittent pas la fenêtre et le serveur.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {dossierSupport} from './plateforme.mjs';
import {ecrireJson} from './outils.mjs';
import {exiger,modeles,RefusHiggsfield} from './higgsfield-reglages.mjs';

export const lieuPropositions=P=>createHash('sha256').update(JSON.stringify([path.resolve(P.racine),P.d.espace??null,P.d.sequence])).digest('hex');
export const cleIdee=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
export const etapesDurables=['refuse','envoi','attente','fini','importe','modere','annule','echec'];
const erreur='Impossible de vérifier les décisions précédentes. Aucun nouvel envoi depuis une proposition.';
export function fichierIdees(P,creer=false,avis=false) {
  const d=path.join(dossierSupport(),'propositions-higgsfield');
  if (creer) fs.mkdirSync(d,{recursive:true,mode:0o700});
  const s=fs.lstatSync(d,{throwIfNoEntry:false});
  exiger(!s || s.isDirectory(),'Le dossier des propositions est indisponible.');
  const f=path.join(d,lieuPropositions(P)+(avis?'.avis.json':'.json'));
  const st=fs.lstatSync(f,{throwIfNoEntry:false});
  exiger(!st || (st.isFile() && st.nlink===1 && st.size<160000),'Liste des propositions incorrecte.');
  return f;
}
function verifier(x) {
  exiger(cleIdee(x?.idee) && (x.id===x.idee||typeof x.id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x.id)) &&
    etapesDurables.includes(x.etat) && Number.isSafeInteger(x.date) && modeles.some(m=>m.id===x.modele),erreur);
  const {id,idee,etat,date,modele,media,prix,acces}=x;
  const r={id,idee,etat,date,modele};
  if(typeof media==='string'&&/^M\d+$/.test(media))r.media=media;
  if(['api','cli','studio'].includes(acces)){
    r.acces=acces;
    if(Number.isFinite(prix)&&prix>=0){r.prix=prix;r.unite=acces==='api'?'usd':'credits';}
  }
  return r;
}
export function avisEffets(P) {
  if(!P)return [];
  try {
    const f=fichierIdees(P,false,true);
    if(!fs.existsSync(f))return [];
    const liste=JSON.parse(fs.readFileSync(f,'utf8'));
    exiger(Array.isArray(liste)&&liste.length<=256,erreur);
    return liste.map(verifier);
  }catch{throw new RefusHiggsfield(erreur);}
}
export function retenirAvis(P,r) {
  const liste=avisEffets(P);
  const avant=liste.find(x=>x.idee===r.idee);
  // Deux aperçus du même plan ne peuvent pas consommer la même proposition.
  exiger(!avant||avant.id===r.id&&avant.etat!=='refuse'&&r.etat!=='refuse', 'Cette proposition a déjà été traitée.');
  ecrireJson(fichierIdees(P,true,true),[verifier(r),...liste.filter(x=>x.idee!==r.idee)].slice(0,256));
}
export function verifierIdee(P,idee) {
  if(!idee)return;
  const vue=avisEffets(P).find(x=>x.idee===idee);
  exiger(!vue,vue?.etat==='refuse'?'Cette proposition a été refusée. Ne la relance pas.':'Cette proposition a déjà été transmise. Consulte suivre_effets.');
}
