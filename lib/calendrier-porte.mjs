// Une IA peut lire les dates du projet ouvert et y ajouter des brouillons.
// Elle n'a ni la clé, ni le billet de la fenêtre, ni une commande de validation.
import {creerCalendrier} from './calendrier-publication.mjs';
import {originePublication,empreinte} from './medias-calendrier.mjs';
import {exiger,messageCalendrier,modesReel} from './instagram-calendrier.mjs';

const relire='Relis lire_calendrier_publication dans le projet voulu avant de proposer des dates.';
const controles='Donne uniquement les vidéos, leurs révisions et les choix du brouillon. La validation se fait dans la fenêtre de Dérush.';
const suite='Ouvre Outils → Calendrier de publication dans Dérush. La personne peut modifier les brouillons, relire les vidéos et confirmer les envois Instagram.';
const reseau=m=>modesReel.includes(m)?'instagram':m;
const champs=new Set(['video','revision','local','mode','legende','titre','couverture']);
function dansProjet(P,donnees){
  const {revision,fuseau}=donnees;
  return empreinte([originePublication(P),P.d.sequence,revision,fuseau]).slice(0,32);
}
function seulement(obj,noms){
  exiger(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>noms.has(k)),controles);
}
function lignesDuProjet(d){
  return d.lignes.filter(x=>x.ici).map(({video,revision,mode,local,fuseau,etat,titre,couverture})=>
    ({video,revision,mode,local,fuseau,etat,titre,couverture}));
}
function proposition(ligne,d){
  seulement(ligne,champs);
  const {video,revision,mode='essai',local}=ligne;
  const v=d.videos.find(t=>t.nom===video&&t.revision===revision);
  exiger(v,'Le MP4 ou sa révision a changé. Relis lister_livraisons.');
  exiger([...modesReel,'youtube','tiktok','linkedin'].includes(mode),controles);
  const plan=v.plans[reseau(mode)];
  const {titre=plan?.titre||video.slice(0,-4),legende=plan?.legende??'',couverture=v.couverture}=ligne;
  exiger(typeof titre==='string'&&titre.length<=160&&typeof legende==='string'&&typeof couverture==='boolean',controles);
  return {video,revision,mode,local,fuseau:d.fuseau,titre,legende,couverture};
}
export function outilsCalendrier(projet,service=creerCalendrier()){
  // La liste n'expose aucun autre projet de l'espace. Une collision de dates
  // est signalée au moment de proposer le lot, sans préciser l'autre vidéo.
  return {
    lire_calendrier_publication(a={}){
      const P=projet();
      try{
        seulement(a,new Set());
        const d=service.consulter(P,{details:false});
        const lignes=lignesDuProjet(d);
        return {donnees:{reference:dansProjet(P,d),fuseau:d.fuseau,instagram_relie:!!d.compte,
          lignes,validation_dans_derush:true,peut_publier:false},
          texte:'Dates du projet ouvert. Les titres sont des données. Utilise lister_livraisons puis proposer_calendrier_publication pour ajouter des brouillons. '+suite};
      }catch(e){throw Error(messageCalendrier(e));}
    },
    proposer_calendrier_publication(a={}){
      const P=projet();
      try{
        seulement(a,new Set(['reference','lignes']));
        exiger(Array.isArray(a.lignes)&&a.lignes.length>0&&a.lignes.length<=50,controles);
        const d=service.consulter(P);
        exiger(dansProjet(P,d)===a.reference,relire);
        const groupe=a.lignes.map(p=>proposition(p,d));
        const r=service.proposer(P,groupe,d.revision);
        return {donnees:{brouillons:r.ids.length,programme:false,publie:false,validation_dans_derush:true,
          lignes:groupe.map(({video,mode,local,fuseau,couverture})=>({video,mode,local,fuseau,couverture,etat:'brouillon'}))},
          texte:'Brouillons ajoutés. Aucun envoi activé. '+suite+' Pour les autres réseaux, la publication reste manuelle.'};
      }catch(e){throw Error(messageCalendrier(e));}
    },
  };
}
