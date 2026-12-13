// Reconstruire les sept médias dans un nouveau dossier, sans toucher à l’exemple installé.
// Depuis la racine du dépôt, avec Node, Chrome, une police japonaise et FFmpeg (libx264, AAC) :
// node modeles/demo-japon/sources/refaire.mjs <dossier où ranger la copie>
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {rendreToile} from '../../../lib/toile.mjs';
import {ffmpeg} from '../../../lib/outils.mjs';
import {sourcesJapon} from '../../../lib/demonstration.mjs';

const ici = path.dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) throw new Error('Choisis un dossier pour recevoir les nouveaux fichiers.');
const racine = path.resolve(process.argv[2]);
fs.mkdirSync(racine, {recursive: true});
const copie = fs.mkdtempSync(path.join(racine, 'japon-en-train-'));
const travail = path.join(copie, 'atelier');
fs.mkdirSync(travail);
for (const fichier of ['voyage.html', 'voyage.js', 'paysage.js', 'train.js']) {
  fs.copyFileSync(path.join(ici, fichier), path.join(travail, fichier));
}
for (const police of ['anton-400', 'geist-600', 'geist-mono-700', 'geist-900', 'permanent-marker-400']) {
  const fichier = police + '.woff2';
  fs.copyFileSync(path.resolve(ici, '../../../public/polices', fichier), path.join(travail, fichier));
}
console.log('Atelier', copie);
execFileSync(process.execPath, [path.join(ici, 'musique.mjs'), travail], {windowsHide: true});
const temps = [0, 3, 5, 9, 12, 16];
for (const [i, {fichier}] of sourcesJapon(false).entries()) {
  const nom = path.basename(fichier);
  const sortie = path.join(copie, nom);
  const options = ['-movflags', '+faststart', '-map_metadata', '-1', sortie];
  if (nom.endsWith('.m4a')) {
    await ffmpeg(['-v', 'error', '-i', path.join(travail, nom.replace('.m4a', '.wav')), '-c:a', 'aac', '-b:a', '192k', ...options]);
  } else {
    const brut = path.join(travail, nom);
    const bilan = await rendreToile({page: path.join(travail, 'voyage.html'), sortie: brut, de: temps[i], a: temps[i+1], crf: 13});
    if (bilan.erreurs?.length || bilan.refus?.length || bilan.manquants?.length) throw new Error('Vérifie les ressources de la scène ' + nom);
    await ffmpeg(['-v', 'error', '-i', brut, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '2700k', '-bufsize', '4050k',
      '-threads', '5', '-color_range', 'tv', '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', ...options]);
  }
  console.log(nom);
}
