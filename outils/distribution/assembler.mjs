// Fabrique un téléchargement du site. Jamais de copie récursive du dossier de développement.
// Sur Linux : node outils/distribution/assembler.mjs windows|linux-x64|linux-arm64 <sortie>
// Sur Mac : node outils/distribution/assembler.mjs mac <sortie>
// Un seul fichier pour Windows, comme pour le Mac : l’installateur regarde le processeur du PC au moment d’installer.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {NOM_INSTALLATEUR, MAC, SYSTEME} from '../../lib/plateforme.mjs';
import {VERSION} from '../../lib/commun.mjs';
import {fabriquer} from '../construire-app.mjs';
import {reglageSignature, signerApp, notariserApp, notariserImage} from './signature-mac.mjs';

const ici = path.dirname(fileURLToPath(import.meta.url));
const depot = path.resolve(ici, '../..');
const versions = JSON.parse(fs.readFileSync(path.join(ici, 'versions.json')));
const [cible, sortie] = process.argv.slice(2);
const mac = cible === 'mac', windows = cible === 'windows';
const nom = mac ? NOM_INSTALLATEUR['mac-arm64'] : windows ? NOM_INSTALLATEUR['windows-x64'] : /^linux-/.test(cible ?? '') ? NOM_INSTALLATEUR[cible] : null;
if (!sortie || !nom || (mac ? !MAC : SYSTEME !== 'linux')) {
  throw new Error('Choisis mac sur macOS ou windows, linux-x64, linux-arm64 sur Linux. Indique un dossier de sortie.');
}
const git = (...argumentsGit) => execFileSync('git', ['-C', depot, ...argumentsGit], {encoding: 'utf8'});
const sha = git('rev-parse', 'HEAD').trim();
if (git('status', '--porcelain', '--untracked-files=no').trim() && !process.argv.includes('--essai')) throw new Error('Valide les fichiers avant de fabriquer une version.');
if (JSON.parse(fs.readFileSync(path.join(depot, 'package.json'))).version !== VERSION) throw new Error('Versions différentes.');
// Sur Mac : signature locale, certificat de l’association, ou répétition du runtime renforcé (signature-mac.mjs).
// Une répétition porte un autre nom : elle ne peut pas partir dans une version par erreur.
const signature = mac ? reglageSignature() : null;
const nomFichier = signature?.mode === 'repetition' ? nom.replace(/\.dmg$/, '-repetition.dmg') : nom;
const temporaire = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-livraison-'));
const contenu = path.join(temporaire, 'contenu');
const app = path.join(contenu, 'app');
const moteur = path.join(contenu, 'moteur');
const position = path.resolve(sortie, nomFichier);
const cache = path.resolve(process.env.DERUSH_CACHE_DISTRIBUTION || path.join(temporaire, 'archives'));
const executer = (commande, args, cwd = temporaire) => execFileSync(commande, args, {cwd, stdio: 'inherit'});
const copier = (source, dest) => fs.cpSync(source, dest, {recursive: true, verbatimSymlinks: true});
const empreinte = fichier => createHash('sha256').update(fs.readFileSync(fichier)).digest('hex');
// La marque d’une application téléchargée. Sous Windows, le paquet porte celle du PC x64 ; l’installateur pose
// celle du PC ARM à sa place quand il en trouve un (lib/plateforme.mjs la lit pour choisir les outils natifs).
const marque = c => JSON.stringify({version: VERSION, source: sha, cible: c}) + '\n';
const adresseUv = fichier => `https://github.com/astral-sh/uv/releases/download/${versions.uv.version}/${fichier}`;

function copierProgramme() {
  const fichiers = git('ls-files', '-z', '--', 'derush.mjs', 'package.json', 'asso.json', 'README.md', 'INSTALLER.md',
    'LICENCE.md', 'LICENSE', 'NOTICES.md', 'AGENTS.md', 'CLAUDE.md', 'lib', 'public', 'outils', 'modeles', 'bin', 'competences', 'docs');
  for (const f of fichiers.split('\0').filter(Boolean)) {
    const source = path.join(depot, f);
    if (!fs.lstatSync(source).isFile() || /(^|\/)(\.env($|\.)|\.git\/|node_modules\/|__pycache__\/)|\.(key|pem|local|log|pyc)$/i.test(f)) throw new Error('Fichier inattendu dans le paquet : ' + f);
    fs.mkdirSync(path.dirname(path.join(app, f)), {recursive: true});
    fs.copyFileSync(source, path.join(app, f));
  }
  fs.writeFileSync(path.join(app, 'distribution.json'), marque(windows ? 'windows-x64' : cible));
}

async function obtenir(nom, adresse, somme) {
  const f = path.join(cache, nom);
  if (!fs.existsSync(f)) {
    console.log('Réception de ' + nom);
    const reponse = await fetch(adresse, {signal: AbortSignal.timeout(240000)});
    if (!reponse.ok || !reponse.body) throw new Error(nom + ' indisponible (' + reponse.status + ')');
    const part = f + '.' + process.pid + '.part';
    await pipeline(Readable.fromWeb(reponse.body), fs.createWriteStream(part, {flags: 'wx'}));
    if (empreinte(part) !== somme) { fs.unlinkSync(part); throw new Error('Empreinte invalide pour ' + nom); }
    fs.renameSync(part, f);
  }
  if (empreinte(f) !== somme) throw new Error('Vérifie le cache de ' + nom);
  return f;
}

async function environnement(plateforme) {
  const node = versions.node.archives[plateforme];
  const uv = versions.uv.archives[plateforme];
  const [a, b] = await Promise.all([
    obtenir(node.fichier, `https://nodejs.org/dist/v${versions.node.version}/${node.fichier}`, node.sha256),
    obtenir(uv.fichier, adresseUv(uv.fichier), uv.sha256),
  ]);
  const d = path.join(temporaire, plateforme);
  fs.mkdirSync(d);
  for (const f of [a, b]) {
    if (windows) executer('unzip', ['-q', f, '-d', d]);
    else executer('tar', ['-xf', f, '-C', d]);
  }
  const nn = path.join(d, node.fichier.replace(/(\.tar\.gz|\.zip)$/, ''));
  const executables = windows ? nn : path.join(nn, 'bin');
  const npm = path.join(windows ? nn : path.join(nn, 'lib'), 'node_modules', 'npm');
  return {
    node: path.join(executables, windows ? 'node.exe' : 'node'),
    uv: windows ? path.join(d, 'uv.exe') : path.join(d, uv.fichier.replace(/\.tar\.gz$/, ''), 'uv'),
    nn, npm, executables,
  };
}

async function preparerMoteur() {
  // Le moteur de rendu propose son navigateur et son compositeur pour Windows x64, et Windows 11 ARM64 sait
  // lancer Node x64 : le même Node sert donc à tous les PC. uv et FFmpeg, eux, gardent leur version native.
  const [a, b] = await Promise.all((mac ? ['mac-arm64', 'mac-x64'] : [windows ? 'windows-x64' : cible]).map(environnement));
  const bin = windows ? moteur : path.join(moteur, 'bin');
  const lib = windows ? moteur : path.join(moteur, 'lib');
  fs.mkdirSync(bin, {recursive: true});
  copier(path.join(a.nn, 'LICENSE'), path.join(moteur, 'LICENSE-Node.txt'));
  const licence = await obtenir('licence-uv', `https://raw.githubusercontent.com/astral-sh/uv/${versions.uv.version}/LICENSE-MIT`, versions.uv.licence);
  copier(licence, path.join(moteur, 'LICENSE-uv.txt'));
  copier(a.npm, path.join(lib, 'node_modules', 'npm'));
  for (const cmd of ['npm', 'npx']) {
    if (windows) for (const suffixe of ['', '.cmd']) copier(path.join(a.nn, cmd + suffixe), path.join(bin, cmd + suffixe));
    else fs.symlinkSync(`../lib/node_modules/npm/bin/${cmd}-cli.js`, path.join(bin, cmd));
  }
  for (const outil of ['node', 'uv']) {
    const fichier = path.join(bin, outil + (windows ? '.exe' : ''));
    if (mac) {
      executer('lipo', ['-create', a[outil], b[outil], '-output', fichier]);
      executer('lipo', [fichier, '-verify_arch', 'arm64', 'x86_64']);
      executer('codesign', ['--force', '--sign', '-', fichier]);
    } else copier(a[outil], fichier);
    fs.chmodSync(fichier, 0o755);
  }
  if (windows) {
    // Ce que l’installateur pose à la place sur un PC ARM : le uv de ce processeur et sa marque.
    const arm = versions.uv.archives['windows-arm64'];
    const d = path.join(temporaire, 'arm64');
    fs.mkdirSync(d);
    executer('unzip', ['-q', await obtenir(arm.fichier, adresseUv(arm.fichier), arm.sha256), 'uv.exe', '-d', d]);
    fs.writeFileSync(path.join(d, 'distribution.json'), marque('windows-arm64'));
  }
}

function construireMac() {
  const image = path.join(temporaire, 'image');
  fs.mkdirSync(image);
  const apple = signature.mode === 'apple';
  const macApp = fabriquer(image, temporaire, {distribution: contenu, signer: signature.mode === 'locale' ? null : a => signerApp(a, signature)});
  executer('lipo', [path.join(macApp, 'Contents/MacOS/Derush'), '-verify_arch', 'arm64', 'x86_64']);
  if (apple) notariserApp(macApp, signature, temporaire);
  // Tant qu’Apple n’a pas notarisé l’app, macOS refuse sa première ouverture après un téléchargement par navigateur :
  // l’image disque dit quoi faire, à côté de l’app.
  else fs.copyFileSync(path.join(ici, 'premiere-ouverture-mac.html'), path.join(image, 'Première ouverture.html'));
  fs.symlinkSync('/Applications', path.join(image, 'Applications'));
  executer('hdiutil', ['create', '-volname', 'Dérush ' + VERSION, '-srcfolder', image, '-format', 'UDZO', '-ov', position]);
  executer('hdiutil', ['verify', position]);
  if (apple) notariserImage(position, signature);
  console.log({
    locale: 'Fichier Mac signé localement, sans certificat Apple : macOS refusera sa première ouverture après un téléchargement par navigateur.',
    repetition: 'Fichier Mac de répétition (runtime renforcé, sans certificat) : à essayer, jamais à publier.',
    apple: 'Fichier Mac signé par le certificat de l’association et notarisé par Apple.',
  }[signature.mode]);
}

function construireWindows() {
  const parametres = [`-DVERSION=${VERSION}`, '-DTRAVAIL=' + temporaire];
  executer('makensis', ['-V2', ...parametres, path.join(ici, 'lanceur.nsi')]);
  // La désinstallation n’efface que les fichiers du programme. Elle laisse les autres fichiers et les projets en place.
  const chemins = fs.readdirSync(contenu, {recursive: true}).map(String);
  const lignes = chemins.sort((a, b) => b.length - a.length).map(f => {
    if (/["\r\n]/.test(f)) throw new Error('Nom de fichier inattendu.');
    const commande = fs.statSync(path.join(contenu, f)).isDirectory() ? 'RMDir' : 'Delete';
    return `${commande} "$INSTDIR\\${f.replaceAll('/', '\\').replaceAll('$', '$$$$')}"`;
  });
  fs.writeFileSync(path.join(temporaire, 'retirer.nsh'), '\ufeff' + lignes.join('\r\n') + '\r\n');
  executer('makensis', ['-V2', ...parametres, '-DSORTIE=' + position, path.join(ici, 'installer.nsi')]);
}

function construireLinux() {
  const d = path.join(temporaire, 'deb');
  const architecture = cible === 'linux-x64' ? 'amd64' : 'arm64';
  const ecrire = (chemin, texte, mode = 0o644) => {
    const fichier = path.join(d, chemin);
    fs.mkdirSync(path.dirname(fichier), {recursive: true});
    fs.writeFileSync(fichier, texte + '\n', {mode});
  };
  ecrire('DEBIAN/control', `Package: derush
Version: ${VERSION}
Section: video
Priority: optional
Architecture: ${architecture}
Maintainer: IABAI - YABAÏ <contact@yabai.fr>
Depends: libc6 (>= 2.28), libstdc++6, ca-certificates, ffmpeg, xdg-utils, tar, xz-utils,
 libnss3, libdbus-1-3, libatk1.0-0t64 | libatk1.0-0, libgbm1, libasound2t64 | libasound2,
 libxrandr2, libxkbcommon0, libxfixes3, libxcomposite1, libxdamage1,
 libatk-bridge2.0-0t64 | libatk-bridge2.0-0, libpango-1.0-0, libcairo2, libcups2t64 | libcups2
Recommends: fonts-dejavu-core, www-browser
Homepage: https://github.com/toyrek/derush
Description: Dérush par IABAI
 Montage vidéo assisté par IA, voix off, sous-titres et export MP4.`);
  ecrire('usr/bin/derush', `#!/bin/sh
export PATH="/opt/derush/moteur/bin:$PATH"
exec /opt/derush/moteur/bin/node /opt/derush/app/derush.mjs "$@"`, 0o755);
  ecrire('usr/share/applications/fr.yabai.derush.desktop', `[Desktop Entry]
Name=Dérush
Comment=Montage vidéo avec ton IA
Exec=/usr/bin/derush --app
Icon=derush
Terminal=false
Type=Application
Categories=AudioVideo;Video;AudioVideoEditing;`);
  copier(path.join(app, 'public/marque/derush-512.png'), path.join(d, 'usr/share/icons/hicolor/512x512/apps/derush.png'));
  copier(path.join(app, 'LICENCE.md'), path.join(d, 'usr/share/doc/derush/copyright'));
  fs.mkdirSync(path.join(d, 'opt'));
  fs.renameSync(contenu, path.join(d, 'opt/derush'));
  executer('dpkg-deb', ['--root-owner-group', '-Zxz', '-z5', '--build', d, position]);
}

try {
  fs.mkdirSync(path.dirname(position), {recursive: true});
  fs.mkdirSync(cache, {recursive: true});
  copierProgramme();
  await preparerMoteur();
  if (mac) construireMac();
  else if (windows) construireWindows();
  else construireLinux();
  console.log(empreinte(position), nomFichier);
} finally { fs.rmSync(temporaire, {recursive: true, force: true, maxRetries: 3}); }
