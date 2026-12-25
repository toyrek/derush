// Dérush — extraire un passage d'un rush dans un fichier à part, sans réencoder : les images et le son sont recopiés tels
// quels (aucune perte, et quelques secondes suffisent, même en 4K). Le rush d'origine n'est jamais touché. Le fichier va
// dans « passages », dans le dossier du projet ; il ne rejoint pas les médias.
// Une vidéo ne se décode qu'à partir d'une image complète (une « image clé ») : le passage part de celle qui précède le
// choix, et Dérush dit combien de temps avant. À la fin, il s'arrête là où aucune image ne manque.
// Idée de LosslessCut (mifi, GPL-2.0) ; ce code est écrit pour Dérush.
import fs from 'node:fs';
import path from 'node:path';
import {FFPROBE, ffmpeg, lancer, renommer, tailleLisible} from './outils.mjs';
import {placeLibre} from './disque.mjs';
import {slug, arrondi} from './commun.mjs';

// Les conteneurs que FFmpeg sait écrire comme il les a lus. Les autres (.mts, .ts, .mxf, .insv…) deviennent un MP4, un
// MOV ou, si aucun des deux n'accepte leurs pistes, un MKV.
const MEMES = new Set(['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'flv', '3gp', 'mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'oga', 'opus', 'aif', 'aiff', 'caf', 'mka']);
const FAMILLE_MOV = new Set(['mp4', 'm4v', 'mov', 'm4a', '3gp']);
/** Les extensions à essayer, dans l'ordre. Du son non compressé dans un MP4 se lit mal ailleurs : un MOV le porte mieux. */
export function extensionsDuPassage(chemin, {video = true, son = null} = {}) {
  const e = path.extname(chemin).slice(1).toLowerCase();
  if (!video) return [...new Set([...(MEMES.has(e) ? [e] : ['m4a']), 'mka'])];
  const brut = /^pcm_/.test(son ?? '');
  if (MEMES.has(e)) return [...new Set([...(brut && (e === 'mp4' || e === 'm4v') ? ['mov'] : [e]), 'mkv'])];
  return brut ? ['mov', 'mkv'] : ['mp4', 'mov', 'mkv'];
}

// Au-delà, le passage n'aurait plus grand-chose à voir avec le choix (une capture d'écran peut n'avoir qu'une image complète).
export const RECUL_MAX_S = 20;
const AUTREMENT = 'Pose le passage au montage, puis « Exporter ».';
const nombre = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };

/** Ce qu'il faut savoir du fichier : où il commence, sa cadence, ses pistes, sa date et son appareil. */
async function fiche(fichier) {
  let j;
  try {
    const {out} = await lancer(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', fichier]);
    j = JSON.parse(out.toString());
  } catch { throw new Error('Ce fichier ne se lit pas : le passage ne peut pas être extrait.'); }
  const v = (j.streams ?? []).find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic && !s.disposition?.timed_thumbnails);
  const a = (j.streams ?? []).find((s) => s.codec_type === 'audio');
  const [n, d] = String(v?.avg_frame_rate ?? '').split('/').map(Number);
  return {video: v ?? null, son: a?.codec_name ?? null, sons: (j.streams ?? []).filter((s) => s.codec_type === 'audio').map((s) => s.codec_name ?? '?'), debut: nombre(j.format?.start_time) ?? 0, duree: nombre(j.format?.duration), taille: nombre(j.format?.size) ?? 0,
    image: n > 0 && d > 0 ? d / n : 1 / 30, tags: j.format?.tags ?? {}, mov: /\bmov\b/.test(j.format?.format_name ?? ''),
    dolby: (v?.side_data_list ?? []).some((s) => /DOVI/.test(s.side_data_type ?? ''))};
}

/** Les images entre deux temps, dans l'ordre du fichier (pas celui de l'écran) : quand elles se montrent, quand elles se décodent, complètes ou non. */
async function images(fichier, de, a) {
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-select_streams', 'V:0', '-show_entries', 'packet=pts_time,dts_time,flags', '-of', 'csv=p=0',
    '-read_intervals', `${de > 0 ? de.toFixed(6) : ''}%${a.toFixed(6)}`, fichier]);
  return out.toString().split('\n').map((l) => l.trim().split(',')).filter((c) => c.length >= 3)
    .map(([p, d, f]) => ({t: nombre(p) ?? nombre(d), dts: nombre(d), complete: f.includes('K')})).filter((i) => i.t != null);
}

/** L'image complète d'où partir pour montrer l'instant `t`, ou null. On remonte par bonds : elle est le plus souvent à moins de deux secondes. */
async function depart(fichier, f, t) {
  const cible = f.debut + t + f.image / 2;
  for (const recul of [0, 2, 8, RECUL_MAX_S]) {
    const de = f.debut + Math.max(0, t - recul);
    const l = (await images(fichier, t - recul > 0 ? de : 0, cible + 0.2)).filter((i) => i.complete && i.t <= cible);
    if (l.length) return cible - l.at(-1).t <= RECUL_MAX_S + 1 ? l.at(-1).t : null;
    if (!(t - recul > 0)) break;
  }
  return null;
}

/**
 * Où s'arrêter pour qu'aucune image ne manque : dans le fichier, une image peut précéder celles qui se montrent avant elle.
 * Rend la première image laissée dehors (`t`) et l'instant de décodage où couper (`dts`), ou null : aller jusqu'au bout.
 */
export function finPropre(l, cible, image) {
  const reste = new Array(l.length + 1).fill(Infinity);
  for (let k = l.length - 1; k >= 0; k--) reste[k] = Math.min(reste[k + 1], l[k].t);
  // le temps de décodage manque sur les premières images lues d'un MKV : déduit de la suivante qui en porte un
  const dts = (k) => { for (let j = k; j < l.length; j++) if (l[j].dts != null) return l[j].dts - (j - k) * image; return null; };
  let vu = -Infinity;
  for (let k = 0; k < l.length; k++) {
    if (reste[k] >= cible - image / 2 && vu < reste[k]) {
      const ici = dts(k);
      const avant = k ? dts(k - 1) : null;
      return {t: reste[k], dts: ici == null ? reste[k] : avant != null && avant < ici ? (avant + ici) / 2 : ici - image / 2};
    }
    vu = Math.max(vu, l[k].t);
  }
  return null;
}

/** Les images autour de la fin choisie, lues d'un peu avant : un .ts s'ouvre n'importe où dans le fichier, et l'image d'avant compte. */
async function autourDeLaFin(fichier, f, t) {
  let l = [];
  for (const recul of [2, 8, RECUL_MAX_S]) {
    l = await images(fichier, t - recul > 0 ? f.debut + t - recul : 0, f.debut + t + 3);
    if (!(t - recul > 0) || (l.length && l[0].t < f.debut + t - f.image / 2)) break;
  }
  return l;
}

/**
 * Ce que le passage garde des étiquettes du fichier : la date de tournage, avancée jusqu'à son début, et l'appareil ; pour
 * un son, son titre et ses auteurs (les crédits d'une musique). Rien d'autre : un passage se partage, et la position GPS
 * d'un téléphone n'a pas à partir avec lui.
 */
export function etiquettesDuPassage(tags, debut, video = true) {
  const lire = (re) => Object.entries(tags ?? {}).find(([k, v]) => re.test(k) && typeof v === 'string' && v.trim())?.[1].trim().slice(0, 200);
  // certains logiciels écrivent la date deux fois, et FFprobe rend « date;date »
  const quand = Date.parse((lire(/^creation_time$/i) ?? '').split(';')[0]);
  const l = Number.isFinite(quand) ? [['creation_time', new Date(quand + debut * 1000).toISOString()]] : [];
  const noms = video ? [['make', /^(com\.apple\.quicktime\.make|com\.android\.manufacturer|make)$/i], ['model', /^(com\.apple\.quicktime\.model|com\.android\.model|model)$/i]]
    : ['title', 'artist', 'album', 'album_artist', 'composer', 'date', 'genre', 'copyright'].map((n) => [n, new RegExp(`^${n}$`, 'i')]);
  for (const [nom, re] of noms) { const v = lire(re); if (v) l.push([nom, v]); }
  return l;
}

/** Un nom libre (« -2 », « -3 »… s'il est pris) : jamais par-dessus un fichier. */
function libre(f) {
  const {dir, name, ext} = path.parse(f);
  for (let i = 1; ; i++) { const g = i === 1 ? f : path.join(dir, `${name}-${i}${ext}`); if (!fs.existsSync(g)) return g; }
}
const virgule = (t) => (Math.round(t * 100) / 100).toFixed(2).replace('.', ',');
// au millionième de seconde, vers le haut : arrondi vers le bas, FFmpeg repartirait de l'image complète d'avant
const micro = (t) => (Math.ceil(t * 1e6 - 1e-3) / 1e6).toFixed(6);

/**
 * Copie le passage d'un média (de `entree` à `sortie`, en secondes) dans un fichier à part, sans réencoder. Rend
 * {chemin, nom, debut, fin, duree, avant, apres, taille, taille_lisible} : `avant` et `apres` disent de combien il déborde.
 */
export async function extrairePassage(P, m, entree, sortie, prog = () => {}) {
  if (m?.type !== 'video' && m?.type !== 'audio') throw new Error('Seul un passage d’une vidéo ou d’un son s’extrait ainsi.');
  const source = path.resolve(String(m.chemin ?? ''));
  if (!m.chemin || !fs.existsSync(source)) throw new Error(`Le fichier d’origine de « ${m.nom} » n’est plus là : rebranche son disque, ou retrouve-le dans les médias.`);
  const f = await fiche(source);
  const total = f.duree ?? m.duree ?? 0;
  const a = Math.max(0, Number(entree) || 0);
  const b = Math.min(sortie == null ? total : Number(sortie) || 0, total);
  if (!(b - a > 0.04)) throw new Error('Le passage est vide.');

  // d'où partir, où s'arrêter
  let debut = a;
  let fin = b;
  let couper = null; // la limite des images, en temps de décodage
  if (f.video) {
    const d = await depart(source, f, a);
    if (d == null) throw new Error(`Ce rush a trop peu d’images complètes : sans perte, le passage commencerait plus de ${RECUL_MAX_S} s avant ton choix. ${AUTREMENT}`);
    debut = Math.max(0, d - f.debut);
    if (b < total - f.image) {
      const e = finPropre(await autourDeLaFin(source, f, b), f.debut + b, f.image);
      if (e) { fin = Math.min(total, e.t - f.debut); couper = e.dts - f.debut; } else fin = total;
    } else fin = total;
  }

  const dossier = path.join(P.racine, 'passages');
  fs.mkdirSync(dossier, {recursive: true});
  const poids = total > 0 ? (f.taille * (fin - debut)) / total : 0;
  const place = placeLibre(dossier);
  if (place != null && place < poids * 1.1 + 200e6) throw new Error(`Pas assez de place : ce passage pèse environ ${tailleLisible(poids)}, il reste ${tailleLisible(place)} sur le disque du projet.`);

  const etiquettes = ['-map_metadata', '-1', ...etiquettesDuPassage(f.tags, debut, !!f.video).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]), ...(f.video ? ['-metadata:s:v:0', 'timecode='] : [])];
  const de = debut > 0 ? ['-ss', micro(debut)] : [];
  const jusqua = (t) => (t == null ? [] : ['-t', micro(t - debut)]);
  const finSon = !f.video || fin < total ? fin : null;
  // la vidéo et le son sont lus à part : leurs limites ne tombent pas au même endroit du fichier
  const entrees = f.video
    ? [...de, ...jusqua(couper), '-i', source, ...(f.son ? [...de, ...jusqua(finSon), '-i', source] : []), '-map', '0:V:0', ...(f.son ? ['-map', '1:a'] : [])]
    : [...de, ...jusqua(finSon), '-i', source, '-map', '0:a'];

  const travail = fs.mkdtempSync(path.join(dossier, '.passage-'));
  try {
    let refus = null;
    for (const ext of extensionsDuPassage(source, {video: !!f.video, son: f.son})) {
      const mov = FAMILLE_MOV.has(ext);
      const essai = path.join(travail, `passage.${ext}`);
      try {
        await ffmpeg(['-y', '-v', 'error', ...entrees, '-c', 'copy', ...(f.video ? ['-copypriorss', '0'] : []), ...etiquettes,
          ...(mov ? ['-movflags', '+faststart', '-write_tmcd', '0'] : []),
          ...(mov && f.dolby ? ['-strict', 'unofficial'] : []), ...(mov && !f.mov && f.video?.codec_name === 'hevc' ? ['-tag:v', 'hvc1'] : []), essai], {duree: fin - debut, prog});
        // relu avant d'être annoncé. Un saut mal tombé donnerait un fichier plus court ou plus long que prévu ; et FFmpeg
        // recopie sans rien dire un son qu'il ne saura plus relire (le LPCM d'un caméscope dans un MOV).
        const r = await fiche(essai);
        const pistes = [f.video?.codec_name ?? '', ...f.sons].join(' ');
        const relues = [r.video?.codec_name ?? '', ...r.sons].join(' ');
        if (relues !== pistes) throw new Error(`pistes illisibles : ${relues} au lieu de ${pistes}`);
        if (Math.abs((r.duree ?? 0) - (fin - debut)) > Math.max(0.3, 4 * f.image)) throw new Error(`durée inattendue : ${r.duree} s au lieu de ${arrondi(fin - debut, 3)} s`);
      } catch (e) { refus = e; fs.rmSync(essai, {force: true}); continue; }
      const nom = `${slug(path.parse(m.nom ?? '').name, 40) || 'passage'}-${virgule(debut)}-${virgule(fin)}s.${ext}`;
      const chemin = libre(path.join(dossier, nom));
      const taille = fs.statSync(essai).size;
      renommer(essai, chemin);
      prog(1);
      return {chemin, nom: path.basename(chemin), debut: arrondi(debut, 3), fin: arrondi(fin, 3), duree: arrondi(fin - debut, 3), avant: arrondi(Math.max(0, a - debut), 3), apres: arrondi(Math.max(0, fin - b), 3), taille, taille_lisible: tailleLisible(taille)};
    }
    throw new Error(`Ce fichier ne se recopie pas sans réencoder. ${AUTREMENT} (${String(refus?.message ?? '').slice(0, 200)})`);
  } finally {
    fs.rmSync(travail, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
  }
}
