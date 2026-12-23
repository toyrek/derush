// Dérush — les essais de ce qui casse sous Windows (pour qui modifie Dérush), rejoués sur n'importe quel système :
// - les chemins donnés aux filtres de FFmpeg (police et texte des planches, LUT) : « C:\…\Temp\t7.txt » cassait le
//   filtre drawtext, et avec lui la préparation de chaque demande à l'IA (« No option name near '/Windows/Fonts/… » chez
//   un testeur) ; ici, un vrai FFmpeg lit des fichiers rangés dans des dossiers aux noms piégés (« C: », espace,
//   apostrophe, virgule, crochets, point-virgule, « \ », « = », « % ») ;
// - le lancement des IA par un « .cmd » : l'interpréteur de commandes coupait « …\Nouveau projet\… » à l'espace
//   (« Settings file not found: …\Nouveau. ») ; ici, ce que Dérush tire des scripts de npm (le JavaScript, ou le
//   claude.exe des versions récentes), et la ligne écrite pour cmd.exe, rejouée par un modèle de cmd.exe (les « ^ », les
//   guillemets, la seconde lecture d'un script qui renvoie « %* ») puis par la découpe des arguments d'un programme
//   Windows : chaque argument doit arriver intact ;
// - le cache des modules de PowerShell : avec un faux dossier personnel (celui des bancs d'essai), PowerShell le
//   rangeait dans le dossier courant, et un dossier « Microsoft » apparaissait dans le dépôt ; ici, l'environnement que
//   Dérush lui donne (envPowerShell), tous les lancements du code, et sous Windows un vrai PowerShell (seize secondes) ;
// - les commandes d'IA des bancs : un banc qui démarrait Dérush sans nommer les siennes atteignait celles de l'ordinateur
//   par une route du serveur (« --version » sur chacune ; et quand le Codex de l'ordinateur avait du retard, essai-serveur
//   installait le dernier par npm, 460 Mo, à chaque passage) ; ici, chaque banc qui démarre Dérush nomme ses trois
//   commandes (DERUSH_CLAUDE, DERUSH_CODEX, DERUSH_AGY).
//   node outils/essai-windows.mjs [dossier où créer le dossier d'essai]
// Aucune IA, aucun réseau. Le dossier d'essai est effacé à la fin, sauf en cas d'échec.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const T = fs.mkdtempSync(path.join(parent, 'derush-essai-windows-'));
process.env.DERUSH_SUPPORT = path.join(T, 'support'); // « = », jamais « ??= » : AVANT tout import de lib/
process.env.DERUSH_BIBLIOTHEQUE = path.join(T, 'bibliotheque');
process.env.DERUSH_SANS_MAJ = '1';
process.env.DERUSH_SANS_NAVIGATEUR = '1';
const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
const {cheminFiltre, filtreCube} = await lib('couleurs.mjs');
const {FFMPEG} = await lib('outils.mjs');
const {argumentPourCmd, ligneCmd, preparerLancement, copierDossier, envPowerShell, formatDuDisque, gardeLesDroits, WINDOWS} = await lib('plateforme.mjs');
const {cibleDuScript} = await lib('ia.mjs');

let bons = 0;
let total = 0;
function essai(nom, ok, detail) {
  total++;
  if (ok) { bons++; console.log(`✓ ${nom}`); }
  else console.log(`✗ ${nom}${detail !== undefined ? `\n    ${typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 700)}` : ''}`);
}

try {
  const origine = path.join(T, 'pièces');
  const copie = path.join(T, 'montage à vérifier', 'pièces');
  fs.mkdirSync(origine);
  fs.writeFileSync(path.join(origine, 'été.txt'), 'copie fidèle');
  copierDossier(origine, copie);
  essai('le kit garde ses dossiers et fichiers accentués', fs.readFileSync(path.join(copie, 'été.txt'), 'utf8') === 'copie fidèle'
    && fs.readdirSync(T).includes('montage à vérifier'));
  // ——— 1. Les chemins dans les filtres de FFmpeg ———
  const police = ['/System/Library/Fonts/Supplemental/Arial.ttf', '/Library/Fonts/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:\\Windows\\Fonts\\arial.ttf'].find((f) => fs.existsSync(f));
  const ffmpeg = spawnSync(FFMPEG, ['-version']).status === 0;
  if (!police || !ffmpeg) console.log(`· FFmpeg ou une police manquent ici : les essais des filtres sont sautés`);
  else {
    // sous Windows, « : », « " » et quelques autres ne peuvent pas être dans un nom de fichier : ces noms-là sont sautés
    const noms = ['C:', 'Nouveau projet', "l'été, [Japon]; 50%", 'a\\b', 'x=y:z'].filter((n) => !WINDOWS || !/[:\\]/.test(n));
    for (const n of noms) {
      const d = path.join(T, 'piege', n, 'Temp', 'derush-5k9G8q');
      fs.mkdirSync(d, {recursive: true});
      const texte = path.join(d, 't7.txt');
      fs.writeFileSync(texte, "Ça marche : l'été, 50 % !");
      const fonte = path.join(d, `arialbd${path.extname(police)}`);
      fs.copyFileSync(police, fonte);
      const cube = path.join(d, 'look.cube');
      fs.writeFileSync(cube, 'LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n');
      // comme la planche du pack (lib/pack.mjs) : drawtext avec la police et le texte dans des fichiers, puis le LUT
      const graphe = `drawtext=fontfile=${cheminFiltre(fonte)}:textfile=${cheminFiltre(texte)}:expansion=none:fontsize=20:fontcolor=white,${filtreCube(cube)}`;
      const vf = spawnSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=320x80:d=0.2', '-vf', graphe, '-frames:v', '1', '-f', 'null', '-'], {encoding: 'utf8'});
      essai(`FFmpeg lit la police, le texte et le LUT dans « ${n} » (-vf)`, vf.status === 0, vf.stderr?.slice(0, 400));
      const fc = spawnSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=320x80:d=0.2', '-filter_complex',
        `[0:v]${graphe},drawtext=fontfile=${cheminFiltre(fonte)}:textfile=${cheminFiltre(texte)}:expansion=none:fontsize=12[a];[a]null[b]`,
        '-map', '[b]', '-frames:v', '1', '-f', 'null', '-'], {encoding: 'utf8'});
      essai(`… et dans un graphe à plusieurs chaînes (-filter_complex, « , » et « ; »)`, fc.status === 0, fc.stderr?.slice(0, 400));
    }
  }
  // ce que FFmpeg reçoit pour les chemins du testeur : « : » et « \ » échappés pour les deux lectures du filtre
  essai('le chemin Windows du texte : « C\\\\: » et chaque « \\ » échappé deux fois',
    cheminFiltre('C:\\Users\\Camille\\AppData\\Local\\Temp\\derush-5k9G8q\\t7.txt') === 'C\\\\:\\\\\\\\Users\\\\\\\\Camille\\\\\\\\AppData\\\\\\\\Local\\\\\\\\Temp\\\\\\\\derush-5k9G8q\\\\\\\\t7.txt',
    cheminFiltre('C:\\Users\\Camille\\AppData\\Local\\Temp\\derush-5k9G8q\\t7.txt'));
  essai('la police de Windows : « C\\\\:/Windows/Fonts/arialbd.ttf »', cheminFiltre('C:/Windows/Fonts/arialbd.ttf') === 'C\\\\:/Windows/Fonts/arialbd.ttf');
  // aucun appel de FFmpeg ne pose un chemin dans un filtre sans cheminFiltre
  const sources = ['lib', 'outils'].flatMap((d) => fs.readdirSync(path.join(D, d)).filter((f) => /\.mjs$/.test(f)).map((f) => path.join(d, f)));
  const nus = [];
  for (const f of sources) {
    const t = fs.readFileSync(path.join(D, f), 'utf8');
    for (const m of t.matchAll(/(fontfile|textfile|lut3d=file|subtitles=filename|movie)=(?!\$\{cheminFiltre|\$\{C\.cheminFiltre|\$\{filtreCube)([^:,'"\s]{0,40})/g)) {
      if (/^\$\{/.test(m[2])) nus.push(`${f} : ${m[0]}`);
    }
  }
  essai('aucun chemin posé dans un filtre sans cheminFiltre (lib/, outils/)', nus.length === 0, nus);

  // ——— 2. Ce que Dérush tire des scripts « .cmd » de npm ———
  const dossier = 'C:\\Users\\Camille\\AppData\\Roaming\\npm';
  const shimJs = `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n\r\nIF EXIST "%dp0%\\node.exe" (\r\n  SET "_prog=%dp0%\\node.exe"\r\n) ELSE (\r\n  SET "_prog=node"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\n\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*\r\n`;
  const shimExe = `@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*\r\n`;
  const shimAncien = `@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n) ELSE (\r\n  @SETLOCAL\r\n  @SET PATHEXT=%PATHEXT:;.JS;=;%\r\n  node  "%~dp0\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n)\r\n`;
  const vrai = () => true;
  const joindre = path.win32.join; // les chemins de Windows, quel que soit le système de l'essai
  let c = cibleDuScript(shimJs, dossier, {existe: vrai, node: 'NODE', joindre});
  essai('script npm vers un JavaScript : Node lance le script (pas cmd.exe, pas node.exe pris pour la cible)',
    c?.cmd === 'NODE' && c.prefixe[0] === 'C:\\Users\\Camille\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js', c);
  c = cibleDuScript(shimExe, dossier, {existe: vrai, node: 'NODE', joindre});
  essai('script npm vers un .exe (Claude Code récent) : le claude.exe est lancé tel quel, sans cmd.exe',
    c?.cmd === 'C:\\Users\\Camille\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe' && c.prefixe.length === 0, c);
  essai('… un .exe qui n’existe pas n’est pas lancé (on retombe sur le script)', cibleDuScript(shimExe, dossier, {existe: () => false, joindre}) === null);
  c = cibleDuScript(shimAncien, dossier, {existe: vrai, node: 'NODE', joindre});
  essai('ancien script npm (« %~dp0 ») : son JavaScript', c?.cmd === 'NODE' && /@openai\\codex\\bin\\codex\.js$/.test(c.prefixe[0]), c);
  essai('un script quelconque : rien à en tirer (null)', cibleDuScript('@echo off\r\necho bonjour %1\r\n', dossier, {joindre}) === null);

  // ——— 3. La ligne écrite pour cmd.exe, rejouée ———
  // Le modèle de cmd.exe : une lecture enlève les « ^ » hors guillemets (le caractère suivant est pris tel quel, et un
  // « ^" » ne commence ni ne finit un passage entre guillemets) et garde les guillemets. « cmd /d /s /c "…" » enlève les
  // guillemets du bout. Un script qui renvoie « %* » fait relire ses arguments une seconde fois.
  const lire = (s) => {
    let dedans = false;
    let r = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') { dedans = !dedans; r += ch; continue; }
      if (!dedans && ch === '^') { i++; if (i < s.length) r += s[i]; continue; }
      r += ch;
    }
    return r;
  };
  // La découpe des arguments d'un programme Windows (les règles de CommandLineToArgvW et de la bibliothèque C)
  const decouper = (s) => {
    const r = [];
    let i = 0;
    while (i < s.length) {
      while (s[i] === ' ' || s[i] === '\t') i++;
      if (i >= s.length) break;
      let a = '';
      let dedans = false;
      while (i < s.length && (dedans || (s[i] !== ' ' && s[i] !== '\t'))) {
        if (s[i] === '\\') {
          let n = 0;
          while (s[i] === '\\') { n++; i++; }
          if (s[i] === '"') { a += '\\'.repeat(Math.floor(n / 2)); if (n % 2) { a += '"'; i++; } else { dedans = !dedans; i++; } }
          else a += '\\'.repeat(n);
        } else if (s[i] === '"') {
          if (dedans && s[i + 1] === '"') { a += '"'; i += 2; } else { dedans = !dedans; i++; }
        } else { a += s[i]; i++; }
      }
      r.push(a);
    }
    return r;
  };
  const arguments_ = [
    '--settings', 'C:\\Users\\Camille\\Videos\\Dérush\\Nouveau projet\\exports\\Nouveau projet-pack-2026-11-14\\.derush\\reglages-claude.json',
    '--mcp-config', JSON.stringify({mcpServers: {treg: {type: 'http', url: 'https://treg.to/mcp?a=1&b=2', headers: {'X-Treg-Token': 'x y'}}}}),
    '--strict-mcp-config', '', 'C:\\dossier avec espace\\', 'fin \\" milieu', 'a & b | c < d > e ^ f % g ! h ( i ) j , k ; l',
    "l'été au Japon — 東京", '%PATH%', '"guillemets"', '\\\\serveur\\partage\\x',
  ];
  for (const deuxFois of [true, false]) {
    const ligne = ligneCmd('C:\\Users\\Jean Dupont\\AppData\\Roaming\\npm\\claude.cmd', arguments_, deuxFois);
    // la commande s'arrête à la première espace nue (ni protégée par « ^ », ni entre guillemets) : on rejoue la suite
    let dedans = false;
    let fin = -1;
    for (let i = 0; i < ligne.length; i++) {
      if (ligne[i] === '"') dedans = !dedans;
      else if (!dedans && ligne[i] === '^') i++;
      else if (!dedans && ligne[i] === ' ') { fin = i; break; }
    }
    const cmd = ligne.slice(0, fin);
    const premiere = lire(ligne.slice(fin + 1));
    const recus = decouper(deuxFois ? lire(premiere) : premiere);
    const egaux = recus.length === arguments_.length && recus.every((a, k) => a === arguments_[k]);
    essai(`cmd.exe ${deuxFois ? '(script qui renvoie %*, deux lectures)' : '(une lecture)'} : les ${arguments_.length} arguments arrivent intacts`, egaux,
      {recus, attendus: arguments_});
    essai(`… et la commande « C:\\Users\\Jean Dupont\\…\\claude.cmd » reste d'un seul tenant`, lire(cmd) === 'C:\\Users\\Jean Dupont\\AppData\\Roaming\\npm\\claude.cmd', lire(cmd));
  }
  essai('un argument simple : entre guillemets, échappés pour cmd.exe', argumentPourCmd('--version') === '^"--version^"' && argumentPourCmd('--version', true) === '^^^"--version^^^"');
  // un retour à la ligne dans un argument : cmd.exe arrête sa lecture là, et tout ce qui suivait était perdu (les options
  // posées après la demande faite à une IA, par exemple) ; il part donc comme une espace
  const plusieursLignes = ['-p', 'ligne 1\nligne 2\r\nligne 3', '--sandbox'];
  const surUneLigne = JSON.stringify(['-p', 'ligne 1 ligne 2 ligne 3', '--sandbox']);
  for (const deuxFois of [true, false]) {
    const ligne = ligneCmd('C:\\outils\\ia.cmd', plusieursLignes, deuxFois);
    const premiere = lire(ligne.slice(ligne.indexOf(' ') + 1));
    const recus = decouper(deuxFois ? lire(premiere) : premiere);
    essai(`cmd.exe ${deuxFois ? '(deux lectures)' : '(une lecture)'} : un argument de plusieurs lignes part sur une seule, et ceux qui le suivent arrivent`,
      !/[\r\n]/.test(ligne) && JSON.stringify(recus) === surUneLigne, {ligne, recus});
  }
  if (WINDOWS) {
    // … et pour de vrai, avec un script .cmd qui renvoie ses arguments à Node
    const montre = path.join(T, 'montre arguments.cmd');
    fs.writeFileSync(path.join(T, 'montre.cjs'), 'console.log(JSON.stringify(process.argv.slice(2)));\n');
    fs.writeFileSync(montre, `@echo off\r\n"${process.execPath}" "%~dp0montre.cjs" %*\r\n`);
    const lancement = preparerLancement(montre, plusieursLignes, {});
    const rendu = spawnSync(lancement.cmd, lancement.args, {...lancement.options, encoding: 'utf8', windowsHide: true});
    essai('un vrai script .cmd reçoit les trois arguments (avant : « -p » et « ligne 1 », rien d’autre)', String(rendu.stdout).trim() === surUneLigne, `${rendu.stdout}${rendu.stderr}`);
    // arreterArbre quand « taskkill » ne se lance pas : seul le programme visé est concerné, Dérush continue
    const sansOutils = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'));
    const code = `const P = await import(${JSON.stringify(pathToFileURL(path.join(D, 'lib', 'plateforme.mjs')).href)}); P.arreterArbre({pid: 999999}); setTimeout(() => console.log('vivant'), 400);`;
    const vivant = spawnSync(process.execPath, ['--input-type=module', '-e', code], {env: {...sansOutils, PATH: T}, encoding: 'utf8', windowsHide: true});
    essai('arreterArbre sans « taskkill » à lancer : Dérush reste en vie (avant : il s’arrêtait net)', vivant.status === 0 && /vivant/.test(vivant.stdout ?? ''), String(vivant.stderr).slice(-300));
    // la corbeille de Windows : un dossier qu'elle ne peut pas prendre était effacé pour de bon, sans un mot (la demande
    // est faite « sans question »), et Dérush l'annonçait « à la corbeille » ; il est refusé avant, et reste là
    // « trouver » ne rend pas un programme posé dans le dossier courant (celui d'un montage, où une IA en bac à sable
    // écrit ce qu'elle veut) avant celui du PATH : il était ensuite lancé hors du bac à sable
    const piegeCourant = path.join(T, 'dossier courant');
    fs.mkdirSync(piegeCourant);
    for (const n of ['git.exe', 'nvidia-smi.exe', 'cmd.exe']) fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'hostname.exe'), path.join(piegeCourant, n));
    const codeTrouver = `const P = await import(${JSON.stringify(pathToFileURL(path.join(D, 'lib', 'plateforme.mjs')).href)}); console.log(JSON.stringify(['git', 'nvidia-smi', 'cmd'].map((n) => P.trouver(n))));`;
    const trouves = JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', codeTrouver], {cwd: piegeCourant, encoding: 'utf8', windowsHide: true}).stdout || '[]');
    essai('trouver : jamais le programme du dossier courant (avant : un « git.exe » ou un « nvidia-smi.exe » posé là passait devant celui du PATH), et celui du PATH est toujours trouvé',
      trouves.length === 3 && trouves.every((f) => !String(f ?? '').toLowerCase().startsWith(piegeCourant.toLowerCase())) && /\\system32\\cmd\.exe$/i.test(trouves[2] ?? ''), trouves);
    const {mettreDossierALaCorbeille} = await lib('plateforme.mjs');
    const refusCorbeille = (d) => { try { mettreDossierALaCorbeille(d); return null; } catch (e) { return e.message; } };
    const tropGros = path.join(T, 'projet plus gros que la corbeille');
    fs.mkdirSync(tropGros);
    fs.writeFileSync(path.join(tropGros, 'rush.bin'), Buffer.alloc(2 * 1024 * 1024));
    process.env.DERUSH_ESSAI_CORBEILLE_MO = '1';
    const refusGros = refusCorbeille(tropGros);
    delete process.env.DERUSH_ESSAI_CORBEILLE_MO;
    essai('un dossier plus gros que la corbeille : refusé, et il est toujours là (avant : effacé pour de bon)', /plus gros que la corbeille/.test(refusGros ?? '') && fs.existsSync(path.join(tropGros, 'rush.bin')), refusGros);
    const parReseau = `\\\\localhost\\${tropGros[0]}$${tropGros.slice(2)}`;
    if (fs.existsSync(parReseau)) {
      const refusReseau = refusCorbeille(parReseau);
      essai('un dossier sur un disque sans corbeille (ici par un chemin réseau) : refusé, et il est toujours là', /sans corbeille/.test(refusReseau ?? '') && fs.existsSync(path.join(tropGros, 'rush.bin')), refusReseau);
    } else console.log('  (pas de partage réseau de ce disque ici : l’essai du disque sans corbeille est passé)');
  }
  // hors Windows (ou pour un .exe), rien ne change : ni cmd.exe, ni interpréteur de commandes
  const l = preparerLancement('/usr/bin/env', ['a b'], {cwd: T, shell: true});
  essai(WINDOWS ? 'un .exe est lancé tel quel' : 'hors Windows : lancé tel quel, sans interpréteur de commandes', l.cmd === '/usr/bin/env' && l.args[0] === 'a b' && l.options.shell === false && l.options.cwd === T, l);
  // aucun lancement ne passe plus par « shell: true » ni par avecShell
  const restes = [];
  for (const f of [...sources, 'derush.mjs']) {
    // le code seulement (les commentaires racontent justement pourquoi « shell: true » abîmait les arguments)
    const t = fs.readFileSync(path.join(D, f), 'utf8').split('\n').filter((x) => !/^\s*(\/\/|\*|\/\*\*)/.test(x)).join('\n');
    if (/shell:\s*(true|!!shell|avecShell)/.test(t) || /avecShell\(/.test(t)) restes.push(f);
  }
  essai('plus aucun « shell: true » ni avecShell : tout passe par preparerLancement', restes.length === 0 || restes.every((f) => f.replace(/\\/g, '/') === 'outils/essai-windows.mjs'), restes);
  // ——— 3. PowerShell et le faux dossier personnel ———
  // Windows cherche le dossier local sous le dossier personnel (« AppData\Local »). Sans lui, PowerShell range son cache
  // des modules dans le dossier courant : envPowerShell (lib/plateforme.mjs) coupe alors ce cache, et rien d'autre.
  const maisonNue = path.join(T, 'maison nue');
  const maisonComplete = path.join(T, 'maison complète');
  fs.mkdirSync(maisonNue);
  fs.mkdirSync(path.join(maisonComplete, 'AppData', 'Local'), {recursive: true});
  const nue = {PATH: 'x', USERPROFILE: maisonNue};
  const complete = {PATH: 'x', USERPROFILE: maisonComplete};
  const corrige = envPowerShell(nue, true);
  essai('PowerShell, dossier personnel sans dossier local : son cache des modules est coupé, le reste de l’environnement est gardé',
    corrige.PSModuleAnalysisCachePath === 'nul' && corrige.PATH === 'x' && corrige.USERPROFILE === maisonNue && !('PSModuleAnalysisCachePath' in nue), corrige);
  essai('PowerShell, vrai dossier personnel, cache déjà réglé ou autre système : l’environnement revient tel quel',
    envPowerShell(complete, true) === complete && envPowerShell({...nue, PSModuleAnalysisCachePath: 'C:\\cache'}, true).PSModuleAnalysisCachePath === 'C:\\cache'
    && envPowerShell(nue, false) === nue);
  // ——— 3 bis. Un disque qui ne garde pas de droits d'accès ———
  // Le bac à sable de Codex, sous Windows, pose un droit d'écriture sur chaque dossier donné : sur un disque FAT32 ou
  // exFAT (le lecteur de Google Drive pour ordinateur, une clé, un disque externe), Windows refuse et Codex refuse alors
  // toutes ses commandes. gardeLesDroits (lib/plateforme.mjs) dit si un dossier peut lui être donné.
  const lus = [];
  const lireDisque = (lettre) => { lus.push(lettre); return {E: 'exFAT', F: 'FAT32', N: 'NTFS', R: 'ReFS', U: ' UDF\r\n'}[lettre] ?? ''; };
  const formats = [formatDuDisque('E:\\Rushes\\Japon', {windows: true, lire: lireDisque}), formatDuDisque('e:\\Autre dossier', {windows: true, lire: lireDisque})];
  essai('le format d’un disque est demandé à Windows par la lettre du lecteur, une seule fois par lecteur', formats.join() === 'exFAT,exFAT' && lus.join('') === 'E', {formats, lus});
  essai('FAT32, exFAT et UDF (le lecteur de Google Drive, une clé, un disque externe) ne gardent pas les droits d’accès ; NTFS et ReFS, oui',
    !gardeLesDroits('F:\\Mon Drive\\Dérush', {windows: true, lire: lireDisque}) && !gardeLesDroits('E:\\x', {windows: true, lire: lireDisque}) && !gardeLesDroits('U:\\x', {windows: true, lire: lireDisque})
    && gardeLesDroits('N:\\x', {windows: true, lire: lireDisque}) && gardeLesDroits('R:\\x', {windows: true, lire: lireDisque}), lus);
  essai('un partage réseau, un lecteur qui ne répond pas, un autre système que Windows : comme avant, le dossier est donné',
    gardeLesDroits('\\\\serveur\\partage\\x', {windows: true, lire: lireDisque}) && gardeLesDroits('Q:\\x', {windows: true, lire: () => { throw new Error('pas prêt'); }})
    && gardeLesDroits('/Volumes/Clé/x', {windows: false, lire: () => 'FAT32'}) && formatDuDisque('/Volumes/Clé/x', {windows: false, lire: () => 'FAT32'}) === '' && gardeLesDroits('', {windows: true, lire: lireDisque}));
  const fauxDisque = path.join(T, 'faux disque');
  process.env.DERUSH_ESSAI_SANS_DROITS = fauxDisque;
  const simules = [gardeLesDroits(fauxDisque), gardeLesDroits(path.join(fauxDisque, 'a', 'b')), gardeLesDroits(path.join(T, 'faux disque 2')), gardeLesDroits(T)];
  delete process.env.DERUSH_ESSAI_SANS_DROITS;
  essai('DERUSH_ESSAI_SANS_DROITS (les essais) : ce dossier et ce qu’il contient comptent comme un tel disque, pas son voisin ni son parent',
    simules.join() === 'false,false,true,true' && gardeLesDroits(fauxDisque), simules);
  if (WINDOWS) essai('sous Windows, le disque du dossier d’essai dit son vrai format', /^[A-Za-z0-9]{2,12}$/.test(formatDuDisque(T)), formatDuDisque(T));
  // ——— 3 ter. L'Explorateur, qui lit sa ligne de commande à sa façon ———
  // Les guillemets autour du chemin seul, et Node qui n'y touche plus. Avec ceux de Node (autour de « /select, » et du
  // chemin), l'Explorateur ouvrait « Documents » dès que le chemin avait un espace : « Mes vidéos », « Japon en été »…
  const {commandeOuvrir, commandeMontrer} = await lib('plateforme.mjs');
  const tel = {windowsVerbatimArguments: true};
  const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pieges = ['C:\\Users\\Hélène\\Vidéos\\Japon en été\\vidéos\\Le matin - TikTok.mp4', 'D:\\Japon,Tottori\\a.mp4', 'E:\\R&D 100% [v2]\\l’été.jpg', '\\\\nas\\Mes vidéos\\a.mp4'];
  essai('« Afficher dans le dossier » sous Windows : le chemin seul entre guillemets (espace, virgule, « & », « % », crochets, disque réseau)',
    pieges.every((f) => pareil(commandeMontrer(f, 'windows'), ['explorer', [`/select,"${f}"`], tel])), pieges.map((f) => commandeMontrer(f, 'windows')));
  essai('… un chemin écrit avec des « / » arrive avec des « \\ », et un guillemet ne ferme jamais le chemin',
    pareil(commandeMontrer('C:/Mes vidéos/a.mp4', 'windows')[1], ['/select,"C:\\Mes vidéos\\a.mp4"']) && pareil(commandeOuvrir('C:\\a" /root,"b', 'windows')[1], ['"C:\\a \\root,b"']), commandeOuvrir('C:\\a" /root,"b', 'windows'));
  essai('… sur Mac, le Finder montre le fichier ; sous Linux, son dossier s’ouvre', pareil(commandeMontrer('/Users/h/Mes vidéos/a.mp4', 'mac'), ['open', ['-R', '/Users/h/Mes vidéos/a.mp4']])
    && pareil(commandeMontrer('/home/h/Mes vidéos/a.mp4', 'linux'), ['xdg-open', ['/home/h/Mes vidéos']]), [commandeMontrer('/Users/h/a.mp4', 'mac'), commandeMontrer('/home/h/Mes vidéos/a.mp4', 'linux')]);
  // ——— 3 quater. Le navigateur de rendu, par son vrai chemin ———
  // Remotion cherche son navigateur à partir du dossier courant, donc par le lien node_modules du dossier de travail :
  // sous Windows, ce chemin passe vite 260 caractères (le nom du projet y est deux fois) et le navigateur ne démarre
  // plus. Dérush le nomme donc partout par son vrai chemin, celui du moteur, qui est court (navigateurRendu, lib/rendu.mjs).
  const {navigateurRendu} = await lib('rendu.mjs');
  const {lier} = await lib('plateforme.mjs');
  const poserNavigateur = (moteur, sous, age) => {
    const d = path.join(moteur, 'node_modules', '.remotion', 'chrome-headless-shell', ...sous);
    fs.mkdirSync(d, {recursive: true});
    const f = path.join(d, 'chrome-headless-shell.exe');
    fs.writeFileSync(f, 'faux navigateur');
    fs.writeFileSync(path.join(d, 'headless_lib_data.pak'), 'x');
    const quand = new Date(Date.now() - age * 86400000);
    fs.utimesSync(f, quand, quand);
    return fs.realpathSync(f);
  };
  const m1 = path.join(T, 'moteur ancien');
  const ancien = poserNavigateur(m1, ['win64', 'chrome-headless-shell-win64'], 30);
  fs.writeFileSync(path.join(m1, 'node_modules', '.remotion', 'chrome-headless-shell', 'VERSION'), '134');
  const m2 = path.join(T, 'moteur récent');
  const recent = poserNavigateur(m2, ['158.0.8127.2-remotion-v3', 'win64', 'chrome-headless-shell-win64'], 2);
  essai('le navigateur de rendu est trouvé dans les deux dispositions de Remotion (sans, puis avec le dossier de sa version)',
    navigateurRendu(m1) === ancien && navigateurRendu(m2) === recent, {ancien: navigateurRendu(m1), recent: navigateurRendu(m2)});
  const m3 = path.join(T, 'moteur mis à jour');
  poserNavigateur(m3, ['win64', 'chrome-headless-shell-win64'], 30);
  const neuf = poserNavigateur(m3, ['158.0.8127.2-remotion-v3', 'win64', 'chrome-headless-shell-win64'], 2);
  essai('un moteur mis à jour garde l’ancien navigateur : le plus récent est pris ; sans moteur, rien (null)',
    navigateurRendu(m3) === neuf && navigateurRendu(path.join(T, 'pas de moteur')) === null, navigateurRendu(m3));
  // comme dans un dossier de travail : le moteur atteint par un lien, au bout d'un chemin très long
  const profond = path.join(T, `Un projet au nom vraiment très long — ${'tour '.repeat(24).trim()}`, 'exports', `${'un-projet-au-nom-vraiment-tres-long'}-pack-20261212-000054`, 'remotion');
  fs.mkdirSync(profond, {recursive: true});
  const relie = lier(path.join(m2, 'node_modules'), path.join(profond, 'node_modules'));
  const parLeLien = path.join(profond, 'node_modules', '.remotion', 'chrome-headless-shell', '158.0.8127.2-remotion-v3', 'win64', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
  essai('par le lien d’un dossier de travail au nom long (plus de 260 caractères), il est rendu par son vrai chemin, celui du moteur',
    relie && parLeLien.length > 260 && fs.existsSync(parLeLien) && navigateurRendu(profond) === recent && fs.realpathSync(parLeLien) === recent && recent.length < parLeLien.length,
    {relie, longueur: parLeLien.length, rendu: navigateurRendu(profond)});
  if (WINDOWS) {
    // la raison du correctif, sur ce Windows : un programme au bout d'un chemin de plus de 260 caractères ne se lance
    // pas (ENOENT), son vrai chemin, si. Le jour où Windows saura le lancer, seul le vrai chemin reste à vérifier.
    const lienNode = path.join(profond, 'node-par-un-lien');
    lier(path.dirname(process.execPath), lienNode);
    const long = path.join(lienNode, path.basename(process.execPath));
    const parLong = spawnSync(long, ['-v'], {encoding: 'utf8', windowsHide: true});
    const parVrai = spawnSync(fs.realpathSync(long), ['-v'], {encoding: 'utf8', windowsHide: true});
    essai(`sous Windows, un programme se lance par son vrai chemin là où son chemin long de ${long.length} caractères ${parLong.error ? 'est refusé' : 'passe aussi'}`,
      long.length > 260 && parVrai.status === 0 && /^v\d+/.test(parVrai.stdout), {long: parLong.error?.code ?? parLong.status, vrai: parVrai.error?.code ?? parVrai.status});
  }
  // chaque endroit qui lance Remotion nomme son navigateur : les scripts du kit et l'export (browserExecutable), « Créer
  // la vidéo » et les animations de l'IA (--browser-executable), la configuration du kit pour « npx remotion »
  const lance = (f) => fs.readFileSync(path.join(D, f), 'utf8');
  const sansNavigateur = [
    ...['modeles/kit-remotion/rendre.mjs', 'modeles/kit-remotion/images.mjs', 'outils/exporter-ia.mjs'].filter((f) => !/ensureBrowser\(\)/.test(lance(f)) || !/realpathSync\(n\.path\)/.test(lance(f))
      || (lance(f).match(/avecNavigateur/g) ?? []).length < 3),
    ...['lib/rendu.mjs'].filter((f) => !/\.\.\.argNavigateur\(\)/.test(lance(f))),
    // une animation de l'IA ne passe plus par la ligne de commande de Remotion mais par le script de Dérush
    // (outils/rendre-animation.mjs), qui reçoit le navigateur par son vrai chemin et le redonne à Remotion
    ...['lib/animations-ia.mjs'].filter((f) => !/navigateurRendu\(\)/.test(lance(f)) || !/'--navigateur', navigateur/.test(lance(f))),
    ...['outils/rendre-animation.mjs'].filter((f) => !/browserExecutable: navigateurDonne/.test(lance(f))),
    ...['modeles/kit-remotion/remotion.config.ts'].filter((f) => !/Config\.setBrowserExecutable\(navigateur\)/.test(lance(f))),
  ];
  essai('chaque rendu Remotion nomme son navigateur par son vrai chemin (kit, export, Créer la vidéo, animations, configuration)', sansNavigateur.length === 0, sansNavigateur);
  essai('les outils du kit sont reposés à chaque demande dans un dossier de travail repris (rendre.mjs, recouper.mjs, images.mjs)',
    // (par copierDansAtelier : posés sans suivre un lien que l'IA aurait mis à leur place)
    ['rendre.mjs', 'recouper.mjs', 'images.mjs'].every((f) => lance('lib/claude.mjs').includes(`copierDansAtelier(path.join(kit, '${f}'), path.join(atelier, 'remotion', '${f}'));`)) && !/existsSync\(path\.join\(atelier, 'remotion', 'images\.mjs'\)\)/.test(lance('lib/claude.mjs')));
  // dans le code (les commentaires mis à part), chaque lancement de PowerShell est accompagné d'un appel à envPowerShell
  const sansEnv = [];
  for (const f of sources) {
    if (f.replace(/\\/g, '/') === 'outils/essai-windows.mjs') continue; // ce banc lance exprès un PowerShell sans la correction
    const t = fs.readFileSync(path.join(D, f), 'utf8').split('\n').filter((x) => !/^\s*(\/\/|\*|\/\*\*)/.test(x)).join('\n');
    const lancements = (t.match(/['"]powershell(?:\.exe)?['"]/g) ?? []).length;
    const proteges = (t.match(/(?<!function )envPowerShell\(/g) ?? []).length;
    if (lancements > proteges) sansEnv.push(`${f} : ${lancements} lancement(s) de PowerShell, ${proteges} avec envPowerShell`);
  }
  essai('chaque lancement de PowerShell prend son environnement à envPowerShell', sansEnv.length === 0, sansEnv);
  if (!WINDOWS) console.log('· hors Windows : le vrai PowerShell n’est pas lancé');
  else {
    // Le vrai PowerShell, deux fois en même temps depuis un dossier vide, avec le faux dossier personnel : une fois tel
    // quel (le témoin), une fois avec envPowerShell. Il n'écrit son cache que treize secondes après s'être servi d'un
    // module (ici Add-Type, comme garderEveille) : il faut le laisser vivre jusque-là.
    const commande = "Add-Type -Namespace DerushEssai -Name Horloge -MemberDefinition '[System.Runtime.InteropServices.DllImport(\"kernel32.dll\")] public static extern uint GetTickCount();'; Start-Sleep -Seconds 16";
    const laisse = (nom, env) => new Promise((ok) => {
      const travail = path.join(T, nom);
      fs.mkdirSync(travail);
      let p;
      try { p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', commande], {cwd: travail, env, stdio: 'ignore', windowsHide: true}); } catch { return ok(null); }
      p.on('error', () => ok(null));
      p.on('close', (code) => ok(code === 0 ? fs.readdirSync(travail) : null));
    });
    const env = {...process.env, HOME: maisonNue, USERPROFILE: maisonNue};
    delete env.PSModuleAnalysisCachePath;
    const [temoin, protege] = await Promise.all([laisse('powershell tel quel', env), laisse('powershell protégé', envPowerShell(env))]);
    if (!temoin || !protege) console.log('· PowerShell ne s’est pas lancé ici : le vrai lancement est sauté');
    else {
      if (!temoin.includes('Microsoft')) console.log('· ici, PowerShell n’écrit rien dans le dossier courant même sans la correction : l’essai suivant ne prouve rien');
      essai(`un vrai PowerShell lancé avec un faux dossier personnel ne laisse rien dans le dossier courant${temoin.includes('Microsoft') ? ' (sans la correction : un dossier « Microsoft »)' : ''}`,
        protege.length === 0, protege);
    }
  }

  // ——— 4. Les bancs et les IA de cet ordinateur ———
  // Un banc qui démarre Dérush sur un dossier d'essai (DERUSH_SUPPORT) peut atteindre une IA sans l'appeler lui-même : une
  // route du serveur (l'état de la colonne, Connexions, le catalogue des modèles) cherche claude, codex et agy. Sans
  // commande nommée, ce sont celles de l'ordinateur, avec le vrai compte de la personne. Chaque banc les nomme donc toutes.
  const sansNom = [];
  for (const f of fs.readdirSync(path.join(D, 'outils')).filter((x) => /^essai-.*\.mjs$/.test(x) && x !== 'essai-interface.mjs')) {
    const t = fs.readFileSync(path.join(D, 'outils', f), 'utf8').split('\n').filter((x) => !/^\s*(\/\/|\*|\/\*\*)/.test(x)).join('\n');
    if (!t.includes('DERUSH_SUPPORT')) continue;
    const manque = ['DERUSH_CLAUDE', 'DERUSH_CODEX', 'DERUSH_AGY'].filter((n) => !t.includes(n));
    if (manque.length) sansNom.push(`${f} : ${manque.join(', ')}`);
  }
  essai('chaque banc qui démarre Dérush nomme ses commandes d’IA (jamais celles de l’ordinateur)', sansNom.length === 0, sansNom);
} catch (e) {
  essai('les essais sont allés au bout', false, e.stack);
} finally {
  if (bons === total) fs.rmSync(T, {recursive: true, force: true});
  else console.log(`\nLe dossier d’essai est gardé pour comprendre : ${T}`);
}
console.log(`\n${bons} essais réussis sur ${total}`);
process.exit(bons === total ? 0 : 1);
