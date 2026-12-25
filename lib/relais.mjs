// Dérush — le relais de rendu, pour une IA qui travaille dans un bac à sable (Codex, Gemini).
// Dans le bac à sable, le navigateur qui dessine les images (Chrome sans fenêtre) ne peut pas démarrer. Le script
// remotion/rendre.mjs demande alors le rendu à ce relais, qui le fait hors du bac à sable et lui renvoie sa sortie.
// Deux chemins pour la même demande :
//   - une adresse locale (http://127.0.0.1:…), pour un bac à sable qui garde le réseau local (Codex) ;
//   - « la boîte » : un dossier du dossier de travail (rendu/.relais/) où l'IA dépose sa demande dans un fichier et lit
//     la réponse dans un autre. C'est le seul chemin dans le bac à sable de Gemini (agy), qui coupe le réseau local.
// Ce que le relais accepte, et rien d'autre :
//   - une demande qui porte le jeton donné à cette IA pour ce travail (inconnu de toute autre page ou programme) ;
//   - le rendu d'une composition du kit de CE dossier de travail, vers un fichier .mp4 de CE dossier ;
//   - avec le script de rendu de Dérush lui-même (recopié depuis l'app à chaque rendu), pas celui du dossier de travail :
//     ce que l'IA a écrit ne tourne que dans le navigateur de rendu, jamais comme programme sur l'ordinateur ;
//   - l'envoi d'une vidéo du projet sur YouTube (route /youtube), seulement quand l'humain a demandé YouTube dans ce
//     message, et jamais en public s'il a choisi une autre visibilité : la clé Treg reste hors du bac à sable ;
//   - Mode Hollywood (route /gemini) : une question du monteur à Gemini sur un passage, ou le contrôle de sa vidéo finie
//     (derush-gemini --controle), pour un fichier du dossier de travail et Mode Hollywood allumé seulement ;
//   - HyperFrames (route /hyperframes) : une commande permise de derush-hyperframes, lancée dans un dossier du dossier de
//     travail, sa vidéo rendue gardée dedans, aucun lien de ce projet vers un fichier que l'IA n'a pas le droit de lire ;
//   - une toile (route /toile) : derush-toile (lib/toile.mjs) pour une page du dossier de travail, ses images et sa
//     vidéo gardées dedans ; la page ne tourne que dans le navigateur sans fenêtre, sans Internet ; aucun lien de son
//     dossier vers un fichier que l'IA n'a pas le droit de lire (il passerait dans la vidéo) ;
//   - le graphiste du Mode Hollywood (route /image) : ChatGPT dessine (derush-image, lib/graphiste.mjs), seulement s'il
//     est dans l'équipe de ce travail ; ses images vont dans le dossier de travail, ses références en viennent ;
//   - le ralenti et l'agrandisseur (route /pixels) : derush-ralenti et derush-agrandir (lib/ralenti.mjs, lib/agrandir.mjs),
//     dont les moteurs ont besoin de la carte graphique, absente du bac à sable ; la vidéo ou l'image de départ est un
//     fichier que l'IA a le droit de lire, la sortie reste dans le dossier de travail ;
//   - le repérage dans les rushes (route /medias) : derush-medias (lib/reperer.mjs), dont les moteurs ont besoin de la
//     carte graphique ; le manifeste et chaque fichier qu'il nomme sont des fichiers que l'IA a le droit de lire, le
//     résultat et le cache restent dans le dossier de travail ;
//   - pour un bac à sable qui ne lit pas tout l'ordinateur (Gemini) : aucun lien de remotion/public ou de remotion/src
//     vers un fichier que l'IA n'a pas le droit de lire. Le rendu se fait hors du bac à sable et sert ces dossiers au
//     navigateur de rendu, liens suivis : un tel lien ferait passer le fichier dans la vidéo rendue.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {RACINE_APP} from './moteurs.mjs';
import {ecouterIci} from './outils.mjs';
import {dossierMoteurRendu} from './rendu.mjs';
import {arreterArbre, pathAvec, WINDOWS} from './plateforme.mjs';
import {preparerEnvoi, envoyerSurYouTube, dejaEnvoyee} from './youtube.mjs';

const dedans = (dossier, f) => { const rel = path.relative(dossier, f); return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel); };
const memeJeton = (a, b) => { const x = Buffer.from(String(a ?? '')); const y = Buffer.from(String(b ?? '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/**
 * Le vrai chemin d'un fichier, liens suivis, même s'il n'existe pas encore : on remonte jusqu'au premier dossier qui
 * existe, et c'est lui qui est résolu. Avant le 11 déc. 2026, un fichier dont le dossier n'existait pas non plus gardait
 * son chemin tel qu'écrit : avec « lien » posé par l'IA vers un dossier hors du dossier de travail, « lien/nouveau/x.mp4 »
 * passait pour un fichier du dossier de travail, et la commande l'écrivait dehors (essayé : routes /pixels et /toile).
 * Un lien qui ne mène encore nulle part est suivi lui aussi : c'est là que le fichier serait créé. null : impossible à
 * dire (une boucle de liens, un dossier qu'on n'a pas le droit de lire) ; qui vérifie un chemin refuse alors.
 */
export function vraiChemin(fichier) {
  let d = path.resolve(String(fichier));
  const suite = [];
  for (let tours = 0; tours < 400; tours++) {
    try { return path.join(fs.realpathSync(d), ...suite); } catch (e) { if (['ELOOP', 'EACCES', 'EPERM'].includes(e?.code)) return null; }
    let cible = null;
    try { if (fs.lstatSync(d).isSymbolicLink()) cible = fs.readlinkSync(d); } catch (e) { if (['ELOOP', 'EACCES', 'EPERM'].includes(e?.code)) return null; }
    if (cible != null) { d = path.resolve(path.dirname(d), cible); continue; }
    const parent = path.dirname(d);
    if (parent === d) return null;
    suite.unshift(path.basename(d));
    d = parent;
  }
  return null;
}

/**
 * Lit les arguments d'une commande relayée, de gauche à droite, et refuse tout ce que la commande pourrait lire
 * autrement que le relais. Les commandes de Dérush prennent chaque option par son nom, où qu'elle soit
 * (outils/commande.mjs) : avec « --fois -o ailleurs.mp4 », le relais lisait « -o » comme la valeur de --fois, et la
 * commande comme une sortie, jamais vérifiée, hors du dossier de travail (essayé le 11 déc. 2026 : le fichier était
 * écrit). D'où : chaque option est connue (`valeurs` : suivie d'une valeur ; `drapeaux` : seule), donnée une seule fois,
 * et sa valeur ne commence pas par « - ». Le reste, dans l'ordre : `libres`. Lève une erreur dite à l'IA.
 */
export function lireArgumentsRelais(args, {valeurs = [], drapeaux = [], commande = 'la commande'} = {}) {
  const options = {};
  const leves = new Set();
  const libres = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valeurs.includes(a)) {
      if (Object.hasOwn(options, a)) throw new Error(`${a} est donnée deux fois.`);
      const v = args[++i];
      if (v == null || v === '') throw new Error(`${a} attend une valeur.`);
      if (v.startsWith('-')) throw new Error(`la valeur de ${a} ne peut pas commencer par « - » (reçu : ${v.slice(0, 80)}) ; un fichier qui s’appelle ainsi s’écrit ./${v.slice(0, 80)}.`);
      options[a] = v;
    } else if (drapeaux.includes(a)) leves.add(a);
    else if (a.startsWith('-')) throw new Error(`option inconnue : ${a.slice(0, 80)} (${commande} --help) ; un fichier qui s’appelle ainsi s’écrit ./${a.slice(0, 80)}.`);
    else libres.push(a);
  }
  return {options, drapeaux: leves, libres};
}

/** Vérifie une demande de rendu et renvoie les arguments sûrs pour le script de rendu. */
export function argumentsRendu(atelier, {args = [], cwd = null} = {}) {
  if (!Array.isArray(args) || args.length > 12 || args.some((a) => typeof a !== 'string' || a.length > 20000)) throw new Error('Demande de rendu illisible.');
  const reste = [...args];
  const option = (nom) => { const i = reste.indexOf(nom); if (i < 0) return null; const v = reste[i + 1]; reste.splice(i, 2); return v ?? null; };
  const props = option('--props') ?? '{}';
  const titre = option('--titre');
  const crf = Number(option('--crf') ?? 16);
  try { if (typeof JSON.parse(props) !== 'object') throw new Error('objet attendu'); } catch { throw new Error('--props doit être un objet JSON.'); }
  if (!(crf >= 0 && crf <= 51)) throw new Error('--crf doit être entre 0 et 51.');
  if (reste.some((a) => a.startsWith('--'))) throw new Error(`Option inconnue : ${reste.find((a) => a.startsWith('--'))}.`);
  const composition = reste[0] ?? 'Montage';
  if (!/^[\w-]{1,80}$/.test(composition)) throw new Error('Nom de composition invalide.');
  // le fichier de sortie : dans le dossier de travail, en .mp4 ; un chemin relatif part du dossier où l'IA a lancé la commande.
  // Ce dossier arrive sous son vrai chemin (getcwd), le dossier de travail peut être atteint par un lien (un Dropbox, une
  // bibliothèque posée par un lien) : on compare les vrais chemins, puis on repart du dossier de travail tel qu'on le nomme.
  const vrai = (d) => { try { return fs.realpathSync(d); } catch { return path.resolve(d); } };
  const [A, C] = [vrai(atelier), cwd && typeof cwd === 'string' && path.isAbsolute(cwd) ? vrai(cwd) : null];
  const depart = C && (C === A || dedans(A, C)) ? path.join(atelier, path.relative(A, C)) : path.join(atelier, 'remotion');
  let sortie = path.resolve(depart, reste[1] ?? path.join(atelier, 'rendu', 'montage.mp4'));
  if (!dedans(atelier, sortie) && dedans(A, sortie)) sortie = path.join(atelier, path.relative(A, sortie)); // donné sous son vrai chemin
  if (!dedans(atelier, sortie) || !/\.mp4$/i.test(sortie)) throw new Error('La vidéo doit être rendue en .mp4, dans le dossier de travail (rendu/…).');
  // pas de lien qui mène ailleurs : le dossier d'arrivée doit être réellement dans le dossier de travail
  if (fs.existsSync(atelier)) {
    let parent = path.dirname(sortie);
    while (!fs.existsSync(parent)) parent = path.dirname(parent);
    const racine = fs.realpathSync(atelier);
    const reel = fs.realpathSync(parent);
    if (reel !== racine && !dedans(racine, reel)) throw new Error('Le dossier de la vidéo mène hors du dossier de travail.');
    let lien = false;
    try { lien = fs.lstatSync(sortie).isSymbolicLink(); } catch { /* le fichier n'existe pas encore */ }
    if (lien) throw new Error('Le fichier de sortie est un lien : choisis un autre nom.');
  }
  return [composition, sortie, '--props', props, '--crf', String(crf), ...(titre ? ['--titre', titre.slice(0, 120)] : [])];
}

/**
 * Cherche, dans remotion/public et remotion/src du dossier de travail, un lien qui mène à un fichier que l'IA n'a pas le
 * droit de lire. `lisibles` : les dossiers et fichiers que son bac à sable lui laisse lire (le dossier de travail en
 * fait toujours partie). Les liens posés par Dérush y mènent tous : public/plans → ../../plans, un très gros rush lié
 * depuis son disque, une pièce jointe, la bibliothèque de sons. Un dossier lié est visité à son tour (un lien peut en
 * cacher un autre). Renvoie le premier lien refusé (son chemin dans le dossier de travail), ou null. Un fichier de clés
 * (.env…) est toujours refusé.
 */
export function lienInterdit(atelier, lisibles = [], dossiers = null) {
  const vrai = (d) => { try { return fs.realpathSync(d); } catch { return null; } };
  const racine = vrai(atelier);
  if (!racine) return null;
  const permis = [racine, ...lisibles.map(vrai).filter(Boolean)];
  const lisible = (r) => !/^\.env(\.|$)/i.test(path.basename(r)) && permis.some((d) => r === d || dedans(d, r));
  const vus = new Set();
  let reste = 300000; // au-delà (un dossier lié sans fin), on ne peut plus tout vérifier : le rendu est refusé
  const visiter = (dossier, nom) => {
    const r = vrai(dossier);
    if (!r || vus.has(r)) return null;
    vus.add(r);
    let noms = [];
    try { noms = fs.readdirSync(dossier); } catch { return null; }
    for (const n of noms) {
      if (--reste < 0) return `${nom} (trop de fichiers à vérifier)`;
      const f = path.join(dossier, n);
      let st;
      try { st = fs.lstatSync(f); } catch { continue; }
      if (st.isSymbolicLink()) {
        const cible = vrai(f);
        if (!cible) continue; // un lien cassé ne se lit pas
        if (!lisible(cible)) return `${nom}/${n}`;
        let dossierLie = false;
        try { dossierLie = fs.statSync(cible).isDirectory(); } catch { /* disparu entre-temps */ }
        if (dossierLie) { const x = visiter(f, `${nom}/${n}`); if (x) return x; }
      } else if (st.isDirectory()) { const x = visiter(f, `${nom}/${n}`); if (x) return x; }
    }
    return null;
  };
  if (dossiers) { for (const d of dossiers) { const x = visiter(d, path.relative(atelier, d) || '.'); if (x) return x; } return null; }
  return visiter(path.join(atelier, 'remotion', 'public'), 'remotion/public') ?? visiter(path.join(atelier, 'remotion', 'src'), 'remotion/src');
}

/**
 * L'espace du projet tel que Dérush l'a posé dans le dossier de travail (contexte/espace/ESPACE.md), à dire au
 * réalisateur ; '' sans lui. Jamais à travers un lien mis à sa place : le fichier visé (une clé, un fichier que l'IA n'a
 * pas le droit de lire) partait chez le réalisateur, dont la réponse revient à l'IA.
 */
export function espacePose(atelier) {
  try {
    const f = fs.realpathSync(path.join(atelier, 'contexte', 'espace', 'ESPACE.md'));
    return dedans(fs.realpathSync(atelier), f) ? fs.readFileSync(f, 'utf8').slice(0, 2500) : '';
  } catch { return ''; } // sans espace
}

/** La boîte du relais : le dossier, dans le dossier de travail, où une IA sans réseau local dépose ses demandes. */
export const dossierBoite = (atelier) => path.join(atelier, 'rendu', '.relais');

/** Une réponse écrite au fil de l'eau, vers une liaison HTTP. */
const versHttp = (res) => ({
  get parti() { return res.destroyed; },
  debuter() { if (!res.headersSent) res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}); },
  ecrire(t) { if (!res.destroyed) res.write(t); },
  finir(t) { if (!res.destroyed) res.end(t); },
  refuser(code, message) { res.writeHead(code, {'Content-Type': 'text/plain; charset=utf-8'}); res.end(`${message}\n`); },
  surAbandon(f) { res.on('close', f); },
});
/**
 * La même réponse, vers un fichier de la boîte (déjà ouvert : `fd`). La commande de l'IA donne un signe de vie toutes
 * les 3 secondes dans le fichier `battement` : si elle se tait 30 secondes, c'est qu'elle a été arrêtée.
 */
function versFichier(fd, battement, surCloture = () => {}) {
  let ferme = false;
  let parti = false;
  const abandons = [];
  const debut = Date.now();
  const veille = setInterval(() => {
    let age;
    try { age = Date.now() - fs.statSync(battement).mtimeMs; } catch { age = Date.now() - debut; }
    if (age > 30000 && !ferme && !parti) { parti = true; for (const f of abandons) f(); }
  }, 5000);
  veille.unref?.();
  const clore = () => { if (ferme) return; ferme = true; clearInterval(veille); try { fs.closeSync(fd); } catch { /* déjà fermé */ } surCloture(); };
  return {
    get parti() { return parti; },
    debuter() { /* rien à annoncer : le fichier existe déjà */ },
    ecrire(t) { if (!ferme) { try { fs.writeSync(fd, t); } catch { /* la boîte a été retirée */ } } },
    finir(t) { this.ecrire(t); clore(); },
    refuser(code, message) { this.finir(`${message}\n##DERUSH-RELAIS code=1##\n`); },
    surAbandon(f) { abandons.push(f); },
  };
}

/**
 * Ouvre le relais pour un dossier de travail. Renvoie {url, jeton, boite, fermer()} : l'adresse (ou le dossier de la
 * boîte, si `boite` est demandé) et le jeton sont donnés à l'IA dans son environnement (DERUSH_RELAIS ou
 * DERUSH_RELAIS_BOITE, et DERUSH_RELAIS_JETON), et fermer() arrête tout à la fin du travail. `lisibles` : ce que le
 * bac à sable de l'IA a le droit de lire, quand il ne lit pas tout (Gemini) ; les liens du kit sont alors vérifiés
 * avant chaque rendu (lienInterdit). `graphiste` : {codex, modele} quand ChatGPT dessine pour l'équipe (Mode
 * Hollywood) ; sans lui, la route /image refuse.
 */
export function ouvrirRelais(atelier, {surRendu = null, youtube = null, boite = false, lisibles = null, graphiste = null} = {}) {
  const jeton = crypto.randomBytes(24).toString('hex');
  const enCours = new Set();
  const ouvertes = new Set(); // les réponses de la boîte encore ouvertes (un fichier et une veille chacune)
  let ferme = false;
  let file = Promise.resolve(); // un rendu à la fois : ils prennent toute la machine
  let voix = Promise.resolve();
  const racineVoix = fs.realpathSync(atelier);
  const traiterVoix = (recu, s) => {
    s.debuter();
    let annule = false;
    s.surAbandon(() => { annule = true; });
    const signe = setInterval(() => s.ecrire('.'), 10000);
    const travail = voix.then(async () => {
      if (annule || ferme) throw new Error('Travail arrêté.');
      const {traiterVoixRelais} = await import('./relais-voix.mjs');
      return traiterVoixRelais(racineVoix, typeof recu === 'string' ? JSON.parse(recu) : recu, () => annule || ferme);
    });
    voix = travail.catch(() => {});
    travail.then((mesures) => ({ok: true, mesures}), (e) => ({ok: false, message: e.message})).then((r) => {
      clearInterval(signe); s.finir('\n##DERUSH-VOIX ' + JSON.stringify(r) + '##\n');
    });
  };

  /** L'envoi d'une vidéo du projet sur YouTube, pour une IA qui n'a pas la clé Treg dans son bac à sable. */
  const traiterYoutube = async (recu, s) => {
    const repondre = (r) => { s.debuter(); s.finir(`\n##DERUSH-YOUTUBE ${JSON.stringify(r)}##\n`); };
    let signe = null;
    try {
      if (youtube?.coupe) return repondre({ok: false, raison: 'treg_coupe', message: 'L’humain n’a pas donné Treg à l’IA (Connexions) : rien n’est envoyé.'});
      if (!youtube?.permis) return repondre({ok: false, raison: 'non_demande', message: 'L’humain n’a pas demandé de publier sur YouTube dans ce message : rien n’est envoyé.'});
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      // seulement une vidéo du projet (son dossier « vidéos ») ou du dossier de travail
      const reel = fs.realpathSync(path.resolve(String(j.fichier ?? '')));
      const permis = [atelier, youtube.videos].filter(Boolean).map((d) => { try { return fs.realpathSync(d); } catch { return null; } }).filter(Boolean);
      if (!permis.some((d) => dedans(d, reel))) return repondre({ok: false, raison: 'fichier', message: 'Cette vidéo n’est pas dans le projet : envoi refusé.'});
      const demande = preparerEnvoi({...j, fichier: reel});
      if (demande.visibilite === 'public' && youtube.visibilite && youtube.visibilite !== 'public') return repondre({ok: false, raison: 'visibilite', message: 'L’humain n’a pas choisi « publique » pour YouTube : envoi refusé.'});
      s.debuter();
      s.ecrire('Dérush envoie la vidéo sur YouTube pour toi, hors du bac à sable…\n');
      if (j.encore === true || !dejaEnvoyee(demande)) youtube.surEnvoi?.(demande.titre);
      // des nouvelles régulières : l'avancement tous les 10 %, et un signe de vie si rien ne bouge (liaison gardée ouverte)
      let dernier = Date.now();
      let dit = -1;
      const ecrire = (t) => { s.ecrire(t); dernier = Date.now(); };
      signe = setInterval(() => { if (Date.now() - dernier > 14000) ecrire('.'); }, 5000);
      const r = await envoyerSurYouTube(demande, {encore: j.encore === true, surAvance: (p) => { const pc = Math.floor(p * 10) * 10; if (pc !== dit) { dit = pc; ecrire(`envoi : ${pc} %\n`); } }});
      clearInterval(signe);
      repondre({ok: true, ...r});
    } catch (e) {
      clearInterval(signe);
      repondre({ok: false, raison: e.raison ?? 'envoi', message: e.message});
    }
  };

  /**
   * Mode Hollywood : une question du monteur à Gemini (un passage), ou le contrôle de sa vidéo finie, pour une IA dans
   * un bac à sable (qui ne peut ni lancer la commande de Google ni joindre son API). Seulement un fichier du dossier de
   * travail, et seulement Mode Hollywood allumé ; la réponse revient en texte.
   */
  const traiterGemini = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-GEMINI ${JSON.stringify(r)}##\n`); };
    let signe = null;
    try {
      const G = await import('./gemini-api.mjs');
      if (!G.hollywoodActif()) return fin({ok: false, message: 'le Mode Hollywood est coupé dans Dérush (Connexions › Mode Hollywood) : pas de question au réalisateur.'});
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      let reel;
      try { reel = fs.realpathSync(path.resolve(atelier, String(j.fichier ?? ''))); } catch { return fin({ok: false, message: `introuvable : ${j.fichier}`}); }
      if (!dedans(fs.realpathSync(atelier), reel)) return fin({ok: false, message: 'Ce fichier n’est pas dans le dossier de travail : le réalisateur ne le regarde pas.'});
      s.debuter();
      const qui = G.marqueRegard(G.voiesGemini()[0]); // Gemini, ou ChatGPT quand c'est lui qui regarde et écoute
      s.ecrire(j.mode === 'controle' ? `Dérush montre ta vidéo au réalisateur (${qui}), hors du bac à sable…\n` : `Dérush pose ta question au réalisateur (${qui}), hors du bac à sable…\n`);
      signe = setInterval(() => s.ecrire('.'), 10000);
      const contexte = espacePose(atelier);
      const texte = j.mode === 'controle'
        ? await G.controlerVideo(reel, {titre: j.titre ? String(j.titre).slice(0, 200) : null, contexte})
        : await G.questionPassage(reel, {de: Number(j.de), a: Number(j.a), question: String(j.question ?? '').slice(0, 2000)});
      clearInterval(signe);
      fin({ok: true, texte});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /**
   * HyperFrames (lib/hyperframes.mjs), pour une IA dont le bac à sable coupe le réseau local (Gemini) : la commande
   * permise, lancée ici, dans un dossier du dossier de travail ; une vidéo rendue n'en sort pas ; un lien du projet vers
   * un fichier que l'IA n'a pas le droit de lire est refusé (il passerait dans la vidéo).
   */
  const traiterHyperframes = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-HYPERFRAMES ${JSON.stringify(r)}##\n`); };
    let signe = null;
    try {
      const H = await import('./hyperframes.mjs');
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      const args = (Array.isArray(j.args) ? j.args : []).slice(0, 40).map(String);
      const racine = fs.realpathSync(atelier);
      let cwd;
      try { cwd = fs.realpathSync(path.resolve(atelier, String(j.cwd ?? '.'))); } catch { return fin({ok: false, message: 'dossier introuvable dans le dossier de travail.'}); }
      if (cwd !== racine && !dedans(racine, cwd)) return fin({ok: false, message: 'HyperFrames ne travaille que dans le dossier de travail.'});
      const dansAtelier = (f) => { const r = vraiChemin(path.resolve(cwd, f)); return !!r && (r === racine || dedans(racine, r)); };
      // chaque sortie donnée (HyperFrames garde la dernière quand il y en a deux), liens suivis
      for (let i = 1; i < args.length; i++) {
        if (['-o', '--output'].includes(args[i]) && !dansAtelier(String(args[i + 1] ?? ''))) return fin({ok: false, message: 'La vidéo rendue doit rester dans le dossier de travail (rendu/).'});
      }
      // HyperFrames est le programme d'un autre : toutes ses options ne sont pas connues ici. Tout ce qui peut être un
      // chemin (un mot seul, la valeur collée à une option : « --output=… », « -o… ») reste donc dans le dossier de
      // travail, liens suivis ; un mot qui n'est pas un chemin (« high », « 0.5,1.5,3 ») y reste de toute façon.
      for (const a of args.slice(1)) {
        const v = !a.startsWith('-') ? a : a.includes('=') ? a.slice(a.indexOf('=') + 1) : /^-[A-Za-z]./.test(a) ? a.slice(2) : '';
        if (v && !dansAtelier(v)) return fin({ok: false, message: `« ${v.slice(0, 200)} » mène hors du dossier de travail : HyperFrames ne lit et n’écrit que dedans (la vidéo rendue : ../rendu/…).`});
      }
      if (lisibles && args[0] !== 'init') {
        const lien = lienInterdit(atelier, lisibles, [cwd]);
        if (lien) return fin({ok: false, message: `${lien} mène à un fichier que tu n’as pas le droit de lire : copie le fichier dans le projet.`});
      }
      s.debuter();
      s.ecrire('Dérush lance HyperFrames hors du bac à sable…\n');
      signe = setInterval(() => s.ecrire('.'), 10000);
      const r = await H.lancerHyperframes(args, {cwd});
      clearInterval(signe);
      fin({ok: true, code: r.code, sortie: r.sortie.slice(-60000), erreurs: r.erreurs.slice(-20000)});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /**
   * Une toile (lib/toile.mjs, la commande derush-toile), pour une IA dans un bac à sable : le navigateur sans fenêtre
   * ne démarre pas dedans. La commande est relancée ici, dans un dossier du dossier de travail. Tout ce qu'elle lit
   * (la page, son dossier, un son) et tout ce qu'elle écrit (les images, la planche, la vidéo) reste dans le dossier
   * de travail ; un lien du dossier de la page vers un fichier que l'IA n'a pas le droit de lire est refusé.
   */
  const traiterToile = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-TOILE ${JSON.stringify(r)}##\n`); };
    let signe = null;
    try {
      const T = await import('./toile.mjs');
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      const args = (Array.isArray(j.args) ? j.args : []).slice(0, 40).map(String);
      if (args.some((a) => a.length > 2000)) return fin({ok: false, message: 'demande illisible.'});
      const racine = fs.realpathSync(atelier);
      let cwd;
      try { cwd = fs.realpathSync(path.resolve(atelier, String(j.cwd ?? '.'))); } catch { return fin({ok: false, message: 'dossier introuvable dans le dossier de travail.'}); }
      if (cwd !== racine && !dedans(racine, cwd)) return fin({ok: false, message: 'derush-toile ne travaille que dans le dossier de travail.'});
      const commande = args[0];
      if (!['gabarit', 'images', 'verifier', 'rendre'].includes(commande)) return fin({ok: false, message: 'cette commande de derush-toile ne passe pas par le relais.'});
      // un chemin donné reste dans le dossier de travail, une fois ses liens suivis (le fichier peut ne pas exister encore)
      const vrai = (f) => vraiChemin(path.resolve(cwd, f));
      const dansAtelier = (f) => { const r = vrai(f); return !!r && (r === racine || dedans(racine, r)); };
      // les options de derush-toile (outils/derush-toile.mjs), lues comme elle les lira ; « gabarit » n'en a pas
      const VALEURS = ['-o', '--sortie', '--planche', '--relire', '--racine', '--son', '--musique', '--instants', '--fps', '--duree', '--debut', '--fin', '--largeur', '--hauteur', '--echelle', '--flou', '--crf', '--parametres', '--gl'];
      let lu;
      try {
        lu = lireArgumentsRelais(args.slice(1), commande === 'gabarit' ? {drapeaux: ['--json'], commande: 'derush-toile'}
          : {valeurs: VALEURS, drapeaux: ['--json', '--transparent', '--horloge', '--boucle', '--sans-bruitages'], commande: 'derush-toile'});
      } catch (e) { return fin({ok: false, message: e.message}); }
      const {options, libres} = lu;
      for (const a of ['-o', '--sortie', '--planche', '--relire', '--racine']) {
        if (options[a] != null && !dansAtelier(options[a])) return fin({ok: false, message: `${a} doit rester dans le dossier de travail.`});
      }
      let servi = options['--racine'] != null ? vrai(options['--racine']) : null;
      for (const [option, quoi] of [['--son', 'le son'], ['--musique', 'la musique']]) {
        if (options[option] == null) continue;
        const r = vrai(options[option]);
        const lisible = !!r && (dansAtelier(options[option]) || (lisibles ?? []).some((d) => { try { const x = fs.realpathSync(d); return r === x || dedans(x, r); } catch { return false; } }));
        if (lisibles ? !lisible : !(r && fs.existsSync(r))) return fin({ok: false, message: `${quoi} doit être un fichier que tu as le droit de lire (copie-le dans le dossier de travail).`});
      }
      if (commande === 'gabarit') {
        if (!libres[1] || !dansAtelier(libres[1])) return fin({ok: false, message: 'la toile se crée dans un dossier du dossier de travail (derush-toile gabarit croquis toile).'});
      } else {
        if (!libres[0] || !dansAtelier(libres[0])) return fin({ok: false, message: 'la page doit être dans le dossier de travail.'});
        // sans -o, « images » écrit dans le dossier « images » à côté de la page : pas à travers un lien qui mène ailleurs
        if (commande === 'images' && options['-o'] == null && options['--sortie'] == null && !dansAtelier(path.join(path.dirname(libres[0]), 'images'))) {
          return fin({ok: false, message: 'le dossier « images » à côté de la page mène hors du dossier de travail : donne un dossier avec -o.'});
        }
        servi ??= path.dirname(vrai(libres[0]));
        if (lisibles) {
          const lien = lienInterdit(atelier, lisibles, [servi]);
          if (lien) return fin({ok: false, message: `${lien} mène à un fichier que tu n’as pas le droit de lire : copie le fichier dans le dossier de la page.`});
        }
      }
      s.debuter();
      s.ecrire('Dérush lance la toile hors du bac à sable…\n');
      signe = setInterval(() => s.ecrire('.'), 10000);
      const r = await T.lancerToile(args, {cwd});
      clearInterval(signe);
      fin({ok: true, code: r.code, sortie: r.sortie.slice(-60000), erreurs: r.erreurs.slice(-20000)});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /**
   * Le ralenti, l'agrandisseur et la photo en relief (derush-ralenti, derush-agrandir, derush-relief), pour une IA dans
   * un bac à sable : la carte graphique n'y est pas, RIFE, Real-ESRGAN et les modèles du relief n'y démarrent pas. La commande est relancée ici, dans un dossier du dossier de
   * travail ; le fichier de départ est un fichier que l'IA a le droit de lire, la sortie reste dans le dossier de travail.
   * Si l'IA abandonne sa demande, le travail est arrêté.
   */
  const traiterPixels = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-PIXELS ${JSON.stringify(r)}##\n`); };
    let signe = null;
    const arret = new AbortController();
    try {
      const M = await import('./moteurs-pixels.mjs');
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      const commande = String(j.commande ?? '');
      if (!['ralenti', 'agrandir', 'relief'].includes(commande)) return fin({ok: false, message: 'commande inconnue.'});
      const args = (Array.isArray(j.args) ? j.args : []).slice(0, 30).map(String);
      if (args.some((a) => a.length > 2000)) return fin({ok: false, message: 'demande illisible.'});
      const racine = fs.realpathSync(atelier);
      let cwd;
      try { cwd = fs.realpathSync(path.resolve(atelier, String(j.cwd ?? '.'))); } catch { return fin({ok: false, message: 'dossier introuvable dans le dossier de travail.'}); }
      if (cwd !== racine && !dedans(racine, cwd)) return fin({ok: false, message: `derush-${commande} ne travaille que dans le dossier de travail.`});
      // un chemin donné, liens suivis (le fichier de sortie peut ne pas exister encore)
      const vrai = (f) => vraiChemin(path.resolve(cwd, f));
      const dansAtelier = (f) => { const r = vrai(f); return !!r && (r === racine || dedans(racine, r)); };
      const lisible = (f) => {
        const r = vrai(f);
        if (!r || !fs.existsSync(r)) return false;
        if (dansAtelier(f) || !lisibles) return true;
        return lisibles.some((d) => { try { const x = fs.realpathSync(d); return r === x || dedans(x, r); } catch { return false; } });
      };
      // les options de chaque commande (outils/derush-ralenti.mjs, derush-agrandir.mjs, derush-relief.mjs), lues comme
      // elle les lira
      const OPTIONS = {
        ralenti: {valeurs: ['-o', '--sortie', '--fois', '--cadence', '--de', '--a', '--moteur'], drapeaux: ['--json']},
        agrandir: {valeurs: ['-o', '--sortie', '--cote', '--fois', '--modele', '--de', '--a'], drapeaux: ['--json', '--long', '--estimer']},
        relief: {valeurs: ['-o', '--sortie', '--mouvement', '--duree', '--force', '--format', '--fps'], drapeaux: ['--json']},
      };
      // « etat » (le premier mot, --json mis à part, comme dans la commande) ne lit ni n'écrit rien
      const etat = args.filter((a) => a !== '--json')[0] === 'etat';
      if (!etat) {
        let lu;
        try { lu = lireArgumentsRelais(args, {...OPTIONS[commande], commande: `derush-${commande}`}); } catch (e) { return fin({ok: false, message: e.message}); }
        for (const a of ['-o', '--sortie']) {
          if (lu.options[a] != null && !dansAtelier(lu.options[a])) return fin({ok: false, message: `${a} doit rester dans le dossier de travail.`});
        }
        if (lu.libres.some((f) => !lisible(f))) return fin({ok: false, message: 'le fichier de départ doit être un fichier que tu as le droit de lire (copie-le dans le dossier de travail).'});
      }
      s.debuter();
      s.ecrire(`Dérush lance derush-${commande} hors du bac à sable…\n`);
      signe = setInterval(() => s.ecrire('.'), 10000);
      s.surAbandon(() => arret.abort());
      const r = await M.lancerCommandePixels(commande, etat ? ['etat', ...(args.includes('--json') ? ['--json'] : [])] : args, {cwd, signal: arret.signal});
      clearInterval(signe);
      fin({ok: true, code: r.code, sortie: r.sortie.slice(-60000), erreurs: r.erreurs.slice(-20000)});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /**
   * Le repérage dans les rushes (derush-medias, lib/reperer.mjs), pour un monteur dans un bac à sable (Codex, Gemini) :
   * la carte graphique et les modèles n'y sont pas. La commande est relancée ici, dans un dossier du dossier de travail.
   * Le manifeste, et chaque rush, photo ou transcription qu'il nomme, sont des fichiers que l'IA a le droit de lire ; le
   * résultat (--sortie) et le cache (--index) restent dans le dossier de travail. Si l'IA abandonne, le moteur s'arrête.
   */
  const traiterMedias = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-MEDIAS ${JSON.stringify(r)}##\n`); };
    let signe = null;
    const arret = new AbortController();
    try {
      const R = await import('./reperer.mjs');
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      const args = (Array.isArray(j.args) ? j.args : []).slice(0, 12).map(String);
      if (args.some((a) => a.length > 2000)) return fin({ok: false, message: 'demande illisible.'});
      const racine = fs.realpathSync(atelier);
      let cwd;
      try { cwd = fs.realpathSync(path.resolve(atelier, String(j.cwd ?? '.'))); } catch { return fin({ok: false, message: 'dossier introuvable dans le dossier de travail.'}); }
      if (cwd !== racine && !dedans(racine, cwd)) return fin({ok: false, message: 'derush-medias ne travaille que dans le dossier de travail.'});
      // un chemin donné, liens suivis (le fichier de sortie peut ne pas exister encore) ; un chemin relatif part de cwd,
      // comme pour le moteur, qui y est lancé
      const vrai = (f) => vraiChemin(path.resolve(cwd, f));
      const dansAtelier = (f) => { const r = vrai(f); return !!r && (r === racine || dedans(racine, r)); };
      const lisible = (f) => {
        // « ~ » n'est le dossier personnel pour personne ici : ni pour le relais, ni pour le moteur
        if (/^~/.test(f)) return false;
        const r = vrai(f);
        if (!r || !fs.existsSync(r)) return false;
        if (dansAtelier(f) || !lisibles) return true;
        return lisibles.some((d) => { try { const x = fs.realpathSync(d); return r === x || dedans(x, r); } catch { return false; } });
      };
      // « etat » (le premier mot, comme dans la commande) ne lit ni n'écrit rien ; le reste est lu comme la commande le lira
      const etat = args[0] === 'etat';
      let manifeste = null;
      if (!etat) {
        let lu;
        try { lu = lireArgumentsRelais(args, {valeurs: ['--sortie', '--index'], commande: 'derush-medias'}); } catch (e) { return fin({ok: false, message: e.message}); }
        for (const a of ['--sortie', '--index']) {
          if (lu.options[a] != null && !dansAtelier(lu.options[a])) return fin({ok: false, message: `${a} doit rester dans le dossier de travail.`});
        }
        if (lu.libres.length > 2) return fin({ok: false, message: `en trop : ${lu.libres.slice(2).join(' ').slice(0, 200)} (un seul manifeste à la fois).`});
        manifeste = lu.libres[1] ?? null;
      }
      if (manifeste) {
        if (!lisible(manifeste)) return fin({ok: false, message: 'le manifeste doit être un fichier que tu as le droit de lire (écris-le dans le dossier de travail).'});
        let m = null;
        try { m = JSON.parse(fs.readFileSync(vrai(manifeste), 'utf8').replace(/^﻿/, '')); } catch { return fin({ok: false, message: 'manifeste illisible : un fichier JSON en UTF-8 (derush-medias --help).'}); }
        const passages = Array.isArray(m?.passages) ? m.passages : [];
        if (passages.length > 5000) return fin({ok: false, message: 'trop de passages pour une seule demande (5 000 au plus).'});
        for (const p of passages) {
          for (const cle of ['fichier', 'transcription']) {
            if (p?.[cle] == null) continue;
            if (!lisible(String(p[cle]))) return fin({ok: false, message: `« ${String(p[cle]).slice(0, 300)} » (passage ${String(p.id ?? '?').slice(0, 60)}) doit être un fichier que tu as le droit de lire (copie-le dans le dossier de travail).`});
          }
        }
      }
      s.debuter();
      s.ecrire('Dérush lance derush-medias hors du bac à sable…\n');
      signe = setInterval(() => s.ecrire('.'), 10000);
      s.surAbandon(() => arret.abort());
      const r = await R.lancerCommandeMedias(etat ? ['etat', ...(args.includes('--json') ? ['--json'] : [])] : args, {cwd, signal: arret.signal});
      clearInterval(signe);
      fin({ok: true, code: r.code, sortie: r.sortie, erreurs: r.erreurs.slice(-20000)});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /**
   * Le graphiste (lib/graphiste.mjs), pour un monteur dans un bac à sable (Codex, Gemini) : ChatGPT dessine hors du bac
   * à sable ; les images vont dans le dossier de travail, jamais ailleurs, et ses références en viennent aussi.
   */
  const traiterImage = async (recu, s) => {
    const fin = (r) => { s.debuter(); s.finir(`\n##DERUSH-IMAGE ${JSON.stringify(r)}##\n`); };
    let signe = null;
    try {
      if (!graphiste?.codex) return fin({ok: false, message: 'ChatGPT n’est pas dans ton équipe en ce moment (Mode Hollywood coupé, Codex pas connecté, ou son quota atteint) : dessine autrement (SVG, formes du kit, HyperFrames).'});
      const G = await import('./graphiste.mjs');
      const j = typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {});
      // le dossier où la commande a été lancée arrive sous son vrai chemin : on repart du dossier de travail tel qu'on le nomme
      const racine = fs.realpathSync(atelier);
      let cwd = racine;
      try { cwd = fs.realpathSync(path.resolve(atelier, String(j.cwd ?? '.'))); } catch { /* le dossier de travail */ }
      const depart = cwd !== racine && dedans(racine, cwd) ? path.join(atelier, path.relative(racine, cwd)) : atelier;
      let d;
      try { d = G.lireArguments((Array.isArray(j.args) ? j.args : []).map(String), {atelier, cwd: depart}); } catch (e) { return fin({ok: false, message: e.message}); }
      s.debuter();
      s.ecrire(d.anime ? 'Dérush demande une planche de sprites à ChatGPT, hors du bac à sable…\n' : 'Dérush demande le dessin à ChatGPT, hors du bac à sable…\n');
      signe = setInterval(() => s.ecrire('.'), 10000);
      // le compte ChatGPT choisi (lib/comptes.mjs) : son environnement et son dossier
      const r = await G.dessiner(d, {codex: graphiste.codex, modele: graphiste.modele ?? null, env: graphiste.env ?? null, home: graphiste.home ?? null});
      clearInterval(signe);
      G.noterDessin(atelier, d, r);
      fin({ok: true, texte: G.compteRendu(r, atelier)});
    } catch (e) {
      clearInterval(signe);
      fin({ok: false, message: e.message});
    }
  };

  /** Le rendu d'une composition du kit de ce dossier de travail, avec le script de rendu de Dérush. */
  const traiterRendu = (recu, s) => {
    let args;
    try { args = argumentsRendu(atelier, typeof recu === 'string' ? JSON.parse(recu) : (recu ?? {})); } catch (e) { return s.refuser(400, `Rendu refusé : ${e.message}`); }
    // les liens du kit : vérifiés à la demande, puis de nouveau juste avant le rendu et à sa fin, car l'IA continue de
    // travailler pendant qu'un rendu attend son tour (un autre rendu passe avant) ou se fait
    const lienRefuse = () => { if (!lisibles) return null; try { return lienInterdit(atelier, lisibles); } catch (e) { return `remotion (${e.message})`; } };
    const refus = (lien) => `Rendu refusé : ${lien} est un lien vers un fichier hors de ce que tu as le droit de lire. Retire ce lien ; s’il te faut un fichier du dossier de travail, copie-le dans remotion/public au lieu de le lier.`;
    const lien = lienRefuse();
    if (lien) return s.refuser(400, refus(lien));
    s.debuter();
    s.ecrire('Dérush rend la vidéo pour toi, hors du bac à sable…\n');
    // tant que le rendu ne dit rien (assemblage du projet), un signe de vie garde la liaison ouverte
    let dernier = Date.now();
    const signe = setInterval(() => { if (!s.parti && Date.now() - dernier > 14000) { s.ecrire('.'); dernier = Date.now(); } }, 5000);
    file = file.then(() => new Promise((ok) => {
      // la commande a été abandonnée pendant qu'elle attendait son tour, ou le travail est fini : la réponse est close
      // (son fichier et sa veille avec), et aucun rendu ne part
      if (s.parti || ferme) { clearInterval(signe); s.finir(''); return ok(); }
      const avant = lienRefuse();
      if (avant) { clearInterval(signe); s.finir(`${refus(avant)}\n##DERUSH-RELAIS code=1##\n`); return ok(); }
      // le script de rendu est celui de l'app, recopié à côté du moteur (là où sont ses modules)
      const script = path.join(dossierMoteurRendu(), 'rendre-relais.mjs');
      const debut = Date.now();
      let proc;
      try {
        fs.copyFileSync(path.join(RACINE_APP, 'modeles', 'kit-remotion', 'rendre.mjs'), script);
        const env = pathAvec([path.dirname(process.execPath)]);
        for (const k of ['DERUSH_RELAIS', 'DERUSH_RELAIS_BOITE', 'DERUSH_RELAIS_JETON']) delete env[k];
        env.DERUSH_PROJET_REMOTION = path.join(atelier, 'remotion');
        proc = spawn(process.execPath, [script, ...args], {cwd: path.join(atelier, 'remotion'), env, stdio: ['ignore', 'pipe', 'pipe'], detached: !WINDOWS, windowsHide: true});
      } catch (e) {
        clearInterval(signe);
        s.finir(`Le rendu n’a pas pu démarrer : ${e.message}\n##DERUSH-RELAIS code=1##\n`);
        return ok();
      }
      enCours.add(proc);
      surRendu?.(args[0]);
      const ecrire = (d) => { s.ecrire(d); dernier = Date.now(); };
      proc.stdout.on('data', ecrire);
      proc.stderr.on('data', ecrire);
      const finir = (code) => {
        clearInterval(signe);
        enCours.delete(proc);
        // un lien interdit posé pendant le rendu : la vidéo (et les petites images du direct) ont pu lire son fichier, elles
        // sont retirées
        const apres = lienRefuse();
        if (apres) {
          // seulement ce qui est réellement dans le dossier de travail (l'IA a pu changer un dossier en lien entre-temps)
          const reelDedans = (f) => { try { const r = fs.realpathSync(atelier); const d = fs.realpathSync(f); return d === r || dedans(r, d); } catch { return false; } };
          try { if (reelDedans(path.dirname(args[1])) && !fs.lstatSync(args[1]).isSymbolicLink()) fs.rmSync(args[1], {force: true}); } catch { /* déjà retirée */ }
          const direct = path.join(atelier, 'rendu', '.direct');
          try { if (reelDedans(direct)) for (const n of fs.readdirSync(direct)) { const d = path.join(direct, n); if (fs.lstatSync(d).mtimeMs >= debut - 1000) fs.rmSync(d, {recursive: true, force: true}); } } catch { /* pas de direct */ }
          s.finir(`\n${refus(apres)} La vidéo de ce rendu est retirée.\n##DERUSH-RELAIS code=1##\n`);
          return ok();
        }
        s.finir(`\n##DERUSH-RELAIS code=${code ?? 1}##\n`);
        ok();
      };
      proc.on('error', () => finir(1));
      proc.on('close', finir);
      // l'IA a abandonné sa commande : le rendu s'arrête aussi
      s.surAbandon(() => { if (enCours.has(proc)) arreterArbre(proc); });
    }));
  };

  // la boîte : on regarde quatre fois par seconde si une demande a été déposée
  let dossier = null;
  const traiterAnimation = async (recu, s) => {
    const arret = new AbortController();
    s.surAbandon(() => arret.abort());
    s.debuter();
    const signe = setInterval(() => s.ecrire('.'), 10000);
    try {
      const j = typeof recu === 'string' ? JSON.parse(recu) : recu;
      const {actionAnimation} = await import('./actions-animation.mjs');
      const valeur = await actionAnimation(j.args, {cwd: String(j.cwd || '.'), atelier, lisibles: lisibles || [], signal: arret.signal});
      s.finir('\n##DERUSH-ANIMATION ' + JSON.stringify({ok:true,valeur}) + '##\n');
    } catch (e) { s.finir('\n##DERUSH-ANIMATION ' + JSON.stringify({ok:false,message:e.message}) + '##\n'); }
    finally { clearInterval(signe); }
  };
  const routes = {rendre:traiterRendu, youtube:traiterYoutube, gemini:traiterGemini, hyperframes:traiterHyperframes,
    toile:traiterToile, image:traiterImage, pixels:traiterPixels, voix:traiterVoix, animation:traiterAnimation, medias:traiterMedias};
  let minuteur = null;
  const saine = () => { try { return fs.lstatSync(dossier).isDirectory() && dedans(fs.realpathSync(atelier), fs.realpathSync(dossier)); } catch { return false; } };
  if (boite) {
    dossier = dossierBoite(atelier);
    try {
      // jamais à travers un lien que l'IA aurait posé : la boîte est un vrai dossier, réellement dans le dossier de travail
      if (fs.existsSync(dossier) && saine()) fs.rmSync(dossier, {recursive: true, force: true});
      fs.mkdirSync(dossier, {recursive: true});
    } catch { /* dossier en lecture seule */ }
    if (!saine()) dossier = null;
  }
  if (dossier) {
    const vues = new Set();
    minuteur = setInterval(() => {
      if (!saine()) return;
      let noms = [];
      try { noms = fs.readdirSync(dossier); } catch { return; }
      for (const n of noms) {
        const id = /^demande-([a-f0-9]{16,64})\.json$/.exec(n)?.[1];
        if (!id || vues.has(id)) continue;
        vues.add(id);
        const f = path.join(dossier, n);
        let j = null;
        try { const st = fs.lstatSync(f); if (st.isFile() && st.size <= 200000) j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* demande illisible */ }
        try { fs.unlinkSync(f); } catch { /* déjà partie */ }
        // la réponse : un fichier neuf, créé ici (jamais un lien posé d'avance vers un autre fichier)
        let fd;
        try { fd = fs.openSync(path.join(dossier, `reponse-${id}.txt`), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW ?? 0), 0o644); } catch { continue; }
        const s = versFichier(fd, path.join(dossier, `battement-${id}`), () => ouvertes.delete(s));
        ouvertes.add(s);
        if (!j || !memeJeton(j.jeton, jeton)) s.refuser(403, 'Jeton refusé.');
        else if (Object.hasOwn(routes, j.route)) routes[j.route](j.corps, s);
        else s.refuser(404, 'Route inconnue.');
      }
    }, 250);
  }
  const fermerBoite = () => {
    if (minuteur) clearInterval(minuteur);
    try { if (dossier && saine()) fs.rmSync(dossier, {recursive: true, force: true}); } catch { /* sans importance */ }
  };

  const serveur = http.createServer((req, res) => {
    const s = versHttp(res);
    const route = req.url.slice(1);
    if (req.method !== 'POST' || !Object.hasOwn(routes, route)) return s.refuser(404, 'Route inconnue.');
    if (!memeJeton(req.headers['x-derush-relais'], jeton)) return s.refuser(403, 'Jeton refusé.');
    let corps = '';
    // Node décode lui-même : un caractère accentué coupé entre deux morceaux (un long --props) attend sa fin au lieu
    // de devenir « �� » dans la demande
    req.setEncoding('utf8');
    req.on('data', (d) => { corps += d; if (corps.length > 200000) req.destroy(); });
    req.on('end', () => routes[route](corps, s));
  });
  // les commandes de l’IA parlent au relais avec « fetch », qui refuse certains ports : jamais ceux-là
  return ecouterIci(serveur).then((port) => ({
    url: `http://127.0.0.1:${port}`, jeton, boite: dossier,
    fermer() {
      ferme = true;
      for (const p of enCours) arreterArbre(p);
      // les réponses de la boîte encore ouvertes (un rendu qui attendait son tour, un envoi en cours) : closes ici
      for (const s of [...ouvertes]) s.finir('');
      fermerBoite(); serveur.close(); serveur.closeAllConnections?.();
    },
  }));
}
