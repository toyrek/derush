// Écriture sur papier avant le montage. Une validation est liée aux images et aux paroles relues.
import {randomUUID} from 'node:crypto';
import {espaceDuProjet} from './espaces.mjs';
import {filtreEpisodes,consignesDeMemoire,inedits} from './memoire-montage.mjs';
import {analyserRushes} from './derushage.mjs';
import {borner,nouvelId,rushDuProjet,sequence} from './commun.mjs';
import {avisRealisation,phrase,liste} from './avis-realisation.mjs';
import {fiche,aJour,retenir,oublier,empreinte,fichierLocal,verifierDepart,reponseVideo,motsDuMedia} from './cahier-realisation.mjs';
import {texteALire,avecPrompteurs} from './voix-off.mjs';
import {nouvelleVideoPreparee} from './sequences.mjs';

const NOM='scenario';
const maxScenes=80;
const categories=[
  ['Rire',/\b(rir(?:e|es|ent|ant)|rit|rigol\w*|fou rire|h[ae]h[ae]\w*|laugh\w*|giggl\w*|lol)\b|笑い|爆笑|哈哈/i],
  ['Surprise',/\b(surpris\w*|sursaut\w*|inattendu\w*|etonn\w*|oh+|ah bon|ah oui|incroyable|wa+ou+h?|wo+w|serieux|wow|gasp\w*|びっくり)\b|えっ|すごい/i],
  ['Hésitation',/\b(eu+h+|hum+|heu+|bah|je sais pas|j hesite|hesit\w*|umm+|uhh+|hmm+)\b|えーと|あのう/i],
  ['Réaction spontanée',/\b(applaud\w*|cri|cris|crie\w*|spontan\w*|reaction|soupi[r]\w*|exclam\w*|cheer\w*|applause|joie|bravo|mince|zut|oups|oops|sourit|sourire)\b|拍手|やった/i],
];
const normaliser=t=>t.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/['’]/g,' ');
export function natureReaction(texte){
  const t=normaliser(phrase(texte,800));
  return categories.find(([,motif])=>motif.test(t))?.[0]??null;
}
const listeRushes=(P,exclusion)=>{
  const modele=P.media(exclusion)??P.d.references.find(x=>x.id===exclusion);
  return P.d.medias.filter(m=>rushDuProjet(P.d,m)&&m.id!==exclusion&&(!modele||m.chemin!==modele.chemin)&&m.duree>.1);
};
const cap=x=>Math.round(x*10000)/10000;

function extrait(P,p){
  const m=P.media(p.media);
  if(!rushDuProjet(P.d,m)||!Number.isFinite(m.duree)||!Number.isFinite(p.entree)||!Number.isFinite(p.sortie)||
     p.entree<0||p.sortie>m.duree+.001||p.sortie-p.entree<.5/P.d.sortie.fps)
    throw Error('Vérifie les deux temps de l’extrait dans son rush.');
  const {signature}=fichierLocal(m);
  if(p.signature&&signature!==p.signature)throw Error('« '+m.nom+' » a changé depuis la sélection. Choisis à nouveau ce plan.');
  return {media:m.id,nom:m.nom,entree:cap(p.entree),sortie:Math.min(cap(p.sortie),m.duree),signature};
}

async function passages(P,demande,signal){
  let r=await analyserRushes(P,{...demande,limite:120});
  const debut=r,tous=[...r.passages];
  while(r.suivant!=null){
    signal.throwIfAborted();
    r=await analyserRushes(P,{reference:r.reference,debut:r.suivant,limite:120});
    tous.push(...r.passages);
  }
  return {...debut,passages:tous};
}

export async function chercherReactions(P,{medias,avis},prog,signal){
  const lot=listeRushes(P).filter(m=>!medias||medias.includes(m.id)).slice(0,500);
  if(!lot.length)throw Error('Importe une vidéo pour retrouver les réactions.');
  const r=await passages(P,{medias:lot.map(m=>m.id)},signal);
  const trouves=[],contextes=[];
  function ajouter(m,debut,fin,texte,indice,categorie=natureReaction(texte)){
    if(!categorie||!Number.isFinite(debut)||!Number.isFinite(fin)||fin<debut||debut<0||debut>=m.duree)return;
    const entree=cap(Math.max(0,debut-.7)),sortie=cap(Math.min(m.duree,Math.min(fin,debut+7)+1.2));
    if(trouves.some(p=>p.media===m.id&&p.categorie===categorie&&p.sortie>=entree&&sortie>=p.entree))return;
    try{trouves.push({...extrait(P,{media:m.id,entree,sortie}),categorie,indice,description:phrase(texte,200)});}
    catch{ /* un rush indisponible est compté par le dérushage */ }
  }
  for(const [i,m] of lot.entries()){
    signal.throwIfAborted();
    const mots=motsDuMedia(P,m.id);
    for(const [k,w] of mots.entries()){
      const suite=mots.slice(k,k+3).filter(x=>x.d<w.f+.65).map(x=>x.t).join(' ');
      const categorie=natureReaction(w.t)||natureReaction(suite);
      if(!categorie||!natureReaction(w.t)&&k+1<mots.length&&natureReaction(mots[k+1].t))continue;
      ajouter(m,w.d,w.f,mots.slice(Math.max(0,k-2),k+6).map(x=>x.t).join(' '),w.ev?'Événement sonore':'Paroles',categorie);
    }
    for(const p of r.passages.filter(p=>p.media===m.id)){
      const texte=[p.texte,p.image].filter(Boolean).join(' · ');
      const categorie=natureReaction(texte)||(p.role==='reaction'?'Réaction spontanée':null);
      if(categorie)ajouter(m,p.entree,p.sortie,texte||p.motif,p.image?'Description du plan':'Passage repéré',categorie);
      else if(avis&&texte&&contextes.length<180)contextes.push({media:m.id,debut:p.entree,fin:p.sortie,texte:phrase(texte,400)});
    }
    if(i%10===0)await new Promise(ok=>setImmediate(ok));
    prog(.2+(i+1)/lot.length*.6);
  }
  if(avis===true&&contextes.length){
    const ajouts=await avisRealisation({signal,donnees:{passages:contextes.map((p,i)=>({i,texte:p.texte}))},
      question:'Relève seulement les réactions spontanées appuyées par les paroles ou une description. Ne déduis pas les émotions d’une personne. Format {"reactions":[{"i":0,"categorie":"Rire|Surprise|Hésitation|Réaction spontanée","indice":"indice précis"}]}. Renvoie une liste vide si besoin.',
      valider:x=>liste(x?.reactions).filter(t=>Number.isInteger(t?.i)&&contextes[t.i]&&categories.some(([k])=>k===t.categorie)).slice(0,50)});
    for(const x of ajouts){const p=contextes[x.i];ajouter(P.media(p.media),p.debut,p.fin,p.texte,'Piste de l’IA · '+phrase(x.indice,150),x.categorie);}
  }
  return {reactions:trouves.slice(0,300),total:trouves.length,bilan:r.bilan};
}

const roles=['Ouverture','Découverte','Action','Réaction','Détail','Conclusion'];
function composerScene(P,p,i,n,voix=''){
  const titre=phrase(p.texte||p.image||p.titre||p.nom,160);
  const role=i===0?'Ouverture':i===n-1?'Conclusion':p.role==='reaction'?'Réaction':p.role==='parole'?'Action':i===1?'Découverte':'Détail';
  const but={'Ouverture':'Donner envie de suivre la scène','Découverte':'Situer l’action','Action':'Faire avancer le récit','Réaction':'Laisser vivre la réaction','Détail':'Faire ressortir ce détail','Conclusion':'Clore sur une image ou une parole forte'};
  return {...extrait(P,p),id:randomUUID(),titre,role,intention:but[role]+(titre?' · '+titre:''),voix:phrase(voix,1500),
    son:p.son!==false,essentiel:p.role==='reaction',validee:false};
}

async function proposer(P,a,prog,signal) {
  const ref=fiche(P,'reference');
  const modele=a.direction===true?ref:null;
  const medias=listeRushes(P,ref?.id).map(m=>m.id).slice(0,500);
  if(!medias.length)throw Error('Ajoute tes propres rushes pour bâtir le scénario.');
  const espace=espaceDuProjet(P);
  const sujet=phrase(a.sujet,180);
  const duree=borner(Number(a.duree)||60,5,300);
  const src=a.mode==='timeline'?sequence(P.d).segs.filter(s=>medias.includes(s.it.media)):null;
  const r=src?null:await passages(P,{medias,mode:a.mode||'recit',duree,sujet},signal);
  prog(.45);
  if(r&&a.inedits===true){
    const episodes=filtreEpisodes(espace),index=new Map();
    function filtrer(p){
      if(!index.has(p.media))index.set(p.media,episodes.utilises(P.media(p.media).chemin));
      const disponibles=inedits(p.entree,p.sortie,index.get(p.media));
      if(!disponibles.length)return null;
      const [entree,sortie]=disponibles.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
      if(p.texte&&(p.entree!==entree||p.sortie!==sortie))return null;
      return {...p,entree,sortie};
    }
    const avant=r.premiere_coupe.plans.length;
    r.premiere_coupe.plans=r.premiere_coupe.plans.map(filtrer).filter(Boolean);
    r.passages=r.passages.map(filtrer).filter(Boolean);
    if(avant!==r.premiere_coupe.plans.length)r.limites.unshift('Les passages déjà montés ont été écartés.');
    if(!r.passages.length&&avant)throw Error('Tous les passages de cette sélection ont déjà servi. Élargis le sujet ou autorise les reprises.');
  }
  let plans=src?src.map(({it})=>({...it,son:it.son?.actif!==false})):r.premiere_coupe.plans;
  if(!plans.length&&r){
    const vus=new Set();
    let restant=duree;
    const autres=r.passages.filter(x=>!x.alerte?.length);
    for(const p of autres){
      if(vus.has(p.media)||restant<.5||plans.length>=maxScenes)continue;
      const sortie=Math.min(p.sortie,p.entree+restant);
      if(sortie-p.entree<.3||p.texte&&sortie<p.sortie)continue;
      plans.push({...p,sortie});vus.add(p.media);restant-=sortie-p.entree;
    }
  }
  if(!plans.length)throw Error(src?'Ajoute des plans à cette vidéo ou pars de tes rushes.':'Aucun passage pour ce sujet. Essaie un autre mot ou laisse le sujet vide.');
  if(plans.length>maxScenes)throw Error('Choisis jusqu’à 80 scènes par scénario.');
  if(modele?.mediane>0)plans=plans.map(p=>p.texte||p.role==='reaction'||src?p:{...p,sortie:Math.min(p.sortie,p.entree+Math.max(.7,modele.mediane))});
  const texte=a.texte===true?texteALire(P)?.moments??[]:[];
  let t=0;
  let scenes=plans.map((p,i)=>{
    const debut=t;
    t+=p.sortie-p.entree;
    return composerScene(P,p,i,plans.length,texte.filter(x=>x.debut>=debut&&x.debut<t).map(x=>x.texte).join(' '));
  });
  const direction=phrase(modele?.direction,1500);
  if(a.avis===true){
    const propositions=await avisRealisation({signal,donnees:{sujet,direction,memoire:consignesDeMemoire(espace),objectif:phrase(P.d.brief?.objectif,600),
      scenes:scenes.map(({titre,role,entree,sortie,voix},i)=>({i,titre,role,duree:sortie-entree,voix,description:phrase(plans[i].image,400),paroles:phrase(plans[i].texte,500)}))},
      question:'Écris un scénario de vlog original à partir de ces seuls plans. Garde leur ordre. Donne à chaque scène une intention de réalisation concrète et une courte proposition de voix off adaptée à sa durée. Garde les réactions et les dialogues audibles. Ne crée aucun détail factuel. JSON {"scenes":[{"i":0,"titre":"…","intention":"…","voix":""}]}.',
      valider:x=>{
        const propositions=liste(x?.scenes);
        if(!propositions.length||!propositions.some(p=>Number.isInteger(p?.i)&&scenes[p.i]&&phrase(p.intention)))throw Error('L’IA n’a reconnu aucune scène du scénario.');
        return propositions;
      }});
    scenes=scenes.map((s,i)=>{
      const x=propositions.find(p=>p?.i===i);
      return {...s,titre:phrase(x?.titre,160)||s.titre,intention:phrase(x?.intention,500)||s.intention,
        voix:s.voix||phrase(x?.voix,1500)};
    });
  }
  return {nom:phrase(a.nom,80)||sujet.slice(0,80)||'Mon scénario',scenes,direction,sujet,texte_valide:false,limites:r?.limites??[]};
}

function normaliserScenario(P,r,ancien){
  if(!Array.isArray(r?.scenes)||r.scenes.length>maxScenes)throw Error('Choisis jusqu’à 80 scènes.');
  const ids=new Set(),ancienne=ancien?.scenes??[];
  const scenes=r.scenes.map(x=>{
    const identifiant=typeof x?.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)?x.id:randomUUID();
    if(ids.has(identifiant))throw Error('Une scène est présente deux fois.');
    ids.add(identifiant);
    const avant=ancienne.find(s=>s.id===identifiant);
    const s={...extrait(P,x),id:identifiant,titre:phrase(x.titre,160),role:roles.includes(x.role)?x.role:'Action',
      intention:phrase(x.intention,500),voix:phrase(x.voix,1500),son:x.son===true,essentiel:x.essentiel===true};
    const validee=!!avant?.validee&&empreinte({...avant,validee:false})===empreinte({...s,validee:false});
    return {...s,validee};
  });
  const direction=phrase(r.direction,1500);
  if(direction!==ancien?.direction||P.d.sortie.fps!==ancien?.fps)for(const s of scenes)s.validee=false;
  const texte_valide=!!ancien?.texte_valide&&scenes.every((s,i)=>s.validee&&s.id===ancienne[i]?.id)&&scenes.length===ancienne.length;
  return {nom:phrase(r.nom,80)||'Mon scénario',fps:P.d.sortie.fps,scenes,direction,sujet:phrase(r.sujet,180),texte_valide};
}
export function phrasesDuScenario(r,fps){
  const segs=sequence({montage:r.scenes.map(x=>({...x,type:'plan'})),sortie:{fps}}).segs;
  return segs.filter(s=>s.it.voix).map(({it,debut,fin})=>({texte:it.voix,debut,fin,plans:it.titre,media:it.media,source_s:it.entree}));
}

function creer(P,r){
  const x=normaliserScenario(P,r,r);
  if(!x.scenes.length||!x.scenes.every(s=>s.validee)||!x.texte_valide)throw Error('Valide chaque scène puis la version complète de la voix off.');
  const moments=phrasesDuScenario(x,P.d.sortie.fps);
  avecPrompteurs(P,deposer=>nouvelleVideoPreparee(P,{nom:x.nom},v=>{
    v.montage=x.scenes.map(s=>{
      const it=P.nettoyerItem({id:nouvelId(P.d,'P'),type:'plan',media:s.media,entree:s.entree,sortie:s.sortie,
        titre:s.titre,notes:[s.intention,x.direction].filter(Boolean).join('\n'),tags:[s.role],son:{actif:s.son},essentiel:s.essentiel});
      if(!it)throw Error('Un extrait n’est plus disponible. Recharge le scénario.');
      return it;
    });
    deposer(v.id,moments.length?{titre:x.nom,moments}:null);
  }));
  return reponseVideo(P,{moments:moments.length});
}

export function commandeScenario(P,a,ctx){
  const {lancer}=ctx;
  if(a.action==='scenario-etat'){
    const ref=fiche(P,'reference');
    return {scenario:fiche(P,NOM),reference:ref&&{id:ref.id,nom:ref.nom,direction:ref.direction},
      roles,episodes:filtreEpisodes(espaceDuProjet(P)).actif,prompteur:texteALire(P)?.moments?.length??0,medias:listeRushes(P,ref?.id).map(({id,nom,duree,audio})=>({id,nom,duree,audio}))};
  }
  if(a.action==='scenario-reactions')return lancer('Réactions dans les rushes',(prog,signal)=>chercherReactions(P,a,prog,signal));
  if(a.action==='scenario-proposer')return lancer('Proposition de scénario',async(prog,signal)=>{
    const x=await proposer(P,a,prog,signal);
    verifierDepart(P,a,ctx);
    return x;
  });
  const ancien=aJour(P,NOM,a.revision);
  if(a.action==='scenario-oublier'){oublier(P,NOM,a.revision);return {ok:true};}
  if(a.action==='scenario-creer'){
    verifierDepart(P,a,ctx,{ecrire:true});
    return creer(P,ancien);
  }
  let r;
  if(a.action==='scenario-retenir'){
    const p=a.extrait??{};
    const scenes=ancien?.scenes??[];
    const s=composerScene(P,{...p,role:'reaction',texte:phrase(p.description,160),son:true},scenes.length,scenes.length+1);
    s.role='Réaction';s.intention='Garder la réaction et le son direct.';
    r=normaliserScenario(P,{...ancien,scenes:[...scenes,s]},ancien);
  }else if(['scenario-enregistrer','scenario-valider','scenario-texte'].includes(a.action)){
    r=normaliserScenario(P,a.scenario,ancien);
    if(a.action==='scenario-valider'){
      const s=r.scenes.find(x=>x.id===a.id);
      if(!s||!s.intention)throw Error('Décris l’intention de cette scène.');
      s.validee=a.valider===true;
      r.texte_valide=false;
    }
    if(a.action==='scenario-texte'){
      if(!r.scenes.length||!r.scenes.every(s=>s.validee))throw Error('Relis et valide chaque scène avant la voix off.');
      r.texte_valide=a.valider===true;
    }
  }else throw Error('Commande de scénario inconnue.');
  return retenir(P,NOM,a.revision,r);
}
