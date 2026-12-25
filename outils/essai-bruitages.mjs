#!/usr/bin/env node
// Dérush — les essais des bruitages (lib/bruitages.mjs, derush-musique bruiter) : chaque son se fabrique et tombe une image
// après son geste, jamais avant ; la musique se creuse sous les chocs ; une boucle se referme ; les niveaux de sortie ; ce qui
// est mal écrit se dit en clair. Tout est calculé et mesuré ici, sans Internet. Personne n'écoute : un essai vert dit que le
// son est là, au bon moment et au bon niveau, pas qu'il est beau.
//   node outils/essai-bruitages.mjs [dossier où créer le dossier d'essai]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-bruitages.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(base, 'derush-essai-bruitages-')));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const B = await imp('bruitages.mjs');
const {decoder} = await imp('musique.mjs');
const {FFMPEG, effacer, lancer} = await imp('outils.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 900)}` : ''}`); } };
const refus = async (f) => { try { await f(); return ''; } catch (e) { return e.message; } };
const HZ = 48000, dans = (f) => path.join(tmp, f);
const fort = (s, de, a) => { let m = 0; for (let i = Math.max(0, Math.round(de * HZ)); i < Math.min(s.L.length, Math.round(a * HZ)); i++) m = Math.max(m, Math.abs(s.L[i]), Math.abs(s.R[i])); return m; };
const energie = (s, de, a) => { let e = 0, n = 0; for (let i = Math.max(0, Math.round(de * HZ)); i < Math.min(s.L.length, Math.round(a * HZ)); i++) { e += s.L[i] ** 2 + s.R[i] ** 2; n++; } return 10 * Math.log10(e / Math.max(1, n) + 1e-14); };

console.log('Les sons');
{
  const noms = Object.keys(B.BRUITAGES), rates = [], avant = [], tard = [], muets = [];
  for (const son of noms) {
    const b = B.BRUITAGES[son], {sons} = B.lireSons([{t: 1.5, son, force: 1}]);
    const {piste, places} = await B.pisteBruitages(sons, {duree: 4, fps: 30, piece: 0});
    const pic = fort(piste, 0, 4), ici = 1.5 + 1 / 30;
    if (!(pic > 0.05 && pic < 1.6)) muets.push([son, pic]);
    if (Math.abs(places[0].entendu - ici) > 0.001) rates.push([son, places[0]]);
    // un choc, un clic : rien avant le contact, et le plus fort de l'attaque dans les trois centièmes qui suivent
    if (!b.duree && !['ressort', 'carillon', 'etincelles', 'grelot', 'photo'].includes(son)) {
      if (fort(piste, 0, ici - 0.012) > pic * 0.02) avant.push([son, fort(piste, 0, ici - 0.012) / pic]);
      if (fort(piste, ici - 0.012, ici + 0.03) < pic * 0.6) tard.push([son, fort(piste, ici - 0.012, ici + 0.03) / pic]);
    }
  }
  essai('trente bruitages, chacun avec sa famille et son usage', noms.length === 30 && noms.every((n) => /^[a-z]+$/.test(n) && B.BRUITAGES[n].famille && B.BRUITAGES[n].pour.length > 5), noms);
  essai('chacun s’entend, sans saturer', muets.length === 0, muets);
  essai('chacun est posé une image après son geste', rates.length === 0, rates);
  essai('un choc ne s’entend jamais avant le contact', avant.length === 0, avant);
  essai('son attaque tombe dans les trois centièmes de seconde qui suivent', tard.length === 0, tard);
  const place = async (fps) => (await B.pisteBruitages(B.lireSons([{t: 1, son: 'coup'}]).sons, {duree: 2, fps})).places[0].entendu;
  essai('« une image », c’est celle de la vidéo : 24, 30 ou 60 par seconde', Math.abs(await place(24) - 1.042) < 0.001 && Math.abs(await place(60) - 1.017) < 0.001);
  // ce qui aboutit à t : une montée finit là, un passage y est le plus fort
  const {piste: m} = await B.pisteBruitages(B.lireSons([{t: 2, son: 'montee', duree: 1.2}]).sons, {duree: 4, piece: 0});
  essai('une montée grandit jusqu’à son geste, puis s’arrête', energie(m, 1.8, 2.03) > energie(m, 1, 1.3) + 6 && energie(m, 2.3, 2.6) < energie(m, 1.8, 2.03) - 12, [energie(m, 1, 1.3), energie(m, 1.8, 2.03), energie(m, 2.3, 2.6)]);
  const pas = await B.pisteBruitages(B.lireSons([{t: 0.5, son: 'pas'}, {t: 1.5, son: 'pas'}]).sons, {duree: 3, piece: 0});
  let ecart = 0;
  for (let i = 0; i < 0.1 * HZ; i++) ecart = Math.max(ecart, Math.abs(pas.piste.L[Math.round((0.5 + 1 / 30) * HZ) + i] - pas.piste.L[Math.round((1.5 + 1 / 30) * HZ) + i]));
  essai('deux pas ne sonnent jamais tout à fait pareil', ecart > 0.01, ecart);
  const cote = await B.pisteBruitages(B.lireSons([{t: 0.5, son: 'coup', cote: -0.9}]).sons, {duree: 2, piece: 0});
  let g = 0, d = 0;
  for (let i = 0; i < cote.piste.L.length; i++) { g += cote.piste.L[i] ** 2; d += cote.piste.R[i] ** 2; }
  essai('« cote » place le son à gauche ou à droite', g > 10 * d, [g, d]);
}

console.log('La liste des gestes');
{
  const l = B.lireSons([{t: 2, son: 'Écrase'}, {t: 1, son: ' CLOCHE ', note: 5}, {t: 9, son: 'pas'}], {duree: 5});
  essai('les majuscules et les accents ne comptent pas, l’ordre est remis', l.sons.map((s) => s.son).join() === 'cloche,ecrase' && l.sons[0].note === 5, l);
  essai('un geste hors du film : écarté, et dit', l.attention.length === 1 && /pas à 9 s/.test(l.attention[0]), l.attention);
  const inconnu = await refus(() => B.lireSons([{t: 1, son: 'choque'}]));
  essai('un son inconnu : le plus proche est proposé, et la liste donnée', /n° 1/.test(inconnu) && /« choc »/.test(inconnu) && /etincelles/.test(inconnu), inconnu);
  const propose = async (son) => /Tu voulais « (.*?) »/.exec(await refus(() => B.lireSons([{t: 1, son}])))?.[1] ?? null;
  const mots = Object.fromEntries(await Promise.all(['whoosh', 'pop', 'impact', 'clock', 'bip'].map(async (n) => [n, await propose(n)])));
  essai('un nom anglais du moteur mène au bon son ; un nom sans rapport ne propose rien', mots.whoosh === 'passage' && mots.pop === 'apparition' && mots.impact === 'choc' && mots.clock === 'cloche' && mots.bip === null, mots);
  const memes = await Promise.all([
    refus(() => B.lireSons([{son: 'pas'}])), refus(() => B.lireSons([{t: 1, son: 'pas', force: 9}])), refus(() => B.lireSons('[{')), refus(() => B.lireSons({t: 1})),
    refus(() => B.lireSons(Array.from({length: B.SONS_MAX + 1}, () => ({t: 1, son: 'pas'})))), refus(() => B.lireSons([{t: 1, son: 'constructor'}])),
  ]);
  essai('sans temps, trop fort, illisible, pas une liste, trop longue, un nom piégé : refusés en clair', /« t »/.test(memes[0]) && /force/.test(memes[1]) && /JSON/.test(memes[2]) && /liste/.test(memes[3]) && /au plus/.test(memes[4]) && /n’existe pas/.test(memes[5]), memes);
  const texte = B.direBruitages();
  essai('la liste montrée à l’IA les nomme tous', Object.keys(B.BRUITAGES).every((n) => new RegExp(`\\b${n}\\b`).test(texte)));
}

console.log('Avec une musique');
{
  // un fond régulier : trois notes tenues, 6 secondes
  const fond = dans('fond.wav');
  await lancer(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'aevalsrc=0.12*(sin(2*PI*220*t)+sin(2*PI*277*t)+sin(2*PI*330*t))|0.12*(sin(2*PI*220*t)+sin(2*PI*277*t)+sin(2*PI*330*t)):s=48000:d=6', fond]);
  const g = B.creuxMusique(B.lireSons([{t: 1, son: 'choc', force: 0.8}, {t: 3, son: 'tic', force: 1}]).sons, 5 * HZ, {fps: 30});
  const db = (t) => 20 * Math.log10(g[Math.round(t * HZ)]);
  essai('la musique se creuse de 8 dB sous un choc, revient en un quart de seconde, ignore un tic', Math.abs(db(1 + 1 / 30 + 0.02) + 8) < 0.2 && db(1) > -0.5 && Math.abs(db(1.32)) < 0.1 && g[3 * HZ + 2000] === 1, [db(1), db(1.05), db(1.32)]);
  const gestes = [{t: 1, son: 'chute', force: 0.9}, {t: 2, son: 'cloche', force: 0.6}, {t: 4, son: 'choc', force: 1}];
  const [avec, seuls, mixe] = await Promise.all([
    B.bruiter(gestes, {sortie: dans('avec.wav'), duree: 5, musique: fond}), B.bruiter(gestes, {sortie: dans('seuls.wav'), duree: 5}), B.bruiter(gestes, {sortie: dans('mixe.wav'), duree: 5, son: fond}),
  ]);
  essai('avec une musique : −14 LUFS, crête à −1,5 dB', Math.abs(avec.volume_lufs + 14) <= 0.7 && avec.crete_db <= -1.4 && avec.bruitages === 3, avec);
  essai('seuls : pas poussés au niveau d’une musique, crête à −3 dB au plus', seuls.volume_lufs <= -15.5 && seuls.crete_db <= -2.9, seuls);
  const [a, m, f] = await Promise.all([decoder(dans('avec.wav')), decoder(dans('mixe.wav')), decoder(fond)]);
  essai('un mixage déjà fini garde son niveau', Math.abs(energie(m, 2.9, 3.9) - energie(f, 2.9, 3.9)) < 0.6, [energie(m, 2.9, 3.9), energie(f, 2.9, 3.9)]);
  essai('la musique plus longue que le film s’éteint à la fin', energie(a, 4.9, 5) < energie(a, 3, 3.5) - 12 && fort(a, 4.9995, 5) < 0.01, [energie(a, 4.9, 5), energie(a, 3, 3.5)]);
  essai('une musique trop courte est dite', (await B.bruiter(gestes, {duree: 9, musique: fond})).attention?.some((x) => /La musique dure 6 s et le film 9 s/.test(x)) === true);
  essai('une musique et un mixage à la fois, une durée absente : refusés', /pas les deux/.test(await refus(() => B.bruiter(gestes, {duree: 5, musique: fond, son: fond}))) && /durée/.test(await refus(() => B.bruiter(gestes, {}))));

  // le son d'une vidéo en retard de 40 ms : mesuré
  await lancer(FFMPEG, ['-v', 'error', '-y', '-i', dans('avec.wav'), '-af', 'adelay=40|40', dans('retard.wav')]);
  const [juste, tard] = await Promise.all([B.mesurerCalage(dans('avec.wav'), dans('avec.wav')), B.mesurerCalage(dans('retard.wav'), dans('avec.wav'))]);
  essai('le calage se mesure : 0 ms quand c’est juste, 40 ms quand ça retarde', Math.abs(juste.ecart_ms) < 0.2 && Math.abs(tard.ecart_ms - 40) < 0.3, [juste, tard]);
}

console.log('Une boucle, et deux fois la même');
{
  const gestes = [{t: 2.7, son: 'cloche', force: 1}];
  await Promise.all([B.bruiter(gestes, {sortie: dans('b1.wav'), duree: 3, boucle: true}), B.bruiter(gestes, {sortie: dans('b2.wav'), duree: 3}), B.bruiter(gestes, {sortie: dans('b3.wav'), duree: 3, boucle: true})]);
  const [b1, b2] = await Promise.all([decoder(dans('b1.wav')), decoder(dans('b2.wav'))]);
  essai('une cloche à la fin d’une boucle résonne au début ; sans boucle, le début est muet', energie(b1, 0, 0.3) > -45 && energie(b2, 0, 0.3) < -90, [energie(b1, 0, 0.3), energie(b2, 0, 0.3)]);
  essai('la même liste donne le même fichier, à l’octet près', fs.readFileSync(dans('b1.wav')).equals(fs.readFileSync(dans('b3.wav'))));
}

console.log('La commande');
{
  fs.writeFileSync(dans('gestes.json'), JSON.stringify([{t: 0.5, son: 'pas'}, {t: 1, son: 'pas'}, {t: 1.5, son: 'ressort'}]));
  const commande = (...x) => spawnSync(process.execPath, [path.join(D, 'outils', 'derush-musique.mjs'), ...x], {encoding: 'utf8', cwd: tmp, windowsHide: true, env: process.env});
  const [l, f, s, x] = [commande('bruitages'), commande('bruiter', 'gestes.json', '-o', 'sorti.wav', '--duree', '3'), commande('bruiter', 'gestes.json', '--duree', '3'), commande('bruiter', 'gestes.json', '-o', 'y.wav', '--duree', '3', '--musique', 'absente.wav')];
  essai('derush-musique bruitages : la liste', l.status === 0 && /Les bruitages \(30\)/.test(l.stdout), l.stdout.slice(0, 200) + l.stderr);
  const j = (() => { try { return JSON.parse(f.stdout); } catch { return null; } })();
  essai('derush-musique bruiter : le fichier et son bilan', f.status === 0 && j?.bruitages === 3 && j.sons.pas === 2 && fs.statSync(dans('sorti.wav')).size > 3 * HZ * 4, f.stdout.slice(0, 300) + f.stderr);
  essai('sans sortie, avec une musique absente : refusés en clair', s.status !== 0 && /-o/.test(s.stdout + s.stderr) && x.status !== 0 && /introuvable/.test(x.stdout + x.stderr), [s.stdout, x.stdout]);
}

if (!ko) await effacer(tmp); else console.log(`Dossier d’essai gardé : ${tmp}`);
console.log(`\n${ok} essais réussis sur ${ok + ko}`);
process.exit(ko ? 1 : 0);
