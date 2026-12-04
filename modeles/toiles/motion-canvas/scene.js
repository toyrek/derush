import {makeScene2D, Circle, Rect, Node, easeInOutCubic, all, waitFor} from '/animations/motion-canvas/moteur.js';

// ——— LA PARTITION ———
export const FOND = '#203340';
const COULEURS = {piste: '#728e98', depart: '#f1ba79', arrivee: '#81c7bd'};
// Les positions partent du centre et se comptent en unités : l'image fait toujours 960 unités de large, quel que
// soit son format (1920 × 1080, vertical, --echelle 2). Les durées sont en secondes.
const UNITE = innerWidth / 960;

export const description = makeScene2D(function* (vue) {
  const plan = new Node({scale: UNITE});
  const piste = new Rect({width: 600, height: 6, fill: COULEURS.piste, radius: 3});
  const point = new Circle({size: 80, x: -300, fill: COULEURS.depart});
  vue.add(plan);
  plan.add(piste);
  plan.add(point);
  yield* waitFor(0.25);
  yield* all(point.x(300, 1.4, easeInOutCubic), point.size(112, 1.4));
  yield* point.fill(COULEURS.arrivee, 0.35);
  yield* point.x(0, 0.8, easeInOutCubic);
  yield* waitFor(0.4);
});
