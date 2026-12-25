#!/usr/bin/env node
// Dérush — les essais des raccords d'une vidéo finie (lib/raccords.mjs) et de leur place dans derush-controle : une image
// oubliée entre deux plans, un trou noir, une image étrangère, un plan qui saccade, des éclairs trop rapides, un claquement
// ou un trou de son à la coupe. Les films sont fabriqués ici, image par image et échantillon par échantillon, puis encodés
// comme une vraie livraison (H.264 et AAC) : on sait donc exactement ce que chacun contient, et ce qu'il ne faut PAS y voir.
//   node outils/essai-raccords.mjs [dossier où créer le dossier d'essai]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-raccords.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(base, 'derush-essai-raccords-')));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const R = await imp('raccords.mjs');
const {FFMPEG, effacer} = await imp('outils.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 900)}` : ''}`); } };

// ——— des plans fabriqués : une matière colorée qui défile, différente pour chaque numéro ———
const L = 256, H = 144, TL = 640, TH = 360;
const hasard = (g) => { let a = (g * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const matieres = new Map();
const matiere = (n) => {
  if (matieres.has(n)) return matieres.get(n);
  const r = hasard(n + 1), gl = 27, gh = 16, g = Array.from({length: 3}, () => Float32Array.from({length: gl * gh}, () => r()));
  const fond = [r(), r(), r()], b = Buffer.alloc(TL * TH * 3);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TL; x++) {
    const u = x / TL * (gl - 1.001), v = y / TH * (gh - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, p = j * gl + i;
    for (let k = 0; k < 3; k++) { const t = g[k], w = (t[p] * (1 - a) + t[p + 1] * a) * (1 - c) + (t[p + gl] * (1 - a) + t[p + gl + 1] * a) * c; b[(y * TL + x) * 3 + k] = Math.round(255 * (0.55 * fond[k] + 0.45 * w)); }
  }
  matieres.set(n, b);
  return b;
};
/** Une image d'un plan : sa matière, décalée selon le temps. `vite` : pixels par seconde. */
const dessiner = (n, t, vite = 60) => {
  const m = matiere(n), b = Buffer.alloc(L * H * 3), dx = Math.min(TL - L, Math.round(10 + vite * t)), dy = Math.round(60 + 20 * Math.sin(t));
  for (let y = 0; y < H; y++) m.copy(b, y * L * 3, ((y + dy) * TL + dx) * 3, ((y + dy) * TL + dx + L) * 3);
  return b;
};
const uni = (c) => Buffer.alloc(L * H * 3, c);

// ——— des sons fabriqués ———
const HZ = 48000;
/** Une « voix » : des harmoniques et un rythme de syllabes, un léger souffle. */
const voix = (graine, duree, {f0 = 130, niveau = 0.2} = {}) => {
  const r = hasard(graine + 50), x = new Float32Array(Math.round(duree * HZ)), phase = r() * 6;
  for (let i = 0; i < x.length; i++) {
    const t = i / HZ, f = f0 * (1 + 0.03 * Math.sin(2 * Math.PI * 1.7 * t + phase));
    let s = 0;
    for (let h = 1; h <= 9; h++) s += Math.sin(2 * Math.PI * f * h * t + phase * h) / h ** 1.2;
    x[i] = niveau * s * 0.5 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 3.6 * t + phase)) + (r() - 0.5) * 0.004;
  }
  return x;
};
const enInt16 = (x) => { const b = Buffer.alloc(x.length * 2); for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), i * 2); return b; };
/** Des morceaux bout à bout ; `fondu` : les secondes qui descendent et remontent à chaque joint. */
const boutABout = (morceaux, fondu = 0) => {
  const t = new Float32Array(morceaux.reduce((n, m) => n + m.length, 0)), f = Math.round(fondu * HZ);
  let p = 0;
  for (const [k, m] of morceaux.entries()) {
    for (let i = 0; i < m.length; i++) { let g = 1; if (f && k > 0 && i < f) g = i / f; if (f && k < morceaux.length - 1 && m.length - i < f) g = Math.min(g, (m.length - i) / f); t[p + i] = m[i] * g; }
    p += m.length;
  }
  return t;
};
const melanger = (a, b) => a.map((v, i) => v + (b[i] ?? 0));

/** Encode un film : `images` (des Buffers RVB), un son (Float32Array) ou rien. */
async function film(nom, images, son = null, fps = 30) {
  const sortie = path.join(tmp, `${nom}.mp4`), fSon = path.join(tmp, `${nom}.raw`);
  if (son) fs.writeFileSync(fSon, enInt16(son));
  const p = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${L}x${H}`, '-r', String(fps), '-i', 'pipe:0', ...(son ? ['-f', 's16le', '-ar', String(HZ), '-ac', '1', '-i', fSon, '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', sortie], {stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true});
  let err = '';
  p.stderr.on('data', (d) => { err += d; });
  const fin = new Promise((bon, mal) => { p.on('close', (c) => (c === 0 ? bon() : mal(new Error(err.slice(-400))))); p.on('error', mal); });
  p.stdin.on('error', () => {});
  for (const b of images) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r));
  p.stdin.end();
  await fin;
  return sortie;
}
/** Une suite de plans : [[numéro, nombre d'images], …] ou [Buffer, nombre]. */
const suite = (plans, fps = 30, vite = 60) => plans.flatMap(([n, combien, depart = 0]) => Array.from({length: combien}, (_, i) => (Buffer.isBuffer(n) ? n : dessiner(n, depart + i / fps, vite))));
const pres = (a, b, e = 0.011) => Math.abs(a - b) <= e;

console.log('Ce qui ne doit rien signaler');
const [propre, blanc, lent, arret] = await Promise.all([
  film('propre', suite([[1, 45], [2, 40], [3, 50]]), boutABout([voix(1, 1.5), voix(2, 4 / 3), voix(3, 5 / 3)], 0.025)),
  film('blanc', suite([[1, 40], [uni(255), 2], [2, 40]])),
  film('lent', suite([[1, 60]], 30, 6)),
  film('arret', [...suite([[1, 40]]), ...Array.from({length: 30}, () => dessiner(1, 39 / 30)), ...suite([[1, 30, 1.3]])]),
]);
{
  const [a, b, c, d] = await Promise.all([propre, blanc, lent, arret].map((f) => R.mesurerRaccords(f)));
  essai('trois plans bien montés : les coupes à leur place, rien à regarder', a.ok && a.plans === 3 && pres(a.coupes[0], 1.5) && pres(a.coupes[1], 85 / 30) && a.attention.length === 0, a);
  essai('un éclair blanc de deux images (une transition voulue) n’est pas une image oubliée', b.ok && b.parasites.length === 0 && b.eclairs.length === 0, b);
  essai('un plan presque immobile n’est pas dit saccadé', c.ok && c.plans === 1 && c.attention.length === 0, c);
  essai('un geste qui s’arrête une seconde puis repart n’est pas une cadence trop basse', d.ok && d.cadences.length === 0 && d.parasites.length === 0, d);
  essai('le bilan se lit en clair', R.direRaccords(a).join(' ').includes('3 plans') && R.direRaccords(a).join(' ').includes('Aucune image oubliée'), R.direRaccords(a));
}

console.log('Les images oubliées');
const [reste, etrangere, noir, rapide, a60] = await Promise.all([
  film('reste', suite([[1, 40], [7, 1], [2, 40]])),
  film('etrangere', [...suite([[1, 40]]), ...suite([[7, 2]]), ...suite([[1, 40, 1.4]])]),
  film('noir', suite([[1, 40], [uni(0), 2], [2, 40]])),
  film('rapide', suite([[1, 40], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [2, 40]])),
  film('a60', suite([[1, 70], [7, 3], [2, 70]], 60, 80), null, 60),
]);
{
  const dossier = path.join(tmp, 'planches');
  const [a, b, c, d, e] = await Promise.all([R.mesurerRaccords(reste, {dossier}), R.mesurerRaccords(etrangere), R.mesurerRaccords(noir), R.mesurerRaccords(rapide), R.mesurerRaccords(a60)]);
  essai('une image d’un autre rush entre deux plans', a.parasites.length === 1 && a.parasites[0].genre === 'reste' && a.parasites[0].images === 1 && pres(a.parasites[0].t, 40 / 30), a);
  essai('la planche montre la coupe en cause', !!a.planche && fs.readFileSync(a.planche).readUInt16BE(0) === 0xffd8, a.planche);
  essai('deux images étrangères au milieu d’un plan', b.parasites.length === 1 && b.parasites[0].genre === 'etrangere' && b.parasites[0].images === 2, b);
  essai('deux images noires entre deux plans', c.parasites.length === 1 && c.parasites[0].genre === 'noir' && c.parasites[0].images === 2 && /trou/.test(c.attention[0]), c);
  essai('sept plans de deux images : dits une seule fois, comme un effet', d.rapides.length === 1 && d.rapides[0].plans === 7 && d.parasites.length === 0, d);
  essai('à 60 images par seconde aussi', e.parasites.length === 1 && e.parasites[0].images === 3 && pres(e.parasites[0].t, 70 / 60), e);
}

console.log('Les transitions voulues');
{
  // un volet en quatre images, un fondu en trois, une déchirure à bord blanc : des mélanges des deux plans, jamais un oubli
  const mele = (a, b, k, n, genre) => {
    const x = Buffer.from(a);
    for (let y = 0; y < H; y++) for (let p = 0; p < L; p++) {
      const bord = L * (k + 1) / (n + 1) + 9 * Math.sin(y / 5), o = (y * L + p) * 3, u = (k + 1) / (n + 1);
      for (let c = 0; c < 3; c++) x[o + c] = genre === 'fondu' ? a[o + c] * (1 - u) + b[o + c] * u : genre === 'dechire' && Math.abs(p - bord) < 9 ? 250 : p < bord ? b[o + c] : a[o + c];
    }
    return x;
  };
  const passer = (genre, n) => { const d = Array.from({length: n}, (_, k) => mele(dessiner(1, (40 + k) / 30), dessiner(2, k / 30), k, n, genre)); return [...suite([[1, 40]]), ...d, ...suite([[2, 40, n / 30]])]; };
  const f = await Promise.all([film('volet', passer('volet', 4)), film('volet1', passer('volet', 1)), film('fondu3', passer('fondu', 3)), film('fondu1', passer('fondu', 1)), film('dechire', passer('dechire', 3)), film('dechire1', passer('dechire', 1))]);
  const l = await Promise.all(f.map((x) => R.mesurerRaccords(x)));
  essai('un volet, un fondu ou une déchirure d’une à quatre images ne sont pas des images oubliées', l.every((x) => x.ok && x.parasites.length === 0 && x.rapides.length === 0), l.map((x) => x.parasites));
  essai('une transition ne compte que pour une coupe (un fondu doux, pour aucune)', l.every((x, i) => x.coupes.length === (i === 2 ? 0 : 1)), l.map((x) => x.coupes));
  // un métro qui passe : tout bouge, la lumière change par endroits, mais l'image entière ne clignote pas
  const metro = await R.mesurerRaccords(await film('metro', Array.from({length: 60}, (_, i) => { const x = Buffer.alloc(L * H * 3, 40); for (let y = 0; y < H; y++) for (let p = 0; p < L; p++) if (Math.floor((p + i * 40) / 32) % 2) x.fill(230, (y * L + p) * 3, (y * L + p) * 3 + 3); return x; })));
  essai('des fenêtres claires qui défilent ne sont pas des éclairs', metro.ok && metro.eclairs.length === 0, metro);
}

console.log('Le mouvement qui saccade');
{
  const repete = (source, n, sur) => Array.from({length: n}, (_, i) => dessiner(1, Math.floor(i * source / sur + 1e-6) / source, 70));
  const [v24, v25, v12, v60, deux] = await Promise.all([film('v24', repete(24, 90, 30)), film('v25', repete(25, 90, 30)), film('v12', repete(12, 60, 24), null, 24), film('v60', repete(30, 140, 60), null, 60),
    film('deux', [...suite([[2, 60]]), ...repete(24, 90, 30)])]);
  const [a, b, c, d, e] = await Promise.all([v24, v25, v12, v60, deux].map((f) => R.mesurerRaccords(f)));
  essai('un rush en 24 dans une vidéo à 30', a.cadences.length === 1 && a.cadences[0].ips === 24 && a.cadences[0].sur === 30, a);
  essai('un rush en 25 dans une vidéo à 30', b.cadences.length === 1 && b.cadences[0].ips === 25, b);
  essai('un dessin animé « par deux » en 24 : 12 images, et le message le dit', c.cadences.length === 1 && c.cadences[0].ips === 12 && /par deux/.test(c.attention[0]), c);
  essai('un rush en 30 dans une vidéo à 60', d.cadences.length === 1 && d.cadences[0].ips === 30 && d.cadences[0].sur === 60, d);
  essai('seul le plan en cause est montré, pas son voisin', e.plans === 2 && e.cadences.length === 1 && pres(e.cadences[0].de, 2, 0.05), e);
  // vu dans un vrai film : un plan qui démarre au ralenti, sans images calculées, puis repart à sa vitesse
  const enRoute = [...Array.from({length: 60}, (_, i) => i / 30), ...Array.from({length: 18}, (_, i) => 2 + Math.floor(i / 2) / 30), ...Array.from({length: 132}, (_, i) => 2.3 + i / 30)].map((t) => dessiner(1, t, 70));
  const [vBout, vTout] = await Promise.all([film('bout', enRoute), film('tout', [1, 2, 3].flatMap((n) => Array.from({length: 45}, (_, i) => dessiner(n, Math.floor(i * 0.8 + 1e-6) / 24, 70))))]);
  const [g, h] = await Promise.all([vBout, vTout].map((f) => R.mesurerRaccords(f)));
  essai('un ralenti d’une demi-seconde dans un plan de sept secondes : son endroit et sa vraie cadence', g.cadences.length === 1 && pres(g.cadences[0].de, 2, 0.08) && pres(g.cadences[0].a, 2.6, 0.08) && g.cadences[0].ips === 15, g);
  essai('tout un film en 24 dans une vidéo à 30 : trois plans, un seul passage, une seule phrase', h.plans === 3 && h.cadences.length === 1 && h.cadences[0].ips === 24 && h.cadences[0].de < 0.1 && pres(h.cadences[0].a, 4.5, 0.05) && h.attention.length === 1 && /24 vraies images par seconde/.test(h.attention[0]), h);
}

console.log('Les éclairs');
{
  const clignote = (periode, n) => Array.from({length: n}, (_, i) => (Math.floor(i / periode) % 2 ? uni(235) : uni(20)));
  const [vite, doux] = await Promise.all([film('vite', [...suite([[1, 30]]), ...clignote(3, 45), ...suite([[2, 30]])]), film('doux', [...suite([[1, 30]]), ...clignote(9, 54), ...suite([[2, 30]])])]);
  const [a, b] = await Promise.all([vite, doux].map((f) => R.mesurerRaccords(f)));
  essai('cinq éclairs par seconde sont signalés', a.eclairs.length === 1 && a.eclairs[0].de >= 0.8 && a.eclairs[0].a <= 2.7 && /photosensible/.test(a.attention.join(' ')), a);
  essai('un clignotement lent (moins de deux par seconde) ne l’est pas', b.eclairs.length === 0, b);
}

console.log('Le son aux coupes');
{
  const plans = suite([[1, 45], [2, 45], [3, 45], [4, 45]]), D4 = 1.5;
  const quatre = [voix(1, D4), voix(2, D4, {f0: 170}), voix(3, D4, {f0: 110}), voix(4, D4, {f0: 150})];
  // l'onde saute vraiment aux coupes : chaque morceau commence et finit loin de zéro
  const franc = boutABout(quatre);
  for (const [k, c] of [[1, 0.16], [2, -0.2], [3, 0.14]]) for (let i = 0; i < 900; i++) franc[Math.round(k * D4 * HZ) + i] += c * (1 - i / 900) ** 2;
  const fondu = boutABout(quatre, 0.025);
  const musique = Float32Array.from({length: Math.round(6 * HZ)}, (_, i) => { const t = i / HZ, b = t % 0.5; return 0.16 * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 277 * t) + Math.sin(2 * Math.PI * 330 * t)) * Math.exp(-b * 2.2) * Math.min(1, b / 0.004) / 1.6; });
  const r = hasard(9), coups = Float32Array.from({length: Math.round(6 * HZ)}, (_, i) => { const t = (i / HZ) % 0.5; return 0.5 * (r() * 2 - 1) * Math.exp(-t * 45); });
  const troue = boutABout(quatre, 0.004);
  for (const k of [1, 3]) { const c = Math.round(k * D4 * HZ); for (let i = -900; i < 1100; i++) troue[c + i] *= Math.min(1, Math.min(Math.abs(i + 900), Math.abs(i - 1100)) / 120) < 1 ? 0.2 : 0; }
  const silences = boutABout(quatre.map((x) => x.map((v, i) => v * Math.min(1, i / 9000, (x.length - i) / 9000))));
  const f = await Promise.all([film('franc', plans, franc), film('fondu', plans, fondu), film('musique', plans, melanger(musique, coups)), film('troue', plans, troue), film('silences', plans, silences), film('sous-musique', plans, melanger(franc, musique.map((v) => v * 0.35)))]);
  const [a, b, c, d, e, g] = await Promise.all(f.map((x) => R.mesurerRaccords(x)));
  essai('l’onde qui saute à trois coupes : trois claquements, à leur instant', a.claquements.length === 3 && a.claquements.every((x, i) => pres(x.t, (i + 1) * D4)), a.claquements);
  essai('les mêmes sons avec 25 ms de fondu : plus aucun claquement', b.claquements.length === 0 && b.trous.length === 0, b);
  essai('une percussion posée pile sur la coupe n’est pas un claquement', c.claquements.length === 0, c.claquements);
  essai('un trou de quarante millisecondes à deux coupes sur trois', d.trous.length === 2 && pres(d.trous[0].t, D4) && pres(d.trous[1].t, 3 * D4) && d.trous.every((x) => x.ms >= 25 && x.ms <= 60), d);
  essai('une pause naturelle entre deux phrases n’est pas un trou', e.trous.length === 0 && e.claquements.length === 0, e);
  essai('un claquement s’entend encore sous une musique', g.claquements.length >= 2, g.claquements);
  const muet = await R.mesurerRaccords(f[0], {son: false});
  essai('sans le son, les coupes sont lues quand même', muet.ok && muet.coupes.length === 3 && muet.claquements.length === 0, muet);
}

console.log('Dit à la personne, parmi les contrôles d’une livraison');
{
  const vide = {ok: true, plans: 4, coupes: [1, 2, 3], parasites: [], rapides: [], cadences: [], eclairs: [], claquements: [], trous: [], son_lu: true, attention: []};
  const bon = R.controleRaccords(vide), muet = R.controleRaccords({...vide, plans: 1, son_lu: false});
  essai('rien à signaler : une ligne, qui ne parle du son que s’il a été relu', bon.ok && bon.t === 'Raccords : 4 plans, ni image oubliée, ni saccade, ni claquement' && muet.ok && muet.t === 'Raccords : ni image oubliée, ni saccade', [bon, muet]);
  const mal = R.controleRaccords({...vide, cadences: [{de: 70.2, a: 72.7, ips: 24, sur: 30}], parasites: [{t: 12.4, images: 1, genre: 'reste'}, {t: 3, images: 2, genre: 'noir'}], claquements: [{t: 80}]});
  essai('des défauts : dans l’ordre du film, sans nom de commande', !mal.ok && mal.t === 'Raccords : 4 points à regarder' && mal.d === 'À 3 s, un trou noir (2 images) · À 12,4 s, un bout de plan oublié (1 image) · De 1 min 10,2 s à 1 min 12,7 s, le mouvement saccade (24 images par seconde dans une vidéo à 30) …' && !/derush-/.test(mal.d), mal);
  const long = await R.mesurerRaccords(propre, {dureeMax: 2});
  essai('un film trop long n’est pas relu, et rien n’est affiché', !long.ok && /plus de/.test(long.pourquoi) && R.controleRaccords(long) === null && R.controleRaccords(null) === null, long);
  const vrai = R.controleRaccords(await R.mesurerRaccords(noir));
  essai('sur un vrai fichier : le trou noir, à son instant', !vrai.ok && /^À 1,3 s, un trou noir \(2 images\)$/.test(vrai.d), vrai);
}

console.log('Les refus et la commande');
{
  const texte = path.join(tmp, 'pas-une-video.mp4');
  fs.writeFileSync(texte, 'bonjour');
  const a = await R.mesurerRaccords(texte), b = await R.mesurerRaccords(path.join(tmp, 'absent.mp4'));
  essai('un fichier illisible ou absent : une phrase, jamais une erreur', a.ok === false && b.ok === false && /pas mesurés/.test(R.direRaccords(a)[0]), [a, b]);
  const c = spawnSync(process.execPath, [path.join(D, 'outils', 'derush-controle.mjs'), noir, '--sans-rythme', '--sans-voix', '--sortie', path.join(tmp, 'controle')], {encoding: 'utf8', cwd: tmp, timeout: 180e3});
  let j = null;
  try { j = JSON.parse(c.stdout); } catch { /* dit plus bas */ }
  essai('derush-controle montre l’image noire et sa planche', !!j && j.a_regarder.some((x) => /images noires entre deux plans/.test(x)) && j.raccords?.plans === 2 && fs.existsSync(j.raccords.planche ?? ''), j ?? {code: c.status, err: c.stderr.slice(-300), out: c.stdout.slice(0, 300)});
}

console.log(`\n${ok} essais réussis sur ${ok + ko}`);
if (!ko) await effacer(tmp); else console.log(`Dossier d’essai gardé : ${tmp}`);
process.exit(ko ? 1 : 0);
