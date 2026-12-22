#!/usr/bin/env node
// Dérush — l'essai d'« Exporter » en plus grand (2K, 4K) une vidéo livrée par l'IA (issue #1, 30 nov. 2026) : l'IA a
// rendu l'image seule, puis mixé le son dans un autre fichier ; Dérush perdait la composition, proposait la 4K, puis
// échouait (« demande-lui de la rendre en 4K »).
//   node outils/essai-export-ia.mjs [dossier où créer le dossier d'essai]
// 1. Avec FFmpeg seul : lib/lien-rendu.mjs relie une vidéo livrée au rendu de son image, au même chemin ou par la piste
//    image (même avec des chemins de Windows dans le journal) ; jamais une vidéo réencodée après son rendu.
// 2. Avec un moteur de rendu déjà installé (DERUSH_ESSAI_MOTEUR=<le dossier moteurs/rendu d'un Dérush>) : un vrai
//    projet, une version de l'IA à deux vidéos. « Exporter » ne propose la grande taille que pour celle dont l'image est
//    prouvée, dit pourquoi pour l'autre, puis la refait pour de vrai : la bonne composition, à la bonne taille, avec le
//    son exact de la livraison. Une livraison d'avant le journal est jugée sur la durée de « Montage ».
// Aucun réseau, aucune IA : un dossier de Dérush jetable (DERUSH_SUPPORT). Le moteur donné n'est que lu (un lien).
// Le dossier d'essai est effacé à la fin, sauf en cas d'échec.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-export-ia.mjs [dossier où créer le dossier d’essai]   (DERUSH_ESSAI_MOTEUR=<moteurs/rendu> pour la partie 2)'); process.exit(0); }
const ICI = path.dirname(fileURLToPath(import.meta.url));
const D = path.join(ICI, '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.mkdtempSync(path.join(base, 'derush-essai-export-ia-'));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(path.join(process.env.DERUSH_SUPPORT, 'moteurs'), {recursive: true});
const MOTEUR = process.env.DERUSH_ESSAI_MOTEUR ? path.resolve(process.env.DERUSH_ESSAI_MOTEUR) : null;
if (MOTEUR) fs.symlinkSync(MOTEUR, path.join(process.env.DERUSH_SUPPORT, 'moteurs', 'rendu'), 'dir');
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const {lienRendu, journalRendus} = await imp('lien-rendu.mjs');
const {FFMPEG, FFPROBE} = await imp('outils.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };
const titre = (t) => console.log(`\n${t}`);
const ff = (args) => { const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(`FFmpeg : ${r.stderr?.toString().slice(-300)}`); };
const md5 = (f, piste) => /MD5=([0-9a-f]{32})/.exec(spawnSync(FFMPEG, ['-v', 'error', '-i', f, '-map', `0:${piste}:0`, '-c', 'copy', '-f', 'md5', '-']).stdout.toString())?.[1] ?? null;
const sonde = (f) => JSON.parse(spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames', '-of', 'json', f]).stdout.toString()).streams?.[0] ?? {};
// une vidéo « rendue » : l'image seule, comme l'IA la rend avant de mixer
const image = (f, couleur, images) => { fs.mkdirSync(path.dirname(f), {recursive: true}); ff(['-f', 'lavfi', '-i', `testsrc2=size=270x480:rate=30,drawbox=c=${couleur}@0.6:t=fill`, '-frames:v', String(images), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', f]); return f; };
// le son mixé après, dans un autre fichier : l'image copiée telle quelle, ou réencodée (une retouche après le rendu)
const mixer = (img, f, {reencoder = false, frequence = 440} = {}) => { fs.mkdirSync(path.dirname(f), {recursive: true}); ff(['-i', img, '-f', 'lavfi', '-i', `sine=frequency=${frequence}:duration=3`, '-map', '0:v:0', '-map', '1:a:0', ...(reencoder ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']), '-c:a', 'aac', '-shortest', f]); return f; };
const journal = (atelier, lignes) => { fs.mkdirSync(path.join(atelier, 'rendu'), {recursive: true}); fs.writeFileSync(path.join(atelier, 'rendu', 'rendus.jsonl'), lignes.map((x) => JSON.stringify(x)).join('\n') + '\n'); };

let echec = false;
try {
  // ——— 1. Le lien entre une vidéo livrée et son rendu ———
  titre('1. Une vidéo livrée et le rendu de son image (FFmpeg seul)');
  const A1 = path.join(tmp, 'atelier-1');
  image(path.join(A1, 'rendu', 'film-a-image.mp4'), 'blue', 60);
  image(path.join(A1, 'rendu', 'film-b-image.mp4'), 'red', 45);
  image(path.join(A1, 'rendu', 'final.mp4'), 'green', 30);
  // le journal comme l'écrit le kit sous Windows (des « \ »), puis un rendu dont le fichier a disparu
  journal(A1, [
    {composition: 'FilmA', sortie: 'rendu\\film-a-image.mp4', props: {titre: 'A'}, echelle: 1, largeur: 270, hauteur: 480, images: 60, fps: 30},
    {composition: 'FilmB', sortie: 'rendu/film-b-image.mp4', props: {}, echelle: 1, largeur: 270, hauteur: 480, images: 45, fps: 30},
    {composition: 'Montage', sortie: 'rendu/final.mp4', props: {}, echelle: 1, largeur: 270, hauteur: 480, images: 30, fps: 30},
    {composition: 'FilmEfface', sortie: 'rendu/efface.mp4', props: {}, echelle: 1, largeur: 270, hauteur: 480, images: 60, fps: 30},
  ]);
  const livreeA = mixer(path.join(A1, 'rendu', 'film-a-image.mp4'), path.join(A1, 'rendu', 'livraison', 'film-a.mp4'));
  const livreeB = mixer(path.join(A1, 'rendu', 'film-b-image.mp4'), path.join(A1, 'rendu', 'livraison', 'film-b.mp4'), {reencoder: true});
  essai('le journal se lit (4 rendus)', journalRendus(A1).length === 4);
  const meme = await lienRendu(A1, {source: 'rendu/final.mp4'});
  essai('au même chemin : la composition du journal (preuve « chemin »)', meme?.id === 'Montage' && meme.preuve === 'chemin', JSON.stringify(meme));
  const parImage = await lienRendu(A1, {source: 'rendu/livraison/film-a.mp4'});
  essai('son mixé après, dans un autre fichier : retrouvée par sa piste image', parImage?.id === 'FilmA' && parImage.preuve === 'image' && parImage.props?.titre === 'A' && parImage.rendu === 'rendu/film-a-image.mp4', JSON.stringify(parImage));
  // la copie de la livraison dans « vidéos » (un clone exact) se compare aussi bien
  const copie = path.join(tmp, 'videos-copie.mp4');
  fs.copyFileSync(livreeA, copie);
  const parCopie = await lienRendu(A1, {source: 'rendu/livraison/film-a.mp4', video: copie});
  essai('sa copie dans « vidéos » donne la même composition', parCopie?.id === 'FilmA', JSON.stringify(parCopie));
  essai('réencodée après son rendu : aucune composition (rien ne la refait à l’identique)', (await lienRendu(A1, {source: 'rendu/livraison/film-b.mp4'})) === null);
  essai('une vidéo sans rendu au journal : aucune composition', (await lienRendu(A1, {source: 'rendu/livraison/absente.mp4'})) === null);
  essai('sans journal : aucune composition', (await lienRendu(path.join(tmp, 'sans-journal'), {source: 'rendu/final.mp4'})) === null);
  void livreeB;

  // ——— 2. « Exporter » pour de vrai, avec le moteur de rendu ———
  if (!MOTEUR || !fs.existsSync(path.join(MOTEUR, 'node_modules', 'remotion', 'package.json'))) {
    titre('2. « Exporter » pour de vrai : sauté (donne un moteur installé : DERUSH_ESSAI_MOTEUR=<dossier moteurs/rendu>)');
  } else {
    titre('2. « Exporter » une vidéo de l’IA en plus grand (le vrai moteur de rendu)');
    const {Projet} = await imp('projet.mjs');
    const {optionsExport, exporter} = await imp('exporter.mjs');
    const {etatRendu} = await imp('rendu.mjs');
    essai('le moteur de rendu donné est reconnu', etatRendu().ok, etatRendu().pourquoi ?? '');
    const P = new Projet(path.join(tmp, 'Projet essai'));
    P.d.titre = 'Essai export IA';
    P.sauver();
    // le dossier de travail de l'IA : un kit à trois compositions (deux films et le « Montage » de la timeline)
    const AT = path.join(P.racine, 'claude', 'atelier');
    const REM = path.join(AT, 'remotion');
    fs.mkdirSync(path.join(REM, 'src'), {recursive: true});
    fs.writeFileSync(path.join(REM, 'package.json'), fs.readFileSync(path.join(D, 'modeles', 'kit-remotion', 'package.json')));
    fs.symlinkSync(path.join(MOTEUR, 'node_modules'), path.join(REM, 'node_modules'), 'dir');
    fs.writeFileSync(path.join(REM, 'src', 'index.ts'), "import {registerRoot} from 'remotion';\nimport {Racine} from './Racine';\nregisterRoot(Racine);\n");
    fs.writeFileSync(path.join(REM, 'src', 'Racine.tsx'), `import React from 'react';
import {AbsoluteFill, Composition, useCurrentFrame} from 'remotion';
const Film: React.FC<{couleur: string}> = ({couleur}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{backgroundColor: couleur, justifyContent: 'center', alignItems: 'center', color: 'white', fontSize: 120, fontFamily: 'sans-serif'}}>{f}</AbsoluteFill>;
};
export const Racine: React.FC = () => (
  <>
    <Composition id="FilmA" component={Film} defaultProps={{couleur: '#1466FF'}} durationInFrames={60} fps={30} width={270} height={480} />
    <Composition id="FilmB" component={Film} defaultProps={{couleur: '#E10600'}} durationInFrames={45} fps={30} width={270} height={480} />
    <Composition id="Montage" component={Film} defaultProps={{couleur: '#222222'}} durationInFrames={150} fps={30} width={270} height={480} />
  </>
);
`);
    fs.writeFileSync(path.join(AT, 'montage.json'), JSON.stringify({sortie: {largeur: 270, hauteur: 480, fps: 30, images: 150}}));
    // l'IA rend l'image de ses deux films (comme son kit : le journal note le fichier), puis mixe le son à part
    const rendre = (comp, sortie) => {
      const r = spawnSync(process.execPath, [path.join(D, 'outils', 'exporter-ia.mjs'), REM, comp, path.join(AT, sortie), '--moteur', MOTEUR, '--echelle', '1', '--muet'], {cwd: MOTEUR, encoding: 'utf8'});
      if (r.status !== 0) throw new Error(`rendu de ${comp} : ${(r.stderr || r.stdout).slice(-400)}`);
    };
    rendre('FilmA', 'rendu/film-a-image.mp4');
    rendre('FilmB', 'rendu/film-b-image.mp4');
    // un projet au nom long : par le lien node_modules de son dossier de travail, le navigateur de rendu est à plus de 260
    // caractères, et Windows ne sait plus le lancer (« Failed to launch the browser process… ENOENT », vu le 12 déc. 2026 :
    // tout projet au nom de plus d'une trentaine de lettres). Le rendu le nomme par son vrai chemin, celui du moteur.
    const fixe = path.join(tmp, 'x', 'exports', 'un-projet-au-nom-long-pack-20261212-000054', 'remotion').length - 1;
    const LONG = path.join(tmp, `Un projet au nom long ${'x'.repeat(Math.max(1, 178 - fixe))}`, 'exports', 'un-projet-au-nom-long-pack-20261212-000054', 'remotion');
    fs.mkdirSync(LONG, {recursive: true});
    fs.cpSync(path.join(REM, 'src'), path.join(LONG, 'src'), {recursive: true});
    fs.copyFileSync(path.join(REM, 'package.json'), path.join(LONG, 'package.json'));
    fs.symlinkSync(path.join(MOTEUR, 'node_modules'), path.join(LONG, 'node_modules'), 'dir');
    const trouver = (d, n = 4) => fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? (n > 0 ? trouver(path.join(d, e.name), n - 1) : []) : /^chrome-headless-shell(\.exe)?$/.test(e.name) ? [path.join(d, e.name)] : []));
    const parLeLien = trouver(path.join(LONG, 'node_modules', '.remotion', 'chrome-headless-shell'))[0] ?? '';
    const sortieLong = path.join(tmp, 'chemin-long.mp4');
    const rl = spawnSync(process.execPath, [path.join(D, 'outils', 'exporter-ia.mjs'), LONG, 'FilmB', sortieLong, '--moteur', MOTEUR, '--echelle', '1', '--muet'], {cwd: MOTEUR, encoding: 'utf8'});
    essai(`un projet au nom long (le navigateur à ${parLeLien.length} caractères par le lien du dossier de travail) : le rendu démarre quand même`,
      parLeLien.length > 260 && rl.status === 0 && fs.existsSync(sortieLong), (rl.stderr || rl.stdout).slice(-500));
    journal(AT, [
      {composition: 'FilmA', sortie: 'rendu\\film-a-image.mp4', props: {}, echelle: 1, largeur: 270, hauteur: 480, images: 60, fps: 30},
      {composition: 'FilmB', sortie: 'rendu\\film-b-image.mp4', props: {}, echelle: 1, largeur: 270, hauteur: 480, images: 45, fps: 30},
    ]);
    const VID = path.join(P.racine, 'vidéos');
    fs.mkdirSync(VID, {recursive: true});
    fs.copyFileSync(mixer(path.join(AT, 'rendu', 'film-a-image.mp4'), path.join(AT, 'rendu', 'livraison', 'film-a.mp4'), {frequence: 523}), path.join(VID, 'essai-claude-v1-1.mp4'));
    fs.copyFileSync(mixer(path.join(AT, 'rendu', 'film-b-image.mp4'), path.join(AT, 'rendu', 'livraison', 'film-b.mp4'), {reencoder: true}), path.join(VID, 'essai-claude-v1-2.mp4'));
    // la version 1 de l'IA, comme une livraison d'avant ce correctif : sans composition notée
    const ETAT = path.join(P.racine, 'claude', 'etat.json');
    const version = (videosEnPlus = {}) => ({versions: [{n: 1, cree_le: new Date().toISOString(), moteur: 'claude', atelier: path.relative(P.racine, AT), videos: [
      {nom: 'essai-claude-v1-1.mp4', titre: 'Film A', source: 'rendu/livraison/film-a.mp4', duree: 2, largeur: 270, hauteur: 480, fps: 30, ...videosEnPlus},
      {nom: 'essai-claude-v1-2.mp4', titre: 'Film B', source: 'rendu/livraison/film-b.mp4', duree: 1.5, largeur: 270, hauteur: 480, fps: 30},
    ]}]});
    fs.writeFileSync(ETAT, JSON.stringify(version()));
    const o = await optionsExport(P);
    const a = o.ia.find((x) => x.nom === 'essai-claude-v1-1.mp4');
    const b = o.ia.find((x) => x.nom === 'essai-claude-v1-2.mp4');
    essai('les deux vidéos de l’IA sont proposées', !!a && !!b, JSON.stringify(o.ia.map((x) => x.nom)));
    essai('le film au son mixé après : la grande taille est proposée', a?.plus_grand === true, a?.pourquoi ?? '');
    essai('le film réencodé après son rendu : elle ne l’est pas, et la feuille dit pourquoi', b?.plus_grand === false && /retouchée/.test(b?.pourquoi ?? ''), b?.pourquoi ?? '');
    // l'export, pour de vrai : 270 × 480 → 1080 × 1920 (« 1080p », quatre fois plus grand)
    const {poserCouverture, fichierCouverture} = await import('../lib/couverture.mjs');
    const miniature = path.join(tmp, 'miniature.jpg');
    ff(['-i', path.join(VID, a.nom), '-frames:v', '1', miniature]);
    poserCouverture(P, {video: a.nom}, miniature, {source: 'miniature', nom_image: 'Film A'});
    const {fichierLivre}=await import('../lib/livraison.mjs');
    const {carteFilm}=await import('../lib/credits-film.mjs');
    const ficheA=path.join(VID,a.nom.replace(/\.mp4$/,'.json'));
    const premiereRevision=fichierLivre(P,a.nom);
    const fiche={revision:premiereRevision,duree:2,sequence:{id:'V1'},edition_youtube:{longue:true,titre:'Un film d’essai',
      genre:'science',sources:[{titre:'Le voyage',auteur:'Y.',url:'https://example.org/voyage'}],essai_prive:'ne pas recopier'}};
    fs.writeFileSync(ficheA,JSON.stringify({...fiche,revision:'autre'}));
    essai('les crédits d’un autre montage sont ignorés',carteFilm(P,a.nom)===null);
    fs.writeFileSync(ficheA,JSON.stringify(fiche));
    const r = await exporter(P, {source: 'ia', video: 'essai-claude-v1-1.mp4', qualite: 1080});
    const grande=carteFilm(P,r.nom);
    essai('l’export agrandi garde le titre, le genre et le crédit avec sa nouvelle révision',grande?.revision===fichierLivre(P,r.nom)&&grande?.revision!==premiereRevision&&
      grande?.sequence?.id==='V1'&&grande?.edition_youtube?.titre==='Un film d’essai'&&grande?.edition_youtube?.genre==='science'&&grande?.edition_youtube?.sources?.[0]?.url==='https://example.org/voyage'&&
      !fs.readFileSync(path.join(VID,r.nom.replace(/\.mp4$/,'.json')),'utf8').includes('ne pas recopier'));
    essai('la miniature choisie suit la vidéo de l’IA dans son nouvel export', fs.readFileSync(fichierCouverture(P, r.nom)).equals(fs.readFileSync(miniature)));
    const s = sonde(r.video);
    essai('l’export refait la bonne composition à la bonne taille (1080 × 1920, 60 images)', s.width === 1080 && s.height === 1920 && Number(s.nb_frames) === 60, JSON.stringify(s));
    essai('avec le son exact de la livraison (le mixage fait après le rendu)', md5(r.video, 'a') === md5(path.join(VID, 'essai-claude-v1-1.mp4'), 'a') && !!md5(r.video, 'a'));
    essai('aucun fichier de travail ne reste à côté', !fs.readdirSync(VID).some((f) => /\.image\.mp4|\.part\.mp4/.test(f)), fs.readdirSync(VID).join(', '));
    let refus = null;
    try { await exporter(P, {source: 'ia', video: 'essai-claude-v1-2.mp4', qualite: 1080}); } catch (e) { refus = e.message; }
    essai('le film réencodé n’est pas lancé pour rien : refusé avec la raison', /retouchée/.test(refus ?? ''), refus ?? 'pas de refus');
    // la même livraison, notée comme le fait maintenant Dérush à la livraison : la composition est prise telle quelle
    fs.writeFileSync(ETAT, JSON.stringify(version({composition: {id: 'FilmA', props: {}, echelle: 1, rendu: 'rendu/film-a-image.mp4', preuve: 'image'}})));
    fs.renameSync(path.join(AT, 'rendu', 'rendus.jsonl'), path.join(AT, 'rendu', 'rendus.jsonl.cache'));
    const o2 = await optionsExport(P);
    essai('une composition notée à la livraison suffit (même sans journal)', o2.ia.find((x) => x.nom === 'essai-claude-v1-1.mp4')?.plus_grand === true);
    // une livraison d'avant le journal : « Montage » (5 s) n'est pas le film livré (2 s) : dit tout de suite
    fs.writeFileSync(ETAT, JSON.stringify(version()));
    const o3 = await optionsExport(P);
    const a3 = o3.ia.find((x) => x.nom === 'essai-claude-v1-1.mp4');
    essai('sans journal ni composition : « Montage » d’une autre durée n’est pas proposé, la raison est dite', a3?.plus_grand === false && /dure 2,0 s.*5,0 s/.test(a3?.pourquoi ?? ''), a3?.pourquoi ?? '');
  }
} catch (e) {
  echec = true;
  essai('l’essai s’est déroulé jusqu’au bout', false, e.stack ?? e.message);
}

console.log(`\n${ok} réussi${ok > 1 ? 's' : ''}, ${ko} échoué${ko > 1 ? 's' : ''}.`);
if (ko || echec) { console.log(`Dossier d’essai gardé : ${tmp}`); process.exit(1); }
fs.rmSync(tmp, {recursive: true, force: true});
