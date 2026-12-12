import fs from 'node:fs';
import path from 'node:path';
import {Config} from '@remotion/cli/config';

// Les plans du pack sont visibles dans public/ (liens vers ../plans).
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
// Les effets d'optique (flou de zoom, filé, décalage des couleurs) passent par WebGL.
Config.setChromiumOpenGlRenderer('angle');
// Le navigateur de rendu, par son vrai chemin (pour « npx remotion … » lancé depuis ce dossier ; rendre.mjs et images.mjs
// font de même) : par le lien node_modules du kit, son chemin passe vite 260 caractères sous Windows (le nom du projet y
// est deux fois), et il ne démarre plus (« Failed to launch the browser process… ENOENT »). Le vrai dossier du moteur de
// Dérush, lui, est court. Introuvable : rien n'est imposé, Remotion cherche comme avant.
try {
  const base = fs.realpathSync(path.join(process.cwd(), 'node_modules', '.remotion', 'chrome-headless-shell'));
  const trouves: string[] = [];
  const voir = (d: string, reste: number) => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (reste > 0) voir(f, reste - 1); } else if (/^chrome-headless-shell(\.exe)?$/.test(e.name)) trouves.push(f);
    }
  };
  voir(base, 3);
  const age = (f: string) => fs.statSync(f).mtimeMs;
  const navigateur = trouves.sort((x, y) => age(y) - age(x))[0];
  if (navigateur) Config.setBrowserExecutable(navigateur);
} catch { /* Remotion cherchera seul */ }
