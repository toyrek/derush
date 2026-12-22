#!/usr/bin/env node
// Dérush — fabrique les images d'une animation de l'IA (poser_animation, lib/animations-ia.mjs).
//
// Usage : node rendre-animation.mjs <kit> <entrée, depuis le kit> <dossier des images> --moteur <moteur de rendu>
//           --atelier <dossier de travail> [--navigateur <navigateur de rendu>]
//
// Ce script est celui de Dérush, lancé depuis le dossier du moteur de rendu : jamais la ligne de commande de Remotion
// dans le dossier de travail de l'IA. Cette ligne de commande y exécutait remotion.config.ts et y lisait .env (du code
// et des réglages écrits par l'IA, lancés hors de son bac à sable, avec les droits de la personne), et assemblait son
// code sans contrôle (essayé le 18 déc. 2026 : la configuration et un loader de l'IA exécutés, un fichier hors de son
// dossier rendu dans le message d'erreur). Ici :
//   · le moteur (@remotion/bundler, @remotion/renderer) est pris dans le dossier du moteur de Dérush, jamais dans le
//     node_modules du dossier de travail, que l'IA peut avoir remplacé ;
//   · l'API de Remotion ne lit ni remotion.config.ts ni .env ;
//   · l'assemblage passe par le gardien (lib/gardien-rendu.mjs).
// Les images sortent en PNG, avec leur transparence. « Rendered n/total » : l'avancement, lu par Dérush.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {garderAssemblage, REFUS_RENDU} from '../lib/gardien-rendu.mjs';

const args = process.argv.slice(2);
const option = (nom) => { const k = args.indexOf(nom); if (k < 0) return null; const v = args[k + 1] ?? null; args.splice(k, 2); return v; };
const moteur = option('--moteur');
const atelier = option('--atelier');
const navigateurDonne = option('--navigateur');
const [KIT, ENTREE, SORTIE] = args;
if (!KIT || !ENTREE || !SORTIE || !moteur || !atelier) {
  console.error('usage : node rendre-animation.mjs <kit> <entrée> <dossier des images> --moteur <moteur de rendu> --atelier <dossier de travail> [--navigateur <chemin>]');
  process.exit(2);
}
const kit = path.resolve(KIT);
const sortie = path.resolve(SORTIE);
const modules = path.join(path.resolve(moteur), 'node_modules');

/** Ce qui a raté, en une ligne pour l'IA : la phrase d'un refus telle quelle, sinon l'erreur sans couleurs ni pile d'appels. */
function dire(e) {
  const brut = String(e?.message ?? e).replace(/\x1b\[[0-9;]*m/g, '');
  const refus = brut.split('\n').find((l) => l.includes(REFUS_RENDU));
  if (refus) return refus.slice(refus.indexOf(REFUS_RENDU)).trim();
  return brut.split('\n').filter((l) => !/^\s+at\s/.test(l)).join(' ').replace(/\s+/g, ' ').trim().slice(0, 880);
}

let navigateur = null;
const assemblage = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-assemblage-'));
let code = 0;
try {
  const prendre = createRequire(path.join(modules, 'derush.js'));
  const B = await import(pathToFileURL(prendre.resolve('@remotion/bundler')).href);
  const R = await import(pathToFileURL(prendre.resolve('@remotion/renderer')).href);
  const bundle = B.bundle ?? B.default?.bundle;
  const {openBrowser, selectComposition, renderFrames} = R.renderFrames ? R : R.default;
  const publicDir = path.join(kit, 'public');
  const serveUrl = await bundle({
    entryPoint: path.join(kit, ENTREE), rootDir: kit, publicDir: fs.existsSync(publicDir) ? publicDir : null, enableCaching: true, symlinkPublicDir: true,
    outDir: assemblage, webpackOverride: garderAssemblage({atelier, moteur: modules}),
  });
  // un seul navigateur pour lire la composition puis la dessiner ; s'il ne s'ouvre pas ainsi, Remotion ouvre le sien
  const options = {chromiumOptions: {gl: 'angle'}, ...(navigateurDonne ? {browserExecutable: navigateurDonne} : {})};
  try { navigateur = await openBrowser('chrome', options); } catch { /* chaque étape ouvrira le sien */ }
  const avec = navigateur ? {puppeteerInstance: navigateur} : options;
  const composition = await selectComposition({serveUrl, id: 'AnimationIA', inputProps: {}, ...avec});
  const total = composition.durationInFrames;
  fs.mkdirSync(sortie, {recursive: true});
  await renderFrames({
    composition, serveUrl, outputDir: sortie, inputProps: {}, imageFormat: 'png', chromiumOptions: {gl: 'angle'}, ...avec,
    onStart: () => {}, onFrameUpdate: (n) => { process.stdout.write(`Rendered ${n}/${total}\n`); },
  });
} catch (e) {
  console.error(dire(e));
  code = 1;
} finally {
  try { await navigateur?.close({silent: true}); } catch { /* déjà fermé */ }
  // l'assemblage (dans le dossier temporaire du système) ne reste pas : ils s'empileraient jusqu'à remplir le disque
  try { fs.rmSync(assemblage, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); } catch { /* le ménage du démarrage le prendra */ }
}
process.exit(code);
