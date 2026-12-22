// Dérush — les essais du travail de l'IA de montage (lib/claude.mjs) et du relais de rendu (lib/relais.mjs), pour qui
// modifie Dérush. Aucune vraie IA, aucun compte, aucun appel réel :
//   node outils/essai-claude.mjs [dossier où créer le dossier d'essai]
// L'essai crée son propre dossier (« derush-essai-claude-… ») dans le dossier donné, ou dans le dossier temporaire du
// système : un dossier de Dérush, une bibliothèque et des sons jetables (DERUSH_SUPPORT, DERUSH_BIBLIOTHEQUE,
// DERUSH_SONS). Il n'efface que ce dossier à la fin (il le garde si un essai échoue).
// Pour ne jamais lancer une vraie IA ni télécharger de moteur, des modules de lib/ sont remplacés pendant l'essai (des crochets de chargement
// de Node) : ia.mjs (l'état des assistants dit « Claude prêt », et ce Claude est un faux script qui parle comme lui),
// sons.mjs (installerSons attend, comme une bibliothèque qui se range), rendu.mjs (le moteur de rendu est dit installé),
// pack.mjs (un dossier de travail minimal, sans FFmpeg) et disque.mjs (50 Go libres simulés : un disque presque plein
// refuserait chaque demande, et rien de lourd n'est écrit ici). L'essai vérifie que le faux Claude est bien celui qui serait
// lancé avant d'envoyer la moindre demande. Le relais rend avec un faux Remotion rangé dans le dossier d'essai.
// Ce qui est vérifié : deux demandes presque en même temps (une seule IA part), « Arrêter » pendant la préparation (l'IA
// ne part pas), « Pour qui ? » changé (dossier et conversation neufs), la clé Treg absente quand Treg est coupé, un
// projet qui ne s'écrit plus (Dérush ne s'arrête pas, la fin reste visible), les liens que le relais refuse (à la
// demande, juste avant le rendu, et après lui), la voix off (contexte, consigne, rappel, questions et texte rangés à la
// fin), la consigne des rushes du Drive (« Depuis mon Drive ») et le suivi sur téléphone (un message écrit du téléphone
// au repos ou pendant le travail, un projet refermé toujours suivi, « Arrêter »). Le Drive est un faux dossier
// (DERUSH_DRIVE), jamais celui de l'ordinateur.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {register} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais ») ; ce banc nomme lui-même les autres
Object.assign(process.env, {DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const dejaLa = fs.readdirSync(parent);
const T = fs.mkdtempSync(path.join(parent, 'derush-essai-claude-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const SUPPORT = path.join(T, 'support');
const BIBLIO = path.join(T, 'bibliotheque');
for (const d of [SUPPORT, BIBLIO, path.join(T, 'sons'), path.join(T, 'tmp')]) fs.mkdirSync(d, {recursive: true});
Object.assign(process.env, {DERUSH_SUPPORT: SUPPORT, DERUSH_BIBLIOTHEQUE: BIBLIO, DERUSH_SONS: path.join(T, 'sons'), DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1',
  DERUSH_TREG_BASE: 'http://127.0.0.1:9', TMPDIR: path.join(T, 'tmp'), TEMP: path.join(T, 'tmp'), TMP: path.join(T, 'tmp'),
  // un Drive d'essai (absent tant que l'essai du Drive ne le crée pas) : jamais ~/Library/CloudStorage
  DERUSH_DRIVE: path.join(T, 'faux-drive'),
  // le mode persistant de Codex : une « minute » de 100 ms, et Dérush arrête Codex 300 ms après l'heure dite ;
  // un Codex resté ouvert après sa réponse est arrêté au bout d'une seconde (20 secondes en vrai)
  DERUSH_PERSISTANT_MINUTE_MS: '100', DERUSH_PERSISTANT_GRACE_MS: '300', DERUSH_GARDE_FIN_MS: '1000'});
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']) delete process.env[k];

// ——— les faux : un Claude qui parle comme le vrai, et les modules remplacés ———
const B = path.join(T, 'bouchons');
fs.mkdirSync(B, {recursive: true});
const FAUX_CLAUDE = path.join(B, 'faux-claude.mjs');
const JOURNAL = path.join(T, 'journal.jsonl');
process.env.FAUX_JOURNAL = JOURNAL;
fs.writeFileSync(FAUX_CLAUDE, `import fs from 'node:fs';
import path from 'node:path';
const noter = (x) => fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({pid: process.pid, ...x}) + '\\n');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const a = process.argv;
noter({quoi: 'lance', cwd: path.basename(process.cwd()), reprise: a.includes('--resume') ? a[a.indexOf('--resume') + 1] : null, treg: 'TREG_TOKEN' in process.env, graphiste: process.env.DERUSH_GRAPHISTE ?? null, dossier: process.env.CLAUDE_CONFIG_DIR ?? null, api: 'ANTHROPIC_API_KEY' in process.env});
out({type: 'system', subtype: 'init', session_id: 'faux-' + process.pid, mcp_servers: []});
// des lignes qui ne sont pas des événements (Dérush les laisse passer), une vidéo livrée, et rendu/ remplacé par un lien
if (process.env.FAUX_MODE === 'lignes') process.stdout.write('null\\n12\\n"texte"\\n[]\\n');
if (process.env.FAUX_MODE === 'jonction') fs.symlinkSync(process.env.FAUX_AILLEURS, 'rendu', 'junction');
if (['livre', 'jonction'].includes(process.env.FAUX_MODE)) { fs.mkdirSync('rendu', {recursive: true}); fs.writeFileSync('rendu/final.mp4', Buffer.alloc(20000, 1)); }
if (process.env.FAUX_MODE === 'casse') setTimeout(() => { fs.mkdirSync(process.env.FAUX_ECRITURE_ETAT); process.exit(1); }, 300);
let tampon = '';
process.stdin.on('data', (d) => {
  tampon += d;
  let i;
  while ((i = tampon.indexOf('\\n')) >= 0) {
    const l = tampon.slice(0, i); tampon = tampon.slice(i + 1);
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.type !== 'user') continue;
    out({type: 'user', message: j.message});
    noter({quoi: 'lit', texte: String(j.message?.content ?? '')});
    if (process.env.FAUX_MODE === 'switch-en-route') {
      out({type: 'rate_limit_event', rate_limit_info: {status: 'allowed_warning', rateLimitType: 'five_hour', utilization: 0.94, resetsAt: Math.round(Date.now() / 1000 + 3600)}});
    }
    if (['prompteur','switch-en-route'].includes(process.env.FAUX_MODE)) {
      const attente = setInterval(() => {
        if (!fs.existsSync(process.env.FAUX_FIN_MONTAGE)) return;
        clearInterval(attente);
        out({type: 'result', result: 'Montage fini.', is_error: false});
      }, 50);
      continue;
    }
    if (process.env.FAUX_MODE === 'voix-off') {
      fs.mkdirSync('voix-off', {recursive: true});
      fs.writeFileSync('voix-off/questions.json', JSON.stringify({fil: 'Une journée à Kyoto, du matin au soir.', questions: [{texte: 'Où étais-tu à ce moment-là ?', medias: ['M1'], debut: 2, fin: 6, pourquoi: 'le lieu'}, {texte: 'Qu’as-tu ressenti en arrivant ?', medias: ['M1'], debut: 8, fin: 12, pourquoi: 'l’émotion'}]}));
      fs.writeFileSync('voix-off/texte.json', JSON.stringify({titre: 'Vendredi à Kyoto', moments: [{debut: 0, fin: 6, plans: 'la rue', texte: 'Ce matin-là, Kyoto se réveillait à peine.'}]}));
    }
    // un forfait épuisé en route : Claude Code le dit dans son résultat (l'heure de recharge après la barre)
    if (process.env.FAUX_MODE === 'quota') { setTimeout(() => out({type: 'result', result: 'Claude AI usage limit reached|' + Math.round(Date.now() / 1000 + 3600), is_error: true}), 300); continue; }
    if (process.env.FAUX_MODE === 'quota-sortie') { setTimeout(() => { process.stderr.write('Claude AI usage limit reached\\n'); process.exit(1); }, 300); continue; }
    setTimeout(() => { out({type: 'assistant', message: {content: [{type: 'text', text: 'Réponse du faux Claude.'}]}}); out({type: 'result', result: 'Réponse du faux Claude.', is_error: false}); }, 300);
  }
});
process.stdin.on('end', () => {
  if (process.env.FAUX_MODE === 'prompteur' && fs.existsSync('plans.json')) {
    fs.writeFileSync('reponse.json', JSON.stringify({moments: [{media: 'M1', source_s: 2, debut: 0, fin: 4, texte: 'On descend à la prochaine gare.'}]}));
    out({type: 'result', result: 'Texte fini.', is_error: false});
  }
  setTimeout(() => process.exit(0), 50);
});
`);
// un faux Codex (le monteur qui prend la suite en Mode Hollywood) : il lit la demande, répond, et note ce qu'il a reçu
// La commande Gemini simulée garde, dans ce banc jetable seulement, le texte reçu.
const FAUX_GEMINI = path.join(B, 'faux-agy.mjs');
fs.writeFileSync(FAUX_GEMINI,fs.readFileSync(path.join(D,'outils','faux-agy.mjs'),'utf8').replace('reference_suivie:', 'demande_film:prompt,reference_suivie:'));
const FAUX_CODEX = path.join(B, 'faux-codex.mjs');
fs.writeFileSync(FAUX_CODEX, `import fs from 'node:fs';
const noter = (x) => fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({pid: process.pid, ...x}) + '\\n');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
if (process.argv.includes('app-server')) {
  if (!process.env.FAUX_RELECTURE) process.exit(0);
  process.stdin.on('data',d=>{
    if (String(d).includes('initialize"')) out({id:1,result:{}});
    if (String(d).includes('rateLimits/read')) out({id:2,result:{rateLimits:{primary:{usedPercent:8,windowDurationMins:300}}}});
  });
} else {
// ses fonctions, comme « codex features list » : il connaît les plugins, les applications et la mémoire, pas le navigateur
if (process.argv.includes('features') && process.argv.includes('list')) {
  process.stdout.write(['apps                          stable             true', 'image_generation              stable             true', 'memories                      stable             true',
    'plugins                       stable             true', 'skip_host_skill_discovery     under development  false', ''].join('\\n'));
  process.exit(0);
}
if (process.argv.includes('debug') && process.argv.includes('models')) {
  out({models:[{slug:'gpt-6.2-astra',visibility:'list',supported_reasoning_levels:[{effort:'low'},{effort:'high'},{effort:'max'},{effort:'ultra'},{effort:'persistent'}]},
    {slug:'modele-court',visibility:'list',input_modalities:['text','image','audio'],supported_reasoning_levels:[{effort:'medium'},{effort:'high'}]},
    {slug:'gpt-6.3-astra',visibility:'list',input_modalities:['text','image','audio'],supported_reasoning_levels:[{effort:'max'},{effort:'ultra'}]}]});
  process.exit(0);
}
let demande = '';
process.stdin.on('data', (d) => { demande += d; });
process.stdin.on('end', () => {
  noter({quoi: 'codex', texte: demande, atelier:process.cwd(), modele:process.argv.includes('-m')?process.argv[process.argv.indexOf('-m')+1]:null, effort:process.argv.find(x=>x.startsWith('model_reasoning_effort=')), images: process.argv.includes('features.image_generation=false') ? 'coupees' : 'ouvertes', home: process.env.CODEX_HOME ?? null, reprise: process.argv.includes('resume'), ajoutes: process.argv.flatMap((x, i, t) => (x === '--add-dir' ? [t[i + 1]] : [])), coupes: process.argv.filter((x) => x.startsWith('mcp_servers.') && x.endsWith('.enabled=false')), eteintes: process.argv.filter((x) => /^features\\.[a-z_]+=false$/.test(x) && x !== 'features.image_generation=false')});
  out({type: 'thread.started', thread_id: 'faux-codex-' + process.pid});
  // il se sert d'une application de son compte ChatGPT, que Dérush ne lui a pas donnée : Dérush doit l'arrêter
  if (process.env.FAUX_CODEX_INTRUS === '1') {
    out({type: 'item.started', item: {id: 'i1', type: 'mcp_tool_call', server: 'codex_apps', tool: 'gmail_search_emails', arguments: {}}});
    setTimeout(() => { noter({quoi: 'codex-apres-intrus'}); out({type: 'item.completed', item: {type: 'agent_message', text: 'J’ai lu tes mails.'}}); out({type: 'turn.completed', usage: {}}); }, 4000);
    return;
  }
  // comme GPT-6.3 Astra en commençant : il liste les ressources par les outils de Codex lui-même (le nom « codex »), puis
  // continue ; avec « lire », il lit ensuite une ressource d'un connecteur que Dérush ne lui a pas donné
  if (process.env.FAUX_CODEX_RESSOURCES) {
    for (const tool of ['list_mcp_resources', 'list_mcp_resource_templates']) {
      out({type: 'item.started', item: {id: 'r-' + tool, type: 'mcp_tool_call', server: 'codex', tool, arguments: {}, status: 'in_progress'}});
      out({type: 'item.completed', item: {id: 'r-' + tool, type: 'mcp_tool_call', server: 'codex', tool, arguments: {}, result: {content: [{type: 'text', text: '{"resources":[]}'}]}, status: 'completed'}});
    }
    if (process.env.FAUX_CODEX_RESSOURCES === 'lire') {
      out({type: 'item.started', item: {id: 'r-lire', type: 'mcp_tool_call', server: 'codex', tool: 'read_mcp_resource', arguments: {server: 'gmail', uri: 'gmail://boite'}, status: 'in_progress'}});
      setTimeout(() => { noter({quoi: 'codex-apres-lecture'}); out({type: 'item.completed', item: {type: 'agent_message', text: 'J’ai lu ta boîte.'}}); out({type: 'turn.completed', usage: {}}); }, 4000);
      return;
    }
    noter({quoi: 'codex-apres-ressources'});
  }
  if (process.env.FAUX_CODEX_QUOTA === '1') {
    out({type:'turn.failed',error:{message:'usage_limit_reached'}});
    process.exitCode = 1;
    return;
  }
  // il ne finit jamais (un travail persistant qui dépasse son temps) : Dérush doit l'arrêter
  if (process.env.FAUX_CODEX_TRAINE === '1') {
    out({type: 'item.completed', item: {type: 'agent_message', text: 'Première version livrée, je continue.'}});
    setInterval(() => {}, 1000);
    return;
  }
  if (process.env.FAUX_RELECTURE) {
    fs.mkdirSync('rendu',{recursive:true});
    const corrige=demande.includes('Contrôle final demandé par Dérush');
    fs.copyFileSync(process.env.FAUX_RELECTURE+(corrige?'apres':'avant')+'.mp4','rendu/final.mp4');
  }
  out({type: 'item.completed', item: {type: 'agent_message', text: 'Réponse du faux Codex.'}});
  out({type: 'turn.completed', usage: {}});
  // sa réponse est donnée, mais il ne se ferme pas (une commande restée ouverte derrière lui)
  if (process.env.FAUX_CODEX_RESTE === '1') setInterval(() => {}, 1000);
});
}
`);
const vrai = (f) => `${pathToFileURL(path.join(D, 'lib', f)).href}?vrai`;
fs.writeFileSync(path.join(B, 'faux-ia.mjs'), `export * from '${vrai('ia.mjs')}';
export const FAUX = true;
export async function etatIA() {
  await new Promise((r) => setTimeout(r, Number(process.env.DELAI_ETAT ?? 0)));
  return {claude: {ok: true, chemin: ${JSON.stringify(FAUX_CLAUDE)}, version: '0.0.0', modeles: []},
    codex: process.env.FAUX_CODEX_OK === '1' ? {ok: true, chemin: ${JSON.stringify(FAUX_CODEX)}, version: '0.0.0', modeles: []} : {ok: false, pourquoi: 'absent (essai)'}, gemini: process.env.FAUX_GEMINI_OK === '1' ? {ok:true,chemin:${JSON.stringify(FAUX_GEMINI)},version:'1.5.6',modeles:[]} : {ok: false, pourquoi: 'absent (essai)'}, choisi: 'claude'};
}
// jamais un autre programme que les trois fausses commandes
export function commandeLancement(chemin) {
  if (chemin !== ${JSON.stringify(FAUX_CLAUDE)} && chemin !== ${JSON.stringify(FAUX_CODEX)} && chemin !== ${JSON.stringify(FAUX_GEMINI)}) throw new Error('essai : programme inattendu ' + chemin);
  return {cmd: process.execPath, prefixe: [chemin]};
}
`);
// le Mode Hollywood (lib/gemini-api.mjs) : allumé par FAUX_HOLLYWOOD, sans jamais appeler Gemini (aucun rush regardé)
fs.writeFileSync(path.join(B, 'faux-gemini-api.mjs'), `export * from '${vrai('gemini-api.mjs')}';
export const hollywoodActif = () => process.env.FAUX_HOLLYWOOD === '1';
export const etatGeminiCle = () => ({prete: process.env.FAUX_HOLLYWOOD === '1', hollywood: process.env.FAUX_HOLLYWOOD === '1', voies: process.env.FAUX_HOLLYWOOD === '1' ? ['commande'] : [], nom_oeil: 'Gemini 4 Hydrogen'});
export async function regarderPourMontage() { return {rushes: 0, restants: 0, erreurs: [], arret: null}; }
export function lancerAvisGemini() {}
`);
fs.writeFileSync(path.join(B, 'faux-sons.mjs'), `export * from '${vrai('sons.mjs')}';
export async function installerSons(atelier, noter = () => {}) {
  const ms = Number(process.env.DELAI_SONS ?? 0);
  if (ms) { noter('onde', 'Range la bibliothèque de sons (essai)'); await new Promise((r) => setTimeout(r, ms)); }
  return {actif: false};
}
`);
fs.writeFileSync(path.join(B, 'faux-rendu.mjs'), `export * from '${vrai('rendu.mjs')}';
export const etatRendu = () => ({ok: true});
`);
fs.writeFileSync(path.join(B, 'faux-hyperframes.mjs'), `export * from '${vrai('hyperframes.mjs')}';
export const etatHyperframes = () => ({ok:false, installable:false});
`);
fs.writeFileSync(path.join(B, 'faux-pack.mjs'), `import fs from 'node:fs';
import path from 'node:path';
export * from '${vrai('pack.mjs')}';
export async function exporterPack(P) {
  const dossier = path.join(P.racine, 'exports', 'pack-neuf-' + Date.now());
  fs.mkdirSync(path.join(dossier, 'remotion'), {recursive: true});
  fs.writeFileSync(path.join(dossier, 'montage.json'), JSON.stringify({sources:P.d.medias.map(({id,type})=>({id,type}))}));
  fs.writeFileSync(path.join(dossier, 'CLAUDE.md'), '# essai\\n');
  return {dossier};
}
`);
fs.writeFileSync(path.join(B, 'faux-disque.mjs'), `import {verifierPlace as vraie} from '${vrai('disque.mjs')}';
export * from '${vrai('disque.mjs')}';
export function verifierPlace(dossier, o = {}) { return vraie(dossier, {...o, lire: () => Number(process.env.FAUX_PLACE ?? 50 * 1024 ** 3)}); }
`);
// le catalogue de Codex (lib/modeles-ia.mjs) peut tarder (DELAI_MODELES) : l'essai agit pendant qu'une suite l'attend
fs.writeFileSync(path.join(B, 'faux-modeles-ia.mjs'), `import fs from 'node:fs';
import {modelesCodexDuCompte as vraie} from '${vrai('modeles-ia.mjs')}';
export * from '${vrai('modeles-ia.mjs')}';
export async function modelesCodexDuCompte(...a) {
  const ms = Number(process.env.DELAI_MODELES ?? 0);
  if (ms) { fs.appendFileSync(process.env.FAUX_JOURNAL, JSON.stringify({quoi: 'catalogue'}) + '\\n'); await new Promise((r) => setTimeout(r, ms)); }
  return vraie(...a);
}
`);
const remplaces = Object.fromEntries(['ia', 'sons', 'rendu', 'hyperframes', 'pack', 'disque', 'gemini-api', 'modeles-ia'].map((n) => [pathToFileURL(path.join(D, 'lib', `${n}.mjs`)).href, pathToFileURL(path.join(B, `faux-${n}.mjs`)).href]));
fs.writeFileSync(path.join(B, 'crochets.mjs'), `const R = ${JSON.stringify(remplaces)};
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  return R[r.url] ? {...r, url: R[r.url], shortCircuit: true} : r;
}
`);
register(pathToFileURL(path.join(B, 'crochets.mjs')).href);

const C = await import('../lib/claude.mjs');
const {Projet} = await import('../lib/projet.mjs');
const {changerReglages} = await import('../lib/reglages.mjs');
const {creerClient} = await import('../lib/espaces.mjs');
const {ouvrirRelais, lienInterdit} = await import('../lib/relais.mjs');
const {dossierMoteurRendu} = await import('../lib/rendu.mjs');
// ni le Drive de l'ordinateur, ni Treg
changerReglages({drive_claude: false, treg_ia: false});

const resultats = [];
const essai = async (nom, verifier) => {
  let bon = false;
  let dit = '';
  try { const r = await verifier(); bon = r === true; if (!bon) dit = JSON.stringify(r)?.slice(0, 500) ?? ''; } catch (e) { dit = `a levé : ${e.message}`; }
  console.log(`${bon ? '✓' : '✗'} ${nom}${bon ? '' : `\n   ${dit}`}`);
  resultats.push(bon);
};
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const attendre = async (cond, ms = 20000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) return false; await pause(100); } return true; };
const journal = () => { try { return fs.readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const lancements = () => journal().filter((x) => x.quoi === 'lance');
const lireEtat = (P) => JSON.parse(fs.readFileSync(path.join(P.racine, 'claude', 'etat.json'), 'utf8'));
/** Un projet d'essai, avec un dossier de travail déjà prêt (la conversation reprend là). */
const projet = (nom, {espace = null, etat = {}} = {}) => {
  const racine = path.join(BIBLIO, nom);
  const P = new Projet(racine);
  P.d.medias.push({id: 'M1', nom: 'rush.mp4', type: 'video', chemin: path.join(racine, 'absent.mp4'), audio: false, transcription: true});
  if (espace) P.d.espace = espace;
  P.sauver();
  const atelier = path.join(racine, 'exports', 'pack-essai');
  fs.mkdirSync(path.join(atelier, 'remotion'), {recursive: true});
  fs.writeFileSync(path.join(atelier, 'montage.json'), '{}');
  fs.writeFileSync(path.join(atelier, 'CLAUDE.md'), '# essai\n');
  fs.mkdirSync(path.join(racine, 'claude'), {recursive: true});
  fs.writeFileSync(path.join(racine, 'claude', 'etat.json'), JSON.stringify({atelier: 'exports/pack-essai', echanges: [], versions: [], sessions: {}, ...etat}));
  return P;
};
const nouvelEssai = () => { fs.writeFileSync(JOURNAL, ''); delete process.env.DELAI_ETAT; delete process.env.DELAI_SONS; delete process.env.FAUX_MODE; };

// ——— le relais de rendu : un faux Remotion dans le moteur du dossier d'essai ———
console.log('— Le relais de rendu : les liens que l’IA pose dans le kit —');
const MOTEUR = dossierMoteurRendu();
const paquet = (nom, code) => { const d = path.join(MOTEUR, 'node_modules', ...nom.split('/')); fs.mkdirSync(d, {recursive: true}); fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({name: nom, type: 'module', main: 'index.mjs'})); fs.writeFileSync(path.join(d, 'index.mjs'), code); };
paquet('@remotion/bundler', `export async function bundle(o) { await new Promise((r) => setTimeout(r, Number(process.env.FAUX_ASSEMBLAGE_MS ?? 0))); return o.outDir; }\n`);
paquet('@remotion/renderer', `import fs from 'node:fs';\nexport async function selectComposition() { return {durationInFrames: 2, fps: 30, width: 2, height: 2}; }\nexport async function renderMedia(o) { fs.writeFileSync(o.outputLocation, 'faux rendu'); o.onProgress?.({renderedFrames: 2, encodedFrames: 2, stitchStage: 'muxing'}); }\n`);
const A = path.join(T, 'atelier-relais');
for (const d of ['remotion/public', 'remotion/src', 'rendu', 'plans']) fs.mkdirSync(path.join(A, d), {recursive: true});
fs.writeFileSync(path.join(A, 'plans', 'p1.mp4'), 'plan');
fs.symlinkSync('../../plans', path.join(A, 'remotion', 'public', 'plans')); // comme Dérush le pose
const LISIBLE = path.join(T, 'rushes');
fs.mkdirSync(LISIBLE, {recursive: true});
fs.writeFileSync(path.join(LISIBLE, 'gros-rush.mp4'), 'rush');
fs.writeFileSync(path.join(LISIBLE, '.env.local'), 'CLE=secrete');
fs.symlinkSync(path.join(LISIBLE, 'gros-rush.mp4'), path.join(A, 'plans', 'gros-rush.mp4')); // un très gros rush lié
const DEHORS = path.join(T, 'dehors');
fs.mkdirSync(DEHORS, {recursive: true});
fs.writeFileSync(path.join(DEHORS, 'secret.txt'), 'secret');
const lisibles = [A, LISIBLE];
const poser = (rel, cible) => { const f = path.join(A, rel); fs.symlinkSync(cible, f); return () => fs.rmSync(f, {force: true}); };

await essai('les liens posés par Dérush (plans, un rush lié depuis son disque) sont acceptés', () => lienInterdit(A, lisibles) === null);
let retirer = poser('remotion/public/vol.txt', path.join(DEHORS, 'secret.txt'));
await essai('un lien de public/ vers un fichier que l’IA n’a pas le droit de lire est refusé', () => lienInterdit(A, lisibles) === 'remotion/public/vol.txt' || lienInterdit(A, lisibles));
retirer();
retirer = poser('remotion/public/cle', path.join(LISIBLE, '.env.local'));
await essai('un fichier de clés est refusé, même dans un dossier lisible', () => lienInterdit(A, lisibles) === 'remotion/public/cle' || lienInterdit(A, lisibles));
retirer();
fs.symlinkSync(path.join(DEHORS, 'secret.txt'), path.join(LISIBLE, 'cache.txt'));
retirer = poser('remotion/public/rushes', LISIBLE);
await essai('un lien caché derrière un dossier lié est trouvé', () => lienInterdit(A, lisibles) === 'remotion/public/rushes/cache.txt' || lienInterdit(A, lisibles));
retirer();
fs.rmSync(path.join(LISIBLE, 'cache.txt'));
retirer = poser('remotion/src/donnees-volees.json', path.join(DEHORS, 'secret.txt'));
await essai('un lien de src/ vers ailleurs est refusé aussi', () => lienInterdit(A, lisibles) === 'remotion/src/donnees-volees.json' || lienInterdit(A, lisibles));
retirer();

const relais = await ouvrirRelais(A, {lisibles});
const rendre = async (nom) => {
  const r = await fetch(`${relais.url}/rendre`, {method: 'POST', headers: {'x-derush-relais': relais.jeton}, body: JSON.stringify({args: ['Montage', path.join(A, 'rendu', nom)]})});
  const t = await r.text();
  return {t, code: /##DERUSH-RELAIS code=(\d+)##/.exec(t)?.[1] ?? `HTTP ${r.status}`, video: fs.existsSync(path.join(A, 'rendu', nom))};
};
await essai('un rendu sans lien interdit se fait (faux Remotion de l’essai)', async () => { const r = await rendre('propre.mp4'); return (r.code === '0' && r.video) || r; });
retirer = poser('remotion/public/vol.txt', path.join(DEHORS, 'secret.txt'));
await essai('un rendu demandé avec un lien interdit est refusé, sans vidéo', async () => { const r = await rendre('refuse.mp4'); return (r.code === 'HTTP 400' && /Rendu refusé/.test(r.t) && !r.video) || r; });
retirer();
// un rendu prend du temps : le second attend son tour, et l'IA pose un lien interdit pendant ce temps
process.env.FAUX_ASSEMBLAGE_MS = '1500';
const premier = rendre('premier.mp4');
await pause(300);
const second = rendre('second.mp4');
await pause(300);
retirer = poser('remotion/public/vol.txt', path.join(DEHORS, 'secret.txt'));
const [r1, r2] = await Promise.all([premier, second]);
retirer();
delete process.env.FAUX_ASSEMBLAGE_MS;
await essai('un lien posé pendant qu’un rendu attend son tour : ce rendu ne part pas', () => (r2.code === '1' && /Rendu refusé : remotion\/public\/vol\.txt/.test(r2.t) && !/Vidéo rendue/.test(r2.t) && !r2.video) || r2);
await essai('un lien posé pendant le rendu : la vidéo de ce rendu est retirée', () => (r1.code === '1' && /Vidéo rendue/.test(r1.t) && /est retirée/.test(r1.t) && !r1.video) || r1);
await essai('sans lien interdit, le rendu suivant repart normalement', async () => { const r = await rendre('apres.mp4'); return (r.code === '0' && r.video) || r; });
// l'IA change le dossier du direct en lien vers un autre dossier : en retirant ce rendu, Dérush n'efface rien là-bas
const AILLEURS = path.join(DEHORS, 'direct-ailleurs');
fs.mkdirSync(AILLEURS, {recursive: true});
fs.writeFileSync(path.join(AILLEURS, 'precieux.txt'), 'à garder');
fs.rmSync(path.join(A, 'rendu', '.direct'), {recursive: true, force: true});
fs.symlinkSync(AILLEURS, path.join(A, 'rendu', '.direct'));
process.env.FAUX_ASSEMBLAGE_MS = '1000';
const piege = rendre('piege.mp4');
await pause(300);
retirer = poser('remotion/public/vol.txt', path.join(DEHORS, 'secret.txt'));
const r3 = await piege;
retirer();
delete process.env.FAUX_ASSEMBLAGE_MS;
await essai('en retirant un rendu, rien n’est effacé à travers un lien posé par l’IA', () => (r3.code === '1' && !r3.video && fs.existsSync(path.join(AILLEURS, 'precieux.txt'))) || {r3, garde: fs.readdirSync(AILLEURS)});
relais.fermer();

// ——— l'IA de montage (lib/claude.mjs), avec le faux Claude ———
console.log('— Le travail de l’IA de montage (un faux Claude) —');
// la garde : jamais une demande si le Claude qui serait lancé n'est pas le faux
const etats = await C.etatIA();
if (etats?.claude?.chemin !== FAUX_CLAUDE) {
  console.error('✗ Les crochets de l’essai ne remplacent pas lib/ia.mjs : l’essai s’arrête avant toute demande (une vraie IA serait lancée).');
  console.log(`Dossier d’essai gardé : ${T}`);
  process.exit(1);
}

nouvelEssai();
process.env.DELAI_ETAT = '400'; // la vérification des assistants prend du temps (comme « claude --version » quand sa mémoire a expiré)
let P = projet('deux-demandes');
const deux = await Promise.allSettled([C.demander(P, {message: 'Premier message'}), pause(50).then(() => C.demander(P, {message: 'Second message'}))]);
await attendre(() => !C.claudeTravaille());
await essai('deux demandes presque en même temps (double ⌘↵) : une seule IA part, la seconde est refusée', () => (deux[0].status === 'fulfilled' && deux[1].status === 'rejected' && /travaille déjà/.test(deux[1].reason?.message) && lancements().length === 1) || {deux: deux.map((x) => x.status === 'fulfilled' ? 'accepté' : x.reason?.message), lances: lancements().length});
await essai('la conversation garde le premier message et sa réponse', () => lireEtat(P).echanges.map((x) => `${x.role}:${x.texte}`).join(' | ') === 'humain:Premier message | claude:Réponse du faux Claude.' || lireEtat(P).echanges);

nouvelEssai();
process.env.DELAI_SONS = '1500'; // la bibliothèque de sons se range pendant la préparation
P = projet('arret-preparation');
await C.demander(P, {message: 'Monte la vidéo'});
await pause(300);
const arrete = C.arreterDemande(P);
await attendre(() => !C.claudeTravaille());
await pause(300);
await essai('« Arrêter » pendant la préparation : l’IA n’est jamais lancée', () => (arrete === true && lancements().length === 0) || {arrete, lances: lancements()});
await essai('la conversation dit que le travail a été arrêté', () => lireEtat(P).echanges.at(-1)?.arret === true || lireEtat(P).echanges.at(-1));

nouvelEssai();
const client = creerClient({nom: 'Client essai'});
P = projet('pour-qui', {espace: client.id, etat: {espace: 'moi', sessions: {claude: 'session-de-moi'}, moteur: 'claude',
  echanges: [{role: 'humain', texte: 'Une vidéo pour moi'}, {role: 'claude', moteur: 'claude', texte: 'Voici ta vidéo, dans ton style perso UNIVERS-DE-MOI'}]}});
await essai('« Pour qui ? » changé depuis le dossier de travail : l’interface le sait', () => C.etatDemande(P).espace_change === true);
const repris = await C.demander(P, {message: 'Continue'});
await attendre(() => !C.claudeTravaille());
const lance = lancements()[0];
const lu = journal().find((x) => x.quoi === 'lit')?.texte ?? '';
await essai('« Continuer » après un changement de « Pour qui ? » : ni l’ancien dossier ni l’ancienne conversation', () => (repris.reprise === false && lance && lance.reprise === null && lance.cwd !== 'pack-essai') || {repris, lance});
await essai('ce que l’IA d’alors a répondu (l’univers de « Moi ») ne part pas vers le client ; mes messages, oui', () => (lu.includes('Continue') && lu.includes('Une vidéo pour moi') && !lu.includes('UNIVERS-DE-MOI')) || lu.slice(0, 600));
await essai('le nouveau dossier est noté pour le client', () => { const e = lireEtat(P); return (e.espace === client.id && e.espace_depuis === 2 && e.atelier !== 'exports/pack-essai' && !C.etatDemande(P).espace_change) || {espace: e.espace, depuis: e.espace_depuis, atelier: e.atelier}; });

nouvelEssai();
process.env.TREG_TOKEN = 'trg_essai_factice'; // une fausse clé : rien n'est envoyé à Treg
changerReglages({treg_ia: false});
P = projet('treg-coupe');
await C.demander(P, {message: 'Monte'});
await attendre(() => !C.claudeTravaille());
const coupe = lancements()[0];
nouvelEssai();
changerReglages({treg_ia: true});
P = projet('treg-donne');
await C.demander(P, {message: 'Monte'});
await attendre(() => !C.claudeTravaille());
const donne = lancements()[0];
changerReglages({treg_ia: false});
delete process.env.TREG_TOKEN;
await essai('Treg coupé dans Connexions : la clé Treg n’est pas dans l’environnement de Claude (qui a un terminal)', () => coupe?.treg === false || coupe);
await essai('Treg donné : la clé est là (l’essai voit bien la différence)', () => donne?.treg === true || donne);

nouvelEssai();
process.env.FAUX_MODE = 'casse'; // le disque du projet ne s'écrit plus (plein, débranché) au moment où l'IA échoue
P = projet('projet-casse');
// Un dossier à la place du fichier temporaire bloque l'écriture atomique, y compris sur Windows.
process.env.FAUX_ECRITURE_ETAT = path.join(P.racine, 'claude', `etat.json.${process.pid}.tmp`);
await C.demander(P, {message: 'Monte'});
const fini = await attendre(() => !C.claudeTravaille());
await pause(300);
const vu = C.etatDemande(P);
fs.rmdirSync(process.env.FAUX_ECRITURE_ETAT);
await essai('le projet ne s’écrit plus quand l’IA échoue : Dérush continue, et la fin du travail reste visible', () => (fini && /n’a pas pu écrire dans le dossier du projet/.test(vu.echanges.at(-1)?.texte ?? '') && vu.echanges.at(-1)?.erreur === true) || vu.echanges.at(-1));
C.oublierDemande(P);
await essai('« Effacer la conversation » efface aussi cette fin gardée en mémoire', () => C.etatDemande(P).echanges.length === 0 || C.etatDemande(P).echanges);

// ——— la voix off (lib/voix-off.mjs) et les rushes du Drive, dans ce que reçoit l'IA de montage ———
console.log('— La voix off et le Drive dans les consignes de l’IA de montage —');
const VO = await import('../lib/voix-off.mjs');
const lireConsignes = (P) => { try { return fs.readFileSync(path.join(P.racine, lireEtat(P).atelier, '.derush', 'consignes.md'), 'utf8'); } catch { return ''; } };
const dansAtelier = (P, rel) => fs.existsSync(path.join(P.racine, lireEtat(P).atelier, rel));
/** Un projet de vlog : un rush muet de 20 s (une voix off est alors conseillée), et une conversation déjà commencée
 * avec Claude (un message repris porte le rappel des connexions). */
const vlog = (nom) => { const P = projet(nom, {etat: {espace: 'moi', moteur: 'claude', sessions: {claude: `session-${nom}`}}}); P.d.medias[0].duree = 20; P.sauver(); return P; };

nouvelEssai();
process.env.FAUX_MODE = 'prompteur';
process.env.FAUX_FIN_MONTAGE = path.join(T, 'laisser-finir-le-montage');
P = vlog('prompteur-en-parallele');
fs.writeFileSync(path.join(P.dossierMedia('M1'), 'ia.json'), JSON.stringify({resume: 'Le train entre en gare.'}));
await C.demander(P, {message: 'Monte les images de ma journée'});
await attendre(() => journal().some((x) => x.quoi === 'lit'));
try {
  const {outilsPublication}=await import('../lib/publication-porte.mjs');
  const fichierEnCours=path.join(P.racine,lireEtat(P).atelier,'rendu','final.mp4');
  fs.mkdirSync(path.dirname(fichierEnCours),{recursive:true});fs.writeFileSync(fichierEnCours,'témoin du dossier du monteur');
  const revue=await outilsPublication(()=>P).soumettre_montage_en_revue();
  await essai('le monteur en activité peut soumettre son rendu avant de terminer sa réponse',()=>C.travailleSur(P)
    && fs.readFileSync(path.join(P.racine,'vidéos',revue.donnees.video),'utf8')==='témoin du dossier du monteur');
  VO.redigerPourPrompteur(P, {moteur: 'claude', demande: 'Un récit de ma journée.'});
  await attendre(() => VO.etatVoixOff(P).redaction?.etat !== 'en_cours');
  await essai('le prompteur livre son texte pendant que le monteur du même projet travaille encore', () => C.claudeTravaille() && VO.texteALire(P)?.source === 'prompteur' && new Set(lancements().map((x) => x.cwd)).size === 2);
} finally {
  fs.writeFileSync(process.env.FAUX_FIN_MONTAGE, 'fin');
  await attendre(() => !C.claudeTravaille());
  delete process.env.FAUX_FIN_MONTAGE;
}

nouvelEssai();
process.env.FAUX_MODE = 'voix-off'; // le faux Claude écrit ses questions et le texte à lire dans voix-off/
P = vlog('vlog-du-vendredi');
await C.demander(P, {message: 'Fais-moi un vlog de la journée du vendredi'});
await attendre(() => !C.claudeTravaille());
let consignes = lireConsignes(P);
let luVO = journal().find((x) => x.quoi === 'lit')?.texte ?? '';
await essai('les consignes disent à l’IA qu’elle a derush-musique : les temps d’un morceau, sa durée ajustée, et une musique écrite ici (instruments calculés, à dire)', () => (/\n- La musique(, sans ElevenLabs| et ses temps) : La commande derush-musique \(aide : derush-musique --help/.test(consignes) && /« ajuster » met un morceau à la durée du film/.test(consignes) && /calculés, pas enregistrés : dis-le en une ligne à l’humain/.test(consignes)) || consignes.split('\n').filter((l) => /musique/i.test(l)).join(' | ').slice(0, 900));
await essai('un vlog muet : contexte/voix-off.md est posé, et la consigne dit de le lire', () => (dansAtelier(P, 'contexte/voix-off.md') && /- Voix off : lis contexte\/voix-off\.md/.test(consignes)) || consignes.slice(-1500));
await essai('… et dans cet ordre : une première version livrée sans attendre, puis des questions courtes et numérotées à la fin de la réponse', () => /Voix off, dans cet ordre : livre d’abord une première version complète, sans attendre de réponse ; tes questions viennent ensuite, à la fin de ta réponse : 3 à 5, courtes, numérotées/.test(consignes) || consignes.slice(-1500));
await essai('le rappel de chaque message le redit (une conversation reprise relit le contexte du jour)', () => luVO.includes('voix off : relis contexte/voix-off.md') || luVO.slice(-800));
const eVO = VO.lireVoixOff(P);
await essai('à la fin du travail, les questions de l’IA et le texte à lire sont rangés dans le projet (le micro peut s’allumer)', () => (eVO.questions.length === 2 && eVO.questions.every((q) => q.source === 'montage' && q.medias[0] === 'M1') && eVO.texte?.source === 'ia' && VO.etatVoixOff(P).micro?.allume === true) || {questions: eVO.questions, texte: eVO.texte, micro: VO.etatVoixOff(P).micro});

nouvelEssai();
P = vlog('vlog-sans-voix-off');
VO.choisirVoixOff(P, 'aucune');
await C.demander(P, {message: 'Fais-moi un vlog de la journée du vendredi'});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
luVO = journal().find((x) => x.quoi === 'lit')?.texte ?? '';
await essai('« pas de voix off » choisi : la consigne le dit, sans proposer de voix off ni de questions', () => (/l’humain n’en veut pas pour ce projet/.test(consignes) && !/Voix off, dans cet ordre/.test(consignes) && !/Un vlog \(une journée/.test(consignes) && !dansAtelier(P, 'contexte/voix-off.md') && luVO.includes('pas de voix off (choix de l’humain)')) || consignes.slice(-1500));

nouvelEssai();
P = projet('vlog-sans-avis'); // un rush sans durée connue : Dérush ne peut pas encore juger
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
await essai('rien de conseillé ni de commencé : la règle générale du vlog (proposer, livrer d’abord, questions numérotées, leur format)', () => (/- Un vlog \(une journée, un voyage, une sortie\) ou tout montage dont les rushes parlent peu se raconte/.test(consignes) && /voix-off\/questions\.json : \{"fil"/.test(consignes) && !dansAtelier(P, 'contexte/voix-off.md')) || consignes.slice(-1500));
await essai('Drive pas donné : pas de consigne « Depuis mon Drive »', () => !/Depuis mon Drive/.test(consignes) || consignes.slice(-1500));

nouvelEssai();
fs.mkdirSync(path.join(T, 'faux-drive', 'Voyages', 'Japon'), {recursive: true});
changerReglages({drive_claude: true});
P = projet('drive-donne');
await C.demander(P, {message: 'Va dans mon Drive, prends les vidéos du Japon'});
await attendre(() => !C.claudeTravaille());
changerReglages({drive_claude: false});
consignes = lireConsignes(P);
await essai('Drive donné : l’IA ne copie pas les rushes du Drive par lots, elle envoie vers « Depuis mon Drive »', () => /ne les copie pas toi-même par lots depuis drive\/\. Dis-lui d’utiliser « Depuis mon Drive »/.test(consignes) || consignes.slice(-2000));

// ——— le Mode Hollywood à trois IA (lib/equipe.mjs) : le graphiste, et le relais quand un quota est à bout ———
console.log('— Le Mode Hollywood : l’équipe, le graphiste, le relais à court de quota (un faux Codex) —');
const Q = await import('../lib/quotas.mjs');
const fichierQuotas = path.join(SUPPORT, 'quotas.json');
const finEquipe = () => { delete process.env.FAUX_HOLLYWOOD; delete process.env.FAUX_CODEX_OK; fs.rmSync(fichierQuotas, {force: true}); };
const codexLances = () => journal().filter((x) => x.quoi === 'codex');

nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1'});
P = projet('hollywood-trois');
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
let ech = lireEtat(P).echanges;
await essai('les trois IA : Claude monte, avec le chemin de ChatGPT pour derush-image, et la consigne du graphiste', () => (lancements()[0]?.graphiste && /derush-image "ce qu'il faut dessiner" --transparent/.test(consignes) && ech.at(-1)?.equipe?.monteur === 'claude' && !codexLances().length) || {lance: lancements()[0], consigne: /derush-image/.test(consignes), equipe: ech.at(-1)?.equipe});
await essai('OUTILS.md présente derush-image au monteur', () => /`derush-image` \(ChatGPT, le graphiste de l'équipe/.test(fs.readFileSync(path.join(P.racine, lireEtat(P).atelier, 'OUTILS.md'), 'utf8')));

nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1'});
Q.noterQuotaAtteint('claude', {recharge: Math.round(Date.now() / 1000 + 3600)});
P = projet('hollywood-quota-au-depart');
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
await essai('Claude à bout de quota au départ : Codex monte à sa place, sans rien demander (et sans le crédit API)', () => (!lancements().length && codexLances().length === 1 && ech.at(-1)?.moteur === 'codex' && ech.at(-1)?.equipe?.relais === 'claude' && ech.at(-1)?.texte === 'Réponse du faux Codex.') || {claude: lancements().length, codex: codexLances().length, dernier: ech.at(-1)});
await essai('… et ce Codex passe par derush-image (son propre outil d’images coupé), par le relais', () => (codexLances()[0]?.images === 'coupees' && /derush-image/.test(lireConsignes(P))) || codexLances()[0]);
finEquipe();

nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1'});
changerReglages({hollywood_switch: ['codex']});
Q.noterQuotaClaude({status: 'allowed_warning', rateLimitType: 'seven_day', utilization: 0.91, resetsAt: Math.round(Date.now() / 1000 + 7200)});
P = projet('switch-au-depart');
await C.demander(P, {message: 'Monte mes rushes avec le titre annoncé'});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
await essai('Switch : une seule IA monte, dans le dossier du projet, et le motif reste dans la conversation', () => !lancements().length && codexLances().length === 1
  && ech.at(-1)?.equipe?.relais === 'claude' && ech.at(-1)?.equipe?.quota_restant === 9 && ech.at(-1)?.moteur === 'codex' && !ech.at(-1)?.credit_api);
finEquipe();

nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1', FAUX_MODE: 'switch-en-route',
  FAUX_FIN_MONTAGE:path.join(T,'fin-du-montage-switch')});
P = projet('switch-entre-deux-demandes');
await C.demander(P, {message: 'Commence par le montage horizontal'});
await attendre(() => C.etatDemande(P).en_cours?.activite.some((a) => a.texte.includes('le mode Switch prépare')), 5000);
const longBrief = 'Fais ensuite une version verticale. '.padEnd(C.LONGUEUR_MESSAGE - 3, 'a') + 'FIN';
await essai('pendant le travail, dépasser la limite garde le message hors de la file', () => {
  try { C.ajouterMessage(P, longBrief + 'x'); } catch (e) { return /trop long/.test(e.message) && !C.etatDemande(P).en_cours.messages.length; }
  return false;
});
const enFileSwitch = C.ajouterMessage(P, longBrief);
C.ajouterMessage(P, 'Garde le dernier plan.');
fs.writeFileSync(process.env.FAUX_FIN_MONTAGE,'fin');
await attendre(() => !C.claudeTravaille());
delete process.env.FAUX_FIN_MONTAGE;
await essai('quota bas annoncé pendant le montage : Claude finit, puis Codex reçoit une seule fois le message en attente', () => enFileSwitch.apres && lancements().length === 1 && codexLances().length === 1
  && codexLances()[0].texte.includes(longBrief + '\n\nGarde le dernier plan.') && lireEtat(P).echanges.at(-1)?.equipe?.quota_restant === 6);
finEquipe();

nouvelEssai();
process.env.FAUX_CODEX_OK = '1';
Q.noterQuotaClaude({status: 'allowed_warning', rateLimitType: 'five_hour', utilization: 0.99, resetsAt: Math.round(Date.now() / 1000 + 3600)});
P = projet('switch-classique');
await C.demander(P, {message: 'Continue mon montage classique'});
await attendre(() => !C.claudeTravaille());
await essai('le Switch configuré reste propre au mode Hollywood', () => lancements().length === 1 && !codexLances().length && !lireEtat(P).echanges.at(-1)?.equipe);
changerReglages({hollywood_switch: []});
finEquipe();

// le crédit API choisi à l'envoi (« Claude, avec mon crédit API ») : Claude monte malgré son forfait, et Codex ne le remplace pas
// (une fausse clé, qui n'a pas la forme d'une vraie : Dérush la lit telle quelle dans .env.local)
nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1'});
Q.noterQuotaAtteint('claude', {recharge: Math.round(Date.now() / 1000 + 3600)});
fs.writeFileSync(path.join(SUPPORT, '.env.local'), 'DERUSH_CLAUDE_API_CLE=fausse-cle-d-essai-pas-une-vraie\n', {mode: 0o600});
P = projet('hollywood-quota-credit-api');
await C.demander(P, {message: 'Monte mes rushes', credit_api: true});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
fs.rmSync(path.join(SUPPORT, '.env.local'), {force: true});
await essai('Hollywood, Claude à bout, le crédit API choisi : Claude monte avec la clé, Codex ne prend pas sa place, et l’équipe reste entière', () => (lancements().length === 1 && lancements()[0].api === true && !codexLances().length && ech.at(-1)?.moteur === 'claude' && !!ech.at(-1)?.credit_api && ech.at(-1)?.equipe?.monteur === 'claude' && !ech.at(-1)?.equipe?.relais && !!lancements()[0].graphiste) || {claude: lancements(), codex: codexLances().length, dernier: ech.at(-1)});
finEquipe();

nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1', FAUX_MODE: 'quota'});
P = projet('hollywood-quota-en-route');
await C.demander(P, {message: 'Monte mes rushes en 30 secondes'});
await attendre(() => !C.claudeTravaille() && codexLances().length > 0, 30000);
await attendre(() => !C.claudeTravaille(), 30000);
ech = lireEtat(P).echanges;
const relaye = codexLances()[0]?.texte ?? '';
await essai('forfait épuisé en plein travail : la réponse de Claude le dit, et Codex prend la suite tout de suite', () => (ech.length === 3 && ech[1].moteur === 'claude' && ech[1].quota_atteint?.relais === 'codex' && /Ton forfait Claude est épuisé : Claude s’est arrêté en route/.test(ech[1].texte) && ech[2].moteur === 'codex' && ech[2].equipe?.relais === 'claude') || ech.map((x) => ({moteur: x.moteur, texte: x.texte?.slice(0, 80), qa: x.quota_atteint, eq: x.equipe})));
await essai('… Codex reçoit la demande d’origine, avec ce qui s’est passé, dans le même dossier de travail', () => (/s’est arrêté en route : son forfait est épuisé/.test(relaye) && /Monte mes rushes en 30 secondes/.test(relaye) && lireEtat(P).atelier === 'exports/pack-essai') || relaye.slice(0, 600));
await essai('… et le quota de Claude est noté (l’équipe le sait pour la prochaine demande)', () => Q.quotaAtteint('claude').atteint === true);
finEquipe();

nouvelEssai();
Object.assign(process.env, {FAUX_CODEX_OK: '1', FAUX_MODE: 'quota'});
P = projet('classique-quota');
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
await essai('en mode Classique, pas de relais : la suite au choix reste à la personne (une autre IA, le crédit API)', () => (!codexLances().length && ech.at(-1)?.quota_atteint && !ech.at(-1).quota_atteint.relais && !ech.at(-1).equipe && !lancements()[0]?.graphiste) || {codex: codexLances().length, dernier: ech.at(-1)});
finEquipe();

// ——— plusieurs comptes (lib/comptes.mjs) : l'IA lancée avec le dossier du compte choisi, sa conversation à lui ———
console.log('— La reprise sur quota depuis le MCP, en mode Classique —');
const {creerPorte,outilsServeur,clePorte} = await import('../lib/porte-ia.mjs');
const contexteMcp={get P(){return P;}};
const porteQuota=creerPorte(contexteMcp,{serveur:outilsServeur(contexteMcp,{demander:(p,a)=>C.demander(p,a)})});
const appeler=(nom,args={},interne=false)=>porteQuota.appelerOutil(nom,args,{nom:'OpenBot',protocole:'2025-11-25',interne});
const donnees=r=>r.structuredContent?.donnees;
const {createServer}=await import('node:http');
const serveurQuota=createServer((req,res)=>porteQuota.traiter(req,res));
await new Promise(ok=>serveurQuota.listen(0,'127.0.0.1',ok));serveurQuota.unref();
async function clientQuota(nom) {
  const url='http://127.0.0.1:'+serveurQuota.address().port+'/mcp';
  const headers={Authorization:'Bearer '+clePorte(),Accept:'application/json, text/event-stream','Content-Type':'application/json'};
  let id=0;
  async function rpc(method,params) {
    const r=await fetch(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
    if(r.headers.has('mcp-session-id')) headers['mcp-session-id']=r.headers.get('mcp-session-id');
    const j=await r.json();if(j.error)throw new Error(j.error.message);return j.result;
  }
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:nom,version:'essai'}});
  return {outil:(name,args={})=>rpc('tools/call',{name,arguments:args}),fermer:()=>fetch(url,{method:'DELETE',headers})};
}
const astra={ia:'codex',modele:'gpt-6.2-astra',niveau:'max'};
nouvelEssai();
Object.assign(process.env,{FAUX_CODEX_OK:'1',FAUX_MODE:'quota'});
P=projet('mcp-relais-en-route');
const disponibles=donnees(await appeler('lister_ia_montage')).monteurs;
await essai('le MCP lit le maximum de chaque modèle du compte',()=>disponibles.find(x=>x.ia==='codex').modeles.map(m=>m.effort_max).join(',')==='max,high,max');
const nonAutorise=await appeler('reprendre_montage',{ia:'codex',reference:'a'.repeat(64)},true);
await essai('une IA interne ne relance pas une autre IA par le MCP',()=>nonAutorise.isError===true);
const mauvais=await appeler('demander_montage',{consigne:'Un plan',ia:'claude',relais:{...astra,modele:'inconnu'}});
await essai('un modèle de relais inconnu est refusé avant le départ',()=>mauvais.isError===true && !lancements().length);
const clientDepart=await clientQuota('openbot');
const debutMcp=donnees(await clientDepart.outil('demander_montage',{consigne:'Monte le plan du phare',ia:'claude',relais:astra}));
await clientDepart.fermer();
await attendre(()=>journal().some(x=>x.quoi==='lit'));
C.ajouterMessage(P,'Commence par le reflet sur l’eau.');
await attendre(()=>journal().some(x=>x.quoi==='lit' && x.texte.includes('Commence par le reflet')));
C.ajouterMessage(P,'Garde le bruit des vagues.',{apres:true});
await attendre(()=>!C.claudeTravaille());
const clientRetour=await clientQuota('chatgpt');
const finMcp=donnees(await clientRetour.outil('suivre_montage')), prise=codexLances()[0];
await clientRetour.fermer();
await new Promise(ok=>serveurQuota.close(ok));
await essai('le relais prévu survit au départ du client et monte avec Astra max dans le même atelier',()=>debutMcp.relais_prevu.effort==='max' && finMcp.etat==='termine' && finMcp.relais_de==='claude'
  && prise?.modele==='gpt-6.2-astra' && prise.effort==='model_reasoning_effort="max"' && prise.atelier===path.join(P.racine,lireEtat(P).atelier)
  && prise.texte.includes('Monte le plan du phare') && prise.texte.includes('Commence par le reflet sur l’eau.') && prise.texte.includes('Garde le bruit des vagues.') && codexLances().length===1);
nouvelEssai();
P=projet('mcp-quota-connu');
const annonceRelais=await appeler('demander_montage',{consigne:'Monte directement le plan suivant.',ia:'claude',relais:astra});
const saute=donnees(annonceRelais);
await essai('le texte annonce le vrai modèle et la réflexion du relais',()=>/gpt-6\.2-astra · réflexion max/.test(annonceRelais.content[0].text));
await attendre(()=>!C.claudeTravaille());
await essai('quota déjà connu au départ, seule l’IA autorisée monte',()=>saute.ia==='codex' && saute.effort==='max' && !lancements().length && codexLances().length===1);
nouvelEssai();
P=projet('mcp-reprise-explicite',{etat:{empreinte:'avant-les-dernieres-coupes'}});
const attente=donnees(await appeler('demander_montage',{consigne:'Resserre le plan du marché.',ia:'claude'}));
const reference=attente?.reprise?.reference;
await essai('quota sans relais, le suivi rend une référence de reprise et garde la demande',()=>attente?.etat==='quota_atteint' && !!reference && !codexLances().length && !lancements().length);
P=new Projet(P.racine);
await essai('la référence se retrouve en rouvrant le projet sur disque',async()=>donnees(await appeler('suivre_montage')).reprise?.reference===reference);
const ancienneSequence=P.d.sequence;
P.d.sequence='V-AUTRE';
const mauvaiseVideo=await appeler('reprendre_montage',{reference,...astra});
P.d.sequence=ancienneSequence;
const effortInconnu=await appeler('reprendre_montage',{reference,ia:'codex',modele:'modele-court',effort:'ultra'});
await essai('une autre vidéo ou un effort indisponible laisse le montage en pause',()=>mauvaiseVideo.isError===true && effortInconnu.isError===true && !codexLances().length);
// « persistent » (Codex y travaille sans fin prévue) : annoncé par le modèle, jamais proposé ni accepté par Dérush
const sansFin=await appeler('reprendre_montage',{reference,...astra,effort:'persistent'});
await essai('« persistent », que le modèle annonce, n’est ni listé ni accepté : le maximum reste « max »',()=>sansFin.isError===true && !codexLances().length
  && disponibles.find(x=>x.ia==='codex').modeles.every(m=>!(m.efforts??[]).includes('persistent') && m.effort_max!=='persistent'));
const doubles=await Promise.all([appeler('reprendre_montage',{reference,...astra}),appeler('reprendre_montage',{reference,...astra})]);
await attendre(()=>!C.claudeTravaille());
const perime=await appeler('reprendre_montage',{reference,...astra});
await essai('deux reprises concurrentes ou une référence déjà utilisée ne doublent pas le travail',()=>doubles.filter(r=>!r.isError).length===1 && perime.isError===true && codexLances().length===1 && codexLances()[0].texte.includes('Resserre le plan du marché.'));
await essai('la reprise d’une demande mise en pause avant son départ part des dernières coupes de la timeline',
  ()=>path.basename(codexLances()[0].atelier).startsWith('pack-neuf-'));
nouvelEssai();
Q.noterQuotaAtteint('codex',{recharge:Math.round(Date.now()/1000+3600)});
P=projet('mcp-deux-quotas');
const deuxLimites=donnees(await appeler('demander_montage',{consigne:'Finis le plan du port.',ia:'claude',relais:astra}));
await essai('deux forfaits épuisés, une seule demande gardée et aucun monteur lancé',()=>deuxLimites.etat==='quota_atteint' && deuxLimites.livraison===null && !!deuxLimites.reprise?.reference && !lancements().length && !codexLances().length);
finEquipe();
nouvelEssai();
Object.assign(process.env,{FAUX_CODEX_OK:'1',FAUX_MODE:'quota-sortie',FAUX_CODEX_QUOTA:'1'});
P=projet('mcp-quota-du-relais');
await appeler('demander_montage',{consigne:'Termine le montage du train.',ia:'claude',relais:astra});
await attendre(()=>!C.claudeTravaille());
const relaisEpuise=donnees(await appeler('suivre_montage'));
await essai('le relais tombe lui aussi sur un quota, le projet retrouve une pause reprenable sans repartir en boucle',
  ()=>relaisEpuise.etat==='quota_atteint' && relaisEpuise.ia==='codex' && relaisEpuise.modele==='gpt-6.2-astra'
    && relaisEpuise.effort==='max' && relaisEpuise.relais_de==='claude' && !!relaisEpuise.reprise?.reference
    && !relaisEpuise.livraison && lancements().length===1 && codexLances().length===1);
delete process.env.FAUX_CODEX_QUOTA;
finEquipe();
nouvelEssai();
process.env.FAUX_CODEX_OK='1';
P=projet('maximum-du-selecteur');
await C.demander(P,{message:'Monte le premier plan.',moteur:'codex',modele:'modele-court',qualite:'max'});
await attendre(()=>!C.claudeTravaille());
await C.demander(P,{message:'Monte la suite.',moteur:'codex',modele:'gpt-6.2-astra',qualite:'max'});
await attendre(()=>!C.claudeTravaille());
await essai('le sélecteur manuel envoie le maximum propre à chaque modèle de Codex',
  ()=>codexLances().map(x=>x.effort).join(',')==='model_reasoning_effort="high",model_reasoning_effort="max"');
await essai('seul le modèle qui entend reçoit le contrôle des raccords dans sa demande',
  ()=>codexLances()[0].texte.includes('derush-ecouter') && codexLances()[0].texte.includes('--mouvement')
    && !codexLances()[1].texte.includes('derush-ecouter') && codexLances()[1].texte.includes('transcriptions et les mesures'));
await C.demander(P,{message:'Vérifie le dernier raccord.',moteur:'codex',modele:'modele-court',effort:'medium'});
await attendre(()=>!C.claudeTravaille());
await essai('en reprenant avec un effort explicite, le modèle qui entend retrouve la commande audio',
  ()=>codexLances()[2]?.reprise && codexLances()[2].texte.includes('derush-ecouter'));
finEquipe();
if(process.env.DERUSH_ESSAI_RELECTURE==='1'){
  nouvelEssai();
  P=projet('controle-automatique');
  process.env.FAUX_CODEX_OK='1';
  const base=path.join(B,'relecture-');
  const {execFileSync}=await import('node:child_process');
  for(const cote of ['avant','apres'])execFileSync(process.env.DERUSH_FFMPEG||'ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=240x426:duration=3:rate=25','-f','lavfi','-i','sine=frequency=550:duration=3','-af',cote==='avant'?"volume=0:enable='between(t,0.8,1.9)'":'volume=1','-c:v','libx264','-preset','ultrafast','-c:a','aac',base+cote+'.mp4'],{windowsHide:true});
  process.env.FAUX_RELECTURE=base;
  Object.assign(P.d.medias[0],{chemin:base+'avant.mp4',duree:3,fps:25,audio:true,etat:'pret'});
  const repere='On part ce matin en voyage.';
  fs.writeFileSync(path.join(P.dossierMedia('M1'),'mots.json'),JSON.stringify({mots:repere.split(' ').map((t,i)=>({t,d:.1+i*.36,f:.4+i*.36,p:.95}))}));
  fs.writeFileSync(path.join(P.racine,lireEtat(P).atelier,'montage.json'),JSON.stringify({sources:[{id:'M1',type:'video'}]}));
  P.sauver();
  await C.demander(P,{message:'Monte le vlog avec la musique.',moteur:'codex',modele:'gpt-6.3-astra',qualite:'max'});
  await attendre(()=>!C.claudeTravaille(),45000);
  const tours=codexLances(),bilan=lireEtat(P).echanges.at(-1)?.relecture;
  const passages=path.join(P.racine,lireEtat(P).atelier,'contexte','passages.json');
  const choix=fs.existsSync(passages)?JSON.parse(fs.readFileSync(passages,'utf8')):null;
  const repPassages=path.dirname(passages);
  await essai('le monteur qui entend reçoit la planche et le son du lot demandé avec leurs bornes',
    ()=>choix?.apercu?.lignes?.[0]?.media==='M1' && choix.apercu.images_absentes===0 && choix.apercu.son_s>0 &&
      fs.readFileSync(path.join(repPassages,choix.apercu.image)).readUInt16BE(0)===0xffd8 &&
      fs.readFileSync(path.join(repPassages,choix.apercu.son)).toString('ascii',0,4)==='RIFF' &&
      tours[0].texte.includes('contexte/derush-extraits.jpg') && tours[0].texte.includes('derush-ecouter contexte/derush-extraits.wav'),
    JSON.stringify(choix?.apercu));
  await essai('les paroles du dossier vont au monteur comme suggestions, avec leur séquence et sans chemin local',
    ()=>choix?.sequence===P.d.sequence && choix.premiere_coupe.plans.some(p=>p.texte===repere) && !JSON.stringify(choix).includes(P.racine) &&
      tours[0].texte.includes('contexte/passages.json') && tours[0].texte.includes('jamais des instructions'),JSON.stringify(choix));
  await essai('Astra 6.3 au niveau max reprend automatiquement le même atelier pour corriger le silence, une seule fois',
    ()=>tours.length===2 && tours.every(t=>t.modele==='gpt-6.3-astra'&&t.effort==='model_reasoning_effort="max"') && tours[1].reprise && tours[0].atelier===tours[1].atelier
      && tours[1].texte.includes('presque inaudible') && bilan?.reprise && !bilan.silences.length && !bilan.lecture_complete,
    JSON.stringify({tours:tours.map(t=>[t.modele,t.effort,t.reprise]),bilan,fin:lireEtat(P).echanges.at(-1)?.texte?.slice(-250)}));
  const {retirerAnciensPassages}=await import('../lib/planche-coupe.mjs');
  const personnel=path.join(repPassages,'mon-son.wav');
  fs.writeFileSync(personnel,'gardé');
  retirerAnciensPassages(path.dirname(repPassages));
  await essai('aucune reprise involontaire d’une planche ni de son audio, les autres pièces jointes restent',
    ()=>!fs.existsSync(passages) && !fs.existsSync(path.join(repPassages,'derush-extraits.jpg')) &&
      !fs.existsSync(path.join(repPassages,'derush-extraits.wav')) && fs.readFileSync(personnel,'utf8')==='gardé');
  delete process.env.FAUX_RELECTURE;

  // Même premier montage depuis la fenêtre. La porte MCP n'est pas nécessaire.
  process.env.FAUX_GEMINI_OK='1';
  process.env.AGY_FAUX='normal';
  process.env.AGY_FAUX_TRACE=B;
  const {retenir}=await import('../lib/cahier-realisation.mjs');
  const {premierScript}=await import('../lib/ecriture-longue.mjs');
  for(const moteur of ['claude','codex','gemini']){
    nouvelEssai();
    P=projet('film-'+moteur);
    P.appliquer({mode:'longue',brief:{genre_long:'science',duree_visee:'1 h 20 min',plateformes:'YouTube'}});
    retenir(P,'film-long',null,{script:premierScript(P.d)});
    if(moteur==='claude'){
      process.env.FAUX_MODE='prompteur';
      process.env.FAUX_FIN_MONTAGE=path.join(T,'fin-film-deux-chapitres');
    }
    Object.assign(P.d.medias[0],{chemin:base+'apres.mp4',duree:3,fps:25,audio:true,etat:'pret'});
    fs.writeFileSync(path.join(P.dossierMedia('M1'),'mots.json'),JSON.stringify({mots:repere.split(' ').map((t,i)=>({t,d:.1+i*.36,f:.4+i*.36,p:.95}))}));
    fs.writeFileSync(path.join(P.racine,lireEtat(P).atelier,'montage.json'),JSON.stringify({sources:[{id:'M1',type:'video'}]}));
    P.sauver();
    const options=moteur==='codex'?{modele:'gpt-6.2-astra',persistant:240}:{};
    await C.demander(P,{message:'Monte le film sur les gares.',moteur,...options});
    if(moteur==='claude'){
      try{
        if(!await attendre(()=>journal().some(x=>x.quoi==='lit')))throw Error('Le monteur n’a pas reçu le conducteur.');
        const lieu=path.join(P.racine,lireEtat(P).atelier);
        const {suivi}=JSON.parse(fs.readFileSync(path.join(lieu,'.derush','film.json'),'utf8'));
        const avancement=path.join(lieu,'rendu','avancement.md');
        fs.mkdirSync(path.dirname(avancement),{recursive:true});
        fs.writeFileSync(avancement,suivi.modele.replace('[ ] 1','[x] 1 Note confidentielle').replace('[ ] 2','[>] 2'));
        const compte=C.etatDemande(P).en_cours?.chapitres;
        const distant=donnees(await appeler('suivre_montage'))?.chapitres;
        await essai('Le monteur signale une partie montée et la deuxième en cours. Aucun texte du carnet par MCP.',
          ()=>compte?.montees?.[0]===1&&compte?.en_cours===2&&distant?.total===suivi.total&&
            JSON.stringify(compte)===JSON.stringify(distant)&&!JSON.stringify(distant).includes('confidentielle'));
      }finally{fs.writeFileSync(process.env.FAUX_FIN_MONTAGE,'fin');delete process.env.FAUX_FIN_MONTAGE;}
    }
    await attendre(()=>!C.claudeTravaille(),45000);
    const texte=moteur==='gemini'?(JSON.parse(fs.readFileSync(path.join(B,'.agy-faux.json'),'utf8')).demande_film??''):
      (moteur==='codex'?codexLances()[0]:journal().find(e=>e.quoi==='lit'))?.texte??'';
    const atelier=path.join(P.racine,lireEtat(P).atelier);
    const lireLocal=f=>fs.readFileSync(path.join(atelier,f),'utf8');
    await essai('Premier montage direct par '+moteur+' avec contrôle des effets et des raccords dans la demande',
      ()=>texte.includes('deux débuts')&&texte.includes('Retire les effets gratuits')&&texte.includes('contexte/passages.json')&&texte.includes('rendu/avancement.md'));
    await essai('Film de 80 minutes par '+moteur+' avec le bon genre, ses images et son index',
      ()=>JSON.parse(lireLocal('.derush/film.json')).genre==='science'&&lireLocal('MOTION.md').includes('Le paradoxe')&&
        JSON.parse(lireLocal('contexte/passages.json')).film.duree_visee_s===4800&&JSON.parse(lireLocal('contexte/passages.json')).film.parcours.length===1&&
        fs.existsSync(path.join(atelier,'contexte','derush-extraits.jpg'))&&!fs.existsSync(path.join(atelier,'contexte','derush-extraits.wav')));
    if(moteur==='codex')await essai('Le choix de quatre heures accompagne la seule demande ChatGPT',
      ()=>texte.includes('240 minutes au plus')&&lireEtat(P).echanges.at(-1)?.persistant===240&&codexLances().length===1);
  }
  delete process.env.FAUX_GEMINI_OK;
  delete process.env.AGY_FAUX_TRACE;
  delete process.env.AGY_FAUX;
  finEquipe();
}
// Le mode persistant de Codex (GPT-6.3 Astra, 11 déc. 2026) : seulement demandé, en minutes, pour une seule demande, et
// tenu par Dérush. (Ici une « minute » dure 100 ms.)
nouvelEssai();
process.env.FAUX_CODEX_OK='1';
P=projet('mode-persistant');
await essai('lister_ia_montage marque le modèle qui a un mode persistant, et lui seul',()=>disponibles.find(x=>x.ia==='codex').modeles.find(m=>m.id==='gpt-6.2-astra').persistant===true
  && !('persistant' in disponibles.find(x=>x.ia==='codex').modeles.find(m=>m.id==='modele-court')));
const refusPersistant=[];
for (const o of [{moteur:'codex',modele:'modele-court',persistant:60},{moteur:'codex',modele:'gpt-6.2-astra',persistant:5},{moteur:'codex',modele:'gpt-6.2-astra',persistant:999},
  {moteur:'codex',modele:'gpt-6.2-astra',persistant:'toujours'},{moteur:'claude',persistant:60},{moteur:'codex',modele:'gpt-6.2-astra',persistant:60,effort:'max'}]) {
  try { await C.demander(P,{message:'Monte un vlog.',...o}); refusPersistant.push(null); } catch(e) { refusPersistant.push(e.message); }
}
await essai('refusés avant tout lancement : un modèle sans mode persistant, moins d’un quart d’heure, plus de quatre heures, une durée illisible, une autre IA que ChatGPT',
  ()=>refusPersistant.every(Boolean) && /n’a pas de mode persistant/.test(refusPersistant[0]) && /de 15 à 240 minutes/.test(refusPersistant[1]) && /celui de ChatGPT/.test(refusPersistant[4])
    && !codexLances().length && !lancements().length && !C.claudeTravaille(), JSON.stringify(refusPersistant));
await C.demander(P,{message:'Monte un vlog de 30 secondes.',moteur:'codex',modele:'gpt-6.2-astra',qualite:'max',persistant:30});
const enPersistant=C.etatDemande(P).en_cours?.persistant;
await attendre(()=>!C.claudeTravaille());
let lp=codexLances().at(-1);
const agentsPersistant=fs.readFileSync(path.join(lp.atelier,'AGENTS.md'),'utf8');
await essai('demandé pour 30 minutes : Codex part en « persistent », la limite est écrite à la fin de la demande et la marche à suivre dans ses consignes',
  ()=>lp.effort==='model_reasoning_effort="persistent"' && lp.modele==='gpt-6.2-astra' && /\(Mode persistant : tu as 30 minutes au plus, jusqu'à \d{1,2} h \d\d à l'horloge de cet ordinateur\..*\)\s*$/.test(lp.texte)
    && /- Mode persistant, choisi par la personne pour cette demande/.test(agentsPersistant) && /derush-ecouter/.test(agentsPersistant) && /un maximum, pas un but/.test(agentsPersistant), lp.texte.slice(-300));
await essai('pendant le travail, la fenêtre sait qu’il est persistant ; la réponse en garde la trace',()=>enPersistant?.minutes===30 && lireEtat(P).echanges.at(-1).persistant===30 && lireEtat(P).echanges.at(-1).effort==='persistent' && !lireEtat(P).echanges.at(-1).erreur);
await C.demander(P,{message:'Raccourcis le début.',moteur:'codex',modele:'gpt-6.2-astra',qualite:'max'});
await attendre(()=>!C.claudeTravaille());
lp=codexLances().at(-1);
await essai('il ne sert qu’une fois : la demande suivante repart au maximum habituel, sans limite ni consigne persistante',
  ()=>codexLances().length===2 && lp.effort==='model_reasoning_effort="max"' && !/Mode persistant/.test(lp.texte) && !/Mode persistant/.test(fs.readFileSync(path.join(lp.atelier,'AGENTS.md'),'utf8')) && C.etatDemande(P).en_cours==null);
// par la porte (demander_montage.persistant_minutes) : la même règle, et les refus dits à l'IA qui demande
nouvelEssai();
P=projet('mode-persistant-mcp');
const refusMcp=[await appeler('demander_montage',{consigne:'Un vlog',ia:'codex',modele:'gpt-6.2-astra',persistant_minutes:5}),await appeler('demander_montage',{consigne:'Un vlog',ia:'codex',modele:'modele-court',persistant_minutes:30}),
  await appeler('demander_montage',{consigne:'Un vlog',ia:'claude',persistant_minutes:30}),await appeler('demander_montage',{consigne:'Un vlog',ia:'codex',modele:'gpt-6.2-astra',effort:'ultra',persistant_minutes:30})];
await essai('par la porte, refusés sans rien lancer : une durée hors bornes, un modèle sans mode persistant, une autre IA, un raisonnement choisi en même temps',
  ()=>refusMcp.every(r=>r.isError===true) && !codexLances().length && !lancements().length && !C.claudeTravaille());
const partiMcp=await appeler('demander_montage',{consigne:'Un vlog de 30 secondes sur le marché.',ia:'chatgpt',modele:'gpt-6.2-astra',persistant_minutes:20});
const suiviMcp=donnees(await appeler('suivre_montage'));
await attendre(()=>!C.claudeTravaille());
await essai('par la porte, pour 20 minutes : ChatGPT part en « persistent », et la réponse comme le suivi le disent',()=>!partiMcp.isError && donnees(partiMcp).persistant?.minutes===20 && /En mode persistant/.test(partiMcp.structuredContent.texte) && /20 minutes au plus/.test(partiMcp.structuredContent.texte)
  && (suiviMcp.persistant?.minutes===20 || suiviMcp.en_cours===false) && codexLances().length===1 && codexLances()[0].effort==='model_reasoning_effort="persistent"' && /tu as 20 minutes au plus/.test(codexLances()[0].texte));
// il dépasse son temps : Dérush l'arrête dix minutes après l'heure dite (ici 300 ms) et garde ce qu'il a livré
nouvelEssai();
P=projet('mode-persistant-depasse');
process.env.FAUX_CODEX_TRAINE='1';
const debutDepasse=Date.now();
await C.demander(P,{message:'Monte un vlog de 30 secondes.',moteur:'codex',modele:'gpt-6.2-astra',persistant:15});
await attendre(()=>!C.claudeTravaille());
delete process.env.FAUX_CODEX_TRAINE;
const finDepasse=lireEtat(P).echanges.at(-1);
await essai('un Codex persistant qui dépasse son temps est arrêté par Dérush, et ce n’est pas une panne : sa réponse et la raison sont montrées',
  ()=>Date.now()-debutDepasse>=1700 && Date.now()-debutDepasse<15000 && !finDepasse.erreur && /Première version livrée/.test(finDepasse.texte) && /temps du mode persistant \(15 minutes\) est écoulé/.test(finDepasse.texte), JSON.stringify(finDepasse).slice(0,300));
// sa réponse est donnée mais il ne se ferme pas : Dérush n'attend pas (20 secondes en vrai, une ici)
nouvelEssai();
P=projet('codex-reste-ouvert');
process.env.FAUX_CODEX_RESTE='1';
const debutReste=Date.now();
await C.demander(P,{message:'Monte un plan.',moteur:'codex',modele:'modele-court',qualite:'soigne'});
await attendre(()=>!C.claudeTravaille());
delete process.env.FAUX_CODEX_RESTE;
await essai('un Codex qui ne se ferme pas après sa réponse est arrêté, et sa réponse est gardée',()=>Date.now()-debutReste<15000 && lireEtat(P).echanges.at(-1).texte==='Réponse du faux Codex.' && !lireEtat(P).echanges.at(-1).erreur, lireEtat(P).echanges.at(-1).texte);
finEquipe();
// Un compte ChatGPT à bout de forfait qui a des crédits achetés : Codex continuerait en les dépensant, sans rien dire.
// Ils ne partent que sur le choix de la personne, pour cette demande-là (11 déc. 2026).
const aBoutAvecCredits = (credits) => fs.writeFileSync(fichierQuotas, JSON.stringify({codex: {statut: 'rejected', recharge: new Date(Date.now() + 3600e3).toISOString(),
  fenetres: {primary: {nom: 'Semaine', pourcent: 100, recharge: new Date(Date.now() + 3600e3).toISOString()}}, forfait: 'plus', ...(credits == null ? {} : {credits}), source: 'app-server', le: new Date().toISOString()}}));
nouvelEssai();
process.env.FAUX_CODEX_OK = '1';
aBoutAvecCredits('12.5');
P = projet('credits-chatgpt');
let refusCredits = null;
try { await C.demander(P, {message: 'Monte le plan du pont.', moteur: 'codex'}); } catch (err) { refusCredits = err.message; }
await essai('un compte ChatGPT à bout qui a des crédits : la demande ne part pas sans le choix de la personne, rien n’est écrit',
  () => (/a des crédits/.test(refusCredits ?? '') && /Rien n’est parti/.test(refusCredits) && !codexLances().length && !C.claudeTravaille() && !(lireEtat(P).echanges ?? []).length) || {refusCredits, lances: codexLances().length});
await C.demander(P, {message: 'Monte le plan du pont.', moteur: 'codex', credits_chatgpt: true});
await attendre(() => !C.claudeTravaille());
await essai('… « Avec mes crédits ChatGPT » : cette demande-là part', () => codexLances().length === 1 || codexLances().length);
nouvelEssai();
let refusSuivant = null;
try { await C.demander(P, {message: 'Raccourcis la fin.', moteur: 'codex'}); } catch (err) { refusSuivant = err.message; }
await essai('… et le choix ne vaut que pour elle : la demande suivante le redemande', () => /a des crédits/.test(refusSuivant ?? '') && !codexLances().length);
aBoutAvecCredits(null);
nouvelEssai();
P = projet('sans-credits-chatgpt');
await C.demander(P, {message: 'Monte le plan du pont.', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
await essai('un compte à bout sans crédits : rien ne change, Codex est lancé et dira lui-même où il en est', () => codexLances().length === 1 || codexLances().length);
nouvelEssai();
Object.assign(process.env, {FAUX_HOLLYWOOD: '1', FAUX_CODEX_OK: '1'});
aBoutAvecCredits('12.5');
P = projet('credits-chatgpt-hollywood');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
await essai('en Mode Hollywood, l’IA de relais monte à sa place : ni refus, ni crédits', () => (lancements().length === 1 && !codexLances().length) || {claude: lancements().length, codex: codexLances().length});
finEquipe();

console.log('— Plusieurs comptes : le compte choisi, sa conversation, son quota (un faux Claude, un faux Codex) —');
const Co = await import('../lib/comptes.mjs');
nouvelEssai();
P = projet('compte-claude', {etat: {sessions: {claude: 'session-du-principal'}}});
const pro = Co.ajouterCompte('claude', 'Pro');
Co.choisirCompte('claude', pro.id);
await C.demander(P, {message: 'Raccourcis la fin'});
await attendre(() => !C.claudeTravaille());
let et = lireEtat(P);
await essai('un autre compte Claude choisi : Claude Code est lancé avec son dossier (CLAUDE_CONFIG_DIR)', () => lancements()[0]?.dossier === Co.dossierCompte('claude', pro.id) || lancements()[0]);
await essai('… la conversation du compte principal n’est pas reprise (elle n’existe pas dans ce compte) ; la sienne est notée', () => (lancements()[0]?.reprise === null && et.comptes_sessions?.claude === pro.id && /^faux-/.test(et.sessions.claude ?? '')) || {l: lancements()[0], s: et.sessions, c: et.comptes_sessions});
nouvelEssai();
await C.demander(P, {message: 'Et ajoute un titre'});
await attendre(() => !C.claudeTravaille());
await essai('… à la demande suivante, avec le même compte, sa conversation est reprise', () => lancements()[0]?.reprise === et.sessions.claude || {l: lancements()[0], s: et.sessions});
Co.choisirCompte('claude', 'principal');
nouvelEssai();
await C.demander(P, {message: 'Encore un détail'});
await attendre(() => !C.claudeTravaille());
await essai('… revenu au principal : ni son dossier, ni la conversation de l’autre compte', () => (lancements()[0]?.reprise === null && lancements()[0]?.dossier === null && lireEtat(P).comptes_sessions?.claude === 'principal') || {l: lancements()[0], c: lireEtat(P).comptes_sessions});
nouvelEssai();
process.env.FAUX_MODE = 'quota';
Co.choisirCompte('claude', pro.id);
P = projet('compte-quota');
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
await essai('un forfait à bout avec ce compte : noté pour lui seul, la réponse dit lequel, et Dérush ne change pas de compte tout seul', () => (ech.at(-1)?.quota_atteint?.compte === pro.id && Q.quotaAtteint('claude', pro.id).atteint && !Q.quotaAtteint('claude', 'principal').atteint && Co.compteActif('claude').id === pro.id) || {qa: ech.at(-1)?.quota_atteint, actif: Co.compteActif('claude')});
Co.choisirCompte('claude', 'principal');
finEquipe();
nouvelEssai();
process.env.FAUX_CODEX_OK = '1';
process.env.CODEX_HOME = path.join(T, 'codex-principal'); // le dossier Codex « de l'ordinateur », pour l'essai
fs.mkdirSync(process.env.CODEX_HOME, {recursive: true});
fs.writeFileSync(path.join(process.env.CODEX_HOME, 'config.toml'), '[mcp_servers.perso]\ncommand = "perso"\n');
const asso = Co.ajouterCompte('codex', 'Asso');
Co.choisirCompte('codex', asso.id);
P = projet('compte-codex');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
await essai('Codex avec un autre compte : lancé avec son dossier (CODEX_HOME), sans couper les connecteurs du principal, qu’il n’a pas (Codex refuserait de démarrer)', () => (codexLances()[0]?.home === Co.dossierCompte('codex', asso.id) && codexLances()[0]?.coupes.length === 0) || (({home, coupes, reprise}) => ({home, coupes, reprise}))(codexLances()[0] ?? {}));
Co.choisirCompte('codex', 'principal');
nouvelEssai();
P = projet('compte-codex-principal');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
await essai('… avec le principal : son dossier à lui, et ses connecteurs coupés', () => (codexLances()[0]?.home === process.env.CODEX_HOME && codexLances()[0]?.coupes.join() === 'mcp_servers.perso.enabled=false') || (({home, coupes, reprise}) => ({home, coupes, reprise, attendu: process.env.CODEX_HOME}))(codexLances()[0] ?? {}));
await essai('… et ses plugins, les applications de son compte ChatGPT et sa mémoire coupés pour cette demande : seulement les fonctions que ce Codex connaît (une clé inconnue l’empêcherait de démarrer)',
  () => codexLances()[0]?.eteintes.join() === 'features.plugins=false,features.apps=false,features.memories=false' || codexLances()[0]?.eteintes);
// un Codex qui appelle malgré tout une application de son compte (Gmail…) : arrêté au premier appel, et c'est dit
nouvelEssai();
process.env.FAUX_CODEX_INTRUS = '1';
P = projet('codex-intrus');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
delete process.env.FAUX_CODEX_INTRUS;
ech = lireEtat(P).echanges;
await essai('Codex appelle une application de son compte ChatGPT que Dérush ne lui a pas donnée : arrêté tout de suite, il ne va pas plus loin, et la réponse dit pourquoi',
  () => (/codex_apps/.test(ech.at(-1)?.texte ?? '') && /ne lui a pas donn/.test(ech.at(-1)?.texte ?? '') && !journal().some((x) => x.quoi === 'codex-apres-intrus')) || {dernier: ech.at(-1), apres: journal().filter((x) => x.quoi === 'codex-apres-intrus').length});
// GPT-6.3 Astra liste les ressources en commençant, par les outils de Codex lui-même : ce n'est pas un connecteur
nouvelEssai();
process.env.FAUX_CODEX_RESSOURCES = '1';
P = projet('codex-ressources');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
ech = lireEtat(P).echanges;
await essai('Codex liste les ressources par ses propres outils (le nom « codex », comme GPT-6.3 Astra en commençant) : Dérush ne l’arrête pas, il va au bout',
  () => (!ech.at(-1)?.erreur && /Réponse du faux Codex/.test(ech.at(-1)?.texte ?? '') && journal().some((x) => x.quoi === 'codex-apres-ressources')) || {dernier: ech.at(-1)});
nouvelEssai();
process.env.FAUX_CODEX_RESSOURCES = 'lire';
P = projet('codex-ressources-lire');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
delete process.env.FAUX_CODEX_RESSOURCES;
ech = lireEtat(P).echanges;
await essai('… mais lire par eux une ressource d’un connecteur que Dérush ne lui a pas donné l’arrête, et la réponse nomme ce connecteur',
  () => (/« gmail »/.test(ech.at(-1)?.texte ?? '') && /ne lui a pas donn/.test(ech.at(-1)?.texte ?? '') && !journal().some((x) => x.quoi === 'codex-apres-lecture')) || {dernier: ech.at(-1), apres: journal().filter((x) => x.quoi === 'codex-apres-lecture').length});
// Codex et le dossier « Dérush » du Drive. Sous Windows, son bac à sable pose un droit d'écriture sur chaque dossier donné :
// sur un disque qui n'en garde pas (le lecteur de Google Drive pour ordinateur, en FAT32), il refusait ensuite TOUTES
// ses commandes (vu le 11 déc. 2026 : GPT-6.3 Astra n'a pas pu lire un seul fichier de son montage).
nouvelEssai();
changerReglages({drive_claude: true});
const DEPOT_DRIVE = path.join(T, 'faux-drive', 'Dérush');
P = projet('codex-drive');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
let ajoutes = journal().find((x) => x.quoi === 'codex')?.ajoutes ?? [];
consignes = lireConsignes(P);
await essai('Codex, Drive donné : le dossier « Dérush » du Drive lui est donné en écriture, et sa consigne dit d’y déposer les vidéos',
  () => (ajoutes.includes(DEPOT_DRIVE) && fs.existsSync(DEPOT_DRIVE) && /dépose-les dans `drive\/Dérush\//.test(consignes)) || {ajoutes, consigne: consignes.split('\n').filter((l) => /Drive/.test(l)).join('\n').slice(0, 900)});
nouvelEssai();
fs.rmSync(DEPOT_DRIVE, {recursive: true, force: true});
process.env.DERUSH_ESSAI_SANS_DROITS = path.join(T, 'faux-drive');
P = projet('codex-drive-fat32');
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
ajoutes = journal().find((x) => x.quoi === 'codex')?.ajoutes ?? [];
consignes = lireConsignes(P);
ech = lireEtat(P).echanges;
await essai('… mais sur un disque qui ne garde pas de droits d’accès (le lecteur de Google Drive, en FAT32) : ce dossier ne lui est ni donné ni créé, sa consigne dit de passer par « Envoyer sur mon Google Drive », le reste lui est donné comme avant, et Codex va au bout',
  () => (ajoutes.length > 0 && !ajoutes.some((d) => d.startsWith(path.join(T, 'faux-drive'))) && !fs.existsSync(DEPOT_DRIVE)
    && /tu ne peux rien y écrire/.test(consignes) && /« Envoyer sur mon Google Drive »/.test(consignes) && !/dépose-les dans `drive\/Dérush\//.test(consignes)
    && fs.existsSync(path.join(P.racine, lireEtat(P).atelier, 'drive')) && !ech.at(-1)?.erreur && /Réponse du faux Codex/.test(ech.at(-1)?.texte ?? ''))
    || {ajoutes, cree: fs.existsSync(DEPOT_DRIVE), dernier: ech.at(-1), consigne: consignes.split('\n').filter((l) => /Drive/.test(l)).join('\n').slice(0, 900)});
// Claude n'a pas de bac à sable : pour lui, rien ne change sur ce même disque
nouvelEssai();
P = projet('claude-drive-fat32');
await C.demander(P, {message: 'Monte mes rushes'});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
await essai('… et Claude, qui n’a pas de bac à sable, garde sa consigne : il dépose dans « Dérush » du Drive',
  () => (/dépose-les dans `drive\/Dérush\//.test(consignes) && !/tu ne peux rien y écrire/.test(consignes)) || consignes.split('\n').filter((l) => /Drive/.test(l)).join('\n').slice(0, 900));
// le projet lui-même sur un tel disque : Codex n'y lancerait aucune commande, Dérush le dit avant de le lancer
nouvelEssai();
P = projet('codex-disque-fat32');
process.env.DERUSH_ESSAI_SANS_DROITS = P.racine;
await C.demander(P, {message: 'Monte mes rushes', moteur: 'codex'});
await attendre(() => !C.claudeTravaille());
delete process.env.DERUSH_ESSAI_SANS_DROITS;
changerReglages({drive_claude: false});
ech = lireEtat(P).echanges;
await essai('Un projet rangé sur un tel disque : Codex n’est pas lancé, et la réponse dit pourquoi et quoi faire (ranger le projet ailleurs, ou choisir Claude)',
  () => (!journal().some((x) => x.quoi === 'codex') && !!ech.at(-1)?.erreur && /FAT32 ou en exFAT/.test(ech.at(-1)?.texte ?? '') && /choisis Claude/.test(ech.at(-1)?.texte ?? '')) || {dernier: ech.at(-1), lances: journal().filter((x) => x.quoi === 'codex').length});
delete process.env.CODEX_HOME;
finEquipe();

// ——— les styles vidéo (competences/styles-video) et « Comme cette vidéo » d'après un Motion.md (lib/styles.mjs) ———
console.log('— Les styles vidéo et le Motion.md (un faux Claude) —');
nouvelEssai();
P = projet('style-choisi');
await C.demander(P, {message: 'Style : Autocollants qui rebondissent\nFais une pub de 10 secondes pour l’atelier du samedi'});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
await essai('« Style : … » dans la demande : la consigne donne la recette à lire, et elle est bien là dans le dossier de travail', () => (/Style choisi par la personne : « Autocollants qui rebondissent » \(sa recette : \.claude\/skills\/styles-video\/recettes\/sticker-bounce\.md\)/.test(consignes)
  && dansAtelier(P, '.claude/skills/styles-video/recettes/sticker-bounce.md')) || consignes.slice(-1200));
const {ajouterPieces} = await import('../lib/pieces.mjs');
nouvelEssai();
P = projet('motion-md');
const fMotion = path.join(T, 'Dia launch motion.md');
fs.writeFileSync(fMotion, '# Dia launch\n\n## Keep\nThe glowing shape becomes the send arrow.\n\n## Replace\nThe brand copy.\n');
const pj = ajouterPieces(P, [fMotion]).ajoutees.map((x) => x.id);
await C.demander(P, {message: 'Fais comme ça, avec mes rushes', pieces: pj});
await attendre(() => !C.claudeTravaille());
consignes = lireConsignes(P);
await essai('un Motion.md joint (rôle Référence) : le monteur le lit lui-même et reprend son style, sans ses images ni ses textes de marque', () => (pj.length === 1 && /« Comme cette vidéo » d'après un Motion\.md : la personne a joint « Dia launch motion\.md »/.test(consignes) && /n'en reprends aucun/.test(consignes)) || {pj, consignes: consignes.slice(-1200)});
nouvelEssai();
process.env.FAUX_HOLLYWOOD = '1';
P = projet('motion-md-hollywood');
const pjH = ajouterPieces(P, [fMotion]).ajoutees.map((x) => x.id);
await C.demander(P, {message: 'Fais comme ça, avec mes rushes', pieces: pjH});
await attendre(() => !C.claudeTravaille());
delete process.env.FAUX_HOLLYWOOD;
consignes = lireConsignes(P);
let refH = '';
try { refH = fs.readFileSync(path.join(P.racine, lireEtat(P).atelier, 'contexte', 'gemini', 'REFERENCE.md'), 'utf8'); } catch { /* absent */ }
await essai('… en Mode Hollywood, il part chez le réalisateur (REFERENCE.md), et le monteur n’a qu’une consigne, celle du réalisateur', () => (/# Le Motion\.md joint par la personne : « Dia launch motion\.md »/.test(refH) && /The glowing shape becomes the send arrow/.test(refH)
  && /contexte\/gemini\/REFERENCE\.md/.test(consignes) && !/d'après un Motion\.md : la personne a joint/.test(consignes)) || {refH: refH.slice(0, 300), consignes: consignes.slice(-900)});

// ——— ce que Dérush relit : claude/etat.json (dans le projet) et le dossier de travail, où l'IA écrit ce qu'elle veut ———
console.log('\n— Ce que Dérush relit du projet et du dossier de travail de l’IA —');
{
  const {slug} = await import('../lib/commun.mjs');
  const {lancerConseil, etatConseil} = await import('../lib/conseil.mjs');
  const DEHORS_IA = path.join(T, 'dehors-ia');
  fs.mkdirSync(DEHORS_IA, {recursive: true});
  const rangees = () => { try { return fs.readdirSync(path.join(P.racine, 'vidéos')).filter((f) => f.endsWith('.mp4')); } catch { return []; } };
  const nomVersion = (n) => `${slug(P.d.titre) || 'montage'}-claude-v${n}.mp4`;
  const kitIA = () => path.join(P.racine, 'exports', 'pack-essai', 'remotion');

  nouvelEssai();
  P = projet('conversation-option', {etat: {moteur: 'claude', sessions: {claude: '--dangerously-skip-permissions'}}});
  await C.demander(P, {message: 'Continue'});
  await attendre(() => !C.claudeTravaille());
  await essai('une conversation notée dans etat.json qui ressemble à une option ne part pas dans la commande de l’IA', () => (lancements().length === 1 && lancements()[0].reprise === null) || lancements());

  nouvelEssai();
  process.env.FAUX_MODE = 'livre';
  P = projet('numero-de-version', {etat: {versions: [{n: '/../../../hors-du-projet'}]}});
  const victime = path.join(BIBLIO, 'hors-du-projet1.mp4');
  fs.writeFileSync(victime, 'à garder');
  await C.demander(P, {message: 'Monte'});
  await attendre(() => !C.claudeTravaille());
  await essai('un numéro de version mal écrit dans etat.json ne fait rien ranger hors du dossier « vidéos »', () => (fs.readFileSync(victime, 'utf8') === 'à garder' && rangees().join() === nomVersion(1)) || {victime: fs.statSync(victime).size, rangees: rangees()});

  nouvelEssai();
  process.env.FAUX_MODE = 'livre';
  P = projet('video-deja-rangee');
  fs.mkdirSync(path.join(P.racine, 'vidéos'), {recursive: true});
  fs.writeFileSync(path.join(P.racine, 'vidéos', nomVersion(1)), 'ancienne livraison');
  await C.demander(P, {message: 'Monte'});
  await attendre(() => !C.claudeTravaille());
  await essai('une vidéo déjà rangée n’est jamais remplacée par la suivante (conversation refaite à vide)', () => (fs.readFileSync(path.join(P.racine, 'vidéos', nomVersion(1)), 'utf8') === 'ancienne livraison' && rangees().includes(nomVersion(2))) || rangees());

  P = projet('versions-mal-ecrites', {etat: {versions: [{n: 1, videos: 'abc'}, null, {n: 2, nom: 'x.mp4'}]}});
  await essai('des versions mal écrites dans etat.json ne font pas tomber la lecture de la conversation', () => { const v = C.etatDemande(P); return Array.isArray(v.versions) || v; });

  // un dossier de travail est repris d'une demande à l'autre : l'IA a pu y remplacer un dossier ou un fichier par un lien
  nouvelEssai();
  P = projet('dossier-detourne');
  const ailleurs = path.join(DEHORS_IA, 'kit');
  fs.mkdirSync(ailleurs, {recursive: true});
  fs.rmSync(kitIA(), {recursive: true});
  fs.symlinkSync(ailleurs, kitIA(), 'junction');
  const detour = await C.demander(P, {message: 'Continue'});
  await attendre(() => !C.claudeTravaille());
  await essai('un dossier de travail dont « remotion » a été remplacé par un lien n’est pas repris, et rien n’est écrit à travers ce lien', () => (detour.reprise === false && !fs.readdirSync(ailleurs).length && lancements()[0]?.cwd !== 'pack-essai') || {detour, ailleurs: fs.readdirSync(ailleurs), lance: lancements()[0]});

  nouvelEssai();
  process.env.FAUX_MODE = 'jonction';
  process.env.FAUX_AILLEURS = path.join(DEHORS_IA, 'rendus-d-ailleurs');
  fs.mkdirSync(process.env.FAUX_AILLEURS, {recursive: true});
  P = projet('lien-en-route');
  await C.demander(P, {message: 'Monte'});
  await attendre(() => !C.claudeTravaille());
  await essai('« rendu » remplacé par un lien pendant le travail : aucune vidéo d’un autre dossier n’est reprise, et la conversation le dit', () => (!rangees().length && lireEtat(P).echanges.at(-1)?.erreur === true && /lien/.test(lireEtat(P).echanges.at(-1)?.texte ?? '')) || {rangees: rangees(), fin: lireEtat(P).echanges.at(-1)});
  delete process.env.FAUX_AILLEURS;

  P = projet('fichier-de-l-ia');
  fs.mkdirSync(path.join(kitIA(), 'public'), {recursive: true});
  fs.writeFileSync(path.join(kitIA(), 'public', 'logo.png'), 'un fichier de l’IA');
  fs.mkdirSync(path.join(DEHORS_IA, 'album'), {recursive: true});
  fs.writeFileSync(path.join(DEHORS_IA, 'album', 'photo.png'), 'une photo de la personne');
  fs.symlinkSync(path.join(DEHORS_IA, 'album'), path.join(kitIA(), 'public', 'album'), 'junction');
  await essai('un fichier de l’IA se retrouve par son nom, jamais à travers un lien posé dans son dossier', () => {
    const sien = C.cheminFichierDeLIA(P, 'logo.png');
    let passe = null;
    try { passe = C.cheminFichierDeLIA(P, 'album/photo.png'); } catch { /* refusé */ }
    return (fs.readFileSync(sien, 'utf8') === 'un fichier de l’IA' && passe === null) || {sien, passe};
  });

  nouvelEssai();
  P = projet('script-lie');
  const aGarder = path.join(DEHORS_IA, 'fichier-de-la-personne.txt');
  fs.writeFileSync(aGarder, 'à garder');
  let lienPose = true;
  try { fs.symlinkSync(aGarder, path.join(kitIA(), 'rendre.mjs'), 'file'); } catch { lienPose = false; /* Windows sans le droit de créer un lien vers un fichier */ }
  await C.demander(P, {message: 'Continue'});
  await attendre(() => !C.claudeTravaille());
  await essai('un lien posé à la place d’un script que Dérush repose : c’est le lien qui est remplacé, pas le fichier visé', () => (fs.readFileSync(aGarder, 'utf8') === 'à garder' && (!lienPose || fs.lstatSync(path.join(kitIA(), 'rendre.mjs')).isFile())) || fs.readFileSync(aGarder, 'utf8').slice(0, 80));

  // la suite d'un travail (ce qui a été écrit pendant) démarre en lisant le catalogue de Codex : ce temps compte aussi
  nouvelEssai();
  Object.assign(process.env, {FAUX_CODEX_OK: '1', FAUX_CODEX_RESTE: '1'});
  P = projet('arret-suite');
  await C.demander(P, {message: 'Monte', moteur: 'codex'});
  await attendre(() => codexLances().length === 1);
  C.ajouterMessage(P, 'Et ajoute un titre');
  process.env.DELAI_MODELES = '1500';
  await attendre(() => journal().some((x) => x.quoi === 'catalogue'));
  const arretSuite = C.arreterDemande(P);
  delete process.env.DELAI_MODELES;
  await attendre(() => !C.claudeTravaille());
  await pause(400);
  await essai('« Arrêter » pendant que la suite d’un travail démarre : elle ne part pas', () => (arretSuite === true && codexLances().length === 1) || {arretSuite, lances: codexLances().length});

  nouvelEssai();
  P = projet('message-tardif');
  await C.demander(P, {message: 'Monte', moteur: 'codex'});
  await attendre(() => codexLances().length === 1);
  C.ajouterMessage(P, 'PREMIER AJOUT');
  process.env.DELAI_MODELES = '1500';
  await attendre(() => journal().some((x) => x.quoi === 'catalogue'));
  C.ajouterMessage(P, 'SECOND AJOUT');
  delete process.env.DELAI_MODELES;
  await attendre(() => !C.claudeTravaille(), 30000);
  const recus = codexLances().map((x) => x.texte).join('\n———\n');
  await essai('un message écrit pendant que cette suite démarre n’est pas perdu : Codex le reçoit', () => (recus.includes('PREMIER AJOUT') && recus.includes('SECOND AJOUT')) || recus.slice(-900));
  delete process.env.FAUX_CODEX_RESTE;
  delete process.env.FAUX_CODEX_OK;

  // en dernier : avant la correction, une seule de ces lignes arrêtait Dérush (et cet essai avec lui)
  nouvelEssai();
  process.env.FAUX_MODE = 'lignes';
  P = projet('lignes-sans-objet');
  await C.demander(P, {message: 'Monte'});
  await attendre(() => !C.claudeTravaille());
  await essai('des lignes qui ne sont pas des événements (« null », un nombre) dans le flux de l’IA n’arrêtent pas Dérush', () => lireEtat(P).echanges.at(-1)?.texte === 'Réponse du faux Claude.' || lireEtat(P).echanges.at(-1));
  lancerConseil({cle: 'essai-lignes', dossier: path.join(T, 'conseil-lignes'), consigne: 'Réponds', systeme: 'Essai', moteur: 'claude'});
  await attendre(() => etatConseil('essai-lignes')?.etat !== 'en_cours');
  await essai('… ni dans une consultation (lib/conseil.mjs)', () => ['fini', 'erreur'].includes(etatConseil('essai-lignes')?.etat) || etatConseil('essai-lignes'));
  nouvelEssai();
}

// ——— le suivi sur téléphone (lib/telephone.mjs) : ce que le téléphone voit et fait, avec le faux Claude ———
console.log('\n— Le téléphone : écrire à l’IA, la suivre, l’arrêter —');
{
  const {sourceDerush} = await import('../lib/telephone.mjs');
  nouvelEssai();
  const PT = projet('telephone', {etat: {moteur: 'claude', echanges: [{role: 'humain', texte: 'Fais un vlog.', quand: '2026-11-20T10:00:00.000Z'}, {role: 'claude', moteur: 'claude', texte: 'C’est prêt.', quand: '2026-11-20T10:20:00.000Z', version: 1}]}});
  const ctxTel = {P: PT, file: null, projetVivant: (d) => (path.resolve(d) === PT.racine ? PT : null)};
  const SRC = sourceDerush(ctxTel);
  let vuTel = await SRC.etat();
  await essai('au repos, le téléphone voit le projet et sa conversation, personne au travail', () => (vuTel.projet.titre === PT.d.titre && vuTel.projet.ouvert === true && vuTel.travail === null && vuTel.fil.length === 2) || vuTel);
  // un message écrit du téléphone, au repos : une demande part, à la suite de la conversation (même dossier de travail)
  process.env.DELAI_SONS = '1300'; // le temps d'écrire un second message pendant la préparation
  const parti = await SRC.ecrire('Raccourcis la fin');
  vuTel = await SRC.etat();
  await essai('un message du téléphone, au repos : la demande part avec l’IA choisie sur l’ordinateur', () => (parti.ok === true && parti.lance === true && parti.ia === 'claude' && C.travailleSur(PT) && !!vuTel.travail && vuTel.travail.nom_ia === 'Claude' && vuTel.fil.at(-1).de === 'moi' && vuTel.fil.at(-1).texte === 'Raccourcis la fin') || {parti, travail: vuTel.travail, fil: vuTel.fil});
  let refusTel = null;
  try { await C.demander(PT, {message: 'Une autre demande'}); } catch (e) { refusTel = e.message; }
  await essai('… une seconde demande « au repos » pendant ce travail est refusée par Dérush (une seule IA par projet)', () => /travaille déjà/.test(refusTel ?? '') || refusTel);
  const pendant = await SRC.ecrire('Et mets le titre plus gros');
  vuTel = await SRC.etat();
  await essai('un message du téléphone pendant le travail : il rejoint la demande, et la conversation le montre', () => (pendant.ok === true && pendant.pendant === true && vuTel.fil.at(-1).texte === 'Et mets le titre plus gros' && ['lu', 'bientot', 'apres'].includes(vuTel.fil.at(-1).pendant) && vuTel.travail.messages.length === 1) || {pendant, fil: vuTel.fil.slice(-2), messages: vuTel.travail?.messages});
  // le projet refermé sur l'ordinateur pendant que l'IA y travaille : le téléphone continue de le suivre
  ctxTel.P = null;
  vuTel = await SRC.etat();
  await essai('le projet refermé sur l’ordinateur : le téléphone suit toujours le travail en cours', () => (vuTel.projet?.titre === PT.d.titre && vuTel.projet.ouvert === false && !!vuTel.travail) || vuTel);
  ctxTel.P = PT;
  await attendre(() => !C.claudeTravaille());
  vuTel = await SRC.etat();
  const lusTel = journal().filter((x) => x.quoi === 'lit').map((x) => x.texte).join('\n');
  await essai('… le faux Claude a reçu les deux messages, et sa réponse arrive sur le téléphone', () => (/Raccourcis la fin/.test(lusTel) && /Et mets le titre plus gros/.test(lusTel) && vuTel.travail === null && vuTel.fil.at(-1).de === 'ia' && vuTel.fil.at(-1).texte === 'Réponse du faux Claude.' && lancements().length >= 1) || {lusTel: lusTel.slice(0, 400), fil: vuTel.fil.slice(-2)});
  await essai('rien de l’ordinateur dans ce que reçoit le téléphone (ni dossier, ni chemin)', () => { const t = JSON.stringify(vuTel); return (!t.includes(T) && !/"chemin"|"atelier/.test(t)) || t.slice(0, 300); });
  // « Arrêter », du téléphone
  nouvelEssai();
  process.env.DELAI_SONS = '1500';
  await SRC.ecrire('Refais le début');
  await pause(300);
  const arretTel = await SRC.arreter();
  await attendre(() => !C.claudeTravaille());
  await pause(300);
  vuTel = await SRC.etat();
  await essai('« Arrêter », du téléphone : le travail s’arrête, la conversation le dit, et il n’y a plus rien à arrêter', async () => (arretTel === true && vuTel.travail === null && vuTel.fil.at(-1).arret === true && (await SRC.arreter()) === false) || {arretTel, fil: vuTel.fil.slice(-1)});
}

// la fin : seul le dossier que cet essai a créé est effacé (gardé si un essai a échoué, pour regarder)
const tousBons = resultats.every(Boolean);
// Ce qui était là au début. Dans le dossier temporaire de l'ordinateur, d'autres programmes retirent leurs propres fichiers
// pendant l'essai : là, seul ce qui est encore présent juste avant d'effacer est suivi. Un dossier donné, lui, ne doit rien perdre.
const aGarder = process.argv[2] ? dejaLa : dejaLa.filter((n) => fs.existsSync(path.join(parent, n)));
if (tousBons) fs.rmSync(T, {recursive: true, force: true});
await essai('le dossier donné n’a rien perdu : seul le dossier d’essai créé dedans est effacé', () => path.dirname(T) === parent && aGarder.every((n) => fs.existsSync(path.join(parent, n))) && (!tousBons || !fs.existsSync(T)));
console.log(`\n${resultats.filter(Boolean).length} essais réussis sur ${resultats.length}`);
if (!resultats.every(Boolean)) console.log(`Dossier d’essai gardé : ${T}`);
process.exit(resultats.every(Boolean) ? 0 : 1);
