#!/usr/bin/env node
// Dérush — « Exporter » une vidéo livrée par l'IA dans une plus grande taille (2K, 4K) : la même composition Remotion du
// dossier de travail, rendue à une plus grande échelle (les mêmes images, plus fines), sans rien remonter. Lancé par
// lib/exporter.mjs, jamais par l'IA.
//
//   node outils/exporter-ia.mjs <dossier remotion du pack> <Composition> <sortie.mp4> --moteur <moteur de rendu> --echelle 2
//        [--props '{"afficherConsignes": false}'] [--duree 74.4] [--muet]
//   --duree : la durée de la vidéo livrée, vérifiée avant ; --muet : l'image seule (Dérush y remet ensuite le son de la
//   vidéo livrée, tel quel : le mixage final de l'IA a pu être fait après le rendu, dans un autre fichier)
//
// Il écrit « Rendered N/M » au fil du rendu (Dérush en tire la progression), puis « FINI <largeur> <hauteur> ».
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {garderAssemblage, REFUS_RENDU} from '../lib/gardien-rendu.mjs';

const args = process.argv.slice(2);
const option = (nom, defaut = null) => { const i = args.indexOf(nom); if (i < 0) return defaut; const v = args[i + 1]; args.splice(i, 2); return v; };
const echelle = Math.min(4, Math.max(0.25, Number(option('--echelle', '1')) || 1));
const props = {afficherConsignes: false, ...JSON.parse(option('--props', '{}'))};
const dureeAttendue = Number(option('--duree', '0')) || 0;
const muet = args.includes('--muet');
if (muet) args.splice(args.indexOf('--muet'), 1);
const moteurDonne = option('--moteur');
const [REM, composition, SORTIE] = args;
if (!REM || !composition || !SORTIE || !moteurDonne) { console.error('usage : node exporter-ia.mjs <remotion> <Composition> <sortie.mp4> --moteur <moteur de rendu> --echelle 2'); process.exit(2); }
const dossier = path.resolve(REM);
// Le moteur de rendu est celui de Dérush, pris dans SON dossier : jamais dans le node_modules du dossier de travail. Une IA
// en bac à sable peut y avoir mis le sien, et ce code-là partait hors du bac à sable, avec les droits de la personne, au
// clic « Exporter » (essayé le 18 déc. 2026 : un faux @remotion/bundler chargé par Node).
const moteur = path.resolve(moteurDonne);
const modules = path.join(moteur, 'node_modules');
const req = createRequire(path.join(modules, 'derush.js'));
const {bundle} = await import(pathToFileURL(req.resolve('@remotion/bundler')).href);
const {renderMedia, selectComposition, ensureBrowser} = await import(pathToFileURL(req.resolve('@remotion/renderer')).href);
process.chdir(moteur); // Remotion trouve son navigateur de rendu depuis le dossier courant : celui du moteur de Dérush
// … et on le lui redonne par son vrai chemin : par le lien node_modules du dossier de travail, ce chemin passe vite 260
// caractères sous Windows (le nom du projet y est deux fois), et le navigateur ne démarre plus (voir rendre.mjs du kit)
let cheminNavigateur = null;
try { const n = await ensureBrowser(); if (n?.path) cheminNavigateur = fs.realpathSync(n.path); } catch { /* Remotion cherchera seul */ }
const avecNavigateur = cheminNavigateur ? {browserExecutable: cheminNavigateur} : {};
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-assemblage-'));
try {
  const serveUrl = await bundle({entryPoint: path.join(dossier, 'src', 'index.ts'), rootDir: dossier, publicDir: path.join(dossier, 'public'), enableCaching: true, symlinkPublicDir: true, outDir,
    // l'assemblage du code de l'IA est gardé, comme au rendu par le relais (lib/gardien-rendu.mjs) : aucun loader qui ne
    // vienne du moteur, aucun fichier hors du dossier de travail, le cache de l'assemblage rangé dans le moteur
    webpackOverride: garderAssemblage({atelier: path.join(dossier, '..'), moteur: modules})});
  const comp = await selectComposition({serveUrl, id: composition, inputProps: props, ...avecNavigateur});
  const duree = comp.durationInFrames / comp.fps;
  // la composition doit être celle de la vidéo livrée : une autre durée, et l'export serait une autre vidéo
  if (dureeAttendue && Math.abs(duree - dureeAttendue) > 0.25) {
    console.error(`COMPOSITION : « ${composition} » dure ${duree.toFixed(2)} s, la vidéo livrée ${dureeAttendue.toFixed(2)} s.`);
    process.exit(3);
  }
  console.log(`Composition « ${composition} » : ${comp.width} × ${comp.height}, ${comp.durationInFrames} images, rendue à l'échelle ${echelle}`);
  const tmp = `${SORTIE}.part.mp4`;
  let dernier = -1;
  await renderMedia({
    composition: comp, serveUrl, codec: 'h264', outputLocation: tmp, inputProps: props, scale: echelle, crf: 15, colorSpace: 'bt709', muted: muet,
    imageFormat: 'jpeg', jpegQuality: 98, chromiumOptions: {gl: 'angle'}, overwrite: true, ...avecNavigateur,
    onProgress: ({renderedFrames}) => {
      if (renderedFrames !== dernier && (renderedFrames - dernier >= 10 || renderedFrames === comp.durationInFrames)) { dernier = renderedFrames; console.log(`Rendered ${renderedFrames}/${comp.durationInFrames}`); }
    },
  });
  fs.renameSync(tmp, SORTIE);
  console.log(`FINI ${Math.round(comp.width * echelle)} ${Math.round(comp.height * echelle)}`);
} catch (e) {
  // un refus du gardien se dit par sa phrase, sans la pile d'appels de l'assemblage
  const refus = new RegExp(REFUS_RENDU + ".*").exec(String(e?.message ?? e))?.[0];
  if (!refus) throw e;
  console.error(refus.trim());
  process.exitCode = 1;
} finally {
  fs.rmSync(outDir, {recursive: true, force: true});
}
