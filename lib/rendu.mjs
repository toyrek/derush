// Dérush — « Créer la vidéo » : le montage et son habillage rendus en MP4 sur le Mac, puis contrôlés.
// Le rendu passe par le kit Remotion du pack : la vidéo créée ici est exactement celle que l'IA reçoit comme base.
import fs from 'node:fs';
import path from 'node:path';
import {arrondi, slug, sequence, dureeLisible, vitesseDe, texteDesMots} from './commun.mjs';
import {fichierLivre,signalerLivraison} from './livraison.mjs';
import {deroulerChapitres} from './chapitres.mjs';
import {reprendreCouverture} from './couverture.mjs';
import {lancer, ffmpeg, FFMPEG, FFPROBE, ecrireJson, lireJson, tailleLisible, effacer, renommer} from './outils.mjs';
import {DOSSIER_SUPPORT, RACINE_APP} from './moteurs.mjs';
import {commandeNode, pathAvec, lier, envSansSecrets} from './plateforme.mjs';
import {exporterPack} from './pack.mjs';
import {PLATEFORMES, styleComplet, donneesComparaison, donneesScore} from '../public/moteur.js';
import {creditsProjet,editionYoutube,sourceEffet} from './credits-film.mjs';
import {rendreParFragments} from './fragments-rendu.mjs';
import {mesurerRaccords, controleRaccords, DUREE_RACCORDS_LIVRAISON} from './raccords.mjs';
import {verifierPlace} from './disque.mjs';

const MOTEUR = path.join(DOSSIER_SUPPORT, 'moteurs', 'rendu');
const KIT = path.join(RACINE_APP, 'modeles', 'kit-remotion');
const cli = () => path.join(MOTEUR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const versionVoulue = () => lireJson(path.join(KIT, 'package.json'))?.dependencies?.remotion ?? null;
const p2 = (n) => String(n).padStart(2, '0');
// Node doit se trouver dans le PATH des outils lancés (npm, Remotion), même quand l'app est ouverte depuis le Finder.
// Sans les clés : celles que Dérush range dans son environnement (ElevenLabs, Gemini, le crédit API…) partaient chez
// « npm install » du moteur, dont les paquets lancent leurs propres scripts, et chez le rendu, la toile et HyperFrames,
// qui n'en ont aucun besoin.
export const envNode = () => envSansSecrets(pathAvec([path.dirname(process.execPath)]));

/** Le moteur de rendu est-il installé, à la version du kit ? */
export function etatRendu() {
  const installee = lireJson(path.join(MOTEUR, 'node_modules', 'remotion', 'package.json'))?.version ?? null;
  // le moteur doit avoir toutes les bibliothèques du kit (Remotion, 3D, animation) : sinon il est à mettre à jour
  const voulues = lireJson(path.join(KIT, 'package.json'))?.dependencies ?? {};
  const presentes = lireJson(path.join(MOTEUR, 'package.json'))?.dependencies ?? {};
  const aJour = Object.entries(voulues).every(([nom, v]) => presentes[nom] === v && fs.existsSync(path.join(MOTEUR, 'node_modules', ...nom.split('/'), 'package.json')));
  const complet = installee && installee === versionVoulue() && aJour && fs.existsSync(cli()) && fs.existsSync(path.join(MOTEUR, '.navigateur-pret'));
  return complet
    ? {ok: true, nom: `Rendu vidéo (Remotion ${installee})`, detail: 'Fabrique la vidéo finale sur ton ordinateur, avec tous les effets.'}
    : {ok: false, installable: true, taille: '600 Mo', nom: 'Rendu vidéo', pourquoi: installee ? 'Le moteur de rendu doit être mis à jour.' : 'Le moteur de rendu n’est pas encore installé.'};
}

/** Installe le moteur de rendu (Remotion et son navigateur sans fenêtre) dans le dossier des moteurs. */
export async function installerRendu(prog = () => {}) {
  fs.mkdirSync(MOTEUR, {recursive: true});
  const pkg = lireJson(path.join(KIT, 'package.json'));
  ecrireJson(path.join(MOTEUR, 'package.json'), {name: 'derush-moteur-rendu', private: true, dependencies: pkg.dependencies}, 2);
  fs.rmSync(path.join(MOTEUR, '.navigateur-pret'), {force: true});
  prog(0.05);
  try {
    await lancer(commandeNode('npm'), ['install', '--no-audit', '--no-fund', '--loglevel=error'], {cwd: MOTEUR, env: envNode()});
  } catch (e) {
    throw new Error(`Le moteur de rendu n’a pas pu être installé (il faut Internet et Node.js) : ${String(e.message).slice(0, 300)}`);
  }
  prog(0.7);
  // le navigateur sans fenêtre de Remotion (téléchargé une seule fois)
  await lancer(process.execPath, [cli(), 'browser', 'ensure'], {cwd: MOTEUR, env: envNode()});
  fs.writeFileSync(path.join(MOTEUR, '.navigateur-pret'), new Date().toISOString());
  prog(1);
  return etatRendu();
}

/** Mesure le niveau du son d'un fichier (LUFS intégrés, crête vraie, etc.) avec le filtre loudnorm. */
async function mesurerSon(fichier) {
  const {err} = await lancer(FFMPEG, ['-hide_banner', '-nostdin', '-i', fichier, '-map', '0:a:0?', '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-']);
  const m = /\{\s*"input_i"[\s\S]*?\}/.exec(err);
  if (!m) return null;
  const j = JSON.parse(m[0]);
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
  return {i: n(j.input_i), tp: n(j.input_tp), lra: n(j.input_lra), seuil: n(j.input_thresh), decalage: n(j.target_offset)};
}

/** Met le son au niveau des réseaux (−14 LUFS, crête à −1 dBTP au plus) sans réencoder l'image. */
/** Les niveaux de son au choix (Dérush 12) : réseaux et YouTube, podcast, télévision (EBU R 128), ou tel quel (null). */
export const NIVEAUX_SON = {'-14': 'Réseaux et YouTube (−14 LUFS)', '-16': 'Podcast (−16 LUFS)', '-23': 'Télévision (−23 LUFS)', tel: 'Tel quel'};
async function reglerSon(entree, sortie, cible, echantillons) {
  const avant = await mesurerSon(entree);
  // pas de son, un silence, ou « tel quel » : on ne touche à rien
  if (cible == null || !avant || avant.i == null || avant.i < -60) {
    await ffmpeg(['-y', '-i', entree, '-c', 'copy', '-movflags', '+faststart', sortie]);
    return {avant, apres: avant, regle: false};
  }
  // Après loudnorm, un paquet pouvait durer quatre fois trop longtemps. Repartir du
  // nombre d’échantillons et arrêter le son à la dernière image, même sur un extrait.
  const passe = async (tp) => {
    await ffmpeg(['-y', '-i', entree, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy',
      '-af', `loudnorm=I=${cible}:TP=${tp}:LRA=${cible <= -20 ? 18 : 11}:measured_I=${avant.i}:measured_TP=${avant.tp}:measured_LRA=${avant.lra}:measured_thresh=${avant.seuil}:offset=${avant.decalage ?? 0}:linear=true,aresample=48000,asetpts=N/SR/TB,atrim=end_sample=${echantillons}`,
      '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', sortie]);
    return mesurerSon(sortie);
  };
  let apres = await passe(-1.2);
  // l'encodeur peut faire remonter la crête : on recommence un peu plus bas
  if (apres?.tp != null && apres.tp > -0.9) apres = await passe(-2);
  return {avant, apres, regle: true};
}

async function sonder(fichier) {
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', fichier]);
  const j = JSON.parse(out.toString());
  const v = j.streams.find((s) => s.codec_type === 'video') ?? {};
  const a = j.streams.find((s) => s.codec_type === 'audio') ?? null;
  const [n, d] = String(v.avg_frame_rate ?? '0/1').split('/').map(Number);
  return {
    duree: Number(j.format.duration) || 0, taille: Number(j.format.size) || 0, largeur: v.width, hauteur: v.height, fps: d ? arrondi(n / d, 3) : 0, codec: v.codec_name,
    pixels: v.pix_fmt, couleur: [v.color_primaries, v.color_transfer, v.color_space].map((x) => x ?? 'inconnu'), son: a ? `${a.codec_name} ${a.channels} canaux ${a.sample_rate} Hz` : null,
  };
}

/** Une planche de huit images de la vidéo, avec en rouge les zones que l'interface du réseau recouvre. */
async function planche(video, sortie, duree, zones) {
  const z = zones;
  const boite = (x, y, w, h) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=red@0.3:t=fill`;
  const filtres = [`fps=${arrondi(8 / Math.max(0.5, duree), 5)}`, 'scale=270:-2',
    boite(0, 0, 'iw', `ih*${z.haut}`), boite(0, `ih*${1 - z.bas}`, 'iw', `ih*${z.bas}`), boite(0, 0, `iw*${z.gauche}`, 'ih'), boite(`iw*${1 - z.droite}`, 0, `iw*${z.droite}`, 'ih'), 'tile=8x1'];
  await ffmpeg(['-y', '-i', video, '-vf', filtres.join(','), '-frames:v', '1', '-q:v', '3', sortie]);
}

/**
 * Contrôle une vidéo avant publication : format, durée, niveau du son, couleurs, et planche des zones cachées.
 * `son` : {avant, apres, regle} si Dérush vient de régler le son ; sinon il est mesuré ici. `donnees` : le projet tel
 * qu'il a été rendu (une autre vidéo du projet que celle qui est ouverte : son format à elle) ; sinon le projet ouvert.
 */
export async function controlerVideo(P, video, reseau, son = null, sansST = null, donnees = null) {
  const d = donnees ?? P.d;
  const style = styleComplet(d.style, d.sortie);
  if (!PLATEFORMES[reseau]) reseau = style.plateforme;
  const info = await sonder(video);
  if (!son) { const m = await mesurerSon(video).catch(() => null); son = {avant: m, apres: m, regle: false}; }
  const zones = PLATEFORMES[reseau].zones;
  let fichierPlanche = video.replace(/\.mp4$/, '-planche.jpg');
  try { await planche(video, fichierPlanche, info.duree, zones); } catch { fichierPlanche = null; }
  const nomReseau = PLATEFORMES[reseau].nom;
  const controles = [];
  const bonFormat = info.largeur === d.sortie.largeur && info.hauteur === d.sortie.hauteur && Math.abs(info.fps - d.sortie.fps) < 0.01;
  controles.push({ok: bonFormat, t: `Format : ${info.largeur} × ${info.hauteur}, ${info.fps} images/s, ${info.codec}`, d: bonFormat ? null : `Attendu : ${d.sortie.largeur} × ${d.sortie.hauteur}, ${d.sortie.fps} images/s.`});
  const max = PLATEFORMES[reseau].duree_max_s;
  controles.push({ok: !max || info.duree <= max, t: `Durée : ${dureeLisible(info.duree)}`, d: max && info.duree > max ? `${nomReseau} accepte en général ${dureeLisible(max)} au plus.` : null});
  if (son.apres?.i != null && son.apres.i > -60) {
    const bon = Math.abs(son.apres.i + 14) <= 1 && son.apres.tp <= -0.9;
    controles.push({ok: bon, t: `Son : ${arrondi(son.apres.i, 1)} LUFS, crête ${arrondi(son.apres.tp, 1)} dBTP`, d: bon ? `Au niveau des réseaux (−14 LUFS)${son.regle && son.avant ? `, il était à ${arrondi(son.avant.i, 1)}` : ''}.` : 'Le niveau visé est −14 LUFS, avec une crête à −1 dBTP au plus.'});
  } else controles.push({ok: true, t: 'Son : la vidéo est muette', d: null});
  const bt709 = info.couleur.every((x) => x === 'bt709');
  controles.push({ok: bt709, t: `Couleurs : ${bt709 ? 'BT.709' : info.couleur.join(' / ')}`, d: bt709 ? null : 'Certaines applis peuvent afficher des couleurs un peu différentes.'});
  if (sansST != null) {
    controles.push({ok: true, t: `Textes hors des zones cachées par ${nomReseau}`, d: 'Les titres et les sous-titres de Dérush se placent tout seuls dans la zone visible. Regarde la planche pour les visages.'});
    if (style.sous_titres.style !== 'aucun') controles.push({ok: true, info: !sansST, t: sansST ? `${sansST} plan(s) sans sous-titres ajoutés` : 'Sous-titres ajoutés sur tous les plans', d: sansST ? null : 'Si un plan a déjà des sous-titres incrustés, coche « Ce plan a déjà des sous-titres » dans ses infos.'});
  }
  return {info, controles, fichierPlanche, nomReseau, son, reseau};
}

/** Range un fichier fini à sa place : un simple renommage, ou d'un disque à l'autre une copie sous un nom provisoire. */
export function deplacer(src, dst) {
  try {
    renommer(src, dst);
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    const tmp = `${dst}.part`;
    try {
      fs.copyFileSync(src, tmp);
      renommer(tmp, dst);
    } catch (x) {
      fs.rmSync(tmp, {force: true});
      throw x;
    }
    fs.rmSync(src, {force: true});
  }
}

/** Le dossier où le moteur de rendu est installé (son node_modules sert aussi au kit des packs). */
export const dossierMoteurRendu = () => MOTEUR;

/**
 * Le navigateur sans fenêtre du moteur de rendu, par son vrai chemin (null s'il n'est pas là). Remotion le range sous
 * node_modules/.remotion/chrome-headless-shell/ : <système>/chrome-headless-shell-<système>/ jusqu'à la 4.0.538, avec un
 * dossier de plus pour sa version depuis (« 158.0.8127.2-remotion-v3 »). On le cherche donc sans supposer la disposition
 * (avant le 12 déc. 2026, le moteur 4.0.548 n'était plus trouvé : la toile prenait le Chrome de l'ordinateur) ; s'il y
 * en a plusieurs (un moteur mis à jour garde l'ancien), le plus récent.
 * Dérush le nomme à chaque rendu (`argNavigateur`, et `browserExecutable` dans les scripts du kit) : laissé à lui-même,
 * Remotion le cherche à partir du dossier courant, donc par le lien node_modules du dossier de travail. Sous Windows, ce
 * chemin-là passe vite 260 caractères (le nom du projet y est deux fois), et le navigateur ne démarre plus (« Failed to
 * launch the browser process… ENOENT ») : vu sur tout projet au nom de plus d'une trentaine de lettres.
 */
export function navigateurRendu(moteur = MOTEUR) {
  let base;
  try { base = fs.realpathSync(path.join(moteur, 'node_modules', '.remotion', 'chrome-headless-shell')); } catch { return null; }
  const trouves = [];
  const voir = (d, reste) => {
    let liste = [];
    try { liste = fs.readdirSync(d, {withFileTypes: true}); } catch { return; }
    for (const e of liste) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (reste > 0) voir(f, reste - 1); } else if (/^chrome-headless-shell(\.exe)?$/.test(e.name)) trouves.push(f);
    }
  };
  voir(base, 3);
  const age = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  return trouves.sort((x, y) => age(y) - age(x))[0] ?? null;
}
/** L'option de la commande de Remotion qui nomme ce navigateur ([] s'il est introuvable : Remotion cherche alors seul). */
export const argNavigateur = () => { const n = navigateurRendu(); return n ? [`--browser-executable=${n}`] : []; };

/** La vidéo du projet que porte `d` (lib/sequences.mjs), quand le projet en a plusieurs : {id, nom}, sinon null. */
function videoRendue(d) {
  const liste = Array.isArray(d.sequences) ? d.sequences : [];
  if (liste.length < 2) return null;
  const k = liste.findIndex((s) => s?.id === d.sequence);
  return k < 0 ? null : {id: liste[k].id, nom: String(liste[k].nom || `Vidéo ${k + 1}`)};
}

// ——— le dossier de travail d'un rendu ———
// « .derush/rendu » du projet. Deux pannes vues dans le journal d'une vraie installation sous Windows (déc. 2026) :
// le dossier du rendu d'avant ne s'effaçait pas (« EBUSY … unlink … plans/M1.mp4 », « rmdir … remotion » : un programme
// tenait encore un fichier) et la création s'arrêtait là ; ou la vidéo était faite, rangée dans « vidéos », et c'est le
// ménage de la fin qui échouait : une erreur affichée pour une vidéo réussie.
const MARQUE_RENDU = '.rendu-en-cours';

/** Un autre Dérush (la commande « rendre », une seconde app) rend-il en ce moment dans ce dossier ? */
function renduOccupe(d) {
  const pid = lireJson(path.join(d, MARQUE_RENDU))?.pid;
  if (!Number.isInteger(pid) || pid === process.pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/**
 * Un dossier de travail vide pour ce rendu : « rendu », sinon « rendu-2 »… quand le précédent ne s'efface pas encore
 * (ce qui reste partira à un prochain rendu) ou qu'un autre Dérush y travaille.
 */
async function dossierDeTravail(P) {
  const candidats = [1, 2, 3, 4].map((n) => path.join(P.cache, n === 1 ? 'rendu' : `rendu-${n}`));
  let choisi = null;
  for (const d of candidats) {
    if (renduOccupe(d)) continue;
    // ce qui reste d'un rendu d'avant, une fois le dossier choisi : effacé si possible, sans attendre
    if (choisi) { effacer(d, {essais: 0}); continue; }
    // le premier a le temps de se libérer (un rendu qui finit de s'arrêter) ; les suivants, deux essais
    if (await effacer(d, d === candidats[0] ? {} : {essais: 2})) choisi = d;
  }
  if (!choisi) throw new Error('Un rendu précédent tient encore ses fichiers. Attends quelques secondes et recommence ; si cela dure, quitte Dérush et rouvre-le.');
  fs.mkdirSync(choisi, {recursive: true});
  ecrireJson(path.join(choisi, MARQUE_RENDU), {pid: process.pid, le: new Date().toISOString()});
  return choisi;
}

// ——— le délai d'une image ———
// Remotion laisse 30 s à une image ; @remotion/media abandonne l'image d'un plan 5 s plus tôt. Sur un ordinateur occupé
// (des rushes en préparation, l'IA qui travaille, dix onglets qui ouvrent chacun un gros fichier), c'est dépassé :
// « Timeout while extracting frame », 23 rendus perdus dans le même journal. Deux minutes par image, et, si le délai
// tombe quand même, le rendu repart une fois avec deux onglets au lieu de la moitié des cœurs.
const DELAI_IMAGE_MS = 120000;
const RENDU_DEBORDE = /Timeout while extracting frame|delayRender\(\)|Timed out|timeout .{0,40}exceeded|Target closed|Navigation timeout/i;

/**
 * Crée la vidéo finale du projet : export léger du pack, rendu par le kit, son réglé, contrôles, planche.
 * Renvoie {video, planche, controles, …}. La vidéo est rangée dans « vidéos » à côté du projet.
 * `donnees` : le projet figé au moment du clic, avec la vidéo à rendre posée à la place de la vidéo ouverte
 * (donneesSequence, lib/sequences.mjs : « Créer toutes les vidéos ») ; sans lui, la vidéo ouverte telle qu'elle est.
 */
export async function creerVideo(P, {plateforme = null, donnees = null, echelle = 1, suffixe = '', lufs = -14, passage = null, reutiliser = false, essai = null} = {}, prog = () => {}) {
  const d = deroulerChapitres(structuredClone(donnees ?? P.d));
  const laVideo = videoRendue(d);
  const sequenceRendue = d.sequence;
  const registre=creditsProjet(P);
  const script=d.mode==='longue'&&!essai?(await import('./ecriture-longue.mjs')).contexteFilm(P,sequenceRendue).script:null;
  const seq=sequence(d);
  if (!seq.segs.length) throw new Error('Le montage est vide : ajoute au moins un plan.');
  const effetsFilm=d.indications.filter(i=>['mention-film','comparaison-film','score-film','indice-film'].includes(i.modele)&&i.fin>(passage?.de??0)&&i.debut<Math.min(passage?.a??Infinity,seq.duree));
  for(const i of effetsFilm) {
    if(i.modele==='score-film'&&!donneesScore(i.reglages??{}))throw Error('Indique de deux à quatre noms et leurs points de 0 à 999. Limite les noms et le repère à 24 caractères ('+i.id+').');
    if(i.modele==='indice-film'&&(!i.reglages?.texte?.trim?.()||i.reglages.texte.length>80))throw Error('Écris un indice ou une réponse de 1 à 80 caractères ('+i.id+').');
    if(i.modele==='indice-film'&&i.reglages?.etiquette?.length>24)throw Error('Limite le repère du jeu à 24 caractères ('+i.id+').');
    if(i.modele==='comparaison-film'&&!donneesComparaison(i.reglages??{}))throw Error('Indique deux nombres positifs ou nuls dans « Deux chiffres » ('+i.id+').');
    if(i.reglages?.url&&!sourceEffet(i))throw Error('Complète le nom, le titre et le lien HTTPS public de la source dans l’effet '+i.id+'.');
  }
  const place = verifierPlace(P.racine);
  if (!place.ok) throw new Error(place.texte);
  let part = 0;
  if (!etatRendu().ok) {
    await installerRendu((p) => prog(p * 0.2));
    part = 0.2;
  }
  const style = styleComplet(d.style, d.sortie);
  const reseau = PLATEFORMES[plateforme] ? plateforme : style.plateforme;
  const travail = await dossierDeTravail(P);
  // le ménage ne fait jamais échouer un rendu : fini ou raté, on efface ce qu'on peut, sans attendre plus que de raison
  const menage = () => (process.env.DERUSH_GARDER_RENDU === '1' ? Promise.resolve(true) : effacer(travail));
  let pack;
  try {
    pack = await exporterPack(P, (p) => prog(part + p * (0.3 - part * 0.5)), {leger: true, dossier: travail, donnees: d, calqueEssai: essai?.calque, verifier: () => essai?.signal?.throwIfAborted()});
  } catch (e) { await menage(); throw e; }
  const kit = path.join(travail, 'remotion');
  if (!lier(path.join(MOTEUR, 'node_modules'), path.join(kit, 'node_modules'))) throw new Error('Impossible de relier le moteur de rendu au montage (droits du dossier ?).');
  const brut = path.join(travail, 'rendu', 'brut.mp4');
  const base = 0.3 + part * 0.5;
  let fragments = null, echantillons;
  let rendues = 0;
  let encodees = 0;
  const suivre = (txt) => {
    for (const m of String(txt).matchAll(/Rendered (\d+)\/(\d+)/g)) rendues = Number(m[1]) / Math.max(1, Number(m[2]));
    for (const m of String(txt).matchAll(/Encoded (\d+)\/(\d+)/g)) encodees = Number(m[1]) / Math.max(1, Number(m[2]));
    prog(base + (0.9 - base) * (rendues * 0.85 + encodees * 0.15));
  };
  try {
    // les images passent en JPEG de haute qualité (95 ; 98 pour la 2K et la 4K d'« Exporter ») : à 80, la qualité par
    // défaut de Remotion, les dégradés et les textes fins perdaient en netteté avant même l'encodage
    const e = Math.min(4, Math.max(0.25, Number(echelle) || 1));
    // un passage seulement (Dérush 12) : de `passage.de` à `passage.a` secondes du montage, en images
    const fpsS = d.sortie.fps;
    const images = passage ? [Math.max(0, Math.round(Number(passage.de) * fpsS)), Math.max(0, Math.round(Number(passage.a) * fpsS) - 1)] : null;
    const total = sequence(d).images;
    const longueur = images ? Math.min(total, images[1]+1) - images[0] : total;
    echantillons = Math.round(longueur * 48000 / fpsS);
    if (images && !(images[1] > images[0])) throw new Error('Le passage à exporter est vide.');
    const rendre = (plus = [], sortie = brut, plage = images, son = null, suivi = suivre) => lancer(process.execPath, [cli(), 'render', 'src/index.ts', 'Montage', sortie, '--props', JSON.stringify({afficherConsignes: false}), '--color-space=bt709', `--crf=${e > 1 ? 15 : 16}`, `--jpeg-quality=${e > 1 ? 98 : 95}`, ...(e !== 1 ? [`--scale=${e}`] : []), ...(plage ? [`--frames=${plage[0]}-${plage[1]}`] : []), ...(son ? ['--audio-codec=pcm-16', '--separate-audio-to='+son] : ['--audio-bitrate=256k']), `--timeout=${DELAI_IMAGE_MS}`, '--log=info', ...argNavigateur(), ...plus],
      {cwd: kit, env: envNode(), signal: essai?.signal, surStdout: (b) => suivi(b.toString()), surStderr: suivi});
    try {
      if (reutiliser && !images && !essai) {
        try {
          fragments = await rendreParFragments(P, {travail, brut, echelle:e,
            progres:p=>prog(base+(0.9-base)*p),
            rendre:({video,wav,debut,fin,progres})=>rendre([], video, [debut,fin-1], wav, txt=>{
              for(const m of txt.matchAll(/Rendered (\d+)\/(\d+)/g)) progres(Number(m[1])/Number(m[2]));
            })});
        } catch (x) {
          // Un cache inaccessible ou un moteur incompatible ne doit pas faire perdre le rendu.
          fragments = {repli:true};
          console.warn('[rendu] Reprise du rendu en entier', String(x.message).slice(-350));
          await effacer(brut, {essais: 4});
        }
      }
      if (!fragments || fragments.repli) await rendre();
    } catch (x) {
      if (!RENDU_DEBORDE.test(String(x.message))) throw x;
      // l'ordinateur était débordé : une seconde fois, plus doucement (deux onglets), depuis le début
      console.error(`[rendu] ${String(x.message).replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').slice(-200)} — nouvel essai avec deux onglets`);
      rendues = 0; encodees = 0;
      await effacer(brut, {essais: 4});
      await rendre(['--concurrency=2']);
    }
  } catch (e) {
    await menage();
    throw new Error(`Le rendu a échoué : ${String(e.message).replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').slice(-600)}`);
  }
  prog(0.9);

  if (essai) {
    try {
      // Même composition, transitions et mixage, sans créer une livraison dans « vidéos ».
      essai.signal?.throwIfAborted();
      await reglerSon(brut, essai.fichier, lufs, echantillons);
      prog(1);
      return {apercu:essai.id, de:passage.de, a:passage.a};
    } finally {await menage();}
  }
  // la vidéo finale, rangée à côté du projet
  const m = new Date();
  const horodatage = `${m.getFullYear()}${p2(m.getMonth() + 1)}${p2(m.getDate())}-${p2(m.getHours())}${p2(m.getMinutes())}${p2(m.getSeconds())}`;
  const dossier = path.join(P.racine, 'vidéos');
  fs.mkdirSync(dossier, {recursive: true});
  // plusieurs vidéos dans le projet : le nom de celle-ci, pour s'y retrouver dans « vidéos »
  const nom = `${slug(d.titre) || 'montage'}${laVideo ? `-${slug(laVideo.nom, 30) || laVideo.id.toLowerCase()}` : ''}-${horodatage}${suffixe ? `-${suffixe}` : ''}`;
  const video = path.join(dossier, `${nom}.mp4`);
  // le son se règle dans le dossier de travail (une ou deux passes) : la vidéo n'arrive dans « vidéos » qu'entière.
  // Écrite sur place, une vidéo coupée (Dérush quitté, une passe qui échoue) y restait, montrée comme une vraie.
  const reglee = path.join(travail, 'rendu', 'final.mp4');
  let son;
  try {
    son = await reglerSon(brut, reglee, lufs == null ? null : Number(lufs), echantillons);
    deplacer(reglee, video);
  } catch (e) { await menage(); throw e; }
  prog(0.95);
  const [{info, controles, fichierPlanche, nomReseau}, raccords] = await Promise.all([
    controlerVideo(P, video, reseau, son, pack.plans_sans_sous_titres ?? 0, d),
    mesurerRaccords(video, {dureeMax: DUREE_RACCORDS_LIVRAISON}).catch(() => null),
  ]);
  const avisRaccords = controleRaccords(raccords);
  if (avisRaccords) controles.push(avisRaccords);
  const planchePrete = !!fichierPlanche;

  const de = passage ? Math.round(passage.de * d.sortie.fps) / d.sortie.fps : 0;
  const a = passage ? Math.round(passage.a * d.sortie.fps) / d.sortie.fps : Infinity;
  const passages = sequence(d).segs.filter((s) => s.it.media && s.fin > de && s.debut < a).map(({it,debut,fin}) => {
    const vitesse = vitesseDe(it) * (it.envers ? -1 : 1);
    return {plan:it.id,media:it.envers?.media ?? it.media,debut:Math.max(debut,de)-de,fin:Math.min(fin,a)-de,
      source:(it.envers ? it.envers.sortie-it.entree : it.entree) + Math.max(0,de-debut)*vitesse,vitesse};
  });
  const paroles = texteDesMots((lireJson(path.join(travail,'sous-titres','mots.json'))?.mots ?? [])
    .filter((m) => m.fin > de && m.debut < a)).slice(0,250000);
  const incrustations=d.superpositions.filter(it=>it.debut<Math.min(info.duree+de,a)&&it.debut+it.sortie-it.entree>de);
  const ids=[...new Set([...passages,...incrustations].map(x=>x.media).filter(Boolean))];
  const resultat = {
    edition_youtube:editionYoutube(d,info,{ids,registre,effets:effetsFilm,de,script:passage?null:script,marqueurs:passage?[]:d.marqueurs}),
    ...(fragments ? {fragments} : {}),
    passages, revision:fichierLivre(P,`${nom}.mp4`),
    textes_controle:[paroles,...d.indications.map((i)=>i.reglages?.texte ?? i.texte ?? i.titre),...d.montage.map((i)=>i.titre),...Object.values(d.textes_par_sequence?.[d.sequence]?.langues ?? {}).flat().map((r)=>r.texte)].filter(Boolean),
    video, nom: `${nom}.mp4`, dossier, planche: planchePrete ? fichierPlanche : null, reseau, reseau_nom: nomReseau,
    duree: arrondi(info.duree, 2), largeur: info.largeur, hauteur: info.hauteur, fps: info.fps, taille: info.taille, taille_lisible: tailleLisible(info.taille),
    lufs: son.apres?.i ?? null, crete_dbtp: son.apres?.tp ?? null, controles, avertissements: pack.avertissements, effets: pack.effets, cree_le: m.toISOString(),
    ...(laVideo ? {sequence: laVideo} : {}),
  };
  ecrireJson(path.join(dossier, `${nom}.json`), resultat, 2);
  if (!passage) {
    reprendreCouverture(P, {sequence: sequenceRendue}, resultat.nom);
    signalerLivraison(P,sequenceRendue,resultat.nom);
  }
  await menage();
  prog(1);
  return resultat;
}
