// Préparer, hors ligne, l’index lu par l’app et les empreintes des fichiers joints à la version GitHub.
// node outils/distribution/catalogue.mjs <dossier contenant uniquement les fichiers à publier>
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {NOM_INSTALLATEUR} from '../../lib/plateforme.mjs';
import {VERSION} from '../../lib/commun.mjs';
import {DEPOT, versionTelechargeable, lireNouveautes} from '../../lib/maj.mjs';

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
  const signature = {'.exe': [0, 'MZ'], '.deb': [0, '!<arch>\n'], '.dmg': [octets.length - 512, 'koly'], '.mp4': [4, 'ftyp'], '.zip': [0, 'PK']};
  const attendu = signature[path.extname(nom)];
  if (attendu) {
    const [debut, texte] = attendu;
    if (octets.length < 65536 || octets.subarray(debut, debut + texte.length).toString('ascii') !== texte) throw new Error('Format inattendu pour ' + nom);
  }
  return {nom, octets: octets.length, sha256: createHash('sha256').update(octets).digest('hex'), url: base + '/' + nom};
};
const fichiers = [...correspondance].map(([nom, cibles]) => ({...fichier(nom), cibles}));
const autres = ['Derush-Japon-en-train.mp4', 'Derush-visuels.zip'].filter(n => fs.existsSync(path.join(dossier, n))).map(fichier);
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
