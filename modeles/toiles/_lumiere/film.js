// film.js — le pont entre la toile de Dérush et Glint, le moteur de lumière (flxrnc/glint, licence MIT).
// Glint éclaire et filme : chaque image est la moyenne de 16 sous-images prises pendant l'ouverture de l'obturateur, en
// lumière réelle. C'est ce qui donne le flou de mouvement, la profondeur de champ et les ombres douces. La toile garde
// l'horloge : window.renderAt(t).
//   const F = await ouvrirFilm({duree: 8, fps: 30});
//   …la scène : ENV.stage(F, …), F.scene.add(…), F.animate((t) => …), F.camera((t) => …)
//   await tourner(F, {sons: [{t: 1.2, son: 'choc'}]});
import {createFilm} from 'lumiere/glint.js';
import {fenetre, borne} from './toile.js';

/** Ouvre un film éclairé, à la taille demandée au rendu (1920 × 1080, ou --largeur 1080 --hauteur 1920). */
export async function ouvrirFilm({duree, fps = 30, boucle = false, nom = 'film', obturateur = 0.5} = {}) {
  window.__ready = false;
  const {L, H, net} = fenetre();
  // --echelle 2 : deux fois plus de points, calculés pour de vrai (Glint lit « res » dans l'adresse de la page)
  const adresse = new URLSearchParams(location.search);
  if (net !== 1 && !adresse.has('res')) { adresse.set('res', String(net)); history.replaceState(null, '', `?${adresse}`); }
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `display:block;width:${L}px;height:${H}px`;
  document.body.appendChild(canvas);
  return createFilm({config: {name: nom, width: L, height: H, fps, seconds: duree, loop: boucle, shutter: obturateur}, canvas});
}

/**
 * La distance de caméra qui fait tenir un sujet de `large` × `haut` mètres dans l'image, dans n'importe quel format.
 * `mm` est la focale : 35 montre le lieu, 50 l'action, 85 un visage. La même valeur va dans F.camera.
 */
export function distancePour(F, {large = 0.4, haut = 0.4, mm = 50} = {}) {
  const points = mm * Math.hypot(F.W1, F.H1) / 43.27;
  return Math.max(large * points / F.W1, haut * points / F.H1);
}

/**
 * La scène est prête : la toile peut dessiner. `sons` : les bruitages, [{t, son, force, cote}], que « derush-toile rendre »
 * mêle à la vidéo (la liste des sons : derush-musique bruitages). `sousImages` : 16 pour le film ; « sub=4 » dans les
 * paramètres de la page donne un brouillon. Avec une grosse carte graphique, c'est surtout la taille qui compte : ajoute
 * « --echelle 0.5 » à la commande.
 */
export async function tourner(F, {sons = [], sousImages = 16} = {}) {
  const adresse = new URLSearchParams(location.search);
  const n = Math.round(borne(Number(adresse.get('sub')) || sousImages, 1, 64));
  await F.start();
  const dessiner = F.renderAt;
  // ce que la scène surveille d'elle-même (F.keepAbove, F.keepApart, F.addCheck) : dit après le rendu
  const soucis = () => F.conflicts.map((c) => ({t: c.t, quoi: `${c.name} : ${c.msg}`}));
  window.toile = {duree: F.LEN, fps: F.FPS, largeur: F.W1, hauteur: F.H1, boucle: F.LOOP, sons, get soucis() { return soucis(); }};
  window.renderAt = (t) => { dessiner(t, n); };
  window.renderAt(0);
  window.__ready = true;
  if (!adresse.has('render')) {
    const t0 = performance.now();
    const tour = () => { dessiner(((performance.now() - t0) / 1000) % F.LEN, 1); requestAnimationFrame(tour); };
    requestAnimationFrame(tour);
  }
}
