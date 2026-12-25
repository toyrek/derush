#!/usr/bin/env node
// Dérush — les essais du jeu d'un personnage (modeles/toiles/mascotte/acteur.js) et des aides du mouvement qu'il emploie
// (modeles/toiles/_commun/toile.js : ressorts, poses, traîne, saut, volume). Tout se mesure sans image : un pied posé ne
// glisse pas, rien ne saute d'un instant à l'autre, un choc tombe quand il est annoncé, une boucle se referme, et une
// partition mal écrite se dit en clair. Les images de la page sont essayées par essai-toile (avec ses ateliers).
//   node outils/essai-mascotte.mjs [dossier où créer le dossier d'essai]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-mascotte.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(base, 'derush-essai-mascotte-')));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(f).href);
const T = await imp(path.join(D, 'lib', 'toile.mjs'));
const B = await imp(path.join(D, 'lib', 'bruitages.mjs'));
// la page telle qu'une IA la reçoit : l'acteur trouve l'aide commune à côté de lui
T.copierGabarit('mascotte', path.join(tmp, 'mascotte'));
fs.writeFileSync(path.join(tmp, 'package.json'), '{"type": "module"}');
const A = await imp(path.join(tmp, 'mascotte', 'toile.js'));
const {acteur, BOUCHES, MAINS, SOURCILS} = await imp(path.join(tmp, 'mascotte', 'acteur.js'));

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 900)}` : ''}`); } };
const refus = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
const suite = (de, a, pas, f) => { const r = []; for (let t = de; t <= a + 1e-9; t += pas) r.push(f(t)); return r; };
const max = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), min = (l) => l.reduce((a, b) => Math.min(a, b), Infinity);

console.log('Les ressorts');
{
  const depasse = (rebond) => max(suite(0, 4, 1 / 240, (t) => A.ressort(t, A.ressortDe({duree: 0.5, rebond})))) - 1;
  essai('sans rebond, un ressort ne dépasse jamais ; à 0,3 il dépasse de 5 %, à 0,5 de 16 %', depasse(0) <= 1e-9 && Math.abs(depasse(0.3) - 0.046) < 0.004 && Math.abs(depasse(0.5) - 0.163) < 0.006, [0, 0.3, 0.5].map(depasse));
  const arrive = [0.2, 0.5, 1.2].map((duree) => A.ressort(duree, A.ressortDe({duree})));
  essai('« duree » est la durée à l’œil : le geste est fait à plus de 95 % quand elle s’achève', arrive.every((v) => v > 0.95 && v < 1), arrive);
  const l = [[0, 0], [1, 1], [1.15, -0.5], [2, [0.2]]].slice(0, 3), o = {frequence: 3, amorti: 0.6};
  const v = suite(0, 4, 1 / 2400, (t) => A.poses(t, l, o)), vitesse = v.slice(1).map((x, i) => x - v[i]), choc = max(vitesse.slice(1).map((x, i) => Math.abs(x - vitesse[i])));
  essai('des poses qui s’enchaînent : du départ à la dernière, sans cassure même quand une pose en coupe une autre', v[0] === 0 && Math.abs(v.at(-1) + 0.5) < 1e-3 && choc < 3e-4, [v[0], v.at(-1), choc]);   // une vitesse qui casse donnerait dix fois plus
  essai('une pose peut être une liste, et changer son propre ressort', A.poses(9, [[0, [0, 1]], [1, [2, 3], {frequence: 8}]], o).every((x, i) => Math.abs(x - [2, 3][i]) < 1e-3) && A.poses(1.04, [[0, 0], [1, 1, {frequence: 9}]], o) > 2 * A.poses(1.04, [[0, 0], [1, 1]], o));
  const marche = (s) => (s < 1 ? 0 : 1), suit = suite(0.9, 4, 1 / 60, (t) => A.traine(marche, t, {frequence: 2.5, amorti: 0.35}));
  essai('une traîne suit avec du retard, dépasse, puis se pose', Math.abs(A.traine(() => 7, 3) - 7) < 1e-9 && suit[0] === 0 && suit[8] < 0.5 && max(suit) > 1.1 && Math.abs(suit.at(-1) - 1) < 0.02, [suit[8], max(suit), suit.at(-1)]);
  essai('elle se lit dans n’importe quel ordre : la même valeur au même instant', A.traine(marche, 1.3) === (A.traine(marche, 3), A.traine(marche, 1.3)));
  essai('un corps écrasé garde son volume', [0.6, 0.86, 1, 1.3].every((h) => { const [x, y, z] = A.volume(h); return y === h && Math.abs(x * y * z - 1) < 1e-9; }));
}

console.log('Un saut et son poids');
{
  for (const poids of ['leger', 'moyen', 'lourd']) {
    const r = {debut: 0.5, haut: 0.6, poids}, {decolle, touche} = A.tempsSaut(r), v = suite(0, 4, 1 / 480, (t) => ({t, ...A.saut(t, r)}));
    const vol = v.filter((s) => s.y > 1e-6), creux = v.reduce((a, b) => (b.t > touche && b.etire < a.etire ? b : a), {etire: 9});
    essai(`« ${poids} » : en l'air entre les deux instants annoncés, à la hauteur demandée, jamais sous le sol`, vol[0].t >= decolle - 1e-6 && vol.at(-1).t <= touche + 1e-6 && Math.abs(max(v.map((s) => s.y)) - 0.6) < 1e-3 && min(v.map((s) => s.y)) >= 0, [vol[0].t, decolle, vol.at(-1).t, touche]);
    essai(`« ${poids} » : l'écrasement vient après le contact, à sa mesure, et le corps se calme`, creux.t > touche && creux.t < touche + 0.2 && Math.abs(creux.etire - A.POIDS[poids].ecrase) < 0.05 && Math.abs(v.at(-1).etire - 1) < 1e-3, [creux, A.POIDS[poids]]);
    // le dessus du corps : sa vitesse ne change pas d'un coup au départ, ni au contact (deux fois et demie au plus)
    const dessus = (t) => { const x = A.saut(t, r); return x.y + x.etire; }, pente = (t) => (dessus(t + 1e-4) - dessus(t - 1e-4)) / 2e-4;
    const [monte, part, tombe, tasse] = [pente(decolle - 0.004), pente(decolle + 0.004), pente(touche - 0.004), pente(touche + 0.004)];
    essai(`« ${poids} » : la tête ne claque ni au départ ni au contact`, part > 0 && monte > 0.4 * part && monte < 2.6 * part && tasse < 0.4 * tombe && tasse > 2.6 * tombe, [monte, part, tombe, tasse]);
  }
  const elans = ['leger', 'moyen', 'lourd'].map((poids) => [min(suite(0, A.POIDS[poids].elan - 0.001, 1 / 240, (t) => A.saut(t, {haut: 0.6, poids}).etire)), A.POIDS[poids].ecrase]);
  essai('dans l’élan, ce sont les jambes qui plient : le corps s’écrase moins qu’à la chute', elans.every(([a, b]) => a > b + 0.04 && a < 0.96), elans);
  const petit = min(suite(0, 3, 1 / 240, (t) => A.saut(t, {haut: 0.06, poids: 'lourd'}).etire).slice(110)), grand = min(suite(0, 3, 1 / 240, (t) => A.saut(t, {haut: 0.8, poids: 'lourd'}).etire).slice(110));
  essai('un tout petit saut écrase moins qu’un grand', petit > 0.8 && grand < 0.73, [petit, grand]);
  const {leger: l, lourd: g} = A.POIDS;
  essai('le lourd prend plus d’élan, vole moins, s’écrase plus', g.elan > l.elan && g.vol < l.vol && g.ecrase < l.ecrase);
}

console.log('Le jeu');
const TAILLE = 0.2;
const PARTITION = {duree: 7, depart: [-1.2, 0.2],
  regard: [[0, [0.6, 0]], [3, [0, 0]], [4.2, [0.4, 0.8]]], bouche: [[0, 'sourire'], [3, 'content']], gauche: [[0, 'repos'], [3, 'hourra'], [5, 'repos']],
  marches: [{debut: 0.4, fin: 2.8, vers: [0.4, 0]}], sauts: [{debut: 4.4, vers: [0.7, 0], haut: 0.9, poids: 'moyen'}, {debut: 5.6, haut: 0.3, poids: 'lourd'}]};
{
  const {jeu, sons, temps, clins} = acteur(PARTITION, {taille: TAILLE}), dt = 1 / 240;
  /** Le pire d'un jeu, d'un instant au suivant : un pied posé qui glisse, une partie du corps qui saute (en hauteurs de corps). */
  const relever = (f, duree) => {
    const r = {glisse: 0, ou: null, bond: 0, quoi: null};
    let avant = null;
    const noter = (d, nom, t) => { if (d > r.bond) { r.bond = d; r.quoi = [nom, t]; } };
    for (let t = 0; t < duree; t += dt) {
      const p = f(t);
      if (avant) {
        p.pieds.forEach((x, i) => { const a = avant.pieds[i], d = Math.hypot(x.x - a.x, x.z - a.z) / TAILLE + Math.abs(x.tourne - a.tourne) * 0.1; if (x.y < 1e-6 && a.y < 1e-6 && d > r.glisse) { r.glisse = d; r.ou = t; } noter(Math.hypot(x.x - a.x, x.y - a.y, x.z - a.z) / TAILLE, 'pied', t); });
        // les jambes ne se plient que d'un sixième de sa hauteur
        for (const k of ['x', 'y', 'z', 'tourne', 'etire', 'plie']) noter(Math.abs(p[k] - avant[k]) * ('xyz'.includes(k) ? 1 / TAILLE : k === 'plie' ? 0.16 : 1), k, t);
        p.mains.forEach((m, i) => noter(Math.hypot(...m.map((v, k) => v - avant.mains[i][k])), 'main', t));
      }
      avant = p;
    }
    return r;
  };
  const {glisse, ou, bond, quoi} = relever(jeu, PARTITION.duree);
  // une image d'un film à 30 images par seconde, sur un héros haut de 600 points : 8 pas de temps
  essai('un pied posé ne glisse pas : moins d’un point par image', glisse * 8 * 600 < 1, [glisse * 8 * 600, ou]);
  essai('rien ne se téléporte : ni le corps, ni une main, ni un pied', bond < 0.045, [bond, quoi]);
  // il se tourne d'un quart de tour, un peu, puis d'un demi-tour ; il marche en biais et revient
  const danse = acteur({duree: 9, tourne: [[0, -20], [0.5, 70], [1.6, 62], [2.4, -110]], regard: [[0, [0, 0]], [1, [1, 0.4]], [3.4, [-1, 0]]], marches: [{debut: 4.2, fin: 5.6, vers: [0.8, 0.5]}, {debut: 6, fin: 8, vers: [-0.6, -0.2]}], sauts: [{debut: 8.1, vers: [0, 0]}]}, {taille: TAILLE}).jeu, d2 = relever(danse, 9);
  essai('il se tourne et marche en biais par petits pas : ses pieds posés ne glissent ni ne pivotent', d2.glisse * 8 * 600 < 1 && d2.bond < 0.06, d2);
  // l'angle entre le corps et chacun de ses pieds : au-delà de 75°, ses jambes se croiseraient
  const croise = (tourne, fin) => { const f = acteur({duree: fin, tourne, vie: 0}, {taille: TAILLE}).jeu; return max(suite(0, fin, dt, (t) => { const p = f(t); return max(p.pieds.map((x, i) => Math.abs(x.tourne - (i ? 0.2 : -0.2) - p.tourne))); })) * 180 / Math.PI; };
  const tours = [croise([[0, 0], [1, 80]], 3), croise([[0, 0], [1, 180]], 3), croise([[0, 180], [1, 0]], 3), croise([[0, 0], [1, 360]], 5)];
  essai('d’un quart de tour à un tour entier, ses jambes ne se croisent pas', tours.every((a) => a < 75), tours);
  const pied = danse(4).pieds[1].tourne - 0.2, corps = danse(4).tourne;
  essai('à la fin, ses pieds ont suivi son corps', Math.abs(pied + 110 * Math.PI / 180) < 0.16 && Math.abs(pied - corps) < 0.5, [pied, corps]);
  const saut = temps.find((x) => x.geste === 'saut'), sol = (t) => Math.max(...jeu(t).pieds.map((f) => f.y));
  essai('au contact annoncé, ses deux pieds sont au sol ; juste avant, en l’air', sol(saut.touche) < 1e-6 && sol(saut.touche - 0.04) > 0.004 && sol(saut.decolle + 0.04) > 0.004, [sol(saut.touche - 0.04), sol(saut.touche)]);
  const pas = temps.filter((x) => x.geste === 'pas');
  essai('chaque pas s’entend quand son pied se pose', pas.length >= 6 && pas.every((x) => { const v = [0, 1].map((i) => [jeu(x.touche - 0.05).pieds[i].y, jeu(x.touche + 0.004).pieds[i].y]); return v.some(([a, b]) => a > 1e-4 && b < 1e-6); }), pas);
  essai('ses gestes donnent leurs bruits : les pas, l’élan, la chute (plus forte pour un lourd)', sons.filter((s) => s.son === 'pas').length === pas.length && sons.filter((s) => s.son === 'ressort').length === 2 && (([a, b]) => b.force > a.force)(sons.filter((s) => s.son === 'chute')) && B.lireSons(sons, {duree: 7}).sons.length === sons.length, sons);
  essai('il arrive où on le lui dit', Math.abs(jeu(3.5).x / TAILLE - 0.4) < 0.02 && Math.abs(jeu(6.9).x / TAILLE - 0.7) < 0.02, [jeu(3.5).x / TAILLE, jeu(6.9).x / TAILLE]);
  const {jeu: vif} = acteur({duree: 4, regard: [[0, [0, 0]], [1, [1, 0]]], vie: 0}, {taille: TAILLE}), part = (f) => { const but = f(3); return suite(1, 3, dt, (t) => t).find((t) => f(t) > 0.5 * but); };
  essai('les yeux partent avant le corps, de quatre à huit images', (([y, c]) => (c - y) * 30 >= 4 && (c - y) * 30 <= 8)([part((t) => vif(t).regard[0]), part((t) => vif(t).tourne)]), [part((t) => vif(t).regard[0]), part((t) => vif(t).tourne)]);
  essai('il cligne tout seul, jamais deux fois en une demi-seconde ; « cligne: [] » l’en empêche', clins.length >= 3 && clins.every((t, i) => !i || t - clins[i - 1] > 0.45) && jeu(clins[1] + 0.08).paupieres[0] > 0.95 && suite(0, 4, 0.02, (t) => acteur({duree: 4, cligne: []}).jeu(t).paupieres[0]).every((v) => v < 1e-6), clins);
  const bas = min(suite(5, 7, 0.01, (t) => jeu(t).mains[0][1]));
  essai('la main qui retombe ne traîne pas jusqu’aux pieds', bas > -0.4, bas);
  essai('le même instant donne la même pose, dans n’importe quel ordre', JSON.stringify(jeu(5.013)) === JSON.stringify((() => { const {jeu: j} = acteur(PARTITION, {taille: TAILLE}); j(6); j(1); return j(5.013); })()));
}
{
  const B2 = {duree: 4, boucle: true, regard: [[0, [0, 0]], [1, [0.8, 0]], [2.4, [0, 0]]], bouche: [[0, 'sourire'], [1, 'o'], [2.2, 'sourire']], sauts: [{debut: 1.2, haut: 0.3}], cligne: [0.6]};
  const {jeu} = acteur(B2), a = jeu(0), z = jeu(4), v = jeu(1 / 30), proche = (p, q) => max(['x', 'y', 'z', 'tourne', 'etire', 'plie'].map((k) => Math.abs(p[k] - q[k])));
  essai('une boucle se referme : la fin ressemble au début autant que deux images voisines', proche(a, z) < 0.004 && proche(a, v) < 0.004, [proche(a, z), proche(a, v)]);
}

console.log('Une partition mal écrite');
{
  const r = [
    refus(() => acteur({bouche: [[0, 'sourrire']]})), refus(() => acteur({droite: [[0, 'repos'], [1, 'constructor']]})), refus(() => acteur({sourcils: [[2, 'leve'], [1, 'calme']]})),
    refus(() => acteur({regard: [0, 0]})), refus(() => acteur({marches: [{debut: 1, fin: 3, vers: [1, 0]}], sauts: [{debut: 2.5}]})), refus(() => acteur({marches: [{debut: 1, vers: [1, 0]}]})),
  ];
  essai('un nom inconnu : dit, avec sa piste, son instant et les noms possibles', /« bouche », à 0 s : « sourrire »/.test(r[0]) && /rire/.test(r[0]) && /« droite », à 1 s : « constructor »/.test(r[1]), r);
  essai('des instants dans le désordre, une piste qui n’en est pas une : dits', /« sourcils ».*1 s est écrit après 2 s/.test(r[2]) && /« regard » attend une liste/.test(r[3]), r.slice(2, 4));
  essai('un saut pendant une marche, une marche sans fin : dits', /Le saut de 2,5 s commence avant la fin du trajet précédent \(3 s\)/.test(r[4]) && /La marche de 1 s n’a pas de fin/.test(r[5]), r.slice(4));
  essai('chaque bouche, chaque main et chaque sourcil se joue', Object.keys(BOUCHES).every((b) => Number.isFinite(acteur({bouche: [[0, b]]}).jeu(1).bouche.ouvre)) && Object.keys(MAINS).every((m) => acteur({gauche: [[0, m]]}).jeu(1).mains[0].every(Number.isFinite)) && Object.keys(SOURCILS).every((m) => acteur({sourcils: [[0, m]]}).jeu(1).sourcils.every(Number.isFinite)));
}

fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 5});
console.log(`\n${ok} essais réussis sur ${ok + ko}`);
process.exit(ko ? 1 : 0);
