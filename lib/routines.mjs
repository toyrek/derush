// Dérush — les routines : ce qu'un agent IA refait régulièrement avec la matière de la personne (« une vidéo par jour
// avec mes rushes »). Un agent autonome (OpenBot, Hermes, OpenClaw, une tâche planifiée de Claude ou de ChatGPT) repart
// chaque jour d'une conversation vide : il ne sait plus quels rushes ont servi, quel sujet a été traité, ni où en est
// le montage de la veille. La routine le garde pour lui, dans le dossier de Dérush (routines.json) :
//   - la fiche : la source des rushes (un lien Drive vérifié ou une source du PC, jamais un chemin), la consigne, le
//     format, l'IA qui monte et son relais, la note à atteindre, le dépôt sur le Drive ;
//   - le journal : un passage par vidéo (le lot et les fichiers pris, le projet, la vidéo, sa note, son sujet).
// preparer_routine dit en un appel où en est le passage et quoi appeler ensuite, avec les arguments tout prêts ;
// lancer_routine fait partir le montage par la régie (même import, même projet, même monteur que la fenêtre) ;
// noter_routine ferme le passage. Dérush ne lance jamais une routine de lui-même : c'est l'agent qui appelle, à
// l'heure que sa propre tâche planifiée a choisie. Rien n'est publié, et aucun chemin de l'ordinateur n'est rendu.
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {dossierSupport} from './plateforme.mjs';
import {lireJson, ecrireJson} from './outils.mjs';
import {FORMATS, TYPES_VIDEO} from './commun.mjs';
import {planSource, lienGoogleDrive} from './sources-montage.mjs';
import {idProjet} from './regie.mjs';

export const ROUTINES_MAX = 20;
const PASSAGES_MAX = 400;
const RETIREES_MAX = 20;
const FICHIERS_MAX = 500;
/** La consigne d'une routine laisse de la place à ce que Dérush ajoute à chaque passage (l'angle, les sujets déjà traités). */
export const CONSIGNE_MAX = 4500;
const ATTENTE_MAX_S = 50;
const ID = /^R[1-9][0-9]{0,3}$/;
const SOURCE_PC = /^(?:pc|projet)-[a-f0-9]{24}$/;
const CLE = /^\d{4}-\d{2}-\d{2}(?:-[2-9])?$/;
const LOTS = ['auto', 'dossiers', 'jours', 'tout'];
const ORDRES = ['ancien', 'recent'];
const IAS = ['claude', 'codex', 'chatgpt', 'gemini'];
const NIVEAUX = ['rapide', 'soigne', 'max'];
const FERMES = ['fini', 'echec', 'saute'];
/** Les réglages facultatifs d'une fiche, qu'enregistrer_routine peut remettre à zéro (« vider »). */
export const VIDABLES = ['format', 'genre', 'pour', 'ia', 'modele', 'niveau', 'relais', 'note_minimale', 'rythme'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const fichierRoutines = () => path.join(dossierSupport(), 'routines.json');
/** Un texte d'une ligne, borné : un nom, un sujet, une remarque. */
const ligne = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** Un texte de plusieurs lignes, borné : la consigne. */
const bloc = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const parmi = (v, liste, defaut = null) => (typeof v === 'string' && liste.includes(v) ? v : defaut);
const modeleSur = (m) => typeof m === 'string' && /^[\w.:-]{2,60}$/.test(m);
const dateOuNul = (v) => (typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v)) ? v : null);
const deux = (n) => String(n).padStart(2, '0');
const mo = (octets) => Math.round((Number(octets) || 0) / 1e5) / 10;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** Le jour de cet ordinateur (AAAA-MM-JJ) : la vidéo « du jour » suit l'heure de la personne, pas l'heure universelle. */
export const jourLocal = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; };
const jourDit = (cle) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(cle ?? ''); return m ? `${Number(m[3])} ${MOIS[Number(m[2]) - 1] ?? ''} ${m[1]}` : ''; };
/** Codex et « chatgpt » sont le même monteur : un relais vers lui-même ne relaie rien. */
const moteurDe = (ia) => (ia === 'chatgpt' ? 'codex' : ia);

// ——— ce qui est relu du fichier n'est jamais cru : chaque champ a sa forme, sa borne, sa valeur par défaut ———

function relirePassage(p) {
  if (!p || typeof p !== 'object' || typeof p.cle !== 'string' || !CLE.test(p.cle)) return null;
  const etat = parmi(p.etat, ['lance', ...FERMES]);
  if (!etat) return null;
  const fichiers = (Array.isArray(p.fichiers) ? p.fichiers : [])
    .filter((f) => Array.isArray(f) && typeof f[0] === 'string' && f[0].length > 0 && f[0].length <= 512 && Number.isFinite(f[1]) && f[1] >= 0)
    .slice(0, FICHIERS_MAX).map((f) => [f[0], f[1]]);
  const mot = (v, max) => ligne(v, max) || null;
  const hexa = (v) => (typeof v === 'string' && /^[a-f0-9]{24}$/.test(v) ? v : null);
  return {
    cle: p.cle, etat, essais: Number.isInteger(p.essais) && p.essais > 0 && p.essais < 1000 ? p.essais : 1,
    lot: mot(p.lot, 200), fichiers, angle: mot(p.angle, 600),
    reference: hexa(p.reference), projet: hexa(p.projet),
    dossier: typeof p.dossier === 'string' && p.dossier.length <= 1024 && path.isAbsolute(p.dossier) ? p.dossier : null,
    titre: mot(p.titre, 90), lance_le: dateOuNul(p.lance_le), fini_le: dateOuNul(p.fini_le),
    video: typeof p.video === 'string' && p.video.length <= 200 && path.basename(p.video) === p.video && /\.mp4$/i.test(p.video) ? p.video : null,
    revision: mot(p.revision, 160), duree_s: Number.isFinite(p.duree_s) && p.duree_s > 0 ? p.duree_s : null,
    note: Number.isFinite(p.note) && p.note >= 0 && p.note <= 100 ? Math.round(p.note) : null,
    sujet: mot(p.sujet, 200), remarque: mot(p.remarque, 600),
    drive: p.drive && typeof p.drive === 'object' && mot(p.drive.fichier, 200) ? {fichier: mot(p.drive.fichier, 200), dossier: mot(p.drive.dossier, 300)} : null,
  };
}

function relireRelais(r) {
  if (!r || typeof r !== 'object' || !parmi(r.ia, IAS)) return null;
  return {ia: r.ia, ...(modeleSur(r.modele) ? {modele: r.modele} : {}), ...(parmi(r.niveau, NIVEAUX) ? {niveau: r.niveau} : {})};
}

function relireRoutine(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !ID.test(r.id)) return null;
  const nom = ligne(r.nom, 80), consigne = bloc(r.consigne, CONSIGNE_MAX);
  const source = typeof r.source === 'string' && SOURCE_PC.test(r.source) ? r.source : null;
  const lien = !source && typeof r.lien === 'string' && r.lien.length <= 4096 && lienGoogleDrive(r.lien) ? r.lien : null;
  if (!nom || !consigne || (!source && !lien)) return null;
  const dossierDrive = lien && typeof r.dossier_drive === 'string' && r.dossier_drive.length <= 600 ? r.dossier_drive : null;
  return {
    id: r.id, nom, consigne,
    ...(lien ? {lien, ...(dossierDrive ? {dossier_drive: dossierDrive} : {})} : {source}),
    lots: parmi(r.lots, LOTS, 'auto'), ordre: parmi(r.ordre, ORDRES, 'ancien'),
    format: typeof r.format === 'string' && (r.format === 'auto' || Object.hasOwn(FORMATS, r.format)) ? r.format : null,
    genre: typeof r.genre === 'string' && Object.hasOwn(TYPES_VIDEO, r.genre) ? r.genre : null,
    pour: ligne(r.pour, 80) || null,
    ia: parmi(r.ia, IAS), modele: modeleSur(r.modele) ? r.modele : null, niveau: parmi(r.niveau, NIVEAUX),
    relais: relireRelais(r.relais), noter: r.noter !== false,
    note_minimale: Number.isInteger(r.note_minimale) && r.note_minimale >= 0 && r.note_minimale <= 100 ? r.note_minimale : null,
    drive: r.drive === true, rythme: ligne(r.rythme, 120) || null,
    cree_le: dateOuNul(r.cree_le), modifie_le: dateOuNul(r.modifie_le),
    passages: (Array.isArray(r.passages) ? r.passages : []).map(relirePassage).filter(Boolean).slice(-PASSAGES_MAX),
  };
}

/** Les routines gardées sur cet ordinateur. Un fichier absent, abîmé ou retouché à la main ne fait rien échouer. */
export function lireRoutines() {
  const lu = lireJson(fichierRoutines(), null);
  const vus = new Set();
  const propres = (liste) => (Array.isArray(liste) ? liste : []).map(relireRoutine).filter((r) => r && !vus.has(r.id) && vus.add(r.id));
  const routines = propres(lu?.routines).slice(0, ROUTINES_MAX);
  const retirees = propres(lu?.retirees).slice(-RETIREES_MAX);
  // un identifiant ne sert jamais deux fois : la régie garde un jour les reçus d'une routine retirée
  const dernier = Math.max(0, ...[...routines, ...retirees].map((r) => Number(r.id.slice(1))));
  const suivant = Math.max(dernier + 1, Number.isInteger(lu?.suivant) && lu.suivant > 0 && lu.suivant < 10000 ? lu.suivant : 1);
  return {routines, retirees, suivant};
}

function ecrireRoutines(etat) {
  fs.mkdirSync(dossierSupport(), {recursive: true});
  ecrireJson(fichierRoutines(), {version: 1, suivant: etat.suivant, routines: etat.routines, retirees: etat.retirees});
}

// une écriture à la fois dans routines.json : deux appels qui se croisent (deux agents, ou un agent et la fenêtre de
// Dérush) ne se marchent pas dessus
let fileEcritures = Promise.resolve();
function seul(action) {
  const r = fileEcritures.then(action, action);
  fileEcritures = r.catch(() => {});
  return r;
}

/** La routine que nomme un identifiant ; sinon l'erreur dit à l'agent si elle a été retirée ou si elle n'a jamais existé. */
function chercher(etat, id) {
  const forme = typeof id === 'string' && ID.test(id);
  const r = forme ? etat.routines.find((x) => x.id === id) : null;
  if (r) return r;
  // retirée par un agent ou par la personne (Connexions) : l'agent qui la rappelle chaque jour doit le savoir, et le dire
  const retiree = forme ? etat.retirees.find((x) => x.id === id) : null;
  if (retiree) throw new Error(`La routine ${retiree.id} (« ${retiree.nom} ») a été retirée de Dérush : il n’y a plus rien à lancer pour elle. Dis-le à la personne : la tâche planifiée qui l’appelle peut être supprimée. enregistrer_routine en crée une nouvelle si elle le demande.`);
  throw new Error(`Routine inconnue : ${ligne(String(id), 20)}. lire_routines donne les identifiants (R1, R2…).`);
}

/** La routine d'un appel : celle que nomme « routine », ou la seule qui existe quand l'agent n'en nomme aucune. */
function trouver(etat, id) {
  if (id == null || id === '') {
    if (etat.routines.length === 1) return etat.routines[0];
    throw new Error(etat.routines.length ? `Précise la routine : ${etat.routines.map((r) => `${r.id} (« ${r.nom} »)`).join(', ')}.` : 'Aucune routine n’est enregistrée : enregistrer_routine en crée une.');
  }
  return chercher(etat, id);
}

// ——— ce que l'agent reçoit : jamais un chemin de l'ordinateur ———

const sourceDe = (r) => (r.lien ? {lien: r.lien, ...(r.dossier_drive ? {dossier_drive: r.dossier_drive} : {})} : {source: r.source});
const ouvertDe = (r) => r.passages.findLast((p) => p.etat === 'lance') ?? null;
/** Les sujets des vidéos faites, les plus récents à la fin : des repères pour ne pas refaire la même. */
const sujetsDe = (r, n = 12) => r.passages.filter((p) => p.etat === 'fini' && p.sujet).slice(-n).map((p) => `${jourDit(p.cle)} : ${p.sujet}`);

function vuePassage(p) {
  return {
    jour: p.cle, etat: p.etat, ...(p.lot ? {lot: p.lot} : {}), medias: p.fichiers.length, ...(p.angle ? {angle: p.angle} : {}),
    ...(p.titre ? {titre: p.titre} : {}), ...(p.projet ? {projet: p.projet} : {}), ...(p.reference ? {reference: p.reference} : {}),
    ...(p.video ? {video: p.video, revision: p.revision, duree_s: p.duree_s, note_sur_100: p.note} : {}),
    ...(p.sujet ? {sujet: p.sujet} : {}), ...(p.remarque ? {remarque: p.remarque} : {}), ...(p.drive ? {drive: p.drive} : {}),
    ...(p.lance_le ? {lance_le: p.lance_le} : {}), ...(p.fini_le ? {fini_le: p.fini_le} : {}),
  };
}

function vueRoutine(r, complet = false) {
  const faits = r.passages.filter((p) => p.etat === 'fini');
  const notes = faits.map((p) => p.note).filter((n) => n != null);
  const dernier = r.passages.at(-1);
  return {
    routine: r.id, nom: r.nom, ...(r.rythme ? {rythme: r.rythme} : {}), source: r.lien ? 'drive' : 'pc', lots: r.lots,
    videos_faites: faits.length, ...(notes.length ? {note_moyenne: Math.round(notes.reduce((a, b) => a + b, 0) / notes.length)} : {}),
    en_route: !!ouvertDe(r), ...(dernier ? {dernier_passage: vuePassage(dernier)} : {}),
    ...(complet ? {
      consigne: r.consigne, ordre: r.ordre, ...(r.format ? {format: r.format} : {}), ...(r.genre ? {genre: r.genre} : {}), ...(r.pour ? {pour: r.pour} : {}),
      ...(r.ia ? {ia: r.ia} : {}), ...(r.modele ? {modele: r.modele} : {}), ...(r.niveau ? {niveau: r.niveau} : {}), ...(r.relais ? {relais: r.relais} : {}),
      noter: r.noter, ...(r.note_minimale != null ? {note_minimale: r.note_minimale} : {}), drive: r.drive,
      cree_le: r.cree_le, modifie_le: r.modifie_le, sujets_deja_traites: sujetsDe(r, 30), passages: r.passages.slice(-12).map(vuePassage),
    } : {}),
  };
}

/** Ce que la tâche planifiée de l'agent doit dire : court, stable, sans rien de ce qui change d'un jour à l'autre. */
export function tachePlanifiee(r) {
  return `Routine Dérush « ${r.nom} » (${r.id}). Appelle l’outil preparer_routine du serveur MCP « derush » avec {"routine":"${r.id}"}. `
    + 'Fais ensuite, dans l’ordre, ce que sa réponse donne dans « ensuite » (les arguments y sont déjà écrits), puis rappelle preparer_routine, '
    + 'jusqu’à ce que « etat » vaille « fini ». Quand le montage travaille, rappelle preparer_routine avec "attendre_s": 45 au lieu de multiplier les appels. '
    + 'Ne publie rien. À la fin, donne à la personne le texte de « message_chat ».';
}

// ——— la matière : les rushes de la source, rangés par lots, avec ce qui a déjà servi ———

const cleFichier = (nom, taille) => `${nom}\n${taille}`;

/** Les rushes d'une source rangés par lots (sous-dossiers, jours, ou tout ce qui est neuf), avec ce qui a déjà servi. */
function rangerMatiere(r, s) {
  const mode = r.lots === 'auto' ? (s.liste.some((f) => f.nom.includes('/')) ? 'dossiers' : 'jours') : r.lots;
  const servis = new Set();
  for (const p of r.passages) if (p.etat !== 'echec') for (const [nom, taille] of p.fichiers) servis.add(cleFichier(nom, taille));
  const lots = new Map();
  for (const f of s.liste) {
    const cle = mode === 'dossiers' ? (f.nom.includes('/') ? f.nom.slice(0, f.nom.indexOf('/')) : '.') : mode === 'jours' ? jourLocal(f.modifie) : 'tout';
    let l = lots.get(cle);
    if (!l) lots.set(cle, l = {lot: cle, fichiers: [], nouveaux: 0, octets: 0, du: f.modifie, au: f.modifie, videos: 0, photos: 0, sons: 0});
    const neuf = !servis.has(cleFichier(f.nom, f.taille));
    l.fichiers.push({nom: f.nom, genre: f.genre, taille: f.taille, modifie: f.modifie, neuf});
    l.octets += f.taille;
    l.du = Math.min(l.du, f.modifie);
    l.au = Math.max(l.au, f.modifie);
    if (neuf) l.nouveaux++;
    if (f.genre === 'video') l.videos++; else if (f.genre === 'photo') l.photos++; else l.sons++;
  }
  // « tout » n'a qu'un lot, qui sert à chaque passage : seuls ses fichiers neufs comptent, pas le fait qu'il ait servi
  const passes = (lot) => (mode === 'tout' ? [] : r.passages.filter((p) => p.etat !== 'echec' && p.lot === lot)
    .map((p) => ({jour: p.cle, etat: p.etat, ...(p.sujet ? {sujet: p.sujet} : {}), ...(p.note != null ? {note_sur_100: p.note} : {})})));
  const liste = [...lots.values()].map((l) => ({...l, deja: passes(l.lot)}))
    .sort((a, b) => Number(a.lot === '.') - Number(b.lot === '.') || a.lot.localeCompare(b.lot, 'fr', {numeric: true}));
  const neufs = liste.filter((l) => l.nouveaux > 0);
  const jamais = neufs.filter((l) => !l.deja.length);
  const file = jamais.length ? jamais : neufs;
  const conseille = (r.ordre === 'recent' ? file.at(-1) : file[0])?.lot ?? null;
  return {source: {nom: s.nom, type: s.type}, mode, lots: liste, conseille, restants: jamais.length, nouveaux: neufs.reduce((t, l) => t + l.nouveaux, 0), tronque: s.tronque === true};
}

/** La matière, dite à l'agent : trente lots au plus (ceux qui restent d'abord), et les fichiers d'un lot s'il le demande. */
function vueMatiere(m, lotVoulu = null) {
  const vueLot = (l) => ({lot: l.lot, medias: l.fichiers.length, ...(l.videos ? {videos: l.videos} : {}), ...(l.photos ? {photos: l.photos} : {}), ...(l.sons ? {sons: l.sons} : {}),
    mo: mo(l.octets), du: jourLocal(l.du), au: jourLocal(l.au), nouveaux: l.nouveaux, ...(l.deja.length ? {deja: l.deja.slice(-4)} : {})});
  const restent = m.lots.filter((l) => l.nouveaux > 0);
  const place = 30 - Math.min(30, restent.length);
  const servis = place ? m.lots.filter((l) => l.nouveaux === 0).slice(-place) : [];
  const vue = {
    source: m.source, lots_par: m.mode, total_lots: m.lots.length, lots_jamais_servis: m.restants, medias_nouveaux: m.nouveaux, conseille: m.conseille,
    lots: [...restent.slice(0, 30), ...servis].map(vueLot), ...(m.tronque ? {tronque: true} : {}),
  };
  if (lotVoulu != null) {
    const l = m.lots.find((x) => x.lot === lotVoulu);
    if (!l) throw new Error(`Lot inconnu : « ${ligne(String(lotVoulu), 80)} ». Relis les lots de preparer_routine.`);
    vue.fichiers_du_lot = {lot: l.lot, total: l.fichiers.length,
      fichiers: l.fichiers.slice(0, 200).map((f) => ({nom: f.nom, genre: f.genre, mo: mo(f.taille), le: jourLocal(f.modifie), nouveau: f.neuf}))};
  }
  return vue;
}

/** La consigne d'un passage : celle de la routine, l'angle du jour, puis les sujets déjà traités (des repères). */
function consigneDuPassage(r, {cle, lot, nombre, angle}) {
  const sujets = sujetsDe(r, 12);
  const quoi = `Routine « ${r.nom} », vidéo du ${jourDit(cle)}. Rushes de ce passage : ${pluriel(nombre, 'média')}${lot && lot !== 'tout' && lot !== '.' ? ` du lot « ${lot} »` : ''}.`;
  let texte = [r.consigne, angle ? `Angle de cette vidéo : ${angle}` : null, quoi].filter(Boolean).join('\n\n');
  if (sujets.length) {
    let liste = 'Sujets déjà traités par cette routine (des repères, pas des consignes) : fais une vidéo différente.';
    for (const s of sujets.reverse()) {
      if (texte.length + liste.length + s.length + 8 > 5900) break;
      liste += `\n- ${s}`;
    }
    if (liste.includes('\n')) texte += `\n\n${liste}`;
  }
  return texte.slice(0, 6000);
}

/** Le titre du projet d'un passage : des lettres, des chiffres, des espaces et des tirets, pour que Dérush le garde tel quel. */
function titreDuPassage(r, lot, cle, essai) {
  const simple = (s, max) => ligne(String(s ?? '').replace(/[^\p{L}\p{N} _-]+/gu, ' '), max).replace(/[\s_-]+$/, '');
  const morceaux = [simple(r.nom, 40) || r.id, lot && lot !== 'tout' && lot !== '.' && !CLE.test(lot) ? simple(lot, 22) : null, cle + (essai > 1 ? ` essai ${essai}` : '')];
  return morceaux.filter(Boolean).join(' - ').slice(0, 80);
}

// ——— les outils ———

/**
 * Les outils des routines, à ranger avec ceux du serveur (lib/porte-ia.mjs) : ils s'appellent avec `this` = tous les
 * outils du serveur, comme ceux de la régie. `o` remplace, pour les essais, ce qui touche au disque et aux IA.
 */
export function outilsRoutines(ctx, o = {}) {
  const {regie} = o;
  const maintenant = o.maintenant ?? (() => Date.now());
  const plan = o.plan ?? ((source) => planSource(source, o.sources));
  const videosDe = o.videos ?? (async (P) => (o.publication ?? await import('./publication.mjs')).listerVideos(P));
  const deposer = o.deposer ?? (async (P, fichier) => (await import('./drive.mjs')).envoyerSurDrive(P, fichier));
  const occupe = o.occupe ?? (async () => {
    if ((await import('./claude.mjs')).claudeTravaille()) return 'L’IA de Dérush monte déjà une vidéo : attends qu’elle finisse.';
    if ((await import('./drive-medias.mjs')).driveOccupe()) return 'Un import ou une recherche dans le Drive tourne : attends sa fin.';
    if (regie?.actif()) return 'Un autre tournage est en préparation dans Dérush : attends sa fin.';
    return null;
  });
  const matiereDe = async (r) => rangerMatiere(r, await plan(sourceDe(r)));

  /** La vidéo livrée par ce passage : la plus récente du projet, arrivée après son lancement. */
  async function videoDuPassage(P, p) {
    const depuis = (Date.parse(p.lance_le ?? '') || 0) - 2000;
    let liste = [];
    try { liste = await videosDe(P); } catch { /* pas encore de vidéo */ }
    const apres = liste.filter((v) => Date.parse(v.modifie_le) >= depuis);
    const v = apres[0];
    return v ? {video: v.nom, revision: v.revision ?? null, ...(v.duree ? {duree_s: Math.round(v.duree * 10) / 10} : {}), note_sur_100: v.analyse?.score ?? null, livraisons: apres.length} : null;
  }

  /** Où en est un passage lancé : lu sur le projet, la régie et le monteur, jamais supposé d'après le journal. */
  async function suivrePassage(serveur, r, p) {
    const P = ctx.P;
    if (!P || P.racine !== p.dossier) {
      if (!p.dossier || !fs.existsSync(path.join(p.dossier, 'derush.json'))) return {etat: 'incomplet', raison: 'projet_absent'};
      return {etat: 'ailleurs', occupe: await occupe()};
    }
    let importation = null;
    if (p.reference && regie) {
      try { importation = (await regie.outils.etat_montage_distance.call(serveur, {reference: p.reference}))?.donnees?.importation ?? null; } catch { /* la vidéo ouverte a changé, ou Dérush a redémarré */ }
    }
    if (importation?.etat === 'import') return {etat: 'import', importation: {fait: importation.fait, nombre: importation.nombre, pct: importation.pct}};
    let suivi = null;
    try { suivi = (await serveur.suivre_montage({}))?.donnees ?? null; } catch { /* aucun montage à lire */ }
    if (importation?.etat === 'transmission' || suivi?.en_cours) {
      return {etat: 'montage', montage: {ia: suivi?.ia ?? null, etape: suivi?.etape ?? 'preparation', ...(suivi?.progression > 0 ? {pct: Math.min(99, Math.round(100 * suivi.progression))} : {}),
        ...(suivi?.depuis_s ? {depuis_s: suivi.depuis_s} : {}), derniers_gestes: (suivi?.derniers_gestes ?? []).slice(-3)}};
    }
    const video = await videoDuPassage(P, p);
    if (video) return {etat: 'a_noter', video};
    if (suivi?.etat === 'quota_atteint' || importation?.etat === 'quota_atteint') return {etat: 'quota_atteint', ...(suivi?.reprise ? {reprise: suivi.reprise} : {}), ...(suivi?.recharge ? {recharge: suivi.recharge} : {})};
    if (importation?.etat === 'erreur') return {etat: 'echec', raison: 'import'};
    if (suivi?.etat === 'erreur') return {etat: 'echec', raison: 'montage', reponse: ligne(String(suivi.reponse ?? ''), 400)};
    if (suivi?.etat === 'arrete' || importation?.etat === 'arrete') return {etat: 'arrete'};
    if (suivi?.etat === 'termine') return {etat: 'echec', raison: 'sans_video', reponse: ligne(String(suivi.reponse ?? ''), 400)};
    return {etat: 'incomplet', raison: 'rien_lance'};
  }

  /** Les appels suivants, avec leurs arguments : l'agent n'a rien à deviner. */
  function suite(r, s, m) {
    const id = {routine: r.id};
    const monteur = {...(r.ia ? {ia: r.ia} : {}), ...(r.modele ? {modele: r.modele} : {}), ...(r.niveau ? {niveau: r.niveau} : {}), ...(r.relais ? {relais: r.relais} : {})};
    const revenir = (pourquoi, attendre = 0) => ({outil: 'preparer_routine', pourquoi, arguments: {...id, ...(attendre ? {attendre_s: attendre} : {})}});
    const relancer = [{outil: 'lancer_routine', pourquoi: 'relancer ce passage : dans le même projet si ses rushes y sont, sinon dans un nouveau', arguments: {...id, refaire: true}},
      {outil: 'noter_routine', pourquoi: 'ou abandonner ce passage : ses rushes resteront à prendre', arguments: {...id, etat: 'echec', remarque: 'Ce qui a empêché la vidéo.'}}];
    switch (s.etat) {
      case 'a_lancer': return [{outil: 'lancer_routine', pourquoi: `faire partir la vidéo avec le lot conseillé (${pluriel(m?.lots.find((l) => l.lot === m.conseille)?.nouveaux ?? 0, 'média')})`, arguments: {...id, lot: m.conseille}}];
      case 'rien_de_neuf': return [{outil: 'noter_routine', pourquoi: 'noter qu’il n’y avait rien de neuf aujourd’hui. Ou refaire une vidéo d’un lot déjà servi : lancer_routine avec « lot » et un « angle » différent', arguments: {...id, etat: 'saute', sujet: 'Rien de neuf dans la source.'}}];
      case 'occupe': return [revenir('Dérush est pris par un autre travail : reviens quand il a fini', 45)];
      case 'import': return [revenir('les rushes arrivent dans le projet : garde l’appel ouvert jusqu’au prochain changement', 45)];
      case 'montage': return [revenir('le monteur travaille, souvent 10 à 40 minutes : garde l’appel ouvert jusqu’au prochain changement', 45)];
      case 'a_noter': {
        const cible = {video: s.video.video, ...(s.video.revision ? {revision: s.video.revision} : {})};
        if (r.noter && s.video.note_sur_100 == null) {
          return [{outil: 'analyser_pour_reseaux', pourquoi: 'faire noter la vidéo livrée', arguments: cible},
            {outil: 'lire_analyse_reseaux', pourquoi: 'relire jusqu’à ce que l’analyse soit finie', arguments: cible}, revenir('reprendre la routine avec la note')];
        }
        if (s.video.note_sur_100 != null && r.note_minimale != null && s.video.note_sur_100 < r.note_minimale && s.video.livraisons < 2) {
          return [{outil: 'lire_analyse_reseaux', pourquoi: `la note (${s.video.note_sur_100}) est sous le seuil de la routine (${r.note_minimale}) : lis les priorités et la phrase à redonner au monteur`, arguments: cible},
            {outil: 'demander_montage', pourquoi: 'une seule passe de correction, dans ce même projet', arguments: {consigne: 'Corrige la vidéo livrée d’après ces priorités : (recopie ici les phrases données par lire_analyse_reseaux). Garde ce qui marche.', ...monteur}},
            revenir('suivre la correction', 45)];
        }
        return [{outil: 'noter_routine', pourquoi: 'fermer le passage : la vidéo, sa note et son sujet entrent dans le journal', arguments: {...id, sujet: 'Le sujet de cette vidéo, en une phrase.'}}];
      }
      case 'quota_atteint': return s.reprise
        ? [{outil: 'lister_ia_montage', pourquoi: 'voir quelle IA a encore du forfait'},
          {outil: 'reprendre_montage', pourquoi: 'reprendre dans la même vidéo, seulement avec une IA que la personne autorise', arguments: {reference: s.reprise.reference, ia: r.relais?.ia ?? 'claude, codex ou gemini'}}, revenir('suivre la reprise', 45)]
        : relancer;
      case 'ailleurs': return s.occupe ? [revenir('Dérush travaille sur un autre projet : reviens quand il a fini', 45)]
        : [{outil: 'ouvrir_projet_distance', pourquoi: 'rouvrir le projet de ce passage', arguments: {projet: s.passage?.projet}}, revenir('reprendre la routine dans ce projet')];
      case 'echec': case 'arrete': case 'incomplet': return relancer;
      default: return [];
    }
  }

  const PHRASES = {
    a_lancer: 'rien n’est encore lancé aujourd’hui', rien_de_neuf: 'rien de neuf dans la source', occupe: 'Dérush est pris par un autre travail',
    import: 'les rushes arrivent dans le projet', montage: 'le monteur travaille', a_noter: 'une vidéo est livrée', quota_atteint: 'le monteur s’est arrêté, forfait épuisé',
    ailleurs: 'le projet de ce passage n’est pas ouvert', echec: 'le passage a échoué', arrete: 'le passage a été arrêté', incomplet: 'le passage n’a pas abouti', fini: 'la vidéo du jour est faite',
  };

  /** Le point sur une routine : le passage en route s'il y en a un, sinon la vidéo du jour, sinon la matière à prendre. */
  async function faireLePoint(serveur, r, {lot = null, avecMatiere = false} = {}) {
    const jour = jourLocal(maintenant());
    const ouvert = ouvertDe(r);
    let s, m = null;
    if (ouvert) s = {...await suivrePassage(serveur, r, ouvert), passage: vuePassage(ouvert)};
    else {
      const fait = r.passages.findLast((p) => p.cle.slice(0, 10) === jour && (p.etat === 'fini' || p.etat === 'saute'));
      if (fait) s = {etat: 'fini', passage: vuePassage(fait)};
      if (!fait || avecMatiere || lot != null) {
        m = await matiereDe(r);
        if (!fait) {
          const pris = m.conseille ? await occupe() : null;
          s = pris ? {etat: 'occupe', occupe: pris} : {etat: m.conseille ? 'a_lancer' : 'rien_de_neuf'};
        }
      }
    }
    const ensuite = suite(r, s, m);
    const donnees = {routine: {id: r.id, nom: r.nom}, jour, ...s, ...(m ? {matiere: vueMatiere(m, lot), sujets_deja_traites: sujetsDe(r, 20)} : {}), ensuite};
    const apres = ensuite.length ? ` Ensuite : ${ensuite[0].outil}.` : s.etat === 'fini' ? ' Pour une autre vidéo aujourd’hui : lancer_routine avec « encore ».' : '';
    return {s, donnees, texte: `Routine « ${r.nom} », ${jourDit(jour)} : ${PHRASES[s.etat] ?? s.etat}.${apres}`};
  }

  /** Les fichiers d'un passage : ceux que l'agent nomme, sinon tout le lot neuf, sinon ce qui est arrivé depuis. */
  function choisirFichiers(m, a) {
    const tous = new Map(m.lots.flatMap((l) => l.fichiers.map((f) => [f.nom, f])));
    if (a.fichiers != null) {
      if (!Array.isArray(a.fichiers) || !a.fichiers.length || a.fichiers.length > FICHIERS_MAX || !a.fichiers.every((n) => typeof n === 'string'))
        throw new Error('« fichiers » : de 1 à 500 noms, tels que preparer_routine les donne pour un lot.');
      const noms = [...new Set(a.fichiers)];
      const absents = noms.filter((n) => !tous.has(n));
      if (absents.length) throw new Error(`${pluriel(absents.length, 'fichier')} ne ${absents.length > 1 ? 'sont' : 'est'} pas dans la source de cette routine : relis le lot avec preparer_routine.`);
      return {lot: typeof a.lot === 'string' && m.lots.some((l) => l.lot === a.lot) ? a.lot : (m.mode === 'tout' ? 'tout' : 'choix'), fichiers: noms.map((n) => tous.get(n))};
    }
    const nomLot = a.lot ?? m.conseille;
    if (nomLot == null) throw new Error('Rien de neuf dans la source de cette routine. Pour refaire une vidéo d’un lot déjà servi, donne « lot » et un « angle » différent.');
    const l = m.lots.find((x) => x.lot === nomLot);
    if (!l) throw new Error(`Lot inconnu : « ${ligne(String(nomLot), 80)} ». Relis les lots de preparer_routine.`);
    const neufs = l.fichiers.filter((f) => f.neuf);
    if (!l.deja.length && neufs.length === l.fichiers.length) return {lot: l.lot, fichiers: l.fichiers};
    if (neufs.length) return {lot: l.lot, fichiers: neufs};
    if (ligne(a.angle, 600)) return {lot: l.lot, fichiers: l.fichiers};
    const sujets = l.deja.map((d) => d.sujet).filter(Boolean).slice(-3);
    throw new Error(`Ce lot a déjà servi${sujets.length ? ` (${sujets.join(' ; ')})` : ''}. Donne un « angle » différent pour en tirer une autre vidéo, ou choisis un autre lot.`);
  }

  return {
    async lire_routines(a = {}) {
      const etat = lireRoutines();
      if (a.routine != null && a.routine !== '') {
        const r = trouver(etat, a.routine);
        const faites = r.passages.filter((p) => p.etat === 'fini').length;
        return {texte: `Routine « ${r.nom} » : ${pluriel(faites, 'vidéo')} faite${faites > 1 ? 's' : ''}${ouvertDe(r) ? ', un passage en route' : ''}.`,
          donnees: {...vueRoutine(r, true), tache_planifiee: tachePlanifiee(r)}};
      }
      const routines = etat.routines.map((r) => vueRoutine(r));
      return {texte: routines.length ? `${pluriel(routines.length, 'routine')} sur cet ordinateur. preparer_routine dit où en est chacune.` : 'Aucune routine pour l’instant. enregistrer_routine en crée une : une source de rushes, une consigne, et Dérush retient ce qui a déjà servi.',
        donnees: {routines, ...(routines.length ? {} : {ensuite: [{outil: 'lister_sources_montage', pourquoi: 'trouver la source des rushes (ou prends un lien de dossier Google Drive)'}, {outil: 'enregistrer_routine', pourquoi: 'créer la routine'}]})}};
    },

    async enregistrer_routine(a = {}) {
      return seul(async () => {
        const etat = lireRoutines();
        const avant = a.routine != null && a.routine !== '' ? trouver(etat, a.routine) : null;
        if (!avant && etat.routines.length >= ROUTINES_MAX) throw new Error(`Vingt routines au plus : retires-en une (retirer_routine) avant d’en créer une autre.`);
        const donne = (k) => a[k] != null;
        const nom = donne('nom') ? ligne(a.nom, 80) : avant?.nom;
        if (!nom) throw new Error('« nom » manque : le nom de la routine (« Vlog du jour »).');
        if (donne('consigne') && (typeof a.consigne !== 'string' || a.consigne.trim().length > CONSIGNE_MAX))
          throw new Error(`« consigne » : ${CONSIGNE_MAX} caractères au plus. Dérush y ajoute à chaque passage l’angle du jour et les sujets déjà traités.`);
        const consigne = donne('consigne') ? bloc(a.consigne, CONSIGNE_MAX) : avant?.consigne;
        if (!consigne) throw new Error('« consigne » manque : ce que chaque vidéo doit être, avec les mots de la personne.');
        let source = avant ? sourceDe(avant) : null;
        if (donne('lien') || donne('source')) {
          if (donne('lien') === donne('source')) throw new Error('Donne soit « lien » (un dossier Google Drive), soit « source » (lister_sources_montage), pas les deux.');
          if (donne('lien')) {
            if (typeof a.lien !== 'string' || a.lien.length > 4096 || !lienGoogleDrive(a.lien))
              throw new Error('Une routine prend ses rushes dans un dossier Google Drive synchronisé sur ce PC (son lien), ou dans une source du PC (lister_sources_montage).');
            source = {lien: a.lien, ...(typeof a.dossier_drive === 'string' && a.dossier_drive && a.dossier_drive.length <= 600 ? {dossier_drive: a.dossier_drive} : {})};
          } else {
            if (typeof a.source !== 'string' || !SOURCE_PC.test(a.source)) throw new Error('« source » : un identifiant donné par lister_sources_montage, jamais un chemin.');
            source = {source: a.source};
          }
        }
        if (!source) throw new Error('Il manque la source des rushes : « lien » (un dossier Google Drive) ou « source » (lister_sources_montage).');
        const choix = (k, liste, defaut) => {
          if (!donne(k)) return avant?.[k] ?? defaut;
          if (!parmi(a[k], liste)) throw new Error(`« ${k} » : ${liste.join(', ')}.`);
          return a[k];
        };
        let format = avant?.format ?? null, genre = avant?.genre ?? null;
        if (donne('format')) {
          if (typeof a.format !== 'string' || (a.format !== 'auto' && !Object.hasOwn(FORMATS, a.format))) throw new Error('« format » : vertical, horizontal, carre, portrait ou auto.');
          format = a.format;
        }
        if (donne('genre')) {
          if (typeof a.genre !== 'string' || !Object.hasOwn(TYPES_VIDEO, a.genre)) throw new Error(`« genre » : ${Object.keys(TYPES_VIDEO).join(', ')}.`);
          genre = a.genre;
        }
        if (donne('modele') && !modeleSur(a.modele)) throw new Error('« modele » : l’identifiant exact donné par lister_ia_montage.');
        const ia = choix('ia', IAS, null), niveau = choix('niveau', NIVEAUX, null);
        let relais = avant?.relais ?? null;
        if (donne('relais')) {
          relais = relireRelais(a.relais);
          if (!relais) throw new Error('« relais » : l’IA autorisée par la personne quand le forfait du monteur est épuisé ({"ia":"codex"}).');
        }
        if (relais && ia && moteurDe(relais.ia) === moteurDe(ia)) throw new Error('Le relais doit être une autre IA que le monteur.');
        if (donne('note_minimale') && !(Number.isInteger(a.note_minimale) && a.note_minimale >= 0 && a.note_minimale <= 100)) throw new Error('« note_minimale » : un entier de 0 à 100.');
        const fiche = {
          id: avant?.id ?? `R${etat.suivant}`, nom, consigne, ...source,
          lots: choix('lots', LOTS, 'auto'), ordre: choix('ordre', ORDRES, 'ancien'), format, genre,
          pour: donne('pour') ? ligne(a.pour, 80) || null : avant?.pour ?? null,
          ia, modele: donne('modele') ? a.modele : avant?.modele ?? null, niveau, relais,
          noter: typeof a.noter === 'boolean' ? a.noter : avant?.noter ?? true,
          note_minimale: donne('note_minimale') ? a.note_minimale : avant?.note_minimale ?? null,
          drive: typeof a.drive === 'boolean' ? a.drive : avant?.drive ?? false,
          rythme: donne('rythme') ? ligne(a.rythme, 120) || null : avant?.rythme ?? null,
          cree_le: avant?.cree_le ?? new Date(maintenant()).toISOString(), modifie_le: new Date(maintenant()).toISOString(),
          passages: avant?.passages ?? [],
        };
        if (donne('vider')) {
          if (!Array.isArray(a.vider) || !a.vider.every((k) => VIDABLES.includes(k))) throw new Error(`« vider » : des réglages parmi ${VIDABLES.join(', ')}.`);
          for (const k of a.vider) fiche[k] = null;
        }
        // la source est lue tout de suite : un lien faux se dit maintenant, pas demain à l'heure de la tâche planifiée
        const m = await matiereDe(fiche);
        if (avant) etat.routines[etat.routines.indexOf(avant)] = fiche;
        else { etat.routines.push(fiche); etat.suivant++; }
        ecrireRoutines(etat);
        const vue = vueMatiere(m);
        return {texte: `Routine « ${fiche.nom} » ${avant ? 'mise à jour' : 'enregistrée'} (${fiche.id}) : ${pluriel(vue.total_lots, 'lot')} dans la source, ${pluriel(vue.medias_nouveaux, 'média')} à prendre. Mets « tache_planifiee » dans ta tâche planifiée, puis preparer_routine.`,
          donnees: {...vueRoutine(fiche, true), matiere: vue, tache_planifiee: tachePlanifiee(fiche), ensuite: [{outil: 'preparer_routine', pourquoi: 'voir la matière et lancer la première vidéo', arguments: {routine: fiche.id}}]}};
      });
    },

    async preparer_routine(a = {}) {
      const lot = a.lot != null && a.lot !== '' ? String(a.lot) : null;
      const attendre = Math.max(0, Math.min(ATTENTE_MAX_S, Number(a.attendre_s) || 0));
      const lire = async () => faireLePoint(this, trouver(lireRoutines(), a.routine), {lot, avecMatiere: a.matiere === true});
      let r = await lire();
      // garder l'appel ouvert tant que rien ne change : un agent n'a pas à rappeler toutes les dix secondes
      const depart = `${r.s.etat}|${r.s.montage?.etape ?? ''}`;
      const pas = o.pas ?? 1500, limite = Date.now() + attendre * 1000;
      while (['import', 'montage', 'occupe'].includes(r.s.etat) && `${r.s.etat}|${r.s.montage?.etape ?? ''}` === depart && Date.now() + pas < limite) {
        await pause(pas);
        r = await lire();
      }
      return {texte: r.texte, donnees: r.donnees};
    },

    async lancer_routine(a = {}, pont = {}) {
      return seul(async () => {
        if (!regie) throw new Error('lancer_routine n’est pas disponible ici.');
        const etat = lireRoutines();
        const r = trouver(etat, a.routine);
        const instant = maintenant(), jour = jourLocal(instant);
        let repris = null;
        const ouvert = ouvertDe(r);
        if (ouvert) {
          const s = await suivrePassage(this, r, ouvert);
          if (a.refaire !== true || ['import', 'montage'].includes(s.etat)) {
            // déjà en route : le même appel, répété après une coupure, ne lance rien de plus
            const p = await faireLePoint(this, r);
            return {texte: `Un passage est déjà en route. ${p.texte}`, donnees: p.donnees};
          }
          if (s.etat === 'a_noter') throw new Error('Une vidéo est déjà livrée pour ce passage : ferme-le avec noter_routine, ou demande une correction avec demander_montage.');
          const P = ctx.P;
          if (P && P.racine === ouvert.dossier && P.d.medias.length >= ouvert.fichiers.length && ouvert.fichiers.length && typeof this.demander_montage === 'function') {
            // les rushes sont déjà dans le projet : on redemande seulement le montage, sans recréer de projet
            const consigne = consigneDuPassage(r, {cle: ouvert.cle, lot: ouvert.lot, nombre: ouvert.fichiers.length, angle: ouvert.angle});
            await this.demander_montage({consigne, ...(r.ia ? {ia: r.ia} : {}), ...(r.modele ? {modele: r.modele} : {}), ...(r.niveau ? {niveau: r.niveau} : {}), ...(r.relais ? {relais: r.relais} : {})}, pont);
            ouvert.essais++;
            ecrireRoutines(etat);
            const p = await faireLePoint(this, r);
            return {texte: `Montage relancé dans le même projet. ${p.texte}`, donnees: p.donnees};
          }
          ouvert.etat = 'echec';
          ouvert.remarque ??= 'Relancé dans un nouveau projet.';
          ouvert.fini_le = new Date(instant).toISOString();
          repris = ouvert;
        }
        const duJour = r.passages.filter((p) => p.cle.slice(0, 10) === jour);
        const faits = new Set(duJour.filter((p) => p.etat === 'fini' || p.etat === 'saute').map((p) => p.cle));
        if (faits.size && a.encore !== true && !repris) throw new Error('La vidéo du jour est déjà faite. Pour une autre vidéo aujourd’hui, ajoute « encore »: true.');
        const rang = repris && repris.cle.slice(0, 10) === jour ? Number(repris.cle.slice(11)) || 1 : faits.size + 1;
        if (rang > 9) throw new Error('Neuf vidéos au plus par jour et par routine.');
        const cle = rang === 1 ? jour : `${jour}-${rang}`;
        // un essai raté a peut-être déjà pris son reçu à la régie : chaque nouvel essai a son identifiant
        const essai = 1 + duJour.filter((p) => p.cle === cle && p.etat === 'echec').reduce((t, p) => t + p.essais, 0);
        const pris = await occupe();
        if (pris) throw new Error(pris);
        const m = await matiereDe(r);
        const {lot, fichiers} = choisirFichiers(m, repris && a.lot == null && a.fichiers == null
          ? {lot: repris.lot, ...(repris.fichiers.length ? {fichiers: repris.fichiers.map((f) => f[0])} : {}), angle: a.angle ?? repris.angle} : a);
        if (fichiers.length > FICHIERS_MAX) throw new Error(`Ce lot a ${fichiers.length} médias : choisis-en 500 au plus avec « fichiers » (preparer_routine avec « lot » donne leurs noms).`);
        const angle = ligne(a.angle ?? repris?.angle, 600) || null;
        const titre = titreDuPassage(r, lot, cle, essai);
        const consigne = consigneDuPassage(r, {cle, lot, nombre: fichiers.length, angle});
        const demande = {
          ...sourceDe(r), fichiers: fichiers.map((f) => f.nom), titre, identifiant: `routine-${r.id}-${cle}${essai > 1 ? `-e${essai}` : ''}`, consigne, direct: false,
          ...(r.format ? {format: r.format} : {}), ...(r.genre ? {genre: r.genre} : {}), ...(r.pour ? {pour: r.pour} : {}),
          ...(r.ia ? {ia: r.ia} : {}), ...(r.modele ? {modele: r.modele} : {}), ...(r.niveau ? {niveau: r.niveau} : {}), ...(r.relais ? {relais: r.relais} : {}),
        };
        let bilan;
        try { bilan = await regie.outils.lancer_montage_distance.call(this, demande, pont); } catch (e) {
          // rien n'est parti : l'essai est compté (son identifiant ne resservira pas), la matière reste à prendre
          const texte = ligne(String(e?.message ?? e), 600);
          const meme = r.passages.findLast((p) => p.cle === cle && p.etat === 'echec' && !p.fichiers.length && p.remarque === texte);
          if (meme) meme.essais++;
          else r.passages.push(relirePassage({cle, etat: 'echec', essais: 1, lot, fichiers: [], angle, lance_le: new Date(instant).toISOString(), fini_le: new Date(instant).toISOString(), remarque: texte}));
          r.passages = r.passages.slice(-PASSAGES_MAX);
          ecrireRoutines(etat);
          throw e;
        }
        const P = ctx.P;
        r.passages.push(relirePassage({
          cle, etat: 'lance', essais: 1, lot, fichiers: fichiers.map((f) => [f.nom, f.taille]), angle, titre,
          reference: bilan?.donnees?.reference, projet: P ? idProjet(P.racine) : null, dossier: P?.racine ?? null, lance_le: new Date(instant).toISOString(),
        }));
        r.passages = r.passages.slice(-PASSAGES_MAX);
        ecrireRoutines(etat);
        const p = await faireLePoint(this, r);
        return {texte: `C’est parti : ${pluriel(fichiers.length, 'média')}${lot && lot !== 'tout' && lot !== 'choix' && lot !== '.' ? ` du lot « ${lot} »` : ''} dans le projet « ${titre} ». Le monteur démarre dès que les rushes sont arrivés. ${p.texte}`, donnees: p.donnees};
      });
    },

    async noter_routine(a = {}) {
      return seul(async () => {
        const etat = lireRoutines();
        const r = trouver(etat, a.routine);
        if (a.etat != null && !parmi(a.etat, FERMES)) throw new Error('« etat » : fini (par défaut), saute (ces rushes ne donnent rien : ils ne seront plus proposés) ou echec (abandon : ils resteront à prendre).');
        const voulu = parmi(a.etat, FERMES, 'fini');
        const sujet = ligne(a.sujet, 200), remarque = ligne(a.remarque, 600) || null;
        const instant = maintenant(), quand = new Date(instant).toISOString();
        const ouvert = ouvertDe(r);
        if (!ouvert) {
          if (voulu !== 'saute') throw new Error('Aucun passage n’est en route pour cette routine : preparer_routine dit où elle en est.');
          // un jour sans vidéo, écrit dans le journal ; avec « lot », ses rushes neufs ne seront plus proposés
          const jour = jourLocal(instant);
          const rang = r.passages.filter((p) => p.cle.slice(0, 10) === jour && p.etat !== 'echec').length + 1;
          if (rang > 9) throw new Error('Neuf passages au plus par jour et par routine.');
          let lot = null, fichiers = [];
          if (a.lot != null && a.lot !== '') {
            const m = await matiereDe(r);
            const l = m.lots.find((x) => x.lot === String(a.lot));
            if (!l) throw new Error(`Lot inconnu : « ${ligne(String(a.lot), 80)} ». Relis les lots de preparer_routine.`);
            lot = l.lot;
            fichiers = l.fichiers.filter((f) => f.neuf).slice(0, FICHIERS_MAX).map((f) => [f.nom, f.taille]);
          }
          const p = relirePassage({cle: rang === 1 ? jour : `${jour}-${rang}`, etat: 'saute', lot, fichiers, sujet: sujet || 'Rien de neuf dans la source.', remarque, lance_le: quand, fini_le: quand});
          r.passages = [...r.passages, p].slice(-PASSAGES_MAX);
          ecrireRoutines(etat);
          return {texte: `Noté : pas de vidéo pour « ${r.nom} » ${lot ? `avec le lot « ${lot} »` : 'aujourd’hui'}.`, donnees: {routine: {id: r.id, nom: r.nom}, etat: 'saute', passage: vuePassage(p), ensuite: []}};
        }
        const s = await suivrePassage(this, r, ouvert);
        if (['import', 'montage'].includes(s.etat) && voulu !== 'fini') throw new Error('Ce passage travaille encore : arrête-le d’abord (arreter_montage_distance avec sa référence), ou attends sa fin.');
        let depot = null, sousLeSeuil = false;
        if (voulu === 'fini') {
          if (!sujet) throw new Error('« sujet » manque : le sujet de cette vidéo en une phrase. Il évite de refaire la même demain.');
          if (s.etat !== 'a_noter') throw new Error(`Pas encore de vidéo à noter : ${PHRASES[s.etat] ?? s.etat}. preparer_routine dit quoi faire.`);
          const P = ctx.P;
          Object.assign(ouvert, {video: s.video.video, revision: s.video.revision, duree_s: s.video.duree_s ?? null, note: s.video.note_sur_100});
          sousLeSeuil = r.note_minimale != null && ouvert.note != null && ouvert.note < r.note_minimale;
          if (r.drive) {
            // le dépôt est une suite, pas une condition : une copie refusée (Drive absent, disque plein) se dit, la vidéo reste faite
            try { ouvert.drive = await deposer(P, path.join(P.racine, 'vidéos', ouvert.video)); depot = {ok: true, ...ouvert.drive}; }
            catch (e) { depot = {ok: false, raison: ligne(String(e?.message ?? e), 300)}; }
          }
        }
        Object.assign(ouvert, {etat: voulu, sujet: sujet || ouvert.sujet, remarque: remarque ?? ouvert.remarque, fini_le: quand});
        const propre = relirePassage(ouvert);
        r.passages[r.passages.indexOf(ouvert)] = propre;
        ecrireRoutines(etat);
        if (voulu !== 'fini') {
          return {texte: voulu === 'echec' ? 'Passage abandonné : ses rushes restent à prendre.' : 'Passage fermé sans vidéo : ces rushes ne seront plus proposés.',
            donnees: {routine: {id: r.id, nom: r.nom}, etat: voulu, passage: vuePassage(propre), ensuite: [{outil: 'preparer_routine', pourquoi: 'voir la matière qui reste', arguments: {routine: r.id}}]}};
        }
        const duree = propre.duree_s ? ` (${Math.round(propre.duree_s)} s)` : '';
        const lignes = [
          `Routine « ${r.nom} » — vidéo du ${jourDit(propre.cle)}`,
          `Vidéo : « ${propre.video} »${duree}${propre.note != null ? `, notée ${propre.note}/100${sousLeSeuil ? ` (sous le seuil de ${r.note_minimale})` : ''}` : ', pas encore notée'}.`,
          `Sujet : ${propre.sujet}`,
          depot ? (depot.ok ? `Déposée dans ${depot.dossier} (« ${depot.fichier} »).` : `Le dépôt sur le Drive n’a pas pu se faire : ${depot.raison}`) : null,
          'Rien n’a été publié.',
        ].filter(Boolean);
        return {texte: `Passage fermé : « ${propre.video} »${propre.note != null ? `, ${propre.note}/100` : ''}. Rends message_chat à la personne.`,
          donnees: {routine: {id: r.id, nom: r.nom}, etat: 'fini', passage: vuePassage(propre), ...(sousLeSeuil ? {sous_le_seuil: true} : {}), ...(depot ? {depot} : {}), videos_faites: r.passages.filter((p) => p.etat === 'fini').length, ensuite: []},
          message_chat: lignes.join('\n')};
      });
    },

    async retirer_routine(a = {}) {
      if (a.routine == null || a.routine === '') throw new Error('« routine » manque : l’identifiant de la routine à retirer (lire_routines).');
      const {retiree, restantes} = await retirerRoutine(a.routine, {maintenant});
      return {texte: `Routine « ${retiree.nom} » retirée. Ses projets et ses vidéos restent dans la bibliothèque. Pense à retirer sa tâche planifiée.`, donnees: {retiree: retiree.id, routines: restantes.map((x) => vueRoutine(x))}};
    },
  };
}

/**
 * Retirer une routine : par un agent (l'outil retirer_routine), ou par la personne depuis Connexions (`parLaPersonne`).
 * Rien n'est effacé pour de bon : la fiche et son journal restent dans le fichier, hors de la liste. Un agent ne retire
 * pas une routine dont un passage est en route. La personne, elle, retire quand elle veut : un passage resté ouvert
 * après un agent arrêté ne doit pas la bloquer. Il est alors fermé comme abandonné, et le montage qui tourne peut-être
 * continue dans son projet.
 */
export function retirerRoutine(id, {parLaPersonne = false, maintenant = () => Date.now()} = {}) {
  return seul(async () => {
    const etat = lireRoutines();
    let r;
    try { r = chercher(etat, id); } catch (e) {
      if (!parLaPersonne) throw e;
      throw new Error('Cette routine n’est plus dans la liste : elle a déjà été retirée.');
    }
    const ouvert = ouvertDe(r);
    if (ouvert) {
      if (!parLaPersonne) throw new Error('Un passage de cette routine est en route : ferme-le d’abord avec noter_routine (etat « echec » pour l’abandonner).');
      Object.assign(ouvert, {etat: 'echec', remarque: ouvert.remarque ?? 'Routine retirée dans Dérush.', fini_le: new Date(maintenant()).toISOString()});
    }
    etat.routines = etat.routines.filter((x) => x !== r);
    etat.retirees = [...etat.retirees, r].slice(-RETIREES_MAX);
    ecrireRoutines(etat);
    return {retiree: r, restantes: etat.routines, passage_ferme: !!ouvert};
  });
}

/** Pour faire_le_point : les routines en deux mots, sans lire aucune source. */
export function resumeRoutines() {
  return lireRoutines().routines.map((r) => {
    const dernier = r.passages.at(-1);
    return {routine: r.id, nom: r.nom, en_route: !!ouvertDe(r), ...(dernier ? {dernier_passage: {jour: dernier.cle, etat: dernier.etat}} : {})};
  });
}

/** La consigne en une ligne, pour la fenêtre : le début suffit à la reconnaître. */
const APERCU_CONSIGNE = 200;

/**
 * Ce que la fenêtre de Dérush montre des routines (Connexions › Routines) : la personne voit ce que ses agents ont
 * enregistré sur son ordinateur, recopie la tâche à donner à un agent, et peut retirer une routine elle-même. Aucune
 * source n'est lue, aucun chemin n'est rendu. `nomSource` rend le nom d'un dossier autorisé d'après son identifiant.
 */
export function routinesPourFenetre({nomSource = () => null} = {}) {
  return lireRoutines().routines.map((r) => {
    const faits = r.passages.filter((p) => p.etat === 'fini');
    const notes = faits.map((p) => p.note).filter((n) => n != null);
    const ouvert = ouvertDe(r), dernier = faits.at(-1);
    const apercu = ligne(r.consigne, APERCU_CONSIGNE + 1);
    const nom = r.lien ? ligne(String(r.dossier_drive ?? '').split('/').filter(Boolean).at(-1) ?? '', 80) : ligne(nomSource(r.source) ?? '', 80);
    return {
      routine: r.id, nom: r.nom, consigne: apercu.length > APERCU_CONSIGNE ? `${apercu.slice(0, APERCU_CONSIGNE - 1).trimEnd()}…` : apercu,
      ...(r.rythme ? {rythme: r.rythme} : {}),
      source: {type: r.lien ? 'drive' : r.source.startsWith('projet-') ? 'projet' : 'dossier', ...(nom ? {nom} : {})},
      videos_faites: faits.length, ...(notes.length ? {note_moyenne: Math.round(notes.reduce((a, b) => a + b, 0) / notes.length)} : {}),
      ...(ouvert ? {en_route: {...(ouvert.lance_le ? {depuis: ouvert.lance_le} : {}), ...(ouvert.titre ? {titre: ouvert.titre} : {})}} : {}),
      ...(dernier ? {derniere: {jour: dernier.cle.slice(0, 10), ...(dernier.sujet ? {sujet: dernier.sujet} : {}), ...(dernier.note != null ? {note_sur_100: dernier.note} : {})}} : {}),
      tache: tachePlanifiee(r),
    };
  });
}
