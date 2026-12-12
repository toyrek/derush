// Une finition reste liée aux plans et à leur ordre. Le client ne choisit jamais un chemin sur le disque.
import fs from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {arrondi,versImage,motsEntre} from './commun.mjs';
import {extraitsConfirmes,illustrationsPossibles} from './derushage.mjs';
import {lireMots, empreinteMots} from './transcription.mjs';
import {sonie} from './son.mjs';
import {textesDeCoupe,possibiliteRelecture,relireCoupe,sousTitresConfirmes} from './repliques-coupe.mjs';

const sec=t=>arrondi(t,3);
const entre=(x,min,max)=>Math.min(max,Math.max(min,x));
const duree=p=>p.sortie-p.entree;
const simple=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const radical=t=>t.length>5?t.replace(/s$/,''):t;
const memorises=new WeakMap();

// Un mot prononcé et une description qui se répondent. La personne choisit quelles images garder.
function illustrations(P,plans,reference) {
  const sources=new Set(plans.map(p=>p.media)), reserves=[], dejaVus=new Set();
  const images=illustrationsPossibles(P,reference).filter(i=>!sources.has(i.media) && i.cles.length);
  const utilisees=new Set(), lectures=new Map();
  for (const p of plans) {
    if (!p.texte || !p.son || duree(p)<3.6 || p.role==='reaction') continue;
    if (!lectures.has(p.media)) lectures.set(p.media,lireMots(P,P.media(p.media)));
    const mots=motsEntre(lectures.get(p.media),p.entree,p.sortie).filter(w=>!w.ev && w.t);
    const propositions=[];
    for (const i of images) {
      if (utilisees.has(i.media)) continue;
      const decalage=Math.abs(Date.parse(p.jour)-Date.parse(i.jour));
      if (Number.isFinite(decalage) && decalage>86400000) continue;
      const cles=new Set(i.cles.map(radical));
      const accord=mots.filter(w=>simple(w.t).split(' ').some(t=>cles.has(radical(t)) && !dejaVus.has(radical(t))));
      if (!accord.length) continue;
      const mot=simple(accord[0].t).split(' ').find(t=>cles.has(radical(t)) && !dejaVus.has(radical(t)));
      const poids=accord.length*4+(i.origine==='montage'?3:0)+(decalage===0?2:0)+(i.origine==='etiquette'?-2:0);
      propositions.push({i,mot,poids,temps:accord[0].d});
    }
    propositions.sort((a,b)=>b.poids-a.poids || a.temps-b.temps);
    let ajoutees=0;
    for (const {i,mot,temps} of propositions) {
      if (ajoutees>=Math.max(1,Math.floor(duree(p)/4)) || reserves.length>=24) break;
      if (utilisees.has(i.media) || dejaVus.has(radical(mot))) continue;
      const longueur=Math.min(2.2,duree(i),duree(p)-1.4);
      const debut=sec(p.debut+entre(temps-p.entree-.16,.65,duree(p)-longueur-.55));
      if (reserves.some(r=>r.debut<debut+longueur+1.25 && r.debut+duree(r)>debut-1.25)) continue;
      const entree=sec(i.entree+(duree(i)-longueur)/2);
      reserves.push({numero:reserves.length+1,media:i.media,entree,sortie:Math.min(i.sortie,sec(entree+longueur)),debut,
        titre:i.image,mot,origine:i.origine,sur:p.reference});
      ajoutees++;
      utilisees.add(i.media);dejaVus.add(radical(mot));
    }
  }
  return reserves.sort((a,b)=>a.debut-b.debut).map((p,i)=>({...p,numero:i+1}));
}

function pisteMusicale(P,dureeVideo) {
  // Seule la musique entendue dans le montage ouvert est disponible. Ne jamais piocher dans une bibliothèque externe.
  const possible=[];
  for (const it of P.d.superpositions||[]) {
    const m=P.media(it.media);
    if (!m || m.type!=='audio' || it.voix_off || m.voix_invitee || it.son?.actif===false || it.son?.version==='voix') continue;
    if (!/\b(?:musique|music|instrumental|bande son|bande originale|ost)\b/.test(simple([it.titre,m.nom].join(' ')))) continue;
    if (!(duree(it)>=3 && it.entree>=0 && it.sortie<=m.duree+.001)) continue;
    try {if (!fs.statSync(m.chemin).isFile())continue;} catch {continue;}
    possible.push(it);
  }
  if (!possible.length) return null;
  const it=possible.sort((a,b)=>duree(b)-duree(a))[0];
  const debut=Math.min(.65,Math.max(0,dureeVideo*.08));
  const longueur=Math.min(duree(it),dureeVideo-debut);
  if (longueur<2.5) return null;
  return {media:it.media,titre:it.titre || P.media(it.media).nom,debut:sec(debut),entree:it.entree,sortie:sec(it.entree+longueur)};
}

async function mesurer(P,p,cible,max) {
  const m=P.media(p.media);
  const mesure=await sonie(m.chemin,{debut:p.entree,duree:duree(p)}).catch(()=>null);
  if (!mesure || !Number.isFinite(mesure.lufs) || !Number.isFinite(mesure.crete_dbtp) || mesure.lufs < -54) return null;
  const gain=entre(Math.min(cible-mesure.lufs,-1.5-mesure.crete_dbtp),-20,max);
  return {lufs:mesure.lufs,crete_dbtp:mesure.crete_dbtp,gain_db:arrondi(gain,1)};
}
function courbeMusique(p,plans,gain) {
  const longueur=sec(duree(p));
  const points=[];
  const point=(temps,valeur)=>points.push({temps:sec(temps),valeur:arrondi(valeur,1),courbe:'douce'});
  point(0,-55); point(.35,gain);
  // Sous les paroles le niveau reste bas. Entre deux prises, une remontée douce et limitée.
  let t=p.debut;
  for (const x of plans.filter(x=>x.texte && x.son)) {
    if (x.debut-t>1.3 && t-p.debut>.45 && x.debut-p.debut<longueur-1 && points.length<190) {
      point(t-p.debut,gain);point(t-p.debut+.35,gain+3);point(x.debut-p.debut-.35,gain+3);point(x.debut-p.debut,gain);
    }
    t=Math.max(t,x.debut+duree(x));
  }
  point(longueur-.72,gain);point(longueur,-55);
  return points;
}
function etatFichiers(P,plans,musique,images) {
  const ids=new Set([...plans,...images,...(musique?[musique]:[])].map(p=>p.media));
  const sources=[...ids].map(id=>{
    const m=P.media(id);
    let st;
    try {if (m?.chemin) st=fs.statSync(m.chemin);} catch { /* absente */ }
    if (!st?.isFile()) throw new Error('Un fichier a été déplacé. Relance le dérushage.');
    return [id,m.chemin,st.size,st.mtimeMs,m.duree];
  });
  const mots=[...new Set(plans.filter(p=>p.son && p.texte).map(p=>p.media))].map(id=>{
    const m=P.media(id);
    return [id,empreinteMots(P,m)];
  });
  return createHash('sha256').update(JSON.stringify([P.d.sequence,P.d.espace,P.d.langue,P.d.sortie,P.d.montage,P.d.superpositions,sources,plans,mots])).digest('hex');
}

function positionner(extraits,fps) {
  let images=0;
  const plans=extraits.map(p=>{
    const debut=images/fps;
    images+=Math.max(1,versImage(duree(p),fps));
    return {...p,debut:sec(debut)};
  });
  return {plans,duree_s:sec(images/fps)};
}

// Une accroche différente garde les mêmes extraits. Les lectures validées restent
// attachées à leur plan, jamais au rang qu’il occupait dans l’ancienne vidéo.
function ancienneFinition(P, choix, plans) {
  if (choix.reprendre === undefined) return null;
  const m=memorises.get(P)?.get(choix.reprendre);
  if (!m || m.expire<Date.now() || m.selection!==choix.reference) throw new Error('La finition précédente a expiré. Relance les mesures.');
  const ids=new Set(plans.map(p=>p.reference));
  if (plans.length!==m.plans.length || m.plans.some(p=>!ids.has(p.reference))) throw new Error('Pour reprendre les corrections, garde les mêmes extraits.');
  if (m.avant!==etatFichiers(P,m.plans,m.piste,m.proposition.images)) throw new Error('La coupe a changé. Relance les mesures de finition.');
  return m;
}

function recalerRepliques(m,plans) {
  const resultat=[];
  for (const p of plans) {
    const avant=m.plans.find(x=>x.reference===p.reference);
    const deplacer=x=>({...x,debut:sec(x.debut+p.debut-avant.debut),fin:sec(x.fin+p.debut-avant.debut)});
    for (const r of m.proposition.repliques) {
      if (r.plan!==p.reference) continue;
      resultat.push({...deplacer(r),numero_avant:r.numero,numero:resultat.length+1,
        ...(r.decoupage?{decoupage:r.decoupage.map(deplacer)}:{})});
    }
  }
  return resultat;
}

export async function proposerFinition(P,choix) {
  const {plans,duree_s}=positionner(extraitsConfirmes(P,choix),P.d.sortie.fps);
  if(duree_s>600) throw new Error('Choisis dix minutes de plans au plus pour la finition.');
  const ancienne=ancienneFinition(P,choix,plans);
  const images=illustrations(P,plans,choix.reference),piste=pisteMusicale(P,duree_s);
  const avant=etatFichiers(P,plans,piste,images);
  const niveaux=[];
  const paroles=plans.filter(p=>p.son && p.texte);
  if (ancienne) {
    for (const p of paroles) {
      const mesure=ancienne.proposition.niveaux.find(x=>x.plan===p.reference);
      if (mesure) niveaux.push({...mesure});
    }
  }
  for (let k=0;!ancienne && k<paroles.length;k+=2) {
    const lot=paroles.slice(k,k+2);
    const mesures=await Promise.all(lot.map(p=>mesurer(P,p,-16,10)));
    for (const [j,p] of lot.entries()) {
      if (mesures[j]) niveaux.push({plan:p.reference,media:p.media,...mesures[j]});
    }
  }
  let musique=null;
  if (piste) {
    const mesure=await mesurer(P,piste,paroles.length?-29:-18,10);
    if(mesure) {
      const gain=Math.min(mesure.gain_db,-4.5-mesure.crete_dbtp);
      musique={...piste,...mesure,gain_db:arrondi(gain,1),courbe:courbeMusique(piste,plans,gain)};
    }
  }
  let repliques=ancienne ? recalerRepliques(ancienne,plans) : textesDeCoupe(P,plans,duree_s);
  const relecture=possibiliteRelecture(repliques,duree_s);
  if (ancienne) {
    relecture.reprise=true;
    relecture.faite=ancienne.proposition.relecture.faite;
  }
  if(choix.relire===true && relecture.possible && !relecture.faite) {
    repliques=await relireCoupe(P,plans,duree_s,repliques);
    relecture.faite=true;
  }
  if (avant!==etatFichiers(P,plans,piste,images)) throw new Error('Une source ou le montage a changé pendant les mesures.');
  const reference=randomBytes(14).toString('hex');
  if (!memorises.has(P)) memorises.set(P,new Map());
  const mem=memorises.get(P);
  while (mem.size>=6) mem.delete(mem.keys().next().value);
  const limites=[];
  if (niveaux.length<paroles.length) limites.push('Les voix sans mesure fiable gardent leur niveau d’origine.');
  if (piste && !musique) limites.push('Le niveau de la musique n’a pas pu être mesuré.');
  if (images.length) limites.push('Les plans de coupe sont suggérés par leurs descriptions. Vérifie les images et les mots associés.');
  const resultat={reference,duree_s,niveaux,images,musique,repliques,relecture,limites};
  mem.set(reference,{avant,selection:choix.reference,piste,plans,proposition:structuredClone(resultat),expire:Date.now()+30*60000});
  return resultat;
}

// Une demande depuis l’atelier peut comparer les textes sans recalculer la musique ni perdre les choix.
export async function relireFinition(P,{reference}) {
  const mem=memorises.get(P)?.get(reference);
  if (!mem || mem.expire<Date.now()) throw new Error('Relance les mesures de finition.');
  const {proposition:r,plans,piste,avant}=mem;
  const verifier=()=>{
    if (avant!==etatFichiers(P,plans,piste,r.images)) throw new Error('La coupe a changé. Relance les mesures de finition.');
  };
  verifier();
  if (!r.relecture.faite) {
    const repliques=await relireCoupe(P,plans,r.duree_s,r.repliques);
    verifier();
    r.repliques=repliques;
    r.relecture.faite=true;
  }
  return structuredClone({repliques:r.repliques,relecture:r.relecture});
}

// Une accroche ne change que l’ordre. Chaque illustration et chaque correction
// suivent leur extrait. Le rythme de la musique suit les nouvelles prises de parole.
function changerDebut(mem, f, retenus, ordre, fps) {
  const {plans,duree_s}=positionner(ordre,fps);
  const anciens=new Map(mem.plans.map(p=>[p.reference,p]));
  if (plans.length!==anciens.size || new Set(plans.map(p=>p.reference)).size!==anciens.size ||
      plans.some(p=>!anciens.has(p.reference)) || duree_s!==mem.proposition.duree_s)
    throw new Error('Ces débuts doivent utiliser les mêmes plans.');
  const decalages=new Map(plans.map(p=>[p.reference,p.debut-anciens.get(p.reference).debut]));
  retenus.images=retenus.images.map(i=>({...i,debut:sec(i.debut+decalages.get(i.sur))})).sort((a,b)=>a.debut-b.debut);
  const m=retenus.musique;
  if (m) m.courbe=courbeMusique(m,plans,m.gain_db);
  if (retenus.textes) {
    const repliques=recalerRepliques(mem,plans);
    const numeros=new Map(repliques.map(r=>[r.numero_avant,r.numero]));
    const corrections=(f.corrections??[]).map(r=>({numero:numeros.get(r.numero),texte:r.texte}));
    retenus.textes=sousTitresConfirmes({...f,corrections},repliques,duree_s);
  }
  return retenus;
}

// L’application n’accepte que des numéros et des choix explicites. La finition
// est vérifiée sur l’ordre validé, puis déclinée sur un autre début du même lot.
export function finitionConfirmee(P,choix,extraits,ordre=extraits) {
  if (choix.finition==null) return {niveaux:[],images:[],musique:null};
  const f=choix.finition, mem=memorises.get(P)?.get(f.reference);
  if (!mem || mem.selection!==choix.reference || mem.expire<Date.now()) throw new Error('Relance les mesures de finition.');
  const {images,musique,niveaux}=mem.proposition;
  const {plans}=positionner(extraits,P.d.sortie.fps);
  if (mem.avant!==etatFichiers(P,plans,mem.piste,images)) throw new Error('La coupe a changé. Relance les mesures de finition.');
  const numeros=f.images ?? [];
  if (!Array.isArray(numeros) || numeros.length>24 || new Set(numeros).size!==numeros.length ||
      numeros.some(n=>!images.some(p=>p.numero===n))) throw new Error('Vérifie les plans de coupe sélectionnés.');
  if (f.musique===true && !musique) throw new Error('Aucune musique n’est disponible pour ce montage.');
  const titres=new Map();
  const textes=sousTitresConfirmes(f,mem.proposition.repliques,mem.proposition.duree_s,titres);
  const retenus=structuredClone({niveaux:f.equilibrer===true?niveaux:[],images:images.filter(i=>numeros.includes(i.numero)),musique:f.musique===true?musique:null,textes,titres});
  return ordre===extraits ? retenus : changerDebut(mem,f,retenus,ordre,P.d.sortie.fps);
}
