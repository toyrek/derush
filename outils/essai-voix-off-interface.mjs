// Dérush — les essais de l'interface de la voix off proposée (creerVoixOff et l'enregistreur de public/enregistrer.js,
// leur branchement dans public/app.js), pour qui modifie Dérush :
//   node outils/essai-voix-off-interface.mjs [dossier où créer le dossier d'essai]
// 1. Les petites aides de public/enregistrer.js, sans page : les questions numérotées à la fin d'une réponse de l'IA,
//    la réponse préparée par « Répondre », le moment du texte à lire, l'étape de la carte, les demandes toutes faites
//    (qui ne doivent jamais passer pour une recherche dans le Drive).
// 2. L'interface pour de vrai, dans Chrome sans fenêtre, avec un faux micro (sautée si Chrome ou FFmpeg manque ;
//    DERUSH_CHROME=<programme> pour en donner un) : le vrai serveur de Dérush, dans ce processus, sur un dossier de
//    Dérush, une bibliothèque, un dossier personnel et un faux Google Drive jetables (DERUSH_SUPPORT,
//    DERUSH_BIBLIOTHEQUE, HOME, DERUSH_DRIVE), un projet « Vlog Japon » de trois vraies petites vidéos faites par FFmpeg
//    (leur texte Whisper est écrit à la main : elles parlent très peu). L'IA légère des questions est un faux Claude
//    (lib/ia.mjs remplacé par un crochet de chargement, comme dans essai-voix-off) : aucune vraie IA n'est lancée. Dans
//    la page, la fenêtre « Ouvrir » de l'ordinateur, les liens et l'envoi à l'IA de montage sont coupés et notés : rien
//    ne s'ouvre, rien ne part. Ce qui est vérifié : le micro qui s'allume et sa bulle, la carte, ce que l'IA lira avant
//    le clic, les questions, une réponse écrite, une réponse dite au micro (jamais posée dans le montage), le choix,
//    le texte écrit par l'IA de montage qui défile pendant l'enregistrement et se retouche, « Répondre » sous les
//    questions de l'IA, « Pas de voix off », « Tout oublier ».
//    DERUSH_ESSAI_CAPTURES=<dossier> y garde une capture de chaque écran.
// Le dossier d'essai est effacé à la fin, sauf en cas d'échec.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {register} from 'node:module';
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
const T = fs.mkdtempSync(path.join(fs.realpathSync(parent), 'derush-essai-voix-off-interface-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const SUPPORT = path.join(T, 'support');
const BIBLIO = path.join(T, 'bibliotheque');
const MAISON = path.join(T, 'maison');
const TMP = path.join(T, 'tmp');
const DRIVE = path.join(T, 'compte', 'Mon Drive'); // un faux Drive, vide : jamais celui de l'ordinateur
for (const d of [SUPPORT, BIBLIO, MAISON, TMP, DRIVE, path.join(T, 'sons')]) fs.mkdirSync(d, {recursive: true});
process.env.DERUSH_SUPPORT = SUPPORT; // « = », jamais « ??= »
process.env.DERUSH_BIBLIOTHEQUE = BIBLIO;
process.env.DERUSH_DRIVE = DRIVE;
process.env.DERUSH_SONS = path.join(T, 'sons');
process.env.DERUSH_SANS_MAJ = '1';
process.env.DERUSH_SANS_NAVIGATEUR = '1';
process.env.DERUSH_TREG_BASE = 'http://127.0.0.1:9';
process.env.HOME = MAISON;
process.env.USERPROFILE = MAISON;
process.env.TMPDIR = TMP;
process.env.TEMP = TMP;
process.env.TMP = TMP;
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];

let bons = 0;
let total = 0;
function essai(quoi, vrai, detail = '') {
  total++;
  if (vrai) bons++;
  console.log(`${vrai ? '  ✓' : '  ✗'} ${quoi}${vrai || detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 700)}`}`);
}
const titre = (t) => console.log(`\n${t}`);
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ——— 1. les petites aides, sans page ———
const ENR = await import(pathToFileURL(path.join(D, 'public', 'enregistrer.js')).href);
const C = await import(pathToFileURL(path.join(D, 'lib', 'commun.mjs')).href);
titre('Les petites aides de public/enregistrer.js');
essai('les temps : « 0:06 », « 1:12 » ; les durées à lire : « 45 s », « 1 min 12 », « 2 min »',
  ENR.minSec(6) === '0:06' && ENR.minSec(72.4) === '1:12' && ENR.minSec(-3) === '0:00' && ENR.dureeParlee(45) === '45 s' && ENR.dureeParlee(72) === '1 min 12' && ENR.dureeParlee(120) === '2 min');
const reponseIA = 'Voilà ton vlog du vendredi (42 s).\n\nPour la voix off, quelques questions :\n\n1. Où étais-tu au lever du jour ?\n2. **Le marché** : qu’as-tu goûté ?\n3. Avec qui as-tu dîné ce soir-là ?\n\nRéponds-moi et j’écris le texte.';
essai('les questions numérotées à la fin d’une réponse (suivies d’une phrase), le gras retiré',
  JSON.stringify(ENR.questionsALaFin(reponseIA)) === JSON.stringify(['Où étais-tu au lever du jour ?', 'Le marché : qu’as-tu goûté ?', 'Avec qui as-tu dîné ce soir-là ?']), ENR.questionsALaFin(reponseIA));
essai('« 1) … », des lignes vides et une ligne en retrait entre les questions : lues aussi',
  ENR.questionsALaFin('Dis-moi :\n1) Où ?\n\n2) Quand ?\n   (pour le plan du temple)\n3) Avec qui ?').length === 3);
essai('rien pour une liste de ce que l’IA a fait, une seule question, une numérotation qui saute, ou une liste suivie d’un long texte',
  !ENR.questionsALaFin('J’ai fait :\n1. Coupé les silences.\n2. Ajouté des sous-titres.').length && !ENR.questionsALaFin('Une question :\n1. Où étais-tu ?').length
  && !ENR.questionsALaFin('1. Où ?\n3. Quand ?').length && !ENR.questionsALaFin('1. Où ?\n2. Quand ?\nUn.\nDeux.\nTrois.').length && !ENR.questionsALaFin('').length);
const prep = ENR.reponsePreparee(3);
const prep2 = ENR.reponsePreparee(2, 'Merci !');
essai('« Répondre » prépare une ligne par question, le curseur après « 1. » ; ce qui était écrit reste devant',
  prep.texte === '1. \n2. \n3. ' && prep.curseur === 3 && prep2.texte === 'Merci !\n\n1. \n2. ' && prep2.curseur === 'Merci !\n\n1. '.length, [prep, prep2]);
const moments = [{debut: 0, fin: 3}, {debut: 3, fin: 6}, {debut: 6, fin: 12}];
essai('le moment du texte à lire : celui qui a commencé, aucun avant le premier',
  ENR.momentCourant(moments, 0) === 0 && ENR.momentCourant(moments, 3.5) === 1 && ENR.momentCourant(moments, 99) === 2 && ENR.momentCourant([{debut: 2, fin: 4}], 1) === -1 && ENR.momentCourant([], 3) === -1);
const etat = (x) => ({questions: [], micro: {allume: false}, avis: {}, ...x});
essai('l’étape de la carte : cachée, à proposer, en préparation, des questions, choisie, posée ; jamais avec « Pas de voix off »',
  ENR.etapeCarte(null) === 'cachee' && ENR.etapeCarte(etat({})) === 'cachee' && ENR.etapeCarte(etat({micro: {allume: true}})) === 'proposer'
  && ENR.etapeCarte(etat({suivi: {etat: 'en_cours'}})) === 'preparation' && ENR.etapeCarte(etat({questions: [{id: 'Q1'}]})) === 'questions'
  && ENR.etapeCarte(etat({questions: [{id: 'Q1'}], choix: 'reponses'})) === 'choisi' && ENR.etapeCarte(etat({choix: 'moi', avis: {deja: true}})) === 'posee'
  && ENR.etapeCarte(etat({avis: {deja: true}})) === 'cachee' && ENR.etapeCarte(etat({choix: 'aucune', micro: {allume: true}, questions: [{id: 'Q1'}]})) === 'cachee');
essai('la carte repliée le dit en un mot : « 2/5 réponses », « ton texte est prêt »',
  ENR.resumeCarte(etat({questions: [1, 2, 3, 4, 5].map((n) => ({id: `Q${n}`})), repondues: 2})) === '2/5 réponses' && ENR.resumeCarte(etat({choix: 'moi', texte: {moments: 3}})) === 'ton texte est prêt');
essai('les demandes que la carte prépare ne passent jamais pour une recherche dans le Drive (parleDuDrive)',
  Object.values(ENR.DEMANDES_VOIX_OFF).every((t) => !C.parleDuDrive(t)) && Object.keys(ENR.DEMANDES_VOIX_OFF).join() === 'texte,reponses,ia,posee');

// ——— 2. l'interface pour de vrai ———
const CHROME = process.env.DERUSH_CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((c) => fs.existsSync(c));
const CAPTURES = process.env.DERUSH_ESSAI_CAPTURES ? path.resolve(process.env.DERUSH_ESSAI_CAPTURES) : null;
const FFMPEG = process.env.DERUSH_FFMPEG || 'ffmpeg';
const ffOk = spawnSync(FFMPEG, ['-version']).status === 0;
let serveur = null;
let chrome = null;
const tombes = [];
if (!CHROME || !ffOk) {
  titre(`L’interface dans Chrome : sautée (${!CHROME ? 'Chrome introuvable ; DERUSH_CHROME=<programme> pour en donner un' : 'FFmpeg introuvable'})`);
} else {
  process.on('unhandledRejection', (e) => tombes.push(e));
  process.on('uncaughtException', (e) => tombes.push(e));
  const journalServeur = [];
  console.error = (...a) => { journalServeur.push(a.map((x) => String(x?.message ?? x)).join(' ')); };
  try {
    // — le faux Claude des questions, et lib/ia.mjs remplacé (jamais un autre programme) —
    const B = path.join(T, 'bouchons');
    fs.mkdirSync(B, {recursive: true});
    const FAUX = path.join(B, 'faux-claude.mjs');
    const JOURNAL = path.join(T, 'journal-ia.jsonl');
    process.env.FAUX_JOURNAL = JOURNAL;
    fs.writeFileSync(FAUX, `import fs from 'node:fs';
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
let consigne = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { consigne += d; });
process.stdin.on('end', () => {
  const lire = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
  fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({cwd: process.cwd(), consigne, regles: lire('CONSIGNES.md'), plans: lire('plans.json'), rushes: lire('rushes.md'), planches: fs.existsSync('planches') ? fs.readdirSync('planches') : []}) + '\\n');
  out({type: 'system', subtype: 'init', session_id: 'faux', mcp_servers: []});
  out({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Read', input: {file_path: 'rushes.md'}}]}});
  setTimeout(() => {
    fs.writeFileSync('reponse.json', process.env.FAUX_REPONSE ?? '{}');
    out({type: 'assistant', message: {content: [{type: 'tool_use', name: 'Write', input: {file_path: 'reponse.json'}}]}});
    out({type: 'result', result: 'Questions prêtes.', is_error: false});
    setTimeout(() => process.exit(0), 20);
  }, 1200);
});
`);
    const vrai = (f) => `${pathToFileURL(path.join(D, 'lib', f)).href}?vrai`;
    fs.writeFileSync(path.join(B, 'faux-ia.mjs'), `export * from '${vrai('ia.mjs')}';
export async function etatIA() {
  return {claude: {ok: true, chemin: ${JSON.stringify(FAUX)}, version: '0.0.0', modeles: []}, codex: {ok: false, pourquoi: 'absent (essai)'}, gemini: {ok: false, pourquoi: 'absent (essai)'}, choisi: 'claude'};
}
export function commandeLancement(chemin) {
  if (chemin !== ${JSON.stringify(FAUX)}) throw new Error('essai : programme inattendu ' + chemin);
  return {cmd: process.execPath, prefixe: [chemin]};
}
`);
    const remplaces = {[pathToFileURL(path.join(D, 'lib', 'ia.mjs')).href]: pathToFileURL(path.join(B, 'faux-ia.mjs')).href};
    fs.writeFileSync(path.join(B, 'crochets.mjs'), `const R = ${JSON.stringify(remplaces)};
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  return R[r.url] ? {...r, url: R[r.url], shortCircuit: true} : r;
}
`);
    register(pathToFileURL(path.join(B, 'crochets.mjs')).href);

    // — le projet : trois vraies petites vidéos du vendredi au Japon, qui parlent très peu —
    const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
    const {Projet} = await lib('projet.mjs');
    const {FileDAttente} = await lib('outils.mjs');
    const {demarrerServeur} = await lib('serveur.mjs');
    const {changerReglages} = await lib('reglages.mjs');
    const {ajouterMedias} = await lib('medias.mjs');
    const {planche} = await lib('analyse.mjs');
    const V = await lib('voix-off.mjs');
    const Bi = await lib('bibliotheque.mjs');
    changerReglages({tuto_vu: true, accueil_vu: true}); // ni tutoriel ni accueil par-dessus l'éditeur
    const RUSHES = path.join(T, 'rushes');
    fs.mkdirSync(RUSHES, {recursive: true});
    const ff = (args) => { const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(`FFmpeg : ${r.stderr?.toString().slice(-300)}`); };
    // Le micro par défaut de Chrome alterne de longs silences et un bip. Ici le test choisit lui-même quand le couper.
    const sonMicro = path.join(T, 'micro-continu.wav');
    ff(['-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2','-ac','1','-c:a','pcm_s16le',sonMicro]);
    const video = (nom, quand, d, son = true) => {
      const f = path.join(RUSHES, nom);
      ff(['-f', 'lavfi', '-i', `testsrc=d=${d}:s=320x180:r=15`, ...(son ? ['-f', 'lavfi', '-i', `sine=f=330:d=${d}`] : []), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...(son ? ['-c:a', 'aac', '-shortest'] : ['-an']),
        '-movflags', 'use_metadata_tags', '-metadata', `com.apple.quicktime.creationdate=${quand}`, '-f', 'mov', f]);
      return f;
    };
    const chemins = [
      video('IMG_0101.MOV', '2024-11-08T06:12:00+0900', 8), // le temple au lever du jour : de l'ambiance
      video('IMG_0102.MOV', '2024-11-08T12:40:00+0900', 6, false), // le marché : muet
      video('IMG_0103.MOV', '2024-11-08T19:05:00+0900', 8), // le dîner : quelques mots
    ];
    const ctx = {P: null, file: new FileDAttente(), app: false, natif: false,
      ouvrir(d, t) { const P = new Projet(d); if (t && !fs.existsSync(path.join(P.racine, '.derush'))) { P.d.titre = t; P.sauver(); } ctx.P = P; Bi.noterRecent(P.racine); return P; },
      projetVivant(d) { return ctx.P?.racine === path.resolve(d) ? ctx.P : null; },
      fermer() { ctx.P = null; }};
    const P = ctx.ouvrir(path.join(BIBLIO, 'Vlog Japon'), 'Vlog Japon');
    P.d.brief = {...(P.d.brief ?? {}), type: 'trend', objectif: 'Un vlog TikTok de ma journée du vendredi à Kyoto'};
    P.sauver();
    await ajouterMedias(P, chemins, ctx.file);
    await Promise.race([ctx.file.vide(), dormir(90000)]);
    // ce que Whisper aurait écrit : presque rien (le temple : un mot ; le dîner : quelques mots)
    const ecrireMots = (m, mots) => {
      fs.writeFileSync(path.join(P.dossierMedia(m.id), 'mots.json'), JSON.stringify({moteur: 'essai', mots}));
      m.transcription = {moteur: 'essai', mots: mots.length, cree_le: new Date().toISOString()};
      m.etapes = {...(m.etapes ?? {}), texte: true};
    };
    const [M1, M2, M3] = P.d.medias;
    ecrireMots(M1, [{t: 'Wow.', d: 2.1, f: 2.6}]);
    ecrireMots(M3, [{t: 'Kanpai', d: 1.0, f: 1.5}, {t: 'tout', d: 1.6, f: 1.8}, {t: 'le', d: 1.85, f: 1.95}, {t: 'monde !', d: 2.0, f: 2.6}]);
    P.sauver();
    // les planches d'images (d'ordinaire faites par l'analyse) : l'IA des questions les regardera
    for (const m of [M1, M3]) await planche(P, m);
    const avis0 = V.avisVoixOff(P);
    essai('le projet d’essai : trois rushes du vendredi, datés, qui parlent très peu (l’avis conseille une voix off)',
      P.d.medias.length === 3 && avis0.conseillee && avis0.muets === 1 && !!M1.tournage?.date, {avis: avis0, date: M1.tournage});

    const {creerStudioVoix} = await lib('seances-voix.mjs');
    let lienMobile,lienNarrateur;
    ctx.studioVoix=creerStudioVoix(ctx,{tunnel:async url=>{
      let arreter;const fermeture=new Promise(ok=>{arreter=ok;});return {url,arreter,fermeture};
    }});
    ({serveur} = await demarrerServeur(ctx, {port: 0}));
    const base = `http://127.0.0.1:${serveur.address().port}`;

    // — Chrome sans fenêtre, avec un faux micro, piloté par son protocole —
    const portLibre = () => new Promise((ok, ko) => { const s = net.createServer(); s.on('error', ko); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
    const PORT_CDP = await portLibre();
    chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(T, 'chrome')}`, '--window-size=1480,1063',
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture='+sonMicro, '--autoplay-policy=no-user-gesture-required',
      `--remote-debugging-port=${PORT_CDP}`, `${base}/`], {stdio: 'ignore', env: {...process.env, HOME: MAISON_REELLE, USERPROFILE: MAISON_REELLE}});
    let ws = null;
    for (let i = 0; i < 120 && !ws; i++) {
      try { ws = (await (await fetch(`http://127.0.0.1:${PORT_CDP}/json/list`)).json()).find((x) => x.type === 'page' && x.url.startsWith(base))?.webSocketDebuggerUrl; } catch { /* Chrome démarre */ }
      if (!ws) await dormir(250);
    }
    if (!ws) throw new Error('Chrome ne répond pas');
    const sock = new WebSocket(ws);
    await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
    let num = 0;
    const attente = new Map();
    const erreursPage = [];
    // Chrome peut terminer avant d’accuser réception de Browser.close.
    // Libérer aussi tout appel en cours si la fenêtre disparaît pendant l’essai.
    sock.onclose = () => {
      for (const repondre of attente.values()) repondre({error:{message:'Le navigateur d’essai est fermé.'}});
      attente.clear();
    };
    sock.onmessage = (m) => {
      const j = JSON.parse(m.data);
      if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
      if (j.method === 'Runtime.exceptionThrown') erreursPage.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
      if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreursPage.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
    };
    const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++num; attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result))); sock.send(JSON.stringify({id, method, params})); });
    await cdp('Runtime.enable');
    const js = async (expr) => {
      const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
      if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    const jusqua = async (expr, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(`!!(${expr})`)) return true; await dormir(120); } return false; };
    // Vérifie la cible à sa place, avant tout scrollIntoView du pilote de clics.
    const envoiVisible = () => js(`(() => {
      const b = document.querySelector('#cl-envoyer'), r = b.getBoundingClientRect();
      return !b.disabled && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
        && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })()`);
    const longMessage = Array.from({length: 160}, (_, i) => `Plan ${i + 1} — garde la fin de la phrase.`).join('\n') + '\nhttps://youtu.be/exemple';
    /** Un vrai clic de souris au milieu de l'élément (amené à l'écran). */
    const clic = async (sel, defiler = true) => {
      await js("document.querySelectorAll('#notes .note').forEach((n) => n.remove()); true");
      const p = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; if (${defiler}) e.scrollIntoView({block: 'center'}); const b = e.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2}; })()`);
      if (!p) return false;
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', {type, x: p.x, y: p.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1});
      await dormir(100);
      return true;
    };
    const taper = async (sel, texte) => {
      await js(`(() => { const z = document.querySelector(${JSON.stringify(sel)}); if (z) z.value = ''; return true; })()`);
      await clic(sel);
      await cdp('Input.insertText', {text: texte});
      await dormir(80);
    };
    const touche = async (key, code = key, vk = 0, mod = 0) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {type, key, code, windowsVirtualKeyCode: vk, modifiers: mod, ...(key === 'Enter' && type === 'keyDown' ? {text: '\r'} : {})}); await dormir(100); };
    const capture = async (nom) => { if (!CAPTURES) return; await dormir(450); fs.mkdirSync(CAPTURES, {recursive: true}); const {data} = await cdp('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(CAPTURES, `${nom}.png`), Buffer.from(data, 'base64')); };
    const appels = (re) => js(`window.__appels.filter((a) => ${re}.test(a.m + ' ' + a.u)).map((a) => a.corps)`);
    const texteDe = (sel) => js(`(document.querySelector(${JSON.stringify(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`);
    const lancements = () => { try { return fs.readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const etatServeur = () => V.lireVoixOff(ctx.P);

    titre('Le micro qui s’allume, sa bulle, la carte');
    const ouvert = await jusqua("window.derush && window.derush.projet() && document.querySelector('#p-medias .enregistrer-grand')", 30000);
    essai('l’éditeur s’ouvre sur le projet', ouvert, ouvert ? '' : {page: await js("location.href + ' | ' + document.body.innerText.slice(0, 300)").catch((e) => e.message), erreurs: erreursPage.slice(0, 5)});
    if (!ouvert) throw new Error('l’éditeur ne s’est pas ouvert');
    // la garde : la fenêtre « Ouvrir » de l'ordinateur, les liens et l'envoi à l'IA de montage sont coupés et notés
    await js(`(() => {
      window.__appels = [];
      const vrai = window.fetch.bind(window);
      const json = (j, code = 200) => new Response(JSON.stringify(j), {status: code, headers: {'content-type': 'application/json'}});
      window.fetch = async (url, opts = {}) => {
        const u = String(url);
        const m = (opts.method || 'GET').toUpperCase();
        let corps = null;
        try { corps = typeof opts.body === 'string' ? JSON.parse(opts.body) : null; } catch { corps = null; }
        window.__appels.push({m, u, corps});
        if (window.__coupure && u.startsWith('/api/')) throw new TypeError('Connexion interrompue pour l’essai');
        if (u.startsWith('/api/choisir')) return json({erreur: 'coupé pendant l’essai'}, 400);
        if (u.startsWith('/api/lien')) return json({ok: true});
        if (m === 'POST' && /^\\/api\\/claude\\/(demander|ajouter)/.test(u)) return json({ok: true});
        return vrai(url, opts);
      };
      window.confirm = () => true;
      return true;
    })()`);
    const allume = await jusqua("window.derush.voixOff.etat()?.micro?.allume && document.querySelector('#p-medias .enregistrer-grand.vo-allume')", 20000);
    essai('le conseil apparaît une seule fois dans la conversation et le micro allumé rappelle sa raison au survol', allume
      && (await texteDe('#claude .vo-carte > p')) === (await js('window.derush.voixOff.etat().micro.pourquoi'))
      && await js("!document.querySelector('#p-medias .vo-bulle') && /parlent très peu/.test(document.querySelector('.enregistrer-grand').title)"));
    essai('… le bouton le dit aussi en petit, et l’onglet « Médias » n’a pas de point (on est dessus)',
      (await texteDe('#p-medias .enregistrer-grand small')) === 'une voix off est conseillée' && !(await js("getComputedStyle(document.querySelector('[data-panneau=medias]'), '::after').content.includes('\"')")));
    essai('la carte propose tout de suite d’écrire le texte, de poser des questions et de choisir sa voix',
      await jusqua("document.querySelector('#claude .vo-carte[data-etape=proposer] [data-cl=vo-ouvrir]')")
      && await js("!!document.querySelector('#claude .vo-carte[data-etape=proposer] [data-cl=vo-rediger]')")
      && JSON.stringify(await js("[...document.querySelectorAll('#claude .vo-carte .vo-puce')].map((b) => b.dataset.choix)")) === '["moi","aucune"]',
    await js("document.querySelector('#claude .vo-carte')?.outerHTML.slice(0, 600)"));
    essai('rien n’est parti chez une IA : l’avis se calcule sur l’ordinateur', lancements().length === 0);
    await dormir(1200); // l'éditeur finit d'arriver
    await capture('01-micro-allume');
    const hauteur = () => js("document.querySelector('#chronologie').offsetHeight");
    const choixVue = (vue) => `[data-a=tl-${vue}]`;
    const suivi = await hauteur();
    essai('Suivi garde une timeline visible et masque ses pistes vides', suivi > 100 && suivi < 190 && await js("document.querySelector('[data-a=tl-suivi]').getAttribute('aria-pressed') === 'true' && !document.querySelector('#piste-dessus').offsetHeight"));
    await clic('.rush-apercu:nth-child(2)');
    essai('la deuxième vignette ouvre le bon rush dans le lecteur', await js("window.derush.ui().mode === 'rush' && window.derush.ui().src.id === window.derush.projet().medias[1].id"));
    await clic('[data-a=fermer-apercu]');
    const avantVue = await js("[window.derush.temps(), document.querySelector('#zoom').value]");
    await clic(choixVue('precis'));
    essai('Montage précis retrouve toutes les pistes, les ciseaux, le zoom et la tête de lecture', (await hauteur()) > suivi + 70
      && await js("document.querySelector('#piste-dessus').offsetHeight > 0 && document.querySelector('[data-a=couper]').offsetWidth > 0 && localStorage.getItem('derush.timeline.vue') === 'precis'")
      && JSON.stringify(avantVue) === JSON.stringify(await js("[window.derush.temps(), document.querySelector('#zoom').value]")));
    await capture('01c-montage-precis');
    await js("document.querySelector('[data-a=tl-suivi]').focus()");
    await touche('Enter', 'Enter', 13);
    essai('au clavier, Suivi revient au même instant et le choix est retenu', await hauteur() === suivi && await js("localStorage.getItem('derush.timeline.vue') === 'suivi' && document.activeElement.matches('[data-a=tl-suivi]')"));
    await cdp('Emulation.setDeviceMetricsOverride', {width: 1280, height: 720, deviceScaleFactor: 1, mobile: false});
    await cdp('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
    essai('sur un portable, le chat, le zoom, les deux vues et le lecteur sont accessibles en Suivi', await js(`['#cl-texte', '.outils-tl [data-a=tout]', '[data-a=tl-precis]', '.rush-apercu'].every((s) => {const e=document.querySelector(s), b=e.getBoundingClientRect();return b.height>0 && b.bottom<=innerHeight && b.right<=innerWidth && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));})`));
    essai('la préférence de mouvement réduit est respectée', await js("parseFloat(getComputedStyle(document.querySelector('.rush-image')).transitionDuration) === 0"));
    await capture('01d-portable');
    const hauteurPortable = await hauteur();
    await touche('f', 'KeyF', 70);
    essai('F agrandit le lecteur au clavier sans déplacer la tête de lecture',
      await js("document.querySelector('#b-grand-lecteur').getAttribute('aria-pressed') === 'true' && document.activeElement.id === 'ecran' && document.querySelector('#visionneuse').offsetWidth === innerWidth")
      && avantVue[0] === await js("window.derush.temps()"));
    await touche('Escape', 'Escape', 27);
    essai('Échap rétablit les panneaux et leur disposition', await js("!document.querySelector('.grand-lecteur') && document.querySelector('#b-grand-lecteur').getAttribute('aria-pressed') === 'false'") && await hauteur() === hauteurPortable);
    await cdp('Emulation.setDeviceMetricsOverride', {width: 1024, height: 600, deviceScaleFactor: 1, mobile: false});
    await taper('#cl-texte', 'Garde le son du lac.');
    await touche('f', 'KeyF', 70);
    essai('écrire dans le brouillon n’active pas le grand lecteur', await js("!document.querySelector('.grand-lecteur') && document.activeElement.id === 'cl-texte'"));
    await clic('[data-cl=preparer]');
    essai('la demande guidée s’ouvre sur une timeline vide, sans proposer une fausse retouche',
      await js("!!document.querySelector('.preparer[role=dialog][aria-modal=true]') && !document.querySelector('.preparer option[value=passage],.preparer option[value=reprise]') && !document.querySelector('.preparer .direction-contexte').textContent.includes('Image et son')"));
    await clic('.preparer [data-annuler]');
    essai('annuler ne change pas le brouillon et redonne la main au clavier', await js("document.querySelector('#cl-texte').value === 'Garde le son du lac.' && document.activeElement.dataset.cl === 'preparer'"));
    await clic('[data-cl=preparer]');
    await js(`for (const [k,v] of Object.entries({intention:'extraits',duree:'30',style:'reportage'})) document.querySelector('.preparer [name='+k+']').value = v;`);
    await clic('.preparer input[value=mouvement]');
    await clic('.preparer [data-inserer]');
    const demandeGuidee = await js("document.querySelector('#cl-texte').value");
    essai('le style, le minutage par extrait et les animations complètent le brouillon sans lancer l’IA',
      demandeGuidee.startsWith('Garde le son du lac.') && demandeGuidee.includes('par extrait de 30 secondes') && demandeGuidee.includes('les sons du lieu')
      && demandeGuidee.includes('Anime les éléments') && !demandeGuidee.includes('écoute le rendu') && !(await appels('/claude\\/demander/')).length && !lancements().length);
    await taper('#cl-texte', longMessage);
    essai('un long message avec une vidéo de référence défile et laisse la flèche accessible sur un portable',
      await envoiVisible() && await js("document.querySelector('#cl-texte').scrollHeight > document.querySelector('#cl-texte').clientHeight"));
    await js("const champEssai = document.querySelector('#cl-texte'); champEssai.value = ''; champEssai.dispatchEvent(new Event('input', {bubbles:true}));");
    await cdp('Emulation.clearDeviceMetricsOverride');
    await cdp('Emulation.setEmulatedMedia', {features: []});
    // Chrome applique la nouvelle taille au prochain dessin. Mesurer le bouton après ce dessin.
    await js("new Promise(fini => requestAnimationFrame(() => requestAnimationFrame(() => fini(true))))");
    essai('après redimensionnement le bouton de la voix off reste visible et accessible', await js(`(() => {
      const b = document.querySelector('#claude [data-cl=vo-replier]'), r = b.getBoundingClientRect();
      return r.width > 0 && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })()`));
    await clic('#claude .vo-carte [data-cl="vo-replier"]');
    essai('la carte se replie en une ligne qui dit l’essentiel (« conseillée »), et se rouvre',
      await jusqua("document.querySelector('#claude .vo-carte.replie')") && /conseillée/.test(await texteDe('#claude .vo-carte.replie .vo-carte-tete small'))
      && !(await js("document.querySelector('#claude .vo-carte.replie [data-cl=vo-ouvrir]')")));
    await capture('01b-carte-repliee');
    await clic('#claude .vo-carte [data-cl="vo-replier"]');
    await jusqua("document.querySelector('#claude .vo-carte:not(.replie) [data-cl=vo-ouvrir]')");
    await js("document.querySelector('[data-panneau=texte]').click(); true");
    await dormir(300);
    essai('sur un autre panneau, l’onglet « Médias » porte un point rouge', await js("getComputedStyle(document.querySelector('[data-panneau=medias]'), '::after').content !== 'none'"));
    await js("document.querySelector('[data-panneau=medias]').click(); true");
    essai('revenir aux médias garde le signal du micro et la place pour les rushes', await jusqua("!document.querySelector('#p-medias .vo-bulle') && document.querySelector('#p-medias .enregistrer-grand.vo-allume')"));

    titre('« Ma voix » dans le choix d’enregistrement');
    await clic('#p-medias .enregistrer-grand');
    await jusqua("document.querySelector('.feuille .enr-carte.conseille[data-enr=voix]')");
    essai('« Ma voix » s’allume, et la raison est dite sous les deux cartes, avec « Pose-moi des questions »',
      !!(await js("document.querySelector('.feuille .enr-carte.conseille[data-enr=voix]')")) && /parlent très peu/.test(await texteDe('.feuille .enr-conseil')) && !!(await js("document.querySelector('.feuille .enr-conseil [data-enr=questions]')")));
    await capture('02-ma-voix-conseillee');
    await touche('Escape', 'Escape', 27);

    titre('Ce que l’IA lira, avant tout clic');
    await clic('#claude .vo-carte [data-cl="vo-ouvrir"]');
    await jusqua("document.querySelector('.vo-feuille .vo-lira')");
    const lira = await texteDe('.vo-feuille .vo-lira');
    essai('la feuille dit ce que l’IA lira : 3 rushes, 2 planches d’images, 2 textes ; et rien d’autre',
      /3 rushes/.test(lira) && /2 planches d’images/.test(lira) && /2 textes/.test(lira) && /Ni tes vidéos, ni internet/.test(lira), lira);
    essai('… avec la raison de Dérush, un champ pour ce qu’on veut faire, « Préparer mes questions » ; toujours aucune IA lancée',
      !!(await js("document.querySelector('.vo-feuille .vo-avis') && document.querySelector('.vo-feuille [data-vo-demande]') && document.querySelector('.vo-feuille [data-vo=preparer]:not([disabled])')")) && lancements().length === 0);
    await taper('.vo-feuille [data-vo-demande]', 'un vlog de ma journée du vendredi');
    await capture('03-ce-que-l-ia-lira');
    process.env.FAUX_REPONSE = JSON.stringify({fil: 'Le jour se lève sur le temple, puis la foule du marché à midi, et la soirée finit au dîner avec les amis.',
      questions: [
        {texte: 'Où étais-tu au lever du jour, devant ce temple ?', medias: [M1.id], debut: 1, fin: 4, pourquoi: 'Pour ouvrir le film sur le lieu.'},
        {texte: 'Qu’as-tu goûté au marché à midi ?', medias: [M2.id], debut: 0.5, fin: 3, pourquoi: 'Le marché est muet : ta voix le racontera.'},
        {texte: 'Qui était avec toi au dîner ?', medias: [M3.id], debut: 0, fin: 3, pourquoi: 'Pour finir sur les gens.'},
      ]});
    await clic('.vo-feuille [data-vo="preparer"]');
    const demandes = await appels('/POST \\/api\\/voix-off\\/questions$/');
    essai('« Préparer mes questions » : un seul envoi, avec ce qu’on veut faire et l’IA choisie',
      demandes.length === 1 && demandes[0].demande === 'un vlog de ma journée du vendredi' && demandes[0].moteur === 'claude', demandes);
    essai('… la feuille suit le travail de l’IA, étape par étape', await jusqua("document.querySelector('.vo-feuille .vo-etapes li')", 8000));
    await capture('04-preparation');
    const prets = await jusqua("document.querySelectorAll('.vo-feuille .vo-q').length === 3", 30000);
    essai('les questions arrivent dans la feuille, avec le fil proposé', prets && /Le jour se lève sur le temple/.test(await texteDe('.vo-feuille .vo-fil')));
    const lance = lancements();
    essai('le faux Claude a été lancé une fois, dans le dossier à part du projet (jamais le dossier de montage), avec les planches',
      lance.length === 1 && lance[0].cwd === path.join(P.racine, '.derush', 'voix-off', 'ia') && lance[0].planches.length === 2 && /vendredi/.test(lance[0].consigne), lance.map((x) => ({cwd: x.cwd, planches: x.planches})));
    const moment = await js("(() => { const q = document.querySelector('.vo-feuille .vo-q'); return {quand: q.querySelector('.vo-moment-txt b')?.textContent, vig: !!q.querySelector('.vo-vig > i[style*=vignettes]'), petit: q.querySelector('.vo-moment-txt small')?.textContent}; })()");
    essai('chaque question montre son moment : le jour et l’heure de prise, une vignette du rush à cet instant, le nom et les temps',
      /vendredi 8 novembre 2024 à 06 h 12/.test(moment.quand ?? '') && moment.vig && /IMG_0101\.MOV · 0:01 – 0:04/.test(moment.petit ?? ''), moment);
    await capture('05-questions');
    await clic('.vo-feuille [data-q="Q1"] .vo-vig');
    essai('un clic sur la vignette rejoue le moment dans la feuille, à partir de son début (1 s)',
      await jusqua("(() => { const v = document.querySelector('.vo-feuille [data-q=Q1] video.vo-apercu'); return v && v.readyState >= 1 && v.currentTime >= 0.9; })()", 10000),
      await js("(() => { const v = document.querySelector('.vo-feuille video.vo-apercu'); return v ? {t: v.currentTime, r: v.readyState, e: v.error?.message} : null; })()"));

    titre('Une réponse écrite');
    const ECRIT = 'On est partis à 6 h pour le temple Kiyomizu, il n’y avait personne.';
    await taper('.vo-feuille [data-vo-texte="Q1"]', ECRIT);
    const ecrite = await (async () => { const t0 = Date.now(); while (Date.now() - t0 < 6000) { if (etatServeur().reponses.Q1?.texte === ECRIT) return true; await dormir(150); } return false; })();
    essai('elle part toute seule chez Dérush un instant après la frappe', ecrite, etatServeur().reponses);
    essai('… sans que la feuille se redessine sous les doigts (le champ garde la main), et la question est marquée répondue',
      (await js("document.activeElement?.dataset?.voTexte")) === 'Q1' && (await js("document.querySelector('[data-q=Q1]').classList.contains('repondue')")) && (await texteDe('[data-vo-compte]')) === '1/3');

    titre('Une réponse dite au micro');
    await clic('.vo-feuille [data-q="Q2"] [data-vo="micro"]');
    const enPrise = await jusqua("document.querySelector('[data-q=Q2] .vo-prise [data-vo=stop]')", 10000);
    essai('« Répondre au micro » : le micro s’ouvre dans la question, avec le temps et le niveau ; les autres micros attendent',
      enPrise && (await js("window.derush.enregistre()")) && (await js("[...document.querySelectorAll('.vo-feuille [data-vo=micro]')].every((b) => b.disabled)")));
    await dormir(2600);
    await capture('06-reponse-au-micro');
    await touche('Escape', 'Escape', 27);
    essai('… Échap ne ferme pas la feuille pendant la prise (rien ne se perd)', !!(await js("document.querySelector('.vo-feuille [data-q=Q2] .vo-prise')")));
    const avantMedias = ctx.P.d.medias.length;
    await clic('.vo-feuille [data-q="Q2"] [data-vo="stop"]');
    const rangee = await jusqua("document.querySelector('[data-q=Q2] .vo-ecoute')", 30000);
    const r2 = etatServeur().reponses.Q2;
    const m4 = ctx.P.d.medias.find((m) => m.id === r2?.media);
    essai('la prise devient un média du projet (« voix-off-… »), rattaché à la question', rangee && ctx.P.d.medias.length === avantMedias + 1 && !!m4 && /^voix-off-/.test(m4.nom ?? '') && m4.type === 'audio', {r2, nom: m4?.nom});
    essai('… et rien n’est posé dans le montage : aucune voix off par-dessus, ni côté serveur ni dans la page',
      !(ctx.P.d.superpositions ?? []).length && (await js('window.derush.projet().superpositions.length')) === 0 && !(await js('window.derush.enregistre()')));
    essai('… l’avis ne la compte pas comme un rush (toujours 3)', V.avisVoixOff(ctx.P).rushes === 3);
    // Whisper (simulé) écrit ce qui a été dit ; l'interface le relit
    ecrireMots(m4, [{t: 'Des', d: 0.2, f: 0.4}, {t: 'takoyakis', d: 0.45, f: 1.0}, {t: 'brûlants.', d: 1.05, f: 1.5}]);
    ctx.P.sauver();
    await js('window.derush.voixOff.charger()');
    essai('ce qu’il a dit s’affiche sous la question, avec « Écouter »', await jusqua("/takoyakis/.test(document.querySelector('[data-q=Q2] .vo-transcrit')?.textContent)", 8000)
      && /Écouter · 0:0\d/.test(await texteDe('[data-q=Q2] [data-vo=ecouter]')));
    await capture('07-reponse-dite');
    await clic('.vo-feuille [data-q="Q2"] [data-vo="ecouter"]');
    essai('« Écouter » lit la réponse dite (le bouton le montre), un second clic l’arrête',
      await jusqua("document.querySelector('[data-q=Q2] [data-vo=ecouter].lit')", 6000)
      && await clic('.vo-feuille [data-q="Q2"] [data-vo="ecouter"]') && await jusqua("!document.querySelector('[data-q=Q2] [data-vo=ecouter].lit')", 4000));

    titre('Le choix');
    const choix = await js("[...document.querySelectorAll('.vo-feuille .vo-choix')].map((b) => [b.dataset.choix, b.disabled])");
    essai('la feuille propose : moi, mes réponses (possible maintenant), pas de voix off ; pas ElevenLabs (pas branché)',
      JSON.stringify(choix) === '[["moi",false],["reponses",false],["aucune",false]]', choix);
    await clic('.vo-feuille [data-vo="choix"][data-choix="reponses"]');
    essai('« Mes réponses font la voix off » part chez Dérush (que l’IA lira à sa prochaine demande)', await jusqua("document.querySelector('.vo-feuille .vo-choix.actif[data-choix=reponses]')") && etatServeur().choix === 'reponses');
    await capture('08-choix');
    await clic('.vo-feuille [data-fermer]');
    await jusqua("document.querySelector('#claude .vo-carte[data-etape=choisi]')");
    essai('la carte le dit, avec « Demander le montage »', /réponses dites au micro feront la voix off/.test(await texteDe('#claude .vo-carte')) && !!(await js("document.querySelector('#claude .vo-carte [data-quoi=reponses]')")));
    await capture('09-carte-choisi');
    await clic('#claude .vo-carte [data-quoi="reponses"]');
    essai('« Demander le montage » prépare la demande dans la zone d’écriture, sans l’envoyer',
      (await js("document.querySelector('#cl-texte').value")) === ENR.DEMANDES_VOIX_OFF.reponses && (await appels('/claude\\/demander/')).length === 0 && !(await js("!!window.derush.driveCarte()")));
    await js("window.derush.ecrire(''); true");
    await clic('#claude .vo-carte [data-cl="vo-changer"]');
    await jusqua("document.querySelector('#claude .vo-carte .vo-puce[data-choix=moi]')");
    await clic('#claude .vo-carte .vo-puce[data-choix="moi"]');
    essai('« Changer », puis « Je l’enregistre » : le choix suit, la carte propose de demander le texte à l’IA',
      await jusqua("document.querySelector('#claude .vo-carte [data-quoi=texte]')") && etatServeur().choix === 'moi');

    titre('Le texte écrit en parallèle et les questions du monteur');
    process.env.FAUX_REPONSE = JSON.stringify({titre: 'Vendredi à Kyoto', moments: [
      {media: M1.id, source_s: 2, debut: 0, fin: 3, plans: 'le temple au lever du jour', texte: 'Vendredi, six heures. Kyoto dort encore.'},
      {media: M2.id, source_s: 1, debut: 3, fin: 6, plans: 'le marché', texte: 'À midi, le marché de Nishiki déborde : des takoyakis brûlants, des brochettes, des gens partout, et nous qui goûtons absolument tout ce qui passe.'},
      {media: M3.id, source_s: 0, debut: 6, fin: 12, plans: 'le dîner', texte: 'Et le soir, on trinque avec les amis.'},
    ]});
    await clic('#claude .vo-carte [data-cl="vo-rediger"]');
    essai('« Écrire mon texte » ouvre une rédaction séparée dans le projet', await jusqua("document.querySelector('#claude .vo-carte[data-etape=redaction]')"));
    V.redigerPourPrompteur(ctx.P, {moteur: 'claude'});
    const pret = await jusqua("document.querySelector('#claude .vo-carte [data-cl=vo-enregistrer]') && document.querySelector('#p-medias [data-vo-bulle=enregistrer]')", 15000);
    essai('le texte arrive sans demande de montage et sans lancer deux rédactions', pret && lancements().length === 2 && V.texteALire(ctx.P)?.source === 'prompteur' && (await appels('/claude\\/demander/')).length === 0);
    const redaction = lancements()[1];
    essai('son dossier contient le montage encore vide, les planches, les réponses et la compétence TikTok', redaction?.plans?.trim() === '[]' && redaction.planches.length === 2 && redaction.rushes.includes(ECRIT) && redaction.regles.includes('tiktok-script'), redaction?.regles);
    const atelier = path.join(T, 'atelier');
    fs.mkdirSync(path.join(atelier, 'voix-off'), {recursive: true});
    fs.writeFileSync(path.join(atelier, 'voix-off', 'texte.json'), JSON.stringify({titre: 'Autre texte du montage', moments: [
      {debut: 0, fin: 6, texte: 'Une autre ouverture.'},
    ]}));
    fs.writeFileSync(path.join(atelier, 'voix-off', 'questions.json'), JSON.stringify({fil: 'Du temple au dîner.', questions: [
      {texte: 'Comment s’appelait le restaurant du dîner ?', medias: [M3.id], debut: 0, fin: 4, pourquoi: 'Pour le nommer dans la voix off.'},
      {texte: 'Qu’est-ce qui t’a surpris au temple ?', medias: [M1.id], debut: 2, fin: 6, pourquoi: 'Une anecdote pour l’ouverture.'},
    ]}));
    const recu = V.recueillirVoixOff(atelier, ctx.P, 0);
    essai('le monteur livre ensuite ses questions, le texte du prompteur reste celui que la personne a reçu', recu.texte === false && recu.questions === 2 && V.texteALire(ctx.P)?.titre === 'Vendredi à Kyoto', recu);
    await js("document.querySelectorAll('#notes .note').forEach((n) => n.remove()); true");
    await js('window.derush.voixOff.charger()');
    essai('la carte : « Ton texte est prêt », « Enregistrer en le lisant » ; la bulle du micro aussi', pret, await texteDe('#claude .vo-carte'));
    essai('une note annonce les deux nouvelles questions',
      /te pose 2 questions/.test(await texteDe('#notes')) && (await js("document.querySelectorAll('#notes .note').length")) === 1, await texteDe('#notes'));
    essai('quand le texte est prêt, les médias donnent un raccourci direct au prompteur', /Lire mon texte au prompteur/.test(await texteDe('#p-medias .vo-bulle')));
    await capture('10-texte-pret');

    titre('Le texte à lire pendant l’enregistrement');
    await clic('#p-medias .vo-bulle [data-vo-bulle="enregistrer"]');
    const panneau = await jusqua("document.querySelector('#enr.avec-texte .enr-moment')", 10000);
    essai('le panneau de la voix off montre le texte, moment par moment, le premier éclairé',
      panneau && (await js("document.querySelectorAll('#enr .enr-moment').length")) === 3 && (await js("document.querySelector('#enr .enr-moment.ici')?.dataset.k")) === '0' && /Vendredi à Kyoto/.test(await texteDe('#enr .enr-texte-tete')));
    essai('… un moment trop long pour ses images est signalé', /Un peu long/.test(await texteDe('#enr .enr-moment[data-k="1"] .enr-long')) && /1 moment un peu long/.test(await texteDe('#enr .enr-texte-tete')));
    essai('le rush du premier passage est affiché en sourdine, au repère de la phrase', await jusqua("document.querySelector('#enr .enr-rush video')?.muted && Math.abs(document.querySelector('#enr .enr-rush video').currentTime - 2) < 0.15 && document.querySelector('#enr .enr-rush figcaption').textContent.includes('IMG_0101')"));
    await capture('11-texte-a-lire');
    await clic('#enr [data-enr="retoucher"]');
    await jusqua("document.querySelector('#enr [data-texte-k=\"1\"]')");
    essai('« Retoucher » : chaque moment devient un champ, et l’enregistrement attend', !!(await js("document.querySelector('#enr [data-enr=go]').disabled")));
    await js(`(() => { const t = document.querySelector('#enr [data-texte-k="1"]'); t.value = 'À midi, le marché de Nishiki.'; t.dispatchEvent(new Event('input', {bubbles: true})); return true; })()`);
    await clic('#enr [data-enr="texte-garder"]');
    essai('« Garder » : le texte retouché est rangé (l’IA lira cette version), et il n’est plus trop long',
      await jusqua("!document.querySelector('#enr [data-texte-k]') && !document.querySelector('#enr .enr-long')", 8000) && V.texteALire(ctx.P)?.moments[1]?.texte === 'À midi, le marché de Nishiki.' && V.texteALire(ctx.P)?.moments[1]?.source_s === 1 && V.texteALire(ctx.P)?.source === 'humain');
    essai('« Enregistrer » attend que le micro soit ouvert, puis s’offre', await jusqua("!document.querySelector('#enr [data-enr=go]').disabled", 10000));
    await clic('#enr [data-enr="go"]');
    const defile = await jusqua("document.querySelector('#enr.en-cours') && document.querySelector('#enr .enr-moment.ici')?.dataset.k === '1'", 9000);
    essai('pendant la prise (sans montage à lire), le texte avance avec le temps : le deuxième moment s’éclaire après 3 s', defile, await js("document.querySelector('#enr .enr-moment.ici')?.dataset.k"));
    essai('le prompteur lit le deuxième rush en sourdine pendant la prise', await jusqua("document.querySelector('#enr .enr-rush figcaption')?.textContent.includes('IMG_0102') && document.querySelector('#enr .enr-rush video')?.muted && !document.querySelector('#enr .enr-rush video').paused"));
    await capture('12-prise-avec-texte');
    essai('la prise peut être utilisée tout de suite comme voix off', !!(await js("document.querySelector('#enr-poser')?.checked")));
    await clic('#enr [data-enr="stop"]');
    essai('« Arrêter » garde la prise dans les médias et la pose à zéro sur la vidéo encore vide', await jusqua("!document.querySelector('#enr') && !window.derush.enregistre() && window.derush.projet().superpositions.some(s => s.voix_off && s.debut === 0 && window.derush.projet().medias.some(m => m.id === s.media))", 25000));
    await clic('#chronologie [data-a="annuler"]');
    essai('retirer la voix de la timeline conserve le fichier enregistré dans les médias', await jusqua("!window.derush.projet().superpositions.some(s => s.voix_off) && window.derush.projet().medias.length === 5", 8000));

    titre('« Répondre » sous les questions de l’IA de montage');
    fs.mkdirSync(path.join(ctx.P.racine, 'claude'), {recursive: true});
    const maintenant = Date.now();
    fs.writeFileSync(path.join(ctx.P.racine, 'claude', 'etat.json'), JSON.stringify({atelier: null, versions: [], sessions: {}, echanges: [
      {role: 'humain', texte: 'Fais-moi un vlog de ma journée du vendredi.', quand: new Date(maintenant - 60000).toISOString()},
      {role: 'claude', moteur: 'claude', texte: reponseIA, quand: new Date(maintenant - 1000).toISOString(), duree_s: 312},
    ]}));
    await js('window.derush.relireIA()');
    essai('la dernière réponse de l’IA finit par des questions : « Répondre », et « Au micro » (il reste des questions de voix off)',
      await jusqua("document.querySelector('#claude .cl-repondre [data-cl=repondre][data-n=\"3\"]') && document.querySelector('#claude .cl-repondre [data-cl=vo-ouvrir]')", 10000));
    await clic('#claude .cl-repondre [data-cl="repondre"]');
    const zone = await js("(() => { const t = document.querySelector('#cl-texte'); return {v: t.value, s: t.selectionStart, focus: document.activeElement === t}; })()");
    essai('« Répondre » prépare « 1. », « 2. », « 3. » dans la zone d’écriture, le curseur sur la première ; rien ne part',
      zone.v === '1. \n2. \n3. ' && zone.s === 3 && zone.focus && (await appels('/claude\\/demander/')).length === 0, zone);
    await capture('13-repondre');
    await clic('#claude .cl-repondre [data-cl="vo-ouvrir"]');
    essai('« Au micro » ouvre les questions : celles de l’IA de montage sont marquées', await jusqua("document.querySelectorAll('.vo-feuille .vo-q').length === 4 && document.querySelectorAll('.vo-feuille .vo-source').length === 2", 8000));
    await capture('14-questions-du-montage');
    await touche('Escape', 'Escape', 27);
    await js("window.derush.ecrire(''); true");

    titre('« Pas de voix off », puis changer d’avis, puis tout oublier');
    await clic('#claude .vo-carte [data-cl="vo-changer"]');
    await jusqua("document.querySelector('#claude .vo-carte .vo-puce[data-choix=aucune]')");
    await clic('#claude .vo-carte .vo-puce[data-choix="aucune"]');
    essai('« Pas de voix off » : la carte s’en va, le micro s’éteint, sa bulle aussi',
      await jusqua("!document.querySelector('#claude .vo-carte') && !document.querySelector('#p-medias .vo-allume') && !document.querySelector('#p-medias .vo-bulle')", 8000) && etatServeur().choix === 'aucune');
    await clic('#claude [data-cl="menu"]');
    await clic('#claude .ia-menu [data-cl="vo-ouvrir"]');
    essai('le menu « … » de la colonne garde l’entrée « Voix off » : la feuille rouvre, le choix se change',
      await jusqua("document.querySelector('.vo-feuille .vo-choix.actif[data-choix=aucune]')", 8000));
    await clic('.vo-feuille [data-vo="oublier"]');
    const oublie = await jusqua("document.querySelector('.vo-feuille [data-vo=preparer]')", 8000);
    essai('« Tout oublier » : questions, réponses et choix effacés ; les enregistrements restent dans les médias ; le micro se rallume',
      oublie && !etatServeur().questions.length && !etatServeur().choix && !!ctx.P.d.medias.find((m) => m.id === m4.id) && await jusqua("document.querySelector('#p-medias .vo-allume')", 8000));
    await capture('15-tout-oublie');
    await touche('Escape', 'Escape', 27);

    titre('Avec ElevenLabs (un état dessiné dans la page : aucune clé, aucun appel)');
    // Lire l’état simulé dans le même tour de la page, avant que la relève du serveur ne le remplace.
    const voixPossibles = await js(`(() => {
      const x = structuredClone(window.derush.voixOff.etat()); x.elevenlabs = true;
      x.choix_possibles.ia = {...x.choix_possibles.ia, ok: true, pourquoi: null}; window.derush.voixOff.poser(x);
      return [...document.querySelectorAll('#claude .vo-carte .vo-puce')].map((b) => b.dataset.choix);
    })()`);
    essai('ElevenLabs branché : la carte propose aussi « Voix ElevenLabs »', JSON.stringify(voixPossibles) === '["moi","ia","aucune"]', voixPossibles);
    const debranche = await js(`(() => { const x = structuredClone(window.derush.voixOff.etat()); Object.assign(x, {choix: 'ia', elevenlabs: false, micro: {allume: false, pourquoi: null}}); x.choix_possibles.ia.ok = false; window.derush.voixOff.poser(x);
      return !!(document.querySelector('#claude .vo-carte .vo-attention') && document.querySelector('#claude .vo-carte [data-cl=vo-connexions]')); })()`);
    essai('« Ton IA l’écrit et la fait dire » choisi, puis ElevenLabs débranché : la carte le dit et renvoie vers Connexions',debranche);
    await capture('16-elevenlabs-debranche');
    await js('window.derush.voixOff.charger()');
    essai('… et l’état du serveur revient à la lecture suivante', await jusqua("document.querySelector('#claude .vo-carte[data-etape=proposer]')", 8000));

    titre('Inviter une personne à enregistrer depuis le panneau Médias');
    await clic('.enregistrer-grand');
    await clic('[data-enr="studio"]');
    essai('le studio de la vidéo propose de préparer un script',await jusqua("document.querySelector('.studio-prises [data-texte]')"));
    essai('le lien attend la préparation des phrases',await js("document.querySelector('.studio-prises [data-action=inviter]').getClientRects().length === 0"));
    await taper('.studio-prises [data-texte]','Tu entends ce clic ? On recommence ensemble.');
    await clic('[data-action="decouper"]');
    essai('le texte se découpe en deux phrases éditables',await jusqua("document.querySelectorAll('.studio-prises fieldset').length===2"));
    await clic('.studio-prises .studio-indications summary');
    await taper('.studio-prises [data-ton]','Avec curiosité');
    await taper('.studio-prises [data-pause]','Respire à la fin');
    essai('les repères du studio distinguent le temps de lecture estimé et les bornes du film',await jusqua("document.querySelector('.studio-prises [data-diagnostic]')?.textContent.includes('Repères de lecture') && document.querySelectorAll('.studio-prises [data-debit]').length===2 && !document.querySelector('.studio-prises [data-debut]').value",3000));
    await capture('studio-00-textes');
    await clic('.studio-prises [data-action="inviter"]');
    essai('le monteur obtient le lien et le QR dans l’éditeur',await jusqua("document.querySelector('.studio-prises [data-lien]')?.value.includes('/#') && document.querySelector('.studio-prises [data-qr] svg path')"));
    lienMobile=await js("document.querySelector('.studio-prises [data-lien]').value");
    await taper('.studio-prises fieldset:nth-of-type(1) [data-narrateur]','Léa');
    await taper('.studio-prises fieldset:nth-of-type(2) [data-narrateur]','Sami');
    await clic('.studio-prises [data-action="coller"]');
    await taper('.studio-prises [data-texte]','Un autre manuscrit.');
    await clic('.studio-prises [data-action="revenir"]');
    essai('revenir au script après un collage retrouve les mots et les voix',await js("document.querySelector('.studio-prises [data-source]').hidden && document.querySelector('.studio-prises [data-dit]').value==='Tu entends ce clic ?' && document.querySelector('.studio-prises [data-narrateur]').value==='Léa'"));
    await clic('.studio-prises [data-revision] summary');
    const ancienneReponse=process.env.FAUX_REPONSE;
    process.env.FAUX_REPONSE=JSON.stringify({repliques:[{numero:1,texte:'Tu as entendu le déclic ?'},{numero:2,texte:'On réessaie tous les deux.'}]});
    await clic('.studio-prises [data-action="reformuler"]');
    essai('la proposition laisse les mots originaux dans le formulaire',await jusqua("document.querySelector('.studio-prises [data-proposition]')?.textContent.includes('déclic') && document.querySelector('.studio-prises [data-dit]').value==='Tu entends ce clic ?'"));
    await clic('.studio-prises [data-action="conserver"]');
    essai('garder son texte ferme la variante',await js("document.querySelector('.studio-prises [data-variante]').hidden && document.querySelector('.studio-prises [data-dit]').value==='Tu entends ce clic ?'"));
    await clic('.studio-prises [data-action="reformuler"]');
    await jusqua("!document.querySelector('.studio-prises [data-variante]').hidden");
    await clic('.studio-prises [data-action="utiliser"]');
    essai('adopter la variante garde les rôles et le manuscrit initial',await js("document.querySelector('.studio-prises [data-dit]').value==='Tu as entendu le déclic ?' && document.querySelector('.studio-prises [data-narrateur]').value==='Léa' && document.querySelector('.studio-prises [data-verbatim]').textContent==='Tu entends ce clic ? On recommence ensemble.'"));
    if(ancienneReponse===undefined)delete process.env.FAUX_REPONSE;else process.env.FAUX_REPONSE=ancienneReponse;
    await clic('.studio-prises [data-action="inviter"]');
    essai('deux narrateurs ont deux liens et deux QR nominatifs',await jusqua("document.querySelectorAll('.studio-prises [data-carte] [data-qr] svg').length===2 && [...document.querySelectorAll('.studio-prises [data-voix]')].map(e=>e.textContent).join('/')==='Léa/Sami'"));
    lienNarrateur=await js("document.querySelector('.studio-prises [data-lien]').value");
    await clic('.studio-prises [data-fermer]');

    titre('Le relais dans Ton équipe Hollywood');
    // Rendre le bouton Hollywood visible avec le faux Claude. Les autorisations se lisent et se changent sur le vrai serveur d'essai.
    await js(`(() => {
      const origine = window.fetch.bind(window);
      window.fetch = async (url, opts = {}) => {
        if (url !== '/api/claude' && url !== '/api/connexions') return origine(url, opts);
        const r = await origine('/api/claude', opts);
        const d = await r.json();
        return new Response(JSON.stringify({...d, claude:{ok:true}, codex:{ok:false}, gemini:{ok:false}, hollywood: {ok: true, actif: true}}), {status: r.status, headers: {'content-type': 'application/json'}});
      };
      return window.derush.relireIA();
    })()`);
    await jusqua("document.querySelector('#claude [data-cl=equipe]')");
    await clic('#claude [data-cl="equipe"]');
    await jusqua("document.querySelector('.eq-switch summary')");
    await clic('.eq-switch summary');
    essai('les destinations du Switch sont décochées initialement, une IA déconnectée est indisponible', await jusqua("document.querySelector('.eq-switch[open] [data-eq-switch=claude]:enabled:not(:checked)') && document.querySelector('.eq-switch [data-eq-switch=codex]:disabled')"));
    await clic('.eq-switch [data-eq-switch="claude"]');
    essai('autoriser une IA enregistre le choix, garde la feuille ouverte et rend le clavier à cette option', await jusqua("document.querySelector('.eq-switch[open] [data-eq-switch=claude]:enabled:checked') && document.querySelector('.eq-switch summary').textContent.endsWith('· activé') && document.activeElement?.dataset.eqSwitch === 'claude'"));
    await clic('.eq-switch [data-eq-switch="claude"]');
    essai('retirer la dernière autorisation désactive le Switch dans la feuille', await jusqua("document.querySelector('.eq-switch[open] [data-eq-switch=claude]:enabled:not(:checked)') && document.querySelector('.eq-switch summary').textContent.endsWith('· désactivé')"));
    await touche('Escape', 'Escape', 27);

    titre('Suivre une conversation de montage');
    await js("document.querySelector('#outils-editeur summary').focus()");
    await touche('Enter', 'Enter', 13);
    await touche('Tab', 'Tab', 9);
    essai('Outils s’ouvre au clavier et donne accès aux retours', await js("document.querySelector('#outils-editeur').open && document.activeElement.id === 'b-retours'"));
    await touche('Escape', 'Escape', 27);
    essai('Échap referme Outils et rend le clavier à son bouton', await js("!document.querySelector('#outils-editeur').open && document.activeElement.matches('#outils-editeur summary')"));
    await clic('#outils-editeur summary');
    await clic('#b-reglages');
    essai('Réglages et moteurs ouvre la feuille depuis Outils', await jusqua("!document.querySelector('#outils-editeur').open && !document.querySelector('#voile').classList.contains('cache') && document.querySelector('#feuille').textContent.includes('Réglages')"));
    await touche('Escape', 'Escape', 27);

    const cheminConversation = path.join(ctx.P.racine, 'claude', 'etat.json');
    const histoire = JSON.parse(fs.readFileSync(cheminConversation, 'utf8'));
    for (let i = 0; i < 24; i++) {
      histoire.echanges.push({role: i % 2 ? 'claude' : 'humain', texte: `Reprenons le plan ${i + 1} du carnet de voyage.`, quand: new Date(1700000000000 + i * 30000).toISOString()});
    }
    fs.writeFileSync(cheminConversation, JSON.stringify(histoire));
    await js('window.derush.relireIA()');
    await js("(() => { document.querySelector('#cl-haut').scrollTop = 90; const champ = document.querySelector('#cl-texte'); champ.focus(); champ.value = 'Garde le son du lac'; champ.dispatchEvent(new Event('input', {bubbles:true})); champ.setSelectionRange(6, 8); })()");
    essai('le retour au dernier message apparaît quand on remonte dans le fil', await jusqua("document.querySelector('#cl-revenir:not(.cache)')"));
    const lecture = await js("document.querySelector('#cl-haut').scrollTop");
    histoire.echanges.push({role: 'claude', texte: 'La dernière coupe est prête.', quand: new Date().toISOString()});
    fs.writeFileSync(cheminConversation, JSON.stringify(histoire));
    await js('window.derush.relireIA()');
    essai('une réponse arrive sans déplacer la lecture, le brouillon ou la sélection de texte',
      await jusqua("document.querySelector('.cl-fil').textContent.includes('La dernière coupe est prête.')")
      && Math.abs(await js("document.querySelector('#cl-haut').scrollTop") - lecture) < 2
      && await js("document.activeElement?.id === 'cl-texte' && document.activeElement.value === 'Garde le son du lac' && document.activeElement.selectionStart === 6 && document.activeElement.selectionEnd === 8"));
    await clic('#cl-revenir');
    essai('Dernier message retrouve le bas et place le clavier dans l’historique', await jusqua("document.querySelector('#cl-revenir.cache') && document.activeElement?.id === 'cl-haut' && document.activeElement.scrollHeight - document.activeElement.clientHeight - document.activeElement.scrollTop < 2"));
    await clic('.cl-relances summary');
    await clic('.cl-relances button[data-idee]');
    essai('choisir une idée prépare le message et referme les suggestions', await js("document.activeElement?.id === 'cl-texte' && !!document.activeElement.value.trim() && !document.querySelector('.cl-relances').open"));

    await cdp('Emulation.setDeviceMetricsOverride', {width: 1024, height: 600, deviceScaleFactor: 1, mobile: false});
    await taper('#cl-texte', longMessage);
    await clic('#cl-envoyer', false);
    await jusqua("window.__appels.some(a => a.u === '/api/claude/demander')");
    const briefsEnvoyes = await appels('/claude\\/demander/');
    essai('un seul clic envoie le brief entier depuis le portable', briefsEnvoyes.length === 1 && briefsEnvoyes[0].message === longMessage);

    await js(`(() => {
      const origine = window.fetch;
      window.fetch = async (url, opts = {}) => {
        if (url === '/api/claude/ajouter') {
          window.__envoiDiffere = JSON.parse(opts.body);
          return Response.json({apres: window.__envoiDiffere.apres});
        }
        const rep = await origine(url, opts);
        if (url !== '/api/claude') return rep;
        const etat = await rep.json();
        const pieces = Array.from({length: 8}, (_, i) => ({id: 'J' + (i + 1), nom: 'Note ' + (i + 1) + '.txt', type: 'texte'}));
        return Response.json({...etat, pieces, en_cours: {moteur: 'claude', ecoute: true, etape: 'ia', depuis_s: 30, qualite: 'soigne', activite: [], messages: []}});
      };
      return window.derush.relireIA();
    })()`);
    essai('pendant un montage les deux délais d’envoi se lisent en entier', await jusqua("document.querySelectorAll('.cl-quand button').length === 2 && [...document.querySelectorAll('.cl-quand button')].every(b => b.clientWidth >= b.scrollWidth && b.clientHeight >= b.scrollHeight)"));
    await clic('.cl-quand [data-apres="1"]');
    essai('Après ce travail reste sélectionné et garde le clavier', await js("document.activeElement.matches('.cl-quand [data-apres=\"1\"][aria-pressed=true]') && document.querySelector('#cl-envoyer').title.includes('quand il aura fini')"));
    await cdp('Emulation.setDeviceMetricsOverride', {width: 960, height: 540, deviceScaleFactor: 1, mobile: false});
    await taper('#cl-texte', longMessage);
    essai('pendant le montage, la flèche reste cliquable avec un long texte et le choix du délai', await envoiVisible());
    await clic('#cl-envoyer', false);
    essai('le message part entier avec le délai choisi', await jusqua("window.__envoiDiffere?.apres === true") && await js('window.__envoiDiffere.message') === longMessage,
      await js("({longueur: window.__envoiDiffere?.message.length, fin: window.__envoiDiffere?.message.slice(-80)})"));

    titre('Une coupure au réveil du portable');
    await taper('#cl-texte', 'Brouillon au réveil');
    const miseEnCache = await js(`(() => {
      let fermetures = 0;
      const signaler = navigator.sendBeacon;
      navigator.sendBeacon = () => { fermetures++; return true; };
      try { window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})); }
      finally { navigator.sendBeacon = signaler; }
      return fermetures === 0;
    })()`);
    essai('la mise en cache de la fenêtre garde sa place sur le serveur', miseEnCache);
    await js("document.querySelector('#cl-texte').setSelectionRange(3, 7); window.__coupure = true;");
    await cdp('Page.setWebLifecycleState', {state: 'frozen'});
    await cdp('Page.setWebLifecycleState', {state: 'active'});
    await js("window.derush.relireIA()");
    const coupure = await jusqua("document.querySelector('#connexion-interrompue:not(.cache), #voile-arret')");
    essai('la fenêtre signale la coupure de connexion', coupure);
    await js("window.__coupure = false; window.dispatchEvent(new Event('online'))");
    essai('la même fenêtre retrouve le serveur et son brouillon avec le curseur au même endroit',
      await jusqua("!document.querySelector('#connexion-interrompue:not(.cache), #voile-arret')", 12000)
      && await js("document.activeElement?.id === 'cl-texte' && document.activeElement.value === 'Brouillon au réveil' && document.activeElement.selectionStart === 3 && document.activeElement.selectionEnd === 7"));

    titre('Au bout du compte');
    essai('aucune erreur dans la page', erreursPage.length === 0, erreursPage.slice(0, 5));
    essai('questions, prompteur et reformulation ont leur propre dossier, seul le long brief demande le montage',
      lancements().length === 3 && new Set(lancements().map(x=>x.cwd)).size===3 && (await appels('/claude\\/(demander|ajouter)/')).length === 1);
    await js(`(() => {
      const avant = window.fetch;
      window.fetch = (url, opts) => {
        if (url === '/api/file') throw new TypeError('Connexion coupée pendant le redémarrage');
        return url === '/api/signe' ? Response.json({erreur: 'Jeton manquant.'}, {status: 403}) : avant(url, opts);
      };
      return window.derush.api('GET', '/api/file').catch(() => {});
    })()`);
    essai('si Dérush a vraiment redémarré, la fenêtre propose de recharger', await jusqua("document.querySelector('#voile-arret button')?.textContent === 'Recharger'"));

    // Interrompre la première lecture de l'état, avant même que les minuteurs de l'éditeur soient installés.
    await cdp('Page.enable');
    const crochet = await cdp('Page.addScriptToEvaluateOnNewDocument', {source: `
      if (!sessionStorage.getItem('reprise-essai')) {
        const lire = window.fetch;
        window.fetch = async (url, opts) => {
          if (url === '/api/etat' || (url === '/api/signe' && !sessionStorage.getItem('reprise-essai'))) throw new TypeError('Coupure au démarrage');
          return lire(url, opts);
        };
      }`});
    await cdp('Page.reload');
    const enAttente = await jusqua("document.querySelector('#connexion-interrompue:not(.cache)')");
    await js("sessionStorage.setItem('reprise-essai', '1')");
    const projetRetrouve = await jusqua("window.derush?.projet()?.titre === 'Vlog Japon' && document.querySelector('#cl-texte') && !document.querySelector('#voile-arret')", 20000);
    essai('une coupure à l’ouverture laisse démarrer le projet dès le retour du serveur', enAttente && projetRetrouve,
      {enAttente, projetRetrouve, titre: await js('document.title'), voile: await texteDe('#voile-arret')});
    await cdp('Page.removeScriptToEvaluateOnNewDocument', {identifier: crochet.identifier});
    titre('Composer la miniature depuis les rushes du projet');
    await cdp('Page.reload', {ignoreCache: true});
    await jusqua("window.derush?.projet()?.titre === 'Vlog Japon' && document.querySelector('#b-miniature')", 20000);
    const proposition = (nom, source, fond) => ({nom, fond, calques: [
      {type: 'image', source, x: 45, y: 0, l: 55, h: 100},
      {type: 'texte', texte: 'Vendredi à Kyoto', x: 4, y: 10, l: 37, h: 80, couleur: '#ffffff', police: 'Montserrat', taille: 14, graisse: 600, ombre: '#0b2015'}
    ]});
    process.env.FAUX_REPONSE = JSON.stringify({propositions: [proposition('Le marché', 'F1', '#183e32'), proposition('Au temple', 'F2', '#1d274f')]});
    await cdp('Emulation.setDeviceMetricsOverride', {width: 1024, height: 640, deviceScaleFactor: 1, mobile: false});
    await clic('#outils-editeur summary');
    await clic('#b-miniature');
    essai('l’atelier des miniatures s’ouvre avant la création du film, la décoration générée est facultative',
      await jusqua("document.querySelector('.mn-atelier [data-generer] span')?.textContent.includes('Claude')") && await js("!document.querySelector('[data-decor]').checked"));
    await js(`(() => { const m = document.querySelector('[data-mode]'); m.value = 'personnelle'; m.onchange(); document.querySelector('[data-direction]').value = 'Vert de thé, titre à gauche.'; document.querySelector('[data-memoriser]').checked = true; })()`);
    await clic('.mn-atelier [data-generer]');
    const pr = await jusqua("document.querySelectorAll('.mn-propositions canvas').length === 2", 30000);
    essai('deux propositions issues du faux Claude sont dessinées en paysage, dans la vraie fenêtre', pr
      && await js("Array.from(document.querySelectorAll('.mn-propositions canvas')).every(c => c.width === 1280 && c.height === 720)"),
      await texteDe('.mn-atelier [data-etape]'));
    if (pr) {
      const avant = await js("document.querySelector('.mn-propositions canvas').toDataURL('image/jpeg', .92)");
      await clic('.mn-propositions summary');
      await taper('.mn-propositions [data-texte]', 'Le thé de Kyoto');
      const apres = await js("document.querySelector('.mn-propositions canvas').toDataURL('image/jpeg', .92)");
      await clic('.mn-propositions [data-choisir]');
      const choisi = await jusqua("document.querySelector('.mn-choisie img')?.naturalWidth === 1280");
      const {fichierChoisi, reprendreCouverture, choixCouverture} = await lib('couverture.mjs');
      const seq = {sequence: ctx.P.d.sequence};
      const photo = fichierChoisi(ctx.P, seq);
      essai('la retouche change les pixels et le JPEG choisi est exactement celui de l’aperçu',
        choisi && avant !== apres && fs.readFileSync(photo).equals(Buffer.from(apres.split(',')[1], 'base64')));
      const nom = 'vendredi-essai.mp4';
      fs.mkdirSync(path.join(ctx.P.racine, 'vidéos'), {recursive: true});
      fs.copyFileSync(chemins[0], path.join(ctx.P.racine, 'vidéos', nom));
      reprendreCouverture(ctx.P, seq, nom);
      essai('l’export de la séquence reprend le titre corrigé et le JPEG du projet', choixCouverture(ctx.P, {video: nom}).textes[0] === 'Le thé de Kyoto'
        && fs.readFileSync(fichierChoisi(ctx.P, {video: nom})).equals(fs.readFileSync(photo)));
      await clic('.mn-atelier [data-fermer]');
      await js(`window.derush.publication('vendredi-essai.mp4', 'partage')`);
      await clic('.pub-atelier [data-pa="miniature"]');
      essai('la miniature se retrouve dans Partage sans avoir demandé de plan, la charte gardée est relue',
        await jusqua("document.querySelector('.mn-choisie img')?.naturalWidth === 1280 && document.querySelector('[data-direction]')?.value.includes('Vert de thé')"));
      await js("document.querySelector('[data-format]').value = 'portrait'");
      await clic('.mn-atelier [data-generer]');
      essai('sur le film exporté les propositions en portrait laissent en place le JPEG déjà choisi',
        await jusqua("document.querySelector('.mn-propositions canvas')?.height === 1280", 30000) && fs.readFileSync(fichierChoisi(ctx.P, {video: nom})).equals(fs.readFileSync(photo)));
      await clic('.mn-propositions article:nth-child(2) [data-choisir]');
      essai('choisir la variante verticale depuis Partage ne change que la couverture de ce fichier',
        await jusqua("document.querySelector('.mn-choisie img')?.naturalWidth === 720") && choixCouverture(ctx.P, {video: nom}).indice === 1 && choixCouverture(ctx.P, seq).indice === 0);
      await clic('.mn-atelier [data-fermer]');
      await clic('.pub-atelier [data-pa="fermer"]');
      if (await js("document.querySelector('#claude').classList.contains('cache')")) await clic('#b-claude');
      await taper('#cl-texte', 'Miniature : le marché de Kyoto');
      await clic('#cl-envoyer');
      essai('une demande de miniature dans la conversation lance l’atelier avec les mots du monteur',
        await jusqua("document.querySelector('.mn-atelier [data-souhait]')?.value === 'le marché de Kyoto'")
        && await jusqua("document.querySelectorAll('.mn-propositions canvas').length === 2 && !document.querySelector('[data-generer]').disabled", 30000));
      await clic('.mn-atelier [data-fermer]');
    }
    if(lienMobile){
      titre('La séance sur un téléphone émulé, avec le micro synthétique de Chrome');
      await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      if(lienNarrateur){
        await cdp('Page.navigate',{url:lienNarrateur});
        essai('le téléphone de Léa présente son rôle et sa seule réplique',await jusqua("document.querySelector('#narrateur')?.textContent==='Voix de Léa' && document.querySelector('#phrase')?.textContent==='Tu as entendu le déclic ?' && document.querySelector('#compteur')?.textContent==='Phrase 1 / 1'"));
      }
      await cdp('Page.navigate',{url:lienMobile});
      // Une page en arrière-plan annule son décompte. Le téléphone que le test manipule est au premier plan.
      await cdp('Page.bringToFront');
      await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
      essai('la page de lecture montre la phrase et les consignes sans débordement horizontal',await jusqua("document.querySelector('#phrase')?.textContent==='Tu entends ce clic ?' && document.querySelector('#ton')?.textContent==='Avec curiosité' && document.querySelector('#pause')?.textContent==='Respire à la fin' && document.documentElement.scrollWidth<=innerWidth"));
      const phaseStudio = (nom) => "document.querySelector('#console')?.dataset.phase===" + JSON.stringify(nom);
      // Une barre hors de l’axe central est un échantillon de voix. La grille de fond est en CSS.
      const ondeVisible = `(() => {
        const c = document.querySelector('#onde'), haut = Math.floor(c.height / 2) - 3;
        if (haut < 1) return false;
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, haut).data;
        return pixels.some((v, i) => i % 4 === 3 && v > 0);
      })()`;
      essai('le studio sert le logo et les deux polices de Dérush',await jusqua("document.querySelector('.marque img').naturalWidth>0 && document.fonts.check('16px Anton') && document.fonts.check('16px \"Geist Mono\"')"));
      await capture('studio-voix-01-lecture');
      for (const [largeur, hauteur] of [[320,568],[844,390],[1280,720]]) {
        await cdp('Emulation.setDeviceMetricsOverride',{width:largeur,height:hauteur,deviceScaleFactor:1,mobile:largeur<1000});
        essai('le prompteur à '+largeur+' px garde son bouton accessible sans débordement',await js("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#micro').getBoundingClientRect().height>=44 && document.querySelector('#apres').getBoundingClientRect().width>=44"));
      }
      await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      await js(`(() => {
        const demander = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async options => {
          if (window.__refusStudio) throw new DOMException('Micro refusé', 'NotAllowedError');
          const flux = await demander(options);
          window.__pisteStudio = flux.getAudioTracks()[0];
          if (window.__retardStudio) await new Promise(ok => { window.__autoriserStudio = ok; });
          return flux;
        };
      })()`);
      await js('window.__refusStudio=true');
      await clic('#micro');
      essai('le refus du micro laisse choisir une prise audio',await jusqua(phaseStudio('repos') + " && !document.querySelector('#secours').hidden && document.querySelector('#etat').textContent.includes('Autorise')"));
      await js('window.__refusStudio=false; window.__retardStudio=true');
      await clic('#micro');
      await jusqua("typeof window.__autoriserStudio==='function'");
      await clic('#micro');
      await js('window.__retardStudio=false; window.__autoriserStudio()');
      essai('une autorisation arrivée après Annuler ne rallume pas le micro',await jusqua(phaseStudio('repos') + " && window.__pisteStudio.readyState==='ended' && document.querySelector('#garder').hidden"));
      await clic('#micro');
      await jusqua(phaseStudio('decompte'));
      await clic('#micro');
      essai('annuler le décompte libère la piste et ne crée aucun brouillon',await jusqua(phaseStudio('repos') + " && window.__pisteStudio?.readyState==='ended' && document.querySelector('#garder').hidden"));
      await clic('#micro');
      const chiffre = (n) => phaseStudio('decompte') + " && document.querySelector('#compte').textContent==='" + n + "'";
      const trois = await jusqua(chiffre(3));
      await js('window.__pisteStudio.enabled=false');
      const deux = await jusqua(chiffre(2));
      await capture('studio-voix-02-decompte');
      const un = await jusqua(chiffre(1));
      essai('les trois secondes de préparation précèdent le départ',trois && deux && un && await jusqua(phaseStudio('direct')));
      await dormir(250);
      essai('le visualiseur reste plat quand le micro est silencieux',!(await js(ondeVisible)));
      await js('window.__pisteStudio.enabled=true');
      essai('le signal du micro dessine une onde pendant la prise',await jusqua(ondeVisible,3500));
      await dormir(650); // Enregistrer aussi le signal établi, après le temps de démarrage du codec.
      await capture('studio-voix-03-direct');
      await clic('#micro');
      essai('une première prise s’écoute sans être envoyée',await jusqua("document.querySelector('#audio')?.src.startsWith('blob:') && !document.querySelector('#garder').hidden"));
      essai('la réécoute conserve la forme d’onde et libère le micro',await jusqua(phaseStudio('ecoute') + " && window.__pisteStudio.readyState==='ended' && " + ondeVisible));
      await js("document.querySelector('#audio').play()");
      essai('la prise se lit sur le téléphone',await jusqua("document.querySelector('#audio').currentTime>0"));
      await js("document.querySelector('#audio').pause()");
      await cdp('Page.reload',{ignoreCache:true});
      essai('le brouillon reprend après rechargement du téléphone',await jusqua("document.querySelector('#audio')?.src.startsWith('blob:') && !document.querySelector('#garder').disabled && !location.hash"));
      await clic('#garder');
      essai('garder avance à la seconde phrase',await jusqua("document.querySelector('#compteur')?.textContent==='Phrase 2 / 2' && !document.querySelector('#micro').disabled"));
      await clic('#micro');await jusqua("document.querySelector('#lib-micro')?.textContent==='Arrêter'");await dormir(1000);await clic('#micro');
      await jusqua("!document.querySelector('#garder').hidden && !document.querySelector('#garder').disabled");await clic('#garder');
      await jusqua("!document.querySelector('#terminer').hidden && !document.querySelector('#terminer').disabled");
      await clic('#terminer');
      essai('l’envoi final confirme à la personne que sa voix est partie',await jusqua("!document.querySelector('#attente').hidden && document.querySelector('#message')?.textContent.includes('envoyée')"));
      await capture('studio-voix-04-envoi');
      const seance=new URL(lienMobile).hash.slice(1).split('.')[0];
      const r=await ctx.studioVoix.lire(P,seance);
      essai('la voix enregistrée dans le navigateur devient un seul média audio du projet',r.etat==='recue' && P.media(r.media)?.type==='audio' && r.passages.length===2,r.message);
      const dernierePrise = r.passages[1];
      essai('le MP4 ne contient pas les trois secondes du décompte',dernierePrise && dernierePrise.sortie - dernierePrise.entree < 2.8);
    }
    try { await Promise.race([cdp('Browser.close'),dormir(2500)]); } catch { /* déjà fermé */ }
    sock.close();
    await Promise.race([ctx.file.vide(), dormir(20000)]);
    essai('le serveur n’a laissé tomber aucune erreur', tombes.length === 0, tombes.map((e) => String(e?.stack ?? e).slice(0, 300)));
  } catch (e) {
    essai('les essais de l’interface sont allés au bout', false, e.stack);
  }
}
if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
  await Promise.race([new Promise((res) => chrome.once('exit', res)), dormir(2500)]);
  if (chrome.exitCode === null && chrome.signalCode === null) { try { chrome.kill(); } catch { /* déjà fermé */ } }
}
serveur?.close();
await dormir(300);
if (bons === total) {
  try { fs.rmSync(T, {recursive: true, force: true, maxRetries: 6, retryDelay: 200}); }
  catch (e) { console.log(`Le dossier temporaire de l’essai reste ouvert : ${T} (${e.code ?? e.message})`); }
}
else console.log(`\nLe dossier d’essai est gardé pour comprendre : ${T}`);
console.log(`\n${bons} essais réussis sur ${total}`);
process.exit(bons === total ? 0 : 1); // les états des moteurs en cours de calcul retiendraient le processus
