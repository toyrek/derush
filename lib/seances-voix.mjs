// Le studio de voix invitée, côté ordinateur de montage. Il crée les liens privés, suit chaque séance et range la
// voix reçue dans le projet. Les prises attendent dans une « collecte » (lib/studio-voix-web.mjs) : celle de cet
// ordinateur, montrée au téléphone par un lien HTTPS temporaire, ou celle d'un relais hébergé, joignable poste éteint.
//
// États d'une séance dans le registre de Dérush : ouverte (la personne enregistre), envoyee (sa voix attend d'être
// rangée dans le projet), recue (le MP4 est dans le projet), fermee (fermée ici), expiree (échéance passée).
// Le relais, lui, dit ouverte, envoyee puis recu : son état est toujours traduit, jamais recopié.
import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {dossierSupport, garderEveille} from './plateforme.mjs';
import {FFMPEG, lancer, lireJson, renommer, effacer, ecrireFichierSur} from './outils.mjs';
import {slug} from './commun.mjs';
import {ajouterMedia} from './medias.mjs';
import {texteALire, ecrireTexte, redigerPourPrompteur} from './voix-off.mjs';
import {scriptPourVoix, repartirVoix} from './script-voix.mjs';
import {diagnosticVoix, preparerReprise} from './calage-voix.mjs';
import {proposerReformulation, lireReformulation} from './reformulation-voix.mjs';
import {creerCollecteVoix, empreinteVoix, formatPriseVoix, MAX_PRISE, GRACE_VOIX} from './studio-voix-web.mjs';
import {ouvrirTunnelVoix, arreterRelaisOublies} from './tunnel-voix.mjs';
import {cheminQr} from './qr.mjs';
import {ajouterLecons, leconsDe} from './carnet.mjs';
import {apprend, espaceDuProjet} from './espaces.mjs';

const HEURE = 3600000, JOUR = 24 * HEURE;
const DUREE_LIEN = 7 * JOUR;
/** Une séance fermée ou expirée reste visible un mois après son échéance, puis sa fiche quitte le registre. */
const OUBLI = 30 * JOUR;
const MAX_OUVERTES = 30;
/** Sans un octet du relais pendant ce délai, l'appel est abandonné : la relève suivante le refera. */
const SILENCE_RELAIS = 20000;
/** Après un import raté, on attend de plus en plus avant de recommencer, puis on s'arrête : à la personne de décider. */
const ATTENTES_IMPORT = [10000, 30000, 120000, 600000];
/** Octets par seconde du son décodé : 48 kHz, 16 bits, une voie. */
const DEBIT_PCM = 96000;
/** Un dossier provisoire d'import plus vieux que cela vient d'un arrêt brutal : un import dure quelques secondes. */
const VIEUX_PROVISOIRE = 10 * 60000;
/** Ce que FFmpeg répond quand la prise elle-même est abîmée (à refaire), et non l'ordinateur en défaut. */
const PRISE_ABIMEE = /invalid data|moov atom|stream map|matches no streams|invalid .*header|end of file|error.*decod|ebml header|could not find codec parameters/i;

const ETAPES = {
  porte: 'Ouverture du studio sur cet ordinateur…',
  installation: 'Première fois : Dérush télécharge son relais HTTPS (quelques dizaines de mégaoctets)…',
  connexion: 'Connexion du relais HTTPS…',
  adresse: 'Dérush vérifie que le studio répond depuis Internet…',
  publication: 'Cloudflare tarde à publier le nom du studio. Garde Dérush ouvert. Le même relais reste en attente jusqu’à 35 minutes. Redemande le lien dans quelques minutes.',
  pret: 'Le studio répond en HTTPS. Redemande le lien maintenant avec les mêmes phrases. Le relais se referme après dix minutes sans demande.',
};
const RESERVE_VOIX = 10 * 60000; // temps pour redemander le lien après une publication tardive
const HORS_LIGNE = 'Ce lien ne répond plus : Dérush a redémarré, ou son relais HTTPS s’est arrêté (connexion coupée, mise en veille). Remets-le en ligne, puis renvoie le nouveau lien : l’ancien ne marche plus.';
const ADRESSE_CHANGEE = 'Ce lien a une nouvelle adresse : l’ancienne ne marche plus. Renvoie-le à la personne invitée ; les phrases qu’elle a déjà gardées sont conservées.';
/** La même alerte sous la séance, datée : elle y reste tant que la personne invitée ne s'est pas servie du nouveau lien. */
const adresseChangeeLe = (quand) => `Ce lien a changé d’adresse le ${new Date(quand).toLocaleString('fr-FR', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'})} : l’ancienne ne marche plus. Si ce n’est pas déjà fait, renvoie-le à la personne invitée ; les phrases qu’elle a déjà gardées sont conservées.`;
const RELAIS_VIDE = 'Le relais ne connaît plus cette séance (ses données ont peut-être été effacées). Crée un nouveau lien.';
const VOIX_SANS_FICHIER = 'Cette voix a déjà été remise à Dérush, mais son fichier n’est plus dans le projet. Pour la refaire, retire cette séance de la liste (ou ferme-la), puis crée un nouveau lien.';
const TROP_TARD = 'Le lien a expiré : ces phrases ne peuvent plus être refaites. Crée un nouveau lien.';
const SUITE_A_REFAIRE = ' La personne invitée n’a qu’à rouvrir son lien : seules ces phrases lui sont redemandées.';
/** Pourquoi une séance n'a plus de lien à donner. */
const SANS_LIEN = {
  envoyee: 'Cette voix a déjà été envoyée : son lien ne sert plus.',
  recue: 'Cette voix est déjà dans le projet. Pour la refaire, ferme la séance puis crée un nouveau lien.',
  fermee: 'Cette séance est fermée. Crée un nouveau lien depuis le studio voix.',
  expiree: 'Ce lien a expiré. Crée un nouveau lien depuis le studio voix.',
};
/** Les mêmes états, en quelques mots, pour la conversation. */
const ETAT_EN_MOTS = {
  ouverte: 'lien ouvert', envoyee: 'voix déjà envoyée, import en cours', recue: 'voix déjà reçue',
  fermee: 'séance fermée', expiree: 'lien expiré',
};
/** Pourquoi une prise est redemandée. Les codes sont ceux que le relais transmet à la page du téléphone. */
const MOTIFS = {illisible: 'prise illisible', courte: 'prise trop courte', longue: 'plus de deux minutes'};

const secret = () => randomBytes(32).toString('base64url');
const idNeuf = () => randomBytes(16).toString('hex');
const valide = (s) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
const empreinte = (donnees) => createHash('sha256').update(JSON.stringify(donnees)).digest('hex');

/** Une erreur dont le message est déjà une phrase à montrer telle quelle. */
const souci = (message, plus = {}) => Object.assign(new Error(message), plus);

/**
 * Les erreurs de Dérush sont des phrases en français. Celles du système (fichier retenu, disque plein, réponse
 * coupée) portent un code ou un nom technique et un texte en anglais : `repli` est montré à leur place.
 */
function enClair(e, repli) {
  const technique = !(e instanceof Error) || e.code !== undefined || e.name !== 'Error';
  return technique ? souci(repli, {cause: e}) : e;
}

/** « La phrase 3 est à refaire (prise illisible). » ou « Phrases à refaire : 2 (prise trop courte), 5 (…). » */
function phraseARefaire(fautives) {
  if (fautives.length === 1) return `La phrase ${fautives[0].phrase + 1} est à refaire (${MOTIFS[fautives[0].motif]}).`;
  return `Phrases à refaire : ${fautives.map((f) => `${f.phrase + 1} (${MOTIFS[f.motif]})`).join(', ')}.`;
}

const fichierIdProjet = (P) => path.join(P.cache, 'studio-voix-id');

/**
 * L'identifiant du projet pour ses voix invitées, rangé dans son cache : il suit le projet quand on le déplace.
 * Un fichier vide ou abîmé (écriture coupée par un arrêt brutal) est refait : sinon l'identifiant vide cacherait
 * toutes les séances du projet.
 */
function idProjet(P, creer = false) {
  let lu = '';
  try { lu = fs.readFileSync(fichierIdProjet(P), 'utf8').trim(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (valide(lu)) return lu;
  if (!creer) return null;
  const id = idNeuf();
  fs.mkdirSync(P.cache, {recursive: true});
  try {
    fs.writeFileSync(fichierIdProjet(P), id, {flag: 'wx', mode: 0o600});
    return id;
  } catch (e) { if (e.code !== 'EEXIST') throw e; }
  // Le fichier existe : un autre Dérush vient de l'écrire (on prend le sien), ou il est abîmé (on le refait).
  const autre = idProjet(P);
  if (autre) return autre;
  ecrireFichierSur(fichierIdProjet(P), id, {mode: 0o600});
  return id;
}

/**
 * Deux chemins mènent-ils au même dossier ? C'est le disque qui le dit, pas leur texte : « c:\ » et « C:\ », une autre
 * casse ou un lien désignent le même dossier, une copie du projet en est un autre. Sans réponse sûre du disque : non.
 */
function memeDossier(a, b) {
  try {
    const x = fs.statSync(a, {bigint: true}), y = fs.statSync(b, {bigint: true});
    return x.isDirectory() && x.ino !== 0n && x.ino === y.ino && x.dev === y.dev;
  } catch { return false; }
}

const collecteLocale = (base) => base.startsWith('http://127.0.0.1:');
const injoignable = (base) => souci(collecteLocale(base)
  ? 'Le studio voix de cet ordinateur ne répond pas. Si cela continue, ferme puis rouvre Dérush.'
  : 'Le relais de voix est injoignable. Vérifie la connexion Internet de cet ordinateur.', {reseau: true});

/**
 * Un appel au relais (la collecte de cet ordinateur ou le relais hébergé). Tout ce qui peut mal se passer revient
 * en phrase à montrer : jamais « fetch failed » ni « Unexpected token ». `statut` n'est posé que si c'est bien le
 * relais qui répond (son JSON porte « erreur ») : la page 404 d'un hébergeur en plein redéploiement ne doit fermer
 * aucune séance. Une erreur `reseau` est passagère : l'appel sera refait.
 */
async function requete(base, route, cle, {methode = 'GET', donnees, entetes = {}, binaire = false} = {}) {
  const arret = new AbortController();
  let minuteur;
  // Le délai compte le silence, pas la durée totale : une longue prise passe sur une connexion lente.
  const armer = () => { clearTimeout(minuteur); minuteur = setTimeout(() => arret.abort(), SILENCE_RELAIS); };
  armer();
  try {
    let r;
    try {
      r = await fetch(base + route, {method: methode, redirect: 'error', signal: arret.signal,
        headers: {Authorization: 'Bearer ' + cle, ...(donnees ? {'Content-Type': 'application/json'} : {}), ...entetes},
        body: donnees ? JSON.stringify(donnees) : undefined});
    } catch { throw injoignable(base); }
    armer(); // le relais vient de répondre : le silence se compte de nouveau à partir d'ici
    if (!r.ok) {
      const m = await r.json().catch(() => null);
      if (typeof m?.erreur === 'string' && m.erreur) throw souci(m.erreur, {statut: r.status});
      throw souci(`Le relais de voix ne répond pas comme prévu (${r.status}). Réessaie dans quelques minutes.`, {reseau: true});
    }
    if (!binaire) {
      try { return await r.json(); } catch {
        throw arret.signal.aborted ? injoignable(base)
          : souci('Le relais de voix a rendu une réponse illisible. Réessaie dans quelques minutes.', {reseau: true});
      }
    }
    const morceaux = [];
    let taille = 0;
    try {
      for await (const b of r.body) {
        armer();
        taille += b.length;
        if (taille > MAX_PRISE) break;
        morceaux.push(b);
      }
    } catch { throw injoignable(base); }
    if (taille > MAX_PRISE) throw souci('La prise dépasse la taille permise.');
    return Buffer.concat(morceaux);
  } finally { clearTimeout(minuteur); }
}

function adresseRelais(url) {
  let u = null;
  try { u = new URL(url); } catch { /* dit juste dessous */ }
  if (!u || u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') throw souci('Indique l’origine HTTPS du relais, sans chemin.');
  return u.origin;
}

/** Le relais hébergé choisi par la personne (variables de Dérush ou .env.local de son dossier), ou null. */
function relaisHeberge(support) {
  let reglages = {};
  try { reglages = parseEnv(fs.readFileSync(path.join(support, '.env.local'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const url = process.env.DERUSH_VOIX_RELAIS_URL || reglages.DERUSH_VOIX_RELAIS_URL;
  return url ? {base: adresseRelais(url), cle: process.env.DERUSH_VOIX_RELAIS_CLE || reglages.DERUSH_VOIX_RELAIS_CLE} : null;
}

/** FFmpeg, avec une phrase claire quand il manque. Toute autre erreur revient telle quelle : l'appelant la classe. */
async function ffmpeg(args, dureeMax) {
  try { await lancer(FFMPEG, ['-nostdin', '-v', 'error', '-y', ...args], {dureeMax}); }
  catch (e) {
    if (/Impossible de lancer/.test(e.message)) throw souci('FFmpeg est nécessaire pour récupérer la voix.');
    throw e;
  }
}

/** Les répliques d'une séance, telles que la personne invitée les lit. */
function repliques(s) {
  return s.phrases.map(({ordre_script, texte, ton, pause}, i) => ({ordre_script: ordre_script ?? i + 1, texte, ton, pause}));
}

/** Ajoute une phrase au message d'une réponse, sans perdre celui qu'elle porte déjà. */
const avecMessage = (reponse, phrase) => ({...reponse, message: [reponse.message, phrase].filter(Boolean).join(' ')});

/** Ce qu'il faut savoir d'une distribution à plusieurs voix : combien de liens, et qui n'en a pas. */
function bilanDesLiens(invitations) {
  const sans = invitations.filter((i) => !i.lien);
  const bilan = {liens: invitations.length - sans.length, sans_lien: sans.length};
  if (!sans.length) return bilan;
  const qui = sans.map((i) => `${i.narrateur} (${ETAT_EN_MOTS[i.etat] ?? 'séance terminée'})`).join(', ');
  return {...bilan, message: `${sans.length} narrateur${sans.length > 1 ? 's' : ''} sur ${invitations.length} sans nouveau lien : ${qui}. Pour refaire une voix déjà reçue, ferme sa séance (ou retire-la de la liste), puis recrée les liens.`};
}

const anciensLiens = (n) => (n > 1
  ? `${n} anciens liens de cette vidéo restent ouverts avec un autre texte : ferme-les s’ils ne servent plus.`
  : 'Un ancien lien de cette vidéo reste ouvert avec un autre texte : ferme-le s’il ne sert plus.');

export function creerStudioVoix(ctx, {support = dossierSupport(), tunnel = ouvrirTunnelVoix, intervalle = 10000, dureeReserve = RESERVE_VOIX} = {}) {
  const racine = path.join(support, 'voix-invitees'), registre = path.join(racine, 'seances');
  const fichierFiche = (id) => path.join(registre, id + '.json');
  const abandon = new AbortController(); // coupe une ouverture de lien en cours quand Dérush se ferme
  let local = null;            // la collecte de cet ordinateur : {base, cle, serveur}
  let ouvertureLocale = null;  // son démarrage en cours
  let partage = null;          // le lien HTTPS temporaire ouvert : {url, arreter, fermeture, pid}
  let demarrage = null;        // son ouverture en cours
  let etape = null;            // où en est cette ouverture, pour le dire à l'écran
  let reserve = null;          // relais vérifié après le retour de la commande, sans invitation
  let echecDiffere = null;     // message à rendre au prochain contrôle du studio
  let ferme = false, sonde = false, demandes = 0, dernierMenage = 0;
  let fileCreations = Promise.resolve();
  const travaux = new Map();      // séance → sa synchronisation en cours
  const annonces = new Map();     // séance → ce qui vient de mal se passer, montré sous la séance
  const fermetures = new Set();   // séances en train d'être fermées : la relève n'y touche pas
  const echecs = new Map();       // séance → {nombre, prochain, arret} : imports ratés et prochain essai
  const provisoires = new Set();  // dossiers d'import en cours d'usage : le ménage les laisse

  // Un Dérush arrêté brutalement a pu laisser son relais en route : une adresse publique sans porte derrière, et un
  // ordinateur qu'il tient éveillé. Ce ménage n'attend pas l'ouverture d'un prochain lien.
  arreterRelaisOublies();

  // — le registre : une fiche par séance, avec ses deux secrets, hors du projet —

  const lireFiche = (id) => lireJson(fichierFiche(id));
  const identifiants = () => (fs.existsSync(registre)
    ? fs.readdirSync(registre).filter((n) => /^[a-f0-9]{32}\.json$/.test(n)).map((n) => n.slice(0, 32)) : []);
  const toutes = () => identifiants().map(lireFiche).filter(Boolean);
  function ecrire(s) {
    fs.mkdirSync(registre, {recursive: true, mode: 0o700});
    ecrireFichierSur(fichierFiche(s.id), JSON.stringify(s), {mode: 0o600});
  }

  /** Remet `s` à l'image de sa fiche. Rend false si la fiche n'existe plus ou si la séance a été fermée entre-temps. */
  function relire(s) {
    const fraiche = lireFiche(s.id);
    if (!fraiche) return false;
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, fraiche);
    return s.etat !== 'fermee';
  }

  /**
   * Change quelques champs d'une séance. La fiche est relue juste avant : pendant qu'on attendait le relais, une
   * autre lecture a pu ranger la voix ou la personne a pu fermer la séance, et réécrire une copie ancienne
   * effacerait ce travail. Une séance fermée ne se rouvre pas ; `undefined` retire le champ.
   */
  function noter(s, champs) {
    if (!relire(s)) return s;
    for (const [k, v] of Object.entries(champs)) { if (v === undefined) delete s[k]; else s[k] = v; }
    ecrire(s);
    return s;
  }

  /**
   * Une séance appartient au dossier de projet où elle a été créée : deux copies d'un même projet partagent parfois
   * le même identifiant sans partager leurs voix. Si ce dossier n'existe plus, le projet a été déplacé ou renommé :
   * la séance le suit, et sa fiche retient le nouveau chemin. L'espace ne compte pas : ranger un projet dans un
   * autre espace ne doit pas cacher ses voix.
   */
  function sienne(P, s, id = idProjet(P)) {
    if (!id || s.projet !== id) return false;
    if (s.racine === P.racine) return true;
    // le dossier d'origine existe encore : c'est le même sous une autre écriture, ou celui d'une autre copie du projet
    if (fs.existsSync(s.racine)) return memeDossier(s.racine, P.racine);
    const fraiche = lireFiche(s.id);
    if (fraiche) ecrire({...fraiche, racine: P.racine});
    s.racine = P.racine;
    return true;
  }
  const estIci = (P, s) => !ferme && ctx.P === P && sienne(P, s);
  function seance(P, id) {
    const s = valide(id) ? lireFiche(id) : null;
    if (!s || !sienne(P, s)) throw souci('Séance inconnue pour ce projet.');
    return s;
  }
  /** Plus rien à suivre : fermée, expirée, ou voix reçue et accusée au relais. */
  const finie = (s) => s.etat === 'fermee' || s.etat === 'expiree' || (s.etat === 'recue' && s.accuse === true);

  // — la collecte de cet ordinateur et son lien HTTPS temporaire —

  async function localPret() {
    if (ferme) throw souci('Dérush ferme le studio.');
    if (local) return local;
    ouvertureLocale ??= (async () => {
      const cle = secret(), serveur = creerCollecteVoix({dossier: path.join(racine, 'collecte'), cle});
      await new Promise((ok, ko) => { serveur.once('error', ko); serveur.listen(0, '127.0.0.1', ok); });
      if (ferme) { serveur.close(); throw souci('Le studio est fermé.'); }
      return local = {base: 'http://127.0.0.1:' + serveur.address().port, cle, serveur};
    })().finally(() => { ouvertureLocale = null; });
    return ouvertureLocale;
  }
  const cible = async (s) => s.hote || (await localPret()).base;

  /**
   * Tous les liens temporaires passent par le même relais HTTPS. Quand il rouvre, c'est sous une autre adresse :
   * chaque séance encore ouverte la retient, avec la date du changement, pour que l'ancien lien ne soit pas attendu
   * en vain.
   */
  function retenirAdresse(adresse) {
    const maintenant = Date.now();
    for (const s of toutes()) {
      if (s.hote || s.etat !== 'ouverte' || s.expire <= maintenant || s.adresse === adresse) continue;
      noter(s, {adresse, adresseChangee: maintenant});
    }
  }

  /**
   * Ouvre le lien HTTPS temporaire vers la collecte de cet ordinateur, une seule fois même si plusieurs demandes
   * arrivent ensemble. Tant qu'il est ouvert, l'ordinateur ne s'endort pas : personne n'est là pour le réveiller
   * quand la personne invitée enregistre.
   */
  function ouvrirPartage() {
    if (demarrage) return demarrage;
    echecDiffere = null;
    // Si le nom tarde, rendre la main avant le délai de la commande. Seul le relais continue,
    // jamais la création d'une séance, et chaque demande entre-temps retrouve la même attente.
    let rendreLaMain;
    const attente = new Promise(ok => { rendreLaMain = () => ok(null); });
    const ouverture = (async () => {
      etape = 'porte';
      const l = await localPret();
      let t;
      try {
        t = await tunnel(l.base, abandon.signal, (e) => {
          etape = e;
          if (e === 'publication') rendreLaMain();
        });
      } catch (e) {
        if (ferme) throw souci('Dérush ferme le studio.');
        // un message du relais est déjà une phrase claire ; une erreur du système ne s'affiche pas telle quelle
        const repli = 'Dérush n’a pas pu ouvrir le lien HTTPS. Vérifie la connexion Internet de cet ordinateur, puis réessaie.';
        if (etape === 'publication') echecDiffere = e.relais ? e.message : repli;
        throw enClair(e, repli);
      }
      if (ferme) { t.arreter(); throw souci('Le studio est fermé.'); }
      partage = t;
      if (etape === 'publication') {
        reserve = setTimeout(() => {
          if (partage !== t) return;
          reserve = null;
          partage = null;
          t.arreter();
          echecDiffere = 'Le studio a refermé le relais resté sans demande pendant dix minutes. Redemande le lien.';
        }, dureeReserve);
        reserve.unref();
      } else {
        try { retenirAdresse(t.url); } catch { /* chaque lien retiendra sa nouvelle adresse quand on le redemandera */ }
      }
      if (t.pid) garderEveille(t.pid);
      // S'il s'arrête tout seul (connexion coupée, veille, antivirus), ses séances sont dites « hors ligne ».
      // Un relais qui n'annonce pas sa fin (`fermeture` absente) est tenu pour ouvert jusqu'à ce qu'on l'arrête.
      if (t.fermeture) Promise.resolve(t.fermeture).then(() => {
        if (partage !== t) return;
        partage = null;
        if (reserve) {
          clearTimeout(reserve);
          reserve = null;
          echecDiffere = 'Le relais HTTPS s’est arrêté avant la création du lien. Redemande le lien.';
        }
      }).catch(() => {});
      return t;
    })().finally(() => { demarrage = null; etape = null; });
    demarrage = Promise.race([ouverture, attente]);
    return demarrage;
  }

  /** L'adresse où la personne invitée ouvre sa séance : le relais hébergé, ou le lien temporaire, ouvert au besoin. */
  async function publique(s) {
    if (s.hote) return s.hote;
    const t = partage ?? await ouvrirPartage();
    if (!t) throw souci(ETAPES.publication, {publication: true});
    if (reserve) {
      clearTimeout(reserve);
      reserve = null;
      try { retenirAdresse(t.url); } catch { /* la demande en cours retiendra son adresse */ }
    }
    return t.url;
  }

  /** Le lien temporaire ne reste ouvert que tant qu'une séance s'en sert : celle dont le lien porte son adresse. */
  function fermerPartageInutile() {
    if (!partage || demandes || demarrage || reserve) return;
    const maintenant = Date.now(), adresse = partage.url;
    const sert = (s) => !s.hote && s.adresse === adresse && s.expire > maintenant && ['ouverte', 'envoyee'].includes(s.etat);
    if (toutes().some(sert)) return;
    const t = partage;
    partage = null;
    t.arreter();
  }

  // — ce que Dérush dit d'une séance —

  function fichePublique(P, s) {
    const maintenant = Date.now(), echec = echecs.get(s.id);
    // Seul un lien temporaire encore attendu peut être « hors ligne » : le relais hébergé, lui, ne s'éteint pas.
    const enLigne = !s.hote && s.etat === 'ouverte' && s.expire > maintenant ? Boolean(s.adresse) && partage?.url === s.adresse : null;
    const changee = enLigne === true && Number.isFinite(s.adresseChangee);
    const messages = [annonces.get(s.id) ?? (s.etat === 'ouverte' ? s.aRefaire : null) ?? s.souci,
      enLigne === false ? HORS_LIGNE : null, changee ? adresseChangeeLe(s.adresseChangee) : null].filter(Boolean);
    const nomMedia = s.media ? P.media(s.media)?.nom : null;
    return {
      seance: s.id, titre: s.titre, sequence: s.sequence, etat: s.etat, expire: s.expire, phrases: s.phrases.length,
      ...(s.narrateur ? {narrateur: s.narrateur} : {}), ...(s.lot ? {lot: s.lot} : {}),
      recues: s.recues ?? 0, media: s.media ?? null, ...(nomMedia ? {media_nom: nomMedia} : {}), passages: s.passages ?? [],
      hebergement: s.hote ? 'permanent' : 'temporaire',
      ...(enLigne === null ? {} : {en_ligne: enLigne}),
      ...(changee ? {adresse_changee: true} : {}),
      ...(s.etat === 'envoyee' ? {a_recuperer_avant: s.garde ?? s.expire} : {}),
      ...(echec?.arret ? {import_arrete: true} : {}),
      ...(messages.length ? {message: messages.join(' ')} : {}),
    };
  }

  function refuserSansLien(s) {
    if (s.etat !== 'ouverte') throw souci(SANS_LIEN[s.etat] ?? 'Cette séance est terminée.');
    if (s.expire <= Date.now()) throw souci(SANS_LIEN.expiree);
  }

  /**
   * Le lien d'une séance ouverte. La fiche retient l'adresse donnée : après un redémarrage, le lien temporaire en
   * reçoit une autre, et la réponse le dit (`adresse_changee`) pour que l'ancien lien ne soit pas attendu en vain.
   */
  async function lien(P, s, inclureTexte = false) {
    refuserSansLien(s);
    demandes++;
    try {
      const origine = await publique(s);
      // L'ouverture a pu durer deux minutes : la séance a peut-être été fermée, ou sa voix envoyée, entre-temps.
      if (!relire(s)) throw souci(SANS_LIEN.fermee);
      refuserSansLien(s);
      // Une autre adresse que celle déjà donnée (ou aucune, pour une séance d'avant cette mémoire) : l'ancien lien est mort avec son relais.
      if (!s.hote && s.adresse !== origine) noter(s, {adresse: origine, adresseChangee: Date.now()});
      return {...fichePublique(P, s), lien: origine + '/#' + s.id + '.' + s.invite, ...(inclureTexte ? {script: repliques(s)} : {})};
    } finally { demandes--; }
  }

  // — créer les séances d'un script —

  /**
   * Une séance par voix du script. La même distribution (même vidéo, même titre, mêmes répliques) retrouve ses
   * séances au lieu d'en ouvrir d'autres : redemander les liens rend les mêmes, et ne recrée que celui d'une voix
   * dont la séance a été fermée ou a expiré.
   */
  async function distribuer(P, script, groupes, sequence, espace, inclureTexte) {
    const verifierProjet = () => {
      if (ferme || ctx.P !== P || sequence !== P.d.sequence || espace !== (P.d.espace ?? 'moi')) throw souci('Le projet a changé pendant la préparation. Rouvre le studio dans la vidéo choisie.');
    };
    verifierProjet();
    const projet = idProjet(P, true), maintenant = Date.now();
    const precedentes = toutes().filter((s) => sienne(P, s, projet));
    const nommees = Boolean(groupes[0].narrateur);
    // « repere » (un repère estimé) n'entre pas dans la signature : elle reste celle des séances déjà ouvertes.
    const signature = empreinte([sequence, script.titre, groupes.map((g) => ({...g, phrases: g.phrases.map(({repere, ...p}) => p)}))]);
    const memes = precedentes.filter((s) => s.distribution === signature).sort((a, b) => b.creation - a.creation);
    const lotCourant = memes[0]?.lot, anciennes = memes.filter((s) => s.lot === lotCourant);
    const nonEchue = (s) => s.expire > maintenant;
    const active = (s) => nonEchue(s) && ['ouverte', 'envoyee'].includes(s.etat);
    const utile = (s) => active(s) || s.etat === 'recue';
    // Par voix, la séance la plus récente qui sert encore. Une séance fermée ou expirée ne compte pas : son
    // narrateur reçoit un nouveau lien, sans toucher à ceux des autres.
    const deja = new Map();
    for (const s of anciennes) if (utile(s) && !deja.has(s.narrateur ?? '')) deja.set(s.narrateur ?? '', s);
    // Tout est reçu, ou tout a expiré : c'est une nouvelle tournée d'enregistrement, avec de nouveaux liens.
    const reprendre = anciennes.some(active) || (deja.size < groupes.length && anciennes.some(nonEchue));
    if (!reprendre) deja.clear();
    const lot = nommees ? (reprendre && lotCourant) || idNeuf() : undefined;
    const aCreer = groupes.filter((g) => !deja.has(g.narrateur)).length;
    if (precedentes.filter(active).length + aCreer > MAX_OUVERTES) throw souci('Ferme une ancienne séance avant d’en ouvrir une nouvelle (30 séances ouvertes par projet).');
    const heberge = relaisHeberge(support), serveur = heberge ?? await localPret();
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(serveur.cle ?? '')) throw souci('Renseigne la clé privée de création du relais hébergé.');

    async function ouvrirSeance(groupe) {
      const s = {id: idNeuf(), projet, racine: P.racine, sequence, espace, hote: heberge?.base ?? null, invite: secret(), regie: secret(),
        etat: 'ouverte', creation: Date.now(), expire: Date.now() + DUREE_LIEN, titre: script.titre, phrases: groupe.phrases,
        distribution: signature, ...(nommees ? {narrateur: groupe.narrateur, lot} : {})};
      // Le lien public s'ouvre avant de créer quoi que ce soit : s'il échoue, aucune séance ne traîne au relais.
      const origine = await publique(s);
      verifierProjet();
      const r = await requete(serveur.base, '/regie/' + s.id, serveur.cle, {methode: 'PUT', donnees: {
        invite: empreinteVoix(s.invite), regie: empreinteVoix(s.regie), titre: s.titre, narrateur: groupe.narrateur,
        // Une durée de lecture suffit. Le téléphone n'a besoin ni du montage ni de ses minutages.
        phrases: s.phrases.map(({texte, ton, pause, debut, fin, repere}) => {
          const duree = Math.round((fin - debut) * 100) / 100;
          return {texte, ton, pause, ...(repere !== 'estime' && duree >= .3 && duree <= 120 ? {duree} : {})};
        })}});
      if (Number.isFinite(r.expire)) s.expire = r.expire;
      if (!s.hote) s.adresse = origine;
      try { ecrire(s); }
      catch (e) {
        await requete(serveur.base, '/regie/' + s.id, s.regie, {methode: 'DELETE'}).catch(() => {});
        throw enClair(e, 'Dérush n’a pas pu enregistrer la séance sur cet ordinateur. Vérifie la place libre, puis réessaie.');
      }
      return s;
    }

    const invitations = [];
    for (const groupe of groupes) {
      verifierProjet();
      const s = deja.get(groupe.narrateur) ?? await ouvrirSeance(groupe);
      invitations.push(s.etat === 'ouverte' && s.expire > Date.now() ? await lien(P, s, inclureTexte)
        : {...fichePublique(P, s), ...(inclureTexte ? {script: repliques(s)} : {})});
    }
    verifierProjet();
    // Un texte corrigé ouvre de nouveaux liens : ceux d'avant marchent encore, avec l'ancien texte. Autant le dire.
    const autres = precedentes.filter((s) => s.sequence === sequence && active(s) && s.distribution !== signature).length;
    let reponse = invitations.length === 1 ? invitations[0] : {titre: script.titre, sequence, lot, invitations};
    if (invitations.length > 1) {
      const {message, ...bilan} = bilanDesLiens(invitations);
      reponse = {...reponse, ...bilan};
      if (message) reponse = avecMessage(reponse, message);
    }
    return autres ? avecMessage({...reponse, anciens_liens: autres}, anciensLiens(autres)) : reponse;
  }

  // — ranger dans le projet la voix envoyée —

  /** Où la voix d'une séance est rangée dans le projet : le MP4 à monter, et la carte de ses phrases. */
  function fichiersDeVoix(P, s) {
    const dossier = path.join(P.racine, 'enregistrements', 'voix-invitees', s.id);
    return {dossier, audio: path.join(dossier, (slug(s.titre, 55) || 'voix-off') + '.mp4'), carte: path.join(dossier, 'phrases.json')};
  }

  /** Enlève les dossiers provisoires qu'un arrêt brutal a laissés dans le projet : du son décodé, parfois lourd. */
  async function menageProvisoires(P) {
    const parent = path.join(P.racine, 'enregistrements', 'voix-invitees');
    let seances = [];
    try { seances = fs.readdirSync(parent).filter(valide); } catch { return; }
    for (const id of seances) {
      let restes = [];
      try { restes = fs.readdirSync(path.join(parent, id)).filter((n) => n.startsWith('.prise-')); } catch { continue; }
      for (const n of restes) {
        const f = path.join(parent, id, n);
        if (provisoires.has(f)) continue;
        try { if (Date.now() - fs.statSync(f).mtimeMs > VIEUX_PROVISOIRE) await effacer(f); } catch { /* déjà parti */ }
      }
    }
  }

  /**
   * Télécharge une prise et la décode. Rend {pcm, octets}, ou {motif} quand la prise elle-même est à refaire.
   * Une erreur de l'ordinateur (FFmpeg absent, disque plein) est levée : elle ne se règle pas en réenregistrant.
   */
  async function decoder(s, base, i, attendue, tmp) {
    const b = await requete(base, '/regie/' + s.id + '/prise/' + i, s.regie, {binaire: true});
    const format = formatPriseVoix(b);
    if (!format || empreinteVoix(b) !== attendue?.hash) throw souci(`La prise de la phrase ${i + 1} est arrivée incomplète.`);
    const brut = path.join(tmp, 'entree'), pcm = path.join(tmp, 'phrase.pcm');
    fs.writeFileSync(brut, b);
    try {
      await ffmpeg(['-protocol_whitelist', 'file,pipe', '-f', format.demux, '-i', brut, '-map', '0:a:0', '-vn', '-sn', '-dn',
        '-t', '121', '-ac', '1', '-ar', '48000', '-f', 's16le', pcm], 45000);
    } catch (e) {
      if (PRISE_ABIMEE.test(e.message)) return {motif: 'illisible'};
      if (/FFmpeg est nécessaire/.test(e.message)) throw e;
      throw souci(`Dérush n’a pas pu convertir la prise de la phrase ${i + 1}. Vérifie FFmpeg et la place libre sur le disque.`);
    }
    const octets = fs.statSync(pcm).size, duree = octets / DEBIT_PCM;
    if (duree < 0.08) return {motif: 'courte'};
    if (duree > 120) return {motif: 'longue'};
    return {pcm, octets};
  }

  /**
   * Assemble toutes les prises en un seul MP4 et écrit la carte de ses phrases. Toutes les phrases sont contrôlées
   * avant de conclure : la personne invitée ne revient qu'une fois, même si plusieurs prises sont à refaire.
   * Rend les passages, ou null si le projet a changé entre-temps (la voix sera rangée à sa prochaine ouverture).
   */
  async function assembler(P, s, base, prises, {dossier, audio, carte}) {
    const tmp = fs.mkdtempSync(path.join(dossier, '.prise-'));
    provisoires.add(tmp);
    try {
      const assemble = path.join(tmp, 'sequence.pcm'), fautives = [], passages = [];
      let total = 0;
      for (const [i, p] of s.phrases.entries()) {
        const prise = await decoder(s, base, i, prises[i], tmp);
        if (!estIci(P, s)) return null;
        if (prise.motif) { fautives.push({phrase: i, motif: prise.motif, hash: prises[i].hash}); continue; }
        if (fautives.length) continue; // le MP4 ne se fera pas : on finit seulement le contrôle
        fs.appendFileSync(assemble, fs.readFileSync(prise.pcm));
        passages.push({numero: i + 1, ordre_script: p.ordre_script ?? i + 1, ...(s.narrateur ? {narrateur: s.narrateur} : {}),
          texte: p.texte, ton: p.ton, pause: p.pause, entree: total / DEBIT_PCM, sortie: (total + prise.octets) / DEBIT_PCM,
          debut_film: p.debut, fin_film: p.fin, ...(p.repere === 'estime' ? {repere: 'estime'} : {})});
        total += prise.octets;
      }
      if (fautives.length) throw souci(phraseARefaire(fautives), {phrases: fautives});
      const mp4 = path.join(tmp, 'voix.mp4');
      try {
        await ffmpeg(['-f', 's16le', '-ar', '48000', '-ac', '1', '-i', assemble, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', mp4], 120000);
      } catch (e) {
        if (/FFmpeg est nécessaire/.test(e.message)) throw e;
        throw souci('Dérush n’a pas pu assembler la voix. Vérifie FFmpeg et la place libre sur le disque.');
      }
      if (!estIci(P, s)) return null;
      renommer(mp4, audio);
      ecrireFichierSur(carte, JSON.stringify({sequence: s.sequence, titre: s.titre, passages}), {mode: 0o600});
      return passages;
    } finally {
      provisoires.delete(tmp);
      await effacer(tmp);
    }
  }

  /** Ajoute le MP4 aux médias du projet et note la séance « reçue ». Rend false si le projet a changé entre-temps. */
  async function ranger(P, s, audio, passages) {
    if (!estIci(P, s)) return false;
    let m;
    try {
      m = await ajouterMedia(P, audio, ctx.file, {voix_invitee: {seance: s.id, sequence: s.sequence, ...(s.narrateur ? {narrateur: s.narrateur, lot: s.lot} : {})},
        nom: ['Voix off', s.narrateur, s.titre].filter(Boolean).join(' · ')}, () => estIci(P, s));
    } catch { throw souci('Dérush n’a pas pu ajouter la voix aux médias du projet.'); }
    if (!m) return false;
    noter(s, {media: m.id, passages, etat: 'recue', accuse: false, aRefaire: undefined, souci: undefined, garde: undefined});
    ctx.porte?.annoncer?.({type: 'medias'});
    return true;
  }

  async function importer(P, s, base, prises) {
    const ou = fichiersDeVoix(P, s);
    fs.mkdirSync(ou.dossier, {recursive: true});
    await menageProvisoires(P);
    // Le MP4 et sa carte existent déjà quand seul l'ajout au projet avait manqué : on ne refait pas l'assemblage.
    let passages = fs.existsSync(ou.audio) ? lireJson(ou.carte)?.passages : null;
    passages ??= await assembler(P, s, base, prises, ou);
    if (passages) await ranger(P, s, ou.audio, passages);
  }

  /** Rouvre d'un coup toutes les phrases fautives, avec le motif que la page du téléphone affichera. */
  async function redemander(s, base, fautives) {
    if (s.expire <= Date.now()) throw souci(`${phraseARefaire(fautives)} ${TROP_TARD}`, {definitif: true});
    const rouvertes = [];
    let r = null;
    for (const f of fautives) {
      try {
        r = await requete(base, `/regie/${s.id}/reprendre/${f.phrase}`, s.regie, {methode: 'POST', donnees: {motif: f.motif}, entetes: {'If-Match': f.hash}});
        rouvertes.push(f);
      } catch (e) {
        if (e.statut === 410) throw souci(`${phraseARefaire(fautives)} ${TROP_TARD}`, {definitif: true});
        // Un relais plus ancien ne rouvre qu'une phrase par envoi : les autres seront redemandées au suivant.
        if (e.statut === 409 && rouvertes.length) break;
        throw e;
      }
    }
    noter(s, {recues: Object.keys(r.prises ?? {}).length, etat: r.etat === 'envoyee' ? 'envoyee' : 'ouverte', garde: undefined,
      aRefaire: phraseARefaire(rouvertes) + SUITE_A_REFAIRE});
  }

  /**
   * Le relais dit avoir déjà remis cette voix : il n'en garde plus les prises. Si le registre l'a oublié (arrêt
   * brutal), on la retrouve dans le projet ; sinon on le dit, au lieu de recopier un état que Dérush ne connaît pas.
   */
  async function dejaRemise(P, s) {
    if (s.media) { noter(s, {etat: 'recue'}); return; }
    if (!estIci(P, s)) return;
    const {audio, carte} = fichiersDeVoix(P, s), passages = fs.existsSync(audio) ? lireJson(carte)?.passages : null;
    if (passages && await ranger(P, s, audio, passages)) return;
    if (estIci(P, s)) noter(s, {etat: 'recue', accuse: true, souci: VOIX_SANS_FICHIER});
  }

  /** La séance vue par son relais : combien de phrases sont gardées, puis l'import dès que la voix est envoyée. */
  async function suivre(P, s, base, r) {
    const vu = {ouverte: 'ouverte', envoyee: 'envoyee'}[r.etat];
    if (!vu) throw souci('Le relais de voix a répondu un état inattendu. Réessaie dans quelques minutes.', {reseau: true});
    const recues = Object.keys(r.prises ?? {}).length, garde = vu === 'envoyee' ? r.garde_jusque : undefined;
    // La personne invitée a avancé : elle a donc le bon lien, et l'alerte d'adresse changée n'a plus lieu d'être.
    const avance = (s.recues ?? 0) !== recues || s.etat !== vu;
    if (avance || s.recues !== recues || s.garde !== garde) noter(s, {recues, etat: vu, garde, ...(avance ? {adresseChangee: undefined} : {})});
    if (s.etat !== 'envoyee' || !estIci(P, s)) return;
    try { await importer(P, s, base, r.prises ?? {}); }
    catch (e) {
      if (!e.phrases) throw e;
      await redemander(s, base, e.phrases);
    }
  }

  /** Une synchronisation : l'état au relais, l'import s'il y a lieu, puis l'accusé qui fait effacer les prises. */
  async function avancer(P, s) {
    const base = await cible(s);
    if (s.etat !== 'recue') {
      // Pas de verdict « expirée » sur la seule horloge de cet ordinateur : le relais fait foi, et une voix
      // envoyée à temps y attend encore pendant le délai de grâce.
      const r = await requete(base, '/regie/' + s.id, s.regie);
      if (!relire(s)) return;
      if (s.etat !== 'recue') await (r.etat === 'recu' ? dejaRemise(P, s) : suivre(P, s, base, r));
    }
    if (s.etat === 'recue' && !s.accuse) {
      await requete(base, '/regie/' + s.id + '/recu', s.regie, {methode: 'POST'});
      noter(s, {accuse: true});
    }
  }

  /** Le relais n'a plus cette séance : elle est close ici aussi, sans rien perdre de ce qui est déjà dans le projet. */
  function clore(s, pourquoi) {
    annonces.delete(s.id);
    echecs.delete(s.id);
    if (!relire(s)) return;
    noter(s, {etat: s.media ? 'recue' : 'expiree', accuse: true, garde: undefined, souci: pourquoi});
  }

  /**
   * Ce qui a manqué est dit sous la séance, en clair. Un souci de réseau se retente sans fin, de moins en moins
   * souvent ; un import qui échoue (FFmpeg, disque) s'arrête après quelques essais au lieu de tout retélécharger
   * et reconvertir toutes les dix secondes.
   */
  function noterEchec(s, e) {
    if (e?.statut === 404 || e?.statut === 410) return clore(s, e.statut === 404 && s.expire > Date.now() ? RELAIS_VIDE : undefined);
    const clair = enClair(e, 'Dérush n’a pas pu ranger cette voix dans le projet. Vérifie que son dossier est accessible et qu’il reste de la place.');
    const passager = clair.reseau === true || clair.statut !== undefined;
    // Relais muet jusqu'au bout du délai de grâce : il n'y a plus rien à y récupérer.
    if (passager && Date.now() > s.expire + GRACE_VOIX) return clore(s);
    const nombre = (echecs.get(s.id)?.nombre ?? 0) + 1;
    const arret = clair.definitif === true || (!passager && nombre > ATTENTES_IMPORT.length);
    const rang = Math.min(nombre, passager ? 3 : ATTENTES_IMPORT.length) - 1;
    echecs.set(s.id, {nombre, prochain: Date.now() + ATTENTES_IMPORT[rang], arret});
    const suite = clair.definitif ? ''
      : arret ? ` Dérush a essayé ${nombre} fois et s’arrête là : une fois le problème réglé, relance l’import.`
        : ' Dérush réessaiera tout seul.';
    annonces.set(s.id, clair.message + suite);
  }

  /**
   * Met une séance à jour d'après son relais. Une seule synchronisation à la fois par séance ; `force` passe outre
   * l'attente qui suit un import raté (la personne, ou l'IA, demande de réessayer).
   */
  function synchroniser(P, s, {force = false} = {}) {
    const enCours = travaux.get(s.id);
    if (enCours) return enCours;
    if (finie(s)) return Promise.resolve();
    const echec = echecs.get(s.id);
    if (echec && !force && (echec.arret || Date.now() < echec.prochain)) return Promise.resolve();
    const travail = (async () => {
      try {
        await avancer(P, s);
        annonces.delete(s.id);
        echecs.delete(s.id);
      } catch (e) {
        try { noterEchec(s, e); } catch { annonces.set(s.id, 'Dérush n’a pas pu mettre cette séance à jour. Il réessaiera tout seul.'); }
      } finally { travaux.delete(s.id); }
    })();
    travaux.set(s.id, travail);
    return travail;
  }

  async function fermerSeance(P, id) {
    if (fermetures.has(id)) throw souci('La fermeture est en cours.');
    fermetures.add(id);
    try {
      await travaux.get(id);
      const s = seance(P, id);
      if (s.etat !== 'fermee' && s.etat !== 'expiree') {
        try { await requete(await cible(s), '/regie/' + s.id, s.regie, {methode: 'DELETE'}); }
        catch (e) {
          if (e.reseau) throw souci(e.message + ' La séance n’est pas fermée : réessaie quand le relais répondra.');
          if (![404, 410].includes(e.statut)) throw e;
        }
        // Les secrets partent avec la séance : son lien ne peut plus rien ouvrir.
        noter(s, {etat: 'fermee', invite: undefined, regie: undefined, aRefaire: undefined, souci: undefined, garde: undefined, adresseChangee: undefined});
        annonces.delete(id);
        echecs.delete(id);
      }
      return fichePublique(P, s);
    } finally { fermetures.delete(id); }
  }

  /** Une fois par heure : les fiches fermées ou expirées depuis un mois, et les écritures restées en plan. */
  function menageRegistre() {
    if (Date.now() - dernierMenage < HEURE) return;
    dernierMenage = Date.now();
    let noms = [];
    try { noms = fs.readdirSync(registre); } catch { return; }
    for (const n of noms) {
      const f = path.join(registre, n);
      try {
        if (/^[a-f0-9]{32}\.json$/.test(n)) {
          const s = lireJson(f);
          if (s && ['fermee', 'expiree'].includes(s.etat) && Date.now() > (s.expire ?? 0) + OUBLI) void effacer(f);
        } else if (/\.(tmp|part)$/.test(n) && Date.now() - fs.statSync(f).mtimeMs > HEURE) void effacer(f);
      } catch { /* déjà parti */ }
    }
  }

  async function relever() {
    if (sonde || ferme) return;
    sonde = true;
    try {
      const P = ctx.P, id = P && idProjet(P);
      if (id) {
        for (const n of identifiants()) {
          if (ferme || ctx.P !== P) break;
          // La fiche est relue ici, et non avant la boucle : un import dure plusieurs secondes, pendant lesquelles
          // une autre lecture a pu ranger cette voix, ou la personne fermer la séance.
          const s = lireFiche(n);
          if (s && !fermetures.has(n) && sienne(P, s, id)) await synchroniser(P, s);
        }
      }
      fermerPartageInutile();
      menageRegistre();
    } finally { sonde = false; }
  }
  const timer = setInterval(() => relever().catch(() => {}), intervalle);
  timer.unref();

  return {
    async creer(P, a = {}) {
      const script = scriptPourVoix(a, texteALire(P)), groupes = repartirVoix(script.phrases);
      const sequence = P.d.sequence, espace = P.d.espace ?? 'moi';
      demandes++;
      const demande = fileCreations.then(() => distribuer(P, script, groupes, sequence, espace, a.inclure_texte === true));
      fileCreations = demande.catch(() => {});
      try { return await demande; }
      catch (e) { throw enClair(e, 'Dérush n’a pas pu créer le lien. Réessaie dans un instant.'); }
      finally { demandes--; }
    },
    /** Vrai tant qu'un lien de voix est ouvert ou en train de s'ouvrir sur cet ordinateur : Dérush ne se ferme ni ne se met à jour. */
    occupe: () => Boolean(demandes || demarrage || partage || travaux.size),
    /** État sans adresse ni accès privé, même lorsque la première commande a déjà rendu la main. */
    ouverture() {
      if (demarrage) return {en_cours: true, etape: etape ?? 'porte', message: ETAPES[etape] ?? ETAPES.porte};
      if (reserve) return {en_cours: false, etape: 'pret', message: ETAPES.pret};
      if (echecDiffere) return {en_cours: false, etape: 'echec', message: echecDiffere};
      return {en_cours: false};
    },
    async lire(P, id) {
      const s = seance(P, id);
      if (!fermetures.has(id)) await synchroniser(P, s, {force: true});
      return fichePublique(P, seance(P, id));
    },
    liste(P) {
      const id = idProjet(P);
      return toutes().filter((s) => sienne(P, s, id)).sort((a, b) => b.expire - a.expire).map((s) => fichePublique(P, s));
    },
    async lien(P, id, inclureTexte) {
      try { return await lien(P, seance(P, id), inclureTexte); }
      catch (e) { throw enClair(e, 'Dérush n’a pas pu préparer ce lien. Réessaie dans un instant.'); }
    },
    async fermerSeance(P, id) {
      try { return await fermerSeance(P, id); }
      catch (e) { throw enClair(e, 'Dérush n’a pas pu fermer cette séance. Réessaie dans un instant.'); }
    },
    /** Retire de la liste une séance terminée. Sa voix, si elle a été reçue, reste dans le projet. */
    async oublier(P, id) {
      const s = seance(P, id);
      if (travaux.has(id) || fermetures.has(id) || (s.etat === 'recue' && !s.accuse)) throw souci('Dérush finit de ranger cette voix. Réessaie dans un instant.');
      if (!finie(s)) throw souci('Ferme d’abord cette séance : son lien marche encore.');
      if (!await effacer(fichierFiche(id))) throw souci('Dérush n’a pas pu retirer cette séance. Réessaie dans un instant.');
      annonces.delete(id);
      echecs.delete(id);
      return {seance: id, retiree: true};
    },
    fermer() {
      ferme = true;
      clearInterval(timer);
      clearTimeout(reserve);
      reserve = null;
      abandon.abort();
      partage?.arreter();
      local?.serveur.close();
      local?.serveur.closeAllConnections();
    },
  };
}

export function outilsVoixInvitees(projet, studio, {source = 'ia'} = {}) {
  const outils = () => { if (!studio) throw new Error('Ouvre Dérush pour relier le studio de voix.'); return studio; };
  function enAttente(e) {
    if (!e.publication || source !== 'ia') throw e;
    const texte = 'Le relais attend la publication de son nom. Garde Dérush ouvert. Vérifie avec lister_seances_voix dans quelques minutes et redemande le lien seulement quand le studio est prêt.';
    return {texte, donnees: {en_attente: true, etape: 'publication', message: texte}};
  }
  return {
    apercu_script_voix(a) { return {donnees: scriptPourVoix(a, texteALire(projet()))}; },
    async diagnostic_voix_off(a = {}) {
      const P = projet();
      const donnees = await diagnosticVoix(P, outils(), a);
      if (projet() !== P || P.d.sequence !== donnees.sequence) throw new Error('La vidéo ouverte a changé. Relance le contrôle.');
      return {donnees};
    },
    preparer_reprise_voix(a) { return {donnees: preparerReprise(projet(),outils(),a)}; },
    reformuler_script_voix(a = {}) {
      const P = projet();
      return {donnees: proposerReformulation(P, scriptPourVoix(a, texteALire(P)), a.demande, {refaire: a.refaire === true})};
    },
    lire_reformulation_voix({reference}) { return {donnees: lireReformulation(projet(), reference)}; },
    rediger_script_voix({demande} = {}) { return {donnees: redigerPourPrompteur(projet(), {demande, pourStudio: true})}; },
    preparer_script_voix(a) {
      const P = projet(), precedent = texteALire(P), script = scriptPourVoix(a, precedent);
      const moments = script.phrases.map((p) => {
        const origine = precedent?.moments.find((m) => m.debut <= p.debut && m.fin >= p.fin && m.texte.includes(p.texte));
        return origine ? {plans: origine.plans, media: origine.media, source_s: origine.source_s, ...p} : p;
      });
      return {donnees: ecrireTexte(P, {titre: script.titre, moments, texte_original: script.texte_original}, {parSequence: true, source})};
    },
    retenir_preference_voix({preference}) {
      const P = projet(), espace = espaceDuProjet(P);
      if (!apprend(espace)) throw new Error('L’apprentissage est désactivé pour cet espace.');
      if (typeof preference !== 'string' || !preference.trim() || preference.length > 260) throw new Error('Décris la préférence de voix en 260 caractères au plus.');
      const lecons = leconsDe('- Préférence de voix off : ' + preference.replace(/\s+/g, ' ').trim());
      if (!lecons.length) throw new Error('Garde une consigne générale de lecture dans le carnet.');
      const nouvelles = ajouterLecons(lecons, {espace: espace.id, projet: P.d.titre, source: 'avis'});
      return {donnees: {espace: espace.id, ajoutee: nouvelles.length > 0}};
    },
    async inviter_voix_off(a) {
      try { return reponseInvitation(await outils().creer(projet(), a)); }
      catch (e) { return enAttente(e); }
    },
    lister_seances_voix() {
      const message = outils().ouverture?.().message;
      return {donnees: outils().liste(projet()), ...(message ? {texte: message} : {})};
    },
    async lire_seance_voix({seance}) { return {donnees: await outils().lire(projet(), seance)}; },
    async lien_seance_voix({seance, qr = false, inclure_texte = false}) {
      try {
        const r = await outils().lien(projet(), seance, inclure_texte === true);
        return reponseInvitation({...r, ...(qr ? {qr: cheminQr(r.lien, 4, 9)} : {})});
      } catch (e) { return enAttente(e); }
    },
    async fermer_seance_voix({seance}) { return {donnees: await outils().fermerSeance(projet(), seance)}; },
    // Les deux commandes suivantes servent l'écran du studio (elles ne sont pas au catalogue des IA).
    suivre_ouverture_voix() { return {donnees: outils().ouverture()}; },
    async oublier_seance_voix({seance}) { return {donnees: await outils().oublier(projet(), seance)}; },
  };
}

/** La réponse d'une invitation, et le message prêt à montrer dans la conversation : un lien cliquable par voix. */
function reponseInvitation(donnees) {
  const proteger = (t) => t.replace(/[\\`*_{}\[\]()<>#!|~]/gu, (c) => '\\' + c);
  const invitations = donnees.invitations ?? [donnees];
  const blocs = invitations.map((inv) => {
    const nom = inv.narrateur ? 'Voix de ' + proteger(inv.narrateur) : null;
    const ligne = inv.lien ? '[' + (nom ?? 'Enregistrer la voix off') + '](' + inv.lien + ')'
      : (nom ?? 'Voix off') + ' : ' + (ETAT_EN_MOTS[inv.etat] ?? 'pas de lien') + '.';
    const alerte = inv.adresse_changee ? [ADRESSE_CHANGEE] : [];
    const mots = (inv.script ?? []).map((p) => '> ' + proteger(p.texte));
    return [ligne, ...alerte, ...mots].join('\n\n');
  });
  if (invitations.some((inv) => inv.lien && inv.hebergement === 'temporaire')) blocs.push('Lien temporaire : il marche tant que Dérush reste ouvert sur l’ordinateur de montage, et change d’adresse après un redémarrage.');
  return {donnees, message_chat: blocs.join('\n\n')};
}
