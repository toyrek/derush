// toile.js — l'aide des toiles de Dérush. Aucune dépendance.
// Une toile est une page qui dessine exactement l'instant t : window.renderAt(t). Rien ici ne lit l'horloge : le même
// t donne toujours la même image. Importe ce qu'il te faut :
//   import {preparer, pret, avancee, rampe, courbes, bezier, ressort, graine, alea, bruit, tenu, battements} from './toile.js';
// Pour donner du poids et de la vie : ressortDe, poses, traine, secousse, volume, saut.

/** Garde v entre min et max. */
export const borne = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Une simulation à pas fixe. Revenir à un instant passé reconstruit exactement la même scène. */
export function parPas(frequence, recommencer, avancer) {
  let pas = -1;
  return t => {
    const cible = Math.max(0, Math.round(t * frequence));
    if (pas < 0 || cible < pas) { recommencer(); pas = 0; }
    while (pas < cible) { pas++; avancer(1 / frequence, pas / frequence); }
  };
}
/** Entre a et b, à la proportion p (0 donne a, 1 donne b). */
export const melange = (a, b, p) => a + (b - a) * p;
/** L'avancée, de 0 à 1, d'un geste qui part à `debut` et dure `duree` secondes. */
export const avancee = (t, debut, duree) => borne((t - debut) / Math.max(1e-6, duree));
/** Une valeur qui va de v0 à v1 entre les instants t0 et t1, le long d'une courbe (droite par défaut). */
export const rampe = (t, t0, t1, v0 = 0, v1 = 1, courbe = (p) => p) => melange(v0, v1, courbe(avancee(t, t0, t1 - t0)));

/**
 * Une courbe de Bézier comme en CSS : bezier(0.16, 1, 0.3, 1) rend une fonction p → valeur.
 * Une entrée : bezier(0.16, 1, 0.3, 1). Une sortie : bezier(0.7, 0, 0.84, 0). Un petit saut : bezier(0.34, 1.56, 0.64, 1).
 */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (u) => ((ax * u + bx) * u + cx) * u;
  const Y = (u) => ((ay * u + by) * u + cy) * u;
  const dX = (u) => (3 * ax * u + 2 * bx) * u + cx;
  return (p) => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let u = p;
    for (let i = 0; i < 8; i++) { const e = X(u) - p; const d = dX(u); if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break; u -= e / d; }
    // si la recherche rapide s'égare, on coupe l'intervalle en deux
    if (!(u >= 0 && u <= 1) || Math.abs(X(u) - p) > 1e-4) { let a = 0, b = 1; u = p; for (let i = 0; i < 32; i++) { const e = X(u) - p; if (Math.abs(e) < 1e-6) break; if (e > 0) b = u; else a = u; u = (a + b) / 2; } }
    return Y(u);
  };
}
/** Les courbes de tous les jours : p de 0 à 1, résultat de 0 à 1. */
export const courbes = {
  droite: (p) => p,
  /** Arrive en douceur (l'essentiel du chemin au début) : une entrée. */
  entree: bezier(0.16, 1, 0.3, 1),
  /** Part en douceur et file (une sortie d'écran) : à faire durer moitié moins que l'entrée. */
  sortie: bezier(0.7, 0, 0.84, 0),
  /** Part et arrive en douceur : un déplacement d'un point à un autre. */
  aller: bezier(0.65, 0, 0.35, 1),
  /** Dépasse un peu, puis revient : un petit saut joyeux. */
  saut: bezier(0.34, 1.56, 0.64, 1),
};

/**
 * Un ressort, écrit comme une fonction du temps (jamais une vitesse qu'on additionne d'image en image) : 0 au départ,
 * 1 à l'arrivée. `s` = les secondes écoulées depuis le départ. `amorti` : 1 se pose sans dépasser (texte, interface),
 * 0,8 dépasse une fois (objet, logo), 0,5 rebondit deux fois (personnage). `frequence` : la vivacité, en allers-retours
 * par seconde.
 */
export function ressort(s, {amorti = 1, frequence = 2.2} = {}) {
  if (s <= 0) return 0;
  const w = 2 * Math.PI * frequence;
  const z = Math.max(0.05, amorti);
  if (Math.abs(z - 1) < 1e-4) return 1 - Math.exp(-w * s) * (1 + w * s);
  if (z < 1) { const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * s) * (Math.cos(wd * s) + (z * w / wd) * Math.sin(wd * s)); }
  const r = Math.sqrt(z * z - 1);
  const a = -w * (z - r), b = -w * (z + r);
  return 1 - (b * Math.exp(a * s) - a * Math.exp(b * s)) / (b - a);
}

/**
 * Un ressort réglé comme on y pense : la durée du geste à l'œil, et sa part de rebond (0 se pose, 0,3 rebondit un peu,
 * 0,6 joue). S'emploie avec ressort() : ressort(t - 1, ressortDe({duree: 0.5, rebond: 0.3})).
 * Ces deux réglages sont ceux de Motion (motiondivision/motion, licence MIT) : visualDuration et bounce.
 */
export const ressortDe = ({duree = 0.5, rebond = 0} = {}) => ({amorti: borne(1 - rebond, 0.05, 1), frequence: 1 / (1.2 * Math.max(0.01, duree))});

/**
 * Des poses qui s'enchaînent, reliées par un ressort : poses(t, [[0, 0], [1.2, 0.4], [1.5, -0.2]], {frequence: 3, amorti: 0.6}).
 * Une pose = [instant, valeur], dans l'ordre du temps ; la valeur est un nombre, ou une liste ([x, y, z]). Une pose qui
 * arrive avant la fin de la précédente garde son élan, comme un vrai corps. Un troisième élément change le ressort de
 * cette pose seule : [2, 1, {frequence: 6}].
 */
export function poses(t, liste, reglage = {}) {
  const depart = liste[0][1];
  const plusieurs = Array.isArray(depart);
  let v = plusieurs ? [...depart] : depart;
  for (let i = 1; i < liste.length && t > liste[i][0]; i++) {
    const [debut, valeur, propre] = liste[i];
    const avant = liste[i - 1][1];
    const p = ressort(t - debut, propre ? {...reglage, ...propre} : reglage);
    if (plusieurs) v = v.map((x, k) => x + (valeur[k] - avant[k]) * p);
    else v += (valeur - avant) * p;
  }
  return v;
}

/**
 * Un bout souple qui suit avec du retard, puis dépasse et se calme (une oreille, une queue, un fil, une caméra portée) :
 * traine((s) => tete(s), t, {frequence: 3, amorti: 0.35}). `f` rend un nombre ou une liste, pour n'importe quel instant,
 * même avant 0. C'est la réponse d'un ressort accroché à f, relue depuis son passé récent : toujours une fonction de t.
 */
export function traine(f, t, {frequence = 3, amorti = 0.4, pas = 1 / 120} = {}) {
  const w = 2 * Math.PI * frequence;
  const z = borne(amorti, 0.1, 0.99);
  const wd = w * Math.sqrt(1 - z * z);
  const n = Math.ceil(Math.min(3, 4.6 / (z * w)) / pas);   // au-delà, il ne reste qu'un centième du mouvement
  let somme = 0;
  let total = null;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * pas;
    const poids = Math.exp(-z * w * s) * Math.sin(wd * s);
    const v = f(t - s);
    somme += poids;
    if (Array.isArray(v)) total = v.map((x, k) => (total?.[k] ?? 0) + x * poids);
    else total = (total ?? 0) + v * poids;
  }
  return Array.isArray(total) ? total.map((x) => x / somme) : total / somme;
}

/** Un choc qui s'éteint, de part et d'autre de zéro, à partir de s = 0 : une caméra secouée, une antenne qui vibre. */
export const secousse = (s, {vif = 5, eteint = 9} = {}) => (s <= 0 ? 0 : Math.exp(-eteint * s) * Math.sin(2 * Math.PI * vif * s));

/** Un corps qui s'étire ou s'écrase en gardant son volume : volume(0.8) rend [largeur, hauteur, profondeur]. */
export const volume = (hauteur) => { const c = 1 / Math.sqrt(Math.max(0.05, hauteur)); return [c, hauteur, c]; };

/** Le poids se lit dans le temps : un corps léger prend peu d'élan, reste en l'air et s'écrase à peine ; un lourd, l'inverse. */
export const POIDS = {
  leger: {elan: 0.22, vol: 0.62, ecrase: 0.86, vif: 3.6, eteint: 8},
  moyen: {elan: 0.32, vol: 0.52, ecrase: 0.78, vif: 3.2, eteint: 8},
  lourd: {elan: 0.46, vol: 0.42, ecrase: 0.68, vif: 2.6, eteint: 7},
};
/**
 * Un saut et son poids. saut(t, {debut: 1, haut: 0.4, poids: 'leger'}) rend :
 *   p       l'avancée du trajet au sol, de 0 à 1 (pour sauter d'un endroit à un autre) ;
 *   y       la hauteur ; vol : de 0 à 1 pendant le vol, sinon null ;
 *   etire   la hauteur du corps (1 au repos), à donner à volume() ;
 *   plie    les jambes : 0 tendues, 1 accroupies.
 * tempsSaut(…) rend {decolle, touche} : les instants du départ et du contact, pour un son, une poussière, une secousse.
 */
export function tempsSaut({debut = 0, poids = 'leger', ...propre} = {}) {
  const r = {...(POIDS[poids] ?? POIDS.leger), ...propre};
  return {...r, debut, decolle: debut + r.elan, touche: debut + r.elan + r.vol};
}
export function saut(t, reglage = {}) {
  const {debut, decolle, touche, elan, vol, ecrase, vif, eteint} = tempsSaut(reglage);
  const haut = reglage.haut ?? 0.4;
  const vitesse = 4 * haut / vol;         // celle du départ et du contact, en hauteurs par seconde
  const tendu = 1 + (1 - ecrase) * 0.9 * Math.min(1, vitesse / 5);   // le corps au départ et juste avant le contact : un petit saut l'étire peu
  const tasse = 1 - (1 - ecrase) * 0.6;   // dans l'élan, ce sont les jambes qui plient : le corps ne s'écrase vraiment qu'à la chute
  if (t <= debut) return {p: 0, y: 0, vol: null, etire: 1, plie: 0};
  if (t < decolle) {
    // l'élan : descendre sans se presser, puis se détendre d'un coup, à une vitesse proche de celle du départ
    const u = (t - debut) / elan;
    const fin = 1 - borne(2 * (tendu - tasse) / (1.5 * vitesse * elan), 0.28, 0.6);
    const bas = u < fin ? Math.sin(u / fin * Math.PI / 2) ** 1.4 : 1;
    const part = u < fin ? 0 : ((u - fin) / (1 - fin)) ** 2;
    return {p: 0, y: 0, vol: null, etire: melange(melange(1, tasse, bas), tendu, part), plie: bas * (1 - part)};
  }
  if (t < touche) {
    const u = (t - decolle) / vol;
    return {p: u, y: 4 * haut * u * (1 - u), vol: u, etire: 1 + (tendu - 1) * Math.abs(2 * u - 1) ** 1.6, plie: 0.55 * Math.sin(Math.PI * u) ** 0.8};
  }
  // le contact : le corps finit sa course à la vitesse de sa chute, s'écrase, puis se calme (une masse sur un ressort).
  // Plus vite, la tête claquerait vers le bas ; un tout petit saut n'a pas de quoi l'écraser en entier
  const s = t - touche;
  const mou = eteint / (2 * Math.PI * vif);
  const plein = (1 - ecrase) * Math.sqrt(1 + mou * mou) * Math.exp(mou * Math.atan(1 / mou));   // ce qu'il faut pour s'écraser à « ecrase »
  const w = borne(1.3 * vitesse / plein, 7, 2 * Math.PI * vif);
  const creux = Math.min(plein, 1.3 * vitesse / w);
  const etire = 1 + Math.exp(-mou * w * s) * ((tendu - 1) * Math.cos(w * s) - creux * Math.sin(w * s));
  return {p: 1, y: 0, vol: null, etire, plie: borne((1 - etire) / (1 - ecrase) * 0.9, 0, 1)};
}

/** Un tirage au hasard qui se répète : alea(42) rend une fonction () → nombre entre 0 et 1, toujours la même suite. */
export function alea(graine_ = 1) {
  let a = (graine_ >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
/**
 * Remplace Math.random par un tirage à graine : à appeler une fois, en haut de la page, quand une bibliothèque tire au
 * hasard toute seule (three.quarks, roughjs sans graine). Rend la fonction de tirage.
 */
export function graine(n = 1) { const r = alea(n); Math.random = r; return r; }
/** Un nombre au hasard qui ne dépend que de ses entrées (une case, un numéro de trait) : hasard(3, 7) est toujours le même. */
export function hasard(...n) { let h = 2166136261; for (const v of n) { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
/**
 * Un bruit doux à une dimension (une valeur qui se promène entre -1 et 1) : un tremblement de main, une lumière qui
 * respire. bruit(t * 0.8, 3) : la même courbe pour la même graine.
 */
export function bruit(x, graine_ = 0) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return melange(hasard(i, graine_) * 2 - 1, hasard(i + 1, graine_) * 2 - 1, u);
}
/**
 * Le temps « tenu » : l'image ne change que toutes les `pose` images (un dessin à la main se fait à 2 ou 3 images par
 * pose). tenu(t, 30, 3) rend le temps du début de la pose.
 */
export const tenu = (t, fps, pose = 2) => Math.floor(t * fps / pose + 1e-6) * pose / fps;
/** La grille de temps d'une musique : {images, secondes, instant(n)} pour un tempo donné. */
export function battements({bpm, fps}) {
  const images = Math.round(fps * 60 / bpm);
  return {images, secondes: images / fps, instant: (n) => n * images / fps};
}

/**
 * Déclare la toile et prépare son canevas : preparer({duree: 6, fps: 30, largeur: 1920, hauteur: 1080}) rend
 * {toile, canvas, ctx, L, H}. Le canevas est celui de la page (<canvas id="toile">), créé s'il manque.
 */
export function preparer({duree, fps = 30, largeur = 1920, hauteur = 1080, boucle = false, suite = false, contexte = '2d'} = {}) {
  window.__ready = false;
  window.toile = {duree, fps, largeur, hauteur, boucle, suite};
  let canvas = document.getElementById('toile');
  if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'toile'; document.body.appendChild(canvas); }
  canvas.width = largeur;
  canvas.height = hauteur;
  canvas.style.cssText = `display:block;width:${largeur}px;height:${hauteur}px`;
  return {toile: window.toile, canvas, ctx: contexte ? canvas.getContext(contexte) : null, L: largeur, H: hauteur};
}
/**
 * Le format d'une page qui remplit la fenêtre du rendu, au lieu d'un canevas de taille fixe : {L, H, net}. La fenêtre
 * fait 1920 × 1080 par défaut ; un autre format se demande au rendu (derush-toile … --largeur 1080 --hauteur 1920).
 * `net` : le nombre de points par pixel (--echelle 2 en donne deux), à donner au canevas pour que l'image reste nette.
 */
export const fenetre = () => ({L: window.innerWidth, H: window.innerHeight, net: window.devicePixelRatio || 1});
/**
 * L'angle vertical d'une caméra 3D, en degrés, réglé pour une image 16:9. Dans une image plus étroite (verticale,
 * carrée), il s'ouvre pour garder la même largeur de décor au lieu de la couper.
 */
export function champVertical(angle, forme, reference = 16 / 9) {
  if (forme >= reference) return angle;
  return 2 * Math.atan(Math.tan(angle * Math.PI / 360) * reference / forme) * 180 / Math.PI;
}
/** Charge une image du dossier de la page : `const photo = await image('fond.jpg')`. */
export const image = (src) => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error(`image introuvable : ${src}`)); im.src = src; });
/**
 * Dit que la page est prête, une fois les polices et tout ce qu'on lui donne chargés : pret(document.fonts.load('96px Titre'), image('fond.jpg')).
 * Hors d'un rendu (la page ouverte dans un navigateur), elle joue en boucle, pour regarder.
 */
export async function pret(...attentes) {
  try {
    await Promise.all(attentes);
    if (document.fonts?.ready) await document.fonts.ready;
  } catch (e) { window.__bootFailed = String(e?.message ?? e); throw e; }
  if (typeof window.renderAt !== 'function') { window.__bootFailed = 'window.renderAt(t) manque : la page doit le définir avant d’appeler pret().'; return; }
  window.renderAt(0);
  window.__ready = true;
  if (!new URLSearchParams(location.search).has('render')) {
    const d = window.toile?.duree || 1;
    const t0 = performance.now();
    const tour = () => { window.renderAt(((performance.now() - t0) / 1000) % d); requestAnimationFrame(tour); };
    requestAnimationFrame(tour);
  }
}
