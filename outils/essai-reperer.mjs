#!/usr/bin/env node
// Dérush — les essais du repérage dans les rushes (lib/reperer.mjs et sa table lib/reperer.json, outils/reperer.py, la
// commande outils/derush-medias.mjs, la route /medias du relais, la compétence derush-reperer).
//   - Partout, sans rien télécharger ni charger de modèle : la table fige chaque pièce (révisions, tailles, empreintes,
//     licences, versions des paquets) et colle au script Python ; avec une fausse table et de faux modèles, l'état dit
//     ce qui est prêt et ce qui manque, la pose des modèles et du code garde ce qui correspond et efface le reste, le
//     garde-fou de mémoire refuse le reclasseur quand la carte est occupée, la commande a son aide et refuse ce qu'elle
//     ne connaît pas, le relais garde tout dans le dossier de travail ; la commande, la compétence, Réglages et les
//     consignes de l'IA sont branchés.
//   - Avec les moteurs installés (ESSAI_REPERER_MOTEURS : leur dossier, seulement lu : le cache et les résultats vont
//     dans le dossier d'essai), une vidéo de synthèse passe par chaque moteur prêt : qwen (et son cache), pe-av, notes,
//     voix, profondeur. Le reclasseur (8B, environ 18 Go sur la carte) seulement avec ESSAI_REPERER_RECLASSER=1, et si
//     la carte a la mémoire libre qu'il demande.
//   node outils/essai-reperer.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
for (const k of ['DERUSH_RELAIS', 'DERUSH_RELAIS_BOITE', 'DERUSH_RELAIS_JETON', 'DERUSH_REPERER_COPIE', 'DERUSH_SANS_NVIDIA']) delete process.env[k];

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('node outils/essai-reperer.mjs\n  ESSAI_REPERER_MOTEURS=<dossier des moteurs installés> : les vrais moteurs aussi\n  ESSAI_REPERER_RECLASSER=1 : … et le reclasseur (8B, environ 18 Go sur la carte)');
  process.exit(0);
}
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VRAIS = process.env.ESSAI_REPERER_MOTEURS ? path.resolve(process.env.ESSAI_REPERER_MOTEURS) : null;
const tmp = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'derush-essai-reperer-'));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
// les moteurs ne laissent pas de fichiers compilés à côté de leur code (le dossier des vrais moteurs n'est que lu)
process.env.PYTHONDONTWRITEBYTECODE = '1';
const lib = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);

let ok = 0;
let ko = 0;
// un garde-fou : une suite qui reste coincée (un sous-processus qui attend) s'arrête en le disant
setTimeout(() => { console.log(`\n✗ la suite est restée coincée plus de 20 minutes : arrêtée (${ok} essais réussis avant)`); process.exit(2); }, 20 * 60e3).unref();
const essai = (nom, cond, detail = '') => {
  if (cond === true) { ok++; console.log(`  ✓ ${nom}`); return; }
  ko++;
  console.log(`  ✗ ${nom}${detail !== '' ? ` — ${(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)}` : ''}`);
};
const titre = (t) => console.log(`\n${t}`);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const lire = (f) => fs.readFileSync(path.join(D, f), 'utf8');
const memes = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const leve = async (f) => { try { await f(); return null; } catch (e) { return e.message; } };
const json = (t) => { try { return JSON.parse(t); } catch { return null; } };

// ———————————————————————————————————————————————————————————————————————————
titre('La table : chaque pièce figée');
const VRAIE = JSON.parse(lire('lib/reperer.json'));
const NOMS = ['qwen', 'reclasser', 'pe-av', 'notes', 'voix', 'profondeur'];
essai('six moteurs : qwen, reclasser, pe-av, notes, voix, profondeur', memes(Object.keys(VRAIE.moteurs), NOMS), Object.keys(VRAIE.moteurs));
const fautesMoteurs = Object.entries(VRAIE.moteurs).filter(([, x]) => !VRAIE.pythons[x.python] || !x.modeles?.length || !x.role
  || x.modeles.some((id) => VRAIE.modeles[id]?.python !== x.python) || (x.codes ?? []).some((id) => !VRAIE.codes[id])).map(([n]) => n);
essai('chacun nomme son Python, ses modèles (qui tournent dans ce Python) et son rôle', !fautesMoteurs.length, fautesMoteurs);
const fautesModeles = [];
const fautesFichiers = [];
for (const [id, m] of Object.entries(VRAIE.modeles)) {
  const racinePython = VRAIE.pythons[m.python]?.dossier.split('/')[0];
  if (!/^[\w.-]+\/[\w.-]+$/.test(m.depot ?? '') || !/^[0-9a-f]{40}$/.test(m.revision ?? '') || m.source !== `https://huggingface.co/${m.depot}`) fautesModeles.push(`${id} : dépôt, révision ou source`);
  if (!m.licence || !m.nom || !m.role) fautesModeles.push(`${id} : licence, nom ou rôle`);
  if (/non[- ]?commercial|\bNC\b/i.test(m.licence ?? '')) fautesModeles.push(`${id} : licence non commerciale`);
  if (!racinePython || !m.dossier?.startsWith(`${racinePython}/modeles/`)) fautesModeles.push(`${id} : dossier`);
  if (!Object.keys(m.fichiers ?? {}).length) fautesFichiers.push(`${id} : aucun fichier`);
  for (const [f, [octets, empreinte]] of Object.entries(m.fichiers ?? {})) {
    if (!Number.isInteger(octets) || octets <= 0) fautesFichiers.push(`${id}/${f} : taille`);
    if (/\.(safetensors|bin|pth|pt|py)$/.test(f) && !/^[0-9a-f]{64}$/.test(empreinte ?? '')) fautesFichiers.push(`${id}/${f} : empreinte`);
    if (empreinte != null && !/^[0-9a-f]{64}$/.test(empreinte)) fautesFichiers.push(`${id}/${f} : empreinte mal écrite`);
    if (f.includes('..') || f.includes('\\') || path.isAbsolute(f)) fautesFichiers.push(`${id}/${f} : chemin`);
  }
}
essai('chaque modèle : son dépôt à une révision figée, sa source, sa licence (aucune « non commerciale »), son dossier dans celui de son Python', !fautesModeles.length, fautesModeles);
essai('chaque fichier a sa taille ; les poids et les scripts, leur empreinte SHA-256', !fautesFichiers.length, fautesFichiers);
const fautesCodes = [];
for (const [id, c] of Object.entries(VRAIE.codes)) {
  const depot = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/.exec(c.depot ?? '')?.[1];
  if (!depot || !/^[0-9a-f]{40}$/.test(c.commit ?? '') || c.adresse !== `https://raw.githubusercontent.com/${depot}/${c.commit}/`) fautesCodes.push(`${id} : dépôt, commit ou adresse`);
  if (!c.licence || !c.fichiers?.LICENSE) fautesCodes.push(`${id} : licence`);
  for (const [f, [octets, empreinte]] of Object.entries(c.fichiers ?? {})) if (!Number.isInteger(octets) || octets <= 0 || !/^[0-9a-f]{64}$/.test(empreinte ?? '')) fautesCodes.push(`${id}/${f}`);
}
essai('le code de Video Depth Anything : son dépôt à un commit figé, l’adresse de ce commit, sa licence, chaque fichier avec sa taille et son empreinte', !fautesCodes.length, fautesCodes);
const cuda = /^https:\/\/download\.pytorch\.org\/whl\/(cu\d+)$/.exec(VRAIE.index_torch ?? '')?.[1];
const fautesPythons = [];
for (const [nom, p] of Object.entries(VRAIE.pythons)) {
  if (!p.torch?.some((x) => x.startsWith('torch=='))) fautesPythons.push(`${nom} : torch`);
  for (const x of p.torch ?? []) if (!new RegExp(`^[\\w-]+==[\\d.]+\\+${cuda}$`).test(x)) fautesPythons.push(x);
  for (const x of p.paquets ?? []) if (!/^[\w.-]+==[\w.]+$/.test(x)) fautesPythons.push(x);
  if (!(typeof p.go === 'number' && p.go >= 1 && p.go <= 30)) fautesPythons.push(`${nom} : go`);
}
essai('deux Python ; PyTorch pour CUDA depuis download.pytorch.org, chaque paquet à sa version exacte, la place que chacun prend', Object.keys(VRAIE.pythons).length === 2 && !!cuda && /^3\.\d+$/.test(VRAIE.python) && !fautesPythons.length, fautesPythons);
const GiB = 1024 ** 3;
const pose = (Object.values(VRAIE.modeles).reduce((n, m) => n + Object.values(m.fichiers).reduce((s, [o]) => s + o, 0), 0)
  + Object.values(VRAIE.pythons).reduce((n, p) => n + p.go * GiB, 0)) / GiB;
essai(`sa taille (${VRAIE.taille}) couvre ce qu’il pose (${pose.toFixed(1).replace('.', ',')} Go de modèles et de Python) et la marge de l’installation`, parseInt(VRAIE.taille, 10) >= pose && parseInt(VRAIE.taille, 10) <= pose + 4, pose);
const disentTaille = ['INSTALLER.md', 'outils/derush-medias.mjs', 'competences/derush-reperer/SKILL.md', 'AGENTS.md'].filter((f) => !lire(f).includes(VRAIE.taille));
essai(`sa taille (${VRAIE.taille}) est la même partout où elle est dite`, /^\d+ Go$/.test(VRAIE.taille) && !disentTaille.length, disentTaille);
const besoinMo = VRAIE.moteurs.reclasser.memoire_mo;
const go = Math.round(besoinMo / 1000);
const disentMemoire = [['outils/derush-medias.mjs', `environ ${go} Go`], ['competences/derush-reperer/SKILL.md', `environ ${go} Go`], ['INSTALLER.md', `en demande ${go}`]].filter(([f, t]) => !lire(f).includes(t)).map(([f]) => f);
essai(`le reclasseur dit la mémoire qu’il demande sur la carte (${besoinMo} Mo), la même dans l’aide, la compétence et INSTALLER.md`, besoinMo >= 8000 && besoinMo <= 24576 && !disentMemoire.length, disentMemoire);

// ———————————————————————————————————————————————————————————————————————————
titre('Le script Python colle à la table');
const py = lire('outils/reperer.py');
const choix = (/choices=\[([^\]]*)\]/.exec(py)?.[1].match(/"[\w-]+"/g) ?? []).map((x) => x.slice(1, -1));
essai('il connaît exactement les six moteurs de la table', memes(choix, NOMS), choix);
const besoins = (/^BESOINS = \{([\s\S]*?)\}$/m.exec(py)?.[1].match(/"[\w-]+": \(/g) ?? []).map((x) => /"([\w-]+)"/.exec(x)[1]);
essai('… et ce que chacun lit dans un passage, vérifié avant de charger un modèle', memes(besoins, NOMS), besoins);
// la profondeur garde toutes les images du passage en mémoire : un plan (20 s au plus), refusé avant de charger le modèle ;
// et une interview est rendue sous le nom que le manifeste lui donne (jamais le chemin résolu du rush sur l'ordinateur)
essai('la profondeur refuse un passage de plus de 20 secondes (dit aussi par l’aide et la compétence) ; une interview garde le nom de son fichier tel que le manifeste le donne',
  /^PROFONDEUR_MAX_S = 20$/m.test(py) && /fin_p - debut_p > PROFONDEUR_MAX_S/.test(py) && py.indexOf('fin_p - debut_p > PROFONDEUR_MAX_S') < py.indexOf('bilan.update(profondeur(')
  && /20 secondes au plus/.test(lire('outils/derush-medias.mjs')) && /20 secondes au plus/.test(lire('competences/derush-reperer/SKILL.md')) && py.includes('"fichier": str(p["fichier"])') && !py.includes('"fichier": str(source(p))'));
// les dossiers de la table (moteurs/<racine>/…) et ceux du script : QWEN, SUITE, MODELES
const trouvePy = (m) => {
  const [racine, sous, ...reste] = m.dossier.split('/');
  if (racine === 'qwen3-vl-recherche' && sous === 'modeles') return py.includes('QWEN = MOTEURS / "qwen3-vl-recherche/modeles"') && py.includes(`"${reste.join('/')}"`);
  if (racine === 'medias-yabai' && sous === 'modeles') return py.includes('MODELES = SUITE / "modeles"') && py.includes(`MODELES / "${reste.join('/')}`);
  return racine === 'medias-yabai' && py.includes(`SUITE / "${[sous, ...reste].join('/')}"`);
};
const ailleurs = [...Object.values(VRAIE.modeles), ...Object.values(VRAIE.codes)].filter((m) => !trouvePy(m)).map((m) => m.dossier);
essai('il cherche chaque modèle et le code là où Dérush les pose', py.includes('SUITE = MOTEURS / "medias-yabai"') && Object.values(VRAIE.pythons).every((p) => ['qwen3-vl-recherche', 'medias-yabai'].includes(p.dossier.split('/')[0])) && !ailleurs.length, ailleurs);
const scripts = Object.values(VRAIE.modeles).flatMap((m) => Object.keys(m.fichiers).filter((f) => /^scripts\/\w+\.py$/.test(f)).map((f) => path.posix.basename(f, '.py')));
essai('il importe les scripts que la table vérifie (Qwen3-VL) et le code au commit figé (Video Depth Anything)', scripts.length === 2 && scripts.every((s) => py.includes(`from ${s} import`))
  && !!VRAIE.codes['video-depth-anything']?.fichiers['video_depth_anything/video_depth.py'] && py.includes('from video_depth_anything.video_depth import'), scripts);
essai('la sortie standard ne porte que le JSON : tout le reste part sur la sortie d’erreur', /resultat = sys\.stdout\s*\n\s*sys\.stdout = sys\.stderr/.test(py));
essai('hors ligne ; il refuse de se lancer sans le dossier des moteurs ; ses erreurs portent le nom de la commande', py.includes('if not os.environ.get("DERUSH_REPERER_MOTEURS")') && py.includes('HF_HUB_OFFLINE="1"') && py.includes('prog="derush-medias"'));
const perso = /[A-Za-z]:[\\/]+Users[\\/]|\/Users\/[a-z]|\/home\/[a-z]/i;
const avecChemin = ['lib/reperer.json', 'lib/reperer.mjs', 'outils/reperer.py', 'outils/derush-medias.mjs', 'competences/derush-reperer/SKILL.md'].filter((f) => perso.test(lire(f)));
essai('aucun chemin d’un ordinateur dans la table, le code, la commande ni la compétence', !avecChemin.length, avecChemin);

// ———————————————————————————————————————————————————————————————————————————
titre('L’état, avec une fausse table et de faux modèles');
const FAUX = path.join(tmp, 'moteurs');
const COPIE = path.join(tmp, 'copie');
const CONTENUS = {
  'rech/modeles/image': {'config.json': '{"image": true}\n', 'poids.safetensors': 'les poids de l’image'},
  'rech/modeles/relecteur': {'config.json': '{"relecteur": true}\n', 'poids.safetensors': 'les poids du relecteur'},
  'med/modeles/textes': {'pytorch_model.bin': 'les poids des textes', 'tokenizer.json': '{"mots": []}\n'},
  'med/modeles/profondeur': {'poids.pth': 'les poids de la profondeur'},
  'med/code/prof': {'LICENSE': 'Apache-2.0\n', 'video_depth_anything/video_depth.py': 'print("la profondeur")\n'},
};
for (const [d, fichiers] of Object.entries(CONTENUS)) {
  for (const [f, t] of Object.entries(fichiers)) { const c = path.join(COPIE, d, f); fs.mkdirSync(path.dirname(c), {recursive: true}); fs.writeFileSync(c, t); }
}
// les poids, les scripts et le code ont leur empreinte ; les autres fichiers, leur taille seulement (comme la vraie table)
const fichiersDe = (d, empreinte = (f) => /\.(safetensors|bin|pth|py)$/.test(f)) => Object.fromEntries(Object.entries(CONTENUS[d]).map(([f, t]) => [f, empreinte(f) ? [Buffer.byteLength(t), sha(Buffer.from(t))] : [Buffer.byteLength(t)]]));
const modele = (nom, python, dossier) => ({nom, role: `le rôle du ${nom}`, python, dossier, depot: `essai/${nom}`, revision: '0'.repeat(40), licence: 'MIT', source: `https://huggingface.co/essai/${nom}`, fichiers: fichiersDe(dossier)});
const TABLE = {
  releve: '2026-12-05', taille: '1 Mo', python: '3.12', index_torch: 'https://download.pytorch.org/whl/cu128',
  pythons: {recherche: {dossier: 'rech/python', go: 2, torch: [], paquets: []}, medias: {dossier: 'med/python', go: 2.5, torch: [], paquets: []}},
  modeles: {image: modele('Modèle image', 'recherche', 'rech/modeles/image'), relecteur: modele('Modèle relecteur', 'recherche', 'rech/modeles/relecteur'),
    textes: modele('Modèle textes', 'medias', 'med/modeles/textes'), profondeur: modele('Modèle profondeur', 'medias', 'med/modeles/profondeur')},
  // une adresse qui ne répond pas : rien ne part sur Internet, tout vient de la copie
  codes: {prof: {nom: 'Le code de la profondeur', dossier: 'med/code/prof', depot: 'https://github.com/essai/prof', commit: '1'.repeat(40), adresse: 'http://127.0.0.1:9/', licence: 'Apache-2.0', fichiers: fichiersDe('med/code/prof', () => true)}},
  moteurs: {qwen: {python: 'recherche', modeles: ['image'], role: 'l’image'}, reclasser: {python: 'recherche', modeles: ['relecteur'], role: 'relit les meilleurs', memoire_mo: 10_000_000},
    notes: {python: 'medias', modeles: ['textes'], role: 'des textes'}, profondeur: {python: 'medias', modeles: ['profondeur'], codes: ['prof'], role: 'la profondeur'}},
};
fs.writeFileSync(path.join(tmp, 'table.json'), JSON.stringify(TABLE, null, 2));
Object.assign(process.env, {DERUSH_REPERER_TABLE: path.join(tmp, 'table.json'), DERUSH_REPERER_MOTEURS: FAUX});
const P = await lib('plateforme.mjs');
const M = await lib('moteurs.mjs');
const R = await lib('reperer.mjs');
const {FFMPEG, FFPROBE} = await lib('outils.mjs');
const carte = P.MAC ? null : P.carteNvidia();
const libre = carte ? P.memoireLibreNvidia() : null;
console.log(carte ? `  (la carte : ${carte.nom}, ${Math.round(carte.memoire_mo / 1024)} Go dont ${libre == null ? '?' : Math.floor(libre / 1024)} libres)` : '  (pas de carte NVIDIA ici : les essais suivent la branche « sans carte »)');

let e = R.etatReperer();
essai('rien d’installé : aucun moteur prêt, chacun dit ce qui lui manque (son Python, son modèle, son code)', e.prets === 0 && !e.pret && e.moteurs.qwen.manque.join() === 'son Python (recherche),Modèle image' && e.moteurs.profondeur.manque.includes('Le code de la profondeur'), e.moteurs);
essai(carte ? '… et pourquoi : la personne l’installe dans Réglages, sa taille dite' : '… et pourquoi : il lui faut une carte NVIDIA',
  carte ? e.pourquoi === 'Pas installé : la personne l’installe dans Réglages › Repérer dans les rushes (1 Mo).' : /carte graphique NVIDIA/.test(e.pourquoi ?? ''), e.pourquoi);
const l0 = R.ligneReglages();
essai(P.MAC ? 'sur Mac : pas de ligne dans Réglages' : carte ? 'Réglages propose de l’installer (sa taille, ce que fait l’IA sans lui)' : 'Réglages dit qu’il lui faut une carte NVIDIA, sans proposer de l’installer',
  P.MAC ? l0 === null : carte ? l0?.ok === false && l0.installable === !!M.uv() && l0.taille === '1 Mo' && /transcription et les images analysées/.test(l0.pourquoi) : l0?.ok === false && l0.installable === false, l0);
essai('l’IA n’en entend pas parler tant qu’aucun moteur n’est prêt', R.consigneReperer() === '');
const octetsModeles = Object.values(CONTENUS).slice(0, 4).reduce((n, fichiers) => n + Object.values(fichiers).reduce((s, t) => s + Buffer.byteLength(t), 0), 0);
essai('la place qu’il reste à poser : chaque fichier des modèles, et les deux Python', R.placeAPoser() === octetsModeles + 4.5 * GiB, R.placeAPoser());
for (const p of Object.values(TABLE.pythons)) { const f = P.pythonIsole(path.join(FAUX, p.dossier)); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, ''); }
e = R.etatReperer();
essai('les deux Python posés, il manque encore les modèles (et seulement leur place)', e.prets === 0 && e.moteurs.qwen.manque.join() === 'Modèle image' && R.placeAPoser() === octetsModeles, {qwen: e.moteurs.qwen, place: R.placeAPoser()});

titre('La pose des modèles et du code, vérifiés');
process.env.DERUSH_REPERER_COPIE = COPIE;
const avancement = [];
let err = await leve(() => R.poserModeles((x) => avancement.push(x)));
essai('les modèles sont posés et vérifiés (depuis une copie : rien n’est téléchargé) ; l’avancement monte jusqu’au bout', err === null && avancement.length > 0 && avancement.every((x, i) => x >= 0 && x <= 1 && (!i || x >= avancement[i - 1])) && avancement.at(-1) === 1, {err, avancement});
e = R.etatReperer();
essai('sans le code de la profondeur : trois moteurs sur quatre', e.prets === 3 && e.moteurs.profondeur.manque.join() === 'Le code de la profondeur', e.moteurs.profondeur);
err = await leve(() => R.poserCodes());
e = R.etatReperer();
essai('le code posé fichier par fichier, vérifié : tout est prêt, plus rien à poser', err === null && e.prets === 4 && (carte ? e.pret === true && e.pourquoi === null : e.pret === false) && R.placeAPoser() === 0, {err, e});
if (carte) {
  const c = R.consigneReperer();
  essai('l’IA l’apprend dans ses consignes : les moteurs prêts, la compétence, l’aide, regarder avant de s’en servir', /« derush-medias » \(qwen, reclasser, notes, profondeur\)/.test(c) && /derush-reperer/.test(c) && /--help/.test(c) && /Regarde les meilleurs passages/.test(c), c);
  const l = R.ligneReglages();
  essai('Réglages le dit prêt, sur cette carte', l?.ok === true && l.detail.includes(carte.nom.replace(/^NVIDIA\s+/i, '')), l);
}
const poidsImage = path.join(FAUX, 'rech/modeles/image/poids.safetensors');
fs.appendFileSync(poidsImage, 'x');
e = R.etatReperer();
essai('un poids qui n’a plus sa taille : son moteur n’est plus prêt, le modèle est nommé, la personne réinstalle', !e.moteurs.qwen.pret && e.moteurs.qwen.manque.join() === 'Modèle image' && e.prets === 3
  && (!carte || e.pourquoi === 'Incomplet : 3 moteurs sur 4 sont prêts ; pour les autres, la personne le réinstalle dans Réglages › Repérer dans les rushes.'), e);
const copieImage = path.join(COPIE, 'rech/modeles/image/poids.safetensors');
const bonPoids = fs.readFileSync(copieImage);
fs.writeFileSync(copieImage, Buffer.alloc(bonPoids.length, 0x41)); // la même taille, un autre contenu
err = await leve(() => R.poserModeles());
essai('un poids qui n’est pas celui vérifié (même taille, autre empreinte) : refusé, effacé, l’installation s’arrête', /^Modèle image : « poids\.safetensors » ne correspond pas à celui qui a été vérifié/.test(err ?? '') && !fs.existsSync(poidsImage), err);
fs.writeFileSync(copieImage, bonPoids);
err = await leve(() => R.poserModeles());
essai('… reposé depuis le bon : prêt de nouveau', err === null && R.etatReperer().moteurs.qwen.pret, err);
const codeVideo = path.join(FAUX, 'med/code/prof/video_depth_anything/video_depth.py');
fs.rmSync(codeVideo);
e = R.etatReperer();
essai('un fichier du code qui manque : la profondeur n’est plus prête', !e.moteurs.profondeur.pret && e.moteurs.profondeur.manque.join() === 'Le code de la profondeur', e.moteurs.profondeur);
const copieCode = path.join(COPIE, 'med/code/prof/video_depth_anything/video_depth.py');
const bonCode = fs.readFileSync(copieCode);
fs.writeFileSync(copieCode, String(bonCode).replace('la profondeur', 'la Profondeur'));
err = await leve(() => R.poserCodes());
essai('un fichier du code qui n’est pas celui du commit : refusé, rien n’est gardé', /ne correspond pas à celui qui a été vérifié/.test(err ?? '') && !fs.existsSync(codeVideo) && !fs.existsSync(`${codeVideo}.part`), err);
fs.writeFileSync(copieCode, bonCode);
// le téléchargement vérifié lui-même (lib/moteurs.mjs), sans réseau : une copie locale passe par le même contrôle
const fichierRecu = path.join(tmp, 'recu.bin');
const fichierTropGros = path.join(tmp, 'trop-gros.bin');
fs.writeFileSync(fichierTropGros, Buffer.alloc(3 * 1024 * 1024, 7));
let partRecue = 0;
err = await leve(() => M.telechargerVerifie('https://exemple.invalid/x', fichierRecu, {octets: 1000, sha256: sha(Buffer.alloc(1000, 7))}, (p) => { partRecue = Math.max(partRecue, p); }, fichierTropGros));
essai('un fichier plus gros que celui vérifié : refusé dès qu’il dépasse (avant : reçu jusqu’au bout), sans morceau laissé',
  /ne correspond pas à celui qui a été vérifié/.test(err ?? '') && partRecue <= 1 && !fs.existsSync(fichierRecu) && !fs.existsSync(`${fichierRecu}.part`), {err, partRecue});
err = await leve(() => M.telechargerVerifie('https://exemple.invalid/x', fichierRecu, {octets: 1000, sha256: '0'.repeat(64)}, () => {}, path.join(tmp, 'absent.bin')));
essai('un téléchargement qui échoue en route : dit en français, sans morceau laissé sur le disque', /n’est pas arrivé en entier/.test(err ?? '') && !fs.existsSync(`${fichierRecu}.part`), err);
const licence = path.join(FAUX, 'med/code/prof/LICENSE');
fs.writeFileSync(licence, 'Apache-2.0\r\n'); // Git sous Windows change les fins de ligne : la première installation, faite à la main
err = await leve(() => R.poserCodes());
e = R.etatReperer();
essai('reposé depuis le bon ; un fichier du code déjà là (fins de ligne changées par Git) est gardé tel quel', err === null && e.moteurs.profondeur.pret && fs.readFileSync(licence, 'utf8') === 'Apache-2.0\r\n', {err, profondeur: e.moteurs.profondeur});
const sansCarte = spawnSync(process.execPath, ['--input-type=module', '-e', `import(${JSON.stringify(pathToFileURL(path.join(D, 'lib', 'reperer.mjs')).href)}).then((R) => R.installerReperer()).then(() => console.log('installé ?!'), (e) => console.log(e.message));`],
  {encoding: 'utf8', env: {...process.env, DERUSH_SANS_NVIDIA: '1'}});
essai('sans carte NVIDIA, l’installation refuse avant de rien télécharger', /carte graphique NVIDIA/.test(sansCarte.stdout), sansCarte.stdout + sansCarte.stderr);

titre('Le garde-fou de mémoire (le reclasseur)');
const refus = R.refusMemoire('reclasser', 16000);
essai('la carte occupée par autre chose : refusé, avec ce qu’il demande, ce qui reste et quoi faire', /^« reclasser » a besoin d’environ 9766 Go libres sur la carte graphique, il en reste 15 : .*garde le classement de qwen\.$/.test(refus ?? ''), refus);
essai('assez de mémoire, une mémoire inconnue, ou un moteur léger : rien n’est refusé', R.refusMemoire('reclasser', 10_000_000) === null && R.refusMemoire('reclasser', null) === null && R.refusMemoire('qwen', 1) === null);

titre('Le garde-fou de place sur le disque (l’installation)');
const refusDisque = R.refusPlace(1.25 * GiB, 2.5 * GiB + 26);
essai('pas assez de place pour ce qui reste à poser et la marge : refusé avant de rien télécharger, avec ce qui reste, ce qu’il demande et quoi faire',
  /^Il ne reste que 1,2 Go sur le disque( [A-Z]:)?, et le repérage dans les rushes en demande encore environ 6 : libère de la place \(la corbeille, de vieux fichiers\), puis relance l’installation\.$/.test(refusDisque ?? ''), refusDisque);
essai('assez de place, une place inconnue, ou plus rien à poser (même sur un disque plein) : rien n’est refusé',
  R.refusPlace(6 * GiB, 2.5 * GiB) === null && R.refusPlace(null, 2.5 * GiB) === null && R.refusPlace(0) === null);
const corpsInstaller = lire('lib/reperer.mjs').split('export function installerReperer')[1] ?? '';
essai('l’installation le demande après les refus (Mac, carte, uv) et avant le premier téléchargement', /if \(!u\)[\s\S]*refusPlace\(placeLibre\(R\)\)[\s\S]*\['venv'/.test(corpsInstaller));

// ———————————————————————————————————————————————————————————————————————————
titre('La commande derush-medias');
const atelier = path.join(tmp, 'atelier');
for (const d of ['plans', 'rendu', 'transcriptions']) fs.mkdirSync(path.join(atelier, d), {recursive: true});
fs.writeFileSync(path.join(atelier, 'plans', 'clip.mp4'), 'pas une vraie vidéo');
const MANIFESTE = {passages: [{id: 'p1', fichier: 'plans/clip.mp4', debut: 0, fin: 2}], recherches: [{id: 'q1', texte: 'un carré rouge'}]};
fs.writeFileSync(path.join(atelier, 'passages.json'), JSON.stringify(MANIFESTE));
fs.writeFileSync(path.join(atelier, 'rendu', 'deja.json'), '{}');
const CMD = path.join(D, 'outils', 'derush-medias.mjs');
const cmd = (args, env = {}) => spawnSync(process.execPath, [CMD, ...args], {encoding: 'utf8', cwd: atelier, env: {...process.env, ...env}});
let x = cmd(['--help']);
essai('--help dit l’usage des six moteurs, le manifeste, la compétence et des exemples', x.status === 0 && /Usage/.test(x.stdout) && NOMS.every((n) => x.stdout.includes(`derush-medias ${n} `)) && /"passages"/.test(x.stdout) && /derush-reperer/.test(x.stdout) && /Exemples/.test(x.stdout), x.stdout.slice(0, 300));
x = cmd([]);
essai('sans rien : l’aide', x.status === 0 && /Usage/.test(x.stdout));
x = cmd(['qwen', 'passages.json', '--vite']);
essai('une option inconnue est refusée', x.status === 1 && /option inconnue : --vite/.test(x.stderr), x.stderr);
x = cmd(['dessin', 'passages.json']);
essai('un moteur inconnu est refusé, avec la liste', x.status === 1 && /moteur inconnu : « dessin » \(qwen, reclasser, notes, profondeur ; derush-medias --help\)/.test(x.stderr), x.stderr);
x = cmd(['qwen']);
essai('sans manifeste : l’usage du moteur', x.status === 1 && /Usage : derush-medias qwen <manifeste\.json>/.test(x.stderr), x.stderr);
x = cmd(['qwen', 'passages.json', 'autre.json']);
essai('deux manifestes : refusé', x.status === 1 && /en trop : autre\.json/.test(x.stderr), x.stderr);
x = cmd(['qwen', 'absent.json']);
essai('un manifeste introuvable : refusé', x.status === 1 && /« absent\.json » est introuvable/.test(x.stderr), x.stderr);
x = cmd(['profondeur', 'passages.json', '--sortie', 'rendu/p.mp4']);
essai('la profondeur ne s’écrit qu’en .mkv', x.status === 1 && /--sortie <profondeur\.mkv>/.test(x.stderr), x.stderr);
x = cmd(['qwen', 'passages.json', '--sortie', 'rendu/deja.json']);
essai('un résultat qui existe déjà n’est pas écrasé', x.status === 1 && /« rendu\/deja\.json » existe déjà/.test(x.stderr), x.stderr);
x = cmd(['notes', 'passages.json', '--index', 'rendu/i.sqlite']);
essai('--index seulement pour qwen et pe-av', x.status === 1 && /--index ne sert qu’à qwen et pe-av/.test(x.stderr), x.stderr);
fs.rmSync(P.pythonIsole(path.join(FAUX, 'med/python'))); // notes et profondeur n'ont plus leur Python
x = cmd(['etat']);
essai(carte ? '« etat » : en partie, moteur par moteur (prêt, ou ce qui manque)' : '« etat » : pas prêt, il lui faut une carte NVIDIA', x.status === 0 && (carte
  ? x.stdout.startsWith('Incomplet : 2 moteurs sur 4 sont prêts ; pour les autres, la personne le réinstalle') && /qwen\s+prêt — l’image/.test(x.stdout) && /notes\s+manque : son Python \(medias\)/.test(x.stdout)
  : /^Pas prêt : .*carte graphique NVIDIA/.test(x.stdout)), x.stdout);
x = cmd(['etat', '--json']);
let j = json(x.stdout);
essai('« etat --json » : le même état, en JSON', x.status === 0 && memes(Object.keys(j?.moteurs ?? {}), ['qwen', 'reclasser', 'notes', 'profondeur']) && j.prets === 2, x.stdout.slice(0, 300));
if (carte) {
  x = cmd(['notes', 'passages.json']);
  essai('un moteur pas installé : refusé, avec ce qui manque ; la personne l’installe dans Réglages', x.status === 1 && /« notes » n’est pas installé sur cet ordinateur \(il manque son Python \(medias\)\) : la personne l’installe dans Réglages › Repérer dans les rushes\./.test(x.stderr), x.stderr);
  if (libre != null) {
    x = cmd(['reclasser', 'passages.json']);
    essai('le reclasseur, quand la carte n’a pas la mémoire qu’il demande : refusé avant de rien charger', x.status === 1 && /« reclasser » a besoin d’environ 9766 Go libres sur la carte graphique/.test(x.stderr), x.stderr);
  } else console.log('  (la mémoire libre de la carte est inconnue ici : le refus du reclasseur est passé)');
}
x = cmd(['qwen', 'passages.json'], {DERUSH_SANS_NVIDIA: '1'});
essai('sans carte NVIDIA : refusé, en le disant', x.status === 1 && /carte graphique NVIDIA/.test(x.stderr), x.stderr);
x = cmd(['etat'], {DERUSH_SANS_NVIDIA: '1'});
essai('… et « etat » le dit aussi', x.status === 0 && /^Pas prêt : .*carte graphique NVIDIA/.test(x.stdout), x.stdout);
const C = await lib('competences.mjs');
C.preparerCommandes();
const enveloppe = path.join(C.DOSSIER_COMMANDES, process.platform === 'win32' ? 'derush-medias.cmd' : 'derush-medias');
x = !fs.existsSync(enveloppe) ? null : process.platform === 'win32'
  ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', enveloppe, '--help'], {encoding: 'utf8'})
  : spawnSync(enveloppe, ['--help'], {encoding: 'utf8'});
essai('la commande est donnée à l’IA (dans son PATH) et répond', !!x && x.status === 0 && /^derush-medias — repérer dans les rushes/.test(x.stdout), x ? x.stderr || x.stdout.slice(0, 200) : 'absente');

// ———————————————————————————————————————————————————————————————————————————
titre('Le relais : une IA dans un bac à sable (Codex, Gemini)');
const {ouvrirRelais} = await lib('relais.mjs');
const dehors = path.join(tmp, 'dehors');
fs.mkdirSync(dehors);
fs.writeFileSync(path.join(dehors, 'clip.mp4'), 'pas une vraie vidéo');
fs.writeFileSync(path.join(dehors, 'passages.json'), JSON.stringify(MANIFESTE));
fs.writeFileSync(path.join(atelier, 'casse.json'), '{"passages": [');
fs.writeFileSync(path.join(atelier, 'fuite.json'), JSON.stringify({passages: [{id: 'p-dehors', fichier: path.join(dehors, 'clip.mp4'), debut: 0, fin: 2}], recherches: [{id: 'q1', texte: 'x'}]}));
fs.writeFileSync(path.join(atelier, 'fuite-transcription.json'), JSON.stringify({passages: [{id: 'p-voix', fichier: 'plans/clip.mp4', debut: 0, fin: 2, transcription: path.join(dehors, 'passages.json')}]}));
fs.writeFileSync(path.join(atelier, 'bom.json'), `﻿${JSON.stringify({passages: [{id: 'n1', texte: 'une note'}], recherches: [{id: 'q1', texte: 'une note'}]})}`);
const relais = await ouvrirRelais(atelier, {lisibles: [atelier]});
const demande = async (corps, jeton = relais.jeton) => {
  const r = await fetch(`${relais.url}/medias`, {method: 'POST', headers: {'x-derush-relais': jeton, 'content-type': 'application/json'}, body: JSON.stringify(corps)});
  const t = await r.text();
  return {code: r.status, r: json(/##DERUSH-MEDIAS (.*)##/.exec(t)?.[1] ?? ''), t};
};
let q = await demande({args: ['qwen', 'passages.json', '--sortie', path.join(dehors, 'r.json')], cwd: atelier});
essai('un résultat hors du dossier de travail : refusé', q.r?.ok === false && /--sortie doit rester dans le dossier de travail/.test(q.r.message), q);
q = await demande({args: ['qwen', 'passages.json', '--index', path.join(dehors, 'i.sqlite')], cwd: atelier});
essai('un cache hors du dossier de travail : refusé', q.r?.ok === false && /--index doit rester dans le dossier de travail/.test(q.r.message), q);
q = await demande({args: ['qwen', path.join(dehors, 'passages.json')], cwd: atelier});
essai('un manifeste que l’IA n’a pas le droit de lire : refusé', q.r?.ok === false && /le manifeste doit être un fichier que tu as le droit de lire/.test(q.r.message), q);
q = await demande({args: ['qwen', 'fuite.json'], cwd: atelier});
essai('un rush nommé dans le manifeste, hors de ce que l’IA peut lire : refusé, le passage nommé', q.r?.ok === false && /\(passage p-dehors\) doit être un fichier que tu as le droit de lire/.test(q.r.message), q);
q = await demande({args: ['voix', 'fuite-transcription.json'], cwd: atelier});
essai('… une transcription aussi', q.r?.ok === false && /\(passage p-voix\) doit être un fichier/.test(q.r.message), q);
q = await demande({args: ['qwen', 'casse.json'], cwd: atelier});
essai('un manifeste qui n’est pas du JSON : refusé avant de rien lancer', q.r?.ok === false && /manifeste illisible/.test(q.r.message), q);
q = await demande({args: ['etat'], cwd: dehors});
essai('lancée depuis un dossier hors du dossier de travail : refusée', q.r?.ok === false && /ne travaille que dans le dossier de travail/.test(q.r.message), q);
q = await demande({args: ['etat'], cwd: atelier}, 'mauvais');
essai('sans le bon jeton : refusée', q.code === 403, q.code);
q = await demande({args: ['etat', '--json'], cwd: atelier});
essai('« etat --json » : lancé hors du bac à sable, le JSON revient tel quel', q.r?.ok === true && q.r.code === 0 && json(q.r.sortie)?.prets === 2, q.r ?? q.t.slice(-300));
q = await demande({args: ['notes', 'bom.json'], cwd: atelier});
essai('un manifeste écrit avec un BOM passe ; la réponse de la commande revient (son code, son message)', q.r?.ok === true && q.r.code === 1 && (carte ? /« notes » n’est pas installé/ : /carte graphique NVIDIA/).test(q.r.erreurs), q.r ?? q.t.slice(-300));
// le relais lit les arguments comme la commande les lira (11 déc. 2026 : « --index --sortie <dehors> x » faisait lire au
// relais la valeur de --index, à la commande une sortie et un cache jamais vérifiés)
q = await demande({args: ['qwen', 'passages.json', '--index', '--sortie', path.join(dehors, 'r.json'), 'x.sqlite'], cwd: atelier});
essai('« --index --sortie <dehors> » : refusée, rien n’est écrit', q.r?.ok === false && /ne peut pas commencer par « - »/.test(q.r.message) && !fs.existsSync(path.join(dehors, 'r.json')), q);
q = await demande({args: ['qwen', 'passages.json', 'autre.json'], cwd: atelier});
const qTop = await demande({args: ['qwen', 'passages.json', '--top', '5'], cwd: atelier});
const qDeux = await demande({args: ['qwen', 'passages.json', '--sortie', 'rendu/a.json', '--sortie', 'rendu/b.json'], cwd: atelier});
essai('un second manifeste, une option inconnue, une option donnée deux fois : refusés avant de rien lancer', q.r?.ok === false && /en trop : autre\.json/.test(q.r.message) && qTop.r?.ok === false && /option inconnue : --top/.test(qTop.r.message) && qDeux.r?.ok === false && /deux fois/.test(qDeux.r.message), [q.r, qTop.r, qDeux.r]);
// « ~ » : le moteur le développait en dossier personnel, le relais y voyait un dossier « ~ » du dossier de travail
fs.mkdirSync(path.join(atelier, '~'), {recursive: true});
fs.writeFileSync(path.join(atelier, '~', 'clip.mp4'), 'pas une vraie vidéo');
fs.writeFileSync(path.join(atelier, 'tilde.json'), JSON.stringify({passages: [{id: 'p-tilde', fichier: '~/clip.mp4', debut: 0, fin: 2}], recherches: [{id: 'q1', texte: 'x'}]}));
q = await demande({args: ['qwen', 'tilde.json'], cwd: atelier});
essai('un chemin en « ~ » : refusé par le relais, et le moteur ne le développe plus en dossier personnel', q.r?.ok === false && /\(passage p-tilde\) doit être un fichier/.test(q.r.message) && !/expanduser/.test(py), q);
let lieM = true;
try { fs.symlinkSync(dehors, path.join(atelier, 'lien'), 'junction'); } catch { lieM = false; }
if (lieM) {
  q = await demande({args: ['qwen', 'passages.json', '--sortie', 'lien/nouveau/r.json'], cwd: atelier});
  const qIndex = await demande({args: ['qwen', 'passages.json', '--index', 'lien/nouveau/i.sqlite'], cwd: atelier});
  essai('un résultat ou un cache à travers un dossier lié vers l’extérieur, dans un sous-dossier pas encore créé : refusés', q.r?.ok === false && /--sortie doit rester/.test(q.r.message) && qIndex.r?.ok === false && /--index doit rester/.test(qIndex.r.message) && !fs.existsSync(path.join(dehors, 'nouveau')), [q.r, qIndex.r]);
  fs.rmSync(path.join(atelier, 'lien'), {recursive: true, force: true});
}
// jamais spawnSync ici : la commande passe par le relais, qui tourne dans ce processus et doit pouvoir répondre
const cli = (env, ...a) => new Promise((fini) => {
  const p = spawn(process.execPath, [CMD, ...a], {cwd: atelier, env: {...process.env, ...env}});
  let o = '';
  let e2 = '';
  p.stdout.on('data', (d) => { o += d; });
  p.stderr.on('data', (d) => { e2 += d; });
  p.on('close', (c) => fini({c, o, e: e2}));
});
x = await cli({DERUSH_RELAIS: relais.url, DERUSH_RELAIS_JETON: relais.jeton}, 'etat', '--json');
essai('derush-medias dans un bac à sable (adresse locale) : la réponse de Dérush, comme en direct', x.c === 0 && json(x.o)?.prets === 2, x);
x = await cli({DERUSH_RELAIS: relais.url, DERUSH_RELAIS_JETON: relais.jeton}, 'qwen', 'passages.json', '--sortie', path.join(dehors, 'r.json'));
essai('… et ses refus : le message, code 1', x.c === 1 && /--sortie doit rester dans le dossier de travail/.test(x.e), x);
relais.fermer();
const relaisB = await ouvrirRelais(atelier, {boite: true});
x = await cli({DERUSH_RELAIS_BOITE: relaisB.boite, DERUSH_RELAIS_JETON: relaisB.jeton}, 'etat');
essai('… et par la boîte (Gemini) : « derush-medias etat » répond depuis Dérush', x.c === 0 && (carte ? /^Incomplet : 2 moteurs sur 4/ : /^Pas prêt/).test(x.o), x);
relaisB.fermer();

// ———————————————————————————————————————————————————————————————————————————
titre('Les branchements : l’IA, Réglages, l’installation, la documentation');
const {boiteAOutils} = await lib('recettes.mjs');
const avec = boiteAOutils({reperer: true});
essai('la boîte à outils de l’IA le propose quand un moteur est prêt (etat d’abord, un exemple, la compétence), et seulement alors', /derush-medias etat/.test(avec) && /derush-medias qwen passages\.json --index/.test(avec) && /derush-reperer/.test(avec) && !/derush-medias etat/.test(boiteAOutils({reperer: false})));
const claudeSrc = lire('lib/claude.mjs');
essai('les consignes de l’IA et son OUTILS.md suivent l’état du module', /reperer: etatReperer\(\)\.disponible && etatReperer\(\)\.prets > 0/.test(claudeSrc) && /\$\{consigneReperer\(\) \? /.test(claudeSrc));
const skill = lire('competences/derush-reperer/SKILL.md');
essai('la compétence derush-reperer : son nom, sa description, etat d’abord, Réglages, les temps du fichier, la profondeur en .mkv, le bac à sable',
  /^---\r?\nname: derush-reperer\r?\ndescription: \S/.test(skill) && /derush-medias etat/.test(skill) && /Réglages › Repérer dans les rushes/.test(skill) && /transcriptions\//.test(skill) && /sous-titres\/mots\.json/.test(skill) && /\.mkv/.test(skill) && /bac à sable/i.test(skill), skill.slice(0, 200));
essai('… et sa ligne dans competences/LICENCES.md', /\| `derush-reperer` \| Montage \| écrite pour Dérush/.test(lire('competences/LICENCES.md')));
const em = await M.etatMoteurs();
essai(P.MAC ? 'Réglages : pas de ligne sur Mac' : 'Réglages a sa ligne « Repérer dans les rushes » (et « Parole fine » la sienne)', 'reperer' in em && 'alignement' in em && (P.MAC ? em.reperer === null : em.reperer?.nom === 'Repérer dans les rushes'), em.reperer);
const serveurSrc = lire('lib/serveur.mjs');
essai('le serveur les envoie à l’interface et sait installer le module', /alignement: e\.alignement, reperer: e\.reperer/.test(serveurSrc) && /reperer: 'Installation du repérage dans les rushes'/.test(serveurSrc)
  && /if \(nom === 'reperer'\) return \(await import\('\.\/reperer\.mjs'\)\)\.installerReperer\(prog\)/.test(lire('lib/moteurs.mjs')));
essai('l’interface montre sa ligne dans Réglages', /mo\.reperer \? ligne\('reperer'/.test(lire('public/app.js')));
const derushSrc = lire('derush.mjs');
essai('« node derush.mjs installer reperer » l’installe ; « installer » tout court ne prend pas ses 44 Go', /nom === 'reperer'\) \{ const \{installerReperer\}/.test(derushSrc) && !/reperer/.test(lire('lib/installation.mjs')));
const installerMd = lire('INSTALLER.md');
essai('INSTALLER.md le présente (en option, ce qui marche sans lui) et sait l’ajouter seul', installerMd.includes('« Repérer dans les rushes »') && /Ne l'installe que si la personne le veut/.test(installerMd) && /`reperer`/.test(installerMd));
const agents = lire('AGENTS.md');
essai('AGENTS.md : la route /medias du relais, le module, ce banc', agents.includes('`/medias`') && agents.includes('lib/reperer.mjs') && agents.includes('outils/essai-reperer.mjs'));

// ———————————————————————————————————————————————————————————————————————————
titre('Les vrais moteurs');
if (!VRAIS) console.log('  (ESSAI_REPERER_MOTEURS n’est pas donné : les vrais moteurs sont passés.)');
else {
  const envVrai = {...process.env, DERUSH_REPERER_MOTEURS: VRAIS, PYTHONDONTWRITEBYTECODE: '1'};
  for (const k of ['DERUSH_REPERER_TABLE', 'DERUSH_REPERER_COPIE']) delete envVrai[k];
  const A = path.join(tmp, 'atelier vrai');
  for (const d of ['plans', 'rendu', 'transcriptions']) fs.mkdirSync(path.join(A, d), {recursive: true});
  const vrai = (args) => { const t0 = Date.now(); const r = spawnSync(process.execPath, [CMD, ...args], {encoding: 'utf8', cwd: A, env: envVrai, maxBuffer: 64e6}); return {...r, s: Math.round((Date.now() - t0) / 1000)}; };
  x = vrai(['etat', '--json']);
  const ev = json(x.stdout);
  essai('« etat --json » lit les moteurs installés', x.status === 0 && memes(Object.keys(ev?.moteurs ?? {}), NOMS), x.stdout.slice(0, 300) || x.stderr);
  const pret = (n) => !!ev?.disponible && !!ev.moteurs?.[n]?.pret;
  const pyMedias = P.pythonIsole(path.join(VRAIS, VRAIE.pythons.medias.dossier));
  if (fs.existsSync(pyMedias)) {
    const ast = spawnSync(pyMedias, ['-B', '-I', '-c', 'import ast, sys; ast.parse(open(sys.argv[1], encoding="utf-8").read()); print("ok")', path.join(D, 'outils', 'reperer.py')], {encoding: 'utf8'});
    essai('outils/reperer.py se lit sans faute dans le Python des moteurs', ast.status === 0 && ast.stdout.trim() === 'ok', ast.stderr);
  }
  if (!ev?.disponible) console.log(`  (${ev?.pourquoi ?? 'état illisible'} : les vrais moteurs sont passés.)`);
  else {
    // une vidéo de synthèse : 4 s d'un carré rouge sur du bleu, puis 4 s d'un rectangle vert sur de l'orange, avec un son
    // continu ; une photo : une bande bleue sur du jaune. Un nom accentué, dans un dossier qui a une espace.
    const video = path.join(A, 'plans', 'synthèse.mp4');
    const fab = spawnSync(FFMPEG, ['-v', 'error', '-nostdin', '-y',
      '-f', 'lavfi', '-i', 'color=c=blue:s=320x240:r=25:d=4,drawbox=x=110:y=70:w=100:h=100:color=red:t=fill',
      '-f', 'lavfi', '-i', 'color=c=orange:s=320x240:r=25:d=4,drawbox=x=60:y=90:w=200:h=60:color=green:t=fill',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8:sample_rate=48000',
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v]', '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video], {encoding: 'utf8'});
    const fabPhoto = spawnSync(FFMPEG, ['-v', 'error', '-nostdin', '-y', '-f', 'lavfi', '-i', 'color=c=yellow:s=320x240:d=1,drawbox=x=0:y=100:w=320:h=40:color=blue:t=fill', '-frames:v', '1', path.join(A, 'plans', 'photo.png')], {encoding: 'utf8'});
    essai('une vidéo de synthèse, avec son, et une photo', fab.status === 0 && fabPhoto.status === 0, fab.stderr + fabPhoto.stderr);
    const ecrire = (nom, objet) => fs.writeFileSync(path.join(A, nom), JSON.stringify(objet, null, 2));
    const resultat = (f) => json(fs.existsSync(path.join(A, f)) ? fs.readFileSync(path.join(A, f), 'utf8') : '');
    const premier = (r, id) => r?.recherches?.find((y) => y.id === id)?.classement?.[0]?.id;
    const PASSAGES = [{id: 'bleu', fichier: 'plans/synthèse.mp4', debut: 0, fin: 4}, {id: 'orange', fichier: 'plans/synthèse.mp4', debut: 4, fin: 8}, {id: 'photo', fichier: 'plans/photo.png'}];
    ecrire('images.json', {passages: PASSAGES, recherches: [{id: 'q-bleu', texte: 'Un carré rouge sur un fond bleu'}, {id: 'q-orange', texte: 'Un rectangle vert sur un fond orange'}, {id: 'q-photo', texte: 'Une bande bleue horizontale sur un fond jaune'}]});
    const trouve = (r) => premier(r, 'q-bleu') === 'bleu' && premier(r, 'q-orange') === 'orange' && premier(r, 'q-photo') === 'photo';
    if (pret('qwen')) {
      x = vrai(['qwen', 'images.json', '--index', 'rendu/index.sqlite', '--sortie', 'rendu/qwen-1.json']);
      const r1 = resultat('rendu/qwen-1.json');
      essai(`qwen (${x.s} s) : chaque recherche trouve son passage, la photo comprise ; la réponse dit où est le résultat`, x.status === 0 && x.stdout.trim() === 'qwen : le résultat est dans rendu/qwen-1.json.' && r1?.passages_calcules === 3 && trouve(r1), x.stderr.slice(-600) || r1);
      x = vrai(['qwen', 'images.json', '--index', 'rendu/index.sqlite', '--sortie', 'rendu/qwen-2.json']);
      const r2 = resultat('rendu/qwen-2.json');
      essai(`… relancée (${x.s} s) : les passages viennent du cache, le classement est le même`, x.status === 0 && r2?.passages_calcules === 0 && trouve(r2), x.stderr.slice(-600) || r2);
    }
    if (pret('pe-av')) {
      ecrire('audiovisuel.json', {passages: PASSAGES, recherches: [{id: 'q-bleu', texte: 'a red square on a blue background, with a steady tone'}, {id: 'q-orange', texte: 'a green rectangle on an orange background, with a steady tone'}]});
      x = vrai(['pe-av', 'audiovisuel.json', '--index', 'rendu/index.sqlite']);
      const r = json(x.stdout);
      essai(`pe-av (${x.s} s) : la sortie standard est le JSON seul ; la photo, sans son, est écartée en le disant ; les deux passages classés`, x.status === 0 && r?.moteur === 'pe-av'
        && r.ecartes?.length === 1 && r.ecartes[0].id === 'photo' && /piste son/.test(r.ecartes[0].motif) && r.recherches?.length === 2 && r.recherches.every((y) => y.classement.length === 2 && y.classement.every((c) => Number.isFinite(c.score))), x.stdout.slice(0, 300) || x.stderr.slice(-600));
    }
    if (pret('notes')) {
      ecrire('notes.json', {passages: [{id: 'parapluie', texte: 'Le parapluie rouge est sur la table.'}, {id: 'marché', texte: 'Nous allons au marché samedi matin.'}, {id: 'cascade', texte: 'La cascade est à vingt-cinq minutes de train.'}],
        recherches: [{id: 'waterfall', texte: 'a waterfall you can reach by train'}, {id: 'courses', texte: 'on fait les courses le week-end'}]});
      x = vrai(['notes', 'notes.json']);
      const r = json(x.stdout);
      essai(`notes (${x.s} s) : une recherche en anglais trouve la note en français ; « les courses » trouve le marché`, x.status === 0 && premier(r, 'waterfall') === 'cascade' && premier(r, 'courses') === 'marché', x.stdout.slice(0, 600) || x.stderr.slice(-600));
    }
    if (pret('voix')) {
      // les mots de Dérush (t, d, f) pour la première interview ; une transcription du dossier de travail (t, debut, fin,
      // un événement à ignorer) pour la seconde. Le son de synthèse n'a pas de voix : on vérifie la forme et les répliques.
      fs.writeFileSync(path.join(A, 'transcriptions', 'synthèse.json'), JSON.stringify({mots: [{t: 'Merci', debut: 4.5, fin: 4.9, locuteur: 'A'}, {t: '[musique]', debut: 5, fin: 6, evenement: true}, {t: 'beaucoup', debut: 5.1, fin: 5.6}]}));
      ecrire('interview.json', {passages: [
        {id: 'itw-1', fichier: 'plans/synthèse.mp4', debut: 0, fin: 4, mots: [{t: 'Bonjour', d: 0.5, f: 0.9}, {t: 'tout', d: 1, f: 1.2}, {t: 'le', d: 1.25, f: 1.35}, {t: 'monde', d: 1.4, f: 1.8}]},
        {id: 'itw-2', fichier: 'plans/synthèse.mp4', debut: 4, fin: 8, transcription: 'transcriptions/synthèse.json'}]});
      x = vrai(['voix', 'interview.json', '--sortie', 'rendu/voix.json']);
      const r = resultat('rendu/voix.json');
      const textes = (id) => r?.passages?.find((y) => y.id === id)?.repliques?.map((y) => y.texte).join(' ');
      const formes = r?.passages?.every((y) => Array.isArray(y.segments) && y.segments.every((s) => s.debut >= y.debut && s.fin <= y.fin && s.debut < s.fin) && !!y.noms && typeof y.noms === 'object'
        && Array.isArray(y.repliques) && y.repliques.every((z) => z.debut >= y.debut && z.fin <= y.fin && z.debut <= z.fin && Array.isArray(z.voix)));
      essai(`voix (${x.s} s) : chaque interview a ses segments, ses voix à nommer et ses répliques (les mots de Dérush comme ceux d’une transcription, sans les événements)`, x.status === 0 && r?.passages?.length === 2 && formes === true
        && textes('itw-1') === 'Bonjour tout le monde' && textes('itw-2') === 'Merci beaucoup', x.stderr.slice(-600) || r);
    }
    if (pret('profondeur')) {
      ecrire('extrait.json', {passages: [{id: 'plan', fichier: 'plans/synthèse.mp4', debut: 0, fin: 1}]});
      x = vrai(['profondeur', 'extrait.json', '--sortie', 'rendu/profondeur.mkv']);
      const r = json(x.stdout);
      const sonde = json(spawnSync(FFPROBE, ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', path.join(A, 'rendu', 'profondeur.mkv')], {encoding: 'utf8'}).stdout)?.streams?.[0] ?? {};
      essai(`profondeur (${x.s} s) : une vidéo grise 16 bits sans perte (FFV1), une carte par image, à la cadence du plan ; la réponse est le JSON seul`, x.status === 0 && r?.moteur === 'profondeur'
        && sonde.codec_name === 'ffv1' && sonde.pix_fmt === 'gray16le' && Number(sonde.nb_read_frames) === 25 && r.images === 25 && /^25(\/1)?$/.test(r.cadence) && r.largeur === sonde.width && r.hauteur === sonde.height && Math.max(r.largeur, r.hauteur) <= 768, {r, sonde: {codec: sonde.codec_name, pix: sonde.pix_fmt, images: sonde.nb_read_frames}, err: x.stderr.slice(-400)});
    }
    if (pret('reclasser')) {
      const libreVrai = P.memoireLibreNvidia();
      if (process.env.ESSAI_REPERER_RECLASSER !== '1') console.log('  (le reclasseur est passé : ESSAI_REPERER_RECLASSER=1 pour l’essayer, la carte libre)');
      else if (libreVrai != null && libreVrai < besoinMo) console.log(`  (le reclasseur est passé : la carte n’a que ${Math.floor(libreVrai / 1024)} Go libres, il en demande ${go})`);
      else {
        x = vrai(['reclasser', 'images.json', '--sortie', 'rendu/reclasser.json']);
        const r = resultat('rendu/reclasser.json');
        essai(`reclasser (${x.s} s) : chaque recherche retrouve son passage`, x.status === 0 && trouve(r), x.stderr.slice(-600) || r);
      }
    }
  }
}

console.log(`\n${ok} réussis, ${ko} ratés`);
if (!ko) fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 5});
else console.log(`Dossier d’essai gardé : ${tmp}`);
process.exit(ko ? 1 : 0);
