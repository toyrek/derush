// Dérush — transcription mot à mot : Whisper sur le Mac, import de fichiers existants, ElevenLabs Scribe en option.
// Format interne (cache .derush/medias/<id>/mots.json) : {t, d, f, loc?, p?, ev?} — d et f en secondes dans le fichier source.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {ffmpeg, ecrireJson, lireJson} from './outils.mjs';
import {etatMoteurs, lancerPython, MODELE_WHISPER, DOSSIER_SUPPORT, etatAlignement} from './moteurs.mjs';
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {chargerCle} from "./elevenlabs.mjs";
import {arrondi,motsAvecTemps} from './commun.mjs';

function normaliser(mots) {
  return mots
    .filter((w) => w.t && Number.isFinite(w.d) && Number.isFinite(w.f))
    .map((w) => ({...w, d: arrondi(w.d, 3), f: arrondi(Math.max(w.f, w.d), 3)}))
    .sort((a, b) => a.d - b.d);
}

/** Répartit les mots d'une phrase sur sa durée, au prorata de leur longueur (quand on n'a pas l'horodatage mot à mot). */
function repartir(texte, debut, fin, loc) {
  const mots = String(texte).trim().split(/\s+/).filter(Boolean);
  const total = mots.reduce((s, w) => s + w.length + 1, 0);
  let t = debut;
  return mots.map((w) => {
    const d = ((w.length + 1) / total) * (fin - debut);
    const r = {t: w, d: t, f: t + d, ...(loc != null ? {loc: String(loc)} : {})};
    t += d;
    return r;
  });
}

/**
 * JSON d'ElevenLabs, Whisper, faster-whisper, WhisperX, whisper.cpp, transformers.js (ou JSONL de segments).
 * vide : un résultat bien lu mais sans aucun mot (une musique, un rush sans parole) est une transcription vide, pas une
 * erreur. Seulement pour ce que nos moteurs viennent d'écrire : un fichier importé sans mot reste une erreur.
 */
export function depuisJson(d, {vide = false} = {}) {
  const mots = [];
  let approx = false;
  const ajouter = (t, s, e, loc, p, ev) => {
    t = String(t ?? '').trim();
    if (!t || !Number.isFinite(Number(s)) || !Number.isFinite(Number(e))) return;
    mots.push({t, d: Number(s), f: Number(e), ...(loc != null ? {loc: String(loc)} : {}), ...(p != null && Number.isFinite(Number(p)) ? {p: arrondi(Number(p), 3)} : {}), ...(ev ? {ev: true} : {})});
  };
  const mot = (w, loc) => ajouter(
    w.text ?? w.word ?? w.w,
    w.start ?? w.s ?? (w.offsets ? w.offsets.from / 1000 : undefined),
    w.end ?? w.e ?? (w.offsets ? w.offsets.to / 1000 : undefined),
    w.speaker_id ?? w.speakerId ?? w.speaker ?? loc,
    w.probability ?? w.p ?? w.confidence ?? w.score,
    w.type === 'audio_event',
  );
  const segments = Array.isArray(d) ? d : (d?.segments ?? d?.transcription ?? d?.chunks ?? null);
  // une entrée vide (null) dans un fichier importé est passée : elle arrêtait toute la lecture (« Cannot read properties of null »)
  const objet = (x) => !!x && typeof x === 'object';
  if (Array.isArray(d?.words)) {
    for (const w of d.words) if (objet(w) && (!w.type || w.type === 'word' || w.type === 'audio_event')) mot(w);
  } else if (Array.isArray(segments)) {
    for (const s of segments) {
      if (!objet(s)) continue;
      if (Array.isArray(s.words) && s.words.length) for (const w of s.words) { if (objet(w)) mot(w, s.speaker); }
      else if (s.offsets && s.text != null) ajouter(s.text, s.offsets.from / 1000, s.offsets.to / 1000);
      else if (Array.isArray(s.timestamp) && s.text != null) ajouter(s.text, s.timestamp[0], s.timestamp[1]);
      else if (s.text != null && (s.start ?? s.s) != null) {
        approx = true;
        mots.push(...repartir(s.text, Number(s.start ?? s.s), Number(s.end ?? s.e), s.speaker));
      }
    }
  }
  const lu = Array.isArray(d?.words) || Array.isArray(segments);
  if (!mots.length && !(vide && lu)) throw new Error('Aucun mot horodaté dans ce fichier. Formats lus : ElevenLabs, Whisper, WhisperX, whisper.cpp, SRT, VTT.');
  return {mots: normaliser(mots), approx, langue: d?.language_code ?? d?.languageCode ?? d?.language ?? null};
}

const lireHorodatage = (x) => {
  const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(x);
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN;
};

/** Sous-titres SRT ou VTT : horodatage par phrase, réparti ensuite mot à mot (approximatif). */
export function depuisSousTitres(txt) {
  const mots = [];
  for (const bloc of txt.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lignes = bloc.split('\n').map((l) => l.trim()).filter(Boolean);
    const i = lignes.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, z] = lignes[i].split('-->').map((x) => lireHorodatage(x.trim().split(/\s+/)[0]));
    const texte = lignes.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\{[^}]+\}/g, '').trim();
    if (Number.isFinite(a) && Number.isFinite(z) && z > a && texte) mots.push(...repartir(texte, a, z));
  }
  if (!mots.length) throw new Error('Aucun sous-titre lisible dans ce fichier.');
  return {mots: normaliser(mots), approx: true, langue: null};
}

/** Lit un fichier de transcription quel que soit son format. */
export function lireFichierTranscription(nom, texte) {
  const brut = String(texte).replace(/^﻿/, '');
  const debut = brut.trimStart();
  if (/\.(srt|vtt)$/i.test(nom) || debut.startsWith('WEBVTT') || (!/^[[{]/.test(debut) && /-->/.test(brut.slice(0, 3000)))) return depuisSousTitres(brut);
  let d;
  try {
    d = JSON.parse(brut);
  } catch {
    try {
      d = brut.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
    } catch {
      throw new Error('Fichier illisible : ni JSON, ni JSONL, ni SRT, ni VTT.');
    }
  }
  return depuisJson(d);
}

export function enregistrer(P, m, res, moteur) {
  const D = P.dossierMedia(m.id);
  const cree = new Date().toISOString();
  ecrireJson(path.join(D, 'mots.json'), {moteur, langue: res.langue, approx: res.approx, cree_le: cree, mots: res.mots}, 0);
  m.transcription = {moteur, mots: res.mots.length, langue: res.langue, approx: !!res.approx, cree_le: cree};
  P.sauver();
  return m.transcription;
}

export const lireMots = (P, m) => motsAvecTemps(lireJson(path.join(P.cache, 'medias', m.id, 'mots.json'))?.mots);

// Vérifier une proposition ne demande pas de recréer tous les mots de chaque
// interview en mémoire. Une correction de même longueur doit aussi se voir.
export function empreinteMots(P, m) {
  try {
    return createHash('sha256').update(fs.readFileSync(path.join(P.cache, 'medias', m.id, 'mots.json'))).digest('hex');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new Error('Impossible de vérifier une transcription. Rouvre le projet puis réessaie.');
  }
}

/**
 * Recale les mots sur la voix (outils/recaler.py, Qwen3-ForcedAligner), si le moteur est installé : le début et la fin de
 * chaque mot, dans le même ordre ; le texte ne change pas. Rend {mots, recales} ou null (pas installé, langue que le
 * modèle ne connaît pas, échec : la transcription garde ses temps, rien n'est perdu).
 */
export async function recalerMots(fichier, res, D, prog = () => {}) {
  if (!etatAlignement().pret || !res?.mots?.length) return null;
  const entree = path.join(D, 'recalage-entree.json');
  const sortie = path.join(D, 'recalage.json');
  try {
    ecrireJson(entree, {langue: res.langue, mots: res.mots}, 0);
    await lancerPython('recaler.py', [fichier, entree, sortie, res.langue || ''], prog);
    const r = lireJson(sortie);
    if (!r?.ok || !Array.isArray(r.mots) || r.mots.length !== res.mots.length) return null;
    return {mots: res.mots.map((w, k) => ({...w, d: r.mots[k].d, f: r.mots[k].f})), recales: r.recales};
  } catch {
    return null;
  } finally {
    fs.rmSync(entree, {force: true});
    fs.rmSync(sortie, {force: true});
  }
}

/** Recale les mots d'un rush déjà transcrit (le moteur vient d'être installé). Rend true si quelque chose a changé. */
export async function recalerMedia(P, m, prog = () => {}) {
  const D = P.dossierMedia(m.id);
  const j = lireJson(path.join(D, 'mots.json'));
  if (!j?.mots?.length || m.transcription?.recale) return false;
  const r = await recalerMots(m.chemin, {mots: j.mots, langue: j.langue}, D, prog);
  if (!r) return false;
  const t = enregistrer(P, m, {mots: r.mots, langue: j.langue, approx: j.approx}, `${String(j.moteur ?? 'transcription').replace(/ · mots recalés$/, '')} · mots recalés`);
  t.recale = true;
  P.sauver();
  return true;
}

// ——— Moteurs ———

let SDK;
async function sdkElevenLabs() {
  if (SDK == null) {
    try {
      SDK = await import("@elevenlabs/elevenlabs-js");
    } catch {
      // sinon, le module installé dans le dossier de Dérush au branchement (il survit aux mises à jour de l'app)
      try {
        const m = await import(pathToFileURL(createRequire(path.join(DOSSIER_SUPPORT, "package.json")).resolve("@elevenlabs/elevenlabs-js")).href);
        SDK = m.ElevenLabsClient ? m : m.default;
      } catch {
        SDK = null;
      }
    }
  }
  return SDK;
}

/**
 * Le module ElevenLabs est-il installé ? On regarde seulement s'il est là, sans le charger : son chargement arrête
 * Dérush une demi-seconde, et cette question est posée à chaque ouverture.
 */
function sdkPresent() {
  for (const base of [import.meta.url, pathToFileURL(path.join(DOSSIER_SUPPORT, "package.json")).href]) {
    try { createRequire(base).resolve("@elevenlabs/elevenlabs-js"); return true; } catch { /* pas ici */ }
  }
  return false;
}

/** Moteurs utilisables sur cette machine, avec la raison quand l'un ne l'est pas. */
export async function moteurs() {
  const r = {};
  const local = (await etatMoteurs()).whisper;
  r.whisper = local.ok ? {ok: true, nom: "Whisper (sur ton ordinateur)", detail: local.detail} : {ok: false, installable: local.installable, taille: local.taille, pourquoi: local.pourquoi};
  if (!chargerCle()) r.elevenlabs = {ok: false, pourquoi: "Option : ElevenLabs n'est pas branché (Réglages)."};
  else if (!sdkPresent()) r.elevenlabs = {ok: false, pourquoi: "Option : le module ElevenLabs n'est pas installé (rebranche ElevenLabs dans les Réglages)."};
  else r.elevenlabs = {ok: true, nom: "ElevenLabs Scribe v2", detail: "En ligne, payant, sépare les voix des locuteurs."};
  return r;
}

/** Transcrit un rush avec le moteur demandé et enregistre le résultat. */
export async function transcrire(P, m, moteur, prog) {
  if (!m.audio) throw new Error("Ce rush n'a pas de son.");
  const D = P.dossierMedia(m.id);
  let res;
  if (moteur === "whisper") {
    const etat = (await etatMoteurs()).whisper;
    if (!etat.ok) throw new Error(etat.pourquoi);
    const sortie = path.join(D, "whisper.json");
    await lancerPython("transcrire.py", [m.chemin, sortie, process.env.DERUSH_LANGUE || P.d.langue || "fr", MODELE_WHISPER], prog);
    res = depuisJson(lireJson(sortie), {vide: true});
  } else if (moteur === "elevenlabs") {
    const S = await sdkElevenLabs();
    if (!S || !chargerCle()) throw new Error((await moteurs()).elevenlabs.pourquoi);
    const audio = path.join(D, "pour-transcription.mp3");
    await ffmpeg(["-y", "-i", m.chemin, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio], {duree: m.duree, prog: (p) => prog(p * 0.15)});
    prog(0.2);
    try {
      const client = new S.ElevenLabsClient();
      const langue = process.env.DERUSH_LANGUE || P.d.langue;
      const r = await client.speechToText.convert({
        file: fs.createReadStream(audio), modelId: "scribe_v2", timestampsGranularity: "word", diarize: true, tagAudioEvents: true,
        ...(langue && langue !== "auto" ? {languageCode: langue} : {}),
      });
      ecrireJson(path.join(D, "elevenlabs-brut.json"), r);
      res = depuisJson(r, {vide: true});
    } finally {
      fs.rmSync(audio, {force: true});
    }
  } else {
    throw new Error(`Moteur inconnu : ${moteur}`);
  }
  // les mots recalés sur la voix, si le moteur est là (après Whisper comme après ElevenLabs)
  const recale = await recalerMots(m.chemin, res, D, (p) => prog?.(0.97 + p * 0.03));
  const nom = moteur === "whisper" ? "whisper (sur l’ordinateur)" : "elevenlabs scribe v2";
  const t = enregistrer(P, m, recale ? {...res, mots: recale.mots} : res, recale ? `${nom} · mots recalés` : nom);
  if (recale) { t.recale = true; P.sauver(); }
  return t;
}
