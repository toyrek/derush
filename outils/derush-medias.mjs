#!/usr/bin/env node
// Dérush — la commande « derush-medias », donnée à l'IA : repérer dans les rushes avec les moteurs installés sur la carte
// NVIDIA (lib/reperer.mjs, outils/reperer.py). Tout le mode d'emploi est dans AIDE ; la méthode, dans la compétence
// derush-reperer.
import fs from 'node:fs';
import path from 'node:path';
import {aide, options, relaisPresent, demanderAuRelais} from './commande.mjs';

const AIDE = `derush-medias — repérer dans les rushes, sur la carte NVIDIA de cet ordinateur, sans rien envoyer en ligne :
retrouver un passage par ce qu'on y voit et entend, chercher dans des notes et des transcriptions d'une langue à
l'autre, séparer les voix d'une interview, donner la profondeur d'un plan. La méthode : la compétence derush-reperer.

Usage (depuis le dossier de travail) :
  derush-medias etat [--json]                         ce qui est prêt sur cet ordinateur
  derush-medias qwen <manifeste.json> [--index <cache.sqlite>] [--sortie <resultat.json>]
  derush-medias pe-av <manifeste.json> [--index <cache.sqlite>] [--sortie <resultat.json>]
  derush-medias reclasser <manifeste.json> [--sortie <resultat.json>]
  derush-medias notes <manifeste.json> [--sortie <resultat.json>]
  derush-medias voix <interview.json> [--sortie <resultat.json>]
  derush-medias profondeur <extrait.json> --sortie <profondeur.mkv>

Les moteurs :
  qwen        l'image (Qwen3-VL-Embedding 2B) : une photo, ou seize images prises dans le passage.
  pe-av       l'image et le son ensemble (PE-AV de Meta) : seulement un passage filmé qui a du son.
  reclasser   relit les meilleurs candidats d'une première recherche (Qwen3-VL-Reranker 8B) : plus lent, plus fin.
  notes       des textes (notes, phrases transcrites) avec BGE-M3, même d'une langue à l'autre.
  voix        qui parle quand dans une interview (Nemotron 3 Diarization) ; avec la transcription, ses répliques.
  profondeur  la profondeur d'un plan, image par image (Video Depth Anything Small) : une vidéo grise 16 bits, sans
              perte, à poser sous le plan pour régler un flou ou une mise au point.

Le manifeste (un fichier JSON) :
  {"passages": [{"id": "p1", "fichier": "plans/M1-x.mp4", "debut": 4, "fin": 10}, …],
   "recherches": [{"id": "q1", "texte": "la pâtissière pose le dessert sur le comptoir"}, …]}
  - les temps sont en secondes dans le fichier ; une photo : « id » et « fichier » seulement ; chaque « id » est unique ;
  - notes : chaque passage a son « texte » (et, s'ils sont connus, « fichier », « debut », « fin ») ;
  - voix : un passage par interview, prise d'un seul tenant, avec « transcription » (transcriptions/<rush>.json du
    dossier de travail, en temps du fichier) ou « mots » (les mots de Dérush : t, d, f) ; pas de recherche ;
  - profondeur : un seul passage, de 20 secondes au plus (un plan : toutes ses images tiennent en mémoire).
  Un chemin relatif part du dossier où tu lances la commande.

  --index   le cache des passages déjà calculés (qwen, pe-av) : garde le même fichier d'une recherche à l'autre (par
            défaut, celui du moteur, partagé entre les projets).
  --sortie  écrit le résultat dans ce fichier, qui ne doit pas exister, au lieu de l'afficher.

Ce qu'il faut savoir :
  - Il faut le module « Repérer dans les rushes » (Réglages, 44 Go) et une carte NVIDIA : derush-medias etat dit ce
    qui est prêt. reclasser demande environ 20 Go de mémoire sur la carte.
  - Chaque appel charge son modèle (de quelques secondes à une minute) : mets toutes les recherches dans un même
    manifeste plutôt que de lancer la commande dix fois.
  - Un score ne sert qu'à comparer des passages entre eux, pour une même recherche. Regarde toujours les meilleurs
    (images, son) avant de t'en servir.
  - pe-av : une traduction anglaise fidèle de la recherche a mieux classé sur les essais ; mets les deux formulations.

Exemples :
  derush-medias qwen passages.json --index rendu/index-rushs.sqlite --sortie rendu/pistes.json
  derush-medias reclasser meilleurs.json --sortie rendu/pistes-fines.json
  derush-medias notes notes.json
  derush-medias voix interview.json --sortie rendu/voix.json
  derush-medias profondeur extrait.json --sortie rendu/profondeur.mkv
Réponse : le JSON du moteur (« recherches », chacune avec son « classement » du meilleur au moins bon ; « passages »
pour voix ; pour profondeur, la vidéo écrite : « fichier », « images », « cadence », « largeur », « hauteur »). Avec
--sortie, le JSON va dans ce fichier et la réponse est une ligne qui dit où il est (pour profondeur, le JSON reste
affiché : --sortie y est la vidéo).`;

const args = process.argv.slice(2);
aide(args, AIDE, {siVide: true});
const sortir = (t, code = 1) => { process.stderr.write(`derush-medias : ${t}\n`); process.exit(code); };

// dans le bac à sable d'une IA (Codex, Gemini), la carte graphique et les modèles ne sont pas là : la demande passe par
// le relais de Dérush, qui la lance hors du bac à sable, dans le même dossier
if (relaisPresent()) {
  const r = await demanderAuRelais('medias', {args, cwd: process.cwd()}, 'DERUSH-MEDIAS');
  if (!r.ok) sortir(r.message);
  process.stdout.write(r.sortie ?? '');
  process.stderr.write(r.erreurs ?? '');
  process.exit(r.code ?? 0);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));
const ecrire = (t) => process.stdout.write(`${t}\n`);
try {
  const R = await import('../lib/reperer.mjs');
  if (args[0] === 'etat') {
    const json = options(args).drapeau('--json');
    const e = R.etatReperer();
    if (json) ecrire(JSON.stringify(e, null, 2));
    else {
      ecrire(e.pret ? `Prêt, sur la carte ${e.carte} (${Math.round((e.memoire_mo ?? 0) / 1024)} Go).` : e.disponible && e.prets ? e.pourquoi : `Pas prêt : ${e.pourquoi}`);
      if (e.disponible) {
        for (const [nom, x] of Object.entries(e.moteurs)) {
          const memoire = R.TABLE_REPERER.moteurs[nom].memoire_mo;
          const juste = memoire && e.memoire_mo && e.memoire_mo < memoire ? ` (la carte a ${Math.round(e.memoire_mo / 1024)} Go : il lui en faut environ ${Math.round(memoire / 1000)})` : '';
          ecrire(`  ${nom.padEnd(11)}${x.pret ? 'prêt' : `manque : ${x.manque.join(', ')}`} — ${R.TABLE_REPERER.moteurs[nom].role}${juste}`);
        }
      }
    }
    process.exit(0);
  }
  const reste = [...args];
  const {opt} = options(reste);
  const sortie = opt('--sortie');
  const index = opt('--index');
  const inconnue = reste.find((x) => /^--?[a-z]/i.test(x));
  if (inconnue) sortir(`option inconnue : ${inconnue} (derush-medias --help).`);
  const [moteur, manifeste, ...trop] = reste;
  if (!R.MOTEURS_REPERER.includes(moteur)) sortir(`moteur inconnu : « ${moteur} » (${R.MOTEURS_REPERER.join(', ')} ; derush-medias --help).`);
  if (!manifeste) sortir(`Usage : derush-medias ${moteur} <manifeste.json>${moteur === 'profondeur' ? ' --sortie <profondeur.mkv>' : ''} (derush-medias --help).`);
  if (trop.length) sortir(`en trop : ${trop.join(' ')} (un seul manifeste à la fois).`);
  if (!fs.existsSync(manifeste)) sortir(`le manifeste « ${manifeste} » est introuvable.`);
  if (moteur === 'profondeur' && (!sortie || !/\.mkv$/i.test(sortie))) sortir('la profondeur s’écrit dans un fichier .mkv : --sortie <profondeur.mkv>.');
  if (sortie && fs.existsSync(sortie)) sortir(`« ${sortie} » existe déjà : choisis un nouveau nom.`);
  if (index && !['qwen', 'pe-av'].includes(moteur)) sortir('--index ne sert qu’à qwen et pe-av.');
  if (sortie) fs.mkdirSync(path.dirname(path.resolve(sortie)), {recursive: true});
  // la sortie part sous son chemin complet : la carte de profondeur est écrite par FFmpeg, qui lirait « file:..\..\x.mkv »
  // comme un protocole et l'écrirait hors du dossier que le relais vient de vérifier (voir derush-toile)
  const code = await R.lancerReperer([moteur, manifeste, ...(sortie ? ['--sortie', path.resolve(sortie)] : []), ...(index ? ['--index', index] : [])]);
  // profondeur : le JSON est déjà affiché (--sortie y est la vidéo), une ligne de plus le rendrait illisible
  if (code === 0 && sortie && moteur !== 'profondeur') ecrire(`${moteur} : le résultat est dans ${sortie}.`);
  process.exit(code);
} catch (err) {
  sortir(err.message);
}
