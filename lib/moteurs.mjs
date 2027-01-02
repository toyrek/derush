// Dérush — moteurs qui tournent sur l'ordinateur : Whisper (texte), Demucs (voix), Apple Vision sur le Mac (recadrage,
// étiquettes, texte à l'écran, détourage) et, ailleurs, le moteur Vision PC qui fait la même chose avec des modèles libres.
// Ils s'installent une fois dans le dossier de Dérush (rien n'est mis dans les projets).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {lancer, FFMPEG, FFPROBE} from './outils.mjs';
import {copierDossier, MAC, WINDOWS, SYSTEME, NOM_SYSTEME, dossierSupport, trouver, carteNvidia, envSansSecrets} from './plateforme.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
export const RACINE_APP = path.join(ICI, '..');
export const DOSSIER_SUPPORT = dossierSupport();
const VENV = path.join(DOSSIER_SUPPORT, 'moteurs', 'python');
export const PYTHON = WINDOWS ? path.join(VENV, 'Scripts', 'python.exe') : path.join(VENV, 'bin', 'python');
// Whisper : MLX sur les Mac à puce Apple (le plus rapide), faster-whisper partout ailleurs (Windows, Linux, Mac Intel)
export const WHISPER_MLX = MAC && os.arch() === 'arm64';
export const MODELE_WHISPER = process.env.DERUSH_MODELE_WHISPER || (WHISPER_MLX ? 'mlx-community/whisper-large-v3-turbo' : 'large-v3-turbo');
const DEPOT_MODELE = WHISPER_MLX ? MODELE_WHISPER : 'mobiuslabsgmbh/faster-whisper-large-v3-turbo';
const HF = process.env.HF_HOME ? path.join(process.env.HF_HOME, 'hub') : path.join(os.homedir(), '.cache', 'huggingface', 'hub');
const VISION = path.join(RACINE_APP, 'bin', 'derush-vision');
// Hors du Mac, le moteur Vision PC (outils/vision_pc.py) : son propre Python (onnxruntime-gpu, pour la carte NVIDIA, ne
// peut pas vivre à côté de l'onnxruntime de Whisper), ses modèles et leur provenance (SOURCE.md), dans moteurs/vision.
export const DOSSIER_VISION = path.join(DOSSIER_SUPPORT, 'moteurs', 'vision');
const VENV_VISION = path.join(DOSSIER_VISION, 'python');
export const PYTHON_VISION = WINDOWS ? path.join(VENV_VISION, 'Scripts', 'python.exe') : path.join(VENV_VISION, 'bin', 'python');
export const MODELES_VISION = path.join(DOSSIER_VISION, 'modeles');
export const TABLE_VISION = JSON.parse(fs.readFileSync(path.join(ICI, 'moteurs-vision.json'), 'utf8'));
/** Les scripts Python qui, hors du Mac, tournent dans le Python du moteur Vision PC (et non celui de Whisper). */
const SCRIPTS_VISION = new Set(['vision_pc.py', 'detourer.py', 'controle.py', 'effacer.py', 'parallaxe.py', 'effets_locaux.py']);

export function uv() {
  const exe = WINDOWS ? 'uv.exe' : 'uv';
  for (const c of [process.env.DERUSH_UV, path.join(os.homedir(), '.local', 'bin', exe), path.join(os.homedir(), '.cargo', 'bin', exe), '/opt/homebrew/bin/uv', '/usr/local/bin/uv']) if (c && fs.existsSync(c)) return c;
  return trouver('uv');
}

/**
 * L'environnement pour lancer uv. Si son cache habituel est inutilisable (un lien vers un disque débranché, par
 * exemple), uv s'arrête avant d'avoir rien fait : on lui donne alors un cache dans le dossier de Dérush.
 */
export function envUv() {
  if (process.env.UV_CACHE_DIR) return process.env;
  const defaut = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'uv');
  try { fs.lstatSync(defaut); } catch { return process.env; } // pas encore de cache : uv le créera
  try { fs.statSync(defaut); return process.env; } catch { return {...process.env, UV_CACHE_DIR: path.join(DOSSIER_SUPPORT, 'cache-uv')}; }
}

function modeleWhisperPresent() {
  const d = path.join(HF, `models--${DEPOT_MODELE.replace('/', '--')}`, 'snapshots');
  try {
    return fs.readdirSync(d).some((s) => ['weights.safetensors', 'weights.npz', 'model.safetensors', 'model.bin'].some((f) => fs.existsSync(path.join(d, s, f))));
  } catch {
    return false;
  }
}
export const whisperHorsLigne = () => fs.existsSync(PYTHON) && modeleWhisperPresent();

let memo = {t: 0, v: null};
async function modules() {
  if (memo.v && Date.now() - memo.t < 30000) return memo.v;
  const v = {mlx_whisper: false, demucs: false, detourage: false, outils: false};
  if (fs.existsSync(PYTHON)) {
    try {
      const {out} = await lancer(PYTHON, ['-c', 'import importlib.util as u; print(",".join(n for n in ["mlx_whisper", "faster_whisper", "demucs", "soundfile", "Vision", "PIL", "numpy"] if u.find_spec(n)))']);
      const s = out.toString().trim().split(',');
      v.mlx_whisper = s.includes(WHISPER_MLX ? 'mlx_whisper' : 'faster_whisper');
      v.demucs = s.includes('demucs') && s.includes('soundfile');
      v.outils = s.includes('PIL') && s.includes('numpy');
      v.detourage = s.includes('Vision') && v.outils;
    } catch { /* environnement abîmé : on proposera de réinstaller */ }
  }
  memo = {t: Date.now(), v};
  return v;
}

/** La version de l'outil Apple Vision que ce Dérush attend (outils/vision.swift : « derush-vision version »). */
const VERSION_VISION = 2;
let visionVerifiee = false;
/**
 * L'outil Apple Vision : déjà compilé (rangé dans le dépôt, pour les deux familles de Mac), ou compilé à la volée si les
 * outils de développement Apple sont là. `etiquettes` : il doit savoir dire ce que montre une image (version 2, Dérush
 * 12) ; un outil plus ancien (compilé sur cet ordinateur avant) est recompilé, sinon il n'y a pas d'étiquettes (null).
 */
export async function binVision({etiquettes = false} = {}) {
  if (!MAC) return null; // Apple Vision n'existe que sur macOS
  if (fs.existsSync(VISION) && (!etiquettes || visionVerifiee)) return VISION;
  if (fs.existsSync(VISION)) {
    const v = await lancer(VISION, ['version']).then((r) => Number(r.out.toString().trim())).catch(() => 0);
    if (v >= VERSION_VISION) { visionVerifiee = true; return VISION; }
  }
  fs.mkdirSync(path.dirname(VISION), {recursive: true});
  for (const dev of ['/Library/Developer/CommandLineTools', null]) {
    try {
      await lancer('/usr/bin/swiftc', ['-O', path.join(RACINE_APP, 'outils', 'vision.swift'), '-o', VISION], {env: dev ? {...process.env, DEVELOPER_DIR: dev} : process.env});
      visionVerifiee = true;
      return VISION;
    } catch { /* on essaie autrement */ }
  }
  // l'ancien outil reste bon pour le recadrage ; seules les étiquettes manquent
  return !etiquettes && fs.existsSync(VISION) ? VISION : null;
}

// ——— le moteur Vision PC (hors du Mac) ———

/** Les modèles que cet ordinateur garde : tous, sauf le détourage fin (BiRefNet, près de 1 Go) sans carte NVIDIA. */
export const modelesVisionVoulus = (nvidia = !!carteNvidia()) => Object.entries(TABLE_VISION.modeles).filter(([, m]) => nvidia || !m.carte);

/** Une taille en octets, comme Dérush l'affiche (« 356 Mo », « 2,6 Go »). */
export const octetsEn = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} Go` : `${Math.max(1, Math.round(n / 1e6))} Mo`);
/** Ce qu'il faut télécharger, en octets : les paquets (mesurés sur PyPI le 1er déc. 2026, roues Windows) et les modèles. */
export function octetsVision(nvidia = !!carteNvidia()) {
  const paquets = nvidia ? 93e6 + 1328e6 : 93e6 + 17e6; // communs ; onnxruntime-gpu et les bibliothèques CUDA, ou onnxruntime
  return paquets + modelesVisionVoulus(nvidia).reduce((s, [, m]) => s + m.octets, 0);
}
export const tailleVision = (nvidia = !!carteNvidia()) => octetsEn(octetsVision(nvidia));

const modeleVisionPresent = (m) => { try { return fs.statSync(path.join(MODELES_VISION, m.fichier)).size === m.octets; } catch { return false; } };
const lireEtatVision = () => { try { return JSON.parse(fs.readFileSync(path.join(DOSSIER_VISION, 'etat.json'), 'utf8')); } catch { return null; } };

/**
 * Le moteur Vision PC est-il prêt ? Son Python, ses modèles (à la bonne taille) et ce qu'il a dit de lui à la fin de
 * l'installation (etat.json : la carte graphique sert-elle). Rend {pret, carte, detourage_fin, correcteur} ; sur Mac, pret: false.
 */
export function etatVisionPC() {
  if (MAC || !fs.existsSync(PYTHON_VISION)) return {pret: false};
  const e = lireEtatVision();
  const pret = !!e && modelesVisionVoulus(!!e.nvidia).every(([, m]) => modeleVisionPresent(m));
  return {pret, carte: pret && !!e.carte_nvidia, nom_carte: e?.nom_carte ?? null, detourage_fin: pret && !!e.detourage_fin, correcteur: !!e?.correcteur, nvidia: !!e?.nvidia};
}

/** Télécharge un fichier à son adresse figée, en vérifiant sa taille et son empreinte pendant qu'il arrive (rien n'est gardé sinon). */
export async function telechargerVerifie(url, dest, {octets, sha256}, prog = () => {}, copie = null) {
  const part = `${dest}.part`;
  const h = crypto.createHash('sha256');
  const autre = `${path.basename(dest)} ne correspond pas à celui qui a été vérifié : rien n’est gardé.`;
  let recu = 0;
  let refus = null; // un refus déjà dit en clair, rendu tel quel
  const refuser = (message) => (refus = new Error(message));
  // plus gros que celui qui a été vérifié : arrêté là, au lieu d'être reçu jusqu'au bout avant d'être refusé
  const suivi = new TransformStream({transform(morceau, c) { recu += morceau.byteLength; if (recu > octets) throw refuser(autre); h.update(morceau); prog(recu / octets); c.enqueue(morceau); }});
  try {
    if (copie) await pipeline(Readable.fromWeb(Readable.toWeb(fs.createReadStream(copie)).pipeThrough(suivi)), fs.createWriteStream(part)); // les essais : une copie locale, vérifiée pareil
    else {
      const r = await fetch(url, {signal: AbortSignal.timeout(60 * 60e3)});
      if (!r.ok || !r.body) throw refuser(`${path.basename(dest)} n’a pas pu être téléchargé (${r.status}).`);
      await pipeline(Readable.fromWeb(r.body.pipeThrough(suivi)), fs.createWriteStream(part));
    }
  } catch (e) {
    // une connexion coupée en route laissait le morceau reçu sur le disque, et le mot anglais du réseau pour seule explication
    fs.rmSync(part, {force: true});
    throw refus ?? new Error(`${path.basename(dest)} n’est pas arrivé en entier (${e.cause?.code ?? e.code ?? e.name}) : vérifie ta connexion à internet, puis réessaie.`);
  }
  if (recu !== octets || h.digest('hex') !== sha256) {
    fs.rmSync(part, {force: true});
    throw new Error(autre);
  }
  fs.renameSync(part, dest);
}

/** La provenance de ce qui a été installé, en clair, dans moteurs/vision/SOURCE.md. */
function ecrireSourceVision(nvidia, paquets) {
  const t = TABLE_VISION;
  const lignes = [
    '# Le moteur Vision PC de Dérush : d’où vient chaque pièce',
    '',
    `Installé le ${new Date().toISOString().slice(0, 10)} par Dérush, d’après \`lib/moteurs-vision.json\` (relevé du ${t.releve}).`,
    'Il remplace Apple Vision hors du Mac : recadrage qui suit les visages, étiquettes de ce qu’on voit, lecture du texte à l’écran,',
    'effaceur de texte incrusté et détourage de la personne ; il donne aussi la profondeur d’une photo (la photo en relief).',
    'Tout tourne sur cet ordinateur ; rien n’est envoyé en ligne.',
    '',
    '## Les modèles (dossier `modeles/`)',
    '',
    '| Rôle | Modèle | Fichier | Taille | SHA-256 | Licence | Source |',
    '|---|---|---|---|---|---|---|',
    ...modelesVisionVoulus(nvidia).map(([, m]) => `| ${m.role} | ${m.nom} | \`${m.fichier}\` | ${m.octets} octets | \`${m.sha256}\` | ${m.licence} | ${m.source} (téléchargé depuis ${m.url}) |`),
    '',
    'Les étiquettes (`outils/etiquettes-vision.txt` et `.npz`, dans Dérush) ont été calculées par la partie « texte » de SigLIP 2',
    '(Apache-2.0), qui n’est pas téléchargée ici.',
    '',
    '## Les programmes (dossier `python/`, installés depuis PyPI par uv)',
    '',
    ...paquets.map((p) => `- \`${p}\``),
    '',
    'onnxruntime et onnxruntime-gpu : MIT (Microsoft). OpenCV : Apache-2.0. RapidOCR : Apache-2.0. NumPy : BSD-3-Clause. Pillow : MIT-CMU. comtypes : MIT.',
    ...(nvidia ? ['Avec une carte NVIDIA, onnxruntime-gpu fait venir les bibliothèques CUDA et cuDNN de NVIDIA (paquets `nvidia-*` de PyPI) : leur licence est celle de NVIDIA, pas une licence libre. Elles ne servent qu’à faire calculer la carte graphique.'] : []),
    '',
  ];
  fs.writeFileSync(path.join(DOSSIER_VISION, 'SOURCE.md'), lignes.join('\n'));
}

let installationVision = null;
/**
 * Installe le moteur Vision PC (hors du Mac) : son Python, ses paquets (onnxruntime-gpu et CUDA avec une carte NVIDIA,
 * onnxruntime sinon), ses modèles vérifiés, SOURCE.md, puis le moteur dit lui-même ce qui marche (etat.json).
 * `DERUSH_VISION_COPIE` : un dossier qui a déjà les modèles (les essais, sans réseau), vérifiés pareil.
 */
export function installerVision(prog = () => {}) {
  installationVision ??= (async () => {
    if (MAC) throw new Error('Sur Mac, Dérush se sert d’Apple Vision : le moteur Vision PC ne s’y installe pas.');
    const u = uv();
    if (!u) throw new Error('L’outil « uv » est introuvable : installe-le (https://docs.astral.sh/uv/) puis réessaie.');
    const carte = carteNvidia();
    const nvidia = !!carte;
    fs.mkdirSync(MODELES_VISION, {recursive: true});
    if (!fs.existsSync(PYTHON_VISION)) await lancer(u, ['venv', '--python', '3.12', VENV_VISION], {env: envUv()});
    prog(0.02);
    const t = TABLE_VISION.paquets;
    const paquets = [...t.commun, ...(nvidia ? t.nvidia : t.processeur), ...(WINDOWS ? t.windows : [])];
    // onnxruntime et onnxruntime-gpu donnent le même module : celui de l'autre variante part d'abord
    await lancer(u, ['pip', 'uninstall', '--python', PYTHON_VISION, nvidia ? 'onnxruntime' : 'onnxruntime-gpu'], {env: envUv()}).catch(() => {});
    try {
      await lancer(u, ['pip', 'install', '--python', PYTHON_VISION, ...paquets], {env: envUv(), dureeMax: 60 * 60e3});
    } catch (e) {
      throw new Error(`Le moteur Vision PC n’a pas pu s’installer (il faut Internet) : ${String(e.message).slice(0, 300)}`);
    }
    prog(nvidia ? 0.45 : 0.25);
    const voulus = modelesVisionVoulus(nvidia);
    const total = voulus.reduce((s, [, m]) => s + m.octets, 0);
    let fait = 0;
    const copie = process.env.DERUSH_VISION_COPIE;
    for (const [, m] of voulus) {
      const dest = path.join(MODELES_VISION, m.fichier);
      if (!modeleVisionPresent(m)) {
        await telechargerVerifie(m.url, dest, m, (p) => prog((nvidia ? 0.45 : 0.25) + ((fait + p * m.octets) / total) * (nvidia ? 0.5 : 0.7)), copie ? path.join(copie, m.fichier) : null);
      }
      fait += m.octets;
    }
    // un modèle qui n'est plus dans la table (remplacé par une version suivante de Dérush) ne reste pas
    const gardes = new Set(voulus.map(([, m]) => m.fichier));
    for (const f of fs.readdirSync(MODELES_VISION)) if (!gardes.has(f)) fs.rmSync(path.join(MODELES_VISION, f), {force: true, recursive: true});
    ecrireSourceVision(nvidia, paquets);
    prog(0.96);
    const {out} = await lancerPython('vision_pc.py', ['etat']);
    const e = JSON.parse(String(out).trim().split('\n').reverse().find((l) => l.startsWith('{')) ?? '{}');
    fs.writeFileSync(path.join(DOSSIER_VISION, 'etat.json'), JSON.stringify({...e, nvidia, nom_carte: carte?.nom ?? null, le: new Date().toISOString()}, null, 2));
    memo.t = 0;
    prog(1);
    return etatMoteurs();
  })().finally(() => { installationVision = null; });
  return installationVision;
}

/**
 * PyTorch pour la carte NVIDIA (Demucs, la séparation de la voix) : la roue CUDA de pytorch.org, à la même version que
 * celle du processeur que PyPI donne (relevé le 1er déc. 2026 : 2,1 Go sous Windows). Jamais sur Mac.
 */
export const TORCH_CUDA = {version: '2.15.0', cuda: 'cu132', index: 'https://download.pytorch.org/whl/cu132', taille: '2,1 Go'};
/**
 * Whisper sur une carte NVIDIA, sous Windows : CTranslate2 (faster-whisper) voit la carte, la choisit, puis cherche
 * cuBLAS 12, qu'il n'apporte pas (cuDNN 9, lui, vient avec). Sans lui, la transcription s'arrêtait net (« cublas64_12.dll
 * is not found ») : outils/transcrire.py repasse alors sur le processeur, et ce paquet (630 Mo, licence de NVIDIA) la
 * met sur la carte : 39 s de parole en 1,3 s au lieu de 12,4 s (RTX 3090 Ti, 1er déc. 2026).
 */
export const CUBLAS_WHISPER = {paquets: ['nvidia-cublas-cu12==12.9.2.10'], taille: '630 Mo'};
const cublasPresent = () => fs.existsSync(path.join(VENV, 'Lib', 'site-packages', 'nvidia', 'cublas', 'bin', 'cublas64_12.dll'));
const whisperSurLaCarte = () => WINDOWS && !!carteNvidia();
/** La version de CUDA du PyTorch de Dérush, lue dans torch/version.py sans le charger (lent) : null s'il est fait pour le processeur. */
export function cudaDeTorch() {
  const f = WINDOWS ? path.join(VENV, 'Lib', 'site-packages', 'torch', 'version.py') : path.join(VENV, 'lib', 'python3.12', 'site-packages', 'torch', 'version.py');
  try { return /^cuda(?:\s*:[^=\n]*)?=\s*'([\d.]+)'/m.exec(fs.readFileSync(f, 'utf8'))?.[1] ?? null; } catch { return null; }
}

// ——— le recalage des mots (Qwen3-ForcedAligner-0.6B) : couper au mot près ———
/**
 * Un Python à part (PyTorch, transformers et qwen-asr ne doivent rien changer à celui de Whisper), le modèle figé à
 * une révision et vérifié par son empreinte. Mesuré le 2 déc. 2026 (RTX 3090 Ti) : sur une voix claire, l'écart
 * médian entre le début d'un mot et le vrai début de la voix passe de 135 à 45 ms ; dans une salle bruyante, de 170 à
 * 155 ms. Une minute de parole recalée en moins d'une seconde sur la carte (chargement compris : une dizaine).
 */
export const DOSSIER_ALIGNEMENT = path.join(DOSSIER_SUPPORT, 'moteurs', 'alignement');
const VENV_ALIGNEMENT = path.join(DOSSIER_ALIGNEMENT, 'python');
export const PYTHON_ALIGNEMENT = WINDOWS ? path.join(VENV_ALIGNEMENT, 'Scripts', 'python.exe') : path.join(VENV_ALIGNEMENT, 'bin', 'python');
export const MODELE_ALIGNEMENT = {
  depot: 'Qwen/Qwen3-ForcedAligner-0.6B', revision: 'c7cbfc2048c462b0d63a45797104fc9db3ad62b7', dossier: path.join(DOSSIER_ALIGNEMENT, 'modele'),
  poids: {fichier: 'model.safetensors', octets: 1835544544, sha256: '47831d0e82f96b20e9034dba01a075ee06436654719f6a68289e49f1b65ce0e7'},
  licence: 'Apache-2.0 (Qwen, Alibaba Cloud)', source: 'https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B',
};
const PAQUETS_ALIGNEMENT = ['qwen-asr==0.0.6', 'opencv-python-headless==4.14.0.94', 'python_speech_features==0.6'];
/**
 * Qui parle à l'image (outils/qui_parle.py) : Light-ASD (MIT) et ses poids, publiés dans le dépôt de l'auteur (commit
 * figé), et YuNet pour trouver les visages (le même que le moteur Vision PC). Dans le dossier du modèle de recalage.
 */
export const FICHIERS_PAROLE = [
  {fichier: 'pretrain_AVA_CVPR.model', url: 'https://raw.githubusercontent.com/Junhua-Liao/Light-ASD/ed38c232de5efe0261dbd68627c0ade7cdfe14eb/weight/pretrain_AVA_CVPR.model',
    octets: 4175289, sha256: 'd44bc3ea7baa8e0946fa3921311714a630ed8b90a1928fab0dbe30d918909317', licence: 'MIT (© 2023 Liao Junhua), entraîné sur AVA-ActiveSpeaker', source: 'https://github.com/Junhua-Liao/Light-ASD'},
  {...TABLE_VISION.modeles.visages},
];
const tailleAlignement = (nvidia = !!carteNvidia()) => (nvidia ? '4,4 Go' : '2,4 Go');

/** Le recalage des mots est-il prêt ? Son Python, le modèle à la bonne taille, et ce qu'il a dit de lui à l'installation. */
export function etatAlignement() {
  if (MAC || !fs.existsSync(PYTHON_ALIGNEMENT)) return {pret: false};
  let e = null;
  try { e = JSON.parse(fs.readFileSync(path.join(DOSSIER_ALIGNEMENT, 'etat.json'), 'utf8')); } catch { /* pas installé jusqu'au bout */ }
  let taille = 0;
  try { taille = fs.statSync(path.join(MODELE_ALIGNEMENT.dossier, MODELE_ALIGNEMENT.poids.fichier)).size; } catch { /* pas de modèle */ }
  const pret = !!e && taille === MODELE_ALIGNEMENT.poids.octets;
  const parole = pret && FICHIERS_PAROLE.every((f) => { try { return fs.statSync(path.join(MODELE_ALIGNEMENT.dossier, f.fichier)).size === f.octets; } catch { return false; } });
  return {pret, parole, carte: pret && !!e.carte};
}

/** L'empreinte d'un gros fichier, lue par morceaux (le modèle fait 1,8 Go). */
export async function empreinteFichier(f) {
  const h = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(f), new (await import('node:stream')).Writable({write(m, _e, ok) { h.update(m); ok(); }}));
  return h.digest('hex');
}

let installationAlignement = null;
/**
 * Installe le recalage des mots : son Python, PyTorch (pour CUDA avec une carte NVIDIA), qwen-asr, puis le modèle à sa
 * révision figée, vérifié (taille, empreinte) ; SOURCE.md et etat.json. `DERUSH_ALIGNEUR_COPIE` : un dossier qui a
 * déjà le modèle (les essais), vérifié pareil.
 */
export function installerAlignement(prog = () => {}) {
  installationAlignement ??= (async () => {
    if (MAC) throw new Error('Le recalage des mots n’est pas encore proposé sur Mac.');
    const u = uv();
    if (!u) throw new Error('L’outil « uv » est introuvable : installe-le (https://docs.astral.sh/uv/) puis réessaie.');
    const nvidia = !!carteNvidia();
    fs.mkdirSync(DOSSIER_ALIGNEMENT, {recursive: true});
    if (!fs.existsSync(PYTHON_ALIGNEMENT)) await lancer(u, ['venv', '--python', '3.12', VENV_ALIGNEMENT], {env: envUv()});
    prog(0.03);
    const torch = nvidia ? [`torch==${TORCH_CUDA.version}+${TORCH_CUDA.cuda}`, '--extra-index-url', TORCH_CUDA.index] : [`torch==${TORCH_CUDA.version}`];
    try {
      await lancer(u, ['pip', 'install', '--python', PYTHON_ALIGNEMENT, ...torch, ...PAQUETS_ALIGNEMENT], {env: envUv(), dureeMax: 60 * 60e3});
    } catch (e) {
      throw new Error(`Le recalage des mots n’a pas pu s’installer (il faut Internet) : ${String(e.message).slice(0, 300)}`);
    }
    prog(0.55);
    const m = MODELE_ALIGNEMENT;
    const poids = path.join(m.dossier, m.poids.fichier);
    const copie = process.env.DERUSH_ALIGNEUR_COPIE;
    const bon = () => { try { return fs.statSync(poids).size === m.poids.octets; } catch { return false; } };
    if (!bon()) {
      if (copie) copierDossier(copie, m.dossier);
      else {
        await lancer(PYTHON_ALIGNEMENT, ['-I', '-c', 'import sys; from huggingface_hub import snapshot_download; snapshot_download(sys.argv[1], revision=sys.argv[2], local_dir=sys.argv[3])', m.depot, m.revision, m.dossier],
          {env: {...process.env, HF_HUB_DISABLE_TELEMETRY: '1'}, dureeMax: 60 * 60e3});
      }
    }
    // qui parle à l'image : les poids de Light-ASD et YuNet, vérifiés pareil
    for (const f of FICHIERS_PAROLE) {
      const dest = path.join(m.dossier, f.fichier);
      try { if (fs.statSync(dest).size === f.octets) continue; } catch { /* à télécharger */ }
      await telechargerVerifie(f.url, dest, f, () => {}, copie ? path.join(copie, f.fichier) : null);
    }
    prog(0.92);
    if (!bon() || await empreinteFichier(poids) !== m.poids.sha256) {
      fs.rmSync(poids, {force: true});
      throw new Error('Le modèle de recalage reçu ne correspond pas à celui qui a été vérifié : rien n’est gardé.');
    }
    fs.writeFileSync(path.join(DOSSIER_ALIGNEMENT, 'SOURCE.md'), [
      '# Le recalage des mots de Dérush : d’où vient chaque pièce', '',
      `Installé le ${new Date().toISOString().slice(0, 10)} par Dérush. Il recale le début et la fin de chaque mot transcrit sur la voix (outils/recaler.py).`, '',
      `- Modèle : ${m.depot}, révision \`${m.revision}\`, téléchargé depuis ${m.source} ; \`${m.poids.fichier}\` : ${m.poids.octets} octets, SHA-256 \`${m.poids.sha256}\`. Licence : ${m.licence}.`,
      ...FICHIERS_PAROLE.map((f) => `- Qui parle à l'image : \`${f.fichier}\` (${f.octets} octets, SHA-256 \`${f.sha256}\`), depuis ${f.url}. Licence : ${f.licence}. Source : ${f.source}.`),
      '- Le réseau de Light-ASD est repris dans Dérush (outils/lightasd_modele.py, licence MIT, avec son avis de licence).',
      `- Programmes (dossier \`python/\`, depuis PyPI par uv) : ${[...torch.filter((x) => !x.startsWith('--') && !x.startsWith('http')), ...PAQUETS_ALIGNEMENT].map((p) => `\`${p}\``).join(', ')} et leurs dépendances. qwen-asr : Apache-2.0. PyTorch : BSD-3-Clause.`,
      ...(nvidia ? ['- Avec une carte NVIDIA, PyTorch pour CUDA vient avec les bibliothèques CUDA de NVIDIA (leur licence, pas une licence libre).'] : []), '',
    ].join('\n'));
    const {out} = await lancer(PYTHON_ALIGNEMENT, ['-I', '-c', 'import json, torch; print(json.dumps({"torch": torch.__version__, "carte": torch.cuda.is_available()}))']);
    const e = JSON.parse(String(out).trim().split('\n').pop() || '{}');
    fs.writeFileSync(path.join(DOSSIER_ALIGNEMENT, 'etat.json'), JSON.stringify({...e, nvidia, le: new Date().toISOString()}, null, 2));
    prog(1);
    return etatMoteurs();
  })().finally(() => { installationAlignement = null; });
  return installationAlignement;
}

/** État de chaque moteur, avec une phrase simple quand il n'est pas prêt. */
export async function etatMoteurs() {
  const m = await modules();
  const peutInstaller = !!uv();
  const v = etatVisionPC();
  const ici = v.carte ? `Sur ta carte graphique${v.nom_carte ? ` (${v.nom_carte.replace(/^NVIDIA\s+/i, '')})` : ''}.` : 'Sur ton processeur.';
  const pcAInstaller = (nom, pourquoi) => ({ok: false, installable: peutInstaller, taille: tailleVision(), nom, pourquoi});
  return {
    outils: m.outils
      ? {ok: true, nom: 'Python de Dérush', detail: 'Pillow et NumPy sont disponibles pour les outils d’image de ton IA.'}
      : {ok: false, installable: peutInstaller, nom: 'Python de Dérush', pourquoi: 'Certaines compétences utilisent Python, Pillow et NumPy. Le montage manuel et l’export MP4 fonctionnent sans cet ajout.'},
    whisper: m.mlx_whisper && modeleWhisperPresent()
      ? whisperPret()
      : {ok: false, installable: peutInstaller, taille: whisperSurLaCarte() ? '2,3 Go (avec ce qu’il faut pour ta carte NVIDIA)' : '1,7 Go', nom: 'Whisper', pourquoi: m.mlx_whisper ? 'Le modèle Whisper n’est pas encore téléchargé.' : 'Whisper n’est pas encore installé.'},
    voix: m.demucs
      ? voixPrete()
      : {ok: false, installable: peutInstaller, taille: !MAC && carteNvidia() ? `${TORCH_CUDA.taille} (pour ta carte NVIDIA)` : '450 Mo', nom: 'Demucs', pourquoi: 'La séparation de la voix n’est pas encore installée.'},
    detourage: !MAC
      ? (v.pret
        ? {ok: true, nom: `Détourage (${v.detourage_fin ? 'BiRefNet' : 'PP-HumanSeg'})`, detail: `Détoure la personne filmée, pour passer un titre derrière elle. ${v.detourage_fin ? ici : 'Sur ton processeur : le contour est moins fin qu’avec une carte NVIDIA.'}`}
        : pcAInstaller('Détourage', 'Le détourage de la personne n’est pas encore installé (moteur Vision PC).'))
      : m.detourage
        ? {ok: true, nom: 'Détourage (Apple Vision)', detail: 'Détoure la personne filmée, pour passer un titre derrière elle. Sur ton Mac.'}
        : {ok: false, installable: peutInstaller, taille: '40 Mo', nom: 'Détourage', pourquoi: 'Le détourage de la personne n’est pas encore installé.'},
    alignement: MAC ? null : etatAlignement().pret
      ? (etatAlignement().parole
        ? {ok: true, nom: 'Parole fine (Qwen3-ForcedAligner, Light-ASD)', detail: `Recale chaque mot sur la voix (on coupe au mot près) et, quand plusieurs personnes sont filmées ensemble, le cadre suit celle qui parle. ${etatAlignement().carte ? 'Sur ta carte graphique.' : 'Sur ton processeur.'}`}
        : {ok: true, nom: 'Coupes au mot (Qwen3-ForcedAligner)', detail: 'Recale chaque mot sur la voix : on coupe au mot près. Réinstalle-le pour que le cadre suive aussi celui qui parle.', accelerer: 'Ajouter « qui parle » · 5 Mo'})
      : {ok: false, installable: peutInstaller, taille: tailleAlignement(), nom: 'Parole fine', pourquoi: 'Pas encore installé : les mots gardent les temps de la transcription (environ 0,15 s près), et le cadre d’un plan à plusieurs suit le plus grand visage, pas celui qui parle.'},
    // repérer dans les rushes, sur la carte NVIDIA (lib/reperer.mjs, chargé seulement ici : il lit ce module) ; rien sur Mac
    reperer: MAC ? null : (await import('./reperer.mjs')).ligneReglages(),
    vision: !MAC
      ? (v.pret
        ? {ok: true, nom: 'Vision PC', detail: `Repère visages et sujets pour le recadrage, dit ce que montre chaque rush, lit le texte à l’écran, met une photo en relief. ${ici}`}
        : pcAInstaller('Vision PC', `Le recadrage qui suit les visages, la lecture du texte à l’écran et la recherche par ce qu’on voit ne sont pas encore installés. Sans eux, sous ${NOM_SYSTEME}, Dérush recadre au centre.`))
      : fs.existsSync(VISION)
        ? {ok: true, nom: 'Apple Vision', detail: 'Repère visages et sujets pour le recadrage. Intégré à macOS.'}
        : {ok: false, installable: false, nom: 'Apple Vision', pourquoi: 'L’outil de recadrage n’a pas pu être préparé sur cet ordinateur.'},
  };
}

/**
 * Whisper installé : sur la puce Apple, sur la carte NVIDIA (cuBLAS 12 présent), ou sur le processeur ; avec une carte
 * NVIDIA sans cuBLAS, Réglages propose de l'ajouter (`accelerer`). Rien ne change tout seul.
 */
function whisperPret() {
  if (WHISPER_MLX) return {ok: true, nom: 'Whisper large-v3-turbo', detail: 'Sur ton Mac, gratuit, accéléré par la puce Apple.'};
  if (whisperSurLaCarte() && cublasPresent()) return {ok: true, nom: 'Whisper large-v3-turbo', detail: 'Sur ta carte graphique, gratuit (faster-whisper) : environ 30 fois plus vite que le temps réel.'};
  if (whisperSurLaCarte()) return {ok: true, nom: 'Whisper large-v3-turbo', detail: 'Sur ton processeur, gratuit (faster-whisper). Ta carte NVIDIA le ferait environ 10 fois plus vite.', accelerer: `Utiliser la carte · ${CUBLAS_WHISPER.taille}`};
  return {ok: true, nom: 'Whisper large-v3-turbo', detail: 'Sur ton ordinateur, gratuit (faster-whisper).'};
}

/**
 * Demucs installé : sur la carte NVIDIA (PyTorch fait pour CUDA), ou sur le processeur ; avec une carte NVIDIA et un
 * PyTorch pour le processeur, Réglages propose de le changer (`accelerer` : le texte du bouton). Rien ne change tout seul.
 */
function voixPrete() {
  const cuda = !MAC && cudaDeTorch();
  if (cuda) return {ok: true, nom: 'Demucs (htdemucs)', detail: 'Sépare la voix de la musique et du bruit, sur ta carte graphique.'};
  if (!MAC && carteNvidia()) return {ok: true, nom: 'Demucs (htdemucs)', detail: 'Sépare la voix de la musique et du bruit, sur ton processeur. Ta carte NVIDIA le ferait bien plus vite.', accelerer: `Utiliser la carte · ${TORCH_CUDA.taille}`};
  return {ok: true, nom: 'Demucs (htdemucs)', detail: 'Sépare la voix de la musique et du bruit, sur ton ordinateur.'};
}

/**
 * L'analyse d'images est-elle possible ici ? Sur Mac, l'outil Apple Vision (`etiquettes` : assez récent pour les
 * étiquettes) ; ailleurs, le moteur Vision PC installé.
 */
export async function visionDisponible({etiquettes = false} = {}) {
  return MAC ? !!(await binVision({etiquettes})) : etatVisionPC().pret;
}

/**
 * Lance l'analyse d'un dossier d'images (`cadrage` ou `etiquettes`) : derush-vision (Apple Vision) sur Mac,
 * outils/vision_pc.py ailleurs ; même usage, même JSON ({images: […]}). null si elle n'est pas possible ici.
 */
export async function lancerVision(mode, dossier, prog) {
  if (!(await visionDisponible({etiquettes: mode === 'etiquettes'}))) return null;
  const surStderr = (s) => { for (const x of s.matchAll(/progress=(\d+)%/g)) prog?.(Number(x[1]) / 100); };
  const {out} = MAC ? await lancer(await binVision({etiquettes: mode === 'etiquettes'}), [mode, dossier], {surStderr}) : await lancerPython('vision_pc.py', [mode, dossier], prog);
  return JSON.parse(out.toString());
}

/** Installe un moteur (whisper, voix ou detourage) : environnement Python isolé, paquets, puis modèle s'il en faut un. */
export async function installer(nom, prog = () => {}) {
  // hors du Mac, le détourage et l'analyse d'images viennent du même moteur, Vision PC
  if (!MAC && (nom === 'detourage' || nom === 'vision')) return installerVision(prog);
  if (nom === 'alignement') return installerAlignement(prog);
  // le repérage dans les rushes (lib/reperer.mjs, qui lit ce module : chargé seulement ici)
  if (nom === 'reperer') return (await import('./reperer.mjs')).installerReperer(prog);
  if (nom === 'vision') throw new Error('Sur Mac, Apple Vision est déjà là : rien à installer.');
  const u = uv();
  if (!u) throw new Error('L’outil « uv » est introuvable : installe-le (https://docs.astral.sh/uv/) puis réessaie.');
  fs.mkdirSync(path.dirname(VENV), {recursive: true});
  if (!fs.existsSync(PYTHON)) {
    prog(0.02);
    await lancer(u, ['venv', '--python', '3.12', VENV], {env: envUv()});
  }
  prog(0.06);
  const paquets = {whisper: [WHISPER_MLX ? 'mlx-whisper' : 'faster-whisper', ...(whisperSurLaCarte() ? CUBLAS_WHISPER.paquets : [])], voix: ['demucs', 'soundfile', 'scipy'], detourage: ['pyobjc-framework-Vision', 'pyobjc-framework-Quartz', 'pillow', 'numpy'], outils: ['pillow', 'numpy']}[nom];
  if (!paquets) throw new Error(`Moteur inconnu : ${nom}.`);
  if (nom === 'voix' && !MAC && carteNvidia()) {
    // la carte NVIDIA : PyTorch fait pour CUDA, d'abord (demucs, installé ensuite, le garde) ; la version exacte, avec son
    // « +cu… », remplace aussi un PyTorch pour le processeur déjà là. Pour uv, l'index « en plus » passe avant PyPI.
    const v = `${TORCH_CUDA.version}+${TORCH_CUDA.cuda}`;
    await lancer(u, ['pip', 'install', '--python', PYTHON, `torch==${v}`, '--extra-index-url', TORCH_CUDA.index], {env: envUv(), dureeMax: 60 * 60e3});
  }
  await lancer(u, ['pip', 'install', '--python', PYTHON, ...paquets], {env: envUv()});
  memo.t = 0;
  prog(0.3);
  const suivre = (s) => {
    for (const x of s.matchAll(/(\d+)%\|/g)) prog(0.3 + (Number(x[1]) / 100) * 0.69);
  };
  if (nom === 'whisper') await lancer(PYTHON, ['-c', `from huggingface_hub import snapshot_download; snapshot_download("${DEPOT_MODELE}")`], {surStderr: suivre});
  else if (nom === 'voix') await lancer(PYTHON, ['-c', 'from demucs.pretrained import get_model; get_model("htdemucs")'], {surStderr: suivre});
  memo.t = 0;
  return etatMoteurs();
}

/**
 * Le Python qui lance ce script : hors du Mac, ceux de l'analyse d'images (SCRIPTS_VISION) tournent dans celui du
 * moteur Vision PC, s'il est installé ; tout le reste dans le Python de Dérush.
 */
export const pythonPour = (script) => (script === 'recaler.py' || script === 'qui_parle.py' ? PYTHON_ALIGNEMENT : !MAC && SCRIPTS_VISION.has(script) && fs.existsSync(PYTHON_VISION) ? PYTHON_VISION : PYTHON);

/** Lance un script Python de Dérush ; il écrit « progress=NN% » sur sa sortie d'erreur. */
export function lancerPython(script, args, prog, {horsLigne=false,dureeMax=0,signal}={}) {
  const environnement=horsLigne ? {...envSansSecrets(),HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1'} : process.env;
  return lancer(pythonPour(script), [path.join(RACINE_APP, 'outils', script), ...args], {
    dureeMax, signal, env: {...environnement, DERUSH_FFMPEG: FFMPEG, DERUSH_FFPROBE: FFPROBE, PYTHONUNBUFFERED: '1', TOKENIZERS_PARALLELISM: 'false', DERUSH_VISION_MODELES: MODELES_VISION, DERUSH_ALIGNEUR_MODELE: MODELE_ALIGNEMENT.dossier, DERUSH_QUI_PARLE_MODELES: MODELE_ALIGNEMENT.dossier},
    surStderr: (s) => {
      for (const x of s.matchAll(/progress=(\d+)%/g)) prog?.(Number(x[1]) / 100);
    },
  });
}

let memoBlender = null;
let blenderEnCours = null; // une recherche déjà en route est partagée : Blender met près d'une seconde à répondre
let tourBlender = 0;
/** À appeler quand Blender vient d'être installé : la prochaine question repart de zéro (pas d'une recherche d'avant). */
export const oublierBlender = () => { memoBlender = null; blenderEnCours = null; tourBlender++; };
/**
 * Blender, pour la 3D réaliste. On garde son vrai chemin : appelé par un lien (~/.local/bin/blender…),
 * il cherche ses fichiers à côté du lien et ne démarre pas.
 */
export function etatBlender() {
  if (memoBlender) return Promise.resolve(memoBlender);
  if (blenderEnCours) return blenderEnCours;
  const tour = tourBlender;
  const p = chercherBlender()
    .then((v) => { if (tour === tourBlender) memoBlender = v; return v; })
    .finally(() => { if (blenderEnCours === p) blenderEnCours = null; });
  blenderEnCours = p;
  return p;
}
async function chercherBlender() {
  const apps = [];
  const lister = (d, re, sous) => { try { for (const f of fs.readdirSync(d)) if (re.test(f)) apps.push(path.join(d, f, ...sous)); } catch { /* dossier absent */ } };
  if (MAC) for (const d of ['/Applications', path.join(os.homedir(), 'Applications')]) lister(d, /^Blender.*\.app$/i, ['Contents', 'MacOS', 'Blender']);
  if (WINDOWS) for (const b of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean)) lister(path.join(b, 'Blender Foundation'), /^Blender/i, ['blender.exe']);
  const candidats = [process.env.DERUSH_BLENDER, ...apps, '/opt/homebrew/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender', '/usr/bin/blender',
    path.join(os.homedir(), '.local', 'share', 'flatpak', 'exports', 'bin', 'org.blender.Blender'), '/var/lib/flatpak/exports/bin/org.blender.Blender', trouver('blender')].filter((c) => c && fs.existsSync(c));
  let mieux = null;
  const vus = new Set(); // un lien et le programme qu'il désigne : le même Blender, lancé une seule fois
  for (const c of candidats) {
    try {
      const reel = fs.realpathSync(c);
      if (vus.has(reel)) continue;
      vus.add(reel);
      const {out} = await lancer(reel, ['--version'], {silenceMax: 20000});
      const version = /Blender (\d+\.\d+(?:\.\d+)?)/.exec(out.toString())?.[1];
      if (version && (!mieux || version.localeCompare(mieux.version, undefined, {numeric: true}) > 0)) mieux = {chemin: reel, version};
    } catch { /* celui-ci ne se lance pas : on passe au suivant */ }
  }
  return mieux
    ? {ok: true, ...mieux, nom: `Blender ${mieux.version}`, detail: `Blender ${mieux.version}. L’IA s’en sert pour la 3D réaliste.`}
    : {ok: false, installable: true, pourquoi: 'Blender n’est pas installé : l’IA fait la 3D dans la page (Three.js). Pour une 3D réaliste, installe Blender.'};
}
