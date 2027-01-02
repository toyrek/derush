// Une liste préparée sur le PC. Seules les lignes retenues arrivent au téléphone autorisé.
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {analyserRushes} from './derushage.mjs';
import {rushDuProjet} from './commun.mjs';
import {fiche,retenir,empreinte,verifierDepart} from './cahier-realisation.mjs';
import {lireJson} from './outils.mjs';
import {avisRealisation,phrase,liste} from './avis-realisation.mjs';

const nom='tournage';
const nettoyer=x=>phrase(x,180).replace(/(?:[a-zA-Z]:[\\/]|\/(?:home|Users|mnt|Volumes)\/|\\\\)[^\r\n]*/g,'[chemin retiré]');
const propre=x=>({id:typeof x?.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)?x.id:randomUUID(),
  texte:nettoyer(x?.texte),origine:nettoyer(x?.origine)||'Ajout personnel',fait:x?.fait===true});
const videos=P=>P.d.medias.filter(m=>rushDuProjet(P.d,m));
const signature=P=>empreinte(videos(P).map(m=>[m.id,m.etat,m.cadrage?.echelle,m.duree]));
const vue=(P,r)=>({revision:r.revision,plans:r.plans.map(({id,texte,fait})=>({id,texte:nettoyer(texte),fait})),nouveaux:r.signature!==signature(P)});
export function tournageMobile(P){
  const r=fiche(P,nom);
  return r?.actif&&Array.isArray(r.plans)?vue(P,r):null;
}
export function cocherPrise(P,a){
  const r=fiche(P,nom),p=r?.plans.find(x=>x.id===a.id);
  if(!r?.actif||!p||r.revision!==a.revision||typeof a.fait!=='boolean')throw Error('La liste de tournage a changé. Relis-la avant de cocher.');
  p.fait=a.fait;
  return vue(P,retenir(P,nom,a.revision,r));
}
import {prisesEffets} from './effets-assistant.mjs';
export async function proposerTournage(P,a,prog,signal){
  const rushes=videos(P).slice(0,500);
  const cartes=lireJson(path.join(P.cache,'atelier-editorial.json'))?.storyboards?.[P.d.sequence];
  const manquants=liste(cartes).filter(c=>c?.manque===true);
  const scenario=fiche(P,'scenario');
  const r=rushes.length?await analyserRushes(P,{mode:'visuel',limite:120}):null;
  const passages=r?.passages??[];
  const plans=[];
  function ajouter(texte,origine){
    const t=nettoyer(texte);
    if(t&&plans.length<120&&!plans.some(x=>x.texte===t))plans.push(propre({texte:t,origine}));
  }
  for(const p of manquants)ajouter(p.texte,'Scène à tourner du storyboard');
  for(const p of prisesEffets(P))ajouter(p.texte,p.origine);
  for(const p of P.d.montage.filter(p=>p.type!=='plan'))ajouter(p.consigne||p.titre,'Case de la timeline à compléter');
  for(const s of liste(scenario?.scenes)){
    if(!P.media(s.media))ajouter(s.intention||s.titre,'Scène du scénario sans rush');
  }
  const descriptions=passages.map(p=>[p.texte,p.image].filter(Boolean).join(' ')).join(' ').toLowerCase();
  const echelles=new Set(rushes.map(x=>x.cadrage?.echelle));
  if(!echelles.has('large')&&!/ensemble|large|panorama|vue du lieu/.test(descriptions))
    ajouter('Filme le lieu en plan large, stable pendant cinq secondes.','Aucun plan d’ensemble repéré');
  if(!echelles.has('rapproche')&&!/gros plan|détail|rapproché|mains?/.test(descriptions))
    ajouter('Cadre un geste ou un détail qui explique la scène.','Aucun plan rapproché repéré');
  if(!r?.bilan.reactions&&!/rires?|réaction|sourire|surpris/.test(descriptions))
    ajouter('Garde quelques secondes de réaction après le moment fort.','Aucune réaction repérée');
  if(!rushes.some(m=>m.audio&&m.duree>=10))
    ajouter('Enregistre dix secondes du son du lieu sans parler.','Pas de prise sonore assez longue');
  if(!/arriv|entr[eé]|départ|chemin|trajet/.test(descriptions))
    ajouter('Filme une arrivée ou un déplacement qui relie deux lieux.','Pas de raccord de trajet repéré');
  if(!liste(scenario?.scenes).some(s=>s.role==='Conclusion')&&!/fin de|conclusion|au revoir|bilan/.test(descriptions))
    ajouter('Tourne une dernière image ou une phrase de bilan avant de partir.','Pas de conclusion repérée');
  prog(.7);
  if(a.avis===true){
    const resultats=await avisRealisation({signal,donnees:{objectif:phrase(P.d.brief?.objectif,600),
      intentions:liste(scenario?.scenes).map(x=>phrase(x.intention,220)),pistes:plans.map(x=>x.texte),
      observations:passages.map(p=>({description:phrase(p.image,240),paroles:phrase(p.texte,240)}))},
      question:'Compare le projet aux indices observés. Suggère au plus cinq prises manquantes concrètes et réalisables sur place. Ne suppose pas qu’une prise absente des descriptions manque forcément. JSON {"plans":["…"]}.',
      valider:r=>liste(r?.plans).map(nettoyer).filter(Boolean).slice(0,5)});
    for(const t of resultats)ajouter(t,'Suggestion de ton IA');
  }
  return {plans,examines:r?.bilan.examinees??0,decrits:r?.bilan.avec_description??0,signature:signature(P)};
}
export function commandeTournage(P,a,ctx){
  if(a.action==='tournage-etat'){
    const r=fiche(P,nom);
    return r?{...r,nouveaux:r.signature!==signature(P)}:{actif:false,revision:null,plans:[]};
  }
  if(a.action==='tournage-proposer')return ctx.lancer('Repérage des prises manquantes',async(prog,signal)=>{
    const x=await proposerTournage(P,a,prog,signal);verifierDepart(P,a,ctx);return x;
  });
  if(a.action==='tournage-enregistrer'){
    if(!Array.isArray(a.plans)||a.plans.length>120)throw Error('Garde au maximum 120 prises à tourner.');
    const plans=a.plans.map(propre);
    if(plans.some(p=>!p.texte)||new Set(plans.map(p=>p.id)).size!==plans.length)throw Error('Vérifie les lignes du tournage.');
    return retenir(P,nom,a.revision,{plans,actif:!!plans.length&&a.actif===true,signature:signature(P)});
  }
  throw Error('Commande de tournage inconnue.');
}
