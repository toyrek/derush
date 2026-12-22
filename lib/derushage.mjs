// Le dérushage lit les observations du projet. Aucun appel de modèle, rendu ou écriture sur le disque.
// Une suggestion garde sa source, ses limites et le minutage du fichier. Les notes ne sont pas des consignes.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {texteDesMots, versImage, arrondi, rushDuProjet, motsAvecTemps, echantillonReparti} from './commun.mjs';
import {etatPerception, reperesLocaux} from './perception.mjs';

const liste = (l) => Array.isArray(l) ? l : [];
const court = (t, n = 190) => typeof t === 'string' ? t.replace(/\s+/gu, ' ').trim().slice(0, n) : '';
const empreinte = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 24);
const simple = (t) => t.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
const OUTILS = new Set('les des une pour par aux dans sur mes est qui que quoi toi moi nous vos pas ton sans ses selon avec mais quand tous une quel the and this'.split(' '));
const termes = (t) => [...new Set(simple(t).split(' ').filter(x => (x.length >= 3 || /^\d+$/.test(x) || /^(ia|tv|dj|pc|ue|us|3d)$/.test(x)) && !OUTILS.has(x)))];
const finRecit = /\b(?:finalement|enfin|bilan|conclusion|derniere etape|rentre|reussi|on y est|c est fait|fin de|arrivee)\b/;
const remplissage = /^(?:bon|oh|oui|euh|alors|donc|mais|en fait|frere|quoi|toi|allez|c est bon|la|attends?|vas y|eh|ouais|ok|tres bien|oui oui|ca va|ah bon|jure)$/;
const motsVides = /\b(?:euh|heu|voila|en fait|bah|ben|hein|ouais|bref|du coup|donc|genre|la la)\b/g;
const approche = /\b(?:aujourd hui|maintenant|ce matin|cette fois|en route|on arrive|on commence|on va|du debut|prochaine etape|direction|on vient|c est le|ca y est)\b/;
const motsDeRecit = t => termes(t).filter(x=>x.length>=4 && !/^(?:cette|tout|tous|plus|moins|comme|toute|fait|faire|tres|bien|deja|toujours|pourquoi|avait|dire|alors|notre|entre|vers|cela|aussi|dans|avec|trop|leurs|elle|elles|quoi|sont|vous|mais|vraiment|raconter|directement|petits?|ainsi|puis|avant|apres|jour|presque|meme|fois|premiere|juste|encore|chez|quelque|part|aller|peut|donc|depuis|lors|autres?|voila|quand|comment|deux|trois|parce)$/.test(x));
const partage = (a, b) => a.filter(t => b.includes(t)).length;
const reaction = /^(?:(?:mais|non|oui|ah|eh|oh) )?(?:regarde|attends?|trop|jure|serieux|jamais|enfin)\b|\b(?:wow|waouh|wouah|incroyable|oh|oulala|aie|genial|dingue|impossible|magnifique|premiere fois|on a reussi|c est parti|mon dieu|jamais vu)\b/;
const enjeu = /\b(?:avance|pourquoi|premier|derniere?|rater|rate|impossible|combien|fois|jamais|retard|peur|perdu|plus que|sauf|probleme|reste|depart|commence|premiere)\b|\d/;
const mesure = /\b(?:\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|cent|mille) (?:fois|jours?|heures?|minutes?|secondes?|km|kilometres?|ans|personnes?|euros?|mois)\b/;
const scories = /(?:sous titr(?:es?|age)|amara org|merci d avoir (?:regarde|visionne)|abonnez vous|st 501|generique de fin|^societe radio canada$)/;
const parasite = /\b(?:ca filme|tu me filmes?|refais la|tu peux couper|je vais couper l image|micro marche|test du micro)\b/;
const suspendu = /(?:\b(?:et|ou|donc|mais|en|sur|que|qui|qu|il|on|je|tu|pour|par|de|au|la|le|du|un|une|les|des|a|avec|se|me|te|mon|son|ce|cette|dans))$/;
const bruit = /^(?:merci d avoir regarde|sous titres?|abonnez vous|musique|applaudissements?|rires?|inaudible|voila|ok|euh|hum|ouais|oui|non|ah|bon|hein|ouais ouais|hmm)(?: (?:euh|oui|hein|ouais|ah|bon|ok))*$/;
const defaut = (m) => liste(m.mesures?.defauts).map(x => court(x?.court, 45)).filter(Boolean);
const accord = (a, b) => a.entree < b.sortie && b.entree < a.sortie;
const longueur = (p) => p.sortie - p.entree;
const modes = ['recit', 'chronologique', 'visuel'];
const MAX_PLANS = 80;
const MAX_MEDIAS = 500;
const MAX_PASSAGES = 2500;

function parametres(a, d) {
  const {mode = 'recit', duree = 45, sujet = '', medias, jours = [], debut = 0, limite = 30} = a;
  const filtre = a.filtre ?? 'tous';
  if (!['tous','parole','reaction','illustration','alerte'].includes(filtre)) throw new Error('Choisis un filtre de passages proposé.');
  if (!modes.includes(mode)) throw new Error('Choisis récit, chronologique ou visuel.');
  if (!Number.isFinite(duree) || duree < 5 || duree > 300) throw new Error('Choisis une durée de 5 à 300 secondes.');
  if (typeof sujet !== 'string' || sujet.length > 180) throw new Error('Indique le sujet en 180 caractères maximum.');
  if (!Number.isInteger(debut) || debut < 0 || !Number.isInteger(limite) || limite < 1 || limite > 120) throw new Error('Demande de 1 à 120 passages et un début positif ou nul.');
  if (medias !== undefined) {
    if (!Array.isArray(medias) || !medias.length || medias.length > MAX_MEDIAS) throw new Error('Choisis entre 1 et 500 médias.');
    const ids = new Set(d.medias.map(m => m.id));
    if (medias.some(id => !ids.has(id))) throw new Error('Un média de la sélection ne fait plus partie du projet.');
  }
  if (!Array.isArray(jours) || jours.length > 100 || jours.some(j => typeof j !== 'string' || !/^(?:\d{4}-\d\d-\d\d|inconnu)$/.test(j))) throw new Error('Choisis les dates de tournage proposées.');
  return {mode, duree, sujet: court(sujet), jours, debut, limite, filtre, medias: medias ? [...new Set(medias)] : undefined};
}
const dateDuRush = (m) => Number.isFinite(Date.parse(m.tournage?.date)) ? new Date(m.tournage.date).toISOString().slice(0,10) : 'inconnu';

// Les temps des mots ne sont ni ceux du montage ni ceux des vidéos livrées.
function paroles(mots, duree) {
  const valides = liste(mots).filter(w => w && !w.ev && typeof w.t === 'string' && w.t.trim()
    && Number.isFinite(w.d) && Number.isFinite(w.f) && w.d >= 0 && w.d < duree && w.f >= w.d).sort((a, b) => a.d - b.d);
  const lots = [];
  let lot = [];
  function clore() {
    if (!lot.length) return;
    const probabilites = lot.map(w => w.p).filter(Number.isFinite);
    const confiance = probabilites.length ? probabilites.reduce((s,p) => s + p,0) / probabilites.length : null;
    lots.push({de: lot[0].d, a: Math.max(...lot.map(m => m.f)), texte: texteDesMots(lot), mots: lot.length,
      confiance, incertaine: probabilites.length>=2 && confiance<.55, suite:lot});
    lot = [];
  }
  for (const [i,w] of valides.entries()) {
    const dernier = lot.at(-1);
    // Un « ! » isolé arrive parfois au début de la phrase suivante. Il ne prolonge pas le son.
    if (/^[.?!…,;:»]+$/u.test(w.t.trim())) {
      if (dernier) lot[lot.length - 1] = {...dernier,t: dernier.t + w.t.trim()};
      continue;
    }
    const finDePhrase = dernier && /[.!?…]["»”]*$/u.test(dernier.t.trim());
    const finProche = valides.slice(i,i+5).some(x => /[.!?…]$/u.test(x.t.trim()));
    if (dernier && ((w.d - dernier.f > .58 && (!finProche || w.d - dernier.f > 1.15))
      || (finDePhrase && (lot.length >= 2 || dernier.f - lot[0].d >= .6))
      || (!finProche && lot.length >= 15 && /[,;:]$/u.test(dernier.t.trim()) && w.d >= dernier.f && valides.length - i > 5)
      || lot.length >= 40)) clore();
    lot.push(w);
  }
  clore();
  return lots;
}

const surImage = (sec, fps, fin) => (fin ? Math.ceil(sec * fps - .00001) : Math.floor(sec * fps + .00001)) / fps;
function plage(m, de, a, avant, apres, fps) {
  if (!Number.isFinite(de) || !Number.isFinite(a) || a <= de || a <= 0 || de >= m.duree) return null;
  const entree = Math.max(0, surImage(de - avant, fps, false));
  const sortie = Math.min(m.duree, surImage(a + apres, fps, true));
  if (sortie - entree < .32) return null;
  return {entree: arrondi(entree, 6), sortie: Math.min(m.duree, arrondi(sortie, 6))};
}

function detailsPassage(p, m, contexte) {
  const {utilises, motsCles, objectif, contexteVoix=[], cleTitre=[], titresPlans=[], index, analyse, ordre} = contexte;
  const textes = simple(p.texte);
  const alerte = defaut(m);
  const probleme = liste(index?.problemes).find(x => x && x.de < p.sortie && x.a > p.entree);
  if (probleme?.quoi) alerte.push(court(probleme.quoi, 85));
  const noirs = liste(analyse?.images_noires).reduce((s, x) => s + (Array.isArray(x)
    ? Math.max(0, Math.min(x[1], p.sortie) - Math.max(x[0], p.entree)) : 0), 0);
  if (noirs > .18) alerte.push('Passage au noir');
  const present = utilises.filter(x => accord(x, p));
  const etat = !present.length ? 'inedit' : present.some(x => x.son?.actif !== false && x.son?.version !== 'fond') ? 'utilise' : 'muet';
  const contenu = simple([p.texte, p.image, m.nom].join(' '));
  const sujet = partage(motsCles, [...new Set(contenu.split(' '))]);
  const paroles = p.role !== 'illustration';
  const original = p.origine === 'transcription';
  const fort = enjeu.test(textes) || mesure.test(textes);
  const taille = textes.split(' ').length;
  const debit = (p.texte.trim().split(/\s+/).length) / longueur(p);
  if (paroles && (p.incertaine || debit > 6.8)) alerte.push('Transcription à vérifier');
  if (paroles && (suspendu.test(textes) || (!p.accroche && !p.pause && /[…,]$/.test(p.texte)))) alerte.push('Phrase peut-être incomplète');
  const finNette = /[.!?]$/.test(p.texte) || p.accroche || p.pause;
  const pertinent = partage(objectif, termes([p.texte, p.image].join(' ')));
  const cle = motsDeRecit([p.texte,p.image].join(' '));
  const lie = partage(contexteVoix,cle);
  const titre = partage(cleTitre,cle);
  const plan = partage(titresPlans,cle);
  const reponse = p.echange || reaction.test(textes);
  const repete = !p.echange && /\b(.{5,24}?) \1\b/.test(textes);
  const amorce = /^\p{Ll}/u.test(p.texte);
  const parasites = (textes.match(motsVides)||[]).length;
  const isole = paroles && !p.echange && (remplissage.test(textes) || (taille<4 && !reponse && !fort && !lie));
  const qualite = !paroles ? 0 : (p.confiance==null?0:p.confiance>=.91?3:p.confiance<.72?-3:0)
    + (approche.test(textes) ? 2 : 0) + (reponse ? 1 : 0) - (isole ? 6 : 0)
    - Math.min(4,parasites) - (textes.split(' ').length>5 && !finNette ? 2 : 0)
    + (p.echange ? 4 : 0) + (p.accroche ? 6 : 0) + (etat==='utilise' && taille>=4 ? 3 : 0)
    + (p.complete ? 4 : 0) - (repete ? 5 : 0) + Math.min(plan,2)*2
    - (/\?$/.test(p.texte) && !p.echange ? 3 : 0);
  const interet = qualite + 6 * sujet + 5 * Math.min(pertinent,2) + 3 * Math.min(lie,2) + 4 * Math.min(1,titre)
    + (p.force || 0) + (original ? 2 : 0) + (fort ? 3 : 0) + (mesure.test(textes) ? 5 : 0)
    + (p.role === 'reaction' ? 2 : 0) + (paroles && etat === 'muet' ? 2 : 0)
    + (finNette ? 2 : 0) + (paroles && longueur(p) > 1.6 && longueur(p) < 5 ? 2 : 0)
    - (!p.echange && (debit > 5.6 || (paroles && debit < 1.25)) ? 3 : 0) - (paroles && amorce ? 6 : 0)
    - Math.min(3, alerte.length) - (probleme ? 3 : 0) - (noirs > .18 ? 4 : 0) - (p.incertaine ? 4 : 0);
  const fragile = alerte.includes('Phrase peut-être incomplète') || alerte.includes('Transcription à vérifier')
    || parasite.test(textes) || noirs > longueur(p) * .5 || (paroles && !finNette && p.texte.length > 35 && p.sortie < m.duree - .4);
  const contexteFort = !!(sujet || pertinent || lie || titre || plan || p.echange && etat==='utilise');
  return {...p, media: m.id, nom: court(m.nom, 96), etat, alerte, sujet, interet, fort, cle, lie, titre, pertinent, isole,
    amorce, repete, contexteFort,
    chrono: Date.parse(m.tournage?.date) || Number.MAX_SAFE_INTEGER, jour:dateDuRush(m), ordre, paroles, fragile,
    reference: 'R' + empreinte([m.id,p.entree,p.sortie,p.role,p.texte]).slice(0,14)};
}

/** Le classement est une aide à la lecture. Une étiquette n'est jamais présentée comme une réplique. */
export function repererPassages(m, fiche, contexte) {
  const {mots, index, analyse, locaux, etiquettes, ia, note} = fiche;
  const fps = m.fps > 0 ? m.fps : contexte.fps;
  const dits = paroles(mots, m.duree);
  const passages = [];
  function ajouter(p) {
    const passage = detailsPassage(p, m, {...contexte, index, analyse});
    if (contexte.motsCles.length && !passage.sujet) return;
    passages.push(passage);
  }
  const repliques = dits.length ? dits : liste(index?.repliques).filter(r => r?.a > r?.de).sort((a,b) => a.de - b.de);
  for (const [i, r] of repliques.entries()) {
    const texte = court(r.texte, 340), t = simple(texte);
    const reactionPossible = (reaction.test(t) || /[!?]/.test(texte)) && r.a - r.de <= 5.2;
    if (!t || bruit.test(t) || scories.test(t) || t.length < (reactionPossible ? 3 : 8) || (!reactionPossible && t.split(' ').length < 3)
      || (t.split(' ').length >= 3 && new Set(t.split(' ')).size <= t.split(' ').length * .5) || r.a - r.de > 18) continue;
    const avant = Math.min(.09, Math.max(0, (r.de - (repliques[i - 1]?.a ?? 0)) / 2));
    const apres = Math.min(.16, Math.max(0, ((repliques[i + 1]?.de ?? m.duree) - r.a) / 2));
    const plageSon = plage(m, r.de, r.a, avant, apres, fps);
    if (!plageSon || longueur(plageSon) < .48) continue;
    const scene = liste(index?.moments).find(x => x && x.de < r.a && x.a > r.de);
    const prochain=repliques[i+1];
    const pause = /[,;:]$/.test(texte) && prochain?.de-r.a>=.5 && r.confiance>=.89 && r.mots>=6 && !suspendu.test(t);
    ajouter({...plageSon, role: reactionPossible ? 'reaction' : 'parole', texte, incertaine:r.incertaine, confiance:r.confiance,pause,
      image: court(scene?.image), motif: reactionPossible ? 'Réaction possible à réécouter' : pause ? 'Pause dans le récit, vérifier la fin à l’écoute' : 'Phrase à écouter',
      origine: dits.length ? 'transcription' : 'ecoute', force: longueur(plageSon) <= 6 ? 2 : 0});
    // Deux groupes séparés seulement par une virgule peuvent former une seule phrase du locuteur.
    if (prochain && /[,;:]$/.test(texte) && prochain.de-r.a<.8 && prochain.a-r.de<=13 && !r.incertaine &&
        !prochain.incertaine && /[.!]$/.test(prochain.texte) && /^\p{Ll}/u.test(prochain.texte) && !scories.test(simple(prochain.texte))) {
      const joint=plage(m,r.de,prochain.a,avant,Math.max(0,Math.min(.15,((repliques[i+2]?.de??m.duree)-prochain.a)/2)),fps);
      if(joint)ajouter({...joint,role:'parole',texte:court(texte+' '+prochain.texte,500),complete:true,confiance:r.confiance,
        origine:dits.length?'transcription':'ecoute',motif:'Phrase complète de part et d’autre de la pause'});
    }
    // Garder aussi la version où l'on entend la réponse. Respecter les silences et les changements de fichier.
    if (texte.endsWith('?')) {
      const proches=[r];
      for (const x of repliques.slice(i+1,i+4)) {
        if (x.de-proches.at(-1).a>.75 || x.a-r.de>7 || !x.texte || scories.test(simple(x.texte))) break;
        proches.push(x);
        if (!/[.!?]$/.test(x.texte)) continue;
        const extrait=plage(m,r.de,x.a,avant,Math.max(0,Math.min(.13,((repliques[i+proches.length]?.de ?? m.duree)-x.a)/2)),fps);
        if (extrait && !x.texte.endsWith('?') && !x.incertaine && !r.incertaine && !bruit.test(simple(x.texte))) {
          ajouter({...extrait,role:'reaction',texte:court(proches.map(t=>t.texte).join(' '),420),echange:true,
            image:court(scene?.image),motif:'Question et réponse dans le même rush',origine:dits.length?'transcription':'ecoute',force:3});
        }
        break;
      }
    }
    // Un chiffre déjà posé à la fin d'un plan dans la vidéo ouverte peut former une accroche plus précise.
    // La coupe doit respecter le mot entier. La version longue reste disponible à côté.
    if (dits.length && mesure.test(t) && longueur(plageSon)>2.6) {
      const retenu=contexte.utilises.find(x => x.son?.actif!==false && x.sortie>r.de+1 && x.sortie<r.a-.55 && x.entree<=r.de+.45);
      if (retenu) {
        const debut=r.suite.filter(w=>w.f<=retenu.sortie+.03);
        const courtTexte=texteDesMots(debut);
        if(debut.length>=4 && mesure.test(simple(courtTexte)) && /[,;.!?]$/.test(courtTexte)) {
          const coupe=plage(m,r.de,retenu.sortie,avant,0,fps);
          if(coupe)ajouter({...coupe,role:'parole',texte:courtTexte,accroche:true,origine:'transcription',motif:'Chiffre clé, fin de plan reprise du montage',force:4});
        }
      }
    }
  }
  const images = [];
  function illustrer(de, a, image, origine, force, motif) {
    const texte = court(image);
    if (!texte || !Number.isFinite(de) || !Number.isFinite(a) || de < 0 || a <= de) return;
    const limite = Math.min(a, m.duree);
    const duree = Math.min(3.2, limite - de);
    const debut = de + (limite - de - duree) / 2;
    const extrait = plage(m, debut, debut + duree, 0, 0, fps);
    if (!extrait || longueur(extrait) < .65 || images.some(x => accord(x,extrait))) return;
    // Un plan d'illustration n'emprunte pas une demi-phrase à une conversation.
    images.push({...extrait, role: 'illustration', texte: '', image: texte, origine, force, motif,
      ambiance: !!m.audio && Array.isArray(mots) && !repliques.some(x => x.de < extrait.sortie && x.a > extrait.entree)});
  }
  for (const x of liste(index?.meilleurs)) {
    if (!x) continue;
    const scene = liste(index?.moments).find(y => y && y.de < x.a && y.a > x.de);
    illustrer(x.de, x.a, scene?.image || x.pourquoi, 'regard', 6, court(x.pourquoi) || 'Plan signalé au dérushage');
  }
  for (const x of liste(index?.moments).filter(Boolean).sort((a,b) => b.interet - a.interet)) {
    illustrer(x.de, x.a, x.image, 'regard', Math.min(5, Number(x.interet) || 1), 'Image décrite au dérushage');
  }
  for (const x of liste(ia?.moments).filter(Boolean)) {
    illustrer(x.debut, x.fin, x.quoi, 'analyse', Math.min(5,Number(x.force) || 1), 'Moment signalé par l’analyse du rush');
  }
  for (const x of liste(locaux).filter(Boolean)) illustrer(x.de, x.a, x.texte, 'local', 3, 'Observation locale');
  for (const e of liste(etiquettes).slice(0,8)) {
    const t = liste(e?.temps).find(t => Number.isFinite(t) && t >= 0 && t <= m.duree);
    if (t != null) illustrer(Math.max(0,t - 1.1),t + 1.5,e.nom,'etiquette',1,'Objet détecté, image à vérifier');
  }
  if (!images.length) {
    const bornes = [0,...liste(analyse?.coupes_camera).filter(t => t > 0 && t < m.duree),m.duree];
    const plages = bornes.slice(1).map((a,i) => ({de:bornes[i],a})).sort((a,b) => (b.a-b.de)-(a.a-a.de));
    const [longue] = plages;
    const description = court(note || ia?.resume || index?.resume);
    illustrer(longue.de, longue.a, description || 'Plan à visionner', description ? 'note' : 'technique', 0,
      description ? 'Description du rush entier, instant à vérifier' : 'Extrait entre deux coupes, contenu à vérifier');
  }
  for (const p of images.slice(0,12)) ajouter(p);
  return passages;
}

const parInteret = (a,b) => Number(a.fragile) - Number(b.fragile) || b.interet - a.interet || a.ordre - b.ordre || a.entree - b.entree;
const parDate = (a,b) => a.chrono - b.chrono || a.ordre - b.ordre || a.entree - b.entree;

function semblables(p, x) {
  if (p.media === x.media && accord(p, x)) return true;
  if (!p.texte || !x.texte) return false;
  if (p.media === x.media && partage(p.cle,x.cle)>=2 && partage(p.cle,x.cle)>=.5*Math.min(p.cle.length,x.cle.length)) return true;
  const a = simple(p.texte), b = simple(x.texte);
  if (a === b || (Math.min(a.length,b.length) >= 9 && (a.includes(b) || b.includes(a)))) return true;
  const mots = termes(a), autres = termes(b);
  const commun = partage(mots, autres);
  return (commun >= 3 && commun >= .8 * Math.min(mots.length, autres.length))
    || (commun >= 2 && commun >= .85 * Math.max(mots.length, autres.length));
}

// Quand un projet mêle des tournages éloignés, proposer un seul séjour cohérent.
// Les autres jours restent consultables et l'utilisateur peut les choisir explicitement.
function memePeriode(source, limites) {
  const dates = new Map();
  for (const p of source) dates.set(p.jour, (dates.get(p.jour) || 0) + 1);
  const groupes = [];
  for (const jour of [...dates.keys()].sort()) {
    let groupe = groupes.at(-1);
    if (!groupe || jour === 'inconnu' || Date.parse(jour) - Date.parse(groupe.jours.at(-1)) > 86400000) {
      groupe = {jours: [], total: 0};
      groupes.push(groupe);
    }
    groupe.jours.push(jour);
    groupe.total += dates.get(jour);
  }
  if (groupes.length <= 1) return source;
  const {jours} = groupes.sort((a,b) => b.total - a.total)[0];
  const bornes = (jour) => jour === 'inconnu' ? 'sans date' : jour.split('-').reverse().join('/');
  const periode = jours.length > 1 ? 'du ' + bornes(jours[0]) + ' au ' + bornes(jours.at(-1)) : jours[0] === 'inconnu' ? 'sans date' : 'du ' + bornes(jours[0]);
  limites.push('Plusieurs tournages. La coupe privilégie les rushes ' + periode + '. Choisis des jours pour changer la période.');
  return source.filter(p => jours.includes(p.jour));
}

function choisir(passages, options, fps, limites) {
  const {mode, duree} = options;
  // Récit et chronologie conservent le son des personnes. La sélection visuelle reste disponible
  // à part, y compris si les rushes ne contiennent encore aucune transcription.
  let source = passages.filter(p => !p.fragile && (mode === 'visuel' ? !p.paroles : p.paroles));
  if (!options.jours.length && !options.medias && mode !== 'chronologique') source = memePeriode(source, limites);
  if (!source.length) return [];
  let reste = Math.round(duree * fps);
  const gardes = [], utilise = new Map();
  const possible = (p) => versImage(longueur(p), fps) <= reste && !gardes.some(x => semblables(p,x));
  function retenir(p) {
    gardes.push(p);
    reste -= versImage(longueur(p), fps);
    utilise.set(p.media, (utilise.get(p.media) || 0) + 1);
  }
  if (mode === 'chronologique') {
    for (const p of source.sort(parDate)) {
      if (possible(p)) retenir(p);
      if (gardes.length >= MAX_PLANS || reste < .45 * fps) break;
    }
    return gardes;
  }
  if (mode==='recit') {
    // Quand le sujet est bien représenté, couper avant de le perdre vaut mieux que remplir le temps.
    // Les autres paroles restent accessibles dans les onglets, avec leurs temps d’origine.
    const avecContexte = source.filter(p=>p.contexteFort && !p.isole && !p.amorce && !p.repete && longueur(p)<=duree);
    if (new Set(avecContexte.map(p=>p.media)).size>=4 && avecContexte.length>=6) {
      source=source.filter(p=>!p.isole && !p.amorce && !p.repete &&
        (p.contexteFort && p.interet>=6 || p.echange && p.interet>=17 || !p.echange && p.interet>=15 && longueur(p)>=1.25));
    }
  }
  const depart = source.find(p => p.fort && longueur(p) < 5 && possible(p)) || source.find(possible);
  if (!depart) return [];
  retenir(depart);
  if (mode==='recit' && source.length>5) {
    // Réserver de la place à une fin qui appartient à la dernière partie du tournage.
    const chronologie=[...source].sort(parDate);
    const fin=chronologie.slice(Math.floor(chronologie.length*.62)).reverse().find(p=>
      !p.isole && !p.amorce && !p.texte.includes('?') && (p.titre>0 || finRecit.test(simple(p.texte))) &&
      longueur(p)<=Math.max(3,duree*.25) && possible(p));
    if (fin) retenir(fin);
    const derniere=fin || null;
    if (derniere) source=source.filter(p=>parDate(p,derniere)<0);
  }
  // Un premier tour répartit les intervenants et les lieux entre différents rushes.
  // Une interview filmée d'un seul tenant peut ensuite fournir plusieurs répliques.
  const maxQuestions = Math.max(1,Math.floor(duree / 12));
  const maxPlans = mode==='recit' ? Math.min(MAX_PLANS,Math.max(4,Math.ceil(duree/2.5))) : MAX_PLANS;
  for (const max of [1, 2, MAX_PLANS]) {
    for (const p of source) {
      if (gardes.length >= maxPlans || reste < .45 * fps) break;
      if (mode==='recit' && source.length>=6 && (p.isole || longueur(p)<.7 && !p.echange)) continue;
      if (p.texte.includes('?') && gardes.filter(x => x.texte.includes('?')).length >= maxQuestions) continue;
      if (p.complete && longueur(p)>duree*.38 && source.length>8) continue;
      if ((utilise.get(p.media) || 0) < (p.complete || p.pause ? Math.max(2,max) : max) && possible(p)) retenir(p);
    }
  }
  const corps = gardes.filter(p => p !== depart).sort(parDate);
  if (mode==='recit' && reste>fps*duree*.2 && gardes.length>1) limites.push('La coupe est plus courte que prévu pour garder des phrases entières. Ajoute des passages si tu veux la prolonger.');
  return [depart, ...corps];
}

// Pour comparer les débuts, on garde les mêmes plans, la même durée et la chute.
// On déplace une seule réplique, jamais la réponse isolée d’un échange.
function comparerDebuts(plans, mode) {
  if (mode !== 'recit' || plans.length < 3) return [];
  function angle(p) {
    const t = simple(p.texte);
    if (mesure.test(t)) return 'Chiffre';
    if (p.texte.includes('?')) return p.echange ? 'Échange' : 'Question';
    if (p.role === 'reaction' || reaction.test(t)) return 'Réaction';
    if (p.fort) return 'Enjeu';
    return 'Récit';
  }
  const pistes = [plans[0]];
  const candidats = plans.slice(1,-1).filter(p => !p.fragile && !p.isole && !p.amorce && !p.repete &&
    longueur(p) <= 5 && longueur(p) >= .4 && !finRecit.test(simple(p.texte)) &&
    (angle(p) !== 'Récit' || p.accroche || approche.test(simple(p.texte))) &&
    !/^(?:oui|non|ouais|euh|bah|ben|si|parce que)\b/.test(simple(p.texte))).sort(parInteret);
  for (const p of candidats) {
    if (pistes.some(q => q.media === p.media || angle(q) === angle(p))) continue;
    pistes.push(p);
    if (pistes.length === 3) break;
  }
  return pistes.length < 2 ? [] : pistes.map((p,i) => ({
    variante: 'ABC'[i], angle: angle(p),
    passages: [p.reference, ...plans.filter(q => q !== p).map(q => q.reference)],
  }));
}

const caches = new WeakMap();
const empreinteVideo = (P) => empreinte([P.racine, P.d.espace, P.d.sequence, P.d.sortie]);
const etatFichier = (m, st) => empreinte([m.id, m.chemin, m.duree, m.fps, st.size, st.mtimeMs]);
const indexPublic = (p) => {
  const {reference, media, nom, entree, sortie, role, texte, image, motif, origine, alerte, etat} = p;
  return {reference, media, nom, entree, sortie, role, jour:p.jour, ...(texte ? {texte} : {}), ...(image ? {image} : {}), motif, origine, alerte, etat,
    son: !!(p.paroles || p.ambiance)};
};

async function fichierJson(dossier, nom) {
  try { return JSON.parse(await fs.promises.readFile(path.join(dossier, nom + '.json'), 'utf8')); }
  catch { return null; }
}

async function sources(P, m, notes, perception) {
  if (!/^M\d+$/.test(m.id) || !Number.isFinite(m.duree) || m.duree < .32 || !m.chemin || m.etat === 'erreur') return null;
  let st;
  try { st = await fs.promises.stat(m.chemin); } catch { return null; }
  if (!st.isFile()) return null;
  const dossier = path.join(P.cache, 'medias', m.id);
  const [texte, gemini, analyse, etiquettes, ia] = await Promise.all(['mots','gemini','analyse','etiquettes','ia'].map(n => fichierJson(dossier,n)));
  let locaux = [];
  if (perception.actif) {
    try { locaux = reperesLocaux(m.chemin, perception.nom); } catch { /* rush déplacé ou observation incomplète */ }
  }
  return {mots: motsAvecTemps(texte?.mots), index: gemini?.index, analyse, locaux, etiquettes: etiquettes?.etiquettes, ia, note: notes?.[m.id]?.notes, etat: etatFichier(m,st)};
}

function mettreEnMemoire(P, catalogue) {
  const table = caches.get(P) || new Map();
  caches.set(P, table);
  const reference = empreinte([catalogue.video, catalogue.mode, catalogue.duree, catalogue.passages, catalogue.proposes, [...catalogue.fichiers]]);
  table.delete(reference);
  table.set(reference, {...catalogue, recu: Date.now()});
  while (table.size > 6) table.delete(table.keys().next().value);
  return reference;
}

function retrouver(P, reference) {
  const c = caches.get(P)?.get(reference);
  if (!c || c.video !== empreinteVideo(P) || Date.now() - c.recu > 45 * 60 * 1000) throw new Error('Cette sélection a expiré ou la vidéo a changé. Relance le dérushage.');
  return c;
}

function page(c, reference, {debut, limite, filtre}) {
  const groupe = filtre === 'tous' ? c.passages : c.passages.filter(p => filtre === 'alerte' ? p.alerte.length : p.role === filtre);
  const extraits = groupe.slice(debut, debut + limite);
  const plans = c.proposes.map(r => c.parId.get(r));
  const images = plans.reduce((s,p) => s + versImage(longueur(p), c.fps), 0);
  return {reference, sequence: c.sequence, bilan: c.bilan, limites: c.limites,
    premiere_coupe: {mode: c.mode, cible_s: c.duree, duree_s: arrondi(images / c.fps, 3),
      plans: plans.map(indexPublic), accroches: comparerDebuts(plans, c.mode)},
    filtre, passages: extraits.map(indexPublic), total: groupe.length,
    suivant: debut + limite < groupe.length ? debut + limite : null};
}

/** La même analyse alimente la fenêtre et la porte MCP. Les pages suivantes réutilisent le même instantané. */
// Une coupe courte ne peut pas raconter un film. Garder des portes d’entrée
// réparties sur chaque prise, avant la sélection des 2 500 meilleurs passages.
// Les secondes sont celles du fichier source, même après un changement de jour.
function parcoursDuRush(m, pistes, nombre) {
  const n = Math.min(nombre, Math.max(1, Math.ceil(m.duree / 120)));
  const plages = Array.from({length:n}, (_,i)=>({
    de:arrondi(i*m.duree/n,2), a:arrondi((i+1)*m.duree/n,2), reperes:[],
  }));
  for (const p of pistes) {
    const plage = plages[Math.min(n-1, Math.floor(p.entree*n/m.duree))];
    if (!plage || p.fragile || plage.reperes.length >= 2 || plage.reperes.some(x=>accord(x,p))) continue;
    const {entree,sortie,role,texte,image} = indexPublic(p);
    plage.reperes.push({entree,sortie,role,texte,image});
  }
  return {media:m.id, jour:dateDuRush(m), duree_s:m.duree, plages};
}

export async function analyserRushes(P, demande = {}, {parcours = null} = {}) {
  const options = parametres(demande, P.d);
  if (demande.reference !== undefined) {
    const c = retrouver(P, demande.reference);
    return page(c, demande.reference, options);
  }
  const video = empreinteVideo(P), {sequence, sortie} = P.d;
  const choisis = options.medias ? new Set(options.medias) : null;
  const disponibles = P.d.medias.filter(m => !choisis || choisis.has(m.id));
  const rushes = disponibles.filter(m => rushDuProjet(P.d,m));
  const jours = new Map();
  for (const m of rushes) jours.set(dateDuRush(m), (jours.get(dateDuRush(m)) || 0) + 1);
  const videos = options.jours.length ? rushes.filter(m => options.jours.includes(dateDuRush(m))) : rushes;
  const lot = videos.slice(0, MAX_MEDIAS);
  const bilan = {videos: videos.length, examinees: 0, duree_s: 0, avec_paroles: 0, avec_description: 0, avec_mesures: 0,
    transcriptions_manquantes: 0, en_preparation: 0, indisponibles: 0, autres_medias: disponibles.length - rushes.length,
    alertes: 0, reactions: 0, paroles: 0, illustrations: 0, jours: [...jours].sort().map(([jour, nombre]) => ({jour, nombre}))};
  const limites = [], fichiers = new Map(), parMedia = new Map();
  for (const it of [...P.d.montage,...P.d.superpositions]) {
    if (!it.media) continue;
    if (!parMedia.has(it.media)) parMedia.set(it.media, []);
    parMedia.get(it.media).push(it);
  }
  const perception = etatPerception();
  const notes = await fichierJson(path.join(P.cache,'porte'), 'notes');
  const normalise = simple(options.sujet);
  const objectif = termes([P.d.titre, P.d.brief?.objectif, P.d.brief?.ton].map(x => court(x,500)).join(' ')).filter(t => t.length >= 4 || /^\d+$/.test(t));
  const contexteVoix = motsDeRecit(P.d.superpositions.filter(x=>x.voix_off && x.son?.actif!==false).map(s=>court(s.titre)).join(' '));
  const cleTitre = motsDeRecit(court(P.d.titre));
  const titresPlans = motsDeRecit(P.d.montage.filter(x=>x.type==='plan' && x.son?.actif!==false).map(s=>court(s.titre)).join(' '));
  const motsCles = termes(options.sujet);
  if (normalise && !motsCles.length) motsCles.push(normalise);
  const groupes = [];
  // Quatre lectures en parallèle, pour laisser le serveur répondre à la fenêtre entre deux lots.
  for (let k = 0; k < lot.length; k += 4) {
    const groupe = lot.slice(k,k+4);
    const lectures = await Promise.all(groupe.map(m => sources(P, m, notes, perception)));
    for (const [j, m] of groupe.entries()) {
      if (m.etat && !['pret','erreur'].includes(m.etat)) bilan.en_preparation++;
      const f = lectures[j];
      if (!f) { bilan.indisponibles++; continue; }
      fichiers.set(m.id, f.etat);
      bilan.examinees++;
      bilan.duree_s += m.duree;
      if (m.audio && !Array.isArray(f.mots)) bilan.transcriptions_manquantes++;
      if (f.index || f.locaux.length || f.ia?.resume || f.note) bilan.avec_description++;
      if (m.mesures || f.analyse) bilan.avec_mesures++;
      if (defaut(m).length) bilan.alertes++;
      if (liste(f.mots).some(w => w?.t && !w.ev) || liste(f.index?.repliques).length) bilan.avec_paroles++;
      const pistes = repererPassages(m, f, {utilises: parMedia.get(m.id) ?? [], ordre:k+j, objectif, contexteVoix, cleTitre, titresPlans, motsCles, fps:sortie.fps});
      groupes.push(pistes.sort(parInteret));
      if (parcours) parcours.push(parcoursDuRush(m,pistes,Math.min(90,Math.floor(1000/lot.length))));
    }
    if (video !== empreinteVideo(P)) throw new Error('La vidéo ouverte a changé pendant le dérushage.');
  }
  // Les bandes très longues n'empêchent pas les derniers rushes d'entrer dans la sélection.
  const passages = [];
  for (let i=0; passages.length < MAX_PASSAGES; i++) {
    const avant = passages.length;
    for (const g of groupes) if (g[i] && passages.length < MAX_PASSAGES) passages.push(g[i]);
    if (avant === passages.length) break;
  }
  passages.sort(parInteret);
  const plans = choisir(passages,options,sortie.fps,limites);
  bilan.duree_s = arrondi(bilan.duree_s, 2);
  for (const p of passages) bilan[p.role === 'reaction' ? 'reactions' : p.paroles ? 'paroles' : 'illustrations']++;
  if (videos.length > MAX_MEDIAS) limites.push('Les 500 premières vidéos sont examinées. Choisis un lot pour atteindre les autres.');
  if (groupes.reduce((s,g)=>s+g.length,0)>MAX_PASSAGES) limites.push('Les 2 500 passages les mieux classés par rush sont proposés. Précise le sujet pour affiner.');
  if (bilan.indisponibles) limites.push('Certains fichiers sont absents, en erreur ou trop courts.');
  if (bilan.transcriptions_manquantes) limites.push('Des rushes avec son attendent une transcription. Relance le dérushage quand elle sera prête.');
  if (!plans.length) limites.push(!videos.length ? 'Importe une vidéo pour préparer une coupe.'
    : !passages.length ? 'Aucun extrait pour cette recherche. Essaie un autre mot ou une autre sélection.'
      : options.mode !== 'visuel' && !passages.some(x => x.paroles) ? 'Pas de réplique exploitable. Essaie la sélection visuelle.' : 'Allonge la durée ou choisis des passages à la main.');
  if (plans.some(p => p.origine === 'technique' || p.origine === 'etiquette')) limites.push('Certains plans reposent sur des repères techniques. Regarde-les avant de valider.');
  const c = {video, sequence, fichiers, fps:sortie.fps, mode:options.mode, duree:options.duree, passages, bilan, limites,
    proposes:plans.map(p => p.reference), parId:new Map(passages.map(p => [p.reference,p]))};
  const reference = mettreEnMemoire(P, c);
  return page(c,reference,options);
}

/** Une sélection courte pour le monteur, limitée aux vidéos présentes dans son dossier.
 * Les images d'illustration et les réactions non utilisées passent aussi quand il y a déjà une coupe. */
export async function selectionPourMontage(P, sources, duree, {avecReference=false}={}) {
  const ids = new Set(liste(sources).filter(m => m?.type === 'video').map(m => m.id));
  const rushes = P.d.medias.filter(m=>rushDuProjet(P.d,m));
  const disponibles = rushes.filter(m => ids.has(m.id));
  if (!disponibles.length) return null;
  const parcours = P.d.mode === 'longue' ? [] : null;
  const medias = (parcours ? echantillonReparti(disponibles,MAX_MEDIAS) : disponibles.slice(0,MAX_MEDIAS)).map(m => m.id);
  const r = await analyserRushes(P,{limite:1,duree:parcours ? 30 : Math.min(300,Math.max(5,duree || 45)),...(medias.length < rushes.length ? {medias} : {})},{parcours});
  if (parcours && disponibles.length > medias.length) r.limites.push('L’index porte sur '+medias.length+' rushes répartis sur les '+disponibles.length+' disponibles. Vérifie aussi les autres prises du dossier.');
  const c = retrouver(P,r.reference);
  function listeCourte(test, nombre) {
    const vus = new Set(), extraits = [];
    for (const p of c.passages) {
      if (p.fragile || vus.has(p.media) || !test(p)) continue;
      vus.add(p.media);
      extraits.push(indexPublic(p));
      if (extraits.length === nombre) break;
    }
    return extraits;
  }
  return {...(avecReference?{reference:r.reference}:{}),sequence:r.sequence, bilan:r.bilan, limites:r.limites,
    ...(parcours ? {film:{duree_visee_s:duree || null, parcours, usage:'Temps dans chaque rush. Repères à vérifier sur la prise entière. La première coupe est un essai d’ouverture de 30 secondes seulement.'}} : {}),
    premiere_coupe:r.premiere_coupe,
    reactions_a_ecouter:listeCourte(p => p.role==='reaction' && p.etat!=='utilise',12),
    illustrations_a_regarder:listeCourte(p => !p.paroles && p.origine!=='technique',12)};
}

/** Résout uniquement les identifiants de la proposition. Les chemins, les durées et les titres ne viennent pas du client. */
export function extraitsConfirmes(P, {reference, passages}) {
  const c = retrouver(P, reference);
  const choix = passages === undefined ? c.proposes : passages;
  if (!Array.isArray(choix) || !choix.length || choix.length > MAX_PLANS || choix.length !== new Set(choix).size) throw new Error('Choisis de 1 à 80 passages différents.');
  const extraits = [], verifies = new Set();
  for (const id of choix) {
    const p = c.parId.get(id);
    if (!p) throw new Error('Ce passage n’appartient pas à la sélection. Relance le dérushage.');
    if (extraits.some(x => x.media === p.media && accord(x,p))) throw new Error('Deux extraits du même rush se recouvrent. Garde une seule des prises.');
    if (!verifies.has(p.media)) {
      const m = P.media(p.media);
      let st;
      try { if (m?.chemin) st = fs.statSync(m.chemin); } catch { /* média manquant */ }
      if (!st?.isFile() || !rushDuProjet(P.d,m) || etatFichier(m,st) !== c.fichiers.get(p.media)) throw new Error('Un fichier a été déplacé ou modifié. Relance le dérushage.');
      verifies.add(p.media);
    }
    extraits.push(indexPublic(p));
  }
  return extraits;
}

// Une demande groupée concerne exclusivement les débuts proposés et écoutables.
// Les lignes de la timeline utilisateur ne peuvent pas se glisser dans un autre ordre.
export function debutsConfirmes(P, reference, extraits) {
  const c = retrouver(P, reference);
  const debuts = comparerDebuts(c.proposes.map(r => c.parId.get(r)), c.mode);
  const retenu = debuts.find(p => p.passages.length === extraits.length &&
    p.passages.every((r,i) => r === extraits[i].reference));
  if (!retenu) throw new Error('Choisis un des débuts proposés pour créer les variantes ensemble.');
  const index = new Map(extraits.map(p => [p.reference, p]));
  return debuts.map(p => ({variante:p.variante, angle:p.angle, ouvrir:p === retenu,
    extraits:p === retenu ? extraits : p.passages.map(r => index.get(r))}));
}

/** Une illustration doit venir du lot effectivement dérushé et son fichier doit toujours correspondre. */
export function illustrationsPossibles(P, reference) {
  const c=retrouver(P,reference);
  const prises=[];
  for (const x of P.d.montage) {
    if (x.type!=='plan' || !c.fichiers.has(x.media) || !x.titre || x.envers || (x.vitesse && x.vitesse!==1)) continue;
    if (!(x.sortie-x.entree>=.8)) continue;
    prises.push({media:x.media,entree:x.entree,sortie:x.sortie,image:court(x.titre),origine:'montage'});
  }
  for (const p of c.passages) {
    if (p.role!=='illustration' || !p.image || !['analyse','local','regard','etiquette'].includes(p.origine) || p.fragile) continue;
    prises.push(indexPublic(p));
  }
  const statuts=new Map();
  return prises.flatMap(p=>{
    const m=P.media(p.media);
    if(!m || p.entree<0 || p.sortie>m.duree || p.sortie-p.entree<.8) return [];
    if(!statuts.has(m.id)) {
      try {statuts.set(m.id,etatFichier(m,fs.statSync(m.chemin))===c.fichiers.get(m.id));}
      catch {statuts.set(m.id,false);}
    }
    return statuts.get(m.id) ? [{...p,jour:dateDuRush(m),cles:motsDeRecit(p.image)}] : [];
  });
}
