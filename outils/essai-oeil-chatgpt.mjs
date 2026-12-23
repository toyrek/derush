#!/usr/bin/env node
// Dérush — les essais de l'œil de ChatGPT (lib/oeil-chatgpt.mjs) : un modèle de ChatGPT qui entend regarde ET écoute un
// rush, par Codex. Le catalogue (les modèles qui entendent), le plan des planches, la matière préparée par FFmpeg
// (planches marquées de leur temps, son par morceaux d'une minute), le script donné au modèle (joué pour de vrai dans
// une boîte, comme dans son outil « exec »), la preuve lue dans le journal de la session, les refus (forfait à bout,
// réponse sans avoir regardé, son coupé), puis sa place dans Dérush : la voie « chatgpt » du réalisateur, l'équipe,
// « Analyser », le découpage, l'index posé pour le monteur.
//   node outils/essai-oeil-chatgpt.mjs [dossier où créer le dossier d'essai]
// Aucun appel réel : un faux Codex (il écrit son journal de session comme le vrai), un dossier de Dérush jetable
// (DERUSH_SUPPORT), un dossier de Codex jetable (CODEX_HOME). Il faut FFmpeg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes seraient essayées (AGENTS.md, « Les
// fausses commandes des essais ») ; DERUSH_CODEX nomme plus bas le faux Codex de ce banc
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai', DERUSH_NPM: 'sans-npm-pendant-l-essai'});

if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-oeil-chatgpt.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.mkdtempSync(path.join(base, 'derush-essai-oeil-'));
const support = path.join(tmp, 'support');
const HOME_CODEX = path.join(tmp, 'codex-home');
const maison = path.join(tmp, 'maison');
for (const d of [support, HOME_CODEX, path.join(maison, 'AppData', 'Local')]) fs.mkdirSync(d, {recursive: true});
const JOURNAL = path.join(tmp, 'codex.jsonl');
const JOURNAL_QUOTA = path.join(tmp, 'lectures-du-forfait.txt');
const FAUX = path.join(tmp, 'faux-codex.cjs');
Object.assign(process.env, {DERUSH_SUPPORT: support, CODEX_HOME: HOME_CODEX, HOME: maison, USERPROFILE: maison, DERUSH_CODEX: FAUX, DERUSH_OEIL_GRACE_MS: '1500',
  FAUX_JOURNAL: JOURNAL, FAUX_COMPTEUR: path.join(tmp, 'compteur.txt'), FAUX_QUOTA_JOURNAL: JOURNAL_QUOTA});
delete process.env.DERUSH_GEMINI_CLE;
// de fausses clés dans l'environnement de Dérush : aucune ne doit arriver jusqu'à Codex
Object.assign(process.env, {ELEVENLABS_API_KEY: 'fausse-cle-elevenlabs', OPENAI_API_KEY: 'fausse-cle-openai', TREG_TOKEN: 'faux-jeton-treg', MON_SECRET: 'faux-secret'});

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${typeof (detail || cond) === 'string' ? detail || cond : JSON.stringify(detail || cond).slice(0, 700)}` : ''}`); } };
const attrape = async (f) => { try { await f(); return null; } catch (e) { return e; } };
const sha = (t) => createHash('sha256').update(t).digest('hex');

// ——— le faux Codex ———
// Il répond à « --version », « login status », « features list », « debug models » ; pour « exec », il lit la demande sur
// son entrée, en sort le script que Dérush lui donne et le JOUE dans une boîte (vm) avec les mêmes gestes que l'outil
// « exec » du vrai (tools.view_image, tools.exec_command, text, image, audio), puis écrit son journal de session avec ce
// que le modèle a reçu : c'est ce journal que Dérush relit pour la preuve.
const CATALOGUE = {models: [
  {slug: 'gpt-6.3-astra', display_name: 'GPT-6.3-Astra', description: 'Voit et entend.', visibility: 'list', priority: 1, input_modalities: ['text', 'image', 'audio'],
    supported_reasoning_levels: [{effort: 'low'}, {effort: 'medium'}, {effort: 'high'}, {effort: 'xhigh'}, {effort: 'max'}, {effort: 'ultra'}, {effort: 'persistent'}], service_tiers: [{id: 'priority', name: 'Fast'}]},
  {slug: 'gpt-6.2-astra', display_name: 'GPT-6.2-Astra', description: 'Voit.', visibility: 'list', priority: 2, input_modalities: ['text', 'image'], supported_reasoning_levels: [{effort: 'low'}, {effort: 'medium'}, {effort: 'high'}]},
  {slug: 'gpt-6.3-astra-mini', display_name: 'GPT-6.3-Astra-Mini', description: 'Entend, sans réflexion moyenne.', visibility: 'list', priority: 3, input_modalities: ['text', 'image', 'audio', 'VIDÉO !'], supported_reasoning_levels: [{effort: 'high'}, {effort: 'ultra'}]},
  {slug: 'cache', display_name: 'Caché', visibility: 'hide', input_modalities: ['text', 'audio']}]};
fs.writeFileSync(FAUX, `
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const a = process.argv.slice(2);
const mode = process.env.FAUX_MODE || '';
if (a[0] === '--version') { console.log('codex-cli 0.177.1'); process.exit(0); }
if (a[0] === 'login' && a[1] === 'status') { console.log(mode === 'deconnecte' ? 'Not logged in' : 'Logged in using ChatGPT'); process.exit(0); }
if (a[0] === 'features' && a[1] === 'list') { console.log(['apps  stable  true', 'memories  stable  true', 'plugins  stable  true'].join('\\n')); process.exit(0); }
if (a[0] === 'debug' && a[1] === 'models') { console.log(${JSON.stringify(JSON.stringify(CATALOGUE))}); process.exit(0); }
if (a[0] === 'app-server') {
  // comme le vrai : « account/rateLimits/read » rend le forfait (FAUX_QUOTA_POURCENT : la part utilisée de la semaine)
  if (!process.env.FAUX_QUOTA_POURCENT) process.exit(2);
  if (process.env.FAUX_QUOTA_JOURNAL) fs.appendFileSync(process.env.FAUX_QUOTA_JOURNAL, 'lu\\n');
  let recu = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    recu += d;
    for (let i = recu.indexOf('\\n'); i >= 0; i = recu.indexOf('\\n')) {
      let m = null;
      try { m = JSON.parse(recu.slice(0, i)); } catch { /* pas du JSON */ }
      recu = recu.slice(i + 1);
      if (m?.id === 1) console.log(JSON.stringify({id: 1, result: {}}));
      if (m?.id === 2) console.log(JSON.stringify({id: 2, result: {rateLimits: {planType: 'plus', primary: {usedPercent: Number(process.env.FAUX_QUOTA_POURCENT), windowDurationMins: 10080, resetsAt: Math.round(Date.now() / 1000) + 86400}}}}));
    }
  });
  return;
}
if (a[0] !== 'exec') process.exit(2);
let demande = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { demande += d; });
process.stdin.on('end', async () => {
  const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
  const n = Number(fs.existsSync(process.env.FAUX_COMPTEUR) ? fs.readFileSync(process.env.FAUX_COMPTEUR, 'utf8') : 0) + 1;
  fs.writeFileSync(process.env.FAUX_COMPTEUR, String(n));
  const fil = '01bb' + Date.now().toString(16) + '-faux-' + process.pid;
  const note = {args: a, cwd: process.cwd(), demande, home: process.env.CODEX_HOME, n, role: fs.existsSync('AGENTS.md') ? fs.readFileSync('AGENTS.md', 'utf8') : null,
    competences: fs.existsSync(path.join('.agents', 'skills')) ? fs.readdirSync(path.join('.agents', 'skills')).length : 0, fichiers: fs.readdirSync('.').sort(), cles: Object.keys(process.env).filter((k) => /KEY|TOKEN|SECRET|_CLE$/i.test(k) && !/^(CLAUDE_|CODEX_)/i.test(k)), valeurs: Object.values(process.env).filter((v) => /^fauss?e?-?(cle|jeton|secret)|^faux-/.test(String(v)))};
  out({type: 'thread.started', thread_id: fil});
  out({type: 'turn.started'});
  if (mode === 'quota') { fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify(note) + '\\n'); out({type: 'turn.failed', error: {message: "You've hit your usage limit. Upgrade to Pro or try again later."}}); process.exit(1); }
  if (mode === 'vide') { fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify(note) + '\\n'); out({type: 'turn.completed', usage: {}}); process.exit(0); }
  // le journal de la session, comme le vrai : $CODEX_HOME/sessions/AAAA/MM/JJ/rollout-…-<fil>.jsonl
  const d = new Date();
  const dossier = path.join(process.env.CODEX_HOME, 'sessions', String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'));
  fs.mkdirSync(dossier, {recursive: true});
  const lignes = [{type: 'session_meta', payload: {id: fil}}];
  const script = /=== LE SCRIPT ===\\n([\\s\\S]*?)\\n=== FIN DU SCRIPT ===/.exec(demande)?.[1] ?? null;
  const regarde = script && !(mode === 'sans-regarder' || (mode === 'puis-bon' && n === 1));
  let sortie = [];
  if (regarde) {
    const boite = {
      text: (t) => sortie.push({type: 'input_text', text: String(t)}),
      image: (u) => sortie.push({type: 'input_image', image_url: String(u), detail: 'original'}),
      audio: (u) => sortie.push({type: 'input_audio', audio_url: String(u)}),
      tools: {
        view_image: async ({path: f}) => ({image_url: 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64')}),
        exec_command: async ({cmd, workdir}) => {
          const f = /^cat (\\S+)$/.exec(cmd)?.[1];
          if (!f) throw new Error('commande refusée : ' + cmd);
          let t = fs.readFileSync(path.join(workdir, f), 'utf8');
          if (mode === 'coupe') t = t.slice(0, Math.floor(t.length / 2)) + '…[sortie coupée]';
          return {output: t + '\\n', exit_code: 0};
        }},
    };
    await vm.runInNewContext('(async () => {' + script + '\\n})()', boite);
    lignes.push({type: 'response_item', payload: {type: 'custom_tool_call', name: 'exec', call_id: 'c1', input: script}});
    lignes.push({type: 'response_item', payload: {type: 'custom_tool_call_output', call_id: 'c1', output: sortie}});
  }
  fs.writeFileSync(path.join(dossier, 'rollout-essai-' + fil + '.jsonl'), lignes.map((x) => JSON.stringify(x)).join('\\n') + '\\n');
  note.sortie = sortie.map((x) => (x.type === 'input_text' ? x.text : x.type));
  fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify(note) + '\\n');
  const media = !!script;
  const reponse = process.env.FAUX_REPONSE || (media
    ? JSON.stringify({resume: 'Vu et entendu par ChatGPT.', contenu: ['mire', 'bip'], lieu: 'un studio', ambiance: 'calme', personnes: '', moments: [{de: 0, a: 2, image: 'une mire', son: 'un bip', interet: 4, type: 'ambiance'}, {de: 2, a: 99, image: 'la mire tourne', son: 'silence', interet: 9, type: 'action'}],
      repliques: [{de: 0.4, a: 1.6, qui: 'une voix', texte: 'Bonjour à tous'}], meilleurs: [{de: 0.4, a: 1.6, role: 'accroche', pourquoi: 'le bip'}], problemes: [], texte_a_l_ecran: [], usage: 'plan de coupe', note: 4, conseil: 'garder le début'})
    : JSON.stringify({idee: 'le bip puis la mire', duree: 3, plans: [{rush: 'M1', de: 0.4, a: 1.6, role: 'accroche', texte: 'BONJOUR'}, {rush: 'M1', de: 2, a: 3, role: 'chute'}]}));
  out({type: 'item.completed', item: {type: 'agent_message', text: 'Je regarde.', phase: 'commentary'}});
  out({type: 'item.completed', item: {type: 'agent_message', text: reponse, phase: 'final_answer'}});
  out({type: 'turn.completed', usage: {input_tokens: 12000, cached_input_tokens: 11000, output_tokens: 900}});
  // le vrai restait parfois ouvert après son tour : Dérush doit l'arrêter lui-même
  if (mode === 'traine') setInterval(() => {}, 1000); else process.exit(0);
});
`);
// ——— un faux Google (la clé de Gemini) : le secours de ChatGPT quand il ne peut pas regarder ———
const CLE_GOOGLE = 'cle-essai-0123456789-ABCDEFGHIJ';
let demandesGoogle = 0;
const google = http.createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    const json = (code, o, h = {}) => { res.writeHead(code, {'content-type': 'application/json', ...h}); res.end(JSON.stringify(o)); };
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/v1beta/models') return json(200, {models: [{name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', supportedGenerationMethods: ['generateContent']}]});
    if (u.pathname === '/upload/v1beta/files') return json(200, {}, {'x-goog-upload-url': `http://127.0.0.1:${google.address().port}/envoi/1`});
    if (u.pathname.startsWith('/envoi/')) return json(200, {file: {name: 'files/f1', uri: 'https://faux/files/f1', mimeType: 'video/mp4', state: 'ACTIVE'}});
    if (u.pathname.startsWith('/v1beta/files/')) return json(200, {name: 'files/f1', uri: 'https://faux/files/f1', mimeType: 'video/mp4', state: 'ACTIVE'});
    if (/:generateContent$/.test(u.pathname)) { demandesGoogle++; return json(200, {candidates: [{content: {parts: [{text: JSON.stringify({resume: 'Vu et entendu par Gemini.', moments: [{de: 0, a: 3, image: 'une mire', son: 'un bip', interet: 3, type: 'ambiance'}], meilleurs: [], problemes: [], texte_a_l_ecran: []})}]}, finishReason: 'STOP'}], usageMetadata: {totalTokenCount: 10}}); }
    json(404, {error: {code: 404, message: 'introuvable', status: 'NOT_FOUND'}});
  });
});
await new Promise((x) => google.listen(0, '127.0.0.1', x));
process.env.DERUSH_GEMINI_BASE = `http://127.0.0.1:${google.address().port}`;

const notes = () => (fs.existsSync(JOURNAL) ? fs.readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const lancements = () => notes().length;

const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const O = await imp('oeil-chatgpt.mjs');
const G = await imp('gemini-api.mjs');
const E = await imp('equipe.mjs');
const IA = await imp('ia.mjs');
const MI = await imp('modeles-ia.mjs');
const Q = await imp('quotas.mjs');
const {lireReglages, changerReglages} = await imp('reglages.mjs');
const {lireJson, FFMPEG} = await imp('outils.mjs');
const ffmpeg = (args) => { const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]); if (r.status) throw new Error(String(r.stderr)); };

try {
  console.log('Le catalogue : les modèles qui entendent');
  const liste = MI.lireCatalogueCodex(JSON.stringify(CATALOGUE));
  essai('le catalogue de Codex garde les entrées de chaque modèle (texte, image, son), et rien d’autre qu’un mot simple', JSON.stringify(liste.map((m) => m.entrees)) === JSON.stringify([['text', 'image', 'audio'], ['text', 'image'], ['text', 'image', 'audio']]), liste.map((m) => m.entrees));
  essai('un modèle caché du compte n’est jamais proposé', !liste.some((m) => m.id === 'cache'));
  const entendent = O.modelesQuiEntendent(liste);
  essai('ceux qui entendent : GPT-6.3 Astra et son petit frère, pas GPT-6.2', JSON.stringify(entendent.map((m) => m.id)) === JSON.stringify(['gpt-6.3-astra', 'gpt-6.3-astra-mini']));
  essai('le modèle qui regarde : le premier qui entend ; celui choisi s’il entend ; jamais un modèle sourd', O.modeleOeil({}, entendent).id === 'gpt-6.3-astra' && O.modeleOeil({oeil_chatgpt: {modele: 'gpt-6.3-astra-mini'}}, entendent).id === 'gpt-6.3-astra-mini' && O.modeleOeil({oeil_chatgpt: {modele: 'gpt-6.2-astra'}}, entendent).id === 'gpt-6.3-astra' && O.modeleOeil({}, []) === null);
  essai('sa réflexion : moyenne par défaut, celle choisie si le modèle la propose ; jamais « ultra » ni « persistent »',
    O.effortOeil(entendent[0], {}) === 'medium' && O.effortOeil(entendent[0], {oeil_chatgpt: {effort: 'high'}}) === 'high' && O.effortOeil(entendent[0], {oeil_chatgpt: {effort: 'ultra'}}) === 'medium'
    && O.effortOeil(entendent[0], {oeil_chatgpt: {effort: 'persistent'}}) === 'medium' && O.effortOeil(entendent[1], {}) === 'high');

  console.log('Le plan des planches');
  const p14 = O.planPlanches(14, 720, 1280);
  const p90 = O.planPlanches(90, 1920, 1080);
  const p900 = O.planPlanches(900, 1920, 1080);
  essai('un passage court (14 s, vertical) : une image toutes les demi-secondes, 28 images, de grandes cases', p14.pas === 0.5 && p14.images === 28 && p14.case.largeur * p14.case.hauteur > 140000 && p14.par_planche === p14.colonnes * p14.lignes, p14);
  essai('une minute et demie : une image par seconde, 90 images', p90.pas === 1 && p90.images === 90 && p90.case.largeur > p90.case.hauteur, p90);
  essai('un quart d’heure : 360 images au plus, espacées de 3 s', p900.pas === 3 && p900.images === 300 && p900.images <= O.IMAGES_MAX, p900);
  essai('les cases tiennent dans la planche, à des tailles paires', [p14, p90, p900].every((p) => p.case.largeur % 2 === 0 && p.case.hauteur % 2 === 0 && p.colonnes * p.case.largeur <= 1560 && p.lignes * p.case.hauteur <= 1100));
  essai('un format extrême (un bandeau, une colonne) reste lisible', O.planPlanches(10, 4000, 400).colonnes >= 1 && O.planPlanches(10, 300, 3000).lignes >= 1);

  console.log('La matière préparée par FFmpeg');
  const video = path.join(tmp, 'rush.mp4');
  const longue = path.join(tmp, 'longue.mp4');
  const muette = path.join(tmp, 'muette.mp4');
  const son = path.join(tmp, 'voix.m4a');
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=10:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video]);
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=2:duration=130', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=130', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '32k', '-shortest', longue]);
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=5:duration=2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-an', muette]);
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=2', '-c:a', 'aac', son]);
  const dm = (n) => { const d = path.join(tmp, `matiere-${n}`); fs.mkdirSync(d, {recursive: true}); return d; };
  const m3 = await O.preparerMatiere(video, dm('court'));
  const jpeg = (f) => { const b = fs.readFileSync(f); return b[0] === 0xff && b[1] === 0xd8; };
  essai('un rush de 3 s : six images sur une planche, marquées de leur temps, et le son en un morceau', m3.pas === 0.5 && m3.planches.length === 1 && m3.planches[0].images === 6 && m3.planches[0].de === 0 && m3.planches[0].a === 2.5 && jpeg(path.join(dm('court'), m3.planches[0].fichier)) && m3.sons.length === 1 && m3.sons[0].de === 0 && m3.sons[0].a === 3 && m3.marquees === true, m3);
  const b64 = fs.readFileSync(path.join(dm('court'), m3.sons[0].fichier), 'utf8');
  const mp3 = Buffer.from(b64, 'base64');
  essai('le son : du MP3 écrit en base64, sa taille et son empreinte notées, le fichier MP3 lui-même retiré', m3.sons[0].mime === 'audio/mpeg' && b64.length === m3.sons[0].taille && sha(b64) === m3.sons[0].empreinte && (mp3.subarray(0, 3).toString() === 'ID3' || (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0)) && !fs.readdirSync(dm('court')).some((n) => /\.mp3$/.test(n)), fs.readdirSync(dm('court')));
  const m130 = await O.preparerMatiere(longue, dm('longue'));
  essai('130 s : une image par seconde sur plusieurs planches qui se suivent, le son en trois morceaux d’une minute au plus', m130.pas === 1 && m130.planches.length === Math.ceil(130 / m130.par_planche) && m130.planches.reduce((n, p) => n + p.images, 0) === 130 && m130.planches[1].de === m130.par_planche
    && JSON.stringify(m130.sons.map((s) => [s.de, s.a])) === JSON.stringify([[0, 60], [60, 120], [120, 130]]), {planches: m130.planches, sons: m130.sons.map((s) => [s.de, s.a, s.taille])});
  essai('un morceau d’une minute reste loin de la limite de Codex (1 Mio par sortie de commande)', m130.sons.every((s) => s.taille < 700000));
  const mm = await O.preparerMatiere(muette, dm('muette'));
  const ms = await O.preparerMatiere(son, dm('son'));
  essai('une vidéo muette : des images, aucun son (et c’est dit) ; un son seul : aucun image', mm.planches.length === 1 && mm.sons.length === 0 && mm.a_du_son === false && ms.planches.length === 0 && ms.sons.length === 1 && ms.pas === null, {mm, ms});
  const mc = await O.preparerMatiere(longue, dm('coupe'), {dureeMax: 30});
  essai('un fichier plus long que la limite : seul le début est préparé, et la durée entière est gardée pour le dire', mc.duree === 30 && Math.round(mc.coupe) === 130 && mc.sons.length === 1 && mc.planches.reduce((n, p) => n + p.images, 0) === 30, mc);
  const mp = await O.preparerMatiere(longue, dm('passage'), {de: 64.5, a: 70});
  essai('un passage (de 64,5 s à 70 s) : seulement lui, et les temps restent ceux du fichier', mp.debut === 64.5 && Math.abs(mp.duree - 5.5) < 0.01 && mp.pas === 0.5 && mp.planches[0].de === 64.5 && mp.planches.reduce((n, p) => n + p.images, 0) === 11 && mp.planches.at(-1).a === 69.5 && mp.sons.length === 1 && mp.sons[0].de === 64.5 && mp.sons[0].a === 70 && mp.coupe === null, mp);
  const mso = await O.preparerMatiere(video, dm('son-seul'), {images: false});
  essai('le son seul d’une vidéo, quand on ne veut pas les images', mso.planches.length === 0 && mso.sons.length === 1 && mso.a_des_images === true);
  essai('un passage vide ou hors du fichier est refusé', !!(await attrape(() => O.preparerMatiere(video, dm('vide'), {de: 2, a: 2}))) && !!(await attrape(() => O.preparerMatiere(video, dm('vide2'), {de: 1, a: 0.5}))));
  const pasMedia = path.join(tmp, 'texte.txt');
  fs.writeFileSync(pasMedia, 'rien à voir');
  essai('un fichier sans image ni son est refusé', !!(await attrape(() => O.preparerMatiere(pasMedia, dm('rien')))));

  console.log('Le script donné au modèle');
  const script = O.scriptOeil(m130, dm('longue'));
  essai('il règle l’outil exec : assez de temps et assez de place pour tout recevoir', /^\/\/ @exec: \{"yield_time_ms": 900000, "max_output_tokens": 200000\}\n/.test(script));
  const jouer = async (s, {coupe = false} = {}) => {
    const sortie = [];
    await vm.runInNewContext(`(async () => {${s}\n})()`, {
      text: (t) => sortie.push(['texte', String(t)]), image: (u) => sortie.push(['image', sha(String(u).slice(String(u).indexOf(',') + 1))]), audio: (u) => sortie.push(['son', sha(String(u).slice(String(u).indexOf(',') + 1)), String(u).slice(0, 23)]),
      tools: {view_image: async ({path: f}) => ({image_url: `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`}),
        exec_command: async ({cmd, workdir}) => { const t = fs.readFileSync(path.join(workdir, cmd.replace(/^cat /, '')), 'utf8'); return {output: coupe ? t.slice(0, 5000) : `${t}\n`}; }}});
    return sortie;
  };
  const joue = await jouer(script);
  const ordre = joue.filter((x) => x[0] !== 'texte').map((x) => x[0]);
  const attendu = [];
  { let k = 0; for (const s of m130.sons) { while (k < m130.planches.length && m130.planches[k].de < s.a) { attendu.push('image'); k++; } attendu.push('son'); } while (k++ < m130.planches.length) attendu.push('image'); }
  essai('joué comme dans l’outil du modèle : chaque planche montrée, chaque morceau de son donné à entendre, dans l’ordre du temps', JSON.stringify(ordre) === JSON.stringify(attendu) && joue.filter((x) => x[0] === 'son').every((x, i) => x[1] === m130.sons[i].empreinte && x[2] === 'data:audio/mpeg;base64,'), {ordre, attendu});
  essai('chaque planche et chaque son sont annoncés avec leurs temps, et la fin est dite', joue.some((x) => x[0] === 'texte' && x[1] === 'Images de 0 s à ' + `${m130.planches[0].a} s :`) && joue.some((x) => x[1] === 'Le son de 60 s à 120 s :') && joue.at(-1)[1] === 'Fin : tout a été montré et donné à entendre.', joue.filter((x) => x[0] === 'texte').map((x) => x[1]));
  const coupe = await jouer(script, {coupe: true});
  essai('après trois morceaux manquants, le bilan dit que la lecture est incomplète', /Lecture incomplète.*3$/.test(coupe.at(-1)?.[1]));
  essai('un son que Codex aurait coupé n’est pas donné à entendre : le script le dit (« ÉCHEC »)', !coupe.some((x) => x[0] === 'son') && coupe.filter((x) => /^ÉCHEC, son incomplet/.test(x[1])).length === 3);
  const mode = O.modeDEmploi(m130, dm('longue'));
  essai('la demande dit comment regarder (une image par seconde, le temps sur chaque image), d’écouter soi-même, et de ne rien inventer', /une image toutes les 1 s/.test(mode) && /chaque image porte son temps/.test(mode) && /Tu l'entends toi-même/.test(mode) && /aucun programme de transcription/.test(mode) && /« ÉCHEC »/.test(mode) && mode.includes(script));
  essai('… et, pour un fichier coupé ou sans son, ce qui manque', /tu n'en reçois que les 30 premières secondes/.test(O.modeDEmploi(mc, 'x')) && /n'a pas de son : ne décris aucun son/.test(O.modeDEmploi(mm, 'x')) && /c'est un son seul/.test(O.modeDEmploi(ms, 'x')));

  console.log('Ce que Codex reçoit');
  const args = O.argsOeil({modele: 'gpt-6.3-astra', effort: 'high', aCouper: ['mon_serveur', 'mauvais nom'], eteindre: ['plugins', 'apps']});
  essai('lecture seule, pas de web, la réflexion et le modèle choisis, les connecteurs et les plugins coupés, la demande sur l’entrée standard',
    ['exec', '--json', '-s', 'read-only', 'web_search="disabled"', 'model_reasoning_effort="high"', '-m', 'gpt-6.3-astra', 'mcp_servers.mon_serveur.enabled=false', 'features.plugins=false', 'features.apps=false'].every((x) => args.includes(x)) && args.at(-1) === '-' && !args.some((x) => /mauvais nom/.test(x)), args);
  essai('une réflexion ou un modèle mal écrits ne passent pas', O.argsOeil({modele: 'a b; rm', effort: 'TRÈS haut'}).includes('model_reasoning_effort="medium"') && !O.argsOeil({modele: 'a b; rm'}).includes('-m'));

  console.log('La preuve : le journal de la session');
  const jl = path.join(tmp, 'rollout.jsonl');
  fs.writeFileSync(jl, [{type: 'session_meta'}, {type: 'response_item', payload: {type: 'custom_tool_call_output', output: [{type: 'input_text', text: 'x'}, {type: 'input_image', image_url: 'data:image/jpeg;base64,AAAA'}, {type: 'input_image', image_url: 'data:image/jpeg;base64,AAAA'}, {type: 'input_image', image_url: 'data:image/jpeg;base64,BBBB'}, {type: 'input_audio', audio_url: 'data:audio/mpeg;base64,CCCC'}]}},
    {type: 'response_item', payload: {type: 'custom_tool_call_output', output: 'du texte seul'}}, 'ligne abîmée'].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n'));
  const vu = O.vuEtEntendu(jl);
  essai('les images distinctes et les sons reçus par le modèle sont comptés ; la même image deux fois ne compte qu’une fois', vu.images === 2 && vu.sons.length === 1 && vu.sons[0] === sha('CCCC'), vu);
  essai('un journal introuvable : pas de preuve', O.vuEtEntendu(path.join(tmp, 'absent.jsonl')) === null);

  console.log('Avant que Codex soit connu');
  essai('sans Codex vérifié ni catalogue : pas prêt, et rien n’est lancé pour le savoir', O.chatgptPret() === false && O.etatOeilChatgpt().pret === false && lancements() === 0);
  const etat = await IA.etatCodex(true);
  essai('le faux Codex est le seul essayé, connecté', etat.ok === true && etat.chemin === FAUX && etat.version === '0.177.1', etat);
  essai('connecté mais sans catalogue : pas prêt, et la raison est dite', O.chatgptPret() === false && /n’entend le son/.test(O.etatOeilChatgpt().pourquoi ?? ''));
  const sansModele = await attrape(() => O.demanderParChatgpt(video, 'Regarde.'));
  essai('… et une demande est refusée sans lancer Codex', sansModele?.genre === 'commande' && /GPT-6\.3 Astra/.test(sansModele.message) && lancements() === 0, sansModele?.message);
  // choisir ChatGPT pour regarder alors que le catalogue n'a jamais été lu : Dérush le lit d'abord (codex debug models)
  const lus = await O.lireModelesQuiEntendent();
  essai('un catalogue jamais lu est lu avant de répondre : les modèles qui entendent sont connus, sans rien demander au modèle', lus === true && O.chatgptPret() === true && O.modeleOeil()?.id === 'gpt-6.3-astra' && lancements() === 0, O.etatOeilChatgpt());
  essai('… et déjà connus, rien n’est relu', await O.lireModelesQuiEntendent({delai: 1}) === true);
  // le catalogue, comme Dérush le garde après « codex debug models »
  fs.writeFileSync(path.join(support, 'modeles-ia.json'), JSON.stringify({le: new Date().toISOString(), codex_verifie: new Date().toISOString(), codex: liste, codex_version: '0.177.1', vus: {}}));
  const eo = O.etatOeilChatgpt();
  essai('avec le catalogue : prêt, GPT-6.3 Astra, réflexion moyenne ; les modèles proposés sans « ultra »', O.chatgptPret() === true && eo.pret && eo.modele === 'gpt-6.3-astra' && eo.nom === 'GPT-6.3-Astra' && eo.effort === 'medium' && eo.modeles.length === 2 && !eo.modeles.some((m) => m.efforts.includes('ultra')), eo);
  essai('le nom d’un modèle, pour le monteur', O.nomDuModele('gpt-6.3-astra') === 'GPT-6.3-Astra' && O.nomDuModele('inconnu') === 'inconnu');

  console.log('Regarder et écouter un rush');
  const r = await O.demanderParChatgpt(video, 'Décris ce rush en JSON.', {role: G.roleRealisateur('chatgpt')});
  const n1 = notes().at(-1);
  essai('la réponse arrive, avec la preuve : chaque planche vue, chaque morceau de son entendu', /Vu et entendu par ChatGPT/.test(r.texte) && r.modele === 'gpt-6.3-astra' && r.vu.planches === 1 && r.vu.sons === 1 && r.sourd === false && r.usage?.output_tokens === 900, r);
  essai('la réponse gardée est la réponse finale, pas un commentaire en route', !/Je regarde/.test(r.texte));
  essai('Codex a été lancé en lecture seule, sans web, avec le modèle qui entend, la demande sur son entrée', ['-s', 'read-only', 'web_search="disabled"', 'model_reasoning_effort="medium"', 'gpt-6.3-astra', 'features.plugins=false'].every((x) => n1.args.includes(x)) && n1.args.at(-1) === '-' && n1.demande.startsWith('Décris ce rush en JSON.') && /=== LE SCRIPT ===/.test(n1.demande), n1.args);
  essai('dans un dossier à part (le plateau) : son rôle de réalisateur, ses compétences, les planches et le son, rien d’autre', /derush-plateau-/.test(n1.cwd) && /Tu es ChatGPT/.test(n1.role ?? '') && /ta seule commande/.test(n1.role ?? '') && n1.competences > 5 && JSON.stringify(n1.fichiers) === JSON.stringify(['.agents', 'AGENTS.md', 'planche-001.jpg', 'son-00.b64']), {fichiers: n1.fichiers, competences: n1.competences});
  essai('aucune clé de l’environnement de Dérush ne lui est donnée (ElevenLabs, OpenAI, Treg, un secret quelconque)', n1.cles.length === 0 && n1.valeurs.length === 0, {cles: n1.cles, valeurs: n1.valeurs.length});
  essai('le plateau est effacé après la réponse', !fs.existsSync(n1.cwd));
  essai('le rôle de Gemini, lui, n’a pas changé', /Tu es Gemini/.test(G.roleRealisateur()) && /tu ne lances aucune commande/.test(G.roleRealisateur()) && !/ChatGPT/.test(G.roleRealisateur().split('\n').slice(0, 6).join('\n')));

  console.log('Une réponse sans preuve, un son coupé, un Codex qui traîne');
  let avant = lancements();
  process.env.FAUX_MODE = 'sans-regarder';
  const e1 = await attrape(() => O.demanderParChatgpt(video, 'Décris.'));
  essai('il répond sans avoir ouvert les planches ni le son : la réponse est écartée, après un second essai', e1?.genre === 'autre' && /sans tout regarder ni tout écouter \(0 planche sur 1, 0 morceau de son sur 1\)/.test(e1.message) && lancements() === avant + 2, e1?.message);
  avant = lancements();
  process.env.FAUX_MODE = 'coupe';
  const e2 = await attrape(() => O.demanderParChatgpt(video, 'Décris.'));
  essai('le son lui arrive coupé : il n’a rien entendu, sa réponse est écartée (les images vues ne suffisent pas)', e2?.genre === 'autre' && /1 planche sur 1, 0 morceau de son sur 1/.test(e2.message) && notes().at(-1).sortie.some((x) => /^ÉCHEC, son incomplet/.test(x)), e2?.message);
  avant = lancements();
  fs.rmSync(process.env.FAUX_COMPTEUR, {force: true});
  process.env.FAUX_MODE = 'puis-bon';
  const r2 = await O.demanderParChatgpt(video, 'Décris.');
  essai('un premier essai sans preuve, un second complet : la seconde réponse est gardée', r2.vu?.planches === 1 && lancements() === avant + 2);
  process.env.FAUX_MODE = 'traine';
  const t0 = Date.now();
  const r3 = await O.demanderParChatgpt(video, 'Décris.');
  essai('un Codex qui reste ouvert après son tour est arrêté par Dérush, et sa réponse gardée', r3.vu?.sons === 1 && Date.now() - t0 < 15000, `${Date.now() - t0} ms`);
  process.env.FAUX_MODE = 'vide';
  avant = lancements();
  const e3 = await attrape(() => O.demanderParChatgpt(video, 'Décris.'));
  essai('un tour fini sans réponse : dit, après un second essai', e3?.genre === 'vide' && /n’a pas répondu/.test(e3.message) && lancements() === avant + 2, e3?.message);
  process.env.FAUX_MODE = '';
  const r4 = await O.demanderParChatgpt(muette, 'Décris.');
  const r5 = await O.demanderParChatgpt(son, 'Décris.');
  essai('une vidéo muette : les images suffisent ; un son seul : le son suffit', r4.vu.planches === 1 && r4.vu.sons === 0 && r4.sourd === false && r5.vu.planches === 0 && r5.vu.sons === 1);

  console.log('Un document à lire (le découpage)');
  const doc = path.join(tmp, 'INDEX.md');
  fs.writeFileSync(doc, '# Mon dérushage\nM1 : une mire.');
  const rd = await O.demanderParChatgpt(doc, 'Propose un découpage.', {quoi: 'ton dérushage', role: G.roleRealisateur('chatgpt')});
  const nd = notes().at(-1);
  essai('le document est mis dans la demande, sans planche ni son, et aucune preuve n’est exigée', /"plans"/.test(rd.texte) && rd.vu === null && /=== ton dérushage ===\n# Mon dérushage/.test(nd.demande) && !/LE SCRIPT/.test(nd.demande) && !nd.fichiers.some((f) => /planche|son-/.test(f)), nd.fichiers);

  console.log('Le forfait ChatGPT à bout : jamais les crédits');
  process.env.FAUX_MODE = 'quota';
  avant = lancements();
  const e4 = await attrape(() => O.demanderParChatgpt(video, 'Décris.'));
  essai('Codex dit que la limite est atteinte : c’est noté pour ce compte, sans second essai', e4?.genre === 'quota' && lancements() === avant + 1 && Q.etatQuotas().codex?.statut === 'atteint' && !!E.aBout('codex'), {message: e4?.message, quota: Q.etatQuotas().codex});
  process.env.FAUX_MODE = '';
  avant = lancements();
  const e5 = await attrape(() => O.demanderParChatgpt(video, 'Décris.'));
  essai('tant que le forfait est à bout, rien ne part : Dérush ne dépense jamais les crédits du compte pour un dérushage', e5?.genre === 'quota' && /ne dépense jamais ses crédits/.test(e5.message) && lancements() === avant, e5?.message);

  console.log('La voie « chatgpt » du réalisateur');
  essai('sans choix de la personne, ChatGPT n’est jamais une voie du réalisateur', !G.voiesGemini().includes('chatgpt') && G.etatGeminiCle().oeil === 'gemini');
  const ia = {claude: {ok: true}, codex: await IA.etatCodex(), gemini: {ok: false}, choisi: 'claude'};
  const refusOeil = [await attrape(() => E.changerEquipe({role: 'realisateur', oeil: 'claude'}, ia)), await attrape(() => E.changerEquipe({role: 'realisateur', oeil: 'chatgpt'}, {...ia, codex: {ok: false}})), await attrape(() => E.changerEquipe({role: 'realisateur', effort: 'ultra'}, ia))];
  essai('refusés : un autre œil que Gemini ou ChatGPT, ChatGPT sans Codex connecté, une réflexion « ultra »', refusOeil.every(Boolean) && !lireReglages().hollywood_oeil, refusOeil.map((e) => e?.message));
  E.changerEquipe({role: 'realisateur', oeil: 'chatgpt'}, ia);
  essai('choisi : ChatGPT passe devant (Gemini resterait son secours), et l’état le dit', G.voiesGemini()[0] === 'chatgpt' && G.etatGeminiCle().oeil === 'chatgpt' && G.etatGeminiCle().nom_oeil === 'GPT-6.3-Astra' && G.etatGeminiCle().prete === true && G.etatGeminiCle().chatgpt.pret === true, G.etatGeminiCle());
  let eq = E.composerEquipe({etats: ia, moteur: 'claude', gemini: G.etatGeminiCle()});
  essai('… mais à bout de forfait, il ne réalise pas : l’équipe continue sans lui, et la phrase le dit', eq.realisateur.pret === false && eq.realisateur.oeil === 'chatgpt' && !!eq.realisateur.a_bout && !eq.membres.includes('chatgpt') && /ChatGPT n’a plus de quota/.test(E.phraseEquipe(eq)), {r: eq.realisateur, phrase: E.phraseEquipe(eq)});
  fs.rmSync(path.join(support, 'quotas.json'), {force: true}); // le forfait s'est rechargé
  essai('le quota revenu, il est de nouveau prêt', !E.aBout('codex'), Q.etatQuotas().codex);
  eq = E.composerEquipe({etats: ia, moteur: 'claude', gemini: G.etatGeminiCle()});
  essai('l’équipe : ChatGPT réalise, Claude monte', eq.realisateur.ia === 'chatgpt' && eq.realisateur.pret && eq.realisateur.nom === 'ChatGPT GPT-6.3-Astra' && eq.realisateur.modele === 'gpt-6.3-astra' && eq.membres[0] === 'chatgpt' && /^ChatGPT réalise, Claude monte/.test(E.phraseEquipe(eq)), {r: eq.realisateur, phrase: E.phraseEquipe(eq)});
  E.changerEquipe({role: 'realisateur', modele: 'gpt-6.3-astra-mini', effort: 'high'}, ia);
  essai('son modèle et sa réflexion se choisissent (parmi ceux qui entendent), sans toucher au modèle de Gemini', JSON.stringify(lireReglages().oeil_chatgpt) === JSON.stringify({modele: 'gpt-6.3-astra-mini', effort: 'high'}) && lireReglages().hollywood_realisateur == null && O.etatOeilChatgpt().modele === 'gpt-6.3-astra-mini');
  E.changerEquipe({role: 'realisateur', modele: null, effort: null}, ia);
  essai('« Auto » : le premier modèle qui entend, réflexion moyenne', O.etatOeilChatgpt().modele === 'gpt-6.3-astra' && O.etatOeilChatgpt().effort === 'medium');

  console.log('Les repères de cet ordinateur ne passent pas devant un œil choisi');
  // les repères locaux « installés » (lib/perception.mjs ne regarde que la présence des fichiers) : jamais lancés ici
  const {programmeLocal} = await imp('plateforme.mjs');
  const dossierLocal = path.join(support, 'moteurs', 'perception');
  const poserLocal = () => {
    for (const d of ['e4b', 'llama-b12910']) fs.mkdirSync(path.join(dossierLocal, d), {recursive: true});
    for (const n of ['gemma-4-E4B_q4_0-it.gguf', 'gemma-4-E4B-it-mmproj.gguf']) fs.writeFileSync(path.join(dossierLocal, 'e4b', n), 'x');
    fs.writeFileSync(path.join(dossierLocal, 'llama-b12910', programmeLocal('llama-server')), '');
  };
  const avecLocal = {local: true};
  poserLocal();
  essai('ChatGPT choisi dans « Ton équipe » : c’est lui qui regarde, même sur un ordinateur qui a ses repères locaux', G.etatGeminiCle().perception_locale === 'e4b' && G.quiRegarde() === 'chatgpt' && G.regardEstLocal() === false && G.etatGeminiCle().oeil === 'chatgpt' && G.etatGeminiCle().regarde === 'chatgpt', G.etatGeminiCle());
  E.changerEquipe({role: 'realisateur', oeil: 'local'}, ia, avecLocal);
  let eqLocal = E.composerEquipe({etats: ia, moteur: 'claude', gemini: G.etatGeminiCle()});
  essai('« Cet ordinateur » choisi (ou aucun choix) : ses repères regardent, rien n’est gardé, et l’équipe le dit telle quelle', !lireReglages().hollywood_oeil && G.quiRegarde() === 'local' && G.regardEstLocal() && G.etatGeminiCle().oeil === 'local' && G.etatGeminiCle().regarde === 'local'
    && eqLocal.realisateur.local === true && /^Cet ordinateur regarde tes rushes, Claude monte/.test(eqLocal.phrase) && !/réalise/.test(eqLocal.phrase), {etat: G.etatGeminiCle().regarde, phrase: eqLocal.phrase});
  E.changerEquipe({role: 'realisateur', oeil: 'gemini'}, ia, avecLocal);
  essai('Gemini choisi là où les repères locaux passeraient devant lui : le choix est gardé ; sans Gemini branché, ils regardent en attendant', lireReglages().hollywood_oeil === 'gemini' && G.etatGeminiCle().oeil === 'gemini' && G.quiRegarde() === (G.voiesGemini().length ? 'gemini' : 'local'), {voies: G.voiesGemini(), regarde: G.quiRegarde()});
  E.changerEquipe({role: 'realisateur', oeil: 'chatgpt'}, ia, avecLocal);
  Q.noterQuotaAtteint('codex', {recharge: new Date(Date.now() + 3600e3).toISOString()});
  eqLocal = E.composerEquipe({etats: ia, moteur: 'claude', gemini: G.etatGeminiCle()});
  essai('ChatGPT choisi mais à bout de forfait : les repères de cet ordinateur regardent à sa place (jamais ses crédits), et l’équipe le dit', G.quiRegarde() === 'local' && G.etatGeminiCle().oeil === 'chatgpt'
    && /^Cet ordinateur regarde tes rushes/.test(eqLocal.phrase) && /cet ordinateur regarde à sa place/.test(eqLocal.phrase) && !/le monteur regarde lui-même/.test(eqLocal.phrase), {regarde: G.quiRegarde(), voies: G.voiesGemini(), phrase: eqLocal.phrase});
  fs.rmSync(path.join(support, 'quotas.json'), {force: true});
  fs.rmSync(dossierLocal, {recursive: true, force: true});
  const sansLocal = await attrape(() => E.changerEquipe({role: 'realisateur', oeil: 'local'}, ia));
  E.changerEquipe({role: 'realisateur', oeil: 'gemini'}, ia);
  essai('sans repères locaux : « Cet ordinateur » est refusé, Gemini choisi ne garde rien (c’est déjà lui), ChatGPT rechoisi regarde', /repères locaux/.test(sansLocal?.message ?? '') && !lireReglages().hollywood_oeil && G.etatGeminiCle().oeil === 'gemini'
    && (E.changerEquipe({role: 'realisateur', oeil: 'chatgpt'}, ia), G.quiRegarde()) === 'chatgpt', {refus: sansLocal?.message, regarde: G.quiRegarde()});

  console.log('Le dérushage d’un rush par ChatGPT');
  const P = {racine: path.join(tmp, 'projet'), cache: path.join(tmp, 'projet', '.derush'), d: {titre: 'Vlog d’essai', medias: [], montage: [], superpositions: []}, sauver: () => {}, dossierMedia: (id) => path.join(tmp, 'projet', '.derush', 'medias', id)};
  fs.mkdirSync(P.cache, {recursive: true});
  const M1 = {id: 'M1', nom: 'rush.mp4', type: 'video', duree: 3, chemin: video};
  const M2 = {id: 'M2', nom: 'voix.m4a', type: 'audio', duree: 2, chemin: son};
  P.d.medias.push(M1, M2);
  avant = lancements();
  const d1 = await G.regarderRush(P, M1);
  const garde = lireJson(path.join(P.cache, 'medias', 'M1', 'gemini.json'));
  essai('son index est nettoyé (temps bornés à la durée du rush) et gardé avec sa voie et son modèle', d1.voie === 'chatgpt' && d1.modele === 'gpt-6.3-astra' && d1.index.moments[1].a === 3 && d1.index.moments[1].interet === 5 && garde.voie === 'chatgpt' && garde.modele === 'gpt-6.3-astra', {d1, garde: garde && {voie: garde.voie, modele: garde.modele}});
  essai('il a reçu la consigne du dérushage, le projet, et la version légère du rush en planches', /c'est le dérushage/.test(notes().at(-1).demande) && /« Vlog d’essai »/.test(notes().at(-1).demande) && /"repliques"/.test(notes().at(-1).demande));
  essai('un rush déjà regardé ne repart pas', (await G.regarderRush(P, M1)).deja === true && lancements() === avant + 1);
  essai('qui a regardé : dit pour ce rush, et pour le nom donné au monteur', G.regardDe(P, M1) === 'ChatGPT' && G.regardDe(P, M2) === null && G.nomRegard('chatgpt', 'gpt-6.3-astra') === 'ChatGPT · GPT-6.3-Astra' && G.marqueRegard('commande') === 'Gemini');
  // chercher dans son dérushage (« Trouver un moment », chercher_medias) : sans rien demander à une IA
  const cherche = (q, o) => G.chercherDerushage(P, q, o);
  const mire = cherche('les mires');
  essai('chercher dans le dérushage : « les mires » trouve les deux moments du rush, dans l’ordre, sous le nom de ChatGPT', mire.length === 1 && mire[0].media === 'M1' && mire[0].par === 'ChatGPT' && mire[0].total === 2 && mire[0].moments[0].debut === 0 && mire[0].moments[1].debut === 2 && mire[0].moments[1].fin === 3, mire);
  essai('… tous les mots dans le même moment (« bip mire » : le premier seulement) ; une réplique entendue ; un mot absent : rien ; que des petits mots : rien',
    cherche('bip mire')[0]?.moments.map((m) => `${m.genre}@${m.debut}`).join() === 'moment@0' && cherche('Bonjour')[0]?.moments[0].genre === 'replique' && /« Bonjour à tous »/.test(cherche('bonjour')[0].moments[0].texte)
    && cherche('girafe').length === 0 && cherche('de la').length === 0, [cherche('bip mire'), cherche('bonjour')]);
  essai('… un mot court ne répond pas à un mot plus long (« tour » : pas « tourne »), un mot long répond par son début', cherche('tour').length === 0 && cherche('tournes')[0]?.moments[0].debut === 2 && cherche('TOURNE')[0]?.total === 1, [cherche('tour'), cherche('tournes')]);
  essai('… faute de moment, la fiche du rush (le lieu) ; et seulement les sortes de notes demandées', cherche('studio')[0]?.total === 0 && /ChatGPT/.test(cherche('studio')[0].resume) && cherche('bonjour', {genres: ['moment'], fiche: false}).length === 0 && cherche('studio', {fiche: false}).length === 0, cherche('studio'));
  // tout le dérushage, pour la fiche du média (section Médias)
  const fz = G.derushagePourFiche(P, M1);
  essai('la fiche d’un média reçoit tout son dérushage (passages avec leur intérêt, répliques, qui a regardé) ; rien pour un média qu’il n’a pas vu',
    fz?.par === 'ChatGPT' && fz.moments.length === d1.index.moments.length && fz.moments[1].debut === 2 && fz.moments[1].fin === 3 && fz.moments[1].interet === 5 && fz.repliques[0]?.texte === 'Bonjour à tous'
    && Array.isArray(fz.textes) && Array.isArray(fz.problemes) && !('sourd' in fz) && G.derushagePourFiche(P, M2) === null, fz);
  // les meilleurs moments de tous les rushes (la vue « Meilleurs moments » du panneau des médias), sans IA
  const Pm = {cache: path.join(tmp, 'projet-meilleurs', '.derush'), d: {medias: [{id: 'M1', nom: 'a.mp4', type: 'video', duree: 10}, {id: 'M2', nom: 'voix.m4a', type: 'audio', duree: 5},
    {id: 'M3', nom: 'b.mp4', type: 'video', duree: 4}, {id: 'M4', nom: 'copie de a.mp4', type: 'video', duree: 10}, {id: 'M5', nom: 'pas vu.mp4', type: 'video', duree: 3}]}};
  const poserIndex = (id, j) => { fs.mkdirSync(path.join(Pm.cache, 'medias', id), {recursive: true}); fs.writeFileSync(path.join(Pm.cache, 'medias', id, 'gemini.json'), JSON.stringify(j)); };
  poserIndex('M1', {voie: 'chatgpt', index: {note: 5, moments: [], meilleurs: [{de: 6, a: 8.5, role: 'chute', pourquoi: 'le rire'}, {de: 1, a: 3, role: 'accroche', pourquoi: 'la tour'}, {de: 9.5, a: 12, pourquoi: 'la fin'}, {de: 4, a: 4.1, pourquoi: 'trop court'}]}});
  poserIndex('M2', {voie: 'chatgpt', index: {note: 4, moments: [], meilleurs: [{de: 0, a: 2, pourquoi: 'une voix off'}]}});
  poserIndex('M3', {voie: 'commande', index: {moments: [], meilleurs: [{de: 0.5, a: 2, role: 'ambiance', pourquoi: 'la rue'}]}});
  poserIndex('M4', {voie: 'chatgpt', jumeau: 'M1', index: {note: 5, moments: [], meilleurs: [{de: 1, a: 3, pourquoi: 'la tour'}]}});
  const meilleursMm = G.meilleursMoments(Pm);
  essai('les meilleurs moments de tous les rushes : dans l’ordre des médias puis du temps, bornés à la durée du rush, sans les sons, sans le doublon ni le passage vide, avec la note et qui a regardé',
    meilleursMm.total === 4 && meilleursMm.medias.map((x) => x.media).join() === 'M1,M3' && meilleursMm.medias[0].moments.map((e) => `${e.debut}-${e.fin}`).join() === '1-3,6-8.5,9.5-10' && meilleursMm.medias[0].note === 5 && meilleursMm.medias[0].par === 'ChatGPT'
    && meilleursMm.medias[0].moments[0].role === 'accroche' && meilleursMm.medias[0].moments[0].texte === 'la tour' && meilleursMm.medias[1].par === 'Gemini' && meilleursMm.medias[1].note === null && meilleursMm.medias[1].moments[0].role === 'ambiance'
    && meilleursMm.duree_s === 6.5 && meilleursMm.par === 'Gemini et ChatGPT' && G.meilleursMoments(Pm, {max: 2}).total === 2 && G.meilleursMoments({cache: path.join(tmp, 'vide'), d: {medias: [{id: 'M9', type: 'video', duree: 3}]}}).total === 0, meilleursMm);
  const ia1 = G.rangerAnalyse(P, M1, d1);
  essai('son dérushage devient l’analyse du média, sous son nom', !!ia1 && lireJson(path.join(P.cache, 'medias', 'M1', 'ia.json'))?.moteur === 'chatgpt' && lireJson(path.join(P.cache, 'medias', 'M1', 'ia.json'))?.modele === 'gpt-6.3-astra');
  // un rush déjà vu par Gemini : gardé tel quel, sauf si la personne demande ChatGPT pour lui
  fs.mkdirSync(path.join(P.cache, 'medias', 'M2'), {recursive: true});
  const st = fs.statSync(son);
  fs.writeFileSync(path.join(P.cache, 'medias', 'M2', 'gemini.json'), JSON.stringify({cle: `${st.size}:${Math.round(st.mtimeMs)}:${garde.cle.split(':').at(-1)}`, modele: 'gemini-4-carbon', voie: 'cle', index: {...d1.index, resume: 'Entendu par Gemini.'}}));
  avant = lancements();
  const d2 = await G.regarderRush(P, M2);
  essai('un rush déjà regardé par Gemini n’est pas refait parce que ChatGPT est devenu le réalisateur', d2.deja === true && d2.voie === 'cle' && /Gemini/.test(d2.index.resume) && lancements() === avant && G.regardDe(P, M2) === 'Gemini');
  const d3 = await G.regarderRush(P, M2, {voie: 'chatgpt'});
  essai('… sauf si la personne demande ChatGPT pour lui : il l’écoute alors lui-même', d3.voie === 'chatgpt' && !d3.deja && /ChatGPT/.test(d3.index.resume) && lancements() === avant + 1 && /Écoute ce rush/.test(notes().at(-1).demande) && notes().at(-1).fichiers.includes('son-00.b64') && !notes().at(-1).fichiers.some((f) => /planche/.test(f)), notes().at(-1).fichiers);

  // l'aperçu du rush (fait à l'import) : ChatGPT part de lui, plus léger que l'original
  fs.rmSync(path.join(P.cache, 'medias', 'M1', 'gemini.json'), {force: true});
  ffmpeg(['-i', video, '-t', '2', '-c', 'copy', path.join(P.cache, 'medias', 'M1', 'proxy.mp4')]);
  await G.regarderRush(P, M1);
  essai('quand le rush a son aperçu, ChatGPT regarde l’aperçu (plus léger qu’un original en 4K) : pas de version légère à refaire', notes().at(-1).sortie.includes('Images de 0 s à 1,5 s :') && !notes().at(-1).sortie.includes('Images de 0 s à 2,5 s :'), notes().at(-1).sortie);
  fs.rmSync(path.join(P.cache, 'medias', 'M1', 'proxy.mp4'), {force: true});

  console.log('ChatGPT ne peut pas : Gemini, son secours');
  G.enregistrerCleGemini(CLE_GOOGLE);
  await G.verifierCleGemini({force: true});
  essai('une clé Gemini posée : Gemini est derrière ChatGPT', JSON.stringify(G.voiesGemini()) === JSON.stringify(['chatgpt', 'cle']));
  fs.rmSync(path.join(P.cache, 'medias', 'M1', 'gemini.json'), {force: true});
  process.env.FAUX_MODE = 'quota';
  avant = lancements();
  let avantG = demandesGoogle; // la vérification de la clé a déjà posé une question à Google
  const ds = await G.regarderRush(P, M1);
  essai('ChatGPT dit que son forfait est à bout : Gemini regarde le rush à sa place, sans rien demander', ds.voie === 'cle' && /Gemini/.test(ds.index.resume) && lancements() === avant + 1 && demandesGoogle === avantG + 1 && G.regardDe(P, M1) === 'Gemini', {voie: ds.voie, demandesGoogle});
  process.env.FAUX_MODE = '';
  eq = E.composerEquipe({etats: ia, moteur: 'claude', gemini: G.etatGeminiCle()});
  essai('l’équipe le dit : ChatGPT choisi mais à bout, Gemini réalise', eq.realisateur.ia === 'gemini' && eq.realisateur.oeil === 'chatgpt' && eq.realisateur.pret === true && eq.membres[0] === 'gemini' && /Gemini réalise/.test(E.phraseEquipe(eq)) && /ChatGPT ne peut pas regarder pour le moment : Gemini réalise à sa place/.test(E.phraseEquipe(eq)), {r: eq.realisateur, phrase: E.phraseEquipe(eq)});
  fs.rmSync(path.join(P.cache, 'medias', 'M2', 'gemini.json'), {force: true});
  avant = lancements();
  avantG = demandesGoogle;
  const ds2 = await G.regarderRush(P, M2);
  essai('tant qu’il est à bout, ChatGPT n’est même plus lancé : Gemini directement', ds2.voie === 'cle' && lancements() === avant && demandesGoogle === avantG + 1, {voie: ds2.voie, lancements: lancements() - avant, demandesGoogle: demandesGoogle - avantG});
  fs.rmSync(path.join(support, 'quotas.json'), {force: true});
  G.retirerCleGemini();
  essai('la clé retirée, le forfait rechargé : ChatGPT est de nouveau seul réalisateur', JSON.stringify(G.voiesGemini()) === JSON.stringify(['chatgpt']));
  for (const id of ['M1', 'M2']) fs.rmSync(path.join(P.cache, 'medias', id, 'gemini.json'), {force: true});
  await G.regarderRush(P, M1);

  console.log('« Analyser » avec ChatGPT, sans Mode Hollywood');
  E.changerEquipe({role: 'realisateur', oeil: 'gemini'}, ia);
  G.changerHollywood(false);
  essai('Gemini rechoisi, Mode Hollywood coupé : ChatGPT n’est plus une voie', !G.voiesGemini().includes('chatgpt') && G.hollywoodActif() === false && !lireReglages().hollywood_oeil);
  const {lancerAnalyseIA, etatAnalyseIA, lireAnalyseIA} = await imp('analyse.mjs');
  for (const id of ['M1', 'M2']) fs.rmSync(path.join(P.cache, 'medias', id), {recursive: true, force: true});
  fs.mkdirSync(path.join(P.cache, 'medias', 'M2'), {recursive: true});
  fs.writeFileSync(path.join(P.cache, 'medias', 'M2', 'ia.json'), JSON.stringify({resume: 'Vu par Claude.', moteur: 'claude', moments: [], defauts: [], contenu: [], note: 2}));
  avant = lancements();
  await lancerAnalyseIA(P, ['M1', 'M2'], {moteur: 'chatgpt-oeil'});
  let ea = etatAnalyseIA(P);
  for (let i = 0; i < 600 && ea?.etat === 'en_cours'; i++) { await new Promise((x) => setTimeout(x, 100)); ea = etatAnalyseIA(P); }
  essai('demandé pour ces médias : ChatGPT regarde et écoute chacun, et son dérushage devient leur analyse', ea?.etat === 'fini' && ea.nom_ia === 'ChatGPT' && lireAnalyseIA(P, M1)?.moteur === 'chatgpt' && lireAnalyseIA(P, M2)?.moteur === 'chatgpt' && /ChatGPT/.test(lireAnalyseIA(P, M1).resume) && lancements() === avant + 2, {ea, ia: lireAnalyseIA(P, M1)});
  essai('… et ce dérushage servira au montage (gardé avec sa voie)', lireJson(path.join(P.cache, 'medias', 'M1', 'gemini.json'))?.voie === 'chatgpt');

  console.log('Avant le montage : l’index et le découpage');
  E.changerEquipe({role: 'realisateur', oeil: 'chatgpt'}, ia);
  G.changerHollywood(true);
  essai('Mode Hollywood allumé avec ChatGPT pour seul réalisateur (aucun Gemini branché)', G.hollywoodActif() === true && JSON.stringify(G.voiesGemini()) === JSON.stringify(['chatgpt']));
  const atelier = path.join(tmp, 'atelier');
  fs.mkdirSync(atelier, {recursive: true});
  const res = await G.regarderPourMontage(P, atelier, {budgetMs: 60000});
  const index = fs.readFileSync(path.join(atelier, 'contexte', 'gemini', 'INDEX.md'), 'utf8');
  essai('l’index posé pour le monteur dit qui a regardé et écouté', res.rushes === 2 && res.qui === 'ChatGPT' && /^# Ce que ChatGPT a vu et entendu dans tes rushes/.test(index) && /regardés et écoutés par ChatGPT/.test(index) && !/Gemini a vu/.test(index), index.slice(0, 300));
  essai('la consigne du monteur nomme son réalisateur', /tu travailles avec ChatGPT, le réalisateur/.test(G.consigneHollywood(res)) && /tu travailles avec Gemini/.test(G.consigneHollywood({rushes: 2})));
  avant = lancements();
  const pd = await G.proposerDecoupage(P, atelier, 'Fais une vidéo de 3 secondes avec le meilleur moment.');
  const decMd = fs.readFileSync(path.join(atelier, 'contexte', 'gemini', 'DECOUPAGE.md'), 'utf8');
  essai('le découpage : ChatGPT lit son dérushage, Dérush vérifie ses plans et les pose sous son nom', pd?.plans.length === 2 && pd.plans[0].texte === 'BONJOUR' && /^# Le découpage proposé par le réalisateur \(ChatGPT\)/.test(decMd) && lancements() === avant + 1 && /=== ton dérushage ===/.test(notes().at(-1).demande) && lireJson(path.join(atelier, 'contexte', 'gemini', 'decoupage.json'))?.voie === 'chatgpt', {pd, tete: decMd.slice(0, 120)});

  console.log('Le dérushage en fond : garder du forfait pour le montage');
  const attendreOeil = async () => { for (let i = 0; i < 600 && !G.etatOeil(P)?.fini; i++) await new Promise((x) => setTimeout(x, 100)); return G.etatOeil(P); };
  const oublier = (...ids) => { for (const id of ids) for (const n of ['gemini.json', 'ia.json']) fs.rmSync(path.join(P.cache, 'medias', id, n), {force: true}); };
  const lectures = () => (fs.existsSync(JOURNAL_QUOTA) ? fs.readFileSync(JOURNAL_QUOTA, 'utf8').split('\n').filter(Boolean).length : 0);
  const M3 = {id: 'M3', nom: 'rush-3.mp4', type: 'video', duree: 3, chemin: video};
  const M4 = {id: 'M4', nom: 'rush-4.mp4', type: 'video', duree: 3, chemin: video};
  P.d.medias.push(M3, M4);
  essai('une mesure du forfait : à 80 % ou plus, récente, elle arrête le fond ; vieille ou plus basse, non', !!O.forfaitAGarder({connu: true, statut: 'presque', vu_le: new Date().toISOString()}) && !!O.forfaitAGarder({connu: true, statut: 'atteint', vu_le: new Date().toISOString()})
    && !O.forfaitAGarder({connu: true, statut: 'ok', vu_le: new Date().toISOString()}) && !O.forfaitAGarder({connu: true, statut: 'presque', vu_le: new Date(Date.now() - 20 * 60e3).toISOString()}) && !O.forfaitAGarder({connu: false}) && !O.forfaitAGarder(undefined));
  oublier('M1', 'M2');
  fs.rmSync(path.join(support, 'quotas.json'), {force: true});
  process.env.FAUX_QUOTA_POURCENT = '30';
  avant = lancements();
  let avantQ = lectures();
  G.regarderEnFond(P, [M1, M2]);
  let ef = await attendreOeil();
  essai('forfait à 30 % : le fond regarde tout, et relit le forfait sans rien consommer (une lecture, pas une par rush)', ef.faits === 2 && !ef.arret && lancements() === avant + 2 && Q.etatQuotas().codex?.fenetres?.[0]?.pourcent === 30 && Q.etatQuotas().codex.source === 'app-server' && lectures() === avantQ + 1 && G.regardDe(P, M1) === 'ChatGPT', {ef, lectures: lectures() - avantQ, q: Q.etatQuotas().codex});
  // Le forfait passe à 85 % pendant le dérushage. Attendre les deux vrais départs, dont le délai dépend de la machine.
  const vieillir = () => { const q = lireJson(path.join(support, 'quotas.json')); q.codex.le = new Date(Date.now() - 3 * 60e3).toISOString(); fs.writeFileSync(path.join(support, 'quotas.json'), JSON.stringify(q)); };
  oublier('M1', 'M2');
  fs.rmSync(path.join(support, 'quotas.json'), {force: true});
  process.env.FAUX_QUOTA_POURCENT = '';
  avant = lancements();
  G.regarderEnFond(P, [M1, M2, M3, M4]);
  for (let i = 0; i < 600 && G.etatOeil(P)?.en_cours.length !== 2; i++) await new Promise(x => setTimeout(x, 10));
  essai('les deux premiers rushes ont commencé avant le changement de forfait', G.etatOeil(P)?.en_cours.length === 2);
  process.env.FAUX_QUOTA_POURCENT = '85';
  ef = await attendreOeil();
  essai('le forfait passe 80 % en route : les rushes commencés finissent, les suivants attendent, et la raison est dite', ef.faits === 2 && ef.attente === 2 && /80 % de son forfait/.test(ef.arret ?? '') && /« Analyser » reste possible/.test(ef.arret) && lancements() === avant + 2 && !G.indexDe(P, M3) && !G.indexDe(P, M4), ef);
  avant = lancements();
  G.regarderEnFond(P, [M3, M4]);
  ef = await attendreOeil();
  essai('relancé à 85 % : ChatGPT n’est pas lancé du tout', lancements() === avant && /80 % de son forfait/.test(ef.arret ?? '') && ef.attente === 2, ef);
  // un montage dont le temps donné au réalisateur est écoulé : ce qui reste (M3, M4) part en fond, avec la même règle
  avant = lancements();
  await G.regarderPourMontage(P, null, {budgetMs: 0});
  await new Promise((x) => setTimeout(x, 2500));
  essai('la suite en fond d’un montage s’arrête elle aussi à 80 % du forfait : ChatGPT n’est pas lancé', lancements() === avant && !G.indexDe(P, M3) && !G.indexDe(P, M4), `${lancements() - avant} lancement(s)`);
  await lancerAnalyseIA(P, ['M3'], {moteur: 'chatgpt-oeil'});
  ea = etatAnalyseIA(P);
  for (let i = 0; i < 600 && ea?.etat === 'en_cours'; i++) { await new Promise((x) => setTimeout(x, 100)); ea = etatAnalyseIA(P); }
  essai('« Analyser », demandé par la personne, va jusqu’au bout même à 85 %', ea?.etat === 'fini' && lireAnalyseIA(P, M3)?.moteur === 'chatgpt' && lancements() === avant + 1, ea);
  G.enregistrerCleGemini(CLE_GOOGLE);
  await G.verifierCleGemini({force: true});
  avant = lancements();
  avantG = demandesGoogle;
  G.regarderEnFond(P, [M4]);
  ef = await attendreOeil();
  essai('avec Gemini branché derrière lui, le fond continue par Gemini', !ef.arret && G.regardDe(P, M4) === 'Gemini' && lancements() === avant && demandesGoogle === avantG + 1, {ef, qui: G.regardDe(P, M4)});
  G.retirerCleGemini();
  vieillir();
  process.env.FAUX_QUOTA_POURCENT = '12';
  oublier('M4');
  avant = lancements();
  G.regarderEnFond(P, [M4]);
  ef = await attendreOeil();
  essai('le forfait rechargé (relu avant de partir) : ChatGPT reprend le fond', !ef.arret && G.regardDe(P, M4) === 'ChatGPT' && lancements() === avant + 1 && Q.etatQuotas().codex.fenetres[0].pourcent === 12, {ef, q: Q.etatQuotas().codex});
  process.env.FAUX_QUOTA_POURCENT = '';
  fs.rmSync(path.join(support, 'quotas.json'), {force: true});
  P.d.medias.splice(2);

  console.log('Le monteur qui entend : derush-ecouter');
  const cmd = (args, cwd) => spawnSync(process.execPath, [path.join(D, 'outils', 'derush-ecouter.mjs'), ...args], {cwd, encoding: 'utf8'});
  const travail = path.join(tmp, 'travail');
  fs.mkdirSync(path.join(travail, 'rendu'), {recursive: true});
  fs.copyFileSync(longue, path.join(travail, 'rendu', 'final.mp4'));
  const aideE = cmd(['--help'], travail);
  essai('son aide dit tout : pour qui, les options, des exemples, ce que ça pèse', aideE.status === 0 && /GPT-6\.3 Astra/.test(aideE.stdout) && /--sans-images/.test(aideE.stdout) && /derush-ecouter rendu\/final\.mp4/.test(aideE.stdout) && /1 600 jetons/.test(aideE.stdout) && cmd([], travail).stdout === aideE.stdout);
  const ce = cmd(['rendu/final.mp4', '--de', '10', '--a', '75'], travail);
  const dossierE = path.join(travail, 'rendu', 'ecoute', 'final-10-75');
  const scriptE = /=== LE SCRIPT ===\n([\s\S]*?)\n=== FIN DU SCRIPT ===/.exec(ce.stdout)?.[1] ?? '';
  essai('dans un dossier de travail : la matière du passage dans rendu/ecoute/, et le script à lancer', ce.status === 0 && /^Prêt : \d+ planches? \(une image toutes les 1 s, son temps écrit/.test(ce.stdout) && /de 10 s à 75 s de « final\.mp4 »/.test(ce.stdout) && fs.existsSync(path.join(dossierE, 'planche-001.jpg')) && fs.readdirSync(dossierE).filter((n) => /\.b64$/.test(n)).length === 2 && scriptE.includes(dossierE.replaceAll('\\', '/')), ce.stdout.slice(0, 400) + ce.stderr);
  const joueE = scriptE ? await jouer(scriptE) : [];
  essai('ce script, joué, montre les planches et fait entendre les deux morceaux, avec les temps du fichier', joueE.filter((x) => x[0] === 'son').length === 2 && joueE.filter((x) => x[0] === 'image').length >= 1 && joueE.some((x) => x[1] === 'Le son de 10 s à 70 s :') && joueE.some((x) => x[1] === 'Le son de 70 s à 75 s :') && joueE.at(-1)[1].startsWith('Fin'), joueE.filter((x) => x[0] === 'texte').map((x) => x[1]));
  const cs = cmd(['rendu/final.mp4', '--sans-images', '--a', '20'], travail);
  const raccord = await O.preparerMatiere(longue, dm('raccord'), {de: 7, a: 9, mouvement: true});
  essai('raccord de deux secondes : vingt images avec les temps du fichier et le son du passage',
    raccord.pas === 0.1 && raccord.planches.reduce((n, p) => n + p.images, 0) === 20 && raccord.planches[0].de === 7 &&
    raccord.planches.at(-1).a === 8.9 && raccord.sons.length === 1 && raccord.sons[0].de === 7 && raccord.sons[0].a === 9, raccord);
  const detail = cmd(['rendu/final.mp4', '--mouvement', '--de', '3'], travail);
  const scriptDetail = /=== LE SCRIPT ===\n([\s\S]*?)\n=== FIN DU SCRIPT ===/.exec(detail.stdout)?.[1];
  const detailLu = scriptDetail ? await jouer(scriptDetail) : [];
  essai('mouvement sans fin indiquée : dix images par seconde sur quatre secondes au plus, le script fonctionne',
    detail.status === 0 && /toutes les 0,1 s/.test(detail.stdout) && /de 3 s à 7 s/.test(detail.stdout) &&
    detailLu.some(x => x[0] === 'son') && detailLu.filter(x => x[0] === 'image').length === Math.ceil(40 / raccord.par_planche), detail.stdout.slice(0, 300) + detail.stderr);
  const refusDetail = [['--a', '5'], ['--sans-images']].map(args => cmd(['rendu/final.mp4', '--mouvement', ...args], travail));
  essai('le contrôle détaillé refuse un passage trop long ou sans images', refusDetail.every(x => x.status === 1 && /--mouvement/.test(x.stderr)));
  const temoin = path.join(dossierE, 'notes.txt');
  fs.writeFileSync(temoin, 'à garder');
  const bis = cmd(['rendu/final.mp4', '--mouvement', '--de', '7', '--a', '9', '--sortie', dossierE], travail);
  essai('un nouveau contrôle garde les fichiers existants, sans reprendre les anciennes planches',
    bis.status === 0 && fs.existsSync(temoin) && fs.readFileSync(temoin, 'utf8') === 'à garder' && /prise-/.test(bis.stdout) && /de 7 s à 9 s/.test(bis.stdout));
  essai('--sans-images : le son seul, dans son propre dossier', cs.status === 0 && /^Prêt : le son en 1 morceau, de 0 s à 20 s/.test(cs.stdout) && JSON.stringify(fs.readdirSync(path.join(travail, 'rendu', 'ecoute', 'final-0-20-son'))) === JSON.stringify(['son-00.b64']), cs.stdout.slice(0, 200) + cs.stderr);
  const refusE = [cmd(['absent.mp4'], travail), cmd(['rendu/final.mp4', '--de', '500'], travail), cmd(['rendu/final.mp4', '--de', '9', '--a', '3'], travail), cmd(['rendu/final.mp4', '--vite'], travail), cmd(['rendu/final.mp4', '--de', 'bientôt'], travail), cmd(['rendu/final.mp4', '--sortie', 'rendu'], travail)];
  essai('refusés, en français et avec le code 1 : un fichier absent, un passage hors du fichier ou à l’envers, une option inconnue, un temps illisible, le dossier du fichier comme sortie', refusE.every((x) => x.status === 1 && /^derush-ecouter : /.test(x.stderr)) && fs.existsSync(path.join(travail, 'rendu', 'final.mp4')), refusE.map((x) => x.stderr.trim()));
  const C = await imp('competences.mjs');
  C.preparerCommandes();
  const enveloppe = path.join(C.DOSSIER_COMMANDES, fs.existsSync(path.join(C.DOSSIER_COMMANDES, 'derush-ecouter.cmd')) ? 'derush-ecouter.cmd' : 'derush-ecouter');
  essai('la commande est dans le PATH de l’IA', fs.existsSync(enveloppe) && /derush-ecouter\.mjs/.test(fs.readFileSync(enveloppe, 'utf8')));
  const ce1 = O.consigneEcoute('codex', 'gpt-6.3-astra');
  essai('la consigne du monteur : seulement pour ChatGPT avec un modèle qui entend (écouter les passages douteux, puis sa vidéo finie)', /Tu entends le son/.test(ce1) && /derush-ecouter rendu\/final\.mp4/.test(ce1) && /deux passes au plus/.test(ce1)
    && O.consigneEcoute('codex', 'gpt-6.2-astra') === '' && O.consigneEcoute('claude', 'gpt-6.3-astra') === '' && O.consigneEcoute('gemini', null) === '');
  essai('… et pour le modèle par défaut de Codex (le premier de son catalogue), s’il entend', O.consigneEcoute('codex', null) !== '' && O.consigneEcoute('codex', null, [{id: 'x', entrees: ['text', 'image']}]) === '' && O.modeleEntend('inconnu') === false);

  console.log('La porte commune : ChatGPT d’abord, une voie imposée');
  process.env.FAUX_MODE = 'sans-regarder';
  const e6 = await attrape(() => G.regarderAvecGemini(video, 'video/mp4', 'Décris.'));
  essai('ChatGPT seul et sa réponse écartée : l’erreur revient telle quelle (aucune autre voie)', /sa réponse est écartée/.test(e6?.message ?? ''), e6?.message);
  process.env.FAUX_MODE = '';
  E.changerEquipe({role: 'realisateur', oeil: 'gemini'}, ia);
  const e7 = await attrape(() => G.regarderAvecGemini(video, 'video/mp4', 'Décris.'));
  essai('Gemini rechoisi et pas branché : ChatGPT n’est jamais pris à sa place tout seul', e7?.genre === 'cle' && /Gemini n’est pas branché/.test(e7.message), e7?.message);
  const r8 = await G.regarderAvecGemini(video, 'video/mp4', 'Décris.', {voies: ['chatgpt']});
  essai('… mais une voie imposée (le clic « ChatGPT regarde et écoute ») passe par lui', r8.voie === 'chatgpt' && r8.modele === 'gpt-6.3-astra');
} catch (e) {
  essai('les essais sont allés au bout', false, e.stack);
}

google.close();
console.log(`\n${ok} essais réussis sur ${ok + ko}`);
if (ko) console.log(`Le dossier d’essai est gardé pour comprendre : ${tmp}`);
else fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
process.exit(ko ? 1 : 0);
