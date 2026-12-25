// Essais hors ligne des ateliers d'animation : aucun réseau, aucun vrai Blender (un faux répond à sa place), aucune IA.
// ESSAI_ANIMATIONS_PIXEL peut désigner le dossier public du catalogue installé.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const ICI = path.dirname(fileURLToPath(import.meta.url));
const temporaire = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-animation-'));
process.env.DERUSH_SUPPORT = path.join(temporaire, 'support');
const projet = path.join(temporaire, 'projet');
fs.mkdirSync(path.join(projet, 'rendu'), {recursive: true});
const {actionAnimation} = await import('../lib/actions-animation.mjs');
const {autoriserBlenderDirect, lireExtension, poserExtension, programmeAjout, utiliserBlender} = await import('../lib/blender-direct.mjs');
const {ouvrirRelais} = await import('../lib/relais.mjs');
const {demanderParBoite} = await import('../lib/boite.mjs');
const {ATELIERS, atelierPret, dossierAtelier, dossierDessin, installerAtelier} = await import('../lib/ateliers-animation.mjs');
const {ouvrirArchive} = await import('../lib/competences.mjs');
const {PYTHON_ISOLE, erreurIdol} = await import('../lib/objet-idol.mjs');
const {effacer, lancer} = await import('../lib/outils.mjs');
const {trouverPython} = await import('../lib/plateforme.mjs');
const {catalogueStyles, stylesDemandes, consigneStyles} = await import('../lib/styles.mjs');

const agir = (args) => actionAnimation(args, {cwd: projet});
const python = trouverPython?.() ?? null;
const ecrire = (fichier, texte) => {
  fs.mkdirSync(path.dirname(fichier), {recursive: true});
  fs.writeFileSync(fichier, texte);
  return fichier;
};
/** Les dossiers provisoires de Dérush laissés là (« .blender-… », « .preparation-… ») : il ne doit jamais en rester. */
const provisoires = (dossier, debut) => fs.readdirSync(dossier).filter((nom) => nom.startsWith(debut));

// ——— les douze styles et les garde-fous de la commande ———

function essaiStyles(etat) {
  assert.equal(etat.gabarits.length, 18);
  const styles = catalogueStyles('animation-illustree').styles;
  assert.equal(styles.length, 12);
  assert.equal(new Set(styles.map((s) => s.nom_origine)).size, 12);   // « Glint » sert à deux pages : chacune garde un nom à elle
  for (const style of styles) {
    const choisis = stylesDemandes('Style : ' + style.nom);
    assert.equal(choisis[0].gabarit, style.gabarit);
    assert.ok(consigneStyles(choisis, 'codex').includes('derush-toile gabarit ' + style.gabarit + ' '));
  }
  console.log('✓ Les douze choix de Styles envoient le bon gabarit au monteur');
}

async function essaiGardeFous(etat) {
  assert.equal(dossierDessin('idol'), null);
  assert.equal(dossierDessin('blender'), null);
  assert.equal(etat.idol.ok, false);
  assert.equal(etat.blender.actif, false);
  assert.equal('extension' in etat.blender, false);
  await assert.rejects(agir(['blender', 'scene']), /Autorise/);
  autoriserBlenderDirect(true);
  await assert.rejects(agir(['blender', 'ajouter', 'inconnu', 'Nom', '0', '0', '0']), /forme|cube/);
  autoriserBlenderDirect(false);
  fs.writeFileSync(path.join(projet, 'rendu', 'existant.glb'), 'déjà là');
  await assert.rejects(agir(['blender', 'exporter', 'rendu/existant.glb']), /nouveau/);
  await assert.rejects(agir(['blender', 'exporter', '../ailleurs.glb']), /sort du dossier/);
  assert.equal(fs.readFileSync(path.join(projet, 'rendu', 'existant.glb'), 'utf8'), 'déjà là');
  // la commande installe un atelier de dessin ; le moteur photo et l'extension de Blender restent le choix de la personne
  await assert.rejects(agir(['installer', 'idol']), /Atelier de dessin inconnu : idol\. Ceux qui s’installent ainsi : motion-canvas, pixel, personnage, papier, manga, explication, dessin, lumiere\./);
  for (const refuse of ['blender', 'constructor', '../pixel']) await assert.rejects(agir(['installer', refuse]), /Atelier de dessin inconnu : /);
  console.log('✓ Options facultatives, chemins de sortie et fichiers déjà présents');
}

async function essaiRelais(relais, etat) {
  const corps = {args: ['liste'], cwd: '.'};
  const appeler = (jeton) => fetch(relais.url + '/animation', {method: 'POST',
    headers: {'x-derush-relais': jeton, 'content-type': 'application/json'}, body: JSON.stringify(corps)});
  assert.equal((await appeler('incorrect')).status, 403);
  const reponse = await (await appeler(relais.jeton)).text();
  const ligne = await demanderParBoite({boite: relais.boite, jeton: relais.jeton, route: 'animation', corps});
  for (const texte of [reponse, ligne]) {
    const resultat = JSON.parse(/##DERUSH-ANIMATION (.+)##/.exec(texte)[1]);
    assert.deepEqual(resultat, {ok: true, valeur: etat});
  }
  console.log('✓ Catalogue du monteur par le relais et par la boîte de fichiers');
}

// ——— les aides : une erreur dit quoi faire, une recherche ne se tait pas ———

async function essaiAides(relais) {
  await assert.rejects(agir(['photo', 'absente.jpg', 'rendu/objet.ply']), /Fichier introuvable : absente\.jpg\./);
  await assert.rejects(agir(['blender', 'exporter', 'pas-encore/scene.glb']), /Le dossier de sortie n’existe pas encore : crée d’abord pas-encore\./);
  await assert.rejects(agir(['rendre']), /Celles qui existent : liste, effets, icones, installer, photo, blender/);

  await assert.rejects(agir(['effets']), /Installe les effets/);
  const pixel = dossierAtelier('pixel');
  ecrire(path.join(pixel, 'pret.json'), '{}');
  ecrire(path.join(pixel, 'public', 'effets.json'), JSON.stringify(['feu/braise', 'ui/coche', 'ui/confetti']));
  assert.equal(await agir(['effets', 'conf']), 'ui/confetti');
  assert.equal(await agir(['effets', 'UI/']), 'ui/coche\nui/confetti');
  assert.match(await agir(['effets', 'zzz']), /Aucun nom d’effet ne contient « zzz »\..+essaie un mot plus court/);
  await essaiCommande(relais);
  await effacer(pixel);

  // Kubai compte plus de 3 000 icônes : la liste entière noierait la conversation de l'IA
  process.env.DERUSH_TOILE_LIBS = path.join(temporaire, 'bibliotheques');
  try {
    const icones = path.join(process.env.DERUSH_TOILE_LIBS, 'kubai-icons', 'dist', 'icons');
    for (let n = 1; n <= 305; n++) ecrire(path.join(icones, `icone-${String(n).padStart(3, '0')}.js`), '');
    const lignes = (await agir(['icones'])).split('\n');
    assert.equal(lignes.length, 301);
    assert.match(lignes.at(-1), /^… et 5 autres : ajoute un mot pour chercher \(derush-animation icones <mot>\)\.$/);
    assert.equal((await agir(['icones', 'icone-30'])).split('\n').length, 6);
    await assert.rejects(agir(['icones', 'icone', 'neon']), /calques, trait ou bicolore/);
  } finally { delete process.env.DERUSH_TOILE_LIBS; }
  console.log('✓ Les aides : fichier ou dossier absent, recherche sans résultat, liste trop longue coupée, un atelier installé par le relais');
}

/**
 * La commande derush-animation, telle que l'IA du montage la lance. L'atelier PixelFX est déjà là (rien à télécharger) :
 * l'essai regarde seulement par où passe « installer pixel », la commande que le rendu conseille quand un atelier manque.
 */
async function essaiCommande(relais) {
  const commande = path.join(ICI, 'derush-animation.mjs');
  const sansRelais = {DERUSH_RELAIS_JETON: '', DERUSH_RELAIS_BOITE: '', DERUSH_RELAIS: ''};
  const lancerCommande = async (args, env = {}) => {
    const {out} = await lancer(process.execPath, [commande, ...args], {cwd: projet, env: {...process.env, ...sansRelais, ...env}});
    return out.toString().trim();
  };
  const installe = 'L’atelier PixelFX est installé.';
  assert.equal(await agir(['installer', 'pixel']), installe);
  assert.equal(await lancerCommande(['installer', 'pixel']), installe);
  assert.equal(await lancerCommande(['installer', 'pixel'], {DERUSH_RELAIS_JETON: relais.jeton, DERUSH_RELAIS_BOITE: relais.boite}), installe);
  assert.equal(await lancerCommande(['installer', 'pixel'], {DERUSH_RELAIS_JETON: relais.jeton, DERUSH_RELAIS: relais.url}), installe);
  // un mauvais jeton : sur place la commande aurait réussi, par le relais elle est refusée
  await assert.rejects(lancerCommande(['installer', 'pixel'], {DERUSH_RELAIS_JETON: 'incorrect', DERUSH_RELAIS: relais.url}), /Le relais de Dérush n’a pas répondu\./);
  assert.match(await lancerCommande([]), /installer <atelier> +en télécharger un seul/);
  await assert.rejects(lancerCommande(['dessiner']), /Commande inconnue : « dessiner »\./);
}

// ——— l'extension de Blender : Dérush lit ce qu'elle sait faire avant de s'en servir ———

/** Un programme d'extension réduit à ce que Dérush y lit : son en-tête et la table de ses commandes. */
const fausseExtension = (nom, version, commandes) => [
  `bl_info = {"name": "${nom}", "version": (${version.join(', ')}), "blender": (3, 0, 0)}`,
  'class Serveur:',
  '    def commandes(self):',
  `        return {${commandes.map((commande) => `"${commande}": self.${commande}`).join(', ')}}`,
].join('\n');
const COMMANDES_1_6 = ['get_scene_info', 'get_object_info', 'execute_code'];

async function essaiExtension() {
  const blender = path.join(temporaire, 'blender');
  const ancienne = ecrire(path.join(blender, 'ancienne', '__init__.py'), fausseExtension('Blender MCP', [1, 6], COMMANDES_1_6));
  const complete = ecrire(path.join(blender, 'complete', '__init__.py'), fausseExtension('MCP for Blender', [2, 1], [...COMMANDES_1_6, 'export_scene']));
  assert.deepEqual(lireExtension(ancienne), {nom: 'Blender MCP', version: '1.6', manque: ['exporter']});
  assert.deepEqual(lireExtension(complete), {nom: 'MCP for Blender', version: '2.1', manque: []});
  assert.deepEqual(lireExtension(path.join(blender, 'absente.py')), {nom: null, version: null, manque: []});

  const source = path.join(blender, 'source');
  ecrire(path.join(source, 'LICENSE'), 'Licence de l’essai');
  ecrire(path.join(source, 'addon.py'), fs.readFileSync(complete));
  const dossier = path.join(blender, 'addons');
  // une ancienne extension est déjà là : rien n'est posé à côté, et la personne apprend ce qui manque
  assert.throws(() => poserExtension({dossier, deja: [ancienne], source}), /« Blender MCP » en version 1\.6, trop ancienne pour Dérush : il lui manque l’export d’objets\. Retire-la/);
  assert.equal(fs.existsSync(dossier), false);
  assert.equal(poserExtension({dossier, deja: [ancienne, complete], source}), complete);
  const posee = poserExtension({dossier, deja: [], source});
  assert.equal(posee, path.join(dossier, 'derush_blender_mcp', '__init__.py'));
  assert.deepEqual(fs.readdirSync(path.dirname(posee)).sort(), ['LICENSE', '__init__.py']);
  assert.deepEqual(lireExtension(posee).manque, []);

  // l'état que lisent Connexions et l'IA : une extension posée mais incomplète n'est pas « installée »
  const fiche = path.join(process.env.DERUSH_SUPPORT, 'blender-extension.json');
  ecrire(fiche, JSON.stringify({fichier: ancienne, blender: '4.2'}));
  assert.deepEqual((await agir(['liste'])).blender, {actif: false, installe: false, version: '1.6', manque: ['exporter']});
  ecrire(fiche, JSON.stringify({fichier: posee, blender: '4.2'}));
  assert.deepEqual((await agir(['liste'])).blender, {actif: false, installe: true, version: '2.1', manque: []});
  console.log('✓ L’extension de Blender : sa version et ce qui lui manque sont lus avant de s’en servir');
}

// ——— parler à Blender : un faux serveur tient la place de l'extension (jamais le port du vrai Blender) ———

const succes = (result) => ({status: 'success', result});
const refus = (message) => ({status: 'error', message});
const attendre = (ms) => new Promise((suite) => setTimeout(suite, ms));

/** Un faux Blender : il écoute comme l'extension, lit une demande {type, params} et répond ce que `repondre` décide. */
function fauxBlender(repondre) {
  const serveur = net.createServer((prise) => {
    let recu = '';
    prise.on('error', () => {});
    prise.on('data', async (morceau) => {
      recu += morceau;
      let demande;
      try { demande = JSON.parse(recu); } catch { return; }
      const reponse = await repondre(demande);
      if (!prise.destroyed) prise.end(JSON.stringify(reponse));
    });
  });
  return new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok({port: serveur.address().port, fermer: () => serveur.close()})));
}

/** L'extension récente, en faux : elle exporte en écrivant son fichier, lentement pour l'objet « Lent ». */
async function repondreCommeRecente(demande) {
  const {type, params} = demande;
  if (type === 'get_object_info') return refus(`Object not found: ${params.name}`);
  if (type === 'execute_code') return refus(JSON.stringify({exception_type: 'ValueError', message: 'Blender n’est pas en mode Objet.', traceback: 'Traceback (most recent call last): …'}));
  if (params.object_names.includes('Lent')) await attendre(1600);
  // après une attente trop longue, Dérush a retiré son dossier provisoire : Blender échoue alors à écrire, sans plus
  try { fs.writeFileSync(params.filepath, 'glTF'); } catch (e) { return refus(String(e)); }
  return succes({filepath: params.filepath});
}

async function essaiFauxBlender() {
  const sortie = (nom) => path.join(projet, 'rendu', nom);
  autoriserBlenderDirect(true);

  // l'extension 1.6, encore répandue : elle lit la scène mais ne sait pas exporter
  const ancien = await fauxBlender(({type}) => (type === 'export_scene' ? refus('Unknown command type: export_scene') : succes({name: 'Scene'})));
  assert.deepEqual(await utiliserBlender('scene', [], {port: ancien.port}), {name: 'Scene'});
  await assert.rejects(utiliserBlender('exporter', [sortie('ancien.glb')], {port: ancien.port}), /trop ancienne : il lui manque l’export d’objets \(export_scene\)\. Dans les préférences de Blender/);
  ancien.fermer();

  const demandes = [];
  const recent = await fauxBlender((demande) => { demandes.push(demande); return repondreCommeRecente(demande); });
  const {port} = recent;
  assert.deepEqual(await utiliserBlender('exporter', [sortie('vase.glb'), 'Vase'], {port}), {fichier: sortie('vase.glb')});
  assert.equal(fs.readFileSync(sortie('vase.glb'), 'utf8'), 'glTF');
  const {filepath, ...reste} = demandes.at(-1).params;
  assert.deepEqual(reste, {format: 'glb', object_names: ['Vase']});
  assert.match(path.relative(path.join(projet, 'rendu'), filepath), /^\.blender-[^\\/]+[\\/]scene\.glb$/);

  // un lien posé à la place de la sortie pendant l'export (l'IA travaille pendant ce temps) : le fichier arrive dans le
  // montage, rien n'est écrit au bout du lien (avant le 18 déc. 2026, la copie finale le suivait sous Windows)
  const dehors = path.join(projet, '..', 'dehors-blender.glb');
  const piege = await fauxBlender(async (demande) => {
    const reponse = await repondreCommeRecente(demande);
    try { fs.symlinkSync(dehors, sortie('piege.glb'), 'file'); } catch { /* cet ordinateur ne laisse pas créer de lien : l'essai ne dit alors rien */ }
    return reponse;
  });
  assert.deepEqual(await utiliserBlender('exporter', [sortie('piege.glb'), 'Vase'], {port: piege.port}), {fichier: sortie('piege.glb')});
  assert.equal(fs.existsSync(dehors), false);
  assert.equal(fs.lstatSync(sortie('piege.glb')).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(sortie('piege.glb'), 'utf8'), 'glTF');
  piege.fermer();

  // un export plus long que l'attente accordée : une phrase claire, pas de fichier à moitié, pas de dossier oublié
  await assert.rejects(utiliserBlender('exporter', [sortie('lent.glb'), 'Lent'], {port, attenteExport: 1000}), /Blender met trop de temps à répondre \(plus de 1 s\)\./);
  assert.equal(fs.existsSync(sortie('lent.glb')), false);
  assert.deepEqual(provisoires(path.join(projet, 'rendu'), '.blender-'), []);

  // les erreurs de Blender reviennent en une phrase, sans la trace de Python
  await assert.rejects(utiliserBlender('objet', ['Inconnu'], {port}), /Objet introuvable dans Blender : Inconnu\. « derush-animation blender scene » donne les noms\./);
  await assert.rejects(utiliserBlender('ajouter', ['cube', 'Socle', '1,5', '0', '2'], {port}), (e) => e.message === 'Blender n’est pas en mode Objet.');
  const code = demandes.at(-1).params.code;
  assert.deepEqual(JSON.parse(Buffer.from(/b64decode\('([^']+)'\)/.exec(code)[1], 'base64').toString()), {forme: 'cube', nom: 'Socle', xyz: [1.5, 0, 2]});

  // ce que Blender abîmerait sans le dire est refusé avant de lui parler
  const recues = demandes.length;
  await assert.rejects(utiliserBlender('ajouter', ['cube', 'é'.repeat(40), '0', '0', '0'], {port}), /trop long pour Blender : 63 octets au plus/);
  await assert.rejects(utiliserBlender('ajouter', ['cube', 'Socle', '', '0', '0'], {port}), /trois coordonnées finies/);
  assert.equal(demandes.length, recues);
  recent.fermer();
  autoriserBlenderDirect(false);
  console.log('✓ Blender (un faux) : extension trop ancienne dite en clair, export long attendu, erreurs sans trace, aucun dossier oublié');
}

// ——— le programme « ajouter », joué dans un faux bpy ———

const FAUX_BPY = `"""Un faux bpy pour jouer le programme « ajouter » sans Blender.

Appel : jouer.py <programme.py> <mode> [objet déjà là : « Nom », ou « Nom:forme » s'il a été posé par Dérush] …
Il imite ce qui compte : en mode Objet, une forme crée un objet ; en mode Édition, elle ajoute des faces à l'objet
en cours d'édition et rien de neuf ne paraît dans la scène ; un nom de plus de 63 octets est coupé sans rien dire.
"""
import json
import sys
import types


class Objet:
    def __init__(self, nom):
        self.nom, self.notes, self.location = nom, {}, [0, 0, 0]

    @property
    def name(self):
        return self.nom

    @name.setter
    def name(self, valeur):
        self.nom = valeur.encode()[:63].decode(errors="ignore")

    def get(self, cle, defaut=None):
        return self.notes.get(cle, defaut)

    def __setitem__(self, cle, valeur):
        self.notes[cle] = valeur

    def as_pointer(self):
        return id(self)


class Objets(list):
    def get(self, nom):
        return next((o for o in self if o.name == nom), None)

    def remove(self, objet, do_unlink=False):
        list.remove(self, objet)


def creer():
    if bpy.context.mode == "OBJECT":
        bpy.data.objects.append(Objet("Forme"))


formes = types.SimpleNamespace(primitive_cube_add=creer, primitive_uv_sphere_add=creer, primitive_plane_add=creer)
bpy = types.SimpleNamespace(context=types.SimpleNamespace(mode=sys.argv[2]), data=types.SimpleNamespace(objects=Objets()),
                            ops=types.SimpleNamespace(mesh=formes))
sys.modules["bpy"] = bpy
for texte in sys.argv[3:]:
    nom, _, forme = texte.partition(":")
    objet = Objet(nom)
    if forme:
        objet.notes.update(derush_animation=True, derush_forme=forme)
    bpy.data.objects.append(objet)
erreur = None
try:
    exec(open(sys.argv[1], encoding="utf-8").read(), {})
except Exception as e:
    erreur = str(e)
print(json.dumps({"erreur": erreur, "objets": [[o.name, o.notes.get("derush_forme"), list(o.location)] for o in bpy.data.objects]}))
`;

/** Joue un programme dans le faux bpy et rend {erreur, objets: [[nom, forme posée par Dérush ou null, position]]}. */
async function jouer(programme, mode, ...objets) {
  const dossier = path.join(temporaire, 'faux-bpy');
  const script = ecrire(path.join(dossier, 'jouer.py'), FAUX_BPY);
  const fichier = ecrire(path.join(dossier, 'programme.py'), programme);
  const {out} = await lancer(python, [...PYTHON_ISOLE, script, fichier, mode, ...objets], {dureeMax: 60000});
  return JSON.parse(out.toString());
}

async function essaiProgrammeAjout() {
  const cube = programmeAjout('cube', 'Socle', [1, 2, 3]);
  // le mode se contrôle avant de créer, et la forme ne se retrouve jamais par « l'objet actif » (celui de la personne)
  const garde = cube.indexOf("bpy.context.mode != 'OBJECT'");
  assert.ok(garde > 0 && garde < cube.indexOf('bpy.ops.mesh.primitive_cube_add()'));
  assert.equal(cube.includes('active_object'), false);
  if (!python) return console.log('– Le programme « ajouter » n’a pas été joué : aucun Python 3 sur cet ordinateur');

  assert.deepEqual(await jouer(cube, 'OBJECT'), {erreur: null, objets: [['Socle', 'cube', [1, 2, 3]]]});
  // en mode Édition, l'objet de la personne ne doit être ni renommé, ni marqué, ni déplacé
  const edition = await jouer(cube, 'EDIT_MESH', 'MonPersonnage');
  assert.match(edition.erreur, /n’est pas en mode Objet/);
  assert.deepEqual(edition.objets, [['MonPersonnage', null, [0, 0, 0]]]);
  const pris = await jouer(cube, 'OBJECT', 'Socle');
  assert.match(pris.erreur, /appartient déjà à un objet de la scène/);
  assert.deepEqual(pris.objets, [['Socle', null, [0, 0, 0]]]);
  const autreForme = await jouer(cube, 'OBJECT', 'Socle:sphere');
  assert.match(autreForme.erreur, /a déjà une autre forme/);
  assert.deepEqual(autreForme.objets, [['Socle', 'sphere', [0, 0, 0]]]);
  // la même forme sous le même nom : Dérush la déplace, sans en créer une seconde
  assert.deepEqual(await jouer(cube, 'OBJECT', 'Socle:cube'), {erreur: null, objets: [['Socle', 'cube', [1, 2, 3]]]});
  console.log('✓ Le programme « ajouter » (faux bpy) : refusé en mode Édition, les objets de la personne restent intacts');
}

// ——— Idol : ses erreurs arrivent en une phrase lisible ———

async function essaiIdol() {
  const expliquee = new Error('python.exe a échoué (code 2) : Traceback (most recent call last): | IDOL : Le dossier est vide. | autre ligne');
  assert.equal(erreurIdol(expliquee).message, 'Le dossier est vide.');
  const autre = new Error('python.exe a échoué (code 1) : MemoryError');
  assert.equal(erreurIdol(autre), autre);
  if (!python) return console.log('– Les messages d’Idol n’ont pas été joués : aucun Python 3 sur cet ordinateur');

  // « -I » fait ignorer PYTHONUTF8 : sans « -X utf8 », les accents d'un message reviennent abîmés sous Windows
  const dire = "import sys; print('IDOL : Prépare d’abord les modèles.', file=sys.stderr); sys.exit(2)";
  const accents = await lancer(python, [...PYTHON_ISOLE, '-c', dire], {dureeMax: 60000}).then(() => null, erreurIdol);
  assert.equal(accents?.message, 'Prépare d’abord les modèles.');
  // le vrai script, arrêté à son premier contrôle (avant tout chargement de modèle) : une phrase, pas une trace
  const vide = path.join(temporaire, 'modele-vide');
  fs.mkdirSync(vide);
  const args = [path.join(ICI, 'objet-idol.py'), 'preparer', path.join(temporaire, 'modeles.json'), '--dino', vide];
  const dossierVide = await lancer(python, [...PYTHON_ISOLE, ...args], {dureeMax: 60000}).then(() => null, erreurIdol);
  assert.match(dossierVide?.message ?? '', /^Le dossier .+ doit contenir sa configuration et ses poids\.$/);
  console.log('✓ Idol : une erreur expliquée revient en une phrase, accents intacts');
}

// ——— installer un atelier : le dossier paraît d'un coup, rien de provisoire ne reste ———

/** Une archive .tar.gz faite ici, sans le programme tar : {chemin dans l'archive: contenu}. */
function fausseArchive(fichiers) {
  const blocs = [];
  const octal = (nombre, chiffres) => nombre.toString(8).padStart(chiffres, '0') + '\0';
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const corps = Buffer.from(contenu);
    const tete = Buffer.alloc(512);
    tete.write(nom, 0, 100);
    tete.write(octal(0o644, 7), 100);
    tete.write(octal(0, 7), 108);
    tete.write(octal(0, 7), 116);
    tete.write(octal(corps.length, 11), 124);
    tete.write(octal(Math.floor(Date.now() / 1000), 11), 136);
    tete.write('        ', 148); // la somme de contrôle se calcule avec huit espaces à sa place
    tete.write('0', 156); // un fichier ordinaire
    tete.write('ustar\0' + '00', 257);
    tete.write(octal(tete.reduce((somme, octet) => somme + octet, 0), 6) + ' ', 148);
    blocs.push(tete, corps, Buffer.alloc((512 - (corps.length % 512)) % 512));
  }
  return zlib.gzipSync(Buffer.concat([...blocs, Buffer.alloc(1024)]));
}

/** Le programme tar trouvé ici ouvre-t-il une archive rangée sur un disque de Windows ? Celui de Git Bash prend « C: » pour une autre machine. */
async function tarOuvre(archive) {
  const sonde = fs.mkdtempSync(path.join(temporaire, 'sonde-tar-'));
  try { await ouvrirArchive(archive, sonde); return true; } catch (e) {
    if (/Cannot connect to/.test(e.message)) return false;
    throw e;
  }
}

async function essaiInstallation() {
  const racine = path.dirname(dossierAtelier('papier'));
  const sansReseau = async () => { throw new Error('Aucun réseau dans les essais.'); };
  await assert.rejects(installerAtelier('motion-canvas', {telecharger: sansReseau}), /Motion Canvas : Installe le moteur de rendu/);
  await assert.rejects(installerAtelier('manga', {telecharger: async () => Buffer.from('une autre archive')}), /Sakuga VFX : L’empreinte de l’archive est différente/);
  await assert.rejects(installerAtelier('manga', {telecharger: sansReseau}), /Sakuga VFX : Aucun réseau/);
  assert.equal(atelierPret('manga'), false);
  assert.deepEqual(provisoires(racine, '.preparation-'), []);
  console.log('✓ Un atelier refusé (moteur absent, empreinte différente, réseau coupé) ne laisse rien derrière lui');

  const papier = ATELIERS.papier;
  const haut = `papercraft-${papier.commit}`;
  const archive = fausseArchive({[`${haut}/LICENSE`]: 'Licence de l’essai', [`${haut}/${papier.prefixe}lib/moteur.js`]: 'export const papier = 1;'});
  if (!await tarOuvre(archive)) return console.log('– L’installation complète d’un atelier n’a pas été jouée : le programme tar trouvé ici n’ouvre pas un chemin de Windows (lance le banc depuis PowerShell)');
  // une ancienne version de cet atelier doit partir ; ses voisins restent
  ecrire(path.join(racine, 'papier-0123abc-1', 'pret.json'), '{}');
  ecrire(path.join(racine, 'papier-notes', 'memo.txt'), 'à garder');
  ecrire(path.join(racine, 'pixel-0123abc-1', 'pret.json'), '{}');
  let telechargements = 0;
  const telecharger = async () => { telechargements++; return archive; };
  // L'empreinte vient d'être contrôlée ci-dessus : ici l'essai suit la fin de l'installation, avec l'empreinte de sa fausse archive.
  const examinee = papier.sha;
  papier.sha = crypto.createHash('sha256').update(archive).digest('hex');
  try {
    const [un, deux] = await Promise.all([installerAtelier('papier', {telecharger}), installerAtelier('papier', {telecharger})]);
    assert.equal(un, dossierAtelier('papier'));
    assert.equal(deux, un);
    assert.equal(telechargements, 1);
    assert.equal(fs.readFileSync(path.join(un, 'public', 'lib', 'moteur.js'), 'utf8'), 'export const papier = 1;');
    assert.ok(fs.existsSync(path.join(un, 'public', 'LICENSE')));
    assert.equal(dossierDessin('papier'), path.join(un, 'public'));
    assert.deepEqual(fs.readdirSync(racine).sort(), [path.basename(un), 'papier-notes', 'pixel-0123abc-1'].sort());
    assert.equal(await installerAtelier('papier', {telecharger: sansReseau}), un);
  } finally { papier.sha = examinee; }
  console.log('✓ Un atelier installé paraît d’un coup, une seule fois, et remplace son ancienne version');
}

// ——— le catalogue PixelFX installé (facultatif) ———

async function essaiPixel(dossier) {
  const charger = (f) => import(pathToFileURL(path.join(dossier, f)).href);
  const {createFrame, clearFrame, createFx, composite} = await charger('src/core/index.js');
  const noms = JSON.parse(fs.readFileSync(path.join(dossier, 'effets.json'), 'utf8'));
  assert.equal(new Set(noms).size, 244);
  for (const nom of noms) {
    const modele = await charger('src/fx/' + nom + '.js');
    const [x, y] = modele.meta.origin;
    const image = createFrame(...modele.meta.size);
    const sortie = new Uint8ClampedArray(image.w * image.h * 4);
    const effet = createFx(modele, {x, y, seed: 11});
    let visible = false;
    assert.ok(modele.meta.duration > 0, nom);
    for (let pas = 0; pas <= Math.ceil(modele.meta.duration * 120); pas++) {
      if (pas) effet.update(1 / 120);
      if (pas % 6) continue;
      clearFrame(image);
      effet.draw(image);
      composite(image, sortie);
      if (sortie.some((v, i) => i % 4 === 3 && v > 0)) { visible = true; break; }
    }
    assert.ok(visible, nom + ' doit dessiner au moins un pixel visible');
  }
  console.log('✓ Les 244 effets PixelFX produisent des pixels visibles');
}

const relais = await ouvrirRelais(projet, {boite: true, lisibles: [projet]});
try {
  const etat = await agir(['liste']);
  essaiStyles(etat);
  await essaiGardeFous(etat);
  await essaiRelais(relais, etat);
  await essaiAides(relais);
  await essaiExtension();
  await essaiFauxBlender();
  await essaiProgrammeAjout();
  await essaiIdol();
  await essaiInstallation();
  if (process.env.ESSAI_ANIMATIONS_PIXEL) await essaiPixel(path.resolve(process.env.ESSAI_ANIMATIONS_PIXEL));
} finally {
  relais.fermer();
  await effacer(temporaire);
}
