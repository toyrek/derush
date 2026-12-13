// Le paquet de Dérush contient Node et uv. FFmpeg ne vient qu’à la demande, directement de Jellyfin.
// Le contrôle porte sur l’archive entière avant extraction. Seuls les deux programmes sont installés.
import fs from 'node:fs';
import path from 'node:path';
import {CIBLE, WINDOWS, TAR, dossierVideoPortable} from './plateforme.mjs';
import {telechargerVerifie} from './moteurs.mjs';
import {lancer, FFMPEG, FFPROBE} from './outils.mjs';

const table = JSON.parse(fs.readFileSync(new URL('./ffmpeg-portable.json', import.meta.url), 'utf8'));
const archive = table.archives[CIBLE];
const cible = () => dossierVideoPortable(table.version);
const programmes = ['ffmpeg', 'ffprobe'].map(n => WINDOWS ? n + '.exe' : n);

async function verifier(dossier) {
  for (const nom of programmes) {
    const fichier = path.join(dossier, nom);
    if (!fs.lstatSync(fichier).isFile()) throw new Error('Programme vidéo absent.');
    const {out} = await lancer(fichier, ['-version'], {dureeMax: 15000});
    if (!out.toString().startsWith(nom.split('.')[0] + ' version ')) throw new Error('Programme vidéo incomplet.');
  }
}

/** Le fichier d’essai, facultatif, passe par les mêmes contrôles et n’est jamais choisi par une route. */
export async function installerVideo(prog, copie = null) {
  if (!archive) throw new Error('Cette machine a besoin d’une installation séparée de FFmpeg.');
  const url = 'https://github.com/jellyfin/jellyfin-ffmpeg/releases/download/' + table.version + '/' + archive.fichier;
  const parent = path.dirname(cible());
  fs.mkdirSync(parent, {recursive: true});
  const racine = fs.mkdtempSync(path.join(parent, 'reception-'));
  const neuf = path.join(racine, 'programmes');
  const fichier = path.join(racine, archive.fichier);
  try {
    await telechargerVerifie(url, fichier, archive, p => prog(Math.min(.89, p * .89)), copie);
    fs.mkdirSync(neuf);
    prog(.9);
    await lancer(TAR, ['-xf', fichier, '-C', neuf, ...programmes], {dureeMax: 120000});
    if (!WINDOWS) for (const nom of programmes) fs.chmodSync(path.join(neuf, nom), 0o755);
    prog(.96);
    await verifier(neuf);
    fs.writeFileSync(path.join(neuf, 'SOURCE.txt'), 'FFmpeg et FFprobe · Jellyfin · GPLv3\n' + url + '\nSHA-256 ' + archive.sha256 + '\n');
    if (fs.existsSync(cible())) {
      // Une autre fenêtre a pu finir entre-temps. Si une copie était abîmée, on la garde à côté.
      try { await verifier(cible()); return; } catch { fs.renameSync(cible(), cible() + '-ancien-' + Date.now()); }
    }
    fs.renameSync(neuf, cible());
  } finally { fs.rmSync(racine, {recursive: true, force: true, maxRetries: 4}); }
}

export function preparationVideo(file, installer = installerVideo) {
  let tache = null;
  let pret = false;
  return {
    etat: () => pret ? null : {
      mo: Math.ceil((archive?.octets ?? 0) / 1e6),
      etat: tache?.etat ?? 'propose', progression: tache?.progression ?? 0,
      erreur: tache?.etat === 'erreur' ? 'Le téléchargement ou la vérification a échoué. Vérifie ta connexion et la place disponible, puis réessaie.' : null,
    },
    lancer() {
      if (pret || (tache && tache.etat !== 'erreur')) return;
      tache = file.ajouter('Préparation de FFmpeg', async prog => {
        await installer(prog);
        for (const cmd of [FFMPEG, FFPROBE]) await lancer(cmd, ['-version'], {dureeMax: 15000});
        pret = true;
      }, {type: 'installation', moteur: 'ffmpeg'});
    },
  };
}
