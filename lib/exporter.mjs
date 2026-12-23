// Dérush — « Exporter », comme dans CapCut : un bouton toujours là, en haut. On choisit la vidéo (sa timeline, ou une
// vidéo livrée par l'IA), la qualité (1080p, 2K, 4K quand les rushes le permettent : jamais un agrandissement qui
// n'apporterait rien), et, si on veut, une copie par réseau. Rien n'est remonté : l'image de la vidéo de l'IA est rendue
// de nouveau depuis sa composition Remotion à une plus grande échelle (outils/exporter-ia.mjs : les mêmes images, plus
// fines), avec le son de la vidéo livrée tel quel (le mixage final de l'IA, même fait après le rendu) ; celle de la
// timeline par « Créer la vidéo » (lib/rendu.mjs), à la même échelle. La composition d'une vidéo de l'IA n'est retenue
// que si elle est prouvée (lib/lien-rendu.mjs) : sinon la 2K et la 4K ne sont pas proposées, et la feuille dit pourquoi.
// Tout se range dans « vidéos » du projet ; le dossier choisi par la personne en reçoit une copie (lib/dossier-export.mjs).
import fs from 'node:fs';
import path from 'node:path';
import {lancer, tailleLisible, ffmpeg, ffmpegH264, ecrireJson, FFPROBE} from './outils.mjs';
import {RACINE_APP} from './moteurs.mjs';
import {etatRendu, installerRendu, dossierMoteurRendu, creerVideo, envNode, NIVEAUX_SON} from './rendu.mjs';
import {FORMATS} from './commun.mjs';
import {lier, cloner} from './plateforme.mjs';
import {etatDemande} from './claude.mjs';
import {carteFilm} from './credits-film.mjs';
import {fichierLivre} from './livraison.mjs';
import {verifierPlace} from './disque.mjs';
import {fichierCouverture, reprendreCouverture} from './couverture.mjs';
import {copierExport} from './dossier-export.mjs';
import {lienRendu, journalRendus, dureeMontage} from './lien-rendu.mjs';

export const QUALITES = {
  1080: {nom: '1080p', petit_cote: 1080, mot: 'HD'},
  1440: {nom: '2K', petit_cote: 1440, mot: '2K'},
  2160: {nom: '4K', petit_cote: 2160, mot: '4K'},
};
const RESEAUX_COPIE = {tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube'};

/** Le plus grand petit côté des rushes (vidéos et photos) : ce que la vidéo finale peut montrer de détails. */
function finesseRushes(P) {
  const m = P.d.medias.filter((x) => (x.type === 'video' || x.type === 'image') && x.largeur && x.hauteur && !x.de_la_conversation);
  return m.length ? Math.max(...m.map((x) => Math.min(x.largeur, x.hauteur))) : null;
}

/**
 * L'échelle exacte qui amène le petit côté vers `cible` en tombant sur une largeur et une hauteur entières et paires :
 * Remotion refuse une taille à virgule (1 080 × 1,3333 = 1 439,96), et le H.264 veut des tailles paires.
 */
export function echelleExacte(largeur, hauteur, cible) {
  const pgcd = (a, b) => (b ? pgcd(b, a % b) : a);
  const d = pgcd(largeur, hauteur);
  const [uw, uh] = [largeur / d, hauteur / d];
  let n = Math.max(1, Math.round(cible / (largeur <= hauteur ? uw : uh)));
  for (let k = 0; k < 12 && ((n * uw) % 2 || (n * uh) % 2); k++) n++;
  return {echelle: (n * uw) / largeur, largeur: n * uw, hauteur: n * uh};
}

/** Les qualités possibles pour une vidéo de cette taille : la sienne, et plus grand seulement si les rushes le permettent. */
function qualitesPour(largeur, hauteur, finesse) {
  const [w, h] = [Math.round(largeur || 1080), Math.round(hauteur || 1920)];
  const petit = Math.min(w, h);
  return Object.entries(QUALITES).map(([id, q]) => {
    const x = q.petit_cote <= petit ? {echelle: 1, largeur: w, hauteur: h} : echelleExacte(w, h, q.petit_cote);
    const agrandit = x.echelle > 1.01;
    // sans rush (motion design : des dessins, des textes) tout est net à toute taille ; avec, il faut des rushes assez fins
    const exacte = Math.abs(Math.min(x.largeur, x.hauteur) - Math.max(q.petit_cote, petit)) <= Math.max(q.petit_cote, petit) * 0.1;
    const possible = exacte && (!agrandit || finesse == null || finesse >= q.petit_cote * 0.95);
    return {id, nom: q.nom, echelle: x.echelle, largeur: x.largeur, hauteur: x.hauteur, possible,
      pourquoi: !exacte ? `La taille de ta vidéo (${w} × ${h}) ne tombe pas juste en ${q.nom}.` : possible ? (agrandit ? (finesse == null ? 'Tes images sont dessinées : nettes à toutes les tailles.' : `Tes rushes le permettent (${finesse} px).`) : 'La taille de ta vidéo.') : `Tes rushes font ${finesse} px de petit côté : la ${q.nom} ne montrerait pas plus de détails.`};
  });
}

/**
 * Le dossier de travail de l'IA et la composition qui refait l'image d'une vidéo livrée (pour la rendre plus grande), ou
 * pourquoi c'est impossible. `livree` : la vidéo du dossier « vidéos », dont le son est repris tel quel.
 */
async function compositionDe(P, version, video) {
  const atelier = version?.atelier ? path.join(P.racine, version.atelier) : null;
  if (!atelier || !fs.existsSync(path.join(atelier, 'remotion', 'src', 'index.ts'))) return {pourquoi: 'Le dossier de travail de l’IA n’est plus là.'};
  const derniere = etatDemande(P).versions.at(-1);
  if (derniere?.n !== version.n) return {pourquoi: 'Seule la dernière version de l’IA se refait en plus grand (son dossier de travail a changé depuis).'};
  const livree = path.join(P.racine, 'vidéos', video.nom);
  // ce qui a été prouvé à la livraison (lib/claude.mjs)
  if (video.composition?.id) return {atelier, id: video.composition.id, props: video.composition.props ?? {}, echelle: Number(video.composition.echelle) || 1, livree, verifier: false};
  // une livraison plus ancienne : la même preuve, cherchée maintenant (le journal au même chemin, ou la même piste image)
  const source = video.source ?? (version.videos.length === 1 ? 'rendu/final.mp4' : null);
  const l = await lienRendu(atelier, {source, video: livree}).catch(() => null);
  if (l) return {atelier, id: l.id, props: l.props, echelle: l.echelle, livree, verifier: false};
  // le kit tient son journal, mais aucun rendu n'a cette image : elle a été retouchée après (remontée, réencodée, floutée…),
  // ou faite depuis la timeline (12.1 : creer_video, hors du dossier de travail). Ne pas renvoyer vers la timeline : elle a
  // pu changer depuis, et une version peut être marquée « depuis la timeline » à tort (issue #1, V7).
  if (journalRendus(atelier).length) return {pourquoi: 'Cette vidéo ne sort pas telle quelle d’un rendu de l’IA (retouchée après, ou faite depuis la timeline) : Dérush ne peut pas la refaire en plus grand à l’identique. Pour la 2K ou la 4K, demande-la à ton IA.'};
  // un kit d'avant le journal : « Montage », si elle a la durée de la vidéo livrée (revérifiée au moment du rendu)
  const d = dureeMontage(atelier);
  if (d != null && video.duree && Math.abs(d - video.duree) > 0.25) return {pourquoi: `La vidéo livrée dure ${String(video.duree.toFixed(1)).replace('.', ',')} s, le montage du dossier de travail ${String(d.toFixed(1)).replace('.', ',')} s : Dérush ne sait pas laquelle refaire. Pour la 2K ou la 4K, demande-la à ton IA.`};
  return {atelier, id: 'Montage', props: {}, echelle: 1, livree, verifier: true};
}

/** Ce que la feuille « Exporter » propose : la timeline, les vidéos de l'IA, et pour chacune les qualités possibles. */
export async function optionsExport(P) {
  const finesse = finesseRushes(P);
  const e = etatDemande(P);
  const derniere = e.versions.at(-1) ?? null;
  const ia = [];
  // la taille et la durée viennent de claude/etat.json, un fichier du projet : des nombres, ou rien (la fenêtre les affiche)
  const nombre = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null);
  for (const v of [...e.versions].reverse()) {
    for (const x of v.videos ?? []) {
      if (!x?.nom || !fs.existsSync(path.join(P.racine, 'vidéos', x.nom))) continue;
      const c = await compositionDe(P, v, x);
      const [largeur, hauteur] = [nombre(x.largeur), nombre(x.hauteur)];
      ia.push({nom: x.nom, titre: x.titre ?? `Version ${v.n}`, version: v.n, derniere: v.n === derniere?.n, largeur, hauteur, duree: nombre(x.duree), moteur: v.moteur ?? 'claude',
        plus_grand: !c.pourquoi, pourquoi: c.pourquoi ?? null, qualites: qualitesPour(largeur, hauteur, finesse)});
    }
  }
  return {finesse, dossier: path.join(P.racine, 'vidéos'), timeline: {largeur: P.d.sortie.largeur, hauteur: P.d.sortie.hauteur, plans: P.d.montage.length, qualites: qualitesPour(P.d.sortie.largeur, P.d.sortie.hauteur, finesse)}, ia, reseaux: RESEAUX_COPIE};
}

/** Une copie par réseau, à côté de la vidéo : la même (un clone) pour TikTok et YouTube, en 1080p pour Instagram (il n'en garde pas plus). */
async function copiesParReseau(video, info, reseaux, prog = () => {}) {
  // dans « vidéos/par réseau/ » : elles ne se mêlent pas aux vidéos du projet (« Avant de publier » ne liste que celles-ci)
  const D = path.join(path.dirname(video), 'par réseau');
  fs.mkdirSync(D, {recursive: true});
  const base = path.join(D, path.basename(video).replace(/\.mp4$/i, ''));
  const faites = [];
  for (const [k, n] of Object.entries(RESEAUX_COPIE).filter(([k]) => reseaux.includes(k))) {
    const dst = `${base} - ${n}.mp4`;
    fs.rmSync(dst, {force: true});
    const petit = Math.min(info.largeur, info.hauteur);
    if (k === 'instagram' && petit > 1080) {
      const vf = info.largeur < info.hauteur ? 'scale=1080:-2:flags=lanczos' : 'scale=-2:1080:flags=lanczos';
      // sur la carte NVIDIA si elle le peut (la même qualité, quatre fois plus vite en 4K), sinon libx264
      await ffmpegH264((enc) => ['-y', '-i', video, '-map', '0:v:0', '-map', '0:a:0?', '-vf', vf, ...enc, '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'copy', '-movflags', '+faststart', `${dst}.part.mp4`],
        {crf: 15, preset: 'slow', duree: info.duree, prog});
      fs.renameSync(`${dst}.part.mp4`, dst);
    } else if (!(await cloner(video, dst))) fs.copyFileSync(video, dst);
    faites.push({reseau: k, nom: path.basename(dst), chemin: dst});
  }
  return faites;
}

/** Le son seul d'une vidéo, en WAV 48 kHz à côté d'elle (Dérush 12 : pour un podcast, un mixage ailleurs). */
async function sonSeul(video) {
  const wav = video.replace(/\.mp4$/i, '.wav');
  await ffmpeg(['-y', '-v', 'error', '-i', video, '-vn', '-c:a', 'pcm_s16le', '-ar', '48000', wav]);
  return fs.existsSync(wav) ? wav : null;
}
export {NIVEAUX_SON};
/**
 * Exporte. `source` : « timeline » (la vidéo ouverte, rendue par « Créer la vidéo ») ou « ia » (une vidéo livrée par
 * l'IA : `video`, son nom). `qualite` : 1080, 1440 ou 2160. `reseaux` : les copies à faire (tiktok, instagram, youtube).
 * `vers` : le dossier choisi par la personne, déjà vérifié (verifierDossierExport), ou null. Il reçoit la vidéo, ses autres
 * formats, ses copies, son WAV et sa miniature. Renvoie le résultat que montre l'interface (comme « Créer la vidéo »), avec
 * `copies`, et `enregistre` quand un dossier a été choisi (ce qui y est, et l'erreur éventuelle, dite aussi en avertissement).
 */
export async function exporter(P, {vers = null, ...demande} = {}, prog = () => {}) {
  if (!vers) return fabriquer(P, demande, prog);
  const r = await fabriquer(P, demande, (p) => prog(p * 0.94));
  const miniature = fichierCouverture(P, r.nom);
  const fichiers = [r.video, ...(r.formes ?? []).map((x) => x.video), ...r.copies.map((x) => x.chemin), ...(r.wav ? [r.wav] : []), ...(fs.existsSync(miniature) ? [miniature] : [])];
  r.enregistre = await copierExport(vers, fichiers, (p) => prog(0.94 + p * 0.06));
  if (r.enregistre.erreur) r.avertissements = [...(r.avertissements ?? []), r.enregistre.erreur];
  return r;
}
async function fabriquer(P, {source = 'timeline', video = null, qualite = 1080, reseaux = [], plateforme = null, donnees = null, enCours = () => false, lufs = -14, formes = [], passage = null, wav = false}, prog) {
  const q = QUALITES[qualite] ? Number(qualite) : 1080;
  const voulus = (Array.isArray(reseaux) ? reseaux : []).filter((k) => RESEAUX_COPIE[k]);
  const place = verifierPlace(P.racine);
  if (!place.ok) throw new Error(place.texte);
  const finesse = finesseRushes(P);
  if (source !== 'ia') {
    const d = donnees ?? P.d;
    const choix = qualitesPour(d.sortie.largeur, d.sortie.hauteur, finesse).find((x) => Number(x.id) === q);
    if (!choix?.possible) throw new Error(choix?.pourquoi ?? 'Cette qualité n’est pas possible pour cette vidéo.');
    // 12.0 : la même timeline dans d'autres formats (le cadrage suit le sujet), un passage seulement, le niveau du son, le WAV
    const autres = (Array.isArray(formes) ? formes : []).filter((k) => typeof k === 'string' && Object.hasOwn(FORMATS, k) && k !== d.sortie.preset).slice(0, 3);
    const n = 1 + autres.length;
    const part = (k) => (p) => prog(((k + p) / n) * (voulus.length ? 0.9 : 1));
    const opts = {plateforme, lufs: lufs === 'tel' || lufs === null ? null : Number(lufs) || -14, passage};
    const r = await creerVideo(P, {...opts, donnees, echelle: choix.echelle, suffixe: [choix.echelle > 1.01 ? QUALITES[q].mot : '', passage ? 'passage' : ''].filter(Boolean).join('-')}, part(0));
    r.formes = [];
    for (const [k, forme] of autres.entries()) {
      const dd = structuredClone(donnees ?? P.d);
      Object.assign(dd.sortie, {preset: forme, largeur: FORMATS[forme].largeur, hauteur: FORMATS[forme].hauteur});
      const ch = qualitesPour(dd.sortie.largeur, dd.sortie.hauteur, finesse).find((x) => Number(x.id) === q);
      const e = ch?.possible ? ch.echelle : 1;
      const x = await creerVideo(P, {...opts, donnees: dd, echelle: e, suffixe: [forme, e > 1.01 ? QUALITES[q].mot : '', passage ? 'passage' : ''].filter(Boolean).join('-')}, part(k + 1));
      r.formes.push({forme, nom: FORMATS[forme].nom, video: x.video, largeur: x.largeur, hauteur: x.hauteur});
    }
    if (wav) r.wav = await sonSeul(r.video);
    r.copies = voulus.length ? await copiesParReseau(r.video, r, voulus, (p) => prog(0.9 + p * 0.1)) : [];
    r.qualite = QUALITES[q].nom;
    r.niveau = NIVEAUX_SON[String(lufs)] ?? NIVEAUX_SON['-14'];
    return r;
  }
  // une vidéo de l'IA
  if (enCours()) throw new Error('Ton IA travaille sur ce projet : exporte quand elle a fini (son dossier de travail bouge encore).');
  const e = etatDemande(P);
  const version = e.versions.find((v) => (v.videos ?? []).some((x) => x.nom === video));
  const x = version?.videos.find((y) => y.nom === video);
  if (!x) throw new Error('Cette vidéo n’est plus là.');
  const choix = qualitesPour(x.largeur, x.hauteur, finesse).find((y) => Number(y.id) === q);
  if (!choix?.possible) throw new Error(choix?.pourquoi ?? 'Cette qualité n’est pas possible pour cette vidéo.');
  const dossier = path.join(P.racine, 'vidéos');
  const base = x.nom.replace(/\.mp4$/i, '');
  let sortie = path.join(dossier, `${base}-${QUALITES[q].mot}.mp4`);
  const revision=fichierLivre(P,x.nom);
  if (choix.echelle <= 1.01) {
    // sa propre taille : la vidéo livrée elle-même (déjà rendue à cette taille, rien à refaire)
    sortie = path.join(dossier, x.nom);
  } else {
    const c = await compositionDe(P, version, x);
    if (c.pourquoi) throw new Error(c.pourquoi);
    if (!etatRendu().ok) await installerRendu((p) => prog(p * 0.1));
    const REM = path.join(c.atelier, 'remotion');
    const lien = path.join(REM, 'node_modules');
    if (!fs.existsSync(lien) && !lier(path.join(dossierMoteurRendu(), 'node_modules'), lien)) throw new Error('Impossible de relier le moteur de rendu au dossier de travail de l’IA.');
    let total = 0;
    const suivre = (t) => { for (const m of String(t).matchAll(/Rendered (\d+)\/(\d+)/g)) { total = Number(m[2]); prog(0.1 + 0.8 * (Number(m[1]) / Math.max(1, total))); } };
    // l'image seule, refaite à la bonne échelle (la composition a pu être rendue à une autre échelle que 1 à la livraison)
    const image = `${sortie}.image.mp4`;
    try {
      // lancé depuis le dossier du moteur, qui lui est nommé : le script n'y prend plus rien dans le node_modules du
      // dossier de travail (ce lien ne sert plus qu'à l'assemblage du code de la composition, pour le navigateur)
      await lancer(process.execPath, [path.join(RACINE_APP, 'outils', 'exporter-ia.mjs'), REM, c.id, image, '--moteur', dossierMoteurRendu(), '--echelle', String(choix.echelle * (c.echelle || 1)), '--props', JSON.stringify(c.props ?? {}), '--muet', ...(c.verifier && x.duree ? ['--duree', String(x.duree)] : [])],
        {cwd: dossierMoteurRendu(), env: envNode(), surStdout: (b) => suivre(b.toString()), surStderr: (b) => suivre(b.toString())});
      // le son : celui de la vidéo livrée, tel quel (le mixage final de l'IA, même fait après le rendu de l'image)
      await ffmpeg(['-y', '-v', 'error', '-i', image, '-i', c.livree, '-map', '0:v:0', '-map', '1:a:0?', '-c', 'copy', '-movflags', '+faststart', `${sortie}.part.mp4`]);
      if (fichierLivre(P,x.nom)!==revision) throw Error('La livraison a changé pendant le rendu. Rouvre la vidéo.');
      fs.renameSync(`${sortie}.part.mp4`, sortie);
    } catch (err) {
      fs.rmSync(`${sortie}.part.mp4`, {force: true});
      if (/COMPOSITION/.test(err.message)) throw new Error('La composition « Montage » du dossier de travail n’est pas la vidéo livrée : Dérush ne sait pas la refaire en plus grand. Pour la 2K ou la 4K, demande-la à ton IA.');
      throw new Error(`L’export a échoué : ${String(err.message).replace(/\s+/g, ' ').slice(-500)}`);
    } finally {
      fs.rmSync(image, {force: true});
      fs.rmSync(`${image}.part.mp4`, {force: true});
    }
  }
  prog(0.92);
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration,size', '-of', 'json', sortie]).catch(() => ({out: Buffer.from('{}')}));
  const j = (() => { try { return JSON.parse(out.toString()); } catch { return {}; } })();
  const info = {largeur: j.streams?.[0]?.width ?? choix.largeur, hauteur: j.streams?.[0]?.height ?? choix.hauteur, duree: Number(j.format?.duration) || x.duree || 0, taille: Number(j.format?.size) || fs.statSync(sortie).size};
  const copies = voulus.length ? await copiesParReseau(sortie, info, voulus, (p) => prog(0.92 + p * 0.08)) : [];
  const resultat = {video: sortie, nom: path.basename(sortie), dossier, planche: null, reseau: null, reseau_nom: `${QUALITES[q].nom} · vidéo de l’IA`, qualite: QUALITES[q].nom,
    duree: info.duree, largeur: info.largeur, hauteur: info.hauteur, taille: info.taille, taille_lisible: tailleLisible(info.taille), controles: [], avertissements: [], copies, cree_le: new Date().toISOString(), source: 'ia', depuis: x.nom};
  if (sortie !== path.join(dossier, x.nom)) {
    // Même montage et même son. Le fichier reçoit sa propre révision,
    // ses crédits et ses chapitres, jamais les mesures de l'ancienne image.
    const carte=carteFilm(P,x.nom);
    const meme=carte?.revision===revision;
    const sequence=meme&&/^V\d+$/.test(carte?.sequence?.id)?{id:carte.sequence.id}:null;
    const edition_youtube=meme?carte?.edition_youtube:null;
    ecrireJson(sortie.replace(/\.mp4$/i, '.json'), {...resultat,revision:fichierLivre(P,resultat.nom),
      ...(sequence?{sequence}:{}),...(edition_youtube?{edition_youtube}:{})}, 2);
    reprendreCouverture(P, {video: x.nom}, resultat.nom);
  }
  prog(1);
  return resultat;
}
