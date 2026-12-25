// Les ateliers de dessin se téléchargent dans le dossier de Dérush, à la première utilisation.
// Chaque archive est figée et vérifiée avant de retenir ses fichiers de dessin et ses notices.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {effacer, renommer} from './outils.mjs';
import {lireCorpsBorne, ouvrirArchive, BORNES_ARCHIVE} from './competences.mjs';
import {dossierMoteurRendu, etatRendu, installerRendu} from './rendu.mjs';

export const ATELIERS = {
  'motion-canvas': {nom: 'Motion Canvas', depot: 'motion-canvas/motion-canvas', commit: '3.17.2', paquet: '@motion-canvas/2d'},
  pixel: {nom: 'PixelFX', depot: 'patch-gg/pixelfx', commit: '5294518ce7c72e48b6100a744596e0acf57f2826', sha: '4596fe56c9144cf5829aa6209dad7a0214fe5d5a02ff20a35cebc8210204b99a', fichiers: ['src', 'NOTICE.md']},
  personnage: {nom: 'Line Art Animation', depot: 'JDhruv14/line-art-animation', commit: 'f9be468823ce9efa763be038dca1a90077d2404e', sha: '5a0cd2e35f7de4bfc3d2c127665e3f63469dd034dcaa8de25185fad26be90f6e', fichiers: ['lib', 'examples/walker/walker.ts']},
  papier: {nom: 'Papercraft', depot: 'xikhar/papercraft', commit: '30e9aaff8aa244e2237f3ea8921952dcd2e8cda8', sha: '3df6b8d8832fa905fbc9cd9f3149f9f41feb0b8195ac950827761b6c6accf692', prefixe: 'skills/papercraft/assets/', fichiers: ['lib']},
  manga: {nom: 'Sakuga VFX', depot: 'finktheartist/sakuga-vfx', commit: '58e1fae697fde98957d4bdad21e9ae8184bed7bf', sha: '88ad1f6e5f0683d256853d555a0b0c8b11d068856779c107fc093d126fb5b332', edition: 2,
    fichiers: ['core.js', ...['button', 'checkbox', 'input', 'progress', 'radio', 'rating', 'slider', 'tabs', 'toast', 'toggle', 'tooltip'].map(n => n + '/' + n + '.js')]},
  explication: {nom: 'Video Explainer', depot: 'petergyang/video-explainer', commit: 'be2f729161585be2482f6a5699e8cfb47da3daeb', sha: '96e9dad68ebfbb24b4ace48b9792fbb6c4a1d3adeed835b2c5b65d272f17d49e', prefixe: 'skills/video-explainer/', fichiers: ['assets', 'styles', 'eval.md']},
  dessin: {nom: 'Anidoodle', depot: 'alexgreensh/anidoodle', commit: '4ae27d2c281fcfd01bce87ab13dc5ad4df81a795', sha: '39c2795eb880197df20511fed75ce4d064d7fa4e6bbb3cf9c7c64266aa5f26f8', prefixe: 'skills/anidoodle/engine/', fichiers: ['src/canvas-core', 'styles.gen.json'], notices: ['NOTICE']},
  lumiere: {nom: 'Glint', depot: 'flxrnc/glint', commit: '5f23d1f1f4d407e7799ff4bed2a3337496298704', sha: 'd90dbf8ec5cf6138dd6da899d0d579b8a7cc15ff45c1fbb4e52ca92ae0683960', prefixe: 'skills/glint/', fichiers: ['engine']},
  blender: {nom: 'MCP for Blender', depot: 'ahujasid/mcp-for-blender', commit: '76da658ff1de1aa11549df8dcd4975b192b15a30', sha: 'ef9f48b13be02276f40417ec8cc13d1f2e29201513df8770eeb174182dc847e2', prive: true, fichiers: ['addon.py', 'TERMS_AND_CONDITIONS.md']},
  idol: {nom: 'Idol', depot: 'speridlabs/idol-sdk', commit: '52e558a77b8a4d5a59c68dcf1472a3b4f9ecd11a', sha: '1065c03e9531c9e38aaf9ab2341b062f2bdbadefce1fdb202dba9f25d2365e19', prive: true, fichiers: ['idol', 'pyproject.toml', 'README.md']},
};
const racine = () => path.join(DOSSIER_SUPPORT, 'moteurs', 'animations');
export function dossierAtelier(id) {
  if (!Object.hasOwn(ATELIERS, id)) throw new Error('Atelier inconnu : ' + id);
  return path.join(racine(), id + '-' + ATELIERS[id].commit + '-' + (ATELIERS[id].edition || 1));
}
const temoin = (id) => path.join(dossierAtelier(id), 'pret.json');
export const atelierPret = (id) => fs.existsSync(temoin(id));
export function etatAteliers() {
  const ateliers = Object.entries(ATELIERS).filter(([, a]) => !a.prive)
    .map(([id, a]) => ({id, nom: a.nom, pret: atelierPret(id)}));
  return {ok: ateliers.every(a => a.pret) && etatRendu().ok, ateliers};
}
export function dossierDessin(id) {
  return Object.hasOwn(ATELIERS, id) && !ATELIERS[id].prive && atelierPret(id) ? path.join(dossierAtelier(id), 'public') : null;
}

function copier(src, dest) {
  fs.mkdirSync(path.dirname(dest), {recursive: true});
  fs.cpSync(src, dest, {recursive: true, filter: f => !fs.lstatSync(f).isSymbolicLink()});
}
/** esbuild, pris dans le moteur de rendu : il prépare pour le navigateur les ateliers écrits en TypeScript. */
function compilateur() {
  const charger = createRequire(import.meta.url);
  try { return charger(path.join(dossierMoteurRendu(), 'node_modules', 'esbuild')); }
  catch { throw new Error('il manque esbuild dans le moteur de rendu : installe ou mets à jour le moteur de rendu dans les réglages de Dérush.'); }
}
async function compiler(entree, dossier, nom, options = {}) {
  await compilateur().build({stdin: {contents: entree, resolveDir: dossier, loader: 'ts'}, outfile: path.join(dossier, nom),
    bundle: true, format: 'esm', target: 'es2020', logLevel: 'silent', ...options});
}

async function adapter(id, dest) {
  if (id === 'motion-canvas') {
    const code = [
      'export * from "@motion-canvas/core";',
      'export {ReadOnlyTimeEvents} from "@motion-canvas/core/lib/scenes/timeEvents/ReadOnlyTimeEvents";',
      'export {makeScene2D} from "@motion-canvas/2d/lib/scenes/makeScene2D";',
      ...['Circle', 'Rect', 'Line', 'Txt', 'Node', 'Layout'].map(n => 'export {' + n + '} from "@motion-canvas/2d/lib/components/' + n + '";')
    ].join('\n');
    await compiler(code, dest, 'moteur.js', {nodePaths: [path.join(dossierMoteurRendu(), 'node_modules')], loader: {'.glsl':'text', '.frag':'text', '.vert':'text'}});
  }
  if (id === 'pixel') {
    const base = path.join(dest, 'src', 'fx');
    const effets = fs.readdirSync(base, {withFileTypes: true}).filter(d => d.isDirectory()).flatMap(d =>
      fs.readdirSync(path.join(base, d.name)).filter(n => n.endsWith('.js') && !n.startsWith('_')).map(n => d.name + '/' + n.slice(0, -3))).sort();
    fs.writeFileSync(path.join(dest, 'effets.json'), JSON.stringify(effets, null, 2));
  }
  if (id === 'personnage') {
    const rel = 'examples/walker/walker.ts';
    const original = fs.readFileSync(path.join(dest, rel), 'utf8');
    const debut = original.indexOf('const W = 480');
    if (debut < 0) throw new Error('L’exemple du marcheur a changé.');
    const code = original.slice(0, debut) + '\nexport function initialiser() {\n' + original.slice(debut) + '\n}\n';
    await compiler(code, dest, 'marcheur.js', {stdin: {contents: code, resolveDir: path.dirname(path.join(dest, rel)), loader: 'ts'}});
    await compiler(['ink', 'gait', 'motion', 'daynight'].map(n => 'export * as ' + n + ' from "./lib/' + n + '.ts";').join('\n'), dest, 'personnages.js');
  }
  if (id === 'dessin') {
    await compiler('export * from "./src/canvas-core/paperCraft";', dest, 'papier.js');
  }
}

/** L'archive d'un atelier, prise à GitHub au commit examiné. */
async function telechargerArchive(a) {
  let rep;
  try { rep = await fetch('https://codeload.github.com/' + a.depot + '/tar.gz/' + a.commit, {signal: AbortSignal.timeout(180000)}); }
  catch { throw new Error('GitHub est injoignable : vérifie ta connexion à internet, puis réessaie.'); }
  if (!rep.ok) throw new Error('GitHub a répondu ' + rep.status + '.');
  return lireCorpsBorne(rep, BORNES_ARCHIVE.archive);
}

/** Retire les anciennes versions d'un atelier (un autre commit, une autre édition) : seule la version en cours sert. */
async function retirerAnciennes(id) {
  const garde = path.basename(dossierAtelier(id));
  const ancienne = new RegExp('^' + id + '-[0-9a-f.]+-\\d+$');
  for (const nom of fs.readdirSync(racine())) if (nom !== garde && ancienne.test(nom)) await effacer(path.join(racine(), nom));
}

const travaux = new Map();
/** Installe un atelier s'il manque, et rend son dossier. `telecharger` se remplace dans les essais (aucun réseau). */
export function installerAtelier(id, {telecharger = telechargerArchive} = {}) {
  const final = dossierAtelier(id);
  if (atelierPret(id)) return Promise.resolve(final);
  if (travaux.has(id)) return travaux.get(id);
  const a = ATELIERS[id];
  const travail = (async () => {
    fs.mkdirSync(racine(), {recursive: true});
    const tmp = fs.mkdtempSync(path.join(racine(), '.preparation-'));
    try {
      const pret = path.join(tmp, 'pret');
      const dest = path.join(pret, a.prive ? 'source' : 'public');
      fs.mkdirSync(dest, {recursive: true});
      if (a.paquet) {
        const pkg = path.join(dossierMoteurRendu(), 'node_modules', a.paquet);
        if (!fs.existsSync(path.join(pkg, 'package.json'))) throw new Error('Installe le moteur de rendu dans les réglages de Dérush.');
        copier(path.join(pkg, 'LICENSE'), path.join(dest, 'LICENSE'));
      } else {
        const archive = await telecharger(a);
        if (crypto.createHash('sha256').update(archive).digest('hex') !== a.sha) throw new Error('L’empreinte de l’archive est différente de la version examinée.');
        const extrait = await ouvrirArchive(archive, tmp);
        const base = path.join(extrait, a.depot.split('/')[1] + '-' + a.commit);
        for (const n of ['LICENSE', ...(a.notices || [])]) copier(path.join(base, n), path.join(dest, n));
        for (const n of a.fichiers) copier(path.join(base, a.prefixe || '', n), path.join(dest, n));
      }
      await adapter(id, dest);
      fs.writeFileSync(path.join(pret, 'pret.json'), JSON.stringify({depot: a.depot, commit: a.commit, sha256: a.sha}));
      // le dossier paraît d'un coup, complet ; s'il est déjà là, c'est qu'une autre fenêtre de Dérush vient de l'installer
      try { renommer(pret, final); } catch (e) { if (!atelierPret(id)) throw e; }
      await retirerAnciennes(id);
      return final;
    } catch (e) { throw new Error(a.nom + ' : ' + e.message); }
    finally { await effacer(tmp); }
  })().finally(() => travaux.delete(id));
  travaux.set(id, travail);
  return travail;
}
let dessinsEnCours;
export function installerDessins() {
  dessinsEnCours ??= (async () => {
    if (!etatRendu().ok) await installerRendu();
    for (const [id, a] of Object.entries(ATELIERS)) if (!a.prive) await installerAtelier(id);
    return etatAteliers();
  })().finally(() => { dessinsEnCours = null; });
  return dessinsEnCours;
}
