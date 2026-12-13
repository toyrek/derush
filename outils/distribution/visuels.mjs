// Prépare les visuels de la version sans dupliquer la page de téléchargement de YABAÏ.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {VERSION} from '../../lib/commun.mjs';
import {DEPOT} from '../../lib/maj.mjs';
const ici = fileURLToPath(new URL('.', import.meta.url));
const depot = path.resolve(ici, '../..');
const [, , entree, destination] = process.argv;
if (!entree || !destination) throw new Error('Indique le film de la démo puis un nouveau dossier de sortie.');
const film = path.resolve(entree);
const cible = path.resolve(destination);
if (fs.existsSync(cible) || !path.relative(depot, cible) || !(path.relative(depot, cible).startsWith('..' + path.sep) || path.isAbsolute(path.relative(depot, cible)))) throw new Error('Choisis un nouveau dossier hors du dépôt.');
const contenu = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', film]));
const [video, audio] = contenu.streams;
if (video?.codec_name !== 'h264' || video.width !== 1920 || video.height !== 1080 ||
    +video.nb_frames !== 480 || +video.duration !== 16 || audio?.codec_name !== 'aac' ||
    audio.channels !== 2 || contenu.streams.length !== 2 || Math.abs(+contenu.format.duration - 16) > 0.1) {
  throw new Error('Vérifie le rendu de « Japon en train » avant de le distribuer.');
}
const actifs = ['banniere', 'capture-premier-lancement', 'capture-mise-en-route', 'capture-accueil', 'capture-montage',
  'capture-connexions', 'capture-creation', 'capture-habillage', 'capture-medias-analyse', 'capture-derushage',
  'capture-voix-off', 'capture-impact', 'capture-export', 'capture-brief'];
fs.mkdirSync(cible);
const images = path.join(cible, 'images');
const assets = path.join(cible, 'film');
for (const d of [images, assets]) fs.mkdirSync(d);
for (const nom of actifs) fs.copyFileSync(path.join(depot, 'docs/images', nom + '.jpg'), path.join(images, nom + '.jpg'));
fs.copyFileSync(path.join(depot, 'public/marque/japon-en-train.webp'), path.join(assets, 'japon-en-train.webp'));
for (const n of ['LICENSE','LICENCE.md','NOTICES.md']) fs.copyFileSync(path.join(depot, n), path.join(cible, n));
const ffmpeg = args => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args]);
for (const [i, t] of [1.6, 4, 7.25, 10.6, 14.5].entries()) {
  ffmpeg(['-ss', String(t), '-i', film, '-frames:v', '1', '-vf', 'scale=400:-2', '-q:v', '3', path.join(assets, `plan-${i + 1}.jpg`)]);
}
// L’onde vient des deux pistes du rendu final. Un trait par intervalle de 50 ms.
const son = ffmpeg(['-i', film, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-']);
let onde = '';
for (let i = 0; i < 320; i++) {
  let plusFort = 0;
  for (let j = 800 * i; j < Math.min(800 * (i + 1), son.length - 1); j += 2) plusFort = Math.max(plusFort, Math.abs(son.readInt16LE(j)));
  const h = Math.round(Math.sqrt(plusFort / 32768) * 9) || 1;
  onde += `M${2 * i + 1} ${10 - h}v${2 * h}`;
}
fs.writeFileSync(path.join(assets, 'son.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 20" preserveAspectRatio="none"><path d="${onde}" stroke="#79dfbe" stroke-width="1.25"/></svg>\n`);
const description = {
  titre: 'Japon en train', version: VERSION, source: `${DEPOT}/tree/v${VERSION}`,
  video: `${DEPOT}/releases/download/v${VERSION}/Derush-Japon-en-train.mp4`,
  sha256: createHash('sha256').update(fs.readFileSync(film)).digest('hex'),
  largeur: video.width, hauteur: video.height, duree: 16, fps: 30,
  poster: 'japon-en-train.webp', onde: 'son.svg',
  plans: [0, 3, 5, 9, 12].map((debut, i) => ({debut, image: `plan-${i + 1}.jpg`})),
};
fs.writeFileSync(path.join(assets, 'film.json'), JSON.stringify(description, null, 2) + '\n');
console.log('Visuels prêts. Contrôle les ' + actifs.length + ' images, les cinq vignettes et la correspondance avec le film.');
