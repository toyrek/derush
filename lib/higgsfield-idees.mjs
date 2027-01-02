// Le monteur ne peut déposer qu’une proposition locale, sans accéder au moteur de génération.
import {createHash} from 'node:crypto';
import {avisEffets,fichierIdees as fichier,lieuPropositions as lieu,verifierIdee} from './effets-decisions.mjs';
import {lireJson, ecrireJson} from './outils.mjs';
import {moteur} from './higgsfield-acces.mjs';
import {caisseEffets,clePlanEffet,deviseEffet} from './effets-budget.mjs';
import {besoins,intentionsEffets,contraintesEffets} from './effets-intentions.mjs';
import {temoinsEffets} from './effets-suivi.mjs';
import {stylesEffets} from './effets-catalogue.mjs';
import {lireChoix, exiger, photos, choisirModele} from './higgsfield-reglages.mjs';

const cle=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const dernieres=new WeakMap();
export const derniereIdeeHiggsfield=P=>P && dernieres.get(P)?.lieu===lieu(P)?dernieres.get(P).id:null;
function cadreIdee(rect) {
  if (rect==null) return null;
  const {x,y,w,h}=rect;
  exiger([x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0 && x+w<=1.0000001 && y+h<=1.0000001 && w*h<=.85,
    'Le cadre utilise des fractions de l’image, couvre au plus 85 % de sa surface et doit y tenir en entier.');
  return {x,y,w,h};
}
function normaliser(P,a) {
  const m=choisirModele(a.modele??'seedance26');
  const mode=a.mode??(m.photo?'photo':a.media?(m.zone?'zone':'clip'):'plan');
  const images=photos(a),acces=a.acces??m.acces[0],cadre=a.cadre??'16:9';
  const qualite=a.qualite??(m[mode]?.['720p']!==undefined?'720p':Object.keys(m[mode]??{})[0]);
  const style=a.style??(Object.hasOwn(stylesEffets,m.id)?stylesEffets[m.id][0].id:undefined);
  // Seule la capacité du modèle est vérifiée ici. L'autorisation ne fait jamais partie de la proposition.
  const {consigne}=lireChoix({mode,modele:m.id,consigne:a.consigne,secondes:a.secondes,images,acces,qualite,cadre,style,plan_complet:mode==='clip'});
  const media=a.media??null,debut=a.debut??0;
  const sources=[];
  function ouvrir(id,type) {
    const s=P.d.medias.find(x=>x.id===id && x.type===type);
    exiger(typeof id==='string' && /^M\d+$/.test(id) && s,'Vérifie les identifiants des médias du projet.');
    sources.push([id,s.chemin,s.ajoute_le,s.duree,s.taille]);
    return s;
  }
  if(mode!=='zone')exiger(!a.zone&&!a.finZone&&!a.protection,'Pour préserver une zone, propose une retouche de zone.');
  if (mode==='zone'||mode==='clip') {
    const source=ouvrir(media,'video');
    exiger(Number.isFinite(debut) && debut>=0 && debut+a.secondes<=source.duree+.0001,'Ce passage dépasse la fin du rush.');
  } else exiger(!media && !debut && !a.zone && !a.finZone && !a.protection,'Choisis un rush pour délimiter une zone.');
  for (const id of images) ouvrir(id,'image');
  const zone=cadreIdee(a.zone),finZone=cadreIdee(a.finZone),protection=cadreIdee(a.protection);
  exiger(zone || (!finZone && !protection),'Donne aussi le cadre de départ.');
  const base={media,debut,secondes:mode==='photo'?1:a.secondes,modele:m.id,consigne,images,zone,finZone,protection};
  const choix={...base,mode,acces,qualite,cadre,...(style?{style}:{})};
  if(!a.mode && a.id===cle([lieu(P),base,sources]))return {...choix,id:a.id};
  return {...choix,id:cle([lieu(P),choix,sources])};
}
export function ideesHiggsfield(P) {
  if (!P) return [];
  try {
    const propositions=lireJson(fichier(P),[]),traitees=new Set(avisEffets(P).map(x=>x.idee));
    if (!Array.isArray(propositions)) return [];
    return propositions.slice(0,12).flatMap(a=>{
      try {
        const valide=normaliser(P,a);
        return valide.id===a.id&&!traitees.has(a.id)?[valide]:[];
      } catch {return [];}
    });
  } catch {return [];}
}
function choisirAcces(m,inventaire,budget) {
  const ouvert=k=>budget[deviseEffet(k)].reste!==0&&budget[deviseEffet(k)].reste_plan!==0;
  const possible=k=>ouvert(k)&&inventaire[k]?.installe&&inventaire[k].verification!=='indisponible'&&
    (!inventaire[k].catalogue||inventaire[k].catalogue.includes(m.id));
  return m.acces.find(k=>possible(k)&&inventaire[k].verification==='verifie')??
    m.acces.find(possible)??m.acces.find(ouvert)??m.acces[0];
}
export function proposerHiggsfield(P,a,racine=moteur(),{acces={},limites={}}={}) {
  const caisse=caisseEffets(racine,P),reglage=caisse.etat();
  exiger(reglage.mode!=='local'&&!contraintesEffets(a.consigne).sans_envoi,'Travail local uniquement. Lis preparer_effets et utilise creer_effet_local.');
  const intention=intentionsEffets(a.consigne)[0],besoin=besoins[intention];
  const maximum=reglage.mode==='maximum';
  const qualite=maximum?'qualite':'economie',standard=maximum?'seedance26':'flash';
  const suggestion=!a.media?(a.mode==='photo'?besoins.decor[qualite]:standard):
    a.acces==='studio'&&intention==='objet'?'echange':
    a.acces==='studio'&&intention==='lumiere'?(photos(a).length?'lumiere-photo':a.style?'relight':'lumiere-texte'):
    intention==='objet'&&!photos(a).length||intention==='decor'?standard:
    besoin?.[qualite]??standard;
  const m=choisirModele(a.modele??suggestion),mode=a.mode??(m.photo?'photo':a.media?(m.zone?'zone':'clip'):'plan');
  exiger(!(limites.proteger&&mode==='clip'),'Le cadre entier risque de modifier un sujet protégé. Propose un décor vide ou un effet local.');
  const budget=caisse.etat(clePlanEffet(P,{...a,mode,debut:a.debut??0}));
  const niveau=maximum?['1080p','4k','pro','60'].find(x=>Object.hasOwn(m[mode]??{},x)):undefined;
  const nouvelle=normaliser(P,{...a,id:undefined,mode,modele:m.id,acces:a.acces??choisirAcces(m,acces,budget),qualite:a.qualite??niveau});
  verifierIdee(P,nouvelle.id);
  const ligne=budget[nouvelle.acces==='api'?'usd':'credits'];
  exiger(ligne.reste!==0&&ligne.reste_plan!==0,'Ce plafond est atteint. Prépare une solution locale.');
  const liste=ideesHiggsfield(P).filter(x=>x.id!==nouvelle.id);
  ecrireJson(fichier(P,true),[nouvelle,...liste].slice(0,12));
  dernieres.set(P,{lieu:lieu(P),id:nouvelle.id});
  temoinsEffets(P)(nouvelle.id,'proposition',{...nouvelle,idee:nouvelle.id});
  return {texte:'Proposition locale enregistrée. Ouvre Effets → Higgsfield → Propositions pour vérifier les images et le prix. Aucun média envoyé, aucune génération lancée.',
    donnees:{idee:nouvelle.id,media:nouvelle.media,modele:nouvelle.modele,mode:nouvelle.mode,acces:nouvelle.acces,
      qualite:nouvelle.qualite,secondes:nouvelle.secondes,envoi:false,generation:false,budget,
      verification:acces[nouvelle.acces]?.verification??'a_verifier',...(nouvelle.style?{style:nouvelle.style}:{}),
      autorisation:'transfert puis devis dans la fenêtre active',alternative:besoin?.solution??null}};
}
