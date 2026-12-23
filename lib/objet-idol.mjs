// Idol lit la photo sur cet ordinateur. Le dossier Python, les modèles et les autorisations restent hors du projet.
import fs from 'node:fs';
import path from 'node:path';
import {DOSSIER_SUPPORT, RACINE_APP, TORCH_CUDA, uv, envUv} from './moteurs.mjs';
import {pythonIsole, carteNvidia} from './plateforme.mjs';
import {effacer, lancer} from './outils.mjs';
import {installerAtelier} from './ateliers-animation.mjs';
import {envManim} from './manim.mjs';

const base = path.join(DOSSIER_SUPPORT, 'moteurs', 'idol');
const python = pythonIsole(path.join(base, 'python'));
const registre = path.join(base, 'modeles.json');
const temoin = path.join(base, '.sdk-52e558a');
const script = path.join(RACINE_APP, 'outils', 'objet-idol.py');
// « -I » isole Python du reste de l'ordinateur, et lui fait aussi ignorer PYTHONUTF8 : l'UTF-8 se demande donc sur la
// ligne de commande. Sans lui, sous Windows, un message accentué du script revient abîmé.
export const PYTHON_ISOLE = ['-I', '-X', 'utf8'];

/** L'erreur que le script explique lui-même (sa ligne « IDOL : … »), sans la trace de Python ; sinon l'erreur telle quelle. */
export function erreurIdol(e) {
  const explication = /IDOL : (.+?)(?: \| |$)/.exec(e.message)?.[1];
  return explication ? new Error(explication) : e;
}

async function lancerScript(args, options) {
  try {
    return await lancer(python, [...PYTHON_ISOLE, script, ...args], options);
  } catch (e) { throw erreurIdol(e); }
}

export function etatIdol() {
  const installe = fs.existsSync(python) && fs.existsSync(temoin);
  let poids = false;
  try {
    const m = JSON.parse(fs.readFileSync(registre, 'utf8'));
    const sdk = ['config.json', 'denoiser.safetensors', 'decoder.safetensors', 'decoder_gs.safetensors', 'birefnet.safetensors'];
    const index = path.join(m.dinov3, 'model.safetensors.index.json');
    const dino = fs.existsSync(index) ? [...new Set(Object.values(JSON.parse(fs.readFileSync(index, 'utf8')).weight_map))] : ['model.safetensors'];
    poids = dino.length > 0 && [
      ...sdk.map(f => path.join(m.idol, f)),
      ...['config.json', ...dino].map(f => path.join(m.dinov3, f)),
      ...['config.json', 'diffusion_pytorch_model.safetensors'].map(f => path.join(m.flux2_vae, 'vae', f)),
    ].every(f => fs.statSync(f, {throwIfNoEntry: false})?.isFile());
  } catch { /* les poids sont facultatifs */ }
  return {installe, poids, ok: installe && poids};
}
let installation;
export function installerIdol() {
  if (etatIdol().installe) return Promise.resolve(etatIdol());
  installation ??= (async () => {
    const u = uv();
    if (!u) throw new Error('Installe les moteurs de Dérush pour disposer de uv.');
    const source = path.join(await installerAtelier('idol'), 'source');
    fs.mkdirSync(base, {recursive:true});
    const options = {env:envUv(), dureeMax:30*60e3};
    if (!fs.existsSync(python)) await lancer(u, ['venv', '--python', '3.12', path.join(base, 'python')], options);
    const torch = carteNvidia() ? ['torch==' + TORCH_CUDA.version + '+' + TORCH_CUDA.cuda, '--extra-index-url', TORCH_CUDA.index] : ['torch==' + TORCH_CUDA.version];
    await lancer(u, ['pip','install','--python',python,source,...torch], options);
    await lancer(python, [...PYTHON_ISOLE, '-c', 'from idol import IdolPipeline'], {env:envManim(),dureeMax:180000});
    fs.writeFileSync(temoin, 'Idol 0.1.0\n');
    return etatIdol();
  })().finally(() => { installation = null; });
  return installation;
}
export async function preparerIdol(dino) {
  await installerIdol();
  // Le client officiel de Hugging Face utilise la connexion locale de la personne uniquement au téléchargement.
  await lancerScript(['preparer', registre, ...(dino ? ['--dino', path.resolve(dino)] : [])], {env: envUv(), dureeMax: 90 * 60e3});
  return etatIdol();
}
export async function photoVersObjet(photo, sortie, signal) {
  if (!etatIdol().ok) throw new Error('Dans Connexions, prépare les modèles d’Idol pour transformer une photo.');
  if (!/\.(png|jpe?g|webp|bmp)$/i.test(photo) || !fs.statSync(photo).isFile()) throw new Error('Choisis une photo PNG, JPEG, WebP ou BMP.');
  if (path.extname(sortie).toLowerCase() !== '.ply') throw new Error('La sortie d’Idol est un fichier .ply.');
  if (fs.existsSync(sortie)) throw new Error('Ce fichier existe déjà. Choisis un nouveau nom.');
  const tmp = fs.mkdtempSync(path.join(path.dirname(sortie), '.idol-'));
  try {
    const ply = path.join(tmp, 'objet.ply');
    await lancerScript(['transformer', registre, '--photo', photo, '--sortie', ply],
      {cwd:tmp, env:{...envManim(), HF_HUB_OFFLINE:'1', HF_HUB_DISABLE_TELEMETRY:'1'},dureeMax:45*60e3, signal});
    if ((fs.statSync(ply, {throwIfNoEntry: false})?.size ?? 0) < 256) throw new Error('Idol a produit un fichier PLY incomplet.');
    signal?.throwIfAborted();
    // glissé à sa place, jamais copié : un lien posé là pendant le calcul serait suivi par une copie (voir
    // exporterObjets, lib/blender-direct.mjs) ; un renommage le remplace. Un vrai fichier apparu là reste.
    const deja = fs.lstatSync(sortie, {throwIfNoEntry: false});
    if (deja && !deja.isSymbolicLink()) throw new Error('Ce fichier existe déjà. Choisis un nouveau nom.');
    fs.renameSync(ply, sortie);
    return {fichier:sortie};
  } finally { await effacer(tmp); }
}
