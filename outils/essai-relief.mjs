#!/usr/bin/env node
// Dérush — les essais de la photo en relief (lib/relief.mjs, outils/parallaxe.py, outils/derush-relief.mjs).
//   - Partout : le modèle de profondeur est figé (adresse à une révision, taille, empreinte, licence Apache-2.0) ; les
//     options sont lues et vérifiées ; la commande a son aide, refuse ce qu'elle ne connaît pas, et passe par le relais
//     de Dérush dans un bac à sable (il connaît « relief » et garde la sortie dans le dossier de travail).
//   - Avec un moteur Vision PC installé (ESSAI_RELIEF_SUPPORT : un dossier de Dérush d'essai), de vraies vidéos :
//     une image de synthèse sans personne (un carré devant un fond), puis, avec ESSAI_RELIEF_PHOTO (une photo avec des
//     personnes), le mouvement latéral : la vidéo a la taille, la cadence et la durée voulues, sa première et sa
//     dernière image diffèrent (la caméra a bougé), les personnes ont été détachées du décor.
//   node outils/essai-relief.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const support = process.env.ESSAI_RELIEF_SUPPORT ? path.resolve(process.env.ESSAI_RELIEF_SUPPORT) : null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-relief-'));
process.env.DERUSH_SUPPORT = support ?? path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const lib = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const R = await lib('relief.mjs');
const M = await lib('moteurs.mjs');
const {MAC} = await lib('plateforme.mjs');
const {FFMPEG, FFPROBE} = await lib('outils.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };
const leve = (f) => { try { f(); return null; } catch (e) { return e.message; } };

console.log('Le modèle de profondeur');
const m = M.TABLE_VISION.modeles.profondeur;
essai('il est dans le moteur Vision PC, figé : une révision dans l’adresse, une taille, une empreinte', !!m && /\/resolve\/[0-9a-f]{40}\//.test(m.url) && m.octets > 1e7 && /^[0-9a-f]{64}$/.test(m.sha256));
essai('sa licence permet tout usage (Apache-2.0), sa source est dite', /^Apache-2\.0/.test(m?.licence ?? '') && /^https:\/\//.test(m?.source ?? ''));
essai('il est gardé avec ou sans carte NVIDIA (petit : 50 Mo)', !m?.carte && M.modelesVisionVoulus(false).some(([k]) => k === 'profondeur'));
essai('parallaxe.py tourne dans le Python du moteur Vision PC', MAC || M.pythonPour('parallaxe.py') !== M.pythonPour('recaler.py'));

console.log('Les options');
const o = R.optionsRelief({mouvement: 'Latéral', duree: '2,5', force: '0,8', format: '1081x1920', fps: 25});
essai('« Latéral », « 2,5 », « 0,8 » sont compris ; le format est rendu pair', o.mouvement === 'lateral' && o.duree === 2.5 && o.force === 0.8 && o.format.largeur === 1080 && o.format.hauteur === 1920, JSON.stringify(o));
essai('un mouvement, une durée, une force ou un format faux sont refusés avec une phrase claire',
  /--mouvement/.test(leve(() => R.optionsRelief({mouvement: 'zoom'}))) && /--duree/.test(leve(() => R.optionsRelief({duree: 60}))) && /--force/.test(leve(() => R.optionsRelief({force: 5}))) && /--format/.test(leve(() => R.lireFormat('grand'))));
const t = R.tailleRelief(null, {largeur: 6000, hauteur: 4001});
essai('sans format, la taille de la photo, paire et 3840 px de côté au plus', t.largeur === 3840 && t.hauteur === 2560 && t.hauteur % 2 === 0, JSON.stringify(t));
const e = R.etatRelief();
essai(MAC ? 'sur Mac, elle n’est pas proposée (le moteur Vision PC ne s’y installe pas)' : 'hors du Mac, prête avec le moteur Vision PC, sinon elle dit de l’installer', MAC ? e.ok === false && !e.installable : (e.ok || (e.installable && /Vision PC/.test(e.pourquoi))), JSON.stringify(e));

console.log('La commande');
const cmd = path.join(D, 'outils', 'derush-relief.mjs');
const lancerCmd = (args, env = {}, cwd = tmp) => spawnSync(process.execPath, [cmd, ...args], {encoding: 'utf8', cwd, env: {...process.env, ...env}});
const aideCmd = lancerCmd(['--help']);
essai('--help dit l’usage, les quatre mouvements et des exemples', aideCmd.status === 0 && /Usage/.test(aideCmd.stdout) && R.MOUVEMENTS.every((x) => aideCmd.stdout.includes(x)) && /Exemples/.test(aideCmd.stdout));
const inconnue = lancerCmd(['photo.jpg', '-o', 'x.mp4', '--vitesse', '2']);
essai('une option inconnue est refusée', inconnue.status === 1 && /option inconnue : --vitesse/.test(inconnue.stderr), inconnue.stderr);
const relaisSrc = fs.readFileSync(path.join(D, 'lib', 'relais.mjs'), 'utf8');
const pixelsSrc = fs.readFileSync(path.join(D, 'lib', 'moteurs-pixels.mjs'), 'utf8');
essai('le relais connaît « relief » et ses options (la sortie reste dans le dossier de travail)', /\['ralenti', 'agrandir', 'relief'\]/.test(relaisSrc) && /'--mouvement', '--duree', '--force', '--format', '--fps'/.test(relaisSrc) && /\['ralenti', 'agrandir', 'relief'\]/.test(pixelsSrc));
const {boiteAOutils} = await lib('recettes.mjs');
essai('la boîte à outils de l’IA la propose seulement quand elle est prête', /derush-relief pieces/.test(boiteAOutils({relief: true})) && !/derush-relief pieces/.test(boiteAOutils({relief: false})));

const sonde = (f) => JSON.parse(spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'stream=width,height,r_frame_rate,nb_frames,codec_name:format=duration', '-of', 'json', f], {encoding: 'utf8'}).stdout || '{}');
const imageA = (f, n) => spawnSync(FFMPEG, ['-v', 'error', '-i', f, '-vf', `select=eq(n\\,${n}),scale=64:64`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], {maxBuffer: 1e6}).stdout;
const ecart = (a, b) => { let s = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) s += Math.abs(a[i] - b[i]); return s / Math.max(1, Math.min(a.length, b.length)); };

if (!e.ok) console.log('(Pas de moteur Vision PC prêt dans ESSAI_RELIEF_SUPPORT : les vraies vidéos sont passées.)');
else {
  console.log('Une vraie vidéo, sans personne');
  // une image de synthèse : un carré clair devant un fond rayé (assez de relief pour la profondeur)
  const synth = path.join(tmp, 'carré é.png');
  spawnSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=960x640:rate=1', '-frames:v', '1', '-vf', 'drawbox=x=330:y=170:w=300:h=300:color=white@1:t=fill', synth]);
  const s1 = path.join(tmp, 'sortie 1.mp4');
  const t1 = Date.now();
  const r1 = await R.photoEnRelief(synth, s1, {mouvement: 'avance', duree: 1, format: '480x320', fps: 30});
  const p1 = sonde(s1);
  const v1 = p1.streams?.[0] ?? {};
  essai(`1 s en ${((Date.now() - t1) / 1000).toFixed(1)} s : 480 × 320, 30 images, H.264`, r1.ok && v1.width === 480 && v1.height === 320 && Number(v1.nb_frames) === 30 && v1.codec_name === 'h264', JSON.stringify({r1, v1}));
  essai('la caméra a bougé : la première et la dernière image diffèrent', ecart(imageA(s1, 0), imageA(s1, 29)) > 2);
  const photo = process.env.ESSAI_RELIEF_PHOTO;
  if (photo) {
    console.log('Une vraie photo, avec des personnes');
    const s2 = path.join(tmp, 'sortie 2.mp4');
    const t2 = Date.now();
    const r2 = await R.photoEnRelief(path.resolve(photo), s2, {mouvement: 'lateral', duree: 2, format: '1080x1920', fps: 25});
    const v2 = sonde(s2).streams?.[0] ?? {};
    essai(`2 s en ${((Date.now() - t2) / 1000).toFixed(1)} s (${r2.carte ? 'carte graphique' : 'processeur'}) : 1080 × 1920, 50 images à 25 par seconde`, v2.width === 1080 && v2.height === 1920 && Number(v2.nb_frames) === 50 && v2.r_frame_rate === '25/1', JSON.stringify(v2));
    essai(`les personnes sont détachées du décor, le décor caché refait (${r2.fond})`, r2.devant?.personnes === true && ['lama', 'telea'].includes(r2.fond), JSON.stringify(r2.devant));
    essai('le décor a glissé derrière elles : la première et la dernière image diffèrent', ecart(imageA(s2, 0), imageA(s2, 49)) > 2);
  }
}

fs.rmSync(tmp, {recursive: true, force: true});
console.log(`\n${ok} réussis, ${ko} ratés`);
process.exit(ko ? 1 : 0);
