// acteur.js — le jeu. Aucune image ici : des fonctions du temps qui disent où sont le corps, les yeux, la bouche et les
// mains. Une partition donne les intentions ; les ressorts, le poids, le retard des membres et les bruits de pas en sortent.
// Les distances sont en hauteurs de corps (1 = la hauteur du corps), les temps en secondes, les angles en degrés.
import {poses, traine, saut, tempsSaut, hasard, borne, melange, avancee, bruit} from './toile.js';

/** Les bouches toutes faites. Une partition peut aussi en décrire une : {ouvre: 0.4, sourire: 0.2, large: 0.7}. */
export const BOUCHES = {
  neutre: {ouvre: 0, sourire: 0.12, large: 0.55}, sourire: {ouvre: 0, sourire: 0.8, large: 0.85}, content: {ouvre: 0.5, sourire: 0.9, large: 0.95},
  rire: {ouvre: 0.95, sourire: 1, large: 1.1}, o: {ouvre: 0.42, sourire: 0, large: 0.36}, oh: {ouvre: 0.85, sourire: -0.05, large: 0.5},
  moue: {ouvre: 0, sourire: -0.75, large: 0.55}, effort: {ouvre: 0.16, sourire: -0.25, large: 0.8}, doute: {ouvre: 0, sourire: -0.2, large: 0.4},
};
/** Les mains toutes faites : [vers l'extérieur, vers le haut, vers la caméra], depuis l'épaule. */
export const MAINS = {
  repos: [0.13, -0.3, 0.05], ballant: [0.22, -0.26, 0], arriere: [0.2, -0.2, -0.2], hanche: [0.2, -0.12, 0.12], ouvertes: [0.32, 0.02, 0.12],
  ciel: [0.06, 0.4, 0.06], hourra: [0.26, 0.33, 0.04], salut: [0.25, 0.27, 0.08], bouche: [-0.19, -0.03, 0.27], ventre: [-0.12, -0.17, 0.24], tete: [0.02, 0.36, 0.02],
};
/** Les sourcils : [hauteur, inclinaison] ; une inclinaison négative les fronce, positive les attriste. */
export const SOURCILS = {calme: [0, 0], leve: [1.1, 0.25], fronce: [-0.9, -1], triste: [0.5, 1], ruse: [-0.3, -0.5]};

const RAD = Math.PI / 180;
const enSecondes = (t) => `${String(Math.round(t * 100) / 100).replace('.', ',')} s`;

/**
 * Une piste d'intentions devient une piste de ressort : les noms (« sourire », « ciel ») y prennent leurs valeurs. Un nom
 * inconnu ou des instants dans le désordre arrêtent la page : joués en silence, ils donneraient un jeu faux.
 */
const piste = (nom, liste, table, champs) => {
  if (!Array.isArray(liste) || !liste.length || liste.some((e) => !Array.isArray(e) || !Number.isFinite(e[0]))) throw new Error(`La piste « ${nom} » attend une liste de poses : [[0, …], [1.2, …]].`);
  return liste.map(([t, v, reglage], i) => {
    if (i && t < liste[i - 1][0]) throw new Error(`La piste « ${nom} » : ses instants vont dans l’ordre (${enSecondes(t)} est écrit après ${enSecondes(liste[i - 1][0])}).`);
    if (table && typeof v === 'string' && !Object.hasOwn(table, v)) throw new Error(`La piste « ${nom} », à ${enSecondes(t)} : « ${v} » n’existe pas. Les noms : ${Object.keys(table).join(', ')}.`);
    const x = table && typeof v === 'string' ? table[v] : v;
    return [t, champs ? champs.map((c) => x[c] ?? 0) : x, reglage];
  });
};

/**
 * acteur(partition, {taille, ecartPieds}) rend {jeu, sons, temps} : jeu(t) est la pose de l'instant t (pour mascotte.js),
 * sons la liste des bruits que ses gestes font, temps les instants de ses sauts et de ses pas.
 */
export function acteur(P, {taille = 0.2, ecartPieds = 0.155} = {}) {
  const depart = P.depart ?? [0, 0];
  const regard = piste('regard', P.regard ?? [[0, [0, 0]]]);
  const penche = piste('penche', P.penche ?? [[0, [0, 0]]]);
  // un grand demi-tour prend plus de temps : ses pieds doivent suivre, une paire de petits pas par quart de tour
  const quarts = (angle) => Math.ceil(Math.abs(angle) / 90);
  const tourne = piste('tourne', P.tourne ?? [[0, 0]]).map(([t, v, r], i, l) => [t, v, r ?? (i && quarts(v - l[i - 1][1]) > 1 ? {frequence: 2.2 / quarts(v - l[i - 1][1])} : undefined)]);
  const poids = piste('poids', P.poids ?? [[0, [0, 0]]]);
  const etire = piste('etire', P.etire ?? [[0, 1]]);
  const plie = piste('plie', P.plie ?? [[0, 0]]);
  const bouche = piste('bouche', P.bouche ?? [[0, 'sourire']], BOUCHES, ['ouvre', 'sourire', 'large']);
  const sourcils = piste('sourcils', P.sourcils ?? [[0, 'calme']], SOURCILS);
  const ecarquille = piste('ecarquille', P.ecarquille ?? [[0, 1]]);
  const paupieres = piste('paupieres', P.paupieres ?? [[0, 0]]);
  const plisse = piste('plisse', P.plisse ?? [[0, 0]]);
  const feuilles = piste('feuilles', P.feuilles ?? [[0, 0.3]]);
  const brille = piste('brille', P.brille ?? [[0, 0]]);
  const mains = ['gauche', 'droite'].map((cote) => piste(cote, P[cote] ?? [[0, 'repos']], MAINS));
  const saluts = P.saluts ?? [];                      // [{debut, fin, main: 'droite'}] : la main va et vient

  // ——— les sauts et les pas, dans l'ordre : où il part, où il arrive ———
  const trajets = [...(P.sauts ?? []).map((s) => ({...s, genre: 'saut'})), ...(P.marches ?? []).map((m) => ({...m, genre: 'marche'}))].sort((a, b) => a.debut - b.debut);
  let ou = depart, libre = -Infinity;
  for (const g of trajets) {
    g.de = ou; g.vers ??= ou; ou = g.vers;
    if (g.genre === 'saut') g.instants = tempsSaut(g); else g.pas = Math.max(2, Math.round(g.pas ?? Math.hypot(g.vers[0] - g.de[0], g.vers[1] - g.de[1]) / 0.2 + 1));
    const fin = g.genre === 'saut' ? g.instants.touche : g.fin;
    if (!(fin > g.debut)) throw new Error(`La marche de ${enSecondes(g.debut)} n’a pas de fin après son début ({debut, fin, vers}).`);
    // deux trajets à la fois : ses pieds seraient à deux endroits
    if (g.debut < libre - 1e-6) throw new Error(`${g.genre === 'saut' ? 'Le saut' : 'La marche'} de ${enSecondes(g.debut)} commence avant la fin du trajet précédent (${enSecondes(libre)}).`);
    libre = fin;
  }

  // ——— ses pieds quand il se tourne : posés, ils ne bougent plus ; ils suivent l'un après l'autre, par petits pas ———
  const pivots = [];
  for (let i = 1, pose = tourne[0][1]; i < tourne.length; i++) {
    const [t, v] = tourne[i], angle = v - pose, fois = quarts(angle);
    if (Math.abs(angle) < 12) continue;                // un corps se tord d'un rien sans déplacer ses pieds
    // des pas vifs, partis un rien avant le corps : plus lents, ses jambes se croiseraient
    for (let k = 0; k < fois; k++) for (const rang of [0, 1]) pivots.push({pied: (angle > 0) === (rang === 0) ? 1 : 0, debut: t - 0.03 + (2 * k + rang) * 0.11, duree: 0.16, angle: angle / fois * RAD});
    pose = v;
  }

  // ——— les clignements : donnés, ou réguliers comme un vrai regard, et à chaque grand coup d'œil ———
  const duree = P.duree ?? 8;
  const clins = Array.isArray(P.cligne) ? [...P.cligne] : (() => {
    const r = [];
    for (let i = 0, t = 0.9; t < duree; i++, t += 1.7 + 1.9 * hasard(i, 5)) r.push(t);
    for (let i = 1; i < regard.length; i++) if (Math.hypot(regard[i][1][0] - regard[i - 1][1][0], regard[i][1][1] - regard[i - 1][1][1]) > 0.9) r.push(regard[i][0] + 0.02);
    return r.sort((a, b) => a - b).filter((t, i, l) => i === 0 || t - l[i - 1] > 0.45);
  })();
  // une paupière tombe en deux images et remonte en cinq
  const clin = (t) => clins.reduce((m, c) => { const s = t - c; return s <= 0 || s >= 0.26 ? m : Math.max(m, s < 0.07 ? s / 0.07 : s < 0.1 ? 1 : 1 - ((s - 0.1) / 0.16) ** 1.5); }, 0);

  const cycles = P.boucle ? Math.max(1, Math.round(duree / 2.4)) / duree : 1 / 2.4;
  const vie = P.vie ?? 1;

  const memoire = new Map();
  const jeu = (t) => {
    const cle = Math.round(t * 1e5);
    const deja = memoire.get(cle);
    if (deja) return deja;
    const p = calculer(t);
    if (memoire.size > 4000) memoire.clear();
    memoire.set(cle, p);
    return p;
  };

  const cotes = [-1, 1];
  const calculer = (t) => {
    // les yeux partent d'abord ; le corps les suit quelques images après, de moins en moins loin
    const [rx, ry] = poses(t, regard, {frequence: 5.5, amorti: 0.9});
    const [sx, sy] = poses(t - 0.13, regard, {frequence: 2, amorti: 0.75});
    const souffle = Math.sin(2 * Math.PI * cycles * t);
    let hauteur = poses(t, etire, {frequence: 3.2, amorti: 0.45}) * (1 + 0.013 * vie * souffle);
    let genoux = poses(t, plie, {frequence: 3, amorti: 0.6});
    let [x, z] = depart, y = 0;
    let [px, pz] = poses(t, penche, {frequence: 2.4, amorti: 0.5}).map((a) => a * RAD);
    let lacet = poses(t, tourne, {frequence: 2, amorti: 0.7}) * RAD + 0.32 * sx;
    px += 0.09 * sx + (P.boucle ? 0 : 0.012 * vie * bruit(t * 0.7, 3));
    pz += -0.2 * sy;
    const [hx, hz] = poses(t, poids, {frequence: 2.2, amorti: 0.6});
    let enAir = null;
    // un pied : son écart avec le corps, sa hauteur, sa pointe, et l'angle où il est posé
    const pieds = cotes.map(() => ({dx: 0, dz: 0, y: 0, pointe: 0, pivot: tourne[0][1] * RAD}));
    for (const v of pivots) { const u = borne((t - v.debut) / v.duree); if (u > 0) { const f = pieds[v.pied]; f.pivot += v.angle * u * u * (3 - 2 * u); f.y += 0.055 * Math.sin(Math.PI * u); } }

    for (const g of trajets) {
      if (t <= g.debut) break;
      const dx = g.vers[0] - g.de[0], dz = g.vers[1] - g.de[1];
      if (g.genre === 'saut') {
        const s = saut(t, g);
        x = melange(g.de[0], g.vers[0], s.p); z = melange(g.de[1], g.vers[1], s.p);
        y += s.y;
        hauteur *= s.etire;
        genoux += s.plie;
        // il se penche dans son élan, se redresse en vol, et retombe un peu en avant
        const incline = s.vol == null ? (t < g.instants.decolle ? s.plie : 0) : -0.5 * Math.sin(Math.PI * s.vol);
        px += dx * 0.35 * incline; pz += dz * 0.35 * incline;
        if (s.vol != null) enAir = s;
      } else {
        // la marche : un pied posé ne bouge plus, l'autre passe ; le corps monte au milieu de chaque pas
        const u = avancee(t, g.debut, g.fin - g.debut), k = u * g.pas, n = Math.min(g.pas - 1, Math.floor(k)), f = k - n;
        const passage = f < 0.18 ? 0 : f > 0.82 ? 1 : (1 - Math.cos((f - 0.18) / 0.64 * Math.PI)) / 2;
        x = melange(g.de[0], g.vers[0], u); z = melange(g.de[1], g.vers[1], u);
        const leve = n % 2;                          // le pied qui passe à ce pas
        // où ce pied s'est posé après `rang` pas ; l'avant-dernier pas arrive, le dernier ramène l'autre pied à côté
        const pose = (pied, rang) => { let d = 0; for (let i = 0; i < rang; i++) if (i % 2 === pied) d = Math.min(1, (i + 1) / (g.pas - 1)); return d; };
        // il tourne ses pieds vers son chemin au premier pas, et les ramène au dernier : jamais pendant qu'ils sont posés
        const cap = Math.atan2(dx, Math.max(Math.abs(dz), 0.35)) * 0.26, dernier = (pied) => g.pas - 1 - ((g.pas - 1 - pied) % 2);
        const vise = (pied, rang) => (rang > pied && rang <= dernier(pied) ? cap : 0);
        for (const i of [0, 1]) {
          const entre = (f1) => (u >= 1 ? f1(i, g.pas) : i === leve ? melange(f1(i, n), f1(i, n + 1), passage) : f1(i, n));
          const d = u >= 1 ? 1 : entre(pose);
          pieds[i].dx += (d - u) * dx; pieds[i].dz += (d - u) * dz; pieds[i].pivot += entre(vise);
          if (u < 1 && i === leve) { const a = Math.sin(Math.PI * borne((f - 0.18) / 0.64)); pieds[i].y = 0.16 * a; pieds[i].pointe = 0.5 * Math.sin(2 * Math.PI * borne((f - 0.12) / 0.76)); }
        }
        if (u < 1) {
          const fondu = Math.min(1, u * g.pas, (1 - u) * g.pas);
          y += 0.035 * Math.sin(Math.PI * f) * fondu;
          px += (0.08 * (leve ? -1 : 1) * Math.sin(Math.PI * f) + Math.sign(dx) * 0.07) * fondu;
          genoux += 0.16 * fondu;
          lacet += Math.atan2(dx, Math.max(Math.abs(dz), 0.35)) * 0.75 * fondu;
        }
      }
    }

    const ferme = clin(t), lourd = poses(t, paupieres, {frequence: 5, amorti: 0.95});
    const fermer = (c) => borne(Math.max(ferme, Array.isArray(lourd) ? lourd[c] : lourd, 0));
    const [ouvre, sourire, large] = poses(t, bouche, {frequence: 4.5, amorti: 0.62});
    const X = (x + hx) * taille, Z = (z + hz) * taille;
    return {
      x: X, z: Z, y: y * taille, tourne: lacet, penche: [px, pz], etire: hauteur, plie: borne(genoux, 0, 1.25),
      regard: [borne(rx, -1.1, 1.1), borne(ry, -1.1, 1.1)], paupieres: [fermer(0), fermer(1)], plisse: poses(t, plisse, {frequence: 4, amorti: 0.8}),
      sourcils: poses(t, sourcils, {frequence: 4.5, amorti: 0.5}), ecarquille: poses(t, ecarquille, {frequence: 5, amorti: 0.4}),
      bouche: {ouvre: Math.max(0, ouvre), sourire, large: Math.max(0.2, large)}, feuilles: poses(t, feuilles, {frequence: 2.6, amorti: 0.4}), brille: poses(t, brille, {frequence: 6, amorti: 1}),
      mains: mains.map((m, i) => {
        // les mains arrivent après le corps ; en l'air, elles montent toutes seules
        let [a, b, c] = poses(t - 0.03 * i, m, {frequence: 2.8, amorti: 0.48});
        if (enAir) { const e = Math.sin(Math.PI * enAir.vol); a += 0.07 * e; b += 0.1 * e; }
        a += 0.012 * vie * souffle;
        // en retombant, la main dépasse un peu sa place : sans ce frein, le bras s'étirerait jusqu'aux pieds
        if (b < -0.3) b = -0.3 + (b + 0.3) * 0.25;
        for (const s of saluts) if ((s.main === 'gauche' ? 0 : 1) === i && t > s.debut && t < s.fin) { const f = Math.min(1, (t - s.debut) / 0.2, (s.fin - t) / 0.2); a += 0.085 * f * Math.sin(2 * Math.PI * (s.vitesse ?? 2.6) * (t - s.debut)); }
        return [a, b, c];
      }),
      pieds: cotes.map((c, i) => {
        const f = pieds[i], vol = enAir ? Math.sin(Math.PI * enAir.vol) : 0, ecart = c * (ecartPieds + 0.02 * vol);
        return {x: (x + f.dx + ecart * Math.cos(f.pivot)) * taille, z: (z + f.dz - ecart * Math.sin(f.pivot)) * taille, y: ((enAir ? y + enAir.plie * 0.1 : 0) + f.y) * taille, tourne: c * 0.2 + f.pivot, pointe: f.pointe + 0.75 * vol};
      }),
    };
  };

  // ——— ce que ses gestes font entendre ———
  const sons = [], temps = [];
  for (const g of trajets) {
    if (g.genre === 'saut') {
      const {decolle, touche} = g.instants, lourd = g.poids === 'lourd' ? 1 : g.poids === 'moyen' ? 0.7 : 0.45;
      temps.push({geste: 'saut', decolle, touche});
      if (!g.muet) sons.push({t: decolle, son: 'ressort', force: 0.35 + 0.2 * lourd}, {t: touche, son: 'chute', force: 0.35 + 0.6 * lourd});
    } else {
      const T = (g.fin - g.debut) / g.pas;
      for (let i = 0; i < g.pas; i++) { const quand = g.debut + (i + 0.82) * T; temps.push({geste: 'pas', touche: quand}); if (!g.muet) sons.push({t: quand, son: 'pas', force: 0.4, cote: i % 2 ? 0.12 : -0.12}); }
    }
  }
  return {jeu, sons, temps, clins};
}
