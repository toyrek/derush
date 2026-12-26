// Préparer, hors ligne, l’index lu par l’app et les empreintes des fichiers joints à la version GitHub.
// node outils/distribution/catalogue.mjs <dossier contenant uniquement les fichiers à publier>
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {NOM_INSTALLATEUR, ANCIENS_NOMS, SCRIPT_LINUX, SCRIPT_MAC} from '../../lib/plateforme.mjs';
import {VERSION} from '../../lib/commun.mjs';
import {DEPOT, versionTelechargeable, lireNouveautes} from '../../lib/maj.mjs';
import {fabriquerExtensionPublique, NOM_EXTENSION} from './extension-claude.mjs';

const depot = fileURLToPath(new URL('../../', import.meta.url));
if (!process.argv[2]) throw new Error('Choisis le dossier de livraison.');
const dossier = path.resolve(process.argv[2]);
const lire = nom => fs.readFileSync(path.join(depot, nom), 'utf8');
if (JSON.parse(lire('package.json')).version !== VERSION) throw new Error('Versions différentes.');
const nouveautes = lire('docs/NOUVEAUTES.md').split(/\r?\n(?=\*\*)/)[1]?.trim();
if (!nouveautes || lireNouveautes(nouveautes, '0')[0]?.version !== VERSION) throw new Error('La note de version est absente.');
const correspondance = new Map();
for (const [cible, nom] of Object.entries(NOM_INSTALLATEUR)) {
  if (!correspondance.has(nom)) correspondance.set(nom, []);
  correspondance.get(nom).push(cible);
}
const base = `${DEPOT}/releases/download/v${VERSION}`;
const fichier = nom => {
  const origine = path.join(dossier, nom);
  const etat = fs.lstatSync(origine);
  if (!etat.isFile() || !etat.size) throw new Error(nom + ' incomplet.');
  const octets = fs.readFileSync(origine);
  const signature = {'.exe': [0, 'MZ'], '.deb': [0, '!<arch>\n'], '.dmg': [octets.length - 512, 'koly'], '.mp4': [4, 'ftyp'], '.zip': [0, 'PK'], '.mcpb': [0, 'PK'], '.sh': [0, '#!/bin/sh\n']};
  const attendu = signature[path.extname(nom)];
  if (attendu) {
    const [debut, texte] = attendu;
    // Un script est court. Tous les autres fichiers pèsent des mégaoctets.
    const minimum = path.extname(nom) === '.sh' ? 1024 : 65536;
    if (octets.length < minimum || octets.subarray(debut, debut + texte.length).toString('ascii') !== texte) throw new Error('Format inattendu pour ' + nom);
  }
  return {nom, octets: octets.length, sha256: createHash('sha256').update(octets).digest('hex'), url: base + '/' + nom};
};
const poser = (source, nom) => {
  const dest = path.join(dossier, nom);
  if (fs.lstatSync(dest, {throwIfNoEntry: false})?.isSymbolicLink()) throw new Error('Choisis un dossier sans liens symboliques.');
  fs.copyFileSync(source, dest);
};
const fichiers = [...correspondance].map(([nom, cibles]) => ({...fichier(nom), cibles}));
// Les noms d’avant l’installateur commun de Windows : le même fichier, recopié. Une copie installée avec l’un d’eux
// le cherche ici pour se mettre à jour. « copie_de » dit à un site de ne pas en faire un bouton.
for (const [ancien, cible] of Object.entries(ANCIENS_NOMS)) {
  poser(path.join(dossier, NOM_INSTALLATEUR[cible]), ancien);
  fichiers.push({...fichier(ancien), cibles: [cible], copie_de: NOM_INSTALLATEUR[cible]});
}
// Le script qui prend le bon paquet sous Debian et Ubuntu part du dépôt, au même commit que les installateurs.
poser(path.join(depot, 'outils/distribution/installer-linux.sh'), SCRIPT_LINUX);
// Celui du Mac aussi : il reçoit l’image disque sans passer par le navigateur, vérifie son empreinte et pose l’app.
poser(path.join(depot, 'outils/distribution/installer-mac.sh'), SCRIPT_MAC);
// L’extension de l’app Claude part du dépôt elle aussi (extension-claude.mjs) : la même pour macOS, Windows et Linux.
// Son empreinte sert ensuite au fichier du registre MCP (« --registre », docs/DISTRIBUTION.md › Le connecteur des IA).
if (fs.lstatSync(path.join(dossier, NOM_EXTENSION), {throwIfNoEntry: false})?.isSymbolicLink()) throw new Error('Choisis un dossier sans liens symboliques.');
fs.writeFileSync(path.join(dossier, NOM_EXTENSION), fabriquerExtensionPublique().octets);
const autres = [SCRIPT_LINUX, SCRIPT_MAC, NOM_EXTENSION, 'Derush-Japon-en-train.mp4', 'Derush-visuels.zip'].filter(n => fs.existsSync(path.join(dossier, n))).map(fichier);
const index = {version: VERSION, source: `${DEPOT}/tree/v${VERSION}`, nouveautes, fichiers, autres};
for (const f of fichiers) if (versionTelechargeable(index, f.nom) !== VERSION) throw new Error('Index inutilisable pour ' + f.nom);
const ecrire = (nom, texte) => {
  const dest = path.join(dossier, nom);
  if (fs.lstatSync(dest, {throwIfNoEntry: false})?.isSymbolicLink()) throw new Error('Choisis un dossier sans liens symboliques.');
  fs.writeFileSync(dest, texte + '\n');
};
ecrire('telechargements.json', JSON.stringify(index, null, 2));
const sommes = [...fichiers, ...autres, fichier('telechargements.json')].map(f => f.sha256 + '  ' + f.nom).join('\n');
ecrire('SHA256SUMS.txt', sommes);
console.log(sommes);
