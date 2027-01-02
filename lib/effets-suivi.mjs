// Ce que le monteur et le MCP ont le droit de connaître, jamais le bon de paiement,
// l’adresse du média, un jeton, l’identité du compte ou le texte envoyé.
import {avisEffets,retenirAvis,cleIdee,etapesDurables,lieuPropositions as lieu} from './effets-decisions.mjs';
import {consulterPlafonds} from './effets-budget.mjs';
import {moteur} from './higgsfield-acces.mjs';
const traces=new WeakMap(),connexions=new Map();
export function observationEffets(acces,ok,modeles=null) {
  const liste=ok?(modeles??verificationEffets(acces)?.modeles):null;
  connexions.set(acces,{ok:!!ok,modeles:Array.isArray(liste)?[...liste]:null,date:Date.now()});
}
export function verificationEffets(acces) {
  const etat=connexions.get(acces);
  return etat && Date.now()-etat.date<600000 ? etat : null;
}
export function temoinsEffets(P) {
  if(!P)return ()=>{};
  const scope=lieu(P);
  return (id,etat,donnees={})=>{
    if(lieu(P)!==scope)return;
    const ancien=traces.get(P);
    const liste=ancien?.scope===scope?ancien.liste:[];
    const {idee,modele,acces,media,prix,motif,limite}=donnees;
    const rep={id,etat,date:Date.now(),...(cleIdee(idee)?{idee}:{}),
      ...(modele?{modele}:{}),...(acces?{acces}:{}),
      ...(typeof media==='string'&&/^M\d+$/.test(media)?{media}:{}),
      ...(Number.isFinite(prix)?{prix,unite:acces==='api'?'usd':'credits'}:{}),...(motif?{motif}:{}),
      ...(Number.isSafeInteger(limite)?{limite}:{})};
    if(rep.idee&&etapesDurables.includes(etat)) {
      try {retenirAvis(P,rep);}
      catch(e) {
        // Avant la dépense on peut encore l’empêcher. Après, le reçu du moteur fait foi.
        if(etat==='refuse'||etat==='envoi')throw e;
      }
    }
    traces.set(P,{scope,liste:[rep,...liste.filter(x=>x.id!==id&&(!rep.idee||rep.idee!==x.idee))].slice(0,20)});
  };
}
export const permissionsEffets={
  proposition:'Ouvrir les propositions dans VFX. Vérifier le cadrage et les références.',
  apercu:'Vérifier la copie locale puis autoriser son transfert dans Dérush.',
  transfert:'Transfert autorisé en cours. Aucun achat confirmé.',
  accord_prix:'Vérifier le devis dans Dérush et choisir de confirmer ou de refuser.',
  bloque:'Dépense bloquée. Préférer un effet local ou un essai moins cher.',
  refuse:'La personne a refusé. Ne rien relancer.',
  abandonne:'Essai abandonné. Aucun rendu demandé.',
  expire:'Le devis a expiré. Aucun nouvel envoi sans accord.',
  envoi:'Envoi non confirmé. Consulter le compte avant toute nouvelle demande.',
  attente:'Suivre ce rendu dans Dérush. Ne pas relancer.',
  fini:'Résultat prêt à contrôler dans VFX.',
  importe:'Résultat ajouté aux médias. Vérifier le raccord avant de poser le plan.',
  echec:'Rendu échoué. Vérifier la facturation avant de réessayer.',
  annule:'Rendu annulé. Ne pas le relancer automatiquement.',
  modere:'La génération a été arrêtée par la modération.',
  erreur:'Vérification interrompue. Aucune relance automatique.',
};
export function suiviEffets(P,{racine=moteur(),idees=[],historique=[]}={}) {
  const budget=consulterPlafonds(racine,P)();
  const suivi=P&&traces.get(P),recents=suivi&&suivi.scope===lieu(P)?suivi.liste:[];
  const vus=new Set(),activite=[];
  function rajouter(x) {
    if(!x?.id||!Object.hasOwn(permissionsEffets,x.etat)||vus.has(x.id)||(x.idee&&vus.has(x.idee)))return;
    if(x.idee)vus.add(x.idee);
    vus.add(x.id);
    const etat=x.limite&&x.limite<=Date.now()?'expire':x.etat;
    activite.push({...x,etat,action:permissionsEffets[etat]});
  }
  const avis=avisEffets(P);
  // Un second aperçu fermé après la décision ne doit pas recouvrir le reçu.
  recents.filter(x=>!x.idee||!avis.some(y=>y.idee===x.idee&&y.id!==x.id)).forEach(rajouter);
  avis.filter(x=>['importe','refuse'].includes(x.etat)).slice(0,20).forEach(rajouter);
  for(const x of historique.slice(0,20)) {
    if(x.local)continue;
    rajouter({id:x.id,idee:x.idee,modele:x.modele,acces:x.acces,date:x.date,etat:x.etat,prix:x.prix,unite:x.acces==='api'?'usd':'credits'});
  }
  avis.slice(0,20).forEach(rajouter);
  for(const x of idees)rajouter({id:x.id,idee:x.id,modele:x.modele,etat:'proposition',media:x.media});
  activite.sort((a,b)=>(b.date??0)-(a.date??0));
  const alerte=activite.find(x=>x.etat==='envoi'||budget.mode!=='local'&&['apercu','proposition','accord_prix','bloque'].includes(x.etat));
  return {budget,activite,alerte:alerte?{id:alerte.id,etat:alerte.etat,action:alerte.action}:null,
    validation:'Seule la fenêtre active autorise le transfert et confirme ensuite le prix de chaque demande. Le MCP ne peut ni dépenser ni relever les plafonds.'};
}
