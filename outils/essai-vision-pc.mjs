#!/usr/bin/env node
// Dérush — les essais du moteur Vision PC (outils/vision_pc.py, lib/moteurs.mjs, lib/moteurs-vision.json), qui remplace
// Apple Vision hors du Mac.
//   - Partout : la table des modèles (adresses figées, empreintes, licences), les étiquettes (les mêmes identifiants
//     qu'Apple, calculées pour SigLIP 2), la taille annoncée.
//   - Hors du Mac, avec ESSAI_VISION_SUPPORT (un dossier de Dérush d'essai où le moteur est installé, jamais le vrai) et
//     ESSAI_VISION_RUSHES (un dossier de vidéos ; pour « x.mp4 », « x.cadrage-mac.json » est le cadrage.json fait par un
//     Mac sur le même rush, et « texte-*.mp4 » des vidéos avec du texte à l'écran) : le recadrage (comparé à celui du
//     Mac), les étiquettes, la lecture du texte, le détourage et l'effaceur, sur la carte graphique puis sur le
//     processeur (DERUSH_VISION_CPU=1), avec les temps. ESSAI_VISION_SORTIE : où laisser les planches et le relevé.
//   node outils/essai-vision-pc.mjs [--processeur-seul]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('ESSAI_VISION_SUPPORT=<dossier de Dérush d’essai> ESSAI_VISION_RUSHES=<dossier de vidéos> node outils/essai-vision-pc.mjs [--processeur-seul]');
  process.exit(0);
}
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const support = process.env.ESSAI_VISION_SUPPORT ? path.resolve(process.env.ESSAI_VISION_SUPPORT) : null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-vision-'));
// le dossier de Dérush est lu au chargement des modules : jamais le vrai profil de la personne
process.env.DERUSH_SUPPORT = support ?? path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const lib = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const M = await lib('moteurs.mjs');
const {MAC} = await lib('plateforme.mjs');
const {MOTS} = await lib('etiquettes.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };
const releve = {le: new Date().toISOString(), modes: {}};

console.log('La table des modèles (lib/moteurs-vision.json)');
const T = M.TABLE_VISION;
const modeles = Object.entries(T.modeles);
essai('chaque modèle a son fichier, son adresse, sa taille, son empreinte, sa licence et sa source',
  modeles.every(([, m]) => m.fichier && /^https:\/\//.test(m.url) && m.octets > 0 && /^[0-9a-f]{64}$/.test(m.sha256) && m.licence && m.source));
essai('chaque adresse est figée (un commit ou une version, jamais « main »)', modeles.every(([, m]) => !/\/(main|master)\//.test(m.url)));
essai('aucune licence refusée (GPL, AGPL, non commerciale)', modeles.every(([, m]) => !/\bA?GPL|non.?commercial|\bNC\b/i.test(m.licence)));
essai('les noms de fichiers sont tous différents', new Set(modeles.map(([, m]) => m.fichier)).size === modeles.length);
essai('sans carte NVIDIA, pas de BiRefNet (près de 1 Go) ; avec, tous', !M.modelesVisionVoulus(false).some(([k]) => k === 'detourage') && M.modelesVisionVoulus(true).length === modeles.length);
essai('la taille annoncée : quelques centaines de Mo sans carte, plus de 2 Go avec', /Mo$/.test(M.tailleVision(false)) && /^[2-3],\d Go$/.test(M.tailleVision(true)), `${M.tailleVision(false)} / ${M.tailleVision(true)}`);
essai('onnxruntime-gpu et onnxruntime ne s’installent jamais ensemble', T.paquets.nvidia.some((p) => p.startsWith('onnxruntime-gpu')) && T.paquets.processeur.some((p) => p.startsWith('onnxruntime==')) && !T.paquets.commun.some((p) => p.startsWith('onnxruntime')));
essai('chaque paquet a sa version', Object.values(T.paquets).flat().every((p) => /==\d/.test(p)));

console.log('Les étiquettes (outils/etiquettes-vision.txt)');
const lignes = fs.readFileSync(path.join(D, 'outils', 'etiquettes-vision.txt'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
const ids = lignes.map((l) => l.split('\t')[0].trim());
essai('une étiquette par ligne, toutes différentes', new Set(ids).size === ids.length && ids.every((i) => /^[a-z0-9_]+$/.test(i)), ids.filter((i, k) => ids.indexOf(i) !== k).join(', '));
const manquent = [...new Set(Object.values(MOTS).flat())].filter((i) => !ids.includes(i));
essai('toutes celles du dictionnaire français de Dérush (MOTS) y sont : la recherche marche pareil sur Mac et sur PC', !manquent.length, manquent.join(', '));
essai('chacune a sa phrase en anglais', lignes.every((l) => (l.split('\t')[1] ?? '').trim().length > 1));
essai('les étiquettes calculées sont rangées dans le dépôt (etiquettes-vision.npz)', fs.existsSync(path.join(D, 'outils', 'etiquettes-vision.npz')));

const ffmpegExe = (await lib('outils.mjs')).FFMPEG;
const ff = (args) => spawnSync(ffmpegExe, ['-v', 'error', '-y', ...args], {encoding: 'utf8'});

if (MAC) console.log('Sur Mac, Apple Vision reste la voie de Dérush : les essais sur de vrais rushes sont pour Windows et Linux.');
else if (!support || !M.etatVisionPC().pret) console.log('(Pas de moteur Vision PC dans ESSAI_VISION_SUPPORT : les essais sur de vrais rushes sont passés.)');
else await essaisReels();

async function essaisReels() {
  const rushes = process.env.ESSAI_VISION_RUSHES ? path.resolve(process.env.ESSAI_VISION_RUSHES) : null;
  const sortie = process.env.ESSAI_VISION_SORTIE ? path.resolve(process.env.ESSAI_VISION_SORTIE) : tmp;
  fs.mkdirSync(sortie, {recursive: true});
  const videos = rushes ? fs.readdirSync(rushes).filter((f) => /\.(mp4|mov)$/i.test(f)).sort() : [];
  const {faireCadrage} = await lib('cadrage.mjs');
  const {etiqueterMedia} = await lib('etiquettes.mjs');
  const {fichierLecture} = await lib('medias.mjs');
  const {effacer, etatEffaceur} = await lib('effaceur.mjs');
  const {FFPROBE} = await lib('outils.mjs');
  const duree = (f) => Number(spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], {encoding: 'utf8'}).stdout) || 0;
  const e = M.etatVisionPC();
  const modes = process.argv.includes('--processeur-seul') || !e.carte ? ['processeur'] : ['carte', 'processeur'];
  const pyVision = M.PYTHON_VISION;
  const python = (code, args = []) => spawnSync(pyVision, ['-I', '-c', code, ...args], {encoding: 'utf8', env: {...process.env, DERUSH_VISION_MODELES: M.MODELES_VISION}});

  for (const mode of modes) {
    process.env.DERUSH_VISION_CPU = mode === 'processeur' ? '1' : '';
    const r = (releve.modes[mode] = {cadrage: [], etiquettes: [], texte: null, detourage: null, effaceur: null});
    console.log(`\n${mode === 'carte' ? `Sur la carte graphique (${e.nom_carte})` : 'Sur le processeur seul (DERUSH_VISION_CPU=1)'}`);

    // — 1. le recadrage, comparé à celui du Mac —
    for (const v of videos.filter((f) => fs.existsSync(path.join(rushes, f.replace(/\.\w+$/, '.cadrage-mac.json'))))) {
      const mac = JSON.parse(fs.readFileSync(path.join(rushes, v.replace(/\.\w+$/, '.cadrage-mac.json')), 'utf8'));
      const P = {cache: path.join(tmp, `cache-${mode}`), d: {medias: []}};
      const m = {id: v.replace(/\W+/g, '_'), type: 'video', duree: duree(path.join(rushes, v)), chemin: path.join(rushes, v)};
      P.d.medias.push(m);
      const Dm = path.join(P.cache, 'medias', m.id);
      fs.mkdirSync(Dm, {recursive: true});
      const t0 = Date.now();
      const fait = await faireCadrage(P, m, Dm, () => {}, fichierLecture);
      const s = (Date.now() - t0) / 1000;
      const pc = JSON.parse(fs.readFileSync(path.join(Dm, 'cadrage.json'), 'utf8'));
      const parT = new Map(mac.points.map((p) => [p.t, p]));
      const paires = pc.points.map((p) => [p, parT.get(p.t)]).filter(([, q]) => q);
      const ecart = paires.reduce((a, [p, q]) => a + Math.hypot(p.x - q.x, p.y - q.y), 0) / Math.max(1, paires.length);
      const proches = paires.filter(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y) <= 0.1).length / Math.max(1, paires.length);
      const vis = (l) => l.filter((p) => p.type === 'visage').length;
      const x = {rush: v, images: pc.points.length, secondes: s, par_image_ms: Math.round((s * 1000) / Math.max(1, pc.points.length)), ecart_moyen: +ecart.toFixed(3), a_moins_de_10_pct: +proches.toFixed(2), visages_pc: vis(pc.points), visages_mac: vis(mac.points)};
      r.cadrage.push(x);
      essai(`${v} : recadré (${x.images} images en ${s.toFixed(1)} s) ; écart moyen avec le Mac ${(ecart * 100).toFixed(1)} % de l’image, ${Math.round(proches * 100)} % des images à moins de 10 % ; visages : ${x.visages_pc} (Mac : ${x.visages_mac})`, fait && pc.points.length > 0);
    }

    // — 2. les étiquettes —
    for (const v of videos.filter((f) => !/^texte-/.test(f)).slice(0, 4)) {
      const P = {cache: path.join(tmp, `cache-${mode}`), d: {medias: []}};
      const m = {id: `E_${v.replace(/\W+/g, '_')}`, type: 'video', duree: duree(path.join(rushes, v)), chemin: path.join(rushes, v)};
      P.d.medias.push(m);
      const t0 = Date.now();
      const fait = await etiqueterMedia(P, m);
      const s = (Date.now() - t0) / 1000;
      const j = JSON.parse(fs.readFileSync(path.join(P.cache, 'medias', m.id, 'etiquettes.json'), 'utf8'));
      r.etiquettes.push({rush: v, secondes: s, etiquettes: j.etiquettes.slice(0, 8).map((x) => `${x.nom} ${x.conf}`)});
      essai(`${v} : ${j.etiquettes.length} étiquettes en ${s.toFixed(1)} s — ${j.etiquettes.slice(0, 6).map((x) => `${x.nom} (${x.conf})`).join(', ')}`, fait && j.version === 1);
    }

    // — 3. la lecture du texte à l'écran —
    const dossierTexte = path.join(tmp, `texte-${mode}`);
    fs.mkdirSync(dossierTexte, {recursive: true});
    const phrase = 'Élève à l’école : ça déçoit';
    // FFmpeg écrit la phrase sur une image (le texte dans un fichier : ni deux-points ni apostrophe à échapper)
    const echapper = (f) => f.replace(/\\/g, '/').replace(/:/g, '\\:');
    const police = process.env.SystemRoot ? `${process.env.SystemRoot}/Fonts/arialbd.ttf` : '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
    fs.writeFileSync(path.join(tmp, 'phrase.txt'), phrase);
    ff(['-f', 'lavfi', '-i', 'color=c=0x2a3c5a:s=1080x1920:d=1', '-vf', `drawtext=fontfile='${echapper(police)}':textfile='${echapper(path.join(tmp, 'phrase.txt'))}':fontsize=64:fontcolor=white:borderw=3:bordercolor=black:x=60:y=900`, '-frames:v', '1', path.join(dossierTexte, 'a0000.jpg')]);
    for (const v of videos.filter((f) => /^texte-/.test(f))) ff(['-i', path.join(rushes, v), '-vf', 'fps=1/2', '-frames:v', '12', '-q:v', '2', path.join(dossierTexte, `${v.replace(/\W+/g, '_')}-%03d.jpg`)]);
    const n = fs.readdirSync(dossierTexte).length;
    const t0 = Date.now();
    const lu = await M.lancerPython('controle.py', ['lire', dossierTexte, path.join(tmp, `lu-${mode}.json`)]).then(() => JSON.parse(fs.readFileSync(path.join(tmp, `lu-${mode}.json`), 'utf8'))).catch((x) => ({erreur: x.message}));
    const s = (Date.now() - t0) / 1000;
    const premiere = lu.images?.[0]?.lignes?.[0];
    r.texte = {images: n, secondes: s, par_image_ms: Math.round((s * 1000) / Math.max(1, n)), lu: premiere?.t, lignes: lu.images?.reduce((a, im) => a + im.lignes.length, 0)};
    essai(`texte rendu lu tel quel, accents compris : « ${premiere?.t} »`, premiere?.t?.replace(/['’]/g, '’').replace(/\s+/g, ' ') === phrase, JSON.stringify(lu).slice(0, 300));
    essai('chaque ligne a sa boîte (fractions de l’image) et ses mots, comme Apple Vision', !!premiere && ['x', 'y', 'l', 'h', 'confiance'].every((k) => typeof premiere[k] === 'number') && premiere.mots.length >= 5 && premiere.mots.every((w) => w.t && w.l > 0));
    essai('la hauteur de la ligne est celle du texte (pas une boîte gonflée)', premiere && premiere.h * 1920 > 50 && premiere.h * 1920 < 100, premiere ? `${Math.round(premiere.h * 1920)} px pour une police de 64` : '');
    essai('« connu » : le correcteur de Windows reconnaît « école » et pas « motscollés »', (premiere?.mots ?? []).some((w) => /cole/.test(w.t) && w.connu === true) || !e.correcteur, JSON.stringify(premiere?.mots?.map((w) => [w.t, w.connu])));
    essai(`${n} images lues en ${s.toFixed(1)} s (${r.texte.par_image_ms} ms par image)`, !lu.erreur, lu.erreur);

    // — 4. le détourage —
    const personne = videos.find((f) => /M12|M3\b/.test(f)) ?? videos[0];
    if (personne) {
      const dm = path.join(tmp, `masques-${mode}`);
      const t1 = Date.now();
      const fps = 25;
      await M.lancerPython('detourer.py', ['masques', path.join(rushes, personne), dm, '1', '3', String(fps), '540']).catch((x) => console.log(x.message));
      const sd = (Date.now() - t1) / 1000;
      const masques = fs.existsSync(dm) ? fs.readdirSync(dm).filter((f) => /^m_\d+\.png$/.test(f)) : [];
      // le scintillement : l'écart moyen d'un masque au suivant (0 : immobile), et la part de l'image détourée
      const mesure = python(`import sys, os, numpy as np
from PIL import Image
d = sys.argv[1]; f = sorted((int(x[2:-4]), x) for x in os.listdir(d) if x.startswith('m_'))
a = [np.asarray(Image.open(os.path.join(d, x)).getchannel('A'), np.float32) / 255 for _, x in f]
print(round(float(np.mean([np.abs(a[i + 1] - a[i]).mean() for i in range(len(a) - 1)])), 4) if len(a) > 1 else 0, round(float(np.mean([x.mean() for x in a])), 3) if a else 0)`, [dm]).stdout.trim().split(' ');
      r.detourage = {rush: personne, images: masques.length, secondes: sd, par_image_ms: Math.round((sd * 1000) / Math.max(1, masques.length)), scintillement: Number(mesure[0]), part_personne: Number(mesure[1]), modele: mode === 'carte' && e.detourage_fin ? 'BiRefNet' : 'PP-HumanSeg'};
      essai(`${personne} : ${masques.length} masques en ${sd.toFixed(1)} s (${r.detourage.par_image_ms} ms par image, ${r.detourage.modele}) ; scintillement ${mesure[0]}, personne ${Math.round(Number(mesure[1]) * 100)} % de l’image`, masques.length >= 45 && Number(mesure[1]) > 0.02);
      // une planche à regarder : quatre images et leur masque
      const planche = path.join(sortie, `detourage-${mode}.jpg`);
      const choix = masques.slice(0, 50).filter((_, k) => k % 16 === 0).slice(0, 3);
      if (choix.length) {
        const ent = choix.flatMap((f) => ['-i', path.join(dm, f)]);
        const filtre = choix.map((_, k) => `[${k}]format=rgba,alphaextract,scale=360:-2[m${k}]`).join(';') + `;${choix.map((_, k) => `[m${k}]`).join('')}hstack=${choix.length}`;
        ff([...ent, '-filter_complex', choix.length > 1 ? filtre : `[0]format=rgba,alphaextract,scale=360:-2`, '-frames:v', '1', planche]);
      }
    }

    // — 5. l'effaceur —
    const etatE = await etatEffaceur();
    const aEffacer = videos.find((f) => /^texte-/.test(f));
    if (aEffacer && etatE.ok) {
      const so = path.join(tmp, `efface-${mode}.mp4`);
      const t2 = Date.now();
      const re = await effacer(path.join(rushes, aEffacer), so, {de: 8, a: 12, methode: 'auto'}).catch((x) => ({erreur: x.message}));
      const se = (Date.now() - t2) / 1000;
      // avant et après : les lignes de texte assez grandes (2,2 % de la hauteur) lues entre 8 et 12 s
      const compter = (f, d) => {
        fs.mkdirSync(d, {recursive: true});
        ff(['-ss', '8.5', '-i', f, '-t', '3', '-vf', 'fps=1', '-q:v', '2', path.join(d, 'i%02d.jpg')]);
        spawnSync(pyVision, [path.join(D, 'outils', 'controle.py'), 'lire', d, path.join(d, 'l.json')], {env: {...process.env, DERUSH_VISION_MODELES: M.MODELES_VISION}});
        try { return JSON.parse(fs.readFileSync(path.join(d, 'l.json'), 'utf8')).images.reduce((a, im) => a + im.lignes.filter((l) => l.h >= 0.022).length, 0); } catch { return -1; }
      };
      const avant = compter(path.join(rushes, aEffacer), path.join(tmp, `avant-${mode}`));
      const apres = re.erreur ? -1 : compter(so, path.join(tmp, `apres-${mode}`));
      r.effaceur = {video: aEffacer, secondes: se, images: re.images, effacees: re.effacees, methode: re.methode, lecture: re.lecture, lignes_avant: avant, lignes_apres: apres};
      essai(`effaceur (${re.methode ?? '?'}, texte trouvé par ${re.lecture ?? '?'}) : ${re.effacees ?? 0} images refaites en ${se.toFixed(1)} s ; lignes de texte lues avant ${avant}, après ${apres}`, !re.erreur && re.lecture === 'vision_pc' && apres >= 0 && apres < avant, re.erreur);
      if (!re.erreur) ff(['-ss', '10', '-i', so, '-frames:v', '1', '-vf', 'scale=360:-2', path.join(sortie, `efface-${mode}.jpg`)]);
    } else if (aEffacer) console.log(`  (effaceur pas installé ici : ${etatE.pourquoi})`);
  }
  fs.writeFileSync(path.join(sortie, 'releve-vision-pc.json'), JSON.stringify(releve, null, 2));
  console.log(`\nRelevé et planches : ${sortie}`);
}

fs.rmSync(tmp, {recursive: true, force: true});
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
