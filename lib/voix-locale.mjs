// Les traitements facultatifs de la voix restent sur cet ordinateur.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT, RACINE_APP, PYTHON} from './moteurs.mjs';
import {fichierPasserelleBroadcast, pythonIsole, WINDOWS, envSansSecrets} from './plateforme.mjs';
import {ffmpeg, lancer} from './outils.mjs';

const moteurs = path.join(DOSSIER_SUPPORT, 'moteurs');
const maxine = path.join(moteurs, 'nvidia', 'afx-ampere', 'nv', 'bin');
const clearvoice = path.join(moteurs, 'clearvoice');
const pythonClear = pythonIsole(path.join(clearvoice, 'python'));
export const NOMS_VOIX = {auto: 'Automatique', maxine: 'NVIDIA Maxine', broadcast: 'NVIDIA Broadcast · Studio Voice', clearvoice: 'ClearerVoice', classique: 'Voix claire classique'};
let fichiersStudio = 0;
export const studioVoiceEnCours = () => fichiersStudio > 0;

function portBroadcast() {
  const f = fichierPasserelleBroadcast();
  try {
    const port = JSON.parse(Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'base64').toString('utf8')).port;
    return Number.isInteger(port) && port >= 18100 && port <= 18109 ? port : null;
  } catch { return null; }
}
export function moteursVoix() {
  return {
    maxine: WINDOWS && fs.existsSync(PYTHON) && ['NVAudioEffects.dll', 'models/denoiser_48k.trtpkg', 'models/dereverb_denoiser_48k.trtpkg'].every((f) => fs.existsSync(path.join(maxine, f))),
    broadcast: !!portBroadcast(),
    clearvoice: fs.existsSync(pythonClear) && fs.existsSync(path.join(clearvoice, 'checkpoints', 'MossFormer2_SE_48K', 'last_best_checkpoint.pt')),
    classique: true,
  };
}
let verification = null;
export async function moteursVoixPrets() {
  const etat = moteursVoix(), port = portBroadcast();
  if (!port) return etat;
  if (verification?.port !== port || Date.now() >= verification.fin) {
    verification = {port, fin: Date.now() + 5000, reponse: traiterBroadcast(null, null).then(() => true, () => false)};
  }
  return {...etat, broadcast: await verification.reponse};
}

// Le client MCP n'accepte qu'un port local et deux fichiers préparés par Dérush lui-même.
async function traiterBroadcast(entree, sortie) {
  const port = portBroadcast();
  if (!port) throw new Error('Active le serveur MCP dans les réglages de NVIDIA Broadcast.');
  const url = 'http://127.0.0.1:' + port + '/gateway';
  let session = null, id = 0, version = '2025-03-26';
  const envoyer = async (method, params, notification = false) => {
    const numero = ++id;
    const headers = {'Content-Type': 'application/json', Accept: 'application/json, text/event-stream'};
    if (method !== 'initialize') headers['MCP-Protocol-Version'] = version;
    if (session) headers['Mcp-Session-Id'] = session;
    const r = await fetch(url, {method: 'POST', headers, redirect: 'error', signal: AbortSignal.timeout(entree ? 45000 : 1500),
      body: JSON.stringify({jsonrpc: '2.0', ...(notification ? {} : {id: numero}), method, params})});
    if (!r.ok) throw new Error('Passerelle NVIDIA Broadcast indisponible (' + r.status + ').');
    session = r.headers.get('mcp-session-id') || session;
    if (notification) { await r.body?.cancel(); return; }
    const texte = await r.text();
    const messages = r.headers.get('content-type')?.includes('text/event-stream')
      ? texte.split(/\r?\n\r?\n/).map((bloc) => bloc.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n')).filter(Boolean).map((s) => JSON.parse(s))
      : [JSON.parse(texte)];
    const rep = messages.find((m) => m.id === numero);
    if (!rep?.result || rep.error) throw new Error(rep?.error?.message || 'Réponse de Broadcast illisible.');
    return rep.result;
  };
  const outil = async (name, args) => {
    const r = await envoyer('tools/call', {name, arguments: {_version: 1, ...args}});
    const texte = r.content?.find((x) => x.type === 'text')?.text;
    if (r.isError) throw new Error((texte || 'Broadcast a refusé le traitement.').slice(0, 400));
    return r.structuredContent ?? JSON.parse(texte || '{}');
  };
  let travail = null, termine = false;
  try {
    const serveur = await envoyer('initialize', {protocolVersion: '2025-03-26', capabilities: {}, clientInfo: {name: 'derush', version: '1'}});
    if (serveur.serverInfo?.name?.toLowerCase() !== 'nvidia-broadcast') throw new Error('La passerelle locale ne répond pas au nom de NVIDIA Broadcast.');
    version = serveur.protocolVersion;
    await envoyer('notifications/initialized', {}, true);
    if (!entree) return;
    travail = await outil('submit_file_processing', {inputPath: entree, outputPath: sortie, effects: [{effectId: 'studio_voice'}]});
    if (!travail.id || !travail.batchId) throw new Error('Broadcast n’a pas accepté ce fichier.');
    const fin = Date.now() + 2 * 3600000;
    let b = await outil('wait_for_processing_update', {batchId: travail.batchId});
    while (['queued', 'in_progress'].includes(b.status) && Date.now() < fin) {
      b = await outil('wait_for_processing_update', {batchId: travail.batchId, cursor: b.cursor, timeoutMs: 20000});
    }
    termine = ['completed', 'failed', 'mixed', 'cancelled'].includes(b.status);
    if (['paused_by_user', 'cancelled'].includes(b.status)) {
      const e = new Error(b.status === 'cancelled' ? 'Traitement annulé dans NVIDIA Broadcast.' : 'La file de fichiers est en pause dans NVIDIA Broadcast.');
      e.code = 'STUDIO_ARRETE';
      throw e;
    }
    const j = await outil('get_file_processing_jobs', {jobId: travail.id});
    const detail = j.job ?? j.jobs?.find((item) => item.id === travail.id) ?? j;
    if (b.status !== 'completed' || detail.status !== 'completed' || detail.skippedEffects?.length || !fs.existsSync(sortie)) {
      throw new Error(detail.errorMessage || 'Studio Voice n’a pas été appliqué (' + b.status + ').');
    }
  } finally {
    if (travail?.id && !termine) await outil('control_file_processing_jobs', {action: 'cancel', jobIds: [travail.id]}).catch(() => {});
    if (session) await fetch(url, {method: 'DELETE', redirect: 'error', headers: {'Mcp-Session-Id': session, 'MCP-Protocol-Version': version}, signal: AbortSignal.timeout(2000)}).catch(() => {});
  }
}

export async function nettoyerLocal(nom, brut, dossier, force, echo) {
  const mono = path.join(dossier, 'entree-locale.wav'), sortie = path.join(dossier, nom + '.wav');
  await ffmpeg(['-y', '-i', brut, '-ac', '1', '-ar', '48000', '-c:a', nom === 'broadcast' ? 'pcm_s16le' : 'pcm_f32le', mono]);
  if (nom === 'broadcast') {
    const {enregistrementEnCours} = await import('./enregistrement.mjs');
    if (enregistrementEnCours()) throw new Error('Une prise de voix est en cours.');
    fichiersStudio++;
    try { await traiterBroadcast(mono, sortie); } finally { fichiersStudio--; }
  }
  else {
    const args = [path.join(RACINE_APP, 'outils', 'voix-rtx.py'), nom, nom === 'maxine' ? maxine : clearvoice, mono, sortie, '--force', force, ...(echo ? ['--echo'] : [])];
    await lancer(nom === 'maxine' ? PYTHON : pythonClear, args, {dureeMax: 2 * 3600000, env: {...envSansSecrets(), HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', PYTHONIOENCODING: 'utf-8'}});
  }
  if (!fs.statSync(sortie).isFile() || fs.statSync(sortie).size < 45) throw new Error('Le moteur local a rendu un son vide.');
  return sortie;
}

export async function isolerPersonne(entree, sortie, {x, y, debut, duree}) {
  if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) || !Number.isFinite(debut) || debut < 0 || !Number.isFinite(duree) || duree < 0.25 || duree > 30) throw new Error('Choisis un point du visage entre 0 et 1 et un passage de 0,25 à 30 secondes.');
  if (!/\.(wav|flac)$/i.test(sortie)) throw new Error('La voix s’écrit en WAV ou en FLAC.');
  if (!fs.existsSync(pythonClear) || !fs.existsSync(path.join(clearvoice, 'checkpoints', 'AV_MossFormer2_TSE_16K', 'last_best_checkpoint.pt'))) throw new Error('Le moteur audiovisuel de ClearerVoice est absent.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-personne-'));
  const cible = path.resolve(sortie), partiel = cible + '.' + randomUUID() + path.extname(sortie);
  try {
    if (fs.existsSync(cible) && fs.realpathSync(cible) === fs.realpathSync(entree)) throw new Error('Choisis une autre sortie pour garder le rush original.');
    const video = path.join(tmp, 'plan.mp4'), audio = path.join(tmp, 'son.wav'), voix = path.join(tmp, 'voix.wav');
    const args = ['-ss', String(debut), '-i', path.resolve(entree), '-t', String(duree)];
    await ffmpeg([...args, '-map', '0:v:0', '-an', '-vf', 'fps=25,scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', video]);
    await ffmpeg([...args, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_f32le', audio]);
    await lancer(pythonClear, [path.join(RACINE_APP, 'outils', 'voix-visible.py'), clearvoice, video, audio, voix, String(x), String(y)], {dureeMax: 600000, env: {...envSansSecrets(), HF_HUB_OFFLINE: '1'}});
    fs.mkdirSync(path.dirname(cible), {recursive: true});
    await ffmpeg(['-i', voix, '-c:a', /\.wav$/i.test(cible) ? 'pcm_s24le' : 'flac', partiel]);
    fs.renameSync(partiel, cible);
    return {sortie: cible, moteur: 'ClearerVoice · AV-MossFormer2', debut, duree_demandee: duree};
  } finally { fs.rmSync(tmp, {recursive: true, force: true}); fs.rmSync(partiel, {force: true}); }
}
