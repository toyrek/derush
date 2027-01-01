// Dérush — essai de l'interface sans fenêtre (pour qui modifie Dérush) : pilote Chrome par son protocole de débogage.
//
// 1. Lance un serveur d'essai sur une copie de projet, sans toucher à la vraie installation :
//      DERUSH_SUPPORT=<support d'essai> DERUSH_BIBLIOTHEQUE=<bibliothèque d'essai> DERUSH_SANS_NAVIGATEUR=1 DERUSH_SANS_MAJ=1 \
//        DERUSH_CLAUDE=sans DERUSH_CODEX=sans DERUSH_AGY=sans node derush.mjs <projet> --port 4334
//    (recents.json et la clé de la fenêtre se rangent dans le support d'essai, jamais dans le vrai dossier de Dérush ; les
//    trois commandes d'IA nommées, absentes, gardent celles de l'ordinateur hors de l'essai)
// 2. node outils/essai-interface.mjs "http://127.0.0.1:4334/?c=<clé>" etapes.json [largeur] [hauteur]
//    La page (et son jeton) n'est donnée qu'à l'adresse qui porte la clé de la fenêtre : le serveur l'écrit en démarrant
//    (« Adresse de la fenêtre : … »), et la clé est rangée dans <support d'essai>/cle-fenetre. Sans « ?c=… » dans
//    l'adresse, la clé est lue là si DERUSH_SUPPORT est donné à cette commande aussi.
//
// etapes.json est une liste d'étapes :
//   {"js": "expression", "dire": "nom"}   évalue du JavaScript dans la page (et affiche le résultat si « dire »)
//   {"clic": "sélecteur CSS"}             clique au milieu de l'élément (il est d'abord amené à l'écran)
//   {"touche": "Backspace"}               appuie sur une touche
//   {"glisser": {"de": "expression {x, y}", "vers": "expression {x, y}", "pas": 12, "maj": false}}
//                                         un vrai glissé de souris (bouton enfoncé), en petits pas : bords de panneaux, lasso…
//   {"attendre": 500}                     attend (millisecondes)
//   {"jusqua": "expression", "max": 15000} attend que l'expression soit vraie
//   {"capture": "chemin.png"}             capture la fenêtre (ou .jpg pour la documentation)
// DERUSH_ESSAI_ECHELLE=2 prend des captures deux fois plus fines (pour la documentation).
// DERUSH_CHROME=<programme> : le Chrome à lancer (sous Windows ou Linux, ou un autre que celui du Mac).
// La page expose window.derush : aller(t), lire(), pause(), temps(), ajouterEffet(modele, t), selectionner(id), projet(), style().
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {portLibreIci} from '../lib/outils.mjs';

const [adresse, fichierEtapes, largeur = '1480', hauteur = '920'] = process.argv.slice(2);
// l'adresse, écrite comme Chrome l'écrira (pour retrouver la page), avec la clé de la fenêtre si elle n'y est pas
const url = (() => {
  const u = new URL(adresse);
  if (!u.searchParams.has('c') && process.env.DERUSH_SUPPORT) {
    try {
      const c = fs.readFileSync(path.join(process.env.DERUSH_SUPPORT, 'cle-fenetre'), 'utf8').trim();
      if (/^[a-f0-9]{48}$/.test(c)) u.searchParams.set('c', c);
    } catch { /* pas de clé : l'adresse telle quelle */ }
  }
  return u.href;
})();
if (!new URL(url).searchParams.has('c')) console.log('⚠️ l’adresse ne porte pas la clé de la fenêtre (« ?c=… ») : Dérush refusera la page (voir l’en-tête de ce fichier)');
const etapes = JSON.parse(fs.readFileSync(fichierEtapes, 'utf8'));
const ICI = process.env.TMPDIR || os.tmpdir();
// le Chrome donné, sinon celui du Mac, de Windows ou de Linux, là où il s'installe d'habitude
const CHROME = process.env.DERUSH_CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((c) => fs.existsSync(c));
if (!CHROME) { console.error('Chrome introuvable : DERUSH_CHROME=<programme> pour en donner un.'); process.exit(1); }
// Deux contrôles simultanés doivent rejoindre chacun leur propre navigateur.
const PORT = await portLibreIci();
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const chrome = spawn(CHROME, [
  '--headless=new', '--hide-scrollbars', `--user-data-dir=${path.join(ICI, 'derush-essai-chrome')}`, `--force-device-scale-factor=${Number(process.env.DERUSH_ESSAI_ECHELLE) || 1}`, `--window-size=${largeur},${hauteur}`,
  // un faux micro et une fausse caméra, acceptés sans question : pour essayer « Enregistrer » sans matériel
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${PORT}`, url,
], {stdio: 'ignore'});
try {
  let ws;
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      ws = pages.find((x) => x.type === 'page' && x.url.startsWith(url))?.webSocketDebuggerUrl;
    } catch {}
    if (!ws) await attendre(250);
  }
  if (!ws) throw new Error('Chrome ne répond pas');
  const sock = new WebSocket(ws);
  await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
  let n = 0;
  const attente = new Map();
  const erreurs = [];
  sock.onmessage = (m) => {
    const j = JSON.parse(m.data);
    if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
    if (j.method === 'Runtime.exceptionThrown') erreurs.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
    if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreurs.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) => new Promise((ok, ko) => {
    const id = ++n;
    attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result)));
    sock.send(JSON.stringify({id, method, params}));
  });
  await cdp('Runtime.enable');
  // Les petites fenêtres de Chrome gardent une largeur minimale. Pour les essais
  // du studio invité, émule la surface tactile aux dimensions vraiment demandées.
  if (process.env.DERUSH_ESSAI_TACTILE === '1') {
    await cdp('Emulation.setDeviceMetricsOverride', {width: Number(largeur), height: Number(hauteur), deviceScaleFactor: 1, mobile: true});
  }
  const evaluer = async (expr) => {
    const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  for (const e of etapes) {
    if (e.js) { const v = await evaluer(e.js); if (e.dire) console.log(`${e.dire} :`, typeof v === 'string' ? v : JSON.stringify(v)); }
    if (e.attendre) await attendre(e.attendre);
    if (e.jusqua) {
      const t0 = Date.now();
      let ok = false;
      while (Date.now() - t0 < (e.max ?? 15000)) { if (await evaluer(e.jusqua)) { ok = true; break; } await attendre(200); }
      if (!ok) console.log(`⚠️ jamais vrai : ${e.jusqua}`);
    }
    if (e.clicJs) {
      const r = await evaluer(e.clicJs);
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', {type, x: r.x, y: r.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1});
    }
    if (e.clic) {
      const r = await evaluer(`(() => { const el = document.querySelector(${JSON.stringify(e.clic)}); if (!el) return null; el.scrollIntoView({block: 'center'}); const b = el.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2}; })()`);
      if (!r) { console.log(`⚠️ introuvable : ${e.clic}`); continue; }
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', {type, x: r.x, y: r.y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1});
    }
    if (e.glisser) {
      const de = await evaluer(e.glisser.de);
      const vers = await evaluer(e.glisser.vers);
      if (!de || !vers) { console.log('⚠️ glissé : départ ou arrivée introuvable'); continue; }
      const n = e.glisser.pas ?? 12;
      const mod = e.glisser.maj ? 8 : 0;
      await cdp('Input.dispatchMouseEvent', {type: 'mouseMoved', x: de.x, y: de.y, modifiers: mod});
      await cdp('Input.dispatchMouseEvent', {type: 'mousePressed', x: de.x, y: de.y, button: 'left', buttons: 1, clickCount: 1, modifiers: mod});
      for (let k = 1; k <= n; k++) {
        await cdp('Input.dispatchMouseEvent', {type: 'mouseMoved', x: de.x + ((vers.x - de.x) * k) / n, y: de.y + ((vers.y - de.y) * k) / n, button: 'left', buttons: 1, modifiers: mod});
        await new Promise((r) => setTimeout(r, 16));
      }
      await cdp('Input.dispatchMouseEvent', {type: 'mouseReleased', x: vers.x, y: vers.y, button: 'left', buttons: 0, clickCount: 1, modifiers: mod});
    }
    if (e.touche) for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {type, key: e.touche === 'Space' ? ' ' : e.touche, code: e.touche, windowsVirtualKeyCode: e.touche === 'Space' ? 32 : 0});
    if (e.capture) {
      const {data} = await cdp('Page.captureScreenshot', /\.jpe?g$/i.test(e.capture) ? {format: 'jpeg', quality: 94} : {format: 'png'});
      fs.writeFileSync(e.capture, Buffer.from(data, 'base64'));
    }
  }
  if (erreurs.length) console.log('ERREURS DE LA PAGE :\n' + [...new Set(erreurs)].slice(0, 12).join('\n'));
  else console.log('aucune erreur dans la page');
  // Selon Chrome, le navigateur peut se fermer avant d’envoyer sa dernière réponse.
  try { await Promise.race([cdp('Browser.close'),attendre(2500)]); } catch { /* déjà fermé */ }
  sock.close();
} finally {
  await attendre(400);
  if (chrome.exitCode == null) chrome.kill();
}
