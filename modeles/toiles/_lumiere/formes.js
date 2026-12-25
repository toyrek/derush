// formes.js — des formes souples pour les pages éclairées par Glint : une silhouette lisse, une surface dont les points
// bougent à chaque image, un tuyau qui plie (un bras, un fil, un sourcil), un objet rond qui bascule sans glisser.
import * as THREE from 'three';
import {borne, melange} from './toile.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * Une silhouette de révolution par quelques points [hauteur, rayon] : une spline dont même la courbure est continue, fermée en
 * boule à ses deux bouts. Un pli de la courbe se verrait tout de suite dans la lumière. Rend rayon(hauteur) et
 * rangs(combien) : des [hauteur, rayon] à écart égal le long de la courbe, pour une maille régulière.
 */
export function silhouetteLisse(points) {
  const n = points.length, u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + Math.sqrt(Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])));
  const pas = u.slice(1).map((x, i) => x - u[i]);
  const elan = (i, j, k) => Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]) / pas[k] * 1.12;
  // les pentes aux points : un système à trois diagonales, les bouts imposés
  const pentes = (y, debut, fin) => {
    const m = [debut], c = [0], d = [debut];
    for (let i = 1; i < n - 1; i++) {
      const g = pas[i], h = pas[i - 1], r = 3 * (g * (y[i] - y[i - 1]) / h + h * (y[i + 1] - y[i]) / g), p = 2 * (g + h) - g * c[i - 1];
      c[i] = h / p; d[i] = (r - g * d[i - 1]) / p;
    }
    m[n - 1] = fin;
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return m;
  };
  const H = points.map((p) => p[0]), R = points.map((p) => p[1]);
  const mH = pentes(H, 0, 0), mR = pentes(R, elan(1, 0, 0), -elan(n - 1, n - 2, n - 2));
  const en = (y, m, i, f) => { const g = pas[i], a = f * f, b = a * f; return (2 * b - 3 * a + 1) * y[i] + (b - 2 * a + f) * g * m[i] + (3 * a - 2 * b) * y[i + 1] + (b - a) * g * m[i + 1]; };
  const table = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 160; k++) table.push([en(H, mH, i, k / 160), Math.max(0, en(R, mR, i, k / 160)), 0]);
  table.push([H[n - 1], 0, 0]);
  for (let i = 1; i < table.length; i++) table[i][2] = table[i - 1][2] + Math.hypot(table[i][0] - table[i - 1][0], table[i][1] - table[i - 1][1]);
  const chercher = (colonne, x) => {
    let a = 0, b = table.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (table[m][colonne] <= x) a = m; else b = m; }
    const f = borne((x - table[a][colonne]) / (table[b][colonne] - table[a][colonne] || 1));
    return [melange(table[a][0], table[b][0], f), melange(table[a][1], table[b][1], f)];
  };
  const longueur = table.at(-1)[2];
  return {rayon: (h) => chercher(0, h)[1], rangs: (combien) => Array.from({length: combien + 1}, (_, i) => chercher(2, longueur * i / combien))};
}

/** Une surface en grille, dont les points se recalculent à chaque image. */
export function grille(lignes, colonnes, {fermee = false} = {}) {
  const g = new THREE.BufferGeometry();
  const n = (lignes + 1) * (colonnes + 1);
  const index = [];
  for (let i = 0; i < lignes; i++) for (let j = 0; j < colonnes; j++) { const a = i * (colonnes + 1) + j, b = a + 1, c = a + colonnes + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  g.setIndex(index);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const uv = new Float32Array(n * 2);
  for (let i = 0; i <= lignes; i++) for (let j = 0; j <= colonnes; j++) uv.set([j / colonnes, i / lignes], (i * (colonnes + 1) + j) * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData = {lignes, colonnes, fermee};
  return g;
}
/** Range les points d'une grille, puis calcule ses normales d'après ses voisins (sans couture si elle se referme). */
export function placer(g, point) {
  const {lignes, colonnes, fermee} = g.userData;
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  const v = V();
  for (let i = 0; i <= lignes; i++) for (let j = 0; j <= colonnes; j++) { point(i, j, v); v.toArray(P, (i * (colonnes + 1) + j) * 3); }
  const k = (i, j) => (i * (colonnes + 1) + j) * 3;
  const a = V(), b = V();
  for (let i = 0; i <= lignes; i++) for (let j = 0; j <= colonnes; j++) {
    const jm = fermee ? (j === 0 ? colonnes - 1 : j - 1) : Math.max(0, j - 1), jp = fermee ? (j === colonnes ? 1 : j + 1) : Math.min(colonnes, j + 1);
    const im = Math.max(0, i - 1), ip = Math.min(lignes, i + 1);
    const p = k(i, jp), m = k(i, jm), q = k(ip, j), r = k(im, j);
    a.set(P[p] - P[m], P[p + 1] - P[m + 1], P[p + 2] - P[m + 2]);
    b.set(P[q] - P[r], P[q + 1] - P[r + 1], P[q + 2] - P[r + 2]);
    a.cross(b).normalize().toArray(N, k(i, j));
  }
  // une pointe, un pôle : tous les points d'un rang s'y rejoignent, la surface n'y a plus de sens. Il lui vient du rang voisin,
  // sinon la lumière y devient infinie (un point blanc qui brûle).
  for (const [i, voisin] of [[0, 1], [lignes, lignes - 1]]) {
    if (Math.hypot(P[k(i, 0)] - P[k(i, colonnes >> 1)], P[k(i, 0) + 1] - P[k(i, colonnes >> 1) + 1], P[k(i, 0) + 2] - P[k(i, colonnes >> 1) + 2]) > 1e-7) continue;
    a.set(0, 0, 0);
    for (let j = 0; j < colonnes; j++) { const m = k(voisin, j); a.x += N[m]; a.y += N[m + 1]; a.z += N[m + 2]; }
    a.normalize();
    for (let j = 0; j <= colonnes; j++) a.toArray(N, k(i, j));
  }
  g.attributes.position.needsUpdate = true;
  g.attributes.normal.needsUpdate = true;
  g.computeBoundingSphere();
}

/** Un membre souple entre deux points, qui plie en son milieu : un bras, une jambe, un fil. */
export class Tuyau {
  constructor(matiere, {anneaux = 26, tours = 20} = {}) {
    this.g = grille(anneaux, tours, {fermee: true});
    this.maille = new THREE.Mesh(this.g, matiere);
    this.maille.frustumCulled = false;
  }
  /** a, b : les bouts ; coude : le point qui tire le milieu ; r0, r1 : l'épaisseur aux bouts. */
  tendre(a, coude, b, r0, r1) {
    const {lignes, colonnes} = this.g.userData;
    const c = V(), d = V(), n = V(), bi = V(), repere = V(0.13, 0.21, 1).normalize();
    placer(this.g, (i, j, v) => {
      if (j === 0) {
        const s = i / lignes;
        c.copy(a).multiplyScalar((1 - s) ** 2).addScaledVector(coude, 2 * s * (1 - s)).addScaledVector(b, s * s);
        d.copy(coude).sub(a).multiplyScalar(2 * (1 - s)).addScaledVector(b, 2 * s).addScaledVector(coude, -2 * s).normalize();
        n.copy(repere).addScaledVector(d, -repere.dot(d)).normalize();
        bi.crossVectors(d, n);
        this.r = melange(r0, r1, s);
      }
      const o = j / colonnes * Math.PI * 2;
      v.copy(c).addScaledVector(n, Math.cos(o) * this.r).addScaledVector(bi, Math.sin(o) * this.r);
    });
    return d.copy(b).sub(coude).normalize();
  }
}

/**
 * Un objet rond posé sur une table qui bascule sans glisser : `rangs` est sa silhouette, [hauteur, rayon] de bas en haut, en
 * mètres. bascule(angle) rend [x, y], la place de son pied (le bas de son axe) pour qu'il touche la table là où il roule.
 * L'angle est en radians, positif quand il penche vers la droite : objet.rotation.z = -angle.
 */
export function bascule(rangs) {
  const long = [0];
  for (let i = 1; i < rangs.length; i++) long.push(long[i - 1] + Math.hypot(rangs[i][0] - rangs[i - 1][0], rangs[i][1] - rangs[i - 1][1]));
  return (angle) => {
    const c = Math.cos(angle), s = Math.sin(Math.abs(angle)), sens = Math.sign(angle) || 1;
    // le point le plus bas du flanc vers lequel il penche, et le chemin qu'il a roulé pour y arriver
    let bas = Infinity, k = 0;
    for (let i = 0; i < rangs.length; i++) { const y = rangs[i][0] * c - rangs[i][1] * s; if (y < bas) { bas = y; k = i; } }
    const [h, r] = rangs[k];
    return [sens * (long[k] - (h * s + r * c)), -bas];
  };
}
