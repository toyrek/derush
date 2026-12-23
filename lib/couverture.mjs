// Les couvertures choisies, à côté du film ou en attente du premier export de la séquence.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {ecrireJson, lireJson} from './outils.mjs';
import {espaceDuProjet} from './espaces.mjs';

export const REGLES_MINIATURE = 'Pour une miniature, compose en code. Prends les sujets, les personnes, leurs expressions et les plats filmés dans les vraies images. Utilise uniquement le fichier du logo fourni. Compose chaque titre en vrai texte avec une police. La génération d’images est facultative et réservée à un calque de fond ou d’illustration décorative, éventuellement culinaire. Aucun visage, personnage, logo, marque, lettre, chiffre ou filigrane généré. Ne génère jamais la miniature entière. Garde un sujet clair et vérifie la lisibilité en petit.';

export function nomVideo(nom) {
  // jamais un nom qui commence par un point (comme lib/livraison.mjs) : « ...mp4 » donnait « .. » pour dossier de la
  // vidéo, et ses mesures, ses planches et ses miniatures se rangeaient à la racine du cache du projet
  if (typeof nom !== 'string' || /[\\/\x00-\x1f]/.test(nom) || !/^[^.].*\.mp4$/i.test(nom)) throw new Error('Choisis une vidéo de Dérush.');
  return nom;
}
const baseVideo = (nom) => nomVideo(path.basename(String(nom ?? ''))).slice(0, -4);
export const dossierPublication = (P, nom) => path.join(P.cache, 'publication', baseVideo(nom));
export const fichierCouverture = (P, nom) => path.join(P.racine, 'vidéos', baseVideo(nom) + '-couverture.jpg');

export function dossierMiniatures(P, {video, sequence}) {
  if (video) return path.join(dossierPublication(P, video), 'miniatures');
  if (!/^V\d+$/.test(sequence)) throw new Error('Choisis une vidéo du montage.');
  return path.join(P.cache, 'miniatures', sequence);
}
export function fichierChoisi(P, cible) {
  return cible.video ? fichierCouverture(P, cible.video) : path.join(dossierMiniatures(P, cible), 'miniature.jpg');
}
const ficheChoix = (P, cible) => cible.video ? path.join(dossierPublication(P, cible.video), 'couverture.json') : path.join(dossierMiniatures(P, cible), 'choix.json');
export function choixCouverture(P, cible) {
  const choix = fs.existsSync(fichierChoisi(P, cible)) ? lireJson(ficheChoix(P, cible)) : null;
  return !cible.video && choix?.espace && choix.espace !== espaceDuProjet(P).id ? null : choix;
}
export function poserCouverture(P, cible, image, choix) {
  const fichier = fichierChoisi(P, cible);
  fs.mkdirSync(path.dirname(fichier), {recursive: true});
  const tmp = fichier + '.' + randomUUID() + '.tmp';
  try {
    fs.copyFileSync(image, tmp);
    fs.renameSync(tmp, fichier);
    ecrireJson(ficheChoix(P, cible), choix);
  } finally { fs.rmSync(tmp, {force: true}); }
}
/** Une couverture validée suit son montage quand il devient un nouveau fichier vidéo. */
export function reprendreCouverture(P, origine, nom) {
  if ((!origine.video && !/^V\d+$/.test(origine.sequence)) || fs.existsSync(fichierCouverture(P, nom))) return;
  const choix = choixCouverture(P, origine);
  if (choix) poserCouverture(P, {video: nom}, fichierChoisi(P, origine), choix);
}

/** Un import ordinaire ne charge l'assistant que si la personne a activé cette option pour la séquence. */
export function signalerImportMiniatures(P, medias) {
  const sequence = P.d.sequence;
  const ids = medias.filter((m) => ['video', 'image'].includes(m.type)).map((m) => m.id);
  if (!ids.length || !sequence || !fs.existsSync(path.join(dossierMiniatures(P, {sequence}), 'apres-import.json'))) return;
  import('./miniatures.mjs').then(({apresImport}) => apresImport(P, sequence, ids)).catch(() => {});
}
