// Le pont et le serveur donnent la même documentation, y compris avant l’ouverture d’un projet.
import fs from 'node:fs';
import {DEFINITIONS, ouJouer, RESERVES_EXTERIEUR} from './porte-ia-outils.mjs';

const RESSOURCES = [
  {uri: 'derush://guide', name: 'Piloter Dérush', mimeType: 'text/markdown', description: 'Du rush au montage livré et à sa notation pour les réseaux.'},
  {uri: 'derush://outils', name: 'Catalogue des outils', mimeType: 'application/json', description: 'Commandes et schémas de la version installée.'},
];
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

/**
 * Les outils de cette version. Sans mot : tout le catalogue. Avec une recherche : les outils qui en parlent, du plus
 * proche au moins proche. Une IA écrit souvent une phrase entière (« noter la vidéo finie ») : chaque mot utile compte,
 * un outil n'a pas besoin de les contenir tous, et un mot trouvé dans le nom pèse plus qu'un mot de la description.
 */
export function chercherOutils({recherche = '', details = false} = {}, interne = false) {
  const voulus = [...new Set(motsDe(recherche).filter((m) => !MOTS_VIDES.has(m)).map(radical).filter((m) => m.length >= 2))];
  const fiche = (d) => ({nom: d.name, titre: d.title, lieu: ouJouer(d.name), lecture: d.annotations.readOnlyHint,
    ...(details ? {description: d.description, arguments: d.inputSchema} : {})});
  const permis = DEFINITIONS.filter((d) => !interne || !RESERVES_EXTERIEUR.has(d.name));
  if (!voulus.length) return permis.map(fiche);
  // la recherche ne se trouve pas elle-même (sa description cite des exemples de recherches)
  const notes = permis.filter((d) => d.name !== 'chercher_outils').map((d) => {
    const champs = [[motsDe(d.name), 4], [motsDe(d.title), 3], [motsDe(d.description), 1]];
    let trouves = 0;
    let poids = 0;
    for (const v of voulus) {
      const p = Math.max(0, ...champs.map(([mots, valeur]) => (mots.some((m) => m.startsWith(v)) ? valeur : 0)));
      if (p) { trouves++; poids += p; }
    }
    return {d, trouves, poids};
  }).filter((x) => x.trouves);
  // d'abord ceux qui répondent au plus de mots, puis ceux où ces mots comptent le plus (le nom, le titre)
  notes.sort((a, b) => b.trouves - a.trouves || b.poids - a.poids || a.d.name.localeCompare(b.d.name));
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
export function ressourcePorte(methode, params, interne = false) {
  if (methode === 'resources/list') return {resources: RESSOURCES};
  if (methode !== 'resources/read') return null;
  const r = RESSOURCES.find((x) => x.uri === params?.uri);
  if (!r) throw Object.assign(new Error('Ressource Dérush inconnue.'), {code: -32002});
  const text = r.uri === 'derush://guide' ? lireGuide() : JSON.stringify(chercherOutils({details: true}, interne));
  return {contents: [{uri: r.uri, mimeType: r.mimeType, text}]};
}
