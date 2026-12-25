// Dérush — relire une animation finie. Une planche ordinaire dit si l'image est belle ; elle ne dit pas si le geste est
// juste. Ici, cinq planches montrent ce que l'œil ne voit pas à vitesse réelle, et des mesures disent où regarder :
//   - planche.jpg : le film entier, des images réparties, avec leur temps ;
//   - fantomes.jpg : les trois gestes les plus rapides, les contours de neuf images de suite sur la dernière, assombrie,
//     du bleu (la première) au rouge (la dernière). On y lit l'arc du geste et son élan : des contours serrés vont
//     lentement, écartés vite ; un contour seul, loin des autres, est un saut ;
//   - contacts.jpg : chaque contact (un pied qui se pose, un tampon, un choc), deux images avant, l'instant, deux après ;
//   - couture.jpg : pour une boucle, la dernière image, la première, et leur différence multipliée par huit ;
//   - petit.jpg : le film en 160 points de large et en gris. Si le geste s'y lit, il se lira sur un téléphone.
// Les mesures : ce que lib/mouvement.mjs et lib/raccords.mjs savent déjà, et les sauts locaux (un bras qui se
// téléporte, une ombre qui claque) : une partie de l'image change d'un coup, sur une seule image, sans que le reste bouge.
// Rien n'est jugé à la place de l'IA. Les planches viennent de l'idée de relecture de « How to Build a Motion Design
// Studio » (@woodxbt) ; tout est écrit pour Dérush.
import fs from 'node:fs';
import path from 'node:path';
import {FFMPEG, POLICE_GRAS, lancer} from './outils.mjs';
import {cheminFiltre} from './couleurs.mjs';
import {ficheVideo, mesurerRaccords, trouverCoupes} from './raccords.mjs';
import {mesurerMouvement} from './mouvement.mjs';

const BLOCS = 8;                                                      // 8 × 8 carrés de 8 points : où ça bouge
export const FANTOMES = 9;
/** Au-delà, l'animation se relit par morceaux (ses petites images sont tenues en mémoire). */
export const DUREE_RELECTURE = 300;
const arrondi = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const pair = (v) => Math.max(2, 2 * Math.round(v / 2));
const temps = (t) => `${arrondi(t).toFixed(2).replace('.', ',')} s`;
const LIEUX = [['en haut à gauche', 'en haut', 'en haut à droite'], ['à gauche', 'au milieu', 'à droite'], ['en bas à gauche', 'en bas', 'en bas à droite']];

/** Ce qui change d'une image à la suivante dans chaque carré : un tableau de 64 nombres par image. */
function parBlocs(images) {
  return images.map((b, k) => {
    const d = new Float32Array(BLOCS * BLOCS);
    if (!k) return d;
    const a = images[k - 1];
    for (let i = 0; i < 4096; i++) d[(i >> 9) * BLOCS + ((i & 63) >> 3)] += Math.abs(b[i] - a[i]);
    for (let q = 0; q < d.length; q++) d[q] /= 64;
    return d;
  });
}
/** La force du mouvement de chaque image : ses huit carrés les plus agités (un petit héros compte autant qu'un grand). */
const forces = (blocs) => blocs.map((d) => { const s = Array.from(d).sort((x, y) => y - x); return s.slice(0, 8).reduce((x, y) => x + y, 0) / 8; });

/** Les fenêtres de neuf images les plus rapides, sans coupe dedans, écartées d'une demi-seconde : [{de, a, force}]. */
export function gestesRapides(force, coupes, fps, combien = 3) {
  const r = [], prise = new Set(coupes), n = force.length;
  const l = [];
  for (let de = 0; de + FANTOMES <= n; de++) {
    let s = 0, coupe = false;
    for (let i = de + 1; i < de + FANTOMES; i++) { s += force[i]; if (prise.has(i)) coupe = true; }
    if (!coupe) l.push({de, a: de + FANTOMES - 1, force: s / (FANTOMES - 1)});
  }
  for (const f of l.sort((x, y) => y.force - x.force)) {
    if (r.length >= combien || f.force < 1.2) break;
    if (r.every((x) => Math.abs(x.de - f.de) >= Math.max(FANTOMES, fps * 0.5))) r.push(f);
  }
  return r.sort((x, y) => x.de - y.de);
}

/** Les sauts locaux : [{image, ou, saut, autour}], du plus fort au plus faible. */
export function sautsLocaux(blocs, coupes, max = 8) {
  const r = [], prise = new Set(coupes.flatMap((c) => [c - 1, c, c + 1]));
  for (let i = 2; i < blocs.length - 2; i++) {
    if (prise.has(i)) continue;
    const touches = [];
    for (let q = 0; q < blocs[i].length; q++) {
      const v = blocs[i][q], autour = Math.max(blocs[i - 2][q], blocs[i - 1][q], blocs[i + 1][q], blocs[i + 2][q]);
      if (v >= 14 && v >= 5 * Math.max(0.6, autour)) touches.push([q, v, autour]);
    }
    if (!touches.length || touches.length > 40) continue;              // presque toute l'image : c'est une coupe ou une lumière
    const [q, v, autour] = touches.sort((x, y) => y[1] - x[1])[0];
    r.push({image: i, ou: LIEUX[Math.min(2, Math.floor((q >> 3) / 2.67))][Math.min(2, Math.floor((q & 7) / 2.67))], saut: arrondi(v, 1), autour: arrondi(autour, 1)});
  }
  return r.sort((x, y) => y.saut - x.saut).slice(0, max).sort((x, y) => x.image - y.image);
}

/** Le cadre de ce qui bouge entre deux images, en parts de l'image : {x, y, l, h}, avec de l'air autour. */
function cadreMobile(blocs, de, a) {
  const s = new Float32Array(BLOCS * BLOCS);
  for (let i = Math.max(1, de); i <= Math.min(blocs.length - 1, a); i++) for (let q = 0; q < s.length; q++) s[q] = Math.max(s[q], blocs[i][q]);
  const seuil = Math.max(1.5, 0.18 * Math.max(...s));
  let g = BLOCS, d = -1, h = BLOCS, b = -1;
  for (let q = 0; q < s.length; q++) if (s[q] >= seuil) { const x = q & 7, y = q >> 3; g = Math.min(g, x); d = Math.max(d, x); h = Math.min(h, y); b = Math.max(b, y); }
  if (d < 0) return {x: 0, y: 0, l: 1, h: 1};
  const air = 0.6;
  const x0 = Math.max(0, g - air) / BLOCS, y0 = Math.max(0, h - air) / BLOCS, x1 = Math.min(BLOCS, d + 1 + air) / BLOCS, y1 = Math.min(BLOCS, b + 1 + air) / BLOCS;
  return {x: x0, y: y0, l: x1 - x0, h: y1 - y0};
}
/** Le même cadre en points de la vidéo, ramené à une forme donnée (large / haut) sans sortir de l'image. */
function enPoints(c, L, H, forme) {
  let l = c.l * L, h = c.h * H;
  if (l / h < forme) l = h * forme; else h = l / forme;
  const k = Math.min(1, L / l, H / h);
  l *= k; h *= k;
  const x = Math.min(L - l, Math.max(0, (c.x + c.l / 2) * L - l / 2)), y = Math.min(H - h, Math.max(0, (c.y + c.h / 2) * H - h / 2));
  return {x: Math.floor(x / 2) * 2, y: Math.floor(y / 2) * 2, l: pair(Math.min(l, L)), h: pair(Math.min(h, H))};
}

/** La forme des cases (large / haut) : un carré, sauf quand ce qui bouge est plus haut que l'image n'est large. Dans une
 *  image verticale, un carré couperait les pieds d'un personnage au moment où ils touchent le sol. */
export const formeDesCases = (cadres, L, H) => Math.max(0.6, Math.min(1, ...cadres.map((c) => L / Math.max(1, c.h * H))));

/** Des images précises d'une vidéo, recadrées et mises à une taille : un Buffer RVB par image, dans l'ordre demandé. */
async function sortir(video, fps, numeros, {cadre = null, l, h}) {
  const uniques = [...new Set(numeros)].sort((a, b) => a - b), de = uniques[0];
  const avance = Math.max(0, de / fps - 1);                           // on part une seconde avant : la recherche tombe juste
  const filtres = [`select='${uniques.map((n) => `eq(n,${n - Math.round(avance * fps)})`).join('+')}'`, ...(cadre ? [`crop=${cadre.l}:${cadre.h}:${cadre.x}:${cadre.y}`] : []), `scale=${l}:${h}:force_original_aspect_ratio=decrease:flags=lanczos`, `pad=${l}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x101010`, 'format=rgb24'];
  // les numéros sont comptés depuis « avance », arrondie à une image : le même arrondi des deux côtés
  const depart = Math.round(avance * fps) / fps;
  const {out} = await lancer(FFMPEG, ['-v', 'error', '-nostdin', ...(depart > 0 ? ['-ss', (depart - 0.25 / fps).toFixed(6)] : []), '-i', video, '-map', '0:v:0', '-an', '-vf', filtres.join(','), '-fps_mode', 'passthrough', '-frames:v', String(uniques.length), '-f', 'rawvideo', 'pipe:1'], {silenceMax: 60000});
  const taille = l * h * 3, r = new Map();
  uniques.forEach((n, k) => { if ((k + 1) * taille <= out.length) r.set(n, out.subarray(k * taille, (k + 1) * taille)); });
  const vides = Buffer.alloc(taille, 16);
  return numeros.map((n) => r.get(n) ?? vides);
}

/** Assemble des cases (Buffers RVB de même taille) en une image, avec leurs légendes : [{image, texte}]. */
async function assembler(cases, {l, h, colonnes, sortie, fond = 0x18, marge = 6, bas = 0}) {
  const lignes = Math.ceil(cases.length / colonnes), W = colonnes * (l + marge) + marge, Hc = h + bas, H = lignes * (Hc + marge) + marge;
  const b = Buffer.alloc(W * H * 3, fond);
  cases.forEach(({image}, k) => {
    const x = marge + (k % colonnes) * (l + marge), y = marge + Math.floor(k / colonnes) * (Hc + marge);
    for (let j = 0; j < h; j++) image.copy(b, ((y + j) * W + x) * 3, j * l * 3, (j + 1) * l * 3);
  });
  const taille = Math.max(13, Math.min(22, Math.round(l / 15)));
  const legendes = cases.flatMap(({texte}, k) => (texte ? [`drawtext=fontfile=${cheminFiltre(POLICE_GRAS)}:text='${String(texte).replace(/[\\':%]/g, ' ')}':fontsize=${taille}:fontcolor=white:box=1:boxcolor=0x000000@0.62:boxborderw=4:x=${marge + (k % colonnes) * (l + marge) + 6}:y=${marge + Math.floor(k / colonnes) * (Hc + marge) + Hc - 6}-th`] : []));
  const ecrire = (vf) => lancer(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', 'pipe:0', ...(vf.length ? ['-vf', vf.join(',')] : []), '-frames:v', '1', '-q:v', '2', sortie], {entree: b, dureeMax: 60000});
  try { if (!POLICE_GRAS) throw new Error('Aucune police.'); await ecrire(legendes); } catch { await ecrire([]); }
  return sortie;
}

/** Une couleur vive par image, du bleu (la première) au rouge (la dernière), en passant par le vert et le jaune. */
export const TEINTES = Array.from({length: FANTOMES}, (_, k) => {
  const h = 215 * (1 - k / (FANTOMES - 1)) / 60, x = 1 - Math.abs((h % 2) - 1);
  const [r, v, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : [0, x, 1];
  return [r, v, b].map((c) => Math.round(255 * (0.16 + 0.84 * c)));
});
/** Les contours d'une image RVB : la plus forte différence, sur les trois couleurs, avec les points voisins. */
function contours(b, l, h) {
  const r = new Uint8Array(l * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < l - 1; x++) {
    const p = (y * l + x) * 3, bas = p + l * 3, haut = p - l * 3;
    let fort = 0;
    for (let c = 0; c < 3; c++) {
      const gx = b[p + 3 + c] * 2 + b[haut + 3 + c] + b[bas + 3 + c] - b[p - 3 + c] * 2 - b[haut - 3 + c] - b[bas - 3 + c];
      const gy = b[bas + c] * 2 + b[bas - 3 + c] + b[bas + 3 + c] - b[haut + c] * 2 - b[haut - 3 + c] - b[haut + 3 + c];
      const g = Math.abs(gx) + Math.abs(gy);
      if (g > fort) fort = g;
    }
    r[y * l + x] = Math.min(255, fort >> 2);
  }
  return r;
}
/**
 * Neuf images en une : la dernière, en gris sombre, et par-dessus les contours qui bougent dans chacune, à sa couleur. Un
 * contour présent dans toutes les images (le décor) ne se redessine pas.
 */
export function superposer(images, l, h) {
  const bords = images.map((b) => contours(b, l, h)), n = images.length, derniere = images[n - 1], r = Buffer.alloc(l * h * 3);
  for (let i = 0; i < l * h; i++) {
    const p = i * 3, gris = (0.2126 * derniere[p] + 0.7152 * derniere[p + 1] + 0.0722 * derniere[p + 2]) * 0.42;
    let rouge = gris, vert = gris, bleu = gris, fixe = 255;
    for (let k = 0; k < n; k++) if (bords[k][i] < fixe) fixe = bords[k][i];
    for (let k = 0; k < n; k++) {
      const a = Math.min(1, Math.max(0, (bords[k][i] - fixe - 18) / 40));
      if (!a) continue;
      const t = TEINTES[Math.round(k / Math.max(1, n - 1) * (FANTOMES - 1))];
      rouge += a * (t[0] - rouge); vert += a * (t[1] - vert); bleu += a * (t[2] - bleu);
    }
    r[p] = rouge; r[p + 1] = vert; r[p + 2] = bleu;
  }
  return r;
}

const SONS_DE_CONTACT = new Set(['pas', 'chute', 'choc', 'coup', 'ecrase', 'bois', 'verre', 'goutte', 'tampon', 'grave', 'papier']);
/** Les contacts à regarder : ceux que la scène déclare (ses bruitages de choc), les plus forts d'abord, six au plus. */
export function choisirContacts(gestes = [], instants = [], duree = Infinity, max = 6) {
  const l = [...instants.map((t) => ({t: Number(t), son: null, force: 2})), ...gestes.filter((g) => SONS_DE_CONTACT.has(g.son)).map((g) => ({t: Number(g.t), son: g.son, force: Number(g.force ?? 0.6)}))]
    .filter((g) => Number.isFinite(g.t) && g.t >= 0 && g.t < duree).sort((a, b) => b.force - a.force);
  const r = [];
  for (const g of l) if (r.length < max && r.every((x) => Math.abs(x.t - g.t) > 0.12)) r.push(g);
  return r.sort((a, b) => a.t - b.t);
}

/**
 * Relit une animation finie : les planches dans `dossier`, et les mesures. `gestes` : les bruitages déclarés par la scène
 * (window.toile.sons), `instants` : des contacts donnés à la main, `mouvement` : sa mesure, si elle est déjà faite. Rend {duree_s, images, fps, planches: [{fichier, quoi}],
 * points: [{t, defaut, mesure}], couture, attention}.
 */
export async function relireToile({video, dossier, gestes = [], instants = [], boucle = false, mouvement: dejaMesure = null, prog = () => {}} = {}) {
  const f = await ficheVideo(video), {fps, largeur: L, hauteur: H} = f;
  if (!L || !H) throw new Error('la taille de la vidéo est illisible');
  if (f.duree > DUREE_RELECTURE) throw new Error(`la relecture s’arrête à ${DUREE_RELECTURE / 60} minutes : relis l’animation par morceaux, ou lance derush-controle --film`);
  fs.mkdirSync(dossier, {recursive: true});
  prog('lecture');
  const images = [];
  const [raccords, mouvement] = await Promise.all([mesurerRaccords(video, {dossier, surImage: (b) => images.push(b)}), dejaMesure ?? mesurerMouvement(video).catch(() => null)]);
  const n = images.length;
  if (n < FANTOMES) throw new Error(raccords.ok ? 'la vidéo est trop courte pour être relue' : raccords.pourquoi);
  const blocs = parBlocs(images), force = forces(blocs);
  const ecarts = images.map((b, k) => { if (!k) return 0; let s = 0; const a = images[k - 1]; for (let i = 0; i < b.length; i++) s += Math.abs(b[i] - a[i]); return s / b.length; });
  const coupes = trouverCoupes(ecarts), duree = n / fps, forme = L / H;
  const points = [], fichier = (nom) => path.join(dossier, nom);
  const reparties = (cases) => Array.from({length: cases}, (_, k) => Math.round((k + 0.5) / cases * n - 0.5));
  const rapides = gestesRapides(force, coupes, fps), contacts = choisirContacts(gestes, instants, duree);

  // ——— les planches : chacune sort ses images de son côté, trois à la fois ———
  prog('planches');
  const attente = [];
  let libres = 3;
  const place = async (travail) => {
    if (libres > 0) libres--; else await new Promise((ok) => attente.push(ok));
    try { return await travail(); } finally { if (attente.length) attente.shift()(); else libres++; }
  };
  const prendre = (numeros, o) => place(() => sortir(video, fps, numeros, o));
  const planches = await Promise.all([
    // le film entier
    (async () => {
      const cases = Math.min(24, n), l = pair(forme >= 1.2 ? 300 : forme > 0.8 ? 230 : 190), h = pair(l / forme), numeros = reparties(cases);
      const vues = await prendre(numeros, {l, h});
      await assembler(numeros.map((i, k) => ({image: vues[k], texte: temps(i / fps)})), {l, h, colonnes: forme >= 1.2 ? 6 : 8, sortie: fichier('planche.jpg')});
      return {fichier: fichier('planche.jpg'), quoi: `le film entier en ${cases} images. Une pose claire par temps ; le héros reconnaissable à sa silhouette`};
    })(),
    // les fantômes
    rapides.length ? (async () => {
      const cadres = rapides.map((r) => cadreMobile(blocs, r.de, r.a)), f = formeDesCases(cadres, L, H), l = 560, h = pair(l / f);
      const cases = await Promise.all(rapides.map(async (r, i) => {
        const vues = await prendre(Array.from({length: FANTOMES}, (_, k) => r.de + k), {cadre: enPoints(cadres[i], L, H, f), l, h});
        return {image: superposer(vues, l, h), texte: `${temps(r.de / fps)} à ${temps(r.a / fps)}`};
      }));
      await assembler(cases, {l, h, colonnes: cases.length, sortie: fichier('fantomes.jpg')});
      return {fichier: fichier('fantomes.jpg'), quoi: 'les gestes les plus rapides : les contours de neuf images de suite, du bleu (la première) au rouge (la dernière). L’arc est une courbe ; l’écart entre deux couleurs grandit puis se resserre ; un contour seul, loin des autres, est un saut'};
    })() : null,
    // les contacts
    contacts.length ? (async () => {
      // la première image qui montre le contact : l'arrondi donnerait parfois celle d'avant, le pied encore en l'air
      const au = contacts.map((g) => Math.min(n - 1, Math.max(0, Math.ceil(g.t * fps - 0.25))));
      const cadres = au.map((i) => cadreMobile(blocs, i - 4, i + 4)), f = formeDesCases(cadres, L, H), l = f < 0.85 ? 270 : 330, h = pair(l / f);
      const rangs = await Promise.all(contacts.map(async (g, r) => {
        const vues = await prendre([-2, -1, 0, 1, 2].map((d) => Math.min(n - 1, Math.max(0, au[r] + d))), {cadre: enPoints(cadres[r], L, H, f), l, h});
        return vues.map((image, k) => ({image, texte: k === 2 ? `${temps(g.t)}${g.son ? ` (${g.son})` : ''}` : `${k > 2 ? '+' : '-'}${Math.abs(k - 2)}`}));
      }));
      await assembler(rangs.flat(), {l, h, colonnes: 5, bas: 32, sortie: fichier('contacts.jpg')});   // la légende dessous : elle cacherait les pieds
      return {fichier: fichier('contacts.jpg'), quoi: 'les contacts : deux images avant, l’instant du son, deux après. Au milieu, ça touche vraiment ; l’écrasement vient après, jamais avant ; rien ne traverse le sol'};
    })() : null,
    // la couture d'une boucle
    boucle ? (async () => {
      const l = pair(forme >= 1 ? 520 : 380), h = pair(l / forme), vues = await prendre([n - 1, 0], {l, h}), diff = Buffer.alloc(vues[0].length);
      for (let p = 0; p < diff.length; p++) diff[p] = Math.min(255, 8 * Math.abs(vues[0][p] - vues[1][p]));
      await assembler([{image: vues[0], texte: 'dernière'}, {image: vues[1], texte: 'première'}, {image: diff, texte: 'différence × 8'}], {l, h, colonnes: 3, sortie: fichier('couture.jpg')});
      return {fichier: fichier('couture.jpg'), quoi: 'la dernière image, la première, et leur différence multipliée par huit : elle doit ressembler à celle de deux images voisines'};
    })() : null,
    // en tout petit
    (async () => {
      const l = 160, h = pair(l / forme);
      const vues = (await prendre(reparties(8), {l, h})).map((b) => { const g = Buffer.alloc(b.length); for (let p = 0; p < b.length; p += 3) g[p] = g[p + 1] = g[p + 2] = Math.round(0.2126 * b[p] + 0.7152 * b[p + 1] + 0.0722 * b[p + 2]); return g; });
      await assembler(vues.map((image) => ({image})), {l, h, colonnes: 8, sortie: fichier('petit.jpg')});
      return {fichier: fichier('petit.jpg'), quoi: 'le film en 160 points de large, en gris. Le héros et son geste s’y reconnaissent sans la couleur'};
    })(),
  ]).then((l) => l.filter(Boolean));

  let couture = null;
  if (boucle) {
    let s = 0;
    for (let i = 0; i < 4096; i++) s += Math.abs(images[0][i] - images[n - 1][i]);
    const voisins = [1, 2, 3, n - 1, n - 2, n - 3].filter((k) => k > 0 && k < n).map((k) => ecarts[k]), moyenne = voisins.reduce((a, b) => a + b, 0) / voisins.length;
    couture = {ecart: arrondi(s / 4096), voisines: arrondi(moyenne), ok: s / 4096 <= 1.5 * moyenne + 0.35};
    if (!couture.ok) points.push({t: arrondi((n - 1) / fps), defaut: 'la boucle saute', mesure: `${String(couture.ecart).replace('.', ',')} de la dernière à la première image, ${String(couture.voisines).replace('.', ',')} entre deux voisines`});
  }

  // ——— les mesures, en une liste ———
  for (const s of sautsLocaux(blocs, coupes)) points.push({t: arrondi(s.image / fps), defaut: `une partie de l’image saute d’un coup, ${s.ou}`, mesure: `${String(s.saut).replace('.', ',')} sur cette image, ${String(s.autour).replace('.', ',')} au plus autour`});
  for (const p of raccords?.parasites ?? []) points.push({t: p.t, defaut: p.genre === 'noir' ? 'une image noire entre deux plans' : 'une image qui n’a rien à voir', mesure: `${p.images} image${p.images > 1 ? 's' : ''}`});
  for (const p of raccords?.cadences ?? []) points.push({t: p.de, defaut: 'le mouvement saccade', mesure: `${String(p.ips).replace('.', ',')} images par seconde sur ${String(p.sur).replace('.', ',')}, jusqu’à ${temps(p.a)}`});
  for (const p of raccords?.eclairs ?? []) points.push({t: p.de, defaut: 'plus de trois éclairs par seconde', mesure: `jusqu’à ${temps(p.a)}`});
  for (const p of raccords?.claquements ?? []) points.push({t: p.t, defaut: 'un claquement dans le son', mesure: `${String(p.db).replace('.', ',')} dB au-dessus du reste`});
  for (const p of mouvement?.figes ?? []) if (p.a < duree - 0.1) points.push({t: p.de, defaut: 'l’image est figée', mesure: `${String(p.duree).replace('.', ',')} s`});
  for (const p of mouvement?.vides ?? []) points.push({t: p.de, defaut: 'des images vides', mesure: `${p.images} images`});
  points.sort((a, b) => a.t - b.t);
  return {video: path.resolve(video), duree_s: arrondi(duree), images: n, fps: arrondi(fps, 3), planches, contacts, gestes_rapides: rapides.map((r) => ({de: arrondi(r.de / fps), a: arrondi(r.a / fps)})), points, couture, graphe: mouvement?.graphe ?? null, fin_tenue_s: mouvement?.fin_tenue_s ?? null};
}

/** La relecture en quelques lignes de texte (pour les commandes données à l'IA). */
export function direRelecture(r, depuis = process.cwd()) {
  const l = [`Relecture de ${path.basename(r.video)} (${temps(r.duree_s)}, ${r.images} images). Ouvre chaque planche :`];
  for (const p of r.planches) l.push(`  ${path.relative(depuis, p.fichier) || p.fichier} : ${p.quoi}.`);
  if (!r.contacts.length) l.push('  (Aucun contact connu : donne leurs instants avec --instants 1.2,3.4, ou déclare les bruitages de la scène.)');
  l.push(r.points.length ? 'Ce que la mesure signale (à regarder, pas forcément à corriger) :' : 'La mesure ne signale rien : ni saut, ni image figée, ni image vide, ni saccade.');
  for (const p of r.points.slice(0, 12)) l.push(`  ${temps(p.t).padStart(8)} | ${p.defaut} | ${p.mesure}`);
  if (r.points.length > 12) l.push(`  et ${r.points.length - 12} de plus.`);
  if (r.couture?.ok) l.push(`La boucle se referme bien (${String(r.couture.ecart).replace('.', ',')} à la couture, ${String(r.couture.voisines).replace('.', ',')} entre deux images voisines).`);
  l.push('Juge comme si un autre l’avait animé, en sept lignes au plus : temps | défaut | ce que tu vois | la correction. Dis ce que tu n’as pas pu vérifier (le son, si tu n’entends pas). Corrige, rends, relis : trois tours au plus.');
  return l;
}
