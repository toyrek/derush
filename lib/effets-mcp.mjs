// Le seul pont des effets vers une IA. Aucun champ de validation ou de paiement n'est accepté.
import {inventaireEffets,preparerEffets,repererEffets,repertoireEffets,reglesEffets} from './effets-assistant.mjs';
import {suiviEffets} from './effets-suivi.mjs';
import {intentionsEffets} from './effets-intentions.mjs';
import {ideesHiggsfield,proposerHiggsfield} from './higgsfield-idees.mjs';
import {atelierLocal} from './effets-locaux.mjs';
import {creerAtelierHiggsfield} from './higgsfield.mjs';
import {exiger,RefusHiggsfield} from './higgsfield-reglages.mjs';

export function pointEffets(P,intention='') {
  if(!P)return null;
  try {
    const {budget,alerte,activite}=suiviEffets(P,{idees:ideesHiggsfield(P)});
    const besoins=budget.suggestions===false?intentionsEffets(intention):[...new Set(repererEffets(P,intention).map(x=>x.besoin))];
    const local=budget.mode==='local'||reglesEffets(P,intention).sans_envoi;
    const message=alerte?.etat==='envoi'?alerte.action:local?'Reste en local, sans transfert. Consulte preparer_effets pour choisir un traitement sur cet ordinateur.':
      alerte?.action??(besoins.length?'Effets repérés. Consulte preparer_effets et présente le coût et la solution locale.':null);
    return {budget,besoins,alerte,dernier:activite[0]??null,message};
  } catch{return {message:'Budget indisponible. Reste en local, sans transfert.'};}
}
export function marqueEffets(P) {
  try {
    const {budget,activite}=suiviEffets(P);
    return [budget.revision,activite[0]?.date,activite[0]?.etat].join('/');
  } catch{return 'indisponible';}
}
export function outilsEffets(ctx,file,projet) {
  function ici(P) {
    const espace=P.d.espace,sequence=P.d.sequence;
    return ()=>exiger(P===ctx.P&&sequence===P.d.sequence&&espace===P.d.espace,'La vidéo ouverte a changé.');
  }
  const locaux=()=>atelierLocal(ctx,file);
  let atelier;
  const poste=()=>atelier??=creerAtelierHiggsfield(ctx,file);
  function lire(P,id) {
    const r=poste().suivi();
    const activite=id?r.activite.filter(x=>x.id===id||x.idee===id):r.activite;
    const rendus=id?[]:locaux().historique(P);
    if(id&&!activite.length)rendus.push(locaux().fiche(P,id));
    const alerte=id?(activite.find(x=>r.alerte?.id===x.id)??null):r.alerte;
    return {...r,alerte,activite,locaux:rendus};
  }
  const commandes={
    async inventorier_effets({recherche='',catalogue=false,decalage=0}) {
      exiger(typeof recherche==='string'&&recherche.length<=80&&Number.isSafeInteger(decalage)&&decalage>=0&&decalage<=1200,'Filtres de catalogue incorrects.');
      const P=ctx.P,verifier=P?ici(P):()=>{};
      const inventaire=await inventaireEffets(undefined,true);
      verifier();
      const budget=P?suiviEffets(P).budget:null;
      const simplifier=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[-_]/g,' ');
      const mots=simplifier(recherche).trim().split(/\s+/);
      const correspond=x=>mots.every(m=>simplifier(JSON.stringify(x)).includes(m));
      if(recherche) {
        inventaire.modeles=inventaire.modeles.filter(correspond);
        inventaire.effets=inventaire.effets.filter(correspond);
      }
      if(catalogue===true) {
        const r=repertoireEffets(),liste=r?.entrees.filter(correspond)??[];
        inventaire.catalogue=r?{date:r.date,total:liste.length,decalage,entrees:liste.slice(decalage,decalage+40),
          suite:liste.length>decalage+40?decalage+40:null,
          usage:'Les entrées sans commande sont uniquement consultables. Utilise seulement les modèles intégrés pour proposer un effet.'}:
          {usage:'La personne peut choisir Vérifier dans VFX avec le CLI pour lire le catalogue du compte. Aucun accès automatique.'};
      }
      return {texte:'Inventaire local. Vérifie les accès dans VFX avant tout devis. Aucun transfert.',donnees:{...inventaire,budget}};
    },
    async preparer_effets(a) {
      const P=projet(),verifier=ici(P);
      const {decalage=0,limite=12}=a;
      exiger(Number.isSafeInteger(decalage)&&decalage>=0&&decalage<=100&&Number.isSafeInteger(limite)&&limite>0&&limite<=20,'Page incorrecte. Choisis de 1 à 20 effets.');
      const r=await preparerEffets(P,a);
      verifier();
      const total=r.effets.length,suite=decalage+limite<total?decalage+limite:null;
      return {texte:(total?total+' besoins repérés. ':'Aucun besoin explicite repéré. ')+(suite?'Suite à partir de '+suite+'. ':'')+r.autorisation,
        donnees:{...r,total,decalage,suite,effets:r.effets.slice(decalage,decalage+limite)}};
    },
    async suivre_effets({id,attendre_s=0,reglages=false}) {
      const P=projet(),verifier=ici(P);
      exiger(id==null||typeof id==='string'&&/^[a-f0-9-]{36,64}$/.test(id),'Identifiant de rendu inconnu.');
      exiger(Number.isFinite(attendre_s)&&attendre_s>=0&&attendre_s<=45,'Attente de 0 à 45 secondes.');
      let donnees=lire(P,id);
      exiger(!reglages||!!id,'Indique le rendu local dont tu veux reprendre les réglages.');
      const empreinte=r=>JSON.stringify([r.activite,r.budget,r.locaux.map(x=>[x.id,x.etat,Math.floor(x.progression*10)])]);
      const fin=Date.now()+attendre_s*1000,debut=empreinte(donnees);
      const change=marqueEffets(P);
      while(Date.now()+450<fin&&empreinte(donnees)===debut) {
        if(id&&donnees.locaux.length&&donnees.locaux[0].etat!=='calcul')break;
        await new Promise(ok=>setTimeout(ok,450));
        verifier();
        if(id&&donnees.locaux.length)donnees.locaux=[locaux().fiche(P,id)];
        else if(marqueEffets(P)!==change||donnees.locaux.some(x=>x.etat==='calcul'))donnees=lire(P,id);
      }
      verifier();
      if(reglages===true)donnees.reglages=locaux().reglages(P,id);
      return {texte:donnees.alerte?.action??donnees.locaux[0]?.erreur??donnees.activite[0]?.action??donnees.validation,donnees};
    },
    async controler_effet(a) {
      const P=projet(),verifier=ici(P);
      const donnees=await poste().examiner(P,a);
      verifier();
      return {texte:donnees.texte+' '+donnees.limites,donnees};
    },
    async creer_effet_local(a) {
      if(a.apercu===true) {
        const P=projet(),verifier=ici(P);
        const image=await locaux().apercu(P,a);
        verifier();
        return {texte:'Première image avec l’effet complet, sans transition. Vérifie les contours. Aucun rendu enregistré.',
          image:{data:image.toString('base64'),type:'image/jpeg'}};
      }
      const donnees=locaux().creer(projet(),a);
      return {texte:'Calcul sur cet ordinateur. Suis son identifiant avec suivre_effets. Aucun envoi.',donnees};
    },
    async importer_effet_local({id}) {
      const P=projet(),verifier=ici(P),donnees=await locaux().importer(P,id);
      verifier();
      return {texte:'Copie ajoutée dans les médias. Vérifie le rendu avant de le poser, sans doubler le son.',donnees};
    },
    async arreter_effet_local({id}) {
      return {texte:'Arrêt du calcul local demandé.',donnees:locaux().arreter(projet(),id)};
    },
    async proposer_effet_higgsfield(a) {
      const P=projet(),verifier=ici(P),{acces}=await inventaireEffets();
      verifier();
      const limites=reglesEffets(P,a.consigne,a);
      exiger(!limites.sans_envoi,'Le brief ou ce passage demande de rester en local. Utilise creer_effet_local.');
      return proposerHiggsfield(P,a,undefined,{acces,limites});
    }
  };
  return Object.fromEntries(Object.entries(commandes).map(([k,fn])=>[k,async (a={})=>{
    exiger(a&&typeof a==='object'&&!Array.isArray(a)&&!['autoriser','confirmer','bon','budget','plafond','limites','suggestions','prix','plan_complet','chemin','cle','action','fichier'].some(c=>Object.hasOwn(a,c)),
      'Le MCP ne valide ni transfert ni dépense. Utilise seulement les champs de cet outil.');
    try{return await fn(a);}catch(e) {
      if(e instanceof RefusHiggsfield)throw e;
      throw new Error('Effet indisponible. Vérifie le média, la vidéo active et le budget dans Dérush.');
    }
  }]));
}
