#!/usr/bin/env node
// derush-animation — la commande des ateliers d'animation : ce qui existe, ce qui s'installe, la scène Blender ouverte.
// Les commandes dont l'IA du montage se sert passent par le relais de Dérush quand il est là (il agit hors du bac à
// sable de l'IA). Ce que la personne installe elle-même se fait toujours sur place.
import path from 'node:path';
import {installerDessins, installerAtelier} from '../lib/ateliers-animation.mjs';
import {etatIdol, installerIdol, preparerIdol} from '../lib/objet-idol.mjs';
import {installerExtensionBlender} from '../lib/blender-direct.mjs';
import {actionAnimation} from '../lib/actions-animation.mjs';
import {demanderParBoite} from '../lib/boite.mjs';

const AIDE = [
  'derush-animation — les animations et la photo vers 3D de Dérush',
  '  liste                               les pages de départ et les moteurs disponibles',
  '  effets [mot]                        chercher parmi les effets PixelFX',
  '  icones [mot] [calques|trait|bicolore]  chercher une icône Kubai dans le style choisi',
  '  installer [dessins]                 télécharger tous les ateliers de dessin',
  '  installer <atelier>                 en télécharger un seul (pixel, manga, papier… : « liste » donne leurs noms)',
  '  idol etat|installer|preparer [dossier-DINOv3]   préparer le moteur photo sur cet ordinateur',
  '  photo image.jpg scene/objet.ply     construire un objet 3D avec les poids déjà disponibles',
  '  blender extension                   chemin de l’extension à ouvrir dans Blender',
  '  blender installer                   ajouter l’extension aux préférences de Blender',
  '  blender scene|objet Nom             lire la scène Blender autorisée dans Connexions',
  '  blender ajouter cube|sphere|plan Nom X Y Z      poser une forme dans la scène ouverte (Blender en mode Objet)',
  '  blender exporter scene.glb [Nom …]  exporter des objets de cette scène dans le montage',
  'Pour créer ou rendre une animation : derush-toile gabarit <nom> toile, puis derush-toile rendre toile/index.html -o rendu/animation.mp4',
  '(une vidéo verticale : ajoute --largeur 1080 --hauteur 1920).',
].join('\n');

/** Ce que la personne lance elle-même (ici à la main, ou d'un clic dans Connexions) : toujours sur place. */
const SUR_PLACE = {
  'installer dessins': () => installerDessins(),
  'installer idol': () => installerIdol(),
  'installer blender': () => installerExtensionBlender(),
  'idol etat': () => etatIdol(),
  'idol installer': () => installerIdol(),
  'idol preparer': (dossier) => preparerIdol(dossier),
  'blender installer': () => installerExtensionBlender(),
  'blender extension': async () => path.join(await installerAtelier('blender'), 'source', 'addon.py'),
};
/** Les commandes dont l'IA du montage se sert : le relais les fait pour elle, hors de son bac à sable. */
const PAR_LE_RELAIS = ['liste', 'effets', 'icones', 'installer', 'photo', 'blender'];

/** Demande l'action au relais de Dérush ; sans relais (la commande lancée à la main), la fait sur place. */
async function utiliser(args) {
  const jeton = process.env.DERUSH_RELAIS_JETON;
  const boite = process.env.DERUSH_RELAIS_BOITE;
  const url = process.env.DERUSH_RELAIS;
  const cwd = process.cwd();
  if (!jeton || (!boite && !url)) return actionAnimation(args, {cwd});
  const corps = {args, cwd};
  const ligne = boite ? await demanderParBoite({boite, jeton, route: 'animation', corps}) : await demanderParReseau(url, jeton, corps);
  const marque = /^##DERUSH-ANIMATION (.*)##$/.exec(ligne || '');
  if (!marque) throw new Error('Le relais de Dérush n’a pas répondu.');
  const resultat = JSON.parse(marque[1]);
  if (!resultat.ok) throw new Error(resultat.message);
  return resultat.valeur;
}

/** La ligne de réponse du relais, quand il écoute sur une adresse locale plutôt que dans une boîte de fichiers. */
async function demanderParReseau(url, jeton, corps) {
  const reponse = await fetch(`${url}/animation`, {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-derush-relais': jeton},
    body: JSON.stringify(corps),
  });
  return (await reponse.text()).split('\n').find((l) => l.startsWith('##DERUSH-ANIMATION '));
}

async function executer(args) {
  const [cmd, choix, ...suite] = args;
  if (!cmd || ['-h', '--help'].includes(cmd)) return AIDE;
  // « installer » tout court : tous les ateliers de dessin
  const geste = cmd === 'installer' && !choix ? 'installer dessins' : `${cmd} ${choix}`;
  if (Object.hasOwn(SUR_PLACE, geste)) return SUR_PLACE[geste](...suite);
  if (PAR_LE_RELAIS.includes(cmd)) return utiliser(args);
  throw Object.assign(new Error(`Commande inconnue : « ${cmd} ».`), {avecAide: true});
}

try {
  const resultat = await executer(process.argv.slice(2));
  console.log(typeof resultat === 'string' ? resultat : JSON.stringify(resultat, null, 2));
} catch (e) {
  // l'aide d'abord, la phrase ensuite : la dernière ligne est celle qu'on lit
  if (e.avecAide) console.error(AIDE);
  console.error(`Dérush : ${e.message}`);
  process.exitCode = 1;
}
