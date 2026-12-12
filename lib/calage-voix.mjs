// Caler les voix reçues sur une copie de la vidéo ouverte. Aucune invitation, aucune écriture du prompteur.
// Un titre sur la timeline est un indice à relire. Une mesure de niveau ne transcrit pas le son.
import fs from 'node:fs';
import {createHash, randomBytes} from 'node:crypto';
import {sequence, vitesseDe, arrondi, debordements} from './commun.mjs';
import {parolesMontage} from './impact.mjs';
import {lireMots, empreinteMots} from './transcription.mjs';
import {analyserPrises} from './finition.mjs';
import {DEBIT_MOTS_S, texteALire} from './voix-off.mjs';
import {scriptPourVoix} from './script-voix.mjs';

const sec = t => arrondi(t,3);
const memorises = new WeakMap();
const empreinte = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const normaliser = t => String(t || '').toLocaleLowerCase('fr').replace(/[^\p{L}\d]/gu,'');
const recouvre = (x,y,debut,fin) => Math.min(fin,y)-Math.max(x,debut) > .035;
const placesReelles = p => p.repere !== 'estime' && Number.isFinite(p.debut) && Number.isFinite(p.fin) && p.debut >= 0 && p.fin > p.debut;

function replique(p) {
  const {texte,ton,pause,narrateur} = p;
  return {texte,ton:ton||'',pause:pause||'',...(narrateur ? {narrateur} : {}),
    ...(placesReelles(p) ? {debut:p.debut,fin:p.fin} : {})};
}

function voixDeLaVideo(d) {
  return (d.superpositions || []).filter(t=>t.voix_off && t.son?.actif!==false && t.son?.version!=='fond' && (t.son?.gain_db??0)>-35)
    .map(t=>{
      const {avant,apres}=debordements(t);
      const fin=t.debut+(t.sortie-t.entree)/vitesseDe(t);
      return {id:t.id,media:t.media,texte:String(t.titre || '').trim(),debut:sec(t.debut),fin:sec(fin),avant,apres};
    }).sort((a,b)=>a.debut-b.debut);
}

function bilanScript(P, seq, a) {
  const prises=voixDeLaVideo(P.d);
  const titres=prises.filter(t=>t.texte);
  const precedent=texteALire(P);
  const brut=a.texte!==undefined || a.phrases!==undefined;
  const phrases=brut ? scriptPourVoix(a).phrases : precedent?.moments ?? [];
  const lignes=phrases.map((p,i)=>{
    const mesure=placesReelles(p),duree=mesure?sec(p.fin-p.debut):null;
    const lecture=sec((p.texte?.trim().split(/\s+/u).filter(Boolean).length||0)/DEBIT_MOTS_S);
    const alertes=[];
    if (mesure && seq.duree>0 && p.fin>seq.duree+.04) alertes.push('Après la fin du montage');
    if (mesure && phrases.slice(0,i).some(x=>placesReelles(x) && recouvre(x.debut,x.fin,p.debut,p.fin))) alertes.push('Deux phrases se chevauchent');
    if (mesure && lecture>duree*1.15+.3) alertes.push('Lecture rapide');
    return {numero:i+1,...replique(p),lecture_s:lecture,place_s:duree,alertes};
  });
  const aRelire=lignes.filter(p=>p.alertes.length).length, sansTemps=lignes.filter(p=>p.place_s==null).length;
  const fins=lignes.filter(placesReelles).map(p=>p.fin);
  const ecart=titres.length>0 && lignes.length>0 && (
    normaliser(titres.map(t=>t.texte).join(' ')) !== normaliser(lignes.map(t=>t.texte).join(' ')) ||
    (lignes.length===titres.length && lignes.some((p,i)=>placesReelles(p) && Math.abs(p.debut-titres[i].debut)>.35)));
  const avertissements=[];
  if (fins.some(t=>seq.duree>0 && t>seq.duree+.04)) avertissements.push('Le texte dépasse la fin de la vidéo ouverte.');
  if (ecart) avertissements.push('Les titres ou les temps des voix sur la timeline diffèrent du texte. Vérifie la version à enregistrer.');
  if (sansTemps) avertissements.push('Les durées estimées servent à la lecture. Il faudra caler ces phrases au montage.');
  if (prises.length>titres.length) avertissements.push('Certaines prises de la timeline sont sans titre.');
  if (titres.length) avertissements.push('Relis les titres de la timeline avant de les utiliser comme texte.');
  return {sequence:P.d.sequence, duree_s:sec(seq.duree), avertissements, ecart,
    script:{source:brut?'proposition':precedent?'prompteur':'vide', phrases:lignes, a_relire:aRelire, sans_repere:sansTemps,
      fin_s:fins.length?sec(Math.max(...fins)):null,lecture_s:sec(lignes.reduce((s,p)=>s+p.lecture_s,0))},
    timeline:{voix:prises.length, phrases:titres.map(replique)}};
}

function recue(P,studio,seance,numeros) {
  const s=studio.liste(P).find(x=>x.seance===seance && x.sequence===P.d.sequence && x.etat==='recue');
  if (!s?.passages?.length) throw new Error('Choisis une séance reçue pour la vidéo ouverte.');
  const selection=numeros===undefined?s.passages.map(p=>p.numero):numeros;
  if (!Array.isArray(selection) || !selection.length || selection.length>80 ||
      !selection.every(n=>Number.isSafeInteger(n) && n>0) || new Set(selection).size!==selection.length)
    throw new Error('Choisis de 1 à 80 numéros de phrases différents.');
  const prises=s.passages.filter(p=>selection.includes(p.numero));
  if (prises.length!==selection.length) throw new Error('Une phrase demandée est absente de cette séance.');
  return {s,prises};
}

const depuisPrise = p => replique({...p,debut:p.debut_film,fin:p.fin_film});

/** Copie de travail pour une reprise, sans nouveau lien ni modification de la séance existante. */
export function preparerReprise(P,studio,{seance,numeros}) {
  const {s,prises}=recue(P,studio,seance,numeros);
  return {titre:('Reprise · '+s.titre).slice(0,120),phrases:prises.map(depuisPrise),numeros:prises.map(p=>p.numero),sequence:s.sequence};
}

function cleFichier(m,s) {
  if (!m?.chemin || m.type!=='audio' || m.voix_invitee?.seance!==s.seance || m.voix_invitee?.sequence!==s.sequence) return null;
  try {
    const st=fs.statSync(m.chemin);
    if (st.isFile()) return [m.chemin,st.size,st.mtimeMs,m.duree];
  } catch { /* La carte des prises reste consultable. */ }
  return null;
}

function empreinteMontage(P,s) {
  const d=P.d;
  const pistes=[...new Set([...d.montage,...d.superpositions].filter(it=>it.media && it.son?.actif!==false).map(it=>it.media))];
  const paroles=pistes.map(id=>{
    const m=P.media(id);
    if(!m) return [id];
    return [id,m.nom,m.type,m.son,m.chemin,m.duree,empreinteMots(P,m)];
  });
  return empreinte([d.sequence,d.montage,d.superpositions,d.sortie,d.protections,paroles,s.seance,s.passages,s.media,cleFichier(P.media(s.media),s)]);
}
function memoriser(P,signature,s,poses) {
  if (!memorises.has(P)) memorises.set(P,new Map());
  const mem=memorises.get(P), reference=randomBytes(14).toString('hex');
  while (mem.size>=10) mem.delete(mem.keys().next().value);
  mem.set(reference,{signature,seance:s.seance,poses:structuredClone(poses),expire:Date.now()+30*60000});
  return reference;
}
export function prisesConfirmees(P,studio,reference) {
  const fiche=memorises.get(P)?.get(reference);
  if (!fiche || Date.now()>fiche.expire) throw new Error('Relance le contrôle de ces prises avant de les placer.');
  const {s}=recue(P,studio,fiche.seance);
  if (empreinteMontage(P,s)!==fiche.signature) throw new Error('La prise ou la vidéo a changé. Vérifie de nouveau le calage.');
  return structuredClone(fiche.poses);
}

// Les durées proposées ne servent jamais à accélérer ou à couper la fin d'une phrase.
export async function diagnosticVoix(P, studio, a={}) {
  const d=P.d, seq=sequence(d);
  const resultat=bilanScript(P,seq,a);
  if (a.seance===undefined) return resultat;
  const {s,prises}=recue(P,studio,a.seance,a.numeros);
  const m=P.media(s.media), signature=empreinteMontage(P,s);
  const voix=voixDeLaVideo(d);
  const niveaux=cleFichier(m,s)?await analyserPrises(m,prises):null;
  if (signature!==empreinteMontage(P,s)) throw new Error('La vidéo a changé pendant la mesure. Recommence le contrôle.');
  const lectures=new Map();
  // Les voix off sont comparées séparément, même quand elles n’ont pas été transcrites.
  const son=parolesMontage({...d,superpositions:d.superpositions.filter(it=>!it.voix_off)},seq,m=>{
    if (!lectures.has(m.id)) {
      const mots=lireMots(P,m);
      const incomplets=mots?.some(w=>!w.ev && (!Number.isFinite(w.d) || !Number.isFinite(w.f) || w.f<w.d));
      lectures.set(m.id,incomplets?null:mots);
    }
    return lectures.get(m.id);
  },'naturelle');
  const plans = prises.map((p,i)=>{
    const mesure=niveaux?.[i], phrase=depuisPrise(p);
    const entree=mesure?.entree??p.entree, sortie=mesure?.sortie??p.sortie;
    const duree=sec(sortie-entree), debut=phrase.debut;
    const place=placesReelles(phrase)?sec(phrase.fin-debut):null;
    const alertes=[];
    let ancienne=null;
    if (!mesure) alertes.push(niveaux?'Voix trop faible ou absente':'Enregistrement à vérifier');
    if (!seq.duree) alertes.push('Montage vide');
    if (place===null) alertes.push('Temps de lecture estimé');
    else {
      const fin=sec(debut+duree);
      if (fin>seq.duree+.001 || phrase.fin>seq.duree+.04) alertes.push('Dépasse la fin du montage');
      if (duree>place+.001) alertes.push('Prise trop longue');
      const croisent=voix.filter(t=>recouvre(debut,fin,t.debut-t.avant,t.fin+t.apres));
      const t=croisent[0];
      if (croisent.length===1 && t.media!==s.media && P.media(t.media)?.type==='audio' &&
          normaliser(t.texte) && normaliser(t.texte)===normaliser(phrase.texte) &&
          Math.abs(t.debut-debut)<=1/d.sortie.fps+.001 && t.fin<=phrase.fin+.04 && !t.avant && !t.apres) {
        ancienne={id:t.id,media:t.media};
      }
      if(croisent.length && !(ancienne && a.remplacer===true)) alertes.push('Voix déjà placée');
      const finTouchee=ancienne?Math.max(fin,t.fin):fin;
      if((d.protections||[]).some(r=>r.sequence===d.sequence && r.piste==='superpositions' &&
          (ancienne ? Math.min(debut,t.debut):debut)<r.fin && finTouchee>r.debut)) alertes.push('Passage protégé');
      if (son.mots.some(([x,y])=>recouvre(debut,fin,x,y))) alertes.push('Parole directe à préserver');
      if (son.incertains.some(([x,y])=>recouvre(debut,fin,x,y))) alertes.push('Son du montage à vérifier');
    }
    return {numero:p.numero, media:s.media, ...phrase, ...(ancienne ? {ancienne,remplace:a.remplacer===true} : {}),entree:sec(entree),sortie:sec(sortie),
      duree_s:duree,brut_s:sec(p.sortie-p.entree),place_s:place,ecart_s:place===null?null:sec(duree-place),alertes};
  });
  for (const t of plans) {
    if (t.place_s!=null && plans.some(p=>p!==t && p.place_s!=null && (recouvre(t.debut,t.debut+t.duree_s,p.debut,p.debut+p.duree_s) ||
      t.ancienne && p.ancienne?.id===t.ancienne.id))) t.alertes.push('Deux prises se chevauchent');
  }
  const aRevoir=plans.filter(t=>t.alertes.length).length;
  resultat.calage={seance:s.seance,titre:s.titre,prises:plans,a_revoir:aRevoir,possibles:plans.length-aRevoir,
    ...(aRevoir ? {} : {reference:memoriser(P,signature,s,plans)})};
  return resultat;
}
