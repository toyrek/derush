#!/usr/bin/env node
// Dérush — le lanceur de l'extension de l'app Claude (Derush.mcpb, fabriquée par outils/distribution/extension-claude.mjs).
// L'app Claude lance ce fichier avec son propre Node. Il ne monte rien : il trouve Dérush sur cet ordinateur (son dossier,
// puis porte-ia.json, où Dérush note à chaque ouverture où il est installé et avec quel Node) et lance le pont de CETTE
// installation (outils/derush-mcp.mjs), qui parle à Dérush. L'extension n'a donc pas à changer quand Dérush se met à jour.
// Dérush absent (pas installé, ou jamais ouvert) : le lanceur répond lui-même en MCP, avec un seul outil qui dit comment
// l'installer ; dès que Dérush est là, il passe la main au pont sans que l'app Claude ait à redémarrer.
// Ce fichier vit seul dans l'extension : il ne peut rien prendre à lib/ (d'où « process.platform » ici, que le reste du
// code laisse à lib/plateforme.mjs), reste en CommonJS et n'emploie que Node.
// Rien d'autre que du JSON ne sort sur la sortie standard ; les messages vont sur la sortie d'erreur.
// Dérush est un logiciel libre (GPL-3.0, le fichier LICENSE de l'extension) : https://github.com/toyrek/derush
//   DERUSH_EXT_LISTE_COURTE=false   tous les outils (par défaut : la liste courte, « --profil essentiel » du pont)
//   DERUSH_SUPPORT=<dossier>        un autre dossier de Dérush (les essais)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const TELECHARGER = 'https://github.com/toyrek/derush/releases/latest';
const SITE = 'https://www.yabai.fr/labo-ia/derush';
// les versions du protocole que le lanceur parle quand il répond seul (celles qui s'annoncent par « initialize »)
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const dire = (...a) => process.stderr.write(`[derush] ${a.join(' ')}\n`);
const ecrire = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
const estFichier = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

/** Le dossier de Dérush sur cet ordinateur : le même calcul que dossierSupport (lib/plateforme.mjs). */
function dossierDerush(env = process.env, systeme = process.platform, maison = os.homedir()) {
  if (env.DERUSH_SUPPORT) return env.DERUSH_SUPPORT;
  const p = systeme === 'win32' ? path.win32 : path.posix;
  if (systeme === 'darwin') return p.join(maison, 'Library', 'Application Support', 'Dérush');
  if (systeme === 'win32') return p.join(env.APPDATA || p.join(maison, 'AppData', 'Roaming'), 'Dérush');
  return p.join(env.XDG_DATA_HOME || p.join(maison, '.local', 'share'), 'derush');
}

/**
 * De quoi lancer le pont de l'installation : {node, pont, dossier}, ou null (Dérush absent, ou jamais ouvert).
 * porte-ia.json est écrit par Dérush dans son propre dossier, à chaque ouverture : « app » dit où il est installé,
 * « node » avec quel Node il tourne.
 */
function trouverPont(env = process.env) {
  const dossier = dossierDerush(env);
  let porte = null;
  try { porte = JSON.parse(fs.readFileSync(path.join(dossier, 'porte-ia.json'), 'utf8').replace(/^\uFEFF/, '')); } catch { return null; }
  if (!porte || typeof porte.app !== 'string' || !path.isAbsolute(porte.app)) return null;
  const pont = path.join(porte.app, 'outils', 'derush-mcp.mjs');
  if (!estFichier(pont)) return null;
  // le Node de Dérush ; s'il a disparu (une mise à jour en cours), celui qui fait tourner ce lanceur
  const node = typeof porte.node === 'string' && path.isAbsolute(porte.node) && estFichier(porte.node) ? porte.node : process.execPath;
  return {node, pont, dossier};
}

/** La liste d'outils courte est-elle voulue ? Oui par défaut ; la case de l'extension arrive en texte (« true », « false »). */
function listeCourte(env = process.env) {
  const v = String(env.DERUSH_EXT_LISTE_COURTE ?? '').trim().toLowerCase();
  return !['false', '0', 'non', 'no', 'off'].includes(v);
}
const argsPont = (p, env = process.env) => [p.pont, ...(listeCourte(env) ? ['--profil', 'essentiel'] : [])];
/** L'environnement du pont : celui de l'app, avec le dossier de Dérush trouvé ici, sans les réglages de l'extension. */
function envPont(p, env = process.env) {
  const e = Object.fromEntries(Object.entries(env).filter(([k]) => !/^DERUSH_EXT_/.test(k)));
  return {...e, DERUSH_SUPPORT: p.dossier};
}

// ——— Dérush absent : ce que le lanceur répond seul ———
const ABSENT = `Dérush n’est pas encore sur cet ordinateur, ou n’a jamais été ouvert. Dérush est un logiciel de montage vidéo libre et gratuit, qui s’installe sur l’ordinateur (macOS, Windows, Linux) : cette extension le pilote, elle ne monte rien seule. Dis à la personne de le télécharger sur ${TELECHARGER} (la page du logiciel : ${SITE}), de l’installer et de l’ouvrir une fois, puis recommence : Claude n’a pas besoin d’être relancé. Rien n’a été changé.`;
// Dérush est là, mais son pont ne se lance pas (son Node a bougé pendant une mise à jour) : il se répare en s'ouvrant
const PANNE = 'Dérush est sur cet ordinateur, mais son pont ne se lance pas. Dis à la personne d’ouvrir Dérush une fois (il réécrit alors ses réglages), puis de désactiver et réactiver l’extension Dérush dans Claude. Rien n’a été changé.';
const CONSIGNES_ABSENT = `Dérush est un logiciel de montage vidéo qui s’installe sur l’ordinateur. Il n’y est pas encore (ou n’a jamais été ouvert) : le seul outil disponible, faire_le_point, dit comment l’installer. Les outils de montage apparaissent dès que Dérush est installé et ouvert.`;
const OUTIL_ABSENT = {
  name: 'faire_le_point', title: 'Faire le point',
  description: 'Dit où en est Dérush sur cet ordinateur. Pour l’instant Dérush n’y est pas installé (ou n’a jamais été ouvert) : cet outil dit à la personne comment l’installer. Les outils de montage apparaissent ensuite.',
  inputSchema: {type: 'object', properties: {}},
  annotations: {title: 'Faire le point', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false},
};
function versionExtension() {
  try { return String(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')).version || '0.0.0'); } catch { return '0.0.0'; }
}

/**
 * La réponse du lanceur à un message, Dérush absent : un objet à écrire, ou null (une notification, rien à répondre).
 * `etat` retient l'annonce de l'app ({initialisation, initialise}), à rejouer au pont quand Dérush arrive ; `etat.texte`
 * remplace la phrase de l'outil (une panne du pont).
 */
function repondreAbsent(msg, etat = {}) {
  const id = msg && msg.id;
  const methode = msg && msg.method;
  if (methode === 'initialize') etat.initialisation = msg;
  if (methode === 'notifications/initialized') etat.initialise = true;
  if (typeof methode !== 'string' || id === undefined || id === null) return null;
  const rendre = (result) => ({jsonrpc: '2.0', id, result});
  const refuser = (code, message, data) => ({jsonrpc: '2.0', id, error: {code, message, ...(data ? {data} : {})}});
  // une demande qui dit sa version dans chaque message (2026-07-28) : le lanceur seul ne parle que les versions d'avant,
  // et le dit comme la norme le prévoit, pour que l'app s'annonce par « initialize »
  const version = msg.params && msg.params._meta && msg.params._meta[META_VERSION];
  if (typeof version === 'string' && methode !== 'initialize') {
    return refuser(-32022, `Dérush n’est pas encore installé sur cet ordinateur : son extension seule parle ${VERSIONS.join(', ')}, annoncées par « initialize ».`, {supported: VERSIONS, requested: version});
  }
  if (methode === 'initialize') {
    const demandee = msg.params && msg.params.protocolVersion;
    return rendre({
      protocolVersion: VERSIONS.includes(demandee) ? demandee : VERSIONS[0],
      // « listChanged » : quand Dérush arrive, le lanceur prévient l'app que les listes ont changé
      capabilities: {tools: {listChanged: true}, prompts: {listChanged: true}, resources: {listChanged: true}},
      serverInfo: {name: 'derush', title: 'Dérush', version: versionExtension()},
      instructions: CONSIGNES_ABSENT,
    });
  }
  if (methode === 'ping') return rendre({});
  if (methode === 'tools/list') return rendre({tools: [OUTIL_ABSENT]});
  if (methode === 'prompts/list') return rendre({prompts: []});
  if (methode === 'resources/list') return rendre({resources: []});
  if (methode === 'resources/templates/list') return rendre({resourceTemplates: []});
  if (methode === 'tools/call') return rendre({content: [{type: 'text', text: etat.texte || ABSENT}], isError: !!etat.texte || !(msg.params && msg.params.name === 'faire_le_point')});
  return refuser(-32601, `Méthode inconnue : ${String(methode).slice(0, 80)}`);
}

// ——— Dérush présent : le pont de l'installation, à qui l'app parle directement ———
function passerLaMain(p) {
  let parti = false;
  // le pont ne se lance pas (son Node a bougé, ou n'est plus un programme) : le lanceur répond lui-même plutôt que de
  // se taire. Selon le système, ce refus arrive tout de suite (Windows) ou un instant plus tard.
  const panne = (e) => { if (parti) return; parti = true; dire('le pont de Dérush ne se lance pas :', e.message); repondreSeul({panne: true}); };
  let enfant;
  try { enfant = spawn(p.node, argsPont(p), {stdio: 'inherit', windowsHide: true, env: envPont(p)}); } catch (e) { return panne(e); }
  enfant.on('error', panne);
  enfant.on('exit', (code, signal) => { if (!parti) { parti = true; process.exit(code ?? (signal ? 1 : 0)); } });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { try { enfant.kill(s); } catch { /* déjà fini */ } });
}

/**
 * Dérush absent : le lanceur lit les messages, répond seul, et passe la main au pont dès que Dérush est là.
 * `panne` : le pont existe mais ne se lance pas ; le lanceur le dit et ne réessaie pas à chaque message.
 */
function repondreSeul({panne = false} = {}) {
  const etat = panne ? {texte: PANNE} : {};
  let enPanne = panne;
  let reste = Buffer.alloc(0);
  let pont = null; // le pont lancé en cours de route : {enfant, pret, attente}
  let ferme = false; // l'app a fermé l'entrée
  const ligneAuPont = (ligne) => pont.enfant.stdin.write(Buffer.concat([ligne, Buffer.from('\n')]));
  const seul = (ligne) => {
    let msg;
    try { msg = JSON.parse(ligne.toString('utf8')); } catch { return ecrire({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'JSON illisible.'}}); }
    for (const m of Array.isArray(msg) ? msg : [msg]) {
      const r = repondreAbsent(m, etat);
      if (r) ecrire(r);
    }
  };
  /** Le pont n'a pas démarré : le lanceur le dit, et répond lui-même aux messages qui l'attendaient. */
  const pontEnPanne = (e, lignes) => {
    dire('le pont de Dérush ne se lance pas :', e.message);
    pont = null;
    enPanne = true;
    etat.texte = PANNE;
    for (const l of lignes) seul(l);
  };
  const basculer = (p, ligne) => {
    const moi = {enfant: null, pret: false, attente: [ligne]};
    try { moi.enfant = spawn(p.node, argsPont(p), {stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true, env: envPont(p)}); } catch (e) { return pontEnPanne(e, moi.attente); }
    pont = moi;
    dire('Dérush est arrivé : le lanceur passe la main à son pont.');
    moi.enfant.on('error', (e) => { if (moi.pret) process.exit(1); else pontEnPanne(e, moi.attente); });
    moi.enfant.on('exit', (code, signal) => { if (pont === moi) process.exit(code ?? (signal ? 1 : 0)); });
    moi.enfant.stdin.on('error', () => { /* le pont s'est fermé : « exit » termine */ });
    // l'annonce de l'app est rejouée au pont ; sa réponse ne repart pas vers l'app, qui en a déjà reçu une du lanceur
    let avaler = etat.initialisation ? etat.initialisation.id : undefined;
    let tampon = Buffer.alloc(0);
    moi.enfant.stdout.on('data', (bloc) => {
      if (avaler === undefined) return process.stdout.write(bloc);
      tampon = Buffer.concat([tampon, bloc]);
      let i;
      while (avaler !== undefined && (i = tampon.indexOf(10)) >= 0) {
        const l = tampon.subarray(0, i + 1);
        tampon = tampon.subarray(i + 1);
        let m = null;
        try { m = JSON.parse(l.toString('utf8')); } catch { /* pas du JSON : passe tel quel */ }
        if (m && m.id === avaler && m.method === undefined) {
          avaler = undefined;
          // les listes ne sont plus celles du lanceur seul : l'app est prévenue, elle les relit
          for (const quoi of ['tools', 'prompts', 'resources']) ecrire({jsonrpc: '2.0', method: `notifications/${quoi}/list_changed`});
        } else process.stdout.write(l);
      }
      if (avaler === undefined && tampon.length) { process.stdout.write(tampon); tampon = Buffer.alloc(0); }
    });
    // le pont a démarré : l'annonce de l'app d'abord, puis les messages gardés en l'attendant
    moi.enfant.on('spawn', () => {
      moi.pret = true;
      if (etat.initialisation) moi.enfant.stdin.write(`${JSON.stringify(etat.initialisation)}\n`);
      if (etat.initialisation && etat.initialise) moi.enfant.stdin.write(`${JSON.stringify({jsonrpc: '2.0', method: 'notifications/initialized'})}\n`);
      for (const l of moi.attente.splice(0)) ligneAuPont(l);
      if (ferme) moi.enfant.stdin.end();
    });
  };
  const traiter = (ligne) => {
    if (pont) return pont.pret ? void ligneAuPont(ligne) : void pont.attente.push(ligne);
    if (!ligne.toString('utf8').trim()) return;
    // Dérush a pu être installé et ouvert depuis le dernier message
    const p = enPanne ? null : trouverPont();
    if (p) return basculer(p, ligne);
    seul(ligne);
  };
  process.stdin.on('data', (bloc) => {
    reste = Buffer.concat([reste, bloc]);
    let i;
    while ((i = reste.indexOf(10)) >= 0) {
      const ligne = reste.subarray(0, i);
      reste = reste.subarray(i + 1);
      traiter(ligne);
    }
  });
  process.stdin.on('end', () => { ferme = true; if (!pont) process.exit(0); else if (pont.pret) pont.enfant.stdin.end(); });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { try { pont?.enfant.kill(s); } catch { /* déjà fini */ } process.exit(0); });
}

if (require.main === module) {
  const p = trouverPont();
  if (p) passerLaMain(p);
  else { dire('Dérush n’est pas encore sur cet ordinateur (ou n’a jamais été ouvert) : le lanceur répond seul.'); repondreSeul(); }
}
module.exports = {dossierDerush, trouverPont, listeCourte, argsPont, envPont, repondreAbsent, VERSIONS, ABSENT, PANNE};
