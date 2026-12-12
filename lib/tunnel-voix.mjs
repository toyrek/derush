// Dérush — le relais HTTPS : une adresse publique temporaire (https://….trycloudflare.com) qui mène à une porte de cet
// ordinateur. Deux usages : la télécommande du téléphone hors de la maison (lib/telephone-distance.mjs) et les liens
// d'enregistrement du Studio voix (lib/seances-voix.mjs).
//
// Le relais est le programme « cloudflared » de Cloudflare, en tunnel rapide : sans compte, avec une adresse tirée au
// hasard à chaque ouverture, qui ne vaut que tant qu'il tourne. Dérush le télécharge une seule fois (version fixée,
// empreinte vérifiée) dans son dossier des moteurs. Il ne reçoit jamais qu'une porte dédiée de 127.0.0.1, qui répond
// à « /sante » avec le nom du service attendu : jamais le serveur de Dérush lui-même.
//
// Tout ce qui peut échouer ici se dit en français, avec quoi faire : ces messages s'affichent tels quels dans la
// fenêtre « Suivre sur mon téléphone » et dans le Studio voix.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import https from 'node:https';
import {Resolver} from 'node:dns/promises';
import {distributionTunnelVoix, dossierSupport, programmeLocal, envSansSecrets, programmeDuProcessus, arreterParNumero, REFUS_PASSAGERS, TAR} from './plateforme.mjs';
import {lancer, renommer, effacer, ecrireJson, lireJson} from './outils.mjs';

const VERSION = '2026.11.2';
const EMPREINTES = {
  'cloudflared-darwin-amd64.tgz': '6153d9ec629174882a3adbff2f7dc5a24b4f3bdd7ccc38eaa84fba26eb890311',
  'cloudflared-darwin-arm64.tgz': 'f6d58eeec91ad1ec5fd1f7e4a587303772929b2625be5d24068033851c36ff55',
  'cloudflared-linux-amd64': '56f13335143ec0e22772963290683a84a04114a35ec64cbc794a4d39ff9bb8cf',
  'cloudflared-linux-arm': 'd219494581180764c6d2454409691bb06879d01b43cdeae12476070a7e4e4762',
  'cloudflared-linux-arm64': '04a7b7f08bce85d56b26ffe1fdbfbb21a074495a363d16f0783c40e25b5c5281',
  'cloudflared-windows-386.exe': '272154d4b8a83a2a9bd55502ab27e721838c42772396751eb5a5fc4739c9f23a',
  'cloudflared-windows-amd64.exe': '555b46c85582461d189cac30d14ad05480d612613801be9f110b8ce08c5b2113',
};
const TAILLE_MAX = 80 * 1024 * 1024;
const SILENCE_MAX = 30e3; // un téléchargement qui ne reçoit plus rien pendant ce temps est abandonné
const DELAI_CONNEXION = 45e3; // le relais doit avoir donné son adresse et rejoint Cloudflare
const DELAI_ADRESSE = 110e3; // puis l'adresse doit répondre depuis Internet (le temps que son nom soit connu)

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Une erreur dite en clair, à montrer telle quelle (les autres sont traduites avant de sortir d'ici). */
const souci = (message) => Object.assign(new Error(message), {relais: true});

// ——— installer le relais (une seule fois) ———
const dossierMoteur = () => path.join(dossierSupport(), 'moteurs', 'studio-voix');
const binaireRelais = () => path.join(dossierMoteur(), VERSION, programmeLocal('cloudflared'));
/** Le relais est-il déjà là ? Sinon, la première ouverture le télécharge (quelques dizaines de mégaoctets). */
export const relaisInstalle = () => !!process.env.DERUSH_CLOUDFLARED || fs.existsSync(binaireRelais());

/**
 * Télécharge la distribution du relais. Pas de limite de durée (une petite connexion met plusieurs minutes), mais
 * jamais plus de trente secondes sans rien recevoir.
 */
async function telecharger(nom) {
  const ctl = new AbortController();
  const lacher = () => ctl.abort();
  let garde = setTimeout(lacher, SILENCE_MAX);
  try {
    const r = await fetch(`https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/${nom}`, {signal: ctl.signal});
    if (!r.ok) throw souci(`Le téléchargement du relais HTTPS a été refusé (${r.status}). Réessaie dans quelques minutes.`);
    if (Number(r.headers.get('content-length') ?? 0) > TAILLE_MAX) throw souci('Le relais proposé est trop volumineux : Dérush ne l’installe pas.');
    const morceaux = [];
    let taille = 0;
    for await (const b of r.body) {
      clearTimeout(garde);
      garde = setTimeout(lacher, SILENCE_MAX);
      taille += b.length;
      if (taille > TAILLE_MAX) throw souci('Le relais proposé est trop volumineux : Dérush ne l’installe pas.');
      morceaux.push(b);
    }
    return Buffer.concat(morceaux);
  } catch (e) {
    if (e.relais) throw e;
    throw souci('Dérush n’a pas pu télécharger le relais HTTPS. Vérifie la connexion Internet de cet ordinateur, puis réessaie.');
  } finally { clearTimeout(garde); }
}

/**
 * Met le programme à sa place. Sous Windows, l'antivirus examine un programme qui vient d'arriver et le tient
 * quelques secondes : le renommage est alors refusé, puis accepté.
 */
async function poser(exe, binaire) {
  for (let k = 0; ; k++) {
    try { return renommer(exe, binaire); } catch (e) {
      if (fs.existsSync(binaire)) return; // un autre Dérush l'a installé entre-temps
      if (!REFUS_PASSAGERS.has(e.code) || k >= 8) throw e;
      await pause(1000);
    }
  }
}

/** Ce que d'anciennes installations ont laissé : un téléchargement interrompu, le relais d'une version précédente. */
async function menageMoteur() {
  const racine = dossierMoteur();
  let noms = [];
  try { noms = fs.readdirSync(racine); } catch { return; }
  for (const n of noms) {
    // une autre version que celle-ci (plusieurs dizaines de mégaoctets) : elle ne servira plus
    if (/^\d{4}\.\d+\.\d+$/.test(n) && n !== VERSION) await effacer(path.join(racine, n), {essais: 2});
  }
  let restes = [];
  try { restes = fs.readdirSync(path.join(racine, VERSION)).filter((n) => n.startsWith('.relais-')); } catch { return; }
  for (const n of restes) {
    const d = path.join(racine, VERSION, n);
    // récent : un autre Dérush est peut-être en train d'installer
    const age = Date.now() - (fs.statSync(d, {throwIfNoEntry: false})?.mtimeMs ?? Date.now());
    if (age > 15 * 60e3) await effacer(d, {essais: 2});
  }
}

let installation = null;
/** Le chemin du relais, téléchargé et vérifié s'il n'est pas encore là. */
async function installer() {
  if (process.env.DERUSH_CLOUDFLARED) return process.env.DERUSH_CLOUDFLARED;
  const nom = distributionTunnelVoix();
  const attendu = EMPREINTES[nom];
  if (!attendu) throw souci('Dérush ne sait pas ouvrir de lien HTTPS sur cette famille d’ordinateurs.');
  const binaire = binaireRelais();
  if (fs.existsSync(binaire)) return binaire;
  const dossier = path.dirname(binaire);
  let tmp = null;
  try {
    fs.mkdirSync(dossier, {recursive: true});
    await menageMoteur();
    tmp = fs.mkdtempSync(path.join(dossier, '.relais-'));
    const data = await telecharger(nom);
    if (createHash('sha256').update(data).digest('hex') !== attendu) throw souci('Le relais téléchargé ne correspond pas à la version vérifiée par Dérush : il n’est pas installé. Réessaie plus tard.');
    const brut = path.join(tmp, 'distribution');
    fs.writeFileSync(brut, data, {mode: 0o700});
    let exe = brut;
    if (nom.endsWith('.tgz')) {
      await lancer(TAR, ['-xzf', brut, '-C', tmp], {dureeMax: 60000});
      exe = path.join(tmp, 'cloudflared');
    }
    fs.chmodSync(exe, 0o700);
    await poser(exe, binaire);
    return binaire;
  } catch (e) {
    if (e.relais) throw e;
    throw souci('Dérush n’a pas pu installer le relais HTTPS sur cet ordinateur. Réessaie ; si un antivirus l’a mis de côté, autorise « cloudflared » dans le dossier de Dérush.');
  } finally {
    // un ménage raté ne fait jamais échouer une installation réussie
    if (tmp) await effacer(tmp);
  }
}

// ——— les relais laissés par un Dérush arrêté brutalement ———
// Chaque relais lancé laisse une fiche (son numéro de processus, celui de son Dérush). Elle s'en va avec lui. Si
// Dérush est arrêté brutalement (coupure, plantage, « Fin de tâche »), le relais continue seul, avec une adresse
// publique qui mène à une porte fermée : le prochain Dérush l'arrête à sa première ouverture.
const dossierFiches = () => path.join(dossierSupport(), 'voix-invitees', 'relais');
const ficheDe = (pid) => path.join(dossierFiches(), `${pid}.json`);
function noterRelais(pid, service) {
  try { ecrireJson(ficheDe(pid), {pid, derush: process.pid, service, depuis: new Date().toISOString()}); } catch { /* dossier de Dérush en lecture seule : pas de fiche */ }
}
function oublierRelais(pid) {
  try { fs.rmSync(ficheDe(pid), {force: true}); } catch { /* elle partira au prochain lancement */ }
}
let menageFait = false;
/**
 * Arrête les relais orphelins, une fois par lancement. Un relais n'est arrêté que si le Dérush qui l'a lancé n'est
 * plus là, et si le programme qui porte son numéro est bien un relais (un numéro peut avoir été repris par un autre).
 */
function arreterRelaisOublies() {
  if (menageFait) return;
  menageFait = true;
  let fiches = [];
  try { fiches = fs.readdirSync(dossierFiches()).filter((n) => /^\d+\.json$/.test(n)); } catch { return; }
  const moi = path.basename(process.execPath).replace(/\.exe$/i, '').toLowerCase();
  for (const n of fiches) {
    const fichier = path.join(dossierFiches(), n);
    const {pid, derush} = lireJson(fichier) ?? {};
    // un autre Dérush tourne encore avec ce relais (deux Dérush ouverts à la fois) : on n'y touche pas
    if (Number.isSafeInteger(derush) && derush !== process.pid && programmeDuProcessus(derush) === moi) continue;
    if (Number.isSafeInteger(pid) && programmeDuProcessus(pid) === 'cloudflared') arreterParNumero(pid);
    try { fs.rmSync(fichier, {force: true}); } catch { /* au prochain lancement */ }
  }
}

// ——— attendre que l'adresse réponde vraiment ———
/** Les serveurs de noms qui font autorité pour trycloudflare.com : eux savent tout de suite qu'un nom vient de naître. */
async function dnsDuRelais() {
  try {
    const systeme = new Resolver({timeout: 1800, tries: 1});
    const noms = await systeme.resolveNs('trycloudflare.com');
    const adresses = await Promise.allSettled(noms.map((n) => systeme.resolve4(n)));
    const serveurs = adresses.filter((x) => x.status === 'fulfilled').flatMap((x) => x.value);
    if (!serveurs.length) return null;
    const autorite = new Resolver({timeout: 1800, tries: 1});
    autorite.setServers(serveurs);
    return autorite;
  } catch { return null; }
}
/**
 * L'adresse publique répond-elle, et par notre porte ? Le nom n'est jamais demandé au DNS habituel de l'ordinateur :
 * un nom consulté trop tôt y resterait « inconnu » pendant plusieurs minutes (et de même dans le téléphone).
 */
async function pageDisponible(url, autorite, service) {
  try {
    const nom = new URL(url).hostname;
    let adresse;
    if (autorite) {
      try { [adresse] = await autorite.resolve4(nom); } catch (e) { if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') return false; }
    }
    if (!adresse) {
      const dns = await fetch(`https://cloudflare-dns.com/dns-query?type=A&name=${encodeURIComponent(nom)}`, {headers: {Accept: 'application/dns-json'}, signal: AbortSignal.timeout(4500)});
      adresse = (await dns.json()).Answer?.find((a) => a.type === 1)?.data;
    }
    if (!adresse) return false;
    return await new Promise((resolve) => {
      const req = https.get(`${url}/sante`, {family: 4, autoSelectFamily: false, lookup: (_nom, _options, cb) => cb(null, adresse, 4), signal: AbortSignal.timeout(6000)}, (res) => {
        let texte = '';
        res.setEncoding('utf8');
        res.on('data', (s) => { if (texte.length < 500) texte += s; });
        res.on('end', () => { try { resolve(res.statusCode === 200 && JSON.parse(texte).service === service); } catch { resolve(false); } });
        res.on('error', () => resolve(false));
      });
      req.on('error', () => resolve(false));
    });
  } catch {
    try {
      const r = await fetch(`${url}/sante`, {signal: AbortSignal.timeout(4500)});
      return r.ok && (await r.json()).service === service;
    } catch { return false; }
  }
}

// ——— ouvrir un relais ———
/** Pourquoi le relais n'a pas pu se connecter, d'après ce qu'il a écrit (en anglais) : dit en clair, ou null. */
export function raisonDuRelais(journal) {
  const j = String(journal ?? '');
  if (/429 Too Many|Too Many Requests|status(?: code)?[ :=]*429|error code: 1015/i.test(j)) return 'Cloudflare refuse pour l’instant d’ouvrir un nouveau lien depuis cette connexion (trop de liens demandés). Réessaie dans quelques minutes.';
  if (/no such host|server misbehaving|network is unreachable|no route to host|i\/o timeout|connection refused|connection reset|context deadline exceeded/i.test(j)) return 'Le relais HTTPS n’arrive pas à joindre Internet. Vérifie la connexion de cet ordinateur (un pare-feu ou un réseau d’entreprise peut aussi le bloquer), puis réessaie.';
  return null;
}

export const ouvrirTunnelVoix = (origine, signal, surEtape) => ouvrirTunnel(origine, 'derush-voix', signal, surEtape);
export const ouvrirTunnelTelephone = (origine, signal, surEtape) => ouvrirTunnel(origine, 'derush-mobile', signal, surEtape);
export const ouvrirTunnelProjection = (origine, signal, surEtape) => ouvrirTunnel(origine, 'derush-projection', signal, surEtape);

/**
 * Ouvre une adresse publique vers `origine` (une porte dédiée de 127.0.0.1 qui répond `service` à « /sante »).
 * `signal` abandonne l'ouverture ; `surEtape` reçoit « installation » (premier téléchargement), « connexion », puis
 * « adresse » (le lien existe, Dérush attend qu'il réponde depuis Internet).
 * Rend {url, arreter(), fermeture (une promesse tenue quand le relais s'est arrêté), pid}.
 */
async function ouvrirTunnel(origine, service, signal, surEtape = () => {}) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origine)) throw souci('Le relais attend une porte dédiée sur cet ordinateur.');
  let sante = null;
  try {
    const r = await fetch(`${origine}/sante`, {signal: AbortSignal.timeout(5000), redirect: 'error'});
    sante = r.ok ? await r.json() : null;
  } catch { /* dit juste dessous */ }
  if (sante?.service !== service) throw souci('La porte dédiée ne répond pas.');

  surEtape(relaisInstalle() ? 'connexion' : 'installation');
  installation ??= installer().finally(() => { installation = null; });
  const executable = await installation;
  signal?.throwIfAborted();
  arreterRelaisOublies();
  surEtape('connexion');

  // le relais ne lit ni les réglages Cloudflare de la personne (son dossier personnel), ni les variables TUNNEL_*
  const profil = path.join(dossierSupport(), 'voix-invitees', 'profil-tunnel');
  fs.mkdirSync(profil, {recursive: true, mode: 0o700});
  const env = envSansSecrets();
  for (const k of Object.keys(env)) if (/^TUNNEL_/i.test(k)) delete env[k];
  const proc = spawn(executable, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--metrics', '127.0.0.1:0', '--url', origine],
    {env: {...env, HOME: profil, USERPROFILE: profil}, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
  let url = null;
  let connecte = false;
  let fini = false;
  let journal = '';
  const arreter = () => { if (!fini) { try { proc.kill(); } catch { /* déjà fini */ } } };
  signal?.addEventListener('abort', arreter, {once: true});
  process.once('exit', arreter);
  if (proc.pid) noterRelais(proc.pid, service);
  const fermeture = new Promise((resolve) => {
    proc.once('close', () => {
      fini = true;
      process.off('exit', arreter);
      signal?.removeEventListener('abort', arreter);
      if (proc.pid) oublierRelais(proc.pid);
      resolve();
    });
  });
  try {
    await new Promise((ok, ko) => {
      const limite = setTimeout(() => ko(souci(raisonDuRelais(journal) ?? 'Le relais HTTPS ne répond pas. Vérifie la connexion Internet de cet ordinateur, puis réessaie.')), DELAI_CONNEXION);
      const finir = (erreur) => { clearTimeout(limite); erreur ? ko(erreur) : ok(); };
      // les deux sorties restent lues jusqu'au bout : un relais dont personne ne lit le journal finirait par se figer
      const lire = (b) => {
        journal = (journal + b.toString()).slice(-12000);
        url ??= journal.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0] ?? null;
        connecte ||= /Registered tunnel connection/i.test(journal);
        if (url && connecte) finir();
      };
      proc.stdout.on('data', lire);
      proc.stderr.on('data', lire);
      proc.once('error', () => finir(souci(fs.existsSync(executable)
        ? 'Dérush ne peut pas lancer le relais HTTPS (un antivirus le bloque peut-être). Autorise « cloudflared » dans le dossier de Dérush, puis réessaie.'
        : 'Le relais HTTPS a disparu du dossier de Dérush (un antivirus l’a peut-être mis de côté). Réessaie : Dérush le téléchargera de nouveau.')));
      proc.once('close', () => finir(souci(raisonDuRelais(journal) ?? 'Le relais HTTPS s’est arrêté avant d’être connecté. Réessaie dans un instant.')));
    });
    signal?.throwIfAborted();
    surEtape('adresse');
    const limite = Date.now() + DELAI_ADRESSE;
    const autorite = await dnsDuRelais();
    while (!fini && Date.now() < limite) {
      if (await pageDisponible(url, autorite, service) && !fini && !signal?.aborted) return {url, arreter, fermeture, pid: proc.pid};
      await pause(2500);
    }
    signal?.throwIfAborted();
    throw souci(fini ? 'Le relais HTTPS s’est arrêté. Réessaie dans un instant.' : 'Le lien HTTPS est créé mais ne répond pas encore depuis Internet. Réessaie dans une minute.');
  } catch (e) {
    arreter();
    throw e;
  }
}
