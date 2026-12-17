// Essai après installation dans une machine de construction propre. Aucune IA réelle, aucun projet existant.
// Arguments : dossier contenant « app » et « moteur » ; --lanceur teste aussi le démarrage natif ; sur Mac, avec
// --ouvrir, c’est macOS qui ouvre l’app (« open »), comme un double-clic dans Applications.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {setTimeout as attendre} from 'node:timers/promises';
import {WINDOWS, MAC, CIBLE, NOM_INSTALLATEUR, pathAvec} from '../../lib/plateforme.mjs';
import {VERSION} from '../../lib/commun.mjs';

const racine = path.resolve(process.argv[2]);
const natif = process.argv.includes('--lanceur');
const ouvert = natif && MAC && process.argv.includes('--ouvrir');
const app = path.join(racine, 'app');
const bin = path.join(racine, 'moteur', WINDOWS ? '' : 'bin');
const node = path.join(bin, WINDOWS ? 'node.exe' : 'node');
const uv = path.join(bin, WINDOWS ? 'uv.exe' : 'uv');
const npm = path.join(bin, WINDOWS ? 'node_modules/npm/bin/npm-cli.js' : '../lib/node_modules/npm/bin/npm-cli.js');
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'essai Dérush '));
const support = path.join(t, 'support');
const biblio = path.join(t, 'projets');
const profil = path.join(t, 'profil');
const pilote = path.join(t, 'pilote');
for (const d of [support, pilote, profil, path.join(profil, 'AppData/Local')]) fs.mkdirSync(d, {recursive: true});
const empreinte = JSON.parse(fs.readFileSync(path.join(app, 'distribution.json'), 'utf8'));
assert.equal(empreinte.version, VERSION);
assert.equal(empreinte.cible, MAC ? 'mac' : CIBLE);
if (process.env.GITHUB_SHA) assert.equal(empreinte.source, process.env.GITHUB_SHA);
for (const f of ['.git', '.env', '.env.local', '.codex-attachments', '.github']) assert.ok(!fs.existsSync(path.join(app, f)));
const site = http.createServer((req, res) => {
  if (req.url !== '/telechargements.json') { res.writeHead(404); res.end(); return; }
  res.end(JSON.stringify({version: '99.0.0', fichiers: [{nom: NOM_INSTALLATEUR[CIBLE], octets: 100, sha256: '0'.repeat(64)}],
    nouveautes: '**99.0.0 — Un exemple.** Une seule mise à jour.'}));
});
await new Promise(r => site.listen(0, '127.0.0.1', r));
const reglages = {
  HOME: profil, USERPROFILE: profil, DERUSH_SUPPORT: support, DERUSH_BIBLIOTHEQUE: biblio,
  DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1', DERUSH_DRIVE: path.join(t, 'drive'), DERUSH_SONS: path.join(t, 'sons'),
  DERUSH_CLAUDE: 'sans-claude', DERUSH_CODEX: 'sans-codex', DERUSH_AGY: 'sans-gemini', DERUSH_COQUE_PILOTE: pilote,
  DERUSH_MAJ_SOURCE: 'http://127.0.0.1:' + site.address().port,
};
const env = pathAvec([bin], {...process.env, ...reglages});
for (const k of Object.keys(env)) if (/TOKEN|PASSWORD|PRIVATE_KEY|OPENAI_|ELEVENLABS_|TREG_|ANTHROPIC_|DERUSH_FFMPEG|DERUSH_FFPROBE/i.test(k)) delete env[k];
if (WINDOWS) {
  env.LOCALAPPDATA = path.join(profil, 'AppData/Local');
  env.APPDATA = path.join(profil, 'AppData/Roaming');
  fs.mkdirSync(env.APPDATA, {recursive: true});
  env[Object.keys(env).find(k => k.toUpperCase() === 'PATH')] = [bin, env.SystemRoot, path.join(env.SystemRoot, 'System32'), path.join(env.SystemRoot, 'System32/WindowsPowerShell/v1.0')].join(path.delimiter);
}
env.npm_config_cache = path.join(t, 'npm');
env.UV_CACHE_DIR = path.join(t, 'cache-uv');
env.UV_PYTHON_INSTALL_DIR = path.join(t, 'python-uv');
env.UV_PYTHON_BIN_DIR = path.join(t, 'bin-uv');
env.UV_MANAGED_PYTHON = '1';
const run = (cmd, args) => execFileSync(cmd, args, {cwd: t, encoding: 'utf8', windowsHide: true, timeout: 60000, env}).trim();
const port = natif && WINDOWS ? 4321 : 24300 + Math.floor(Math.random() * 9000);
const url = 'http://127.0.0.1:' + port;
const cmd = ouvert ? '/usr/bin/open' : natif ? (MAC ? path.join(racine, '../MacOS/Derush') : WINDOWS ? path.join(racine, 'Derush.exe') : '/usr/bin/derush') : node;
const options = ['--port', String(port), '--sans-navigateur'];
// Ouverte par macOS, l’app ne reçoit pas l’environnement de cet essai : ses réglages lui sont donnés un par un.
// « open -W » rend la main quand l’app se ferme ; un refus de macOS (Gatekeeper) le fait échouer tout de suite.
const args = ouvert ? ['-n', '-g', '-W', ...Object.entries(reglages).flatMap(([k, v]) => ['--env', k + '=' + v]), path.resolve(racine, '../..'), '--args', ...options]
  : natif && WINDOWS ? [] : [...(natif ? [] : [path.join(app, 'derush.mjs')]), ...options];
let fils;
const jusqua = async (essayer, delai = 60000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const ok = await essayer();
    if (ok) return ok;
    await attendre(350);
  }
  throw new Error('Délai de vérification dépassé.');
};
try {
  assert.ok(!(await fetch(url + '/api/ping').catch(() => null)), 'Un autre serveur écoute déjà sur ce port.');
  const architecture = run(node, ['-p', 'process.arch']);
  if (CIBLE === 'windows-arm64') assert.equal(architecture, 'x64');
  if (WINDOWS) {
    // Le même installateur sert à tous les PC : il doit avoir posé le uv du processeur de celui-ci (en-tête du programme).
    const debut = Buffer.alloc(4096);
    const f = fs.openSync(uv, 'r');
    try { fs.readSync(f, debut, 0, debut.length, 0); } finally { fs.closeSync(f); }
    const processeur = debut.readUInt16LE(debut.readUInt32LE(0x3c) + 4);
    assert.equal(processeur, CIBLE === 'windows-arm64' ? 0xaa64 : 0x8664, 'Le uv installé ne correspond pas au processeur de ce PC.');
  }
  console.log(CIBLE, '· Node', run(node, ['--version']), architecture, '· npm', run(node, [npm, '--version']), '·', run(uv, ['--version']));
  fils = spawn(cmd, args, {cwd: t, env, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
  let erreurs = '';
  fils.stderr.on('data', b => { erreurs = (erreurs + b).slice(-600); });
  await jusqua(async () => {
    if (fils.exitCode != null) throw new Error('Démarrage interrompu ' + fils.exitCode + ' ' + erreurs.replace(/c=[a-f0-9]+/g, ''));
    return (await fetch(url + '/api/ping').catch(() => null))?.ok;
  });
  const cle = fs.readFileSync(path.join(support, 'cle-fenetre'), 'utf8').trim();
  const html = await (await fetch(url + '/?c=' + cle)).text();
  const jeton = /name="derush-jeton" content="([^"]+)"/.exec(html)?.[1];
  assert.ok(jeton);
  const api = async (route, corps) => {
    const r = await fetch(url + '/api/' + route, {method: corps ? 'POST' : 'GET', headers: {'x-derush-jeton': jeton, 'content-type': 'application/json'}, body: corps ? JSON.stringify(corps) : undefined});
    if (!r.ok) throw new Error(route + ' ' + r.status + ' ' + (await r.text()).slice(0, 170));
    return r.json();
  };
  if (MAC && natif) {
    const f = path.join(pilote, 'commande.json');
    fs.writeFileSync(f, JSON.stringify({id: 1, js: 'return document.title'}));
    const r = await jusqua(() => fs.existsSync(path.join(pilote,'reponse-1.json')));
    assert.ok(r && JSON.parse(fs.readFileSync(path.join(pilote,'reponse-1.json'))).fenetre.visible);
    console.log(ouvert ? 'App ouverte par macOS comme un double-clic : fenêtre WebKit visible et page chargée.' : 'Fenêtre WebKit visible et page chargée.');
    fs.writeFileSync(f, JSON.stringify({id: 2, fermer: true}));
  } else {
    const etat = await api('etat');
    assert.equal(etat.version, VERSION);
    assert.equal(etat.mode, 'bibliotheque');
    if (etat.preparation) {
      console.log('Préparation des outils vidéo sur demande.');
      await api('preparation', {});
      await jusqua(async () => {
        const {preparation} = await api('preparation');
        if (preparation?.erreur) throw new Error(preparation.erreur);
        return !preparation;
      }, 240000);
    }
    const m = await api('moteurs');
    assert.ok(m.outils?.installable);
    if (process.argv.includes('--outils')) {
      const {tache} = await api('moteurs/installer', {nom: 'outils'});
      await jusqua(async () => {
        const {file} = await api('file');
        const fin = file.recents.find(x => x.id === tache);
        if (fin?.etat === 'erreur') throw new Error(fin.erreur);
        return fin?.etat === 'fini';
      }, 240000);
      assert.equal((await api('moteurs')).outils.ok, true);
      console.log('Outils Python facultatifs installés depuis les réglages, avec le uv du paquet.');
    }
    const cx = await api('connexions');
    assert.deepEqual(await api('elevenlabs/etat'), cx.elevenlabs);
    assert.equal(cx.maj.clone, false);
    assert.deepEqual(cx.liensAffilies, JSON.parse(fs.readFileSync(path.join(app, 'asso.json'))).liensAffilies);
    await api('connexions/maj/verifier', {});
    const maj = await api('maj');
    assert.equal(maj.telechargement, 'https://github.com/toyrek/derush/releases/download/v99.0.0/' + NOM_INSTALLATEUR[CIBLE]);
    assert.equal(maj.peut_installer, false);
    console.log('Mise à jour vérifiée pour le bon système.');
    assert.ok((await api('projets', {titre: 'Caméra de démo', espace: 'moi'})).ok);
    const video = path.join(t, 'une mire.mp4');
    const installe = path.join(support, 'moteurs/ffmpeg');
    const ffmpeg = fs.existsSync(installe) ? path.join(installe, fs.readdirSync(installe).find(n => n.endsWith(CIBLE)), WINDOWS ? 'ffmpeg.exe' : 'ffmpeg') : 'ffmpeg';
    run(ffmpeg, ['-v', 'error', '-nostdin', '-f', 'lavfi', '-i', 'testsrc2=s=240x426:d=1:r=25', '-f', 'lavfi', '-i', 'sine=d=1', '-c:v', 'libx264', '-c:a', 'aac', video]);
    const ajout = await api('medias', {chemins: [video]});
    assert.equal(ajout.ajoutes?.length, 1, ajout.erreurs?.join(' '));
    await jusqua(async () => {
      const reponse = await api('file');
      return !reponse.file?.en_cours && !reponse.file?.attente?.length && reponse.medias?.[0]?.largeur === 240;
    });
    console.log('Projet créé, MP4 avec son généré et importé dans Dérush.');
    await api('projets/fermer', {});
    const ouverture = Date.now();
    const film = await api('demonstration', {exemple: 'japon'});
    assert.equal(film.medias.length, 7);
    assert.equal(film.duree, 16);
    const exemple = JSON.parse(fs.readFileSync(path.join(biblio, film.titre, 'derush.json'), 'utf8'));
    assert.equal(exemple.montage.length, 5);
    assert.equal(exemple.superpositions.length, 2);
    assert.ok(exemple.medias.every(m => fs.existsSync(m.chemin) && m.chemin.startsWith(biblio)));
    assert.ok(exemple.medias.every(m => m.etat === 'pret'), 'Les sept sources doivent être prêtes à l’ouverture.');
    console.log('Exemple de voyage ouvert en ' + (Date.now() - ouverture) + ' ms, cinq plans et deux pistes audio copiés dans un projet distinct.');
    if (process.argv.includes('--rendu')) {
      const {tache} = await api('rendre', {});
      console.log('Installation du moteur et export du projet de voyage.');
      const rendu = await jusqua(async () => {
        const {file} = await api('file');
        const terminee = file.recents.find(x => x.id === tache);
        if (terminee?.etat === 'erreur') throw new Error(terminee.erreur);
        return terminee?.resultat;
      }, WINDOWS ? 20 * 60 * 1000 : 12 * 60 * 1000);
      assert.equal(rendu.duree, 16);
      assert.equal(rendu.largeur, 1920);
      assert.equal(rendu.hauteur, 1080);
      assert.equal(rendu.fps, 30);
      assert.ok(rendu.lufs < -12 && rendu.lufs > -16);
      assert.ok(fs.statSync(rendu.video).size > 10000);
      assert.deepEqual(rendu.avertissements, []);
      console.log('Vidéo de 16 secondes exportée en 1080p à 30 images/seconde avec son.');
    }
    await api('quitter', {});
  }
  await jusqua(() => fils.exitCode != null, 22000);
  assert.equal(fils.exitCode, 0);
  console.log('Démarrage et fermeture confirmés · Dérush ' + VERSION);
} finally {
  site.close();
  if (fils && fils.exitCode == null) fils.kill();
  fs.rmSync(t, {recursive: true, force: true, maxRetries: 5});
}
