#!/usr/bin/env node
// Dérush — le pont de la porte des IA : ce que lance une app d'IA (l'app Claude, Codex et l'app ChatGPT, Claude Code,
// Gemini, Cursor…) pour monter dans Dérush. Elle lui parle en MCP par l'entrée et la sortie standard (une ligne de JSON
// par message) ; le pont passe chaque message à Dérush ouvert sur cet ordinateur (lib/porte-ia.mjs : le port et la clé
// sont dans porte-ia.json, dans le dossier de Dérush). Dérush fermé : le pont répond lui-même (la liste des outils), et
// chaque outil dit d'ouvrir Dérush. Rien d'autre que du JSON ne sort sur la sortie standard ; les messages vont sur
// la sortie d'erreur.
//   node outils/derush-mcp.mjs            (lancé par l'app d'IA)
//   node outils/derush-mcp.mjs --profil essentiel   (une liste d'outils courte, pour un agent autonome : une trentaine
//                                          d'outils au lieu de cent soixante ; DERUSH_PORTE_PROFIL=essentiel fait de même)
//   node outils/derush-mcp.mjs --verifier (dit si Dérush répond, pour la personne)
import fs from 'node:fs';
import http from 'node:http';
import readline from 'node:readline';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const lib = (m) => import(pathToFileURL(path.join(ICI, '..', 'lib', m)).href);
const {dossierSupport} = await lib('plateforme.mjs');
const {nomClient, profilSur} = await lib('porte-ia-outils.mjs');
const {chercherOutils, lireGuide} = await lib('guide-porte.mjs');
const {metaSansEtat, verifierVersion, sessionSansEtat, entetesSansEtat, reponseInitialisation, reponseStatique, habillerSansEtat, erreurRpc} = await lib('porte-ia-protocole.mjs');
const FICHIER = path.join(dossierSupport(), 'porte-ia.json');

const dire = (...a) => process.stderr.write(`[derush-mcp] ${a.join(' ')}\n`);
const ecrire = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const lirePorte = () => { try { return JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch { return null; } };

let session = null; // l'identifiant de session donné par Dérush
let protocole = null;
let initialisation = null; // le message initialize de l'app, pour le rejouer quand Dérush s'ouvre (ou se relance)
let nomIA = process.env.DERUSH_PORTE_IA || null; // le nom montré sur le curseur de l'IA
// une IA lancée par Dérush lui-même pour une demande (il donne son nom au pont) : elle monte dans le projet ouvert, et
// n'a pas le droit aux outils du montage à distance (changer de projet, se relancer, s'arrêter)
const INTERNE = !!process.env.DERUSH_PORTE_IA;
// le profil d'outils : « essentiel » donne à un agent autonome une liste courte (les autres outils restent appelables
// par utiliser_outil). Dit par l'option --profil ou par DERUSH_PORTE_PROFIL ; sans rien, tout le catalogue, comme avant.
const optionProfil = process.argv.indexOf('--profil');
const PROFIL = profilSur(optionProfil >= 0 ? process.argv[optionProfil + 1] : process.env.DERUSH_PORTE_PROFIL);
// ce que l'app a annoncé savoir faire (une vue à côté d'une réponse…), gardé pour répondre seul quand Dérush est fermé
const locale = {interne: INTERNE, profil: PROFIL, nomImpose: process.env.DERUSH_PORTE_IA || null};

// Combien de temps le pont attend la réponse de Dérush à une demande (DERUSH_PONT_REPONSE_MS : pour les essais).
const REPONSE_MS = Number(process.env.DERUSH_PONT_REPONSE_MS) || 300000;
/** Envoie un message à Dérush ; rend {code, corps, entetes} ou lève une erreur « fermé ». */
function poster(msg, porte) {
  return new Promise((ok, ko) => {
    const corps = JSON.stringify(msg);
    const req = http.request({
      // une connexion neuve par demande (agent: false) : une connexion gardée, que Dérush venait de fermer de son côté
      // (après un refus, ou au bout de quelques secondes de repos), rendait une erreur prise pour « Dérush fermé »
      host: '127.0.0.1', port: porte.port, path: '/mcp', method: 'POST', agent: false,
      headers: {
        'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'Content-Length': Buffer.byteLength(corps),
        Authorization: `Bearer ${porte.cle}`,
        // une demande sans état (2026-07-28) redit dans ses en-têtes sa version, sa méthode et ce qu'elle nomme, et n'a pas de session
        ...(metaSansEtat(msg) ? entetesSansEtat(msg, metaSansEtat(msg)) : {...(session ? {'Mcp-Session-Id': session} : {}), ...(protocole ? {'MCP-Protocol-Version': protocole} : {})}),
        ...(nomIA ? {'x-derush-ia': nomIA} : {}), ...(INTERNE ? {'x-derush-interne': '1'} : {}), ...(PROFIL !== 'complet' ? {'x-derush-profil': PROFIL} : {}),
      },
    }, (res) => {
      let b = '';
      res.setEncoding('utf8');
      res.on('data', (x) => { b += x; });
      res.on('end', () => ok({code: res.statusCode, corps: b, entetes: res.headers}));
    });
    // Dérush qui travaille encore n'est pas un Dérush fermé : le pont ne le relance pas (une seconde fenêtre s'ouvrait
    // par-dessus celle de la personne) et ne dit pas « rien n'a été changé » d'un travail qui continue.
    req.on('error', (e) => ko(e?.tropLong ? e : Object.assign(new Error('fermé'), {ferme: true, cause: e})));
    req.setTimeout(REPONSE_MS, () => req.destroy(Object.assign(new Error('il travaille encore à cette demande après plusieurs minutes, et elle continue de son côté. Fais le point (faire_le_point) avant de la relancer.'), {tropLong: true})));
    req.end(corps);
  });
}

/** Le message passe à Dérush ; null si Dérush est fermé. */
async function versDerush(msg, {rejouer = true} = {}) {
  const porte = lirePorte();
  if (!porte?.port || !porte?.cle) return null;
  let r;
  try { r = await poster(msg, porte); } catch (e) { if (e.ferme) return null; throw e; }
  if (r.entetes['mcp-session-id'] && !metaSansEtat(msg)) session = String(r.entetes['mcp-session-id']);
  if (r.code === 202) return {vide: true};
  // Dérush relancé avec une autre clé (dossier de Dérush refait) : on relit le fichier une fois
  if (r.code === 401 && rejouer) return versDerush(msg, {rejouer: false});
  let j = null;
  try { j = JSON.parse(r.corps); } catch { /* pas du JSON */ }
  if (!j) throw new Error(`Dérush a répondu ${r.code}.`);
  return {json: j};
}

/** Dérush vient de s'ouvrir (ou de se relancer) : on lui rejoue l'initialisation de l'app. */
async function initialiserDerush() {
  if (!initialisation) return false;
  session = null;
  const r = await versDerush({...initialisation, id: `pont-${Date.now()}`});
  if (!r) return false;
  await versDerush({jsonrpc: '2.0', method: 'notifications/initialized'}).catch(() => {});
  return true;
}

const FERME = 'Dérush n’est pas ouvert sur cet ordinateur : ouvre Dérush (et le projet à monter), puis recommence. Rien n’a été changé.';

// ——— 12.2 : le montage à distance. Dérush fermé, l'appel d'un outil l'ouvre (comme la personne le ferait), puis passe ———
// porte-ia.json garde de quoi le relancer : son dossier (app), son Node et son dernier port. Le lancement passe par
// derush.mjs, qui ouvre sa fenêtre (l'app Mac quand elle est installée). DERUSH_PONT_SANS_OUVRIR=1 : jamais (essais).
const OUVERTURE_MS = Number(process.env.DERUSH_PONT_OUVERTURE_MS) || 60000;
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
/**
 * L'environnement de Dérush lancé par le pont : celui de l'app d'IA, sans ce qui la regarde elle (une session de Claude
 * Code, son compte, ses clés) : l'IA que Dérush lancera ensuite s'y croirait dans une session imbriquée, ou sur un autre compte.
 */
function envLancement(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CLAUDE|ANTHROPIC|CODEX|OPENAI|MCP_|DERUSH_PORTE_IA$|DERUSH_PONT_)/i.test(k)));
}
/** Ce que le pont lance pour ouvrir Dérush : {cmd, args, cwd} ou null (pas de quoi le relancer). */
function commandeOuverture(porte) {
  if (!porte?.app || !porte?.node) return null;
  const script = path.join(porte.app, 'derush.mjs');
  if (!fs.existsSync(script) || !fs.existsSync(porte.node)) return null;
  return {cmd: porte.node, args: [script, ...(Number(porte.port) > 0 ? ['--port', String(porte.port)] : [])], cwd: porte.app};
}
let ouverture = null; // un lancement en cours, partagé par les appels qui arrivent en même temps
/** Ouvre Dérush s'il est fermé ; rend true quand sa porte répond. */
async function ouvrirDerush() {
  if (process.env.DERUSH_PONT_SANS_OUVRIR === '1') return false;
  if (ouverture) return ouverture;
  const avant = lirePorte();
  const c = commandeOuverture(avant);
  if (!c) return false;
  ouverture = (async () => {
    dire('Dérush est fermé : le pont l’ouvre pour l’IA.');
    try {
      const enfant = spawn(c.cmd, c.args, {cwd: c.cwd, detached: true, stdio: 'ignore', windowsHide: true, env: envLancement()});
      enfant.on('error', (e) => dire('lancement impossible :', e.message));
      enfant.unref();
    } catch (e) { dire('lancement impossible :', e.message); return false; }
    const fin = Date.now() + OUVERTURE_MS;
    while (Date.now() < fin) {
      await dormir(400);
      const p = lirePorte();
      // la porte est rouverte quand Dérush a réécrit son fichier (un autre lancement, une autre heure) et qu'il répond
      if (!p?.port || p.le === avant?.le) continue;
      const r = await versDerush({jsonrpc: '2.0', id: `pont-ouvert-${Date.now()}`, method: 'ping'}).catch(() => null);
      if (r?.json) return true;
    }
    dire('Dérush ne s’est pas ouvert à temps.');
    return false;
  })().finally(() => { ouverture = null; });
  return ouverture;
}
let derushVu = false; // l'initialisation a-t-elle été faite par Dérush lui-même ?
let sessionLocale = null; // ce que l'app a annoncé (version, vues), quand le pont répond seul

async function traiter(msg) {
  const id = msg?.id;
  const requete = typeof msg?.method === 'string' && id !== undefined && id !== null;
  // une demande sans état (2026-07-28) : rien à rejouer, rien à garder ; son « _meta » dit tout à chaque fois
  const meta = metaSansEtat(msg);
  if (meta) nomIA = process.env.DERUSH_PORTE_IA || nomClient(meta.client);
  if (msg?.method === 'initialize' && !meta) {
    initialisation = msg;
    // ce que l'app annonce (sa version, son nom, si elle sait afficher une vue) est retenu ici aussi : Dérush peut se
    // fermer plus tard, et le pont répondra seul avec les mêmes réglages
    sessionLocale = {...locale};
    reponseInitialisation(msg.params, sessionLocale);
    protocole = sessionLocale.protocole;
    nomIA = process.env.DERUSH_PORTE_IA || nomClient(msg.params?.clientInfo);
  }
  let r = null;
  try {
    // une session faite pendant que Dérush était fermé : il s'est ouvert depuis, on l'initialise d'abord
    if (initialisation && !derushVu && msg?.method !== 'initialize' && !meta) derushVu = await initialiserDerush();
    r = await versDerush(msg);
    if (r && msg?.method === 'initialize' && !meta) derushVu = true;
    if (!r) derushVu = false;
  } catch (e) {
    dire('erreur :', e.message);
    if (requete) ecrire({jsonrpc: '2.0', id, error: {code: -32603, message: `Dérush n’a pas pu répondre : ${e.message}`}});
    return;
  }
  // un refus de la porte elle-même (demande trop grande, clé refusée) revient sans numéro : le pont lui rend celui de
  // la demande, sinon l'app d'IA attend la réponse à son appel jusqu'au bout de sa patience
  if (r?.json) return ecrire(requete && r.json.id === null && r.json.error ? {...r.json, id} : r.json);
  if (r?.vide || !requete) return;
  // Dérush est fermé. La session de cette demande : celle de l'annonce (une app d'avant), ou son « _meta » (sans état).
  let ici;
  try {
    if (meta) verifierVersion(meta.version);
    ici = meta ? sessionSansEtat(meta, locale) : (sessionLocale ??= {...locale, protocole});
  } catch (e) { return ecrire({jsonrpc: '2.0', id, error: erreurRpc(e)}); }
  const rendre = (resultat) => ecrire({jsonrpc: '2.0', id, result: meta ? habillerSansEtat(msg.method, resultat, ici) : resultat});
  // le guide et la recherche d'outils se lisent sans Dérush
  if (msg.method === 'tools/call' && ['chercher_outils', 'lire_guide_derush'].includes(msg.params?.name)) {
    const contenu = msg.params.name === 'lire_guide_derush' ? lireGuide() : JSON.stringify({outils: chercherOutils(msg.params.arguments, INTERNE)});
    return rendre({content: [{type: 'text', text: contenu}]});
  }
  // un outil appelé pendant que Dérush est fermé : le pont l'ouvre, lui rejoue l'initialisation, puis lui passe l'appel
  if (msg.method === 'tools/call' && await ouvrirDerush()) {
    try {
      session = null;
      derushVu = await initialiserDerush();
      const r2 = await versDerush(msg);
      if (r2?.json) return ecrire(r2.json);
    } catch (e) { dire('erreur :', e.message); }
  }
  // Dérush est fermé : le pont répond lui-même, avec les mêmes mots que Dérush (lib/porte-ia-protocole.mjs)
  try {
    if (msg.method === 'initialize' && !meta) return rendre(reponseInitialisation(msg.params, sessionLocale));
    const statique = reponseStatique(msg.method, msg.params, ici);
    if (statique !== undefined) return rendre(statique);
  } catch (e) { return ecrire({jsonrpc: '2.0', id, error: erreurRpc(e)}); }
  if (msg.method === 'tools/call') return rendre({content: [{type: 'text', text: FERME}], isError: true});
  return ecrire({jsonrpc: '2.0', id, error: {code: -32601, message: `Méthode inconnue : ${String(msg.method).slice(0, 80)}`}});
}

if(process.argv.includes('--profils')) {
  const {profilsConnecteurs}=await lib('porte-apps.mjs');
  process.stdout.write(JSON.stringify(profilsConnecteurs(),null,2)+'\n');
} else if (process.argv.includes('--catalogue') || process.argv.includes('--guide')) {
  const contenu = process.argv.includes('--guide') ? lireGuide() : JSON.stringify(chercherOutils({details:true}, INTERNE), null, 2);
  process.stdout.write(contenu + '\n');
} else if (process.argv.includes('--verifier')) {
  const porte = lirePorte();
  if (!porte) { console.log(`Dérush n’a pas encore ouvert sa porte (${FICHIER} manque) : ouvre Dérush une fois.`); process.exit(1); }
  const r = await versDerush({jsonrpc: '2.0', id: 1, method: 'ping'}).catch(() => null);
  console.log(r?.json ? `Dérush répond (port ${porte.port}).` : 'Dérush est fermé pour l’instant : la porte s’ouvrira avec lui.');
  process.exit(r?.json ? 0 : 2);
} else {
const lignes = readline.createInterface({input: process.stdin, crlfDelay: Infinity});
const enCours = new Set();
// Un message que le pont lui-même ne sait pas traiter reçoit une erreur, et le pont reste debout pour les suivants :
// sans cela, une seule erreur ici arrêtait le pont, et l'app d'IA perdait Dérush jusqu'à son redémarrage.
const sansTomber = (msg) => traiter(msg).catch((e) => {
  dire('erreur :', e.message);
  if (typeof msg?.method === 'string' && msg.id !== undefined && msg.id !== null) ecrire({jsonrpc: '2.0', id: msg.id, error: {code: -32603, message: `Le pont de Dérush n’a pas pu répondre : ${e.message}`}});
});
lignes.on('line', (l) => {
  const t = l.trim();
  if (!t) return;
  let msg;
  try { msg = JSON.parse(t); } catch { return ecrire({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'JSON illisible.'}}); }
  // un lot de messages (ancien protocole) : chacun à son tour, réponses ensemble
  const p = Array.isArray(msg) ? Promise.all(msg.map(sansTomber)) : sansTomber(msg);
  enCours.add(p);
  p.finally(() => enCours.delete(p));
});
lignes.on('close', async () => {
  await Promise.allSettled([...enCours]);
  process.exit(0);
});
}
