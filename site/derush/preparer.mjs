// Construit une page autonome. Uniquement les fichiers publics de la liste et le rendu de la démo.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {liensAffilies} from '../../lib/asso.mjs';
import {NOM_INSTALLATEUR} from '../../lib/plateforme.mjs';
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
const source = f => fs.readFileSync(path.join(ici, f), 'utf8');
const officiel = liensAffilies(JSON.parse(fs.readFileSync(path.join(depot, 'asso.json'), 'utf8')));
const page = source('index.html');
const html = officiel.elevenlabs ? page.replace('{{elevenlabs}}', officiel.elevenlabs)
  : page.replace(/<!-- affiliation -->[\s\S]+?<!-- fin affiliation -->/, '');
if (html.includes('{{') || (officiel.elevenlabs && !html.includes('href="' + officiel.elevenlabs + '"'))) throw new Error('Lien public à vérifier.');
for (const nom of new Set(Object.values(NOM_INSTALLATEUR))) {
  if (!html.includes(`href="${DEPOT}/releases/latest/download/${nom}"`)) throw new Error('Lien manquant pour ' + nom);
}
const assets = path.join(cible, 'assets');
fs.mkdirSync(cible);
fs.mkdirSync(assets);
for (const fichier of ['public/marque/derush-128.png', 'public/marque/japon-en-train.webp', 'docs/images/capture-montage.jpg',
  'public/polices/anton-400.woff2', 'public/polices/geist-600.woff2', 'public/polices/geist-mono-500.woff2',
  'public/polices/LICENCES.md', 'public/polices/OFL.txt', 'LICENSE']) {
  fs.copyFileSync(path.join(depot, fichier), path.join(assets, path.basename(fichier)));
}
for (const fichier of ['derush.css', 'derush.js']) fs.copyFileSync(path.join(ici, fichier), path.join(cible, fichier));
fs.copyFileSync(film, path.join(cible, 'Derush-Japon-en-train.mp4'));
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
for (const [, lien] of (html + source('derush.css')).matchAll(/(?:src=|poster=|href=|url\()"([^"]+)"/g)) {
  if (lien.startsWith('#')) {
    if (!html.includes('id="' + lien.slice(1) + '"')) throw new Error('Ancre absente ' + lien);
  } else if (!lien.startsWith('https://') && !fs.existsSync(path.join(cible, lien))) throw new Error('Ressource absente ' + lien);
}
fs.writeFileSync(path.join(cible, 'index.html'), html);
console.log('Page prête. Vérifie le lecteur et les cinq liens sur ordinateur et téléphone avant de créer le ZIP.');
