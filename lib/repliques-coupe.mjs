// Une relecture locale porte uniquement sur les paroles de la coupe choisie, avant la musique.
// Les deux lectures sont gardées côte à côte. Aucune correction sans choix explicite.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {FFMPEG,lancer,lireJson} from './outils.mjs';
import {arrondi,motsEntre,texteDesMots} from './commun.mjs';
import {depuisJson,lireMots} from './transcription.mjs';
import {lancerPython,MODELE_WHISPER,whisperHorsLigne} from './moteurs.mjs';
import {motsPourSousTitres,pistePropre} from '../public/pistes-texte.js';

const sec=t=>arrondi(t,3);
const texte=mots=>texteDesMots(mots).replaceAll("'",'’').trim();
const normaliser=t=>t.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim();
const finMot=t=>/^[’',.…!?:;%)]|^-\p{L}/u.test(t);
const ponctuation=t=>/[.!?…]$/u.test(t);

function groupes(mots) {
  const lignes=[];
  let phrase=[];
  for(const w of mots) {
    const avant=phrase.at(-1), l=texte(phrase);
    if(avant && !finMot(w.t) && !/['’]$/.test(avant.t) && (
      w.debut-avant.fin>.5 || w.fin-phrase[0].debut>3.9 || l.length+w.t.length>45 ||
      (w.debut-phrase[0].debut>.6 && ponctuation(avant.t)) || (l.length>=22 && /[,;:]$/.test(avant.t)))) {
      lignes.push(phrase); phrase=[];
    }
    phrase.push(w);
  }
  if(phrase.length) lignes.push(phrase);
  // Éviter un mot isolé affiché pendant une fraction de seconde.
  for(let i=lignes.length-1;i>0;i--) {
    const a=lignes[i-1], b=lignes[i];
    if(b.at(-1).fin-b[0].debut<.45 && b[0].debut-a.at(-1).fin<.28 && texte([...a,...b]).length<=52) {
      a.push(...b); lignes.splice(i,1);
    }
  }
  return lignes;
}

export function textesDeCoupe(P,plans,duree) {
  const repliques=[], lus=new Map();
  for (const [k,p] of plans.entries()) {
    if (!p.son || !p.texte) continue;
    if (!lus.has(p.media)) lus.set(p.media,lireMots(P,P.media(p.media)));
    const borne=plans[k+1]?.debut ?? duree;
    const vers=t=>Math.max(p.debut,Math.min(borne,sec(p.debut+t-p.entree)));
    const mots=motsPourSousTitres(motsEntre(lus.get(p.media),p.entree,p.sortie)
      .filter(w=>!w.ev && typeof w.t==='string' && w.t.trim())
      .map(w=>({t:w.t.trim(),debut:vers(w.d),fin:vers(w.f),p:w.p})));
    for (const ligne of groupes(mots)) {
      const t=texte(ligne);
      const debut=Math.max(ligne[0].debut,repliques.at(-1)?.fin??0);
      const fin=Math.max(...ligne.map(w=>w.fin));
      if(fin<=debut || !normaliser(t))continue;
      const doute=ligne.some(w=>(Number.isFinite(w.p) && w.p<.52 && normaliser(w.t).length>1) || w.fin-w.debut>1.3);
      repliques.push({numero:repliques.length+1,plan:p.reference,debut,fin,texte:t.slice(0,320),incertain:doute});
    }
  }
  return repliques;
}

export function possibiliteRelecture(repliques,duree) {
  const raison=!repliques.length?'Pas de réplique horodatée à comparer.' : duree>300 ?
    'Limite la coupe à cinq minutes pour la seconde écoute.' : !whisperHorsLigne() ?
    'La seconde écoute nécessite Whisper installé sur cet ordinateur.' : '';
  return {possible:!raison,faite:false,...(raison?{raison}:{})};
}

function comparer(repliques,mots) {
  // Partager les mots par leur milieu, en utilisant les espaces entre deux répliques comme marge.
  return repliques.map((r,i)=>{
    const a=Math.max(0,r.debut-.23, i ? (repliques[i-1].fin+r.debut)/2 : 0);
    const b=Math.min(r.fin+.23, i+1<repliques.length ? (r.fin+repliques[i+1].debut)/2 : Infinity);
    const autres=motsEntre(mots,a,b).filter(w=>!w.ev);
    const bis=texte(autres).slice(0,320);
    if (normaliser(bis)===normaliser(r.texte)) return {...r,accord:true};
    // Une reprise oubliée avant la phrase (par exemple « Attends. ») mérite son propre temps.
    // Ne jamais changer le minutage s’il s’agit seulement de mots reconnus différemment.
    const coupure=autres.findIndex((w,k)=>k>0 && ponctuation(autres[k-1].t) &&
      normaliser(texte(autres.slice(k)))===normaliser(r.texte));
    if(coupure>0 && texte(autres).length<=320) {
      const pivot=sec(autres[coupure].d);
      const debut=Math.max(r.debut,sec(autres[0].d));
      const fin=Math.min(pivot,sec(autres[coupure-1].f));
      if(fin-debut>.35 && r.fin-pivot>.45) {
        return {...r,incertain:true,accord:false,autre:bis,decoupage:[
          {debut,fin,texte:texte(autres.slice(0,coupure))},
          {debut:pivot,fin:r.fin,texte:texte(autres.slice(coupure))},
        ]};
      }
    }
    return {...r,incertain:true,accord:false,autre:bis};
  });
}

let enCours=false;
export async function relireCoupe(P,plans,duree,repliques) {
  const {raison}=possibiliteRelecture(repliques,duree);
  if (raison) throw new Error(raison);
  if (enCours) throw new Error('Une seconde écoute est en cours. Réessaie dans un instant.');
  const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-relecture-'));
  enCours=true;
  const fichier=path.join(dossier,'extraits.wav'),sortie=path.join(dossier,'mots.json');
  try {
    const octets=t=>Math.round(t*16000)*2;
    const pcm=Buffer.alloc(octets(duree));
    for (const [k,p] of plans.entries()) {
      if (!p.son || !p.texte) continue;
      const fin=plans[k+1]?.debut??duree;
      const {out}=await lancer(FFMPEG,['-v','error','-nostdin','-ss',String(p.entree),'-i',P.media(p.media).chemin,
        '-t',String(Math.min(p.sortie-p.entree,fin-p.debut)),'-map','0:a:0','-ac','1','-ar','16000','-f','s16le','pipe:1'],{dureeMax:30000});
      out.copy(pcm,octets(p.debut),0,octets(fin)-octets(p.debut));
    }
    await lancer(FFMPEG,['-v','error','-f','s16le','-ar','16000','-ac','1','-i','pipe:0',fichier],{entree:pcm,dureeMax:30000});
    const langue=/^[a-z]{2,3}$/.test(P.d.langue) ? P.d.langue : 'auto';
    await lancerPython('transcrire.py',[fichier,sortie,langue,MODELE_WHISPER],null,{horsLigne:true,dureeMax:300000});
    const lecture=depuisJson(lireJson(sortie),{vide:true});
    return comparer(repliques,lecture.mots);
  } catch {
    throw new Error('La seconde écoute locale a échoué. Vérifie les fichiers et Whisper dans Réglages. Les premières répliques restent disponibles.');
  } finally {
    enCours=false;
    for(const nom of [fichier,sortie]) {try {fs.unlinkSync(nom);} catch { /* sortie absente */ }}
    try {fs.rmdirSync(dossier);} catch { /* aucune suppression hors des deux fichiers */ }
  }
}

// Les horaires viennent toujours du serveur. Un texte vide retire une réplique cochée par erreur.
export function sousTitresConfirmes(f,repliques,duree,titres) {
  if(f.sous_titres!==true) {
    if(f.corrections?.length) throw new Error('Active la piste de sous-titres pour garder tes corrections.');
    return null;
  }
  const changements=f.corrections??[], table=new Map();
  if(!Array.isArray(changements)||changements.length>repliques.length) throw new Error('Vérifie les corrections de sous-titres.');
  for(const x of changements) {
    if(!Number.isInteger(x?.numero)||repliques[x.numero-1]?.numero!==x.numero||table.has(x.numero)||
        typeof x.texte!=='string'||x.texte.length>320) throw new Error('Une réplique corrigée ne correspond pas à cette coupe.');
    table.set(x.numero,x.texte.trim().replace(/\s+/g,' '));
  }
  const lignes=repliques.flatMap(r=>{
    const texte=table.get(r.numero)??r.texte;
    const blocs=r.decoupage && texte===r.autre ? r.decoupage : [{debut:r.debut,fin:r.fin,texte}];
    // Le nom d’un nouveau plan reprend les mots relus. Une correction ne doit
    // pas laisser un nom mal transcrit dans la timeline ou la fiche du monteur.
    if(titres) titres.set(r.plan,[titres.get(r.plan),...blocs.map(b=>b.texte)].filter(Boolean).join(' ').slice(0,200));
    return blocs;
  }).filter(l=>l.texte);
  if(!lignes.length)throw new Error('Garde au moins une réplique ou désactive cette piste.');
  return pistePropre(lignes,duree);
}
