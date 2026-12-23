// Dérush — la scène Blender ouverte : Dérush parle à l'extension « MCP for Blender » allumée dans le Blender de la
// personne (un projet de Siddharth Ahuja, pas de la Fondation Blender), par 127.0.0.1:9876.
// Ce que l'accord donné dans Connexions règle, et ce qu'il ne règle pas :
//   - « Autoriser » et « Couper » ouvrent et ferment la commande de Dérush (derush-animation blender …), rien d'autre ;
//   - l'extension, elle, écoute sans mot de passe tant que sa connexion est allumée dans Blender : tout programme de
//     cet ordinateur peut alors lui faire exécuter du code. Dérush ne peut pas la fermer d'ici : cela se fait dans
//     Blender (le bouton de connexion de l'extension).
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import {DOSSIER_SUPPORT, etatBlender} from './moteurs.mjs';
import {atelierPret, dossierAtelier, installerAtelier} from './ateliers-animation.mjs';
import {ecrireFichierSur, ecrireJson, effacer, lancer, lireJson} from './outils.mjs';

const accord = path.join(DOSSIER_SUPPORT, 'blender-direct-actif');
const fiche = path.join(DOSSIER_SUPPORT, 'blender-extension.json');

/** Ce que Dérush demande à l'extension : sa commande à elle, celle de Dérush, et la façon de le dire à la personne. */
const DEMANDES = [
  {extension: 'get_scene_info', derush: 'scene', dit: 'la lecture de la scène'},
  {extension: 'get_object_info', derush: 'objet', dit: 'la lecture d’un objet'},
  {extension: 'execute_code', derush: 'ajouter', dit: 'la pose de formes'},
  {extension: 'export_scene', derush: 'exporter', dit: 'l’export d’objets'},
];
/** Une réponse ordinaire de Blender, et celle d'un export : une scène lourde s'exporte en plusieurs minutes. */
const ATTENTE = 60e3;
const ATTENTE_EXPORT = 30 * 60e3;
/** Blender coupe sans le dire un nom d'objet de plus de 63 octets : l'objet ne se retrouverait plus sous son nom. */
const OCTETS_NOM = 63;

// ——— l'extension : ce qu'elle sait faire, lu dans son programme ———

/**
 * Lit le programme d'une extension sans l'exécuter : son nom, sa version et les commandes de Dérush qu'elle ne
 * connaît pas (« exporter » pour la version 1.6). Une extension écrite autrement n'est accusée de rien.
 */
export function lireExtension(fichier) {
  let texte = '';
  try { texte = fs.readFileSync(fichier, 'utf8'); } catch { return {nom: null, version: null, manque: []}; }
  const debut = texte.search(/^bl_info\s*=/m);
  const entete = debut < 0 ? '' : texte.slice(debut, debut + 1500);
  const nom = /["']name["']\s*:\s*["']([^"']+)["']/.exec(entete)?.[1] ?? null;
  const numeros = /["']version["']\s*:\s*\(([\d\s,]+)\)/.exec(entete)?.[1] ?? '';
  const version = numeros.split(',').map((n) => n.trim()).filter(Boolean).join('.') || null;
  // l'extension range ses commandes dans une table « "nom": fonction » : une commande absente de la table n'existe pas
  const connait = (commande) => new RegExp(`["']${commande}["']\\s*:`).test(texte);
  const manque = connait(DEMANDES[0].extension) ? DEMANDES.filter((d) => !connait(d.extension)).map((d) => d.derush) : [];
  return {nom, version, manque};
}

let derniereLecture = null;
/** La même lecture, gardée tant que le fichier n'a pas changé : l'état des connexions se demande souvent. */
function extensionLue(fichier) {
  let marque = null;
  try { const s = fs.statSync(fichier); marque = `${fichier}|${s.mtimeMs}|${s.size}`; } catch { return lireExtension(fichier); }
  if (derniereLecture?.marque !== marque) derniereLecture = {marque, lecture: lireExtension(fichier)};
  return derniereLecture.lecture;
}

const direManque = (manque) => manque.map((commande) => DEMANDES.find((d) => d.derush === commande)?.dit ?? commande).join(', ');
/** La phrase pour la personne, quand son Blender a déjà une extension trop ancienne (300 signes au plus : la carte coupe). */
const direAncienne = ({nom, version, manque}) => `Ton Blender a déjà l’extension « ${nom ?? 'Blender MCP'} »${version ? ` en version ${version}` : ''}, trop ancienne pour Dérush : il lui manque ${direManque(manque)}. `
  + 'Retire-la dans les préférences de Blender, puis clique de nouveau sur « Ajouter à Blender ».';

/**
 * L'état pour Connexions et pour l'IA. `installe` : une extension est posée ET elle sait tout faire ; sinon la carte
 * propose de l'ajouter de nouveau, et l'installation dit ce qui manque. `version` et `manque` décrivent celle qui est posée ;
 * `ancienne`, la phrase de la carte quand elle est trop ancienne (sans elle, la carte invitait à « ajouter » une extension
 * que la personne voyait déjà dans Blender).
 */
export function etatBlenderDirect() {
  const extension = atelierPret('blender') ? path.join(dossierAtelier('blender'), 'source', 'addon.py') : null;
  const fichier = lireJson(fiche)?.fichier;
  const posee = !!fichier && fs.existsSync(fichier);
  const lue = posee ? extensionLue(fichier) : {nom: null, version: null, manque: []};
  return {actif: fs.existsSync(accord), installe: posee && !lue.manque.length, extension, version: lue.version, manque: lue.manque,
    ...(lue.manque.length ? {ancienne: direAncienne(lue)} : {})};
}

// ——— poser l'extension dans Blender ———

/** Demande à Blender (sans fenêtre, réglages d'usine) son dossier d'extensions et celles qu'il a déjà sous ce nom. */
async function extensionsDeBlender(blender) {
  const commande = [
    'import bpy, addon_utils, json',
    'modules = [m.__file__ for m in addon_utils.modules() if m.bl_info.get("name") == "MCP for Blender" or m.bl_info.get("name") == "Blender MCP"]',
    'dossier = bpy.utils.user_resource("SCRIPTS", path="addons", create=True)',
    'print("DERUSH_EXTENSION " + json.dumps([dossier, modules]))',
  ].join('\n');
  const {out} = await lancer(blender, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python-expr', commande], {dureeMax: 60000});
  const ligne = /^DERUSH_EXTENSION (.+)$/m.exec(out.toString());
  if (!ligne) throw new Error('Blender n’a pas indiqué son dossier d’extensions.');
  const [dossier, deja] = JSON.parse(ligne[1]);
  return {dossier, deja};
}

/**
 * Choisit l'extension qui servira, et rend son fichier : une déjà là si elle sait tout faire ; aucune : Dérush pose la
 * sienne (`source`) dans `dossier` ; une trop ancienne : rien n'est posé à côté (deux extensions du même nom se
 * disputeraient la connexion), la personne apprend ce qui manque et quoi faire.
 */
export function poserExtension({dossier, deja = [], source}) {
  const complete = deja.find((fichier) => !lireExtension(fichier).manque.length);
  if (complete) return complete;
  if (deja.length) throw new Error(direAncienne(lireExtension(deja[0])));
  const cible = path.join(dossier, 'derush_blender_mcp');
  // la licence d'abord, le programme en dernier : Blender ne voit l'extension qu'une fois complète
  ecrireFichierSur(path.join(cible, 'LICENSE'), fs.readFileSync(path.join(source, 'LICENSE')));
  ecrireFichierSur(path.join(cible, '__init__.py'), fs.readFileSync(path.join(source, 'addon.py')));
  return path.join(cible, '__init__.py');
}

let enInstallation;
/** Pose l'extension dans le Blender de l'ordinateur. Son activation se fait ensuite dans les préférences de Blender. */
export function installerExtensionBlender() {
  enInstallation ??= (async () => {
    const source = path.join(await installerAtelier('blender'), 'source');
    const blender = await etatBlender();
    if (!blender.chemin) throw new Error('Installe Blender pour y ajouter l’extension.');
    const fichier = poserExtension({...await extensionsDeBlender(blender.chemin), source});
    ecrireJson(fiche, {fichier, blender: blender.version});
    return etatBlenderDirect();
  })().finally(() => { enInstallation = null; });
  return enInstallation;
}

/** Ouvre ou ferme la commande de Dérush vers Blender. L'extension, elle, reste comme elle est dans Blender. */
export function autoriserBlenderDirect(oui) {
  if (oui) ecrireFichierSur(accord, 'Autorisé dans Connexions.\n');
  // « Couper » doit couper : un refus passager du système (un antivirus qui lit le fichier) se réessaie
  else fs.rmSync(accord, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
  return etatBlenderDirect();
}

// ——— parler à l'extension ———

const direDuree = (ms) => (ms >= 120e3 ? `${Math.round(ms / 60e3)} min` : `${Math.round(ms / 1000)} s`);

/** Le refus de l'extension, dit en clair : une commande qu'elle ne connaît pas, ou l'erreur de Blender sans sa trace. */
function direRefus(type, reponse) {
  const brut = String(reponse.result?.error || reponse.message || 'Blender a refusé la demande.');
  if (/unknown command type/i.test(brut)) {
    const demande = DEMANDES.find((d) => d.extension === type);
    return `L’extension allumée dans Blender est trop ancienne : il lui manque ${demande?.dit ?? `la commande ${type}`} (${type}). `
      + 'Dans les préférences de Blender, retire ou éteins l’ancienne extension « Blender MCP », puis allume « MCP for Blender » ; Dérush l’ajoute depuis Connexions (« Ajouter à Blender »).';
  }
  // l'extension récente range l'erreur d'un programme dans un JSON {exception_type, message, traceback}
  let detail = null;
  try { detail = JSON.parse(brut); } catch { /* un texte simple */ }
  const message = (typeof detail?.message === 'string' ? detail.message : brut).replace(/^Code execution error:\s*/i, '');
  const introuvable = /^Objects? not found(?: in Blender)?: (.+)$/i.exec(message);
  if (introuvable) return `Objet introuvable dans Blender : ${introuvable[1]}. « derush-animation blender scene » donne les noms.`;
  return message.slice(0, 600);
}

/** Une demande à l'extension, et sa réponse. `attente` : le silence toléré avant d'abandonner. */
function demander(type, params, {port, signal = null, attente = ATTENTE}) {
  signal?.throwIfAborted();
  return new Promise((ok, ko) => {
    const s = net.createConnection({host: '127.0.0.1', port});
    const morceaux = [];
    let octets = 0, fini = false;
    const terminer = (e, val) => {
      if (fini) return;
      fini = true;
      signal?.removeEventListener('abort', annuler);
      s.destroy();
      if (e) ko(e); else ok(val);
    };
    const annuler = () => terminer(new Error('Demande Blender arrêtée.'));
    signal?.addEventListener('abort', annuler, {once: true});
    s.setTimeout(attente, () => terminer(new Error(`Blender met trop de temps à répondre (plus de ${direDuree(attente)}).`)));
    s.on('error', () => terminer(new Error('Ouvre Blender et allume son extension MCP for Blender sur cet ordinateur.')));
    s.on('close', () => terminer(new Error('Blender a fermé la connexion avant la réponse.')));
    s.on('connect', () => s.write(JSON.stringify({type, params})));
    s.on('data', (m) => {
      octets += m.length;
      if (octets > 4 * 1024 * 1024) return terminer(new Error('Réponse de Blender trop longue.'));
      morceaux.push(m);
      let r;
      // la réponse arrive en plusieurs morceaux : tant qu'elle ne se lit pas, elle n'est pas finie
      try { r = JSON.parse(Buffer.concat(morceaux).toString('utf8')); } catch { return; }
      if (r.status !== 'success' || r.result?.error) terminer(new Error(direRefus(type, r)));
      else terminer(null, r.result);
    });
  });
}

const FORMES = {cube: 'primitive_cube_add', sphere: 'primitive_uv_sphere_add', plan: 'primitive_plane_add'};

/**
 * Le programme envoyé à Blender pour poser une forme. Il est fixe : le nom et les coordonnées voyagent comme des
 * données (JSON en base64), jamais comme du code. Il ne touche qu'aux objets que Dérush a posés lui-même.
 */
export function programmeAjout(forme, nom, xyz) {
  const donnees = Buffer.from(JSON.stringify({forme, nom, xyz})).toString('base64');
  return [
    'import bpy, json, base64',
    `d = json.loads(base64.b64decode('${donnees}'))`,
    // en mode Édition, « ajouter un cube » ajoute ses faces à l'objet de la personne au lieu de créer un objet
    "if bpy.context.mode != 'OBJECT': raise ValueError('Blender n’est pas en mode Objet : repasse en mode Objet (touche Tab), puis redemande la forme.')",
    "o = bpy.data.objects.get(d['nom'])",
    "if o is not None and not o.get('derush_animation'): raise ValueError('Ce nom appartient déjà à un objet de la scène.')",
    "if o is not None and o.get('derush_forme', d['forme']) != d['forme']: raise ValueError('Cet objet posé par Dérush a déjà une autre forme : donne un autre nom à la nouvelle.')",
    'if o is None:',
    '    avant = {x.as_pointer() for x in bpy.data.objects}',
    `    bpy.ops.mesh.${FORMES[forme]}()`,
    // l'objet créé est celui qui n'existait pas avant, jamais « l'objet actif » (celui de la personne, si rien n'est créé)
    '    crees = [x for x in bpy.data.objects if x.as_pointer() not in avant]',
    "    if len(crees) != 1: raise ValueError('Blender n’a pas créé la forme demandée.')",
    '    o = crees[0]',
    "    o.name = d['nom']",
    "    if o.name != d['nom']:",
    '        bpy.data.objects.remove(o, do_unlink=True)',
    "        raise ValueError('Blender n’accepte pas ce nom tel quel : choisis-en un plus court.')",
    "    o['derush_animation'] = True",
    "    o['derush_forme'] = d['forme']",
    "o.location = d['xyz']",
  ].join('\n');
}

/** Pose une forme (ou déplace celle que Dérush a déjà posée sous ce nom). */
function ajouterForme(args, options) {
  const [forme, nom, ...textes] = args.map(String);
  // une coordonnée vide n'est pas zéro ; la virgule des décimales est acceptée
  const xyz = textes.map((t) => (t.trim() ? Number(t.replace(',', '.')) : NaN));
  if (!Object.hasOwn(FORMES, forme) || !nom.trim() || xyz.some((n) => !Number.isFinite(n) || Math.abs(n) > 10000)) throw new Error('Indique cube, sphere ou plan, son nom et trois coordonnées finies.');
  if (Buffer.byteLength(nom, 'utf8') > OCTETS_NOM) throw new Error(`Ce nom est trop long pour Blender : ${OCTETS_NOM} octets au plus (une lettre accentuée en compte deux).`);
  return demander('execute_code', {code: programmeAjout(forme, nom, xyz)}, options);
}

/** Exporte la scène, ou les objets nommés, dans un nouveau fichier .glb. */
async function exporterObjets([sortie, ...objets], {port, signal, attenteExport}) {
  if (path.extname(sortie).toLowerCase() !== '.glb' || fs.existsSync(sortie)) throw new Error('Choisis un nouveau fichier .glb dans le montage.');
  const tmp = fs.mkdtempSync(path.join(path.dirname(sortie), '.blender-'));
  try {
    const provisoire = path.join(tmp, 'scene.glb');
    signal?.throwIfAborted();
    // Une fois lancé, l'export va au bout dans Blender : Dérush attend sa fin (l'arrêt de la demande ne coupe pas
    // l'attente), pour ne pas retirer le dossier provisoire pendant que Blender y écrit. Si la demande a été arrêtée
    // entre-temps, le fichier final ne paraît pas dans le montage.
    await demander('export_scene', {filepath: provisoire, format: 'glb', object_names: objets}, {port, attente: attenteExport});
    signal?.throwIfAborted();
    if (!fs.existsSync(provisoire)) throw new Error('Blender a répondu, mais son fichier exporté est introuvable.');
    // Glissé à sa place, jamais copié : pendant l'export (des minutes), l'IA peut poser un lien à la place de la sortie.
    // Une copie le suivrait, même avec COPYFILE_EXCL sous Windows quand il ne mène encore nulle part (essayé le 18 déc.
    // 2026 : un fichier créé hors du dossier de travail) ; un renommage le remplace. Un vrai fichier apparu là reste.
    const deja = fs.lstatSync(sortie, {throwIfNoEntry: false});
    if (deja && !deja.isSymbolicLink()) throw new Error('Choisis un nouveau fichier .glb dans le montage.');
    fs.renameSync(provisoire, sortie);
    return {fichier: sortie};
  } finally { await effacer(tmp); }
}

/** Les commandes de « derush-animation blender » : scene, objet <nom>, ajouter <forme> <nom> <x> <y> <z>, exporter <sortie.glb> [objets…]. */
export async function utiliserBlender(action, args, {port = 9876, signal, attenteExport = ATTENTE_EXPORT} = {}) {
  if (!etatBlenderDirect().actif) throw new Error('Autorise la scène Blender ouverte dans Connexions.');
  if (action === 'scene' && !args.length) return demander('get_scene_info', {}, {port, signal});
  if (action === 'objet' && args.length === 1) return demander('get_object_info', {name: args[0]}, {port, signal});
  if (action === 'ajouter' && args.length === 5) return ajouterForme(args, {port, signal});
  if (action === 'exporter' && args.length >= 1) return exporterObjets(args, {port, signal, attenteExport});
  throw new Error('Commande Blender inconnue. Utilise scene, objet, ajouter ou exporter.');
}
