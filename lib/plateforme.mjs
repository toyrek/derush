// Dérush — ce qui change d'un système à l'autre (macOS, Windows, Linux), rangé au même endroit.
// Tout le reste du code appelle ces fonctions : il ne teste jamais lui-même process.platform.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';

export const SYSTEME = process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'windows' : 'linux';
export const MAC = SYSTEME === 'mac';
export const WINDOWS = SYSTEME === 'windows';
// Le fichier est posé exclusivement dans les applications à télécharger. Un clone reste géré par Git.
const marqueDistribution = new URL('../distribution.json', import.meta.url);
export const DISTRIBUTION = fs.existsSync(marqueDistribution);
// L’installateur Windows est le même pour tous les PC. Il regarde le vrai processeur au moment d’installer
// et l’écrit dans distribution.json. Sur Windows 11 ARM64, Node x64 est nécessaire au navigateur et au
// compositeur de Remotion : ce processus se croit donc sur un PC x64. Les mises à jour et les outils vidéo
// natifs suivent la cible que l’installateur a notée.
function cibleDistribution() {
  if (WINDOWS && DISTRIBUTION) {
    try { if (JSON.parse(fs.readFileSync(marqueDistribution, 'utf8')).cible === 'windows-arm64') return 'windows-arm64'; }
    catch { /* En cas de copie incomplète, conserver l’architecture du processus. */ }
  }
  return SYSTEME + '-' + os.arch();
}
export const CIBLE = cibleDistribution();
export const NOM_INSTALLATEUR = {
  'windows-x64': 'Derush-Windows.exe', 'windows-arm64': 'Derush-Windows.exe',
  'mac-arm64': 'Derush-macOS.dmg', 'mac-x64': 'Derush-macOS.dmg',
  'linux-x64': 'Derush-Linux-amd64.deb', 'linux-arm64': 'Derush-Linux-arm64.deb',
};
// Jusqu’à la 14.1, Windows avait un fichier par processeur. Ces deux noms restent publiés avec chaque version
// (le même fichier, recopié par outils/distribution/catalogue.mjs) : une copie installée avant cherche le sien
// pour se mettre à jour, et des liens déjà partagés y mènent encore.
export const ANCIENS_NOMS = {'Derush-Windows-x64.exe': 'windows-x64', 'Derush-Windows-arm64.exe': 'windows-arm64'};
// Le script qui choisit le bon paquet sous Debian et Ubuntu (outils/distribution/installer-linux.sh), tel qu’il est publié.
export const SCRIPT_LINUX = 'Derush-Linux.sh';
// Le script qui installe sur Mac sans passer par le navigateur (outils/distribution/installer-mac.sh), tel qu’il est
// publié : reçue par curl, l’app ne porte pas la marque « téléchargé d’internet » qui fait refuser sa première ouverture.
export const SCRIPT_MAC = 'Derush-macOS.sh';

/** Le numéro donné par Google Drive pour ordinateur, sans lire le contenu du fichier.
 * Un nom identique ou un numéro local provisoire ne suffit pas. */
export async function numeroFichierDrive(fichier) {
  let numero;
  try {
    if (WINDOWS) {
      numero = await fs.promises.readFile(fichier + ':user.drive.id', 'utf8');
    } else if (MAC) {
      numero = await new Promise((ok) => {
        const fils = spawn('/usr/bin/xattr', ['-p', 'com.google.drivefs.item-id#S', fichier], {timeout: 1800});
        let sortie = '';
        fils.stdout.on('data', b => { if (sortie.length < 256) sortie += b; });
        fils.once('error', () => ok(''));
        fils.once('close', code => ok(code === 0 ? sortie : ''));
      });
    }
  } catch { /* Cet attribut n’est pas disponible sur tous les volumes. */ }
  const id = String(numero ?? '').trim();
  return /^[\w-]{10,180}$/.test(id) ? id : null;
}
export const NOM_SYSTEME = {mac: 'macOS', windows: 'Windows', linux: 'Linux'}[SYSTEME];
const MAISON = os.homedir();

/** Le billet du relais privé reste lié à la session Windows. Rien en argument
 * ni dans l’environnement des IA. Les autres systèmes utilisent un fichier 0600. */
export function secretDeSession(valeur, ouvrir=false) {
  if (!WINDOWS) return valeur;
  const commande = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$texte=[Console]::In.ReadToEnd()',
    '$portee=[Security.Cryptography.DataProtectionScope]::CurrentUser',
    ouvrir ? '$octets=[Convert]::FromBase64String($texte)' : '$octets=[Text.Encoding]::UTF8.GetBytes($texte)',
    ouvrir ? '$lu=[Security.Cryptography.ProtectedData]::Unprotect($octets,$null,$portee)' : '$lu=[Security.Cryptography.ProtectedData]::Protect($octets,$null,$portee)',
    ouvrir ? '[Console]::Write([Text.Encoding]::UTF8.GetString($lu))' : '[Console]::Write([Convert]::ToBase64String($lu))',
  ].join(';');
  const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',commande],
    {input:valeur,encoding:'utf8',timeout:12000,windowsHide:true,env:envPowerShell()});
  if (r.status!==0 || !r.stdout) throw new Error('Impossible de lire ou protéger le billet sur cette session Windows.');
  return r.stdout;
}

/** Le dossier où Dérush range ses moteurs, ses clés et ses réglages (jamais dans les projets). */
export function dossierSupport() {
  if (process.env.DERUSH_SUPPORT) return process.env.DERUSH_SUPPORT;
  if (MAC) return path.join(MAISON, 'Library', 'Application Support', 'Dérush');
  if (WINDOWS) return path.join(process.env.APPDATA || path.join(MAISON, 'AppData', 'Roaming'), 'Dérush');
  return path.join(process.env.XDG_DATA_HOME || path.join(MAISON, '.local', 'share'), 'derush');
}
/** Ces chemins ne changent que pour les processus de Dérush, jamais pour le reste de l'ordinateur. */
export function dossierVideoPortable(version, cible = CIBLE) {
  return path.join(dossierSupport(), 'moteurs', 'ffmpeg', version + '-' + cible);
}
export function preparerCheminsDistribution() {
  if (!DISTRIBUTION) return;
  const {version} = JSON.parse(fs.readFileSync(new URL('./ffmpeg-portable.json', import.meta.url), 'utf8'));
  const bin = path.dirname(process.execPath);
  const env = pathAvec([bin, dossierVideoPortable(version)]);
  process.env.PATH = env[Object.keys(env).find((k) => k.toUpperCase() === 'PATH')];
  // npm est fourni avec Node. Le cache et les outils ajoutés restent chez la personne.
  const uv = path.join(bin, WINDOWS ? 'uv.exe' : 'uv');
  if (fs.existsSync(uv)) process.env.DERUSH_UV ??= uv;
}
/** La passerelle locale publiée par NVIDIA Broadcast quand son serveur MCP est activé. */
export function fichierPasserelleBroadcast() {
  return WINDOWS && process.env.APPDATA ? path.join(process.env.APPDATA, 'nvidia-broadcast', 'gateway.json') : null;
}
export const programmeLocal = (nom) => WINDOWS ? nom + '.exe' : nom;
/**
 * L'environnement à donner à tout PowerShell que Dérush lance. Windows cherche le dossier local de la personne sous son
 * dossier personnel (« AppData\Local ») ; s'il n'y est pas (un faux dossier personnel : les bancs d'essai, une instance
 * lancée à part), PowerShell n'a plus où ranger son cache des modules et l'écrit dans le dossier courant, une dizaine
 * de secondes après son départ : un dossier « Microsoft\Windows\PowerShell » apparaissait dans le dépôt, ou là où
 * Dérush avait été lancé. Dans ce cas seulement, ce cache est coupé (« nul », la valeur que Microsoft donne pour cela).
 * Avec un vrai dossier personnel, et ailleurs que sous Windows, l'environnement revient tel quel.
 */
export function envPowerShell(env = process.env, windows = WINDOWS) {
  if (!windows || env.PSModuleAnalysisCachePath) return env;
  return fs.existsSync(path.join(env.USERPROFILE || MAISON, 'AppData', 'Local')) ? env : {...env, PSModuleAnalysisCachePath: 'nul'};
}
/** Distribution officielle du relais HTTPS de voix, téléchargée dans le dossier des moteurs. */
export function distributionTunnelVoix() {
  const arch={x64:'amd64',arm64:'arm64',arm:'arm',ia32:'386'}[process.arch];
  if(!arch)return null;
  if(MAC)return 'cloudflared-darwin-'+arch+'.tgz';
  if(WINDOWS)return 'cloudflared-windows-'+(arch==='arm64'?'amd64':arch)+'.exe';
  return 'cloudflared-linux-'+arch;
}
export const pythonIsole = (dossier) => WINDOWS ? path.join(dossier, 'Scripts', 'python.exe') : path.join(dossier, 'bin', 'python');
/** Le dossier des projets : Vidéos/Dérush (Movies sur Mac ; sous Linux, le dossier Vidéos que le bureau déclare). */
export function dossierVideos() {
  if (MAC) return path.join(MAISON, 'Movies');
  const connus = ['Videos', 'Vidéos'].map((d) => path.join(MAISON, d));
  // une bibliothèque déjà créée reste où elle est : les projets ne changent jamais de place tout seuls
  const deja = connus.find((d) => fs.existsSync(path.join(d, 'Dérush')));
  if (deja) return deja;
  if (!WINDOWS) {
    try {
      // « Vídeos », « Video »… : le nom dépend de la langue du bureau
      const d = spawnSync('xdg-user-dir', ['VIDEOS'], {encoding: 'utf8'}).stdout?.trim();
      if (d && path.resolve(d) !== path.resolve(MAISON) && fs.existsSync(d)) return d;
    } catch { /* pas de xdg-user-dir */ }
  }
  return connus.find((d) => fs.existsSync(d)) ?? connus[0];
}
/** Le dossier de musique de la personne : Music (Mac, Windows), ou celui que le bureau déclare sous Linux. */
export function dossierMusique() {
  if (MAC || WINDOWS) return path.join(MAISON, 'Music');
  try {
    const d = spawnSync('xdg-user-dir', ['MUSIC'], {encoding: 'utf8'}).stdout?.trim();
    if (d && d !== MAISON && fs.existsSync(d)) return d;
  } catch { /* pas de xdg-user-dir */ }
  for (const d of ['Music', 'Musique']) if (fs.existsSync(path.join(MAISON, d))) return path.join(MAISON, d);
  return path.join(MAISON, 'Music');
}
/** Le journal de l'app. */
export function fichierJournal() {
  if (MAC) return path.join(MAISON, 'Library', 'Logs', 'Dérush.log');
  return path.join(dossierSupport(), 'derush.log');
}

/** Le nom d'une commande npm/npx : sous Windows ce sont des scripts .cmd, lancés par l'interpréteur de commandes. */
export const commandeNode = (nom) => (WINDOWS ? `${nom}.cmd` : nom);

// ——— Lancer un « .cmd » sous Windows sans abîmer ses arguments ———
// Un « .cmd » ou un « .bat » ne se lance que par l'interpréteur de commandes (cmd.exe). Avec spawn(…, {shell: true}),
// Node colle les arguments tels quels : un chemin avec une espace (« …\Nouveau projet\… ») est coupé en deux (« Settings
// file not found: …\Nouveau »), et & | < > ^ % sont interprétés. On écrit donc la ligne nous-mêmes : chaque argument
// entre guillemets, ses caractères spéciaux échappés (la méthode éprouvée de cross-spawn, d'après https://qntm.org/cmd),
// et cmd.exe la reçoit telle quelle (windowsVerbatimArguments). Un script qui renvoie ses arguments à un autre programme
// (« %* », comme les « .cmd » de npm) les fait relire une seconde fois par cmd.exe : ils sont alors échappés deux fois.
const SPECIAUX_CMD = /([()\][%!^"`<>&|;, *?])/g;
/**
 * Un argument écrit pour cmd.exe : entre guillemets, « \ » et « " » protégés pour le programme, le reste échappé par « ^ ».
 * Un retour à la ligne devient une espace : cmd.exe arrête sa lecture là, et le script ne recevait ni la fin de cet
 * argument ni aucun des suivants (les options de protection posées après la demande faite à une IA, par exemple), sans
 * la moindre erreur.
 */
export function argumentPourCmd(arg, deuxFois = false) {
  let a = String(arg).replace(/[\r\n]+/g, ' ');
  a = a.replace(/(?=(\\+?)?)\1"/g, '$1$1\\"'); // des « \ » suivis d'un « " » : les « \ » doublés, le « " » échappé
  a = a.replace(/(?=(\\+?)?)\1$/, '$1$1'); // des « \ » à la fin, juste avant le « " » qui fermera : doublés
  a = `"${a}"`.replace(SPECIAUX_CMD, '^$1');
  return deuxFois ? a.replace(SPECIAUX_CMD, '^$1') : a;
}
/** La ligne donnée à « cmd.exe /d /s /c » pour lancer le script `cmd` avec `args` (exportée pour les essais). */
export function ligneCmd(cmd, args, deuxFois) {
  return [path.normalize(String(cmd)).replace(SPECIAUX_CMD, '^$1'), ...args.map((a) => argumentPourCmd(a, deuxFois))].join(' ');
}
/**
 * Ce qu'il faut donner à spawn pour lancer `cmd` avec `args` : tel quel partout (sans interpréteur de commandes), sauf
 * un « .cmd » ou un « .bat » sous Windows, lancé par cmd.exe avec une ligne protégée. Renvoie {cmd, args, options}.
 */
export function preparerLancement(cmd, args = [], options = {}) {
  const {shell, ...reste} = options;
  if (!WINDOWS || !/\.(cmd|bat)$/i.test(String(cmd))) return {cmd, args, options: {...reste, shell: false}};
  let renvoie = true;
  try { renvoie = fs.readFileSync(cmd, 'utf8').includes('%*'); } catch { /* trouvé par le PATH (« npx.cmd ») : par prudence, deux fois */ }
  return {cmd: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', `"${ligneCmd(cmd, args, renvoie)}"`], options: {...reste, shell: false, windowsVerbatimArguments: true}};
}

/**
 * « where », par son chemin entier. Sous Windows, « where nom » regarde d'abord dans le dossier courant : celui d'un
 * montage, quand une commande de Dérush y est lancée pour une IA en bac à sable (par le relais), et cette IA y écrit ce
 * qu'elle veut. Un programme posé là sous le nom de « git », « uv » ou « nvidia-smi » était rendu avant le vrai, puis
 * lancé hors du bac à sable. « $PATH:nom » ne cherche que dans les dossiers du PATH.
 */
const WHERE = (() => {
  const systeme = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'where.exe');
  return fs.existsSync(systeme) ? systeme : 'where';
})();
const chercherDansLePath = (nom) => (WINDOWS ? spawnSync(WHERE, [`$PATH:${nom}`], {encoding: 'utf8', windowsHide: true}) : spawnSync('which', [nom], {encoding: 'utf8'}));
/** Cherche une commande dans le PATH (comme `which` ou `where`). */
export function trouver(nom) {
  const r = chercherDansLePath(nom);
  if (r.status !== 0) return null;
  return r.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean) ?? null;
}

/** Le CLI de Higgsfield installé par npm ou directement. Les consignes ne passent jamais par cmd.exe. */
export function programmeHiggsfield(moteur) {
  if (moteur) {
    const prive = path.join(moteur, 'cli', 'node_modules', '@higgsfield', 'cli', 'vendor', WINDOWS ? 'hf.exe' : 'hf');
    if (fs.existsSync(prive) && fs.lstatSync(prive).isFile()) return prive;
  }
  const commande = trouver('higgsfield');
  if (!commande || !WINDOWS) return commande;
  if (/\.exe$/i.test(commande)) return commande;
  const binaire = path.join(path.dirname(commande), 'node_modules', '@higgsfield', 'cli', 'vendor', 'hf.exe');
  return fs.existsSync(binaire) ? binaire : null;
}

/**
 * Le programme « tar ». Sous Windows, celui du système (livré depuis Windows 10 : il comprend « C:\… » et lit aussi
 * les zip), par son chemin entier. Un autre « tar » peut passer devant lui dans le PATH : celui de Git, quand Dérush
 * est lancé depuis Git Bash ou par une IA qui travaille dans ce terminal. Celui-là prend « C: » pour le nom d'une
 * machine distante (« Cannot connect to C: ») et aucune archive ne s'ouvre.
 */
export const TAR = (() => {
  if (!WINDOWS) return 'tar';
  const systeme = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  return fs.existsSync(systeme) ? systeme : 'tar';
})();

/**
 * La commande qui compresse un dossier en .zip : `{cmd, args, cwd}`, à lancer telle quelle. Le zip contient le dossier
 * lui-même (son nom, puis ce qu'il contient). `sauf` : des sous-dossiers à laisser dehors, écrits avec « / » depuis
 * le dossier (« remotion/node_modules »). Windows n'a pas de commande « zip » : le tar du système l'écrit, avec ses
 * noms en UTF-8 (sans cette option, « marché » devient « march‚ » une fois ouvert dans l'Explorateur). Ailleurs,
 * « zip » garde les liens tels quels (« -y »).
 */
export function commandeZip(dossier, zip, {sauf = []} = {}) {
  const nom = path.basename(dossier);
  const cwd = path.dirname(dossier);
  if (WINDOWS) return {cmd: TAR, args: ['--format', 'zip', '--options', 'zip:hdrcharset=UTF-8', '-c', '-f', zip, ...sauf.flatMap((s) => ['--exclude', s]), '-C', cwd, nom], cwd};
  return {cmd: 'zip', args: ['-r', '-y', '-q', zip, nom, ...sauf.flatMap((s) => ['-x', `${nom}/${s}/*`])], cwd};
}

let memoPython = null;
/**
 * Le Python 3 de l'ordinateur, ou null. Sous Windows, « where python » rend aussi le raccourci du Microsoft Store
 * (…\Microsoft\WindowsApps\python.exe) : sans Python installé, c'est un leurre qui répond « Python est introuvable »
 * au lieu de travailler. Seul un programme qui dit « Python 3 » est donc gardé (« --version » n'ouvre jamais la
 * boutique). Ailleurs, rien n'est lancé : sur un Mac neuf, « python3 » propose d'installer les outils d'Apple.
 * Un Python trouvé est gardé jusqu'à la fin du lancement ; une absence se revérifie (il a pu être installé depuis).
 */
export function trouverPython() {
  if (memoPython) return memoPython;
  if (!WINDOWS) return (memoPython = trouver('python3') ?? trouver('python'));
  for (const nom of ['python', 'python3']) {
    const r = chercherDansLePath(nom);
    if (r.status !== 0) continue;
    for (const chemin of r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      const v = spawnSync(chemin, ['--version'], {encoding: 'utf8', timeout: 5000, windowsHide: true});
      if (v.status === 0 && /^Python 3\./.test(`${v.stdout}${v.stderr}`.trim())) return (memoPython = chemin);
    }
  }
  return null;
}

let memoNvidia;
let nvidiaSmi = null;
/**
 * La carte graphique NVIDIA de cet ordinateur, si elle a son pilote : `nvidia-smi` (livré avec le pilote, sous Windows
 * et Linux ; jamais sur un Mac) dit son nom, sa mémoire et la version du pilote. Rend {nom, memoire_mo, pilote} ou null.
 * Gardé jusqu'à la fin du lancement. `DERUSH_SANS_NVIDIA=1` fait comme s'il n'y en avait pas (les essais).
 */
export function carteNvidia() {
  if (memoNvidia !== undefined) return memoNvidia;
  memoNvidia = null;
  if (MAC || process.env.DERUSH_SANS_NVIDIA === '1') return memoNvidia;
  const exe = trouver('nvidia-smi') ?? (WINDOWS ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe') : null);
  if (!exe || !fs.existsSync(exe)) return memoNvidia;
  const r = spawnSync(exe, ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'], {encoding: 'utf8', windowsHide: true, timeout: 15000});
  const [nom, memoire, pilote] = r.status === 0 ? String(r.stdout).split(/\r?\n/)[0].split(',').map((s) => s.trim()) : [];
  if (nom) {
    memoNvidia = {nom, memoire_mo: Number(memoire) || 0, pilote: pilote ?? ''};
    nvidiaSmi = exe;
  }
  return memoNvidia;
}

/**
 * La mémoire libre de cette carte à cet instant, en Mo : ce que les autres programmes n'occupent pas. null sans carte,
 * ou si nvidia-smi ne répond pas. Jamais gardée : elle change d'un instant à l'autre.
 */
export function memoireLibreNvidia() {
  if (!carteNvidia() || !nvidiaSmi) return null;
  const r = spawnSync(nvidiaSmi, ['--query-gpu=memory.free', '--format=csv,noheader,nounits'], {encoding: 'utf8', windowsHide: true, timeout: 15000});
  const libre = r.status === 0 ? Number(String(r.stdout).split(/\r?\n/)[0].trim()) : NaN;
  return Number.isFinite(libre) && libre >= 0 ? libre : null;
}

// ——— un disque qui ne garde pas de droits d'accès (Windows) ———
/** Les formats de disque où Windows ne garde aucun droit d'accès (pas d'« ACL »). */
const FORMATS_SANS_DROITS = new Set(['FAT', 'FAT12', 'FAT16', 'FAT32', 'EXFAT', 'UDF', 'CDFS']);
const memoFormats = new Map(); // lecteur (« H: ») → {format, le}
/** Le format du lecteur d'une lettre, demandé à Windows (« NTFS », « FAT32 », « exFAT »…) ; '' s'il ne répond pas. */
function lireFormatWindows(lettre) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `try { (New-Object System.IO.DriveInfo '${lettre}:\\').DriveFormat } catch { '' }`],
    {encoding: 'utf8', windowsHide: true, timeout: 12000, env: envPowerShell()});
  return r.status === 0 ? String(r.stdout ?? '').trim() : '';
}
/**
 * Le format du disque où est ce dossier, sous Windows (« NTFS », « FAT32 », « exFAT »…). '' ailleurs que sous Windows,
 * pour un partage réseau, un lecteur débranché, ou quand Windows ne répond pas. Gardé dix minutes par lecteur (un
 * disque externe se débranche, un autre prend sa lettre).
 */
export function formatDuDisque(dossier, {windows = WINDOWS, lire = lireFormatWindows} = {}) {
  if (!windows || !dossier) return '';
  let d = String(dossier);
  try { d = fs.realpathSync(d); } catch { /* pas encore créé : le chemin tel quel */ }
  const lettre = /^([A-Za-z]):/.exec(path.win32.resolve(d))?.[1]?.toUpperCase();
  if (!lettre) return '';
  const connu = memoFormats.get(lettre);
  if (connu && Date.now() - connu.le < 600_000) return connu.format;
  let format = '';
  try { format = String(lire(lettre) ?? '').trim(); } catch { /* inconnu */ }
  memoFormats.set(lettre, {format, le: Date.now()});
  return format;
}
/**
 * Ce dossier est-il sur un disque qui garde des droits d'accès ? Sous Windows, le bac à sable de Codex pose un droit
 * d'écriture sur chaque dossier qu'on lui donne. Sur un disque FAT32 ou exFAT (le lecteur de « Google Drive pour
 * ordinateur », une clé, un disque externe), Windows refuse (« SetSecurityInfo failed: 87 »), et Codex refuse alors
 * TOUTES ses commandes, même celles qui ne touchent pas ce dossier (« setup refresh had errors ») : vu le 11 déc. 2026
 * avec Codex 0.177.1, où GPT-6.3 Astra n'a pas pu lire un seul fichier de son montage parce que le dossier « Dérush »
 * du Drive lui était donné en écriture. true ailleurs que sous Windows, et quand on ne sait pas (comme avant).
 * `DERUSH_ESSAI_SANS_DROITS=<dossier>` : tout ce qui est dans ce dossier compte comme un tel disque (les essais).
 */
export function gardeLesDroits(dossier, options = {}) {
  const essai = process.env.DERUSH_ESSAI_SANS_DROITS;
  if (essai && dossier) {
    const rel = path.relative(path.resolve(essai), path.resolve(String(dossier)));
    if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) return false;
  }
  return !FORMATS_SANS_DROITS.has(formatDuDisque(dossier, options).toUpperCase());
}

/**
 * Git, même quand celui du PATH refuse de marcher : sur Mac, /usr/bin/git s'arrête si la licence de Xcode n'a pas été
 * acceptée, alors que celui des outils Apple, appelé directement, marche.
 */
let gitTrouve = null; // on ne retient qu'un Git qui marche (un Git installé pendant que Dérush tourne sera vu)
let gitAbsentJusqua = 0; // … et un échec, cinq minutes : la question revient souvent, et la réponse ne change pas si vite
/**
 * Sur Mac, /usr/bin/git n'est qu'un relais : sans les outils de développement d'Apple, le lancer fait apparaître la
 * fenêtre de macOS « installer les outils de développement », que personne n'a demandée. « xcode-select -p », lui,
 * n'ouvre jamais rien : il dit seulement où sont ces outils, s'ils sont là.
 */
function outilsAppleInstalles() {
  if (fs.existsSync('/Library/Developer/CommandLineTools/usr/bin/git')) return true;
  try {
    const r = spawnSync('/usr/bin/xcode-select', ['-p'], {encoding: 'utf8', timeout: 5000});
    const d = r.status === 0 ? String(r.stdout ?? '').trim() : '';
    return !!d && fs.existsSync(path.join(d, 'usr', 'bin', 'git'));
  } catch { return false; }
}
/** `frais` : la personne vient de demander une vérification (on ne se fie pas à un échec retenu). */
export function trouverGit({frais = false} = {}) {
  if (gitTrouve) return gitTrouve;
  if (!frais && Date.now() < gitAbsentJusqua) return null;
  const candidats = [trouver('git'), ...(MAC ? ['/Library/Developer/CommandLineTools/usr/bin/git', '/Applications/Xcode.app/Contents/Developer/usr/bin/git'] : [])];
  for (const g of new Set(candidats.filter(Boolean))) {
    if (MAC && g === '/usr/bin/git' && !outilsAppleInstalles()) continue;
    try { if (spawnSync(g, ['--version'], {encoding: 'utf8', timeout: 10000}).status === 0) return (gitTrouve = g); } catch { /* celui-là ne marche pas */ }
  }
  gitAbsentJusqua = Date.now() + 5 * 60e3;
  return null;
}

/**
 * Un chemin à écrire dans un fichier .cmd (Windows). cmd.exe lit ces fichiers dans la page de code de la console, pas
 * en UTF-8 : « Dérush » ou « Hélène », écrits tels quels, y deviennent illisibles et le programme n'est pas trouvé. Le
 * chemin part donc du dossier du .cmd (« %~dp0 », que Windows remplace lui-même) : les dossiers communs aux deux,
 * accents compris, ne sont plus écrits. Sur un autre lecteur, le chemin reste entier.
 */
export function cheminCmd(dossierDuCmd, cible) {
  const rel = path.win32.relative(String(dossierDuCmd), String(cible));
  const c = !rel || path.win32.isAbsolute(rel) ? String(cible) : `%~dp0${rel}`;
  return c.replace(/%(?!~dp0)/g, '%%'); // un « % » du chemin, doublé : sinon cmd.exe y verrait une variable
}
/**
 * Le texte d'un fichier .cmd : les fins de ligne de Windows. S'il reste un caractère hors de l'ASCII (un chemin qui
 * n'a pas pu partir du dossier du .cmd), la console passe d'abord en UTF-8, pour que la suite soit lue comme elle est écrite.
 */
export function texteCmd(texte) {
  const t = String(texte).replace(/\r?\n/g, '\n');
  const ascii = /^[\x00-\x7f]*$/.test(t);
  return (ascii ? t : t.replace(/^(@echo off\n)?/, '$1@chcp 65001 >nul 2>&1\n')).replace(/\n/g, '\r\n');
}

/** Ajoute des dossiers en tête du PATH (séparateur propre au système). */
export function pathAvec(dossiers, env = process.env) {
  const cle = WINDOWS ? Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'Path' : 'PATH';
  const actuel = (env[cle] ?? '').split(path.delimiter);
  return {...env, [cle]: [...new Set([...dossiers, ...actuel])].filter(Boolean).join(path.delimiter)};
}

/** Uniquement sur le clic « Ouvrir dans OpenToonz », avec la scène que Dérush vient d’écrire. */
export function ouvrirSceneToonz(dossier,scene) {
  const app = path.join(dossier,'app',programmeLocal('OpenToonz'));
  if (!WINDOWS || !fs.lstatSync(app,{throwIfNoEntry:false})?.isFile()) return false;
  return lancerDetache(app,['-TOONZROOT',path.join(dossier,'donnees'),scene],{cwd:path.dirname(app)});
}

/** Un environnement sans les clés : ce qui ouvre une page ou un dossier (et le navigateur derrière) n'en a jamais besoin. */
export function envSansSecrets(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !/(^|_)(API_?KEY\w*|KEY|CLE|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?)$/i.test(k)));
}
/**
 * Lance un programme qui vit sa vie (le navigateur, le Finder, une fenêtre) sans l'attendre. S'il manque (pas de
 * xdg-open sur un Linux minimal…), Dérush le note dans son journal et continue : sans écoute, l'erreur l'arrêterait net.
 */
function lancerDetache(cmd, args, options = {}) {
  try {
    // jamais « windowsHide » ici : sous Windows, rundll32 et l'Explorateur ouvriraient leur fenêtre cachée
    const p = spawn(cmd, args, {detached: true, stdio: 'ignore', env: envSansSecrets(), ...options});
    p.on('error', (e) => console.warn(`${new Date().toISOString()} Impossible de lancer « ${cmd} » : ${e.message}`));
    p.unref();
    return true;
  } catch (e) {
    console.warn(`${new Date().toISOString()} Impossible de lancer « ${cmd} » : ${e.message}`);
    return false;
  }
}
/**
 * Ce qui ouvre `cible` sur ce système : [commande, arguments, options de lancement]. Sous Windows, jamais par cmd.exe
 * (« start ») : un « & » dans une adresse y couperait le lien et lancerait la suite comme une commande, et « %NOM% » y
 * serait remplacé par la variable du même nom (une clé, par exemple). rundll32 et l'Explorateur reçoivent la cible telle
 * quelle.
 */
export function commandeOuvrir(cible, systeme = SYSTEME) {
  const c = String(cible);
  if (systeme === 'mac') return ['open', [c]];
  if (systeme === 'windows') return /^https?:/i.test(c) ? ['rundll32', ['url.dll,FileProtocolHandler', c]] : explorateur('', c);
  return ['xdg-open', [c]];
}
/**
 * La ligne de l'Explorateur de Windows, qui la lit à sa façon : le chemin est TOUJOURS entre guillemets, et lui seul.
 * Node n'en met que s'il y a un espace, et alors autour de tout l'argument (« "/select,C:\Mes vidéos\a.mp4" ») :
 * l'Explorateur ne le comprenait pas et ouvrait « Documents » à la place (mesuré le 23 déc. 2026 ; un chemin sans espace
 * marchait, d'où un défaut resté longtemps invisible). Une virgule sans espace (« Japon,Tottori ») l'égarait aussi.
 */
function explorateur(option, chemin) {
  return ['explorer', [`${option}"${path.win32.normalize(chemin).replaceAll('"', '')}"`], {windowsVerbatimArguments: true}];
}
/** Ce qui montre un fichier dans son dossier : sélectionné dans le Finder ou l'Explorateur ; son dossier ouvert ailleurs. */
export function commandeMontrer(fichier, systeme = SYSTEME) {
  if (systeme === 'mac') return ['open', ['-R', String(fichier)]];
  if (systeme === 'windows') return explorateur('/select,', String(fichier));
  return commandeOuvrir(path.dirname(String(fichier)), systeme);
}
/**
 * Ouvre un fichier, un dossier ou une adresse avec l'app par défaut. Une adresse ouverte est notée dans le journal.
 * Renvoie false si ce système n'a pas de quoi ouvrir (rien n'est lancé).
 */
export function ouvrir(cible) {
  if (/^https?:/i.test(String(cible))) {
    let hote = '';
    try { hote = new URL(cible).host; } catch { /* adresse illisible */ }
    console.log(`${new Date().toISOString()} Dérush ouvre ${hote || 'une page'} dans le navigateur.`);
  }
  const [cmd, args, options] = commandeOuvrir(cible);
  if (!MAC && !WINDOWS && !trouver(cmd)) {
    console.warn(`${new Date().toISOString()} Rien pour ouvrir un dossier ou une page sur ce système (${cmd} manque : paquet xdg-utils).`);
    return false;
  }
  return lancerDetache(cmd, args, options);
}

/**
 * Un environnement où un programme ne peut pas ouvrir le navigateur : les commandes qui l'ouvrent (open, xdg-open,
 * rundll32…) sont remplacées, en tête du PATH, par des commandes qui ne font rien sauf noter la demande. Pour les
 * vérifications faites sans que la personne le demande (l'état de Gemini, par exemple) : une commande qui voudrait
 * qu'on se connecte ne doit jamais ouvrir une page toute seule. Renvoie {env, demande()} : demande() dit si le
 * programme a voulu ouvrir une page.
 */
export function envSansNavigateur(env = process.env) {
  const dossier = path.join(dossierSupport(), 'bin-sans-navigateur');
  const marque = path.join(dossier, 'demande.txt');
  try {
    fs.mkdirSync(dossier, {recursive: true});
    if (WINDOWS) {
      // « %~dp0 » : le dossier de ce .cmd, donné par Windows (un chemin avec accent, écrit ici, serait mal lu par cmd.exe)
      for (const n of ['rundll32', 'explorer']) fs.writeFileSync(path.join(dossier, `${n}.cmd`), `@echo demande>>"%~dp0${path.basename(marque)}"\r\n@exit /b 0\r\n`);
    } else {
      const script = `#!/bin/sh\necho "$*" >> "${marque.replace(/"/g, '\\"')}"\nexit 0\n`;
      for (const n of ['open', 'xdg-open', 'x-www-browser', 'www-browser', 'sensible-browser', 'gio']) fs.writeFileSync(path.join(dossier, n), script, {mode: 0o755});
    }
    fs.rmSync(marque, {force: true});
  } catch { /* dossier en lecture seule : on garde l'environnement tel quel */ }
  const e = pathAvec([dossier], env);
  e.BROWSER = WINDOWS ? 'rem' : 'true';
  return {env: e, demande: () => fs.existsSync(marque)};
}

/** Sous Windows, la copie native de certains Node 22 déforme les accents. Avec un filtre, Node visite les chemins en Unicode. */
export function copierDossier(source, destination, filtre) {
  fs.cpSync(source, destination, {recursive: true, filter: filtre ?? (WINDOWS ? () => true : undefined)});
}

/**
 * Clone un fichier sans le copier (APFS sur Mac, reflink sur Linux) : instantané, sans place prise, et le clone peut
 * être modifié sans toucher à l'original. Seulement sur le même disque. Renvoie true si c'est fait (sinon rien n'est écrit).
 */
export function cloner(src, dst) {
  try {
    if (fs.statSync(src).dev !== fs.statSync(path.dirname(dst)).dev) return Promise.resolve(false);
  } catch { return Promise.resolve(false); }
  if (MAC) {
    // Node copie vraiment sur Mac (son option de clone n'y est pas faite) : « cp -c » passe par clonefile(2)
    return new Promise((ok) => {
      const p = spawn('/bin/cp', ['-c', src, dst], {stdio: 'ignore'});
      p.on('error', () => ok(false));
      p.on('close', (code) => { if (code !== 0) { try { fs.rmSync(dst, {force: true}); } catch { /* rien d'écrit */ } } ok(code === 0); });
    });
  }
  if (WINDOWS) return Promise.resolve(false);
  return fs.promises.copyFile(src, dst, fs.constants.COPYFILE_FICLONE_FORCE).then(() => true, () => false);
}

/** Montre un fichier dans le Finder / l'Explorateur (sélectionné), ou ouvre un dossier. */
export function montrer(chemin) {
  let estFichier = false;
  try { estFichier = fs.statSync(chemin).isFile(); } catch { /* absent */ }
  if (!estFichier) return ouvrir(chemin);
  return MAC || WINDOWS ? lancerDetache(...commandeMontrer(chemin)) : ouvrir(path.dirname(chemin));
}

/**
 * La corbeille où peut aller `d` (Mac, Linux) : celle du dossier personnel, ou, si `d` est sur un autre disque (un SSD
 * externe), celle de ce disque — un dossier ne se déplace pas d'un disque à l'autre par un simple renommage. Le Finder
 * et les bureaux Linux montrent ces corbeilles avec l'autre. Renvoie {corbeille, haut} (haut : le haut du disque, ou null).
 */
export function corbeilleDe(d, {maison = MAISON, mac = MAC} = {}) {
  const perso = mac ? path.join(maison, '.Trash') : path.join(process.env.XDG_DATA_HOME || path.join(maison, '.local', 'share'), 'Trash');
  let disque;
  try {
    disque = fs.statSync(d).dev;
    if (disque === fs.statSync(maison).dev) return {corbeille: perso, haut: null};
  } catch { return {corbeille: perso, haut: null}; }
  // le haut du disque : le dernier dossier parent qui est encore dessus
  let haut = path.dirname(path.resolve(d));
  for (;;) {
    const parent = path.dirname(haut);
    if (parent === haut) break;
    try { if (fs.statSync(parent).dev !== disque) break; } catch { break; }
    haut = parent;
  }
  const moi = process.getuid?.() ?? 0;
  return {corbeille: mac ? path.join(haut, '.Trashes', String(moi)) : path.join(haut, `.Trash-${moi}`), haut};
}

/**
 * Met un dossier à la corbeille du système (récupérable) : la Corbeille du Mac, la Corbeille de Windows, ou celle du
 * bureau Linux (spécification freedesktop).
 */
export function mettreDossierALaCorbeille(d) {
  const nom = path.basename(d);
  if (WINDOWS) {
    // le chemin passe par une variable : écrit dans le script, une apostrophe courbe (« L’été ») y fermerait la chaîne
    // Avant de demander la corbeille, on regarde si elle peut prendre ce dossier. Windows, à qui l'on demande de ne poser
    // aucune question (« OnlyErrorDialogs »), efface sinon le dossier pour de bon, sans rien dire, et Dérush annonçait un
    // projet « à la corbeille » : sur un disque sans corbeille (disque réseau, clé USB, carte mémoire), avec une corbeille
    // coupée dans Windows, ou pour un dossier plus gros qu'elle (sa taille, en Mo, est dans le registre ; les liens du
    // dossier ne sont pas suivis pour le peser). DERUSH_ESSAI_CORBEILLE_MO : la taille de la corbeille, pour les essais.
    const ps = `$ErrorActionPreference = 'Stop'
$d = $env:DERUSH_DOSSIER
$racine = [IO.Path]::GetPathRoot($d)
if ($racine.StartsWith('\\\\') -or ([IO.DriveInfo]$racine).DriveType -ne 'Fixed') { exit 3 }
$max = $env:DERUSH_ESSAI_CORBEILLE_MO
if (-not $max) {
  $volume = (Get-CimInstance Win32_Volume -Filter ("DriveLetter='" + $racine.Substring(0, 2) + "'") -ErrorAction SilentlyContinue).DeviceID
  $reglage = Get-ItemProperty -Path ('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\' + [regex]::Match([string]$volume, '\\{[0-9a-fA-F-]+\\}').Value) -ErrorAction SilentlyContinue
  if ($reglage.NukeOnDelete -eq 1) { exit 3 }
  $max = $reglage.MaxCapacity
}
if ($max) {
  function Peser($dossier) {
    $octets = 0
    try { $contenu = [IO.Directory]::GetFileSystemEntries($dossier) } catch { return 0 }
    foreach ($e in $contenu) {
      try {
        $genre = [IO.File]::GetAttributes($e)
        if ($genre -band [IO.FileAttributes]::ReparsePoint) { continue }
        if ($genre -band [IO.FileAttributes]::Directory) { $octets += Peser $e } else { $octets += ([IO.FileInfo]$e).Length }
      } catch { }
    }
    $octets
  }
  if ((Peser $d) -gt ([double]$max * 1MB)) { exit 4 }
}
Add-Type -AssemblyName Microsoft.VisualBasic
[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($d, 'OnlyErrorDialogs', 'SendToRecycleBin')`;
    const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], {windowsHide: true, env: envPowerShell({...process.env, DERUSH_DOSSIER: d})});
    if (r.status === 3) throw new Error('Ce dossier est sur un disque sans corbeille (disque réseau, clé USB, carte mémoire, ou corbeille coupée dans Windows) : Windows l’effacerait pour de bon. Supprime-le toi-même depuis l’Explorateur.');
    if (r.status === 4) throw new Error('Ce dossier est plus gros que la corbeille de Windows, qui l’effacerait pour de bon : supprime-le toi-même depuis l’Explorateur.');
    if (r.status !== 0 || fs.existsSync(d)) throw new Error('La corbeille de Windows a refusé ce dossier.');
    return;
  }
  if (!MAC && trouver('gio') && spawnSync('gio', ['trash', d]).status === 0) return;
  const {corbeille, haut} = corbeilleDe(d);
  const fichiers = MAC ? corbeille : path.join(corbeille, 'files');
  let cible;
  try {
    fs.mkdirSync(fichiers, {recursive: true, mode: 0o700});
    cible = path.join(fichiers, nom);
    for (let k = 2; fs.existsSync(cible); k++) cible = path.join(fichiers, `${nom} ${k}`);
    fs.renameSync(d, cible);
  } catch (e) {
    const ou = MAC ? 'le Finder' : 'ton gestionnaire de fichiers';
    throw new Error(haut || e.code === 'EXDEV'
      ? `Ce projet est sur un autre disque, dont la corbeille refuse ce dossier : mets-le à la corbeille depuis ${ou}.`
      : `Ce dossier n’a pas pu aller à la corbeille : mets-le à la corbeille depuis ${ou}.`);
  }
  if (!MAC) {
    try {
      fs.mkdirSync(path.join(corbeille, 'info'), {recursive: true});
      // dans la corbeille d'un disque, le chemin d'origine s'écrit à partir du haut de ce disque
      fs.writeFileSync(path.join(corbeille, 'info', `${path.basename(cible)}.trashinfo`), `[Trash Info]\nPath=${encodeURI(haut ? path.relative(haut, d) : d)}\nDeletionDate=${new Date().toISOString().slice(0, 19)}\n`);
    } catch { /* le dossier est à la corbeille ; il lui manque seulement sa fiche (« remettre à sa place ») */ }
  }
}

/**
 * Demande de différer la veille automatique pendant le travail de l'IA. L'écran peut s'éteindre.
 * Sous Windows comme sur Mac, la demande prend fin avec le processus qui travaille.
 */
export function garderEveille(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    let p;
    if (WINDOWS) {
      // Prend le processus avant de charger la fonction Windows : il peut déjà avoir fini entre-temps.
      const commande = `
        $ErrorActionPreference = 'Stop'
        $travail = [Diagnostics.Process]::GetProcessById(${pid})
        $null = $travail.Handle
        Add-Type -Namespace Derush -Name Veille -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint etat);'
        # ES_CONTINUOUS et ES_SYSTEM_REQUIRED, le temps de ce travail.
        if ([Derush.Veille]::SetThreadExecutionState(2147483649) -eq 0) { exit 1 }
        try { $travail.WaitForExit() }
        finally { [void][Derush.Veille]::SetThreadExecutionState(2147483648) }
      `;
      p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', commande], {stdio: 'ignore', windowsHide: true, env: envPowerShell()});
    } else if (MAC && fs.existsSync('/usr/bin/caffeinate')) {
      p = spawn('/usr/bin/caffeinate', ['-i', '-w', String(pid)], {stdio: 'ignore', detached: true});
    } else return false;
    p.on('error', () => {});
    p.unref();
    return true;
  } catch { return false; }
}

/**
 * Empêche l'ordinateur de s'endormir pendant `secondes`, et jamais plus longtemps que Dérush lui-même : pour le suivi
 * sur téléphone, l'ordinateur doit rester joignable tant qu'un téléphone le regarde. Sur Mac, par « caffeinate -i -t
 * <secondes> -w <Dérush> », qui s'en va tout seul (l'écran peut s'éteindre). Sous Windows, la même demande que
 * garderEveille, tenue par un petit PowerShell qui s'en va au bout du temps ou avec Dérush. Sous Linux, rien pour
 * l'instant : régler la mise en veille de l'ordinateur. Renvoie le processus lancé (pour l'arrêter plus tôt), ou null.
 */
export function garderEveillePendant(secondes, pid = process.pid) {
  if (!(secondes > 0) || !Number.isSafeInteger(pid) || pid <= 0) return null;
  try {
    let p;
    if (WINDOWS) {
      const commande = `
        $ErrorActionPreference = 'Stop'
        $derush = [Diagnostics.Process]::GetProcessById(${pid})
        $null = $derush.Handle
        Add-Type -Namespace Derush -Name Veille -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint etat);'
        # ES_CONTINUOUS et ES_SYSTEM_REQUIRED, le temps demandé (ou jusqu'à la fin de Dérush).
        if ([Derush.Veille]::SetThreadExecutionState(2147483649) -eq 0) { exit 1 }
        try { [void]$derush.WaitForExit(${Math.min(2 ** 31 - 1, Math.round(secondes * 1000))}) }
        finally { [void][Derush.Veille]::SetThreadExecutionState(2147483648) }
      `;
      p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', commande], {stdio: 'ignore', windowsHide: true, env: envPowerShell()});
    } else if (MAC && fs.existsSync('/usr/bin/caffeinate')) {
      p = spawn('/usr/bin/caffeinate', ['-i', '-t', String(Math.round(secondes)), '-w', String(pid)], {stdio: 'ignore', detached: true});
    } else return null;
    p.on('error', () => {});
    p.unref();
    return p;
  } catch { return null; }
}

/** Le nom du programme qui tourne sous ce numéro (« node », « cloudflared »), en minuscules, ou null s'il n'y en a plus. */
export function programmeDuProcessus(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return null;
  try {
    if (WINDOWS) {
      const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {encoding: 'utf8', windowsHide: true, timeout: 5000});
      const m = /^"([^"]+)"/m.exec(r.stdout ?? '');
      return m ? m[1].replace(/\.exe$/i, '').toLowerCase() : null;
    }
    const r = spawnSync('ps', ['-p', String(pid), '-o', 'comm='], {encoding: 'utf8', timeout: 5000});
    const nom = (r.stdout ?? '').trim();
    return r.status === 0 && nom ? path.basename(nom).toLowerCase() : null;
  } catch { return null; }
}

/** Arrête un programme dont on ne connaît que le numéro (un relais resté derrière un Dérush arrêté brutalement). */
export function arreterParNumero(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) return;
  if (WINDOWS) {
    try { spawn('taskkill', ['/pid', String(pid), '/t', '/f'], {stdio: 'ignore', windowsHide: true}).on('error', () => {}); } catch { /* taskkill absent */ }
    return;
  }
  try { process.kill(pid, 'SIGTERM'); } catch { /* déjà fini */ }
}

/**
 * Ce que le pare-feu de Windows sait d'un programme et des réseaux de l'ordinateur, lu sans rien changer :
 *   {programme, reseaux: [{carte, categorie}], libres: {Domain, Private, Public}, regles: [{nom, action, profils}]}
 * `categorie` : « Public », « Private » ou « DomainAuthenticated » ; `libres` : les genres de réseau où le pare-feu ne
 * filtre rien (éteint, ou réglé pour tout laisser entrer) ; `regles` : les règles entrantes actives de ce programme,
 * `action` valant « Allow » ou « Block » et `profils` « Any » ou une liste parmi Domain, Private, Public.
 * null ailleurs que sous Windows, ou si Windows ne répond pas : Dérush ne dit alors rien du pare-feu. Sert au suivi
 * sur téléphone (lib/telephone.mjs), seule porte que Dérush ouvre sur le réseau.
 */
export function lirePareFeu(programme = process.execPath) {
  if (!WINDOWS) return Promise.resolve(null);
  // Le résultat sort en base64 : un nom de carte réseau avec un accent traverse ainsi n'importe quelle console.
  const commande = `
    $ErrorActionPreference = 'Stop'
    $reseaux = @(Get-NetConnectionProfile | ForEach-Object { @{carte = [string]$_.InterfaceAlias; categorie = [string]$_.NetworkCategory} })
    $libres = @{}
    Get-NetFirewallProfile | ForEach-Object { $libres[[string]$_.Name] = (([string]$_.Enabled -ne 'True') -or ([string]$_.DefaultInboundAction -eq 'Allow')) }
    $regles = @(Get-NetFirewallApplicationFilter -Program $env:DERUSH_PROGRAMME -ErrorAction SilentlyContinue | Get-NetFirewallRule |
      Where-Object { [string]$_.Direction -eq 'Inbound' -and [string]$_.Enabled -eq 'True' } |
      ForEach-Object { @{nom = [string]$_.DisplayName; action = [string]$_.Action; profils = [string]$_.Profile} })
    $json = @{reseaux = $reseaux; libres = $libres; regles = $regles} | ConvertTo-Json -Depth 4 -Compress
    [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
  `;
  return new Promise((ok) => {
    let p;
    try {
      p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', commande], {env: envPowerShell({...process.env, DERUSH_PROGRAMME: programme}), stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true});
    } catch { return ok(null); }
    let sortie = '';
    const limite = setTimeout(() => { try { p.kill(); } catch { /* déjà fini */ } }, 25000);
    p.stdout.setEncoding('utf8').on('data', (s) => { sortie += s; });
    p.on('error', () => { clearTimeout(limite); ok(null); });
    p.on('close', (code) => {
      clearTimeout(limite);
      if (code !== 0) return ok(null);
      try {
        const lu = JSON.parse(Buffer.from(sortie.trim(), 'base64').toString('utf8'));
        ok({programme, reseaux: [].concat(lu.reseaux ?? []), libres: lu.libres ?? {}, regles: [].concat(lu.regles ?? [])});
      } catch { ok(null); }
    });
  });
}

/**
 * Ouvre la page de Windows « Autoriser une application via le Pare-feu Windows Defender » : la personne y coche
 * elle-même le programme. Dérush ne change jamais le pare-feu. Renvoie false ailleurs que sous Windows.
 */
export function ouvrirReglagePareFeu() {
  if (!WINDOWS) return false;
  try {
    const p = spawn('control.exe', ['/name', 'Microsoft.WindowsFirewall', '/page', 'pageConfigureApps'], {stdio: 'ignore', detached: true});
    p.on('error', () => {});
    p.unref();
    return true;
  } catch { return false; }
}

/** Arrête un processus et tout ce qu'il a lancé (Claude, Codex, leurs rendus…). */
export function arreterArbre(proc) {
  if (!proc?.pid) return;
  if (WINDOWS) {
    // déjà fini : son numéro a pu être redonné à un autre programme, que « taskkill » arrêterait de force à sa place
    // (et il ne retrouve de toute façon pas les enfants d'un programme qui n'est plus là)
    if (proc.exitCode != null || proc.signalCode != null) return;
    // comme arreterNet : sans écoute, un « taskkill » introuvable arrêtait tout Dérush, au lieu du seul programme visé
    try { spawn('taskkill', ['/pid', String(proc.pid), '/t', '/f'], {stdio: 'ignore', windowsHide: true}).on('error', () => {}); } catch { /* taskkill absent */ }
    return;
  }
  try { process.kill(-proc.pid, 'SIGTERM'); } catch { try { proc.kill('SIGTERM'); } catch { /* déjà fini */ } }
}

/**
 * Arrête net un programme lancé par `lancer` (lib/outils.mjs). Sous Windows, « kill » n'arrête que lui : ce qu'il a
 * lancé (les onglets du navigateur sans fenêtre d'un rendu, son FFmpeg) continuait seul, et tenait le dossier de
 * travail du rendu suivant (« EBUSY … rmdir … remotion »). Là, c'est tout l'arbre qui s'arrête.
 */
export function arreterNet(proc) {
  if (!proc?.pid || proc.exitCode != null) return;
  if (WINDOWS) {
    try { spawn('taskkill', ['/pid', String(proc.pid), '/t', '/f'], {stdio: 'ignore', windowsHide: true}).on('error', () => {}); } catch { /* taskkill absent */ }
    return;
  }
  try { proc.kill('SIGKILL'); } catch { /* déjà fini */ }
}

/**
 * Les refus qui ne durent pas. Sous Windows, un fichier qu'un autre programme tient ouvert ne se remplace pas et ne
 * s'efface pas : l'antivirus qui vient de le voir naître, l'indexation, FFmpeg qui prépare un rush, une IA qui relit
 * le projet. Le système répond EBUSY, EPERM ou EACCES pendant quelques millisecondes, parfois quelques secondes. Sur
 * Mac et Linux, EPERM et EACCES sont de vrais refus (un dossier protégé) : seul EBUSY y passe tout seul.
 */
export const REFUS_PASSAGERS = new Set(WINDOWS ? ['EBUSY', 'EPERM', 'EACCES'] : ['EBUSY']);

/**
 * Crée un lien `lien` → `cible` (relatif ou absolu), s'il n'existe pas déjà. Sous Windows, un lien vers un dossier est une
 * « jonction » (pas besoin de droits d'administrateur) ; un lien vers un fichier qui échoue devient un lien physique.
 * Renvoie false si rien n'a pu être créé (l'appelant copie alors, ou fait sans).
 */
export function lier(cible, lien) {
  try { fs.lstatSync(lien); return true; } catch { /* absent */ }
  const absolue = path.resolve(path.dirname(lien), cible);
  let dossier = false;
  try { dossier = fs.statSync(absolue).isDirectory(); } catch { /* cible absente : lien vers un fichier à venir */ }
  try {
    if (WINDOWS) fs.symlinkSync(absolue, lien, dossier ? 'junction' : 'file');
    else fs.symlinkSync(cible, lien);
    return true;
  } catch {
    if (!dossier) { try { fs.linkSync(absolue, lien); return true; } catch { /* autre disque */ } }
    return false;
  }
}
/** Retire un lien créé par lier() (jamais ce vers quoi il pointe). */
export function delier(lien) {
  try { fs.unlinkSync(lien); } catch { try { fs.rmdirSync(lien); } catch { /* absent */ } }
}

/** Un navigateur capable d'ouvrir une fenêtre d'application (sans onglets) : Chrome, Edge, Chromium, Brave. */
export function navigateurApp() {
  const c = MAC
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Chromium.app/Contents/MacOS/Chromium']
    : WINDOWS
      ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((b) => [
        path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(b, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')])
      : ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].map((n) => trouver(n)).filter(Boolean);
  return c.find((x) => x && fs.existsSync(x)) ?? null;
}
/** L'app native de Dérush sur ce Mac (fenêtre WebKit, pas Chrome), si elle est installée. */
export function appNative() {
  if (!MAC) return null;
  for (const d of [path.join(os.homedir(), 'Applications'), '/Applications']) {
    const app = path.join(d, 'Dérush.app');
    try {
      if (fs.existsSync(path.join(app, 'Contents', 'MacOS', 'Derush')) && !fs.readFileSync(path.join(app, 'Contents', 'Info.plist'), 'utf8').includes('<key>LSUIElement</key>')) return app;
    } catch { /* app abîmée : on passe */ }
  }
  return null;
}
/**
 * Ouvre l'interface de Dérush. Sur un Mac où l'app native est installée, c'est elle qui s'ouvre (elle retrouve le
 * Dérush qui tourne) : jamais une fenêtre de navigateur. Ailleurs : une fenêtre d'application (Chrome, Edge…), sinon le
 * navigateur.
 */
export function ouvrirFenetre(url) {
  const app = appNative();
  if (app) {
    console.log(`${new Date().toISOString()} Dérush s’affiche dans son app (${path.basename(app)}).`);
    return lancerDetache('open', ['-a', app]);
  }
  const nav = navigateurApp();
  if (!nav) return ouvrir(url);
  if (MAC) {
    const app = nav.split('/Contents/MacOS/')[0];
    lancerDetache('open', ['-na', app, '--args', `--app=${url}`, '--window-size=1480,920']);
  } else lancerDetache(nav, [`--app=${url}`, '--window-size=1480,920']);
}

const echapperAS = (s) => String(s).replace(/[\\"]/g, '\\$&');
const ANNULE = 'DERUSH_ANNULE'; // ce que le script de Windows écrit quand la personne ferme la fenêtre sans choisir
// « Choisir un dossier » sous Windows : la fenêtre de l'Explorateur (celle d'« Ouvrir », avec son option « dossiers »). Le
// .NET livré avec Windows ne la donne que par ses fonctions internes ; si l'une manque un jour, son ancienne fenêtre en
// arbre prend la suite. Une fenêtre invisible, toujours devant, la tient : lancée par un serveur, elle s'ouvrirait
// derrière Dérush. 0x60 : des dossiers seulement, et de vrais dossiers du disque ; 0x80058000 : le chemin complet.
const SCRIPT_DOSSIER = `Add-Type -AssemblyName System.Windows.Forms
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$devant = New-Object System.Windows.Forms.Form
$devant.TopMost = $true; $devant.ShowInTaskbar = $false; $devant.Opacity = 0; $devant.FormBorderStyle = 'None'; $devant.StartPosition = 'CenterScreen'
$devant.Show(); $devant.Activate()
$choix = $null
try {
  $d = New-Object System.Windows.Forms.OpenFileDialog
  $d.Title = $env:DERUSH_INVITE
  if ($env:DERUSH_DEPART) { $d.InitialDirectory = $env:DERUSH_DEPART }
  $tous = [System.Reflection.BindingFlags]'Instance, Public, NonPublic'
  $genre = $d.GetType()
  $natif = @{}
  foreach ($n in 'IFileDialog', 'IShellItem', 'FOS', 'SIGDN') { $natif[$n] = $genre.Assembly.GetType('System.Windows.Forms.FileDialogNative+' + $n, $true) }
  $boite = $genre.GetMethod('CreateVistaDialog', $tous).Invoke($d, $null)
  [void]$genre.GetMethod('OnBeforeVistaDialog', $tous).Invoke($d, [object[]]@($boite))
  $options = [uint32]$genre.BaseType.GetMethod('GetOptions', $tous).Invoke($d, $null) -bor 0x60
  [void]$natif.IFileDialog.GetMethod('SetOptions').Invoke($boite, [object[]]@([Enum]::ToObject($natif.FOS, $options)))
  if ($natif.IFileDialog.GetMethod('Show').Invoke($boite, [object[]]@($devant.Handle)) -eq 0) {
    $element = New-Object 'object[]' 1
    [void]$natif.IFileDialog.GetMethod('GetResult').Invoke($boite, $element)
    $nom = New-Object 'object[]' 2
    $nom[0] = [Enum]::ToObject($natif.SIGDN, [uint32]2147844096)
    [void]$natif.IShellItem.GetMethod('GetDisplayName').Invoke($element[0], $nom)
    $choix = $nom[1]
  }
} catch {
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = $env:DERUSH_INVITE
  if ($env:DERUSH_DEPART) { $d.SelectedPath = $env:DERUSH_DEPART }
  if ($d.ShowDialog($devant) -eq 'OK') { $choix = $d.SelectedPath }
}
$devant.Close()
if ($choix) { $choix } else { '${ANNULE}' }`;
/**
 * La fenêtre « Ouvrir » du système, pour choisir des fichiers (ils restent à leur place), ou un seul dossier (`dossier`).
 * Renvoie {chemins} ; {indisponible: true} si le système n'en a pas (l'interface passe alors par le navigateur).
 */
export function choisirFichiers({invite = 'Choisis des fichiers', depart = null, dossier = false} = {}) {
  return new Promise((ok) => {
    let cmd;
    let args;
    let env = process.env;
    if (MAC) {
      const lieu = depart ? `(POSIX file "${echapperAS(depart)}")` : '(path to movies folder)';
      cmd = 'osascript';
      args = ['-e', dossier ? `activate
return POSIX path of (choose folder with prompt "${echapperAS(invite)}" default location ${lieu})` : `activate
set lesFichiers to choose file with prompt "${echapperAS(invite)}" default location ${lieu} with multiple selections allowed
set sortie to ""
repeat with f in lesFichiers
  set sortie to sortie & POSIX path of f & linefeed
end repeat
return sortie`];
    } else if (WINDOWS) {
      // les textes passent par des variables : écrits dans le script, une apostrophe courbe (« l’IA ») y fermerait la
      // chaîne et rien ne s'ouvrirait. Les chemins choisis reviennent en UTF-8 (sinon leurs accents se perdent).
      const ps = `Add-Type -AssemblyName System.Windows.Forms
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Multiselect = $true
$d.Title = $env:DERUSH_INVITE
if ($env:DERUSH_DEPART) { $d.InitialDirectory = $env:DERUSH_DEPART }
if ($d.ShowDialog() -eq 'OK') { $d.FileNames -join [Environment]::NewLine } else { '${ANNULE}' }`;
      cmd = 'powershell';
      args = ['-NoProfile', '-STA', '-Command', dossier ? SCRIPT_DOSSIER : ps];
      env = envPowerShell({...process.env, DERUSH_INVITE: String(invite), DERUSH_DEPART: depart ? String(depart) : ''});
    } else if (trouver('zenity')) {
      cmd = 'zenity';
      args = ['--file-selection', ...(dossier ? ['--directory'] : ['--multiple', '--separator=\n']), `--title=${invite}`, ...(depart ? [`--filename=${depart}/`] : [])];
    } else if (trouver('kdialog')) {
      cmd = 'kdialog';
      args = dossier ? ['--title', invite, '--getexistingdirectory', depart ?? MAISON] : ['--getopenfilename', depart ?? MAISON, '--multiple', '--separate-output'];
    } else return ok({indisponible: true, chemins: []});
    // la fenêtre des dossiers s'affiche sans la console de PowerShell (sa fenêtre invisible passe la première)
    const p = spawn(cmd, args, {windowsHide: dossier, env});
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', () => ok({indisponible: true, chemins: []}));
    p.on('close', (code) => {
      const lignes = out.replace(/^\uFEFF/, '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const chemins = lignes.filter((l) => l !== ANNULE);
      if (chemins.length) return ok({chemins});
      // Windows : le script dit lui-même « annulé » ; sans ce mot ni chemin, la fenêtre n'a pas pu s'ouvrir
      if (WINDOWS) return ok(lignes.includes(ANNULE) ? {chemins: []} : {indisponible: true, chemins: [], erreur: err.trim()});
      if (code === 0) return ok({chemins});
      if (MAC && /-128/.test(err)) return ok({chemins: []}); // annulé
      if (!MAC) return ok({chemins: []}); // zenity et kdialog : annuler sort avec un code non nul
      ok({indisponible: true, chemins: [], erreur: err.trim()});
    });
  });
}

/** Les polices de secours pour les textes dessinés par FFmpeg. */
export const POLICES_SYSTEME = {
  normale: ['/System/Library/Fonts/Supplemental/Arial.ttf', '/Library/Fonts/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/TTF/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'],
  grasse: ['/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/Library/Fonts/Arial Bold.ttf', 'C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'],
};

/** Les dossiers Google Drive synchronisés (Google Drive pour ordinateur) : {compte, monDrive, partages} ou null. */
export function dossiersGoogleDrive() {
  const essayer = (racine, compte) => {
    const monDrive = ['Mon Drive', 'My Drive'].map((d) => path.join(racine, d)).find((d) => fs.existsSync(d));
    if (!monDrive) return null;
    const partages = ['Drive partagés', 'Shared drives'].map((d) => path.join(racine, d)).find((d) => fs.existsSync(d)) ?? null;
    return {compte, monDrive, partages};
  };
  if (MAC) {
    const cloud = path.join(MAISON, 'Library', 'CloudStorage');
    let comptes = [];
    try { comptes = fs.readdirSync(cloud).filter((d) => d.startsWith('GoogleDrive-')); } catch { /* pas de Drive */ }
    for (const c of comptes) { const r = essayer(path.join(cloud, c), c.replace(/^GoogleDrive-/, '')); if (r) return r; }
    return null;
  }
  if (WINDOWS) {
    // Google Drive pour ordinateur monte le Drive comme un lecteur (G:, H:…)
    for (const l of 'GHIJKLMNOPQRSTUVWXYZDEF') { const r = essayer(`${l}:\\`, `${l}:`); if (r) return r; }
    return null;
  }
  // Linux : pas d'application officielle ; un montage rclone ou insync courant
  for (const d of ['GoogleDrive', 'Google Drive', 'google-drive', 'gdrive']) {
    const r = essayer(path.join(MAISON, d), d);
    if (r) return r;
    if (fs.existsSync(path.join(MAISON, d))) return {compte: d, monDrive: path.join(MAISON, d), partages: null};
  }
  return null;
}

// ——— 12.0 : la porte des IA (lib/porte-apps.mjs) : où vivent les apps d'IA, et le lanceur du pont ———
/** Le dossier de l'app Claude (ses réglages, ses extensions). */
export function dossierAppClaude(maison = MAISON) {
  if (MAC) return path.join(maison, 'Library', 'Application Support', 'Claude');
  if (WINDOWS) return path.join(process.env.APPDATA || path.join(maison, 'AppData', 'Roaming'), 'Claude');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(maison, '.config'), 'Claude');
}
/** Une app du Mac, d'après ses noms possibles (le paquet .app, dans Applications ou ~/Applications), ou null. */
export function appMac(noms, maison = MAISON) {
  if (!MAC) return null;
  for (const n of noms) for (const d of ['/Applications', path.join(maison, 'Applications')]) { const p = path.join(d, `${n}.app`); if (fs.existsSync(p)) return p; }
  return null;
}
/** Ouvre un fichier avec une app donnée (Mac : open -a) ; ailleurs, avec l'app par défaut du fichier. */
export function ouvrirAvecApp(fichier, app) {
  if (MAC && app) {
    const p = spawn('open', ['-a', app, fichier], {stdio: 'ignore', detached: true});
    p.on('error', () => {});
    p.unref();
    return;
  }
  ouvrir(fichier);
}
/**
 * Écrit le lanceur du pont de la porte des IA : un petit script qui démarre `node script` (sh sur Mac et Linux), réécrit
 * à chaque ouverture de Dérush (il suit Node et Dérush s'ils changent de place). Rend {fichier, command, args} : ce que
 * les réglages d'une app d'IA doivent lancer. Sous Windows, pas de script : Node et le pont directement.
 */
export function ecrireLanceur(dossier, nom, node, script, env = {}) {
  if (WINDOWS) return {fichier: null, command: node, args: [script], env};
  fs.mkdirSync(dossier, {recursive: true});
  const f = path.join(dossier, nom);
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const texte = `#!/bin/sh
# Dérush — le pont de la porte des IA (outils/derush-mcp.mjs), lancé par les apps d'IA branchées sur Dérush.
# Réécrit à chaque ouverture de Dérush : il suit Node et Dérush s'ils changent de place.
${Object.entries(env).map(([k, v]) => `export ${k}=${q(v)}\n`).join('')}node=${q(node)}
[ -x "$node" ] || node=$(command -v node)
for n in /opt/homebrew/bin/node /usr/local/bin/node; do [ -x "$node" ] || node=$n; done
exec "$node" ${q(script)} "$@"
`;
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== texte) fs.writeFileSync(f, texte, {mode: 0o755});
  fs.chmodSync(f, 0o755);
  return {fichier: f, command: '/bin/sh', args: [f], env};
}

// Synthèse des versions internationales. La voix vient de la liste de ce système.
// Un texte de sous-titres ne devient jamais un argument de commande ou du balisage.
const scriptVoixWindows=String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
$lecteur=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $demande=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())) | ConvertFrom-Json
  if ($demande.voix) {
    $lecteur.SelectVoice($demande.voix)
    foreach ($prise in $demande.prises) {
      $lecteur.SetOutputToWaveFile($prise.fichier)
      $lecteur.Speak([string]$prise.texte)
      $lecteur.SetOutputToNull()
    }
  } else {
    $liste=@($lecteur.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object {
      @{nom=$_.VoiceInfo.Name; langue=$_.VoiceInfo.Culture.Name}
    })
    ConvertTo-Json -InputObject $liste -Compress
  }
} finally { $lecteur.Dispose() }
`;
function demanderVoixWindows(lancer,demande,signal){
  const programme=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  return lancer(programme,['-NoProfile','-NonInteractive','-Command',scriptVoixWindows],{
    signal,env:envPowerShell(),entree:Buffer.from(JSON.stringify(demande),'utf8').toString('base64'),
    dureeMax:20000+(demande.prises?.length??0)*20000});
}
const lecteurLinux=()=>trouver('espeak-ng')||trouver('espeak');
export async function voixDuSysteme(lancer,signal){
  try{
    if(WINDOWS){
      const r=JSON.parse((await demanderVoixWindows(lancer,{},signal)).out.toString().replace(/^\uFEFF/,''));
      return r.map(x=>({nom:x.nom,langue:x.langue,id:x.nom}));
    }
    const programme=MAC?'/usr/bin/say':lecteurLinux();
    if(!programme)return [];
    const {out}=await lancer(programme,MAC?['-v','?']:['--voices'],{signal,dureeMax:10000});
    return out.toString().split(/\r?\n/).flatMap(l=>{
      if(MAC){
        const m=/^(.+?)\s+([a-z]{2,3}_[A-Z]{2})\s+#/.exec(l);
        return m?[{nom:m[1],id:m[1],langue:m[2].replace('_','-')}]:[];
      }
      const m=/^\s*\d+\s+([a-z]{2,3}(?:-[a-z\d-]+)?)\s+\S+\s+(\S+)/i.exec(l);
      return m?[{nom:m[2].replaceAll('_',' '),id:m[1],langue:m[1]}]:[];
    });
  }catch{signal?.throwIfAborted();return [];}
}
export async function lireAvecVoixDuSysteme(lancer,voix,phrases,dossier,signal){
  const prises=phrases.map((texte,k)=>({texte:texte.replace(/\[\[|\]\]/g,' '),fichier:path.join(dossier,'phrase-'+k+(MAC?'.aiff':'.wav'))}));
  if(WINDOWS)await demanderVoixWindows(lancer,{voix,prises},signal);
  else{
    const programme=MAC?'/usr/bin/say':lecteurLinux();
    if(!programme)throw Error('Aucun lecteur de texte local disponible.');
    for(const p of prises){
      const args=MAC?['-v',voix,'-o',p.fichier]:['-v',voix,'--stdin','-w',p.fichier];
      await lancer(programme,args,{entree:p.texte,signal,dureeMax:30000});
    }
  }
  return prises.map(p=>p.fichier);
}
