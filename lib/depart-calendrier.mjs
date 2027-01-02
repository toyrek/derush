// Départ d'une publication validée dans la fenêtre. Aucune création de
// tâche en dehors de Dérush. Une reprise ne rejoue jamais le dernier POST.
import {setTimeout as attendre} from 'node:timers/promises';
import {enregistrerPublication,idDepuisLien,lireSuivi} from './suivi.mjs';
import {cleVideo} from './fiches.mjs';
import {exiger,messageCalendrier,modesReel} from './instagram-calendrier.mjs';
import {ouvrirAccesPublication,originePublication,projetPublication,relirePieces} from './medias-calendrier.mjs';
import {marqueAccord,occupees} from './registre-calendrier.mjs';

export const avance=10*60000,retard=5*60000;
const incertain='L’envoi a été demandé. Vérifie le résultat dans Instagram. Dérush ne renverra pas cette vidéo.';
const manque='Créneau dépassé de plus de cinq minutes. Choisis une autre heure.';
const arret='Cette programmation n’est plus valide. Relis la vidéo et le compte.';
const ordre=(a,b)=>a.quand-b.quand;

export function dejaPublie(P,nom){
  const espace=originePublication(P).espace,cle=cleVideo(P,nom);
  return Object.values(lireSuivi(espace).publications).some(p=>p.cle_fiche===cle&&p.reseau==='instagram'&&p.etat==='publie');
}
function verifierSuivi(x){
  exiger(!dejaPublie(projetPublication(x.origine),x.video),
    'Cette vidéo apparaît déjà dans le suivi Instagram. Vérifie le Reel publié avant tout autre envoi.');
}

export function inscrirePublication(x){
  const P=projetPublication(x.origine);
  const lu=idDepuisLien(x.lien);
  if(lu?.reseau!=='instagram'||!lu.id)return;
  enregistrerPublication(x.origine.espace,{...lu,lien:x.lien,cle_fiche:cleVideo(P,x.video),titre:x.titre,
    projet:x.projet,legende:x.legende,etat:'publie',publie_le:x.publie_le});
}

export function departCalendrier({registre,connexion,maintenant=Date.now,pause=attendre,
  ouvrir=ouvrirAccesPublication,inscrire=inscrirePublication,relire=relirePieces}){
  let ferme=false,prochain=0,enCours=null;
  const charger=id=>registre.lire().lignes.find(x=>x.id===id);
  function autorise(j,x,accord){
    exiger(x&&x.accord===accord&&modesReel.includes(x.mode)&&x.sommes?.video,arret);
    const c=j.comptes[x.origine.espace],cle=registre.cleDuCompte(x.origine.espace,c);
    exiger(c.id===x.compte.id&&c.nom===x.compte.nom&&c.source===x.compte.source&&x.accord===marqueAccord(x,cle),arret);
    return cle;
  }
  function actuel(fiche,etat){
    const j=registre.lire(),x=j.lignes.find(t=>t.id===fiche.id);
    exiger(!ferme&&x?.etat===etat&&x.generation===fiche.generation,arret);
    const cle=autorise(j,x,fiche.accord);
    exiger(maintenant()<=x.quand+retard,manque);
    return cle;
  }
  function passer(fiche,etat,nouveau,champs={}){
    return registre.changer(j=>{
      const x=j.lignes.find(v=>v.id===fiche.id);
      exiger(!ferme&&x?.etat===etat&&x.generation===fiche.generation,arret);
      const cle=autorise(j,x,fiche.accord),instant=maintenant();
      exiger(instant<=x.quand+retard,manque);
      exiger(instant>=x.quand-avance,arret);
      if(nouveau==='envoi'){
        exiger(etat==='pret'&&instant>=x.quand&&x.conteneur,arret);
        registre.marquerDepart(x);
      }
      Object.assign(x,champs,{etat:nouveau,modifie:instant});
      x.accord=marqueAccord(x,cle);
      return x;
    });
  }
  async function preparer(x,signal){
    const client=connexion(actuel(x,'preparation'));
    verifierSuivi(x);
    await client.verifierAbsence(x,maintenant());
    actuel(x,'preparation');
    const acces=await ouvrir(x,registre.transferts(),{signal});
    try{
      actuel(x,'preparation');
      const conteneur=await client.preparer(x,acces);
      for(let n=0;n<6;n++){
        if(n)await pause(60000,null,{signal});
        actuel(x,'preparation');
        const etat=await client.etat(conteneur);
        if(etat==='IN_PROGRESS')continue;
        exiger(etat==='FINISHED','Instagram n’a pas préparé la vidéo. Aucun ordre de publication envoyé.');
        exiger(acces.complet(),'Instagram n’a pas récupéré tout le MP4 ou toute la couverture. Envoi interrompu.');
        return passer(x,'preparation','pret',{conteneur});
      }
      exiger(false,'Le traitement chez Instagram prend trop de temps. Aucun ordre de publication envoyé.');
    }finally{await acces.fermer();}
  }
  async function confirmer(x,client){
    exiger(x.media&&await client.etat(x.conteneur)==='PUBLISHED',incertain);
    const recu=await client.recu(x);
    const resultat=registre.changer(j=>{
      const t=j.lignes.find(v=>v.id===x.id);
      exiger(t?.generation===x.generation&&['envoi','incertain'].includes(t.etat)&&t.media===x.media
        &&t.conteneur===x.conteneur&&t.accord===x.accord,incertain);
      Object.assign(t,recu,{etat:'publie',message:'',modifie:maintenant()});
      return t;
    });
    try{inscrire(resultat);}catch{/* Le reçu sur disque suffit, même si le carnet est indisponible. */}
    return resultat;
  }
  async function publier(x,signal){
    const client=connexion(actuel(x,'pret'));
    await relire(x,{signal});
    actuel(x,'pret');
    await client.verifierAbsence(x,maintenant());
    exiger(await client.etat(x.conteneur)==='FINISHED','Vérifie le statut de la vidéo sur Instagram. Aucun nouvel envoi.');
    // Dernière relecture après les attentes réseau. Une annulation reste
    // possible jusque dans la section protégée qui marque le départ.
    await relire(x,{signal});
    verifierSuivi(x);
    const envoi=passer(x,'pret','envoi');
    try{
      const media=await client.publier(envoi);
      const envoye=registre.changer(j=>{
        const t=j.lignes.find(v=>v.id===x.id);
        exiger(t?.etat==='envoi'&&t.accord===envoi.accord&&t.generation===envoi.generation,incertain);
        t.media=media;t.modifie=maintenant();
        return t;
      });
      return await confirmer(envoye,client);
    }catch(e){releverIncident(envoi,e);}
  }
  function releverIncident(x,e){
    const t=charger(x.id);
    if(!t||t.generation!==x.generation||t.etat!==x.etat||!occupees.includes(t.etat))return;
    registre.changer(j=>{
      const ligne=j.lignes.find(v=>v.id===x.id);
      if(!ligne||ligne.generation!==x.generation||ligne.etat!==x.etat||!occupees.includes(ligne.etat))return;
      const risque=ligne.etat==='envoi'||(ligne.sommes?.video&&ligne.compte?.id&&registre.dejaDemande(ligne));
      const depasse=maintenant()>ligne.quand+retard;
      ligne.etat=risque?'incertain':depasse?'manque':'bloque';
      ligne.message=risque?incertain:depasse?manque:messageCalendrier(e);
      ligne.modifie=maintenant();
    });
  }
  async function traiter(fiche,signal){
    let x=fiche;
    try{
      if(x.etat==='envoi'||x.etat==='preparation'){
        // Un autre processus a pu s’arrêter en cours de transfert.
        if(maintenant()-x.modifie>(x.etat==='envoi'?120000:12*60000))
          releverIncident(x,new Error());
        return;
      }
      if(x.etat==='programme'){
        x=passer(x,'programme','preparation');
        x=await preparer(x,signal);
      }
      if(x.etat==='pret'&&maintenant()>=x.quand)await publier(x,signal);
    }catch(e){releverIncident(x,e);}
  }
  async function examiner(){
    if(ferme||enCours||!registre.existe())return;
    const instant=maintenant();
    const lignes=registre.lire().lignes.filter(x=>occupees.includes(x.etat)).sort(ordre);
    const dues=lignes.filter(x=>x.etat==='programme'?instant>=x.quand-avance:x.etat==='pret'?instant>=x.quand:
      instant-x.modifie>(x.etat==='envoi'?120000:12*60000));
    if(!dues.length){
      // Une lecture juste avant l’heure ne doit pas faire ignorer le
      // premier signe de vie de la fenêtre à partir de cette heure.
      for(const x of lignes){
        if(x.etat==='pret')prochain=Math.min(prochain,x.quand);
        if(x.etat==='programme')prochain=Math.min(prochain,x.quand-avance);
      }
      return;
    }
    const controle=new AbortController();
    enCours={controle,id:dues[0].id};
    try{await traiter(dues[0],controle.signal);}finally{enCours=null;prochain=0;}
  }
  // La fenêtre donne déjà signe de vie à Dérush. Le calendrier n’installe
  // aucun service système. Les essais appellent examiner avec une horloge simulée.
  function signe(){
    if(ferme||enCours||maintenant()<prochain)return;
    prochain=maintenant()+2000;
    examiner().catch(()=>{/* Le prochain affichage donne l’état réel du registre. */});
  }
  async function verifierRecu(x){
    exiger(x.etat==='incertain'&&x.media,'Vérifie directement cette publication dans Instagram.');
    const j=registre.lire(),cle=autorise(j,x,x.accord),client=connexion(cle);
    const c=await client.profil();
    exiger(c.id===x.compte.id&&c.nom===x.compte.nom,arret);
    return confirmer(x,client);
  }
  return {signe,examiner,verifierRecu,occupe:()=>!!enCours,
    interrompre(id){if(enCours?.id===id)enCours.controle.abort();},
    fermer(){ferme=true;enCours?.controle.abort();}};
}
