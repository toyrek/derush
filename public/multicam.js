// Le multicaméra : la piste image se découpe d'un angle à l'autre, la piste témoin (le son maître) reste continue sur
// toute la prise. Chaque plan part de l'image exacte où le montage en est rendu, et montre l'instant du son maître qui
// s'y joue : les arrondis d'un plan (grille du rush, grille du film) ne se reportent jamais sur le suivant.
// Avant, chaque plan était arrondi seul : après 49 coupes à 25 i/s, l'image avait 14 images de retard sur le son.

/** Autant de changements de caméra qu'une longue prise en demande (un par plan posé). */
export const COUPES_MULTICAM = 499;

/** Le numéro d'image le plus proche d'un temps : le même arrondi que le montage (versImage, lib/commun.mjs). */
const versImage = (s, fps) => Math.round(s * fps + 1e-7);
const refus = (texte) => { throw new Error(texte); };

/** Les coupes sur la grille d'images du film : une seule par image (la dernière choisie), avant la fin de la prise. */
function coupesSurGrille(coupes, duree, fps) {
  const fin = versImage(duree, fps), parImage = new Map();
  coupes.forEach((c, i) => {
    const suivante = coupes[i + 1]?.temps ?? duree;
    const enOrdre = Number.isFinite(c.temps) && Number.isFinite(suivante) && c.temps >= 0 && suivante > c.temps && suivante <= duree;
    if (!enOrdre) refus('Les changements de caméra doivent suivre le temps du film.');
    const image = versImage(c.temps, fps);
    if (image < fin) parImage.set(image, c.media);
  });
  return {fin, liste: [...parImage].map(([image, media]) => ({image, media}))};
}

/**
 * Le passage d'un rush qu'un plan montrera : depuis l'instant `entree` du fichier, assez d'images du rush pour tenir
 * `voulu` images du film. Le même calcul que la pose d'un plan (passage() et ajouter_plan, public/porte.js) : des images
 * entières du rush, puis des images entières du film. Rend null si le rush n'a pas ces images.
 */
function passageDuRush(m, entree, vitesse, voulu, fps) {
  const f = m.fps || fps, total = Math.max(1, Math.floor((m.duree ?? 0) * f + 1e-6));
  const debut = versImage(entree, f);
  const montees = (images) => Math.max(1, versImage(images / f / vitesse, fps));
  const juste = versImage(voulu / fps * vitesse, f);
  // quand la grille du rush tombe à côté de celle du film, le nombre d'images voisin qui s'en approche le plus
  const images = [juste, juste - 1, juste + 1].filter((n) => n >= 1)
    .reduce((a, b) => (Math.abs(montees(b) - voulu) < Math.abs(montees(a) - voulu) ? b : a));
  // une image de marge à la fin : la durée d'un fichier ne tombe pas toujours sur une image entière
  if (debut < 0 || debut >= total || debut + images > total + 1) return null;
  const tenues = Math.min(total, debut + images) - debut;
  return {entree: Math.max(0, entree), duree: tenues / f, montees: montees(tenues)};
}

/** Un geste de la porte, tel que la simulation d'un lot les attend. */
const geste = (outil, args) => ({outil, arguments: args});

/** Les gestes qui posent une prise multicaméra à la fin du montage : un plan par changement de caméra, puis le son maître. */
export function gestesMulticam(p, {maitre, duree, angles, coupes}, depart) {
  const media = (id) => p.medias.find((m) => m.id === id && m.type === 'video');
  const reference = media(maitre), fps = p.sortie.fps;
  if (!reference || !Number.isFinite(duree) || duree <= 0 || duree > reference.duree + .001) refus('Choisis la durée dans le rush maître.');
  const comptes = Array.isArray(angles) && angles.length >= 2 && angles.length <= 6
    && Array.isArray(coupes) && coupes.length >= 1 && coupes.length <= COUPES_MULTICAM && coupes[0].temps === 0;
  if (!comptes) refus(`Choisis de deux à six caméras et de une à ${COUPES_MULTICAM} coupes à partir de zéro.`);
  const infos = new Map(angles.map((a) => [a.media, a]));
  if (infos.size !== angles.length || !infos.has(maitre)) refus('Le son maître doit appartenir aux angles.');
  const {fin, liste} = coupesSurGrille(coupes, duree, fps);
  const plans = [];
  let image = 0; // où le montage en est rendu, en images du film depuis le début de la prise
  liste.forEach((c, i) => {
    const m = media(c.media), angle = infos.get(c.media), voulu = (liste[i + 1]?.image ?? fin) - image;
    if (!m || !angle) refus('Les changements de caméra doivent suivre le temps du film.');
    if (voulu < 1) return; // le plan d'avant a déjà couvert cette image
    const vitesse = 1 + (angle.derive_ms_min ?? 0) / 60000, entree = (image / fps - (angle.decalage ?? 0)) * vitesse;
    const tenable = Number.isFinite(entree) && Math.abs(vitesse - 1) <= .05; // au-delà de 5 %, ce n'est plus une dérive d'horloge
    const passage = tenable ? passageDuRush(m, entree, vitesse, voulu, fps) : null;
    if (!passage) refus('Le passage choisi sort des images disponibles pour ' + m.nom + '.');
    plans.push(geste('ajouter_plan', {media: m.id, entree: passage.entree, duree: passage.duree, son: false, vitesse, titre: m.nom}));
    image += passage.montees;
  });
  // le son maître dure ce que les plans ont vraiment posé : image et son finissent ensemble
  const son = {media: maitre, debut: depart, entree: 0, duree: image / fps, son: true, son_seul: true, titre: 'Son maître · ' + reference.nom};
  return [...plans, geste('poser_par_dessus', son)];
}
