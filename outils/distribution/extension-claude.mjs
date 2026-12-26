// Dérush — l'extension de l'app Claude à publier (Derush.mcpb) et le fichier du registre MCP qui la décrit (server.json).
// La même extension pour macOS, Windows et Linux. Elle ne contient pas Dérush : seulement un lanceur
// (outils/distribution/extension/lanceur.cjs) qui trouve le Dérush installé sur l'ordinateur et lance son pont, ou dit
// comment installer Dérush quand il n'y est pas. Elle n'a donc pas à changer quand Dérush se met à jour.
// Dérush › Connexions › « Brancher » reste la voie de qui a déjà Dérush (lib/porte-apps.mjs) ; celle-ci sert à qui part
// de l'app Claude (un fichier à ouvrir, docs/CONNECTEUR.md) ou du registre MCP. L'annuaire de Claude, lui, ne prend plus
// les fichiers .mcpb (sa documentation, lue le 26 déc. 2026) : un serveur local n'y entre que dans un plugin.
//   node outils/distribution/extension-claude.mjs <dossier>             écrit <dossier>/Derush.mcpb, dit son empreinte
//   node outils/distribution/extension-claude.mjs --registre <fichier>  écrit sur la sortie le server.json de ce fichier
// Rien n'est envoyé nulle part : publier dans le registre MCP reste un geste de la personne, avec le compte GitHub du
// dépôt (docs/DISTRIBUTION.md › Le connecteur des IA).
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {VERSION} from '../../lib/commun.mjs';
import {NOM_SERVEUR, definitionsPour, PROTOCOLES} from '../../lib/porte-ia-outils.mjs';
import {zip} from '../../lib/zip.mjs';

const DEPOT_FICHIERS = fileURLToPath(new URL('../../', import.meta.url));
const DEPOT = 'https://github.com/toyrek/derush';
const SITE = 'https://www.yabai.fr/labo-ia/derush';
export const NOM_EXTENSION = 'Derush.mcpb';
/** Le nom de Dérush dans le registre MCP : le compte GitHub du dépôt, vérifié par le registre à la publication. */
export const NOM_REGISTRE = 'io.github.toyrek/derush';
const SCHEMA_REGISTRE = 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json';
// la phrase du registre : cent caractères au plus (son schéma), en anglais comme le premier paragraphe de la page du dépôt
export const PHRASE_REGISTRE = 'Edit videos in Dérush, a free local video editor: import, cut, sound, color, titles, render.';

const semver = (v) => { const p = String(v).split('.').filter((x) => /^\d+$/.test(x)); while (p.length < 3) p.push('0'); return p.slice(0, 3).join('.'); };
/** La première phrase de la description d'un outil : ce que la fiche de l'extension en montre. */
function premierePhrase(description) {
  const p = String(description).split(/(?<=[.:]) /)[0].replace(/[ :]+$/, '');
  return /[.!?]$/.test(p) ? p : `${p}.`;
}

const LONGUE = `**Dérush** est un logiciel de montage vidéo libre et gratuit (GPL-3.0), fait par l’association YABAÏ, qui s’installe sur ton ordinateur (macOS, Windows, Linux). Cette extension laisse Claude le piloter : il importe tes rushes, les regarde, lit ce qui s’y dit, propose une première coupe, pose les plans, règle le son et les couleurs, titre, puis fabrique la vidéo. Tu vois chacun de ses gestes sur la timeline, et chacun s’annule.

- Dérush doit être installé : ${DEPOT}/releases/latest. S’il est fermé, l’extension l’ouvre.
- Tout se passe sur ton ordinateur : l’extension ne parle qu’au Dérush de cet ordinateur. Ce que Claude lit de ton montage (textes, images) entre dans ta conversation avec Claude, comme tout ce que tu lui montres.
- Rien n’est publié sans ta demande.

---

**Dérush** is a free, open-source video editor (GPL-3.0) made by the French non-profit YABAÏ. It runs on your computer (macOS, Windows, Linux). This extension lets Claude drive it: import your footage, look at it, read what is said, propose a first cut, place shots, adjust sound and color, add titles, then render the video. You watch every action on the timeline and can undo each one.

- Dérush must be installed: ${DEPOT}/releases/latest. If it is closed, the extension opens it.
- Everything runs locally: the extension only talks to Dérush on this computer. What Claude reads from your project (text, images) goes into your conversation with Claude, like anything else you show it.
- Nothing is published unless you ask. The interface and the tool names are in French.`;

/** Le manifeste de l'extension (manifest.json, version 0.3 de la norme des extensions). */
export function manifesteExtension(version = VERSION) {
  // la fiche montre la liste courte, celle que l'extension donne par défaut ; les autres outils arrivent à l'usage
  const outils = definitionsPour(PROTOCOLES[0], false, {profil: 'essentiel'});
  return {
    manifest_version: '0.3', name: NOM_SERVEUR, display_name: 'Dérush', version: semver(version),
    description: 'Monte tes vidéos dans Dérush, le logiciel de montage libre installé sur ton ordinateur. Edit your videos in Dérush, the free video editor installed on your computer.',
    long_description: LONGUE,
    author: {name: 'IABAI (association YABAÏ)', url: 'https://www.yabai.fr'},
    repository: {type: 'git', url: DEPOT}, homepage: SITE,
    documentation: `${DEPOT}/blob/main/docs/CONNECTEUR.md`, support: `${DEPOT}/issues`,
    icon: 'icon.png',
    server: {
      type: 'node', entry_point: 'server/index.js',
      mcp_config: {command: 'node', args: ['${__dirname}/server/index.js'], env: {DERUSH_EXT_LISTE_COURTE: '${user_config.liste_courte}'}},
    },
    tools: outils.map((d) => ({name: d.name, description: premierePhrase(d.description)})),
    // le pont de Dérush donne lui-même ses outils et ses recettes (les « prompts ») : la liste d'ici n'est qu'un aperçu
    tools_generated: true, prompts_generated: true,
    keywords: ['vidéo', 'montage', 'video', 'video editing', 'video editor', 'rushes', 'sous-titres', 'subtitles', 'derush'],
    license: 'GPL-3.0',
    // ce que l'extension elle-même envoie ailleurs : rien. La page dit aussi ce que fait Dérush.
    privacy_policies: [`${DEPOT}/blob/main/docs/CONFIDENTIALITE.md`],
    compatibility: {platforms: ['darwin', 'win32', 'linux'], runtimes: {node: '>=18.0.0'}},
    user_config: {
      liste_courte: {
        type: 'boolean', title: 'Liste d’outils courte (short tool list)', required: false, default: true,
        description: 'Une trentaine d’outils au lieu de cent soixante : Claude les lit plus vite, et les autres restent appelables. Décoche pour les voir tous. — About 30 tools instead of 160; the others stay callable.',
      },
    },
  };
}

/** Les fichiers de l'extension : [{nom, donnees}]. Le lanceur y est recopié tel quel, sous le nom que la norme attend. */
export function fichiersExtension(version = VERSION) {
  const lire = (...p) => fs.readFileSync(path.join(DEPOT_FICHIERS, ...p));
  const manifeste = manifesteExtension(version);
  return [
    {nom: 'manifest.json', donnees: `${JSON.stringify(manifeste, null, 2)}\n`},
    // sans « type » : les fichiers .js de l'extension sont du CommonJS, où que l'app Claude la range
    {nom: 'package.json', donnees: `${JSON.stringify({name: 'derush-extension-claude', version: manifeste.version, private: true, description: 'Le lanceur de Dérush pour l’app Claude.', main: 'server/index.js', license: 'GPL-3.0'}, null, 2)}\n`},
    {nom: 'server/index.js', donnees: lire('outils', 'distribution', 'extension', 'lanceur.cjs')},
    {nom: 'icon.png', donnees: lire('public', 'marque', 'derush-512.png')},
    {nom: 'LICENSE', donnees: lire('LICENSE')},
  ];
}

/** L'extension prête à publier : {octets, sha256, manifeste}. Les mêmes fichiers donnent le même zip. */
export function fabriquerExtensionPublique(version = VERSION) {
  const fichiers = fichiersExtension(version);
  const octets = zip(fichiers);
  return {octets, sha256: createHash('sha256').update(octets).digest('hex'), manifeste: JSON.parse(fichiers[0].donnees)};
}

/** Le fichier du registre MCP (server.json) pour une extension publiée avec la version : son adresse et son empreinte. */
export function fichierRegistre({version = VERSION, sha256}) {
  if (!/^[a-f0-9]{64}$/.test(String(sha256))) throw new Error('L’empreinte SHA-256 de l’extension manque.');
  if ([...PHRASE_REGISTRE].length > 100) throw new Error('La phrase du registre dépasse cent caractères.');
  const v = semver(version);
  return {
    $schema: SCHEMA_REGISTRE, name: NOM_REGISTRE, title: 'Dérush', description: PHRASE_REGISTRE, version: v,
    websiteUrl: SITE, repository: {url: DEPOT, source: 'github'},
    icons: [{src: `https://raw.githubusercontent.com/toyrek/derush/v${v}/public/marque/derush-128.png`, mimeType: 'image/png', sizes: ['128x128']}],
    packages: [{registryType: 'mcpb', identifier: `${DEPOT}/releases/download/v${v}/${NOM_EXTENSION}`, version: v, fileSha256: sha256, transport: {type: 'stdio'}}],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [option, cible] = process.argv[2] === '--registre' ? ['registre', process.argv[3]] : ['fabriquer', process.argv[2]];
  if (!cible || process.argv.includes('--help')) {
    console.log('node outils/distribution/extension-claude.mjs <dossier>             écrit <dossier>/Derush.mcpb\nnode outils/distribution/extension-claude.mjs --registre <fichier>  écrit sur la sortie le server.json de ce fichier');
    process.exit(cible ? 0 : 1);
  }
  if (option === 'registre') {
    const octets = fs.readFileSync(cible);
    // le fichier publié est celui que le registre décrit : on le dit quand il n'est pas celui que ce dépôt fabrique
    if (!octets.equals(fabriquerExtensionPublique().octets)) process.stderr.write('Ce fichier n’est pas celui que ce dépôt fabrique à cette version : vérifie que c’est bien celui qui est publié.\n');
    process.stdout.write(`${JSON.stringify(fichierRegistre({sha256: createHash('sha256').update(octets).digest('hex')}), null, 2)}\n`);
  } else {
    const {octets, sha256} = fabriquerExtensionPublique();
    fs.mkdirSync(cible, {recursive: true});
    const dest = path.join(cible, NOM_EXTENSION);
    if (fs.lstatSync(dest, {throwIfNoEntry: false})?.isSymbolicLink()) throw new Error('Choisis un dossier sans liens symboliques.');
    fs.writeFileSync(dest, octets);
    console.log(`${sha256}  ${NOM_EXTENSION}  (${octets.length} octets)`);
  }
}
