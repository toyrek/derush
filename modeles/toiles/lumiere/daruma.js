// daruma.js — l'objet filmé dans cette page : un daruma laqué et son pinceau. Un exemple d'objet entier écrit en code : une
// silhouette tournée, une laque, un visage peint et de la vraie dorure. Tout est en millimètres ici, en mètres dans la scène.
import * as THREE from 'three';
import * as M from 'lumiere/materials.js';
import {canvasTex, lathe, mkC} from 'lumiere/glint.js';
import {borne} from './toile.js';
import {silhouetteLisse, grille, placer, bascule} from './formes.js';

const TAU = Math.PI * 2, RANGS = 150, TOURS = 176;
const L = 4096, H = 2048;                                  // la feuille peinte qui habille tout l'objet

/** Un coup de pinceau : il s'épaissit au milieu et s'affine aux bouts. points : [x, y] en millimètres. */
function coup(X, points, epais, {debut = 0.15, fin = 0.05} = {}) {
  const courbe = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
  const n = 60, gauche = [], droite = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, p = courbe.getPoint(s), d = courbe.getTangent(s);
    const e = epais / 2 * Math.max(debut * (1 - s) + fin * s, Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.06)) ** 0.75);
    gauche.push([p.x - d.y * e, p.y + d.x * e]); droite.push([p.x + d.y * e, p.y - d.x * e]);
  }
  X.beginPath();
  [...gauche, ...droite.reverse()].forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
  X.closePath(); X.fill();
}

/** Le daruma : {objet, pencher(angle, avant), peindre(p), oeil(p)}. haut : sa hauteur en mètres. */
export function creerDaruma(F, {haut = 0.16, laque = '#b8160f', or = '#e9b64f'} = {}) {
  const forme = silhouetteLisse([[0, 0], [0.055, 0.27], [0.33, 0.475], [0.68, 0.4], [0.92, 0.19], [1, 0]]);
  const rangs = forme.rangs(RANGS).map(([h, r]) => [h * haut, r * haut]);
  const fins = forme.rangs(1600).map(([h, r]) => [h * haut, r * haut]);
  const vOeil = fins.findIndex(([h]) => h >= 0.635 * haut) / 1600;   // où sont les yeux, le long de la silhouette
  const rOeil = forme.rayon(0.635) * haut;
  let longueur = 0;
  for (let i = 1; i < fins.length; i++) longueur += Math.hypot(fins[i][0] - fins[i - 1][0], fins[i][1] - fins[i - 1][1]);
  const parMmX = L / (TAU * rOeil * 1000), parMmY = H / (longueur * 1000);
  /** Un point du visage (en millimètres depuis le milieu des yeux) sur la peau de l'objet, à `leve` mètres au-dessus. */
  const surFace = (x, y, leve = 0, v = new THREE.Vector3()) => {
    const i = borne(vOeil + y * parMmY / H, 0, 1) * 1600, a = Math.min(1599, Math.floor(i)), f = i - a;
    const [h0, r0] = fins[a], [h1, r1] = fins[a + 1], angle = x * parMmX / L * TAU;
    const h = h0 + (h1 - h0) * f, r = r0 + (r1 - r0) * f, d = Math.hypot(h1 - h0, r1 - r0) || 1;
    const nr = (h1 - h0) / d, nh = -(r1 - r0) / d;
    return v.set((r + nr * leve) * Math.sin(angle), h + nh * leve, (r + nr * leve) * Math.cos(angle));
  };

  // ——— la peinture : deux feuilles, la couleur, et ce qui est en or (du métal pour de vrai) ———
  const peinture = mkC(L, H), dorure = mkC(L / 2, H / 2);
  const X = peinture.getContext('2d'), D = dorure.getContext('2d');
  X.fillStyle = laque; X.fillRect(0, 0, L, H);
  D.fillStyle = '#000'; D.fillRect(0, 0, L / 2, H / 2);
  for (const [C, k] of [[X, 1], [D, 0.5]]) C.setTransform(parMmX * k, 0, 0, -parMmY * k, L / 2 * k, H * (1 - vOeil) * k);
  const enOr = (trace) => { X.fillStyle = X.strokeStyle = or; trace(X); D.fillStyle = D.strokeStyle = '#00f'; trace(D); };
  const visage = (C) => { C.beginPath(); C.moveTo(0, 17); C.bezierCurveTo(9, 27, 33, 31, 41, 15); C.bezierCurveTo(49, -4, 38, -31, 0, -32); C.bezierCurveTo(-38, -31, -49, -4, -41, 15); C.bezierCurveTo(-33, 31, -9, 27, 0, 17); C.closePath(); };
  enOr((C) => { visage(C); C.lineWidth = 5; C.lineJoin = 'round'; C.stroke(); });
  visage(X); X.fillStyle = '#f6dfc4'; X.fill();
  D.fillStyle = '#000'; visage(D); D.fill();
  for (const c of [-1, 1]) {
    const joue = X.createRadialGradient(c * 27, -13, 0, c * 27, -13, 12);
    joue.addColorStop(0, 'rgba(232,92,70,.5)'); joue.addColorStop(1, 'rgba(232,92,70,0)');
    X.fillStyle = joue; X.beginPath(); X.arc(c * 27, -13, 12, 0, TAU); X.fill();
    X.fillStyle = '#fffdf8'; X.strokeStyle = '#15100e'; X.lineWidth = 1.7;
    X.beginPath(); X.arc(c * 17.5, 0, 11.6, 0, TAU); X.fill(); X.stroke();
    X.fillStyle = '#15100e';
    for (const [d, e] of [[0, 5.2], [3, 3.2], [-2.6, 2.6]]) coup(X, [[c * 6, 12 + d * 0.7], [c * 15, 19 + d], [c * 27, 20.5 + d], [c * (36 - Math.abs(d)), 13 + d * 1.2]], e, {debut: 0.35});
    for (const [d, e] of [[0, 3.6], [-3.6, 2.6], [-6.6, 1.9]]) coup(X, [[c * 7, -12 + d * 0.35], [c * 15, -15.5 + d * 0.9], [c * 25, -14.5 + d], [c * (32 + d * 0.8), -9.5 + d * 0.9]], e, {debut: 0.5});
    X.fillStyle = '#8c3a26'; coup(X, [[c * 1.4, -5.6], [c * 4.4, -7.4], [c * 5.4, -4.4]], 1.3);
  }
  X.fillStyle = '#a3170f'; coup(X, [[-9, -18.6], [-4, -16.4], [0, -17.1], [4, -16.4], [9, -18.6]], 3.1, {debut: 0.3, fin: 0.3});
  X.fillStyle = '#15100e'; X.beginPath(); X.arc(17.5, -0.4, 5.6, 0, TAU); X.fill();          // le premier œil, déjà peint
  enOr((C) => {
    for (const [x, b, e] of [[0, -78, 4.4], [-9, -74, 3.4], [9, -74, 3.4], [-17, -67, 2.6], [17, -67, 2.6]]) coup(C, [[x * 0.9, -41], [x, (b - 41) / 2], [x * 0.86, b]], e, {debut: 0.55});
    for (const c of [-1, 1]) for (const [x, y, r, e] of [[56, -22, 15, 4.2], [66, 14, 11, 3.4], [92, -30, 13, 3.6]]) {
      const pts = Array.from({length: 26}, (_, i) => { const a = i / 25 * 2.6 * Math.PI, q = r * (1 - i / 25 * 0.86); return [c * (x + Math.cos(a) * q), y + Math.sin(a) * q]; });
      coup(C, pts, e, {debut: 0.4});
    }
  });

  const mat = M.lacquer({color: '#ffffff', roughness: 0.34, peel: 0.35});
  mat.map = canvasTex(peinture, {aniso: 16}); mat.metalness = 1; mat.metalnessMap = canvasTex(dorure, {srgb: false, aniso: 16});
  const corps = new THREE.Mesh(grille(RANGS, TOURS, {fermee: true}), mat);
  placer(corps.geometry, (i, j, v) => { const [h, r] = rangs[i], a = (j / TOURS - 0.5) * TAU; v.set(Math.sin(a) * r, h, Math.cos(a) * r); });
  corps.name = 'daruma';

  // ——— le second œil : de l'encre qui suit le pinceau ———
  const C = 14, S = 128, encre = new THREE.Mesh(grille(C, S, {fermee: true}), M.lacquer({color: '#0d0a09', roughness: 0.25}));
  encre.name = 'second œil';
  const RAYON = 5.6, OX = -17.5, OY = -0.4, TOUR = 1.35 * TAU, v = new THREE.Vector3();
  const objet = new THREE.Group();
  objet.add(corps, encre);
  F.scene.add(F.shadow(objet));
  encre.castShadow = false;
  /** p de 0 à 1 : le pinceau tourne dans l'œil, l'encre remplit derrière lui. */
  const peindre = (p) => {
    encre.visible = p > 0;
    const ou = p * TOUR;
    placer(encre.geometry, (i, j, o) => {
      const a = j / S * TAU, plein = borne((ou - (a % TAU)) / 1.1), bord = 1 + 0.014 * Math.sin(a * 3 + 1) + 0.006 * Math.sin(a * 7);
      const r = i / C * RAYON * bord * Math.max(0.42 * borne(p * 9), plein * plein * (3 - 2 * plein));
      surFace(OX + Math.cos(-a) * r, OY + Math.sin(-a) * r, 0.00025, o);
    });
  };
  const rouler = bascule(fins);
  return {objet, corps,
    /** angle : vers la droite ; avant : vers la caméra (radians). Il roule sur son ventre, sans glisser. */
    pencher(angle, avant = 0) { const [x, y] = rouler(angle), [z, y2] = rouler(avant); objet.position.set(x, y + y2, z); objet.rotation.set(avant, 0, -angle); objet.updateMatrixWorld(true); },
    peindre,
    /** Où est la pointe du pinceau quand il en est à p, dans la scène. */
    oeil: (p, leve = 0) => { const a = p * TOUR, r = RAYON * 0.5 * borne(p * 6) * borne((1.02 - p) * 6); return surFace(OX + Math.cos(-a) * r, OY + Math.sin(-a) * r, leve, v).applyMatrix4(objet.matrixWorld).clone(); }};
}

/** Un pinceau de calligraphie, la pointe à l'origine, le manche vers le haut. */
export function creerPinceau(F) {
  const g = new THREE.Group(), mm = (l) => l.map(([r, y]) => [r / 1000, y / 1000]);
  const poils = silhouetteLisse([[0, 0], [0.3, 0.075], [0.62, 0.17], [0.9, 0.15], [1, 0]]);
  const bout = (de, a) => Array.from({length: 40}, (_, i) => { const h = de + (a - de) * i / 39; return [poils.rayon(h) * 27, h * 27]; });
  g.add(new THREE.Mesh(lathe(mm(bout(0, 0.64)), 48), M.lacquer({color: '#0d0a09', roughness: 0.3})));
  g.add(new THREE.Mesh(lathe(mm(bout(0.62, 0.94)), 48), M.felt({color: '#e9dcc3', fuzz: 0.5})));
  g.add(new THREE.Mesh(lathe(mm([[4.2, 22], [5, 22.4], [5.1, 33], [4.4, 34]]), 48), M.lacquer({color: '#1b1210', roughness: 0.3})));
  g.add(new THREE.Mesh(lathe(mm([[0.1, 33], [3.9, 33], [3.7, 150], [3.3, 178], [0.1, 179]]), 48), M.wood({species: 'oak', finish: 'oil', axis: 'y'})));
  F.scene.add(F.shadow(g));
  return g;
}
