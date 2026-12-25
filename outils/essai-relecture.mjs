#!/usr/bin/env node
// Dérush — les essais de la relecture d'une animation (lib/relecture-toile.mjs, derush-toile relire) : les gestes rapides et
// leurs contours, les contacts à la bonne image, la couture d'une boucle, un bras qui se téléporte. Les films sont dessinés
// ici, image par image (une balle qui rebondit devant un décor fixe), puis encodés comme une vraie livraison : on sait où
// la balle touche le sol, et ce que la relecture doit voir ou taire.
//   node outils/essai-relecture.mjs [dossier où créer le dossier d'essai]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-relecture.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(base, 'derush-essai-relecture-')));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const R = await imp('relecture-toile.mjs');
const {FFMPEG, effacer, lancer} = await imp('outils.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 900)}` : ''}`); } };

// ——— le film : une balle, une petite main à droite, un mur et un sol qui ne bougent pas ———
const L = 320, H = 240, FPS = 30, SOL = 200;
const decor = (() => {
  const b = Buffer.alloc(L * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const p = (y * L + x) * 3, mur = x > 14 && x < 60 && y > 30 && y < 90, sol = y >= SOL;
    const c = mur ? [230, 200, 60] : sol ? [60, 66, 84] : [30 + y / 8, 60 + y / 8, 110];
    b[p] = c[0]; b[p + 1] = c[1]; b[p + 2] = c[2];
  }
  return b;
})();
const rond = (b, cx, cy, rx, ry, c) => {
  for (let y = Math.max(0, Math.floor(cy - ry - 1)); y <= Math.min(H - 1, cy + ry + 1); y++) for (let x = Math.max(0, Math.floor(cx - rx - 1)); x <= Math.min(L - 1, cx + rx + 1); x++) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry), a = Math.min(1, Math.max(0, (1 - d) * Math.min(rx, ry) + 0.5)), p = (y * L + x) * 3;
    for (let k = 0; k < 3; k++) b[p + k] = b[p + k] * (1 - a) + c[k] * a;
  }
};
const image = ({balle = null, main = null} = {}) => { const b = Buffer.from(decor); if (balle) rond(b, balle.x, balle.y, balle.rx ?? 24, balle.ry ?? 24, [255, 120, 60]); if (main) rond(b, main.x, main.y, 13, 13, [240, 240, 250]); return b; };
/** La balle à l'image i d'un rebond de 30 images qui touche le sol à l'image 0 : une vraie parabole, écrasée au contact. */
const rebond = (i, x = 150) => { const u = (((i % 30) + 30) % 30) / 30, h = 4 * u * (1 - u), e = Math.max(0, 1 - 12 * h) * 0.3, ry = 24 * (1 - e); return {x, y: SOL - ry - 130 * h, rx: 24 / Math.sqrt(1 - e), ry}; };

async function film(nom, images, fps = FPS, [l, h] = [L, H]) {
  const sortie = path.join(tmp, `${nom}.mp4`);
  const p = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${l}x${h}`, '-r', String(fps), '-i', 'pipe:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', sortie], {stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true});
  let err = '';
  p.stderr.on('data', (d) => { err += d; });
  const fin = new Promise((bon, mal) => { p.on('close', (c) => (c === 0 ? bon() : mal(new Error(err.slice(-400))))); p.on('error', mal); });
  p.stdin.on('error', () => {});
  for (const b of images) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r));
  p.stdin.end();
  await fin;
  return sortie;
}
const suite = (n, f) => Array.from({length: n}, (_, i) => image(f(i)));
/** Une planche relue en points : {l, h, b}. */
async function ouvrir(fichier) {
  const {out} = await lancer(FFMPEG, ['-v', 'error', '-i', fichier, '-f', 'image2pipe', '-c:v', 'ppm', 'pipe:1']);
  const m = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(out.subarray(0, 40).toString('latin1'));
  return {l: Number(m[1]), h: Number(m[2]), b: out.subarray(m[0].length)};
}
const nom = (r) => r.planches.map((p) => path.basename(p.fichier));

console.log('Les calculs');
{
  essai('les couleurs du temps vont du bleu au rouge, une par image', R.TEINTES.length === R.FANTOMES && R.TEINTES[0][2] > 200 && R.TEINTES[0][0] < 80 && R.TEINTES.at(-1)[0] > 200 && R.TEINTES.at(-1)[2] < 80 && new Set(R.TEINTES.map(String)).size === R.FANTOMES, R.TEINTES);
  const l = 200, h = 60, plan = (k) => { const b = Buffer.alloc(l * h * 3, 40); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { const p = (y * l + x) * 3; if (y > 50) b[p] = b[p + 1] = 220; if (y > 10 && y < 40 && x >= 10 + k * 18 && x < 30 + k * 18) b[p] = b[p + 1] = b[p + 2] = 230; } return b; };
  const s = R.superposer(Array.from({length: 9}, (_, k) => plan(k)), l, h), point = (x, y) => [...s.subarray((y * l + x) * 3, (y * l + x) * 3 + 3)];
  const proche = (a, b, e = 40) => a.every((v, i) => Math.abs(v - b[i]) <= e);
  essai('chaque image garde ses contours, à sa couleur', [0, 4, 8].every((k) => proche(point(10 + k * 18, 25), R.TEINTES[k])), [0, 4, 8].map((k) => [point(10 + k * 18, 25), R.TEINTES[k]]));
  const bord = point(100, 50);
  essai('le contour du décor, présent partout, ne se redessine pas', Math.max(...bord) - Math.min(...bord) < 12, bord);
  const force = Array.from({length: 120}, (_, i) => 0.5 + 9 * Math.exp(-(((i - 20) / 4) ** 2)) + 6 * Math.exp(-(((i - 60) / 4) ** 2)) + 12 * Math.exp(-(((i - 100) / 4) ** 2)));
  const g = R.gestesRapides(force, [], 30), c = R.gestesRapides(force, [100], 30);
  essai('les trois gestes les plus rapides, dans l’ordre du film', g.length === 3 && [20, 60, 100].every((t, k) => Math.abs((g[k].de + g[k].a) / 2 - t) <= 2), g);
  essai('jamais à cheval sur une coupe', c.every((x) => x.a < 100 || x.de >= 100), c);
  essai('un film immobile n’a pas de geste rapide', R.gestesRapides(new Array(60).fill(0.2), [], 30).length === 0);
  const calme = () => new Float32Array(64).fill(1), blocs = Array.from({length: 40}, calme);
  blocs[20][3 * 8 + 6] = 30; blocs[30] = new Float32Array(64).fill(60);
  const sauts = R.sautsLocaux(blocs, [30]);
  essai('un carré qui change d’un coup, seul : un saut, à droite', sauts.length === 1 && sauts[0].image === 20 && sauts[0].ou === 'à droite', sauts);
  const son = (t, nomSon, force) => ({t, son: nomSon, force});
  const k = R.choisirContacts([son(1, 'chute', 0.9), son(1.05, 'grave', 0.5), son(2, 'cloche', 1), son(3, 'pas', 0.3), son(9, 'pas', 1)], [2.5], 5);
  essai('les contacts : les sons de choc et les instants donnés, sans doublon, dans le film', k.map((x) => x.t).join() === '1,2.5,3', k);
  essai('des cases carrées, sauf si ce qui bouge est plus haut que l’image n’est large', R.formeDesCases([{h: 0.9}], 1920, 1080) === 1 && R.formeDesCases([{h: 0.4}, {h: 0.5}], 1080, 1920) === 1 && Math.abs(R.formeDesCases([{h: 0.4}, {h: 0.8}], 1080, 1920) - 0.703) < 0.001 && R.formeDesCases([{h: 1}], 1080, 1920) === 0.6);
  essai('six contacts au plus, les plus forts', (() => { const x = R.choisirContacts(Array.from({length: 20}, (_, i) => son(i, 'pas', i / 20)), []); return x.length === 6 && x[0].t === 14; })());
}

console.log('Les films relus');
{
  // un rebond qui tourne en boucle ; le même avec une main qui se téléporte ; une boucle qui saute ; un arrêt
  const [boucle, saute, casse, arret, court, long] = await Promise.all([
    film('boucle', suite(60, (i) => ({balle: rebond(i + 15), main: {x: 270, y: 120 + 10 * Math.sin(2 * Math.PI * i / 60)}}))),
    film('saute', suite(60, (i) => ({balle: rebond(i + 15), main: {x: 270, y: i < 33 ? 70 : 170}}))),
    film('casse', suite(50, (i) => ({balle: rebond(i + 15, 80 + 3 * i)}))),
    film('arret', suite(75, (i) => ({balle: rebond(i < 20 ? i + 15 : i < 50 ? 35 : i - 15)}))),
    film('court', suite(6, (i) => ({balle: rebond(i)}))),
    film('long', Array.from({length: 302}, (_, i) => Buffer.alloc(64 * 48 * 3, i % 200)), 1, [64, 48]),
  ]);
  const relire = (video, o = {}) => R.relireToile({video, dossier: path.join(tmp, `relu-${path.basename(video, '.mp4')}`), ...o});
  const [a, b, c, d] = await Promise.all([relire(boucle, {boucle: true, gestes: [{t: 0.5, son: 'choc', force: 0.8}, {t: 1.5, son: 'choc', force: 0.8}, {t: 1, son: 'cloche', force: 1}]}), relire(saute), relire(casse, {boucle: true}), relire(arret)]);
  essai('les cinq planches sont là', nom(a).join() === 'planche.jpg,fantomes.jpg,contacts.jpg,couture.jpg,petit.jpg' && a.planches.every((p) => fs.statSync(p.fichier).size > 2000), nom(a));
  essai('une boucle qui se referme, rien à redire', a.images === 60 && a.couture?.ok === true && a.points.length === 0, a);
  essai('une main qui se téléporte : dite, à son instant et à sa place', b.points.length === 1 && Math.abs(b.points[0].t - 1.1) < 0.02 && /à droite/.test(b.points[0].defaut), b.points);
  essai('sans contact connu ni boucle : ni planche des contacts, ni couture', nom(b).join() === 'planche.jpg,fantomes.jpg,petit.jpg' && b.couture === null, nom(b));
  essai('une boucle qui saute : dite, avec sa mesure', c.couture.ok === false && c.points.some((p) => /boucle/.test(p.defaut)), c.points);
  essai('une seconde d’arrêt : dite', d.points.some((p) => /figée/.test(p.defaut) && Math.abs(p.t - 0.65) < 0.1), d.points);

  // la planche des contacts : la balle au plus bas sur l'image du milieu, la légende dessous
  const p = await ouvrir(a.planches[2].fichier), case0 = 330 + 6, bas = (rang, k) => {
    let y = 0;
    for (let j = 0; j < 330; j += 2) for (let i = 0; i < 330; i += 2) { const q = ((6 + rang * (330 + 32 + 6) + j) * p.l + 6 + k * case0 + i) * 3; if (p.b[q] > 200 && p.b[q + 1] > 80 && p.b[q + 1] < 165 && p.b[q + 2] < 110) y = Math.max(y, j); }
    return y;
  };
  const hauteurs = [0, 1].map((r) => [0, 1, 2, 3, 4].map((k) => bas(r, k)));
  essai('deux contacts, cinq images chacun, une bande pour la légende', p.l === 5 * case0 + 6 && p.h === 2 * (330 + 32 + 6) + 6, [p.l, p.h]);
  essai('la balle touche le sol sur l’image du milieu', hauteurs.every((l) => l[2] === Math.max(...l) && l[2] - l[0] > 20 && l[2] - l[4] > 20), hauteurs);
  {
    // un personnage plus haut que l'image verticale n'est large : ses pieds (blancs) restent dans la case quand il se pose
    const l = 180, h = 320, sol = 290;
    const grand = await film('grand', Array.from({length: 40}, (_, i) => {
      const b = Buffer.alloc(l * h * 3), haut = Math.max(0, 70 - 70 * (i / 20) ** 2), pose = (cx, cy, rx, ry, c) => { for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(h, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(l, cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) { const q = (y * l + x) * 3; b[q] = c[0]; b[q + 1] = c[1]; b[q + 2] = c[2]; } };
      for (let q = 0; q < l * h; q++) { const y = Math.floor(q / l); b[q * 3] = y >= sol ? 60 : 30; b[q * 3 + 1] = y >= sol ? 66 : 60; b[q * 3 + 2] = y >= sol ? 84 : 110; }
      pose(90, sol - 100 - haut, 42, 92, [255, 120, 60]);
      for (const x of [72, 108]) pose(x, sol - 8 - haut, 12, 8, [250, 250, 250]);
      return b;
    }), 30, [l, h]);
    const relu = await relire(grand, {gestes: [{t: 20 / 30, son: 'chute', force: 0.8}]}), q = await ouvrir(relu.planches.find((x) => /contacts/.test(x.fichier)).fichier);
    const H1 = q.h - 32 - 12, blancs = [0, 2, 4].map((k) => { let y = 0; for (let j = 0; j < H1; j += 2) for (let i = 0; i < 270; i += 2) { const o = ((6 + j) * q.l + 6 + k * 276 + i) * 3; if (q.b[o] > 225 && q.b[o + 1] > 225 && q.b[o + 2] > 225) y = Math.max(y, j); } return y; });
    essai('un grand personnage dans une image verticale : ses pieds restent dans la case', q.l === 5 * 276 + 6 && H1 > 330 && blancs[1] > 0.75 * H1 && blancs[1] > blancs[0] + 15 && Math.abs(blancs[2] - blancs[1]) <= 4, [q.l, q.h, blancs]);
  }
  essai('la mesure du mouvement déjà faite n’est pas refaite', await (async () => { const r = await relire(boucle, {mouvement: {figes: [], vides: [], graphe: 'déjà mesuré', fin_tenue_s: 7}}); return r.graphe === 'déjà mesuré' && r.fin_tenue_s === 7; })());
  const refus = async (f) => { try { await relire(f); return null; } catch (e) { return e.message; } };
  essai('trop court : dit', /trop courte/.test(await refus(court) ?? ''), await refus(court));
  essai('plus de cinq minutes : à relire par morceaux', /5 minutes/.test(await refus(long) ?? ''), await refus(long));

  console.log('La commande');
  const commande = (...x) => spawnSync(process.execPath, [path.join(D, 'outils', 'derush-toile.mjs'), ...x], {encoding: 'utf8', cwd: tmp, windowsHide: true, env: process.env});
  const e = commande('relire', 'boucle.mp4', '--instants', '0.5,1.5', '--boucle');
  essai('les planches à ouvrir, à côté de la vidéo', e.status === 0 && fs.existsSync(path.join(tmp, 'relecture-boucle', 'contacts.jpg')) && /contacts\.jpg/.test(e.stdout) && /La boucle se referme bien/.test(e.stdout) && /trois tours au plus/.test(e.stdout), e.stdout + e.stderr);
  const f = commande('relire', 'saute.mp4', '-o', 'ailleurs', '--json');
  essai('en JSON, dans le dossier demandé', f.status === 0 && JSON.parse(f.stdout).points.length === 1 && fs.existsSync(path.join(tmp, 'ailleurs', 'fantomes.jpg')), f.stdout.slice(0, 300) + f.stderr);
  const g = commande('relire', 'absente.mp4'), h = commande('relire', 'boucle.mp4', '--instants', 'bientôt');
  essai('une vidéo absente, un instant illisible : refusés en clair', g.status !== 0 && /introuvable/.test(g.stderr + g.stdout) && h.status !== 0 && /instants/.test(h.stderr + h.stdout), [g.stderr, h.stderr]);
}

if (!ko) await effacer(tmp); else console.log(`Dossier d’essai gardé : ${tmp}`);
console.log(`\n${ok} essais réussis sur ${ok + ko}`);
process.exit(ko ? 1 : 0);
