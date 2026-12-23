// Avec Chrome et Node 22. Une vraie première ouverture, sans compte ni navigation vers un partenaire.
import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as attendre} from 'node:timers/promises';
import {promisify} from 'node:util';

const depot = fileURLToPath(new URL('../', import.meta.url));
const liens = JSON.parse(fs.readFileSync(path.join(depot, 'asso.json'), 'utf8')).liensAffilies;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'dr-accueil-'));
const env = {...process.env,
  DERUSH_SUPPORT: path.join(dossier, 'support'), DERUSH_BIBLIOTHEQUE: path.join(dossier, 'projets'),
  DERUSH_DRIVE: path.join(dossier, 'drive'), DERUSH_SONS: path.join(dossier, 'sons'),
  DERUSH_CODEX: 'sans-codex-ici', DERUSH_CLAUDE: 'sans-claude-ici', DERUSH_AGY: 'sans-agy-ici',
  // (TEMP et TMP aussi : Windows ne lit pas TMPDIR, et le serveur d'essai faisait son ménage dans le vrai dossier temporaire)
  DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1', TMPDIR: dossier, TEMP: dossier, TMP: dossier, HOME: dossier, USERPROFILE: dossier,
  APPDATA: path.join(dossier, 'app'), LOCALAPPDATA: path.join(dossier, 'local'),
};
for (const nom of Object.keys(env)) if (/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(nom)) delete env[nom];

const accueil = '!!document.querySelector("#voile:not(.cache) .accueil [data-ac=fini]")';
// Vérifier l'adresse demandée par chaque bouton sans jamais la transmettre au navigateur du système.
const ouvrirEnLocal = `(() => {
  const origine = window.fetch;
  window.ouvertures = [];
  window.fetch = (url, options) => {
    if (new URL(url, location.href).pathname !== '/api/lien') return origine(url, options);
    window.ouvertures.push(JSON.parse(options.body).url);
    return Promise.resolve(Response.json({ok: true}));
  };
  window.verifierInscription = (selecteur, partenaire, site) => {
    const zone = document.querySelector(selecteur);
    const boutons = [...zone.querySelectorAll('button[data-lien]')];
    const attendus = partenaire ? [partenaire, site] : [site];
    const mention = zone.querySelector('.service-inscription strong');
    if (boutons.length !== attendus.length || !!mention !== !!partenaire || window.ouvertures.length) return false;
    if (partenaire && (!mention.innerText.includes('Lien affilié') || !zone.innerText.includes('commission') ||
        !(mention.compareDocumentPosition(boutons[0]) & Node.DOCUMENT_POSITION_FOLLOWING) ||
        !boutons[1].innerText.includes('Continuer sans affiliation'))) return false;
    for (const b of boutons) b.click();
    return JSON.stringify(window.ouvertures.splice(0)) === JSON.stringify(attendus);
  };
})()`;
const verifierTreg = selecteur => `window.verifierInscription(${JSON.stringify(selecteur)}, ${JSON.stringify(liens.treg)}, 'https://treg.to')`;
const etapes = [
  {jusqua: '!!document.querySelector("[data-tuto=passer]")'}, {attendre: 500},
  // L'animation de sortie du tutoriel est encore là quand la mise en route prend le relais.
  {clic: '[data-tuto=passer]'}, {jusqua: accueil}, {attendre: 500},
  {js: ouvrirEnLocal},
  {js: `(() => {
    const f = document.querySelector('#feuille');
    const essai = f.querySelector('[data-ac=fini]');
    return f.querySelectorAll('[data-service=ia] [data-lien]').length === 3 &&
      window.verifierInscription('[data-service=elevenlabs]', ${JSON.stringify(liens.elevenlabs)}, 'https://elevenlabs.io/fr') &&
      ${verifierTreg('[data-service=treg]')} &&
      /sans compte/.test(essai.innerText) && essai.getBoundingClientRect().bottom <= innerHeight;
  })()`, dire: 'Services et choix'},
  {clic: '[data-ac=fini]'}, {attendre: 800},
  {js: 'location.reload()'}, {attendre: 800}, {jusqua: '!!document.querySelector("[data-b=accueil]")'}, {attendre: 2000},
  {js: `!(${accueil}) && !document.querySelector(".tuto")`, dire: 'Choix conservé'},
  {js: 'document.querySelector("[data-b=accueil]").click()'}, {jusqua: accueil},
  {js: ouvrirEnLocal},
  {clic: '[data-service=ia] [data-ac=connexions]'}, {jusqua: '!!document.querySelector(".connexions [data-guide-treg]")'},
  {js: verifierTreg('.connexions .cx-carte:has([data-guide-treg])'), dire: 'Inscription dans Connexions'},
  {clic: '.connexions [data-guide-treg]'}, {jusqua: '!!document.querySelector(".tg [data-tg=ouvrir]")'},
  {js: liens.treg ? verifierTreg('.tg-inscription') : '!document.querySelector(".tg [data-lien]")', dire: 'Inscription dans le guide'},
  {js: `(() => {
    document.querySelector('.tg [data-tg=ouvrir]').click();
    return window.ouvertures.length === 1 && window.ouvertures[0] === 'https://treg.to' &&
      document.querySelector('#tg-cle').value === '';
  })()`, dire: 'Compte existant'},
];

let app;
try {
  for (const chemin of [env.DERUSH_SUPPORT, env.DERUSH_BIBLIOTHEQUE, env.APPDATA, env.LOCALAPPDATA]) fs.mkdirSync(chemin);
  const fichier = path.join(dossier, 'gestes.json');
  fs.writeFileSync(fichier, JSON.stringify(etapes));
  const libre = net.createServer().listen(0, '127.0.0.1');
  await once(libre, 'listening');
  const port = libre.address().port;
  await new Promise((ok) => libre.close(ok));
  const url = `http://127.0.0.1:${port}/`;
  app = spawn(process.execPath, ['derush.mjs', '--port', String(port), '--sans-navigateur'],
    {env, cwd: depot, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true});
  let sortie = '';
  app.stdout.setEncoding('utf8').on('data', (texte) => { sortie += texte; });
  for (let i = 0; i < 200 && app.exitCode == null && !sortie.includes(url); i++) await attendre(100);
  assert.ok(sortie.includes(url), 'La bibliothèque isolée doit démarrer sur le port choisi');
  const navigateur = {...env};
  for (const nom of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) {
    if (process.env[nom]) navigateur[nom] = process.env[nom];
    else delete navigateur[nom];
  }
  const {stdout} = await promisify(execFile)(process.execPath, ['outils/essai-interface.mjs', url, fichier, '1280', '920'],
    {env: navigateur, cwd: depot, windowsHide: true, timeout: 75000});
  assert.doesNotMatch(stdout, /jamais vrai|introuvable|ERREURS DE LA PAGE/);
  assert.match(stdout, /Services et choix : true/);
  assert.match(stdout, /Choix conservé : true/);
  assert.match(stdout, /Inscription dans Connexions : true/);
  assert.match(stdout, /Inscription dans le guide : true/);
  assert.match(stdout, /Compte existant : true/);
  console.log('✓ Tutoriel, inscriptions, accès direct et comptes existants, essai sans compte, Connexions et guide Treg.');
} finally {
  if (app?.pid && app.exitCode == null && !app.signalCode) {
    const fin = once(app, 'close');
    app.kill();
    await fin;
  }
  fs.rmSync(dossier, {recursive: true, force: true, maxRetries: 5, retryDelay: 250});
}
