// Dérush — les raccords d'une vidéo finie. Une planche montre une image par seconde, une table de montage dit ce qui
// était prévu : ni l'une ni l'autre ne voit l'image oubliée entre deux plans, ni n'entend le claquement d'une coupe. Ici,
// le fichier livré est relu image par image et, à chaque coupe, échantillon par échantillon :
//   - les images oubliées : un bout de plan d'une à trois images entre deux plans, une image noire qui fait un trou, une
//     image étrangère au milieu d'un plan. Une transition (un volet, une page qui tourne, un fondu) n'en est pas une :
//     chacune de ses images est un mélange de celle d'avant et de celle d'après, une image oubliée n'a rien à voir ;
//   - le mouvement qui saccade : un plan en 24 images par seconde dans une vidéo à 30 répète une image sur cinq ;
//   - les éclairs : toute l'image s'éclaire et s'éteint plus de trois fois par seconde. C'est fatigant, et risqué pour une
//     personne photosensible (la règle 2.3.1 des WCAG, mesurée ici de façon simplifiée, sur la lumière de l'image entière) ;
//   - le son aux coupes : un claquement (l'onde saute d'un plan à l'autre) ou un trou de quelques centièmes.
// Tout est « à regarder » : un montage très rapide, un clignotement ou un dessin animé « par deux » peuvent être voulus.
// L'idée de juger chaque coupe sur le film rendu vient de video-use (browser-use, MIT) ; les mesures sont écrites ici.
import path from 'node:path';
import fs from 'node:fs';
import {FFMPEG, FFPROBE, ffmpeg, lancer} from './outils.mjs';

const COTE = 64;                       // les images sont comparées en petit, en gris
const POINTS = COTE * COTE;
const HZ = 48000;
const ECART_COUPE = 8;                 // sous cet écart moyen (sur 255), l'image n'a pas vraiment changé
/** Au-delà, le son des coupes n'est pas relu (la piste entière est tenue en mémoire). */
export const DUREE_SON_MAX = 30 * 60;
const arrondi = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const temps = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const mediane = (l) => { if (!l.length) return 0; const s = Float64Array.from(l).sort(); return s[Math.floor(s.length / 2)]; };
const rang = (l, p) => { if (!l.length) return 0; const s = Float64Array.from(l).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const nombre = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

/** Ce que ffprobe dit de la vidéo : {fps, constante, duree, largeur, hauteur, son}. */
export async function ficheVideo(video) {
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,r_frame_rate:format=duration', '-of', 'json', video], {dureeMax: 30000});
  const j = JSON.parse(String(out)), v = (j.streams ?? []).find((s) => s.codec_type === 'video');
  if (!v) throw new Error('ce fichier n’a pas d’image');
  const lire = (x) => { const [a, b] = String(x ?? '').split('/').map(Number); return a > 0 && b > 0 ? a / b : 0; };
  const moyenne = lire(v.avg_frame_rate), nominale = lire(v.r_frame_rate);
  const fps = moyenne || nominale;
  if (!(fps > 0 && fps <= 240)) throw new Error('sa cadence est illisible');
  return {fps, constante: !nominale || Math.abs(nominale - moyenne) / fps < 0.02, duree: Number(j.format?.duration) || 0, largeur: Number(v.width) || 0, hauteur: Number(v.height) || 0, son: (j.streams ?? []).some((s) => s.codec_type === 'audio')};
}

const distance = (a, b) => { let s = 0; for (let i = 0; i < POINTS; i++) s += Math.abs(a[i] - b[i]); return s / POINTS; };

/** Donne chaque image de la vidéo, en gris et en 64 × 64 (un Uint8Array à soi), dans l'ordre. */
export async function petitesImages(video, fps, surImage) {
  let reste = Buffer.alloc(0);
  await lancer(FFMPEG, ['-v', 'error', '-nostdin', '-i', video, '-map', '0:v:0', '-an', '-vf', `scale=${COTE}:${COTE}:flags=area,format=gray`, '-fps_mode', 'cfr', '-r', String(fps), '-f', 'rawvideo', 'pipe:1'], {
    silenceMax: 120000,
    surStdout: (d) => {
      const b = reste.length ? Buffer.concat([reste, d]) : d;
      let p = 0;
      for (; p + POINTS <= b.length; p += POINTS) surImage(Uint8Array.from(b.subarray(p, p + POINTS)));
      reste = Buffer.from(b.subarray(p));
    },
  });
}
const LUMIERE = Float32Array.from({length: 256}, (_, v) => (v / 255) ** 2.2);   // la lumière d'un pixel, pas sa valeur
/** La part de l'image x qui ne vient ni de a, ni de b, ni d'un mélange des deux : faible dans une transition. */
export function partEtrangere(a, x, b, tolere = 14) {
  let n = 0;
  for (let i = 0; i < x.length; i++) { const bas = a[i] < b[i] ? a[i] : b[i], haut = a[i] < b[i] ? b[i] : a[i]; if (x[i] < bas - tolere || x[i] > haut + tolere) n++; }
  return n / x.length;
}
/**
 * Relit les images : pour chacune, l'écart avec la précédente, sa clarté moyenne, son relief (l'écart type : presque nul
 * pour un aplat), sa lumière, et ce qui serait étranger ou de retour si un plan minuscule venait de finir. Seules les
 * dernières images sont gardées en mémoire.
 */
async function lireImages(video, fps, loin, surImage = null) {
  const passe = [], ecarts = [], clarte = [], relief = [], lumiere = [], minuscules = [];
  await petitesImages(video, fps, (ici) => {
    surImage?.(ici);
    const j = ecarts.length;
    ecarts.push(passe.length ? distance(ici, passe[0]) : 0);
    let s = 0, s2 = 0, l = 0;
    for (let i = 0; i < POINTS; i++) { const v = ici[i]; s += v; s2 += v * v; l += LUMIERE[v]; }
    const m = s / POINTS;
    clarte.push(m); relief.push(Math.sqrt(Math.max(0, s2 / POINTS - m * m))); lumiere.push(l / POINTS);
    // passe[0] : l'image j-1. Un plan de n images fini à j : il commence à j-n (passe[n-1]), l'image d'avant est passe[n]
    const fins = {};
    if (ecarts[j] >= ECART_COUPE) for (let n = 1; n <= loin && passe[n]; n++) if (ecarts[j - n] >= ECART_COUPE) fins[n] = {etranger: partEtrangere(passe[n], passe[n - 1], ici), retour: distance(ici, passe[n])};
    minuscules.push(fins);
    passe.unshift(ici);
    if (passe.length > loin + 1) passe.pop();
  });
  return {ecarts, clarte, relief, lumiere, minuscules};
}

/** Les coupes : l'image change d'un coup, bien plus que ses voisines. Rend les numéros des premières images de plan. */
export function trouverCoupes(ecarts, {mini = ECART_COUPE, fois = 3.5, autour = 12} = {}) {
  const r = [];
  for (let i = 1; i < ecarts.length; i++) {
    if (ecarts[i] < mini) continue;
    const voisins = [];
    for (let k = Math.max(1, i - autour); k <= Math.min(ecarts.length - 1, i + autour); k++) if (k !== i) voisins.push(ecarts[k]);
    if (ecarts[i] >= fois * Math.max(0.4, mediane(voisins))) r.push(i);
  }
  return r;
}

/**
 * Les images oubliées : deux coupes à moins d'un dixième de seconde, avec rien d'agité autour (une transition, elle,
 * commence et finit doucement) et une image étrangère aux deux plans. Rend {parasites, rapides} : cinq plans minuscules
 * de suite pendant quatre dixièmes ou plus sont un montage très rapide, dit une seule fois.
 */
function imagesOubliees(m, coupes, fps, loin) {
  const parasites = [], rapides = [];
  for (let k = 0; k + 1 < coupes.length;) {
    if (coupes[k + 1] - coupes[k] > loin) { k++; continue; }
    let f = k + 1;
    while (f + 1 < coupes.length && coupes[f + 1] - coupes[f] <= loin) f++;
    const i = coupes[k], j = coupes[f], n = j - i;
    if (f - k === 1) {
      const {etranger = 0, retour = Infinity} = m.minuscules[j][n] ?? {}, fort = Math.min(m.ecarts[i], m.ecarts[j]);
      const autour = Math.max(...[i - 2, i - 1, j + 1, j + 2].map((x) => (x > 0 ? m.ecarts[x] ?? 0 : 0)));
      const uni = m.relief.slice(i, j).every((x) => x < 4), clair = m.clarte.slice(i, j).reduce((a, b) => a + b, 0) / n;
      const genre = uni && clair < 24 ? 'noir' : uni ? 'aplat' : retour < 0.35 * fort ? 'etrangere' : 'reste';
      if (genre !== 'aplat' && etranger >= 0.3 && autour < 0.4 * fort) parasites.push({t: arrondi(i / fps, 3), image: i, images: n, genre});
    } else if (f - k >= 5 && n / fps >= 0.4) rapides.push({de: arrondi(i / fps), a: arrondi(j / fps), plans: f - k});
    k = f;
  }
  return {parasites, rapides};
}
/** Les coupes à montrer : une transition de quelques images ne compte que pour une, à son instant le plus fort. */
export function regrouperCoupes(coupes, ecarts, fps) {
  const r = [];
  for (const i of coupes) {
    if (r.length && (i - r.at(-1).derniere) / fps <= 0.2) { const c = r.at(-1); c.derniere = i; if (ecarts[i] > ecarts[c.i]) c.i = i; } else r.push({i, derniere: i});
  }
  return r.map((c) => c.i);
}

const CADENCES = [8, 10, 12, 12.5, 15, 16, 18, 20, 24, 25, 30, 48, 50];
/**
 * Les suites de temps à pas voisins : un pas deux fois et demie plus long, ou plus court, que ceux d'avant en commence une
 * autre. Une image répétée par hasard, loin des autres, reste ainsi à part.
 */
function suitesDePas(temps) {
  const suites = [];
  let s = [];
  for (const x of temps) {
    const pas = x - s.at(-1), moyen = s.length > 1 ? (s.at(-1) - s[0]) / (s.length - 1) : pas;
    if (s.length && (pas > 2.5 * moyen || pas < moyen / 2.5)) { suites.push(s); s = pas < moyen ? [s.at(-1)] : []; }
    s.push(x);
  }
  return s.length ? [...suites, s] : suites;
}
/**
 * Les passages dont le mouvement répète des images à pas régulier : [{de, a, ips, sur, repetees}]. Un plan entier (un rush
 * posé dans une autre cadence), ou un bout de plan seulement (un ralenti qui commence en route). Deux passages à la même
 * cadence, à moins d'un quart de seconde l'un de l'autre, n'en font qu'un.
 */
export function cadencesReelles(ecarts, coupes, fps) {
  const r = [], bords = [0, ...coupes, ecarts.length];
  for (let k = 0; k + 1 < bords.length; k++) {
    const de = bords[k] + 1, a = bords[k + 1];
    if (a - de < Math.max(20, fps * 0.8)) continue;
    const plan = ecarts.slice(de, a), bouge = rang(plan, 0.75);
    if (bouge < 0.2) continue;                                        // presque rien ne bouge : une image tenue ne se voit pas
    // encodée, une image répétée n'est pas tout à fait la même : elle change au moins trois fois moins que ses voisines
    const nette = (x) => x >= 0.45 * bouge, tenue = (x) => x < Math.max(0.05, 0.3 * bouge);
    // une image répétée entre deux images qui bougent (cinq au plus de suite : au-delà, c'est un arrêt)
    const repetees = [];
    for (let i = 0; i < plan.length; i++) {
      if (!tenue(plan[i])) continue;
      let g = i, d = i;
      while (g > 0 && tenue(plan[g])) g--;
      while (d < plan.length - 1 && tenue(plan[d])) d++;
      if (d - g - 1 <= 5 && nette(plan[g]) && nette(plan[d]) && plan[i] <= Math.min(plan[g], plan[d]) / 3) repetees.push(i);
    }
    for (const s of suitesDePas(repetees)) {
      if (s.length < 6) continue;
      // régulières : leurs écarts se ressemblent (une saccade isolée ou un geste hésitant n'est pas une cadence)
      const pas = s.slice(1).map((x, i) => x - s[i]), moyen = pas.reduce((x, y) => x + y, 0) / pas.length;
      const ecartType = Math.sqrt(pas.reduce((x, y) => x + (y - moyen) ** 2, 0) / pas.length);
      const longueur = s.at(-1) - s[0] + moyen, part = s.length / longueur;
      if (ecartType > 0.45 * moyen || part < 0.09 || longueur < 0.4 * fps) continue;
      const brute = fps * (1 - part), loin = (x) => Math.abs(x - brute) / brute;
      // la moitié ou le tiers de la cadence d'abord (« par deux », « par trois »), puis les cadences qu'on rencontre
      const juste = [2, 3].map((n) => fps / n).find((x) => loin(x) < 0.08) ?? CADENCES.reduce((x, y) => (loin(y) < loin(x) ? y : x));
      const ips = arrondi(loin(juste) < 0.12 ? juste : brute, 1);
      // presque tout le plan : ses bords ; sinon, le bout où les images se répètent
      const [x, y] = longueur >= 0.8 * plan.length ? [de, a] : [de + Math.max(0, Math.round(s[0] - moyen)), de + s.at(-1) + 1];
      const avant = r.at(-1);
      if (avant && avant.ips === ips && x - avant.fin <= 0.25 * fps) { avant.fin = y; avant.repetees += s.length; } else r.push({debut: x, fin: y, ips, repetees: s.length});
    }
  }
  return r.map((c) => ({de: arrondi(c.debut / fps), a: arrondi(c.fin / fps), ips: c.ips, sur: arrondi(fps, 2), repetees: c.repetees}));
}

/** Les éclairs : les passages où la lumière de toute l'image monte et redescend plus de trois fois en une seconde. */
export function eclairsRapides(lumiere, fps) {
  const bascules = [], r = [];
  let extreme = lumiere[0] ?? 0, sens = 0;
  for (let i = 1; i < lumiere.length; i++) {
    const v = lumiere[i];
    if ((sens > 0 && v > extreme) || (sens < 0 && v < extreme)) { extreme = v; continue; }
    if (Math.abs(v - extreme) >= 0.1 && Math.min(v, extreme) < 0.8) { bascules.push(i); sens = v > extreme ? 1 : -1; extreme = v; }
  }
  for (let q = 0; q + 6 < bascules.length; q++) {
    if (bascules[q + 6] - bascules[q] > fps) continue;
    const de = bascules[q] / fps, a = bascules[q + 6] / fps;
    if (r.length && de <= r.at(-1).a) r.at(-1).a = a; else r.push({de, a});
  }
  return r.map((e) => ({de: arrondi(e.de), a: arrondi(e.a)}));
}

/** Le son autour d'une coupe : un claquement {db, ms} ou un trou {ms}, ou rien. `x` : la piste, en Int16. */
export function sonAuRaccord(x, n) {
  const PAS = 24;                                                     // une demi-milliseconde
  const energie = (a) => { let s = 0; for (let i = a; i < a + PAS; i++) { const d = (x[i + 1] ?? 0) - 2 * (x[i] ?? 0) + (x[i - 1] ?? 0); s += d * d; } return s / PAS; };
  const de = n - Math.round(0.09 * HZ), fins = [];
  if (de < 2 || n + 0.09 * HZ > x.length - 2) return {};
  for (let a = de; a < n + 0.09 * HZ; a += PAS) fins.push(energie(a));
  const centre = Math.round((n - de) / PAS), demi = 24;               // on cherche à 12 ms près : l'encodage étale un peu
  let haut = centre;
  for (let k = centre - demi; k <= centre + demi; k++) if (fins[k] > fins[haut]) haut = k;
  const gauche = mediane(fins.slice(0, haut - 16)), droite = mediane(fins.slice(haut + 17));
  const fond = Math.max(gauche, droite, 0.5), pic = fins[haut];
  let g = haut, d = haut;
  while (g > 0 && fins[g - 1] > pic / 16) g--;
  while (d < fins.length - 1 && fins[d + 1] > pic / 16) d++;
  const ms = (d - g + 1) / 2, db = 10 * Math.log10(pic / fond);
  // un coup (une percussion, une porte) dure et s'éteint ; un claquement tient en deux ou trois millisecondes
  let suite = 0;
  for (let k = d + 3; k < Math.min(fins.length, d + 23); k++) suite = Math.max(suite, fins[k]);
  const r = {};
  if (db >= 19 && ms <= 5 && Math.sqrt(pic) >= 130 && suite < pic / 25) r.claquement = {db: arrondi(db, 1), ms};
  // le trou : quelques centièmes sans rien, contre la coupe, entre deux bords francs. Une phrase qui s'éteint descend
  // doucement : ses bords ne sont pas francs, et ce n'est pas un trou.
  const T = 240, base = n - 30 * T;                                   // des cases de 5 ms, 150 ms de chaque côté
  if (base >= 0 && n + 30 * T <= x.length) {
    const niveau = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] ** 2; return 10 * Math.log10(s / (b - a) / 32768 ** 2 + 1e-12); };
    const cases = Array.from({length: 60}, (_, k) => niveau(base + k * T, base + (k + 1) * T));
    const cote = Math.min(niveau(base, base + 14 * T), niveau(base + 46 * T, base + 60 * T));
    let creux = 28;
    for (let k = 22; k < 38; k++) if (cases[k] < cases[creux]) creux = k;
    if (cote > -46 && cases[creux] < cote - 28) {
      let a = creux, b = creux;
      while (a > 0 && cases[a - 1] < cote - 20) a--;
      while (b < 59 && cases[b + 1] < cote - 20) b++;
      const long = (b - a + 1) * 5, franc = (k) => (cases[k] ?? -120) > cote - 11;
      if (a <= 32 && b >= 27 && a > 4 && b < 55 && long >= 20 && long <= 120 && (franc(a - 2) || franc(a - 3)) && (franc(b + 2) || franc(b + 3))) r.trou = {ms: long};
    }
  }
  return r;
}

async function lireSon(video) {
  const {out} = await lancer(FFMPEG, ['-v', 'error', '-nostdin', '-i', video, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', String(HZ), '-f', 's16le', 'pipe:1'], {silenceMax: 120000});
  return new Int16Array(out.buffer, out.byteOffset, out.length >> 1);
}

const QUOI = {
  noir: (n) => `${nombre(n, 'image noire', 'images noires')} entre deux plans : un trou d’un clin d’œil`,
  etrangere: (n) => `${nombre(n, 'image étrangère', 'images étrangères')} au milieu d’un plan`,
  reste: (n) => `un bout de plan de ${nombre(n, 'image', 'images')} entre deux plans (la fin ou le début d’un rush qui dépasse)`,
};

/**
 * Le bilan des raccords d'une vidéo : {ok, fps, coupes, parasites, rapides, cadences, eclairs, claquements, trous,
 * attention: [phrases], planche}. `dossier` : où écrire la planche des coupes en cause (rien n'est écrit sans défaut).
 * `surImage` reçoit au passage chaque petite image grise : qui en a besoin ne décode pas la vidéo une seconde fois.
 */
export async function mesurerRaccords(video, {son = true, dossier = null, surImage = null, dureeMax = Infinity} = {}) {
  let f, m;
  try {
    f = await ficheVideo(video);
    if (f.duree > dureeMax) throw new Error(`film de plus de ${Math.round(dureeMax / 60)} minutes`);
    const loin = Math.max(1, Math.round(f.fps * 0.1));
    m = await lireImages(video, f.fps, loin, surImage);
    if (m.ecarts.length < 3) throw new Error('elle est trop courte');
  } catch (e) { return {ok: false, pourquoi: e.message, attention: []}; }
  const {fps} = f, loin = Math.max(1, Math.round(fps * 0.1));
  const franches = trouverCoupes(m.ecarts), coupes = regrouperCoupes(franches, m.ecarts, fps);
  const {parasites, rapides} = imagesOubliees(m, franches, fps, loin);
  const cadences = f.constante ? cadencesReelles(m.ecarts, franches, fps) : [];
  const eclairs = eclairsRapides(m.lumiere, fps);
  const claquements = [], trous = [];
  let nonLu = null, sonLu = false;
  if (son && f.son && coupes.length) {
    if (f.duree > DUREE_SON_MAX) nonLu = `Le son des coupes n’est relu que jusqu’à ${DUREE_SON_MAX / 60} minutes de film.`;
    else {
      try {
        const x = await lireSon(video);
        const neuf = (l, t) => !l.length || t - l.at(-1).t > 0.1;       // une transition a plusieurs images : une alerte suffit
        for (const i of franches) {
          const t = i / fps, r = sonAuRaccord(x, Math.round(t * HZ));
          if (r.claquement && neuf(claquements, t)) claquements.push({t: arrondi(t, 3), ...r.claquement});
          if (r.trou && neuf(trous, t)) trous.push({t: arrondi(t, 3), ...r.trou});
        }
        sonLu = true;
      } catch { nonLu = 'Le son n’a pas pu être relu.'; }
    }
  }
  const attention = [], liste = (l, n = 8) => l.slice(0, n).join(', ') + (l.length > n ? `, et ${l.length - n} de plus` : '');
  for (const p of parasites.slice(0, 8)) attention.push(`À ${temps(p.t)}, ${QUOI[p.genre](p.images)}. Rogne le plan ou recolle les deux coupes.`);
  if (parasites.length > 8) attention.push(`Et ${parasites.length - 8} autres coupes avec des images oubliées.`);
  for (const r of rapides) attention.push(`De ${temps(r.de)} à ${temps(r.a)}, ${r.plans} plans de moins d’un dixième de seconde à la suite. Si ce n’est pas un effet voulu, laisse à chaque image le temps d’être vue.`);
  if (cadences.length) attention.push(`Des images se répètent et le mouvement saccade, dans une vidéo à ${String(cadences[0].sur).replace('.', ',')} images par seconde : ${liste(cadences.map((c) => `de ${temps(c.de)} à ${temps(c.a)} (${String(c.ips).replace('.', ',')} vraies images par seconde)`))}. Rends la vidéo à la cadence du rush, ou calcule les images qui manquent avec derush-ralenti (--fois 1 pour changer la cadence, --fois 2 et plus pour un ralenti). Laisse tel quel un dessin animé « par deux ».`);
  if (eclairs.length) attention.push(`Plus de trois éclairs par seconde ${liste(eclairs.map((e) => `de ${temps(e.de)} à ${temps(e.a)}`))} : c’est fatigant, et risqué pour une personne photosensible. Ralentis le clignotement ou baisse son contraste.`);
  if (claquements.length) attention.push(`Un claquement s’entend à la coupe ${liste(claquements.map((c) => `de ${temps(c.t)}`))} : l’onde saute d’un plan à l’autre. Écoute, puis pose un fondu de son de 20 à 30 ms de chaque côté.`);
  if (trous.length) attention.push(`Un trou dans le son à la coupe ${liste(trous.map((c) => `de ${temps(c.t)} (${c.ms} ms)`))}. Prolonge l’ambiance sous la coupe, ou enchaîne les deux sons.`);
  let planche = null;
  const enCause = parasites.slice(0, 6);
  if (dossier && enCause.length) planche = await plancheRaccords(video, enCause.map((p) => ({image: p.image, images: p.images})), fps, dossier).catch(() => null);
  return {ok: true, fps: arrondi(fps, 3), images: m.ecarts.length, plans: coupes.length + 1, coupes: coupes.map((i) => arrondi(i / fps, 3)), parasites, rapides, cadences, eclairs, claquements, trous, son_lu: sonLu, ...(nonLu ? {non_controle: nonLu} : {}), attention, planche};
}

/** Une ligne par coupe en cause : une ou deux images avant, celles qui dépassent, puis la suite. */
async function plancheRaccords(video, liste, fps, dossier) {
  const large = 6, rangs = [];
  for (const c of liste) { const de = Math.max(0, c.image - (c.images > 2 ? 1 : 2)); rangs.push([de, de + large - 1]); }
  // du premier au dernier, sans se chevaucher : chaque image choisie ne sort qu'une fois
  const uniques = rangs.sort((a, b) => a[0] - b[0]).filter((r, i, l) => i === 0 || r[0] > l[i - 1][1]);
  fs.mkdirSync(dossier, {recursive: true});
  const sortie = path.join(dossier, 'raccords.jpg');
  await ffmpeg(['-y', '-i', video, '-map', '0:v:0', '-an', '-vf', `select='${uniques.map(([a, b]) => `between(n,${a},${b})`).join('+')}',scale=260:260:force_original_aspect_ratio=decrease,pad=260:260:(ow-iw)/2:(oh-ih)/2:color=0x101010,tile=${large}x${uniques.length}:padding=4:color=0x0c0c11`, '-fps_mode', 'passthrough', '-frames:v', '1', '-q:v', '3', sortie]);
  return sortie;
}

/** Le bilan en quelques lignes de texte (pour les commandes données à l'IA). */
export function direRaccords(r) {
  if (!r?.ok) return [`Raccords : pas mesurés (${r?.pourquoi ?? 'mesure impossible'}).`];
  const l = [r.plans > 1 ? `Raccords : ${r.plans} plans, coupes à ${r.coupes.slice(0, 24).map(temps).join(', ')}${r.coupes.length > 24 ? '…' : ''}.` : 'Raccords : aucune coupe franche (un seul plan, ou des fondus).'];
  if (!r.attention.length) l.push('Aucune image oubliée, aucune saccade, aucun claquement repéré.');
  for (const a of r.attention) l.push(`À regarder : ${a}`);
  if (r.planche) l.push(`La planche des coupes en cause, à regarder : ${r.planche}`);
  if (r.non_controle) l.push(r.non_controle);
  return l;
}

/** Au-delà, une livraison n'attend pas la relecture de toutes ses images (derush-controle --film --raccords la fait). */
export const DUREE_RACCORDS_LIVRAISON = 15 * 60;
const instant = (t) => { const s = String(arrondi(t % 60, 1)).replace('.', ','); return t < 60 ? `${s} s` : `${Math.floor(t / 60)} min ${s} s`; };
/**
 * La même mesure, dite à la personne parmi les contrôles d'une vidéo livrée : ce qu'elle verrait ou entendrait, sans nom
 * de commande. Rend {ok, t, d}, ou null si rien n'a été mesuré.
 */
export function controleRaccords(r) {
  if (!r?.ok) return null;
  const vus = [
    ...r.parasites.map((p) => [p.t, `à ${instant(p.t)}, ${p.genre === 'noir' ? 'un trou noir' : p.genre === 'etrangere' ? 'une image étrangère au milieu d’un plan' : 'un bout de plan oublié'} (${nombre(p.images, 'image', 'images')})`]),
    ...r.rapides.map((x) => [x.de, `de ${instant(x.de)} à ${instant(x.a)}, ${x.plans} plans trop courts pour être vus`]),
    ...r.cadences.map((c) => [c.de, `de ${instant(c.de)} à ${instant(c.a)}, le mouvement saccade (${String(c.ips).replace('.', ',')} images par seconde dans une vidéo à ${String(c.sur).replace('.', ',')})`]),
    ...r.eclairs.map((e) => [e.de, `de ${instant(e.de)} à ${instant(e.a)}, plus de trois éclairs par seconde, risqués pour une personne photosensible`]),
    ...r.claquements.map((c) => [c.t, `à ${instant(c.t)}, un claquement dans le son de la coupe`]),
    ...r.trous.map((c) => [c.t, `à ${instant(c.t)}, un trou dans le son de la coupe`]),
  ].sort((a, b) => a[0] - b[0]).map(([, x]) => x[0].toUpperCase() + x.slice(1));
  if (vus.length) return {ok: false, t: `Raccords : ${nombre(vus.length, 'point', 'points')} à regarder`, d: vus.slice(0, 3).join(' · ') + (vus.length > 3 ? ' …' : '')};
  return {ok: true, t: `Raccords : ${r.plans > 1 ? `${r.plans} plans, ` : ''}${r.son_lu ? 'ni image oubliée, ni saccade, ni claquement' : 'ni image oubliée, ni saccade'}`, d: null};
}
