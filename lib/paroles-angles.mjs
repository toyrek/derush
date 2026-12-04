import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {lancer, FFMPEG, ecrireJson} from './outils.mjs';
import {trouver} from './plateforme.mjs';
import {PYTHON,RACINE_APP} from './moteurs.mjs';
export async function analyserParolesAngles(parametres) {
  const python=fs.existsSync(PYTHON)?PYTHON:trouver('python')??trouver('python3');
  if(!python)throw new Error('Installe le moteur de transcription pour analyser le son localement.');
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-reperes-'));
  try {const fichier=path.join(d,'demande.json');ecrireJson(fichier,parametres);
    const r=await lancer(python,['-B',path.join(RACINE_APP,'outils','paroles-et-angles.py'),FFMPEG,fichier],{dureeMax:600000});
    return JSON.parse(r.out);
  }finally{fs.rmSync(d,{recursive:true,force:true});}
}
