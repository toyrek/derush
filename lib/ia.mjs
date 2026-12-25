// Dérush — les trois assistants qui peuvent monter : Claude (Claude Code, avec un compte Claude), Codex (avec un compte
// ChatGPT) et Gemini (la commande « agy » d'Antigravity, avec un compte Google). Ici : les trouver, les installer, les
// connecter, et traduire « Rapide / Soigné / Maximum » pour chacun.
// Le lancement lui-même (dossier de travail, suivi en direct, vidéos livrées) est dans claude.mjs, commun aux deux.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lancer, ecrireJson} from './outils.mjs';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {MAC, WINDOWS, SYSTEME, trouver, commandeNode, pathAvec, envSansNavigateur, envPowerShell, preparerLancement} from './plateforme.mjs';
import {lireReglages} from './reglages.mjs';
import {etatTreg} from './treg.mjs';
import {envCompte, compteActif, trouverCompte, maisonCodex, cleQuota, PRINCIPAL, IA_COMPTES} from './comptes.mjs';

/** Les assistants, et ce que l'interface en montre. */
export const IA = {
  claude: {nom: 'Claude', compte: 'Compte avec accès à Claude Code', editeur: 'Anthropic'},
  codex: {nom: 'Codex', compte: 'Compte ChatGPT avec accès à Codex', editeur: 'OpenAI'},
  gemini: {nom: 'Gemini', compte: 'Compte Google (Gemini)', editeur: 'Google'},
};
/**
 * Les modèles de Claude (le premier est celui par défaut quand on ne choisit rien). `depuis` : la version de Claude Code
 * qui sait le lancer ; avec une plus ancienne, `sinon` prend sa place (voir modeleClaudeServi).
 */
export const MODELES = {
  'claude-opus-5-6': {nom: 'Opus 5.6', aide: 'Le plus soigné', depuis: '2.1.354', sinon: 'claude-opus-5-5'},
  'claude-fable-5-2': {nom: 'Fable 5.2', aide: 'Le plus puissant, et le plus gourmand'},
  'claude-sonnet-5-6': {nom: 'Sonnet 5.6', aide: 'Le plus rapide', depuis: '2.1.354', sinon: 'claude-sonnet-5-5'},
  'claude-opus-5-5': {nom: 'Opus 5.5', aide: 'L’Opus d’avant'},
  'claude-sonnet-5-5': {nom: 'Sonnet 5.5', aide: 'Le Sonnet d’avant'},
};
/**
 * Le modèle que CE Claude Code sait lancer : celui demandé, ou celui d'avant si Claude Code est trop ancien pour lui (il
 * refuserait la demande). Sans version connue, le modèle demandé part tel quel.
 */
export function modeleClaudeServi(modele, version) {
  const m = Object.hasOwn(MODELES, modele ?? '') ? MODELES[modele] : null;
  return m?.depuis && version && comparer(version, m.depuis) < 0 ? m.sinon : modele;
}
export const EFFORTS = {max: 'Maximum', high: 'Élevée', medium: 'Rapide'};
// « Maximum » demande max. Un modèle moins puissant prend son meilleur niveau inférieur.
// Ultra reste un choix explicite, y compris à la reprise et pour le conseil.
// « persistent » (« Keep working on long-running tasks », annoncé par GPT-6.3 Astra le 11 déc. 2026) n'y est pas,
// exprès : seul, il ferait travailler Codex sans fin prévue, sur le quota de la personne. Il ne part que par le mode
// persistant (`persistant` de lancerDemande, lib/claude.mjs ; `PERSISTANT` de lib/modeles-ia.mjs) : choisi par la
// personne pour une seule demande, borné en minutes, arrêté par Dérush à l'heure dite. Un niveau qui n'est pas dans
// cette liste ne se choisit ni par « Maximum », ni par le réglage de « Qui monte ? », ni par `effort` de demander_montage.
export const EFFORTS_CODEX = ['none','minimal','low','medium','high','xhigh','max','ultra'];
export function effortMaximumCodex(efforts = []) {
  return EFFORTS_CODEX.findLast(n => n !== 'ultra' && efforts?.includes(n)) ?? null;
}
/** Trois niveaux, les mêmes pour les deux assistants. */
export const QUALITES = {
  rapide: {nom: 'Rapide', aide: 'Pour une retouche ou une question : souvent 5 à 10 minutes.'},
  soigne: {nom: 'Soigné', aide: 'Le bon équilibre pour une vidéo : souvent 15 à 30 minutes.'},
  max: {nom: 'Maximum', aide: 'Le plus beau résultat : souvent 40 à 70 minutes, l’IA pèse chaque choix.'},
};
/**
 * Le modèle de Gemini pour un niveau, pris dans la liste que la commande « agy models » donne (elle change souvent et
 * dépend du compte) : Rapide = le Flash le plus récent. Avec Gemini 4 Hydrogen (arrivé le 12 nov. 2026, au-dessus
 * d'Argon) : Soigné = Hydrogen en réflexion haute, Maximum = Carbon s'il est là, sinon Hydrogen en réflexion
 * maximale. Sans Hydrogen : avec Carbon, Soigné = Argon en réflexion haute, Maximum = Carbon ; sans Carbon, Soigné =
 * Argon en réflexion moyenne, Maximum = Argon en réflexion haute. Avec Gemini 4 Neon (18 nov. 2026) : Soigné = Neon
 * en réflexion haute, Maximum = Neon en réflexion « xhigh ». Rien n'est écrit en dur : si la liste change, le
 * choix suit. L'orchestrateur (« gemini-pro-orchestrator… ») n'est jamais choisi.
 */
export function modeleGemini(qualite, disponibles = []) {
  const a = disponibles.filter((s) => /^gemini-[\w.-]+$/.test(s) && !/orchestrator/.test(s));
  const premier = (...motifs) => { for (const m of motifs) { const x = a.find((s) => m.test(s)); if (x) return x; } return a[0] ?? null; };
  if (qualite === 'rapide') return premier(/flash.*-medium$/, /flash/, /-low$/, /-medium$/);
  const carbon = a.some((s) => /^gemini-4-carbon/.test(s));
  // Gemini 4 Neon (18 nov. 2026) : la qualité de Carbon, deux fois plus vite ; Soigné = Neon en réflexion haute,
  // Maximum = Neon en réflexion « xhigh » (61 chez Artificial Analysis, Carbon en « high » : 60)
  if (a.some((s) => /^gemini-4-neon-high$/.test(s))) {
    return qualite === 'soigne' ? premier(/^gemini-4-neon-high$/) : premier(/^gemini-4-neon-xhigh$/, /^gemini-4-carbon-high$/, /^gemini-4-neon-high$/);
  }
  if (a.some((s) => /^gemini-4-hydrogen-high$/.test(s))) {
    return qualite === 'soigne' ? premier(/^gemini-4-hydrogen-high$/) : premier(/^gemini-4-carbon-high$/, /^gemini-4-hydrogen-xhigh$/, /^gemini-4-hydrogen-high$/);
  }
  if (qualite === 'soigne') {
    return carbon
      ? premier(/^gemini-4-argon-high$/, /^gemini-4-carbon-medium$/, /^gemini-4.*-medium$/, /pro.*-high$/, /-high$/)
      : premier(/^gemini-4-argon-medium$/, /^gemini-4.*-medium$/, /pro.*-medium$/, /pro.*-high$/, /^gemini-4.*-high$/, /-medium$/, /-high$/);
  }
  return premier(/^gemini-4-carbon-high$/, /^gemini-4-argon-high$/, /^gemini-4.*-high$/, /pro.*-high$/, /-high$/);
}
/** Ce qu'un niveau veut dire pour chaque assistant : le modèle et la réflexion. Un modèle choisi à la main passe devant. */
export function reglageIA(moteur, qualite, modele = null, effort = null, disponibles = []) {
  // anciens appels (modèle + effort de Claude) : on retrouve le niveau
  if (!QUALITES[qualite]) qualite = effort === 'medium' ? 'rapide' : effort === 'high' ? 'soigne' : 'max';
  if (moteur === 'gemini') {
    let choisi = typeof modele === 'string' && disponibles.includes(modele) ? modele : null;
    // une famille choisie dans le sélecteur (« gemini-4-hydrogen ») : sa réflexion suit le niveau de soin
    if (!choisi && typeof modele === 'string' && /^gemini-/.test(modele)) {
      const variantes = disponibles.filter((s) => s.startsWith(`${modele}-`));
      const ordre = {rapide: ['-medium', '-low', '-high'], soigne: ['-high', '-medium', '-xhigh'], max: ['-xhigh', '-high', '-max', '-medium']}[qualite] ?? ['-high'];
      choisi = ordre.map((e) => variantes.find((s) => s.endsWith(e))).find(Boolean) ?? variantes[0] ?? null;
    }
    choisi ??= modeleGemini(qualite, disponibles);
    return {qualite, modele: choisi, effort: {rapide: 'low', soigne: 'medium', max: 'high'}[qualite]};
  }
  if (moteur === 'codex') {
    // le modèle suit « -m » sur la ligne de Codex : jamais un mot qui commence par « - », qu'il lirait comme une option
    return {qualite, modele: typeof modele === 'string' && /^[A-Za-z0-9][\w.:-]{1,59}$/.test(modele) ? modele : null,
      effort: EFFORTS_CODEX.includes(effort) ? effort : {rapide: 'low', soigne: 'medium', max: 'high'}[qualite]};
  }
  const m = Object.hasOwn(MODELES, modele ?? '') ? modele : qualite === 'rapide' ? 'claude-sonnet-5-6' : 'claude-opus-5-6';
  return {qualite, modele: m, effort: {rapide: 'medium', soigne: 'high', max: 'max'}[qualite]};
}
/** « gemini-4-carbon-high » → « Gemini 4 Carbon ». */
const nomGemini = (slug) => (slug ? String(slug).replace(/-(low|medium|high|xhigh|max)$/, '').split('-').map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ') : 'Gemini');
export const nomModele = (moteur, modele) => (moteur === 'codex' ? (modele || 'Codex') : moteur === 'gemini' ? nomGemini(modele) : (MODELES[modele]?.nom ?? 'Claude'));

const PATH_OUTILS = [path.dirname(process.execPath), path.join(os.homedir(), '.local', 'bin'), ...(WINDOWS ? [] : ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])];
export const envOutils = (extra = []) => pathAvec([...extra, ...PATH_OUTILS]);
const comparer = (a, b) => { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

/**
 * L'environnement donné à l'IA : le PATH des outils, et aucune clé secrète de l'ordinateur, sauf celles que Dérush lui
 * confie (ElevenLabs, Treg). Une clé d'API Anthropic ou OpenAI qui traînerait ferait payer à l'usage au lieu du compte.
 * La clé Treg ne part que si l'humain a laissé Treg à son IA (l'interrupteur de Connexions) : coupé, l'IA ne l'a pas.
 * `confier` à false : aucune de ces deux clés (les vérifications de version et de compte n'en ont jamais besoin, et
 * agy ne doit jamais recevoir la clé Treg, même pour dire quels modèles il a).
 */
export function envIA(extra = [], confier = true) {
  const env = envOutils(extra);
  const confiees = confier ? ['ELEVENLABS_API_KEY', ...(etatTreg().actif ? ['TREG_TOKEN'] : [])] : [];
  for (const k of Object.keys(env)) {
    // Si l’app Codex a lancé Dérush, ses canaux et son service Windows appartiennent à cette fenêtre.
    // Le CLI autonome de Dérush démarre son propre bac à sable avec le compte choisi (CODEX_HOME).
    if (/^CODEX_(?:APP_RUNTIME_CLI_PATH|APP_TOOLS_PIPE_PATH|WINDOWS_REGISTERED_CORE|WINDOWS_SANDBOX_PACKAGE_FAMILY|INTERNAL_ORIGINATOR_OVERRIDE|THREAD_ID|SESSION_ID|TOOL_CALL_ID)$/i.test(k)) {
      delete env[k];
      continue;
    }
    // Les réglages de Claude Code et de Codex passent (CODEX_HOME, CLAUDE_CONFIG_DIR…), pas une clé d'API rangée sous
    // un de ces noms : avec CODEX_API_KEY, « codex exec » paierait à l'usage au lieu du compte choisi dans Connexions.
    if ((/^(CLAUDE_|CODEX_)/i.test(k) && !/API_?KEY/i.test(k)) || confiees.includes(k)) continue;
    if (/(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|_CLE$)/i.test(k)) delete env[k];
  }
  return env;
}

/**
 * Comment lancer un programme installé par npm : sous Windows, les « .cmd » passent par l'interpréteur de commandes, qui
 * abîme les arguments ; on lance plutôt Node sur le script JavaScript du paquet. Renvoie {cmd, prefixe}.
 */
/**
 * Ce que lance un script « .cmd » ou « .bat » de Windows (d'après son texte) : {cmd, prefixe}, ou null s'il n'y a rien à
 * en tirer. Les fichiers qu'il désigne depuis son propre dossier (« %dp0% », « %~dp0 ») : node.exe n'est que
 * l'interpréteur que npm cherche à côté ; la cible est le script JavaScript (lancé par Node), ou le programme (.exe) de
 * l'outil — les versions récentes de Claude Code installées par npm mènent à un claude.exe. Exportée pour les essais.
 */
export function cibleDuScript(texte, dossier, {existe = fs.existsSync, node = process.execPath, joindre = path.join} = {}) {
  const cibles = [...String(texte).matchAll(/"%~?dp0%?\\?([^"%]+?\.(?:js|mjs|cjs|exe|com))"/gi)]
    .map((m) => joindre(dossier, m[1])).filter((f) => !/[\\/]node\.exe$/i.test(f));
  const script = cibles.filter((f) => /\.(js|mjs|cjs)$/i.test(f)).pop();
  if (script) return {cmd: node, prefixe: [script]};
  const programme = cibles.filter((f) => /\.(exe|com)$/i.test(f) && existe(f)).pop();
  return programme ? {cmd: programme, prefixe: []} : null;
}
export function commandeLancement(chemin) {
  try {
    if (WINDOWS && /\.(cmd|bat)$/i.test(chemin)) {
      // ce que le script lance (son JavaScript, ou le programme de l’outil) ; sinon le script lui-même, par cmd.exe, avec
      // des arguments protégés (preparerLancement, lib/plateforme.mjs)
      return cibleDuScript(fs.readFileSync(chemin, 'utf8'), path.dirname(chemin)) ?? {cmd: chemin, prefixe: []};
    }
    const reel = fs.realpathSync(chemin);
    if (/\.(js|mjs|cjs)$/i.test(reel)) return {cmd: process.execPath, prefixe: [reel]};
  } catch { /* on lance tel quel */ }
  return {cmd: chemin, prefixe: []};
}
/**
 * Pose une question courte à un assistant (sa version, son compte), lancé comme pour un montage. Sous Windows, un
 * « codex.cmd » rangé dans un dossier dont le nom a une espace (C:\Users\Jean Dupont\…) ne se lançait pas par
 * l'interpréteur de commandes, qui coupait le chemin à l'espace : Codex, tout juste installé, était dit « pas installé ».
 */
export function questionner(chemin, args, options) {
  const {cmd, prefixe} = commandeLancement(chemin);
  return lancer(cmd, [...prefixe, ...args], options);
}

// ——— l'état d'un assistant, gardé un moment ———
/** Une vérification qui vient de finir sert encore, même à qui demande de revérifier (deux écrans le demandent coup sur coup). */
const FRAIS = 2000;
/**
 * La mémoire de l'état d'un assistant, valable `duree` ms. Une seule vérification à la fois : pendant qu'elle tourne,
 * les autres demandes attendent la même au lieu de relancer chacune les mêmes programmes (à l'ouverture d'un projet,
 * Dérush lançait tout en double). Après oublier(), la demande suivante revérifie, et le résultat d'une vérification
 * commencée avant (une installation a fini entre-temps) n'est pas gardé.
 */
function memoire(duree) {
  const m = {t: 0, v: null, tour: 0, enCours: null};
  /** L'état gardé, s'il sert encore (à qui force : seulement s'il vient d'être vérifié). */
  m.connu = (force = false) => (m.v && Date.now() - m.t < (force ? FRAIS : duree) ? m.v : null);
  m.garder = (v) => { m.t = Date.now(); m.v = v; return v; };
  m.oublier = () => { m.t = 0; m.tour++; };
  /** Lance `calcul` (ou attend celui qui tourne déjà). `calcul` reçoit valable() : faux si l'état a été oublié en route. */
  m.verifier = (calcul) => {
    if (m.enCours?.tour === m.tour) return m.enCours.p;
    const tour = m.tour;
    const valable = () => tour === m.tour;
    const p = calcul(valable).then((v) => (valable() ? m.garder(v) : v)).finally(() => { if (m.enCours?.p === p) m.enCours = null; });
    m.enCours = {p, tour};
    return p;
  };
  return m;
}
/** `force` vaut true (tout revérifier), un nom (« codex ») ou une liste de noms : cet assistant en fait-il partie ? */
const vise = (force, nom) => (force === true ? nom !== 'gemini' || geminiSert() : force === nom || (Array.isArray(force) && force.includes(nom)));

// ——— Claude Code ———
const memoClaude = memoire(120000);
/** Cherche Claude Code (celui de l'app Claude, celui de l'installateur officiel, ou un autre) et garde le plus récent. */
export async function etatClaude(force = false) {
  return memoClaude.connu(force) ?? memoClaude.verifier(verifierClaude);
}
/** Où Claude Code peut se trouver sur cet ordinateur : dans l'app Claude, posé par son installateur ou par npm, dans le PATH. */
function candidatsClaude() {
  const candidats = [];
  // l'app Claude (bureau) embarque Claude Code
  const bureaux = MAC ? [path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude-code')]
    : WINDOWS ? [path.join(process.env.APPDATA ?? '', 'Claude', 'claude-code'), path.join(process.env.LOCALAPPDATA ?? '', 'Claude', 'claude-code')] : [];
  for (const bureau of bureaux) {
    try {
      for (const v of fs.readdirSync(bureau)) {
        for (const h of fs.readdirSync(path.join(bureau, v))) {
          const d = path.join(bureau, v, h);
          candidats.push(MAC ? path.join(d, 'claude.app', 'Contents', 'MacOS', 'claude') : path.join(d, 'claude.exe'));
        }
      }
    } catch { /* l'app Claude n'est pas installée */ }
  }
  const exe = WINDOWS ? ['claude.exe', 'claude.cmd'] : ['claude'];
  for (const d of [path.join(os.homedir(), '.local', 'bin'), path.join(os.homedir(), '.claude', 'local'), '/opt/homebrew/bin', '/usr/local/bin', ...(WINDOWS ? [path.join(process.env.APPDATA ?? '', 'npm')] : [])]) for (const x of exe) candidats.push(path.join(d, x));
  candidats.push(trouver('claude'));
  return candidats;
}
/**
 * Les commandes à essayer pour une IA. Une variable d'essai (DERUSH_CLAUDE, DERUSH_CODEX, DERUSH_AGY) nomme la commande :
 * elle seule est alors essayée, et jamais celles de cet ordinateur. Avant, elles l'étaient aussi (« --version » sur
 * chacune), et quand la commande d'essai ne se lançait pas, la vraie prenait sa place avec le vrai compte de la personne :
 * sous Windows, les essais du Mode Hollywood et des modèles interrogeaient ainsi le vrai agy et le vrai Codex.
 */
export const aEssayer = (nommee, chercher) => [...new Set((nommee ? [nommee] : chercher()).filter((x) => x && fs.existsSync(x)))];
async function verifierClaude() {
  let mieux = null;
  for (const c of aEssayer(process.env.DERUSH_CLAUDE, candidatsClaude)) {
    try {
      const {out} = await questionner(c, ['--version'], {env: envIA([], false), silenceMax: 20000});
      const version = /(\d+\.\d+\.\d+)/.exec(out.toString())?.[1];
      if (version && (!mieux || comparer(version, mieux.version) > 0)) mieux = {chemin: c, version};
    } catch { /* ce binaire ne se lance pas : on passe au suivant */ }
  }
  if (!mieux) return {ok: false, installable: true, pourquoi: 'Claude Code n’est pas encore installé.'};
  // le compte choisi dans Connexions (lib/comptes.mjs) : le principal, ou un autre, par son propre dossier
  const compte = compteActif('claude');
  let connecte = false;
  try { connecte = JSON.parse((await questionner(mieux.chemin, ['auth', 'status'], {env: {...envIA([], false), ...envCompte('claude', compte.id)}, silenceMax: 20000})).out.toString()).loggedIn === true; } catch { /* pas connecté */ }
  const c = {id: compte.id, nom: compte.nom, principal: compte.principal};
  return connecte
    ? {ok: true, ...mieux, nom: `Claude Code ${mieux.version}`, detail: 'Connecté à ton compte Claude.', compte: c}
    : {ok: false, ...mieux, connectable: true, compte: c, pourquoi: compte.principal ? 'Claude Code n’est pas connecté à ton compte Claude.' : `Ton compte Claude « ${compte.nom} » n’est pas connecté.`};
}
/**
 * Un texte écrit en anglais ? Les petits mots de chaque langue, comptés. Une IA qui a lu des heures de compétences en
 * anglais y glisse parfois pour sa réponse finale (Opus 5.5, Soigné, le 15 nov. 2026), malgré la consigne.
 */
export function enAnglais(t) {
  const s = ` ${String(t ?? '').toLowerCase()} `;
  const n = (re) => (s.match(re) ?? []).length;
  const en = n(/\b(the|and|with|your|you|is|are|was|for|that|this|it|of|to|in|have|has|kept|added|which|from|but|not|what|i)\b/g);
  const fr = n(/\b(le|la|les|des|et|est|avec|ton|ta|tes|tu|je|pour|que|qui|une|un|du|dans|sur|pas|plus|ce|il|elle|on|j|l|d|n|qu)\b/g);
  return en >= 12 && en > fr * 2;
}
/**
 * Remet en français une réponse d'IA écrite en anglais : Claude (Sonnet, réflexion basse), dans un dossier vide, la
 * traduit sans rien changer au sens. Renvoie la traduction, ou null (Claude absent, ou traduction ratée).
 */
export async function traduireEnFrancais(texte) {
  const c = await etatClaude().catch(() => null);
  if (!c?.ok) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-fr-'));
  try {
    const {cmd, prefixe} = commandeLancement(c.chemin);
    const consigne = `Traduis ce message en français, pour la personne à qui il est adressé : garde exactement le sens, la mise en forme (gras, listes) et le tutoiement ; ne laisse en anglais que les noms propres et les citations. Réponds seulement par la traduction.\n\n${texte}`;
    const {out} = await lancer(cmd, [...prefixe, '-p', consigne, '--model', modeleClaudeServi('claude-sonnet-5-6', c.version), '--effort', 'low', '--output-format', 'text', '--permission-mode', 'auto', '--permission-prompts', 'none', '--tools', 'Read'],
      {cwd: tmp, env: envIA([], false), dureeMax: 180000, silenceMax: 120000});
    const fr = String(out).trim();
    return fr && !enAnglais(fr) ? fr : null;
  } catch { return null; } finally { fs.rmSync(tmp, {recursive: true, force: true}); }
}
/** Oublie les états gardés : tous (sans rien dire), ou ceux des assistants nommés (« codex », ['claude', 'gemini']). */
export const oublierEtats = (lesquels = true) => {
  if (vise(lesquels, 'claude')) memoClaude.oublier();
  if (vise(lesquels, 'codex')) memoCodex.oublier();
  if (vise(lesquels, 'gemini')) oublierGemini();
};
/**
 * L'état des trois assistants, et celui que l'humain a choisi (ou le premier prêt). `force` : true pour tout revérifier
 * (« Réessayer »), ou le nom, ou la liste des noms, des seuls assistants à revérifier (celui qu'on vient d'installer ou
 * de connecter) ; les autres gardent leur dernier état. « Tout revérifier » épargne agy : voir geminiSert.
 */
export async function etatIA(force = false) {
  const [claude, codex, gemini] = await Promise.all([etatClaude(vise(force, 'claude')), etatCodex(vise(force, 'codex')), etatGemini(vise(force, 'gemini'))]);
  return {claude, codex, gemini, choisi: moteurChoisi({claude, codex, gemini})};
}
/**
 * Le dernier état connu des trois assistants, rendu tout de suite (null tant qu'aucun n'a été vérifié) ; s'il a
 * vieilli, la vérification repart derrière, sans qu'on l'attende. Pour ce qui est relu en boucle pendant que l'IA
 * travaille : le suivi en direct ne doit pas se figer le temps de relancer « claude --version ».
 */
export function etatIAConnu() {
  const etats = {claude: memoClaude.v, codex: memoCodex.v, gemini: memoGemini.v};
  etatIA().catch(() => {});
  return etats.claude && etats.codex && etats.gemini ? {...etats, choisi: moteurChoisi(etats)} : null;
}
export function moteurChoisi(etats) {
  const prefere = lireReglages().ia_moteur ?? null;
  if (prefere && etats?.[prefere]?.ok) return prefere;
  for (const m of ['claude', 'codex', 'gemini']) if (etats?.[m]?.ok) return m;
  return IA[prefere] ? prefere : 'claude';
}

// ——— Codex ———
const DOSSIER_OUTILS = path.join(DOSSIER_SUPPORT, 'outils');
const memoCodex = memoire(60000);
/** Cherche Codex (celui que Dérush a installé, ou un autre) ; dit s'il est connecté à un compte ChatGPT. */
export async function etatCodex(force = false) {
  return memoCodex.connu(force) ?? memoCodex.verifier(verifierCodex);
}
/** Le dernier état connu de Codex, tout de suite et sans le relancer (null tant qu'il n'a jamais été vérifié). */
export const etatCodexGarde = () => memoCodex.v ?? null;
async function verifierCodex() {
  const bin = WINDOWS ? 'codex.cmd' : 'codex';
  const candidats = () => [path.join(DOSSIER_OUTILS, 'node_modules', '.bin', bin), trouver('codex'),
    path.join(os.homedir(), '.local', 'bin', 'codex'), '/opt/homebrew/bin/codex', '/usr/local/bin/codex', ...(WINDOWS ? [path.join(process.env.APPDATA ?? '', 'npm', 'codex.cmd')] : [])];
  let mieux = null;
  for (const c of aEssayer(process.env.DERUSH_CODEX, candidats)) {
    try {
      const {out} = await questionner(c, ['--version'], {env: envIA([], false), silenceMax: 20000});
      const version = /(\d+\.\d+\.\d+)/.exec(out.toString())?.[1];
      if (version && (!mieux || comparer(version, mieux.version) > 0)) mieux = {chemin: c, version};
    } catch { /* ce binaire ne se lance pas */ }
  }
  if (!mieux) return {ok: false, installable: true, pourquoi: 'Codex n’est pas encore installé.'};
  const compte = compteActif('codex');
  let connecte = false;
  try { const r = await questionner(mieux.chemin, ['login', 'status'], {env: {...envIA([], false), ...envCompte('codex', compte.id)}, silenceMax: 20000}); const s = `${r.out.toString()}\n${r.err}`; connecte = /logged in/i.test(s) && !/not logged in/i.test(s); } catch { /* pas connecté */ }
  const c = {id: compte.id, nom: compte.nom, principal: compte.principal};
  return connecte
    ? {ok: true, ...mieux, nom: `Codex ${mieux.version}`, detail: 'Connecté à ton compte ChatGPT.', compte: c}
    : {ok: false, ...mieux, connectable: true, compte: c, pourquoi: compte.principal ? 'Codex n’est pas connecté à ton compte ChatGPT.' : `Ton compte ChatGPT « ${compte.nom} » n’est pas connecté.`};
}
/** Installe Codex dans le dossier de Dérush (rien n'est installé ailleurs sur l'ordinateur). */
export async function installerCodex() {
  fs.mkdirSync(DOSSIER_OUTILS, {recursive: true});
  if (!fs.existsSync(path.join(DOSSIER_OUTILS, 'package.json'))) ecrireJson(path.join(DOSSIER_OUTILS, 'package.json'), {name: 'derush-outils', private: true}, 2);
  await lancer(process.env.DERUSH_NPM || commandeNode('npm'), ['install', '--no-audit', '--no-fund', '--loglevel=error', '@openai/codex@latest'], {cwd: DOSSIER_OUTILS, env: envOutils()});
  memoCodex.oublier();
  return etatCodex(true);
}

// ——— installer et connecter, en un clic ———
const EN_COURS = new Map(); // nom → {etat, message}
export const actionEnCours = (nom) => EN_COURS.get(nom) ?? null;
function suivre(nom, promesse) {
  EN_COURS.set(nom, {etat: 'en_cours'});
  promesse.then(() => EN_COURS.delete(nom), (e) => EN_COURS.set(nom, {etat: 'erreur', message: String(e?.message ?? e).slice(0, 300)}));
}
/**
 * Le lien de connexion qu'une commande affiche (« If your browser did not open, navigate to this URL… ») : gardé un
 * quart d'heure, par compte, pour que la personne l'ouvre ailleurs (une fenêtre privée, un autre profil du navigateur)
 * quand son navigateur la reconnecterait d'office à son premier compte. Seulement les pages de connexion d'OpenAI et
 * d'Anthropic.
 */
const LIENS = new Map();
const LIEN_CONNEXION = /https:\/\/(?:auth\.openai\.com|(?:[a-z0-9-]+\.)*claude\.(?:ai|com)|(?:[a-z0-9-]+\.)*anthropic\.com)\/[^\s"'<>`]+/;
export function lienConnexion(ia, id = PRINCIPAL) {
  const x = LIENS.get(cleQuota(ia, id));
  return x && x.jusqua > Date.now() ? x.url : null;
}
/**
 * Lance une commande de connexion qui ouvre le navigateur (l'humain se connecte lui-même), sans attendre. `extra` :
 * l'environnement du compte (lib/comptes.mjs) ; `cle` : où garder le lien de connexion qu'elle affiche.
 */
function ouvrirConnexion(chemin, args, {extra = {}, cle = null} = {}) {
  const {cmd, prefixe} = commandeLancement(chemin);
  const l = preparerLancement(cmd, [...prefixe, ...args], {env: {...envOutils(), ...extra}, stdio: cle ? ['ignore', 'pipe', 'pipe'] : 'ignore', detached: !WINDOWS, windowsHide: true});
  const p = spawn(l.cmd, l.args, l.options);
  p.on('error', () => {});
  if (cle) {
    LIENS.delete(cle);
    let vu = '';
    const lire = (d) => {
      if (LIENS.has(cle)) return;
      vu = (vu + d).slice(-16000);
      const m = LIEN_CONNEXION.exec(vu);
      if (m) LIENS.set(cle, {url: m[0].replace(/[).,;\]]+$/, ''), jusqua: Date.now() + 15 * 60000});
    };
    for (const s of [p.stdout, p.stderr]) { s?.on('data', lire); s?.on('error', () => {}); s?.unref?.(); }
  }
  p.unref();
  // la commande attend la fin de la connexion dans le navigateur : on l'arrête au bout de 15 minutes au plus
  setTimeout(() => { try { p.kill(); } catch { /* déjà fini */ } }, 15 * 60000).unref();
}
/** Installe Claude Code avec l'installateur officiel d'Anthropic. */
export function installerClaude() {
  const [cmd, args] = WINDOWS
    ? ['powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://claude.ai/install.ps1 | iex']]
    : ['bash', ['-c', 'curl -fsSL https://claude.ai/install.sh | bash']];
  suivre('claude', lancer(cmd, args, {env: envPowerShell(envOutils())}));
}
export function connecterClaude(chemin) { connecterCompte('claude', compteActif('claude').id, chemin); }
export function lancerInstallationCodex() { suivre('codex', installerCodex()); }
export function connecterCodex(chemin) { connecterCompte('codex', compteActif('codex').id, chemin); }

// ——— plusieurs comptes (lib/comptes.mjs) : se connecter, l'état de chacun, se déconnecter ———
const ARGS_CONNEXION = {claude: ['auth', 'login'], codex: ['login']};
const ARGS_DECONNEXION = {claude: ['auth', 'logout'], codex: ['logout']};
const ARGS_ETAT = {claude: ['auth', 'status', '--json'], codex: ['login', 'status']};
/** Connecte un compte : la page de connexion de l'IA s'ouvre dans le navigateur, avec le dossier de ce compte. */
export function connecterCompte(ia, id, chemin) {
  if (!IA_COMPTES.includes(ia) || !trouverCompte(ia, id)) throw new Error('Ce compte n’existe plus.');
  ETATS_COMPTES.delete(cleQuota(ia, id));
  ouvrirConnexion(chemin, ARGS_CONNEXION[ia], {extra: envCompte(ia, id), cle: cleQuota(ia, id)});
}
/** Déconnecte un compte (l'IA retire elle-même sa connexion, du trousseau aussi), avant de le retirer de Dérush. */
export async function deconnecterCompte(ia, id, chemin) {
  if (!IA_COMPTES.includes(ia) || !chemin) return false;
  ETATS_COMPTES.delete(cleQuota(ia, id));
  try { await questionner(chemin, ARGS_DECONNEXION[ia], {env: {...envIA([], false), ...envCompte(ia, id)}, silenceMax: 20000, dureeMax: 30000}); return true; } catch { return false; }
}
/**
 * Une empreinte du compte connecté (jamais son adresse : seulement de quoi voir que deux comptes de Dérush mènent au
 * même compte, quand le navigateur a reconnecté d'office le premier). Claude : son « auth status » ; Codex : le jeton
 * d'identité de son dossier (auth.json), lu sans être gardé.
 */
const empreinte = (t) => (t ? createHash('sha256').update(String(t)).digest('hex').slice(0, 16) : null);
function empreinteCodex(id) {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(maisonCodex(id), 'auth.json'), 'utf8'));
    const p = String(a?.tokens?.id_token ?? '').split('.')[1];
    const c = p ? JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) : null;
    return empreinte(c?.sub ?? c?.email ?? a?.tokens?.account_id ?? null);
  } catch { return null; }
}
const ETATS_COMPTES = new Map(); // « codex@c-1a2b3c » → {t, v}
const DUREE_COMPTE = 120000;
/**
 * L'état d'un compte : {connecte, forfait (Claude : « max », « pro »), empreinte}. Gardé deux minutes ; `force` relit.
 * `chemin` : la commande de l'IA.
 */
export async function etatCompte(ia, id, chemin, {force = false} = {}) {
  const cle = cleQuota(ia, id);
  const avant = ETATS_COMPTES.get(cle);
  if (!force && avant && Date.now() - avant.t < DUREE_COMPTE) return avant.v;
  if (!chemin || !trouverCompte(ia, id)) return {connecte: false, forfait: null, empreinte: null};
  let v = {connecte: false, forfait: null, empreinte: null};
  try {
    const r = await questionner(chemin, ARGS_ETAT[ia], {env: {...envIA([], false), ...envCompte(ia, id)}, silenceMax: 20000});
    if (ia === 'claude') {
      const s = JSON.parse(r.out.toString());
      if (s.loggedIn === true) v = {connecte: true, forfait: typeof s.subscriptionType === 'string' ? s.subscriptionType : null, empreinte: empreinte(s.email ? `${String(s.email).toLowerCase()}|${s.orgId ?? ''}` : null)};
    } else {
      const s = `${r.out.toString()}\n${r.err}`;
      if (/logged in/i.test(s) && !/not logged in/i.test(s)) v = {connecte: true, forfait: null, empreinte: empreinteCodex(id)};
    }
  } catch { /* pas connecté, ou la commande ne répond pas */ }
  ETATS_COMPTES.set(cle, {t: Date.now(), v});
  return v;
}
/** Le dernier état connu d'un compte, sans rien relancer (null s'il n'a pas encore été lu). */
export const etatCompteConnu = (ia, id) => ETATS_COMPTES.get(cleQuota(ia, id))?.v ?? null;
/** Oublie l'état gardé d'un compte (ou de tous ceux d'une IA). */
export function oublierCompte(ia, id = null) {
  for (const k of [...ETATS_COMPTES.keys()]) if (id ? k === cleQuota(ia, id) : (k === ia || k.startsWith(`${ia}@`))) ETATS_COMPTES.delete(k);
}

// ——— Gemini : la commande « agy » (Antigravity CLI) ———
// Écrit d'après la documentation officielle (antigravity.google/docs, novembre 2026) puis ajusté sur la vraie commande
// (agy 1.5.6) : « agy -p … --output-format stream-json », reprise avec « --conversation <id> », modèles listés par
// « agy models », bac à sable « --sandbox », permissions de la session par « --settings » (lib/gemini.mjs).
const memoGemini = memoire(30 * 60000);
// Ce que la dernière vraie vérification a trouvé (connecté, modèles du compte) : gardé d'une ouverture à l'autre, pour
// ne pas relancer « agy models » à chaque démarrage. Chaque lancement d'agy démarre son serveur de langage et son
// outil de mise à jour (une seconde de calcul, un journal de plus) ; et une commande qui doit se reconnecter pourrait
// ouvrir une page dans le navigateur. Dérush ne la lance donc que quand Gemini sert (choisi, ou vérifié dans Connexions).
const FICHIER_GEMINI = path.join(DOSSIER_SUPPORT, 'etat-gemini.json');
const DUREE_GEMINI = 12 * 3600 * 1000;
// « Tout revérifier » (etatIA(true), le bouton « Réessayer » de l'éditeur par exemple) ne relance agy que si Gemini
// sert : il est l'IA choisie, on vient de l'installer ou de le connecter d'ici, ou sa dernière vraie vérification a
// plus de 30 secondes. Le demander par son nom (etatGemini(true), etatIA('gemini')) le revérifie toujours : c'est ce
// que fait Connexions, qui ne revérifie que l'IA dont elle attend la connexion (toutes les 5 s, puis toutes les 15 s)
// et, une fois, ce qu'une installation vient d'installer quand elle finit (pendant l'installation, elle relit l'état
// sans rien revérifier). Avant, elle revérifiait tout toutes les 3,5 s pendant un quart d'heure après n'importe quelle
// installation, et agy était relancé des centaines de fois pour rien.
const REPOS_GEMINI = 30000;
let geminiAttendu = 0; // jusqu'à quand on guette un changement (installation ou connexion lancée d'ici)
let geminiVerifieLe = 0; // la fin de la dernière vraie vérification (agy lancé)
const geminiSert = () => lireReglages().ia_moteur === 'gemini' || Date.now() < geminiAttendu || Date.now() - geminiVerifieLe > REPOS_GEMINI;
const guetterGemini = () => { geminiAttendu = Date.now() + 15 * 60000; };
/** Oublie l'état de Gemini (après une installation ou une connexion) : la prochaine vérification relance agy. */
function oublierGemini() { memoGemini.oublier(); try { fs.rmSync(FICHIER_GEMINI, {force: true}); } catch { /* déjà parti */ } }
/** Cherche la commande agy ; dit si elle est connectée à un compte Google, et quels modèles elle propose. */
export async function etatGemini(force = false) {
  const connu = memoGemini.connu(force);
  if (connu) return connu;
  const exe = WINDOWS ? 'agy.exe' : 'agy';
  const candidats = () => [path.join(os.homedir(), '.local', 'bin', exe), trouver('agy'), '/opt/homebrew/bin/agy', '/usr/local/bin/agy',
    ...(WINDOWS ? [path.join(process.env.LOCALAPPDATA ?? '', 'agy', 'bin', exe)] : [])];
  const presents = aEssayer(process.env.DERUSH_AGY, candidats);
  if (!presents.length) return memoGemini.garder({ok: false, installable: true, pourquoi: 'Gemini (la commande agy d’Antigravity) n’est pas encore installé.'});
  if (!force) {
    // la dernière vérification suffit tant qu'elle est récente et que Gemini n'est pas l'IA choisie
    let garde = null;
    try { garde = JSON.parse(fs.readFileSync(FICHIER_GEMINI, 'utf8')); } catch { /* jamais vérifié */ }
    if (garde?.v && presents.includes(garde.v.chemin) && (lireReglages().ia_moteur !== 'gemini' || Date.now() - garde.t < DUREE_GEMINI)) return memoGemini.garder(garde.v);
  }
  // la vraie vérification : agy est lancé (une seule fois, même si plusieurs écrans la demandent en même temps)
  return memoGemini.verifier(async (valable) => {
    let mieux = null;
    for (const c of presents) {
      try {
        const {out} = await questionner(c, ['--version'], {env: envSansNavigateur(envIA([], false)).env, silenceMax: 20000});
        const version = /(\d+\.\d+\.\d+)/.exec(out.toString())?.[1];
        if (version && (!mieux || comparer(version, mieux.version) > 0)) mieux = {chemin: c, version};
      } catch { /* ce binaire ne se lance pas */ }
    }
    let v;
    if (!mieux) v = {ok: false, installable: true, pourquoi: 'Gemini (la commande agy d’Antigravity) ne se lance pas sur cet ordinateur.'};
    else {
      // « agy models » ne répond que connecté : il donne en même temps la liste des modèles du compte (Gemini 4 Argon,
      // Flash, Carbon pour certains comptes… et d'autres marques, que Dérush ne propose pas ici). Lancé sans
      // navigateur : s'il veut qu'on se connecte, il ne peut pas ouvrir de page, et Dérush le dit dans Connexions.
      const sans = envSansNavigateur(envIA([], false));
      let dit = '';
      try { const r = await questionner(mieux.chemin, ['models'], {env: sans.env, silenceMax: 30000}); dit = `${r.out.toString()}\n${r.err ?? ''}`; } catch (e) { dit = String(e?.message ?? e); }
      const modeles = [...new Set(dit.match(/\bgemini-[\w.]+(?:-[\w.]+)*\b/g) ?? [])];
      v = modeles.length && !/authentication required/i.test(dit) && !sans.demande()
        ? {ok: true, ...mieux, modeles, nom: `Gemini (agy ${mieux.version})`, detail: 'Connecté à ton compte Google.'}
        : {ok: false, ...mieux, connectable: true, pourquoi: 'Gemini n’est pas connecté à ton compte Google.'};
      // oublié en route (une installation ou une connexion vient de finir) : ce résultat n'est pas gardé
      if (valable()) { try { fs.mkdirSync(DOSSIER_SUPPORT, {recursive: true}); fs.writeFileSync(FICHIER_GEMINI, JSON.stringify({t: Date.now(), v})); } catch { /* pas grave */ } }
    }
    geminiVerifieLe = Date.now();
    return v;
  });
}
/** Le dernier état connu de la commande Gemini (en mémoire, sinon gardé sur le disque), sans la relancer ; ou null. */
export function etatGeminiGarde() {
  if (memoGemini.v) return memoGemini.v;
  try { return JSON.parse(fs.readFileSync(FICHIER_GEMINI, 'utf8')).v ?? null; } catch { return null; }
}
/**
 * L'état de la commande Gemini pour s'en servir (le Mode Hollywood) : la dernière vérification si elle a moins de
 * `age` ms, sinon une nouvelle (« agy models » : les modèles d'un compte changent ; Hydrogen y est arrivé le 12 nov. 2026).
 */
export async function etatGeminiRecent(age = DUREE_GEMINI) {
  let t = memoGemini.v ? memoGemini.t : 0;
  if (!t) { try { t = JSON.parse(fs.readFileSync(FICHIER_GEMINI, 'utf8')).t ?? 0; } catch { t = 0; } }
  return etatGemini(Date.now() - t > age);
}
/** Installe la commande agy avec l'installateur officiel de Google. */
export function installerGemini() {
  const [cmd, args] = WINDOWS
    ? ['powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://antigravity.google/cli/install.ps1 | iex']]
    : ['bash', ['-c', 'curl -fsSL https://antigravity.google/cli/install.sh | bash']];
  guetterGemini();
  suivre('gemini', lancer(cmd, args, {env: envPowerShell(envOutils())}).then(() => { oublierGemini(); }));
}
/**
 * La connexion de Gemini demande un vrai terminal (agy ouvre le navigateur à son premier lancement) : on ouvre donc une
 * fenêtre de terminal sur la commande, et l'humain se connecte lui-même.
 */
export function connecterGemini(chemin) {
  oublierGemini();
  guetterGemini();
  const sans = (p) => { p.on('error', () => {}); p.unref(); };
  if (MAC) {
    const f = path.join(DOSSIER_SUPPORT, 'connecter-gemini.command');
    fs.mkdirSync(DOSSIER_SUPPORT, {recursive: true});
    fs.writeFileSync(f, `#!/bin/zsh\nclear\necho "Dérush — connexion de Gemini"\necho "Connecte-toi avec ton compte Google dans la page qui s'ouvre, puis ferme cette fenêtre."\necho\n"${chemin}"\n`);
    fs.chmodSync(f, 0o755);
    return sans(spawn('open', [f], {stdio: 'ignore', detached: true}));
  }
  if (WINDOWS) return sans(spawn('cmd', ['/c', 'start', '', 'cmd', '/k', chemin], {stdio: 'ignore', detached: true, windowsHide: false}));
  for (const [t, a] of [['x-terminal-emulator', ['-e', chemin]], ['gnome-terminal', ['--', chemin]], ['konsole', ['-e', chemin]], ['xterm', ['-e', chemin]]]) {
    if (trouver(t)) return sans(spawn(t, a, {stdio: 'ignore', detached: true}));
  }
  throw new Error('Ouvre un terminal, tape « agy », connecte-toi avec ton compte Google, puis reviens ici.');
}
/**
 * Les arguments de « agy » pour une demande : sans fenêtre (-p), suivi en direct (stream-json), bac à sable du terminal
 * allumé, et les réglages de cette session (reglagesGemini, lib/gemini.mjs) : sans eux, agy refuse tout ce qu'il
 * devrait demander, même d'écrire dans son dossier de travail. Modèle choisi, conversation reprise. Jamais sans bac à
 * sable, et pas de « --mode auto » : ce mode n'existe pas pour tous les comptes (agy l'ignore alors, avec un avertissement).
 */
export function argsGemini({demande, session = null, modele = null, reglages}) {
  if (reglages?.enableTerminalSandbox !== true || reglages?.toolPermission !== 'proceed-in-sandbox') throw new Error('Gemini ne se lance jamais sans son bac à sable.');
  const args = ['-p', demande, '--output-format', 'stream-json', '--sandbox', '--settings', JSON.stringify(reglages),
    ...(modele ? ['--model', modele] : []), ...(session ? ['--conversation', session] : [])];
  if (ligneTropLongue(args)) throw new Error('Cette demande est trop longue pour Gemini sur cet ordinateur : ton message, la conversation et la liste de tes fichiers lui arrivent sur une seule ligne. Raccourcis ton message (ou mets ton texte dans un fichier joint avec le trombone), ou choisis Claude ou Codex pour cette fois (« Qui monte ? »).');
  return args;
}
/**
 * Une ligne de commande a une longueur limite : 32 767 caractères en tout sous Windows, 128 Ko par argument sous Linux
 * (macOS en accepte bien plus). agy reçoit la demande et ses permissions en arguments : un très long brief sur un projet
 * de dizaines de rushes peut la dépasser, et le système ne répond alors qu'une erreur en anglais (« spawn ENAMETOOLONG »).
 */
export function ligneTropLongue(args, systeme = SYSTEME) {
  // Windows : chaque argument est mis entre guillemets, et chacun de ses guillemets est précédé d'une barre
  if (systeme === 'windows') return args.reduce((n, a) => n + String(a).length + (String(a).match(/"/g)?.length ?? 0) + 3, 0) > 32000;
  if (systeme === 'linux') return args.some((a) => Buffer.byteLength(String(a)) > 130000);
  return false;
}
/** Les outils d'agy qui ne sont pas un geste à montrer : attendre, suivre une commande déjà annoncée, finir. */
const OUTILS_MUETS = /^(command_status|send_command_input|wait|wait_5_seconds|finish|list_permissions|ask_permission|ask_custom_permission|ask_question|manage_task|manage_inbox|list_resources|read_resource|list_plugin_accounts|send_message|schedule)$/;
/**
 * Le nom d'un outil d'agy, ramené à ceux que Dérush sait décrire (Bash, Read, Write, Edit, WebSearch, WebFetch). Les
 * noms relevés dans les événements de la vraie commande (agy 1.5.6) : run_command {CommandLine}, read_file {Path,
 * StartLine, EndLine}, write_file {Path}, edit_file {Path}, search_web {query}. La liste d'outils qu'elle annonce au
 * départ en porte d'autres (view_file, write_to_file, replace_file_content, list_dir, grep_search, read_url_content,
 * generate_image, browser_…, call_mcp_tool) : ils sont reconnus aussi. Renvoie null pour un outil qui ne se montre pas.
 */
function gesteGemini(nom, parametres = {}) {
  const n = String(nom ?? '').toLowerCase();
  if (OUTILS_MUETS.test(n)) return null;
  const p = parametres && typeof parametres === 'object' ? parametres : {};
  const valeur = (motif) => { const k = Object.keys(p).find((x) => motif.test(x)); return k ? p[k] : null; };
  const fichier = valeur(/path|file|uri/i);
  if (/browser/.test(n)) return {outil: 'WebFetch', entree: {url: String(valeur(/url/i) ?? '')}};
  if (/command|shell|terminal|bash/.test(n)) return {outil: 'Bash', entree: {command: String(valeur(/command|cmd|script/i) ?? ''), description: String(valeur(/description|summary|explanation/i) ?? '')}};
  if (/mcp/.test(n) || n.includes('/')) return {outil: `mcp__${n.replace(/^(call_)?mcp[_:/]*(tool)?/, '').replace(/[/:]/g, '__') || 'outil'}`, entree: p};
  if (/search/.test(n) && /web|google/.test(n)) return {outil: 'WebSearch', entree: {query: String(valeur(/query|search/i) ?? '')}};
  if (/url|fetch|browser|web/.test(n)) return {outil: 'WebFetch', entree: {url: String(valeur(/url/i) ?? '')}};
  if (/image/.test(n) && /generat|creat/.test(n)) return {outil: 'Bash', entree: {command: '', description: 'Crée une image'}};
  if (/subagent/.test(n)) return {outil: 'Bash', entree: {command: '', description: 'Confie une partie du travail à un assistant'}};
  if (/write|create/.test(n) && fichier) return {outil: 'Write', entree: {file_path: String(fichier)}};
  if (/edit|replace|patch|modify|sed/.test(n) && fichier) return {outil: 'Edit', entree: {file_path: String(fichier)}};
  if (/read|view|open|list|grep|find|search/.test(n)) return {outil: 'Read', entree: {file_path: String(fichier ?? valeur(/query|pattern/i) ?? '')}};
  if (/skill/.test(n)) return {outil: 'Skill', entree: {skill: String(valeur(/name|skill/i) ?? '')}};
  return {outil: n || 'outil', entree: p};
}
/**
 * Ce qu'agy n'a pas eu le droit de faire, en mots simples (les noms sont ceux de ses permissions). La phrase se lit
 * après « n'a pas eu le droit de » : elle commence toujours par une consonne (« de écrire », « de ouvrir » étaient des fautes).
 */
export function refusGemini(action) {
  const a = String(action ?? '').toLowerCase();
  if (/write/.test(a)) return 'créer ou de modifier un fichier hors de son dossier de travail';
  if (/read_file|view/.test(a)) return 'lire un fichier hors de son dossier de travail';
  if (/command|unsandboxed/.test(a)) return 'lancer une commande hors de son bac à sable';
  if (/execute_url|browser/.test(a)) return 'piloter un navigateur';
  if (/url/.test(a)) return 'lire une page web';
  if (/mcp/.test(a)) return 'se servir d’un connecteur';
  return `faire « ${a || 'une action'} »`;
}
/**
 * Lit les événements de « agy --output-format stream-json » (une ligne JSON par événement : init, step_update, result).
 * Renvoie une fonction : événement → {session, geste, texte, refus, fin: {reponse, erreur, refus}}. Le texte arrive par
 * morceaux (text_delta) : on le rend entier quand l'étape se termine. `refus` : une action refusée faute de permission
 * (sans écran, agy ne peut pas demander) ; `fin.refus` : toutes celles de la demande. `fin.reponse` : le compte rendu,
 * c'est-à-dire ce que Gemini a écrit après sa dernière commande (la « response » d'agy recolle tout ce qu'il a dit
 * depuis le début, phrases d'étape comprises).
 */
export function lecteurGemini() {
  const textes = new Map(); // n° d'étape → texte en cours
  const vus = new Set(); // les outils déjà annoncés
  const refuses = new Set(); // les refus déjà dits
  let derniers = []; // ce qui a été dit depuis le dernier outil
  return (j) => {
    // la conversation est connue dès le début : même arrêtée en route, elle pourra être reprise
    if (j?.event === 'init') return {session: j.conversation_id ?? j.init?.conversation_id ?? null};
    if (j?.event === 'result') {
      const r = j.result ?? {};
      const refus = [...new Set((r.denied_actions ?? []).map((d) => String(d?.action ?? d?.display_name ?? '')).filter(Boolean))];
      const erreur = r.status && r.status !== 'SUCCESS' ? String(r.error?.message ?? r.error ?? r.status) : null;
      return {session: r.conversation_id ?? null, fin: {reponse: derniers.join('\n\n') || String(r.response ?? '').trim(), erreur, refus}};
    }
    if (j?.event !== 'step_update') return {};
    const s = j.step_update ?? {};
    const x = {session: s.conversation_id ?? null};
    if (s.step_type === 'tool') {
      const nom = s.tool_name ?? s.tool_info?.name;
      if (nom && !vus.has(s.step_index)) { vus.add(s.step_index); derniers = []; const g = gesteGemini(nom, s.tool_info?.parameters); if (g) x.geste = g; }
      const message = s.state === 'ERROR' ? String(s.tool_info?.error?.message ?? '') : '';
      if (nom && /denied permission|permission check failed/i.test(message) && !refuses.has(nom)) { refuses.add(nom); x.refus = nom; }
    }
    if (s.step_type === 'agent_response') {
      if (typeof s.text_delta === 'string') textes.set(s.step_index, (textes.get(s.step_index) ?? '') + s.text_delta);
      if (s.state === 'DONE') { const t = (textes.get(s.step_index) ?? '').trim(); textes.delete(s.step_index); if (t) { x.texte = t; derniers.push(t); } }
    }
    return x;
  };
}

// ——— lancer Codex, et lire ce qu'il fait ———
/** Une valeur TOML (pour les options -c de Codex). */
const toml = (v) => (Array.isArray(v) ? `[${v.map(toml).join(', ')}]` : typeof v === 'string' ? JSON.stringify(v) : String(v));
/**
 * Les connecteurs (serveurs MCP) que la personne a branchés dans son propre Codex, hors de Dérush : les noms des tables
 * « [mcp_servers.nom] » du config.toml de son dossier Codex. Seuls ces noms sont lus ; rien n'est modifié.
 */
export function connecteursCodex(fichier = path.join(maisonCodex(), 'config.toml')) {
  let texte = '';
  try { texte = fs.readFileSync(fichier, 'utf8'); } catch { return []; }
  const noms = new Set();
  const nom = '(?:"([^"\\n]+)"|\'([^\'\\n]+)\'|([A-Za-z0-9_-]+))';
  // [mcp_servers.nom], [mcp_servers."nom"], et leurs sous-tables ([mcp_servers.nom.env])
  for (const m of texte.matchAll(new RegExp(`^[ \\t]*\\[[ \\t]*mcp_servers[ \\t]*\\.[ \\t]*${nom}[ \\t]*[.\\]]`, 'gm'))) noms.add(m[1] ?? m[2] ?? m[3]);
  // sous une table [mcp_servers] : « nom = { … } » ou « nom.command = … »
  for (const bloc of texte.matchAll(/^[ \t]*\[[ \t]*mcp_servers[ \t]*\][^\n]*\n([\s\S]*?)(?=^[ \t]*\[|(?![\s\S]))/gm)) {
    for (const m of bloc[1].matchAll(new RegExp(`^[ \\t]*${nom}[ \\t]*[.=]`, 'gm'))) noms.add(m[1] ?? m[2] ?? m[3]);
  }
  // Codex n'accepte que ces noms-là ; un autre ne pourrait pas être désigné sans risque sur la ligne de commande
  return [...noms].filter((n) => /^[A-Za-z0-9_-]+$/.test(n));
}
/**
 * Ce qu'un Codex récent donne à l'IA sans que Dérush l'ait donné : les plugins de l'app Codex (leurs compétences, leurs
 * serveurs, le contrôle de l'ordinateur), les applications reliées au compte ChatGPT (Gmail, Drive, Slack…), sa mémoire
 * d'une conversation à l'autre (le montage d'un client ne doit rien apprendre aux autres) et le navigateur. Vu le
 * 11 déc. 2026 avec Codex 0.177.1 : le monteur lancé par Dérush disposait d'une cinquantaine d'applications du compte.
 * Coupées pour chaque demande (« -c features.<nom>=false »), comme les connecteurs de son config.toml.
 */
export const FONCTIONS_COUPEES = ['plugins', 'apps', 'memories', 'computer_use', 'browser_use', 'browser_use_external'];
const fonctionsDeCodex = new Map(); // la commande de Codex → {version, noms : les fonctions qu'elle connaît}
/**
 * Les fonctions (« features ») que ce Codex connaît, lues une fois par version (`codex features list` : rien n'est
 * consommé, aucun compte n'est interrogé). Un Codex sans cette commande : aucune.
 */
export async function fonctionsCodex(chemin, version = null) {
  const garde = fonctionsDeCodex.get(chemin);
  if (garde && garde.version === version) return garde.noms;
  const noms = new Set();
  try {
    const {out} = await questionner(chemin, ['features', 'list'], {env: envIA([], false), silenceMax: 20000});
    // « plugins   stable   true » : le nom, son état (un ou plusieurs mots), allumée ou non
    for (const l of out.toString().split(/\r?\n/)) { const m = /^([a-z][a-z0-9_.]*)\s+\S.*\s(?:true|false)\s*$/.exec(l); if (m) noms.add(m[1]); }
  } catch { /* ce Codex n'a pas cette commande : rien à couper */ }
  fonctionsDeCodex.set(chemin, {version, noms});
  return noms;
}
/**
 * Les fonctions à couper pour ce Codex : seulement celles qu'il connaît (une clé inconnue l'empêche de démarrer :
 * « unknown configuration field »).
 */
export async function fonctionsACouper(chemin, version = null) {
  const noms = await fonctionsCodex(chemin, version);
  return FONCTIONS_COUPEES.filter((f) => noms.has(f));
}
/** Les serveurs MCP nommés par ces réglages de Codex (« mcp_servers.<nom>.… ») : ceux que Dérush lui donne. */
export const serveursDonnes = (mcp = []) => new Set(mcp.map((a) => /^mcp_servers\.([A-Za-z0-9_-]+)\./.exec(String(a))?.[1]).filter(Boolean));
/** Les réglages qui coupent ces fonctions, pour la ligne de commande de Codex. */
export const argsFonctionsCoupees = (fonctions = []) => fonctions.filter((f) => /^[a-z][a-z0-9_.]*$/.test(f)).flatMap((f) => ['-c', `features.${f}=false`]);
/**
 * Les arguments de `codex exec` : bac à sable « écriture dans le dossier de travail », réseau autorisé (ElevenLabs, Treg),
 * et quelques dossiers en écriture en plus (le moteur de rendu, le dossier temporaire). Jamais sans bac à sable.
 * `mcp` : les connecteurs que Dérush donne (Treg). Ceux du Codex de la personne (`aCouper`) sont éteints pour cette
 * demande, et ses plugins, ses applications et sa mémoire aussi (`eteindre` : fonctionsACouper) : l'IA d'un montage ne
 * reçoit que ce qui est donné dans Connexions.
 */
export function argsCodex({session = null, reglage, ecrits = [], mcp = [], aCouper = connecteursCodex(), eteindre = [], sansImages = false, reseau = true}) {
  const donnes = serveursDonnes(mcp);
  const commun = ['--json', '--skip-git-repo-check', '-c', `sandbox_workspace_write.network_access=${reseau}`, ...(!reseau ? ['-c', 'web_search="disabled"'] : []), '-c', `model_reasoning_effort=${toml(reglage.effort)}`,
    // Mode Hollywood avec le graphiste : les images passent par derush-image (rangées et nettoyées dans le dossier)
    ...(sansImages ? ['-c', 'features.image_generation=false'] : []),
    ...argsFonctionsCoupees(eteindre),
    // l'environnement que Dérush donne à Codex est déjà trié (envIA) : on garde la clé ElevenLabs pour ses commandes,
    // mais la clé Treg reste à Codex (pour son serveur MCP) et n'arrive pas dans le terminal
    '-c', 'shell_environment_policy.ignore_default_excludes=true', '-c', 'shell_environment_policy.exclude=["TREG_TOKEN"]',
    ...(reglage.modele ? ['-m', reglage.modele] : []),
    // la vitesse choisie (« priority » : deux fois plus vite, plus de quota) ; rien : la vitesse normale
    ...(reglage.vitesse && /^[\w-]{2,30}$/.test(reglage.vitesse) ? ['-c', `service_tier=${toml(reglage.vitesse)}`] : []),
    ...aCouper.filter((n) => /^[A-Za-z0-9_-]+$/.test(n) && !donnes.has(n)).flatMap((n) => ['-c', `mcp_servers.${n}.enabled=false`]), ...mcp];
  // La conversation à reprendre est lue dans le dossier du projet (claude/etat.json), qui voyage avec lui. Posée seule
  // sur la ligne, une valeur qui commence par « - » serait lue par Codex comme une option, jusqu'à
  // « --dangerously-bypass-approvals-and-sandbox » : elle n'est pas reprise, Codex repart du dossier de travail.
  if (typeof session !== 'string' || !/^[A-Za-z0-9][\w.:-]*$/.test(session)) session = null;
  return session
    ? ['exec', 'resume', ...commun, '-c', 'sandbox_mode="workspace-write"', '-c', `sandbox_workspace_write.writable_roots=${toml(ecrits)}`, session, '-']
    : ['exec', ...commun, '-s', 'workspace-write', ...ecrits.flatMap((d) => ['--add-dir', d]), '-'];
}
/**
 * Traduit un événement de `codex exec --json` en gestes lisibles. Renvoie {session, geste: {outil, entree} | null,
 * texte, erreur, fin}. Les « items » d'erreur qui ne sont que des avertissements de configuration sont ignorés.
 * `connecteur` : le nom du serveur MCP dont Codex appelle un outil, dit dès que l'appel commence (avant sa réponse),
 * pour que l'appelant puisse arrêter Codex s'il se sert d'un connecteur que Dérush ne lui a pas donné.
 */
// « codex » n'est pas un connecteur du compte : c'est le nom que Codex donne à ses propres outils, ceux qui listent ou
// lisent les ressources des serveurs MCP. GPT-6.3 Astra les appelle dès qu'il commence (vu le 11 déc. 2026, Codex
// 0.177.1 : « list_mcp_resources » puis « list_mcp_resource_templates ») : Dérush le prenait pour un connecteur qu'il
// n'avait pas donné et l'arrêtait net, trois minutes après le début du montage.
const OUTILS_DE_CODEX = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource']);
/**
 * Le connecteur que vise un appel d'outil MCP de Codex ('' : aucun). Lister toutes les ressources ne vise personne ;
 * lister ou lire chez un serveur nommé vaut pour ce serveur-là, qui doit avoir été donné ; une lecture qui ne nomme
 * pas son serveur reste suspecte. Tout autre appel : le serveur qu'il nomme (« codex_apps » compris).
 */
export function connecteurVise(it) {
  const serveur = String(it?.server ?? '');
  const outil = String(it?.tool ?? '');
  if (serveur !== 'codex' || !OUTILS_DE_CODEX.has(outil)) return serveur;
  const cible = typeof it.arguments?.server === 'string' ? it.arguments.server.trim() : '';
  return cible || (outil === 'read_mcp_resource' ? serveur : '');
}
export function lireEvenementCodex(j) {
  const it = j.item ?? {};
  if (j.type === 'thread.started') return {session: j.thread_id};
  if (j.type === 'turn.failed') return {erreur: j.error?.message ?? 'Codex a échoué.'};
  // une erreur « en route » (connexion coupée puis reprise, serveur MCP absent) n'arrête pas forcément le travail
  if (j.type === 'error') return {alerte: j.message ?? 'Erreur de Codex.'};
  if (j.type === 'turn.completed') return {fin: true, usage: j.usage ?? null};
  if (j.type === 'item.started' && it.type === 'command_execution') return {geste: {outil: 'Bash', entree: {command: String(it.command ?? '').replace(/^\S*(?:zsh|bash|sh|pwsh|powershell)(?:\.exe)?\s+-\w*c\s+/, '').replace(/^'(.*)'$/s, '$1').replace(/^"(.*)"$/s, '$1')}}};
  if (j.type === 'item.started' && it.type === 'mcp_tool_call') return {connecteur: connecteurVise(it)};
  if (j.type !== 'item.completed') return {};
  if (it.type === 'agent_message') return {texte: String(it.text ?? '').trim()};
  if (it.type === 'file_change') {
    const chemins = (it.changes ?? []).map((x) => x.path).filter(Boolean);
    return chemins.length ? {geste: {outil: 'Edit', entree: {file_path: chemins[0], autres: chemins.length - 1}}} : {};
  }
  if (it.type === 'mcp_tool_call') return {connecteur: connecteurVise(it), geste: {outil: `mcp__${it.server ?? 'outil'}__${it.tool ?? ''}`, entree: it.arguments ?? {}}};
  if (it.type === 'web_search') return {geste: {outil: 'WebSearch', entree: {query: it.query ?? ''}}};
  return {};
}
