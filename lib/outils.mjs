// Dérush — lancement de FFmpeg / FFprobe, file d'attente des tâches, petits utilitaires fichiers.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {preparerLancement, POLICES_SYSTEME, MAC} from './plateforme.mjs';

export const FFMPEG = process.env.DERUSH_FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.DERUSH_FFPROBE || 'ffprobe';

// Police pour les textes incrustés par FFmpeg (vignettes, storyboard). Le chemin peut contenir n'importe quel signe :
// il est mis dans un filtre par cheminFiltre (lib/couleurs.mjs), qui échappe « : », « ' », « , »…
const POLICES = [
  process.env.DERUSH_POLICE,
  ...POLICES_SYSTEME.normale,
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/Library/Fonts/Arial.ttf',
  '/System/Library/Fonts/Helvetica.ttc',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/TTF/DejaVuSans.ttf',
  'C:/Windows/Fonts/arial.ttf',
];
const POLICES_GRAS = [
  process.env.DERUSH_POLICE_GRAS,
  ...POLICES_SYSTEME.grasse,
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  '/Library/Fonts/Arial Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
];
export const POLICE = POLICES.find((p) => p && fs.existsSync(p)) ?? null;
export const POLICE_GRAS = POLICES_GRAS.find((p) => p && fs.existsSync(p)) ?? POLICE;

/** Les programmes en cours (FFmpeg, Whisper…) : arrêtés avec Dérush, pour ne rien laisser tourner derrière lui. */
const ENFANTS = new Set();
export function arreterEnfants() {
  for (const p of ENFANTS) { try { p.kill('SIGTERM'); } catch { /* déjà fini */ } }
  ENFANTS.clear();
}

/**
 * Lance une commande et attend sa fin. Rejette avec la fin de la sortie d'erreur si le code de retour n'est pas 0.
 * surStdout / surStderr reçoivent la sortie au fil de l'eau (utile pour les longs traitements).
 * silenceMax arrête un programme qui ne dit plus rien ; dureeMax borne sa durée totale (pour un programme qui
 * travaille sans rien dire, comme un téléchargement de Git : le silence n'y veut pas dire « bloqué »).
 */
export function lancer(cmd, args, {surStdout, surStderr, cwd, env, silenceMax = 0, dureeMax = 0, signal} = {}) {
  return new Promise((ok, ko) => {
    signal?.throwIfAborted();
    const l = preparerLancement(cmd, args, {stdio: ['ignore', 'pipe', 'pipe'], cwd, env: env ?? process.env, windowsHide: true});
    const p = spawn(l.cmd, l.args, l.options);
    if (signal) {
      const annuler = () => p.kill('SIGKILL');
      signal.addEventListener('abort', annuler, {once:true});
      p.once('close', () => signal.removeEventListener('abort', annuler));
    }
    ENFANTS.add(p);
    p.once('close', () => ENFANTS.delete(p));
    p.once('error', () => ENFANTS.delete(p));
    const morceaux = [];
    let err = '';
    // garde-fou : un programme qui ne dit plus rien pendant silenceMax ms est considéré comme bloqué
    let bloque = false;
    let minuteur = null;
    const reveil = () => {
      if (!silenceMax) return;
      clearTimeout(minuteur);
      minuteur = setTimeout(() => { bloque = true; p.kill('SIGKILL'); }, silenceMax);
    };
    reveil();
    let tropLong = false;
    const limite = dureeMax ? setTimeout(() => { tropLong = true; p.kill('SIGKILL'); }, dureeMax) : null;
    p.stdout.on('data', (d) => { reveil(); if (surStdout) surStdout(d); else morceaux.push(d); });
    p.stderr.on('data', (d) => {
      reveil();
      const s = d.toString();
      surStderr?.(s);
      err += s;
      if (err.length > 400000) err = err.slice(-200000);
    });
    p.on('error', (e) => { clearTimeout(minuteur); clearTimeout(limite); ko(new Error(`Impossible de lancer ${cmd} : ${e.message}`)); });
    p.on('close', (code) => {
      clearTimeout(minuteur);
      clearTimeout(limite);
      if (tropLong) return ko(new Error(`${path.basename(cmd)} a mis plus de ${dureeMax >= 60000 ? `${Math.round(dureeMax / 60000)} min` : `${Math.round(dureeMax / 1000)} s`} : arrêté.`));
      if (bloque) return ko(new Error(`${path.basename(cmd)} ne répondait plus depuis ${Math.round(silenceMax / 1000)} s : arrêté.`));
      if (code === 0) ok({out: Buffer.concat(morceaux), err});
      else ko(new Error(`${path.basename(cmd)} a échoué (code ${code}) : ${err.trim().split('\n').slice(-6).join(' | ')}`));
    });
  });
}

/** FFmpeg avec suivi de progression (0 → 1) calculé sur la durée attendue. */
export function ffmpeg(args, {duree = 0, prog, surStderr, silenceMax = 0} = {}) {
  let tampon = '';
  return lancer(FFMPEG, ['-hide_banner', '-nostats', '-progress', 'pipe:1', ...args], {
    surStderr,
    silenceMax,
    surStdout: (d) => {
      tampon += d.toString();
      const lignes = tampon.split('\n');
      tampon = lignes.pop();
      for (const l of lignes) {
        const m = /^out_time_us=(\d+)/.exec(l);
        if (m && duree > 0 && prog) prog(Math.min(0.999, Number(m[1]) / 1e6 / duree));
      }
    },
  });
}

// ——— l'encodage H.264 sur la carte NVIDIA (NVENC) ———
let NVENC = null;
/**
 * La carte NVIDIA sait-elle encoder ici ? Un vrai essai, une fois par lancement, avec exactement les réglages de
 * argsNvenc (la liste des encodeurs de FFmpeg ne suffit pas : h264_nvenc y est même sans carte NVIDIA ; une carte trop
 * ancienne refuse une option comme l'AQ temporelle, et un pilote trop vieux pour ce FFmpeg refuse tout). Jamais sur un
 * Mac (VideoToolbox, lib/medias.mjs). DERUSH_SANS_NVENC=1 : le processeur seul.
 */
export async function nvenc() {
  if (NVENC !== null) return NVENC;
  if (MAC || process.env.DERUSH_SANS_NVENC === '1') return (NVENC = false);
  try {
    await lancer(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x144:r=10:d=0.3', '-pix_fmt', 'yuv420p', ...argsNvenc({crf: 16}), '-f', 'null', '-'], {dureeMax: 20000});
    NVENC = true;
  } catch {
    NVENC = false;
  }
  return NVENC;
}
/**
 * Les tailles qu'accepte NVENC en H.264 : 4096 de côté au plus, 146 × 50 au moins (en dessous, il refuse l'image :
 * « Invalid argument ») ; ailleurs, libx264. Une taille inconnue (0) est supposée bonne : ffmpegH264 repasse alors à
 * libx264 si NVENC refuse.
 */
const NVENC_MAX = 4096;
const tailleNvenc = (largeur = 0, hauteur = 0) => Math.max(largeur, hauteur) <= NVENC_MAX && (!largeur || largeur >= 146) && (!hauteur || hauteur >= 50);

/**
 * Les réglages H.264 de NVENC qui valent libx264 à `crf` : la même qualité mesurée (VMAF) avec cq = crf + 4 (1er déc.
 * 2026, RTX 3090 Ti, une vidéo finie en 1080 × 1920 et en 4K : VMAF 99,90 contre 99,85 pour libx264 slow crf 15, un
 * fichier 24 % plus gros, quatre fois plus vite en 4K). p5 : p7 n'y gagne rien de visible et va trois fois moins vite.
 * `gop` : une image clé toutes les `gop` images ; `sansB` : sans images B (un aperçu où l'on se place à l'image près).
 */
export function argsNvenc({crf = 16, gop = null, sansB = false} = {}) {
  return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-tune', 'hq', '-rc', 'vbr', '-cq', String(Math.min(51, Math.round(crf) + 4)), '-b:v', '0',
    '-spatial-aq', '1', '-temporal-aq', '1', '-rc-lookahead', '20', ...(sansB ? ['-bf', '0'] : ['-bf', '3', '-b_ref_mode', 'middle']),
    ...(gop ? ['-g', String(gop)] : []), '-profile:v', 'high'];
}

/** Les réglages H.264 : NVENC si la carte NVIDIA le peut (et que l'image n'est pas trop grande), sinon libx264. */
export async function encodageH264({crf = 16, preset = 'medium', gop = null, sansB = false, largeur = 0, hauteur = 0} = {}) {
  if (tailleNvenc(largeur, hauteur) && await nvenc()) return argsNvenc({crf, gop, sansB});
  return ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), ...(gop ? ['-g', String(gop)] : []), ...(sansB ? ['-bf', '0'] : [])];
}

/**
 * FFmpeg qui encode en H.264 : `construire(encodage)` rend la commande avec les réglages donnés. Sur la carte NVIDIA
 * d'abord ; si NVENC échoue en route (la carte occupée par trop d'encodages, un format qu'il refuse), la même commande
 * repart avec libx264, une fois.
 */
export async function ffmpegH264(construire, {crf = 16, preset = 'medium', gop = null, sansB = false, largeur = 0, hauteur = 0, ...opts} = {}) {
  const x264 = ['-c:v', 'libx264', '-preset', preset, '-crf', String(crf), ...(gop ? ['-g', String(gop)] : []), ...(sansB ? ['-bf', '0'] : [])];
  if (tailleNvenc(largeur, hauteur) && await nvenc()) {
    try {
      return await ffmpeg(construire(argsNvenc({crf, gop, sansB})), opts);
    } catch (e) {
      if (/ne répondait plus|annul/i.test(e.message)) throw e;
    }
  }
  return ffmpeg(construire(x264), opts);
}

/** Une commande est-elle disponible dans le PATH ? */
export async function existe(cmd) {
  try {
    await lancer(cmd, ['-h']);
    return true;
  } catch (e) {
    return !/Impossible de lancer/.test(e.message);
  }
}

/** Écrit un JSON sans risque de fichier à moitié écrit (écriture puis renommage). */
export function ecrireJson(fichier, data, indent = 1) {
  fs.mkdirSync(path.dirname(fichier), {recursive: true});
  const tmp = `${fichier}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, indent));
  fs.renameSync(tmp, fichier);
}

export function lireJson(fichier, defaut = null) {
  try {
    return JSON.parse(fs.readFileSync(fichier, 'utf8'));
  } catch {
    return defaut;
  }
}

/** Taille lisible : « 12,4 Mo ». */
export function tailleLisible(o) {
  if (!Number.isFinite(o)) return '—';
  const u = ['o', 'Ko', 'Mo', 'Go', 'To'];
  let i = 0;
  while (o >= 1000 && i < u.length - 1) { o /= 1000; i++; }
  return `${(Math.round(o * 10) / 10).toLocaleString('fr-FR')} ${u[i]}`;
}

/** Taille totale d'un dossier. */
export function tailleDossier(d) {
  let t = 0;
  for (const e of fs.readdirSync(d, {withFileTypes: true})) {
    const p = path.join(d, e.name);
    t += e.isDirectory() ? tailleDossier(p) : fs.statSync(p).size;
  }
  return t;
}

/**
 * File d'attente : une tâche à la fois (les traitements vidéo prennent déjà tous les cœurs).
 * Chaque tâche reçoit une fonction prog(0..1) pour signaler son avancement.
 * Une tâche « prioritaire » passe devant celles qui attendent (jamais devant celle qui tourne).
 */
export class FileDAttente {
  constructor() {
    this.attente = [];
    this.enCours = null;
    this.recents = [];
    this.n = 0;
    this.ecouteurs = new Set();
  }

  ajouter(nom, fn, meta = {}) {
    const t = {id: ++this.n, nom, etat: 'attente', progression: 0, meta, fn};
    if (meta.prioritaire) {
      // devant les tâches ordinaires, derrière les autres prioritaires déjà là
      const k = this.attente.findIndex((x) => !x.meta?.prioritaire);
      this.attente.splice(k < 0 ? this.attente.length : k, 0, t);
    } else this.attente.push(t);
    this.suivante();
    return t;
  }

  async suivante() {
    if (this.enCours || !this.attente.length) return;
    const t = (this.enCours = this.attente.shift());
    t.etat = 'en cours';
    t.debut = Date.now();
    try {
      t.resultat = await t.fn((p) => { t.progression = p; });
      t.etat = 'fini';
      t.progression = 1;
    } catch (e) {
      t.etat = 'erreur';
      t.erreur = e.message;
      console.error(`[${t.nom}]`, e.message);
    }
    t.fin = Date.now();
    this.recents.unshift(t);
    this.recents.length = Math.min(this.recents.length, 30);
    this.enCours = null;
    for (const f of this.ecouteurs) f(t);
    this.suivante();
  }

  /** Attend que la file soit vide (pour la ligne de commande). */
  vide() {
    return new Promise((ok) => {
      const verif = () => (!this.enCours && !this.attente.length ? ok() : setTimeout(verif, 200));
      verif();
    });
  }

  etat() {
    const vue = (t) => ({id: t.id, nom: t.nom, etat: t.etat, progression: Math.round(t.progression * 1000) / 1000, erreur: t.erreur, meta: t.meta, resultat: t.etat === 'fini' ? t.resultat : undefined, duree_s: t.fin ? Math.round((t.fin - t.debut) / 100) / 10 : undefined});
    return {en_cours: this.enCours ? vue(this.enCours) : null, attente: this.attente.map(vue), recents: this.recents.map(vue)};
  }
}
