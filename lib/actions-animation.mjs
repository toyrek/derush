// Les opérations d'animation qui ont besoin de la carte graphique ou de la session Blender choisie.
import fs from 'node:fs';
import path from 'node:path';
import {etatIdol, photoVersObjet} from './objet-idol.mjs';
import {etatBlenderDirect, utiliserBlender} from './blender-direct.mjs';
import {ATELIERS, dossierDessin, etatAteliers, installerAtelier} from './ateliers-animation.mjs';
import {dossierBibliotheques, gabarits} from './toile.mjs';

/** Au-delà, la liste noie la conversation de l'IA (Kubai compte plus de 3 000 icônes) : elle est coupée, et le dit. */
const NOMS_MAX = 300;
const STYLES_ICONES = {calques: 'icons', trait: 'line/icons', bicolore: 'duotone/icons'};

/** Tous les noms d'un catalogue : les effets PixelFX (« famille/nom ») ou les icônes Kubai d'un style. */
function nomsConnus(commande, style) {
  if (commande === 'effets') {
    const dossier = dossierDessin('pixel');
    if (!dossier) throw new Error('Installe les effets dans Connexions → Dessins et animations.');
    return JSON.parse(fs.readFileSync(path.join(dossier, 'effets.json'), 'utf8'));
  }
  if (!Object.hasOwn(STYLES_ICONES, style)) throw new Error('Choisis le style calques, trait ou bicolore.');
  const dossier = path.join(dossierBibliotheques(), 'kubai-icons', 'dist', STYLES_ICONES[style]);
  if (!fs.existsSync(dossier)) throw new Error('Installe le moteur de rendu dans les réglages de Dérush.');
  return fs.readdirSync(dossier).filter((n) => n.endsWith('.js')).map((n) => n.slice(0, -3));
}

/** Les noms qui contiennent `recherche`, un par ligne. Une recherche vide ou trop large le dit au lieu de se taire. */
function nomsDuCatalogue(commande, recherche = '', style = 'calques') {
  const quoi = commande === 'effets' ? 'effet' : 'icône';
  const trouves = nomsConnus(commande, style).filter((n) => n.includes(recherche.toLowerCase()));
  if (!trouves.length) return `Aucun nom d’${quoi} ne contient « ${recherche} ». Les noms sont en anglais (camera, arrow, confetti) : essaie un mot plus court, ou « derush-animation ${commande} » sans mot pour tout voir.`;
  if (trouves.length <= NOMS_MAX) return trouves.join('\n');
  return `${trouves.slice(0, NOMS_MAX).join('\n')}\n… et ${trouves.length - NOMS_MAX} autres : ajoute un mot pour chercher (derush-animation ${commande} <mot>).`;
}

/**
 * Installe un atelier de dessin (une archive figée et vérifiée, comme le fait « derush-toile gabarit »). Les moteurs
 * que la personne choisit elle-même dans Connexions (Idol, l'extension de Blender) ne s'installent pas par ici.
 */
async function installerDessin(id) {
  const dessins = Object.keys(ATELIERS).filter((nom) => !ATELIERS[nom].prive);
  if (!dessins.includes(id)) throw new Error(`Atelier de dessin inconnu : ${id}. Ceux qui s’installent ainsi : ${dessins.join(', ')}.`);
  await installerAtelier(id);
  return `L’atelier ${ATELIERS[id].nom} est installé.`;
}

/** Le vrai chemin, liens suivis ; s'il n'existe pas, la phrase donnée plutôt que l'erreur du système. */
function vraiChemin(chemin, absent) {
  try { return fs.realpathSync(chemin); } catch { throw new Error(absent); }
}

export async function actionAnimation(args, {cwd, atelier = cwd, lisibles = [], signal}) {
  signal?.throwIfAborted();
  if (!Array.isArray(args) || args.length > 40 || args.some(v => typeof v !== 'string' || v.length > 1000)) throw new Error('Demande d’animation illisible.');
  if (args[0] === 'liste' && args.length === 1) {
    // le chemin de l'extension reste dans Dérush : l'IA apprend seulement ce que l'extension posée sait faire
    const {actif, installe, version, manque} = etatBlenderDirect();
    return {...etatAteliers(), gabarits: gabarits().map(g => g.nom), idol: etatIdol(), blender: {actif, installe, version, manque}};
  }
  if (['icones', 'effets'].includes(args[0]) && args.length <= 3) return nomsDuCatalogue(...args);
  if (args[0] === 'installer' && args.length === 2) return installerDessin(args[1]);
  const racine = vraiChemin(atelier, 'Le dossier du montage est introuvable.');
  const dedans = (f, base = racine) => {
    const relatif = path.relative(base, f);
    return !path.isAbsolute(relatif) && relatif !== '..' && !relatif.startsWith('..' + path.sep);
  };
  cwd = vraiChemin(path.resolve(racine, cwd), 'Ce dossier n’existe pas dans le montage.');
  if (!dedans(cwd)) throw new Error('Choisis un dossier du montage.');
  const fichier = (valeur, nouveau) => {
    if (!valeur) throw new Error('Il manque un nom de fichier.');
    const cible = path.resolve(cwd, valeur);
    if (!dedans(cible)) throw new Error('Ce chemin sort du dossier de montage.');
    // Le parent doit réellement exister. Une sortie déjà occupée, même par un lien cassé, reste intacte.
    const reel = nouveau
      ? path.join(vraiChemin(path.dirname(cible), `Le dossier de sortie n’existe pas encore : crée d’abord ${path.dirname(valeur)}.`), path.basename(cible))
      : vraiChemin(cible, `Fichier introuvable : ${valeur}.`);
    if (!dedans(reel) && (nouveau || !lisibles.some(source => {
      try { return dedans(reel, fs.realpathSync(source)); } catch { return false; }
    }))) throw new Error('Ce chemin sort du dossier de montage.');
    if (nouveau && fs.lstatSync(reel, {throwIfNoEntry: false})) throw new Error('Choisis un nouveau fichier de sortie.');
    return reel;
  };
  if (args[0] === 'photo' && args.length === 3) return photoVersObjet(fichier(args[1],false),fichier(args[2],true),signal);
  if (args[0] === 'blender') {
    const [,action,...params] = args;
    if (action === 'exporter') params[0] = fichier(params[0],true);
    return utiliserBlender(action, params, {signal});
  }
  throw new Error('Commande d’animation inconnue. Celles qui existent : liste, effets, icones, installer, photo, blender (derush-animation --help).');
}
