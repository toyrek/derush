// Le pont et le serveur donnent la même documentation, y compris avant l’ouverture d’un projet.
import fs from 'node:fs';
import {DEFINITIONS, ouJouer, RESERVES_EXTERIEUR, VUE_PORTE, TYPE_VUE} from './porte-ia-outils.mjs';
import {iconePicto} from './porte-ia-icones.mjs';

const RESSOURCES = [
  {uri: 'derush://guide', name: 'Piloter Dérush', mimeType: 'text/markdown', description: 'Du rush au montage livré et à sa notation pour les réseaux.', picto: ['texte', 'lire']},
  {uri: 'derush://outils', name: 'Catalogue des outils', mimeType: 'application/json', description: 'Commandes et schémas de la version installée.', picto: ['outil', 'lire']},
];
/** La vue de Dérush (MCP Apps) : une page affichée à côté d'une réponse, pour une app qui sait le faire. */
const VUE = {uri: VUE_PORTE, name: 'Vue de Dérush', mimeType: TYPE_VUE, description: 'Dérush dans la conversation : le point, le suivi d’un montage, une routine, la note d’une vidéo.', picto: ['film', 'video']};
let PAGE_VUE = null;
/** La page de la vue : un seul fichier, qui ne charge rien d'ailleurs (lib/porte-ia-vue.html). */
export const lireVue = () => (PAGE_VUE ??= fs.readFileSync(new URL('./porte-ia-vue.html', import.meta.url), 'utf8'));
const normaliser = (t) => t.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
/** Les mots d'un texte, sans majuscule ni accent (« sous-titres » donne « sous » et « titres »). */
const motsDe = (t) => normaliser(String(t ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Les petits mots d'une phrase, qui ne cherchent rien : « noter la vidéo finie » cherche « noter », « vidéo » et « finie ». */
const MOTS_VIDES = new Set(('le la les l un une des de du d et ou a au aux en pour sur dans par avec sans que qui ce cet cette ces mon ma mes ton ta tes sa ses '
  + 'je j tu il elle on nous vous est sont faire fais comment quel quelle quoi veux peux peut faut y ai as outil outils derush').split(' '));
/** Le début d'un mot, sans sa fin qui change : « noter », « notes » et « notation » se retrouvent, « coupe » et « couper » aussi. */
const radical = (m) => (m.length > 4 ? m.replace(/(ations?|ements?|ees?|er|ez|es|ent|e|s|x)$/, '') : m);
/** Les 15 premiers résultats d'une recherche : de quoi choisir, sans redonner tout le catalogue. */
const MAX_TROUVES = 15;
const utiles = phrase => [...new Set(motsDe(phrase).filter(m => !MOTS_VIDES.has(m)).map(radical).filter(m => m.length >= 2))];

// Le vocabulaire du montage ne coïncide pas toujours avec le nom d'une commande.
// Deux mots ensemble départagent par exemple les blancs du son et le noir et blanc.
const parcours = new Map(Object.entries({
  preparer_effets: ['storyboard effets spéciaux','budget vfx','éclairage de scène','transformer le bureau en chambre','changer le décor','incruster un produit','changer les angles de caméra','trucages'],
  inventorier_effets: ['connecteurs effets spéciaux','modèles higgsfield','catalogue vfx','moteurs sans clé','cli higgsfield','editing room','xfields'],
  creer_effet_local: ['fond vert','masque sam','effacer un câble','retirer un objet','palette de référence','couleurs de référence','LaMa','suivi de plaque','retouche gratuite','lumière sur le décor','détourer une personne','runway','luma','sans envoi'],
  controler_effet: ['comparer la retouche','contrôler le raccord','mesurer les saccades','zone protégée'],
  suivre_effets: ['autorisation effets','budget restant','devis vfx','validation du prix','suivi higgsfield','refus de la personne'],
  proposer_effet_higgsfield: ['remplacer un objet','genjutsu','seedance','proposer une retouche vidéo','créer un décor vide'],
  importer_effet_local: ['récupérer la retouche locale','ajouter le rendu local aux médias'],
  analyser_rushes: ['dérushage','dérusher','trier les rushs','analyser les rushs','première sélection','tester des débuts',
    'comparer les accroches','meilleure accroche','hook','réactions des jeunes','trouver des réactions','premier assemblage'],
  preparer_finition_coupe: ['finition','plans de coupe','musique et voix','mixer la musique','calage musique','relire les paroles','seconde écoute'],
  examiner_coupe: ['planche de montage','examiner la coupe','écouter les raccords','voir la sélection','regarder les extraits','planche des rushes'],
  creer_premiere_coupe: ['créer la première coupe','premier montage','faire un bout à bout'],
  lister_projets_distance: ['retrouver un ancien projet','bibliothèque à distance'],
  ouvrir_projet_distance: ['reprendre le projet à distance','rouvrir le montage du PC'],
  lister_sources_montage: ['rushes sur mon ordinateur','dossiers autorisés','tournage local','rushs du pc'],
  reperer_tournage: ['vérifier le lien drive','voir les rushes du lien','repérer les fichiers','vérifier un dossier partagé'],
  lancer_montage_distance: ['monter depuis un lien drive','montage à distance','depuis un dossier local','envoie moi le direct'],
  completer_montage_distance: ['ajouter une autre source','ajouter les rushes du pc','compléter depuis un lien drive'],
  ouvrir_suivi_montage: ['voir le montage en direct','lien de suivi','lien de visionnage','sur mon téléphone','suivre à distance'],
  etat_montage_distance: ['où en est le montage','retrouver le lien de suivi','avancement du projet à distance'],
  envoyer_retouche: ['corriger à cet instant','retouche à distance','donner un retour','modifier à la seconde'],
  fermer_suivi_montage: ['fermer le direct','révoquer le lien','couper la projection'],
  arreter_montage_distance: ['arrêter le montage à distance','arrêter cet import'],
  demander_montage: ['monter automatiquement','montage automatisé','montage automatique','déléguer le montage','monter avec l’IA','faire le montage complet'],
  arreter_montage: ['arrêter de monter','arrêter le montage','annuler le montage','interrompre le montage'],
  reprendre_montage: ['reprendre le montage','reprendre après interruption'],
  suivre_montage: ['montage en cours','suivre le montage','avancement du montage'],
  lire_impact: ['moins de blancs','combler les blancs','trouver les blancs','enlever les blancs','réduire les blancs','trous de parole','blancs entre phrases','rythme du montage'],
  lire_transcription: ['couper les silences','mots horodatés','retranscrire un rush'],
  inviter_voix_off: ['voix à distance','studio voix','enregistrer la voix','lien voix off','inviter un narrateur','enregistrer sur téléphone'],
  lire_seance_voix: ['récupérer la voix','voix envoyée','récupérer les prises'],
  lien_seance_voix: ['retrouver le lien','renvoyer le lien','lien existant','nouveau lien de séance'],
  diagnostic_voix_off: ['diagnostic voix','vérifier le texte','contrôler le calage','vérifier le prompteur','voix trop longue'],
  preparer_reprise_voix: ['refaire une phrase','redemander une prise','reprendre les phrases','réenregistrer une phrase'],
  caler_voix_off: ['mettre les voix','ajouter ma voix','placer les prises','synchroniser la voix','caler la voix','intégrer la voix'],
  lister_seances_voix: ['voix reçues','prises reçues','séances de voix'],
  lister_catalogues_derushage: ['dérushage du disque','dérusher le disque','catalogue du disque'],
  preparer_routine: ['routine du jour','vidéo du jour','contenu du jour','où en est la routine','tâche planifiée','vidéo quotidienne','agent autonome'],
  enregistrer_routine: ['créer une routine','régler la routine','vidéo chaque jour','contenu tous les jours','contenu quotidien','une vidéo par jour','vidéo régulière','automatiser les vidéos'],
  lancer_routine: ['lancer la routine','faire la vidéo du jour','relancer la routine'],
  noter_routine: ['fermer le passage','terminer la routine','compte rendu de la routine','sauter la routine'],
  lire_routines: ['mes routines','voir les routines','journal des routines','sujets déjà traités'],
  retirer_routine: ['retirer la routine','supprimer la routine'],
}).map(([nom,formules]) => [nom,formules.map(utiles).filter(m => m.length)]));

const precisions = new Set(utiles('retrouver renvoyer redemander refaire réenregistrer récupérer reprendre synchroniser arrêter annuler interrompre'));
function pertinence(nom, voulus) {
  const pistes = parcours.get(nom) || [];
  let score = 0;
  for (const piste of pistes) {
    if (piste.length === 1 && voulus.length !== 1) continue;
    if (piste.every(m => voulus.includes(m))) score = Math.max(score,piste.length+(precisions.has(piste[0])?4:0));
  }
  return score;
}

/**
 * Les outils de cette version. Sans mot : tout le catalogue. Avec une recherche : les outils qui en parlent, du plus
 * proche au moins proche. Une IA écrit souvent une phrase entière (« noter la vidéo finie ») : chaque mot utile compte,
 * un outil n'a pas besoin de les contenir tous, et un mot trouvé dans le nom pèse plus qu'un mot de la description.
 */
export function chercherOutils(choix, interne = false) {
  // une app envoie parfois « arguments: null » : comme sans argument (lu tel quel, le pont tombait, Dérush fermé)
  const {recherche = '', details = false} = choix ?? {};
  const voulus = utiles(recherche);
  const fiche = (d) => ({nom: d.name, titre: d.title, lieu: ouJouer(d.name), lecture: d.annotations.readOnlyHint,
    ...(details ? {description: d.description, arguments: d.inputSchema} : {})});
  const permis = DEFINITIONS.filter((d) => !interne || !RESERVES_EXTERIEUR.has(d.name));
  if (!voulus.length) return permis.map(fiche);
  const demande = motsDe(recherche).join('_');
  // la recherche ne se trouve pas elle-même (sa description cite des exemples de recherches)
  const notes = permis.filter((d) => d.name !== 'chercher_outils').map((d) => {
    const champs = [[motsDe(d.name), 4], [motsDe(d.title), 3], [motsDe(d.description), 1]];
    let trouves = 0;
    let poids = 0;
    for (const v of voulus) {
      const p = Math.max(0, ...champs.map(([mots, valeur]) => (mots.some((m) => m.startsWith(v)) ? valeur : 0)));
      if (p) { trouves++; poids += p; }
    }
    const nomExact = demande === d.name;
    const geste = nomExact ? 100 : pertinence(d.name,voulus);
    return {d, trouves, poids, geste};
  }).filter(x => x.geste || x.trouves);
  notes.sort((a, b) => b.geste - a.geste || b.trouves - a.trouves || b.poids - a.poids || a.d.name.localeCompare(b.d.name));
  return notes.slice(0, MAX_TROUVES).map((x) => fiche(x.d));
}
/** La phrase qui accompagne une recherche : combien d'outils, ou comment chercher autrement quand il n'y en a pas. */
export function direRecherche(recherche, outils) {
  const r = String(recherche ?? '').trim();
  if (!r) return `${outils.length} outils dans cette version de Dérush.`;
  if (!outils.length) return `Aucun outil ne parle de « ${r} ». Essaie un seul mot (couper, son, note, drive, miniature, voix…), ou lis lire_guide_derush.`;
  return `${outils.length} outil${outils.length > 1 ? 's' : ''} pour « ${r} », du plus proche au moins proche.${outils.length === MAX_TROUVES ? ' Précise ta recherche pour en voir d’autres.' : ''}`;
}
export const lireGuide = () => fs.readFileSync(new URL('../competences/derush-piloter/SKILL.md', import.meta.url), 'utf8');
/**
 * Les ressources de la porte (resources/list, resources/templates/list, resources/read) : le guide, le catalogue des
 * outils et, pour une app qui sait afficher une vue (`vues`), la page de la vue. Les icônes à partir de 2025-11-25.
 */
export function ressourcePorte(methode, params, interne = false, {protocole = null, vues = false} = {}) {
  if (methode === 'resources/templates/list') return {resourceTemplates: []};
  if (methode === 'resources/list') {
    const icones = String(protocole ?? '') >= '2025-11-25';
    return {resources: [...RESSOURCES, ...(vues ? [VUE] : [])].map(({picto, ...r}) => {
      const icons = icones ? iconePicto(picto[0], picto[1]) : null;
      return icons ? {...r, icons} : r;
    })};
  }
  if (methode !== 'resources/read') return null;
  // la vue se lit même sans l'avoir vue dans la liste : c'est l'outil qui la nomme (_meta.ui.resourceUri)
  if (params?.uri === VUE_PORTE) return {contents: [{uri: VUE.uri, mimeType: VUE.mimeType, text: lireVue(), _meta: {ui: {prefersBorder: true}}}]};
  const r = RESSOURCES.find((x) => x.uri === params?.uri);
  // une ressource inconnue : −32002 jusqu'à 2025-11-25, « paramètres invalides » depuis le protocole sans état
  if (!r) throw Object.assign(new Error('Ressource Dérush inconnue.'), {code: String(protocole ?? '') >= '2026-07-28' ? -32602 : -32002});
  const text = r.uri === 'derush://guide' ? lireGuide() : JSON.stringify(chercherOutils({details: true}, interne));
  return {contents: [{uri: r.uri, mimeType: r.mimeType, text}]};
}
