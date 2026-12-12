// Dérush — les icônes de la porte des IA (MCP 2025-11-25, « icons ») : celle de Dérush pour le serveur, et pour chaque
// outil un pictogramme de l'interface de Dérush (les symboles de public/index.html, dessinés comme dans la fenêtre : trait
// de 1,75, bouts arrondis) en blanc sur une pastille de la couleur de sa famille (lire, monter, son, image, effets,
// vidéo, projets, Drive, IA). Tout est dans le message même (data:) : l'app d'IA ne télécharge rien, et une pastille
// pleine se lit sur un fond clair comme sur un fond sombre.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
import {EDITORIAUX} from './outils-editoriaux.mjs';
const enDonnees = (type, contenu) => `data:${type};base64,${Buffer.from(contenu).toString('base64')}`;

/** Les familles d'outils, et leur couleur. */
export const FAMILLES = {
  lire: '#4C7DF0', monter: '#F08C2E', son: '#1FA971', image: '#9B5DE0', effets: '#E0457B',
  lecture: '#6B7280', video: '#E2463B', projets: '#3B6FD8', drive: '#0F9D58', ia: '#E2463B',
};
/** Chaque outil : [son pictogramme (un symbole i-… de public/index.html), sa famille]. */
export const PICTOS = {
  ...Object.fromEntries(EDITORIAUX.map(([id,,,,, lecture]) => [id, lecture ? ['loupe', 'lire'] : ['crayon', 'monter']])),
  faire_le_point: ['aide', 'lire'], chercher_outils: ['loupe', 'lire'], lire_guide_derush: ['texte', 'lire'], lister_livraisons: ['grille', 'video'],
  analyser_pour_reseaux: ['etoile', 'ia'], lire_analyse_reseaux: ['oeil', 'lire'], voir_planche_analyse: ['image', 'image'],
  preparer_plan_partage: ['crayon', 'ia'], lire_plan_partage: ['texte', 'lire'], lire_rapport_publication: ['texte', 'lire'],
  arreter_conseil_reseaux: ['pause', 'ia'],
  clarifier_voix: ['onde', 'son'],
  diagnostic_voix_off: ['onde','lire'],
  preparer_finition_coupe: ['onde','lire'],
  examiner_coupe: ['grille','lire'],
  preparer_reprise_voix: ['micro','lire'],
  caler_voix_off: ['onde','son'],
  lire_projet: ['tableau', 'lire'], lister_medias: ['grille', 'lire'], lire_transcription: ['texte', 'lire'], regarder_media: ['oeil', 'lire'],
  noter_media: ['crayon', 'lire'], voir_image: ['image', 'lire'], chercher_medias: ['loupe', 'lire'], lister_effets: ['etoile', 'lire'],
  analyser_rushes: ['loupe', 'lire'], creer_premiere_coupe: ['ciseaux', 'monter'],
  etat_miniatures: ['loupe', 'lire'], composer_miniatures: ['palette', 'image'], proposer_miniatures: ['etoile', 'image'],
  voir_miniature: ['image', 'lire'], choisir_miniature: ['coche', 'image'], regler_miniatures_apres_import: ['filtre', 'image'],
  importer_medias: ['importer', 'monter'], ajouter_plan: ['plus', 'monter'], poser_par_dessus: ['calques', 'monter'], deplacer: ['suiv', 'monter'],
  rogner: ['lame', 'monter'], couper: ['ciseaux', 'monter'], supprimer: ['poubelle', 'monter'], dupliquer: ['dupliquer', 'monter'], ajouter_case: ['case', 'monter'],
  regler_son: ['onde', 'son'], egaliser_son: ['vague', 'son'], detacher_son: ['oreille', 'son'], couper_sur_le_temps: ['eclair', 'son'],
  regler_couleur: ['palette', 'image'], copier_couleur: ['copier', 'image'], regler_vitesse: ['horloge', 'image'], regler_fondu: ['filtre', 'image'],
  poser_transition: ['relais', 'image'], arret_sur_image: ['pause', 'image'], a_l_envers: ['retour', 'image'],
  poser_effet: ['etoile', 'effets'], poser_animation: ['baguette', 'effets'], regler_effet: ['reglages', 'effets'], regler_style: ['titre', 'effets'],
  regler_format: ['cadre', 'effets'], poser_marqueur: ['drapeau', 'effets'],
  lecture: ['lire', 'lecture'], historique: ['annuler', 'lecture'],
  lire_impact: ['rendu', 'video'],
  creer_video: ['film', 'video'], exporter: ['publier', 'video'], etat_video: ['rendu', 'video'],
  lister_projets: ['dossier', 'projets'], ouvrir_projet: ['finder', 'projets'], creer_projet: ['plus', 'projets'],
  lister_projets_distance:['dossier','projets'], ouvrir_projet_distance:['dossier','projets'], completer_montage_distance:['finder','projets'],
  lister_sources_montage:['dossier','projets'], reperer_tournage:['finder','projets'], lancer_montage_distance:['etincelle','ia'],
  etat_montage_distance:['rendu','ia'], ouvrir_suivi_montage:['tel-direct','ia'], envoyer_retouche:['envoi','ia'],
  fermer_suivi_montage:['stop','ia'], arreter_montage_distance:['stop','ia'],
  parcourir_drive: ['nuage', 'drive'], importer_depuis_drive: ['importer', 'drive'], envoyer_sur_drive: ['envoi', 'drive'],
  demander_montage: ['etincelle', 'ia'], reprendre_montage:['etincelle','ia'], lister_ia_montage:['prise','ia'], suivre_montage: ['tel-direct', 'ia'], arreter_montage: ['stop', 'ia'],
};

let SYMBOLES = null;
/** Les symboles de l'interface (public/index.html) : nom → contenu SVG (dans un cadre de 24 × 24). */
export function symboles() {
  if (SYMBOLES) return SYMBOLES;
  SYMBOLES = new Map();
  try {
    const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
    for (const m of html.matchAll(/<symbol id="i-([a-z0-9-]+)" viewBox="0 0 24 24">([\s\S]*?)<\/symbol>/g)) SYMBOLES.set(m[1], m[2]);
  } catch { /* fenêtre absente (un Dérush réduit) : pas de pictogramme */ }
  return SYMBOLES;
}

/** L'icône d'un outil : un SVG (pastille arrondie de sa couleur, pictogramme blanc), ou null s'il n'en a pas. */
export function iconeOutil(nom) {
  const [picto, famille] = PICTOS[nom] ?? [];
  const dessin = picto ? symboles().get(picto) : null;
  if (!dessin) return null;
  // un symbole « plein » (des points, un rond rempli) garde son remplissage : il est en blanc, comme le trait
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48"><rect width="24" height="24" rx="6.5" fill="${FAMILLES[famille]}"/>`
    + `<g transform="translate(4.2 4.2) scale(0.65)" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${dessin.replace(/currentColor/g, '#fff')}</g></svg>`;
  return [{src: enDonnees('image/svg+xml', svg), mimeType: 'image/svg+xml', sizes: ['any']}];
}

let SERVEUR = null;
/** Les icônes de Dérush pour le serveur : le PNG de l'app (128 px), et le SVG (toutes tailles). */
export function iconesServeur() {
  if (SERVEUR) return SERVEUR;
  SERVEUR = [];
  try { SERVEUR.push({src: enDonnees('image/png', fs.readFileSync(path.join(PUBLIC, 'marque', 'derush-128.png'))), mimeType: 'image/png', sizes: ['128x128']}); } catch { /* sans PNG */ }
  try { SERVEUR.push({src: enDonnees('image/svg+xml', fs.readFileSync(path.join(PUBLIC, 'icone.svg'))), mimeType: 'image/svg+xml', sizes: ['any']}); } catch { /* sans SVG */ }
  return SERVEUR;
}
