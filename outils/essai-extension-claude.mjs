// Dérush — les essais de l'extension de l'app Claude à publier (Derush.mcpb) et du fichier du registre MCP, pour qui
// modifie outils/distribution/extension-claude.mjs, son lanceur (outils/distribution/extension/lanceur.cjs) ou lib/zip.mjs :
//   node outils/essai-extension-claude.mjs
// 1. Le lanceur, pièce par pièce : le dossier de Dérush sur chaque système, ce qu'il lit de porte-ia.json, la liste courte,
//    ce qu'il répond seul quand Dérush n'est pas là.
// 2. Le fichier fabriqué : ses cinq fichiers relus, le manifeste, rien de cet ordinateur dedans, deux fabrications
//    identiques, le fichier du registre et le catalogue des versions.
// 3. L'extension décompressée et lancée comme l'app Claude la lance (node server/index.js, une ligne de JSON par
//    message) : Dérush absent, Dérush qui arrive en cours de route, Dérush déjà là, un pont qui ne se lance pas.
// Aucune IA, aucun réseau. Dérush lui-même n'est jamais ouvert : le pont du dépôt répond seul (DERUSH_PONT_SANS_OUVRIR).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';

if (process.argv.includes('--help')) { console.log('node outils/essai-extension-claude.mjs'); process.exit(0); }
const DEPOT = fileURLToPath(new URL('../', import.meta.url));
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-extension-'));
const env = process.env;
// jamais les IA de cet ordinateur, ni son dossier personnel, ni son vrai dossier temporaire ; et jamais le vrai Dérush
Object.assign(env, {DERUSH_CLAUDE: path.join(t, 'sans-claude'), DERUSH_CODEX: path.join(t, 'sans-codex'), DERUSH_AGY: path.join(t, 'sans-agy'),
  DERUSH_SUPPORT: path.join(t, 'Application'), HOME: path.join(t, 'maison'), USERPROFILE: path.join(t, 'maison'),
  TMPDIR: path.join(t, 'tmp'), TEMP: path.join(t, 'tmp'), TMP: path.join(t, 'tmp'), DERUSH_PONT_SANS_OUVRIR: '1'});
for (const n of ['DERUSH_PORTE_IA', 'DERUSH_PORTE_PROFIL', 'DERUSH_EXT_LISTE_COURTE', 'APPDATA', 'XDG_DATA_HOME']) delete env[n];
for (const d of ['Application', 'maison', 'tmp']) fs.mkdirSync(path.join(t, d), {recursive: true});

const [X, O, PF, PA, {VERSION}, {zip}, R] = await Promise.all(['../outils/distribution/extension-claude.mjs', '../lib/porte-ia-outils.mjs', '../lib/plateforme.mjs',
  '../lib/porte-apps.mjs', '../lib/commun.mjs', '../lib/zip.mjs', '../lib/porte-ia-recettes.mjs'].map((m) => import(m)));
const L = createRequire(import.meta.url)('./distribution/extension/lanceur.cjs');

let reussis = 0, total = 0;
const rates = [];
function essai(nom, ok, detail) {
  total++;
  if (ok) { reussis++; console.log(`  ✓ ${nom}`); } else { rates.push(nom); console.log(`  ✗ ${nom}${detail !== undefined ? `\n      ${JSON.stringify(detail)?.slice(0, 900)}` : ''}`); }
}
const titre = (x) => console.log(`\n${x}`);

/** Les fichiers d'un zip, relus sans outil : {nom: Buffer}. */
function lireZip(octets) {
  const fin = octets.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const res = {};
  let p = octets.readUInt32LE(fin + 16);
  for (let i = 0; i < octets.readUInt16LE(fin + 10); i++) {
    if (octets.readUInt32LE(p) !== 0x02014b50) throw new Error('répertoire du zip illisible');
    const methode = octets.readUInt16LE(p + 10), taille = octets.readUInt32LE(p + 20), tNom = octets.readUInt16LE(p + 28), local = octets.readUInt32LE(p + 42);
    const debut = local + 30 + octets.readUInt16LE(local + 26) + octets.readUInt16LE(local + 28);
    const corps = octets.subarray(debut, debut + taille);
    res[octets.subarray(p + 46, p + 46 + tNom).toString('utf8')] = methode === 8 ? zlib.inflateRawSync(corps) : Buffer.from(corps);
    p += 46 + tNom + octets.readUInt16LE(p + 30) + octets.readUInt16LE(p + 32);
  }
  return res;
}
const ecrireJson = (f, o) => { fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); };

/** L'extension lancée comme l'app Claude la lance ; on lui parle une ligne de JSON à la fois. */
function lancerExtension(dossierExt, plus = {}) {
  const enfant = spawn(process.execPath, [path.join(dossierExt, 'server', 'index.js')], {env: {...env, ...plus}, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true});
  const recus = [], brut = [], attentes = [];
  let tampon = '', erreurs = '', numero = 0;
  enfant.stdout.setEncoding('utf8');
  enfant.stdout.on('data', (x) => {
    tampon += x;
    let i;
    while ((i = tampon.indexOf('\n')) >= 0) {
      const l = tampon.slice(0, i);
      tampon = tampon.slice(i + 1);
      if (!l.trim()) continue;
      let m;
      try { m = JSON.parse(l); } catch { brut.push(l); continue; }
      recus.push(m);
      for (const a of [...attentes]) if (a.test(m)) { attentes.splice(attentes.indexOf(a), 1); a.ok(m); }
    }
  });
  enfant.stderr.setEncoding('utf8');
  enfant.stderr.on('data', (x) => { erreurs += x; });
  const fini = new Promise((ok) => enfant.on('exit', (code, signal) => ok(code ?? signal)));
  const attendre = (test, ms = 30000) => new Promise((ok, ko) => {
    const deja = recus.find(test);
    if (deja) return ok(deja);
    const a = {test, ok: (m) => { clearTimeout(garde); ok(m); }};
    const garde = setTimeout(() => { attentes.splice(attentes.indexOf(a), 1); ko(new Error(`pas de réponse en ${ms} ms ; reçu : ${JSON.stringify(recus).slice(-600)} ; erreurs : ${erreurs.slice(-400)}`)); }, ms);
    attentes.push(a);
  });
  const envoyer = (o) => enfant.stdin.write(`${typeof o === 'string' ? o : JSON.stringify(o)}\n`);
  return {
    recus, brut, envoyer, attendre, fini, erreurs: () => erreurs,
    demander(method, params, {id = ++numero} = {}) { envoyer({jsonrpc: '2.0', id, method, ...(params !== undefined ? {params} : {})}); return attendre((m) => m.id === id && m.method === undefined); },
    notifier(method) { envoyer({jsonrpc: '2.0', method}); },
    async fermer() { enfant.stdin.end(); const code = await Promise.race([fini, pause(10000).then(() => 'trop long')]); if (code === 'trop long') enfant.kill(); return code; },
  };
}
const annonce = (version, capacites = {}) => ({protocolVersion: version, capabilities: capacites, clientInfo: {name: 'claude-ai', version: '1.0'}});
const VUES = {extensions: {[O.EXTENSION_VUES]: {mimeTypes: [O.TYPE_VUE]}}};

try {
  // ——— 1. le lanceur, pièce par pièce ———
  titre('Le lanceur : où est Dérush sur cet ordinateur');
  essai('le dossier de Dérush sur un Mac, sous Windows et sous Linux, comme lib/plateforme.mjs le range',
    L.dossierDerush({}, 'darwin', '/Users/ana') === '/Users/ana/Library/Application Support/Dérush'
    && L.dossierDerush({APPDATA: 'C:\\Users\\ana\\AppData\\Roaming'}, 'win32', 'C:\\Users\\ana') === 'C:\\Users\\ana\\AppData\\Roaming\\Dérush'
    && L.dossierDerush({}, 'win32', 'C:\\Users\\ana') === 'C:\\Users\\ana\\AppData\\Roaming\\Dérush'
    && L.dossierDerush({}, 'linux', '/home/ana') === '/home/ana/.local/share/derush'
    && L.dossierDerush({XDG_DATA_HOME: '/donnees'}, 'linux', '/home/ana') === '/donnees/derush');
  const support = env.DERUSH_SUPPORT;
  delete env.DERUSH_SUPPORT;
  const memeDossier = L.dossierDerush(env) === PF.dossierSupport();
  env.DERUSH_SUPPORT = support;
  essai('… sur ce système, le même dossier que celui de Dérush (dossierSupport), et DERUSH_SUPPORT passe devant',
    memeDossier && L.dossierDerush(env) === support && L.dossierDerush({DERUSH_SUPPORT: '/ailleurs'}, 'darwin', '/Users/ana') === '/ailleurs', [L.dossierDerush({}), PF.dossierSupport()]);

  const porte = path.join(support, 'porte-ia.json');
  const sansFichier = L.trouverPont(env);
  ecrireJson(porte, '{"app": ');
  const illisible = L.trouverPont(env);
  ecrireJson(porte, {app: 'outils', node: process.execPath});
  const relatif = L.trouverPont(env);
  ecrireJson(porte, {app: path.join(t, 'nulle-part'), node: process.execPath});
  const sansPont = L.trouverPont(env);
  ecrireJson(porte, {app: ['constructor'], node: process.execPath});
  const pasUnTexte = L.trouverPont(env);
  essai('porte-ia.json absent, illisible, avec un dossier relatif, sans le pont, ou autre chose qu’un texte : Dérush n’est pas là',
    [sansFichier, illisible, relatif, sansPont, pasUnTexte].every((x) => x === null), [sansFichier, illisible, relatif, sansPont, pasUnTexte]);
  ecrireJson(porte, {cle: 'a'.repeat(64), port: 4321, app: DEPOT, node: process.execPath, le: new Date().toISOString()});
  const trouve = L.trouverPont(env);
  essai('… écrit par Dérush : le pont de cette installation, son Node, son dossier',
    trouve?.pont === path.join(DEPOT, 'outils', 'derush-mcp.mjs') && trouve.node === process.execPath && trouve.dossier === support, trouve);
  ecrireJson(porte, `\uFEFF${JSON.stringify({app: DEPOT, node: path.join(t, 'node-parti')})}`);
  essai('… un Node disparu (une mise à jour en cours) : celui qui fait tourner le lanceur ; une marque « BOM » en tête ne gêne pas',
    L.trouverPont(env)?.node === process.execPath && L.trouverPont(env).pont === trouve.pont);
  fs.rmSync(porte);

  essai('la liste d’outils courte par défaut ; la case décochée (« false ») donne tout ; une case que l’app n’a pas remplie compte comme cochée',
    L.listeCourte({}) && L.listeCourte({DERUSH_EXT_LISTE_COURTE: 'true'}) && L.listeCourte({DERUSH_EXT_LISTE_COURTE: '${user_config.liste_courte}'})
    && !L.listeCourte({DERUSH_EXT_LISTE_COURTE: 'false'}) && !L.listeCourte({DERUSH_EXT_LISTE_COURTE: ' False '}) && !L.listeCourte({DERUSH_EXT_LISTE_COURTE: '0'}));
  const p0 = {node: '/n', pont: '/d/outils/derush-mcp.mjs', dossier: '/dossier'};
  essai('… le pont reçoit « --profil essentiel », les mêmes arguments que les configurations à copier de Connexions',
    JSON.stringify(L.argsPont(p0, {})) === JSON.stringify([p0.pont, ...PA.ARGS_LISTE_COURTE]) && JSON.stringify(L.argsPont(p0, {DERUSH_EXT_LISTE_COURTE: 'false'})) === JSON.stringify([p0.pont]));
  const e0 = L.envPont(p0, {PATH: '/bin', DERUSH_EXT_LISTE_COURTE: 'true', DERUSH_SUPPORT: '/autre'});
  essai('… et le dossier de Dérush trouvé ici, sans les réglages de l’extension', e0.DERUSH_SUPPORT === '/dossier' && e0.PATH === '/bin' && !('DERUSH_EXT_LISTE_COURTE' in e0), e0);

  titre('Le lanceur seul : ce qu’il répond quand Dérush n’est pas là');
  essai('il parle les mêmes versions du protocole que le pont (celles qui s’annoncent par « initialize »)', JSON.stringify(L.VERSIONS) === JSON.stringify(O.PROTOCOLES), L.VERSIONS);
  const etat = {};
  const ini = L.repondreAbsent({jsonrpc: '2.0', id: 1, method: 'initialize', params: annonce('2025-06-18')}, etat);
  const iniInconnue = L.repondreAbsent({jsonrpc: '2.0', id: 2, method: 'initialize', params: annonce('1999-01-01')}, {});
  essai('l’annonce : la version de l’app (ou la plus récente connue), le nom « derush », des listes qui peuvent changer, et l’annonce est gardée',
    ini.result.protocolVersion === '2025-06-18' && iniInconnue.result.protocolVersion === O.PROTOCOLES[0] && ini.result.serverInfo.name === O.NOM_SERVEUR
    && ['tools', 'prompts', 'resources'].every((k) => ini.result.capabilities[k].listChanged === true) && /faire_le_point/.test(ini.result.instructions) && etat.initialisation?.id === 1, ini);
  const liste = L.repondreAbsent({jsonrpc: '2.0', id: 3, method: 'tools/list'}, etat);
  const vrai = O.DEFINITIONS.find((d) => d.name === 'faire_le_point');
  essai('un seul outil, faire_le_point : le nom du premier outil de Dérush, en lecture seule',
    liste.result.tools.length === 1 && liste.result.tools[0].name === 'faire_le_point' && !!vrai && liste.result.tools[0].annotations.readOnlyHint === true && liste.result.tools[0].inputSchema.type === 'object', liste);
  const point = L.repondreAbsent({jsonrpc: '2.0', id: 4, method: 'tools/call', params: {name: 'faire_le_point', arguments: {}}}, etat);
  const autre = L.repondreAbsent({jsonrpc: '2.0', id: 5, method: 'tools/call', params: {name: 'couper', arguments: {temps: 1}}}, etat);
  essai('faire_le_point dit d’installer Dérush, où le prendre, et que rien n’a changé ; un autre outil rend la même phrase, en erreur',
    point.result.isError === false && /github\.com\/toyrek\/derush\/releases\/latest/.test(point.result.content[0].text) && /Rien n’a été changé/.test(point.result.content[0].text)
    && autre.result.isError === true && autre.result.content[0].text === L.ABSENT, [point, autre]);
  const sansEtat = L.repondreAbsent({jsonrpc: '2.0', id: 6, method: 'tools/list', params: {_meta: {'io.modelcontextprotocol/protocolVersion': O.PROTOCOLES_SANS_ETAT[0]}}}, etat);
  essai('une demande qui dit sa version dans chaque message : refusée comme la norme le prévoit (−32022), avec les versions à annoncer',
    sansEtat.error.code === -32022 && JSON.stringify(sansEtat.error.data.supported) === JSON.stringify(O.PROTOCOLES) && sansEtat.error.data.requested === O.PROTOCOLES_SANS_ETAT[0], sansEtat);
  essai('une notification ne reçoit rien ; ping, des listes vides, une méthode inconnue (−32601)',
    L.repondreAbsent({jsonrpc: '2.0', method: 'notifications/initialized'}, etat) === null && etat.initialise === true
    && JSON.stringify(L.repondreAbsent({jsonrpc: '2.0', id: 7, method: 'ping'}, etat).result) === '{}'
    && L.repondreAbsent({jsonrpc: '2.0', id: 8, method: 'prompts/list'}, etat).result.prompts.length === 0
    && L.repondreAbsent({jsonrpc: '2.0', id: 9, method: 'resources/list'}, etat).result.resources.length === 0
    && L.repondreAbsent({jsonrpc: '2.0', id: 10, method: 'resources/templates/list'}, etat).result.resourceTemplates.length === 0
    && L.repondreAbsent({jsonrpc: '2.0', id: 11, method: 'sampling/createMessage'}, etat).error.code === -32601);
  essai('un pont en panne : la phrase le dit, en erreur même pour faire_le_point',
    L.repondreAbsent({jsonrpc: '2.0', id: 12, method: 'tools/call', params: {name: 'faire_le_point'}}, {texte: L.PANNE}).result.isError === true
    && /ne se lance pas/.test(L.repondreAbsent({jsonrpc: '2.0', id: 13, method: 'tools/call', params: {name: 'faire_le_point'}}, {texte: L.PANNE}).result.content[0].text));

  // ——— 2. le fichier fabriqué ———
  titre('Le fichier de l’extension (Derush.mcpb)');
  const un = X.fabriquerExtensionPublique();
  const deux = X.fabriquerExtensionPublique();
  const dedans = lireZip(un.octets);
  const noms = Object.keys(dedans);
  essai('cinq fichiers : le manifeste, package.json, le lanceur, l’icône et la licence',
    JSON.stringify(noms) === JSON.stringify(['manifest.json', 'package.json', 'server/index.js', 'icon.png', 'LICENSE']), noms);
  essai('deux fabrications donnent le même fichier, octet pour octet, et son empreinte est celle annoncée',
    un.octets.equals(deux.octets) && un.sha256 === createHash('sha256').update(un.octets).digest('hex') && /^[a-f0-9]{64}$/.test(un.sha256));
  essai('le lanceur de l’extension est celui du dépôt, la licence aussi, sans un octet de différence',
    dedans['server/index.js'].equals(fs.readFileSync(path.join(DEPOT, 'outils', 'distribution', 'extension', 'lanceur.cjs'))) && dedans.LICENSE.equals(fs.readFileSync(path.join(DEPOT, 'LICENSE'))));
  const icone = dedans['icon.png'];
  essai('l’icône : un PNG de 512 × 512', icone.subarray(1, 4).toString('ascii') === 'PNG' && icone.readUInt32BE(16) === 512 && icone.readUInt32BE(20) === 512);
  const m = JSON.parse(dedans['manifest.json'].toString('utf8'));
  essai('le manifeste : la version 0.3 de la norme, le nom « derush » (celui que Connexions reconnaît), la version de Dérush, un auteur, une licence',
    m.manifest_version === '0.3' && m.name === O.NOM_SERVEUR && m.display_name === 'Dérush' && m.version === VERSION.split('.').concat('0', '0').slice(0, 3).join('.')
    && /^\d+\.\d+\.\d+$/.test(m.version) && m.author.name.length > 3 && m.license === 'GPL-3.0' && m.description.length > 40 && m.long_description.length > 400, {version: m.version, VERSION});
  essai('… un serveur Node : le lanceur de l’extension, lancé depuis son dossier, sans chemin de cet ordinateur',
    m.server.type === 'node' && m.server.entry_point === 'server/index.js' && m.server.entry_point in dedans && m.server.mcp_config.command === 'node'
    && JSON.stringify(m.server.mcp_config.args) === JSON.stringify(['${__dirname}/server/index.js']) && m.server.mcp_config.env.DERUSH_EXT_LISTE_COURTE === '${user_config.liste_courte}', m.server);
  essai('… pour macOS, Windows et Linux, avec une seule case à cocher : la liste d’outils courte, cochée par défaut',
    JSON.stringify(m.compatibility.platforms) === JSON.stringify(['darwin', 'win32', 'linux']) && /^>=\d+/.test(m.compatibility.runtimes.node)
    && JSON.stringify(Object.keys(m.user_config)) === '["liste_courte"]' && m.user_config.liste_courte.type === 'boolean' && m.user_config.liste_courte.default === true && m.user_config.liste_courte.required === false, m.user_config);
  const courts = new Set(O.definitionsPour(O.PROTOCOLES[0], false, {profil: 'essentiel'}).map((d) => d.name));
  essai('… sa fiche montre la liste courte (chaque outil existe, une phrase chacun), et dit que le pont en donne d’autres, avec ses recettes',
    m.tools.length === courts.size && m.tools.every((o) => courts.has(o.name) && o.description.length > 10 && o.description.length < 400 && /[.!?]$/.test(o.description))
    && m.tools_generated === true && m.prompts_generated === true && !('prompts' in m) && R.NOMS_RECETTES.length > 0, m.tools.length);
  const liens = [m.homepage, m.documentation, m.support, m.repository.url, m.author.url, ...m.privacy_policies];
  const docDe = (u) => u.startsWith('https://github.com/toyrek/derush/blob/main/') ? path.join(DEPOT, u.slice('https://github.com/toyrek/derush/blob/main/'.length)) : null;
  essai('… ses liens sont en https, chez Dérush ou son association, et les pages du dépôt qu’il nomme existent (le guide, la confidentialité)',
    liens.every((u) => /^https:\/\/(github\.com\/toyrek\/derush|www\.yabai\.fr)(\/|$)/.test(u)) && [m.documentation, ...m.privacy_policies].every((u) => docDe(u) && fs.existsSync(docDe(u))), liens);
  const pkg = JSON.parse(dedans['package.json'].toString('utf8'));
  essai('package.json ne dit pas « type » : le lanceur est lu en CommonJS où que l’app le range', !('type' in pkg) && pkg.main === 'server/index.js' && pkg.version === m.version, pkg);
  const textes = ['manifest.json', 'package.json', 'server/index.js'].map((n) => dedans[n].toString('utf8')).join('\n');
  const ici = [DEPOT.replace(/[\\/]+$/, ''), os.homedir(), t].flatMap((x) => [x, x.replace(/\\/g, '/'), x.replace(/\\/g, '\\\\')]);
  essai('rien de cet ordinateur dans l’extension : ni dossier du dépôt, ni dossier personnel', !ici.some((x) => textes.includes(x)));
  const locale = PA.fabriquerExtension();
  essai('l’extension fabriquée par Connexions (sur un Mac) porte le même nom : l’une remplace l’autre, et Connexions dit « Branchée » pour les deux',
    locale.manifeste.name === m.name && locale.manifeste.display_name === m.display_name);
  essai('lib/zip.mjs écrit le même zip que celui de Connexions (la fonction n’a fait que changer de fichier)', PA.zip === zip);

  // un autre outil que le nôtre relit le fichier : le tar de Windows, « unzip » ailleurs
  const sortie = path.join(t, 'par-le-systeme');
  fs.mkdirSync(sortie, {recursive: true});
  const fichierExt = path.join(t, X.NOM_EXTENSION);
  fs.writeFileSync(fichierExt, un.octets);
  const outil = PF.WINDOWS ? spawnSync(PF.TAR, ['-xf', fichierExt, '-C', sortie], {encoding: 'utf8'}) : spawnSync('unzip', ['-q', '-o', fichierExt, '-d', sortie], {encoding: 'utf8'});
  if (outil.error) console.log('  · ni tar ni unzip ici : la relecture par un autre outil est sautée');
  else essai('l’outil du système décompresse le fichier et rend les mêmes cinq fichiers', outil.status === 0 && noms.every((n) => fs.readFileSync(path.join(sortie, n)).equals(dedans[n])), outil.stderr);

  titre('Le fichier du registre MCP (server.json) et le catalogue des versions');
  const reg = X.fichierRegistre({sha256: un.sha256});
  essai('le nom du registre (le compte GitHub du dépôt), une phrase de cent caractères au plus, la version de Dérush',
    reg.name === 'io.github.toyrek/derush' && /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/.test(reg.name) && [...reg.description].length <= 100 && reg.description.length > 30 && reg.version === m.version && /^https:\/\/static\.modelcontextprotocol\.io\/schemas\//.test(reg.$schema), reg);
  const paquet = reg.packages[0];
  essai('… un seul paquet : l’extension de cette version sur GitHub, son empreinte, le transport « stdio »',
    reg.packages.length === 1 && paquet.registryType === 'mcpb' && paquet.identifier === `https://github.com/toyrek/derush/releases/download/v${m.version}/${X.NOM_EXTENSION}`
    && paquet.fileSha256 === un.sha256 && paquet.version === m.version && paquet.transport.type === 'stdio', paquet);
  essai('… une icône en https de moins de 255 caractères, le dépôt et le site',
    reg.icons.every((i) => /^https:\/\//.test(i.src) && i.src.length <= 255 && i.mimeType === 'image/png') && reg.repository.url === m.repository.url && reg.repository.source === 'github' && reg.websiteUrl === m.homepage, reg.icons);
  let refus = null;
  try { X.fichierRegistre({sha256: 'abc'}); } catch (e) { refus = e.message; }
  essai('… sans l’empreinte de l’extension, rien n’est écrit', /empreinte/i.test(refus ?? ''), refus);
  const sortieCli = path.join(t, 'livraison');
  const cli = spawnSync(process.execPath, [path.join(DEPOT, 'outils', 'distribution', 'extension-claude.mjs'), sortieCli], {encoding: 'utf8', env});
  const cliReg = spawnSync(process.execPath, [path.join(DEPOT, 'outils', 'distribution', 'extension-claude.mjs'), '--registre', path.join(sortieCli, X.NOM_EXTENSION)], {encoding: 'utf8', env});
  let regCli = null;
  try { regCli = JSON.parse(cliReg.stdout); } catch { /* dit plus bas */ }
  essai('la commande écrit le fichier (le même) et dit son empreinte ; « --registre » rend le server.json de ce fichier, sans rien dire d’autre',
    cli.status === 0 && fs.readFileSync(path.join(sortieCli, X.NOM_EXTENSION)).equals(un.octets) && cli.stdout.includes(un.sha256)
    && cliReg.status === 0 && regCli?.packages?.[0]?.fileSha256 === un.sha256 && cliReg.stderr === '', [cli.stdout, cli.stderr, cliReg.stderr]);
  // le vrai catalogue des versions, sur un dossier de livraison fait de faux installateurs (la bonne marque de format en
  // tête, 70 Ko de zéros) : il doit y poser l'extension, la compter dans l'index et dans les empreintes
  const livraison = path.join(t, 'faux-dossier-de-livraison');
  fs.mkdirSync(livraison, {recursive: true});
  const faux = (nom, debut, marque) => { const o = Buffer.alloc(70000); o.write(marque, debut < 0 ? o.length + debut : debut, 'ascii'); fs.writeFileSync(path.join(livraison, nom), o); };
  for (const nom of new Set(Object.values(PF.NOM_INSTALLATEUR))) {
    if (nom.endsWith('.exe')) faux(nom, 0, 'MZ');
    else if (nom.endsWith('.dmg')) faux(nom, -512, 'koly');
    else faux(nom, 0, '!<arch>\n');
  }
  const cat = spawnSync(process.execPath, [path.join(DEPOT, 'outils', 'distribution', 'catalogue.mjs'), livraison], {encoding: 'utf8', env});
  let index = null;
  try { index = JSON.parse(fs.readFileSync(path.join(livraison, 'telechargements.json'), 'utf8')); } catch { /* dit plus bas */ }
  const posee = fs.existsSync(path.join(livraison, X.NOM_EXTENSION)) ? fs.readFileSync(path.join(livraison, X.NOM_EXTENSION)) : null;
  const ligneIndex = index?.autres?.find((f) => f.nom === X.NOM_EXTENSION);
  const sommes = fs.existsSync(path.join(livraison, 'SHA256SUMS.txt')) ? fs.readFileSync(path.join(livraison, 'SHA256SUMS.txt'), 'utf8') : '';
  essai('le catalogue des versions pose l’extension dans le dossier de livraison : le même fichier, à l’octet près',
    cat.status === 0 && posee?.equals(un.octets) === true, [cat.status, cat.stderr.slice(-400)]);
  essai('… il la range dans « autres » de l’index avec sa taille, son empreinte et l’adresse que le registre nommera, et dans les empreintes',
    ligneIndex?.octets === un.octets.length && ligneIndex?.sha256 === un.sha256 && ligneIndex?.url === paquet.identifier
    && sommes.split(/\r?\n/).includes(`${un.sha256}  ${X.NOM_EXTENSION}`) && !index.fichiers.some((f) => f.nom === X.NOM_EXTENSION), ligneIndex);
  const regLivre = spawnSync(process.execPath, [path.join(DEPOT, 'outils', 'distribution', 'extension-claude.mjs'), '--registre', path.join(livraison, X.NOM_EXTENSION)], {encoding: 'utf8', env});
  let regLu = null;
  try { regLu = JSON.parse(regLivre.stdout); } catch { /* dit plus bas */ }
  essai('… et « --registre » sur ce fichier livré rend la fiche du registre avec la même adresse et la même empreinte',
    regLivre.status === 0 && regLivre.stderr === '' && regLu?.packages?.[0]?.identifier === ligneIndex?.url && regLu?.packages?.[0]?.fileSha256 === ligneIndex?.sha256, [regLivre.stderr]);
  // une extension déjà là sous la forme d'un lien : le catalogue refuse d'écrire à travers
  const livraisonLien = path.join(t, 'faux-dossier-avec-lien');
  fs.cpSync(livraison, livraisonLien, {recursive: true});
  fs.rmSync(path.join(livraisonLien, X.NOM_EXTENSION));
  const ailleurs = path.join(t, 'ailleurs.txt');
  fs.writeFileSync(ailleurs, 'à ne pas toucher');
  let lienPose = true;
  try { fs.symlinkSync(ailleurs, path.join(livraisonLien, X.NOM_EXTENSION)); } catch { lienPose = false; }
  if (!lienPose) console.log('  · pas de droit de créer un lien ici : le refus d’écrire à travers un lien est sauté');
  else {
    const catLien = spawnSync(process.execPath, [path.join(DEPOT, 'outils', 'distribution', 'catalogue.mjs'), livraisonLien], {encoding: 'utf8', env});
    essai('… une extension posée là par un lien : le catalogue refuse, et le fichier visé n’est pas touché',
      catLien.status !== 0 && /liens symboliques/.test(catLien.stderr) && fs.readFileSync(ailleurs, 'utf8') === 'à ne pas toucher', catLien.stderr.slice(-300));
  }

  // ——— 3. lancée comme l'app Claude la lance ———
  const ext = path.join(t, 'Claude Extensions', 'derush');
  for (const [n, d] of Object.entries(dedans)) { fs.mkdirSync(path.dirname(path.join(ext, n)), {recursive: true}); fs.writeFileSync(path.join(ext, n), d); }

  titre('Lancée par l’app Claude, Dérush absent');
  const a = lancerExtension(ext);
  const aIni = await a.demander('initialize', annonce('2025-11-25'));
  a.notifier('notifications/initialized');
  const aListe = await a.demander('tools/list');
  const aPoint = await a.demander('tools/call', {name: 'faire_le_point', arguments: {}});
  essai('elle répond seule : l’annonce (avec la version de l’extension), un outil, et faire_le_point dit d’installer Dérush',
    aIni.result.serverInfo.version === m.version && aIni.result.protocolVersion === '2025-11-25' && aListe.result.tools.length === 1
    && aPoint.result.isError === false && aPoint.result.content[0].text === L.ABSENT, [aIni, aPoint]);
  a.envoyer('{"jsonrpc": "2.0", "id": ');
  const aIllisible = await a.attendre((x) => x.id === null && x.error?.code === -32700);
  a.envoyer([{jsonrpc: '2.0', id: 'lot-1', method: 'ping'}, {jsonrpc: '2.0', id: 'lot-2', method: 'prompts/list'}]);
  const [lot1, lot2] = await Promise.all([a.attendre((x) => x.id === 'lot-1'), a.attendre((x) => x.id === 'lot-2')]);
  essai('une ligne illisible reçoit une erreur (−32700) et l’extension continue ; un lot de messages reçoit ses réponses',
    !!aIllisible && JSON.stringify(lot1.result) === '{}' && Array.isArray(lot2.result.prompts));
  const aCode = await a.fermer();
  essai('rien d’autre que du JSON sur la sortie ; ses messages vont sur la sortie d’erreur ; elle s’arrête quand l’app ferme l’entrée',
    a.brut.length === 0 && /\[derush\]/.test(a.erreurs()) && aCode === 0, [a.brut, a.erreurs(), aCode]);

  titre('Dérush arrive pendant que l’extension tourne');
  const b = lancerExtension(ext);
  const bIni = await b.demander('initialize', annonce('2025-11-25', VUES));
  b.notifier('notifications/initialized');
  const bAvant = await b.demander('tools/list');
  // Dérush vient d'être installé et ouvert une fois : il a écrit où il est (ici le dépôt, fermé : le pont répond seul)
  ecrireJson(porte, {app: DEPOT, node: process.execPath, le: new Date().toISOString()});
  const bAppel = await b.demander('tools/call', {name: 'faire_le_point', arguments: {}});
  const bChange = await Promise.all(['tools', 'prompts', 'resources'].map((q) => b.attendre((x) => x.method === `notifications/${q}/list_changed`)));
  const bApres = await b.demander('tools/list');
  const bRecettes = await b.demander('prompts/list');
  essai('avant : un outil ; l’appel suivant passe au pont de Dérush, qui répond (Dérush fermé : « ouvre Dérush »), sans relancer Claude',
    bAvant.result.tools.length === 1 && bAppel.result.isError === true && /Dérush n’est pas ouvert/.test(bAppel.result.content[0].text) && bAppel.result.content[0].text !== L.ABSENT, bAppel);
  essai('l’app est prévenue que les listes ont changé, et relit la liste courte de Dérush avec ses recettes',
    bChange.length === 3 && bApres.result.tools.length === courts.size && bApres.result.tools.some((o) => o.name === 'utiliser_outil') && bRecettes.result.prompts.length === R.NOMS_RECETTES.length,
    [bApres.result.tools.length, bRecettes.result.prompts?.length]);
  const pointVue = bApres.result.tools.find((o) => o.name === 'faire_le_point');
  essai('l’annonce de l’app a été rejouée au pont telle quelle : sa version (les icônes) et ce qu’elle sait afficher (la vue)',
    Array.isArray(pointVue.icons) && pointVue.icons.length > 0 && pointVue._meta?.ui?.resourceUri === O.VUE_PORTE, pointVue);
  essai('… et la réponse du pont à cette annonce rejouée n’est pas repartie vers l’app : une seule réponse à « initialize »',
    b.recus.filter((x) => x.id === bIni.id && x.method === undefined).length === 1 && b.recus.every((x) => x.id !== undefined || typeof x.method === 'string'));
  const bCode = await b.fermer();
  essai('rien d’autre que du JSON sur la sortie, et tout s’arrête quand l’app ferme l’entrée', b.brut.length === 0 && bCode === 0, [b.brut, bCode, b.erreurs().slice(-300)]);

  titre('Dérush déjà là : l’app parle directement à son pont');
  const c = lancerExtension(ext);
  const cIni = await c.demander('initialize', annonce('2025-11-25'));
  c.notifier('notifications/initialized');
  const cListe = await c.demander('tools/list');
  essai('l’annonce est celle du pont de Dérush (ses icônes, ses consignes courtes), et la liste est la courte',
    Array.isArray(cIni.result.serverInfo.icons) && cIni.result.instructions === O.CONSIGNES_ESSENTIEL && cListe.result.tools.length === courts.size, [cIni.result.serverInfo, cListe.result.tools.length]);
  const cCode = await c.fermer();
  essai('… l’app ferme l’entrée : le pont s’arrête, puis le lanceur, sans erreur', cCode === 0 && c.brut.length === 0, [cCode, c.erreurs().slice(-300)]);
  const d = lancerExtension(ext, {DERUSH_EXT_LISTE_COURTE: 'false'});
  const dIni = await d.demander('initialize', annonce('2025-11-25'));
  const dListe = await d.demander('tools/list');
  essai('la case décochée : tous les outils de Dérush et ses consignes complètes',
    dListe.result.tools.length === O.DEFINITIONS.length && dIni.result.instructions === O.CONSIGNES_PORTE && !dListe.result.tools.some((o) => o.name === 'utiliser_outil'), dListe.result.tools.length);
  essai('… tout s’arrête là aussi', await d.fermer() === 0);
  const e = lancerExtension(ext, {DERUSH_EXT_LISTE_COURTE: '${user_config.liste_courte}'});
  await e.demander('initialize', annonce('2025-06-18'));
  const eListe = await e.demander('tools/list');
  essai('une case que l’app n’a pas remplie : la liste courte, et une app d’avant les icônes n’en reçoit pas',
    eListe.result.tools.length === courts.size && eListe.result.tools.every((o) => !('icons' in o)), eListe.result.tools.length);
  await e.fermer();

  titre('Un pont qui ne se lance pas');
  // le « Node » noté par Dérush existe mais n'est pas un programme : le lancement échoue, le lanceur le dit lui-même
  const fauxNode = path.join(t, 'pas-un-programme.txt');
  fs.writeFileSync(fauxNode, 'ceci n’est pas un programme\n');
  ecrireJson(porte, {app: DEPOT, node: fauxNode, le: new Date().toISOString()});
  const f = lancerExtension(ext);
  const fIni = await f.demander('initialize', annonce('2025-11-25'));
  const fPoint = await f.demander('tools/call', {name: 'faire_le_point', arguments: {}});
  essai('le lanceur répond lui-même et dit quoi faire (ouvrir Dérush une fois), au lieu de se taire',
    fIni.result.serverInfo.name === O.NOM_SERVEUR && fPoint.result.isError === true && fPoint.result.content[0].text === L.PANNE && /ne se lance pas/.test(f.erreurs()), [fPoint, f.erreurs()]);
  essai('… et s’arrête proprement', await f.fermer() === 0 && f.brut.length === 0);
  // la même panne, découverte en cours de route : Dérush arrive, mais son pont ne démarre pas
  fs.rmSync(porte);
  const g = lancerExtension(ext);
  await g.demander('initialize', annonce('2025-11-25'));
  const gAvant = await g.demander('tools/call', {name: 'faire_le_point', arguments: {}});
  ecrireJson(porte, {app: DEPOT, node: fauxNode, le: new Date().toISOString()});
  const gPanne = await g.demander('tools/call', {name: 'faire_le_point', arguments: {}});
  const gEncore = await g.demander('tools/list');
  essai('Dérush arrive avec un pont qui ne démarre pas : le message en attente reçoit la panne, et le lanceur continue de répondre',
    gAvant.result.content[0].text === L.ABSENT && gPanne.result.isError === true && gPanne.result.content[0].text === L.PANNE && gEncore.result.tools.length === 1, [gPanne, g.erreurs().slice(-300)]);
  essai('… et s’arrête proprement lui aussi', await g.fermer() === 0 && g.brut.length === 0);
} catch (e) {
  total++;
  rates.push(`l’essai s’est arrêté : ${e?.stack ?? e}`);
  console.log(`  ✗ l’essai s’est arrêté : ${e?.stack ?? e}`);
} finally {
  try { fs.rmSync(t, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch { console.log(`  · le dossier d’essai est resté (un fichier encore tenu) : ${t}`); }
}
console.log(`\n${reussis} essais réussis sur ${total}`);
process.exit(rates.length ? 1 : 0);
