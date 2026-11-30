// Dérush — de quoi refaire une vidéo livrée par l'IA en plus grand (2K, 4K) : la composition Remotion qui a rendu son
// image. Le journal du kit (rendu/rendus.jsonl, écrit par remotion/rendre.mjs) dit quelle composition a donné quel
// fichier. Souvent l'IA livre ce fichier tel quel ; mais elle peut aussi rendre l'image seule, puis mixer le son dans un
// autre fichier (rendu/livraison/…) : les chemins diffèrent, et Dérush perdait la trace de la composition, proposait la
// 4K quand même, puis échouait (issue #1, Windows, 30 nov. 2026).
// La preuve est alors l'image elle-même : une piste image copiée telle quelle (ffmpeg -c:v copy) garde l'empreinte de
// ses paquets. Une image retouchée après son rendu (réencodée, recadrée, floutée par-dessus) n'a plus d'empreinte
// commune : aucune composition ne la refait à l'identique, et l'export plus grand n'est pas proposé.
import fs from 'node:fs';
import path from 'node:path';
import {lancer, FFMPEG, FFPROBE} from './outils.mjs';

/** Un chemin du journal, écrit sous Windows ou ailleurs, en chemin relatif avec des « / ». */
const normaliser = (p) => String(p ?? '').replaceAll('\\', '/').replace(/^\.\//, '');

/** Le journal des rendus du kit : [{composition, sortie, props, echelle, largeur, hauteur, images, fps, fin}]. */
export function journalRendus(atelier) {
  try { return fs.readFileSync(path.join(atelier, 'rendu', 'rendus.jsonl'), 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}

const EMPREINTES = new Map(); // chemin|taille|date → empreinte : ffmpeg relit tout le fichier, une fois suffit
/** L'empreinte de la piste image d'une vidéo (ses paquets, sans les décoder), ou null. */
export async function empreinteImage(video) {
  let st;
  try { st = fs.statSync(video); } catch { return null; }
  const cle = `${path.resolve(video)}|${st.size}|${st.mtimeMs}`;
  if (EMPREINTES.has(cle)) return EMPREINTES.get(cle);
  let e = null;
  try { e = /MD5=([0-9a-f]{32})/i.exec((await lancer(FFMPEG, ['-v', 'error', '-i', video, '-map', '0:v:0', '-c', 'copy', '-f', 'md5', '-'], {silenceMax: 120000})).out.toString())?.[1] ?? null; } catch { e = null; }
  EMPREINTES.set(cle, e);
  return e;
}

/** La taille et le nombre d'images de la piste image d'une vidéo (ffprobe), ou null. */
async function pisteImage(video) {
  try {
    const {out} = await lancer(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames,duration,r_frame_rate', '-of', 'json', video]);
    const s = JSON.parse(out.toString()).streams?.[0];
    if (!s) return null;
    const [a, b] = String(s.r_frame_rate ?? '').split('/').map(Number);
    const fps = a && b ? a / b : null;
    const images = Number(s.nb_frames) || (fps && Number(s.duration) ? Math.round(Number(s.duration) * fps) : null);
    return {largeur: Number(s.width) || null, hauteur: Number(s.height) || null, images};
  } catch { return null; }
}

/**
 * La composition qui a rendu l'image d'une vidéo livrée, ou null si rien ne le prouve.
 *   source : son chemin dans le dossier de travail de l'IA (celui de livraison.json) ;
 *   video  : le fichier dont on compare l'image (la vidéo livrée, ou sa copie exacte dans « vidéos »).
 * Renvoie {id, props, echelle, rendu, preuve}. La preuve : « chemin » (le journal nomme ce fichier) ou « image » (un
 * rendu du journal a exactement la même piste image : l'IA a ajouté le son après, dans un autre fichier).
 */
export async function lienRendu(atelier, {source = null, video = null} = {}) {
  const journal = journalRendus(atelier).filter((x) => x?.composition && x.sortie);
  if (!journal.length) return null;
  const lien = (x, preuve) => ({id: x.composition, props: x.props ?? {}, echelle: Number(x.echelle) || 1, rendu: normaliser(x.sortie), preuve});
  const s = source ? normaliser(source) : null;
  const meme = s ? journal.filter((x) => normaliser(x.sortie) === s).at(-1) : null;
  if (meme) return lien(meme, 'chemin');
  const fichier = video ?? (s ? path.join(atelier, s) : null);
  if (!fichier || !fs.existsSync(fichier)) return null;
  const p = await pisteImage(fichier);
  // les rendus, du plus récent au plus ancien, un par fichier : encore là, de la même taille, du même nombre d'images
  const vus = new Set();
  const candidats = [];
  for (const x of [...journal].reverse()) {
    const r = normaliser(x.sortie);
    if (vus.has(r)) continue;
    vus.add(r);
    const f = path.join(atelier, r);
    if (!fs.existsSync(f)) continue;
    if (p?.largeur && x.largeur && x.hauteur && (Number(x.largeur) !== p.largeur || Number(x.hauteur) !== p.hauteur)) continue;
    if (p?.images && x.images && Math.abs(Number(x.images) - p.images) > 1) continue;
    candidats.push([x, f]);
  }
  if (!candidats.length) return null;
  const e = await empreinteImage(fichier);
  if (!e) return null;
  for (const [x, f] of candidats.slice(0, 8)) if ((await empreinteImage(f)) === e) return lien(x, 'image');
  return null;
}

/** La durée de la composition « Montage » d'un dossier de travail (son montage.json), en secondes, ou null. */
export function dureeMontage(atelier) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(atelier, 'montage.json'), 'utf8')).sortie;
    return s?.images && s?.fps ? s.images / s.fps : null;
  } catch { return null; }
}
