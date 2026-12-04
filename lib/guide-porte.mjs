// Le pont et le serveur donnent la même documentation, y compris avant l’ouverture d’un projet.
import fs from 'node:fs';
import {DEFINITIONS, ouJouer, RESERVES_EXTERIEUR} from './porte-ia-outils.mjs';

const RESSOURCES = [
  {uri: 'derush://guide', name: 'Piloter Dérush', mimeType: 'text/markdown', description: 'Du rush au montage livré et à sa notation pour les réseaux.'},
  {uri: 'derush://outils', name: 'Catalogue des outils', mimeType: 'application/json', description: 'Commandes et schémas de la version installée.'},
];
const normaliser = (t) => t.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
export function chercherOutils({recherche = '', details = false} = {}, interne = false) {
  const mots = normaliser(String(recherche)).trim().split(/\s+/).filter(Boolean);
  return DEFINITIONS.filter((d) => !interne || !RESERVES_EXTERIEUR.has(d.name)).filter((d) => {
    const texte = normaliser([d.name.replaceAll('_', ' '), d.title, d.description].join(' '));
    return mots.every((m) => texte.includes(m));
  }).map((d) => ({nom: d.name, titre: d.title, lieu: ouJouer(d.name), lecture: d.annotations.readOnlyHint,
    ...(details ? {description: d.description, arguments: d.inputSchema} : {})}));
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
