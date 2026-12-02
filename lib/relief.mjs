// Dérush — la photo en relief (la commande derush-relief) : une photo fixe devient un plan qui bouge, comme filmé par une
// caméra qui avance, recule, glisse ou tourne autour du sujet ; le premier plan se détache du fond (parallaxe 2,5D).
//   - La profondeur : Depth Anything V2 Small (Apache-2.0), un modèle du moteur Vision PC (lib/moteurs-vision.json).
//   - Le premier plan : les personnes, détourées par le moteur Vision PC (BiRefNet sur une carte NVIDIA, PP-HumanSeg
//     sinon) ; sans personne, les objets nettement détachés de ce qui est derrière eux.
//   - Le décor qu'il cachait : refait par LaMa (le modèle de l'effaceur de Dérush) s'il est installé, par OpenCV sinon.
// Le calcul est dans outils/parallaxe.py ; ici, les options, l'état, la taille de la vidéo et l'encodage (NVENC sur une
// carte NVIDIA, lib/images-video.mjs). Hors du Mac seulement : le moteur Vision PC ne s'installe pas sur le Mac.
import fs from 'node:fs';
import path from 'node:path';
import {etatVisionPC, lancerPython} from './moteurs.mjs';
import {cheminModele} from './effaceur.mjs';
import {encodage} from './images-video.mjs';
import {MAC} from './plateforme.mjs';

export const MOUVEMENTS = ['avance', 'recul', 'lateral', 'orbite'];
export const DUREE_MAX = 20;
const COTE_MAX = 3840;

/** Prête ici ? {ok, carte, fond (lama | telea)} ou {ok: false, installable, pourquoi}. */
export function etatRelief() {
  if (MAC) return {ok: false, installable: false, pourquoi: 'Sur Mac, la photo en relief n’est pas encore là : elle vient du moteur Vision PC, qui ne s’installe que sous Windows et Linux.'};
  const v = etatVisionPC();
  if (!v.pret) return {ok: false, installable: true, pourquoi: 'Le moteur Vision PC n’est pas installé (Connexions › Vision PC) : c’est lui qui estime la profondeur de la photo.'};
  return {ok: true, carte: !!v.carte, fond: fs.existsSync(cheminModele()) ? 'lama' : 'telea'};
}

/** « 1080x1920 » (ou 1080×1920, 1080:1920) → {largeur, hauteur} paires ; null si absent ; une erreur si illisible. */
export function lireFormat(f) {
  if (f == null || f === '') return null;
  const m = /^\s*(\d{2,5})\s*[x×:*]\s*(\d{2,5})\s*$/i.exec(String(f));
  if (!m) throw new Error('--format attend une largeur et une hauteur : 1080x1920 (vertical), 1920x1080, 1080x1080.');
  const [l, h] = [Number(m[1]), Number(m[2])];
  if (l < 64 || h < 64 || Math.max(l, h) > COTE_MAX) throw new Error(`--format : de 64 à ${COTE_MAX} pixels de côté.`);
  return {largeur: Math.floor(l / 2) * 2, hauteur: Math.floor(h / 2) * 2};
}

/** Les options lues et vérifiées : {mouvement, duree, force, format (ou null), fps}. */
export function optionsRelief({mouvement = 'avance', duree = 4, force = 1, format = null, fps = 30} = {}) {
  const mv = String(mouvement ?? 'avance').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!MOUVEMENTS.includes(mv)) throw new Error(`--mouvement : ${MOUVEMENTS.join(', ')}.`);
  const d = Number(String(duree ?? 4).replace(',', '.'));
  if (!(d >= 0.5 && d <= DUREE_MAX)) throw new Error(`--duree : de 0,5 à ${DUREE_MAX} secondes.`);
  const fo = Number(String(force ?? 1).replace(',', '.'));
  if (!(fo >= 0.2 && fo <= 2)) throw new Error('--force : de 0.2 (à peine) à 2 (très marqué) ; 1 par défaut.');
  const c = Number(String(fps ?? 30).replace(',', '.'));
  if (!(c >= 10 && c <= 120)) throw new Error('--fps : de 10 à 120 images par seconde.');
  return {mouvement: mv, duree: d, force: fo, format: typeof format === 'object' ? format : lireFormat(format), fps: c};
}

/** La taille de la vidéo : le format demandé, sinon celle de la photo (paire, 3840 px de côté au plus). */
export function tailleRelief(format, photo) {
  if (format) return format;
  const e = Math.min(1, COTE_MAX / Math.max(photo.largeur, photo.hauteur));
  return {largeur: Math.max(2, Math.floor((photo.largeur * e) / 2) * 2), hauteur: Math.max(2, Math.floor((photo.hauteur * e) / 2) * 2)};
}

/**
 * Fabrique la vidéo : `photo` (une image), `sortie` (.mp4). Rend le compte rendu de parallaxe.py ({images, largeur,
 * hauteur, mouvement, devant: {personnes, objets}, fond, carte, duree_s, temps}). Une sortie à moitié écrite est effacée.
 */
export async function photoEnRelief(photo, sortie, options = {}, prog = () => {}) {
  const e = etatRelief();
  if (!e.ok) throw new Error(e.pourquoi);
  const o = optionsRelief(options);
  if (!fs.existsSync(photo)) throw new Error(`Photo introuvable : ${photo}`);
  const {sonder} = await import('./medias.mjs');
  const info = await sonder(photo);
  if (info.type !== 'image') throw new Error('Ce fichier n’est pas une photo : derush-relief anime une image fixe (pour une vidéo, prends-en une image avec ffmpeg).');
  const {largeur, hauteur} = tailleRelief(o.format, info);
  if (!/\.mp4$/i.test(sortie)) throw new Error('La sortie est une vidéo .mp4.');
  fs.mkdirSync(path.dirname(path.resolve(sortie)), {recursive: true});
  const args = [photo, sortie, '--mouvement', o.mouvement, '--duree', String(o.duree), '--force', String(o.force), '--fps', String(o.fps),
    '--largeur', String(largeur), '--hauteur', String(hauteur), '--encodage', JSON.stringify(await encodage({largeur, hauteur}))];
  if (e.fond === 'lama') args.push('--lama', cheminModele());
  try {
    const {out} = await lancerPython('parallaxe.py', args, prog);
    const r = JSON.parse(String(out).trim().split('\n').reverse().find((l) => l.startsWith('{')) ?? '{}');
    if (!r.ok) throw new Error(r.erreur ? `La photo en relief a échoué : ${r.erreur}.` : 'La photo en relief a échoué (FFmpeg n’a pas fini la vidéo).');
    return r;
  } catch (err) {
    fs.rmSync(sortie, {force: true});
    throw err;
  }
}
