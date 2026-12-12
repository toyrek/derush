// Dérush — l'œil de ChatGPT : un modèle de ChatGPT qui entend (GPT-6.3 Astra) regarde ET écoute une vidéo, avec le
// forfait ChatGPT de la personne (par Codex : aucune clé). C'est une voie de plus pour le réalisateur
// (lib/gemini-api.mjs : « chatgpt », à côté de la commande Gemini et de la clé), choisie par la personne.
//   - Codex n'a pas d'entrée « vidéo ». Dérush prépare donc la matière dans un dossier à part (« le plateau ») : des
//     planches d'images marquées de leur temps (deux images par seconde pour un passage court, une par seconde
//     ensuite, moins au-delà de six minutes) et le son en entier, par morceaux d'une minute (MP3, écrits en base64).
//   - Le modèle les ouvre lui-même avec les deux gestes de son outil « exec » : image(view_image(…)) pour une
//     planche, audio("data:audio/mpeg;base64,…") pour un morceau de son. Il entend alors le son lui-même (les paroles,
//     la musique, les bruits), sans programme de transcription. Dérush lui donne le script tout fait.
//   - Lecture seule (bac à sable « read-only »), pas de web ; connecteurs, plugins, applications et mémoire coupés.
//   - La réponse n'est gardée que si le journal de la session montre chaque planche vue et chaque morceau écouté.
//   - Jamais avec un forfait à bout : ChatGPT continuerait en dépensant les crédits du compte.
// Vérifié le 11 déc. 2026 avec Codex 0.177.1 et GPT-6.3 Astra : paroles mot pour mot, bips et textes à l'écran d'une
// vidéo de synthèse rendus avec leurs temps ; une commande rend jusqu'à 1 Mio de sortie (un morceau de son en fait
// 0,3). DERUSH_CODEX nomme une fausse commande dans les essais.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {ffmpeg, lancer, FFPROBE, POLICE_GRAS} from './outils.mjs';
import {cheminFiltre} from './couleurs.mjs';
import {lier} from './plateforme.mjs';
import {lireReglages} from './reglages.mjs';
import {commandeLancement, envIA, connecteursCodex, fonctionsACouper, argsFonctionsCoupees, etatCodex, etatCodexGarde} from './ia.mjs';
import {QUOTA_ATTEINT, noterQuotaAtteint, etatQuotas, lireQuotaCodex} from './quotas.mjs';
import {compteActif, envCompte, maisonCodex} from './comptes.mjs';
import {catalogueIA, rafraichirCatalogue} from './modeles-ia.mjs';
import {listerCompetences} from './competences.mjs';
import {sessionDe} from './graphiste.mjs';
import {aBout} from './equipe.mjs';

export class ErreurOeil extends Error {
  constructor(genre, message) { super(message); this.genre = genre; }
}

/** Le plus long passage regardé d'un coup (au-delà : le début seulement, et c'est dit au modèle). */
export const DUREE_MAX_S = 30 * 60;
/** Le nombre d'images au plus pour un passage : une par seconde jusqu'à six minutes, espacées ensuite. */
export const IMAGES_MAX = 360;
// Un raccord ou un titre rapide se juge sur un court passage. Garder au plus 40 images en détail.
export const MOUVEMENT_MAX_S = 4;
/** La durée d'un morceau de son. 60 s en MP3 mono à 32 kb/s : 0,24 Mo, soit 0,32 Mo en base64 (Codex coupe à 1 Mio). */
export const MORCEAU_S = 60;
const PLANCHE = {largeur: 1560, hauteur: 1100};
const court = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const pair = (n) => Math.max(2, Math.round(n / 2) * 2);
const secondes = (t) => (Number.isInteger(t) ? `${t}` : t.toFixed(1).replace('.', ','));
const temps = (t) => Math.round(t * 1000) / 1000;

// ——— le modèle : celui du compte qui entend ———
/** Les modèles de ChatGPT qui entendent (le catalogue de Codex dit les entrées de chacun : texte, image, son). */
export function modelesQuiEntendent(catalogue = catalogueIA({rafraichir: false}).codex ?? []) {
  return catalogue.filter((m) => Array.isArray(m.entrees) && m.entrees.includes('audio'));
}
/** Le modèle qui regarde et écoute : celui choisi (« oeil_chatgpt.modele »), sinon le premier du compte qui entend. */
export function modeleOeil(reglages = lireReglages(), liste = modelesQuiEntendent()) {
  return liste.find((m) => m.id === reglages.oeil_chatgpt?.modele) ?? liste[0] ?? null;
}
/**
 * Sa réflexion : celle choisie si le modèle la propose, sinon « medium ». Jamais « ultra » (il confierait le travail à
 * d'autres agents, qui n'ont pas entendu le son) ni un mode sans fin prévue.
 */
export function effortOeil(modele, reglages = lireReglages()) {
  const permis = (modele?.efforts ?? []).filter((e) => !['none', 'minimal', 'ultra', 'persistent'].includes(e));
  const voulu = reglages.oeil_chatgpt?.effort;
  return permis.includes(voulu) ? voulu : permis.includes('medium') ? 'medium' : permis[0] ?? 'medium';
}
/** Ce modèle de ChatGPT entend-il le son ? (`null` : le modèle par défaut de Codex, le premier de son catalogue.) */
export function modeleEntend(id = null, catalogue = catalogueIA({rafraichir: false}).codex ?? []) {
  const m = id ? catalogue.find((x) => x.id === id) : catalogue[0];
  return !!m && Array.isArray(m.entrees) && m.entrees.includes('audio');
}
/**
 * La consigne du monteur quand c'est ChatGPT avec un modèle qui entend : écouter ses rushes là où le texte automatique
 * est douteux, puis regarder ET écouter sa vidéo finie avant de la livrer (la commande derush-ecouter). '' sinon.
 */
export function consigneEcoute(moteur, modele = null, catalogue = undefined) {
  if (moteur !== 'codex' || !modeleEntend(modele, catalogue)) return '';
  return `- Tu entends le son : ton modèle reçoit des images ET du son. Sers-t'en avec \`derush-ecouter <fichier> [--de s --a s]\` (aide : \`derush-ecouter --help\`) : Dérush prépare les images et le son d'un rush, d'un passage ou de ta vidéo, et te donne le script à lancer dans ton outil exec pour les regarder et les écouter toi-même.
  - Pendant le montage : écoute les passages de parole que tu gardes quand le texte automatique semble douteux (un mot bizarre, une phrase qui ne veut rien dire, des mots écrits sur une musique) ; écris tes sous-titres d'après ce que tu entends, et garde les temps de la transcription pour couper.
  - Pour un mixage seul, ajoute \`--sans-images\`. Sur un raccord, un titre animé ou un effet rapide, isole une à quatre secondes avec \`derush-ecouter rendu/final.mp4 --mouvement --de 7 --a 9\` (exemple pour une coupe à 8 s). Tu reçois dix images par seconde et le son. Vérifie le sens du mouvement, les sauts, les voix coupées, les entrées et sorties de texte. Ce sont des échantillons, un défaut plus bref peut t'échapper.
  - Avant de livrer une vidéo, regarde ET écoute tout le rendu (\`derush-ecouter rendu/final.mp4\` ou le fichier que tu livres). Au-delà de 30 minutes, reprends à la fin de chaque passage préparé. Vérifie les mots, la lisibilité et la synchronisation des sous-titres, la place de la musique sous les voix, les silences, les clics et la cohérence entre image et récit. Corrige, rends de nouveau, puis vérifie le passage corrigé (deux passes au plus). Si une lecture échoue, reprends ce passage et précise toute limite restante. Ne prétends jamais avoir contrôlé une partie manquante.`;
}
/** Le nom d'un modèle de ChatGPT, comme son catalogue le dit (« GPT-6.3-Astra ») ; sinon son identifiant. */
export const nomDuModele = (id) => (catalogueIA({rafraichir: false}).codex ?? []).find((m) => m.id === id)?.nom ?? String(id ?? 'ChatGPT');
/** L'œil de ChatGPT est-il prêt (Codex connecté, un modèle qui entend dans son catalogue) ? Sans rien lancer. */
export function chatgptPret() {
  const e = etatCodexGarde();
  if (!e) { etatCodex().catch(() => {}); return false; }
  return !!e.ok && !!modeleOeil();
}
/**
 * Avant de confier le regard à ChatGPT : si aucun modèle qui entend n'est connu (un catalogue jamais lu : Dérush tout
 * juste installé, ou lu par une version d'avant les « entrées » des modèles), le catalogue de Codex est relu maintenant
 * au lieu de répondre « aucun modèle n'entend ». Vingt secondes au plus : une mise à jour de Codex, plus longue,
 * continue en fond, et la personne réessaie. Rien n'est consommé (`codex debug models`). Rend vrai si un modèle entend.
 */
export async function lireModelesQuiEntendent({delai = 20000} = {}) {
  if (modelesQuiEntendent().length) return true;
  const e = etatCodexGarde() ?? await etatCodex().catch(() => null);
  if (!e?.ok) return false;
  let minuteur = null;
  await Promise.race([rafraichirCatalogue().catch(() => {}), new Promise((fini) => { minuteur = setTimeout(fini, delai); })]);
  clearTimeout(minuteur);
  return modelesQuiEntendent().length > 0;
}
const QUART_D_HEURE = 15 * 60e3;
const DEUX_MINUTES = 2 * 60e3;
/**
 * Le forfait ChatGPT est-il assez entamé (80 % d'une fenêtre, ou à bout) pour que le dérushage en fond s'arrête et garde
 * le reste au montage ? Rend l'état du quota, ou null. Seule une mesure de moins d'un quart d'heure compte : une vieille
 * mesure (le forfait s'est peut-être rechargé depuis) n'arrête rien. Un dérushage demandé par la personne (« Analyser »),
 * lui, va jusqu'au bout.
 */
export function forfaitAGarder(q = etatQuotas().codex, maintenant = Date.now()) {
  const age = maintenant - Date.parse(q?.vu_le);
  return q?.connu && ['presque', 'atteint'].includes(q.statut) && age >= 0 && age <= QUART_D_HEURE ? q : null;
}
/**
 * Relit le quota du compte ChatGPT par l'app-server de Codex : rien n'est consommé. Une mesure de moins de deux minutes
 * est gardée telle quelle (pas un app-server par rush).
 */
export async function relireQuotaChatgpt() {
  try {
    const e = etatCodexGarde();
    if (!e?.ok) return etatQuotas().codex ?? null;
    const compte = compteActif('codex').id;
    const age = Date.now() - Date.parse(etatQuotas().codex?.vu_le);
    await lireQuotaCodex(e.chemin, {forcer: !(age >= 0 && age <= DEUX_MINUTES), env: {...envIA([], false), ...envCompte('codex', compte)}, compte});
  } catch { /* la mesure d'avant reste */ }
  return etatQuotas().codex ?? null;
}
/** Pour Connexions et « Ton équipe » : {pret, modele, nom, effort, modeles, pourquoi}. */
export function etatOeilChatgpt() {
  const e = etatCodexGarde();
  const liste = modelesQuiEntendent();
  const m = modeleOeil(lireReglages(), liste);
  const pret = !!e?.ok && !!m;
  return {pret, modele: m?.id ?? null, nom: m?.nom ?? null, effort: m ? effortOeil(m) : null,
    modeles: liste.map((x) => ({id: x.id, nom: x.nom, efforts: (x.efforts ?? []).filter((n) => !['none', 'minimal', 'ultra'].includes(n))})),
    pourquoi: pret ? null : !e?.ok ? (e?.pourquoi ?? 'Codex n’est pas connecté à ton compte ChatGPT.') : 'Aucun modèle de ton compte ChatGPT n’entend le son : il faut GPT-6.3 Astra (un Codex à jour le propose).'};
}

// ——— la matière : des planches d'images marquées de leur temps, le son par morceaux ———
/** Ce qu'il y a dans un fichier : {duree, largeur, hauteur (à l'endroit), image, son}. */
export async function sonder(fichier) {
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:stream_disposition=attached_pic:stream_side_data=rotation:stream_tags=rotate:format=duration', '-of', 'json', fichier]);
  const j = JSON.parse(String(out));
  const v = (j.streams ?? []).find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const tourne = Math.abs(Number(v?.side_data_list?.find((x) => x.rotation != null)?.rotation ?? v?.tags?.rotate ?? 0)) % 180 === 90;
  const [l, h] = v ? (tourne ? [v.height, v.width] : [v.width, v.height]) : [0, 0];
  return {duree: Number(j.format?.duration) || 0, largeur: Number(l) || 0, hauteur: Number(h) || 0, image: !!v && l > 0 && h > 0, son: (j.streams ?? []).some((s) => s.codec_type === 'audio')};
}
/**
 * Le plan des planches d'un passage : le pas entre deux images, la taille d'une case et la grille. Un passage court
 * (48 images au plus) a des cases plus grandes : on y lit mieux un texte filmé ou un visage.
 */
export function planPlanches(duree, largeur, hauteur, mouvement = false) {
  const d = Math.max(mouvement ? 0.1 : 0.5, Number(duree) || 0);
  if (mouvement && d > MOUVEMENT_MAX_S + 1e-6) throw new ErreurOeil('autre', 'Le contrôle du mouvement couvre quatre secondes au plus.');
  const pas = mouvement ? 0.1 : d <= 20 ? 0.5 : d <= IMAGES_MAX ? 1 : Math.ceil(d / IMAGES_MAX);
  // Ne pas compter une image en plus à cause du reste de la division par 0,1.
  const images = Math.max(1, Math.ceil(d / pas - 0.25 - 1e-6));
  const a = Math.min(2.5, Math.max(0.4, largeur > 0 && hauteur > 0 ? largeur / hauteur : 16 / 9));
  const surface = images <= 48 ? 150000 : 83000;
  const l = pair(Math.sqrt(surface * a));
  const h = pair(l / a);
  const colonnes = Math.max(1, Math.floor(PLANCHE.largeur / l));
  const lignes = Math.max(1, Math.floor(PLANCHE.hauteur / h));
  return {pas, images, case: {largeur: l, hauteur: h}, colonnes, lignes, par_planche: colonnes * lignes};
}
/**
 * Prépare dans `dossier` ce que le modèle regarde et écoute : planche-001.jpg… (chaque image porte son temps) et
 * son-01.b64… (le son en MP3, en base64, un morceau par minute). `de`, `a` : un passage du fichier (les temps écrits et
 * rendus restent alors ceux du fichier) ; `images: false` : le son seul. Renvoie {duree, debut, coupe, pas, planches:
 * [{fichier, de, a, images}], sons: [{fichier, de, a, mime, taille, empreinte}]}.
 */
export async function preparerMatiere(fichier, dossier, {dureeMax = DUREE_MAX_S, de = 0, a = null, images = true, mouvement = false, info = null} = {}) {
  const s = info ?? await sonder(fichier);
  if (!s.image && !s.son) throw new ErreurOeil('autre', 'Ce fichier n’a ni image ni son.');
  const debut = mouvement ? temps(Math.max(0, Number(de) || 0)) : Math.round(Math.min(Math.max(0, Number(de) || 0), Math.max(0, (s.duree || 0) - 0.2)) * 10) / 10;
  const voulue = Math.max(0, (a != null && Number.isFinite(Number(a)) ? Math.min(Number(a), s.duree || 0) : s.duree || 0) - debut);
  const duree = Math.min(voulue, dureeMax);
  if (!(duree > 0)) throw new ErreurOeil('autre', s.duree > 0 ? 'Ce passage est vide.' : 'La durée de ce fichier est illisible.');
  const passage = debut > 0 || voulue < (s.duree || 0) - 0.05;
  const avant = debut > 0 ? ['-ss', String(debut)] : [];
  const borne = passage || voulue > dureeMax + 0.5 ? ['-t', String(duree)] : [];
  const planches = [];
  let plan = null;
  if (s.image && images) {
    plan = planPlanches(duree, s.largeur, s.hauteur, mouvement);
    const {pas, colonnes, lignes} = plan;
    // le temps de chaque image, écrit dessus : le début du passage + n × pas (les images sortent du filtre fps à 0, pas,
    // 2 pas…), au dixième quand il n'est pas entier
    const dixiemes = `round((${debut}+n*${pas})*10)`;
    const texte = pas < 1 || !Number.isInteger(debut) ? `%{eif\\:trunc(${dixiemes}/10)\\:d},%{eif\\:mod(${dixiemes}\\,10)\\:d} s` : `%{eif\\:${debut}+n*${pas}\\:d} s`;
    const marque = `drawtext=fontfile=${cheminFiltre(POLICE_GRAS)}:text='${texte}':fontsize=20:fontcolor=white:box=1:boxcolor=0x000000@0.7:boxborderw=5:x=6:y=h-th-8`;
    const filtre = (avec) => [`setpts=PTS-STARTPTS`, `fps=fps=${pas < 1 ? 1 / pas : `1/${pas}`}:round=up`,
      ...(mouvement ? [`trim=end_frame=${plan.images}`] : []),
      `scale=${plan.case.largeur}:${plan.case.hauteur}:force_original_aspect_ratio=decrease`, `pad=${plan.case.largeur}:${plan.case.hauteur}:(ow-iw)/2:(oh-ih)/2:color=black`, 'setsar=1',
      ...(avec ? [marque] : []), `tile=${colonnes}x${lignes}:padding=4:margin=4:color=0x0c0c11`].join(',');
    const faire = (avec) => ffmpeg(['-y', ...avant, ...borne, '-i', fichier, '-map', '0:v:0', '-an', '-vf', filtre(avec), '-q:v', '5', path.join(dossier, 'planche-%03d.jpg')], {duree});
    let marquees = true;
    try {
      if (!POLICE_GRAS) throw new Error('sans police');
      await faire(true);
    } catch {
      // sans police (ou un FFmpeg qui ne sait pas écrire) : les planches sans les temps, que la demande donne alors en clair
      marquees = false;
      await faire(false);
    }
    const noms = fs.readdirSync(dossier).filter((n) => /^planche-\d+\.jpg$/.test(n)).sort();
    if (mouvement && !noms.length) throw new ErreurOeil('autre', 'Aucune image à cet instant. Élargis le passage vers le début.');
    noms.forEach((n, k) => {
      const premiere = k * plan.par_planche;
      const combien = Math.min(plan.par_planche, Math.max(1, plan.images - premiere));
      planches.push({fichier: n, de: temps(debut + premiere * pas), a: temps(debut + Math.min(duree, (premiere + combien - 1) * pas)), images: combien});
    });
    plan.marquees = marquees;
  }
  const sons = [];
  if (s.son) {
    // MP3 d'abord (entendu à coup sûr) ; un FFmpeg sans encodeur MP3 : de l'AAC, que le modèle lit aussi
    const essais = [{ext: 'mp3', mime: 'audio/mpeg', codec: ['-c:a', 'libmp3lame', '-b:a', '32k']}, {ext: 'm4a', mime: 'audio/mp4', codec: ['-c:a', 'aac', '-b:a', '40k']}];
    for (const e of essais) {
      try {
        await ffmpeg(['-y', ...avant, ...borne, '-i', fichier, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '16000', ...e.codec, '-f', 'segment', '-segment_time', String(MORCEAU_S), '-reset_timestamps', '1', path.join(dossier, `son-%02d.${e.ext}`)], {duree});
        const noms = fs.readdirSync(dossier).filter((n) => new RegExp(`^son-\\d+\\.${e.ext}$`).test(n)).sort();
        noms.forEach((n, k) => {
          const b64 = fs.readFileSync(path.join(dossier, n)).toString('base64');
          fs.rmSync(path.join(dossier, n), {force: true});
          const depuis = k * MORCEAU_S;
          if (depuis >= duree || b64.length < 400) return; // un dernier morceau vide
          const f = n.replace(/\.\w+$/, '.b64');
          fs.writeFileSync(path.join(dossier, f), b64);
          sons.push({fichier: f, de: temps(debut + depuis), a: temps(debut + Math.min(duree, depuis + MORCEAU_S)), mime: e.mime, taille: b64.length, empreinte: createHash('sha256').update(b64).digest('hex')});
        });
        break;
      } catch { for (const n of fs.readdirSync(dossier)) if (/^son-\d+\./.test(n)) fs.rmSync(path.join(dossier, n), {force: true}); }
    }
  }
  if (!planches.length && !sons.length) throw new ErreurOeil('autre', 'Dérush n’a pu préparer ni les images ni le son de ce fichier.');
  return {duree, debut, coupe: voulue > dureeMax + 0.5 ? debut + voulue : null, pas: plan?.pas ?? null, marquees: plan?.marquees ?? false, par_planche: plan?.par_planche ?? 0, colonnes: plan?.colonnes ?? 0, planches, sons, a_du_son: s.son, a_des_images: s.image};
}

/**
 * Le script que le modèle lance dans son outil « exec » : chaque planche montrée, chaque morceau de son donné à
 * entendre, dans l'ordre du temps (un morceau de son vient après les images de sa minute). Un morceau coupé par Codex
 * (sortie trop longue) n'est pas donné : le script le dit, et Dérush écarte alors la réponse.
 */
export function scriptOeil(matiere, dossier) {
  const etapes = [...matiere.planches.map((p) => ({genre: 'image', quand: p.de, ...p})), ...matiere.sons.map((s) => ({genre: 'son', quand: s.a - 0.001, ...s}))]
    .sort((x, y) => x.quand - y.quand || (x.genre === 'image' ? -1 : 1));
  const L = ['// @exec: {"yield_time_ms": 900000, "max_output_tokens": 200000}',
    `const D = ${JSON.stringify(dossier.replaceAll('\\', '/'))};`,
    'let manques = 0;',
    'const voir = async (f, quoi) => { try { const r = await tools.view_image({path: D + "/" + f}); text(quoi); image(r.image_url); } catch (e) { manques++; text("ÉCHEC, planche non vue : " + f + " (" + e + ")"); } };',
    'const ecouter = async (f, mime, taille, quoi) => { try { const r = await tools.exec_command({cmd: "cat " + f, workdir: D, yield_time_ms: 30000, max_output_tokens: 2000000}); const b = String(r.output ?? "").replace(/\\s+/g, ""); if (b.length !== taille) { manques++; text("ÉCHEC, son incomplet : " + f + " (" + b.length + " caractères sur " + taille + ")"); return; } text(quoi); audio("data:" + mime + ";base64," + b); } catch (e) { manques++; text("ÉCHEC, son non entendu : " + f + " (" + e + ")"); } };'];
  for (const e of etapes) {
    L.push(e.genre === 'image'
      ? `await voir(${JSON.stringify(e.fichier)}, ${JSON.stringify(`Images de ${secondes(e.de)} s à ${secondes(e.a)} s :`)});`
      : `await ecouter(${JSON.stringify(e.fichier)}, ${JSON.stringify(e.mime)}, ${e.taille}, ${JSON.stringify(`Le son de ${secondes(e.de)} s à ${secondes(e.a)} s :`)});`);
  }
  L.push('text(manques ? "Lecture incomplète. Éléments à revoir : " + manques : "Fin : tout a été montré et donné à entendre.");');
  return L.join('\n');
}
/** Ce que la demande dit de la matière, avant le script. */
export function modeDEmploi(matiere, dossier) {
  const p = matiere.planches;
  const s = matiere.sons;
  const L = ['## Comment regarder et écouter', `Ce passage (${secondes(Math.round(matiere.duree * 10) / 10)} s) est déjà préparé pour toi dans ce dossier ; les temps partent de 0, au début du passage.`];
  if (matiere.coupe) L.push(`Attention : le fichier dure ${Math.round(matiere.coupe)} s, tu n'en reçois que les ${Math.round(matiere.duree)} premières secondes. Ne décris rien au-delà, et dis-le dans ta réponse.`);
  if (p.length) {
    L.push(`- L'image : ${p.length} planche${p.length > 1 ? 's' : ''}, une image toutes les ${secondes(matiere.pas)} s, de gauche à droite puis ligne par ligne${matiere.marquees ? ' ; chaque image porte son temps, en secondes, en bas à gauche' : ` (${matiere.colonnes} par ligne, ${matiere.par_planche} par planche ; la première image d'une planche est au temps annoncé juste avant elle)`}. Entre deux images, tu ne vois rien : un geste bref peut t'échapper, le son t'aide à le situer.`);
  } else L.push('- Pas d\'image : c\'est un son seul.');
  if (s.length) L.push(`- Le son : en entier, en ${s.length} morceau${s.length > 1 ? 'x' : ''} d'une minute au plus. Tu l'entends toi-même : les paroles (mot pour mot), les voix, la musique, les bruits, les silences.`);
  else L.push(matiere.a_du_son ? '- Le son n\'a pas pu être préparé : tu n\'as que les images. Dis-le dans ta réponse, et ne décris aucun son.' : '- Ce passage n\'a pas de son : ne décris aucun son.');
  L.push('', 'Lance le script ci-dessous dans ton outil exec, tel quel et une seule fois : il te montre chaque planche et te fait entendre chaque morceau de son, dans l\'ordre du temps. N\'utilise aucun programme de transcription. À part ce script et la lecture de tes compétences (.agents/skills/), aucune commande, aucun autre outil ; n\'écris aucun fichier, ne va pas sur le web. Si le script écrit « ÉCHEC », dis dans ta réponse ce qui a manqué au lieu de l\'inventer. Puis réponds seulement ce qui est demandé plus haut.',
    '', '=== LE SCRIPT ===', scriptOeil(matiere, dossier), '=== FIN DU SCRIPT ===');
  return L.join('\n');
}

// ——— lancer Codex, lire sa réponse, vérifier qu'il a regardé et écouté ———
/** Les arguments de `codex exec` pour regarder : lecture seule, pas de web, la demande sur l'entrée standard. */
export function argsOeil({modele = null, effort = 'medium', aCouper = [], eteindre = []} = {}) {
  const coupes = aCouper.filter((n) => /^[A-Za-z0-9_-]+$/.test(n)).flatMap((n) => ['-c', `mcp_servers.${n}.enabled=false`]);
  return ['exec', '--json', '--skip-git-repo-check', '-s', 'read-only', '-c', 'web_search="disabled"', '-c', `model_reasoning_effort="${/^[a-z]{2,12}$/.test(effort) ? effort : 'medium'}"`,
    ...(modele && /^[\w.:-]{2,60}$/.test(modele) ? ['-m', modele] : []), ...coupes, ...argsFonctionsCoupees(eteindre), '-'];
}
/**
 * Ce que le journal d'une session de Codex montre : les images et les sons que le modèle a vraiment reçus (les sorties de
 * son outil « exec »). Renvoie {images, sons: [empreintes]} ; null si le journal est illisible.
 */
export function vuEtEntendu(fichierSession) {
  let texte;
  try { texte = fs.readFileSync(fichierSession, 'utf8'); } catch { return null; }
  const images = new Set();
  const sons = new Set();
  const charge = (u) => String(u ?? '').slice(String(u ?? '').indexOf(',') + 1);
  const empreinte = (t) => createHash('sha256').update(t).digest('hex');
  for (const l of texte.split('\n')) {
    if (!l.includes('call_output')) continue;
    let j;
    try { j = JSON.parse(l); } catch { continue; }
    const sortie = j?.payload?.output;
    for (const x of Array.isArray(sortie) ? sortie : []) {
      if (x?.type === 'input_image' && x.image_url) images.add(empreinte(charge(x.image_url)));
      if (x?.type === 'input_audio' && (x.audio_url ?? x.input_audio?.data)) sons.add(empreinte(charge(x.audio_url ?? x.input_audio.data)));
    }
  }
  const resultat = {images: images.size, sons: [...sons]};
  // Le monteur voit aussi des rushes. Pour la livraison, retrouver les planches du bon rendu.
  Object.defineProperty(resultat, 'planches', {value: images});
  return resultat;
}
// après la fin de son tour, Codex a ce temps pour se fermer ; sinon Dérush l'arrête (vu le 11 déc. 2026 : il restait ouvert).
// DERUSH_OEIL_GRACE_MS : un autre délai, pour les essais
const GRACE = Number(process.env.DERUSH_OEIL_GRACE_MS) > 0 ? Number(process.env.DERUSH_OEIL_GRACE_MS) : 20000;
const genreDe = (m) => (QUOTA_ATTEINT.test(m) || /usage.?limit|UsageLimitExceeded|rate.?limit|\b429\b/i.test(m) ? 'quota'
  : /not logged in|login|unauthori[sz]ed|\b401\b/i.test(m) ? 'commande'
    : /stream (?:was )?(?:interrupted|disconnected|closed)|overloaded|unavailable|high demand|try again|temporar|timed? ?out|\b50[023]\b/i.test(m) ? 'occupe' : 'autre');

/**
 * Demande à ChatGPT de regarder ET d'écouter un fichier (vidéo ou son), puis de répondre à une consigne ; ou, si
 * `quoi` n'est pas « la vidéo », de lire un document et d'y répondre. `role` : le texte d'AGENTS.md (le rôle du
 * réalisateur). Renvoie {texte, modele, sourd, usage, vu}.
 */
export async function demanderParChatgpt(fichier, consigne, {role = '', delai = 15 * 60e3, quoi = 'la vidéo', modele = null, effort = null, competences = true, essais = 2} = {}) {
  const etat = await etatCodex();
  if (!etat?.ok) throw new ErreurOeil('commande', etat?.pourquoi ?? 'Codex n’est pas connecté à ton compte ChatGPT : Connexions › Codex › Me connecter.');
  const m = (modele && modelesQuiEntendent().find((x) => x.id === modele)) || modeleOeil();
  if (!m) throw new ErreurOeil('commande', 'Aucun modèle de ton compte ChatGPT n’entend le son : il faut GPT-6.3 Astra (un Codex à jour le propose).');
  // jamais avec un forfait à bout : ChatGPT continuerait en dépensant les crédits de ce compte
  if (aBout('codex')) throw new ErreurOeil('quota', 'Le forfait de ce compte ChatGPT est à bout : il ne regarde plus rien pour le moment (Dérush ne dépense jamais ses crédits pour un dérushage).');
  const compte = compteActif('codex').id;
  const maison = maisonCodex(compte);
  const env = {...envIA([], false), ...envCompte('codex', compte)};
  const plateau = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-plateau-'));
  const media = quoi === 'la vidéo';
  try {
    if (role) fs.writeFileSync(path.join(plateau, 'AGENTS.md'), role);
    if (competences) {
      const base = path.join(plateau, '.agents', 'skills');
      fs.mkdirSync(base, {recursive: true});
      for (const c of listerCompetences()) { try { lier(c.dossier, path.join(base, c.nom)); } catch { /* tant pis pour celle-ci */ } }
    }
    let matiere = null;
    let demande;
    if (media) {
      matiere = await preparerMatiere(path.resolve(fichier), plateau);
      demande = `${consigne}\n\n${modeDEmploi(matiere, plateau)}\n`;
    } else {
      const texte = fs.readFileSync(fichier, 'utf8').slice(0, 400000);
      demande = `${consigne}\n\nLe document à lire est ci-dessous, en entier. Tu peux aussi lire tes compétences (.agents/skills/). N'utilise aucun autre outil : ni recherche, ni web, et n'écris aucun fichier. Réponds seulement ce qui est demandé.\n\n=== ${quoi} ===\n${texte}\n=== fin ===\n`;
    }
    const eteindre = await fonctionsACouper(etat.chemin, etat.version);
    const args = argsOeil({modele: m.id, effort: effort ?? effortOeil(m), eteindre, aCouper: connecteursCodex(path.join(maison, 'config.toml'))});
    const {cmd, prefixe} = commandeLancement(etat.chemin);
    const unEssai = async () => {
      const debut = Date.now();
      let fil = null;
      let reponse = '';
      let usage = null;
      let fini = false;
      const erreurs = [];
      const arret = new AbortController();
      let minuteur = null;
      let tampon = '';
      const ligne = (l) => {
        let j;
        try { j = JSON.parse(l); } catch { return; }
        if (j.type === 'thread.started') fil = j.thread_id;
        if (j.type === 'item.completed' && j.item?.type === 'agent_message' && String(j.item.text ?? '').trim()) reponse = String(j.item.text);
        if (j.type === 'turn.failed') erreurs.push(j.error?.message ?? 'Codex a échoué.');
        if (j.type === 'error' && !/reconnect|retry/i.test(String(j.message ?? ''))) erreurs.push(String(j.message ?? ''));
        if (j.type === 'turn.completed') { usage = j.usage ?? null; fini = true; minuteur = setTimeout(() => arret.abort(), GRACE); }
      };
      try {
        await lancer(cmd, [...prefixe, ...args], {cwd: plateau, env, dureeMax: delai, entree: demande, signal: arret.signal,
          surStdout: (x) => { tampon += x.toString(); const L = tampon.split('\n'); tampon = L.pop(); for (const l of L) ligne(l); }});
        if (tampon.trim()) ligne(tampon);
      } catch (e) { if (!fini) erreurs.push(e.message); } finally { clearTimeout(minuteur); }
      if (!fini || !reponse.trim()) {
        const dit = erreurs.join(' · ');
        const genre = genreDe(dit);
        if (genre === 'quota') noterQuotaAtteint('codex', {compte});
        throw new ErreurOeil(dit ? genre : 'vide', genre === 'quota' ? 'Le quota de ChatGPT est atteint : il ne regarde plus rien pour le moment.'
          : genre === 'commande' ? 'Codex n’est plus connecté à ton compte ChatGPT : Connexions › Codex › Me connecter.'
            : `ChatGPT n’a pas répondu${dit ? ` : ${court(dit, 300)}` : '.'}`);
      }
      let vu = null;
      if (media) {
        // la preuve : le journal de la session montre chaque planche et chaque morceau de son remis au modèle
        vu = vuEtEntendu(sessionDe(fil, {home: maison, depuis: debut}) ?? '');
        if (!vu) throw new ErreurOeil('preuve', 'Le journal de la session de Codex est introuvable : rien ne prouve que ChatGPT a regardé et écouté, sa réponse est écartée.');
        const entendus = matiere.sons.filter((s) => vu.sons.includes(s.empreinte)).length;
        if (vu.images < matiere.planches.length || entendus < matiere.sons.length) {
          throw new ErreurOeil('preuve', `ChatGPT a répondu sans tout regarder ni tout écouter (${Math.min(vu.images, matiere.planches.length)} planche${matiere.planches.length > 1 ? 's' : ''} sur ${matiere.planches.length}, ${entendus} morceau${matiere.sons.length > 1 ? 'x' : ''} de son sur ${matiere.sons.length}) : sa réponse est écartée.`);
        }
        vu = {planches: matiere.planches.length, sons: matiere.sons.length, pas: matiere.pas, duree: matiere.duree};
      }
      return {texte: reponse, modele: m.id, nom: m.nom, sourd: media && matiere.a_du_son && !matiere.sons.length, usage, vu};
    };
    let derniere = null;
    for (let k = 0; k < Math.max(1, essais); k++) {
      try { return await unEssai(); } catch (e) {
        derniere = e;
        // un second essai seulement pour une réponse sans preuve, une réponse vide ou un raté passager
        if (!['preuve', 'vide', 'occupe'].includes(e.genre)) break;
      }
    }
    throw derniere.genre === 'preuve' ? new ErreurOeil('autre', derniere.message) : derniere;
  } finally { fs.rmSync(plateau, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); }
}
