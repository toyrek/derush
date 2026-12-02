// Un seul Thinker reste en mémoire pendant l'analyse. Il reçoit uniquement les vignettes et le son du passage.
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {DOSSIER_SUPPORT, RACINE_APP} from './moteurs.mjs';
import {pythonIsole, envSansSecrets} from './plateforme.mjs';

const dossier = path.join(DOSSIER_SUPPORT, 'moteurs', 'qwen-omni');
const python = pythonIsole(path.join(dossier, 'python'));
export function fichiersQwen() {
  if (!fs.existsSync(python)) return null;
  const poids = Array.from({length: 5}, (_, i) => path.join(dossier, 'model-0000' + (i + 1) + '-of-00005.safetensors'));
  return poids.every((f) => fs.existsSync(f)) ? poids : null;
}
let enfant = null;
export function fermerQwen() { enfant?.kill(); enfant = null; }
function decrire(demande) {
  if (!enfant) {
    enfant = spawn(python, [path.join(RACINE_APP, 'outils', 'observer-qwen.py'), dossier],
      {windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: {...envSansSecrets(), HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', PYTHONIOENCODING: 'utf-8'}});
    const p = enfant;
    p.derniersMessages = '';
    p.stderr.on('data', (b) => { p.derniersMessages = (p.derniersMessages + b).slice(-600); });
    p.stdin.on('error', () => {}); // write transmet aussi l'erreur à la demande en cours
    p.lignes = createInterface({input: p.stdout});
    p.once('close', () => { if (enfant === p) enfant = null; });
  }
  const p = enfant;
  return new Promise((ok, ko) => {
    const finir = (e, v) => {
      clearTimeout(limite);
      p.off('error', erreur); p.off('close', ferme); p.lignes.off('line', ligne);
      if (e) ko(e); else ok(v);
    };
    const erreur = (e) => finir(e);
    const ferme = () => finir(new Error('Qwen s’est arrêté. ' + p.derniersMessages));
    const ligne = (s) => {
      try { const r = JSON.parse(s); if (!r.texte) throw new Error(r.erreur || 'Réponse de Qwen vide.'); finir(null, r.texte.trim().split(/\r?\n/)[0].slice(0, 450)); }
      catch (e) { finir(e); }
    };
    const limite = setTimeout(() => { fermerQwen(); finir(new Error('Qwen n’a pas répondu dans les cinq minutes.')); }, 300000);
    p.once('error', erreur); p.once('close', ferme); p.lignes.once('line', ligne);
    p.stdin.write(JSON.stringify(demande) + '\n', (e) => { if (e) erreur(e); });
  });
}
export async function decrireQwen(images, son) {
  const lignes = [];
  if (images.length) lignes.push('Image · ' + await decrire({images, consigne: 'En une phrase en français, décris uniquement ce qui est visible. Un aplat de couleur est une image entière. Ne devine aucun objet.'}));
  if (son) lignes.push('Ambiance estimée · ' + await decrire({images: [], son, consigne: 'En une phrase brève en français, décris les sons de cette prise. Indique si on entend de la parole, de la musique ou un bruit identifiable.'}));
  return lignes.join('\n');
}
