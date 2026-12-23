// Dérush — les essais d'« Enregistrer dans » (la fenêtre « Exporter ») et du bouton « Ouvrir l'emplacement du fichier » des
// miniatures, pour qui modifie lib/dossier-export.mjs, lib/exporter.mjs ou leurs boutons :
//   node outils/essai-dossier-export.mjs [dossier où créer le dossier d'essai]
// 1. Le dossier choisi : vérifié pour de vrai avant le rendu (absent, protégé, disque qui ne répond plus…).
// 2. La copie : rien n'est jamais remplacé, rien ne traîne, un disque plein ne fait pas échouer l'export.
// 3. « Exporter » et ses routes (avec FFmpeg) : ce que reçoit le dossier, ce que « Afficher dans le dossier » peut montrer.
// 4. La fenêtre pour de vrai, dans Chrome sans fenêtre (sautée s'il manque ; DERUSH_CHROME=<programme> pour en donner un).
//    DERUSH_ESSAI_CAPTURES=<dossier> y garde une capture de chaque écran.
// Aucune IA, aucun réseau, aucun rendu (la vidéo exportée est une vidéo déjà livrée, à sa propre taille), et jamais une
// fenêtre du système : ce qui en ouvrirait une est coupé et noté. Le dossier d'essai est effacé à la fin, sauf en cas d'échec.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Chrome garde le vrai dossier personnel (sur Mac, sans lui il ne charge aucune page) ; son profil, lui, est à part
const MAISON_REELLE = os.homedir();
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const T = fs.mkdtempSync(path.join(fs.realpathSync(parent), 'derush-essai-dossier-export-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const [SUPPORT, BIBLIO, MAISON, TMP] = ['support', 'bibliotheque', 'maison', 'tmp'].map((n) => path.join(T, n));
for (const d of [SUPPORT, BIBLIO, MAISON, TMP]) fs.mkdirSync(d, {recursive: true});
Object.assign(process.env, {DERUSH_SUPPORT: SUPPORT, DERUSH_BIBLIOTHEQUE: BIBLIO, DERUSH_DRIVE: path.join(T, 'pas-de-drive'), DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1',
  HOME: MAISON, USERPROFILE: MAISON, TMPDIR: TMP, TEMP: TMP, TMP});
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];

const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
const {verifierDossierExport, copierExport, dossierLa} = await lib('dossier-export.mjs');
const {Projet} = await lib('projet.mjs');
const {FFMPEG, FileDAttente} = await lib('outils.mjs');
const {WINDOWS} = await lib('plateforme.mjs');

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
const dossier = (...n) => { const d = path.join(T, ...n); fs.mkdirSync(d, {recursive: true}); return d; };
const refus = async (promesse) => { try { return `accepté : ${json(await promesse)}`; } catch (e) { return e.message; } };
/** Remplace des fonctions de Node le temps d'un geste (un disque plein, un disque qui ne répond plus…). */
async function avec(faux, geste) {
  const avant = faux.map(([objet, nom, f]) => { const vrai = objet[nom]; objet[nom] = f(vrai.bind(objet)); return () => { objet[nom] = vrai; }; });
  try { return await geste(); } finally { for (const remettre of avant) remettre(); }
}
// Mac et Linux clonent sur le même disque : la vraie copie, celle d'un autre disque, s'essaie sans clone
const sansClone = [fs, 'statSync', () => () => { throw new Error('autre disque (essai)'); }];
const code = (c) => Object.assign(new Error(c), {code: c});

let serveur = null;
let chrome = null;
const tombes = [];
process.on('unhandledRejection', (e) => tombes.push(e));
process.on('uncaughtException', (e) => tombes.push(e));
const journal = [];
console.error = (...a) => { journal.push(a.map((x) => String(x?.message ?? x)).join(' ')); };
try {
  const P = new Projet(path.join(BIBLIO, 'Japon en été'));
  P.d.titre = 'Japon en été';
  P.sauver();
  const VIDEOS = path.join(P.racine, 'vidéos');
  fs.mkdirSync(VIDEOS, {recursive: true});
  const CHOISI = dossier('disque', 'Exports d’été, 2026 (R&D)');

  titre('1. Le dossier choisi, vérifié avant le rendu');
  essai('aucun dossier : « vidéos » du projet', await verifierDossierExport(P, null) === null && await verifierDossierExport(P, '') === null);
  essai('« vidéos » du projet, même écrit autrement : aucune copie à faire', await verifierDossierExport(P, VIDEOS) === null && await verifierDossierExport(P, path.join(P.racine, 'claude', '..', 'vidéos') + path.sep) === null);
  const lien = path.join(T, 'lien vers vidéos');
  fs.symlinkSync(VIDEOS, lien, 'junction');
  essai('… même par un lien', await verifierDossierExport(P, lien) === null);
  essai('un dossier à soi (accents, virgule, « & ») : accepté, et rien n’y reste', await verifierDossierExport(P, CHOISI) === CHOISI && fs.readdirSync(CHOISI).length === 0, fs.readdirSync(CHOISI));
  const bizarres = await Promise.all(['Exports', 12, {}, `${CHOISI}\0`].map((x) => refus(verifierDossierExport(P, x))));
  essai('un chemin incomplet, un nombre, un caractère nul : refusés', bizarres.every((m) => m === 'Choisis un dossier de ton ordinateur.'), bizarres);
  const absent = await refus(verifierDossierExport(P, path.join(T, 'disque', 'Parti')));
  essai('un dossier absent : dit par son nom', absent.startsWith('Le dossier « Parti » est introuvable'), absent);
  const fichier = path.join(T, 'disque', 'un fichier.txt');
  fs.writeFileSync(fichier, 'x');
  essai('un fichier : ce n’est pas un dossier', await refus(verifierDossierExport(P, fichier)) === '« un fichier.txt » n’est pas un dossier.');
  if (process.getuid?.() === 0) console.log('  – un dossier protégé : sauté (l’administrateur écrit partout)');
  else {
    const PROTEGE = dossier('disque', 'Protégé');
    const proteger = (oui) => (WINDOWS ? spawnSync('icacls', [PROTEGE, ...(oui ? ['/deny', '*S-1-1-0:(WD,AD)'] : ['/remove:d', '*S-1-1-0'])], {windowsHide: true}) : fs.chmodSync(PROTEGE, oui ? 0o555 : 0o755));
    proteger(true);
    const m = await refus(verifierDossierExport(P, PROTEGE));
    proteger(false);
    essai('un dossier protégé : refusé avant le rendu, avec la raison', m.startsWith('Dérush ne peut pas écrire dans « Protégé » : l’ordinateur refuse l’écriture'), m);
  }
  const jamais = () => () => new Promise(() => {});
  const muet = await avec([[fs.promises, 'stat', jamais], [globalThis, 'setTimeout', (vrai) => (f) => vrai(f, 0)]], () => refus(verifierDossierExport(P, CHOISI)));
  essai('un disque qui ne répond plus : Dérush n’attend pas sans fin', muet.startsWith('Le dossier « Exports d’été, 2026 (R&D) » est introuvable'), muet);
  const la = await avec([[fs.promises, 'stat', jamais], [globalThis, 'setTimeout', (vrai) => (f) => vrai(f, 0)]], () => dossierLa(CHOISI));
  essai('… et la fenêtre de choix s’ouvre ailleurs au lieu de l’attendre', la === false && await dossierLa(CHOISI) && !(await dossierLa(fichier)) && !(await dossierLa(path.join(T, 'disque', 'Parti'))));
  const bloque = await avec([[fs.promises, 'writeFile', () => async () => { throw code('ENOENT'); }]], () => refus(verifierDossierExport(P, CHOISI)));
  essai('un dossier que Windows protège sans le dire (« introuvable » à l’écriture seulement) : un refus, pas un disque débranché', /l’ordinateur refuse l’écriture/.test(bloque), bloque);

  titre('2. La copie dans ce dossier');
  const S = dossier('sources');
  const source = (nom, taille = 1000) => { const f = path.join(S, nom); fs.writeFileSync(f, Buffer.alloc(taille, nom)); return f; };
  const lot = [source('Vlog d’été, partie 1.mp4', 9_500_000), source('Vlog d’été, partie 1.wav', 5000), source('Vlog d’été, partie 1-couverture.jpg')];
  const pareils = (r, sources) => r.fichiers.length === sources.length && r.fichiers.every((f, i) => fs.readFileSync(f).equals(fs.readFileSync(sources[i])));
  const noms = (r) => r.fichiers.map((f) => path.basename(f));
  const reste = (d) => fs.readdirSync(d).filter((n) => n.startsWith('.derush-'));
  const pas = [];
  const c1 = await avec([sansClone], () => copierExport(CHOISI, lot, (p) => pas.push(p)));
  essai('tout le lot arrive, à l’identique et sous son nom', c1.erreur === null && c1.dossier === CHOISI && pareils(c1, lot) && json(noms(c1)) === json(lot.map((f) => path.basename(f))), c1);
  essai('… l’avancement monte jusqu’au bout, et rien de provisoire ne reste', pas.length > 4 && pas.every((p, i) => p <= 1 && (!i || p >= pas[i - 1])) && pas.at(-1) === 1 && !reste(CHOISI).length, pas);
  fs.writeFileSync(c1.fichiers[0], 'une vidéo à moi');
  fs.rmSync(c1.fichiers[1]);
  const c2 = await copierExport(CHOISI, lot);
  essai('un nom déjà pris : rien n’est remplacé, et tout le lot prend le même numéro', c2.erreur === null && json(noms(c2)) === json(['Vlog d’été, partie 1-2.mp4', 'Vlog d’été, partie 1-2.wav', 'Vlog d’été, partie 1-couverture-2.jpg'])
    && fs.readFileSync(c1.fichiers[0], 'utf8') === 'une vidéo à moi' && pareils(c2, lot), noms(c2));
  const c3 = await copierExport(CHOISI, lot);
  essai('… puis le suivant', noms(c3)[0] === 'Vlog d’été, partie 1-3.mp4' && noms(c3)[1] === 'Vlog d’été, partie 1-3.wav', noms(c3));
  const LIENS = dossier('disque', 'Liens');
  fs.symlinkSync(path.join(T, 'nulle part'), path.join(LIENS, path.basename(lot[1])), 'junction');
  const c4 = await copierExport(LIENS, [lot[1]]);
  essai('un lien qui ne mène nulle part occupe son nom : rien ne s’écrit au bout', noms(c4)[0] === 'Vlog d’été, partie 1-2.wav' && !fs.existsSync(path.join(T, 'nulle part')), c4);
  const c5 = await copierExport(path.join(T, 'disque', 'Parti'), lot);
  essai('le dossier a disparu pendant le rendu : dit en une phrase, sans faire tomber l’export', !c5.fichiers.length && /^La copie dans « Parti » n’a pas pu se faire : il ne répond plus .*Tout reste dans « vidéos » du projet\.$/.test(c5.erreur), c5);
  const PLEIN = dossier('disque', 'Plein');
  let n = 0;
  const plein = (vrai) => (...a) => { if (++n >= 2) throw code('ENOSPC'); return vrai(...a); };
  const c6 = await avec([sansClone, [fs, 'createWriteStream', plein]], () => copierExport(PLEIN, lot));
  essai('le disque se remplit en route : ce qui est copié est dit, rien ne traîne', c6.fichiers.length === 1 && c6.erreur.startsWith('La copie dans « Plein » s’est arrêtée avant la fin : le disque est plein.') && json(fs.readdirSync(PLEIN)) === json([path.basename(lot[0])]), [c6, fs.readdirSync(PLEIN)]);
  const libre = (octets) => [fs.promises, 'statfs', () => async () => ({bavail: octets, bsize: 1})];
  const SERRE = dossier('disque', 'Serré');
  const c7 = await avec([sansClone, libre(2_000_000)], () => copierExport(SERRE, lot));
  essai('pas assez de place : dit avant d’écrire, avec ce qu’il faut', !c7.fichiers.length && /il y reste .*, et il faut /.test(c7.erreur) && !fs.readdirSync(SERRE).length, c7);
  const c8 = await avec([sansClone, libre(0)], () => copierExport(SERRE, [lot[2]]));
  essai('un disque qui ne sait pas dire sa place (0) : la copie se tente quand même', c8.erreur === null && c8.fichiers.length === 1, c8);
  const gros = [fs.promises, 'stat', () => async () => ({size: 5 * 1024 ** 3})];
  const c9 = await avec([sansClone, gros, libre(100 * 1024 ** 3), [fs, 'createWriteStream', () => () => { throw code('ENOSPC'); }]], () => copierExport(SERRE, [lot[0]]));
  essai('une clé en FAT32, qui refuse plus de 4 Go : la vraie raison, pas « disque plein »', /plus de 4 Go/.test(c9.erreur), c9);

  const ff = (args) => spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], {windowsHide: true}).status === 0;
  const FILM = 'japon-claude-v1.mp4';
  const pret = ff(['-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path.join(VIDEOS, FILM)]);
  if (!pret) titre('3 et 4. « Exporter » : sauté (FFmpeg introuvable)');
  else {
    titre('3. « Exporter » et ses routes');
    ff(['-f', 'lavfi', '-i', 'color=c=0x5b2333:size=1280x720', '-frames:v', '1', path.join(VIDEOS, 'japon-claude-v1-couverture.jpg')]);
    // la fiche de cette miniature et un plan de partage déjà fait, comme Dérush les range : la fenêtre les montre sans IA
    const PUBLI = path.join(P.cache, 'publication', 'japon-claude-v1');
    const st = fs.statSync(path.join(VIDEOS, FILM));
    fs.mkdirSync(PUBLI, {recursive: true});
    fs.writeFileSync(path.join(PUBLI, 'couverture.json'), json({source: 'miniature', nom_image: 'À table', choisie_le: '2026-12-23T15:00:00.000Z'}));
    fs.writeFileSync(path.join(PUBLI, 'partage.json'), json({v: 3, video: FILM, longue: false, duree: 1, taille: st.size, modifie_ms: Math.round(st.mtimeMs), change_ms: st.ctimeMs, cree_le: '2026-12-23T15:10:00.000Z', moteur: 'claude', web: false,
      reseaux: {tiktok: {titre: '', legende: 'Un matin au Japon.', hashtags: [], moment: {}, couverture: {}, conseils: []}}, strategie: {resume: 'Un essai.', premier_reseau: 'tiktok', ordre: ['tiktok'], rythme: '', apres: []}, a_eviter: [], exemples: []}));
    fs.mkdirSync(path.join(P.racine, 'claude'), {recursive: true});
    fs.writeFileSync(path.join(P.racine, 'claude', 'etat.json'), json({atelier: 'exports/pack-ia', moteur: 'claude', sequence: P.d.sequence, echanges: [],
      versions: [{n: 1, moteur: 'claude', cree_le: '2026-12-23T15:07:00.000Z', atelier: 'exports/pack-ia', videos: [{nom: FILM, titre: 'Le matin', largeur: 1080, hauteur: 1920, fps: 30, duree: 1, controles: []}]}]}));
    const {exporter, optionsExport} = await lib('exporter.mjs');
    const demande = {source: 'ia', video: FILM, qualite: 1080, reseaux: ['tiktok', 'instagram']};
    essai('la feuille sait où est « vidéos » du projet', (await optionsExport(P)).dossier === VIDEOS);
    const r0 = await exporter(P, demande);
    essai('sans dossier choisi : comme avant, tout dans « vidéos » du projet', r0.enregistre === undefined && r0.video === path.join(VIDEOS, FILM) && r0.copies.length === 2 && !r0.avertissements.length, r0);
    const EX = dossier('disque', 'Mes exports');
    const avance = [];
    const r1 = await exporter(P, {...demande, vers: EX}, (p) => avance.push(p));
    essai('un dossier choisi reçoit la vidéo, ses copies pour les réseaux et sa miniature', r1.enregistre.erreur === null
      && json(noms(r1.enregistre)) === json([FILM, 'japon-claude-v1 - TikTok.mp4', 'japon-claude-v1 - Instagram.mp4', 'japon-claude-v1-couverture.jpg']) && fs.readFileSync(path.join(EX, FILM)).equals(fs.readFileSync(path.join(VIDEOS, FILM))), r1.enregistre);
    essai('… l’original reste dans « vidéos » du projet, et l’avancement ne recule jamais', r1.video === path.join(VIDEOS, FILM) && fs.existsSync(r1.video) && avance.every((p, i) => !i || p >= avance[i - 1]) && avance.at(-1) === 1, avance);
    const r2 = await exporter(P, {...demande, reseaux: [], vers: path.join(T, 'disque', 'Parti')});
    essai('une copie impossible après le rendu : la vidéo est là, et l’avertissement le dit', fs.existsSync(r2.video) && !r2.enregistre.fichiers.length && r2.avertissements.includes(r2.enregistre.erreur), r2.avertissements);

    const {demarrerServeur} = await lib('serveur.mjs');
    const {changerReglages} = await lib('reglages.mjs');
    changerReglages({tuto_vu: true, accueil_vu: true}); // ni tutoriel ni accueil par-dessus l'éditeur
    const ctx = {P, file: new FileDAttente(), app: false, natif: false, ouvrir(d) { ctx.P = new Projet(d); return ctx.P; }, projetVivant: (d) => (ctx.P?.racine === path.resolve(d) ? ctx.P : null), fermer() { ctx.P = null; }};
    ({serveur} = await demarrerServeur(ctx, {port: 0}));
    const base = `http://127.0.0.1:${serveur.address().port}`;
    const jeton = /name="derush-jeton" content="([^"]+)"/.exec(await (await fetch(base)).text())?.[1];
    const poster = async (p, corps) => { const r = await fetch(base + p, {method: 'POST', headers: {'x-derush-jeton': jeton, 'x-derush-fenetre': 'essai', 'content-type': 'application/json'}, body: json(corps)}); return {code: r.status, ...(await r.json())}; };
    const v1 = await poster('/api/exporter/dossier', {dossier: EX});
    const v2 = await poster('/api/exporter/dossier', {dossier: VIDEOS});
    const v3 = await poster('/api/exporter/dossier', {dossier: path.join(T, 'disque', 'Parti')});
    essai('vérifier un dossier : accepté, « vidéos » du projet (null), introuvable (400)', v1.code === 200 && v1.dossier === EX && v2.code === 200 && v2.dossier === null && v3.code === 400 && /introuvable/.test(v3.erreur), [v1, v2, v3]);
    const e1 = await poster('/api/exporter/video', {...demande, dossier: path.join(T, 'disque', 'Parti')});
    essai('un dossier devenu introuvable : refusé tout de suite, aucun rendu ne part', e1.code === 400 && /introuvable/.test(e1.erreur) && !ctx.file.enCours && !ctx.file.attente.length && !ctx.file.recents.length, e1);
    const e2 = await poster('/api/exporter/video', {...demande, reseaux: [], dossier: EX});
    await ctx.file.vide();
    const fini = ctx.file.recents.find((t) => t.id === e2.tache);
    essai('l’export par la fenêtre : un second du même nom prend un numéro, le premier reste', fini?.etat === 'fini' && json(noms(fini.resultat.enregistre)) === json(['japon-claude-v1-2.mp4', 'japon-claude-v1-couverture-2.jpg']) && fs.existsSync(path.join(EX, FILM)), fini?.resultat?.enregistre ?? fini);
    // « Afficher dans le dossier » : jamais appelé sur un fichier présent, il ouvrirait une vraie fenêtre
    fs.writeFileSync(path.join(EX, 'à moi.mp4'), 'x');
    const o1 = await poster('/api/ouvrir', {chemin: path.join(EX, 'à moi.mp4')});
    const o2 = await poster('/api/ouvrir', {chemin: EX});
    const [copie] = fini.resultat.enregistre.fichiers;
    fs.rmSync(copie);
    const o3 = await poster('/api/ouvrir', {chemin: copie});
    essai('« Afficher dans le dossier » ne montre que ce que Dérush vient d’y copier', o1.code === 400 && o2.code === 400 && /hors des projets/.test(o1.erreur) && o3.code === 404 && /n’est plus là/.test(o3.erreur), [o1, o2, o3]);
    ctx.natif = true; // la fenêtre du Mac ouvre elle-même son panneau : le serveur dit seulement quoi demander
    const n1 = await poster('/api/choisir', {usage: 'export', natif: true, depart: EX});
    const n2 = await poster('/api/choisir', {usage: 'export', natif: true, depart: path.join(T, 'disque', 'Parti')});
    ctx.natif = false;
    essai('la fenêtre du système s’ouvre sur le dossier déjà choisi, ou sur « Vidéos » s’il n’est plus là', n1.natif?.dossiers === true && n1.natif.depart === EX && n2.natif?.dossiers === true && n2.natif.depart !== path.join(T, 'disque', 'Parti'), [n1, n2]);

    const {navigateurToile} = await lib('toile.mjs');
    const CHROME = navigateurToile();
    if (!CHROME) titre('4. La fenêtre dans Chrome : sautée (Chrome introuvable ; DERUSH_CHROME=<programme> pour en donner un)');
    else {
      titre('4. La fenêtre « Exporter »');
      const CAPTURES = process.env.DERUSH_ESSAI_CAPTURES ? path.resolve(process.env.DERUSH_ESSAI_CAPTURES) : null;
      const portLibre = () => new Promise((ok, ko) => { const s = net.createServer(); s.on('error', ko); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
      const PORT = await portLibre();
      chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(T, 'chrome')}`, '--window-size=1480,1100', `--remote-debugging-port=${PORT}`, 'about:blank'],
        {stdio: 'ignore', env: {...process.env, HOME: MAISON_REELLE, USERPROFILE: MAISON_REELLE}});
      let ws = null;
      for (let i = 0; i < 120 && !ws; i++) {
        try { ws = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page')?.webSocketDebuggerUrl; } catch { /* Chrome démarre */ }
        if (!ws) await dormir(150);
      }
      if (!ws) throw new Error('Chrome ne répond pas');
      const sock = new WebSocket(ws);
      await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
      let num = 0;
      const attente = new Map();
      const erreursPage = [];
      sock.onmessage = (m) => {
        const j = JSON.parse(m.data);
        if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
        if (j.method === 'Runtime.exceptionThrown') erreursPage.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
        if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreursPage.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
      };
      const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++num; attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result))); sock.send(json({id, method, params})); });
      const js = async (expr) => { const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
      const jusqua = async (expr, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(`!!(${expr})`)) return true; await dormir(60); } return false; };
      const clic = (sel) => js(`(() => { const e = document.querySelector(${json(sel)}); if (!e || e.disabled) return false; e.click(); return true; })()`);
      const lire = (sel) => js(`(document.querySelector(${json(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`);
      const capture = async (nom) => { if (!CAPTURES) return; await dormir(350); fs.mkdirSync(CAPTURES, {recursive: true}); const {data} = await cdp('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(CAPTURES, `${nom}.png`), Buffer.from(data, 'base64')); };
      await cdp('Runtime.enable');
      await cdp('Page.enable');
      // la garde, posée avant la page : la fenêtre « Choisir un dossier » répond window.__choix, l'Explorateur et l'atelier des
      // miniatures sont joués ici, et rien ne part vers une IA
      await cdp('Page.addScriptToEvaluateOnNewDocument', {source: `(() => {
        window.__appels = [];
        const vrai = window.fetch.bind(window);
        const rendre = (j, code = 200) => new Response(JSON.stringify(j), {status: code, headers: {'content-type': 'application/json'}});
        const texte = (t) => ({type: 'texte', texte: t, police: 'Inter', x: 5, y: 10, l: 90, h: 50, taille: 14, couleur: '#ffffff', alignement: 'gauche'});
        window.__miniatures = {contexte: 'c', espace: 'Moi', memorisable: false, direction: '', etape: '', erreur: '', automatique: false, format_automatique: null, choisie: null,
          propositions: {lot: 'L1', format: 'paysage', dimensions: [1280, 720], variantes: ['Le geste', 'À table', 'La rue'].map((nom, i) => ({nom, fond: ['#183e32', '#5b2333', '#23395b'][i], calques: [texte(nom)]}))}};
        window.fetch = async (url, o = {}) => {
          const u = String(url), corps = (() => { try { return JSON.parse(o.body); } catch { return null; } })();
          window.__appels.push({u, corps});
          if (u === '/api/choisir') return rendre(await window.__choix);
          if (u === '/api/ouvrir') return rendre({ok: true});
          if (u.startsWith('/api/miniatures/choisir')) return rendre({choisie: window.__miniatures.choisie = {source: 'miniature', lot: corps.lot, indice: corps.indice, textes: corps.textes, nom_image: 'À table', choisie_le: '2026-12-23T15:00:00.000Z'}});
          if (u.startsWith('/api/miniatures/montrer') || u === '/api/publication/couverture') return rendre({ok: true});
          if (u.startsWith('/api/miniatures')) return rendre(window.__miniatures);
          if (/^\\/api\\/(claude\\/(demander|ajouter)|conseil|moteurs\\/installer|lien)/.test(u)) return rendre({erreur: 'coupé pendant l’essai'}, 400);
          return vrai(url, o);
        };
      })()`});
      await cdp('Page.navigate', {url: `${base}/`});
      const ouvert = await jusqua("window.derush?.projet?.() && document.querySelector('#b-exporter') && window.derush.claude?.()?.versions?.length", 30000);
      essai('l’éditeur s’ouvre sur le projet', ouvert, ouvert ? '' : erreursPage.slice(0, 4));
      if (!ouvert) throw new Error('l’éditeur ne s’est pas ouvert');
      // fermer comme une personne : un clic à côté de la feuille
      const fermerFeuille = () => js("document.querySelector('#voile').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true})); true");
      const ouvrirFeuille = async () => { await fermerFeuille(); await clic('#b-exporter'); return jusqua("document.querySelector('#ex-dossier button')"); };
      const memoire = () => js("localStorage.getItem('derush.export.dossier')");
      await ouvrirFeuille();
      essai('au départ : « vidéos » du projet, son chemin, et « Choisir un dossier… »', (await lire('#ex-dossier b')) === '« vidéos » du projet' && (await lire('#ex-dossier small')) === VIDEOS && (await lire('#ex-dossier [data-ex-dossier]')) === 'Choisir un dossier…'
        && !(await js("document.querySelector('[data-ex-dossier-projet]')")) && (await lire('#ex-ou-copies')) === 'dans « vidéos / par réseau »', await lire('#ex-dossier'));
      await capture('1-au-depart');
      await js('window.__choix = new Promise((ok) => { window.__repondre = ok; }); true');
      await clic('[data-ex-dossier]');
      essai('pendant que la fenêtre de l’ordinateur est ouverte : c’est dit, et rien ne part', await js("document.querySelector('[data-ex-dossier]').disabled && document.querySelector('.export-video [data-go]').disabled") && /fenêtre qui s’ouvre/.test(await lire('#ex-mot-dossier')));
      await js('window.__repondre({chemins: []}); true');
      essai('annuler ne change rien', await jusqua("!document.querySelector('.export-video [data-go]').disabled") && (await lire('#ex-dossier b')) === '« vidéos » du projet' && !(await memoire()));
      await js(`window.__choix = {chemins: [${json(CHOISI)}]}; true`);
      await clic('[data-ex-dossier]');
      essai('un dossier choisi : son nom, son chemin, et ce qui reste dans le projet', await jusqua(`document.querySelector('#ex-dossier b')?.textContent === ${json(path.basename(CHOISI))}`) && (await lire('#ex-dossier small')) === CHOISI
        && /L’original reste aussi dans « vidéos »/.test(await lire('#ex-mot-dossier')) && (await lire('#ex-ou-copies')) === 'dans le même dossier' && (await js("window.__appels.filter((a) => a.u === '/api/choisir').at(-1).corps.usage")) === 'export', await lire('#ex-dossier'));
      await capture('2-dossier-choisi');
      await js(`window.__choix = {chemins: [${json(fichier)}]}; true`);
      await clic('[data-ex-dossier]');
      essai('un choix impossible : dit, et le dossier d’avant reste', await jusqua("/n’est pas un dossier/.test(document.querySelector('#notes')?.textContent)") && (await jusqua("!document.querySelector('[data-ex-dossier]').disabled")) && (await lire('#ex-dossier small')) === CHOISI && (await memoire()) === CHOISI);
      await ouvrirFeuille();
      essai('la feuille s’en souvient la fois suivante', (await lire('#ex-dossier small')) === CHOISI);
      if (!(await js("document.querySelector('[data-ex-reseau=tiktok]').classList.contains('actif')"))) await clic('[data-ex-reseau=tiktok]');
      await clic('.export-video [data-go]');
      const pretVideo = await jusqua("document.querySelector('.resultat-video')", 30000);
      const attendus = [FILM, 'japon-claude-v1 - TikTok.mp4', 'japon-claude-v1-couverture.jpg'];
      essai('« Exporter » : la vidéo, sa copie et sa miniature sont dans le dossier, et la fenêtre le dit', pretVideo && attendus.every((x) => fs.existsSync(path.join(CHOISI, x))) && (await lire('.verifs')).includes(`Enregistrée dans « ${path.basename(CHOISI)} »`)
        && (await lire('.verifs')).includes(attendus.join(', ')) && !(await lire('.verifs')).includes('par réseau ».'), [await lire('#feuille'), fs.readdirSync(CHOISI)]);
      await capture('3-exportee');
      await clic('[data-finder]');
      essai('« Afficher dans le dossier » montre la copie du dossier choisi', (await js("window.__appels.filter((a) => a.u === '/api/ouvrir').at(-1)?.corps.chemin")) === path.join(CHOISI, FILM));

      titre('… le bouton « Ouvrir l’emplacement du fichier » des miniatures');
      await clic('[data-miniature]');
      const BOUTON = 'Ouvrir l’emplacement du fichier';
      const boutons = () => js("[...document.querySelectorAll('.mn-atelier [data-fichier]')].map((b) => [b.textContent.trim(), !!b.closest('.mn-choisie'), [...document.querySelectorAll('.mn-propositions article')].indexOf(b.closest('article'))])");
      essai('avant le choix : aucun bouton, puisqu’il n’y a pas encore de fichier', await jusqua("document.querySelectorAll('.mn-propositions article').length === 3") && !(await boutons()).length, await boutons());
      await clic('.mn-propositions article:nth-child(2) [data-choisir]');
      await jusqua("document.querySelector('.mn-choisie [data-fichier]')");
      essai('la miniature choisie : le bouton en haut et sous la proposition, et nulle part ailleurs', json(await boutons()) === json([[BOUTON, true, -1], [BOUTON, false, 1]]), await boutons());
      await capture('4-miniature-choisie');
      await clic('.mn-propositions [data-fichier]');
      await clic('.mn-choisie [data-fichier]');
      essai('chacun ouvre l’emplacement une fois', (await js("window.__appels.filter((a) => a.u.startsWith('/api/miniatures/montrer') && a.corps.contexte === 'c').length")) === 2);
      await clic('.mn-propositions article:nth-child(3) [data-choisir]');
      essai('un autre choix : le bouton suit la proposition choisie', await jusqua("document.querySelector('.mn-propositions article:nth-child(3) [data-fichier]')") && json(await boutons()) === json([[BOUTON, true, -1], [BOUTON, false, 2]]), await boutons());
      const largeurs = [];
      for (const l of [1480, 820, 420]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width: l, height: 900, deviceScaleFactor: 1, mobile: false});
        await dormir(120);
        largeurs.push([l, await js("[...document.querySelectorAll('.mn-atelier [data-fichier]')].every((b) => { const r = b.getBoundingClientRect(), c = b.parentElement.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= c.left - 1 && r.right <= c.right + 1; }) && document.querySelector('.mn-choisie > div').offsetWidth >= 120")]);
        await capture(`5-miniatures-${l}`);
      }
      essai('le bouton tient dans sa case, sans écraser le texte voisin, même dans une petite fenêtre', largeurs.every(([, ok]) => ok), largeurs);

      await cdp('Emulation.setDeviceMetricsOverride', {width: 1480, height: 1100, deviceScaleFactor: 1, mobile: false});
      await fermerFeuille();
      await js("window.derush.publication('japon-claude-v1.mp4', 'partage'); true");
      const partage = await jusqua("document.querySelector('.pp-couv [data-pa=couv-montrer]')", 20000);
      essai('« Avant de publier » : le même bouton, pour la même image', partage && (await lire('.pp-couv [data-pa=couv-montrer]')) === BOUTON && await clic('.pp-couv [data-pa=couv-montrer]')
        && json(await js("window.__appels.filter((a) => a.u === '/api/publication/couverture').map((a) => a.corps)")) === json([{video: FILM, montrer: true}]), await lire('.pub-atelier'));
      await js("document.querySelector('.pp-couv')?.scrollIntoView({block: 'center'}); true");
      await capture('5-avant-de-publier');
      await clic('.pub-atelier [data-pa=fermer]');

      titre('… un disque débranché, puis un ordinateur sans fenêtre de choix');
      const PARTI = `${CHOISI} débranché`;
      fs.renameSync(CHOISI, PARTI);
      await ouvrirFeuille();
      essai('le dossier retenu n’est plus là : c’est dit, « vidéos » pour cette fois, et il n’est pas oublié', await jusqua("/introuvable.*Pour cette fois/.test(document.querySelector('#ex-mot-dossier')?.textContent)") && (await lire('#ex-dossier b')) === '« vidéos » du projet' && (await memoire()) === CHOISI
        && (await lire('[data-ex-dossier-projet]')) === 'Oublier ce dossier', await lire('.export-video'));
      await capture('6-disque-debranche');
      fs.renameSync(PARTI, CHOISI);
      await ouvrirFeuille();
      await dormir(400);
      essai('… le disque revient, le dossier aussi', (await lire('#ex-dossier small')) === CHOISI);
      await clic('[data-ex-dossier-projet]');
      essai('« Revenir à « vidéos » » : oublié pour de bon', (await lire('#ex-dossier b')) === '« vidéos » du projet' && !(await memoire()) && !(await js("document.querySelector('[data-ex-dossier-projet]')")));
      await clic('[data-ex-reseau=youtube]');
      const avantRepli = await js("[...document.querySelectorAll('#ex-reseaux .actif')].map((b) => b.dataset.exReseau).join()");
      await js('window.__choix = {indisponible: true, chemins: []}; true');
      await clic('[data-ex-dossier]');
      essai('sans fenêtre du système : le navigateur de dossiers de Dérush, avec ses mots', await jusqua("document.querySelector('.chemin-actuel')") && (await lire('#feuille h3')) === 'Choisir où enregistrer ta vidéo');
      await js(`[...document.querySelectorAll('[data-aller]')].find((b) => b.textContent === 'Dossier personnel')?.click()`);
      await jusqua(`document.querySelector('.chemin-actuel')?.textContent === ${json(MAISON)}`);
      await clic('#feuille [data-ok]');
      essai('… puis « Exporter » revient avec ce dossier et les choix déjà faits', await jusqua(`document.querySelector('#ex-dossier small')?.textContent === ${json(MAISON)}`) && (await js("[...document.querySelectorAll('#ex-reseaux .actif')].map((b) => b.dataset.exReseau).join()")) === avantRepli, await lire('#feuille'));
      const debords = [];
      for (const l of [1480, 760, 400]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width: l, height: 900, deviceScaleFactor: 1, mobile: false});
        await dormir(120);
        debords.push([l, await js("(() => { const f = document.querySelector('.export-video'), d = document.querySelector('#ex-dossier').getBoundingClientRect(); return f.scrollWidth <= f.clientWidth + 1 && [...document.querySelectorAll('#ex-dossier button')].every((b) => b.getBoundingClientRect().right <= d.right + 1); })()")]);
        await capture(`7-feuille-${l}`);
      }
      essai('la feuille tient dans une petite fenêtre', debords.every(([, ok]) => ok), debords);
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
