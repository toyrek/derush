#!/usr/bin/env node
// Dérush — la commande « derush-relief », donnée à l'IA : une photo en relief (lib/relief.mjs, outils/parallaxe.py). La
// caméra bouge devant la photo et le premier plan se détache du fond. Tout le mode d'emploi est dans AIDE.
import fs from 'node:fs';
import path from 'node:path';
import {aide, options, relaisPresent, demanderAuRelais} from './commande.mjs';

const AIDE = `derush-relief — une photo en relief : la caméra bouge devant la photo, le premier plan se détache du fond
(parallaxe 2,5D). Pour faire vivre une photo fixe dans un montage : un portrait, une photo d'équipe, une archive, un lieu.

Usage (depuis le dossier de travail) :
  derush-relief etat                          est-ce prêt sur cet ordinateur ?
  derush-relief <photo> -o <sortie.mp4> [--mouvement avance|recul|lateral|orbite] [--duree 4] [--force 1]
                [--format 1080x1920] [--fps 30] [--json]

  --mouvement  avance (par défaut) : la caméra s'approche, le sujet grandit plus vite que le décor.
               recul : l'inverse, pour ouvrir ou finir sur la photo.
               lateral : la caméra glisse de gauche à droite, le décor passe derrière le sujet.
               orbite : la caméra tourne doucement autour du sujet ; la fin rejoint le début (une boucle).
  --duree      en secondes : 4 par défaut, de 0,5 à 20.
  --force      l'ampleur du mouvement : 0.5 (discret) à 2 (marqué) ; 1 par défaut.
  --format     la taille de la vidéo, celle du montage (1080x1920 en vertical) : la photo est recadrée au centre pour la
               remplir. Par défaut, dans un pack, celle du montage (montage.json) ; ailleurs, celle de la photo.
  --fps        les images par seconde : par défaut, dans un pack, celles du montage ; ailleurs, 30.

Ce qu'il faut savoir :
  - Les personnes sont détourées finement (BiRefNet sur une carte NVIDIA, jusqu'aux cheveux) : elles restent nettes
    et le décor passe derrière elles. Sans personne, les objets nettement détachés du fond. Un paysage ou un mur se
    plie doucement selon sa profondeur, sans se déchirer.
  - Le décor caché derrière le premier plan est refait par LaMa (l'effaceur de Dérush, s'il est installé ; sinon par
    OpenCV, plus flou). Il ne se voit que sur une bande étroite au bord du sujet, pendant le mouvement.
  - Une photo nette avec un sujet devant un décor donne le meilleur relief. Une capture d'écran, un dessin plat, un
    texte ou un logo n'ont pas de profondeur : l'effet « Zoom lent » de Dérush leur va mieux.
  - Le temps, sur une RTX 3090 Ti : 4 s de vidéo 1080 × 1920 en 5 s sans personne, en 25 s avec des personnes (le
    détourage et LaMa se chargent d'abord) ; sur le processeur seul, environ 40 s.
  - La sortie : une vidéo .mp4 sans son (H.264, couleurs BT.709), à poser dans le montage comme un plan
    (remotion/public/). Regarde une image du début, du milieu et de la fin avant de livrer.

Exemples :
  derush-relief pieces/photo-equipe.jpg -o remotion/public/relief/equipe.mp4 --duree 5
  derush-relief pieces/archive-1998.jpg -o remotion/public/relief/archive.mp4 --mouvement lateral --force 0.7
  derush-relief pieces/portrait.png -o remotion/public/relief/portrait.mp4 --mouvement orbite --duree 6
Réponse : la sortie, sa taille, le mouvement, ce qui a été détaché du fond et comment le décor caché a été refait ;
--json : tout.`;

const args = process.argv.slice(2);
aide(args, AIDE, {siVide: true});
const sortir = (t, code = 1) => { process.stderr.write(`derush-relief : ${t}\n`); process.exit(code); };

// dans le bac à sable d'une IA (Codex, Gemini), la carte graphique et les modèles ne sont pas là : la demande passe par
// le relais de Dérush, qui la lance hors du bac à sable, dans le même dossier
if (relaisPresent()) {
  const r = await demanderAuRelais('pixels', {commande: 'relief', args, cwd: process.cwd()}, 'DERUSH-PIXELS');
  if (!r.ok) sortir(r.message);
  process.stdout.write(r.sortie ?? '');
  process.stderr.write(r.erreurs ?? '');
  process.exit(r.code ?? 0);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));
const {opt, drapeau} = options(args);
const json = drapeau('--json');
const ecrire = (t) => process.stdout.write(`${t}\n`);
try {
  const {etatRelief, photoEnRelief, lireFormat} = await import('../lib/relief.mjs');
  if (args[0] === 'etat') {
    const e = etatRelief();
    if (json) ecrire(JSON.stringify(e, null, 2));
    else ecrire(e.ok ? `La photo en relief est prête (${e.carte ? 'sur la carte graphique' : 'sur le processeur'} ; le décor caché refait par ${e.fond === 'lama' ? 'LaMa' : 'OpenCV, plus flou : l’effaceur de texte installé, LaMa le referait mieux'}).` : `La photo en relief n’est pas prête : ${e.pourquoi}`);
  } else {
    const sortie = opt('-o') ?? opt('--sortie');
    const o = {mouvement: opt('--mouvement') ?? 'avance', duree: opt('--duree') ?? 4, force: opt('--force') ?? 1, format: opt('--format'), fps: opt('--fps')};
    const inconnue = args.find((x) => /^--?[a-z]/i.test(x));
    if (inconnue) sortir(`option inconnue : ${inconnue} (derush-relief --help).`);
    const [entree, ...reste] = args;
    if (!entree || !sortie) sortir('Usage : derush-relief <photo> -o <sortie.mp4> --mouvement avance (derush-relief --help).');
    if (reste.length) sortir(`en trop : ${reste.join(' ')} (une seule photo à la fois).`);
    // dans un pack, la taille et la cadence du montage
    let pack = null;
    try { pack = JSON.parse(fs.readFileSync('montage.json', 'utf8'))?.sortie ?? null; } catch { /* pas dans un pack */ }
    if (!o.format && pack?.largeur && pack?.hauteur) o.format = lireFormat(`${pack.largeur}x${pack.hauteur}`);
    if (o.fps == null) o.fps = pack?.fps ?? 30;
    let dernier = -1;
    const r = await photoEnRelief(path.resolve(entree), path.resolve(sortie), o, (p) => {
      const pct = Math.floor(p * 100);
      if (json || pct < dernier + 25) return;
      dernier = pct;
      process.stderr.write(`relief : ${pct} %\n`);
    });
    const res = {ok: true, sortie: path.relative(process.cwd(), path.resolve(sortie)) || sortie, ...r};
    if (json) ecrire(JSON.stringify(res, null, 2));
    else {
      const devant = r.devant?.personnes ? 'les personnes détachées du décor' : r.devant?.objets ? 'les objets du premier plan détachés du décor' : 'rien à détacher : toute la photo se plie selon sa profondeur';
      const fond = r.fond === 'lama' ? 'le décor caché refait par LaMa' : r.fond === 'telea' ? 'le décor caché refait par OpenCV' : null;
      ecrire(`${res.sortie} : ${r.largeur} × ${r.hauteur}, ${r.images} images (${(r.images / (Number(o.fps) || 30)).toFixed(1).replace('.', ',')} s), mouvement « ${r.mouvement} » ; ${devant}${fond ? ` ; ${fond}` : ''}. Fait en ${String(r.duree_s).replace('.', ',')} s ${r.carte ? 'sur la carte graphique' : 'sur le processeur'}.`);
    }
  }
} catch (err) {
  sortir(err.message);
}
