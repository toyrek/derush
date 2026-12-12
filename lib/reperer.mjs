// Dérush — repérer dans les rushes (la commande derush-medias, la compétence derush-reperer) : six moteurs qui tournent
// sur la carte NVIDIA, sans rien envoyer en ligne (outils/reperer.py).
//   - Retrouver un passage par ce qu'on y voit (Qwen3-VL-Embedding), par ce qu'on y voit et entend ensemble (PE-AV),
//     relire les meilleurs candidats (Qwen3-VL-Reranker), chercher dans des notes et des transcriptions d'une langue à
//     l'autre (BGE-M3), dire qui parle quand dans une interview (Nemotron), donner la profondeur d'un plan (Video Depth
//     Anything).
//   - Deux Python à part : Qwen3-VL demande transformers 4.57, PE-AV et Nemotron transformers 5. PyTorch 2.8 pour CUDA
//     12.8 : les versions essayées ensemble (RTX 3090 Ti, 5 déc. 2026).
//   - Chaque modèle est figé à une révision ; chacun de ses fichiers a sa taille, les poids et le code leur empreinte
//     (lib/reperer.json). Le code de Video Depth Anything vient de son dépôt, à un commit figé, fichier par fichier.
//   - Les dossiers gardent les noms de la première installation, faite à la main sur le PC de montage
//     (moteurs/qwen3-vl-recherche et moteurs/medias-yabai) : elle est reprise telle quelle, rien n'est retéléchargé.
//   - Hors du Mac, avec une carte NVIDIA seulement. Le module s'installe d'un clic dans Réglages (44 Go).
// Pour les essais seulement : DERUSH_REPERER_TABLE (une autre table), DERUSH_REPERER_MOTEURS (un dossier de moteurs déjà
// installés, lu sans rien y écrire) et DERUSH_REPERER_COPIE (un dossier d'où copier les modèles au lieu de les télécharger).
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {FFMPEG, FFPROBE, lancer} from './outils.mjs';
import {MAC, carteNvidia, memoireLibreNvidia, dossierSupport, envSansSecrets, pythonIsole} from './plateforme.mjs';
import {uv, envUv, telechargerVerifie, empreinteFichier} from './moteurs.mjs';
import {placeLibre, GO} from './disque.mjs';

export const TABLE_REPERER = JSON.parse(fs.readFileSync(process.env.DERUSH_REPERER_TABLE || new URL('./reperer.json', import.meta.url), 'utf8'));
const T = TABLE_REPERER;
export const MOTEURS_REPERER = Object.keys(T.moteurs);
const SCRIPT = fileURLToPath(new URL('../outils/reperer.py', import.meta.url));
const NOM = 'Repérer dans les rushes';

/** Le dossier des moteurs de Dérush, où vivent les deux Python et les modèles du repérage. */
export const dossierMoteursReperer = () => process.env.DERUSH_REPERER_MOTEURS || path.join(dossierSupport(), 'moteurs');
/** Le Python « recherche » (Qwen3-VL) ou « medias » (les autres). */
export const pythonReperer = (nom) => pythonIsole(path.join(dossierMoteursReperer(), T.pythons[nom].dossier));
const taille = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
const fichiersDe = (x) => Object.entries(x.fichiers).map(([chemin, [octets, sha256 = null]]) => ({chemin, octets, sha256}));

/** Les fichiers d'un modèle qui manquent, ou qui n'ont pas leur taille. */
function manquesModele(id) {
  const m = T.modeles[id];
  const d = path.join(dossierMoteursReperer(), m.dossier);
  return fichiersDe(m).filter((f) => taille(path.join(d, f.chemin)) !== f.octets);
}
/**
 * Les fichiers d'un code qui manquent. Leur présence suffit : la première installation l'a pris par Git, qui sous
 * Windows change les fins de ligne (et donc la taille) ; une installation par Dérush les vérifie un par un.
 */
function manquesCode(id) {
  const c = T.codes[id];
  const d = path.join(dossierMoteursReperer(), c.dossier);
  return fichiersDe(c).filter((f) => !fs.existsSync(path.join(d, f.chemin)));
}

/**
 * Ce qui est prêt sur cet ordinateur : {disponible, pret, moteurs: {qwen: {pret, manque: […]}, …}, carte, memoire_mo,
 * pourquoi}. `disponible` : hors du Mac, avec une carte NVIDIA. Rien n'est lancé : on regarde les fichiers.
 */
export function etatReperer() {
  const carte = MAC ? null : carteNvidia();
  const moteurs = {};
  for (const [nom, x] of Object.entries(T.moteurs)) {
    const manque = [];
    if (!fs.existsSync(pythonReperer(x.python))) manque.push(`son Python (${x.python})`);
    for (const id of x.modeles) if (manquesModele(id).length) manque.push(T.modeles[id].nom);
    for (const id of x.codes ?? []) if (manquesCode(id).length) manque.push(T.codes[id].nom);
    moteurs[nom] = {pret: !manque.length, manque};
  }
  const prets = Object.values(moteurs).filter((x) => x.pret).length;
  const pourquoi = MAC ? 'Pas sur Mac : ces moteurs ont besoin d’une carte graphique NVIDIA.'
    : !carte ? 'Il lui faut une carte graphique NVIDIA : il n’y en a pas sur cet ordinateur.'
      : prets === MOTEURS_REPERER.length ? null
        : prets ? `Incomplet : ${prets} moteurs sur ${MOTEURS_REPERER.length} sont prêts ; pour les autres, la personne le réinstalle dans Réglages › ${NOM}.`
          : `Pas installé : la personne l’installe dans Réglages › ${NOM} (${T.taille}).`;
  return {disponible: !MAC && !!carte, pret: !MAC && !!carte && prets === MOTEURS_REPERER.length, prets, moteurs, carte: carte?.nom ?? null, memoire_mo: carte?.memoire_mo ?? null, pourquoi};
}

/** La ligne de Réglages (lib/moteurs.mjs etatMoteurs) ; null sur Mac, où rien n'est proposé. */
export function ligneReglages() {
  if (MAC) return null;
  const e = etatReperer();
  if (e.pret) return {ok: true, nom: NOM, detail: `Retrouve un passage par ce qu’on y voit et entend, cherche dans les notes d’une langue à l’autre, sépare les voix d’une interview, donne la profondeur d’un plan. Sur ta carte graphique (${String(e.carte).replace(/^NVIDIA\s+/i, '')}), sans rien envoyer en ligne.`};
  if (!e.disponible) return {ok: false, installable: false, nom: NOM, pourquoi: 'Il lui faut une carte graphique NVIDIA (24 Go de mémoire pour tous ses moteurs).'};
  return {ok: false, installable: !!uv(), taille: T.taille, nom: NOM, pourquoi: e.prets ? `Incomplet : ${e.prets} moteurs sur ${MOTEURS_REPERER.length} sont prêts. Réinstalle-le pour les autres.` : 'Pas encore installé : ton IA cherche alors dans les rushes par la transcription et les images analysées.'};
}

/** La ligne des consignes de l'IA (lib/claude.mjs), seulement quand un moteur au moins est prêt. */
export function consigneReperer() {
  const e = etatReperer();
  if (!e.disponible) return '';
  const prets = Object.entries(e.moteurs).filter(([, x]) => x.pret).map(([n]) => n);
  if (!prets.length) return '';
  return `- Repérer dans les rushes, sur la carte NVIDIA et sans rien envoyer en ligne : « derush-medias » (${prets.join(', ')}) retrouve un passage par ce qu’on y voit et entend, cherche dans des notes d’une langue à l’autre, sépare les voix d’une interview, donne la profondeur d’un plan. La méthode est dans la compétence derush-reperer ; derush-medias --help dit tout. Regarde les meilleurs passages avant de t’en servir.`;
}

/**
 * Pourquoi ne pas lancer maintenant un moteur qui demande beaucoup de mémoire (`memoire_mo` dans la table), ou null.
 * Sans assez de mémoire libre sur la carte, le pilote de Windows prend celle de l'ordinateur, bien plus lente : le
 * moteur et ce qui occupe déjà la carte (une analyse de Dérush) n'avancent plus. `libre_mo` null : inconnue, on essaie.
 */
export function refusMemoire(moteur, libre_mo) {
  const besoin = T.moteurs[moteur]?.memoire_mo;
  if (!besoin || libre_mo == null || libre_mo >= besoin) return null;
  return `« ${moteur} » a besoin d’environ ${Math.round(besoin / 1024)} Go libres sur la carte graphique, il en reste ${Math.floor(libre_mo / 1024)} : un autre programme l’occupe (une analyse de Dérush, un autre moteur). Relance-le quand il a fini ; en attendant, garde le classement de qwen.`;
}

/**
 * Les octets qu'il reste à poser sur le disque : les fichiers des modèles qui manquent, et chaque Python absent (`go`
 * dans la table, mesuré sur une installation complète, ses paquets compris).
 */
export function placeAPoser() {
  const modeles = Object.keys(T.modeles).reduce((n, id) => n + manquesModele(id).reduce((s, f) => s + f.octets, 0), 0);
  const pythons = Object.entries(T.pythons).filter(([nom]) => !fs.existsSync(pythonReperer(nom))).reduce((n, [, p]) => n + p.go * GO, 0);
  return modeles + pythons;
}

/**
 * Pourquoi ne pas commencer l'installation, faute de place sur le disque des moteurs, ou null. Il y faut ce qui reste à
 * poser et une marge (ce qui se décompresse en route) : un disque plein arrêterait l'installation au milieu, des Go
 * téléchargés pour rien. `libre` (octets) null : inconnue, on essaie.
 */
export function refusPlace(libre, besoin = placeAPoser()) {
  const total = besoin + 3 * GO;
  if (!besoin || libre == null || libre >= total) return null;
  const disque = path.parse(path.resolve(dossierMoteursReperer())).root.replace(/[\\/]+$/, '');
  return `Il ne reste que ${String(Math.floor((libre / GO) * 10) / 10).replace('.', ',')} Go sur le disque${disque ? ` ${disque}` : ''}, et le repérage dans les rushes en demande encore environ ${Math.ceil(total / GO)} : libère de la place (la corbeille, de vieux fichiers), puis relance l’installation.`;
}

/** L'environnement des moteurs : hors ligne, en UTF-8, sans les clés de l'ordinateur. */
const envMoteurs = () => ({...envSansSecrets(), DERUSH_REPERER_MOTEURS: dossierMoteursReperer(), DERUSH_FFMPEG: FFMPEG, DERUSH_FFPROBE: FFPROBE,
  HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', TOKENIZERS_PARALLELISM: 'false'});

/**
 * Lance un moteur (`args` : le moteur, le manifeste, ses options) ; renvoie son code de sortie. Le JSON du résultat va
 * sur la sortie standard, l'avancement sur la sortie d'erreur (`stdio`, comme pour spawn). Refusé, avec la raison, si
 * le moteur n'est pas prêt ici.
 */
export function lancerReperer(args, {cwd = process.cwd(), stdio = 'inherit', signal = null} = {}) {
  const moteur = String(args[0] ?? '');
  const x = T.moteurs[moteur];
  if (!x) return Promise.reject(new Error(`moteur inconnu : « ${moteur} » (${MOTEURS_REPERER.join(', ')}).`));
  const e = etatReperer();
  if (!e.disponible) return Promise.reject(new Error(e.pourquoi));
  if (!e.moteurs[moteur].pret) return Promise.reject(new Error(`« ${moteur} » n’est pas installé sur cet ordinateur (il manque ${e.moteurs[moteur].manque.join(', ')}) : la personne l’installe dans Réglages › ${NOM}.`));
  const refus = refusMemoire(moteur, x.memoire_mo ? memoireLibreNvidia() : null);
  if (refus) return Promise.reject(new Error(refus));
  return new Promise((ok, ko) => {
    const p = spawn(pythonReperer(x.python), ['-X', 'utf8', SCRIPT, ...args.map(String)], {cwd, env: envMoteurs(), stdio, windowsHide: true});
    const arreter = () => { try { p.kill(); } catch { /* déjà fini */ } };
    signal?.addEventListener('abort', arreter, {once: true});
    process.once('exit', arreter); // Dérush qui se ferme ne laisse pas un modèle tourner derrière lui
    p.on('error', (err) => { process.removeListener('exit', arreter); ko(new Error(`le moteur n’a pas pu démarrer (${err.message}).`)); });
    p.on('close', (code) => { process.removeListener('exit', arreter); ok(code ?? 1); });
  });
}

/**
 * Lance la commande derush-medias hors d'un bac à sable (pour le relais de lib/relais.mjs) ; renvoie {code, sortie,
 * erreurs}, même en échec. `signal` l'arrête (l'IA a abandonné sa demande).
 */
export function lancerCommandeMedias(args, {cwd = process.cwd(), dureeMax = 3 * 3600e3, signal = null} = {}) {
  const env = {...process.env, PATH: [path.dirname(process.execPath), process.env.PATH ?? ''].join(path.delimiter)};
  for (const k of ['DERUSH_RELAIS', 'DERUSH_RELAIS_BOITE', 'DERUSH_RELAIS_JETON', 'CODEX_SANDBOX']) delete env[k];
  return new Promise((ok, ko) => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('../outils/derush-medias.mjs', import.meta.url)), ...args.map(String)], {cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
    let sortie = '';
    let erreurs = '';
    const arreter = () => { try { p.kill('SIGTERM'); } catch { /* déjà fini */ } };
    const garde = setTimeout(arreter, dureeMax);
    signal?.addEventListener('abort', arreter, {once: true});
    p.stdout.on('data', (d) => { sortie = (sortie + d).slice(-400000); });
    p.stderr.on('data', (d) => { erreurs = (erreurs + d).slice(-200000); });
    p.on('error', (err) => { clearTimeout(garde); ko(err); });
    p.on('close', (code) => { clearTimeout(garde); ok({code: code ?? 1, sortie, erreurs}); });
  });
}

/** La taille d'un dossier, sous-dossiers compris (les morceaux en cours de téléchargement aussi). */
function tailleDossier(d) {
  let n = 0;
  let noms = [];
  try { noms = fs.readdirSync(d, {withFileTypes: true}); } catch { return 0; }
  for (const e of noms) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) n += tailleDossier(f);
    else if (e.isFile()) n += taille(f);
  }
  return n;
}

/** La provenance de ce qui a été installé, en clair : un SOURCE.md dans chacun des deux dossiers. */
function ecrireSource() {
  const R = dossierMoteursReperer();
  const lignes = [
    `# ${NOM} : d’où vient chaque pièce`, '',
    `Installé le ${new Date().toISOString().slice(0, 10)} par Dérush, d’après \`lib/reperer.json\` (relevé du ${T.releve}). La commande \`derush-medias\``,
    'lance ces moteurs (outils/reperer.py) ; tout tourne sur cet ordinateur, rien n’est envoyé en ligne.', '',
    '## Les modèles', '',
    '| Rôle | Modèle | Révision | Licence | Source |', '|---|---|---|---|---|',
    ...Object.values(T.modeles).map((m) => `| ${m.role} | ${m.nom} (\`${m.dossier}\`) | \`${m.revision}\` | ${m.licence} | ${m.source} |`), '',
    'Les poids et les scripts sont vérifiés par leur empreinte SHA-256, les autres fichiers par leur taille (`lib/reperer.json`).', '',
    '## Le code de Video Depth Anything', '',
    ...Object.values(T.codes).map((c) => `${c.depot}, commit \`${c.commit}\` : ${Object.keys(c.fichiers).length} fichiers, chacun vérifié par son empreinte, dans \`${c.dossier}\`. Licence : ${c.licence}.`), '',
    '## Les programmes (installés depuis PyPI par uv ; PyTorch depuis download.pytorch.org)', '',
    ...Object.entries(T.pythons).map(([nom, p]) => `- \`${p.dossier}\` (${nom}) : ${[...p.torch, ...p.paquets].map((x) => `\`${x}\``).join(', ')} et leurs dépendances.`), '',
    'PyTorch : BSD-3-Clause ; transformers, accelerate, timm, safetensors, tokenizers : Apache-2.0 ; NumPy, SciPy : BSD-3-Clause ; PyAV : BSD-3-Clause ;',
    'OpenCV : Apache-2.0 ; Pillow : MIT-CMU. PyTorch pour CUDA vient avec les bibliothèques CUDA de NVIDIA (leur licence, pas une licence libre).', '',
  ].join('\n');
  for (const p of Object.values(T.pythons)) {
    try { fs.writeFileSync(path.join(R, p.dossier.split('/')[0], 'SOURCE.md'), lignes); } catch { /* dossier en lecture seule */ }
  }
}

/**
 * Pose les modèles qui manquent, à leur révision figée, puis vérifie chaque fichier arrivé (taille ; empreinte des poids
 * et du code) : un fichier qui ne correspond pas est effacé, et l'installation s'arrête. `prog(0 → 1)` suit les octets.
 * `DERUSH_REPERER_COPIE` (les essais) : un dossier d'où les copier, vérifiés pareil.
 */
export async function poserModeles(prog = () => {}) {
  const R = dossierMoteursReperer();
  const copie = process.env.DERUSH_REPERER_COPIE;
  const aVenir = Object.keys(T.modeles).map((id) => [id, manquesModele(id)]).filter(([, manque]) => manque.length);
  const total = aVenir.reduce((n, [, manque]) => n + manque.reduce((s, f) => s + f.octets, 0), 0) || 1;
  let fait = 0;
  for (const [id, manque] of aVenir) {
    const m = T.modeles[id];
    const d = path.join(R, m.dossier);
    fs.mkdirSync(d, {recursive: true});
    const attendu = manque.reduce((s, f) => s + f.octets, 0);
    const avant = tailleDossier(d);
    const suivi = setInterval(() => prog(Math.min(1, (fait + Math.max(0, tailleDossier(d) - avant)) / total)), 3000);
    try {
      if (copie) {
        for (const f of manque) {
          fs.mkdirSync(path.dirname(path.join(d, f.chemin)), {recursive: true});
          fs.copyFileSync(path.join(copie, m.dossier, f.chemin), path.join(d, f.chemin));
        }
      } else {
        const code = 'import json, sys; from huggingface_hub import snapshot_download; a = json.loads(sys.argv[1]); snapshot_download(a["depot"], revision=a["revision"], local_dir=a["dossier"], allow_patterns=a["fichiers"])';
        const env = {...process.env, HF_HUB_DISABLE_TELEMETRY: '1'};
        delete env.HF_HUB_OFFLINE;
        await lancer(pythonReperer(m.python), ['-I', '-c', code, JSON.stringify({depot: m.depot, revision: m.revision, dossier: d, fichiers: manque.map((f) => f.chemin)})], {env, dureeMax: 4 * 3600e3});
      }
    } catch (e) {
      throw new Error(`${m.nom} n’a pas pu être téléchargé (il faut Internet) : ${String(e.message).slice(0, 300)}`);
    } finally { clearInterval(suivi); }
    for (const f of manque) {
      const cible = path.join(d, f.chemin);
      if (taille(cible) !== f.octets || (f.sha256 && await empreinteFichier(cible) !== f.sha256)) {
        fs.rmSync(cible, {force: true});
        throw new Error(`${m.nom} : « ${f.chemin} » ne correspond pas à celui qui a été vérifié : il n’est pas gardé.`);
      }
    }
    fait += attendu;
    prog(fait / total);
  }
}

/** Pose le code de Video Depth Anything, fichier par fichier, à son commit : chacun vérifié (taille, empreinte). */
export async function poserCodes() {
  const copie = process.env.DERUSH_REPERER_COPIE;
  for (const c of Object.values(T.codes)) {
    const d = path.join(dossierMoteursReperer(), c.dossier);
    for (const f of fichiersDe(c)) {
      const cible = path.join(d, f.chemin);
      if (fs.existsSync(cible)) continue;
      fs.mkdirSync(path.dirname(cible), {recursive: true});
      await telechargerVerifie(`${c.adresse}${f.chemin}`, cible, f, () => {}, copie ? path.join(copie, c.dossier, f.chemin) : null);
    }
  }
}

let installation = null;
/**
 * Installe le module : les deux Python et leurs paquets (PyTorch pour CUDA d'abord), puis chaque modèle à sa révision
 * figée et le code de Video Depth Anything, tout vérifié ; ce qui est déjà là et juste n'est pas retéléchargé. `prog(0 → 1)`.
 */
export function installerReperer(prog = () => {}) {
  installation ??= (async () => {
    if (MAC) throw new Error('Le repérage dans les rushes n’existe pas sur Mac : il lui faut une carte graphique NVIDIA.');
    if (!carteNvidia()) throw new Error('Le repérage dans les rushes a besoin d’une carte graphique NVIDIA : il n’y en a pas sur cet ordinateur.');
    const u = uv();
    if (!u) throw new Error('L’outil « uv » est introuvable : installe-le (https://docs.astral.sh/uv/) puis réessaie.');
    const R = dossierMoteursReperer();
    fs.mkdirSync(R, {recursive: true});
    const refus = refusPlace(placeLibre(R));
    if (refus) throw new Error(refus);
    prog(0.01);
    // 1. les deux Python : PyTorch pour CUDA d'abord (pour uv, l'index « en plus » passe avant PyPI), puis le reste depuis
    //    PyPI seul, qui garde ce PyTorch
    const pythons = Object.entries(T.pythons);
    for (const [i, [nom, p]] of pythons.entries()) {
      const venv = path.join(R, p.dossier);
      fs.mkdirSync(path.dirname(venv), {recursive: true});
      try {
        if (!fs.existsSync(pythonReperer(nom))) await lancer(u, ['venv', '--python', T.python, venv], {env: envUv()});
        await lancer(u, ['pip', 'install', '--python', pythonReperer(nom), ...p.torch, '--extra-index-url', T.index_torch], {env: envUv(), dureeMax: 60 * 60e3});
        await lancer(u, ['pip', 'install', '--python', pythonReperer(nom), ...p.paquets], {env: envUv(), dureeMax: 60 * 60e3});
      } catch (e) {
        throw new Error(`Le repérage dans les rushes n’a pas pu s’installer (il faut Internet) : ${String(e.message).slice(0, 300)}`);
      }
      prog(0.02 + (0.2 * (i + 1)) / pythons.length);
    }
    // 2. les modèles, à leur révision figée ; l'avancement suit les octets arrivés
    await poserModeles((x) => prog(0.22 + 0.72 * x));
    // 3. le code de Video Depth Anything, fichier par fichier, à son commit
    await poserCodes();
    prog(0.96);
    ecrireSource();
    // 4. chaque Python dit s'il voit la carte : gardé avec le module (etat.json), pour qui veut savoir
    const essais = {};
    for (const nom of Object.keys(T.pythons)) {
      const {out} = await lancer(pythonReperer(nom), ['-I', '-c', 'import json, torch; print(json.dumps({"torch": torch.__version__, "carte": torch.cuda.is_available()}))']);
      essais[nom] = JSON.parse(String(out).trim().split('\n').pop() || '{}');
    }
    try { fs.writeFileSync(path.join(R, T.pythons.medias.dossier.split('/')[0], 'etat.json'), JSON.stringify({le: new Date().toISOString(), carte: carteNvidia()?.nom ?? null, pythons: essais}, null, 2)); } catch { /* sans importance */ }
    if (Object.values(essais).some((x) => !x.carte)) throw new Error('Le repérage est installé, mais PyTorch ne voit pas la carte NVIDIA : mets à jour son pilote, puis réessaie.');
    prog(1);
    return ligneReglages();
  })().finally(() => { installation = null; });
  return installation;
}
