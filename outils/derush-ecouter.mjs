#!/usr/bin/env node
// Dérush — la commande « derush-ecouter », donnée à une IA qui entend (ChatGPT avec un modèle comme GPT-6.3 Astra, par
// Codex) : regarder ET écouter soi-même un rush, un passage, un mixage ou sa vidéo finie, pour l'affiner.
//   derush-ecouter <vidéo ou son> [--de s] [--a s] [--sans-images] [--sortie dossier]
// Dérush prépare des planches d'images marquées de leur temps et le son par morceaux d'une minute (lib/oeil-chatgpt.mjs),
// puis écrit le script que l'IA lance dans son outil « exec » : image(…) pour une planche, audio(…) pour un morceau de
// son. Elle entend alors le son elle-même, sans programme de transcription. Rien n'est envoyé ailleurs par Dérush : la
// matière reste dans le dossier de travail.
import fs from 'node:fs';
import path from 'node:path';
import {aide, options} from './commande.mjs';

const AIDE = `derush-ecouter — regarder ET écouter toi-même une vidéo ou un son : un rush, un passage, un mixage, ta vidéo finie.
Pour une IA qui entend : ChatGPT avec GPT-6.3 Astra (par Codex). Une IA qui n'entend pas n'en tirera rien : Claude lit les
planches et le texte des rushes, Gemini ouvre le fichier avec son outil de lecture.

Dérush prépare des planches d'images (chaque image porte son temps) et le son par morceaux d'une minute, puis te donne un
script. Lance ce script dans ton outil exec, tel quel : il te montre chaque planche et te fait entendre chaque morceau,
dans l'ordre du temps. Tu entends alors le son toi-même : les paroles mot pour mot, qui parle, la musique, les bruits,
les niveaux, une coupe au milieu d'un mot, un clic, un souffle, une voix couverte par la musique.

Usage :
  derush-ecouter <vidéo ou son> [--de s] [--a s] [--mouvement | --sans-images] [--sortie dossier]

  --de, --a       le passage, en secondes dans le fichier (par défaut : tout le fichier ; 30 minutes au plus d'un coup)
  --sans-images   le son seul : pour juger un mixage, une voix off, une musique (bien plus léger)
  --mouvement     10 images par seconde avec le son, pour un raccord ou un titre animé. 4 s au plus à partir de --de.
  --sortie        le dossier de la matière (par défaut : rendu/ecoute/<fichier>-<de>-<a>, dans le dossier de travail)

Exemples :
  derush-ecouter rendu/final.mp4                    ta vidéo finie, avant de la livrer : ce qu'on voit ET ce qu'on entend
  derush-ecouter medias/M3.mp4 --de 10 --a 22       un passage d'un rush : ce qui se dit vraiment, et qui le dit
  derush-ecouter rendu/final.mp4 --mouvement --de 7 --a 9   la transition à 8 s, au dixième de seconde
  derush-ecouter rendu/mix.wav --sans-images        un mixage seul

Les temps écrits sur les images et annoncés par le script sont ceux du fichier donné (pas ceux du passage).
Ce que ça pèse : une planche, environ 1 600 jetons ; une minute de son, environ 600. Une vidéo d'une minute : deux ou
trois planches et un morceau de son. Pour un long rush, écoute seulement le passage qui compte (--de, --a).
Jusqu'à 20 s : deux images par seconde ; jusqu'à 6 minutes : une par seconde ; au-delà : 360 images en tout.
Entre deux images tu ne vois rien : un geste bref peut t'échapper, le son t'aide à le situer.

La réponse : quelques lignes, puis le script entre « === LE SCRIPT === » et « === FIN DU SCRIPT === ».
Si le script écrit « ÉCHEC » (une planche illisible, un son coupé), ne devine pas : relance sur un passage plus court.
Code 1 en cas d'erreur.`;

const args = process.argv.slice(2);
aide(args, AIDE, {siVide: true});
const {opt, drapeau} = options(args);
try {
  const de = opt('--de');
  const a = opt('--a');
  const sansImages = drapeau('--sans-images');
  const mouvement = drapeau('--mouvement');
  if (mouvement && sansImages) throw new Error('--mouvement a besoin des images. Retire --sans-images.');
  let sortie = opt('--sortie');
  const inconnue = args.find((x) => x.startsWith('--'));
  if (inconnue) throw new Error(`Option inconnue : ${inconnue} (derush-ecouter --help)`);
  const fichier = args[0];
  if (!fichier) throw new Error('Usage : derush-ecouter <vidéo ou son> [--de s] [--a s] [--sans-images] (derush-ecouter --help)');
  if (!fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) throw new Error(`Fichier introuvable : ${fichier}`);
  const nombre = (v, nom) => { if (v == null) return null; const n = Number(String(v).replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error(`${nom} attend un temps en secondes (reçu : ${v}).`); return n; };
  const t0 = nombre(de, '--de') ?? 0;
  const t1 = nombre(a, '--a');
  if (t1 != null && !(t1 > t0)) throw new Error(`Passage vide : --de ${t0} --a ${t1}.`);
  const {preparerMatiere, scriptOeil, sonder, DUREE_MAX_S, MOUVEMENT_MAX_S} = await import('../lib/oeil-chatgpt.mjs');
  const {slug} = await import('../lib/commun.mjs');
  const source = path.resolve(fichier);
  const info = await sonder(source);
  if (!info.image && !info.son) throw new Error('Ce fichier n’a ni image ni son.');
  if (sansImages && !info.son) throw new Error('Ce fichier n’a pas de son : sans les images, il ne reste rien à écouter.');
  if (t0 >= info.duree) throw new Error(`--de ${t0} : le fichier ne dure que ${info.duree.toFixed(1)} s.`);
  if (mouvement && !info.image) throw new Error('--mouvement attend une vidéo avec des images.');
  const fin = Math.min(t1 ?? (mouvement ? t0 + MOUVEMENT_MAX_S : info.duree), info.duree);
  if (mouvement && fin - t0 > MOUVEMENT_MAX_S + 1e-6) throw new Error(`--mouvement couvre ${MOUVEMENT_MAX_S} secondes au plus. Rapproche --de et --a.`);
  const nom = `${slug(path.basename(fichier).replace(/\.[^.]+$/, ''), 40) || 'fichier'}-${+t0.toFixed(1)}-${+fin.toFixed(1)}${sansImages ? '-son' : mouvement ? '-mouvement' : ''}`;
  // dans un dossier de travail, la matière va avec les rendus ; ailleurs, à côté
  sortie = path.resolve(sortie ?? (fs.existsSync('rendu') || fs.existsSync('montage.json') ? path.join('rendu', 'ecoute', nom) : path.join('ecoute', nom)));
  if (sortie === path.dirname(source) || source.startsWith(sortie + path.sep)) throw new Error('--sortie ne peut pas contenir le fichier à écouter.');
  // Deux passes sur le même passage peuvent comparer leurs planches. Aucun autre dossier n'est vidé.
  fs.mkdirSync(path.dirname(sortie), {recursive: true});
  try { fs.mkdirSync(sortie); } catch (e) {
    if (e.code !== 'EEXIST' || !fs.lstatSync(sortie).isDirectory()) throw e;
    if (fs.readdirSync(sortie).length) sortie = fs.mkdtempSync(path.join(sortie, 'prise-'));
  }
  const m = await preparerMatiere(source, sortie, {de: t0, a: fin, images: !sansImages, mouvement, info});
  const s = (t) => String(Math.round(t * 10) / 10).replace('.', ',');
  const L = [`Prêt : ${[m.planches.length ? `${m.planches.length} planche${m.planches.length > 1 ? 's' : ''} (une image toutes les ${s(m.pas)} s${m.marquees ? ', son temps écrit en bas à gauche de chaque image' : `, ${m.colonnes} par ligne, de gauche à droite puis ligne par ligne`})` : null,
    m.sons.length ? `le son en ${m.sons.length} morceau${m.sons.length > 1 ? 'x' : ''}` : null].filter(Boolean).join(' et ')}, de ${s(m.debut)} s à ${s(m.debut + m.duree)} s de « ${path.basename(fichier)} ».`];
  if (m.coupe) L.push(`Attention : seules les ${Math.round(DUREE_MAX_S / 60)} premières minutes du passage sont préparées (il en dure ${Math.round((m.coupe - m.debut) / 60)}). Pour la suite : --de ${Math.round(m.debut + m.duree)}.`);
  if (!m.sons.length) L.push(m.a_du_son ? 'Le son n’a pas pu être préparé : tu n’auras que les images.' : 'Ce fichier n’a pas de son : tu n’auras que les images.');
  if (!m.planches.length && !sansImages) L.push('Ce fichier n’a pas d’image : tu n’auras que le son.');
  L.push('Lance le script ci-dessous dans ton outil exec, tel quel et une seule fois. Tu regardes et tu écoutes toi-même, sans programme de transcription ; les temps annoncés sont ceux du fichier. S’il écrit « ÉCHEC », ne devine pas ce qui manque.',
    '', '=== LE SCRIPT ===', scriptOeil(m, sortie), '=== FIN DU SCRIPT ===');
  process.stdout.write(`${L.join('\n')}\n`);
} catch (err) {
  process.stderr.write(`derush-ecouter : ${err.message}\n`);
  process.exit(1);
}
