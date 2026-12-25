// Dérush — les essais d'« Extraire » (un passage d'un rush copié dans un fichier à part, sans perte), pour qui modifie
// lib/passages.mjs, sa route ou son bouton :
//   node outils/essai-passages.mjs [dossier où créer le dossier d'essai]
// 1. Les images : chaque passage est comparé à sa source, image par image, sur les formats des téléphones, des caméras et
//    des captures d'écran (images complètes rares, images rangées dans le désordre, cadence variable…).
// 2. Le son : des clics posés à des instants connus doivent retomber au même endroit.
// 3. Ce qui part avec le fichier (la date, l'appareil, le sens de l'image, les couleurs) et ce qui n'y va pas (le GPS).
// 4. Les refus : rien n'est laissé, rien n'est remplacé, le rush n'est jamais touché.
// 5. La route, puis la vraie fenêtre dans Chrome (sautée s'il manque ; DERUSH_CHROME=<programme> pour en donner un ;
//    DERUSH_ESSAI_CAPTURES=<dossier> y garde une capture).
// Il faut FFmpeg. Aucune IA, aucun réseau, jamais une fenêtre du système. Le dossier d'essai est effacé, sauf en cas d'échec.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAISON_REELLE = os.homedir(); // Chrome garde le vrai dossier personnel ; son profil, lui, est à part
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const T = fs.mkdtempSync(path.join(fs.realpathSync(parent), 'derush-essai-passages-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const [SUPPORT, BIBLIO, MAISON, TMP, SOURCES] = ['support', 'bibliotheque', 'maison', 'tmp', 'rushes à moi'].map((n) => path.join(T, n));
for (const d of [SUPPORT, BIBLIO, MAISON, TMP, SOURCES]) fs.mkdirSync(d, {recursive: true});
Object.assign(process.env, {DERUSH_SUPPORT: SUPPORT, DERUSH_BIBLIOTHEQUE: BIBLIO, DERUSH_DRIVE: path.join(T, 'pas-de-drive'), DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1',
  HOME: MAISON, USERPROFILE: MAISON, TMPDIR: TMP, TEMP: TMP, TMP});
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];

const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
const {extrairePassage, extensionsDuPassage, etiquettesDuPassage, finPropre} = await lib('passages.mjs');
const {Projet} = await lib('projet.mjs');
const {FFMPEG, FFPROBE, FileDAttente} = await lib('outils.mjs');

let bons = 0;
let total = 0;
function essai(quoi, vrai, detail = '') {
  total++;
  if (vrai) bons++;
  console.log(`${vrai ? '  ✓' : '  ✗'} ${quoi}${vrai || detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 700)}`}`);
}
const titre = (t) => console.log(`\n${t}`);
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const json = (x) => JSON.stringify(x);
const refus = async (p) => { try { return `accepté : ${json(await p)}`; } catch (e) { return e.message; } };
const x = promisify(execFile);
const ff = (args) => x(FFMPEG, ['-y', '-v', 'error', ...args], {windowsHide: true, maxBuffer: 1e8});
const empreinte = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/** Les images d'une vidéo, telles qu'elles se montrent : leur temps et leur empreinte. */
async function images(f) {
  const {stdout} = await x(FFMPEG, ['-v', 'error', '-i', f, '-map', '0:V:0', '-fps_mode', 'passthrough', '-f', 'framemd5', '-'], {windowsHide: true, maxBuffer: 1e8});
  const [, n, d] = /#tb 0: (\d+)\/(\d+)/.exec(stdout);
  return stdout.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => { const c = l.split(',').map((s) => s.trim()); return {t: (c[2] * n) / d, h: c.at(-1)}; });
}
const sonder = async (f) => JSON.parse((await x(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f], {windowsHide: true, maxBuffer: 1e8})).stdout);
/** Les instants des clics d'un fichier (temps du fichier, le silence du départ compris). */
async function clics(f) {
  const {stdout} = await x(FFMPEG, ['-v', 'error', '-i', f, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], {windowsHide: true, maxBuffer: 1e8, encoding: 'buffer'});
  const l = [];
  for (let i = 0, dernier = -1e9; i < stdout.length / 4; i++) if (Math.abs(stdout.readFloatLE(i * 4)) > 0.25 && i - dernier > 4800) { l.push(i / 48000); dernier = i; }
  return l;
}

let serveur = null;
let chrome = null;
const tombes = [];
process.on('unhandledRejection', (e) => tombes.push(e));
process.on('uncaughtException', (e) => tombes.push(e));
const journal = [];
console.error = (...a) => { journal.push(a.map((e) => String(e?.message ?? e)).join(' ')); };
try {
  const P = new Projet(path.join(BIBLIO, 'Japon en été'));
  P.d.titre = 'Japon en été';
  P.sauver();
  const DOSSIER = path.join(P.racine, 'passages');
  const restes = () => (fs.existsSync(DOSSIER) ? fs.readdirSync(DOSSIER).filter((n) => n.startsWith('.')) : []);

  // des rushes fabriqués : une mire numérotée, et un clic toutes les demi-secondes
  const V = (r = '30') => ['-f', 'lavfi', '-i', `testsrc2=s=320x180:r=${r}:d=8`];
  const A = ['-f', 'lavfi', '-i', "aevalsrc='if(lt(mod(t,0.5),0.002),0.9,0)':s=48000:d=8"];
  const h264 = (g, b, ouvert = 0) => ['-c:v', 'libx264', '-preset', 'veryfast', '-g', String(g), '-bf', String(b), '-x264-params', `open-gop=${ouvert}`, '-pix_fmt', 'yuv420p'];
  const s = (n) => path.join(SOURCES, n);
  const RUSHES = {
    'téléphone.mp4': [...V('30000/1001'), ...A, ...h264(60, 3), '-c:a', 'aac'],
    'caméra.mov': [...V('30000/1001'), ...A, ...h264(60, 3, 1), '-c:a', 'pcm_s16le'],
    'capture.mkv': [...V(), ...A, ...h264(240, 3), '-c:a', 'libopus'],
    'caméscope.mts': [...V('30000/1001'), ...A, ...h264(30, 2), '-c:a', 'ac3', '-f', 'mpegts'],
    'hevc.mp4': [...V('30000/1001'), ...A, '-c:v', 'libx265', '-preset', 'veryfast', '-x265-params', 'log-level=error:keyint=60:open-gop=1', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p10le', '-vf', 'setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc', '-c:a', 'aac'],
    'cadence variable.mp4': [...V(), ...A, '-vf', "setpts='PTS+0.012*sin(N)/TB'", '-fps_mode', 'vfr', ...h264(45, 2), '-c:a', 'aac'],
    'prores.mov': [...V(), ...A, ...A, '-map', '0', '-map', '1', '-map', '2', '-c:v', 'prores_ks', '-profile:v', '0', '-c:a', 'pcm_s24le', '-timecode', '01:02:03:04', '-metadata', 'creation_time=2026-03-02T10:00:00Z',
      '-metadata', 'make=Sony', '-metadata', 'model=FX3', '-metadata', 'location=+35.0116+135.7681/'],
    'pcm.mp4': [...V(), ...A, ...h264(30, 2), '-c:a', 'pcm_s16be'],
    'web.webm': [...V(), ...A, '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-g', '60', '-c:a', 'libopus'],
    'pro.mxf': [...V(), ...A, '-c:v', 'mpeg2video', '-g', '15', '-bf', '2', '-c:a', 'pcm_s16le'],
    'musique.mp3': [...A, '-c:a', 'libmp3lame', '-metadata', 'title=Le train', '-metadata', 'artist=Yui', '-metadata', 'comment=privé'],
    'voix.wav': [...A, '-c:a', 'pcm_s16le'],
    'une seule image complète.mp4': ['-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=10:d=30', ...h264(9999, 0)],
    'lpcm.m2ts': [...V(), ...A, ...h264(30, 2), '-c:a', 'pcm_bluray', '-f', 'mpegts', '-mpegts_m2ts_mode', '1'],
  };
  let ffmpegLa = true;
  try { await Promise.all(Object.entries(RUSHES).map(([n, a]) => ff([...a, s(n)]))); } catch (e) { ffmpegLa = false; console.log(`FFmpeg introuvable, ou sans un des encodeurs de l'essai : ${e.message.slice(0, 300)}`); }
  const media = (n, id = 'M1') => ({id, type: /\.(mp3|wav)$/.test(n) ? 'audio' : 'video', nom: n, chemin: s(n), duree: 8});

  titre('1. Les images, comparées une à une à celles du rush');
  if (!ffmpegLa) essai('les rushes d’essai se fabriquent', false);
  else {
    const avant = Object.keys(RUSHES).map((n) => empreinte(s(n)));
    await Promise.all(['téléphone.mp4', 'caméra.mov', 'capture.mkv', 'caméscope.mts', 'hevc.mp4', 'cadence variable.mp4', 'prores.mov', 'pcm.mp4', 'web.webm', 'pro.mxf'].map(async (n) => {
      const src = await images(s(n));
      const fautes = [];
      let g = 11 + n.length;
      const hasard = () => (g = (g * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 4; k++) {
        const a = k === 0 ? 0 : hasard() * 5.8;
        const b = k === 1 ? null : Math.min(7.9, a + 0.2 + hasard() * 2.5);
        const r = await extrairePassage(P, media(n), a, b).catch((e) => ({erreur: e.message}));
        if (r.erreur) { fautes.push(`${a.toFixed(2)}-${b?.toFixed(2)} : ${r.erreur}`); continue; }
        const o = await images(r.chemin);
        const i = src.findIndex((e) => e.h === o[0]?.h);
        const suite = i >= 0 && o.every((e, j) => e.h === src[i + j]?.h); // aucune image perdue, répétée ni abîmée
        const temps = suite && o.every((e, j) => Math.abs(e.t - o[0].t - (src[i + j].t - src[i].t)) < 0.0025);
        const de = src[i]?.t - src[0].t;
        const jusqua = (src[i + o.length]?.t ?? 8 + src[0].t) - src[0].t;
        if (!suite || !temps || Math.abs(de - r.debut) > 0.02 || Math.abs(jusqua - r.fin) > 0.05 || r.debut > a + 0.02 || r.fin < (b ?? 7.95) - 0.02 || r.apres > 0.35) fautes.push({a, b, ...r, chemin: undefined, i, images: o.length, suite, temps});
      }
      essai(`« ${n} » : quatre passages, toutes les images à l’identique, sans trou ni répétition`, !fautes.length, fautes);
    }));
    essai('les rushes n’ont pas changé d’un octet', Object.keys(RUSHES).every((n, i) => empreinte(s(n)) === avant[i]));
    essai('rien de provisoire ne reste dans « passages »', !restes().length, restes());
    // une image rangée avant celles qui la précèdent à l'écran (ordre du fichier : 0 3 1 2 6 4 5)
    const ordre = [0, 3, 1, 2, 6, 4, 5].map((t, k) => ({t, dts: k - 1}));
    const sansTemps = ordre.map((e, k) => ({...e, dts: k < 5 ? null : e.dts}));
    essai('la fin ne laisse jamais de trou : finir à 2 emmène aussi 2 et 3, déjà entamées', json(finPropre(ordre, 2, 1)) === json({t: 4, dts: 2.5}) && json(finPropre(ordre, 1, 1)) === json({t: 1, dts: -0.5}) && finPropre(ordre, 7, 1) === null, [finPropre(ordre, 2, 1), finPropre(ordre, 1, 1), finPropre(ordre, 7, 1)]);
    essai('… même quand le fichier ne dit pas le temps de décodage de ses premières images', finPropre(sansTemps, 2, 1)?.dts === 2.5, finPropre(sansTemps, 2, 1));

    titre('2. Le son reste calé');
    await Promise.all(['téléphone.mp4', 'caméra.mov', 'capture.mkv', 'caméscope.mts', 'pcm.mp4', 'musique.mp3', 'voix.wav'].map(async (n) => {
      const r = await extrairePassage(P, media(n), 2.71, 5.3);
      const [l, j, source] = [await clics(r.chemin), await sonder(r.chemin), await clics(s(n))];
      const image = Number(j.streams.find((e) => e.codec_type === 'video')?.start_time ?? 0);
      // un clic entendu à `t` dans le passage doit être un des clics du rush, à `début + t`
      const ecarts = l.map((t) => Math.min(...source.map((c) => Math.abs(c - (t - image + r.debut)))) * 1000);
      const tolere = /\.(mp3|wav)$/.test(n) ? 90 : 4; // un son seul se coupe à un paquet près : son début n'est pas à la milliseconde
      essai(`« ${n} » : ${l.length} clics, au plus ${Math.max(...ecarts).toFixed(1)} ms d’écart`, l.length >= 4 && ecarts.every((e) => e <= tolere), ecarts);
    }));

    titre('3. Ce qui part avec le fichier');
    const pro = await extrairePassage(P, media('prores.mov'), 2, 4);
    const jp = await sonder(pro.chemin);
    essai('la date avance jusqu’au début du passage, l’appareil est gardé', /^2026-03-02T10:00:02/.test(jp.format.tags.creation_time) && jp.format.tags.make === 'Sony' && jp.format.tags.model === 'FX3', jp.format.tags);
    essai('la position GPS n’y est pas, ni un timecode devenu faux', !/35\.0|135\.7|location/i.test(json(jp)) && !/timecode|tmcd/i.test(json(jp)), jp.format.tags);
    essai('ses deux pistes de son sont là', jp.streams.filter((e) => e.codec_type === 'audio').length === 2);
    const hdr = (await sonder((await extrairePassage(P, media('hevc.mp4'), 3, 4)).chemin)).streams[0];
    essai('les couleurs HDR et l’étiquette que lisent les iPhone sont gardées', hdr.color_transfer === 'arib-std-b67' && hdr.color_primaries === 'bt2020' && hdr.pix_fmt === 'yuv420p10le' && hdr.codec_tag_string === 'hvc1', hdr);
    await ff(['-display_rotation:v:0', '90', '-i', s('téléphone.mp4'), '-c', 'copy', s('debout.mp4')]);
    const tourne = async (f) => (await sonder(f)).streams[0].side_data_list?.find((e) => e.rotation != null)?.rotation;
    const debout = await extrairePassage(P, media('debout.mp4'), 3, 4);
    essai('une vidéo filmée debout reste debout', Math.abs(await tourne(s('debout.mp4'))) === 90 && await tourne(debout.chemin) === await tourne(s('debout.mp4')), await tourne(debout.chemin));
    const zik = (await sonder((await extrairePassage(P, media('musique.mp3'), 1, 3)).chemin)).format.tags;
    essai('une musique garde son titre et son auteur, pas le commentaire', zik.title === 'Le train' && zik.artist === 'Yui' && !zik.comment, zik);
    essai('une date écrite deux fois se lit quand même ; une étiquette absente ne s’invente pas', json(etiquettesDuPassage({creation_time: '2026-03-02T10:00:00.000000Z;2026-03-02T10:00:00.000Z', 'com.apple.quicktime.make': 'Apple'}, 1.5)) === json([['creation_time', '2026-03-02T10:00:01.500Z'], ['make', 'Apple']])
      && json(etiquettesDuPassage({location: '+35.0', comment: 'x'}, 0)) === '[]' && json(etiquettesDuPassage(undefined, 0)) === '[]');
    essai('le conteneur du rush, sinon un MP4 ou un MOV ; du son non compressé en MP4 devient un MOV', json([['a.mp4', {}], ['a.MOV', {}], ['a.mts', {son: 'ac3'}], ['a.mxf', {son: 'pcm_s16le'}], ['a.mp4', {son: 'pcm_s16be'}], ['a.mp3', {video: false}], ['a.wma', {video: false}]].map(([n, o]) => extensionsDuPassage(n, o)[0]))
      === json(['mp4', 'mov', 'mp4', 'mov', 'mov', 'mp3', 'm4a']));

    titre('4. Les noms, les refus');
    const [r1, r2] = [await extrairePassage(P, media('téléphone.mp4'), 4.5, 5.5), await extrairePassage(P, media('téléphone.mp4'), 4.5, 5.5)];
    essai('le nom dit le rush et le passage', /^telephone-4,00-5,5\ds\.mp4$/.test(r1.nom) && r1.avant > 0.4 && r1.avant < 0.6, r1);
    essai('le même passage une seconde fois : un autre nom, rien n’est remplacé', r2.nom === r1.nom.replace(/\.mp4$/, '-2.mp4') && fs.existsSync(r1.chemin) && empreinte(r1.chemin) === empreinte(r2.chemin), r2.nom);
    const combien = fs.readdirSync(DOSSIER).length;
    fs.writeFileSync(s('faux.mp4'), 'pas une vidéo');
    const dits = [await refus(extrairePassage(P, {id: 'M9', type: 'image', nom: 'photo.jpg', chemin: s('photo.jpg')}, 0, 1)), await refus(extrairePassage(P, media('téléphone.mp4'), 3, 3)), await refus(extrairePassage(P, media('téléphone.mp4'), 9, 12)),
      await refus(extrairePassage(P, media('parti.mp4'), 0, 1)), await refus(extrairePassage(P, media('faux.mp4'), 0, 1)), await refus(extrairePassage(P, media('lpcm.m2ts'), 1, 2)),
      await refus(extrairePassage(P, {...media('une seule image complète.mp4'), duree: 30}, 27, 29))];
    essai('une photo, un passage vide ou hors du rush, un fichier parti ou illisible : dits en clair', /vidéo ou d’un son/.test(dits[0]) && dits[1] === 'Le passage est vide.' && dits[2] === 'Le passage est vide.' && /« parti\.mp4 » n’est plus là/.test(dits[3]) && /ne se lit pas/.test(dits[4]), dits);
    essai('un son qui deviendrait illisible (le LPCM d’un caméscope) : refusé, et la solution est dite', /ne se recopie pas sans réencoder\. Pose le passage au montage/.test(dits[5]), dits[5]);
    essai('une seule image complète, 27 s plus tôt : refusé aussi, au lieu de rendre tout le début', /trop peu d’images complètes.*plus de 20 s.*Pose le passage au montage/.test(dits[6]), dits[6]);
    const vrai = fs.statfsSync;
    fs.statfsSync = () => ({bavail: 1000, bsize: 1});
    const plein = await refus(extrairePassage(P, media('téléphone.mp4'), 4, 5));
    fs.statfsSync = vrai;
    essai('pas assez de place : dit avant d’écrire', /^Pas assez de place/.test(plein), plein);
    essai('… et aucun refus ne laisse de fichier', fs.readdirSync(DOSSIER).length === combien, fs.readdirSync(DOSSIER));

    titre('5. La route et la fenêtre');
    const {demarrerServeur} = await lib('serveur.mjs');
    const {changerReglages} = await lib('reglages.mjs');
    const {ajouterMedia} = await lib('medias.mjs');
    changerReglages({tuto_vu: true, accueil_vu: true});
    const ctx = {P, file: new FileDAttente(), app: false, natif: false, ouvrir(d) { ctx.P = new Projet(d); return ctx.P; }, projetVivant: (d) => (ctx.P?.racine === path.resolve(d) ? ctx.P : null), fermer() { ctx.P = null; }};
    const m = await ajouterMedia(P, s('téléphone.mp4'), ctx.file);
    await ctx.file.vide();
    ({serveur} = await demarrerServeur(ctx, {port: 0}));
    const base = `http://127.0.0.1:${serveur.address().port}`;
    const jeton = /name="derush-jeton" content="([^"]+)"/.exec(await (await fetch(base)).text())?.[1];
    const poster = async (p, corps) => { const r = await fetch(base + p, {method: 'POST', headers: {'x-derush-jeton': jeton, 'x-derush-fenetre': 'essai', 'content-type': 'application/json'}, body: json(corps)}); return {code: r.status, ...(await r.json())}; };
    const projetAvant = json([P.d.medias.length, P.d.montage]);
    const e1 = await poster('/api/gestes/extraire', {media: m.id, entree: 4.5, sortie: 5.5});
    essai('la route rend le fichier et ce qu’il faut en dire', e1.code === 200 && fs.existsSync(e1.chemin) && e1.debut === 4.004 && e1.avant === 0.496 && /Ko$/.test(e1.taille_lisible), e1);
    const e2 = await poster('/api/gestes/extraire', {media: 'M99', entree: 0, sortie: 1});
    const e3 = await poster('/api/gestes/extraire', {media: m.id, entree: 5, sortie: 5});
    essai('un média inconnu (404), un passage vide (400)', e2.code === 404 && e3.code === 400 && e3.erreur === 'Le passage est vide.', [e2, e3]);
    essai('ni les médias ni le montage n’ont changé', json([P.d.medias.length, P.d.montage]) === projetAvant);

    const {navigateurToile} = await lib('toile.mjs');
    const CHROME = navigateurToile();
    if (!CHROME) console.log('  – la fenêtre dans Chrome : sautée (Chrome introuvable ; DERUSH_CHROME=<programme> pour en donner un)');
    else {
      const CAPTURES = process.env.DERUSH_ESSAI_CAPTURES ? path.resolve(process.env.DERUSH_ESSAI_CAPTURES) : null;
      const PORT = await new Promise((ok, ko) => { const c = net.createServer(); c.on('error', ko); c.listen(0, '127.0.0.1', () => { const p = c.address().port; c.close(() => ok(p)); }); });
      chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--mute-audio', `--user-data-dir=${path.join(T, 'chrome')}`, '--window-size=1480,980', `--remote-debugging-port=${PORT}`, 'about:blank'],
        {stdio: 'ignore', env: {...process.env, HOME: MAISON_REELLE, USERPROFILE: MAISON_REELLE}});
      let ws = null;
      for (let i = 0; i < 120 && !ws; i++) {
        try { ws = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((e) => e.type === 'page')?.webSocketDebuggerUrl; } catch { /* Chrome démarre */ }
        if (!ws) await dormir(150);
      }
      if (!ws) throw new Error('Chrome ne répond pas');
      const sock = new WebSocket(ws);
      await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
      let num = 0;
      const attente = new Map();
      const erreursPage = [];
      sock.onmessage = (e) => {
        const j = JSON.parse(e.data);
        if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
        if (j.method === 'Runtime.exceptionThrown') erreursPage.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
        if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreursPage.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
      };
      const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++num; attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result))); sock.send(json({id, method, params})); });
      const js = async (expr) => { const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
      const jusqua = async (expr, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(`!!(${expr})`)) return true; await dormir(60); } return false; };
      const lire = (sel) => js(`(document.querySelector(${json(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`);
      const clic = (sel) => js(`(() => { const e = document.querySelector(${json(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
      const touche = async (t) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {type, key: t, code: `Key${t.toUpperCase()}`, text: type === 'keyDown' ? t : undefined, windowsVirtualKeyCode: t.toUpperCase().charCodeAt(0)}); };
      const capture = async (nom) => { if (!CAPTURES) return; await dormir(350); fs.mkdirSync(CAPTURES, {recursive: true}); const {data} = await cdp('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(CAPTURES, `${nom}.png`), Buffer.from(data, 'base64')); };
      await cdp('Runtime.enable');
      await cdp('Page.enable');
      // l'Explorateur est joué ici : jamais une vraie fenêtre
      await cdp('Page.addScriptToEvaluateOnNewDocument', {source: `(() => {
        window.__appels = [];
        const vrai = window.fetch.bind(window);
        window.fetch = async (url, o = {}) => {
          const u = String(url);
          if (o.method === 'POST') window.__appels.push({u, corps: (() => { try { return JSON.parse(o.body); } catch { return null; } })()});
          if (u === '/api/ouvrir') return new Response('{"ok":true}', {status: 200, headers: {'content-type': 'application/json'}});
          if (/^\\/api\\/(claude\\/(demander|ajouter)|conseil|moteurs\\/installer|lien)/.test(u)) return new Response('{"erreur":"coupé pendant l’essai"}', {status: 400, headers: {'content-type': 'application/json'}});
          return vrai(url, o);
        };
      })()`});
      await cdp('Page.navigate', {url: `${base}/`});
      if (!(await jusqua(`window.derush?.projet?.()?.medias?.length && document.querySelector('.carte-media[data-id="${m.id}"]')`, 30000))) throw new Error(`l’éditeur ne s’est pas ouvert : ${erreursPage.slice(0, 3).join(' | ')}`);
      await clic(`.carte-media[data-id="${m.id}"]`);
      essai('un rush ouvert sans passage choisi : pas de bouton « Extraire »', await jusqua("window.derush.ui().mode === 'rush' && document.querySelector('#actions-lecteur [data-a=ajouter]')") && !(await js("!!document.querySelector('#actions-lecteur [data-a=extraire]')")), await lire('#actions-lecteur'));
      const aller = async (t) => { await js(`(() => { const v = [...document.querySelectorAll('video')].find((e) => /${m.id}/.test(e.currentSrc || e.src)); v.pause(); v.currentTime = ${t}; return true; })()`); await jusqua(`(() => { const v = [...document.querySelectorAll('video')].find((e) => /${m.id}/.test(e.currentSrc || e.src)); return !v.seeking && Math.abs(v.currentTime - ${t}) < 0.02; })()`); };
      await jusqua(`[...document.querySelectorAll('video')].some((e) => /${m.id}/.test(e.currentSrc || e.src) && e.readyState >= 2)`);
      await aller(4.5);
      await touche('i');
      await aller(5.5);
      await touche('o');
      essai('un passage choisi (I, O) : le bouton paraît, entre « Tout le média » et « Par-dessus »', await jusqua("document.querySelector('#actions-lecteur [data-a=extraire]')")
        && json(await js("[...document.querySelectorAll('#actions-lecteur [data-a]')].map((b) => b.dataset.a)")) === json(['effacer-choix', 'extraire', 'dessus', 'ajouter']), await lire('#actions-lecteur'));
      const larges = [];
      for (const l of [1480, 1100, 900]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width: l, height: 900, deviceScaleFactor: 1, mobile: false});
        await dormir(150);
        larges.push([l, await js("(() => { const c = document.querySelector('#actions-lecteur').getBoundingClientRect(); return [...document.querySelectorAll('#actions-lecteur .btn')].every((b) => { const r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= -1 && r.right <= innerWidth + 1; }) && c.width > 0; })()")]);
        await capture(`1-passage-${l}`);
      }
      essai('les quatre boutons tiennent, même dans une petite fenêtre', larges.every(([, ok]) => ok), larges);
      await cdp('Emulation.setDeviceMetricsOverride', {width: 1480, height: 980, deviceScaleFactor: 1, mobile: false});
      const nombreAvant = fs.readdirSync(DOSSIER).length;
      const montageAvant = await js('JSON.stringify([window.derush.projet().montage, window.derush.projet().superpositions, window.derush.projet().medias.length])');
      await clic('#actions-lecteur [data-a=extraire]');
      const pret = await jusqua("document.querySelector('#notes .note .btn')", 20000);
      const dit = await lire('#notes .note:last-child span');
      essai('un clic : le fichier est là, et le message dit sa durée, son poids et d’où il part', pret && fs.readdirSync(DOSSIER).length === nombreAvant + 1 && /^Passage extrait sans perte \(.+, .+ Ko\), dans « passages » du projet\. Il commence 0,5 s plus tôt que ton choix/.test(dit), dit);
      await capture('2-extrait');
      await clic('#notes .note .btn');
      const montre = await js("window.__appels.filter((a) => a.u === '/api/ouvrir').at(-1)?.corps.chemin");
      essai('« Afficher » montre ce fichier dans l’Explorateur', !!montre && path.dirname(montre) === DOSSIER && fs.existsSync(montre), montre);
      essai('le montage et les médias n’ont pas bougé', (await js('JSON.stringify([window.derush.projet().montage, window.derush.projet().superpositions, window.derush.projet().medias.length])')) === montageAvant);
      const errs = erreursPage.filter((e) => !/favicon/i.test(e));
      essai('aucune erreur dans la page', !errs.length, errs.slice(0, 5));
    }
    const errServeur = journal.filter((l) => /TypeError|ReferenceError|SyntaxError/.test(l));
    essai('aucune erreur de programme côté serveur', !errServeur.length, errServeur.slice(0, 3));
  }
} catch (e) {
  essai(`l’essai a pu aller au bout (${e.message})`, false, e.stack?.split('\n').slice(0, 4).join(' | '));
} finally {
  try { chrome?.kill('SIGTERM'); } catch { /* déjà fermé */ }
  try { serveur?.close(); serveur?.closeAllConnections?.(); } catch { /* déjà fermé */ }
}
if (tombes.length) essai('aucune erreur perdue en route', false, tombes.map((e) => String(e?.message ?? e)).slice(0, 3));

console.log(`\n${bons} essais réussis sur ${total}`);
if (bons === total) {
  await dormir(300);
  fs.rmSync(T, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
} else console.log(`Dossier d’essai gardé : ${T}`);
process.exit(bons === total ? 0 : 1);
