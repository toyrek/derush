// Dérush — recadrage automatique : où se trouve le sujet dans l'image, au fil du temps.
// Apple Vision (sur Mac) ou le moteur Vision PC (ailleurs) repère visages, hauts du corps et zones qui attirent l'œil ;
// on en tire une « caméra »
// qui suit le sujet calmement (sans tremblement) et qui saute aux changements de plan.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ffmpeg, ecrireJson, lireJson} from './outils.mjs';
import {arrondi} from './commun.mjs';
import {visionDisponible, lancerVision, etatAlignement, lancerPython} from './moteurs.mjs';

/** Choisit la cible d'une image : visages d'abord, puis haut du corps, puis zone saillante. */
function cible(e) {
  const visages = (e.visages ?? []).filter((b) => b[4] >= 0.5).sort((a, b) => b[2] * b[3] - a[2] * a[3]);
  if (visages.length) {
    const p = visages[0];
    let [x0, y0, x1, y1] = [p[0], p[1], p[0] + p[2], p[1] + p[3]];
    // les autres visages proches du principal restent dans le cadre (un plan à deux)
    for (const b of visages.slice(1)) {
      const nx0 = Math.min(x0, b[0]);
      const nx1 = Math.max(x1, b[0] + b[2]);
      if (nx1 - nx0 < 0.3) { x0 = nx0; x1 = nx1; y0 = Math.min(y0, b[1]); y1 = Math.max(y1, b[1] + b[3]); }
    }
    // un peu sous le visage : on garde de l'air au-dessus de la tête et on voit les épaules
    return {x: (x0 + x1) / 2, y: Math.min(1, (y0 + y1) / 2 + (y1 - y0) * 0.35), type: 'visage', n: visages.length};
  }
  const corps = (e.corps ?? []).filter((b) => b[4] >= 0.5).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
  if (corps) return {x: corps[0] + corps[2] / 2, y: corps[1] + corps[3] * 0.4, type: 'corps'};
  const s = (e.saillance ?? []).sort((a, b) => b[4] - a[4])[0];
  if (s) return {x: s[0] + s[2] / 2, y: s[1] + s[3] / 2, type: 'sujet'};
  return {x: null, y: null, type: 'rien'};
}

const mediane = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];

/** Échelle indicative d'une prise de personnes, d'après la hauteur du plus grand visage dans l'image. */
export function echelleDuCadre(images) {
  const hauteurs = images.map((e) => Math.max(0,...(e.visages ?? []).filter((v) => v[4]>=0.5).map((v) => v[3]))).filter((h) => h>0);
  if (!hauteurs.length || hauteurs.length < images.length*0.35) return null;
  const h = mediane(hauteurs);
  return h < 0.13 ? 'large' : h >= 0.30 ? 'rapproche' : 'moyen';
}

const aDeux = (e) => (e.visages ?? []).filter((b) => b[4] >= 0.5).length >= 2;

/**
 * Un plan où l'on filme plusieurs personnes ensemble : deux visages sûrs ou plus sur 15 % des images au moins, et trois
 * secondes au moins (les images sont prises deux fois par seconde, une fois au-delà de 30 minutes). En dessous, « qui
 * parle » coûterait plus qu'il ne rapporte (environ 14 s d'analyse par minute à plusieurs, sur la carte).
 */
export const plusieursPersonnes = (images, fps = 2) => {
  const n = images.filter(aDeux).length;
  return n >= 3 * fps && n >= images.length * 0.15;
};

/**
 * Les passages où plusieurs personnes sont à l'image (en secondes, [début, fin]) : seuls ceux-là sont donnés à « qui
 * parle ». Deux passages à moins de 3 s l'un de l'autre n'en font qu'un ; chacun déborde d'une seconde de chaque côté.
 */
export function plagesPlusieurs(images, fps = 2, duree = Infinity) {
  const res = [];
  images.forEach((e, k) => {
    if (!aDeux(e)) return;
    const t = k / fps;
    const der = res[res.length - 1];
    if (der && t - der[1] <= 3) der[1] = t + 1 / fps;
    else res.push([t, t + 1 / fps]);
  });
  return res.map(([a, b]) => [Math.max(0, a - 1), Math.min(duree, b + 1)]).filter(([a, b]) => b - a >= 2);
}

/**
 * Qui parle (outils/qui_parle.py) devient la cible. À chaque instant, celui qui parle : le visage au meilleur score, s'il
 * dépasse SEUIL_PAROLE et devance l'autre de MARGE_PAROLE (seul à l'image : au-dessus de SEUL_PAROLE). Light-ASD est
 * prudent : un homme de trois quarts qui parle reste vers 0 quand le visage d'à côté, muet, tombe à −2 ; comparer les
 * deux voit qui parle deux fois plus souvent qu'un seuil fixe, aussi juste. Mesuré le 2 déc. 2026 sur 7 minutes d'une
 * émission à deux (un homme, une femme ; la voix grave ou aiguë pour juge) : 771 instants justes, 40 faux, 199 sans
 * décision (dont l'animatrice qui parle hors du champ), contre 439, 20 et 568 avec le seul seuil de 0,2.
 * La caméra ne passe d'une personne à l'autre que si la nouvelle parle sur 70 % de la seconde qui suit, et ce passage est
 * une coupe (comme une régie qui change de caméra), pas un panoramique ; entre deux phrases, elle reste sur la dernière
 * qui a parlé. Rend {points, coupes}.
 */
const SEUIL_PAROLE = -0.8;
const MARGE_PAROLE = 1.2;
const SEUL_PAROLE = 0.2;
const PAROLE_MIN = 1.0;
/** Le visage qui parle d'un instant de « qui parle » ([x, y, l, h, score]), ou null. */
export function quiParle(instant) {
  const [v1, v2] = instant?.visages ?? [];
  if (!v1) return null;
  return (v2 ? v1[4] > SEUIL_PAROLE && v1[4] - v2[4] > MARGE_PAROLE : v1[4] > SEUL_PAROLE) ? v1 : null;
}
export function suivreParole(points, parole, images = []) {
  const instants = parole?.images ?? [];
  if (!instants.length) return {points, coupes: []};
  // les visages sûrs d'une image du recadrage, et le point à viser pour chacun (un peu sous le visage, comme cible())
  const visagesA = (k) => (images[k]?.visages ?? []).filter((b) => b[4] >= 0.5).map((b) => ({x: b[0] + b[2] / 2, y: Math.min(1, b[1] + b[3] / 2 + b[3] * 0.35)}));
  const parleA = (t) => {
    let m = null;
    for (const i of instants) if (Math.abs(i.t - t) <= 0.25 && (!m || Math.abs(i.t - t) < Math.abs(m.t - t))) m = i;
    const v = quiParle(m);
    return v ? {x: v[0] + v[2] / 2, y: Math.min(1, v[1] + v[3] / 2 + v[3] * 0.35)} : null;
  };
  const voix = points.map((p) => parleA(p.t));
  const coupes = [];
  let actuel = null;
  const res = points.map((p, k) => {
    const vis = visagesA(k);
    // une seule personne à l'image (ou personne) : le recadrage habituel
    if (vis.length < 2) return p;
    const v = voix[k];
    if (v && (!actuel || Math.abs(v.x - actuel.x) > 0.15)) {
      // une autre personne parle : elle doit parler sur 70 % de la seconde qui suit (pas un « oui » glissé), compté sur
      // les instants de « qui parle » (cinq par seconde : à deux images par seconde, un mot ne se distingue pas d'une phrase)
      const fenetre = instants.filter((i) => i.t >= p.t - 0.1 && i.t < p.t + PAROLE_MIN);
      const avecElle = fenetre.filter((i) => { const w = quiParle(i); return w && Math.abs(w[0] + w[2] / 2 - v.x) <= 0.15; }).length;
      const tient = fenetre.length >= 3 && avecElle >= fenetre.length * 0.7;
      if (tient) {
        if (actuel) coupes.push(p.t);
        actuel = v;
      }
    }
    if (!actuel) return p;
    // la personne suivie, là où elle est maintenant (on bouge en parlant) ; sortie du champ : le recadrage habituel
    const ici = vis.reduce((m, f) => (!m || Math.abs(f.x - actuel.x) < Math.abs(m.x - actuel.x) ? f : m), null);
    if (Math.abs(ici.x - actuel.x) > 0.2) { actuel = null; return p; }
    actuel = ici;
    return {...p, x: ici.x, y: ici.y, type: v && Math.abs(v.x - ici.x) <= 0.15 ? 'parole' : 'garde'};
  });
  return {points: res, coupes};
}

/** Lissage par plan de caméra : médiane (anti-saut), moyenne (douceur), zone morte (caméra posée). */
function lisser(points, coupes) {
  // trous : on garde la dernière position connue (ou la suivante, ou le centre)
  let dernier = points.find((p) => p.x != null) ?? {x: 0.5, y: 0.5};
  for (const p of points) {
    if (p.x == null) Object.assign(p, {x: dernier.x, y: dernier.y, type: dernier.type === 'rien' ? 'centre' : 'garde'});
    else dernier = p;
  }
  const bornes = [0, ...coupes.filter((c) => c > 0), Infinity];
  const res = [];
  for (let k = 0; k < bornes.length - 1; k++) {
    const seg = points.filter((p) => p.t >= bornes[k] && p.t < bornes[k + 1]);
    if (!seg.length) continue;
    const lisse = (cle) => {
      const med = seg.map((_, i) => mediane(seg.slice(Math.max(0, i - 2), i + 3).map((p) => p[cle])));
      return med.map((_, i) => {
        const fen = med.slice(Math.max(0, i - 2), i + 3);
        return fen.reduce((a, b) => a + b, 0) / fen.length;
      });
    };
    const xs = lisse('x');
    const ys = lisse('y');
    let cx = xs[0];
    let cy = ys[0];
    seg.forEach((p, i) => {
      // la caméra ne bouge que si le sujet s'éloigne vraiment
      if (Math.abs(xs[i] - cx) > 0.035) cx += (xs[i] - cx) * 0.6;
      if (Math.abs(ys[i] - cy) > 0.035) cy += (ys[i] - cy) * 0.6;
      res.push({t: arrondi(p.t, 3), x: arrondi(cx, 3), y: arrondi(cy, 3), type: p.type, ...(i === 0 && k > 0 ? {coupe: true} : {})});
    });
  }
  return res;
}

export async function faireCadrage(P, m, D, prog, fichierLecture) {
  if (m.type !== 'video') return false;
  if (!(await visionDisponible())) return false;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-cadrage-'));
  try {
    const fps = m.duree > 1800 ? 1 : 2;
    await ffmpeg(['-y', '-i', fichierLecture(P, m), '-map', '0:v:0', '-an', '-vf', `fps=${fps},scale=480:-2`, '-q:v', '5', path.join(tmp, 'f-%06d.jpg')], {duree: m.duree, prog: (p) => prog(p * 0.35)});
    const r = await lancerVision('cadrage', tmp, (p) => prog(0.35 + p * 0.6));
    if (!r) return false;
    const images = r.images;
    const coupes = lireJson(path.join(D, 'analyse.json'))?.coupes_camera ?? [];
    let bruts = images.map((e, k) => ({t: k / fps, ...cible(e)}));
    // plusieurs personnes filmées ensemble, et « qui parle » installé (hors du Mac) : le cadre suit celle qui parle
    let parole = null;
    if (etatAlignement().parole && plusieursPersonnes(images, fps)) {
      try {
        const f = path.join(D, 'qui-parle.json');
        const plages = plagesPlusieurs(images, fps, m.duree).map(([a, b]) => `${arrondi(a, 2)}-${arrondi(b, 2)}`).join(',');
        await lancerPython('qui_parle.py', [fichierLecture(P, m), f, '--plages', plages], (p) => prog(0.95 + p * 0.04));
        const r = suivreParole(bruts, lireJson(f), images);
        if (r.points.some((p) => p.type === 'parole')) { bruts = r.points; parole = r.coupes; }
      } catch { /* sans « qui parle » : le plus grand visage, comme avant */ }
    }
    const points = lisser(bruts, [...coupes, ...(parole ?? [])].sort((a, b) => a - b));
    const visages = points.filter((p) => p.type === 'visage' || p.type === 'parole').length;
    ecrireJson(path.join(D, 'cadrage.json'), {
      explication: 'Centre d’intérêt de l’image au fil du temps (x, y en fractions de l’image, origine en haut à gauche). type : visage, parole (la personne qui parle, quand plusieurs sont filmées ensemble), corps, sujet (zone qui attire l’œil), garde (position tenue), centre.',
      fps_echantillons: fps, points, ...(parole ? {changements_parole: parole.map((t) => arrondi(t, 2))} : {}),
    }, 0);
    m.cadrage = {points: points.length, visages, echelle:echelleDuCadre(images), part_visages: arrondi(visages / Math.max(1, points.length), 2), ...(parole ? {suit_la_parole: true, changements: parole.length} : {})};
    return true;
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}
