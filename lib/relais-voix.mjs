// Le bac à sable décode lui-même le rush. Seul du PCM brut traverse le relais, sous un nom à usage unique.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {randomUUID} from 'node:crypto';
import {ffmpeg, renommer, effacer} from './outils.mjs';
import {voixClaire, FORCES} from './son.mjs';
import {NOMS_VOIX} from './voix-locale.mjs';

const base = (racine, id) => path.join(racine, '.derush-voix-' + id);

export async function envoyerVoix(entree, sortie, options, demander) {
  const racine = process.env.DERUSH_RELAIS_ATELIER || process.cwd();
  const id = randomUUID(), prefixe = base(racine, id);
  const format = path.extname(sortie).slice(1).toLowerCase();
  if (!['wav', 'flac'].includes(format)) throw new Error('Choisis une sortie WAV ou FLAC.');
  if (fs.existsSync(sortie) && fs.realpathSync(sortie) === fs.realpathSync(entree)) throw new Error('Choisis une autre sortie pour garder le son original.');
  const pcm = prefixe + '.pcm', rendu = prefixe + '.' + format;
  try {
    await ffmpeg(['-n', ...(options.debut != null ? ['-ss', String(options.debut)] : []), '-i', path.resolve(entree),
      ...(options.duree != null ? ['-t', String(options.duree)] : []), '-map', '0:a:0', '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_f32le', '-f', 'f32le', pcm]);
    const r = await demander('voix', {id, format, force: options.force, moteur: options.moteur, echo: options.echo}, 'DERUSH-VOIX');
    if (!r.ok) throw new Error(r.message);
    fs.mkdirSync(path.dirname(path.resolve(sortie)), {recursive: true});
    const voisin = path.resolve(sortie) + '.' + id + '.tmp';
    // Le renommage insiste quand le système retient un instant le fichier ; le ménage, lui, ne lève jamais d'erreur :
    // un fichier provisoire resté pris ne doit pas faire passer pour raté un son bien rendu.
    try { await fs.promises.copyFile(rendu, voisin, fs.constants.COPYFILE_EXCL); renommer(voisin, sortie); }
    catch (e) { await effacer(voisin); throw e; }
    return {...r.mesures, sortie};
  } finally { await effacer(pcm); await effacer(rendu); }
}

export async function traiterVoixRelais(racine, j, annule = () => false) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(j?.id) || !['wav', 'flac'].includes(j.format) ||
      (j.force !== 'auto' && !Object.hasOwn(FORCES, j.force)) || (j.moteur !== undefined && !Object.hasOwn(NOMS_VOIX, j.moteur)) ||
      typeof j.echo !== 'boolean') throw new Error('Demande de voix illisible.');
  const prefixe = base(racine, j.id), pcm = prefixe + '.pcm', cible = prefixe + '.' + j.format;
  const verifierRacine = () => { if (fs.realpathSync(racine) !== racine) throw new Error('Le dossier de travail a changé.'); };
  verifierRacine();
  const st = fs.lstatSync(pcm);
  if (!st.isFile() || st.nlink !== 1 || fs.realpathSync(pcm) !== pcm || !st.size || st.size % 8 || st.size > 8 * 1024 ** 3) throw new Error('Le son préparé dans le dossier de travail est illisible.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-relais-voix-'));
  try {
    const entree = path.join(tmp, 'entree.pcm'), wav = path.join(tmp, 'entree.wav'), sortie = path.join(tmp, 'voix.' + j.format);
    const fd = await fs.promises.open(pcm, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    try {
      const ouvert = await fd.stat();
      if (ouvert.ino !== st.ino || ouvert.dev !== st.dev || ouvert.nlink !== 1 || ouvert.size !== st.size) throw new Error('Le son a changé.');
      await pipeline(fd.createReadStream({end: st.size - 1, autoClose: true}), fs.createWriteStream(entree, {flags: 'wx'}));
    } finally { await fd.close(); }
    await ffmpeg(['-n', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', entree, '-c:a', 'pcm_f32le', wav]);
    if (annule()) throw new Error('Travail arrêté.');
    const {sortie: ignore, ...mesures} = await voixClaire(wav, sortie, {force: j.force, moteur: j.moteur, echo: j.echo});
    if (annule()) throw new Error('Travail arrêté.');
    verifierRacine();
    await fs.promises.copyFile(sortie, cible, fs.constants.COPYFILE_EXCL);
    return mesures;
  } finally { await effacer(tmp); }
}
