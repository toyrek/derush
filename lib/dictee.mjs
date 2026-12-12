import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ffmpeg, lireJson, effacer} from './outils.mjs';
import {etatMoteurs, lancerPython, MODELE_WHISPER} from './moteurs.mjs';
import {depuisJson} from './transcription.mjs';
import {texteDesMots} from './commun.mjs';
import {parakeetDisponible, transcrireLocal} from './perception-parole.mjs';

export async function dicter({audio, mime}, langue = 'fr') {
  const format = /^audio\/(webm|mp4|ogg)(?:;|$)/i.exec(String(mime))?.[1]?.toLowerCase();
  if (!format || typeof audio !== 'string' || !audio.length || audio.length > 5000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) throw new Error('Cet enregistrement est illisible ou trop long.');
  const parakeet = parakeetDisponible();
  if (!parakeet && !(await etatMoteurs()).whisper?.ok) throw new Error('Installe Whisper dans Réglages pour dicter sur cet ordinateur.');
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(),'derush-dictee-'));
  try {
    const source = path.join(dossier,'micro.'+format), wav = path.join(dossier,'voix.wav');
    fs.writeFileSync(source,Buffer.from(audio,'base64'));
    await ffmpeg(['-v','error','-protocol_whitelist','file,pipe','-f',{mp4:'mov',webm:'matroska',ogg:'ogg'}[format],'-i',source,'-t','90','-map','0:a:0','-ac','1','-ar','16000',wav]);
    let texte;
    if (parakeet) texte = (await transcrireLocal(wav,0,90)).map((x) => x.texte).join(' ');
    else {
      const fichier = path.join(dossier,'paroles.json');
      await lancerPython('transcrire.py',[wav,fichier,langue || 'fr',MODELE_WHISPER],() => {});
      texte = texteDesMots(depuisJson(lireJson(fichier),{vide:true}).mots.filter((w) => !w.ev)); // « j » + « 'ai » : « j'ai », pas « j 'ai »
    }
    if (!texte.trim()) throw new Error('Aucune parole entendue dans cette prise.');
    return {texte:texte.trim(),moteur:parakeet ? 'Parakeet' : 'Whisper'};
  } finally { await effacer(dossier); } // ne lève jamais : un dossier retenu un instant ne fait pas échouer la dictée
}
