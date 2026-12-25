// Dérush — les bruitages d'une animation : un saut, un choc, une cloche, posés à l'image près sur le geste qui les fait.
//
// Une liste de gestes ([{t: 1.2, son: 'choc', force: 0.8}]) devient une piste de son. Elle vient d'une toile
// (window.toile.sons, que derush-toile rendre mêle tout seul à la vidéo) ou d'un fichier (derush-musique bruiter).
//   - le son d'un choc tombe une image après le contact : c'est là que l'œil l'attend ; jamais avant ;
//   - la musique se creuse sous les chocs (8 dB) et revient en deux dixièmes de seconde ;
//   - le tout sort à −14 LUFS avec une musique, crête à −1,5 dB, le niveau des réseaux.
//
// 23 de ces sons viennent du moteur de huashu-motion (MIT, lib/musique/, repris tel quel) ; les autres sont écrits ici avec ses
// outils. Tous sont calculés, aucun n'est enregistré : pour un vrai bruit de rue ou de porte, il y a real-sfx.
import path from 'node:path';
import {charger, decoder, ecrireWav} from './musique.mjs';

export const DUREE_MAX_S = 600;
export const SONS_MAX = 2000;
/** De combien la musique s'efface sous un choc franc, et en combien de temps elle revient. */
export const CREUX = {db: 8, revient: 0.2};
const FREQ = 48000;
const arrondi = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;

/**
 * Les bruitages. `de` : le nom du son dans le moteur ; sinon `faire(o, r, key, D)` l'écrit avec ses outils (D : dsp.js). `choc` : la
 * musique se creuse dessous. `varie` : deux fois de suite, jamais tout à fait pareil (des pas, des petits chocs).
 */
export const BRUITAGES = {
  // ——— un corps, un objet ———
  pas: {famille: 'corps et objets', pour: 'un pas, un pied qui se pose', varie: true, faire: (o, r, k, D) => D.peakTo(D.mix([D.glide(150 * o.pitch, 72, 0.09, 0.022)], [D.decay(D.biquad(D.noise(0.05, r), 'bp', 1500 * o.pitch, 0.9), 0.009), 0.55], [D.decay(D.biquad(D.noise(0.07, r), 'lp', 500), 0.02), 0.5]), 0.42)},
  chute: {famille: 'corps et objets', pour: 'un corps ou un objet qui retombe', de: 'thud', choc: true, varie: true},
  choc: {famille: 'corps et objets', pour: 'un grand choc, un titre qui frappe (une ou deux fois par film)', de: 'impact', choc: true},
  coup: {famille: 'corps et objets', pour: 'un coup sec, une coupe franche', de: 'hit', choc: true},
  ecrase: {famille: 'corps et objets', pour: 'un corps mou qui s’écrase', choc: true, faire: (o, r, k, D) => D.peakTo(D.mix([D.glide(310 * o.pitch, 88, 0.17, 0.07, 0.004)], [D.shape(D.biquad(D.noise(0.16, r), 'bp', (u) => 1500 - 1050 * u, 2.2), (u) => Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.08)) * (1 - u)), 1.1], [D.decay(D.biquad(D.noise(0.03, r), 'lp', 800), 0.012), 0.5]), 0.55)},
  bois: {famille: 'corps et objets', pour: 'du bois sur du bois, un objet posé sur une table', varie: true, faire: (o, r, k, D) => D.peakTo(D.mix([D.partials(420 * o.pitch, 0.22, [[1, 1, 0.032], [2.42, 0.62, 0.018], [4.1, 0.34, 0.009], [6.3, 0.16, 0.005]], 0.0006)], [D.glide(170 * o.pitch, 105, 0.12, 0.03), 0.7], [D.decay(D.biquad(D.noise(0.02, r), 'bp', 2600, 1), 0.004), 0.4]), 0.55)},
  verre: {famille: 'corps et objets', pour: 'un verre qu’on touche, un tintement', varie: true, faire: (o, r, k, D) => D.peakTo(D.mix([D.partials(1880 * o.pitch, 1.1, [[1, 1, 0.34], [2.32, 0.55, 0.2], [4.25, 0.34, 0.1], [6.63, 0.18, 0.05]], 0.0008)], [D.decay(D.biquad(D.noise(0.01, r), 'hp', 5200), 0.002), 0.35]), 0.38)},
  goutte: {famille: 'corps et objets', pour: 'une goutte, une bulle', varie: true, faire: (o, r, k, D) => D.peakTo(D.mix([D.glide(460 * o.pitch, 1500 * o.pitch, 0.075, 0.032, 0.004)], [D.glide(760 * o.pitch, 1900 * o.pitch, 0.05, 0.016, 0.003), 0.45, 0.075]), 0.42)},
  papier: {famille: 'corps et objets', pour: 'une feuille, une photo plaquée', de: 'paper', varie: true},
  tampon: {famille: 'corps et objets', pour: 'un tampon qui s’abat', de: 'stamp', choc: true},
  trait: {famille: 'corps et objets', pour: 'un pinceau, un feutre qui trace (duree)', de: 'draw', duree: true},
  // ——— l'air, l'élan ———
  passage: {famille: 'air et élan', pour: 'quelque chose passe ; le plus fort tombe à t (duree)', de: 'whoosh', duree: true},
  fouet: {famille: 'air et élan', pour: 'un passage très vif', de: 'whip', duree: true},
  ressort: {famille: 'air et élan', pour: 'un ressort, un saut comique', de: 'boing'},
  sifflet: {famille: 'air et élan', pour: 'un sifflet à coulisse qui descend : une chute comique (duree)', de: 'slide', duree: true},
  montee: {famille: 'air et élan', pour: 'une montée qui aboutit à t (duree)', de: 'riser', duree: true},
  envers: {famille: 'air et élan', pour: 'une cymbale à l’envers qui aboutit à t (duree)', de: 'reverse', duree: true},
  grave: {famille: 'air et élan', pour: 'une basse qui tombe sous une grande révélation (duree)', de: 'subdrop', duree: true, choc: true},
  // ——— les cloches, la magie ———
  cloche: {famille: 'cloches et magie', pour: 'c’est juste, c’est fait (note 1 à 7)', de: 'ding', note: true},
  carillon: {famille: 'cloches et magie', pour: 'deux cloches qui montent : une révélation, la fin', de: 'chime'},
  etincelles: {famille: 'cloches et magie', pour: 'des paillettes, une étoile qui brille', de: 'sparkle'},
  grelot: {famille: 'cloches et magie', pour: 'un grelot de traîneau', varie: true, faire: (o, r, k, D) => D.peakTo(D.mix(...[0, 0.021, 0.055, 0.083].map((at, i) => [D.partials((2650 + 520 * r()) * o.pitch, 0.4, [[1, 1, 0.09], [1.47, 0.7, 0.07], [2.09, 0.5, 0.05], [2.76, 0.35, 0.03]], 0.001), [1, 0.5, 0.7, 0.35][i], at])), 0.3)},
  // ——— l'écran, les petits gestes ———
  apparition: {famille: 'écran et petits gestes', pour: 'un petit élément apparaît (note 1 à 7)', de: 'pop', note: true},
  tic: {famille: 'écran et petits gestes', pour: 'un tout petit repère : une ligne, une barre', de: 'tick', varie: true},
  clic: {famille: 'écran et petits gestes', pour: 'un clic', de: 'click', varie: true},
  interrupteur: {famille: 'écran et petits gestes', pour: 'une lampe qu’on allume ou qu’on éteint', faire: (o, r, k, D) => D.peakTo(D.mix([D.decay(D.biquad(D.noise(0.02, r), 'bp', 1900 * o.pitch, 1.4), 0.004)], [D.glide(240 * o.pitch, 120, 0.05, 0.012), 0.7], [D.decay(D.biquad(D.noise(0.02, r), 'bp', 3100 * o.pitch, 1.6), 0.003), 0.7, 0.032]), 0.5)},
  clavier: {famille: 'écran et petits gestes', pour: 'on tape au clavier (duree)', de: 'type', duree: true},
  compteur: {famille: 'écran et petits gestes', pour: 'un nombre qui monte, puis ralentit (duree)', de: 'count', duree: true},
  photo: {famille: 'écran et petits gestes', pour: 'un appareil photo', de: 'shutter'},
  parasite: {famille: 'écran et petits gestes', pour: 'une coupure numérique (duree)', de: 'glitch', duree: true},
};

const sansAccent = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** Le nom le plus proche d'un nom inconnu, pour le proposer : d'abord celui du moteur d'origine (« whoosh » : passage). */
function proche(nom) {
  const origine = Object.keys(BRUITAGES).find((n) => BRUITAGES[n].de === nom);
  if (origine) return origine;
  const distance = (a, b) => { let l = Array.from({length: b.length + 1}, (_, i) => i); for (let i = 1; i <= a.length; i++) { const m = [i]; for (let j = 1; j <= b.length; j++) m[j] = Math.min(m[j - 1] + 1, l[j] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = m; } return l[b.length]; };
  // à égalité, le même début compte : « choque » veut dire « choc », pas « chute »
  const debut = (a, b) => { let k = 0; while (k < a.length && a[k] === b[k]) k++; return k; };
  const [mieux, d] = Object.keys(BRUITAGES).map((n) => [n, n.startsWith(nom.slice(0, 4)) ? 1 : distance(nom, n)]).sort((a, b) => (a[1] - debut(nom, a[0]) / 2) - (b[1] - debut(nom, b[0]) / 2))[0];
  return d <= Math.min(3, Math.floor(nom.length / 2)) ? mieux : null;
}

/**
 * Relit la liste des gestes : chacun a un temps et un son connus. Rend {sons, attention}. Un geste mal écrit arrête tout, avec son
 * numéro ; un geste hors du film est écarté et dit.
 */
export function lireSons(liste, {duree = Infinity} = {}) {
  if (typeof liste === 'string') { try { liste = JSON.parse(liste); } catch (e) { throw new Error(`La liste des bruitages n’est pas du JSON lisible (${e.message}).`); } }
  if (liste && !Array.isArray(liste) && Array.isArray(liste.sons)) liste = liste.sons;
  if (!Array.isArray(liste)) throw new Error('Les bruitages sont une liste : [{"t": 1.2, "son": "choc", "force": 0.8}, …].');
  if (liste.length > SONS_MAX) throw new Error(`${liste.length} bruitages : ${SONS_MAX} au plus.`);
  const sons = [], attention = [], dehors = [];
  liste.forEach((e, i) => {
    const ou = `Bruitage n° ${i + 1}`;
    if (!e || typeof e !== 'object') throw new Error(`${ou} : il faut un objet {t, son}.`);
    const son = sansAccent(e.son);
    if (!Object.hasOwn(BRUITAGES, son)) { const p = proche(son); throw new Error(`${ou} : le son « ${String(e.son).slice(0, 40)} » n’existe pas.${p ? ` Tu voulais « ${p} » ?` : ''} Les sons : ${Object.keys(BRUITAGES).join(', ')}.`); }
    const nombre = (champ, defaut, min, max) => { if (e[champ] == null) return defaut; const n = Number(e[champ]); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${ou} (${son}) : « ${champ} » attend un nombre de ${min} à ${max} (reçu : ${e[champ]}).`); return n; };
    const t = Number(e.t);
    if (!Number.isFinite(t)) throw new Error(`${ou} (${son}) : il manque « t », le moment du geste en secondes.`);
    if (t < 0 || t >= duree) { dehors.push(`${son} à ${arrondi(t)} s`); return; }
    sons.push({t, son, force: nombre('force', 0.7, 0, 1.5), cote: nombre('cote', 0, -1, 1), hauteur: nombre('hauteur', 1, 0.25, 4), duree: nombre('duree', null, 0.02, 30), note: nombre('note', null, 1, 14)});
  });
  if (dehors.length) attention.push(`Hors du film, pas posé : ${dehors.slice(0, 6).join(', ')}${dehors.length > 6 ? `, et ${dehors.length - 6} autres` : ''}.`);
  sons.sort((a, b) => a.t - b.t);
  return {sons, attention};
}

/** Une piste pliée sur elle-même : ce qui résonne après la fin d'une boucle est entendu à son début. */
function plier(piste, n) {
  for (const c of [piste.L, piste.R]) for (let i = n; i < c.length; i++) c[(i - n) % n] += c[i];
}

/**
 * La piste des bruitages, sans musique : {piste, places: [{t, son, entendu}]}. `decalage` : une image, le temps que l'œil voie le
 * contact. `boucle` : les queues des derniers sons s'entendent au début.
 */
export async function pisteBruitages(sons, {duree, fps = 30, boucle = false, graine = 1, piece = 0.09} = {}) {
  const {S, P, D} = await avecOutils();
  const n = Math.round(duree * FREQ), queue = boucle ? Math.min(3, duree) : 0;
  const piste = new S.Track(duree + queue), decalage = 1 / fps, places = [];
  const key = (degre, octave) => D.mtof(P.deg({root: 60, scale: 'major'}, Math.round(degre) - 1, octave - 4));
  const vus = new Map();
  for (const e of sons) {
    const b = BRUITAGES[e.son], fois = vus.get(e.son) ?? 0;
    vus.set(e.son, fois + 1);
    const r = S.rng(`${e.son}:${fois}:${graine}`);
    // deux pas ne sonnent jamais pareil : un rien plus haut, un rien plus fort
    const vari = b.varie ? 1 + 0.07 * (r() - 0.5) : 1, fort = b.varie ? 10 ** ((r() - 0.5) * 2 / 20) : 1;
    const o = {pitch: e.hauteur * vari, ...(e.duree != null ? {dur: e.duree} : {}), ...(e.note != null ? {note: e.note} : {})};
    let s = b.faire ? b.faire(o, r, key, D) : S.SFX[b.de].fn(o, r, key);
    if (s instanceof Float32Array) s = {sig: s, lead: 0};
    const ici = e.t + decalage, debut = ici - s.lead, g = e.force * fort;
    if (Array.isArray(s.sig)) { const c = Math.max(-1, Math.min(1, e.cote)); piste.add(s.sig[0], debut, g * Math.min(1, 1 - c), -1); piste.add(s.sig[1], debut, g * Math.min(1, 1 + c), 1); }
    else piste.add(s.sig, debut, g, Math.max(-0.95, Math.min(0.95, e.cote)));
    places.push({t: arrondi(e.t, 3), son: e.son, entendu: arrondi(ici, 3)});
  }
  if (sons.length && piece) D.reverb(piste.L, piste.R, piece, 1);        // une même petite pièce pour tous : ils vivent ensemble
  if (boucle) { plier(piste, n); piste.L = piste.L.slice(0, n); piste.R = piste.R.slice(0, n); piste.n = n; }
  return {piste, places};
}

let outils = null;
async function avecOutils() {
  const {S, P} = await charger();
  outils ??= await import('./musique/dsp.js');
  return {S, P, D: outils};
}

/** Le creux de la musique sous les chocs : un gain par échantillon, qui tombe juste avant le choc et remonte aussitôt. */
export function creuxMusique(sons, n, {fps = 30, boucle = false} = {}) {
  const g = new Float32Array(n).fill(1);
  const avant = Math.round(0.012 * FREQ), tenu = Math.round(0.05 * FREQ), revient = Math.round(CREUX.revient * FREQ);
  for (const e of sons) {
    if (!BRUITAGES[e.son].choc || e.force < 0.3) continue;
    const bas = 10 ** (-CREUX.db * Math.min(1, e.force / 0.8) / 20), c = Math.round((e.t + 1 / fps) * FREQ);
    for (let i = -avant; i < tenu + revient; i++) {
      let k = c + i;
      if (k < 0 || k >= n) { if (!boucle) continue; k = ((k % n) + n) % n; }
      const u = i < 0 ? 1 - (i + avant) / avant : i < tenu ? 0 : (i - tenu) / revient;
      const v = bas + (1 - bas) * (u * u * (3 - 2 * u));
      if (v < g[k]) g[k] = v;
    }
  }
  return g;
}

/**
 * Fabrique le son d'un film muet : les bruitages, seuls ou avec une musique. Écrit un WAV (48 kHz, stéréo).
 *   musique  un morceau : posé à −18 LUFS, creusé sous les chocs ; le tout sort à −14 LUFS
 *   son      un mixage déjà fini (une voix, sa musique) : son niveau ne change pas, les bruitages se posent dessus, plus discrets
 */
export async function bruiter(liste, {sortie, duree, fps = 30, musique = null, son = null, boucle = false, graine = 1} = {}) {
  const d = Number(duree);
  if (!Number.isFinite(d) || d <= 0 || d > DUREE_MAX_S) throw new Error(`Il manque la durée du film, de 0 à ${DUREE_MAX_S} s (--duree secondes).`);
  if (musique && son) throw new Error('Une musique ou un son déjà mixé, pas les deux : derush-son mixer réunit d’abord la voix et la musique.');
  const images = Math.round(Math.min(120, Math.max(1, Number(fps) || 30)));
  const {sons, attention} = lireSons(liste, {duree: d});
  const {S, D} = await avecOutils();
  const t0 = Date.now(), n = Math.round(d * FREQ);
  const {piste, places} = await pisteBruitages(sons, {duree: d, fps: images, boucle, graine});
  const sort = new S.Track(d);
  const lit = musique ?? son;
  let info = null;
  if (lit) {
    const m = await decoder(lit, {duree: d});
    const court = m.L.length < n - FREQ * 0.05;
    const niveau = S.loudness(m.L, m.R);
    const k = musique && Number.isFinite(niveau) ? 10 ** ((-18 - niveau) / 20) : 1;
    const creux = musique ? creuxMusique(sons, n, {fps: images, boucle}) : null;
    // une musique plus longue que le film ne s'arrête pas net : elle s'éteint (sauf dans une boucle, qui doit se raccorder)
    const fondu = musique && !boucle ? Math.min(1, d * 0.12) : 0;
    for (let i = 0; i < Math.min(n, m.L.length); i++) {
      const f = k * (creux ? creux[i] : 1) * (fondu ? Math.min(1, (d - i / FREQ) / fondu) : 1);
      sort.L[i] = m.L[i] * f; sort.R[i] = m.R[i] * f;
    }
    if (court) attention.push(`${musique ? 'La musique' : 'Le son'} dure ${arrondi(m.L.length / FREQ, 1)} s et le film ${arrondi(d, 1)} s : la fin n’a que les bruitages${musique ? ' (derush-musique ajuster la met à la bonne durée)' : ''}.`);
    info = {fichier: path.basename(lit), volume_d_origine_lufs: arrondi(niveau, 1)};
  }
  const g = 10 ** ((son ? -6 : -2) / 20);
  for (let i = 0; i < n; i++) { sort.L[i] += piste.L[i] * g; sort.R[i] += piste.R[i] * g; }
  if (!son) { sort.L = D.biquad(sort.L, 'hp', 30); sort.R = D.biquad(sort.R, 'hp', 30); }
  const avant = S.loudness(sort.L, sort.R);
  if (!son && Number.isFinite(avant)) {
    // seuls, les bruitages laissent des silences : on ne les pousse pas au niveau d'une musique
    let gain = 10 ** (((musique ? -14 : -16) - avant) / 20);
    if (!musique) { let c = 0; for (let i = 0; i < n; i++) c = Math.max(c, Math.abs(sort.L[i]), Math.abs(sort.R[i])); gain = Math.min(gain, 10 ** (-3 / 20) / Math.max(c, 1e-6)); }
    sort.scale(gain);
  }
  // la toute fin, sans claquement : un son qui résonne encore s'éteint dans les derniers centièmes
  if (!boucle) for (let i = 0; i < Math.min(n, 0.03 * FREQ); i++) { const f = i / (0.03 * FREQ); sort.L[n - 1 - i] *= f; sort.R[n - 1 - i] *= f; }
  S.limit(sort, 10 ** (-1.5 / 20));
  let crete = 0;
  for (let i = 0; i < n; i++) crete = Math.max(crete, Math.abs(sort.L[i]), Math.abs(sort.R[i]));
  if (sortie) ecrireWav(sortie, S.toWav(sort));
  const compte = {};
  for (const e of sons) compte[e.son] = (compte[e.son] ?? 0) + 1;
  return {ok: true, ...(sortie ? {fichier: sortie} : {}), duree_s: arrondi(d), bruitages: sons.length, sons: compte, places,
    volume_lufs: arrondi(S.loudness(sort.L, sort.R), 1), crete_db: arrondi(20 * Math.log10(Math.max(crete, 1e-9)), 1),
    ...(info ? {[musique ? 'musique' : 'son']: info} : {}), calcules: 'des sons calculés, pas enregistrés',
    calcul_s: arrondi((Date.now() - t0) / 1000, 1), ...(attention.length ? {attention} : {})};
}

/**
 * Le son d'une vidéo finie tombe-t-il où il a été posé ? Compare la vidéo à la piste écrite, sur ses secondes les plus fortes, et rend
 * {ecart_ms} : positif, le son de la vidéo est en retard. null quand il n'y a rien à comparer.
 */
export async function mesurerCalage(video, piste, {cherche = 0.08, passage = 5} = {}) {
  const [a, b] = await Promise.all([decoder(video), decoder(piste)]);
  const PAS = 4, f = FREQ / PAS;
  const reduire = (s) => { const n = Math.floor(s.L.length / PAS), o = new Float32Array(n); for (let i = 0; i < n; i++) { let x = 0; for (let k = 0; k < PAS; k++) x += s.L[i * PAS + k] + s.R[i * PAS + k]; o[i] = x; } return o; };
  const A = reduire(a), B = reduire(b), large = Math.min(B.length, Math.round(passage * f)), marge = Math.round(cherche * f);
  // les secondes qui ont le plus d'énergie
  let somme = 0, mieux = -1, de = 0;
  for (let i = 0; i < B.length; i++) { somme += B[i] * B[i]; if (i >= large) somme -= B[i - large] * B[i - large]; if (i >= large - 1 && somme > mieux) { mieux = somme; de = i - large + 1; } }
  if (!(mieux > 1e-6)) return null;
  let fort = -Infinity, ou = 0, eA = 0;
  for (let k = -marge; k <= marge; k++) {
    let s = 0;
    for (let i = 0; i < large; i++) { const j = de + i + k; if (j >= 0 && j < A.length) s += A[j] * B[de + i]; }
    if (s > fort) { fort = s; ou = k; }
  }
  for (let i = 0; i < large; i++) { const j = de + i + ou; if (j >= 0 && j < A.length) eA += A[j] * A[j]; }
  return {ecart_ms: arrondi(ou / f * 1000, 1), ressemblance: arrondi(fort / Math.sqrt(Math.max(eA * mieux, 1e-12)), 3)};
}

/** La liste des bruitages, rangée par famille, telle que « derush-musique bruitages » la montre. */
export function direBruitages() {
  const l = [`Les bruitages (${Object.keys(BRUITAGES).length}), calculés sur l’ordinateur :`];
  for (const f of new Set(Object.values(BRUITAGES).map((b) => b.famille))) {
    l.push(`  ${f}`);
    for (const [nom, b] of Object.entries(BRUITAGES)) if (b.famille === f) l.push(`    ${nom.padEnd(13)} ${b.pour}${b.choc ? ' · la musique se creuse dessous' : ''}`);
  }
  l.push('', 'Un geste : {"t": 1.2, "son": "choc", "force": 0.8, "cote": -0.3, "hauteur": 1, "duree": 0.5, "note": 5}');
  l.push('  t : le moment du contact (secondes) · force 0 à 1 · cote −1 (gauche) à 1 (droite) · hauteur 2 = une octave plus haut');
  l.push('Peu de sons, et justes : un par geste qui compte, deux pour un grand choc (chute et grave). Pas de son sur ce qui ne bouge pas.');
  return l.join('\n');
}
