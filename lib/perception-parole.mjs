// Les mots sont cherchés dans une transcription locale, indépendante du modèle qui décrit les images.
import fs from 'node:fs';
import path from 'node:path';
import {DOSSIER_SUPPORT, RACINE_APP} from './moteurs.mjs';
import {pythonIsole, envSansSecrets} from './plateforme.mjs';
import {lancer, FFMPEG} from './outils.mjs';

const racine = path.join(DOSSIER_SUPPORT, 'moteurs');
const modele = path.join(racine, 'parakeet');
const python = pythonIsole(path.join(racine, 'clearvoice', 'python'));
export const parakeetDisponible = () => fs.existsSync(python) && ['encoder-model.int8.onnx', 'decoder_joint-model.int8.onnx', 'vocab.txt', 'nemo128.onnx'].every((f) => fs.existsSync(path.join(modele, f)));

export async function transcrireLocal(fichier, de, duree) {
  const {out} = await lancer(python, [path.join(RACINE_APP, 'outils', 'parakeet-local.py'), modele, fichier,
    '--ffmpeg', FFMPEG, '--debut', String(de), '--limite', String(duree)], {dureeMax: 600000,
    env: {...envSansSecrets(), HF_HUB_OFFLINE: '1', PYTHONIOENCODING: 'utf-8'}});
  return JSON.parse(out);
}
