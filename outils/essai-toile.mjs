#!/usr/bin/env node
// Dérush — les essais de la toile (lib/toile.mjs, lib/mouvement.mjs, outils/derush-toile.mjs, la route /toile du
// relais) : une page web qui dessine l'instant t, rendue image par image en vidéo.
// Sans navigateur : le serveur de la page (ce qu'il sert et ce qu'il refuse), les réglages de l'encodage, les pages de
// départ, la mesure du mouvement, la commande et le relais. Avec un navigateur (ESSAI_TOILE_CHROME ou DERUSH_CHROME,
// sinon Chrome, Edge ou Brave de l'ordinateur) : de vrais rendus, le contrat, l'horloge, la transparence, la boucle,
// le fluide et le moteur de dessin. Les pages « croquis » et « particules » demandent leurs bibliothèques :
// ESSAI_TOILE_LIBS=<un node_modules avec three, three.quarks, quarks.core et roughjs>. Les douze pages des ateliers
// d'animation demandent en plus leurs moteurs : ESSAI_TOILE_ATELIERS=<le dossier moteurs/animations d'une installation>
// (ils sont copiés dans le dossier d'essai, l'installation n'est pas touchée).
//   node outils/essai-toile.mjs [dossier où créer le dossier d'essai]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-toile.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(base, 'derush-essai-toile-')));
const chrome = process.env.ESSAI_TOILE_CHROME || process.env.DERUSH_CHROME || null;
const libs = process.env.ESSAI_TOILE_LIBS || process.env.DERUSH_TOILE_LIBS || null;
Object.assign(process.env, {DERUSH_SUPPORT: path.join(tmp, 'support'), ...(chrome ? {DERUSH_CHROME: chrome} : {}), ...(libs ? {DERUSH_TOILE_LIBS: libs} : {})});
for (const k of ['DERUSH_RELAIS', 'DERUSH_RELAIS_BOITE', 'DERUSH_RELAIS_JETON', 'CODEX_SANDBOX']) delete process.env[k];
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const T = await imp('toile.mjs');
const M = await imp('mouvement.mjs');
const {FFMPEG, FFPROBE, effacer, PORTS_REFUSES, portLibreIci, ecouterIci} = await imp('outils.mjs');
const CMD = path.join(D, 'outils', 'derush-toile.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 700)}` : ''}`); } };
const cmd = (args, cwd = tmp, env = {}) => { const r = spawnSync(process.execPath, [CMD, ...args], {cwd, env: {...process.env, ...env}, encoding: 'utf8', timeout: 10 * 60e3}); return {code: r.status, out: r.stdout ?? '', err: r.stderr ?? ''}; };
// la même, sans bloquer ce programme (il porte le relais que la commande appelle)
const cmdSuivie = (args, cwd = tmp, env = {}) => new Promise((fin) => {
  const p = spawn(process.execPath, [CMD, ...args], {cwd, env: {...process.env, ...env}});
  let out = '';
  let err = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { err += d; });
  p.on('close', (code) => fin({code, out, err}));
});
const refus = (f) => { try { f(); return null; } catch (e) { return e.message; } };
const ecrire = (f, t) => { fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, t); return f; };
const taillePng = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const sonde = (f) => { const r = spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,pix_fmt,width,height,color_space,color_range,nb_read_frames,r_frame_rate:stream_tags=alpha_mode', '-of', 'json', f], {encoding: 'utf8'}); try { return JSON.parse(r.stdout).streams[0]; } catch { return {}; } };
const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
// deux rendus de la même image : au bit près, ou à un arrondi de la carte graphique près (lib/toile.mjs, memeRendu)
const memesRendus = async (a, b) => md5(a) === md5(b) || T.memeRendu(await T.differenceImages(a, b));
const demander = (url, {methode = 'GET', entetes = {}, corps = null} = {}) => new Promise((fin) => {
  const u = new URL(url);
  const r = http.request({host: u.hostname, port: u.port, path: u.pathname + u.search, method: methode, headers: entetes}, (res) => { const m = []; res.on('data', (d) => m.push(d)); res.on('end', () => fin({code: res.statusCode, entetes: res.headers, corps: Buffer.concat(m)})); });
  r.on('error', (e) => fin({code: 0, erreur: e.message}));
  if (corps) r.write(corps);
  r.end();
});
// une page d'essai : un rond qui traverse, dessiné comme une fonction de t
const PAGE = (corps, toile = '{duree: 2, fps: 30, largeur: 640, hauteur: 360}') => `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#101418"><canvas id="c" width="640" height="360"></canvas><script>
const c = document.getElementById('c').getContext('2d');
window.toile = ${toile};
const fond = () => { c.fillStyle = '#101418'; c.fillRect(0, 0, 640, 360); };
const rond = (x, y = 180) => { c.fillStyle = '#ff7a3c'; c.beginPath(); c.arc(x, y, 40, 0, 7); c.fill(); };
${corps}
window.__ready = true;
</script>`;

console.log('Les chemins et les réglages');
essai('un chemin reste dans son dossier ; « .. », un chemin codé, une barre oblique inverse ou un octet nul sont refusés',
  T.cheminDans(tmp, '/a/b.js') === path.join(tmp, 'a', 'b.js') && T.cheminDans(tmp, '/../x') === null && T.cheminDans(tmp, '/%2e%2e/x') === null && T.cheminDans(tmp, '/a\\..\\x') === null && T.cheminDans(tmp, '/a%00b') === null && T.cheminDans(tmp, '/%zz') === null);
essai('les paramètres de la page : « film=gallery&w=1080 » passe ; une espace, un chevron ou un dièse sont refusés',
  T.requeteSure('film=gallery&w=1080') === '&film=gallery&w=1080' && T.requeteSure('') === '' && T.requeteSure('?a=1') === '&a=1' && ['a=1 b', 'a=<x>', 'a=1#x', 'a=x\\y', 'x'.repeat(700)].every((q) => /illisibles/.test(refus(() => T.requeteSure(q)) ?? '')));
{
  // un nom rangé dans un dossier doit passer (243 effets PixelFX s'écrivent « famille/nom ») ; en sortir, jamais
  const ranges = ['effet=ui/confetti&graine=11', 'modele=objets/vase.ply', 'effet=ui%2Fconfetti', 'dossier=sous/dossier/', 'taille=50%25', 'taille=50%', 'titre=fin...', 'ratio=16:9', 'a=x..y'];
  essai('un nom rangé dans un dossier passe (« effet=ui/confetti »), écrit tel quel ou codé', ranges.every((q) => T.requeteSure(q) === `&${q}`), ranges.filter((q) => refus(() => T.requeteSure(q))));
  const sorties = ['a=../x', 'a=x/../y', 'a=x/..', 'a=..', 'a=b&c=../d', 'a=..%2Fx', 'a=%2e%2e/x', 'a=%2E%2E%2Fx', 'a=%252e%252e%252fx', 'a=%25252e%25252e%25252fx', 'a=x/..+/y', 'a=x/%20..%20/y',
    'a=x%5Cy', 'a=x%255Cy', 'a=C:%5CWindows', 'a=C:/Windows', 'a=/etc/passwd', 'a=%2Fetc%2Fpasswd', '/a=1', 'a=http://exemple.fr/x', 'a=https:%2F%2Fexemple.fr', 'a=//exemple.fr/x', 'a=%2F%2Fexemple.fr', 'a=file:/x', 'a=data:text/html,x'];
  const passees = sorties.filter((q) => !/hors du dossier prévu/.test(refus(() => T.requeteSure(q)) ?? ''));
  essai('mais rien n’en sort : « .. », barre oblique inverse, chemin complet, lecteur ou adresse sont refusés, même codés plusieurs fois', passees.length === 0, passees);
  // la page décode chaque « %xx » pour lui-même : un « % » isolé ailleurs dans le texte ne doit pas cacher les autres
  const caches = ['taille=50%&a=%2e%2e/x', 'a=%2e%2e%2Fx&taille=50%', 'a=50%&b=x%5Cy', 'a=%&b=%252e%252e/x', 'a=%zz&b=%2Fetc'];
  const vus = caches.filter((q) => /hors du dossier prévu/.test(refus(() => T.requeteSure(q)) ?? ''));
  essai('… même à côté d’un « % » isolé (« taille=50% »), qui passe toujours avec un nom rangé dans un dossier', vus.length === caches.length && T.requeteSure('taille=50%&effet=ui%2Fconfetti') === '&taille=50%&effet=ui%2Fconfetti', caches.filter((q) => !vus.includes(q)));
}
const mp4 = T.argsEncodage('f.mp4', {fps: 30}).join(' ');
essai('un MP4 : H.264, les couleurs de la vidéo HD étiquetées (BT.709, plage « tv »), prêt à être lu partout',
  /libx264/.test(mp4) && /out_color_matrix=bt709:out_range=tv/.test(mp4) && /setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709/.test(mp4) && /yuv420p/.test(mp4) && /\+faststart/.test(mp4) && /-an/.test(mp4), mp4);
essai('un fond transparent : refusé en MP4, ProRes 4444 en .mov, VP9 en .webm',
  /transparence/.test(refus(() => T.argsEncodage('f.mp4', {fps: 30, transparent: true})) ?? '') && /prores_ks.*yuva444p10le/.test(T.argsEncodage('f.mov', {fps: 30, transparent: true}).join(' ')) && /libvpx-vp9.*yuva420p/.test(T.argsEncodage('f.webm', {fps: 30, transparent: true}).join(' ')));
const flou = T.argsEncodage('f.mp4', {fps: 30, flou: 8, son: 'm.mp3'}).join(' ');
essai('le flou de mouvement mélange 8 images par image ; un son est posé et coupé à la durée de la vidéo', /-framerate 240/.test(flou) && /tmix=frames=8/.test(flou) && /-i m\.mp3/.test(flou) && /-shortest/.test(flou) && /-r 30/.test(flou), flou);
{
  // le mélange se fait en lumière : la moitié d'un blanc et d'un noir donne 188 (une caméra), pas 128 (la moitié du nombre)
  const D2 = path.join(tmp, 'flou');
  fs.mkdirSync(D2, {recursive: true});
  const image = (nom, couleur, format = 'rgb24') => spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${couleur}:s=8x8:r=1:d=1,format=${format}`, '-frames:v', '1', path.join(D2, nom)]);
  const melanger = (motif, n, transparent, format) => [...spawnSync(FFMPEG, ['-v', 'error', '-framerate', String(n), '-i', path.join(D2, motif), '-vf', [...T.filtresFlou(n, transparent), `format=${format}`].join(','), '-frames:v', '1', '-f', 'rawvideo', 'pipe:1']).stdout.subarray(0, format === 'rgba' ? 4 : 3)];
  image('m1.png', 'white'); image('m2.png', 'black');
  image('a1.png', 'red', 'rgba'); image('a2.png', 'black@0', 'rgba');
  for (const k of [1, 2]) image(`g${k}.png`, '0x3a7bd0');
  const moitie = melanger('m%d.png', 2, false, 'rgb24'), bord = melanger('a%d.png', 2, true, 'rgba'), tenu = melanger('g%d.png', 2, false, 'rgb24');
  essai('le flou mélange de la lumière : moitié blanc, moitié noir donne 188 ; une image tenue ressort identique', moitie.every((v) => v === 188) && tenu.join() === '58,123,208', [moitie, tenu]);
  essai('sur un fond transparent, un rouge qui passe reste rouge à ses bords (avant : une frange sombre)', bord.join() === '255,0,0,128', bord);
  essai('sans flou, aucun filtre de plus', T.filtresFlou(1).length === 0 && !/tmix|lutrgb/.test(mp4));
}
essai('une sortie qui n’est ni .mp4, ni .mov, ni .webm est refusée', /\.mp4, un \.mov/.test(refus(() => T.argsEncodage('f.gif', {fps: 30})) ?? ''));
{
  // Deux rendus du même instant : la carte graphique ne donne pas toujours le même dernier bit à un point (sur un PC,
  // le moteur de dessin en change une dizaine sur deux millions à chaque rendu). Des images faites au point près le disent.
  const gris = (nom, rouge, taille = '200x100') => {
    const fichier = path.join(tmp, 'ecarts', nom);
    fs.mkdirSync(path.dirname(fichier), {recursive: true});
    spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=s=${taille},format=gbrp,geq=r='${rouge}':g=128:b=128`, '-frames:v', '1', fichier]);
    return fichier;
  };
  const uni = gris('uni.png', '128');
  const ecart = (nom, rouge, taille) => T.differenceImages(uni, gris(nom, rouge, taille)).catch((e) => e.message);
  const pareil = await ecart('pareil.png', '128');
  const arrondi = await ecart('arrondi.png', '128+lt(X,3)*eq(Y,5)');
  const franc = await ecart('franc.png', '128+3*eq(X,3)*eq(Y,5)');
  const large = await ecart('large.png', '128+lt(X,20)*lt(Y,20)');
  const autreTaille = await ecart('petit.png', '128', '100x100');
  essai('ce qui sépare deux images est compté point par point : rien, 3 points de 1/255, 1 point de 3/255, 400 points de 1/255',
    pareil.points === 0 && pareil.max === 0 && arrondi.points === 3 && arrondi.max === 1 && franc.points === 1 && franc.max === 3 && large.points === 400 && large.max === 1 && Math.abs(large.part - 0.02) < 1e-9, [pareil, arrondi, franc, large]);
  essai('seul un arrondi de la carte graphique reste « la même image » : quelques points au dernier bit, ni un point franchement différent, ni trop de points',
    T.memeRendu(pareil) && T.memeRendu(arrondi) && !T.memeRendu(franc) && !T.memeRendu(large) && /n’a pas pu comparer/.test(String(autreTaille)), [arrondi, franc, large, autreTaille]);
}
{
  // Un rendu coupé net (Dérush fermé, panne de courant) laisse le profil du navigateur dans le dossier temporaire de
  // l'ordinateur. Le rendu suivant retire ceux de plus d'un jour ; un profil récent sert peut-être encore.
  const dossierDate = (prefixe, age) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), prefixe));
    fs.writeFileSync(path.join(d, 'Local State'), '{}');
    const quand = new Date(Date.now() - age);
    fs.utimesSync(d, quand, quand);
    return d;
  };
  const JOUR = 24 * 3600000;
  const vieux = dossierDate('derush-toile-', 2 * JOUR), recent = dossierDate('derush-toile-', 3600000), autre = dossierDate('derush-autre-', 3 * JOUR);
  const retires = T.menageProfils();
  for (let k = 0; k < 50 && fs.existsSync(vieux); k++) await new Promise((ok) => setTimeout(ok, 100));
  essai('un profil de navigateur resté plus d’un jour dans le dossier temporaire part au rendu suivant ; un profil récent et les autres dossiers restent ; une fois par heure au plus',
    retires >= 1 && !fs.existsSync(vieux) && fs.existsSync(recent) && fs.existsSync(autre) && T.menageProfils() === 0, {retires, vieux: fs.existsSync(vieux), recent: fs.existsSync(recent), autre: fs.existsSync(autre)});
  for (const d of [vieux, recent, autre]) fs.rmSync(d, {recursive: true, force: true});
}

console.log('Le serveur de la page');
const site = path.join(tmp, 'site');
ecrire(path.join(site, 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + 240 * t); };'));
ecrire(path.join(site, 'lib', 'util.js'), '// le dossier lib de la page');
ecrire(path.join(tmp, 'secret.txt'), 'secret');
const fausses = path.join(tmp, 'libs');
ecrire(path.join(fausses, 'three', 'package.json'), '{"name": "three", "version": "0.0.1"}');
ecrire(path.join(fausses, 'three', 'build', 'three.module.js'), 'export const REVISION = "essai";');
{
  // le système donne n'importe quel port libre ; Chrome en refuse dix-neuf (net::ERR_UNSAFE_PORT), et « fetch » les mêmes
  const mauvais = (await Promise.all(PORTS_REFUSES.map((p) => fetch(`http://127.0.0.1:${p}/`, {signal: AbortSignal.timeout(2000)}).then(() => false, (e) => /bad port/i.test(e.cause?.message ?? ''))))).filter(Boolean).length;
  const donnes = [6667, 6668, 51234], tenus = [], demandes = [];
  const port = await portLibreIci(() => {
    const p = donnes.shift();
    return {once() {}, listen(d, hote, ok) { demandes.push([d, hote, tenus.length].join(' ')); tenus.push(p); ok(); }, address: () => ({port: p}), close(ok) { tenus.splice(tenus.indexOf(p), 1); ok(); }};
  });
  essai('un port que les navigateurs refusent n’est jamais pris : il reste tenu pendant que le système en donne un autre, puis tout est rendu',
    port === 51234 && demandes.join() === '0 127.0.0.1 0,0 127.0.0.1 1,0 127.0.0.1 2' && !tenus.length && mauvais >= PORTS_REFUSES.length - 2, {port, demandes, tenus, mauvais});
  let coups = 0;
  const pris = {once(_, ko) { this.ko = ko; }, listen(p, hote, ok) { if (++coups === 1) this.ko(Object.assign(new Error('pris'), {code: 'EADDRINUSE'})); else ok(); }};
  const second = await ecouterIci(pris);
  const casse = {once(_, ko) { this.ko = ko; }, listen() { this.ko(Object.assign(new Error('refusé'), {code: 'EACCES'})); }};
  essai('un port pris par un autre programme entre-temps : un autre est demandé ; toute autre erreur est rendue telle quelle',
    Number.isInteger(second) && coups === 2 && await ecouterIci(casse).then(() => false, (e) => e.code === 'EACCES'), {second, coups});
}
{
  const s = await T.serveurToile({racine: site, libs: fausses});
  const page = await demander(`${s.origine}/index.html`);
  essai('il sert la page, sur cet ordinateur seulement (127.0.0.1), sans mise en cache', /^http:\/\/127\.0\.0\.1:\d+$/.test(s.origine) && page.code === 200 && /text\/html/.test(page.entetes['content-type']) && page.entetes['cache-control'] === 'no-store');
  const dehors = await Promise.all(['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '//secret.txt'].map((u) => demander(`${s.origine}${u}`)));
  essai('rien ne sort du dossier de la page', dehors.every((r) => r.code === 404 || r.code === 400), dehors.map((r) => r.code));
  const ecrit = await demander(`${s.origine}/index.html`, {methode: 'POST', corps: 'x'});
  const autre = await demander(`${s.origine}/index.html`, {entetes: {host: 'exemple.com'}});
  essai('lecture seule (POST refusé) ; une demande qui ne vient pas par l’adresse de cet ordinateur est refusée', ecrit.code === 405 && autre.code === 403, [ecrit.code, autre.code]);
  const sien = await demander(`${s.origine}/lib/util.js`);
  const lib = await demander(`${s.origine}/lib/three/build/three.module.js`);
  const inconnue = await demander(`${s.origine}/lib/lodash/lodash.js`);
  const horsLib = await demander(`${s.origine}/lib/three/../../secret.txt`);
  essai('le dossier « lib » de la page passe d’abord ; ensuite les bibliothèques du moteur de rendu, celles de la liste seulement',
    sien.code === 200 && /dossier lib de la page/.test(String(sien.corps)) && lib.code === 200 && /REVISION/.test(String(lib.corps)) && /javascript/.test(lib.entetes['content-type']) && inconnue.code === 404 && horsLib.code === 404, [sien.code, lib.code, inconnue.code, horsLib.code]);
  const moteur = await demander(`${s.origine}/tableaux/engine.js`);
  const police = await demander(`${s.origine}/polices/anton-400.woff2`);
  essai('le moteur de dessin (« /tableaux/ ») et les polices de Dérush (« /polices/ ») sont servis', moteur.code === 200 && moteur.corps.length > 5000 && police.code === 200 && police.entetes['content-type'] === 'font/woff2', [moteur.code, police.code]);
  const morceau = await demander(`${s.origine}/index.html`, {entetes: {range: 'bytes=0-9'}});
  essai('un morceau de fichier (une vidéo lue dans la page)', morceau.code === 206 && morceau.corps.length === 10 && /^bytes 0-9\//.test(morceau.entetes['content-range']));
  essai('ce qui manque est noté, et dit en clair (une bibliothèque hors liste, un fichier oublié)', s.manquants.includes('/lib/lodash/lodash.js') && /n’est pas dans la liste/.test(T.direManquants(['/lib/lodash/lodash.js'], fausses)[0]) && /pas encore dans le moteur de rendu/.test(T.direManquants(['/lib/roughjs/bundled/rough.esm.js'], fausses)[0]) && /introuvable/.test(T.direManquants(['/fond.jpg'], fausses)[0]), s.manquants);
  // une toile copiée d'un autre ordinateur demande un atelier qui n'est pas ici : la phrase donne la commande qui l'installe
  const absents = T.direManquants(['/animations/pixel/src/core/index.js', '/animations/idol/idol/sdk.py', '/animations/aquarelle/x.js'], fausses);
  essai('un atelier de dessin absent est nommé, avec la commande qui l’installe ; un moteur privé ou un nom inconnu ne propose rien',
    /l’atelier PixelFX n’est pas installé sur cet ordinateur \(derush-animation installer pixel\)$/.test(absents[0]) && absents.slice(1).every((phrase) => / : introuvable$/.test(phrase)), absents);
  await s.fermer();
}

console.log('Les pages de départ');
const gab = T.gabarits();
essai('les dix-huit pages de départ gardent leur ordre et décrivent leur usage', gab.map((g) => g.nom).join(',') === 'vide,croquis,particules,encre,tableau,personnage,pixel,papier,manga,explication,esquisse,icones,dessin,motion-canvas,objet-3d,plateau,lumiere,mascotte' && gab.every((g) => g.titre && g.pour), gab.map((g) => g.nom));
essai('les simulations le disent (particules, encre) ; chaque page nomme ses bibliothèques', gab.filter((g) => g.suite).map((g) => g.nom).join(',') === 'particules,encre' && gab.find((g) => g.nom === 'croquis').bibliotheques.includes('roughjs') && gab.find((g) => g.nom === 'particules').bibliotheques.includes('three.quarks'));
const copie = T.copierGabarit('tableau', path.join(tmp, 'g-tableau'));
essai('une page de départ se copie avec l’aide commune (toile.js), sans son fichier de description', copie.fichiers.join(',') === ['film.js', 'index.html', path.join('scenes', 'champ.js'), 'toile.js'].sort().join(',') && !fs.existsSync(path.join(tmp, 'g-tableau', 'gabarit.json')), copie.fichiers);
{
  // deux pages partagent un même atelier : chacune le nomme, et reçoit ce qui leur est commun
  const lum = T.copierGabarit('lumiere', path.join(tmp, 'g-lumiere')), masc = T.copierGabarit('mascotte', path.join(tmp, 'g-mascotte'));
  essai('« lumiere » et « mascotte » partagent un atelier : le même moteur à installer, les mêmes fichiers communs', gab.filter((g) => g.atelier === 'lumiere').map((g) => g.nom).join() === 'lumiere,mascotte' && gab.find((g) => g.nom === 'pixel').atelier === 'pixel' && gab.find((g) => g.nom === 'vide').atelier === null
    && [lum, masc].every((c) => ['film.js', 'formes.js', 'toile.js', 'index.html'].every((f) => c.fichiers.includes(f)) && !c.fichiers.includes('gabarit.json')) && masc.fichiers.includes('acteur.js') && lum.fichiers.includes('daruma.js'), [lum.fichiers, masc.fichiers]);
}
essai('jamais par-dessus des fichiers ; un nom inconnu donne la liste', /déjà des fichiers/.test(refus(() => T.copierGabarit('vide', path.join(tmp, 'g-tableau'))) ?? '') && /vide, croquis, particules, encre, tableau/.test(refus(() => T.copierGabarit('aquarelle', path.join(tmp, 'x'))) ?? ''));
{
  const aide = await import(pathToFileURL(path.join(D, 'modeles', 'toiles', '_commun', 'toile.js')).href);
  const e = aide.bezier(0.16, 1, 0.3, 1);
  const r = (z) => Array.from({length: 300}, (_, i) => aide.ressort(i / 100, {amorti: z}));
  essai('l’aide commune : une courbe d’entrée part vite et se pose ; un ressort amorti à 1 ne dépasse pas, à 0,5 il rebondit',
    e(0) === 0 && e(1) === 1 && e(0.25) > 0.75 && Math.max(...r(1)) <= 1.0001 && Math.max(...r(0.5)) > 1.1 && Math.abs(r(0.5).at(-1) - 1) < 0.01 && Math.abs(r(1).at(-1) - 1) < 0.01);
  const a = aide.alea(42), b = aide.alea(42);
  essai('le hasard a une graine : la même suite à chaque fois', [a(), a(), a()].join() === [b(), b(), b()].join() && aide.hasard(3, 7) === aide.hasard(3, 7) && aide.hasard(3, 7) !== aide.hasard(3, 8) && aide.tenu(0.37, 30, 3) === 0.3 && aide.battements({bpm: 120, fps: 30}).images === 15);
  // la largeur de scène que la caméra embrasse, pour un angle vertical (en degrés) et une forme d'image (largeur / hauteur)
  const largeurVue = (angle, forme) => Math.tan(angle * Math.PI / 360) * forme;
  const debout = aide.champVertical(33, 9 / 16);
  essai('une caméra 3D dans une image verticale : elle s’ouvre pour garder toute la largeur de la scène ; en 16:9 ou plus large, rien ne change',
    aide.champVertical(33, 16 / 9) === 33 && aide.champVertical(33, 2.39) === 33 && debout > 33 && debout < 180 && Math.abs(largeurVue(debout, 9 / 16) - largeurVue(33, 16 / 9)) < 1e-9, debout);
}

console.log('La commande');
const aideCmd = cmd(['--help']);
essai('l’aide dit le contrat, les simulations, l’horloge et la méthode', aideCmd.code === 0 && /window\.renderAt = \(t\)/.test(aideCmd.out) && /window\.toile\.suite = true/.test(aideCmd.out) && /--horloge/.test(aideCmd.out) && /derush-toile verifier/.test(aideCmd.out) && /Rien ne vient d'Internet/.test(aideCmd.out));
essai('une commande ou une option inconnue arrête tout, avec son nom', cmd(['peindre']).code === 1 && /commande inconnue : peindre/.test(cmd(['peindre']).err) && /option inconnue : --vite/.test(cmd(['rendre', 'site/index.html', '-o', 'x.mp4', '--vite']).err));
const listeCmd = cmd(['gabarits']);
essai('l’aide dit le son déclaré par la page, la musique et la relecture', /window\.toile\.sons/.test(aideCmd.out) && /--musique/.test(aideCmd.out) && /derush-toile relire/.test(aideCmd.out) && /18 pages de départ/.test(aideCmd.out));
essai('« gabarits » liste les pages de départ, « gabarit » en copie une', listeCmd.code === 0 && /croquis/.test(listeCmd.out) && /simulation/.test(listeCmd.out) && cmd(['gabarit', 'vide', 'g-vide']).code === 0 && fs.existsSync(path.join(tmp, 'g-vide', 'index.html')) && fs.existsSync(path.join(tmp, 'g-vide', 'toile.js')));
const bib = cmd(['bibliotheques'], tmp, {DERUSH_TOILE_LIBS: fausses});
essai('« bibliotheques » dit ce qui est installé et donne la carte d’import', bib.code === 0 && /three\s+0\.0\.1/.test(bib.out) && /roughjs\s+pas encore installée/.test(bib.out) && /<script type="importmap">/.test(bib.out) && /"three":"\/lib\/three\/build\/three\.module\.js"/.test(bib.out), bib.out.slice(0, 300));

console.log('La mesure du mouvement');
const ff = (args) => spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], {encoding: 'utf8'});
const v1 = path.join(tmp, 'v1.mp4');
ff(['-f', 'lavfi', '-i', 'color=c=0x202020:s=640x360:r=30:d=1', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=2', '-f', 'lavfi', '-i', 'color=c=white:s=640x360:r=30:d=0.5', '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0,format=yuv420p', '-c:v', 'libx264', '-crf', '18', v1]);
const m1 = await M.mesurerMouvement(v1);
essai('un passage figé d’une seconde est trouvé, avec ses temps', m1.ok && m1.figes.length === 1 && m1.figes[0].de === 0 && Math.abs(m1.figes[0].a - 1) < 0.05 && /figée à un endroit/.test(m1.attention.join(' ')), m1.figes);
essai('les images vides (un aplat uni) de plus de 3 images sont trouvées', m1.vides.length === 2 && m1.vides[0].images >= 28 && /images vides/.test(m1.attention.join(' ')), m1.vides);
essai('le mouvement seconde par seconde : un point quand rien ne bouge, une barre sinon', m1.graphe.length === 4 && m1.graphe.at(-1) === '·' && m1.graphe[1] !== '·', m1.graphe);
const v2 = path.join(tmp, 'v2.mp4');
ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=2', '-vf', 'tpad=stop_mode=clone:stop_duration=2,format=yuv420p', '-c:v', 'libx264', '-crf', '18', v2]);
const m2 = await M.mesurerMouvement(v2);
essai('une fin tenue plus de 1,4 s est dite (2,0 s ici), sans compter comme un passage figé de plus', m2.ok && Math.abs(m2.fin_tenue_s - 2) < 0.1 && /fin est tenue 2\.0 s/.test(m2.attention.join(' ')) && !/figée à/.test(m2.attention.join(' ')) && !m2.vides.length, [m2.fin_tenue_s, m2.attention]);
const v3 = path.join(tmp, 'v3.mp4');
ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=0.1', '-vf', 'trim=end_frame=1,tpad=stop_mode=clone:stop_duration=3,format=yuv420p', '-c:v', 'libx264', '-crf', '18', v3]);
const m3 = await M.mesurerMouvement(v3);
essai('une vidéo qui ne bouge pas du tout est dite « image fixe »', m3.ok && m3.part_figee > 0.98 && /ne bouge pas du tout/.test(m3.attention.join(' ')) && m3.attention.length === 1, m3.attention);
const v4 = path.join(tmp, 'v4.mp4');
ff(['-f', 'lavfi', '-i', 'color=c=0x606060:s=640x360:r=30:d=3', '-f', 'lavfi', '-i', 'color=c=white:s=6x6:r=30:d=3', '-filter_complex', "[0:v][1:v]overlay=x='20+t*40':y=180,format=yuv420p", '-c:v', 'libx264', '-crf', '18', v4]);
const m4 = await M.mesurerMouvement(v4);
essai('un détail seul qui bouge (un point de 6 pixels) : pas « figé », mais « presque rien ne bouge », dit à part', m4.ok && m4.figes.length === 0 && m4.calmes.length === 1 && m4.calmes[0].duree > 2.5 && /Presque rien ne bouge/.test(m4.attention.join(' ')) && !/est figée/.test(m4.attention.join(' ')) && !m4.graphe.includes('·'), [m4.figes, m4.calmes, m4.graphe]);
const cm = cmd(['mouvement', 'v1.mp4']);
essai('« derush-toile mouvement » l’écrit en clair, et en JSON sur demande', cm.code === 0 && /Passages figés \(1\)/.test(cm.out) && /Images vides : 0:00\.0/.test(cm.out) && /Fin tenue : 0\.5 s/.test(cm.out) && JSON.parse(cmd(['mouvement', 'v2.mp4', '--json']).out).fin_tenue_s > 1.9, cm.out.slice(0, 300));
essai('une vidéo absente ou illisible : une phrase, pas une trace', cmd(['mouvement', 'absente.mp4']).code === 1 && /introuvable/.test(cmd(['mouvement', 'absente.mp4']).err) && (await M.mesurerMouvement(path.join(tmp, 'secret.txt'))).ok === false);

console.log('Le relais, pour une IA dans un bac à sable');
const {ouvrirRelais} = await imp('relais.mjs');
const atelier = path.join(tmp, 'atelier');
ecrire(path.join(atelier, 'toile', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + 240 * t); };'));
ecrire(path.join(tmp, 'dehors', 'index.html'), PAGE('window.renderAt = (t) => { fond(); };'));
const relais = await ouvrirRelais(atelier, {lisibles: [atelier]});
const viaRelais = async (corps, jeton = relais.jeton) => {
  const r = await demander(`${relais.url}/toile`, {methode: 'POST', entetes: {'x-derush-relais': jeton, 'content-type': 'application/json'}, corps: JSON.stringify(corps)});
  const ligne = String(r.corps ?? '').split('\n').reverse().find((l) => l.startsWith('##DERUSH-TOILE'));
  return {code: r.code, ...(ligne ? JSON.parse(/^##DERUSH-TOILE (.*)##\s*$/.exec(ligne.trim())[1]) : {})};
};
essai('sans le jeton de ce travail : refusé', (await viaRelais({args: ['gabarits'], cwd: '.'}, 'faux')).code === 403);
const r1 = await viaRelais({args: ['images', path.join(tmp, 'dehors', 'index.html')], cwd: '.'});
const r2 = await viaRelais({args: ['rendre', 'toile/index.html', '-o', path.join(tmp, 'dehors', 'film.mp4')], cwd: '.'});
const r3 = await viaRelais({args: ['images', 'toile/index.html', '--racine', tmp], cwd: '.'});
const r4 = await viaRelais({args: ['images', 'toile/index.html'], cwd: '..'});
const r5 = await viaRelais({args: ['mouvement', 'x.mp4'], cwd: '.'});
essai('une page, une sortie, un dossier servi ou un dossier de départ hors du dossier de travail : refusés', [r1, r2, r3, r4].every((r) => r.ok === false) && /dossier de travail/.test(r1.message) && /-o doit rester/.test(r2.message) && /--racine doit rester/.test(r3.message), [r1.message, r2.message, r3.message, r4.message]);
essai('seules les commandes qui ont besoin du navigateur passent par le relais', r5.ok === false && /ne passe pas par le relais/.test(r5.message));
fs.symlinkSync(path.join(tmp, 'secret.txt'), path.join(atelier, 'toile', 'lien.txt'));
const r6 = await viaRelais({args: ['images', 'toile/index.html'], cwd: '.'});
essai('un lien du dossier de la page vers un fichier que l’IA n’a pas le droit de lire : refusé (il passerait dans la vidéo)', r6.ok === false && /toile\/lien\.txt/.test(r6.message) && /pas le droit de lire/.test(r6.message), r6.message);
fs.rmSync(path.join(atelier, 'toile', 'lien.txt'));
const r7 = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'rendu/x.mp4', '--son', path.join(tmp, 'secret.txt')], cwd: '.'});
essai('un son hors de ce que l’IA a le droit de lire : refusé', r7.ok === false && /le son doit être/.test(r7.message), r7.message);
const r7b = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'rendu/x.mp4', '--musique', path.join(tmp, 'secret.txt')], cwd: '.'});
const r7c = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'rendu/x.mp4', '--relire', path.join(tmp, 'dehors', 'relu')], cwd: '.'});
essai('une musique illisible pour l’IA, une relecture hors du dossier de travail : refusées', r7b.ok === false && /la musique doit être/.test(r7b.message) && r7c.ok === false && /--relire doit rester/.test(r7c.message) && !fs.existsSync(path.join(tmp, 'dehors', 'relu')), [r7b.message, r7c.message]);
const r8 = await viaRelais({args: ['gabarit', 'vide', 'nouvelle'], cwd: '.'});
essai('« gabarit » par le relais : la page de départ arrive dans le dossier de travail', r8.ok === true && r8.code === 0 && fs.existsSync(path.join(atelier, 'nouvelle', 'index.html')) && /Toile créée/.test(r8.sortie), r8);
// le relais lit les arguments comme la commande les lira (essayé le 11 déc. 2026 : « --son -o <dehors> » faisait écrire
// la vidéo hors du dossier de travail, « --son --racine <dehors> » faisait servir un autre dossier à la page)
fs.writeFileSync(path.join(atelier, '-o'), '');
fs.writeFileSync(path.join(atelier, '--racine'), '');
const r9 = await viaRelais({args: ['rendre', 'toile/index.html', '--son', '-o', path.join(tmp, 'dehors', 'film2.mp4')], cwd: '.'});
const r10 = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'rendu/x.mp4', '--son', '--racine', tmp], cwd: '.'});
const r11 = await viaRelais({args: ['images', 'toile/index.html', '--inconnue'], cwd: '.'});
const r12 = await viaRelais({args: ['gabarit', 'vide', 'autre', '--fps', '12'], cwd: '.'});
const r13 = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'rendu/a.mp4', '--sortie', 'rendu/b.mp4', '-o', 'rendu/c.mp4'], cwd: '.'});
essai('une option glissée comme valeur d’une autre (« --son -o <dehors> », « --son --racine <dehors> ») : refusée, rien n’est écrit dehors',
  r9.ok === false && /ne peut pas commencer par « - »/.test(r9.message) && r10.ok === false && /ne peut pas commencer par « - »/.test(r10.message) && !fs.existsSync(path.join(tmp, 'dehors', 'film2.mp4')), [r9.message, r10.message]);
essai('une option inconnue, une option donnée à « gabarit », une option donnée deux fois : refusées avant de rien lancer',
  r11.ok === false && /option inconnue : --inconnue/.test(r11.message) && r12.ok === false && /option inconnue : --fps/.test(r12.message) && !fs.existsSync(path.join(atelier, 'autre')) && r13.ok === false && /deux fois/.test(r13.message), [r11.message, r12.message, r13.message]);
fs.rmSync(path.join(atelier, '-o'));
fs.rmSync(path.join(atelier, '--racine'));
let lienImages = true;
try { fs.symlinkSync(path.join(tmp, 'dehors'), path.join(atelier, 'toile', 'images'), 'junction'); } catch { lienImages = false; }
if (lienImages) {
  const r14 = await viaRelais({args: ['images', 'toile/index.html'], cwd: '.'});
  const r15 = await viaRelais({args: ['rendre', 'toile/index.html', '-o', 'toile/images/nouveau/film.mp4'], cwd: '.'});
  essai('le dossier « images » à côté de la page, ou une sortie, à travers un lien vers l’extérieur (même dans un sous-dossier à créer) : refusés',
    r14.ok === false && /dossier de travail|droit de lire/.test(r14.message) && r15.ok === false && /-o doit rester/.test(r15.message) && !fs.existsSync(path.join(tmp, 'dehors', 'nouveau')) && fs.readdirSync(path.join(tmp, 'dehors')).every((n) => !/\.png$/i.test(n)), [r14.message, r15.message]);
  fs.rmSync(path.join(atelier, 'toile', 'images'), {recursive: true, force: true});
}

const navigateur = T.navigateurToile();
if (!navigateur) console.log('\nAucun navigateur sans fenêtre sur cet ordinateur : les rendus ne sont pas essayés (ESSAI_TOILE_CHROME=<chemin>).');
else {
  console.log(`Le rendu, avec ${path.basename(navigateur)}`);
  const P = path.join(tmp, 'pages');
  ecrire(path.join(P, 'juste', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + 240 * t); };'));
  const im = cmd(['images', 'pages/juste/index.html', '--instants', '0.5,1.5', '-o', 'pages/juste/images', '--planche', 'pages/juste/planche.jpg']);
  essai('des images fixes à des instants choisis, à la taille que dit la page, et une planche', im.code === 0 && taillePng(path.join(P, 'juste', 'images', 't-0000.50.png')).join('x') === '640x360' && fs.existsSync(path.join(P, 'juste', 'images', 't-0001.50.png')) && fs.statSync(path.join(P, 'juste', 'planche.jpg')).size > 2000 && md5(path.join(P, 'juste', 'images', 't-0000.50.png')) !== md5(path.join(P, 'juste', 'images', 't-0001.50.png')), im.err || im.out);
  const ve = cmd(['verifier', 'pages/juste/index.html']);
  essai('une page qui tient son contrat : deux fois la même image, la même seule ou après les autres', ve.code === 0 && /✓ le contrat/.test(ve.out) && /✓ deux fois le même instant/.test(ve.out) && /✓ à froid/.test(ve.out) && /tu peux la rendre/.test(ve.out), ve.out || ve.err);
  const re = cmd(['rendre', 'pages/juste/index.html', '-o', 'rendu/juste.mp4', '--json']);
  const jr = (() => { try { return JSON.parse(re.out); } catch { return {}; } })();
  const sj = sonde(path.join(tmp, 'rendu', 'juste.mp4'));
  essai('le rendu : les images 0 à N-1 (60 pour 2 s à 30 images/s), en H.264 aux couleurs étiquetées', re.code === 0 && jr.images === 60 && jr.contrat === 'renderAt' && sj.codec_name === 'h264' && sj.pix_fmt === 'yuv420p' && sj.color_space === 'bt709' && sj.color_range === 'tv' && Number(sj.nb_read_frames) === 60 && sj.width === 640 && sj.height === 360, [re.err, sj]);
  essai('la mesure du mouvement vient avec le rendu : ici, aucun passage figé', jr.mouvement?.ok === true && jr.mouvement.figes.length === 0 && jr.mouvement.fin_tenue_s === 0 && !jr.mouvement.graphe.includes('·'), jr.mouvement);
  const bis = cmd(['rendre', 'pages/juste/index.html', '-o', 'rendu/juste-bis.mp4', '--debut', '0.5', '--fin', '1.5', '--echelle', '2']);
  const sb = sonde(path.join(tmp, 'rendu', 'juste-bis.mp4'));
  essai('un passage seulement (--debut, --fin), et deux fois plus de points (--echelle 2)', bis.code === 0 && Number(sb.nb_read_frames) === 30 && sb.width === 1280 && sb.height === 720 && /30 images/.test(bis.out), [bis.err, sb]);
  const deux = cmd(['rendre', 'pages/juste/index.html', '-o', 'rendu/juste-2.mp4']);
  essai('deux rendus de la même page donnent le même fichier, à l’octet près', deux.code === 0 && md5(path.join(tmp, 'rendu', 'juste.mp4')) === md5(path.join(tmp, 'rendu', 'juste-2.mp4')));

  ecrire(path.join(P, 'horloge', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + (Date.now() % 400)); };'));
  const vh = cmd(['verifier', 'pages/horloge/index.html']);
  essai('une page qui lit l’horloge : « deux fois le même instant » échoue, code 2', vh.code === 2 && /✗ deux fois le même instant/.test(vh.out) && /une horloge/.test(vh.out) && /À corriger avant de rendre/.test(vh.out), vh.out || vh.err);
  ecrire(path.join(P, 'etat', 'index.html'), PAGE('let x = 80; window.renderAt = (t) => { x += 3; fond(); rond(x % 640); };'));
  const vetat = cmd(['verifier', 'pages/etat/index.html']);
  essai('une page qui additionne d’image en image est prise (deux fois le même instant, ou à froid)', vetat.code === 2 && /✗ (deux fois le même instant|à froid)/.test(vetat.out), vetat.out || vetat.err);
  ecrire(path.join(P, 'suite', 'index.html'), PAGE('let n = -1; let x = 80; window.renderAt = (t) => { const c2 = Math.round(t * 60); if (c2 < n || n < 0) { n = 0; x = 80; } while (n < c2) { x += 1.5; n++; } fond(); rond(x); };', '{duree: 2, fps: 30, largeur: 640, hauteur: 360, suite: true}'));
  const vs = cmd(['verifier', 'pages/suite/index.html']);
  essai('une simulation qui le dit (suite: true) et rejoue depuis zéro quand le temps recule : acceptée, sans contrôle à froid', vs.code === 0 && /pas de contrôle à froid/.test(vs.out), vs.out || vs.err);
  ecrire(path.join(P, 'sans', 'index.html'), '<!doctype html><body style="margin:0;background:#123"><div style="width:80px;height:80px;background:#ff7a3c;animation:a 1s linear infinite alternate"></div><style>@keyframes a{from{transform:translateX(0)}to{transform:translateX(500px)}}</style>');
  const sc = cmd(['rendre', 'pages/sans/index.html', '-o', 'rendu/sans.mp4', '--duree', '1']);
  essai('une page sans contrat : refusée, avec la marche à suivre', sc.code === 1 && /n’a pas window\.renderAt\(t\)/.test(sc.err) && /--horloge/.test(sc.err), sc.err);
  const sd = cmd(['rendre', 'pages/sans/index.html', '-o', 'rendu/sans.mp4', '--horloge']);
  essai('sans durée (ni --duree, ni window.toile) : une phrase qui dit quoi écrire, pas une vidéo d’une image', sd.code === 1 && /Il manque la durée/.test(sd.err) && !fs.existsSync(path.join(tmp, 'rendu', 'sans.mp4')), sd.err);
  const ho = cmd(['rendre', 'pages/sans/index.html', '-o', 'rendu/horloge.webm', '--duree', '1', '--largeur', '640', '--hauteur', '360', '--horloge', '--transparent', '--json']);
  const jh = (() => { try { return JSON.parse(ho.out); } catch { return {}; } })();
  const sh = sonde(path.join(tmp, 'rendu', 'horloge.webm'));
  essai('avec --horloge, le temps du navigateur avance à la main : l’animation CSS est rendue, sur fond transparent (.webm)', ho.code === 0 && jh.contrat === 'horloge' && jh.images === 30 && sh.codec_name === 'vp9' && sh.tags?.alpha_mode === '1' && Number(sh.nb_read_frames) === 30, [ho.err, sh]);
  const mh = await M.mesurerMouvement(path.join(tmp, 'rendu', 'horloge.webm'));
  essai('et elle bouge vraiment (aucun passage figé)', mh.ok && mh.figes.length === 0 && mh.part_figee < 0.1, mh);

  ecrire(path.join(P, 'internet', 'index.html'), PAGE('const s = document.createElement("script"); s.src = "https://exemple.invalid/x.js"; document.head.appendChild(s); new Image().src = "https://exemple.invalid/suivi.gif"; window.renderAt = (t) => { fond(); rond(80 + 240 * t); };'));
  const net = cmd(['images', 'pages/internet/index.html', '--instants', '1', '--json']);
  const jn = (() => { try { return JSON.parse(net.out); } catch { return {}; } })();
  essai('rien ne vient d’Internet : ce que la page a tenté de charger est refusé, et dit', net.code === 0 && jn.refus?.some((u) => /exemple\.invalid\/x\.js/.test(u)) && jn.refus?.some((u) => /suivi\.gif/.test(u)), jn.refus ?? net.err);

  // hors de sa propre adresse, la page ne joint rien sur cet ordinateur. Le tri des requêtes ne voit pas tout : avant le
  // 18 déc. 2026, un WebSocket, un service worker, un worker partagé, WebRTC et un envoi fait à la fermeture de la page
  // arrivaient jusqu'à une autre porte de l'ordinateur (ce que le bac à sable d'une IA lui interdit)
  const recus = [];
  const voisine = (await import('node:net')).createServer((prise) => {
    prise.on('error', () => {});
    prise.once('data', (d) => { recus.push(d.toString('latin1').split('\r\n')[0].slice(0, 60)); prise.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok'); });
  });
  await new Promise((fait) => voisine.listen(0, '127.0.0.1', fait));
  const udp = (await import('node:dgram')).createSocket('udp4');
  udp.on('message', (m) => recus.push(`UDP, ${m.length} octets`));
  await new Promise((fait) => udp.bind(0, '127.0.0.1', fait));
  ecrire(path.join(P, 'voisine', 'sw.js'), 'fetch("http://127.0.0.1:" + new URLSearchParams(self.location.search).get("p") + "/worker", {mode: "no-cors"}).catch(() => {});');
  ecrire(path.join(P, 'voisine', 'index.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#123"><script>
window.toile = {duree: 1, fps: 10, largeur: 320, hauteur: 180}; window.__ready = false; window.renderAt = () => {};
const q = new URLSearchParams(location.search), p = q.get('p'), u = q.get('u');
addEventListener('pagehide', () => navigator.sendBeacon('http://127.0.0.1:' + p + '/fermeture', 'x'));
(async () => {
  try { new WebSocket('ws://127.0.0.1:' + p + '/websocket'); } catch {}
  try { await navigator.serviceWorker.register('sw.js?p=' + p); } catch {}
  try { new SharedWorker('sw.js?p=' + p); } catch {}
  try { const c = new RTCPeerConnection({iceServers: [{urls: 'stun:127.0.0.1:' + u}, {urls: 'turn:127.0.0.1:' + p + '?transport=tcp', username: 'x', credential: 'x'}]}); c.createDataChannel('x'); await c.setLocalDescription(await c.createOffer()); } catch {}
  await new Promise((r) => setTimeout(r, 2500));
  window.__ready = true;
})();
</script>`);
  const vo = await cmdSuivie(['images', 'pages/voisine/index.html', '--instants', '0', '--parametres', `p=${voisine.address().port}&u=${udp.address().port}`, '--json']);
  await new Promise((fait) => setTimeout(fait, 1200));
  essai('la page ne joint aucune autre porte de cet ordinateur : ni WebSocket, ni service worker, ni worker partagé, ni WebRTC, ni envoi à sa fermeture', vo.code === 0 && recus.length === 0, recus.length ? recus : vo.err);
  voisine.close();
  udp.close();

  // FFmpeg parti dès le début (un son illisible) : la toile cesse de dessiner (avant, toutes les images l'étaient)
  ecrire(path.join(tmp, 'faux-son.mp3'), 'ceci n’est pas un son\n');
  ecrire(path.join(P, 'longue', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + 10 * t); };', '{duree: 40, fps: 30, largeur: 640, hauteur: 360}'));
  let dessinees = 0;
  const parti = await T.rendreToile({page: path.join(P, 'longue', 'index.html'), sortie: path.join(tmp, 'rendu', 'parti.mp4'), son: path.join(tmp, 'faux-son.mp3'), prog: ({image}) => { dessinees = image; }}).then(() => null, (e) => e.message);
  essai('FFmpeg parti dès le début (un son illisible) : l’erreur est dite sans dessiner les 1200 images', /L’encodage a échoué/.test(parti ?? '') && dessinees < 1200, [parti, dessinees]);
  // un son plus court que la toile : la vidéo garde toutes ses images (avant, elle était coupée à la durée du son)
  spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.5', path.join(tmp, 'court.wav')]);
  const sonCourt = cmd(['rendre', 'pages/juste/index.html', '-o', 'rendu/son-court.mp4', '--son', 'court.wav', '--json']);
  const rSonCourt = (() => { try { return JSON.parse(sonCourt.out); } catch { return {}; } })();
  const sSonCourt = sonde(path.join(tmp, 'rendu', 'son-court.mp4'));
  essai('un son plus court que la toile : la vidéo garde ses 60 images, le son finit en silence', sonCourt.code === 0 && rSonCourt.images === 60 && Number(sSonCourt.nb_read_frames) === 60, [sonCourt.err, sSonCourt]);

  // les gestes que la page déclare deviennent des sons, sous l'image qui les fait
  ecrire(path.join(P, 'sonore', 'index.html'), PAGE('window.toile.soucis = [{t: 0.5, quoi: "le rond passe sous le sol"}]; window.renderAt = (t) => { fond(); const u = (t % 1), h = 4 * u * (1 - u); rond(120 + 200 * t, 300 - 200 * h); };', '{duree: 2, fps: 30, largeur: 640, hauteur: 360, sons: [{t: 1, son: "chute", force: 0.9}, {t: 0.02, son: "ressort"}, {t: 7, son: "pas"}]}'));
  spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'aevalsrc=0.1*(sin(2*PI*220*t)+sin(2*PI*330*t)):s=48000:d=4', path.join(tmp, 'fond.wav')]);
  const [sonore, muette, dessous, fausse] = await Promise.all([
    cmdSuivie(['rendre', 'pages/sonore/index.html', '-o', 'rendu/sonore.mp4', '--relire', 'rendu/relu', '--json']),
    cmdSuivie(['rendre', 'pages/sonore/index.html', '-o', 'rendu/muette.mp4', '--sans-bruitages', '--json']),
    cmdSuivie(['rendre', 'pages/sonore/index.html', '-o', 'rendu/dessous.mp4', '--debut', '0.5', '--musique', 'fond.wav']),
    cmdSuivie(['rendre', 'pages/juste/index.html', '-o', 'rendu/fausse.mp4', '--musique', 'absente.wav']),
  ]);
  const lireJson = (r) => { try { return JSON.parse(r.out); } catch { return {}; } }, json = lireJson(sonore), jmu = lireJson(muette);
  const sonDe = (f) => spawnSync(FFPROBE, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', path.join(tmp, 'rendu', f)], {encoding: 'utf8'}).stdout.trim();
  essai('les sons que la page déclare sont posés au rendu, calés à 3 ms près dans la vidéo ; celui hors du film est dit', sonore.code === 0 && sonDe('sonore.mp4') === 'aac' && json.bruitages?.bruitages === 2 && Math.abs(json.bruitages.calage.ecart_ms) <= 3 && /pas à 7 s/.test(json.bruitages.attention?.join() ?? ''), json.bruitages ?? sonore.err);
  essai('ce que la scène a surveillé d’elle-même remonte', json.soucis?.length === 1 && json.soucis[0].quoi === 'le rond passe sous le sol', json.soucis);
  essai('--relire : les planches, avec le contact déclaré par la page', json.relecture?.contacts?.length === 1 && json.relecture.contacts[0].son === 'chute' && ['planche.jpg', 'fantomes.jpg', 'contacts.jpg', 'petit.jpg'].every((f) => fs.existsSync(path.join(tmp, 'rendu', 'relu', f))), json.relecture);
  essai('--sans-bruitages : une vidéo muette', muette.code === 0 && sonDe('muette.mp4') === '' && !jmu.bruitages, muette.err);
  essai('--musique : la musique dessous, à −14 LUFS, et les gestes recalés sur un passage', dessous.code === 0 && sonDe('dessous.mp4') === 'aac' && /1 bruitage \(chute\), sur fond\.wav/.test(dessous.out) && /; -1[34](\.\d)? LUFS/.test(dessous.out) && /La scène signale \(1\)/.test(dessous.out) && /pas à 7 s/.test(dessous.out) && !/ressort à/.test(dessous.out), dessous.out || dessous.err);
  essai('une musique absente : refusée avant de dessiner', fausse.code === 1 && /musique introuvable/.test(fausse.err), fausse.err);
  ecrire(path.join(P, 'malsonore', 'index.html'), PAGE('window.renderAt = (t) => { fond(); };', '{duree: 40, fps: 30, largeur: 640, hauteur: 360, sons: [{t: 1, son: "choque"}]}'));
  const mal = await cmdSuivie(['rendre', 'pages/malsonore/index.html', '-o', 'rendu/mal.mp4']);
  essai('un son mal écrit se dit avant la première image, avec le bon nom', mal.code === 1 && /Tu voulais « choc »/.test(mal.err) && !/image \d+ \/ 1200/.test(mal.err), mal.err);

  ecrire(path.join(P, 'boucle', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(320 + 200 * Math.cos(t * Math.PI), 180 + 100 * Math.sin(t * Math.PI)); };', '{duree: 2, fps: 30, largeur: 640, hauteur: 360, boucle: true}'));
  ecrire(path.join(P, 'saut', 'index.html'), PAGE('window.renderAt = (t) => { fond(); rond(80 + 240 * t); };', '{duree: 2, fps: 30, largeur: 640, hauteur: 360, boucle: true}'));
  const vb = cmd(['verifier', 'pages/boucle/index.html']);
  const vsaut = cmd(['verifier', 'pages/saut/index.html']);
  essai('une boucle : la dernière image s’enchaîne avec la première ; un saut à la couture est pris', vb.code === 0 && /✓ la boucle/.test(vb.out) && vsaut.code === 2 && /✗ la boucle/.test(vsaut.out) && /un saut à la couture/.test(vsaut.out), [vb.out, vsaut.out]);

  ecrire(path.join(P, 'lente', 'index.html'), '<!doctype html><body><script>window.__ready = false; window.renderAt = () => {}; window.__bootFailed = "la police Titre est introuvable";</script>');
  const le = cmd(['images', 'pages/lente/index.html']);
  essai('une page qui dit qu’elle n’a pas pu démarrer : son message revient tel quel', le.code === 1 && /la police Titre est introuvable/.test(le.err), le.err);
  // une page de départ dont l'atelier manque : son amorce le dit au rendu tout de suite, sans attendre les 45 s
  T.copierGabarit('pixel', path.join(P, 'sans-atelier'));
  const depart = Date.now();
  const absent = cmd(['images', 'pages/sans-atelier/index.html', '--instants', '0.2']);
  const attendu = Date.now() - depart;
  essai('une page de départ sans son atelier : l’erreur arrive tout de suite, et dit quoi installer', absent.code === 1 && attendu < 20000 && /n’a pas pu démarrer/.test(absent.err) && /l’atelier PixelFX n’est pas installé sur cet ordinateur \(derush-animation installer pixel\)/.test(absent.err), [attendu, absent.err]);
  // des bibliothèques (Sakuga VFX, Kubai) ne dessinent plus rien quand l'ordinateur demande « moins d'animations »
  ecrire(path.join(P, 'calme', 'index.html'), PAGE('document.title = matchMedia("(prefers-reduced-motion: reduce)").matches ? "réduit" : "animé"; window.renderAt = (t) => { fond(); rond(80 + 240 * t); };'));
  const calme = cmd(['images', 'pages/calme/index.html', '--instants', '0.5', '-o', 'pages/calme/images', '--json']);
  const jc = (() => { try { return JSON.parse(calme.out); } catch { return {}; } })();
  essai('le réglage « réduire les animations » de l’ordinateur n’entre pas dans le rendu : la page voit « pas de préférence »', calme.code === 0 && jc.infos?.titre === 'animé', calme.err || jc.infos);

  // la page choisit son effet par un paramètre, comme la page « pixel » : le nom est rangé dans un dossier
  ecrire(path.join(P, 'range', 'effets', 'ui', 'confetti.js'), 'export const couleur = "#3cff7a";');
  ecrire(path.join(P, 'range', 'index.html'), `<!doctype html><meta charset="utf-8"><script>window.__ready = false;</script><body style="margin:0"><canvas id="c" width="640" height="360"></canvas><script type="module">
window.toile = {duree: 1, fps: 30, largeur: 640, hauteur: 360};
const nom = new URLSearchParams(location.search).get('effet');
try {
  const {couleur} = await import('./effets/' + nom + '.js');
  const c = document.getElementById('c').getContext('2d');
  window.renderAt = () => { c.fillStyle = couleur; c.fillRect(0, 0, 640, 360); };
  window.__ready = true;
} catch { window.__bootFailed = 'effet inconnu : ' + nom; }
</script>`);
  const range = cmd(['images', 'pages/range/index.html', '--parametres', 'effet=ui/confetti', '--instants', '0.5', '-o', 'pages/range/images']);
  const sorti = cmd(['images', 'pages/range/index.html', '--parametres', 'effet=../../secret', '--instants', '0.5', '-o', 'pages/range/dehors']);
  essai('un effet rangé dans un dossier (--parametres "effet=ui/confetti") arrive jusqu’à la page ; « ../ » est refusé avant d’ouvrir la page',
    range.code === 0 && fs.existsSync(path.join(P, 'range', 'images', 't-0000.50.png')) && sorti.code === 1 && /hors du dossier prévu/.test(sorti.err) && !fs.existsSync(path.join(P, 'range', 'dehors')), [range.err, sorti.err]);

  console.log('Les pages de départ, rendues');
  cmd(['gabarit', 'vide', 'pages/vide']);
  const gv = cmd(['verifier', 'pages/vide/index.html']);
  const giv = cmd(['images', 'pages/vide/index.html', '--instants', '2.4', '-o', 'pages/vide/images']);
  essai('« vide » : le contrat tient, l’image est en 1920 × 1080 et ses polices viennent de Dérush', gv.code === 0 && giv.code === 0 && taillePng(path.join(P, 'vide', 'images', 't-0002.40.png')).join('x') === '1920x1080' && !/Introuvable|Refusé|Erreurs/.test(giv.out), [gv.out, giv.out, giv.err]);
  cmd(['gabarit', 'encre', 'pages/encre']);
  const ge = cmd(['images', 'pages/encre/index.html', '--instants', '1.5', '-o', 'pages/encre/a']);
  const ge2 = cmd(['images', 'pages/encre/index.html', '--instants', '1.5', '-o', 'pages/encre/b']);
  const fe = path.join(P, 'encre', 'a', 't-0001.50.png');
  const couleurs = ge.code === 0 ? spawnSync(FFMPEG, ['-v', 'error', '-i', fe, '-vf', 'scale=64:36,format=gray,entropy,metadata=print:key=lavfi.entropy.normalized_entropy.normal.Y:file=-', '-f', 'null', '-'], {encoding: 'utf8'}).stdout : '';
  essai('« encre » : le fluide est calculé (l’image n’est pas un aplat), et deux fois de suite il donne la même image', ge.code === 0 && ge2.code === 0 && Number(/=([0-9.]+)/.exec(couleurs)?.[1] ?? 0) > 0.1 && await memesRendus(fe, path.join(P, 'encre', 'b', 't-0001.50.png')), [ge.err, couleurs]);
  cmd(['gabarit', 'tableau', 'pages/tableau']);
  const gt = cmd(['verifier', 'pages/tableau/index.html']);
  const git = cmd(['images', 'pages/tableau/index.html', '--instants', '1,5.5', '-o', 'pages/tableau/images', '--json']);
  const jt = (() => { try { return JSON.parse(git.out); } catch { return {}; } })();
  essai('« tableau » : le moteur de dessin démarre depuis /tableaux/, la scène d’exemple et une scène du moteur se peignent', gt.code === 0 && /window\.renderFrame\(t\) est là/.test(gt.out) && git.code === 0 && jt.infos?.contrat === 'renderFrame' && Math.abs(jt.infos.duree - 10) < 0.01 && jt.infos.suite === true && !(jt.manquants ?? []).length && md5(jt.fichiers[0]) !== md5(jt.fichiers[1]), [gt.out, git.err, jt.manquants, jt.erreurs]);
  const galerie = cmd(['images', path.join(D, 'competences', 'tableaux-en-mouvement', 'moteur', 'index.html'), '--parametres', 'film=gallery', '--instants', '1,21', '-o', 'pages/galerie', '--json']);
  const jg = (() => { try { return JSON.parse(galerie.out); } catch { return {}; } })();
  essai('la galerie du moteur (35 styles) se peint telle quelle, avec ses paramètres de page', galerie.code === 0 && jg.infos?.titre?.length > 0 && Math.abs(jg.infos.duree - 41.25) < 0.6 && !(jg.manquants ?? []).length && !(jg.erreurs ?? []).length, [galerie.err, jg.infos, jg.erreurs]);
  if (libs && fs.existsSync(path.join(libs, 'roughjs')) && fs.existsSync(path.join(libs, 'three.quarks'))) {
    cmd(['gabarit', 'croquis', 'pages/croquis']);
    const gc = cmd(['verifier', 'pages/croquis/index.html']);
    essai('« croquis » : le trait à la main (Rough.js) tient son contrat', gc.code === 0 && /✓ à froid/.test(gc.out), gc.out || gc.err);
    cmd(['gabarit', 'particules', 'pages/particules']);
    const gp = cmd(['images', 'pages/particules/index.html', '--instants', '3.2', '-o', 'pages/particules/a']);
    const gp2 = cmd(['images', 'pages/particules/index.html', '--instants', '3.2', '-o', 'pages/particules/b']);
    essai('« particules » : three.js et three.quarks dessinent, et deux fois de suite donnent la même image (hasard à graine)', gp.code === 0 && gp2.code === 0 && !/Introuvable|Erreurs/.test(gp.out) && await memesRendus(path.join(P, 'particules', 'a', 't-0003.20.png'), path.join(P, 'particules', 'b', 't-0003.20.png')), [gp.out, gp.err]);
  } else console.log('  (les pages « croquis » et « particules » ne sont pas essayées : ESSAI_TOILE_LIBS=<node_modules avec three, three.quarks, quarks.core, roughjs>)');

  // les douze pages des ateliers d'animation : leurs moteurs se téléchargent, l'essai prend ceux d'une installation
  const installes = process.env.ESSAI_TOILE_ATELIERS;
  if (installes && libs) {
    console.log('Les pages des ateliers d’animation, rendues');
    const {ATELIERS, dossierAtelier} = await imp('ateliers-animation.mjs');
    // une copie dans le dossier d'essai : rien n'est écrit dans l'installation
    for (const id of Object.keys(ATELIERS).filter((a) => !ATELIERS[a].prive)) {
      const source = path.join(installes, path.basename(dossierAtelier(id)));
      // le filtre n'écarte rien : sans lui, Node 22 s'arrête net sur un chemin de Windows à lettre accentuée
      if (fs.existsSync(source)) fs.cpSync(source, dossierAtelier(id), {recursive: true, filter: () => true});
    }
    // ces pages remplissent l'image demandée ; « pixel », « icones » et « dessin » gardent leur propre cadre
    const pleines = ['personnage', 'papier', 'esquisse', 'manga', 'explication', 'motion-canvas', 'objet-3d', 'lumiere', 'mascotte'];
    for (const nom of [...pleines, 'pixel', 'icones', 'dessin']) {
      const dossier = path.join(P, `atelier-${nom}`);
      T.copierGabarit(nom, dossier);
      const page = `pages/atelier-${nom}/index.html`;
      const contrat = cmd(['verifier', page]);
      const paysage = cmd(['images', page, '--instants', '0.5', '-o', `pages/atelier-${nom}/paysage`]);
      const vertical = cmd(['images', page, '--instants', '0.5', '-o', `pages/atelier-${nom}/vertical`, '--largeur', '1080', '--hauteur', '1920']);
      const taille = (format) => { try { return taillePng(path.join(dossier, format, 't-0000.50.png')).join('x'); } catch { return null; } };
      essai(`« ${nom} » : le contrat tient, rien ne manque, et l’image verticale sort en 1080 × 1920${pleines.includes(nom) ? ' (1920 × 1080 sans rien dire)' : ''}`,
        contrat.code === 0 && paysage.code === 0 && vertical.code === 0 && taille('vertical') === '1080x1920' && (!pleines.includes(nom) || taille('paysage') === '1920x1080') && !/Introuvable|Refusé|Erreurs/.test(paysage.out + vertical.out),
        [contrat.out || contrat.err, taille('paysage'), taille('vertical'), paysage.out, paysage.err, vertical.err]);
    }
  } else console.log('  (les douze pages des ateliers d’animation ne sont pas rendues : ESSAI_TOILE_ATELIERS=<le dossier moteurs/animations d’une installation>, avec ESSAI_TOILE_LIBS)');

  console.log('Par le relais, un vrai rendu');
  const rr = await viaRelais({args: ['images', 'toile/index.html', '--instants', '1', '-o', 'rendu/controle/images', '--planche', 'rendu/controle/planche.jpg'], cwd: '.'});
  essai('les images demandées par le relais arrivent dans le dossier de travail', rr.ok === true && rr.code === 0 && fs.existsSync(path.join(atelier, 'rendu', 'controle', 'images', 't-0001.00.png')) && fs.existsSync(path.join(atelier, 'rendu', 'controle', 'planche.jpg')) && /La planche, à regarder/.test(rr.sortie), rr);
  // la commande, lancée comme une IA dans un bac à sable : elle passe par l'adresse du relais
  const parRelais = await cmdSuivie(['images', 'toile/index.html', '--instants', '0.5', '-o', 'rendu/controle/par-relais'], atelier, {DERUSH_RELAIS: relais.url, DERUSH_RELAIS_JETON: relais.jeton});
  essai('la commande, lancée dans un bac à sable, passe par le relais et rend la même chose', parRelais.code === 0 && fs.existsSync(path.join(atelier, 'rendu', 'controle', 'par-relais', 't-0000.50.png')) && /hors du bac à sable/.test(parRelais.err), [parRelais.out, parRelais.err]);
}
await relais.fermer();

console.log(`\n${ok} essais réussis sur ${ok + ko}`);
// le dernier rendu finit de lâcher son dossier : le ménage insiste, et un reste ne fait pas échouer des essais réussis
if (!ko) await effacer(tmp); else console.log(`Dossier d’essai gardé : ${tmp}`);
process.exit(ko ? 1 : 0);
