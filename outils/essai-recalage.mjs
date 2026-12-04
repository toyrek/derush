#!/usr/bin/env node
// Dérush — les essais de la parole fine : le recalage des mots (outils/recaler.py, lib/transcription.mjs recalerMots/
// recalerMedia, lib/moteurs.mjs installerAlignement : Qwen3-ForcedAligner-0.6B recale le début et la fin de chaque mot sur
// la voix) et qui parle à l'image (outils/qui_parle.py, Light-ASD ; lib/cadrage.mjs suivreParole : la caméra suit celle
// qui parle, par des coupes).
//   - Partout : le modèle est figé (révision, taille, empreinte, licence), le moteur est proposé hors du Mac.
//   - Avec le Python du recalage (ESSAI_RECALAGE_SUPPORT : un dossier de Dérush d'essai où il est installé) : les règles
//     de recaler.py (lettres, durées plausibles, fenêtres), et, avec ESSAI_RECALAGE_MEDIA et ESSAI_RECALAGE_MOTS (un rush
//     et son mots.json), un vrai recalage : le même texte, le même nombre de mots, dans l'ordre.
//   node outils/essai-recalage.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const support = process.env.ESSAI_RECALAGE_SUPPORT ? path.resolve(process.env.ESSAI_RECALAGE_SUPPORT) : null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-recalage-'));
process.env.DERUSH_SUPPORT = support ?? path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const lib = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const M = await lib('moteurs.mjs');
const {MAC} = await lib('plateforme.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };

console.log('Le modèle et le moteur');
const m = M.MODELE_ALIGNEMENT;
essai('le modèle est figé : une révision, une taille, une empreinte', /^[0-9a-f]{40}$/.test(m.revision) && m.poids.octets > 1e9 && /^[0-9a-f]{64}$/.test(m.poids.sha256));
essai('sa licence permet tout usage (Apache-2.0)', /^Apache-2\.0/.test(m.licence));
const e = await M.etatMoteurs();
essai(MAC ? 'sur Mac, il n’est pas proposé (Apple n’a pas été essayé)' : 'hors du Mac, il est proposé dans Réglages, avec sa taille', MAC ? e.alignement === null : (e.alignement?.ok === true || (e.alignement?.installable !== undefined && /Go$/.test(e.alignement?.taille ?? ''))), JSON.stringify(e.alignement));

console.log('Qui parle : la caméra suit celle qui parle (lib/cadrage.mjs)');
const C = await lib('cadrage.mjs');
// deux personnes à l'image (x = 0,3 et 0,7), deux images par seconde pendant 10 s ; A parle jusqu'à 4 s, B glisse un
// « oui » de 4 à 4,4 s, se tait, puis parle de 5 à 10 s
const visA = [0.25, 0.4, 0.1, 0.15, 0.9];
const visB = [0.65, 0.4, 0.1, 0.15, 0.9];
const images = Array.from({length: 20}, () => ({visages: [visA, visB]}));
const points = images.map((_, k) => ({t: k / 2, x: 0.7, y: 0.5, type: 'visage'}));
const parle = (t) => (t < 4 ? 'A' : t < 4.5 ? 'B' : t >= 5 ? 'B' : null);
const parole = {images: Array.from({length: 50}, (_, k) => {
  const t = k / 5;
  const qui = parle(t);
  const a = [visA[0], visA[1], visA[2], visA[3], qui === 'A' ? 1.2 : -1];
  const b = [visB[0], visB[1], visB[2], visB[3], qui === 'B' ? 1.2 : -1];
  return {t, visages: qui === 'B' ? [b, a] : [a, b]};
})};
const r = C.suivreParole(points, parole, images);
const xA = visA[0] + visA[2] / 2;
const xB = visB[0] + visB[2] / 2;
const pres = (t) => r.points.find((q) => q.t === t);
essai('A parle : la caméra est sur A', Math.abs(pres(1).x - xA) < 0.01 && pres(1).type === 'parole', JSON.stringify(pres(1)));
essai('un « oui » de B de 0,4 s ne fait pas changer de caméra', Math.abs(pres(4).x - xA) < 0.01 && pres(4).type === 'garde', JSON.stringify(pres(4)));
essai('B parle cinq secondes : une coupe vers B, à l’instant où il commence', JSON.stringify(r.coupes) === '[5]' && Math.abs(pres(6).x - xB) < 0.01 && pres(6).type === 'parole', JSON.stringify({coupes: r.coupes, p6: pres(6)}));
const seul = C.suivreParole(points, parole, images.map(() => ({visages: [visA]})));
essai('une seule personne à l’image : le recadrage habituel, sans coupe', seul.coupes.length === 0 && seul.points.every((q) => q.type === 'visage'));
essai('Light-ASD prudent : −0,1 contre −2, c’est le premier qui parle ; −1,4 contre −1,9 (une voix hors du champ), personne',
  C.quiParle({visages: [[0.6, 0.3, 0.1, 0.1, -0.1], [0.2, 0.3, 0.1, 0.1, -2]]})?.[0] === 0.6 && C.quiParle({visages: [[0.6, 0.3, 0.1, 0.1, -1.4], [0.2, 0.3, 0.1, 0.1, -1.9]]}) === null);
const deux = {visages: [visA, visB]};
const un = {visages: [visA]};
essai('les passages à plusieurs donnés à « qui parle » : deux passages proches n’en font qu’un, une seconde de plus de chaque côté',
  JSON.stringify(C.plagesPlusieurs([...Array(10).fill(un), ...Array(20).fill(deux), ...Array(4).fill(un), ...Array(6).fill(deux), ...Array(30).fill(un)], 2, 35)) === '[[4,21]]');
essai('« plusieurs personnes » : deux visages sur 15 % des images et 3 s au moins', C.plusieursPersonnes(images, 2) && !C.plusieursPersonnes(images.slice(0, 4), 2) && !C.plusieursPersonnes([...images.slice(0, 6), ...Array(60).fill({visages: [visA]})], 2));

const py = M.PYTHON_ALIGNEMENT;
if (!support || !fs.existsSync(py)) console.log('(Pas de recalage installé dans ESSAI_RECALAGE_SUPPORT : les essais avec son Python sont passés.)');
else {
  console.log('Les règles de recaler.py');
  const r = spawnSync(py, ['-I', '-c', `import sys, json; sys.path.insert(0, sys.argv[1]); import recaler as R
mots = [{"t": "C", "d": 0, "f": 0.1}, {"t": "'est", "d": 0.1, "f": 0.3}, {"t": "(rires)", "d": 0.3, "f": 1.0, "ev": True}] + [{"t": "mot", "d": 1.0 + k, "f": 1.5 + k} for k in range(300)]
print(json.dumps({"lettres": "".join(R.lettres("Élève, à l'école !")), "court": R.plausible("hésiterai", 10.0, 10.1), "long": R.plausible("hésiterai", 10.0, 10.5), "petit": R.plausible("le", 1.0, 1.0), "fenetres": [len(p) for p in R.fenetres(mots)], "ev": any(2 in p for p in R.fenetres(mots))}))`, path.join(D, 'outils')], {encoding: 'utf8'});
  let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* rien */ }
  essai('les lettres d’un mot : minuscules, accents gardés, ponctuation et apostrophe ôtées', j?.lettres === 'élèveàlécole', r.stderr.slice(-300));
  essai('« hésiterai » en 0,1 s est refusé (l’aligneur l’a écrasé) ; en 0,5 s, il passe ; un mot court passe toujours', j?.court === false && j?.long === true && j?.petit === true);
  essai('les fenêtres font quatre minutes au plus, et les bruits (« (rires) ») n’y entrent pas', j && Math.max(...j.fenetres) <= 241 && j.fenetres.length >= 2 && j.ev === false, JSON.stringify(j?.fenetres));
  const media = process.env.ESSAI_RECALAGE_MEDIA;
  const motsF = process.env.ESSAI_RECALAGE_MOTS;
  if (media && motsF) {
    console.log('Un vrai recalage');
    const T = await lib('transcription.mjs');
    const src = JSON.parse(fs.readFileSync(motsF, 'utf8'));
    const media1 = {id: 'M1', nom: path.basename(media), type: 'video', chemin: media, audio: true, transcription: {moteur: 'whisper (sur l’ordinateur)'}};
    const P = {cache: path.join(tmp, 'cache'), d: {medias: [media1]}, sauver() {}, dossierMedia: (id) => { const d = path.join(tmp, 'cache', 'medias', id); fs.mkdirSync(d, {recursive: true}); return d; }};
    fs.writeFileSync(path.join(P.dossierMedia('M1'), 'mots.json'), JSON.stringify({moteur: 'whisper (sur l’ordinateur)', langue: src.langue ?? 'fr', mots: src.mots}));
    const t0 = Date.now();
    const fait = await T.recalerMedia(P, media1);
    const apres = JSON.parse(fs.readFileSync(path.join(P.cache, 'medias', 'M1', 'mots.json'), 'utf8'));
    const ordre = apres.mots.every((w, k) => w.f >= w.d && (!k || w.d >= apres.mots[k - 1].d));
    const bouges = apres.mots.filter((w, k) => Math.abs(w.d - src.mots[k].d) > 0.005).length;
    essai(`recalé en ${((Date.now() - t0) / 1000).toFixed(1)} s : ${bouges} mots sur ${src.mots.length} déplacés, le texte et le nombre de mots inchangés, dans l’ordre`, fait && apres.mots.length === src.mots.length && apres.mots.every((w, k) => w.t === src.mots[k].t) && ordre && bouges > 0);
    essai('la transcription dit qu’elle est recalée, et un second passage ne refait rien', / · mots recalés$/.test(apres.moteur) && media1.transcription.recale === true && (await T.recalerMedia(P, media1)) === false);
    if (M.etatAlignement().parole) {
      console.log('Qui parle, pour de vrai');
      const sortie = path.join(tmp, 'qui-parle.json');
      const t1 = Date.now();
      await M.lancerPython('qui_parle.py', [media, sortie, '--a', '15']);
      const q = JSON.parse(fs.readFileSync(sortie, 'utf8'));
      const bonnes = q.images.every((i) => i.visages.every((v) => v.length === 5 && v.slice(0, 4).every((x) => x >= 0 && x <= 1)));
      essai(`15 s analysées en ${((Date.now() - t1) / 1000).toFixed(1)} s : ${q.images.length} instants avec des visages, chacun avec sa boîte et son score`, q.ok && q.images.length > 0 && bonnes && q.pas === 0.2);
    }
  }
}

fs.rmSync(tmp, {recursive: true, force: true});
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
