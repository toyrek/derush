// Dérush — interface. Aucune dépendance : tout tient dans ce fichier (le moteur d'habillage, partagé avec le rendu, est dans moteur.js).
import {
  FORMATS, CADENCES, GENRES_BLOC, GENRES_INDICATION, EXT_MEDIAS, LANGUES, tc, lireTemps, versImage, surGrille, sequence, segmentA,
  motsEntre, texteDesMots, dureeLisible, nouvelId, borner, arrondi, fpsSource, fenetreCadrage, pointCadrage, debordements,
  VERSION, TYPES_VIDEO, GENRES_LONGS, genreLong, departMontage, MODES, formatProche,
  REGLAGES_COULEUR, couleurPropre, couleurVersApercu, couleurAuto,
  parleDuDrive, cleProjetFenetre, rushDuProjet,
  vitesseDe, sourceDe, montageDe, nomVitesse as nomVitessePlan, VITESSES, VITESSE_MIN, VITESSE_MAX, fonduPropre, partagerFondus, COURBES_FONDU, QUOI_FONDU,
  COULEURS_MARQUEUR, transitionsDuMontage, transitionPropre, GENRES_TRANSITION, AMBIANCES,
} from '/commun.js';
import {
  CATALOGUE, CATEGORIES, LOOKS, PLATEFORMES, POLICES_TITRES, STYLES_SOUS_TITRES, creerHabillage, decoupeA, preparerEtat, reglagesDe, resumeEffet, styleComplet, transitionDuStyle,
  niveauFondu, valeurCle,
} from '/moteur.js';
import {creerPublication, couleurNote, motScore} from '/publication.js';
import {inscription, renseignements, telechargement} from '/services.js';
import {creerAtelierMiniatures, souhaitMiniature} from '/miniatures.js';
import {panneauRegie, suivreRegie} from '/regie.js';
import {panneauRoutines, suivreRoutines} from '/routines.js';
import {creerTutoriel} from '/tuto.js';
import {creerCreateur} from '/createur.js';
import {creerEnregistreur, creerVoixOff, questionsALaFin, reponsePreparee} from '/enregistrer.js';
import {ouvrirStudioVoix} from '/seances-voix.js';
import {creerMaj} from '/maj.js';
import {creerTableau} from '/tableau.js';
import {creerEspaces} from '/espaces.js';
import {creerCompetences} from '/competences.js';
import {creerDrive} from '/drive.js';
import {creerSequences} from '/sequences.js';
import {creerAsso} from '/asso.js';
import {creerTelephone} from '/telephone.js';
import {creerPorte} from '/porte.js';
import {verifierProtections, verifierChapitre} from '/commun.js';
import {motsDePiste,sousTitrerPlan,motsPourSousTitres,uneVoixALaFois} from './pistes-texte.js';
import {dire} from '/clavier.js';
import {modeleDuCompte, monteurActif, preparerDirection} from './direction.js';

const JETON = document.querySelector('meta[name="derush-jeton"]').content;
// Chaque fenêtre a son identifiant : le serveur sait laquelle est la principale, et quand la dernière se ferme.
const FENETRE = crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ic = (nom, cls = '') => `<svg class="ic ${cls}"><use href="#i-${nom}"/></svg>`;
const DPR = () => window.devicePixelRatio || 1;
// Dans l'app Mac native (outils/coque-mac.swift), la page parle à sa fenêtre : la boîte « Ouvrir » du Mac, le Dock,
// la couleur de la barre de titre. Ailleurs (fenêtre de Chrome, Windows, Linux), ces appels ne font rien.
const NATIF = !!(window.__derushNatif && window.webkit?.messageHandlers?.derush);
const natif = (a, d = {}) => { if (NATIF) { try { window.webkit.messageHandlers.derush.postMessage({a, ...d}); } catch { /* fenêtre fermée */ } } };
const demanderNatif = (a, d = {}) => window.webkit.messageHandlers.derushDemande.postMessage({a, ...d});
document.documentElement.classList.toggle('natif', NATIF);
/** Copie un texte dans le presse-papiers (par la fenêtre native quand elle est là). */
async function copierTexte(texte) {
  if (NATIF) return natif('copier', {texte});
  try { await navigator.clipboard.writeText(texte); } catch {
    const z = Object.assign(document.createElement('textarea'), {value: texte});
    document.body.append(z);
    z.select();
    document.execCommand('copy');
    z.remove();
  }
}
/**
 * La fenêtre « Ouvrir » de l'ordinateur (un dossier pour « export », ouverte sur `depart`). Dans l'app native elle est
 * attachée à la fenêtre de Dérush ; sinon le serveur ouvre celle du système. Renvoie {chemins} ou {indisponible}.
 */
async function choisirSurOrdinateur(usage = null, depart = null) {
  if (!NATIF) return api('POST', '/api/choisir', usage ? {usage, depart} : undefined);
  const r = await api('POST', '/api/choisir', {usage, depart, natif: true});
  if (!r.natif) return r;
  return {chemins: await demanderNatif('choisir', {...r.natif, plusieurs: !r.natif.dossiers})};
}
/** Le nom d'un fichier ou d'un dossier, sans son chemin (« D: » pour un disque entier). */
const nomDuChemin = (c) => String(c).split(/[\\/]/).filter(Boolean).at(-1) ?? String(c);
// l'adresse d'un média porte la clé du projet : le « M1 » d'un projet n'est jamais confondu avec celui d'un autre
const urlMedia = (id, quoi) => `/media/${id}/${quoi}?j=${JETON}&p=${ui.cleProjet ?? ''}`;

async function api(methode, url, corps, {signal} = {}) {
  if (ui.remplacee) throw new Error('Cette fenêtre est en pause.');
  let r, j;
  try {
    r = await fetch(url, {
      method: methode, signal,
      headers: {'x-derush-jeton': JETON, 'x-derush-fenetre': FENETRE, ...(corps !== undefined ? {'content-type': 'application/json'} : {})},
      body: corps !== undefined ? JSON.stringify(corps) : undefined,
    });
    j = await r.json().catch((e) => { if (e instanceof SyntaxError) return {}; throw e; });
  } catch (e) {
    verifierConnexion();
    throw Object.assign(e, {connexionInterrompue: true});
  }
  // Au premier démarrage, seule la lecture de /api/etat désigne la nouvelle fenêtre.
  if ((r.status === 409 || (url === '/api/signe' && SRV.ne)) && j?.remplacee) mettreEnPause();
  else if (r.status === 403 && /jeton/i.test(j.erreur ?? '')) voileArret('relance'); // Dérush a redémarré entre-temps
  // une erreur peut dire comment faire autrement (« repli » : une adresse où écrire, une page où aller), ou quel passage
  // protégé a refusé l'enregistrement (« protection »), ou que le serveur a ouvert un autre projet (« projet_change »)
  if (!r.ok) throw Object.assign(new Error(j.erreur || `Erreur ${r.status}`), j.repli ? {repli: j.repli} : {}, j.protection ? {protection: j.protection} : {}, j.projet_change ? {projet_change: true} : {});
  return j;
}

// Une requête coupée au réveil ne dit rien sur le travail en cours. Seul le signe de vie est réessayé.
let verificationEnCours = false, demarrageInterrompu = false;
async function verifierConnexion() {
  const peutVerifier = () => !fenetreSignalee && !ui.remplacee && !ui.majRelance && !$('#voile-arret');
  if (verificationEnCours || !peutVerifier()) return;
  verificationEnCours = true;
  const avis = $('#connexion-interrompue');
  try {
    while (peutVerifier()) {
      const controle = new AbortController();
      const minuteur = setTimeout(() => controle.abort(), 3000);
      try {
        const signe = await api('POST', '/api/signe', undefined, {signal: controle.signal});
        if (signe?.ok && peutVerifier()) {
          if (demarrageInterrompu) location.reload();
          else if (!avis.classList.contains('cache')) {
            if (ui.ecran === 'montage') { suivreFile(); chargerClaude(); }
            if (ui.ecran === 'biblio' && !ui.biblio) afficherBibliotheque();
          }
          return;
        }
      } catch { /* le navigateur reprend encore sa connexion locale */ }
      finally { clearTimeout(minuteur); }
      if (!peutVerifier()) return;
      avis.classList.remove('cache');
      await new Promise((ok) => setTimeout(ok, 2500));
    }
  } finally {
    avis.classList.add('cache');
    verificationEnCours = false;
  }
}

/** Un voile sur toute la fenêtre quand elle ne peut plus travailler : Dérush arrêté, redémarré, ou ouvert ailleurs. */
function voileArret(type) {
  if (ui.majRelance && type !== 'ailleurs') return voileMaj();
  if ($('#voile-arret') || (fenetreSignalee && type !== 'ailleurs')) return;
  const [titre, texte, bouton, action] = {
    arret: ['Dérush s’est arrêté', 'Ton travail est enregistré. Double-clique sur « Dérush » sur le Bureau pour le rouvrir.', 'Fermer cette fenêtre', () => window.close()],
    relance: ['Dérush a redémarré', 'Ton travail est enregistré. Recharge la fenêtre pour reprendre là où tu en étais.', 'Recharger', () => location.reload()],
    ailleurs: ['Dérush est ouvert dans une autre fenêtre', 'Ton travail est enregistré. Cette fenêtre se met en pause pour ne rien écraser.', 'Fermer cette fenêtre', () => window.close()],
  }[type];
  const v = document.createElement('div');
  v.id = 'voile-arret';
  v.innerHTML = `<div class="carte-arret" role="alertdialog" aria-labelledby="voile-titre" aria-describedby="voile-texte">
    <h2 id="voile-titre">${esc(titre)}</h2><p id="voile-texte">${esc(texte)}</p><button class="btn principal grand">${esc(bouton)}</button></div>`;
  v.querySelector('button').onclick = action;
  document.body.append(v);
  v.querySelector('button').focus();
  for (const el of $$('video, audio')) el.pause();
}

/** Dérush se met à jour : il s'arrête, repart, et la fenêtre se recharge dès qu'il répond de nouveau. */
function voileMaj() {
  if ($('#voile-arret')) return;
  ui.majRelance = true;
  const v = document.createElement('div');
  v.id = 'voile-arret';
  v.innerHTML = '<div class="carte-arret" role="alert"><h2>Dérush redémarre</h2><p>Il se rouvre tout seul dans un instant. Ton travail est enregistré.</p><i class="maj-tourne"></i></div>';
  document.body.append(v);
  for (const el of $$('video, audio')) el.pause();
  const debut = Date.now();
  const essayer = () => fetch('/api/ping').then((r) => r.json()).then((j) => {
    if (!j.derush || j.ne === SRV.ne) throw new Error('pas encore');
    location.reload();
  }).catch(() => {
    if (Date.now() - debut < 90000) return setTimeout(essayer, 700);
    v.remove();
    ui.majRelance = false;
    voileArret('arret');
  });
  setTimeout(essayer, 900);
}

/** Une autre fenêtre a pris la main : celle-ci n'écrit plus rien, se met en pause et se ferme. */
function mettreEnPause() {
  if (ui.enPause) return;
  ui.enPause = ui.remplacee = true;
  clearTimeout(minuterie);
  signalerFermeture();
  voileArret('ailleurs');
  setTimeout(() => window.close(), 300);
}

// ——— État ———
let SRV = {moteurs: {}, file: null};
let P = null;
let seq = {segs: [], duree: 0, images: 0, fps: 30};
const ui = {
  mode: 'montage', sel: null, blocIA: null, reglagesIA: [], multi: new Set(), outil: 'selection', pressePapiers: null, texteVue: 'montage', panneau: 'medias', pps: 60, cadre: true, glisseMedia: null,
  annuler: [], refaire: [], src: {id: null, entree: null, sortie: null, vue0: 0, vue1: 1},
  texteSpans: null, texteDedans: [], motCourant: null, trouve: null, exportTache: null, retours: [], editeurPret: false,
  habiller: 'style', vue: 'montage', versionVue: null, claude: null, brouillon: '', depart: null, clipsVus: null,
  tetes: new Map(), // la tête de lecture de chaque vidéo du projet (public/sequences.js), le temps de la session
};
const C = {ondes: new Map(), mots: new Map(), analyse: new Map(), cadrage: new Map(), sprites: new Map(), attente: new Map()};
const media = (id) => P?.medias.find((m) => m.id === id);
const item = (id) => P.montage.find((it) => it.id === id);
const indication = (id) => P.indications.find((i) => i.id === id);
const dessus = (id) => P.superpositions.find((s) => s.id === id);
const fpsSrc = (m) => fpsSource(m, P);
const F = () => P.sortie.fps;
const ratioSortie = () => P.sortie.largeur / P.sortie.hauteur;

// ——— Petites aides ———
/** Un petit message. `geste` ({nom, faire}) y ajoute un bouton ; le message reste alors plus longtemps. */
function note(texte, erreur = false, fete = false, geste = null) {
  // redit tout de suite avec les touches du clavier (« ⌘Z » → « Ctrl+Z » sur un PC) : la même phrase déjà affichée,
  // que clavier.js a redite, se reconnaît ainsi plus bas et ne s'empile pas une seconde fois
  texte = dire(texte);
  const n = document.createElement('div');
  n.className = `note${erreur ? ' erreur' : ''}${fete ? ' fete' : ''}`;
  n.setAttribute('role', erreur ? 'alert' : 'status');
  n.innerHTML = `${ic(erreur ? 'attention' : fete ? 'etincelle' : 'ok', fete ? 'plein' : '')}<span>${esc(texte)}</span>`;
  if (geste) {
    const b = document.createElement('button');
    b.className = 'btn petit';
    b.textContent = geste.nom;
    b.onclick = geste.faire;
    n.append(b);
  }
  const pile = $('#notes');
  // dans le montage, la colonne de droite va jusqu'en bas (la zone d'écriture de l'IA est dans ce coin) : les notes se
  // posent à sa gauche, au-dessus de la timeline, jamais sur ce qu'on est en train d'écrire
  const cote = document.getElementById('cote');
  pile.style.right = `${cote && cote.offsetParent !== null ? Math.round(cote.getBoundingClientRect().width) + 16 : 18}px`;
  // la même phrase déjà à l'écran : elle ne s'empile pas ; au-delà de trois, les plus anciennes s'en vont
  for (const x of [...pile.children]) if (x.textContent === n.textContent) x.remove();
  while (pile.children.length >= 3) pile.firstElementChild.remove();
  pile.append(n);
  setTimeout(() => { n.classList.add('part'); setTimeout(() => n.remove(), 220); }, geste ? 15000 : erreur || fete ? 7000 : 3500);
}
function bulle(ev, texte) {
  const b = $('#bulle');
  b.textContent = texte;
  b.classList.remove('cache');
  b.style.left = `${ev.clientX + 14}px`;
  b.style.top = `${ev.clientY - 40}px`;
}
const bulleCacher = () => $('#bulle').classList.add('cache');
const ilYa = (iso) => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return new Date(iso).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
};
/** La version de la planche de vignettes d'un rush : provisoire (une image, puis les images clés), puis exacte. */
const cleVignettes = (v) => `${v.n}${v.provisoire ? 'p' : ''}${v.v ?? ''}`;
function styleVignette(m, t, H) {
  const v = m.vignettes;
  if (!v) return '';
  const k = borner(Math.round(t / v.pas), 0, v.n - 1);
  const L = (v.l * H) / v.h;
  // l'id et la version viennent du projet (un projet reçu peut contenir n'importe quoi) : encodés, ils ne sortent pas de l'adresse
  return `background-image:url('${urlMedia(encodeURIComponent(m.id), 'vignettes')}&n=${encodeURIComponent(cleVignettes(v))}');background-size:${v.n * L}px ${H}px;background-position:${-k * L}px 0;width:${L}px;height:${H}px`;
}
function anneau(p) {
  const r = 6;
  const c = 2 * Math.PI * r;
  return `<svg class="anneau" viewBox="0 0 16 16"><circle class="fond-a" cx="8" cy="8" r="${r}"/><circle class="avance" cx="8" cy="8" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - borner(p, 0, 1))}"/></svg>`;
}

/** Charge (une fois) les ondes, le texte, l'analyse ou le recadrage d'un rush. */
function charger(type, m) {
  const map = C[type];
  if (map.has(m.id)) return Promise.resolve(map.get(m.id));
  const dispo = type === 'mots' ? !!m.transcription : m.etapes?.[type] === true;
  if (!dispo) {
    map.set(m.id, null);
    return Promise.resolve(null);
  }
  const cle = type + m.id;
  if (!C.attente.has(cle)) {
    // la réponse d'un projet fermé entre-temps ne se range pas dans celui qui est ouvert (ses ids recommencent à M1)
    const projet = ui.cleProjet;
    const promesse = fetch(urlMedia(m.id, type)).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
      if (C.attente.get(cle) === promesse) C.attente.delete(cle);
      const v = type === 'mots' ? (j?.mots ?? null) : type === 'cadrage' ? (j?.points ?? null) : j;
      if (ui.cleProjet === projet) map.set(m.id, v);
      return v;
    });
    C.attente.set(cle, promesse);
  }
  return C.attente.get(cle);
}
function oublier(id, quoi = ['ondes', 'mots', 'analyse', 'cadrage', 'sprites']) {
  for (const k of quoi) C[k].delete(id);
}
function sprite(m) {
  if (!m.vignettes) return null;
  let img = C.sprites.get(m.id);
  if (!img) {
    img = new Image();
    img.onload = () => dessinerBande();
    img.src = `${urlMedia(m.id, 'vignettes')}&n=${cleVignettes(m.vignettes)}`;
    C.sprites.set(m.id, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

// ——— Feuilles (fenêtres) ———
function feuille(html, large = false) {
  // nouvel élément à chaque fois : les écouteurs d'une fenêtre précédente ne doivent pas s'accumuler
  const ancien = $('#feuille');
  const origine = ancien.rendreFocus?.isConnected ? ancien.rendreFocus : document.activeElement;
  const f = ancien.cloneNode(false);
  for (const nom of ['role', 'aria-modal', 'aria-labelledby']) f.removeAttribute(nom);
  ancien.replaceWith(f);
  f.className = `feuille${large ? ' large' : ''}`;
  f.innerHTML = html;
  $('#voile').classList.remove('cache');
  const dialogue = f.querySelector('[aria-modal="true"][role="dialog"]') ?? f;
  f.rendreFocus = origine;
  const titre = dialogue.querySelector('h3, h2, h1');
  if (dialogue === f) {
    f.setAttribute('role', 'dialog');
    f.setAttribute('aria-modal', 'true');
    if (titre) {
      titre.id ||= 'titre-feuille';
      f.setAttribute('aria-labelledby', titre.id);
    }
  }
  const entree = titre ?? dialogue;
  entree.tabIndex = -1;
  entree.focus({preventScroll: true});
  dialogue.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const choix = [...dialogue.querySelectorAll('button,summary,a[href],input,textarea,select,[tabindex="0"]')]
      .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    const debut = choix[0], fin = choix.at(-1);
    if (!choix.length) return e.preventDefault();
    if (e.shiftKey && (document.activeElement === debut || document.activeElement === entree)) { e.preventDefault(); fin.focus(); }
    else if (!e.shiftKey && document.activeElement === fin) { e.preventDefault(); debut.focus(); }
  });
  return f;
}
function fermerFeuille() {
  const f = $('#feuille');
  // une feuille peut demander à rester : « Me filmer » pendant une prise demande d'abord s'il faut garder ou jeter
  if (feuilleOuverte() && typeof f.avantFermeture === 'function' && f.avantFermeture() === false) return;
  $('#voile').classList.add('cache');
  f.innerHTML = '';
  if (f.rendreFocus?.isConnected) f.rendreFocus.focus({preventScroll:true});
  f.rendreFocus = null;
  f.avantFermeture = null; // le crochet était celui de cette feuille-là
  // une vidéo ou un pack fini pendant qu'une autre fenêtre était ouverte s'affiche maintenant
  if (ui.resultatEnAttente || SQ.enAttente()) setTimeout(montrerResultatEnAttente, 250);
}
$('#voile').addEventListener('pointerdown', (e) => { if (e.target.id === 'voile') fermerFeuille(); });
const feuilleOuverte = () => !$('#voile').classList.contains('cache');
/** Une fenêtre ou un écran posé par-dessus l'éditeur (« Avant de publier », le tutoriel) : les raccourcis du montage attendent. */
// Le tutoriel reste 220 ms dans la page pendant sa sortie, mais il a déjà rendu la main.
const ecranOuvert = () => feuilleOuverte() || !!document.querySelector('.pub-atelier, .tuto:not(.sort), dialog[open]');

// =====================================================================
// Bibliothèque
// =====================================================================
async function afficherBibliotheque(auDemarrage = false) {
  ui.ecran = 'biblio';
  arreterLecture();
  $('#ecran-montage').classList.add('cache');
  const B = $('#ecran-biblio');
  B.classList.remove('cache');
  document.title = 'Dérush';
  natif('teinte', {couleur: '#121214'});
  natif('progression', {p: null});
  let d;
  let esp;
  try { [d, esp] = await Promise.all([api('GET', '/api/bibliotheque'), listeEspaces()]); } catch (e) {
    if (auDemarrage && e.connexionInterrompue) throw e;
    return note(e.message, true);
  }
  // la bannière de l'association (lib/asso.mjs) : lue sur l'ordinateur, sans rien demander à internet
  const don = await api('GET', '/api/asso/banniere').catch(() => null);
  ui.biblio = {d, espaces: esp?.espaces ?? d.espaces ?? []};
  B.innerHTML = `<div class="biblio-interieur">
    <header class="biblio-tete"><img src="/icone.svg" alt=""><div><h1 class="marque">Dérush <small>par</small> <img class="iabai" src="/marque/iabai.png" alt="IABAI"></h1></div>
      <nav class="biblio-navigation" aria-label="Bibliothèque">
        <button class="btn" data-b="vlogs" title="Retrouver les journées de tournage, les idées et les vlogs">${ic('film')}Carnets de vlogs</button>
        <button class="btn" data-b="tableau">${ic('tableau')}Tableau de bord</button>
        <button class="btn" data-b="telephone" title="Piloter le montage en Wi-Fi ou en 5G">${ic('tel-direct')}Téléphone</button>
        <button class="btn" data-b="connexions" title="Connecter une IA ou un service">${ic('prise')}Connexions</button>
        <details class="outils-editeur" id="biblio-menu"><summary class="btn">${ic('reglages')}Menu</summary>
          <div class="outils-liste">
            <button data-b="profil">${ic('profil')}Mon profil</button>
            <button data-b="accueil">${ic('drapeau')}Mise en route</button><button data-b="tutoriel">${ic('aide')}Tutoriel</button>
            <button data-b="japon">${ic('film')}Essayer « Japon en train »</button>
            <button data-b="demonstration">${ic('micro')}Essayer une interview · 28 Mo</button>
            <button data-don="ouvrir">${ic('coeur')}Soutenir l’association</button>
            <button data-b="reglages">${ic('reglages')}Réglages et moteurs</button><button data-b="quitter">${ic('quitter')}Quitter Dérush</button>
          </div></details>
      </nav></header>
    <main>
      <div class="biblio-section"><h2>Mes projets</h2><div class="biblio-actions">
        <button class="btn" data-b="autre">${ic('dossier')}Ouvrir un dossier</button>
        <button class="btn biblio-creer" data-b="nouveau">${ic('plus')}Nouveau projet</button></div></div>
      ${d.projets.length ? `<div class="tri-projets">
        <label>${ic('loupe')}<input type="search" id="recherche-projets" aria-label="Rechercher un projet, une vidéo, un client ou une série" placeholder="Projet, vidéo, client ou série…" autocomplete="off"></label>
        <select id="etat-projets" aria-label="Filtrer les projets"><option value="tous">Tous les projets</option>
          <option value="rushes">Avec rushes vidéo</option><option value="montes">Avec montage</option><option value="prises">Avec voix reçues</option><option value="livres">Avec vidéos terminées</option></select>
        <select id="ordre-projets" aria-label="Trier les projets"><option value="recent">Plus récents</option><option value="titre">Nom de A à Z</option><option value="ancien">Plus anciens</option></select>
        <span id="nombre-projets" role="status"></span>
        <div class="bi-disposition" role="group" aria-label="Présentation des projets">
          <button data-b="disposition" data-mode="grille" aria-label="Afficher en grille" title="Grille">${ic('grille')}</button>
          <button data-b="disposition" data-mode="liste" aria-label="Afficher en liste" title="Liste">${ic('texte')}</button>
        </div>
      </div>` : ''}
      <div id="biblio-projets"></div>
    </main>
    ${d.projets.length < 3 ? `<details class="biblio-guide"><summary>Les premiers gestes du montage</summary>${guideGestes()}</details>` : ''}
    ${ASSO.htmlBanniere(don)}
    <div class="biblio-pied">${ic('dossier')}<details class="biblio-chemin"><summary>Où sont mes projets ?</summary><b title="${esc(d.racine)}">${esc(cheminCourt(d.racine))}</b></details><span class="espace"></span><span>Dérush ${VERSION} · Bêta</span></div>
    ${ASSO.htmlPied()}
  </div>`;
  if (!B.dataset.asso) { B.dataset.asso = '1'; ASSO.ecouter(B); }
  $('#recherche-projets')?.addEventListener('input', rendreProjetsBiblio);
  $('#ordre-projets')?.addEventListener('change', rendreProjetsBiblio);
  $('#etat-projets')?.addEventListener('change', rendreProjetsBiblio);
  rendreProjetsBiblio();
  // À la première ouverture, le tutoriel précède le choix des services.
  if (!SRV.reglages?.tuto_vu && !ui.tutoMontre) return tutoriel(true);
  proposerConnexions();
}
/** Un chemin lisible : sans le dossier personnel, et le milieu d'un très long chemin replié (le chemin entier reste en infobulle). */
function cheminCourt(chemin) {
  const c = String(chemin ?? '').replace(/^\/Users\/[^/]+|^\/home\/[^/]+|^[A-Za-z]:\\Users\\[^\\]+/, '~');
  if (c.length <= 64) return c;
  const s = c.includes('\\') ? '\\' : '/';
  const parts = c.split(s);
  return parts.length > 4 ? [parts[0], parts[1], '…', ...parts.slice(-2)].join(s) : `${c.slice(0, 30)}…${c.slice(-30)}`;
}
/** Un montage manuel est un choix durable. La mise en route reste disponible depuis le menu. */
const peutAccueillir = () => ui.ecran === 'biblio' && !ecranOuvert();
async function proposerConnexions() {
  if (ui.cxMontree || ui.chargeAccueil || SRV.reglages?.accueil_vu || !peutAccueillir()) return;
  ui.chargeAccueil = true;
  try { if (await CR.accueil({premiere: true})) ui.cxMontree = true; }
  finally { ui.chargeAccueil = false; }
}

// ——— Les espaces : pour qui est un projet (Moi, un client, Personne). Le détail est dans public/espaces.js ———
/** La liste des espaces (gardée par espaces.js), ou null si elle ne se lit pas : l'affichage ne casse jamais. */
const listeEspaces = () => Promise.resolve().then(() => ESP.liste()).catch(() => null);
/** Relit la liste (après un changement : un client créé, un projet déplacé, une série de plus). */
async function rechargerEspaces() {
  try { await ESP.recharger(); } catch { /* relue au prochain affichage */ }
  return listeEspaces();
}
/** L'espace d'un id dans une liste. Un projet d'avant les espaces est à « Moi » ; un client retiré passe à « Personne » (comme le serveur). */
function espaceDe(liste, id) {
  const k = id || 'moi';
  const l = liste ?? [];
  return l.find((e) => e.id === k)
    ?? (k === 'moi' ? {id: 'moi', nom: 'Moi', type: 'moi'} : l.find((e) => e.id === 'neutre') ?? {id: 'neutre', nom: 'Personne', type: 'neutre'});
}
/** La couleur d'un espace : celle de sa marque, sinon la sienne (espaces.js). */
function couleurEspace(e) {
  try { return ESP.couleurDe(e) || 'var(--bleu)'; } catch { return e?.type === 'neutre' ? 'var(--dim-2)' : 'var(--bleu)'; }
}
/** Ce que change un espace, dit en une phrase (après un changement). */
function phraseEspace(e, quoi = 'Ce projet') {
  if (e.type === 'neutre') return `${quoi} n’est pour personne : l’IA fera un montage neutre, rien ne sera appris.`;
  if (e.type === 'client') return `${quoi} est maintenant pour ${e.nom} : l’IA suivra sa marque et son carnet, pas les tiens.`;
  return `${quoi} est maintenant pour toi : l’IA suivra ton style, ton carnet et tes chiffres.`;
}
/** Le filtre de la bibliothèque : « tous », ou l'id d'un espace qui a des projets. */
function filtreBiblio() {
  const b = ui.biblio;
  if (!b) return 'tous';
  const ids = new Set(b.d.projets.map((p) => espaceDe(b.espaces, p.espace).id));
  const f = prefs.lire('biblio.espace', 'tous');
  return ids.size > 1 && ids.has(f) ? f : 'tous';
}
/** Les projets de la bibliothèque : une rangée de filtres par espace (s'il y en a plusieurs), puis les cartes. */
function rendreProjetsBiblio() {
  const zone = $('#biblio-projets');
  const b = ui.biblio;
  if (!zone || !b) return;
  const {d, espaces} = b;
  const format = (k) => FORMATS[k]?.ratio ?? '';
  const de = (p) => espaceDe(espaces, p.espace);
  const ids = new Set(d.projets.map((p) => de(p).id));
  const types = ['moi', 'client', 'neutre'];
  const ordre = [...espaces].filter((e) => ids.has(e.id)).sort((x, y) => types.indexOf(x.type) - types.indexOf(y.type));
  const filtre = filtreBiblio();
  const normaliser = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const mots = normaliser($('#recherche-projets')?.value ?? '').trim().split(/\s+/).filter(Boolean);
  const etat = $('#etat-projets')?.value ?? 'tous';
  const liste = prefs.lire('biblio.disposition') === 'liste';
  for (const bouton of document.querySelectorAll('.bi-disposition [data-mode]')) {
    bouton.setAttribute('aria-pressed',String((bouton.dataset.mode==='liste')===liste));
  }
  const projets = d.projets.filter((p) => {
    if (filtre !== 'tous' && de(p).id !== filtre) return false;
    if (etat!=='tous' && !({rushes:p.videos_sources, montes:p.plans||p.duree, prises:p.prises_recues, livres:p.livraisons})[etat]) return false;
    if (!mots.length) return true;
    const texte = normaliser([p.titre, p.sequence_ouverte, de(p).nom, p.serie?.nom ?? p.serie].join(' '));
    return mots.every((mot) => texte.includes(mot));
  });
  const tri = $('#ordre-projets')?.value;
  if (tri === 'titre') projets.sort((a, b) => String(a.titre).localeCompare(String(b.titre), 'fr', {numeric: true}));
  if (tri === 'ancien') projets.reverse();
  const nombre = $('#nombre-projets');
  if (nombre) nombre.textContent = `${projets.length} projet${projets.length > 1 ? 's' : ''}${projets.length < d.projets.length ? ` sur ${d.projets.length}` : ''}`;
  const filtres = ordre.length > 1 ? `<div class="biblio-filtres" role="group" aria-label="Filtrer par espace">
      <button class="biblio-filtre${filtre === 'tous' ? ' actif' : ''}" data-b="filtre" data-filtre="tous" aria-pressed="${filtre === 'tous'}">${ic('grille')}<span>Tous</span><small>${d.projets.length}</small></button>
      ${ordre.map((e) => `<button class="biblio-filtre${filtre === e.id ? ' actif' : ''}" data-b="filtre" data-filtre="${esc(e.id)}" aria-pressed="${filtre === e.id}" style="--c:${esc(couleurEspace(e))}"><i></i><span>${esc(e.nom)}</span><small>${d.projets.filter((p) => de(p).id === e.id).length}</small></button>`).join('')}
    </div>` : '';
  zone.innerHTML = `${filtres}${projets.length ? '' : d.projets.length
    ? `<div class="biblio-vide"><b>Aucun projet trouvé</b><p>Essaie un autre nom ou change de filtre.</p><button class="btn" data-b="effacer-recherche">Effacer la recherche</button></div>`
    : `<div class="biblio-vide premier-projet">
        <img src="/marque/japon-en-train.webp" alt="" width="380" height="214">
        <div><b>Ton premier montage</b>
          <p>Crée un projet avec tes vidéos ou commence avec « Japon en train ». Tu peux recouper les cinq plans, ajuster la musique et écouter les bruits du voyage.</p>
          <div class="essais-biblio">
            <button class="btn claude" data-b="japon">${ic('lire', 'plein')}Essayer « Japon en train »</button>
            <button class="btn lien" data-b="demonstration">Interview · 28 Mo</button>
          </div>
          <small>Exemple inclus · 16 secondes · Sans compte</small>
        </div>
      </div>`}
    <div class="grille-projets${liste?' bi-liste':''}">
      ${projets.map((p,i) => {
        const e = de(p);
        const serie = typeof p.serie === 'string' ? p.serie : p.serie?.nom;
        const recent = i===0 && !liste && !mots.length && tri==='recent' && etat==='tous';
        const detail = [p.videos_sources ? `${p.videos_sources} rush${p.videos_sources>1?'es':''} vidéo` : null,
          p.avec_paroles ? `${p.avec_paroles} avec paroles` : null, p.voix_posees ? `${p.voix_posees} voix en place` : p.prises_recues ? `${p.prises_recues} voix reçue${p.prises_recues>1?'s':''}` : null].filter(Boolean).join(' · ');
        return `<div class="projet${recent?' bi-recent':''}" data-dossier="${esc(p.dossier)}">
        <button type="button" class="affiche" aria-label="Ouvrir ${esc(p.titre)}"${p.affiche ? ` style="background-image:url('/affiche?dossier=${encodeURIComponent(p.dossier).replaceAll("'", '%27')}&j=${JETON}')"` : ''}>
          ${p.affiche ? '' : `<span class="monogramme" aria-hidden="true">${esc(Array.from(String(p.titre)).slice(0, 2).join('').toUpperCase())}</span>`}
          <span class="projet-format">${format(p.format)}${p.duree ? ` · ${dureeLisible(p.duree)}` : ''}</span>
        </button>
        <div class="infos">${recent?`<span class="bi-dernier">Dernier projet modifié · ${ilYa(p.modifie_le)}</span>`:''}
          <b title="${esc(p.titre)}">${esc(p.titre)}</b>
          <span class="bi-detail">${Number(p.videos) > 1 ? `${Number(p.videos)} séquences${p.sequence_ouverte?' · '+esc(p.sequence_ouverte):''}` : p.plans ? `${p.plans} plan${p.plans > 1 ? 's' : ''}` : p.rushes ? `${p.rushes} média${p.rushes>1?'s':''}` : 'Projet vide'}${recent?'':' · '+ilYa(p.modifie_le)}</span>
          ${detail && recent ? `<span class="bi-detail">${esc(detail)}</span>`:''}
          <div class="projet-pour"><button class="pastille-espace${e.type === 'neutre' ? ' neutre' : ''}" data-b="pour-qui" style="--c:${esc(couleurEspace(e))}" title="Pour qui est ce projet ? Un clic pour changer"><i></i><span>${esc(e.nom)}</span></button>${serie ? `<small class="projet-serie" title="Épisode de la série « ${esc(serie)} »">${ic('calques')}<span>${esc(serie)}</span></small>` : ''}</div></div>
        <div class="bi-gestes">
          ${recent ? `<button class="btn principal" data-b="reprendre">${ic('lire','plein')}${p.duree?'Reprendre le montage':'Ouvrir le projet'}</button>
            <div class="bi-raccourcis">${p.videos_sources ? `<button data-b="derusher">${ic('ciseaux')}Dérusher</button>` : ''}
            <button data-b="voix">${ic('micro')}Studio voix</button></div>`:''}
          ${p.livraisons ? `<button class="biblio-livraisons" data-b="livraisons">${ic('lire')}${p.livraisons===1?'Voir la vidéo terminée':`Voir les ${p.livraisons} vidéos terminées`}</button>` : ''}
        </div>
        <div class="menu-projet"><button data-b="pour-qui" title="Changer pour qui est ce projet (Moi, un client, Personne)">Pour qui ?</button><button data-b="finder" title="Afficher le dossier du projet">Dossier</button><button data-b="corbeille" title="Mettre à la corbeille">Corbeille</button></div>
      </div>`;
      }).join('')}
    </div>`;
}
async function afficherCarnetsVlogs() {
  if(!SRV.carnets_vlogs){note('Les carnets seront disponibles au prochain lancement de Dérush, après ton travail en cours.');return;}
  try {
    const {ouvrirCarnetsVlogs}=await import('./vlogs.js');
    const espaces=(await api('GET','/api/bibliotheque')).espaces;
    const espace=P?.espace || (filtreBiblio()==='tous'?'moi':filtreBiblio());
    await ouvrirCarnetsVlogs({api,espaces,espace,
      choisirNatif:NATIF?async()=>(await demanderNatif('choisir',{dossiers:true,invite:'Choisis le dossier de tournage.'}))[0]:null,
      extrait:(id,cle,plan,type)=>'/vlog-extrait/'+id+'/'+cle+'/'+plan+'.'+type+'?j='+encodeURIComponent(JETON),
      film:(id,idee,revision)=>'/vlog-film/'+id+'/'+idee+'/'+revision+'?j='+encodeURIComponent(JETON),
      majBibliotheque:async()=>{
        if(ui.ecran!=='biblio')return;
        await afficherBibliotheque();
        if(ui.ecran==='biblio' && document.activeElement===document.body) $('[data-b="vlogs"]')?.focus({preventScroll:true});
      }});
  } catch(e){note(e.message,true);}
}
/** Change l'espace d'un projet depuis sa carte, sans l'ouvrir. */
async function changerEspaceCarte(dossier) {
  const p = ui.biblio?.d.projets.find((x) => x.dossier === dossier);
  const actuel = espaceDe(ui.biblio?.espaces, p?.espace).id;
  let id = null;
  try { id = await ESP.choisirEspace({actuel, titre: 'Pour qui est ce projet ?'}); } catch (err) { return note(err.message, true); }
  if (!id || id === actuel) return;
  try {
    await api('POST', '/api/projets/espace', {dossier, espace: id});
    const [d, esp] = await Promise.all([api('GET', '/api/bibliotheque'), rechargerEspaces()]);
    ui.biblio = {d, espaces: esp?.espaces ?? d.espaces ?? []};
    if (ui.ecran === 'biblio') rendreProjetsBiblio();
    note(phraseEspace(espaceDe(ui.biblio.espaces, id), p ? `« ${p.titre} »` : 'Ce projet'));
  } catch (err) { note(err.message, true); }
}
$('#ecran-biblio').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-b]')?.dataset.b;
  const menu = e.target.closest('#biblio-menu');
  if (menu && (b || e.target.closest('[data-don]'))) {
    menu.open = false;
    menu.querySelector('summary').focus({preventScroll:true});
  }
  if (b === 'demonstration' || b === 'japon') {
    const japon = b === 'japon';
    const boutons = document.querySelectorAll('[data-b="japon"], [data-b="demonstration"]');
    for (const bouton of boutons) bouton.disabled = true;
    note(japon ? 'Préparation de ta copie de « Japon en train »…' : 'Préparation de ta copie de l’interview…');
    try {
      await api('POST', '/api/demonstration', {exemple: japon ? 'japon' : 'interview'});
      await demarrerEditeur();
      note(japon ? 'Appuie sur Espace pour lire les 16 secondes de ton montage.' : 'Deux extraits et un montage de douze secondes sont prêts.');
    } catch (err) { note(err.message, true); }
    finally { for (const bouton of boutons) bouton.disabled = false; }
    return;
  }
  const carte = e.target.closest('.projet');
  if (b === 'disposition') {
    prefs.ecrire('biblio.disposition', e.target.closest('[data-mode]').dataset.mode);
    rendreProjetsBiblio(); return;
  }
  if (carte && (b==='derusher'||b==='voix')) {
    if(await ouvrirProjet(carte.dataset.dossier)) {
      if(b==='derusher') await preparerCoupe();
      else VO.clic('vo-studio');
    }
    return;
  }
  if (b === 'livraisons' && carte) {
    if (await ouvrirProjet(carte.dataset.dossier)) await PUB.ouvrir(null, 'analyse');
    return;
  }
  if (b === 'nouveau') { const f = filtreBiblio(); return feuilleNouveauProjet(f === 'tous' ? {} : {espace: f}); }
  if (b === 'tableau') { const f = filtreBiblio(); return TB.ouvrir({espace: f === 'tous' ? null : f}); }
  if (b === 'effacer-recherche') {
    const champ = $('#recherche-projets');
    champ.value = '';
    $('#etat-projets').value = 'tous';
    rendreProjetsBiblio();
    return champ.focus();
  }
  if (b === 'filtre') {
    prefs.ecrire('biblio.espace', e.target.closest('[data-filtre]').dataset.filtre);
    rendreProjetsBiblio();
    $('#biblio-projets [aria-pressed="true"]')?.focus({preventScroll:true});
    return;
  }
  if (carte && b === 'pour-qui') return changerEspaceCarte(carte.dataset.dossier);
  if (b === 'connexions') return feuilleConnexions();
  if (b === 'telephone') return TEL.ouvrir();
  if (b === 'vlogs') return afficherCarnetsVlogs();
  if (b === 'profil') return CR.ouvrir();
  if (b === 'accueil') return CR.accueil();
  if (b === 'reglages') return feuilleReglages();
  if (b === 'tutoriel') return tutoriel();
  if (b === 'quitter') return quitter();
  if (b === 'autre') {
    if (!NATIF) return feuilleParcourir({dossiers: true});
    const [dossier] = await demanderNatif('choisir', {dossiers: true, invite: 'Choisis le dossier d’un projet Dérush (ou un dossier vide pour en créer un).'}).catch(() => []);
    if (!dossier) return null;
    const d = await api('GET', `/api/parcourir?dossier=${encodeURIComponent(dossier)}`).catch(() => null);
    if (d && !d.projet && dossierTropLarge(d)) return note(MOT_DOSSIER_TROP_LARGE, true);
    return ouvrirProjet(dossier);
  }
  if (carte && b === 'corbeille') {
    if (!confirm('Mettre ce projet à la corbeille ? Tes rushes d’origine ne sont pas touchés.')) return;
    try { await api('POST', '/api/projets/corbeille', {dossier: carte.dataset.dossier}); note('Projet mis à la corbeille.'); afficherBibliotheque(); } catch (err) { note(err.message, true); }
    return;
  }
  if (carte && b === 'finder') return api('POST', '/api/ouvrir', {chemin: carte.dataset.dossier}).catch((err) => note(err.message, true));
  if (carte) ouvrirProjet(carte.dataset.dossier);
});
/**
 * Un dossier dont on ne fait pas un projet : le dossier personnel, le Bureau, les Documents, les Vidéos, les
 * Téléchargements (Dérush écrirait son projet au milieu de tout), ou la racine d'un disque. `d` : la réponse de /api/parcourir.
 */
const dossierTropLarge = (d) => !d.parent || (d.raccourcis ?? []).some((r) => r.nom !== 'Projet' && r.chemin === d.dossier);
const MOT_DOSSIER_TROP_LARGE = 'Choisis un dossier à l’intérieur, ou un dossier vide : Dérush ne fait pas un projet de ton Bureau, de tes Documents ou de ton dossier personnel.';
async function ouvrirProjet(dossier) {
  try {
    // un projet déjà ouvert cède la place : ses dernières retouches sont enregistrées d'abord
    if (!await enregistrerAvantDeFermer()) return false;
    await api('POST', '/api/projets/ouvrir', {dossier});
    await demarrerEditeur();
    return SRV.mode === 'projet' && SRV.racine === dossier;
  } catch (e) { note(e.message, true); return false; }
}
function tuilesFormat(actif, avecAuto = false) {
  return `<div class="formats" role="group" aria-label="Format de la vidéo">${avecAuto ? `<button type="button" class="format${actif === 'auto' ? ' actif' : ''}" data-format="auto" aria-pressed="${actif === 'auto'}"><i class="forme auto"></i><b>Auto</b><span>Comme ta vidéo</span></button>` : ''}${Object.entries(FORMATS).map(([k, f]) => {
    const h = 54;
    const w = Math.round((h * f.largeur) / f.hauteur);
    return `<button type="button" class="format${k === actif ? ' actif' : ''}" data-format="${k}" aria-pressed="${k === actif}"><i class="forme" style="width:${Math.min(w, 96)}px;height:${w > 96 ? Math.round(96 * f.hauteur / f.largeur) : h}px"></i><b>${f.ratio}</b><span>${esc(f.nom.replace(/^.*?\(|\)$/g, '').replace(/^(Vertical|Horizontal|Carré|Portrait) /, ''))}</span></button>`;
  }).join('')}</div>`;
}
function indiquerChoix(boutons, actif) {
  for (const b of boutons) {
    b.classList.toggle('actif', b === actif);
    b.setAttribute('aria-pressed', String(b === actif));
  }
}
/** Le dessin de chaque mode de création (voir MODES dans commun.mjs). */
const DESSINS_MODE = {montage: 'claude', longue: 'rushes', motion: 'motion', extraits: 'extraits', voix: 'voix', son: 'son'};
const TITRES_MODE = {montage: 'Nouveau montage', longue: 'Mon film YouTube', motion: 'Nouvelle animation', extraits: 'Mes extraits', voix: 'Ma voix off', son: 'Nouveau clip'};
const modeProjet = () => (Object.hasOwn(MODES,P?.mode) ? P.mode : 'montage');
/**
 * La feuille « Nouveau projet ». Toujours appelable sans rien (bibliothèque, menu Fichier) ; le tableau de bord peut
 * la préremplir : `espace` (pour qui), `serie` ({id, nom} : un épisode « comme d'habitude »), `titre` (une idée de sujet).
 */
async function feuilleNouveauProjet({espace: voulu = null, serie: serieVoulue = null, titre = null} = {}) {
  // une idée de sujet du tableau de bord (un titre vide ne compte pas)
  const titreVoulu = String(titre ?? '').trim() || null;
  let format = 'auto';
  let genre = 'trend';
  let mode = 'montage';
  let formatCourt = 'auto', formatLong = 'horizontal';
  const esp = await listeEspaces();
  const connu = (id) => !esp || esp.espaces.some((x) => x.id === id);
  // pour qui : celui demandé, sinon celui du projet ouvert, sinon le dernier choisi
  let espace = [voulu, P?.espace, esp?.dernier, 'moi'].find((id) => id && connu(id)) ?? 'moi';
  // « comme d'habitude » : un épisode d'une série de cet espace (le serveur reprend ses réglages)
  let serie = serieVoulue?.id ? {id: String(serieVoulue.id), nom: String(serieVoulue.nom ?? '')} : null;
  let series = [];
  // le nom proposé suit le mode (ou la série) tant qu'on ne l'a pas écrit soi-même
  const proposes = new Set(Object.values(TITRES_MODE));
  const descriptions = {
    montage: 'Assemble tes rushes toi-même ou demande un premier montage à ton IA.',
    longue: 'YouTube · Du script au film complet, avec chapitres, extraits crédités et description.',
    motion: 'Décris ton animation et joins ton logo si tu veux. Tu peux commencer sans vidéo.',
    extraits: 'Transforme une vidéo longue ou un podcast en plusieurs clips courts.',
    voix: 'Enregistre ou importe ta voix, puis cale les images sur ton récit.',
    son: 'Crée des images au rythme d’une musique ou d’une piste audio.',
  };
  const f = feuille(`<h3>Nouveau projet</h3>
    <label class="champ"><span>Nom du projet</span><input id="np-titre" value="${esc(titreVoulu ?? TITRES_MODE[mode])}"></label>
    <div class="champ np-pour-qui"><span>Pour qui ?</span><div class="np-espace" id="np-espace"></div></div>
    <div class="np-series" id="np-series"></div>
    <div class="np-reglable champ" id="np-modes"><span>Que veux-tu créer ?</span>
      <div class="modes">${Object.entries(MODES).map(([k, v]) => `<button class="mode-carte${k === mode ? ' actif' : ''}" data-mode="${k}" aria-pressed="${k === mode}" title="${esc(descriptions[k])}">${ill(DESSINS_MODE[k])}<b>${esc(v.nom)}</b></button>`).join('')}</div>
      <small id="np-description" aria-live="polite">${esc(descriptions[mode])}</small></div>
    <div class="np-reglable" id="np-suite">
      <label class="champ" id="np-genre"><span>Genre de vidéo</span><select>${Object.entries(TYPES_VIDEO).map(([k, v]) => `<option value="${k}"${k === genre ? ' selected' : ''}>${esc(v.nom)} · ${esc(v.description)}</option>`).join('')}</select></label>
      <div class="deux cache" id="np-longue">
        <label class="champ"><span>Genre du film</span><select id="np-genre-long">${Object.entries(GENRES_LONGS).map(([k,v])=>option(k,v,k==='vlog')).join('')}</select></label>
        <label class="champ"><span>Durée visée · facultatif</span><input id="np-duree-longue" maxlength="60" placeholder="12 min, 1 h 20…"></label>
      </div>
      <div class="champ"><span>Format de sortie</span>${tuilesFormat(format, true)}</div>
    </div>
    <div class="pied"><button class="btn" data-f="annuler">Annuler</button><button class="btn principal" data-f="creer">Créer le projet</button></div>`, true);
  f.classList.add('creation');
  $('#np-genre select', f).addEventListener('change', (e) => { genre = e.target.value; });
  const champ = $('#np-titre', f);
  const suitLeNom = () => proposes.has(champ.value.trim());
  // les séries de l'espace choisi, en puces ; en choisir une grise les réglages (le serveur prend ceux de la série)
  const rendreSeries = () => {
    const z = $('#np-series', f);
    if (!z) return;
    z.innerHTML = series.length ? `<div class="champ"><span>Comme d’habitude</span><div class="ia-idees np-idees">${series.map((s) => `<button class="${serie?.id === s.id ? 'actif' : ''}" data-serie="${esc(s.id)}" title="${esc(`Reprend le montage modèle${s.depuis?.projet ? ` de « ${s.depuis.projet} »` : ''} : accroche, habillage, musique, rythme.${s.episodes ? ` ${s.episodes} épisode${s.episodes > 1 ? 's' : ''} déjà fait${s.episodes > 1 ? 's' : ''}.` : ''}`)}">${ic(serie?.id === s.id ? 'coche' : 'calques')}Épisode de ${esc(s.nom)}</button>`).join('')}</div>
      ${serie ? `<p class="np-repris">${ic('calques')}<span><b>Réglages repris de la série « ${esc(serie.nom)} »</b> : mode, format, genre et style. Seul le contenu change. Touche la puce encore une fois pour régler toi-même.</span></p>` : ''}</div>` : '';
    for (const z of $$('#np-modes, #np-suite', f)) {
      z.inert = !!serie;
      z.classList.toggle('cache', !!serie);
    }
  };
  const choisirSerie = (s) => {
    serie = s ? {id: s.id, nom: s.nom} : null;
    if (s) {
      const t = `${s.nom} — épisode ${(s.episodes ?? 0) + 1}`;
      if (suitLeNom()) champ.value = t;
      proposes.add(t);
    } else if (suitLeNom()) champ.value = TITRES_MODE[mode];
    rendreSeries();
  };
  let tour = 0;
  const chargerSeries = async () => {
    const n = ++tour;
    let liste = [];
    if (espace !== 'neutre') { try { ({series: liste} = await api('GET', `/api/espaces/${encodeURIComponent(espace)}/series`)); } catch { liste = []; } }
    if (n !== tour || !f.isConnected || !$('#np-series', f)) return;
    series = liste ?? [];
    // une série d'un autre espace ne suit pas : on revient aux réglages à la main
    const s = serie && series.find((x) => x.id === serie.id);
    if (serie || s) choisirSerie(s ?? null); else rendreSeries();
  };
  // « Pour qui ? » : Moi, chaque client, Personne (dessiné par espaces.js dans la feuille)
  let choix = null;
  try {
    choix = ESP.champPourQui($('#np-espace', f), {valeur: espace, surChange: (id) => { if (id && id !== espace) { espace = id; chargerSeries(); } }});
  } catch (err) { console.warn('Pour qui ?', err); }
  chargerSeries();
  champ.select();
  f.addEventListener('click', async (e) => {
    // le choix « Pour qui ? » se gère dans espaces.js
    if (e.target.closest('#np-espace')) return;
    const sb = e.target.closest('[data-serie]');
    if (sb) return choisirSerie(serie?.id === sb.dataset.serie ? null : series.find((x) => x.id === sb.dataset.serie) ?? null);
    // une série choisie : ses réglages font foi
    if (serie && e.target.closest('#np-modes, #np-suite')) return;
    const t = e.target.closest('[data-format]');
    if (t) { format = t.dataset.format; if (mode === 'longue') formatLong=format; else formatCourt=format; indiquerChoix($$('.format', f), t); }
    const m = e.target.closest('[data-mode]');
    if (m) {
      // le nom proposé suit le mode, tant qu'on ne l'a pas écrit soi-même
      if (suitLeNom()) champ.value = TITRES_MODE[m.dataset.mode];
      mode = m.dataset.mode;
      format = mode === 'longue' ? formatLong : formatCourt;
      indiquerChoix($$('.format', f), $('[data-format="'+format+'"]', f));
      $('#np-longue', f).classList.toggle('cache', mode !== 'longue');
      indiquerChoix($$('.mode-carte', f), m);
      $('#np-description', f).textContent = descriptions[mode];
      $('[data-format="auto"] span', f).textContent = mode === 'motion' ? 'Vertical 9:16' : 'Comme ta vidéo';
      // le genre de vidéo ne sert qu'avec de la vidéo à monter
      $('#np-genre', f).classList.toggle('cache', ['motion','son','longue'].includes(mode));
    }
    const bouton = e.target.closest('[data-f]');
    const a = bouton?.dataset.f;
    if (a === 'annuler') fermerFeuille();
    if (a === 'creer') {
      bouton.disabled = true;
      let pourQui = espace;
      try { pourQui = choix?.valeur?.() || espace; } catch { /* le dernier choix connu */ }
      try {
        // un projet ouvert derrière cette feuille cède la place : ses dernières retouches sont enregistrées d'abord
        if (!await enregistrerAvantDeFermer()) { bouton.disabled = false; return; }
        const r = await api('POST', '/api/projets', {titre: champ.value.trim() || serie?.nom || TITRES_MODE[mode], espace: pourQui, serie: serie ? {id: serie.id} : null});
        // un épisode d'une série : le serveur a déjà posé ses réglages (mode, format, brief, style) ; on n'y touche pas
        if (!r.serie) {
          const reglages=departMontage(LOOKS,{mode,genre,format,genre_long:$('#np-genre-long',f).value,duree_visee:$('#np-duree-longue',f).value});
          await api('PUT', '/api/projet', {projet_attendu: cleProjetFenetre(r.racine), ...reglages});
        }
        prefs.ecrire('espace.dernier', r.espace ?? pourQui);
        // le dernier espace choisi et le nombre d'épisodes ont changé
        rechargerEspaces();
        fermerFeuille();
        await demarrerEditeur();
        if (modeProjet() === 'motion') montrerClaude(true); else if (modeProjet() === 'longue') await realisation('longue'); else feuilleImporter();
        if (r.serie) note(`Épisode de « ${r.serie.nom} » : ton IA garde l’habillage et le rythme de la série. Ajoute ta matière.`);
      } catch (err) { note(err.message, true); bouton.disabled = false; }
    }
  });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.querySelector('[data-f="creer"]').click(); });
}
/**
 * Une IA change de projet (12.2, le montage à distance) : ce que fait le bouton Bibliothèque (enregistrer, fermer), sans
 * afficher la bibliothèque. Une feuille ouverte se ferme ; une prise au micro ou à la caméra, elle, n'est jamais coupée.
 */
async function quitterProjetPourIA() {
  if (ENR.actif()) throw new Error('Un enregistrement (micro ou caméra) est ouvert dans Dérush : la personne doit l’arrêter d’abord.');
  if (feuilleOuverte()) fermerFeuille();
  if (feuilleOuverte()) throw new Error('Une fenêtre de Dérush demande une réponse à la personne : elle doit la fermer d’abord.');
  if (!P) return;
  // la lecture d'abord : sa boucle tourne à chaque image et lirait un projet qui n'est plus là
  arreterLecture();
  // un projet qui ne s'enregistre pas reste ouvert : le fermer perdrait ses dernières retouches sans que personne le
  // sache. L'IA peut les annuler (historique) ou libérer le passage protégé (proteger_passage), puis recommencer.
  if (!await sauver(true)) throw new Error(`Le projet ouvert n’a pas pu être enregistré : il reste ouvert. ${nonEnregistre?.message ?? ''}`.trim());
  await api('POST', '/api/projets/fermer').catch(() => {});
  P = null;
  VO.oublier();
}
async function creerProjetPourIA({titre,espace=null,mode,format,genre,genre_long,duree_visee}) {
  await quitterProjetPourIA();
  const r=await api('POST','/api/projets',{titre:titre||TITRES_MODE.montage,espace,serie:null});
  const reglages=departMontage(LOOKS,{mode:mode==='longue'?'longue':'montage',format,genre,genre_long,duree_visee});
  await api('PUT','/api/projet',{projet_attendu:cleProjetFenetre(r.racine),...reglages});
  prefs.ecrire('espace.dernier',r.espace??espace);
  rechargerEspaces();
  await demarrerEditeur();
  return {racine:r.racine,espace:r.espace};
}
async function quitter() {
  if (NATIF) return natif('quitter');
  // le serveur sait tout ce qui travaille (l'IA qui monte, un rendu, les tâches en attente, une analyse, une prise),
  // même ce qui continue depuis un autre projet ou la bibliothèque : on lui demande, comme la fenêtre du Mac
  let occupe = !!(SRV.file?.en_cours || SRV.file?.attente?.length || ui.claude?.en_cours);
  try { occupe = !!(await fetch('/api/ping').then((r) => r.json())).occupe; } catch { /* serveur arrêté : on garde ce qu'on sait */ }
  if (occupe && !confirm('Dérush travaille encore (ton IA qui monte, un rendu…). Quitter maintenant arrête ce travail. Quitter quand même ?')) return;
  if (!await enregistrerAvantDeFermer('Quitter Dérush quand même ?')) return;
  await api('POST', '/api/quitter').catch(() => {});
  document.body.innerHTML = '<div style="height:100%;display:grid;place-items:center;color:#a1a1a8;font:15px -apple-system,system-ui">Dérush est fermé. Tu peux fermer cette fenêtre.</div>';
  setTimeout(() => window.close(), 400);
}

// =====================================================================
// Éditeur
// =====================================================================
async function demarrerEditeur() {
  // une analyse des médias en cours (lancée avant un rechargement, ou dans un autre projet ouvert avant) : sa bande revient
  setTimeout(() => suivreAnalyse(), 800);
  const e = await api('GET', '/api/etat');
  SRV = e;
  $('#b-recherche kbd').textContent=e.systeme==='mac'?'⌘ K':'Ctrl K';
  ui.brouillonsVideos=new Map();
  // la disposition de l'éditeur réglée la dernière fois (colonnes, timeline)
  ui.dispo = e.reglages?.disposition ?? {};
  poserPoignees();
  appliquerDispo();
  completerMoteurs();
  if (e.mode !== 'projet') return afficherBibliotheque();
  P = e.projet;
  P.superpositions ??= [];
  P.marqueurs ??= [];
  P.references ??= [];
  P.style ??= {};
  seq = sequence(P);
  invaliderEtat();
  ui.ecran = 'montage';
  natif('teinte', {couleur: '#1c1c1f'});
  ui.sel = null;
  ui.annuler = [];
  ui.refaire = [];
  nonEnregistre = null;
  ui.src = {id: null, entree: null, sortie: null, vue0: 0, vue1: 1};
  // la sélection multiple et le presse-papiers parlent des plans du projet précédent (ses P1, M1… ne sont pas ceux-ci)
  Object.assign(ui, {multi: new Set(), pressePapiers: null, blocIA: null, reglagesIA: [], claude: null, vue: 'montage', versionVue: null, videoVue: 0, depart: null, brouillon: '', clipsVus: null, clEchanges: null, directAuto: null, studio: null, studioForm: {}, studioType: prefs.lire('studio.type', 'musique'), voix: null, ecoute: null, notes: null, espace: null, espaces: null, driveCarte: null, driveDeja: new Set(), apresDrive: false, tetes: new Map()});
  // les onglets des vidéos du projet (public/sequences.js) : un menu ouvert, un suivi de « Créer toutes les vidéos »
  SQ.oublier();
  // la voix off proposée repart de rien pour ce projet (son état est relu après la conversation, plus bas)
  VO.oublier(P);
  ECOUTE.pause();
  DIRECT.file = [];
  DIRECT.rendu = null;
  for (const id of ['#piste-claude', '#p-creer']) { $(id).dataset.cle = ''; $(id).innerHTML = ''; }
  $('#direct').classList.add('cache');
  $('#direct-img').removeAttribute('src');
  delete $('#direct-img').dataset.src;
  $('#direct-attente').innerHTML = `${ill('bobine')}<b>L’IA prépare</b>Son rendu apparaîtra ici, image par image, dès qu’elle le lancera.`;
  // on change de projet : le lecteur oublie les vidéos, les images et les détourages du précédent
  ui.cleProjet = cleProjetFenetre(e.racine);
  appliquerModeDebutant();
  ui.persistant = null;
  for (const v of [...lecteursMontage(), vRush]) { v.pause(); v.removeAttribute('src'); delete v.dataset.media; v.load(); }
  sonsDessus.clear();
  for (const s of ['#i-fixe', '#i-fixe-m', '#i-dessus']) { $(s).removeAttribute('src'); delete $(s).dataset.src; }
  MASQUES.clear();
  IMAGES_ANIM.clear(); // chaque projet appelle « A1 » sa première animation : celles du projet d'avant ne doivent pas rester
  for (const k of ['ondes', 'mots', 'analyse', 'cadrage', 'sprites', 'attente']) C[k].clear();
  $('#ecran-biblio').classList.add('cache');
  const ed = $('#ecran-montage');
  ed.classList.remove('cache', 'arrive', 'claude-travaille', 'avec-claude');
  if (ed.classList.contains('grand-lecteur')) agrandirLecteur(false);
  void ed.offsetWidth; // l'éditeur arrive en quatre morceaux, à chaque ouverture
  ed.classList.add('arrive');
  clearTimeout(ui.finArrivee);
  ui.finArrivee = setTimeout(() => ed.classList.remove('arrive'), 1100);
  for (const id of ['#claude', '#vide']) { $(id).dataset.cle = ''; $(id).innerHTML = ''; }
  const vc = $('#v-claude');
  vc.pause();
  vc.removeAttribute('src');
  vc.dataset.nom = '';
  vc.classList.add('cache');
  $('#visionneuse').classList.remove('vue-claude');
  $('#vue-switch').classList.add('cache');
  $('#titre-projet').value = P.titre;
  document.title = `${P.titre} — Dérush`;
  // pour qui est ce projet (Moi, un client, Personne) : la pastille de l'en-tête, puis la ligne « Pour : » de la colonne de l'IA
  $('#b-espace').innerHTML = '';
  $('#b-espace').classList.remove('change');
  rendreEspace();
  ui.pps = ppsDepuisZoom(Number($('#zoom').value));
  ui.mode = 'montage';
  ui.modeFixe = false;
  rendreBarre();
  rendreRushes();
  rendrePanneauIA();
  rendreTimeline();
  rendreInspecteur();
  rendreTexte();
  majTaches();
  choisirPanneau('medias');
  // le premier média est chargé en coulisse (pour l'onglet Texte), sans quitter le montage
  if (P.medias.length) chargerRush((P.medias.find((m) => m.transcription) ?? P.medias[0]).id, null, null, false);
  if (seq.duree > 0) toutVoir();
  majScene();
  progAfficher();
  definirMode('montage');
  verifierDetourages();
  chargerRetours();
  // la voix off : l'avis (le micro qui s'allume) se lit après la conversation, qui donne la demande en cours
  chargerClaude().finally(() => VO.charger());
  chargerNotes();
  etatSauvegarde('');
  appliquerFormatAuto();
}
function estUnRush(m) {
  return rushDuProjet(P,m);
}
function etatDesRushes() {
  const videos = P.medias.filter(estUnRush);
  if (!videos.length) return P.medias.length === 1 ? '1 média importé' : `${P.medias.length} médias importés`;
  const duree = videos.reduce((s, m) => s + (Number(m.duree) || 0), 0);
  const avec = videos.filter(m => m.transcription?.mots > 0).length;
  return [`${videos.length} vidéo${videos.length > 1 ? 's' : ''}`, tc(duree, F()).slice(duree >= 3600 ? 0 : 3, 8),
    avec ? `${avec} avec paroles` : 'Aucune parole repérée'].map(t => `<span>${esc(t)}</span>`).join('');
}
function afficherVide() {
  const v = $('#vide');
  if (ui.mode === 'montage' && !seq.segs.length && ui.vue === 'montage') {
    const mode = modeProjet();
    const apercus = P.medias.slice(0, 3);
    const cle = JSON.stringify([mode, P.medias.length, ui.indexRushes, apercus.map((m) => [m.id, m.nom, m.type, m.duree, m.vignettes && cleVignettes(m.vignettes)])]);
    if (v.dataset.cle !== cle) {
      v.dataset.cle = cle;
      const sansMatiere = {
        longue: `<div><p class="guide-titre">Ton film <em>sur YouTube</em></p><p class="guide-sous">Commence par le script ou dépose tes rushes pour travailler par chapitres.</p>
          <div class="guide-actions"><button class="btn principal" data-a="longue">${ic('film')}Préparer mon film</button><button class="btn" data-a="importer">${ic('plus')}Importer</button></div></div>`,
        motion: `<div><p class="guide-titre">Tu décris, <em>ton IA anime</em></p><p class="guide-sous">Pas besoin de vidéo. Dis le sujet, les mots à afficher, la durée et le style.</p>
          <div class="guide">${geste('motion', '01', 'Décris', 'Le sujet, le texte, la durée. Joins ton logo ou ta charte.')}${FLECHE}${geste('claude', '02', 'Elle crée', 'Recherches, plan, animation, son : tu suis en direct.')}${FLECHE}${geste('coupe', '03', 'Tu règles', 'Chaque titre, effet et son apparaît dans la timeline.')}</div>
          <div class="guide-actions"><button class="btn claude" data-a="claude">${ic('etincelle', 'plein')}<span>Décrire mon animation</span></button></div></div>`,
        extraits: `<div><p class="guide-titre">Une longue vidéo, <em>plusieurs clips</em></p><p class="guide-sous">Dépose ta vidéo ou ton podcast en entier : ton IA trouve les meilleurs moments et fait un clip de chacun.</p>
          <div class="guide">${geste('rushes', '01', 'Dépose', 'La vidéo entière, sans rien couper.')}${FLECHE}${geste('extraits', '02', 'Elle choisit', 'Les passages forts, un clip par idée.')}${FLECHE}${geste('claude', '03', 'Tu publies', 'Chaque clip a son titre et ses sous-titres.')}</div>
          <div class="guide-actions"><button class="btn principal" data-a="importer">${ic('plus')}Importer</button></div></div>`,
        voix: `<div><p class="guide-titre">Tu filmes, <em>tu racontes</em></p><p class="guide-sous">Dépose tes vidéos, puis enregistre ta voix pendant qu’elles défilent. Ton IA nettoie la voix, la sous-titre et remonte les images dessus.</p>
          <div class="guide">${geste('rushes', '01', 'Dépose', 'Tes vidéos de voyage, de sortie, de projet.')}${FLECHE}${geste('voix', '02', 'Raconte', 'Enregistre ta voix au micro, ou importe-la.')}${FLECHE}${geste('claude', '03', 'Elle monte dessus', 'Voix propre, sous-titres, images calées sur tes mots.')}</div>
          <div class="guide-actions"><button class="btn principal" data-a="importer">${ic('plus')}Importer</button><button class="btn" data-a="enregistrer">${ic('micro')}Enregistrer ma voix</button></div></div>`,
        son: `<div><p class="guide-titre">Un son, <em>une vidéo</em></p><p class="guide-sous">Dépose ta musique, ta voix ou ton podcast : ton IA crée les images qui vont avec.</p>
          <div class="guide">${geste('son', '01', 'Dépose', 'Le son, tel quel.')}${FLECHE}${geste('motion', '02', 'Elle anime', 'Des images calées sur le rythme ou sur les mots.')}${FLECHE}${geste('claude', '03', 'Tu règles', 'Demande une retouche, un autre style.')}</div>
          <div class="guide-actions"><button class="btn principal" data-a="importer">${ic('plus')}Importer</button></div></div>`,
      }[mode];
      v.innerHTML = !P.medias.length && sansMatiere ? sansMatiere : P.medias.length
        ? `<div class="rushes-apercu de-accueil">
          <h2>Prépare ton montage</h2>
          <div class="de-matiere">${etatDesRushes()}</div>
          <div class="rushes-bande">${apercus.map((m) => {
            const image = m.type === 'image' ? `<img src="${urlMedia(encodeURIComponent(m.id), 'lecture')}" alt="">`
              : m.vignettes ? `<i style="${styleVignette(m, m.duree / 2, 80)}"></i>` : ic(m.type === 'audio' ? 'onde' : 'film');
            return `<button class="rush-apercu" data-voir-rush="${esc(m.id)}" title="${esc('Ouvrir ' + m.nom)}"><span class="rush-image">${image}<span class="rush-lecture" aria-hidden="true">${ic('lire', 'plein')}</span></span><span class="rush-nom">${esc(m.nom)}</span></button>`;
          }).join('')}</div>
          <p>${P.medias.some(estUnRush) ? 'Choisis tes passages ou confie une première version à l’IA.' : 'Décris ton idée ou glisse un média sur la timeline.'}</p>
          <div class="guide-actions">${mode === 'longue' ? '<button class="btn principal" data-a="longue">Préparer mon film</button>' : P.medias.some(estUnRush) ? `<button class="btn principal" data-a="derusher">${ic('ciseaux')}Dérusher mes vidéos</button>` : ''}<button class="btn" data-a="claude">${ic('ia')}Décrire mon montage</button></div></div>`
        : `<div><p class="guide-titre">Trois gestes, <em>une vidéo</em></p><p class="guide-sous">Tu donnes la matière. Ton IA fait le montage.</p>${guideGestes()}
          <div class="guide-actions"><button class="btn principal" data-a="importer">${ic('plus')}Importer</button></div></div>`;
    }
    v.classList.remove('cache');
  } else v.classList.add('cache');
}
$('#vide').addEventListener('click', (e) => {
  const b = e.target.closest('[data-voir-rush]');
  if (b) chargerRush(b.dataset.voirRush);
});

// ——— Sauvegarde et annulation ———
let minuterie = null;
/**
 * Pourquoi le dernier enregistrement a échoué ({message, protection}) ; null quand le montage est enregistré. Tant qu'un
 * passage protégé le refuse (`protection`), revenir en arrière et libérer ce passage restent toujours possibles.
 */
let nonEnregistre = null;
function etatSauvegarde(t, erreur = false, detail = '') {
  const s = $('#sauvegarde');
  s.textContent = t;
  s.title = detail;
  s.classList.toggle('erreur', erreur);
}
/** L'enregistrement a échoué : la raison reste affichée ; un passage protégé dit, une fois, comment en sortir. */
function direNonEnregistre(e) {
  const dejaDit = !!e.protection && nonEnregistre?.protection?.id === e.protection.id;
  nonEnregistre = {message: e.message, protection: e.protection ?? null};
  if (!e.protection) return etatSauvegarde(`Non enregistré : ${e.message}`, true);
  etatSauvegarde('Non enregistré : passage protégé', true, e.message);
  if (!dejaDit) note(`Non enregistré. ${e.message}`, true);
}
/**
 * Le serveur a retiré le lien de chapitres que cette vidéo ne peut pas contenir (elle-même, une vidéo qui la contient) :
 * la timeline fait de même, pour ne pas le renvoyer à chaque enregistrement, et la personne l'apprend.
 */
function oublierChapitres(ids) {
  for (const it of P.montage) if (ids.includes(it.id)) delete it.sequence_liee;
  note('Une vidéo ne peut pas se contenir elle-même comme chapitre : le bloc posé reste, comme une case ordinaire.', true);
}
/**
 * Enregistre le projet ouvert (tout de suite, ou un peu après la dernière retouche). `sauver(true)` rend vrai si la vidéo
 * ouverte est bien enregistrée : un changement de vidéo (public/sequences.js) n'a lieu qu'à cette condition.
 */
function sauver(immediat = false) {
  if (!P) return Promise.resolve(false);
  clearTimeout(minuterie);
  const go = async () => {
    const pour = P; // la vidéo ouverte au départ de l'enregistrement
    try {
      // `sequence` : la vidéo du projet que montre la timeline. Un enregistrement parti juste avant un changement de vidéo
      // n'écrase pas l'autre : le serveur ne pose pas son montage (sequence_ignoree)
      const r = await api('PUT', '/api/projet', {correction_manuelle:true, titre: P.titre, langue: P.langue, brief: P.brief, sortie: P.sortie, export: P.export, montage: P.montage, superpositions: P.superpositions, indications: P.indications, marqueurs: P.marqueurs ?? [], compteurs: P.compteurs, style: P.style, sequence: P.sequence, projet_attendu: ui.cleProjet});
      if(r.preference&&P===pour)note('« '+r.preference.nom+' » revient dans tes retouches. Ouvre Réalisation → Ma mémoire pour donner ton avis.');
      if (r.sequence_ignoree && P === pour && !SQ.occupe()) {
        // la timeline montrait une autre vidéo que celle du serveur (ne devrait pas arriver) : on relit le projet
        await relireProjet();
        return false;
      }
      if (r.chapitres_delies?.length && P === pour) oublierChapitres(r.chapitres_delies);
      nonEnregistre = null;
      etatSauvegarde('Enregistré');
      if (ui.claude?.atelier && !ui.claude.en_cours) chargerClaude();
      // une voix off posée (ou retirée) : le micro et la carte de la voix off le savent
      VO.surSauvegarde(P);
      return true;
    } catch (e) {
      // le serveur a ouvert un autre projet sans cette fenêtre (une IA branchée, pendant qu'elle dormait) : il n'a rien
      // écrit, et la fenêtre le suit au lieu de redemander sans fin un enregistrement qu'il refusera toujours
      if (e.projet_change) { if (P === pour) await suivreProjetDuServeur(pour.titre); return false; }
      // la timeline montre encore ce montage : sa raison est retenue (un refus arrivé après un changement de vidéo ne
      // parle plus de celle qui est à l'écran)
      if (P === pour) direNonEnregistre(e);
      else etatSauvegarde(`Non enregistré : ${e.message}`, true);
      return false;
    }
  };
  if (immediat) return go();
  etatSauvegarde('Enregistrement…');
  minuterie = setTimeout(go, 450);
  return Promise.resolve();
}
/**
 * Avant de fermer le projet ouvert : il est enregistré, ou la personne choisit de partir sans ses dernières retouches. Un
 * enregistrement refusé (passage protégé, disque plein, serveur arrêté) ne les perd plus sans un mot.
 */
async function enregistrerAvantDeFermer(question = 'Fermer ce projet quand même ?') {
  const projet = ui.cleProjet;
  if (!P || await sauver(true)) return true;
  // le serveur avait ouvert un autre projet : la fenêtre vient de le suivre, il n'y a plus rien à fermer ici
  if (!P || ui.cleProjet !== projet) return false;
  const raison = nonEnregistre?.message ? `\n\n${nonEnregistre.message}` : '';
  return confirm(`Tes dernières retouches ne sont pas enregistrées.${raison}\n\n${question} Elles seront perdues.`);
}
/**
 * Une autre vidéo du projet arrive dans la timeline (un onglet, « + », une vidéo livrée par l'IA : public/sequences.js).
 * Le projet relu remplace l'ancien ; la lecture s'arrête ; la sélection, les mots choisis et l'historique (⌘Z) repartent
 * de zéro : ils parlaient de l'autre vidéo, et une annulation la mélangerait à celle-ci. Le format suit cette vidéo ; la
 * tête de lecture reprend où on l'avait laissée dans cette vidéo (le temps de la session).
 */
function poserVideo(projet) {
  if (!projet) return;
  arreterLecture();
  if (P?.sequence) ui.tetes.set(P.sequence, prog.t);
  // Comme la tête de lecture, le message non envoyé reste sur sa vidéo pendant cette session.
  if (P?.sequence && P.sequence!==projet.sequence) {
    if (ui.brouillon) ui.brouillonsVideos.set(P.sequence,ui.brouillon);
    else ui.brouillonsVideos.delete(P.sequence);
    ui.brouillon=ui.brouillonsVideos.get(projet.sequence) ?? '';
    for (const id of ui.brouillonsVideos.keys()) {
      if (!projet.sequences.some(s=>s.id===id)) ui.brouillonsVideos.delete(id);
    }
    ui.depart=null;
    ui.apresTravail=false;
    const champ=$('#cl-texte');
    if(champ) champ.value=ui.brouillon;
  }
  P = projet;
  P.superpositions ??= [];
  P.marqueurs ??= [];
  P.references ??= [];
  P.style ??= {};
  ui.sel = null;
  ui.multi.clear();
  ui.annuler = [];
  ui.refaire = [];
  derniereModif = {cle: null, t: 0};
  nonEnregistre = null; // ce qui arrive vient du serveur : c'est ce qu'il a enregistré
  ui.clipsVus = null; // ses plans arrivent ensemble, sans l'animation d'un plan neuf
  ui.blocIA = null;
  if (ui.motsChoisis) effacerMotsChoisis();
  if (ui.vue !== 'montage') montrerVue('montage');
  if (ui.mode !== 'montage') definirMode('montage');
  seq = sequence(P);
  prog.t = borner(ui.tetes.get(P.sequence) ?? 0, 0, seq.duree);
  apresFormat(); // le montage, son format, la scène, la timeline, l'inspecteur et l'aperçu
  rendreRushes();
  dessinerBande();
  afficherVide();
  if (ui.panneau === 'texte' && ui.texteVue === 'montage') rendreTexte();
  verifierDetourages();
  toutVoir();
  suivreTete();
  const tl = $('#tl-interieur');
  tl.classList.remove('seq-bascule');
  void tl.offsetWidth;
  tl.classList.add('seq-bascule');
  SQ.rendre();
  VO.surSauvegarde(P);
  etatSauvegarde('');
  // l'écran de l'IA : la vidéo ouverte n'est peut-être plus celle de son dossier de travail
  relireClaudeEnSuite();
}
/** Le projet relu sur le serveur (la timeline et le serveur ne parlaient plus de la même vidéo). */
async function relireProjet() {
  try {
    const e = await api('GET', '/api/etat');
    if (e.mode !== 'projet' || !e.projet) return;
    poserVideo(e.projet);
    const v = (P.sequences ?? []).find((s) => s.id === P.sequence);
    note(`Dérush a relu ton projet : la timeline montre « ${v?.nom ?? 'la vidéo ouverte'} ». Ta dernière retouche n’a peut-être pas été gardée.`, true);
  } catch (e) { note(e.message, true); }
}
/**
 * Le serveur a ouvert un autre projet sans cette fenêtre (une IA branchée l'a demandé pendant que la fenêtre dormait), ou
 * a refermé celui-ci : la fenêtre montre ce qu'il a d'ouvert, et la personne sait que sa dernière retouche n'est pas gardée.
 */
async function suivreProjetDuServeur(ancien) {
  arreterLecture();
  clearTimeout(minuterie);
  if (feuilleOuverte() && !ENR.actif()) fermerFeuille();
  P = null; // ce montage n'est plus celui du serveur : plus rien ne part de lui
  VO.oublier();
  try { await demarrerEditeur(); } catch (err) { return note(err.message, true); }
  note(`Dérush a ouvert ${P ? `« ${P.titre} »` : 'ta bibliothèque'} entre-temps : ta dernière retouche de « ${ancien} » n’a pas été enregistrée.`, true);
}
const instantane = () => JSON.stringify({montage: P.montage, superpositions: P.superpositions, indications: P.indications, marqueurs: P.marqueurs ?? [], compteurs: P.compteurs, style: P.style ?? {}, ...(P.sortie.sous_titres_version?{sortie:P.sortie}:{})});
let derniereModif = {cle: null, t: 0};
function memoriser(cle = null) {
  const t = Date.now();
  if (!(cle && cle === derniereModif.cle && t - derniereModif.t < 1500)) {
    ui.annuler.push(instantane());
    if (ui.annuler.length > 300) ui.annuler.shift();
    ui.refaire = [];
  }
  derniereModif = {cle, t};
}
/** Ce que seul le serveur garde de la vidéo ouverte, et qu'un retour en arrière de la fenêtre ne sait pas défaire. */
const horsHistorique = () => JSON.stringify([P.textes_par_sequence?.[P.sequence] ?? null, P.parentes ?? null]);
/** La vidéo ouverte et son historique, juste avant un geste joué par le serveur (un chapitre inséré, des plans repris). */
const avantGesteServeur = () => ({video: P.sequence, etat: instantane(), reste: horsHistorique(), annuler: ui.annuler, refaire: ui.refaire});
/**
 * Après un geste joué par le serveur, poserVideo() a vidé l'historique. Si la timeline montre toujours la même vidéo,
 * il lui est rendu : avant, ⌘Z répondait « Rien à annuler » et toutes les étapes précédentes étaient perdues. Le geste
 * lui-même s'annule d'un ⌘Z s'il n'a changé que ce que l'historique sait défaire. S'il a aussi changé ce que seul le
 * serveur garde (une piste de sous-titres recalée, le suivi d'une variante), l'historique reste vide, comme avant : un
 * retour en arrière ne déferait que la moitié du geste.
 */
function rendreHistorique(avant) {
  if (P.sequence !== avant.video) return;
  // la vidéo ouverte n'a pas bougé (le geste concernait une autre vidéo) : ses étapes restent toutes valables
  if (instantane() === avant.etat) return void Object.assign(ui, {annuler: avant.annuler, refaire: avant.refaire});
  if (horsHistorique() !== avant.reste) return;
  ui.annuler = avant.annuler;
  ui.annuler.push(avant.etat);
  if (ui.annuler.length > 300) ui.annuler.shift();
}
// ——— Les passages protégés (Atelier de montage, onglet Protections) ———
// Le serveur refuse tout enregistrement qui change un passage protégé (lib/projet.mjs). La fenêtre applique la même règle
// au moment du geste, une fois les effets raccrochés à leurs plans : un geste refusé est défait tout de suite, et la
// timeline ne s'écarte pas de ce que le serveur peut enregistrer.
/**
 * Faut-il juger les gestes ? Oui si la vidéo ouverte a un passage protégé. Non si le serveur refuse déjà ce montage :
 * revenir en arrière, ou le réparer à la main, est alors la façon d'en sortir, et c'est le serveur qui juge le résultat.
 */
const gestesJuges = () => !nonEnregistre?.protection && !!P?.protections?.some((x) => x.sequence === P.sequence);
/**
 * Le montage, tel qu'il est maintenant, change-t-il un passage protégé par rapport à `avant` (un instantané) ? Rend
 * l'erreur à montrer, ou null. Les effets sont d'abord raccrochés à leurs plans, comme avant chaque enregistrement.
 */
function refusProtege(avant) {
  seq = sequence(P);
  reancrer();
  try { verifierProtections({...P, ...JSON.parse(avant)}, P); } catch (e) { if (e.protection) return e; throw e; }
  return null;
}
/**
 * La fin d'un geste fait à la souris (le montage a déjà bougé) : s'il touche un passage protégé, le montage reprend
 * `avant` et la personne sait pourquoi. Rend vrai quand le geste est refusé.
 */
function gesteRefuse(avant) {
  const refus = gestesJuges() ? refusProtege(avant) : null;
  if (!refus) return false;
  Object.assign(P, JSON.parse(avant));
  apresModif();
  note(refus.message, true);
  return true;
}
/** Toute modification du montage passe par ici : annulable, enregistrée, réaffichée. */
function modifier(fn, {cle = null, inspecteur = true} = {}) {
  // un passage protégé : l'état d'avant le geste, pour le juger puis le défaire s'il est refusé
  const garde = gestesJuges() ? {avant: instantane(), annuler: ui.annuler.slice(), refaire: ui.refaire.slice(), precedente: derniereModif} : null;
  memoriser(cle);
  fn();
  const refus = garde ? refusProtege(garde.avant) : null;
  if (refus) {
    Object.assign(P, JSON.parse(garde.avant));
    Object.assign(ui, {annuler: garde.annuler, refaire: garde.refaire});
    derniereModif = garde.precedente;
    apresModif();
    note(refus.message, true);
    // l'erreur arrête le geste en cours (une IA la reçoit en réponse) ; `dite` : la personne vient de la lire
    throw Object.assign(refus, {dite: true});
  }
  apresModif(inspecteur);
}
/**
 * Un geste refusé, lancé d'un clic ou d'une touche, remonte jusqu'à la fenêtre comme une erreur que personne n'attrape.
 * La personne a déjà lu pourquoi (`dite`) : ce n'est pas une panne, elle ne part pas au journal des erreurs.
 */
function taireRefusDit(evenement, erreur) {
  if (!erreur?.dite) return;
  evenement.preventDefault();
  evenement.stopImmediatePropagation();
}
// en capture : avant l'écoute qui envoie les erreurs de la fenêtre au journal (public/asso.js)
window.addEventListener('error', (e) => taireRefusDit(e, e.error), true);
window.addEventListener('unhandledrejection', (e) => taireRefusDit(e, e.reason), true);
function apresModif(inspecteur = true) {
  seq = sequence(P);
  reancrer();
  invaliderEtat();
  verifierSelection();
  rendreTimeline();
  if (inspecteur) rendreInspecteur();
  rendreBarre();
  rendreRushes();
  if (!prog.lecture) progAfficher();
  dessinerBande();
  afficherVide();
  if (ui.panneau === 'texte' && ui.texteVue === 'montage') rendreTexte();
  if (ui.panneau === 'habiller' && ui.habiller === 'style') rendrePanneauStyle();
  if (ui.vue !== 'montage') montrerVue('montage'); // on retouche le montage : le lecteur le montre à nouveau
  verifierDetourages();
  sauver();
}
function annuler(sens = 1) {
  const de = sens > 0 ? ui.annuler : ui.refaire;
  const vers = sens > 0 ? ui.refaire : ui.annuler;
  const s = de.at(-1);
  if (!s) return note(sens > 0 ? 'Rien à annuler.' : 'Rien à rétablir.');
  const avant = instantane();
  Object.assign(P, JSON.parse(s));
  // un passage protégé ne se change pas non plus par l'historique : le pas est jugé comme un geste, puis défait s'il est
  // refusé (rien n'a encore été réaffiché)
  const refus = gestesJuges() ? refusProtege(avant) : null;
  if (refus) {
    Object.assign(P, JSON.parse(avant));
    seq = sequence(P);
    note(refus.message, true);
    return false;
  }
  de.pop();
  vers.push(avant);
  derniereModif = {cle: null, t: 0};
  apresModif();
}
function verifierSelection() {
  // la sélection multiple ne garde que les plans qui existent encore (après ⌘Z, une suppression, l'IA qui remonte)
  for (const id of ui.multi) if (!item(id)) ui.multi.delete(id);
  if (ui.multi.size && !(ui.sel?.type === 'item' && ui.multi.has(ui.sel.id))) ui.sel = {type: 'item', id: [...ui.multi].at(-1)};
  if (ui.multi.size === 1) ui.multi.clear();
  const s = ui.sel;
  if (!s) return;
  if ((s.type === 'item' && !item(s.id)) || (s.type === 'indic' && !indication(s.id)) || (s.type === 'dessus' && !dessus(s.id)) || (s.type === 'marqueur' && !marqueur(s.id))) ui.sel = null;
}
function selectionner(sel) {
  if (ui.blocIA) { ui.blocIA = null; rendreBlocsIA(); }
  // un plan choisi remplace les mots choisis dans le texte (⌫ agit sur ce qu'on vient de choisir)
  if (sel && ui.motsChoisis) effacerMotsChoisis();
  ui.sel = sel;
  ui.multi.clear();
  $$('.clip.sel, .indic.sel, .dessus.sel').forEach((e) => e.classList.remove('sel'));
  if (sel) $(`.${sel.type === 'item' ? 'clip' : sel.type === 'indic' ? 'indic' : 'dessus'}[data-id="${CSS.escape(String(sel.id))}"]`)?.classList.add('sel');
  rendreInspecteur();
}

// ——— Barre du haut ———
function rendreBarre() {
  const f = FORMATS[P.sortie.preset];
  $('#b-format').textContent = `${f?.ratio ?? ''} · ${F()} i/s · ${tc(seq.duree, F())}`;
  rendreFormatTl();
  // les onglets des vidéos du projet : la durée et le format de la vidéo ouverte
  SQ.rendre();
}
/**
 * La pastille « pour qui » de l'en-tête : la couleur et le nom de l'espace du projet (« Moi » par défaut). Elle pose
 * aussi `ui.espace`, que la colonne de l'IA montre en « Pour : … » près de la zone d'écriture.
 */
async function rendreEspace() {
  if (!P) return;
  const esp = await listeEspaces();
  if (!P) return;
  const e = espaceDe(esp?.espaces, P.espace);
  ui.espace = {id: e.id, nom: e.nom, type: e.type, couleur: couleurEspace(e), apprend: e.apprend ?? (e.type !== 'neutre' && e.apprendre !== false)};
  ui.espaces = esp?.espaces ?? null;
  const b = $('#b-espace');
  b.style.setProperty('--c', ui.espace.couleur);
  b.innerHTML = `<i></i><span>${esc(e.nom)}</span>`;
  b.classList.toggle('neutre', e.type === 'neutre');
  b.title = e.type === 'client' ? `Pour ${e.nom} : l’IA suit sa marque et son carnet, jamais tes habitudes. Un clic pour changer.`
    : e.type === 'neutre' ? 'Pour personne : un montage neutre, rien de toi, rien n’est appris. Un clic pour changer.'
      : 'Pour toi : ton style, ton carnet et tes chiffres. Un clic pour changer.';
  rendreClaude();
}
/** Change pour qui est le projet ouvert (pastille de l'en-tête, ou ligne « Pour : » de la colonne de l'IA). */
async function changerEspaceProjet() {
  if (!P) return;
  const actuel = ui.espace?.id ?? P.espace ?? 'moi';
  let id = null;
  try { id = await ESP.choisirEspace({actuel, titre: 'Pour qui est ce projet ?'}); } catch (err) { return note(err.message, true); }
  if (!id || id === actuel || !P) return;
  try {
    // à part, comme le mode : sauver() n'envoie qu'une liste fixe de champs
    await api('PUT', '/api/projet', {espace: id, projet_attendu: ui.cleProjet});
    P.espace = id;
    const esp = await rechargerEspaces();
    await rendreEspace();
    const b = $('#b-espace');
    b.classList.remove('change');
    void b.offsetWidth;
    b.classList.add('change');
    note(phraseEspace(espaceDe(esp?.espaces, id)));
    chargerNotes();
  } catch (err) { note(err.message, true); }
}
$('#titre-projet').addEventListener('input', (e) => { P.titre = e.target.value; document.title = `${P.titre} — Dérush`; sauver(); });
$('#titre-projet').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
function majTaches() {
  const f = SRV.file;
  if (!f) return;
  const box = $('#taches');
  const parts = [];
  if (f.en_cours) parts.push(`${anneau(f.en_cours.progression)}<span>${esc(f.en_cours.nom)} · ${Math.round(f.en_cours.progression * 100)} %</span>`);
  if (f.attente.length) parts.push(`<span class="dim">+${f.attente.length}</span>`);
  box.innerHTML = parts.join('');
  natif('progression', {p: f.en_cours && ['rendu', 'export'].includes(f.en_cours.meta?.type) ? f.en_cours.progression : null});
}

// ——— Médias (panneau de gauche, comme CapCut) ———
const H_VIGNETTE = 86;
const dureeCourte = (m) => tc(m.duree, fpsSrc(m)).slice(m.duree >= 3600 ? 0 : 3, 8);
// les étapes de la préparation d'un média, dites simplement (lib/medias.mjs, ETAPES)
const NOMS_ETAPES = {proxy: 'aperçu', ondes: 'courbe du son', vignettes: 'vignettes', analyse: 'analyse', cadrage: 'cadrage', texte: 'texte', mesures: 'mesures', incrustes: 'repères', montage: 'version de montage'};
const etapesRatees = (m) => Object.entries(m.etapes ?? {}).filter(([, v]) => v === 'erreur').map(([k]) => NOMS_ETAPES[k] ?? k);
/**
 * Un média qui ne se lit pas (son aperçu n'a pas pu être fait, ou il n'a pas de durée) : le seul qu'on refuse de poser.
 * Une étape facultative ratée (texte, mesures, analyse…) n'empêche ni de le regarder ni de le monter.
 */
const illisible = (m) => m.etat === 'erreur' && (m.etapes?.proxy === 'erreur' || (m.type !== 'image' && !(m.duree > 0)));
/** Ce que dit la vignette d'un média dont la préparation a raté : en mots simples (le détail technique reste dans sa fiche). */
const motErreurMedia = (m) => (illisible(m)
  ? `<span title="Ce fichier ne se lit pas. Menu « … » pour réessayer.">${ic('attention')}illisible</span>`
  : `<span title="${esc(`Préparation incomplète (${etapesRatees(m).join(', ') || 'une étape'}). Tu peux quand même le regarder et le monter ; menu « … » pour réessayer.`)}">${ic('attention')}incomplet</span>`);
// ——— Les médias déplacés ou renommés depuis l'import : une bande « Retrouver », comme « Localiser » ailleurs ———
ui.introuvables = new Set();
async function verifierIntrouvables(force = false) {
  if (!P) return;
  const projet = ui.cleProjet;
  const cle = P.medias.map((m) => m.id).join(',');
  if (!force && ui.introuvablesCle === cle) return;
  ui.introuvablesCle = cle;
  let r;
  try { r = await api('GET', '/api/medias/introuvables'); } catch { return; }
  if (!P || projet !== ui.cleProjet) return;
  ui.introuvables = new Set((r.medias ?? []).map((m) => m.id));
  dessinerManquants(r.medias ?? []);
  const L = $('#grille-medias');
  if (L) L.dataset.cle = '';
  rendreRushes();
}
async function relierMedias(chemin, projet, confirmations) {
  if (!P || ui.cleProjet !== projet) return;
  const x = await api('POST', '/api/medias/retrouver', {chemin, confirmations});
  if (!P || ui.cleProjet !== projet) return;
  if (x.retrouves) suivreFile();
  await verifierIntrouvables(true);
  if (!P || ui.cleProjet !== projet) return;
  const bilan = x.retrouves === 1 ? '1 média relié.' : x.retrouves + ' médias reliés.';
  if (!x.propositions?.length || confirmations) {
    if (!x.retrouves) return note(confirmations ? 'Les fichiers ont changé. Relance la recherche.' : 'Aucune correspondance sûre. Choisis un dossier plus précis.', true);
    return note(bilan + (x.restants.length ? ` Il en manque encore ${x.restants.length}.` : ''));
  }
  const f = feuille(`<h3>Vérifier les noms raccourcis</h3>
    <p class="sous-titre">${x.retrouves ? bilan + ' ' : ''}Ces fichiers ont la même taille et le même début de nom. Coche les prises que tu reconnais.</p>
    <label class="liens-tous"><input type="checkbox" data-tous>Tout sélectionner (${x.propositions.length})</label>
    <div class="liens-medias">${x.propositions.map((m, i) => `<label title="${esc(m.chemin)}">
      <input type="checkbox" value="${i}"><span><small>${esc(m.id)} · ${esc(m.nom)}</small>${esc(m.fichier)}</span>
    </label>`).join('')}</div>
    <div class="pied"><button class="btn" data-annuler>Annuler</button><button class="btn principal" data-relier disabled>Relier</button></div>`, true);
  const tous = f.querySelector('[data-tous]'), relier = f.querySelector('[data-relier]');
  const cases = [...f.querySelectorAll('.liens-medias input')];
  const selection = () => cases.filter(c => c.checked).map(c => x.propositions[Number(c.value)]);
  const cocher = e => {
    if (e.target === tous) for (const c of cases) c.checked = tous.checked;
    const n = selection().length;
    tous.checked = n === cases.length;
    tous.indeterminate = n > 0 && n < cases.length;
    relier.disabled = !n;
    relier.textContent = n ? `Relier (${n})` : 'Relier';
  };
  tous.onchange = cocher;
  for (const c of cases) c.onchange = cocher;
  f.querySelector('[data-annuler]').onclick = fermerFeuille;
  relier.onclick = () => {
    const choix = selection().map(({id, chemin}) => ({id, chemin}));
    fermerFeuille();
    relierMedias(chemin, projet, choix).catch(err => note(err.message, true));
  };
}
function dessinerManquants(liste) {
  let bande = $('#medias-manquants');
  if (!liste.length) { bande?.remove(); return; }
  if (!bande) {
    bande = document.createElement('div');
    bande.id = 'medias-manquants';
    bande.className = 'medias-manquants';
    $('#p-medias').insertBefore(bande, $('#grille-medias'));
    bande.addEventListener('click', async (e) => {
      const bouton = e.target.closest('[data-retrouver]');
      if (!bouton || bouton.disabled) return;
      const projet = ui.cleProjet;
      bouton.disabled = true;
      try {
        const r = await choisirSurOrdinateur('retrouver');
        if (r?.chemins?.[0]) await relierMedias(r.chemins[0], projet);
      } catch (err) { note(err.message, true); }
      finally { bouton.disabled = false; }
    });
  }
  bande.innerHTML = `${ic('attention')}<span><b>${liste.length} média${liste.length > 1 ? 's' : ''} introuvable${liste.length > 1 ? 's' : ''}</b><small title="${esc(liste.slice(0, 12).map((m) => m.nom).join('\n'))}">Déplacé${liste.length > 1 ? 's' : ''} ou renommé${liste.length > 1 ? 's' : ''} depuis l’import : ${esc(liste.slice(0, 3).map((m) => m.nom).join(', '))}${liste.length > 3 ? '…' : ''}</small></span><button class="btn petit bleu" data-retrouver title="Montre un des fichiers déplacés : Dérush retrouve les autres dans le même dossier">Retrouver…</button>`;
}

// ——— Ce que ton IA a téléchargé ou fabriqué (images, sons, vidéos) : montré sous tes médias, repris d'un clic ———
async function chargerDeLIA(force = false) {
  if (!P) return;
  const cle = `${P.titre}:${ui.claude?.versions?.at(-1)?.n ?? 0}:${ui.claude?.en_cours ? 1 : 0}`;
  if (!force && ui.deLIACle === cle) return;
  ui.deLIACle = cle;
  let r;
  try { r = await api('GET', '/api/medias/ia'); } catch { return; }
  dessinerDeLIA(r.fichiers ?? []);
}
function dessinerDeLIA(liste) {
  let z = $('#medias-ia');
  if (!liste.length) { z?.remove(); return; }
  if (!z) {
    z = document.createElement('details');
    z.id = 'medias-ia';
    z.className = 'medias-ia';
    // en haut des médias, replié : visible même avec une centaine de rushes
    $('#p-medias').insertBefore(z, $('#grille-medias'));
    z.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ia-ajouter]');
      if (!b) return;
      b.disabled = true;
      try {
        await api('POST', '/api/medias/ia/ajouter', {fichier: b.dataset.iaAjouter});
        note('Ajouté à tes médias : une copie, rangée dans le dossier « De l’IA » du projet.');
        suivreFile();
      } catch (err) { b.disabled = false; note(err.message, true); }
    });
  }
  const ouvert = z.open;
  z.innerHTML = `<summary>${ic('etincelle', 'plein')}<b>Trouvés ou faits par ton IA</b><i class="esp-nb">${liste.length}</i></summary>
    <div class="medias-ia-grille">${liste.map((f) => `<div class="medias-ia-el" title="${esc(`${f.fichier} · ${f.taille_lisible}`)}"><span class="mi-img">${f.type === 'image' ? `<img src="/ia-fichier?f=${encodeURIComponent(f.fichier)}&j=${JETON}" alt="" loading="lazy" draggable="false">` : ic(f.type === 'son' ? 'onde' : 'film')}</span><small>${esc(f.nom)}</small><button class="icone-btn" data-ia-ajouter="${esc(f.fichier)}" title="Ajouter à mes médias">${ic('plus')}</button></div>`).join('')}</div>`;
  z.open = ouvert;
}

function rendreRushes() {
  const L = $('#grille-medias');
  if (ui.glisseMedia) return; // pas de réaffichage pendant qu'on glisse une vignette
  // un projet qui a déjà des médias : « Importer », « Enregistrer » et « Drive » passent sur une ligne (style.css, 11.5)
  $('#p-medias').classList.toggle('a-medias', !!P?.medias?.length);
  $('#b-derusher').disabled = !P?.medias?.some(estUnRush);
  if (P) setTimeout(() => chargerDeLIA(), 0);
  if (P && ui.introuvablesCle !== P.medias.map((m) => m.id).join(',')) setTimeout(() => verifierIntrouvables(), 0);
  const enCours = SRV.file?.en_cours;
  const usage = (id) => [...P.montage, ...P.superpositions].filter((it) => it.media === id).length;
  const reponses = reponsesVoixOff();
  // on ne refait la grille que si quelque chose a changé (sinon le survol clignoterait)
  const cle = JSON.stringify([ui.mode, ui.src.id, enCours?.meta?.media, Math.round((enCours?.progression ?? 0) * 20),
    P.medias.map((m) => [m.id, m.etat, m.transcription?.mots, m.voix?.cree_le, m.vignettes && cleVignettes(m.vignettes), usage(m.id), m.mesures, m.couleur?.profil, m.clair?.cree_le, m.ia?.cree_le, reponses.get(m.id)?.n]), ui.analyseIA?.etat]);
  if (L.dataset.cle === cle) return;
  L.dataset.cle = cle;
  ui.indexRushes = P.medias.filter(m => m.transcription?.mots || m.ia).length;
  if (!seq.segs.length) afficherVide();
  // l'étoile des « Meilleurs moments » : dès qu'un rush a été regardé (analyse ou dérushage)
  $('#b-meilleurs')?.classList.toggle('cache', !P.medias.some((m) => m.type === 'video' && m.ia));
  if (!P.medias.length) {
    L.innerHTML = '<div class="aide-vide">Tes vidéos et tes sons apparaîtront ici.</div>';
    return;
  }
  L.innerHTML = P.medias.map((m) => {
    const tache = enCours?.meta?.media === m.id ? enCours : null;
    const etat = [];
    if (tache) etat.push(`<span>${anneau(tache.progression)}${tache.meta.type === 'transcription' ? 'texte' : tache.meta.type === 'voix' ? 'voix' : 'préparation'}</span>`);
    else if (m.etat === 'erreur') etat.push(motErreurMedia(m));
    // un rush qui a déjà son image se regarde et se monte : sa préparation continue derrière, sans le bloquer
    else if (m.etat !== 'pret') etat.push(m.vignettes || m.type !== 'video' ? `<span class="en-prep" title="Tu peux déjà le regarder et le monter : sa préparation continue.">${anneau(0.28)}</span>` : '<span>en attente</span>');
    else if (m.transcription) etat.push(`<span title="${Number(m.transcription.mots) || 0} mots">${ic('texte')}texte</span>`);
    const n = usage(m.id);
    const video = m.type !== 'audio'; // vidéo ou photo : on montre l'image
    const pastilles = pastillesMedia(m, reponses);
    const image = video && m.vignettes ? `<div style="${styleVignette(m, m.duree / 2, H_VIGNETTE)}"></div>` : ic(video ? 'film' : 'onde');
    const prepare = m.etat !== 'pret' && m.etat !== 'erreur' && m.type === 'video' && !m.vignettes;
    return `<div class="carte-media${video ? '' : ' son'}${ui.mode === 'rush' && ui.src.id === m.id ? ' actif' : ''}${prepare ? ' prepare' : ''}" data-id="${esc(m.id)}" draggable="true" title="${esc(`${m.nom}\nClique pour le regarder, glisse-le dans la timeline.`)}">
      <div class="vignette"${m.type === 'video' && m.vignettes ? ` data-skim="${esc(m.id)}"` : ''}>${image}<span class="duree-mini">${m.type === 'image' ? 'photo' : dureeCourte(m)}</span>${n ? `<span class="utilise" title="Utilisé ${n} fois dans le montage">${ic('coche')}${n === 1 ? 'Au montage' : `${n} fois`}</span>` : ''}<div class="etat">${etat.join('')}</div>
        <button class="plus-menu" data-act="menu" title="Analyse, couleurs, voix claire, texte…">${ic('points', 'plein')}</button><button class="ajouter" data-act="ajouter" title="Ajouter au montage">${ic('plus')}</button>${pastilles}</div>
      <button class="nom" aria-label="Lire ${esc(m.nom)}">${esc(m.nom)}</button>${m.ia?.resume ? `<div class="resume-ia" title="${esc(m.ia.resume)}">${ic('etincelle')}${esc(m.ia.resume)}</div>` : ''}</div>`;
  }).join('');
  majSelMedias();
}
$('#grille-medias').addEventListener('click', (e) => {
  const el = e.target.closest('.carte-media');
  if (!el) return;
  const m = media(el.dataset.id);
  if (e.target.closest('[data-act="menu"]')) return feuilleRush(m);
  // le + d'une vignette choisie avec d'autres : toute la sélection part au montage
  if (e.target.closest('[data-act="ajouter"]')) return ui.selMedias.size > 1 && ui.selMedias.has(m.id) ? poserMedias([...ui.selMedias]) : poserMedia(m.id);
  if (e.metaKey || e.ctrlKey) {
    // ⌘-clic : ajoute ou retire ce média de la sélection, sans changer l'aperçu
    if (ui.selMedias.has(m.id)) ui.selMedias.delete(m.id); else ui.selMedias.add(m.id);
    ui.ancreMedia = m.id;
    return majSelMedias();
  }
  if (e.shiftKey && ui.ancreMedia) {
    // Maj-clic : tous les médias entre le dernier choisi et celui-ci
    const ids = P.medias.map((x) => x.id);
    const [a, b] = [ids.indexOf(ui.ancreMedia), ids.indexOf(m.id)].sort((x, y) => x - y);
    if (a >= 0) { for (const id of ids.slice(a, b + 1)) ui.selMedias.add(id); return majSelMedias(); }
  }
  ui.selMedias = new Set([m.id]);
  ui.ancreMedia = m.id;
  majSelMedias();
  ouvrirApercu(m.id);
});
// survol : on fait défiler les images du média sous la souris
$('#grille-medias').addEventListener('mousemove', (e) => {
  const v = e.target.closest('[data-skim]');
  if (!v) return;
  const m = media(v.dataset.skim);
  const r = v.getBoundingClientRect();
  const d = v.firstElementChild;
  if (m && d) d.setAttribute('style', styleVignette(m, borner((e.clientX - r.left) / r.width, 0, 1) * m.duree, H_VIGNETTE));
});
$('#grille-medias').addEventListener('mouseout', (e) => {
  const v = e.target.closest('[data-skim]');
  if (!v || v.contains(e.relatedTarget)) return;
  const m = media(v.dataset.skim);
  if (m) v.firstElementChild.setAttribute('style', styleVignette(m, m.duree / 2, H_VIGNETTE));
});
// glisser une vignette dans la timeline : au montage (piste du bas) ou par-dessus
$('#grille-medias').addEventListener('dragstart', (e) => {
  const c = e.target.closest('.carte-media');
  if (!c) return;
  // une vignette choisie avec d'autres : tout le groupe part, dans l'ordre des médias
  const groupe = ui.selMedias.size > 1 && ui.selMedias.has(c.dataset.id) ? P.medias.map((m) => m.id).filter((id) => ui.selMedias.has(id)) : [c.dataset.id];
  e.dataTransfer.setData('application/x-derush-media', groupe[0]);
  e.dataTransfer.setData('application/x-derush-medias', JSON.stringify(groupe));
  e.dataTransfer.effectAllowed = 'copy';
  ui.glisseMedia = groupe[0];
  ui.glisseMedias = groupe;
  if (groupe.length > 1) {
    // l'image qui suit la souris : une pile de vignettes et leur nombre
    const pile = document.createElement('div');
    pile.className = 'pile-glisse';
    pile.innerHTML = `${groupe.slice(0, 3).map((id, k) => { const m = media(id); return `<i style="${m?.vignettes ? styleVignette(m, m.duree / 2, 54) : ''};transform:translate(${k * 6}px,${k * 6}px) rotate(${(k - 1) * 3}deg)"></i>`; }).join('')}<b>${groupe.length} médias</b>`;
    document.body.append(pile);
    e.dataTransfer.setDragImage(pile, 30, 30);
    setTimeout(() => pile.remove(), 0);
  }
});
$('#grille-medias').addEventListener('dragend', () => {
  ui.glisseMedia = null;
  ui.glisseMedias = null;
  finDepotTimeline();
  rendreRushes();
});

// ——— Sélection de plusieurs médias (comme dans le Finder et CapCut) ———
// Un lasso en tirant dans le vide, ⌘-clic, Maj-clic, ⌘A ; puis on glisse le groupe dans la timeline, ou on agit sur tous.
ui.selMedias = new Set();
ui.ancreMedia = null;
function majSelMedias() {
  for (const id of [...ui.selMedias]) if (!P?.medias.some((m) => m.id === id)) ui.selMedias.delete(id);
  $$('#grille-medias .carte-media').forEach((c) => c.classList.toggle('choisi', ui.selMedias.has(c.dataset.id) && (ui.selMedias.size > 1 || ui.mode !== 'rush' || ui.src.id !== c.dataset.id)));
  let barre = $('#barre-medias');
  const n = ui.selMedias.size;
  if (n < 2) { barre?.remove(); return; }
  if (!barre) {
    barre = document.createElement('div');
    barre.id = 'barre-medias';
    barre.className = 'barre-medias';
    // en bas du panneau, par-dessus : les vignettes ne bougent pas (un lasso en cours resterait juste)
    $('#p-medias').append(barre);
  }
  const duree = [...ui.selMedias].reduce((a, id) => a + (media(id)?.type === 'image' ? 3 : media(id)?.duree ?? 0), 0);
  barre.innerHTML = `<div class="haut"><b>${n} médias</b><small>${esc(dureeLisible(duree))}</small><span class="espace"></span><button data-sel="tout" title="Tout sélectionner (⌘A)">Tout</button><button data-sel="aucun" title="Ne plus rien sélectionner (Échap)">${ic('fermer')}</button></div>
    <div class="actions"><button class="btn principal" data-sel="montage" title="Les poser à la suite dans la timeline, dans cet ordre">${ic('plus')}Au montage</button><button class="btn" data-sel="analyser" title="Ton IA les regarde et les décrit (meilleurs moments, défauts), sans les mettre dans la timeline">${ic('oeil')}Analyser</button><button class="btn" data-sel="voix" title="Nettoyer le son de ces médias : souffle, écho, voix étouffée">${ic('voix')}Voix claire</button><button class="btn" data-sel="retirer" title="Les retirer du projet (les fichiers restent sur ton ordinateur)">${ic('poubelle')}</button></div>`;
}
function toutChoisirMedias() {
  if (!P?.medias.length) return;
  ui.selMedias = new Set(P.medias.map((m) => m.id));
  majSelMedias();
  note(`${ui.selMedias.size} médias sélectionnés. Glisse-les dans la timeline, ou choisis une action.`);
}
function viderSelMedias() { ui.selMedias.clear(); ui.ancreMedia = null; majSelMedias(); }
$('#p-medias').addEventListener('click', async (e) => {
  const a = e.target.closest('[data-sel]')?.dataset.sel;
  if (!a) return;
  const ids = P.medias.map((m) => m.id).filter((id) => ui.selMedias.has(id));
  if (a === 'tout') return toutChoisirMedias();
  if (a === 'aucun') return viderSelMedias();
  if (a === 'montage') return poserMedias(ids);
  if (a === 'analyser') return analyserMedias(ids);
  if (a === 'voix') return feuilleVoixClaire(ids);
  if (a === 'retirer') {
    const libres = ids.filter((id) => ![...P.montage, ...P.superpositions].some((it) => it.media === id));
    if (!libres.length) return note('Ces médias sont tous utilisés dans le montage : retire d’abord leurs plans.', true);
    if (!confirm(`Retirer ${libres.length} média${libres.length > 1 ? 's' : ''} du projet ?${libres.length < ids.length ? ` (${ids.length - libres.length} utilisé${ids.length - libres.length > 1 ? 's' : ''} dans le montage reste${ids.length - libres.length > 1 ? 'nt' : ''}.)` : ''} Les fichiers ne sont pas supprimés.`)) return;
    for (const id of libres) {
      try { await api('DELETE', `/api/medias/${id}`); } catch (err) { note(err.message, true); continue; }
      P.medias = P.medias.filter((x) => x.id !== id);
      if (ui.src.id === id) { ui.src = {id: null, entree: null, sortie: null, vue0: 0, vue1: 1}; vRush.removeAttribute('src'); }
    }
    viderSelMedias();
    rendreRushes();
    majVue();
  }
});
// le lasso : tirer dans le vide du panneau des médias
$('#p-medias').addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.carte-media, button, .barre-medias, input, .importer-grand')) return;
  const zone = $('#p-medias');
  const grille = $('#grille-medias');
  const base = e.shiftKey || e.metaKey || e.ctrlKey ? new Set(ui.selMedias) : new Set();
  const r0 = zone.getBoundingClientRect();
  const depart = {x: e.clientX - r0.left + zone.scrollLeft, y: e.clientY - r0.top + zone.scrollTop};
  let lasso = null;
  let dernier = {x: e.clientX, y: e.clientY};
  let defile = null;
  const maj = () => {
    const r = zone.getBoundingClientRect();
    const x = dernier.x - r.left + zone.scrollLeft;
    const y = dernier.y - r.top + zone.scrollTop;
    if (!lasso) {
      if (Math.hypot(x - depart.x, y - depart.y) < 5) return;
      lasso = document.createElement('div');
      lasso.className = 'lasso';
      zone.append(lasso);
    }
    const [g, h, l, t] = [Math.min(x, depart.x), Math.min(y, depart.y), Math.abs(x - depart.x), Math.abs(y - depart.y)];
    Object.assign(lasso.style, {left: `${g}px`, top: `${h}px`, width: `${l}px`, height: `${t}px`});
    // les vignettes touchées par le lasso (en coordonnées de l'écran)
    const L = {x0: r.left + g - zone.scrollLeft, y0: r.top + h - zone.scrollTop};
    L.x1 = L.x0 + l;
    L.y1 = L.y0 + t;
    const sel = new Set(base);
    for (const c of grille.querySelectorAll('.carte-media')) {
      const b = c.getBoundingClientRect();
      if (b.right > L.x0 && b.left < L.x1 && b.bottom > L.y0 && b.top < L.y1) sel.add(c.dataset.id);
    }
    ui.selMedias = sel;
    majSelMedias();
  };
  const bouger = (ev) => {
    dernier = {x: ev.clientX, y: ev.clientY};
    maj();
    // près du bord : le panneau défile tout seul
    const r = zone.getBoundingClientRect();
    const v = ev.clientY < r.top + 30 ? -12 : ev.clientY > r.bottom - 30 ? 12 : 0;
    clearInterval(defile);
    defile = v ? setInterval(() => { zone.scrollTop += v; maj(); }, 30) : null;
  };
  const finir = () => {
    document.removeEventListener('pointermove', bouger);
    clearInterval(defile);
    if (lasso) { lasso.remove(); ui.zone = 'medias'; if (ui.selMedias.size === 1) ui.ancreMedia = [...ui.selMedias][0]; }
    else if (!base.size) viderSelMedias(); // un clic dans le vide : plus rien de choisi
  };
  document.addEventListener('pointermove', bouger);
  document.addEventListener('pointerup', finir, {once: true});
});
// où l'on travaille (les médias ou la timeline) : ⌘A et Échap s'y appliquent
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest?.('#p-medias')) ui.zone = 'medias';
  else if (e.target.closest?.('#chronologie, #visionneuse')) ui.zone = 'timeline';
}, true);
/** Pose plusieurs médias d'un coup, à la suite, dans l'ordre (un seul « Annuler » les retire tous). */
function poserMedias(ids, cible = null) {
  const liste = ids.map(media).filter((m) => m && !illisible(m));
  if (!liste.length) return note('Rien à poser : ces fichiers ne se lisent pas. Menu « … » de leur vignette pour réessayer.', true);
  if (liste.length === 1) return poserMedia(liste[0].id, cible);
  const passage = (m) => (m.type === 'image' ? {a: 0, b: 3} : {a: 0, b: Math.max(1 / fpsSrc(m), Math.floor(m.duree * fpsSrc(m) + 1e-6) / fpsSrc(m))});
  let total = 0;
  if (cible?.type === 'dessus') {
    modifier(() => {
      let t = surGrille(cible.t ?? prog.t, F());
      for (const m of liste) {
        const p = passage(m);
        P.superpositions.push({id: nouvelId(P, 'S'), media: m.id, entree: p.a, sortie: p.b, debut: t, titre: '', notes: '', cadre: 'plein', son: {actif: m.type === 'audio', gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}});
        t = surGrille(t + p.b - p.a, F());
        total += p.b - p.a;
      }
    });
    note(`${liste.length} médias posés par-dessus, à la suite (${dureeLisible(total)}).`);
    return;
  }
  let premier = null;
  modifier(() => {
    let k = cible?.k ?? indexInsertion();
    for (const m of liste) {
      const p = passage(m);
      const it = {id: nouvelId(P, 'P'), type: 'plan', media: m.id, entree: p.a, sortie: p.b, titre: '', notes: '', tags: [], son: {actif: true, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
      P.montage.splice(k++, 0, it);
      premier ??= it;
      total += p.b - p.a;
    }
    ui.sel = {type: 'item', id: premier.id};
  });
  const s = seq.segs.find((x) => x.it.id === premier.id);
  if (s) { montrerDansTimeline(s.debut); }
  if (ui.mode !== 'montage') definirMode('montage');
  note(`${liste.length} médias ajoutés au montage, à la suite (${dureeLisible(total)}). Un seul ⌘Z les retire tous.`);
}

/**
 * Pose des passages précis ({media, debut, fin}, des temps du fichier) à la suite dans le montage, là où est la tête de
 * lecture : un seul ⌘Z les retire tous. Chaque passage est calé sur les images de son rush, et borné à sa durée.
 */
function poserPassages(passages) {
  const bons = (passages ?? []).map((p) => ({m: media(p.media), de: Number(p.debut), a: Number(p.fin)})).filter((p) => p.m && p.m.type === 'video' && !illisible(p.m) && p.a > p.de);
  if (!bons.length) return note('Rien à poser : ces passages ne se lisent pas.', true);
  let premier = null;
  let total = 0;
  let n = 0;
  modifier(() => {
    let k = indexInsertion();
    for (const {m, de, a} of bons) {
      const f = fpsSrc(m);
      const finMedia = Math.max(1 / f, Math.floor(m.duree * f + 1e-6) / f);
      const entree = Math.max(0, Math.floor(de * f + 1e-6) / f);
      const sortie = Math.min(finMedia, Math.ceil(a * f - 1e-6) / f);
      if (sortie - entree < 1 / f - 1e-6) continue;
      const it = {id: nouvelId(P, 'P'), type: 'plan', media: m.id, entree, sortie, titre: '', notes: '', tags: [], son: {actif: true, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
      P.montage.splice(k++, 0, it);
      premier ??= it;
      total += sortie - entree;
      n++;
    }
    if (premier) ui.sel = {type: 'item', id: premier.id};
  });
  if (!premier) return note('Rien à poser : ces passages sont vides.', true);
  const s = seq.segs.find((x) => x.it.id === premier.id);
  if (s) montrerDansTimeline(s.debut);
  if (ui.mode !== 'montage') definirMode('montage');
  note(n > 1 ? `${n} passages posés au montage, à la suite (${dureeLisible(total)}). Un seul ⌘Z les retire tous.` : `Passage ajouté au montage (${dureeLisible(total)}).`);
}

// ——— Panneau de gauche : Médias, Texte, Pour l'IA ———
function choisirPanneau(p) {
  if (p === 'effets' || p === 'style') { ui.habiller = p; p = 'habiller'; }
  ui.panneau = p;
  if (p !== 'texte' && ui.motsChoisis) effacerMotsChoisis(); // un choix de mots qu'on ne voit plus ne se coupe plus
  indiquerChoix($$('#onglets-gauche button'), $(`#onglets-gauche [data-panneau="${p}"]`));
  for (const k of ['medias', 'texte', 'habiller', 'creer', 'ia']) $(`#p-${k}`).classList.toggle('cache', k !== p);
  if (p === 'creer') { rendreStudio(); chargerStudio(); chargerCredits(); }
  if (p === 'habiller') choisirHabiller(ui.habiller);
  if (p === 'texte') {
    if (!ui.src.id && P?.medias.length) chargerRush((P.medias.find((m) => m.transcription) ?? P.medias[0]).id, null, null, false);
    if (!P?.montage.some((it) => it.type === 'plan')) ui.texteVue = 'media';
    rendreTexte();
  }
}
$('#onglets-gauche').addEventListener('click', (e) => {
  const b = e.target.closest('[data-panneau]');
  if (b) choisirPanneau(b.dataset.panneau);
});
/** Dans l'onglet Habiller : le style de tout le film, ou les effets à poser un par un. */
function choisirHabiller(h) {
  ui.habiller = h === 'effets' ? 'effets' : 'style';
  $$('#bascule-habiller button').forEach((b) => b.classList.toggle('actif', b.dataset.hab === ui.habiller));
  $('#p-style').classList.toggle('cache', ui.habiller !== 'style');
  $('#p-effets').classList.toggle('cache', ui.habiller !== 'effets');
  if (ui.habiller === 'effets') rendrePanneauEffets(); else rendrePanneauStyle();
}
$('#bascule-habiller').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hab]');
  if (b) choisirHabiller(b.dataset.hab);
});
/** Le brief, en tête de l'onglet Consignes : c'est ce que Claude lit en premier. */
function blocBrief() {
  const b = P.brief;
  const rempli = ['objectif', 'public', 'ton', 'duree_visee', 'a_eviter', 'references'].some((k) => b[k]?.trim());
  const resume = [TYPES_VIDEO[b.type]?.nom, FORMATS[P.sortie.preset]?.ratio, b.duree_visee].filter(Boolean).map(esc).join(' · ');
  return `<h3>Le brief</h3><p>Ce que l’IA lit en premier : l’histoire, le public, le ton, la durée visée.</p>
    <button class="brief-carte${rempli ? ' rempli' : ''}" data-act="brief">${ic('texte')}<span><b>${rempli ? esc((b.objectif || b.ton || 'Brief rédigé').slice(0, 80)) : 'Écrire le brief'}</b><small>${resume || 'Genre de vidéo, format, durée…'}</small></span></button>`;
}
function rendrePanneauIA() {
  $('#p-ia').innerHTML = `${blocBrief()}<h3>Fichiers pour l’IA</h3><p>Ce qui doit guider la vidéo : images d’ambiance, logo, modèle 3D (Blender), police, PDF… L’IA les reçoit tous dans le pack.</p>
    ${zoneRefs(null, 'Images, logo, 3D, documents…')}${listeRefs(null)}
    <h3 style="margin-top:14px">Cases à créer</h3><p>Une case vide dans le montage, que l’IA remplira sur exactement cette durée. Clique : elle se place à la tête de lecture.</p>
    <div class="tuiles">${Object.entries(GENRES_BLOC).map(([k, v]) => `<button class="tuile t-case" data-case="${k}">${ic('case')}<span>${esc(v)}</span></button>`).join('')}</div>
    <h3>Notes pour l’IA</h3><p>Une consigne sur un moment du montage : texte à l’écran, zoom, musique… Elle ne change pas la durée.</p>
    <div class="tuiles">${Object.entries(GENRES_INDICATION).map(([k, v]) => `<button class="tuile t-note" data-note="${k}">${ic('drapeau')}<span>${esc(v)}</span></button>`).join('')}</div>`;
}
$('#p-ia').addEventListener('click', async (e) => {
  if (await actionRefs(e)) return;
  if (e.target.closest('[data-act="brief"]')) return feuilleBrief();
  const c = e.target.closest('[data-case]')?.dataset.case;
  const n = e.target.closest('[data-note]')?.dataset.note;
  if (c) ajouterCase(c);
  if (n) ajouterIndication(n);
});

/**
 * Les réponses dites au micro pour la voix off (des enregistrements « voix-off-… », pas des rushes) : média → {n, texte}
 * de la question. Leur vignette le dit (« Réponse 2 »), sinon rien ne les distingue d'une prise de voix off.
 */
function reponsesVoixOff() {
  let questions = [];
  try { questions = VO.etat()?.questions ?? []; } catch { /* la voix off n'est pas encore là */ }
  const r = new Map();
  questions.forEach((q, k) => { if (q.reponse?.media?.id && !q.reponse.media.retire) r.set(q.reponse.media.id, {n: k + 1, texte: q.texte}); });
  return r;
}
/** Les petites pastilles d'une vignette : ce que l'analyse a trouvé (Log, son à nettoyer…) et ce qui est déjà fait. */
function pastillesMedia(m, reponses = reponsesVoixOff()) {
  const p = [];
  const rep = reponses.get(m.id);
  if (rep) p.push(`<span class="pa vo" title="${esc(`Ta réponse à la question ${rep.n} de la voix off : « ${rep.texte} »`)}">${ic('dialogue')}Réponse ${rep.n}</span>`);
  // joint dans la conversation (une voix enregistrée, une musique, un logo, un rush) : son rôle, comme pour l'IA
  if (ui.introuvables?.has(m.id)) p.push('<span class="pa alerte" title="Le fichier n’est plus à sa place : « Retrouver… » en haut des médias">introuvable</span>');
  const conv = m.de_la_conversation;
  if (conv) p.push(`<span class="pa conv" title="Joint dans ta conversation avec l’IA, qui l’a reçu aussi">${ic(conv.role === 'voix' ? 'micro' : conv.role === 'musique' ? 'onde' : conv.role === 'logo' ? 'etincelle' : 'trombone')}${esc({voix: 'voix', musique: 'musique', logo: 'logo', rush: 'rush'}[conv.role] ?? 'joint')}</span>`);
  if (m.couleur?.profil && m.couleur.profil !== 'normal') p.push(`<span class="pa log" title="Couleurs de la caméra converties">${ic('palette')}${esc(m.couleur.camera === 'dlogm' ? 'D-Log M' : m.couleur.profil === 'lut' ? 'LUT' : m.couleur.profil === 'auto' ? 'Log' : 'Log')}</span>`);
  else if (m.mesures?.defauts?.some((d) => d.id === 'log')) p.push('<span class="pa alerte" title="Image grise et plate : sans doute filmé en Log. Ouvre le menu « … » pour la convertir.">Log ?</span>');
  if (m.clair) p.push(`<span class="pa vert" title="Voix claire faite">${ic('filtre')}clair</span>`);
  for (const d of (m.mesures?.defauts ?? []).filter((x) => x.id !== 'log' && !(m.clair && ['souffle', 'etouffe', 'echo'].includes(x.id))).slice(0, 2)) p.push(`<span class="pa" title="Analyse de Dérush">${esc(d.court)}</span>`);
  if (m.ia?.note) p.push(`<span class="pa ia" title="${esc(m.ia.resume ?? '')}">${'★'.repeat(borner(Math.round(Number(m.ia.note)) || 0, 0, 5))}</span>`);
  return p.length ? `<div class="pastilles">${p.join('')}</div>` : '';
}
const FORCES_VOIX = {auto: {nom: 'Auto'}, leger: {nom: 'Léger'}, doux: {nom: 'Doux'}, normal: {nom: 'Normal'}, fort: {nom: 'Fort'}};
const jauge = (v, gauche, droite) => `<div class="jauge-mesure"><i style="left:${Math.round(Math.min(1, Math.max(0, v ?? 0)) * 100)}%"></i></div><div class="jauge-legende"><span>${gauche}</span><span>${droite}</span></div>`;
/**
 * Tout le dérushage du réalisateur (Gemini ou ChatGPT) dans la fiche d'un média, replié : ce qui s'y dit, mot pour mot,
 * chaque passage avec ce qu'on y voit et entend, les textes lus à l'image, ce qui est à surveiller, son conseil. Un
 * temps se clique (le voir dans l'aperçu) ; « + » pose le passage au montage.
 */
function blocDerushage(m, dz) {
  if (!dz) return '';
  const t = (s) => esc(tc(s, fpsSrc(m)).slice(3, 8));
  const temps = (de, a) => `<button class="lien-temps" data-r="voir-passage" data-de="${Number(de)}" data-a="${Number(a ?? de)}" title="Le voir dans l’aperçu">${t(de)}${a != null && a > de ? ` → ${t(a)}` : ''}</button>`;
  const poser = (de, a) => (a > de ? `<button class="btn petit" data-r="poser-passage" data-de="${Number(de)}" data-a="${Number(a)}" title="Poser ce passage au montage">${ic('plus')}</button>` : '<i></i>');
  const rep = dz.repliques ?? [];
  const mom = dz.moments ?? [];
  const txt = dz.textes ?? [];
  const pb = dz.problemes ?? [];
  const compte = [mom.length ? `${mom.length} passage${mom.length > 1 ? 's' : ''}` : '', rep.length ? `${rep.length} réplique${rep.length > 1 ? 's' : ''}` : '', txt.length ? `${txt.length} texte${txt.length > 1 ? 's' : ''} lu${txt.length > 1 ? 's' : ''} à l’image` : ''].filter(Boolean).join(' · ');
  return `<details class="fiche-derushage"><summary>${ic('calques')}<b>Tout le dérushage de ${esc(dz.par)}</b><small>${esc(compte)}</small></summary>
      ${dz.sourd ? `<p class="dim">${ic('attention')} ${esc(dz.par)} n’a pas pu entendre ce média : ce qui suit vient des images seulement.</p>` : ''}
      ${dz.conseil ? `<p class="fiche-conseil">${ic('etincelle')}<span>${esc(dz.conseil)}</span></p>` : ''}
      ${[dz.lieu, dz.ambiance, dz.personnes].some(Boolean) ? `<p class="dim">${[dz.lieu, dz.ambiance, dz.personnes].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
      ${rep.length ? `<h5>Ce qui s’y dit</h5><div class="fiche-moments">${rep.map((r) => `<div class="moment">${temps(r.debut, r.fin)}<span>${r.qui ? `<em>${esc(r.qui)}</em> : ` : ''}« ${esc(r.texte)} »</span><b></b>${poser(r.debut, r.fin)}</div>`).join('')}</div>` : ''}
      ${mom.length ? `<h5>Passage par passage</h5><div class="fiche-moments">${mom.map((x) => `<div class="moment${x.interet <= 2 ? ' faible' : ''}">${temps(x.debut, x.fin)}<span>${esc(x.image)}${x.image && x.son ? ' · ' : ''}${x.son ? `<em>${esc(x.son)}</em>` : ''}</span><b title="L’intérêt de ce passage, de 1 à 5">${'★'.repeat(Math.min(5, Math.max(1, Number(x.interet) || 1)))}</b>${poser(x.debut, x.fin)}</div>`).join('')}</div>` : ''}
      ${txt.length ? `<h5>Lu à l’image</h5><div class="fiche-moments">${txt.map((x) => `<div class="moment">${temps(x.a)}<span>« ${esc(x.texte)} »</span><b></b><i></i></div>`).join('')}</div>` : ''}
      ${pb.length ? `<h5>À surveiller</h5><div class="fiche-moments">${pb.map((x) => `<div class="moment">${temps(x.debut, x.fin)}<span>${esc(x.quoi)}</span><b></b><i></i></div>`).join('')}</div>` : ''}
    </details>`;
}
/** La fiche d'un média : ce que Dérush a mesuré, ce que l'IA y voit, ses couleurs de caméra, sa voix claire, son texte. */
async function feuilleRush(m) {
  const mo = SRV.moteurs ?? {};
  const utilise = [...P.montage, ...P.superpositions].some((it) => it.media === m.id);
  let fiche = null;
  try { fiche = await api('GET', `/api/medias/${m.id}/fiche`); } catch { /* fiche indisponible : la feuille reste utile */ }
  const mes = fiche?.mesures;
  const im = mes?.image;
  const so = mes?.son;
  const ia = fiche?.ia;
  const tech = fiche?.technique ?? {};
  const profils = ui.profilsCouleur ?? (ui.profilsCouleur = (await api('GET', '/api/couleurs/profils').catch(() => ({profils: []}))).profils);
  const suggere = im?.profil_suggere;
  const choisi = m.couleur?.camera === 'dlogm' ? 'dlogm' : m.couleur?.profil ?? (suggere?.id ?? 'normal');
  const format = m.type === 'video' ? [`${m.largeur}×${m.hauteur}`, `${arrondi(m.fps, 2)} i/s`, tech.codec ? `${String(tech.codec).toUpperCase()}${tech.bits ? ` ${tech.bits} bits` : ''}` : null, m.hdr ? 'HDR' : null, tech.fps_variable ? 'cadence variable' : null].filter(Boolean).join(' · ') : m.type === 'image' ? `Photo · ${m.largeur}×${m.hauteur}` : 'Son';
  const sectionMesures = mes ? `<div class="fiche-bloc"><h4>${ic('oeil')}Ce que Dérush a mesuré</h4>
      ${(mes.defauts ?? []).length ? `<ul class="fiche-defauts">${mes.defauts.map((d) => `<li>${ic('attention')}<span>${esc(d.texte)}</span></li>`).join('')}</ul>` : '<p class="dim fiche-ok">Rien à signaler : image et son propres.</p>'}
      ${im ? `<div class="fiche-mesures"><div><small>Exposition</small>${jauge(im.exposition, 'sombre', 'claire')}</div><div><small>Contraste</small>${jauge(Math.min(1, im.contraste / 0.9), 'plat', 'fort')}</div><div><small>Couleur</small>${jauge(Math.min(1, im.saturation / 0.6), 'terne', 'vive')}</div></div>` : ''}
      ${so ? `<p class="dim fiche-son">${[so.voix_dbfs != null ? `Voix vers ${Math.round(so.voix_dbfs)} dB` : null, so.fond_dbfs != null ? `fond vers ${Math.round(so.fond_dbfs)} dB` : null, so.brillance_db != null ? `aigus ${so.brillance_db > -15 ? 'présents' : so.brillance_db > -17 ? 'corrects' : 'faibles'}` : null, so.traine_db != null ? `écho ${so.traine_db > -17 ? 'marqué' : so.traine_db > -22 ? 'léger' : 'faible'}` : null].filter(Boolean).join(' · ')}</p>` : ''}</div>` : `<div class="fiche-bloc"><h4>${ic('oeil')}Ce que Dérush a mesuré</h4><p class="dim">Les mesures arrivent pendant la préparation du média.</p></div>`;
  const sectionIA = `<div class="fiche-bloc ia"><h4>${ic('etincelle')}${ia?.moteur === 'gemini' ? 'Ce que Gemini, le réalisateur, y voit et entend' : ia?.moteur === 'chatgpt' ? 'Ce que ChatGPT y voit et entend' : 'Ce que ton IA y voit'}</h4>${ia ? `
      <p class="fiche-resume">${esc(ia.resume)}</p>
      ${ia.contenu?.length ? `<div class="fiche-tags">${ia.contenu.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${ia.moments?.length ? `<div class="fiche-moments">${ia.moments.map((mo2, k) => `<div class="moment"><button class="lien-temps" data-r="voir-moment" data-k="${k}" title="Le voir dans l’aperçu">${esc(tc(mo2.debut, fpsSrc(m)).slice(3, 8))} → ${esc(tc(mo2.fin, fpsSrc(m)).slice(3, 8))}</button><span>${esc(mo2.quoi)}</span><b>${'★'.repeat(borner(Math.round(Number(mo2.force)) || 0, 0, 5))}</b><button class="btn petit" data-r="poser-moment" data-k="${k}" title="Poser ce passage au montage">${ic('plus')}</button></div>`).join('')}</div>` : ''}
      ${ia.defauts?.length ? `<p class="dim">${ic('attention')} ${ia.defauts.map(esc).join(' · ')}</p>` : ''}
      ${ia.usage ? `<p class="dim">${ic('film')} ${esc(ia.usage)}</p>` : ''}
      <button class="cl-lien" data-r="analyser">${ic('maj')}Refaire l’analyse${analyseHollywood() ? ` avec ${esc(nomRealisateur())}` : ''}</button>` : analyseHollywood() && m.type !== 'image' ? `<p class="dim">Mode Hollywood : ${esc(nomRealisateur())}, le réalisateur, regarde et écoute ce média en entier et te dit ce qu’il contient, ce qui s’y dit, ses meilleurs moments et ses défauts. Ton IA de montage s’en servira aussi.</p><button class="btn" data-r="analyser">${ic('oeil')}Analyser avec ${esc(nomRealisateur())}</button>` : `<p class="dim">Ton IA regarde ce média (12 images et ce qui s’y dit) et te dit ce qu’il contient, ses meilleurs moments et ses défauts, sans que tu le mettes dans la timeline. Ton IA de montage s’en servira aussi.</p><button class="btn" data-r="analyser">${ic('oeil')}Analyser avec ${esc(nomIA())}</button>`}${blocDerushage(m, fiche?.derushage)}</div>`;
  const sectionCouleur = m.type === 'video' ? `<div class="fiche-bloc"><h4>${ic('palette')}Couleurs de la caméra</h4>
      ${suggere && !m.couleur ? `<p class="fiche-suggestion">${ic('etincelle')}Dérush pense que ce rush est filmé en <b>${esc(suggere.nom)}</b> (${esc(suggere.pourquoi)}).</p>` : ''}
      <div class="rangee" style="gap:8px;flex-wrap:wrap"><select id="profil-couleur">${profils.map((x) => option(x.id, x.nom, x.id === choisi)).join('')}</select><button class="btn" data-r="choisir-lut" title="Le fichier .cube que donne le fabricant de ta caméra">${ic('trombone')}LUT officiel…</button></div>
      <p class="dim" id="conseil-profil"></p>
      <div class="apercu-couleur"><img id="img-profil" alt=""><div class="legende"><span>Avant</span><span>Après</span></div></div>
      <div class="rangee"><span class="espace"></span><button class="btn principal" data-r="appliquer-couleur">${ic('coche')}Appliquer à ce rush</button></div></div>` : '';
  const sectionVoix = m.audio ? `<div class="fiche-bloc"><h4>${ic('voix')}Le son</h4>
      <div class="moteur"><div class="rond" style="background:rgba(48,209,88,.14);color:var(--vert)">${ic('filtre')}</div><div class="desc"><b>Voix claire</b><small>${m.clair ? `Faite (${esc(FORCES_VOIX[m.clair.force]?.nom ?? '')}${m.clair.echo ? ', écho réduit' : ''}) : choisis « Voix claire » dans le son d’un plan.` : 'Retire le souffle et l’écho, rend une voix étouffée plus claire, à un bon volume. Sur ton ordinateur.'}</small></div><button class="btn${m.clair ? '' : ' vert'}" data-r="voix-claire">${m.clair ? 'Refaire' : 'Nettoyer'}</button></div>
      <div class="moteur"><div class="rond" style="background:rgba(10,132,255,.15);color:var(--bleu)">${ic('texte')}</div><div class="desc"><b>Texte mot à mot</b><small>${m.transcription ? `${Number(m.transcription.mots) || 0} mots (${esc(m.transcription.moteur)})` : 'Pour couper au mot près et donner les sous-titres à l’IA.'}</small></div><button class="btn${m.transcription ? '' : ' bleu'}" data-r="texte">${m.transcription ? 'Refaire' : 'Transcrire'}</button></div>
      <div class="moteur"><div class="rond" style="background:rgba(255,255,255,.08)">${ic('voix')}</div><div class="desc"><b>Isoler la voix</b><small>${m.voix ? 'Fait : la voix et le fond sont séparés.' : mo.voix?.ok ? 'Sépare la voix de la musique et du bruit (Demucs, sur ton ordinateur).' : esc(mo.voix?.pourquoi ?? '')}</small></div><button class="btn" data-r="voix"${mo.voix?.ok ? '' : ' disabled'}>${m.voix ? 'Refaire' : 'Isoler'}</button></div></div>` : '';
  const f = feuille(`<h3>${esc(m.nom)}</h3><p class="sous-titre">${esc(format)} · ${tc(m.duree, fpsSrc(m)).slice(m.duree >= 3600 ? 0 : 3, 8)}${fiche?.version ? ` · ${esc(fiche.version.raison)}` : ''}</p>
    <div class="fiche">${sectionIA}${sectionMesures}${sectionCouleur}${sectionVoix}</div>
    ${m.etat === 'erreur' ? `<div class="moteur"><div class="rond" style="background:rgba(255,69,58,.15);color:var(--accent)">${ic('attention')}</div><div class="desc"><b>${illisible(m) ? 'Ce fichier ne se lit pas' : 'Préparation incomplète'}</b><small title="${esc(m.erreur ?? '')}">${esc(illisible(m) ? 'Dérush n’a pas pu en faire l’aperçu : il ne peut pas aller dans le montage.' : `À refaire : ${etapesRatees(m).join(', ') || 'une étape'}. Tu peux quand même le regarder et le monter.`)}</small></div><button class="btn" data-r="reessayer">Réessayer</button></div>` : ''}
    <div class="pied"><button class="btn" data-r="retirer"${utilise ? ' disabled title="Utilisé dans le montage"' : ''}>${ic('poubelle')}Retirer du projet</button><span class="espace"></span><button class="btn principal" data-r="fermer">OK</button></div>`, true);
  let lutChoisi = m.couleur?.lut_fichier ?? null;
  let minuteurProfil = 0;
  const majProfil = () => {
    const sel = $('#profil-couleur', f);
    if (!sel) return;
    const p = profils.find((x) => x.id === sel.value);
    $('#conseil-profil', f).textContent = sel.value === 'lut' ? (lutChoisi ? `LUT : ${lutChoisi.split(/[\\/]/).pop()}` : 'Choisis le fichier .cube de ta caméra.') : p?.conseil ?? (p?.formule && sel.value !== 'normal' ? 'Conversion calculée d’après la formule du fabricant, vers des couleurs normales (Rec.709).' : '');
    const img = $('#img-profil', f);
    const profil = sel.value === 'dlogm' && lutChoisi ? 'lut' : sel.value;
    // une adresse par réglage : un profil déjà vu revient tout de suite (la fenêtre a gardé l'image) ; et quand on
    // descend la liste au clavier, seul le dernier choix est demandé (un quart de seconde après)
    const src = `${urlMedia(m.id, 'couleur-apercu')}&profil=${encodeURIComponent(profil)}${profil === 'lut' && lutChoisi ? `&lut=${encodeURIComponent(lutChoisi)}` : ''}`;
    clearTimeout(minuteurProfil);
    minuteurProfil = setTimeout(() => { if (img.isConnected && img.getAttribute('src') !== src) img.src = src; }, img.getAttribute('src') ? 250 : 0);
  };
  majProfil();
  $('#profil-couleur', f)?.addEventListener('change', majProfil);
  f.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-r]')?.dataset.r;
    if (!a) return;
    if (a === 'fermer') return fermerFeuille();
    if (a === 'texte') return feuilleTexte(m);
    if (a === 'analyser') { fermerFeuille(); return analyserMedias([m.id]); }
    if (a === 'voix-claire') { fermerFeuille(); return feuilleVoixClaire([m.id]); }
    // un passage du dérushage complet : le voir dans l'aperçu (entrée et sortie posées), ou le poser au montage
    if (a === 'voir-passage' || a === 'poser-passage') {
      const el = e.target.closest('[data-de]');
      const de = Number(el?.dataset.de);
      const jusqua = Number(el?.dataset.a);
      if (!Number.isFinite(de)) return;
      fermerFeuille();
      if (a === 'poser-passage' && Number.isFinite(jusqua) && jusqua > de) return poserPassages([{media: m.id, debut: de, fin: jusqua}]);
      chargerRush(m.id, de, Number.isFinite(jusqua) && jusqua > de ? jusqua : null);
      return;
    }
    if (a === 'voir-moment' || a === 'poser-moment') {
      const mo2 = ia?.moments?.[Number(e.target.closest('[data-k]').dataset.k)];
      if (!mo2) return;
      fermerFeuille();
      chargerRush(m.id, mo2.debut, mo2.fin);
      if (a === 'poser-moment') setTimeout(() => poserMedia(m.id), 60);
      return;
    }
    if (a === 'choisir-lut') {
      const r = await choisirSurOrdinateur('lut').catch(() => null);
      const c = r?.chemins?.find((x) => /\.cube$/i.test(x));
      if (!c) return note('Choisis un fichier .cube.', true);
      lutChoisi = c;
      const sel = $('#profil-couleur', f);
      if (sel.value !== 'dlogm') sel.value = 'lut';
      return majProfil();
    }
    try {
      if (a === 'appliquer-couleur') {
        const profil = $('#profil-couleur', f).value;
        await api('POST', `/api/medias/${m.id}/couleur`, {profil, lut_fichier: profil === 'lut' || profil === 'dlogm' ? lutChoisi : null});
        note(profil === 'normal' ? 'Couleurs d’origine : l’aperçu se refait.' : 'Couleurs converties : l’aperçu et la version pour l’IA se refont (quelques secondes).');
      }
      if (a === 'voix') { await api('POST', `/api/medias/${m.id}/voix`); note('Séparation de la voix lancée.'); }
      if (a === 'reessayer') await api('POST', `/api/medias/${m.id}/preparer`);
      if (a === 'retirer') {
        if (!confirm(`Retirer « ${m.nom} » du projet ? Le fichier n’est pas supprimé.`)) return;
        await api('DELETE', `/api/medias/${m.id}`);
        P.medias = P.medias.filter((x) => x.id !== m.id);
        if (ui.src.id === m.id) { ui.src = {id: null, entree: null, sortie: null, vue0: 0, vue1: 1}; vRush.removeAttribute('src'); }
        rendreRushes();
        majVue();
      }
      fermerFeuille();
      suivreFile();
    } catch (err) { note(err.message, true); }
  });
}

/** La voix claire de quelques médias : la force (doux, normal, fort) et l'écho. Si `plan` est donné, il passe à « Voix claire ». */
async function feuilleVoixClaire(ids, plan = null) {
  const liste = ids.map(media).filter((m) => m?.audio);
  if (!liste.length) return note('Ces médias n’ont pas de son.', true);
  let fiche = null;
  try { fiche = await api('GET', `/api/medias/${liste[0].id}/fiche`); } catch { /* sans fiche, l'écho reste proposé */ }
  const echoOk = fiche?.echo_possible !== false;
  ui.forceVoix ??= 'auto';
  const choixMoteurs = {auto: 'Automatique', maxine: 'NVIDIA Maxine', broadcast: 'NVIDIA Broadcast · Studio Voice', clearvoice: 'ClearerVoice', classique: 'Voix claire classique'};
  const f = feuille(`<h3>Voix claire</h3><p class="sous-titre">${liste.length > 1 ? `${liste.length} médias` : esc(liste[0].nom)} · Traitement sur ton ordinateur. Écoute ensuite la piste « Voix claire » dans ton montage.</p>
    <label class="rangee">Moteur <select id="vc-moteur">${Object.entries(choixMoteurs).filter(([id]) => id === 'auto' || id === 'classique' || fiche?.moteurs_voix?.[id]).map(([id, nom]) => `<option value="${id}"${fiche?.moteur_voix === id ? ' selected' : ''}>${esc(nom)}</option>`).join('')}</select></label>
    <label class="rangee"><input type="checkbox" id="vc-memoriser"> Utiliser ce moteur pour mes prochains montages</label>
    <div class="forces">${[['auto', 'Auto', 'Dérush mesure le son : une voix déjà nettoyée par le téléphone est seulement rendue plus nette.'], ['doux', 'Doux', 'Retire le souffle léger, garde l’ambiance.'], ['normal', 'Normal', 'Voix filmée : souffle retiré, voix claire et posée.'], ['fort', 'Fort', 'Son très sale (rue, salle, ventilation) : silence net entre les phrases.']].map(([k, n, a]) => `<button class="force${ui.forceVoix === k ? ' actif' : ''}" data-force="${k}"><b>${n}</b><small>${a}</small></button>`).join('')}</div>
    <label class="rangee case-echo"><input type="checkbox" id="vc-echo"${echoOk ? '' : ' disabled'}> <span><b>Réduire l’écho de la pièce</b><small>${echoOk ? 'Pour une voix qui résonne (salle, couloir). Un peu plus long : quelques secondes par minute de son.' : 'Installe le moteur « Voix » (Réglages › Moteurs) pour l’activer.'}</small></span></label>
    <p class="dim" style="font-size:11.5px">${ic('oreille')} Dérush prépare une piste à −16 LUFS et la recale sur les lèvres. Tu peux reprendre le son original à tout moment. Studio Voice retravaille le timbre. Maxine réduit le bruit et peut aussi atténuer la réverbération.</p>
    <div class="pied"><button class="btn" data-fermer>Annuler</button><span class="espace"></span><button class="btn principal" data-go>${ic('filtre')}Nettoyer ${liste.length > 1 ? `${liste.length} médias` : 'la voix'}</button></div>`);
  f.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-force]');
    if (b) { ui.forceVoix = b.dataset.force; $$('.force', f).forEach((x) => x.classList.toggle('actif', x === b)); return; }
    if (!e.target.closest('[data-go]')) return;
    const echo = $('#vc-echo', f).checked;
    try {
      for (const m of liste) await api('POST', `/api/medias/${m.id}/voix-claire`, {force: ui.forceVoix, echo, moteur: $('#vc-moteur', f).value, memoriser: $('#vc-memoriser', f).checked});
      if (plan) { const it = item(plan) ?? dessus(plan); if (it) ui.voixClaireAttendue = {plan: it.id, media: it.media}; }
      fermerFeuille();
      note(liste.length > 1 ? `Voix claire lancée pour ${liste.length} médias.` : 'Voix claire lancée : quelques secondes à quelques minutes.');
      suivreFile();
    } catch (err) { note(err.message, true); }
  });
}

/** L'analyse par l'IA de quelques médias (ou de tous), sans les mettre dans la timeline. */
/** Mode Hollywood allumé (et Gemini branché) : c'est Gemini, le réalisateur, qui analyse en regardant et en écoutant. */
const analyseHollywood = () => !!(ui.claude?.hollywood?.ok && ui.claude?.hollywood?.actif && ui.claude?.hollywood?.realisateur !== null);
/** « Gemini » ou « ChatGPT » : le réalisateur du Mode Hollywood, celui qui analyse un média en entier. */
const nomRealisateur = () => ui.claude?.hollywood?.realisateur ?? 'Gemini';
/** ChatGPT peut-il dérusher lui-même, images et son (Codex connecté, un modèle qui entend : GPT-6.3 Astra) ? */
const chatgptRegarde = () => !!ui.claude?.oeil_chatgpt?.pret;
/**
 * Hors du Mode Hollywood, quand ChatGPT sait regarder et écouter : la personne choisit qui analyse ses médias. Renvoie
 * « chatgpt », « ia » (l'IA de « Qui monte ? », sur des planches et le texte) ou null (fermé sans choisir).
 */
function choisirQuiAnalyse(ids) {
  return new Promise((ok) => {
    let choix = null;
    const n = ids.length;
    const modele = ui.claude?.oeil_chatgpt?.nom ?? 'GPT-6.3 Astra';
    const f = feuille(`<h3>Qui regarde ${n > 1 ? `tes ${n} médias` : 'ce média'} ?</h3>
      <p class="sous-titre">ChatGPT (${esc(modele)}) ouvre chaque vidéo en entier : il regarde les images et écoute le son lui-même, les paroles mot pour mot, la musique, les bruits. Avec ton forfait ChatGPT, une demi-minute à deux minutes par média. ${iaPrete() ? `${esc(nomIA())} regarde seulement douze images par vidéo et le texte : plus rapide, sans le son.` : ''}</p>
      <div class="pied"><button class="btn" data-fermer>Annuler</button><span class="espace"></span>${iaPrete() ? `<button class="btn" data-choix="ia">${esc(`${nomIA()}, sur les planches`)}</button>` : ''}<button class="btn bleu" data-choix="chatgpt">${ic('oreille')}ChatGPT regarde et écoute</button></div>`);
    f.avantFermeture = () => { ok(choix); };
    f.addEventListener('click', (e) => { const k = e.target.closest('[data-choix]')?.dataset.choix; if (!k) return; choix = k; fermerFeuille(); });
  });
}
async function analyserMedias(ids) {
  const hw = analyseHollywood();
  // sans Mode Hollywood : ChatGPT, s'il sait regarder et écouter, est proposé à côté de l'IA de « Qui monte ? »
  let chatgpt = false;
  if (!hw && chatgptRegarde()) {
    const choix = await choisirQuiAnalyse(ids);
    if (!choix) return;
    chatgpt = choix === 'chatgpt';
  }
  if (!hw && !chatgpt && !iaPrete()) return feuilleConnexions();
  const qui = chatgpt ? 'ChatGPT' : nomRealisateur();
  try {
    await api('POST', '/api/medias/analyser', {ids, moteur: chatgpt ? 'chatgpt-oeil' : hw ? 'gemini-oeil' : moteurIA()});
    ui.analyseIA = {etat: 'en_cours', ids, depuis_s: 0};
    note(hw || chatgpt ? `${qui}${hw ? ', le réalisateur,' : ''} regarde et écoute ${ids.length > 1 ? `tes ${ids.length} médias` : 'ce média'} en entier. Tu peux continuer pendant ce temps.` : `${nomIA()} regarde ${ids.length > 1 ? `tes ${ids.length} médias` : 'ce média'} : planches d’images et texte. Tu peux continuer pendant ce temps.`);
    suivreAnalyse();
  } catch (err) { note(err.message, true); }
}
let minuterieAnalyse = null;
async function suivreAnalyse() {
  clearTimeout(minuterieAnalyse);
  let a = null;
  try { a = await api('GET', '/api/medias/analyse'); } catch { /* on réessaie */ }
  ui.analyseIA = a?.etat ? a : null;
  let bande = $('#bande-analyse');
  if (!ui.analyseIA) { bande?.remove(); return; }
  if (!bande) {
    bande = document.createElement('div');
    bande.id = 'bande-analyse';
    bande.className = 'bande-analyse';
    $('#p-medias').insertBefore(bande, $('#grille-medias'));
  }
  if (a.etat === 'en_cours') {
    bande.innerHTML = `${ill('bobine')}<div><b>${esc(a.nom_ia ?? nomIA())} analyse ${a.ids.length} média${a.ids.length > 1 ? 's' : ''}</b><small>${esc(a.etape ?? 'Il regarde les planches et lit les textes')} · ${minSec(a.depuis_s)}</small></div><button class="icone-btn" data-analyse="arreter" title="Arrêter l’analyse">${ic('stop', 'plein')}</button>`;
    minuterieAnalyse = setTimeout(suivreAnalyse, 2000);
  } else if (a.etat === 'fini') {
    bande.innerHTML = `${ic('coche')}<div><b>Analyse finie</b><small>Ouvre le menu « … » d’un média pour lire ce que ${esc(a.nom_ia ?? nomIA())} y voit. Ton IA de montage s’en servira.</small></div><button class="icone-btn" data-analyse="fermer" title="Fermer">${ic('fermer')}</button>`;
    natif('attention');
    await suivreFile();
  } else {
    bande.innerHTML = `${ic('attention')}<div><b>L’analyse n’a pas abouti</b><small>${esc(a.erreur ?? '')}</small></div><button class="icone-btn" data-analyse="fermer" title="Fermer">${ic('fermer')}</button>`;
  }
}
$('#p-medias').addEventListener('click', async (e) => {
  // la bande de Gemini (Mode Hollywood) : l'arrêter, ou la fermer
  const oe = e.target.closest('[data-oeil]')?.dataset.oeil;
  if (oe === 'arreter') { try { await api('POST', '/api/gemini/oeil/arreter'); note('Gemini s’arrête : les rushes déjà vus le restent.'); } catch (err) { note(err.message, true); } return suivreFile(); }
  if (oe === 'fermer') { ui.oeilFerme = $('#bande-oeil')?.dataset.cle ?? null; $('#bande-oeil')?.remove(); return; }
  const a = e.target.closest('[data-analyse]')?.dataset.analyse;
  if (!a) return;
  if (a === 'arreter') await api('POST', '/api/medias/analyse/arreter').catch(() => {});
  else await api('POST', '/api/medias/analyse/oublier').catch(() => {});
  ui.analyseIA = null;
  $('#bande-analyse')?.remove();
});
// =====================================================================
// Lecteur : il montre le montage ; cliquer un média l'ouvre en aperçu (comme dans CapCut)
// =====================================================================
const vRush = $('#v-rush');
const PV = [$('#v-a'), $('#v-b')];
const vDessus = $('#v-dessus');
const aSon = $('#a-son');
const aVoix = $('#a-voix'); // un son posé par-dessus le montage : une voix off, une musique
// Les sons posés par-dessus (voix off, musique) s'entendent tous ensemble : un lecteur chacun. #a-voix est le premier ;
// les autres sont créés quand plusieurs sons se chevauchent, et resservent ensuite.
const LECTEURS_SONS = [aVoix];
const sonsDessus = new Map(); // id du son posé par-dessus → son lecteur
function lecteurSon(id) {
  let a = sonsDessus.get(id);
  if (a) return a;
  const pris = new Set(sonsDessus.values());
  a = LECTEURS_SONS.find((x) => !pris.has(x));
  if (!a) { a = document.createElement('audio'); a.preload = 'auto'; aVoix.after(a); LECTEURS_SONS.push(a); }
  sonsDessus.set(id, a);
  return a;
}
/** Tous les lecteurs du montage : la pause, la sourdine et le changement de projet les prennent tous. */
const lecteursMontage = () => [...PV, vDessus, aSon, ...LECTEURS_SONS];
// Le volume d'un lecteur, en dB comme dans la vidéo finale (10^(dB/20)). Au-dessus de 0 dB, le lecteur passe par l'audio
// de la page, où le gain peut dépasser 1 ; il y reste ensuite (un lecteur branché ne se débranche plus). Les autres ne
// changent pas de chemin.
const AUDIO_PAGE = {ctx: null, gains: new Map()};
function reglerSon(el, db, muet, facteur = 1) {
  const g = 10 ** ((Number(db) || 0) / 20) * borner(Number(facteur), 0, 1);
  let n = AUDIO_PAGE.gains.get(el);
  if (!n && g > 1.001 && !muet) {
    try {
      AUDIO_PAGE.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      n = AUDIO_PAGE.ctx.createGain();
      AUDIO_PAGE.ctx.createMediaElementSource(el).connect(n).connect(AUDIO_PAGE.ctx.destination);
      AUDIO_PAGE.gains.set(el, n);
    } catch {
      n = null; // pas d'audio de la page : le lecteur reste à son volume le plus fort
    }
  }
  el.muted = !!muet;
  if (!n) { el.volume = borner(g, 0, 1); return; }
  el.volume = 1;
  n.gain.value = muet ? 0 : g;
  if (AUDIO_PAGE.ctx.state === 'suspended') AUDIO_PAGE.ctx.resume().catch(() => {});
}
function definirMode(mode) {
  if (ui.vue !== 'montage' && mode === 'rush') montrerVue('montage');
  if (mode === ui.mode && ui.modeFixe) return majVue();
  ui.mode = mode;
  ui.modeFixe = true;
  if (mode === 'rush') {
    progPause();
  } else {
    vRush.pause();
  }
  majVue();
  rendreRushes();
}
const ouvrirApercu = (id, entree = null, sortie = null) => chargerRush(id, entree, sortie, true);
const fermerApercu = () => definirMode('montage');
function majVue() {
  const rush = ui.mode === 'rush';
  const m = rush ? media(ui.src.id) : null;
  vRush.classList.toggle('cache', !rush || !m || m.type !== 'video');
  SCENE.el.classList.toggle('cache', rush);
  if (!rush) majScene();
  $('#onde-grande').classList.toggle('cache', !rush || !m || m.type !== 'audio');
  const img = $('#i-fixe');
  if (rush && m?.type === 'image') {
    const url = urlMedia(m.id, 'lecture');
    if (img.dataset.src !== url) { img.src = url; img.dataset.src = url; }
    img.classList.remove('cache');
  } else img.classList.add('cache');
  $('#bande').classList.toggle('cache', !rush);
  if (rush) {
    PV.forEach((v) => v.classList.add('cache'));
    vDessus.classList.add('cache');
    $('#i-dessus').classList.add('cache');
    $('#carte').classList.add('cache');
    $('#indic-ecran').innerHTML = '';
    majZones();
    $('#vis-titre').innerHTML = m ? `<span class="puce-apercu">Aperçu · ${esc(m.nom)}<button data-a="fermer-apercu" title="Revenir au montage (Échap)">Retour au montage</button></span>` : '';
    majSourceUI();
  } else {
    progAfficher();
  }
  rendreActionsLecteur();
  afficherVide();
  majCadre();
  majBoutonLire();
}
/** Boutons à droite sous le lecteur : « Ajouter au montage » en aperçu, « Couper ici » sur le montage. */
function rendreActionsLecteur() {
  const box = $('#actions-lecteur');
  let cle = 'vide';
  let html = '';
  if (ui.mode === 'rush') {
    const m = media(ui.src.id);
    if (m) {
      const {entree: a, sortie: b} = ui.src;
      const choix = a != null || b != null;
      cle = `rush:${m.id}:${a}:${b}`;
      html = `${choix ? `<span class="duree">${dureeLisible((b ?? m.duree) - (a ?? 0))}</span><button class="btn petit" data-a="effacer-choix" title="Reprendre tout le média (X)">Tout le média</button>` : ''}
        ${choix && m.type !== 'image' ? `<button class="btn petit" data-a="extraire" title="Copier ce passage dans un fichier à part, sans perte de qualité. Le rush et le montage ne changent pas.">${ic('copier')}Extraire</button>` : ''}
        ${m.type === 'video' ? `<button class="btn petit" data-a="higgsfield" title="Effets spéciaux Higgsfield sur le passage choisi" aria-label="VFX · Effets spéciaux Higgsfield">${logo('higgsfield', 17)}VFX</button>` : ''}
        <button class="btn petit" data-a="dessus" title="Poser par-dessus le montage, à la tête de lecture (⇧E)">${ic('calques')}Par-dessus</button>
        <button class="btn petit principal" data-a="ajouter" title="Ajouter au montage (E)">${ic('plus')}${choix ? 'Ajouter ce passage' : 'Ajouter au montage'}</button>`;
    }
  } else if (seq.segs.length) {
    cle = 'montage';
    html = `<button class="btn petit" data-a="couper" title="Couper le plan à la tête de lecture (S ou ⌘B)">${ic('ciseaux')}Couper ici</button>`;
  }
  if (box.dataset.cle === cle) return;
  box.dataset.cle = cle;
  box.innerHTML = html;
}
function majBoutonLire() {
  const lecture = ui.mode === 'rush' ? !vRush.paused : prog.lecture;
  $('#b-lire').innerHTML = ic(lecture ? 'pause' : 'lire', 'plein');
}

// ——— Rush ———
function chargerRush(id, entree = null, sortie = null, basculer = true) {
  const m = media(id);
  if (!m) return;
  const meme = ui.src.id === id;
  ui.src = {id, entree, sortie, vue0: 0, vue1: m.duree};
  if (!meme) {
    vRush.src = urlMedia(id, 'lecture');
    ui.texteSpans = null;
  }
  if (entree != null && sortie != null) {
    const vis = Math.min(m.duree, Math.max(8, (sortie - entree) * 3));
    ui.src.vue0 = borner(entree - (vis - (sortie - entree)) / 2, 0, Math.max(0, m.duree - vis));
    ui.src.vue1 = ui.src.vue0 + vis;
    vRush.currentTime = entree;
  }
  Promise.all(['ondes', 'analyse', 'mots', 'cadrage'].map((k) => charger(k, m))).then(() => {
    if (ui.src.id !== id) return;
    if (!meme || !ui.texteSpans) rendreTexte();
    majSourceUI();
    majCadre();
  });
  rendreRushes();
  if (basculer) definirMode('rush');
  else majVue();
}
function seekRush(t) {
  const m = media(ui.src.id);
  if (!m) return;
  vRush.currentTime = borner(t, 0, Math.max(0, m.duree - 0.001));
  majSourceUI();
}
function majSourceUI() {
  const m = media(ui.src.id);
  if (ui.mode === 'rush') { majBoutonLire(); rendreActionsLecteur(); }
  majTexteAction();
  if (!m) {
    if (ui.mode === 'rush') $('#tc').innerHTML = '';
    dessinerBande();
    return;
  }
  const f = fpsSrc(m);
  const t = vRush.currentTime || 0;
  if (ui.mode === 'rush') $('#tc').innerHTML = `${tc(t, f)}<small>image ${versImage(t, f)} · aperçu du média</small>`;
  dessinerBande();
  dessinerOndeGrande();
  surlignerMotCourant();
  majCadre();
}
/** Sous le texte : le passage choisi, avec « Ajouter au montage ». */
function majTexteAction() {
  if (ui.texteVue === 'montage') return;
  const box = $('#texte-action');
  const m = media(ui.src.id);
  const {entree: a, sortie: b} = ui.src;
  if (!m || (a == null && b == null)) {
    if (box.dataset.cle) { box.dataset.cle = ''; box.classList.add('cache'); }
    return;
  }
  const cle = `${m.id}:${a}:${b}:${C.mots.has(m.id)}`;
  if (box.dataset.cle === cle) return;
  box.dataset.cle = cle;
  const mots = C.mots.get(m.id);
  const t = mots ? texteDesMots(motsEntre(mots, a ?? 0, b ?? m.duree).filter((w) => !w.ev)) : '';
  box.innerHTML = `${t ? `<div class="extrait">« ${esc(t.length > 170 ? `${t.slice(0, 169)}…` : t)} »</div>` : ''}
    <button class="btn principal" style="width:100%" data-a="ajouter" title="Ajouter au montage (E)">${ic('plus')}Ajouter au montage · ${dureeLisible((b ?? m.duree) - (a ?? 0))}</button>
    <div class="rangee" style="justify-content:space-between;margin-top:4px"><button class="btn lien" data-a="effacer-choix" title="Ne rien choisir (X)">Annuler le choix</button><button class="btn lien" data-a="dessus" title="Poser par-dessus le montage (⇧E)">Poser par-dessus</button></div>`;
  box.classList.remove('cache');
}
function marquerEntree() {
  const m = media(ui.src.id);
  if (!m) return;
  ui.src.entree = surGrille(vRush.currentTime, fpsSrc(m));
  if (ui.src.sortie != null && ui.src.sortie <= ui.src.entree) ui.src.sortie = null;
  majSourceUI();
  marquerSelectionTexte();
}
function marquerSortie() {
  const m = media(ui.src.id);
  if (!m) return;
  const f = fpsSrc(m);
  // la fin inclut l'image affichée (comme dans les logiciels de montage)
  ui.src.sortie = Math.min(m.duree, surGrille(vRush.currentTime, f) + 1 / f);
  if (ui.src.entree != null && ui.src.entree >= ui.src.sortie) ui.src.entree = null;
  majSourceUI();
  marquerSelectionTexte();
}
function effacerChoix() {
  ui.src.entree = null;
  ui.src.sortie = null;
  majSourceUI();
  marquerSelectionTexte();
}
function indexInsertion() {
  if (ui.sel?.type === 'item') {
    const k = P.montage.findIndex((it) => it.id === ui.sel.id);
    if (k >= 0) return k + 1;
  }
  const s = segmentA(seq, prog.t);
  return s ? s.k + 1 : P.montage.length;
}
/** Le passage à poser : celui choisi dans l'aperçu de ce média, sinon le média entier. */
function passageDe(m) {
  const f = fpsSrc(m);
  if (m.type === 'image') return {a: 0, b: 3, choisi: false};
  // la fin du média, sur la grille des images (sinon le dernier plan dépasserait la vidéo d'une fraction d'image)
  const finMedia = Math.max(1 / f, Math.floor(m.duree * f + 1e-6) / f);
  const choisi = ui.src.id === m.id && (ui.src.entree != null || ui.src.sortie != null);
  const a = choisi ? ui.src.entree ?? 0 : 0;
  const b = Math.min(finMedia, choisi ? ui.src.sortie ?? finMedia : finMedia);
  if (b - a < 1 / f - 1e-6) { note('Le passage choisi est vide.', true); return null; }
  return {a, b, choisi};
}
/** Copie le passage choisi dans un fichier à part, sans le réencoder (lib/passages.mjs) : ni le rush ni le montage ne changent. */
async function extraireLePassage() {
  const m = media(ui.src.id);
  if (!m || m.type === 'image') return;
  if (illisible(m)) return note(`« ${m.nom} » ne se lit pas : ouvre son menu « … » pour réessayer.`, true);
  const p = passageDe(m);
  if (!p) return;
  if (ui.extraction) return note('Un passage se copie déjà : un instant.');
  ui.extraction = true;
  const patience = setTimeout(() => note('Le passage se copie…'), 700);
  try {
    const r = await api('POST', '/api/gestes/extraire', {media: m.id, entree: p.a, sortie: ui.src.sortie == null ? null : p.b});
    const plusTot = r.avant >= 0.1 ? ` Il commence ${String(Math.round(r.avant * 10) / 10).replace('.', ',')} s plus tôt que ton choix : sans réencoder, une vidéo ne part que d’une image complète.` : '';
    note(`Passage extrait sans perte (${dureeLisible(r.duree)}, ${r.taille_lisible}), dans « passages » du projet.${plusTot}`, false, false,
      {nom: 'Afficher', faire: () => api('POST', '/api/ouvrir', {chemin: r.chemin}).catch((e) => note(e.message, true))});
  } catch (err) { note(err.message, true); } finally { clearTimeout(patience); ui.extraction = false; }
}
/** Pose un média dans le montage (à la tête de lecture, ou là où on l'a lâché), ou par-dessus. */
function poserMedia(id, cible = null) {
  const m = media(id);
  if (!m) return note('Choisis d’abord un média.', true);
  if (illisible(m)) return note(`« ${m.nom} » ne se lit pas : ouvre son menu « … » pour réessayer.`, true);
  const p = passageDe(m);
  if (!p) return;
  let nouveau;
  if (cible?.type === 'dessus') {
    modifier(() => {
      nouveau = {id: nouvelId(P, 'S'), media: m.id, entree: p.a, sortie: p.b, debut: surGrille(cible.t ?? prog.t, F()), titre: '', notes: '', cadre: 'plein', son: {actif: m.type === 'audio', gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
      P.superpositions.push(nouveau);
      ui.sel = {type: 'dessus', id: nouveau.id};
    });
    note(`Posé par-dessus le montage à ${tc(nouveau.debut, F()).slice(3, 8)}.`);
  } else {
    modifier(() => {
      nouveau = {id: nouvelId(P, 'P'), type: 'plan', media: m.id, entree: p.a, sortie: p.b, titre: '', notes: '', tags: [], son: {actif: true, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
      P.montage.splice(cible?.k ?? indexInsertion(), 0, nouveau);
      ui.sel = {type: 'item', id: nouveau.id};
    });
    const s = seq.segs.find((x) => x.it.id === nouveau.id);
    if (s) { prog.t = s.fin; majTete(); montrerDansTimeline(s.fin); if (ui.mode === 'montage') progAfficher(); }
    note(`${p.choisi ? 'Passage' : `« ${m.nom} »`} ajouté au montage (${dureeLisible(p.b - p.a)}).`);
  }
  if (p.choisi) effacerChoix();
}
// E et ⇧E ne valent que pour le média ouvert en aperçu (ou un passage choisi dans le texte)
const mediaEnCours = () => ui.mode === 'rush' || ui.src.entree != null || ui.src.sortie != null;
const ajouterSelection = () => (mediaEnCours() ? poserMedia(ui.src.id) : note('Clique d’abord la vignette d’un média, ou son + pour l’ajouter tout de suite.'));
const ajouterDessus = () => (mediaEnCours() ? poserMedia(ui.src.id, {type: 'dessus', t: prog.t}) : note('Clique d’abord la vignette d’un média.'));

// bande sous l'écran : vignettes, son, silences, coupes de caméra, passage choisi. Glisser = choisir un passage.
function dessinerBande() {
  const cv = $('#bande');
  const W = Math.round(cv.clientWidth * DPR());
  const H = Math.round(cv.clientHeight * DPR());
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const m = ui.src.id ? media(ui.src.id) : null;
  if (!m) return;
  const {vue0, vue1} = ui.src;
  const X = (t) => ((t - vue0) / (vue1 - vue0)) * W;
  const hImg = m.type === 'video' ? Math.round(H * 0.46) : 0;
  const sp = m.type === 'video' ? sprite(m) : null;
  if (sp) {
    const v = m.vignettes;
    const lw = Math.max(4, (v.l * hImg) / v.h);
    for (let x = 0; x < W; x += lw) {
      const t = vue0 + ((x + lw / 2) / W) * (vue1 - vue0);
      g.drawImage(sp, borner(Math.round(t / v.pas), 0, v.n - 1) * v.l, 0, v.l, v.h, x, 0, lw, hImg);
    }
  }
  const an = C.analyse.get(m.id);
  const hO = H - hImg;
  g.fillStyle = 'rgba(255,255,255,0.045)';
  for (const [a, b] of an?.silences ?? []) if (b >= vue0 && a <= vue1) g.fillRect(X(a), hImg, X(b) - X(a), hO);
  const o = C.ondes.get(m.id);
  if (o) {
    g.fillStyle = '#5ac8fa';
    const mid = hImg + hO / 2;
    for (let x = 0; x < W; x++) {
      const i0 = Math.floor((vue0 + (x / W) * (vue1 - vue0)) * o.pps);
      const i1 = Math.max(i0 + 1, Math.ceil((vue0 + ((x + 1) / W) * (vue1 - vue0)) * o.pps));
      let mx = 0;
      for (let i = Math.max(0, i0); i < i1 && i < o.niveaux.length; i++) if (o.niveaux[i] > mx) mx = o.niveaux[i];
      const hh = Math.max(0.5, (mx / 100) * (hO / 2 - 2));
      g.fillRect(x, mid - hh, 1, hh * 2);
    }
  }
  g.fillStyle = 'rgba(255,159,10,0.9)';
  for (const c of an?.coupes_camera ?? []) if (c >= vue0 && c <= vue1) g.fillRect(X(c) - DPR() / 2, 0, DPR(), H);
  g.fillStyle = 'rgba(255,69,58,0.8)';
  for (const it of [...P.montage, ...P.superpositions]) if (it.media === m.id && it.sortie > vue0 && it.entree < vue1) g.fillRect(X(it.entree), H - 3 * DPR(), Math.max(1, X(it.sortie) - X(it.entree)), 3 * DPR());
  const {entree: a, sortie: b} = ui.src;
  if (a != null || b != null) {
    const xa = X(a ?? 0);
    const xb = X(b ?? m.duree);
    g.fillStyle = 'rgba(10,132,255,0.28)';
    g.fillRect(xa, 0, xb - xa, H);
    g.fillStyle = '#0a84ff';
    if (a != null) g.fillRect(xa - DPR(), 0, 2 * DPR(), H);
    if (b != null) g.fillRect(xb - DPR(), 0, 2 * DPR(), H);
  } else if (ui.mode === 'rush') {
    // l'astuce, tant qu'aucun passage n'est choisi
    const txt = 'Glisse ici pour ne garder qu’un passage';
    g.font = `500 ${11 * DPR()}px -apple-system, system-ui, sans-serif`;
    const w = g.measureText(txt).width + 18 * DPR();
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.beginPath();
    g.roundRect?.(W / 2 - w / 2, 4 * DPR(), w, 18 * DPR(), 9 * DPR()) ?? g.rect(W / 2 - w / 2, 4 * DPR(), w, 18 * DPR());
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, W / 2, 13 * DPR());
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }
  g.fillStyle = '#fff';
  g.fillRect(X(vRush.currentTime || 0) - DPR(), 0, 2 * DPR(), H);
}
const bande = $('#bande');
bande.addEventListener('pointerdown', (e) => {
  const m = media(ui.src.id);
  if (!m) return;
  bande.setPointerCapture(e.pointerId);
  const f = fpsSrc(m);
  const tDe = (ev) => {
    const r = bande.getBoundingClientRect();
    return surGrille(borner(ui.src.vue0 + ((ev.clientX - r.left) / r.width) * (ui.src.vue1 - ui.src.vue0), 0, m.duree), f);
  };
  const x0 = e.clientX;
  const t0 = tDe(e);
  let choix = false;
  vRush.pause();
  seekRush(t0);
  bande.onpointermove = (ev) => {
    if (!ev.buttons) return;
    if (!choix && Math.abs(ev.clientX - x0) < 4) return;
    choix = true;
    const t = tDe(ev);
    ui.src.entree = Math.min(t0, t);
    ui.src.sortie = Math.max(Math.max(t0, t), Math.min(t0, t) + 1 / f);
    seekRush(t);
    marquerSelectionTexte();
  };
  bande.onpointerup = () => { bande.onpointermove = null; };
});
bande.addEventListener('wheel', (e) => {
  const m = media(ui.src.id);
  if (!m) return;
  e.preventDefault();
  const r = bande.getBoundingClientRect();
  const fx = (e.clientX - r.left) / r.width;
  let {vue0, vue1} = ui.src;
  let span = vue1 - vue0;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
    vue0 += ((e.deltaX || e.deltaY) / r.width) * span;
  } else {
    const t = vue0 + fx * span;
    span = borner(span * Math.exp(e.deltaY * 0.0025), Math.min(0.5, m.duree), m.duree);
    vue0 = t - fx * span;
  }
  ui.src.vue0 = borner(vue0, 0, Math.max(0, m.duree - span));
  ui.src.vue1 = ui.src.vue0 + span;
  dessinerBande();
}, {passive: false});
bande.addEventListener('dblclick', () => {
  const m = media(ui.src.id);
  if (!m) return;
  ui.src.vue0 = 0;
  ui.src.vue1 = m.duree;
  dessinerBande();
});

// grande forme d'onde (rush son seul) : 8 secondes autour de la tête de lecture, avec les mots posés dessus
function dessinerOndeGrande() {
  const m = ui.src.id ? media(ui.src.id) : null;
  if (!m || m.type === 'video' || ui.mode !== 'rush') return;
  const cv = $('#onde-grande');
  const W = Math.round(cv.clientWidth * DPR());
  const H = Math.round(cv.clientHeight * DPR());
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  const t = vRush.currentTime || 0;
  const span = 8;
  const a0 = t - span / 2;
  const X = (s) => ((s - a0) / span) * W;
  const fond = g.createLinearGradient(0, 0, 0, H);
  fond.addColorStop(0, '#0b141c');
  fond.addColorStop(1, '#050608');
  g.fillStyle = fond;
  g.fillRect(0, 0, W, H);
  const mid = H * 0.6;
  const an = C.analyse.get(m.id);
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (const [a, b] of an?.silences ?? []) if (b >= a0 && a <= a0 + span) g.fillRect(X(a), 0, X(b) - X(a), H);
  const {entree: sa, sortie: sb} = ui.src;
  if (sa != null || sb != null) {
    g.fillStyle = 'rgba(10,132,255,0.18)';
    g.fillRect(X(sa ?? 0), 0, X(sb ?? m.duree) - X(sa ?? 0), H);
  }
  const o = C.ondes.get(m.id);
  if (o) {
    const pas = 3 * DPR();
    for (let x = 0; x < W; x += pas) {
      const s = a0 + (x / W) * span;
      if (s < 0 || s > m.duree) continue;
      let mx = 0;
      const i0 = Math.floor(s * o.pps);
      const i1 = Math.max(i0 + 1, Math.floor((a0 + ((x + pas) / W) * span) * o.pps));
      for (let i = i0; i < i1 && i < o.niveaux.length; i++) if (o.niveaux[i] > mx) mx = o.niveaux[i];
      const hh = Math.max(1, (mx / 100) * H * 0.28);
      g.fillStyle = s < t ? '#64d2ff' : '#2f7fa8';
      g.beginPath();
      g.roundRect?.(x, mid - hh, pas - DPR(), hh * 2, DPR()) ?? g.rect(x, mid - hh, pas - DPR(), hh * 2);
      g.fill();
    }
  }
  g.fillStyle = '#5a5a66';
  g.font = `${11 * DPR()}px ui-monospace, Menlo, monospace`;
  for (let s = Math.ceil(a0); s < a0 + span; s++) {
    if (s < 0) continue;
    g.fillRect(X(s), H - 18 * DPR(), DPR(), 6 * DPR());
    g.fillText(tc(s, fpsSrc(m)).slice(3, 8), X(s) + 3 * DPR(), H - 6 * DPR());
  }
  const mots = C.mots.get(m.id);
  if (mots) {
    g.font = `500 ${15 * DPR()}px -apple-system, system-ui, sans-serif`;
    g.textBaseline = 'top';
    const finLigne = [-Infinity, -Infinity, -Infinity];
    for (const w of motsEntre(mots, a0 - 1, a0 + span + 1)) {
      const x = X(w.d);
      const l = finLigne.findIndex((f) => x > f + 8 * DPR());
      if (l < 0) continue;
      finLigne[l] = x + g.measureText(w.t).width;
      const y = (14 + l * 27) * DPR();
      const courant = t >= w.d && t < w.f;
      g.fillStyle = courant ? '#ffffff' : w.ev ? '#a796d6' : '#a7a7b3';
      g.fillText(w.t, x, y);
      g.fillStyle = courant ? 'rgba(255,69,58,0.95)' : 'rgba(255,255,255,0.12)';
      g.fillRect(x, y + 20 * DPR(), Math.max(2, X(w.f) - x), 2 * DPR());
    }
  }
  g.fillStyle = '#ff453a';
  g.fillRect(W / 2 - DPR(), 0, 2 * DPR(), H);
}

// ——— Aperçu du recadrage automatique ———
$('#b-cadre').addEventListener('click', () => {
  ui.cadre = !ui.cadre;
  majCadre();
  note(ui.cadre ? 'Aperçu du recadrage affiché.' : 'Aperçu du recadrage masqué.');
});
function majCadre() {
  const box = $('#cadre');
  const bouton = $('#b-cadre');
  let m = null;
  let t = 0;
  let v = null;
  if (ui.mode !== 'rush') {
    box.classList.add('cache');
    bouton.disabled = true;
    bouton.classList.remove('actif');
    bouton.title = 'Dans le montage, l’image est déjà au format de la vidéo finale';
    return;
  }
  if (ui.mode === 'rush') {
    m = media(ui.src.id);
    t = vRush.currentTime || 0;
    v = vRush;
  } else if (P && seq.segs.length) {
    const s = segmentA(seq, Math.min(prog.t, seq.duree - 1e-6));
    if (s?.it.type === 'plan') {
      m = media(s.it.media);
      t = sourceDe(s.it, prog.t - s.debut);
      v = PV[prog.actif];
    }
  }
  const pertinent = m?.type === 'video' && Math.abs(m.largeur / m.hauteur - ratioSortie()) > 0.01;
  bouton.disabled = !pertinent;
  bouton.classList.toggle('actif', pertinent && ui.cadre);
  bouton.title = pertinent ? 'Aperçu du recadrage automatique (suit les visages)' : 'Le rush a déjà le format de la sortie : pas de recadrage';
  const pts = m ? C.cadrage.get(m.id) : null;
  if (!pertinent || !ui.cadre || !v || v.classList.contains('cache')) return box.classList.add('cache');
  if (pts === undefined) charger('cadrage', m).then(() => majCadre());
  const p = pts ? pointCadrage(pts, t) : {x: 0.5, y: 0.5};
  const fen = fenetreCadrage(p.x, p.y, m.largeur / m.hauteur, ratioSortie());
  const ecran = $('#ecran').getBoundingClientRect();
  const ech = Math.min(ecran.width / m.largeur, ecran.height / m.hauteur);
  const w = m.largeur * ech;
  const h = m.hauteur * ech;
  const ox = (ecran.width - w) / 2;
  const oy = (ecran.height - h) / 2;
  box.style.left = `${ox + fen[0] * w}px`;
  box.style.top = `${oy + fen[1] * h}px`;
  box.style.width = `${fen[2] * w}px`;
  box.style.height = `${fen[3] * h}px`;
  box.dataset.format = `${FORMATS[P.sortie.preset]?.ratio ?? ''}${pts ? (p.type === 'visage' ? ' · visage' : '') : ' · centre'}`;
  box.classList.remove('cache');
}

// ——— Texte du rush : cliquer un mot pour s'y placer, glisser sur des mots pour choisir un passage ———
// ——— Le texte (idée de Rescript et de Descript) : le montage se lit et se coupe comme un texte ———
function rendreTexte() {
  ui.motsChoisis = null;
  $('#texte-tete').innerHTML = `<div class="vue-texte"><button data-vue="montage"${ui.texteVue === 'montage' ? ' class="actif"' : ''}>Texte du montage</button><button data-vue="media"${ui.texteVue === 'media' ? ' class="actif"' : ''}>Texte d’un média</button></div>
    ${ui.texteVue === 'montage' ? `<div class="outils-texte"><button class="btn petit" data-act="blancs" title="Enlève les pauses de plus de 0,45 s dans tout le montage, en gardant un peu d’air (⌘Z pour annuler)">${ic('onde')}Enlever les blancs</button><button class="btn petit" data-act="euh" title="Enlève les « euh », « hum »… dans tout le montage (⌘Z pour annuler)">${ic('texte')}Enlever les « euh »</button></div>` : ''}`;
  return ui.texteVue === 'montage' ? rendreTexteMontage() : rendreTexteMedia();
}
/** Le texte de tout le montage, plan après plan : glisser sur des mots puis ⌫ les coupe du montage. */
function rendreTexteMontage() {
  const box = $('#texte-mots');
  ui.texteSpans = null;
  ui.texteDedans = [];
  ui.motCourant = null;
  ui.motsMontage = [];
  $('#texte-action').classList.add('cache');
  $('#texte-action').dataset.cle = '';
  const plans = seq.segs.filter((s) => s.it.type === 'plan');
  if (!plans.length) {
    box.innerHTML = '<div class="aide-vide">Le texte du montage apparaîtra ici.<br>Ajoute d’abord des plans, puis coupe en effaçant des mots, comme dans un traitement de texte.</div>';
    $('#texte-info').textContent = '';
    return;
  }
  const manquants = [...new Set(plans.map((s) => s.it.media))].map(media).filter((m) => m?.transcription && !C.mots.has(m.id));
  if (manquants.length) Promise.all(manquants.map((m) => charger('mots', m))).then(() => { if (ui.texteVue === 'montage') rendreTexte(); });
  let html = '';
  for (const s of plans) {
    const m = media(s.it.media);
    const mots = m ? C.mots.get(m.id) : null;
    html += `<div class="plan-texte"><b>${esc(s.it.id)}</b>${esc(m?.nom ?? '')} · ${tc(s.debut, F()).slice(3, 8)}${s.it.essentiel ? ` ${ic('etoile', 'plein')}` : ''}</div><p>`;
    if (!mots) {
      html += `<span class="dim">${m?.audio ? (m.transcription ? 'chargement…' : 'pas encore de texte') : 'pas de son'}</span></p>`;
      continue;
    }
    let prec = null;
    for (let i = premierMot(mots, s.it.entree); i < mots.length; i++) {
      const w = mots[i];
      if ((w.d + w.f) / 2 >= s.it.sortie) break;
      const k = ui.motsMontage.length;
      ui.motsMontage.push({plan: s.it.id, i, w, t: s.debut + Math.max(0, montageDe(s.it, w.d))});
      const colle = !prec || /^[,.…)\]%'’]/.test(w.t) || /['’([]$/.test(prec.t);
      html += `${colle ? '' : ' '}<span class="m${w.ev ? ' ev' : ''}${colle && prec ? ' suite' : ''}" data-k="${k}">${esc(w.t)}</span>`;
      prec = w;
    }
    html += '</p>';
  }
  box.innerHTML = `${html}<p class="dim" style="font-size:11.5px;margin-top:18px">Clique un mot pour y aller. Glisse sur des mots puis appuie sur ⌫ : ils sortent du montage. ⌘Z annule.</p>`;
  ui.texteSpans = $$('.m', box);
  $('#texte-info').textContent = `${ui.motsMontage.length} mots`;
  surlignerMotMontage(true);
}
/** Le mot dit à la tête de lecture, dans le texte du montage. */
function surlignerMotMontage(defiler = false) {
  if (ui.texteVue !== 'montage' || !ui.texteSpans || !ui.motsMontage?.length) return;
  const L = ui.motsMontage;
  let a = 0;
  let b = L.length - 1;
  let r = -1;
  while (a <= b) {
    const k = (a + b) >> 1;
    if (L[k].t <= prog.t) { r = k; a = k + 1; } else b = k - 1;
  }
  const k = r >= 0 && prog.t < L[r].t + (L[r].w.f - L[r].w.d) + 0.25 ? r : null;
  if (k === ui.motCourant) return;
  if (ui.motCourant != null) ui.texteSpans[ui.motCourant]?.classList.remove('courant');
  ui.motCourant = k;
  if (k != null) {
    ui.texteSpans[k]?.classList.add('courant');
    if ((prog.lecture || defiler) && ui.panneau === 'texte') ui.texteSpans[k]?.scrollIntoView({block: 'nearest'});
  }
}
function marquerMotsChoisis() {
  $$('#texte-mots .m.choisi').forEach((x) => x.classList.remove('choisi'));
  const c = ui.motsChoisis;
  const box = $('#texte-action');
  if (!c) { box.classList.add('cache'); box.dataset.cle = ''; return; }
  for (let k = c.a; k <= c.b; k++) ui.texteSpans?.[k]?.classList.add('choisi');
  const sel = ui.motsMontage.slice(c.a, c.b + 1);
  const txt = texteDesMots(sel.map((x) => x.w).filter((w) => !w.ev));
  const duree = sel.length ? sel.at(-1).t + (sel.at(-1).w.f - sel.at(-1).w.d) - sel[0].t : 0;
  box.dataset.cle = `mots:${c.a}:${c.b}`;
  box.innerHTML = `<div class="extrait">« ${esc(txt.length > 170 ? `${txt.slice(0, 169)}…` : txt)} »</div>
    <button class="btn principal" style="width:100%" data-act="couper-mots" title="Couper ces mots du montage (⌫)">${ic('ciseaux')}Couper ces mots · ${dureeLisible(Math.max(0, duree))}</button>
    <div class="rangee" style="justify-content:flex-end;margin-top:4px"><button class="btn lien" data-act="annuler-mots">Annuler le choix</button></div>`;
  box.classList.remove('cache');
}
function effacerMotsChoisis() {
  ui.motsChoisis = null;
  marquerMotsChoisis();
}
/** Enlève des passages (temps source) de plans du montage. Un seul ⌘Z annule tout. */
function couperPlages(plages) {
  let nb = 0;
  let total = 0;
  const parPlan = new Map();
  for (const p of plages) {
    if (!parPlan.has(p.plan)) parPlan.set(p.plan, []);
    parPlan.get(p.plan).push(p);
  }
  modifier(() => {
    for (const [planId, ps] of parPlan) {
      // de la fin vers le début : le plan d'origine garde toujours la partie de gauche
      for (const {a, b} of ps.sort((x, y) => y.a - x.a)) {
        const k = P.montage.findIndex((x) => x.id === planId);
        if (k < 0) break;
        const it = P.montage[k];
        const f = fpsSrc(media(it.media));
        const A = Math.max(it.entree, Math.floor(a * f + 1e-6) / f);
        const B = Math.min(it.sortie, Math.ceil(b * f - 1e-6) / f);
        if (B - A < 1 / f) continue;
        nb++;
        total += B - A;
        const auDebut = A <= it.entree + 1 / f;
        const aLaFin = B >= it.sortie - 1 / f;
        if (auDebut && aLaFin) { P.montage.splice(k, 1); break; }
        if (auDebut) it.entree = B;
        else if (aLaFin) it.sortie = A;
        else {
          const suite = {...structuredClone(it), id: nouvelId(P, 'P'), entree: B};
          it.sortie = A;
          partagerFondus(it, suite);
          P.montage.splice(k + 1, 0, suite);
        }
      }
    }
    ui.sel = null;
    ui.multi.clear();
  });
  return {nb, total};
}
function couperMotsChoisis() {
  const c = ui.motsChoisis;
  if (!c) return;
  const parPlan = new Map();
  for (const x of ui.motsMontage.slice(c.a, c.b + 1)) {
    if (!parPlan.has(x.plan)) parPlan.set(x.plan, []);
    parPlan.get(x.plan).push(x);
  }
  const plages = [];
  for (const [plan, xs] of parPlan) {
    const it = item(plan);
    const m = it && media(it.media);
    const mots = m && C.mots.get(m.id);
    if (!mots) continue;
    const i0 = xs[0].i;
    const i1 = xs.at(-1).i;
    // une petite marge autour des mots, sans mordre sur les mots voisins
    const finAvant = i0 > 0 ? mots[i0 - 1].f : -Infinity;
    const debutApres = i1 < mots.length - 1 ? mots[i1 + 1].d : Infinity;
    plages.push({plan, a: Math.max((finAvant + mots[i0].d) / 2, mots[i0].d - 0.08), b: Math.min((mots[i1].f + debutApres) / 2, mots[i1].f + 0.08)});
  }
  const r = couperPlages(plages);
  ui.motsChoisis = null;
  note(`${xsMots(c)} coupé${c.b > c.a ? 's' : ''} du montage (${dureeLisible(r.total)}). ⌘Z pour annuler.`);
}
const xsMots = (c) => `${c.b - c.a + 1} mot${c.b > c.a ? 's' : ''}`;
/**
 * Enlève les pauses (blancs) de plus de `seuil` secondes dans la parole du montage, en gardant un peu d'air côté voix.
 * Seuls les plans dont on entend le son sont touchés (pas un plan de coupe au son coupé sous une voix off). Avec le
 * texte du média, on n'enlève que les pauses entre deux mots, et le silence avant le premier mot ou après le dernier
 * (le plan est alors rogné, sans air du côté du bord) ; un plan sans aucun mot n'est pas touché. Sans texte, seulement
 * les silences au milieu du plan : un silence qui touche son bord peut être une image sans parole (un paysage).
 */
async function enleverBlancs(seuil = 0.45, air = 0.12) {
  const plans = P.montage.filter((it) => it.type === 'plan' && it.son?.actif !== false && media(it.media)?.audio);
  const ids = [...new Set(plans.map((it) => it.media))].map(media);
  await Promise.all([...ids.map((m) => charger('analyse', m)), ...ids.filter((m) => m.transcription).map((m) => charger('mots', m))]);
  const plages = [];
  for (const it of plans) {
    const tous = media(it.media).transcription ? C.mots.get(it.media) : null;
    const mots = tous?.filter((w) => !w.ev && w.d < it.sortie && w.f > it.entree);
    if (mots && !mots.length) continue; // le texte dit qu'on ne parle pas dans ce plan
    for (const [a, b] of C.analyse.get(it.media)?.silences ?? []) {
      const debut = Math.max(a, it.entree);
      const fin = Math.min(b, it.sortie);
      if (fin - debut < seuil) continue;
      const auBord = debut <= it.entree + 1e-3;
      const aLaFin = fin >= it.sortie - 1e-3;
      if (auBord && aLaFin) continue; // le plan entier est silencieux
      if (!mots && (auBord || aLaFin)) continue; // sans texte : seulement au milieu du plan
      // on parle avant ce silence, et après lui, dans ce plan ?
      const parleAvant = !mots || mots.some((w) => w.f <= debut + 0.05);
      const parleApres = !mots || mots.some((w) => w.d >= fin - 0.05);
      if (auBord ? !parleApres : aLaFin ? !parleAvant : !(parleAvant && parleApres)) continue;
      const A = auBord ? it.entree : debut + air;
      const B = aLaFin ? it.sortie : fin - air;
      if (B > A) plages.push({plan: it.id, a: A, b: B});
    }
  }
  if (!plages.length) return note('Aucun blanc assez long à enlever.');
  const r = couperPlages(plages);
  note(`${r.nb} blanc${r.nb > 1 ? 's' : ''} enlevé${r.nb > 1 ? 's' : ''} : ${dureeLisible(r.total)} de moins. ⌘Z pour annuler.`);
}
const HESITATIONS = new Set(['euh', 'heu', 'euhh', 'euhhh', 'heuu', 'hum', 'humm', 'hmm', 'hmmm', 'mmh', 'mmm', 'uh', 'uhm', 'um', 'umm', 'erm']);
/** Enlève les hésitations (« euh », « hum »…) dans tout le montage. */
async function enleverEuh() {
  // seulement là où on entend le son du plan : un « euh » sous un son coupé ne s'entend pas
  const plans = P.montage.filter((it) => it.type === 'plan' && it.son?.actif !== false);
  await Promise.all([...new Set(plans.map((it) => it.media))].map(media).filter((m) => m?.transcription).map((m) => charger('mots', m)));
  const plages = [];
  for (const it of plans) {
    const mots = C.mots.get(it.media);
    if (!mots) continue;
    for (let i = premierMot(mots, it.entree); i < mots.length; i++) {
      const w = mots[i];
      if ((w.d + w.f) / 2 >= it.sortie) break;
      if (!HESITATIONS.has(normal(w.t))) continue;
      const finAvant = i > 0 ? mots[i - 1].f : -Infinity;
      const debutApres = i < mots.length - 1 ? mots[i + 1].d : Infinity;
      plages.push({plan: it.id, a: Math.max((finAvant + w.d) / 2, w.d - 0.05), b: Math.min((w.f + debutApres) / 2, w.f + 0.05)});
    }
  }
  if (!plages.length) return note('Aucun « euh » dans le texte du montage. Les textes faits avant Dérush 3 les effacent souvent : refais le texte du média (menu « … » de sa vignette) pour les repérer.');
  const r = couperPlages(plages);
  note(`${r.nb} hésitation${r.nb > 1 ? 's' : ''} enlevée${r.nb > 1 ? 's' : ''} (${dureeLisible(r.total)}). ⌘Z pour annuler.`);
}
function rendreTexteMedia() {
  const box = $('#texte-mots');
  const m = ui.src.id ? media(ui.src.id) : null;
  ui.texteSpans = null;
  ui.texteDedans = [];
  ui.motCourant = null;
  if (!m) {
    box.innerHTML = '<p class="aide-vide">Importe une vidéo ou un son pour lire son texte ici.</p>';
    $('#texte-info').textContent = '';
    return;
  }
  const mots = C.mots.get(m.id);
  $('#texte-info').textContent = mots ? `${mots.length} mots` : '';
  // quel média lire : un menu si le projet en a plusieurs
  const titre = `<div class="texte-titre">${ic(m.type === 'video' ? 'film' : 'onde')}${P.medias.length > 1
    ? `<select data-act="choisir-texte" class="entree" style="padding:3px 6px;font-size:12px">${P.medias.map((x) => option(x.id, `${x.nom}${x.transcription ? '' : ' (sans texte)'}`, x.id === m.id)).join('')}</select>`
    : `<b>${esc(m.nom)}</b>`}</div>`;
  if (!mots) {
    box.innerHTML = `${titre}<div class="aide-vide">${ic('texte')}<br>${m.audio ? 'Pas encore de texte pour ce média.<br>Avec le texte, tu choisis tes phrases au mot près et l’IA reçoit les sous-titres prêts.' : 'Ce média n’a pas de son.'}${m.audio ? '<br><button class="btn bleu" data-act="transcrire" style="margin-top:12px">Transcrire</button>' : ''}</div>`;
    return;
  }
  const f = fpsSrc(m);
  let html = titre;
  let prec = null;
  mots.forEach((w, i) => {
    const nouveau = !prec || w.d - prec.f > 1.2 || (w.loc && w.loc !== prec.loc);
    if (nouveau) {
      if (prec) html += '</p>';
      html += `<p><span class="t-heure">${tc(w.d, f).slice(0, 8)}</span>${w.loc && (!prec || w.loc !== prec.loc) ? `<span class="loc">${esc(w.loc)}</span>` : ''}`;
    }
    const colle = nouveau || /^[,.…)\]%'’]/.test(w.t) || /['’([]$/.test(prec?.t ?? '');
    html += `${colle ? '' : ' '}<span class="m${w.ev ? ' ev' : ''}${colle && !nouveau ? ' suite' : ''}" data-i="${i}">${esc(w.t)}</span>`;
    prec = w;
  });
  box.innerHTML = `${html}</p><p class="dim" style="font-size:11.5px;margin-top:18px">Clique un mot pour l’écouter. Glisse sur des mots pour choisir un passage, puis « Ajouter au montage ».</p>`;
  ui.texteSpans = $$('.m', box);
  marquerSelectionTexte();
  surlignerMotCourant(true);
}
function premierMot(mots, t) {
  let a = 0;
  let b = mots.length;
  while (a < b) {
    const k = (a + b) >> 1;
    if ((mots[k].d + mots[k].f) / 2 < t) a = k + 1; else b = k;
  }
  return a;
}
function marquerSelectionTexte() {
  const spans = ui.texteSpans;
  if (!spans || ui.texteVue !== 'media') return;
  for (const k of ui.texteDedans) spans[k]?.classList.remove('dedans');
  ui.texteDedans = [];
  const m = media(ui.src.id);
  const mots = C.mots.get(m?.id);
  const {entree: a, sortie: b} = ui.src;
  if (!mots || (a == null && b == null)) return;
  const A = a ?? 0;
  const B = b ?? m.duree;
  for (let i = premierMot(mots, A); i < mots.length; i++) {
    if ((mots[i].d + mots[i].f) / 2 >= B) break;
    spans[i].classList.add('dedans');
    ui.texteDedans.push(i);
  }
}
function surlignerMotCourant(defiler = false) {
  if (ui.texteVue === 'montage') return surlignerMotMontage(defiler);
  const spans = ui.texteSpans;
  const m = ui.src.id ? media(ui.src.id) : null;
  const mots = m ? C.mots.get(m.id) : null;
  if (!spans || !mots) return;
  const t = vRush.currentTime || 0;
  let a = 0;
  let b = mots.length - 1;
  let r = -1;
  while (a <= b) {
    const k = (a + b) >> 1;
    if (mots[k].d <= t) { r = k; a = k + 1; } else b = k - 1;
  }
  const i = r >= 0 && t < mots[r].f + 0.25 ? r : null;
  if (i === ui.motCourant) return;
  if (ui.motCourant != null) spans[ui.motCourant]?.classList.remove('courant');
  ui.motCourant = i;
  if (i != null) {
    spans[i].classList.add('courant');
    if ((!vRush.paused || defiler) && ui.panneau === 'texte') spans[i].scrollIntoView({block: 'nearest'});
  }
}
function selectionDepuisMots(a, b) {
  const m = media(ui.src.id);
  const mots = C.mots.get(m.id);
  const f = fpsSrc(m);
  const finAvant = a > 0 ? mots[a - 1].f : 0;
  const debutApres = b < mots.length - 1 ? mots[b + 1].d : m.duree;
  // une petite marge autour des mots, sans mordre sur les mots voisins
  const ent = Math.max(0, mots[a].d - 0.06, (finAvant + mots[a].d) / 2);
  const sor = Math.min(m.duree, mots[b].f + 0.1, (mots[b].f + debutApres) / 2);
  ui.src.entree = Math.floor(ent * f + 1e-6) / f;
  ui.src.sortie = Math.max(ui.src.entree + 1 / f, Math.ceil(sor * f - 1e-6) / f);
  vRush.pause();
  if (ui.mode !== 'rush') definirMode('rush');
  seekRush(ui.src.entree);
  marquerSelectionTexte();
}
let selMots = null;
/** Dans le texte du montage : clic = aller à ce mot ; glisser = choisir des mots (puis ⌫ pour les couper). */
function pointerTexteMontage(e, sp) {
  const k0 = Number(sp.dataset.k);
  if (e.shiftKey && ui.motsChoisis) {
    ui.motsChoisis = {a: Math.min(ui.motsChoisis.a, k0), b: Math.max(ui.motsChoisis.b, k0)};
    return marquerMotsChoisis();
  }
  let glisse = false;
  const bouger = (ev) => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('#texte-mots .m');
    if (!el) return;
    const k = Number(el.dataset.k);
    if (k !== k0 || glisse) {
      glisse = true;
      ui.motsChoisis = {a: Math.min(k0, k), b: Math.max(k0, k)};
      marquerMotsChoisis();
    }
  };
  const lacher = () => {
    window.removeEventListener('pointermove', bouger);
    if (glisse) return;
    effacerMotsChoisis();
    progPause();
    if (ui.mode !== 'montage') definirMode('montage');
    progPositionner(ui.motsMontage[k0].t);
    surlignerMotMontage();
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', lacher, {once: true});
}
$('#texte-mots').addEventListener('pointerdown', (e) => {
  const sp = e.target.closest('.m');
  if (!sp) return;
  e.preventDefault();
  if (ui.texteVue === 'montage') return pointerTexteMontage(e, sp);
  const mots = C.mots.get(ui.src.id);
  const i = Number(sp.dataset.i);
  if (e.shiftKey && selMots) {
    selMots = {a: Math.min(selMots.a, i), b: Math.max(selMots.b, i)};
    return selectionDepuisMots(selMots.a, selMots.b);
  }
  let glisse = false;
  const bouger = (ev) => {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.m');
    if (!el) return;
    const j = Number(el.dataset.i);
    if (j !== i || glisse) {
      glisse = true;
      selMots = {a: Math.min(i, j), b: Math.max(i, j)};
      selectionDepuisMots(selMots.a, selMots.b);
    }
  };
  const lacher = () => {
    window.removeEventListener('pointermove', bouger);
    if (!glisse) {
      selMots = {a: i, b: i};
      vRush.pause();
      if (ui.mode !== 'rush') definirMode('rush');
      seekRush(mots[i].d);
    }
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', lacher, {once: true});
});
$('#p-texte').addEventListener('click', (e) => {
  const vue = e.target.closest('[data-vue]')?.dataset.vue;
  if (vue) { ui.texteVue = vue; return rendreTexte(); }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'transcrire' && ui.src.id) feuilleTexte(media(ui.src.id));
  if (act === 'couper-mots') couperMotsChoisis();
  if (act === 'annuler-mots') effacerMotsChoisis();
  if (act === 'blancs') enleverBlancs();
  if (act === 'euh') enleverEuh();
});
$('#p-texte').addEventListener('change', (e) => {
  if (e.target.dataset.act === 'choisir-texte') chargerRush(e.target.value, null, null, ui.mode === 'rush');
});
const normal = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
$('#texte-cherche').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (ui.texteVue === 'montage') {
    // chercher dans le texte du montage, puis y placer la tête de lecture
    const L = ui.motsMontage ?? [];
    const q = normal(e.target.value).split(' ').filter(Boolean);
    if (!L.length || !q.length) return;
    const n = L.length;
    const depart = ui.trouveMontage ?? -1;
    for (let k = 1; k <= n; k++) {
      const i = (depart + k) % n;
      if (q.every((w, j) => i + j < n && (j === q.length - 1 ? normal(L[i + j].w.t).startsWith(w) : normal(L[i + j].w.t) === w))) {
        $$('.m.trouve').forEach((x) => x.classList.remove('trouve'));
        for (let j = 0; j < q.length; j++) ui.texteSpans?.[i + j]?.classList.add('trouve');
        ui.trouveMontage = i;
        ui.texteSpans?.[i]?.scrollIntoView({block: 'center'});
        progPause();
        if (ui.mode !== 'montage') definirMode('montage');
        progPositionner(L[i].t);
        $('#texte-info').textContent = `à ${tc(L[i].t, F()).slice(3, 8)} · Entrée : suivant`;
        return;
      }
    }
    $('#texte-info').textContent = 'introuvable';
    return;
  }
  const m = media(ui.src.id);
  const mots = m && C.mots.get(m.id);
  const q = normal(e.target.value).split(' ').filter(Boolean);
  if (!mots || !q.length) return;
  const sens = e.shiftKey ? -1 : 1;
  const n = mots.length;
  const depart = ui.trouve ?? (sens > 0 ? -1 : n);
  for (let k = 1; k <= n; k++) {
    const i = (((depart + sens * k) % n) + n) % n;
    if (q.every((w, j) => i + j < n && (j === q.length - 1 ? normal(mots[i + j].t).startsWith(w) : normal(mots[i + j].t) === w))) {
      $$('.m.trouve').forEach((x) => x.classList.remove('trouve'));
      for (let j = 0; j < q.length; j++) ui.texteSpans?.[i + j]?.classList.add('trouve');
      ui.trouve = i;
      ui.texteSpans?.[i]?.scrollIntoView({block: 'center'});
      vRush.pause();
      if (ui.mode !== 'rush') definirMode('rush');
      seekRush(mots[i].d);
      $('#texte-info').textContent = `à ${tc(mots[i].d, fpsSrc(m)).slice(0, 8)} · Entrée : suivant`;
      return;
    }
  }
  $('#texte-info').textContent = 'introuvable';
});

// ——— Lecteur du montage ———
const prog = {t: 0, lecture: false, actif: 0, seg: null, prepare: null, t0perf: 0, raf: 0};
function mettreMedia(v, m, quoi = 'lecture') {
  const version = `${m.couleur?.profil ?? ''}${m.couleur?.lut_fichier ? '-lut' : ''}${quoi === 'clair' ? m.clair?.cree_le ?? '' : ''}`;
  const cle = `${m.id}:${quoi}:${version}`;
  if (v.dataset.media !== cle) {
    v.src = `${urlMedia(m.id, quoi)}${version ? `&v=${encodeURIComponent(version)}` : ''}`;
    v.dataset.media = cle;
  }
}
function extraitPlan(it, n = 180) {
  const mots = C.mots.get(it.media);
  if (!mots) return '';
  const t = texteDesMots(motsEntre(mots, it.entree, it.sortie).filter((w) => !w.ev));
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}
function carte(type, html) {
  const c = $('#carte');
  c.className = `carte-ecran ${type}`;
  c.innerHTML = html;
}
/** Son à jouer pour un plan : version voix seule ou sans la voix (fichier séparé), sinon le son du plan. */
function versionSon(it) {
  const m = media(it.media);
  const v = it.son?.version;
  if (!v || v === 'original' || !m) return null;
  return v === 'clair' ? (m.clair ? v : null) : m.voix ? v : null;
}
const NOMS_VERSION = {voix: 'voix seule', fond: 'sans la voix', clair: 'voix claire'};
/** L'étalonnage d'un plan dans l'aperçu (les mêmes réglages que le rendu) : filtres de la page sur son lecteur. */
function appliquerCouleur(el, it) {
  const {avant, matrice, apres} = couleurVersApercu(it?.couleur);
  const k = el === PV[0] ? 0 : el === PV[1] ? 1 : el === $('#i-fixe-m') ? 2 : -1;
  let url = '';
  if (matrice && k >= 0) {
    $(`#f-coul-${k} feColorMatrix`).setAttribute('values', `${matrice[0].toFixed(4)} 0 0 0 0  0 ${matrice[1].toFixed(4)} 0 0 0  0 0 ${matrice[2].toFixed(4)} 0 0  0 0 0 1 0`);
    url = `url(#f-coul-${k})`;
  }
  const f = [avant, url, apres].filter(Boolean).join(' ');
  if (el.style.filter !== f) el.style.filter = f;
}
/** Les transitions du montage (Dérush 12), recalculées quand le montage change (le même calcul que le pack). */
let TRANSITIONS_VUES = {seq: null, res: {plans: new Map(), passages: []}};
function transitionsVues() {
  if (TRANSITIONS_VUES.seq !== seq) TRANSITIONS_VUES = {seq, res: transitionsDuMontage(P, seq, media)};
  return TRANSITIONS_VUES.res;
}
/** La transition qui se joue au temps t du montage, ou null. */
const transitionA = (t) => (P && seq?.segs.length ? transitionsVues().passages.find((x) => !x.impossible && t >= x.debut && t < x.fin) ?? null : null);
/**
 * Les transitions dans l'aperçu (Dérush 12), comme dans la vidéo finale : pendant le passage, les deux lecteurs jouent ;
 * le plan qui sort continue dessous (après sa fin), celui qui entre arrive par-dessus (avant son début) en fondu
 * enchaîné ou en volet. Le son, lui, change à la coupe.
 */
function majTransitions(jouer) {
  const img = $('#i-fixe-m');
  const els = [PV[0], PV[1], img];
  const tr = ui.mode === 'montage' && ui.vue === 'montage' ? transitionA(prog.t) : null;
  if (!tr) {
    for (const v of els) { if (v.style.clipPath) v.style.clipPath = ''; if (v.style.zIndex) v.style.zIndex = ''; if (v.dataset.transition) { delete v.dataset.transition; v.style.opacity = ''; } }
    return;
  }
  const t = prog.t;
  const a = seq.segs.find((x) => x.it.id === tr.sortant);
  const b = seq.segs.find((x) => x.it.id === tr.entrant);
  if (!a || !b) return;
  const apres = t >= tr.coupe; // le plan qui entre est devenu le plan en cours
  const photoIn = estFixe(b.it);
  const photoOut = estFixe(a.it);
  // qui montre quoi : une photo dans l'image fixe ; une vidéo dans un des deux lecteurs (celui du plan en cours, ou l'autre)
  const vIn = photoIn ? img : apres ? PV[prog.actif] : PV[1 - prog.actif];
  const vOut = photoOut ? img : apres ? (photoIn ? PV[prog.actif] : PV[1 - prog.actif]) : PV[prog.actif];
  // l'autre plan (celui qui n'est pas en cours) : à son temps dans son fichier
  const seg = apres ? a : b;
  const el = apres ? vOut : vIn;
  const m = media(seg.it.media);
  if (m?.type === 'video') {
    mettreMedia(el, m);
    appliquerCouleur(el, seg.it);
    regler_vitesse_lecteur(el, seg.it);
    const cible = sourceDe(seg.it, t - seg.debut);
    if (!jouer || Math.abs((el.currentTime || 0) - cible) > 0.25) el.currentTime = Math.max(0, cible);
    el.muted = true;
    placer(el, m, cible);
    el.classList.remove('cache');
    if (jouer && el.paused) el.play().catch(() => {});
    if (!jouer) el.pause();
  } else if (m?.type === 'image') {
    const url = urlMedia(m.id, 'lecture');
    if (el.dataset.src !== url) { el.src = url; el.dataset.src = url; }
    placer(el, m, 0);
    appliquerCouleur(el, seg.it);
    el.classList.remove('cache');
  }
  const p = borner((t - tr.debut) / (tr.fin - tr.debut), 0, 1);
  vIn.style.zIndex = '2';
  vOut.style.zIndex = '1';
  vIn.dataset.transition = '1';
  vOut.dataset.transition = '1';
  vOut.style.opacity = '';
  vOut.style.clipPath = '';
  if (tr.genre === 'volet') { vIn.style.opacity = ''; vIn.style.clipPath = `inset(0 ${((1 - p) * 100).toFixed(2)}% 0 0)`; } else { vIn.style.clipPath = ''; vIn.style.opacity = String(Math.round(p * 1000) / 1000); }
}
/**
 * La vitesse d'un plan sur un lecteur de la page (Dérush 12). Les navigateurs jouent de 1/16 à 16 fois la vitesse : au-delà,
 * l'aperçu joue au plus vite qu'il peut (la vidéo finale, elle, a la vraie vitesse). Le son garde sa hauteur.
 */
function regler_vitesse_lecteur(el, it) {
  const k = borner(vitesseDe(it), 0.0625, 16);
  if (Math.abs((el.playbackRate || 1) - k) > 1e-4) el.playbackRate = k;
  if ('preservesPitch' in el && !el.preservesPitch) el.preservesPitch = true;
}
/**
 * Les fondus dans l'aperçu (Dérush 12), comme dans la vidéo finale : un plan du montage passe par le noir (le fond de la
 * scène), un plan par-dessus laisse voir le montage ; le son monte ou s'éteint. Recalculé à chaque image de la lecture.
 */
function majFondus() {
  if (!P || ui.mode !== 'montage' || ui.vue !== 'montage' || !seq.segs.length) return;
  const s = segmentA(seq, Math.min(prog.t, seq.duree - 1e-6)) ?? seq.segs.at(-1);
  const dt = Math.min(prog.t, s.fin) - s.debut;
  const d = s.fin - s.debut;
  const img = niveauFondu(s.it.fondu, dt, d, 'image') * valeurCle(s.it.cles,'opacite',dt);
  const appliquerCles = (el,cles,t) => { el.style.translate = cles?.x || cles?.y ? valeurCle(cles,'x',t)+'% '+valeurCle(cles,'y',t)+'%' : ''; el.style.scale = cles?.zoom ? String(valeurCle(cles,'zoom',t)) : ''; };
  for(const el of [PV[prog.actif],$('#i-fixe-m')]) appliquerCles(el,s.it.cles,dt);
  for (const el of [PV[prog.actif], $('#i-fixe-m'), $('#carte')]) { const o = img < 0.999 ? String(Math.round(img * 1000) / 1000) : ''; if (el.style.opacity !== o) el.style.opacity = o; }
  if (s.it.type === 'plan' && (s.it.fondu || s.it.cles?.gain)) {
    const son = niveauFondu(s.it.fondu, dt, d, 'son');
    const version = versionSon(s.it);
    const separe=sonDeborde(s.it);
    const gain=valeurCle(s.it.cles,'gain',dt,s.it.son?.gain_db ?? 0);
    reglerSon(PV[prog.actif], gain, ui.sourdine || s.it.son?.actif === false || !!version || separe, son);
    if (!separe && version && s.it.son?.actif !== false) reglerSon(aSon, gain, ui.sourdine, son);
  }
  // par-dessus : l'image qui se montre, et les sons (une musique qui monte, qui s'éteint)
  const t = prog.t;
  for (const x of P.superpositions) {
    if (t < x.debut || t >= x.debut + x.sortie - x.entree) continue;
    const dd = x.sortie - x.entree;
    const m = media(x.media);
    const gain=valeurCle(x.cles,'gain',t-x.debut,x.son?.gain_db ?? 0);
    if (m?.type === 'audio' || x.son_seul) { const a = sonsDessus.get(x.id); if (a) reglerSon(a, gain, ui.sourdine || !x.son?.actif, niveauFondu(x.fondu, t - x.debut, dd, 'son')); continue; }
    const el = m?.type === 'image' ? $('#i-dessus') : vDessus;
    appliquerCles(el,x.cles,t-x.debut);
    el.style.opacity = String(niveauFondu(x.fondu,t-x.debut,dd,'image')*valeurCle(x.cles,'opacite',t-x.debut));
    if (m?.type === 'video') reglerSon(vDessus,gain,ui.sourdine || !x.son?.actif,niveauFondu(x.fondu,t-x.debut,dd,'son'));
  }
  for (const x of [vDessus, $('#i-dessus')]) {
    const actif = P.superpositions.some((y) => (y.fondu || y.cles) && t >= y.debut && t < y.debut + y.sortie - y.entree && (media(y.media)?.type === 'image') === (x.tagName === 'IMG'));
    if (!actif && x.style.opacity) x.style.opacity = '';
  }
}
/** Un plan qui montre une photo (image fixe) ? */
const estFixe = (it) => it?.type === 'plan' && media(it.media)?.type === 'image';
function afficherSegment(s, decalage, jouer) {
  const v = PV[prog.actif];
  const autre = PV[1 - prog.actif];
  $('#vis-titre').innerHTML = `<b>${esc(s.it.id)}</b>${s.it.titre ? ` · ${esc(s.it.titre)}` : ''} <span class="dim">· ${s.k + 1}/${seq.segs.length}</span>`;
  const img = $('#i-fixe-m');
  if (estFixe(s.it)) {
    // une transition vers cette photo (Dérush 12) : la vidéo qui sort continue dessous jusqu'à la fin du passage
    const tr = transitionA(s.debut + decalage);
    PV.forEach((x) => { if (tr?.entrant === s.it.id && x === PV[prog.actif]) return; x.pause(); x.classList.add('cache'); });
    aSon.pause();
    $('#carte').classList.add('cache');
    const url = urlMedia(s.it.media, 'lecture');
    if (img.dataset.src !== url) { img.src = url; img.dataset.src = url; }
    placer(img, media(s.it.media), 0);
    appliquerCouleur(img, s.it);
    img.classList.remove('cache');
    return;
  }
  img.classList.add('cache');
  if (s.it.type === 'plan') {
    const m = media(s.it.media);
    mettreMedia(v, m);
    appliquerCouleur(v, s.it);
    const cible = sourceDe(s.it, decalage);
    if (Math.abs((v.currentTime || 0) - cible) > 0.5 / F() || v.readyState === 0) v.currentTime = cible;
    // la vitesse du plan (Dérush 12) : le lecteur joue plus vite ou plus lentement, le son suit sans changer de hauteur
    regler_vitesse_lecteur(v, s.it);
    const version = versionSon(s.it);
    const separe=sonDeborde(s.it);
    const fondu = niveauFondu(s.it.fondu, decalage, s.fin - s.debut, 'son');
    reglerSon(v, s.it.son?.gain_db, ui.sourdine || s.it.son?.actif === false || !!version || separe, fondu);
    if (!separe && version && s.it.son?.actif !== false) {
      mettreMedia(aSon, m, version);
      if (Math.abs((aSon.currentTime || 0) - cible) > 0.08) aSon.currentTime = cible;
      regler_vitesse_lecteur(aSon, s.it);
      reglerSon(aSon, s.it.son?.gain_db, ui.sourdine, fondu);
      if (jouer) aSon.play().catch(() => {}); else aSon.pause();
    } else aSon.pause();
    if (m.type === 'video') placer(v, m, cible);
    v.classList.toggle('cache', m.type !== 'video');
    // une transition en cours (Dérush 12) : l'autre lecteur montre le plan qui sort (ou qui entre) ; majTransitions s'en occupe
    if (!transitionA(s.debut + decalage)) {
      autre.classList.add('cache');
      autre.pause();
    }
    if (m.type === 'video') $('#carte').classList.add('cache');
    else carte('son', `<div><div class="genre">Son seul · ${esc(m.nom)}</div><div class="grand">${esc(s.it.titre || s.it.id)}</div><div class="consigne">${esc(extraitPlan(s.it) || 'L’IA créera les images de ce passage.')}</div></div>`);
    if (jouer) v.play().catch(() => {});
  } else {
    PV.forEach((x) => { x.pause(); x.classList.add('cache'); });
    aSon.pause();
    carte('case', `<div><div class="genre">À créer · ${esc(GENRES_BLOC[s.it.genre])}</div><div class="grand">${esc(s.it.titre || s.it.id)}</div><div class="consigne">${esc(s.it.consigne || 'Pas encore de consigne : précise dans les infos ce que l’IA doit créer ici.')}</div></div>`);
  }
}
// Une piste continue pour le son qui précède ou prolonge son plan. Le lecteur vidéo
// peut alors changer de plan sans redémarrer le son à la coupe.
const sonDeborde=it=>!!(it.son?.avant_s || it.son?.apres_s);
function sonsQuiDebordent(t) {
  const actifs=[];
  for(const s of seq.segs) {
    const it=s.it;
    if(!sonDeborde(it)||it.son?.actif===false||it.type!=='plan')continue;
    const m=media(it.media);
    if(!m?.audio)continue;
    const k=vitesseDe(it),fps=F(),{avant,apres}=debordements(it);
    const debut=Math.max(0,s.debut-Math.round(Math.min(avant,it.entree/k)*fps)/fps);
    const fin=s.fin+Math.round(Math.min(apres,Math.max(0,m.duree-it.sortie)/k)*fps)/fps;
    if(t>=debut && t<fin)actifs.push({id:'son-'+it.id,it,debut,fin,origine:s.debut});
  }
  return actifs;
}
/** Ce qui est posé par-dessus le montage au temps t : tous les sons, et l'image (la première vidéo ou photo). */
function majDessus(jouer) {
  const t = prog.t;
  const ici = P.superpositions.filter((s) => t >= s.debut && t < s.debut + (s.sortie - s.entree));
  // les sons posés par-dessus (une voix off, une musique) : ils se jouent en plus, ensemble, sans rien cacher
  const sons = ui.mode === 'montage' ? ici.filter((s) => (media(s.media)?.type === 'audio' || s.son_seul) && s.son?.actif !== false) : [];
  const prolonges=ui.mode==='montage'?sonsQuiDebordent(t):[];
  for (const [id, a] of sonsDessus) if (!sons.some(s=>s.id===id) && !prolonges.some(s=>s.id===id)) { a.pause(); sonsDessus.delete(id); }
  for(const {id,it,debut,fin,origine} of prolonges){
    const a=lecteurSon(id);
    mettreMedia(a,media(it.media),versionSon(it)??'lecture');
    regler_vitesse_lecteur(a,it);
    const cible=Math.max(0,sourceDe(it,t-origine));
    if(!jouer||Math.abs((a.currentTime||0)-cible)>.09)a.currentTime=cible;
    reglerSon(a,valeurCle(it.cles,'gain',t-origine,it.son?.gain_db??0),ui.sourdine,niveauFondu(it.fondu,t-debut,fin-debut,'son'));
    if(jouer&&a.paused)a.play().catch(()=>{});
    if(!jouer)a.pause();
  }
  for (const sv of sons) {
    const a = lecteurSon(sv.id);
    regler_vitesse_lecteur(a,sv);
    mettreMedia(a, media(sv.media), versionSon(sv) ?? 'lecture'); // la voix claire choisie dans l'inspecteur, comme le rendu
    const c = sv.entree + (t - sv.debut);
    if (!jouer || Math.abs((a.currentTime || 0) - c) > 0.25) a.currentTime = c;
    reglerSon(a, sv.son?.gain_db, ui.sourdine);
    if (jouer && a.paused) a.play().catch(() => {});
    if (!jouer) a.pause();
  }
  const sp = ui.mode === 'montage' ? ici.find((s) => media(s.media)?.type !== 'audio' && !s.son_seul) : null;
  const m = sp && media(sp.media);
  const img = $('#i-dessus');
  if (m?.type !== 'video') { vDessus.pause(); vDessus.classList.add('cache'); }
  if (m?.type !== 'image') img.classList.add('cache');
  // une photo posée par-dessus (un logo, une image) : la vidéo finale la montre, l'aperçu aussi
  if (m?.type === 'image') {
    const url = urlMedia(m.id, 'lecture');
    if (img.dataset.src !== url) { img.src = url; img.dataset.src = url; }
    img.classList.toggle('incrustation', sp.cadre === 'incrustation');
    if (sp.cadre !== 'incrustation') placer(img, m, 0);
    img.classList.remove('cache');
    return;
  }
  if (m?.type !== 'video') return;
  mettreMedia(vDessus, m);
  const cible = sp.entree + (t - sp.debut);
  if (!jouer || Math.abs((vDessus.currentTime || 0) - cible) > 0.25) vDessus.currentTime = cible;
  reglerSon(vDessus, sp.son?.gain_db, ui.sourdine || !sp.son?.actif);
  vDessus.classList.toggle('incrustation', sp.cadre === 'incrustation');
  if (sp.cadre !== 'incrustation') placer(vDessus, m, cible);
  vDessus.classList.remove('cache');
  if (jouer && vDessus.paused) vDessus.play().catch(() => {});
  if (!jouer) vDessus.pause();
}
function majIndicEcran() {
  const actives = P.indications.filter((i) => !estEffet(i) && prog.t >= i.debut && prog.t < i.fin);
  $('#indic-ecran').innerHTML = actives.map((i) => `<div><b>${esc(GENRES_INDICATION[i.genre])}</b> — ${esc(i.consigne || '(sans consigne)')}</div>`).join('');
}
function majTete() {
  if (!P) return; // le lecteur peut encore envoyer timeupdate après la fermeture du projet
  if (ui.vue === 'claude') {
    const t = $('#v-claude').currentTime || 0;
    $('#tete').style.left = `${t * ui.pps}px`;
    $('#tc').innerHTML = `${tc(t, F())}<small>vidéo de l’IA</small>`;
    return;
  }
  $('#tete').style.left = `${prog.t * ui.pps}px`;
  if (ui.panneau === 'texte' && ui.texteVue === 'montage') surlignerMotMontage();
  if (ui.mode === 'montage') $('#tc').innerHTML = `${tc(prog.t, F())}<small>image ${versImage(prog.t, F())} · montage</small>`;
}
function progAfficher() {
  majTete();
  if (ui.mode !== 'montage' || ui.vue !== 'montage') return;
  majIndicEcran();
  vRush.classList.add('cache');
  if (!seq.segs.length) {
    $('#i-fixe-m').classList.add('cache');
    majHabillage();
    PV.forEach((v) => { v.pause(); v.classList.add('cache'); });
    $('#carte').classList.add('cache');
    vDessus.classList.add('cache');
    $('#i-dessus').classList.add('cache');
    $('#vis-titre').innerHTML = '';
    afficherVide();
    return;
  }
  const s = segmentA(seq, Math.min(prog.t, seq.duree - 1e-6)) ?? seq.segs.at(-1);
  afficherSegment(s, Math.min(prog.t, s.fin) - s.debut, false);
  majDessus(false);
  majCadre();
  majFondus();
  majTransitions(false);
  majHabillage();
}
function progPositionner(t) {
  if (ui.vue !== 'montage') montrerVue('montage');
  prog.t = borner(t, 0, seq.duree);
  if (prog.lecture) {
    const s = segmentA(seq, prog.t);
    if (!s) return progPause();
    demarrerSegment(s, prog.t - s.debut);
  } else progAfficher();
  suivreTete();
}
function progLire() {
  if (!seq.segs.length) {
    // la vidéo finale dure ce que durent les plans : ce qui est posé par-dessus seul ne fait pas de vidéo
    if (P?.superpositions.length) note('Le montage est encore vide : pose une vidéo ou une photo dans sa piste, ce qui est par-dessus se lit avec elle. Pour réécouter un son seul, clique sa vignette dans tes médias.');
    return;
  }
  if (ui.vue !== 'montage') montrerVue('montage');
  if (prog.t >= seq.duree - 1e-3) prog.t = 0;
  vRush.pause();
  // l'audio de la page (sons montés au-dessus de 0 dB) ne démarre que sur un geste : celui-ci
  if (AUDIO_PAGE.ctx?.state === 'suspended') AUDIO_PAGE.ctx.resume().catch(() => {});
  prog.lecture = true;
  const s = segmentA(seq, prog.t) ?? seq.segs[0];
  demarrerSegment(s, prog.t - s.debut);
  cancelAnimationFrame(prog.raf);
  prog.raf = requestAnimationFrame(boucleProg);
  majBoutonLire();
}
function progPause() {
  prog.lecture = false;
  cancelAnimationFrame(prog.raf);
  // tous les lecteurs, dont les sons posés par-dessus (voix off, musique) : ils s'arrêtent avec l'image
  for (const v of lecteursMontage()) v.pause();
  majBoutonLire();
}
function arreterLecture() {
  progPause();
  vRush.pause();
}
function demarrerSegment(s, decalage) {
  prog.seg = s;
  prog.prepare = null;
  afficherSegment(s, decalage, s.it.type === 'plan' && !estFixe(s.it));
  if (s.it.type !== 'plan' || estFixe(s.it)) prog.t0perf = performance.now() - decalage * 1000;
}
function boucleProg() {
  if (!prog.lecture) return;
  // le projet s'est fermé pendant la lecture (une IA en a ouvert un autre) : la boucle s'éteint, elle ne lit plus rien
  if (!P || !prog.seg) return progPause();
  const s = prog.seg;
  if (s.it.type === 'plan' && !estFixe(s.it)) {
    const v = PV[prog.actif];
    prog.t = Math.max(s.debut, s.debut + montageDe(s.it, v.currentTime));
    if (versionSon(s.it) && !aSon.paused && Math.abs(aSon.currentTime - v.currentTime) > 0.12) aSon.currentTime = v.currentTime;
    if (v.ended || v.currentTime >= s.it.sortie - 0.5 / F() || prog.t >= s.fin) return segmentSuivant();
  } else {
    prog.t = s.debut + (performance.now() - prog.t0perf) / 1000;
    if (prog.t >= s.fin) return segmentSuivant();
  }
  if (!prog.prepare && s.fin - prog.t < 1.2) {
    const n = seq.segs[s.k + 1];
    prog.prepare = n ?? true;
    if (n?.it.type === 'plan' && !estFixe(n.it)) {
      const v = PV[1 - prog.actif];
      mettreMedia(v, media(n.it.media));
      appliquerCouleur(v, n.it);
      // une transition l'amène : il commence un peu avant son début (Dérush 12)
      v.currentTime = Math.max(0, n.it.entree - (transitionsVues().plans.get(n.it.id)?.avant ?? 0) * vitesseDe(n.it));
      regler_vitesse_lecteur(v, n.it);
    }
  }
  majTete();
  majIndicEcran();
  majDessus(true);
  majCadre();
  majFondus();
  majTransitions(true);
  if (s.it.type === 'plan' && !estFixe(s.it)) { const mv = media(s.it.media); if (mv?.type === 'video') placer(PV[prog.actif], mv, PV[prog.actif].currentTime); }
  majHabillage();
  suivreTete();
  prog.raf = requestAnimationFrame(boucleProg);
}
function segmentSuivant() {
  const s = seq.segs[prog.seg.k + 1];
  if (!s) {
    progPause();
    prog.t = seq.duree;
    progAfficher();
    return;
  }
  if (s.it.type === 'plan' && !estFixe(s.it) && prog.prepare === s) prog.actif = 1 - prog.actif;
  prog.t = s.debut;
  demarrerSegment(s, 0);
  prog.raf = requestAnimationFrame(boucleProg);
}
function sautElement(sens) {
  const bornes = [0, ...seq.segs.map((s) => s.fin)];
  const t = prog.t;
  const cible = sens > 0 ? bornes.find((b) => b > t + 1e-6) : [...bornes].reverse().find((b) => b < t - 1e-6);
  if (cible != null) { progPause(); definirMode('montage'); progPositionner(cible); }
}

// =====================================================================
// Chronologie
// =====================================================================
const ZMIN = 2;
const ZMAX = 1500;
const ppsDepuisZoom = (v) => ZMIN * (ZMAX / ZMIN) ** (v / 100);
const zoomDepuisPps = (p) => (100 * Math.log(p / ZMIN)) / Math.log(ZMAX / ZMIN);
const TL = $('#tl');
const tempsDepuisX = (clientX) => (clientX - $('#tl-interieur').getBoundingClientRect().left) / ui.pps;
/**
 * La partie de la timeline qu'on dessine : ce qui est à l'écran, plus un écran de marge de chaque côté. Zoomée à fond,
 * la timeline mesure plus d'un million de pixels : tout dessiner (graduations, vignettes, ondes) bloquait l'app.
 */
let vueDessinee = {x0: 0, x1: 0};
function vueTl() {
  const w = TL.clientWidth || 1200;
  return {x0: Math.max(0, TL.scrollLeft - w), x1: TL.scrollLeft + 2 * w};
}
const largeurTl = () => {
  const finDessus = Math.max(0, ...P.superpositions.map((s) => s.debut + s.sortie - s.entree), ...P.indications.map((i) => i.fin));
  return Math.max(seq.duree + 20, finDessus + 10, dureeClaudeTl() + 10, 30) * ui.pps + 200;
};
function rendreTimeline() {
  const largeur = largeurTl();
  $('#tl-interieur').style.width = `${largeur}px`;
  vueDessinee = vueTl();
  rendreRegle(largeur);
  rendreIndications();
  rendreDessus();
  rendreMontage();
  rendreClaudePiste();
  majTete();
}
function rendreRegle(largeur) {
  const pas = [1 / F(), 2 / F(), 5 / F(), 10 / F(), 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((p) => p * ui.pps >= 84) ?? 3600;
  const petit = pas / 5;
  let html = '';
  // seulement les graduations de la partie visible
  const k0 = Math.floor(vueDessinee.x0 / ui.pps / pas);
  const k1 = Math.ceil(Math.min(largeur, vueDessinee.x1) / ui.pps / pas);
  for (let k = k0; k <= k1; k++) {
    const t = k * pas;
    const label = pas < 1 ? tc(t, F()) : t >= 3600 ? tc(t, F()).slice(0, 8) : tc(t, F()).slice(3, 8);
    html += `<div class="trait" style="left:${t * ui.pps}px">${label}</div>`;
    if (petit * ui.pps >= 12) for (let j = 1; j < 5; j++) html += `<div class="trait petit" style="left:${(t + j * petit) * ui.pps}px"></div>`;
  }
  // les marqueurs (Dérush 12) : un drapeau de couleur sur la règle, son nom à côté
  for (const k of P.marqueurs ?? []) {
    const sel = ui.sel?.type === 'marqueur' && ui.sel.id === k.id;
    html += `<div class="marqueur${sel ? ' sel' : ''}" data-marqueur="${esc(k.id)}" style="left:${k.t * ui.pps}px;--c:${COULEURS_MARQUEUR[k.couleur] ?? COULEURS_MARQUEUR.jaune}" title="${esc(`${k.nom} · ${tc(k.t, F())}`)}"><i></i><span>${esc(k.nom)}</span></div>`;
  }
  const repere = $('#fin-montage');
  repere.style.left = `${seq.duree * ui.pps}px`;
  repere.classList.toggle('cache', !seq.duree);
  $('#regle').innerHTML = html;
}
function couloirs(liste, debut, fin) {
  const tri = [...liste].sort((a, b) => debut(a) - debut(b));
  const fins = [];
  const res = new Map();
  for (const x of tri) {
    let k = fins.findIndex((f) => f <= debut(x) + 1e-9);
    if (k < 0) { k = fins.length; fins.push(0); }
    fins[k] = fin(x);
    res.set(x.id, k);
  }
  return {res, n: Math.max(1, fins.length)};
}
function rendreIndications() {
  const piste = $('#piste-indic');
  const {res, n} = couloirs(P.indications, (i) => i.debut, (i) => i.fin);
  piste.style.height = `${28 + n * 26}px`;
  $('#ecran-montage').style.setProperty('--h-notes', P.indications.length ? piste.style.height : '0px');
  piste.innerHTML = `<span class="piste-nom">${ic('baguette')}Effets et notes</span>${P.indications.map((i) => {
    const sel = ui.sel?.type === 'indic' && ui.sel.id === i.id;
    const pos = `left:${i.debut * ui.pps}px;width:${Math.max(6, (i.fin - i.debut) * ui.pps)}px;top:${22 + res.get(i.id) * 26}px`;
    if (estEffet(i)) {
      const d = CATALOGUE[i.modele];
      const court = (i.fin - i.debut) * ui.pps < 64;
      return `<div class="indic effet cat-${d.categorie}${court ? ' court' : ''}${sel ? ' sel' : ''}" data-id="${esc(i.id)}" style="${pos};min-width:${court ? 20 : 6}px" title="${esc(resumeEffet(i))}">${court || d.categorie === 'transition' || d.categorie === 'son' ? '' : '<span class="poignee g"></span>'}${ic(ICONE_CAT[d.categorie])}<span class="nom">${esc(resumeEffet(i))}</span>${court || d.categorie === 'transition' || d.categorie === 'son' ? '' : '<span class="poignee d"></span>'}</div>`;
    }
    return `<div class="indic${sel ? ' sel' : ''}" data-id="${esc(i.id)}" style="${pos}" title="${esc(`${GENRES_INDICATION[i.genre]} — ${i.consigne}`)}"><span class="poignee g"></span>${esc(GENRES_INDICATION[i.genre])} — ${esc(i.consigne || '…')}<span class="poignee d"></span></div>`;
  }).join('')}`;
}
function rendreDessus() {
  const piste = $('#piste-dessus');
  const {res, n} = couloirs(P.superpositions, (s) => s.debut, (s) => s.debut + s.sortie - s.entree);
  // les clips commencent sous l'étiquette de la piste : un clip posé tout au début garde son nom lisible
  const haut = n ? 18 : 6;
  piste.style.height = `${(n ? 22 : 12) + n * 28}px`;
  $('#ecran-montage').style.setProperty('--h-dessus', P.superpositions.length ? piste.style.height : '0px');
  piste.innerHTML = `<span class="piste-nom">${ic('calques')}Par-dessus</span>${P.superpositions.map((s) => {
    const m = media(s.media);
    const sel = ui.sel?.type === 'dessus' && ui.sel.id === s.id;
    const son = m?.type === 'audio' || !!s.son_seul;
    return `<div class="dessus${son ? ' son' : ''}${s.voix_off ? ' voix-off' : ''}${sel ? ' sel' : ''}" data-id="${esc(s.id)}" style="left:${s.debut * ui.pps}px;width:${Math.max(6, (s.sortie - s.entree) * ui.pps)}px;top:${haut + res.get(s.id) * 28}px" title="${esc(`${s.id} · ${m?.nom ?? ''}`)}">${son ? `<canvas class="onde-dessus" data-onde-dessus="${esc(s.id)}"></canvas>` : ''}<span class="poignee g"></span><b>${esc(s.id)}</b> ${esc(s.titre || (s.voix_off ? 'Voix off' : m?.nom) || '')}${!son && s.cadre === 'incrustation' ? ' · incrustation' : ''}<span class="poignee d"></span></div>`;
  }).join('')}`;
  for (const s of P.superpositions) {
    const m = media(s.media);
    if (m?.type !== 'audio' && !s.son_seul) continue;
    if (C.ondes.has(m.id)) dessinerOndeDessus(s);
    else charger('ondes', m).then(() => dessinerOndeDessus(s));
  }
}
/** La forme du son d'une voix off ou d'une musique posée par-dessus (dessinée seulement sur sa partie visible). */
function dessinerOndeDessus(s) {
  const cv = $(`#piste-dessus canvas[data-onde-dessus="${CSS.escape(String(s.id))}"]`);
  const m = media(s.media);
  const o = m && C.ondes.get(m.id);
  if (!cv || !o) return;
  const gauche = s.debut * ui.pps;
  const L = Math.max(6, (s.sortie - s.entree) * ui.pps);
  const a = Math.max(0, vueDessinee.x0 - gauche);
  const b = Math.min(L, vueDessinee.x1 - gauche);
  if (b <= a) { cv.style.width = '0px'; return; }
  cv.style.left = `${a}px`;
  cv.style.width = `${b - a}px`;
  const W = Math.max(1, Math.round((b - a) * DPR()));
  const H = Math.round((cv.clientHeight || 24) * DPR());
  if (!H) return;
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(48, 209, 88, .5)';
  const duree = s.sortie - s.entree;
  g.beginPath();
  for (let x = 0; x < W; x++) {
    const t0 = s.entree + ((a + (x / W) * (b - a)) / L) * duree;
    const t1 = s.entree + ((a + ((x + 1) / W) * (b - a)) / L) * duree;
    let mx = 0;
    const i0 = Math.floor(t0 * o.pps);
    const i1 = Math.max(i0 + 1, Math.ceil(t1 * o.pps));
    for (let i = i0; i < i1 && i < o.niveaux.length; i++) if (o.niveaux[i] > mx) mx = o.niveaux[i];
    const hh = Math.max(1, (mx / 100) * (H - 4));
    g.rect(x, (H - hh) / 2, 1, hh); // centrée sur le clip, comme une voix
  }
  g.fill();
}
function rendreMontage() {
  const piste = $('#piste-montage');
  const parts = [`<span class="piste-nom">${ic('film')}Montage</span>`];
  if (!seq.segs.length) parts.push(`<div class="depose-ici"><span>${P.medias.length ? '<b>Glisse un média ici</b> ou clique sur le + de sa vignette' : modeProjet() === 'motion' ? '<b>Rien à importer</b> : décris ton animation à droite, la vidéo de ton IA et ses blocs apparaîtront en dessous' : '<b>Importe tes vidéos</b>, puis glisse-les ici'}</span></div>`);
  const aDessiner = [];
  const aCharger = new Set();
  for (const s of seq.segs) {
    const it = s.it;
    const L = Math.max(3, (s.fin - s.debut) * ui.pps);
    const sel = (ui.sel?.type === 'item' && ui.sel.id === it.id) || ui.multi.has(it.id);
    const pos = `left:${s.debut * ui.pps}px;width:${L}px`;
    if (it.type === 'plan') {
      const m = media(it.media);
      if (!m) continue;
      const sonSeul = m.type === 'audio';
      const fixe = m.type === 'image';
      const images = sonSeul ? '' : vignettesVisibles(it, m, s.debut * ui.pps, L);
      const ext = extraitPlan(it, sonSeul ? 220 : 120);
      const version = versionSon(it);
      const k = vitesseDe(it);
      const badges = `${it.essentiel ? `<span class="etoile" title="Essentiel : l’IA doit le garder">${ic('etoile', 'plein')}</span>` : ''}${fixe ? '<span>photo</span>' : ''}${k !== 1 ? `<span class="vitesse${k < 1 ? ' ralenti' : ''}" title="${k < 1 ? 'Ralenti' : 'Accéléré'}">${nomVitessePlan(k)}</span>` : ''}`;
      // les fondus (Dérush 12) : une pente au début et à la fin du clip
      const fd = fonduPropre(it.fondu);
      const pass = transitionsVues().passages.find((x) => x.entrant === it.id && !x.impossible);
      const trans = pass ? `<i class="trans-clip ${pass.genre}" style="width:${Math.min(L, pass.demi * ui.pps)}px" title="${esc(GENRES_TRANSITION[pass.genre])} : ${String(Math.round(pass.demi * 200) / 100).replace('.', ',')} s"></i>` : '';
      const pentes = trans + (fd ? `${fd.entree ? `<i class="pente entree" style="width:${Math.min(L, fd.entree * ui.pps)}px" title="Fondu d’entrée : ${String(fd.entree).replace('.', ',')} s"></i>` : ''}${fd.sortie ? `<i class="pente sortie" style="width:${Math.min(L, fd.sortie * ui.pps)}px" title="Fondu de sortie : ${String(fd.sortie).replace('.', ',')} s"></i>` : ''}` : '');
      parts.push(`<div class="clip plan${sonSeul ? ' son-seul' : ''}${fixe ? ' fixe' : ''}${it.son?.actif === false ? ' muet' : ''}${sel ? ' sel' : ''}" data-id="${esc(it.id)}" style="${pos}" title="${esc(`${it.id} · ${m.nom} ${tc(it.entree, fpsSrc(m))} → ${tc(it.sortie, fpsSrc(m))}`)}"><div class="images">${images}</div>${pentes}${badges ? `<div class="badges">${badges}</div>` : ''}<div class="titre-clip"><b>${esc(it.id)}</b>${esc(it.titre || m.nom)}${version ? ` · ${NOMS_VERSION[version]}` : ''}${ext ? ` <span style="opacity:.7">« ${esc(ext)} »</span>` : ''}</div><canvas data-onde="${esc(it.id)}"></canvas><span class="poignee g"></span><span class="poignee d"></span></div>`);
      // débordement du son (J-cut avant, L-cut après)
      const {avant, apres} = debordements(it);
      if (avant || apres) parts.push(`<div class="son-deborde" style="left:${(s.debut - avant) * ui.pps}px;width:${(s.fin - s.debut + avant + apres) * ui.pps}px" title="Le son déborde : ${avant ? `${avant} s avant` : ''}${avant && apres ? ', ' : ''}${apres ? `${apres} s après` : ''}"></div>`);
      aDessiner.push(s);
      if (!C.mots.has(m.id)) aCharger.add(m);
    } else {
      const nRefs = (P.references ?? []).filter((r) => r.cible === it.id).length;
      parts.push(`<div class="clip case${sel ? ' sel' : ''}" data-id="${esc(it.id)}" style="${pos}" title="Glisse ici des images, des modèles 3D ou des documents pour l’IA"><div class="titre-clip">${nRefs ? `<span class="nb-refs" title="${nRefs} fichier(s) pour l’IA">${ic('trombone')}${nRefs}</span>` : ''}<b>${esc(it.id)}</b> À créer · ${esc(GENRES_BLOC[it.genre])}${it.titre ? ` — ${esc(it.titre)}` : ''}<br><span style="opacity:.75">${esc(it.consigne || '')}</span></div><span class="poignee g"></span><span class="poignee d"></span></div>`);
    }
  }
  piste.innerHTML = parts.join('');
  if (ui.clipsVus) for (const c of $$('.clip', piste)) if (!ui.clipsVus.has(c.dataset.id)) c.classList.add('neuf');
  ui.clipsVus = new Set(P.montage.map((it) => it.id));
  // les toiles retrouvées en un seul passage : chercher chaque plan dans toute la page coûtait le carré du nombre de plans
  const toiles = toilesOndes();
  const ondesAttendues = new Set();
  for (const s of aDessiner) {
    const m = media(s.it.media);
    if (C.ondes.has(m.id)) dessinerOndeClip(s, toiles.get(s.it.id));
    else ondesAttendues.add(m);
  }
  for (const m of ondesAttendues) charger('ondes', m).then(() => dessinerOndesRush(m.id));

  // le texte des plans arrive après coup : on réaffiche une fois chargé
  if (aCharger.size) Promise.all([...aCharger].map((m) => charger('mots', m))).then(() => { rendreMontage(); if (!prog.lecture) progAfficher(); });
}
/** Les vignettes d'un plan, seulement là où la timeline est visible (gauche : le bord du plan, L : sa largeur, en px). */
function vignettesVisibles(it, m, gauche, L) {
  if (!m.vignettes) return '';
  const lw = (m.vignettes.l * 40) / m.vignettes.h;
  const n = Math.max(1, Math.ceil(L / lw));
  const j0 = Math.max(0, Math.floor((vueDessinee.x0 - gauche) / lw));
  const j1 = Math.min(n - 1, Math.floor((vueDessinee.x1 - gauche) / lw));
  let html = '';
  for (let j = j0; j <= j1; j++) html += `<div style="left:${j * lw}px;${styleVignette(m, it.entree + ((j + 0.5) / n) * (it.sortie - it.entree), 40)}"></div>`;
  return html;
}
/** Les toiles des ondes de la piste Montage, par id de plan (une seule recherche pour toute la piste). */
function toilesOndes() {
  return new Map($$('#piste-montage canvas[data-onde]').map((c) => [c.dataset.onde, c]));
}
/** La forme du son d'un rush vient d'arriver : on dessine l'onde de ses plans. */
function dessinerOndesRush(idMedia) {
  if (!P) return;
  const toiles = toilesOndes();
  for (const s of seq.segs) if (s.it.type === 'plan' && s.it.media === idMedia) dessinerOndeClip(s, toiles.get(s.it.id));
}
/** L'onde d'un plan (s : son segment dans la séquence, cv : sa toile) : dessinée seulement sur sa partie visible. */
function dessinerOndeClip(s, cv) {
  const it = s?.it;
  const m = it && media(it.media);
  const o = m && C.ondes.get(m.id);
  if (!cv || !o) return;
  const gauche = s.debut * ui.pps;
  const L = Math.max(3, (s.fin - s.debut) * ui.pps);
  const a = Math.max(0, vueDessinee.x0 - gauche);
  const b = Math.min(L, vueDessinee.x1 - gauche);
  if (b <= a) { cv.style.width = '0px'; return; }
  cv.style.left = `${a}px`;
  cv.style.width = `${b - a}px`;
  const W = Math.max(1, Math.round((b - a) * DPR()));
  // 16 px, la hauteur fixée par « .clip canvas » (style.css) : relire cv.clientHeight juste après avoir écrit son style
  // forçait une mise en page par plan visible
  const H = Math.round(16 * DPR());
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = m.type === 'video' ? 'rgba(255,170,160,0.85)' : '#64d2ff';
  const duree = it.sortie - it.entree;
  g.beginPath();
  for (let x = 0; x < W; x++) {
    const t0 = it.entree + ((a + (x / W) * (b - a)) / L) * duree;
    const t1 = it.entree + ((a + ((x + 1) / W) * (b - a)) / L) * duree;
    let mx = 0;
    const i0 = Math.floor(t0 * o.pps);
    const i1 = Math.max(i0 + 1, Math.ceil(t1 * o.pps));
    for (let i = i0; i < i1 && i < o.niveaux.length; i++) if (o.niveaux[i] > mx) mx = o.niveaux[i];
    const hh = Math.max(0.5, (mx / 100) * (H - 2));
    g.rect(x, H - hh, 1, hh);
  }
  g.fill();
}
/** On a fait défiler la timeline hors de la partie dessinée : on dessine la nouvelle (graduations, vignettes, ondes). */
function dessinerPartieVisible() {
  if (!P || ui.ecran !== 'montage') return;
  const avant = vueDessinee;
  vueDessinee = vueTl();
  if(!$('#piste-blocs').classList.contains('cache'))rendreBlocsIA();
  rendreRegle(parseFloat($('#tl-interieur').style.width) || largeurTl());
  // les plans retrouvés en un seul passage (une recherche dans toute la page par plan coûtait le carré de leur nombre)
  const clips = new Map($$('#piste-montage > .clip.plan').map((c) => [c.dataset.id, c]));
  for (const s of seq.segs) {
    const it = s.it;
    if (it.type !== 'plan') continue;
    const gauche = s.debut * ui.pps;
    const L = Math.max(3, (s.fin - s.debut) * ui.pps);
    // hors de la partie dessinée avant et de la nouvelle : rien n'y est dessiné, rien à effacer
    const dehors = (v) => gauche + L <= v.x0 || gauche >= v.x1;
    if (dehors(avant) && dehors(vueDessinee)) continue;
    const m = media(it.media);
    const el = m && clips.get(it.id);
    if (!el) continue;
    if (m.type !== 'audio') el.querySelector('.images').innerHTML = vignettesVisibles(it, m, gauche, L);
    dessinerOndeClip(s, el.querySelector('canvas[data-onde]'));
  }
  for (const sp of P.superpositions) if (media(sp.media)?.type === 'audio') dessinerOndeDessus(sp);
}
/** Une seule fois par image affichée (et quand même si la fenêtre est cachée, où les images ne passent plus). */
function prochaineImage(fn) {
  let fait = false;
  const go = () => { if (!fait) { fait = true; fn(); } };
  requestAnimationFrame(go);
  setTimeout(go, 48);
}
let defilementPrevu = false;
TL.addEventListener('scroll', () => {
  if (defilementPrevu) return;
  defilementPrevu = true;
  prochaineImage(() => {
    defilementPrevu = false;
    const w = TL.clientWidth || 1200;
    // encore un demi-écran d'avance de chaque côté : rien à faire
    if ((TL.scrollLeft - vueDessinee.x0 >= w * 0.5 || vueDessinee.x0 <= 0) && vueDessinee.x1 - (TL.scrollLeft + w) >= w * 0.5) return;
    dessinerPartieVisible();
  });
}, {passive: true});
function suivreTete() {
  const x = prog.t * ui.pps;
  if (x < TL.scrollLeft + 20 || x > TL.scrollLeft + TL.clientWidth - 60) TL.scrollLeft = Math.max(0, x - TL.clientWidth * 0.15);
}
function montrerDansTimeline(t) {
  const x = t * ui.pps;
  if (x < TL.scrollLeft || x > TL.scrollLeft + TL.clientWidth - 40) TL.scrollLeft = Math.max(0, x - TL.clientWidth / 2);
}
// ——— Aimant (idée de FreeCut, licence MIT) : les bords collent aux bords des plans et à la tête de lecture. ⌘ pour s'en passer. ———
const AIMANT_PX = 8;
function ciblesAimant({tete = true, exclure = null} = {}) {
  const c = [0, seq.duree];
  for (const s of seq.segs) c.push(s.debut, s.fin);
  if (tete) c.push(prog.t);
  for (const i of P.indications) if (i.id !== exclure) c.push(i.debut, i.fin);
  for (const s of P.superpositions) if (s.id !== exclure) c.push(s.debut, s.debut + s.sortie - s.entree);
  return c;
}
function aimanter(t, cibles, ev, px = AIMANT_PX) {
  if (ev?.metaKey || ev?.ctrlKey) { cacherGuide(); return t; }
  let best = null;
  let ecart = px / ui.pps;
  for (const c of cibles) {
    const d = Math.abs(c - t);
    if (d <= ecart) { ecart = d; best = c; }
  }
  if (best == null) { cacherGuide(); return t; }
  const g = $('#guide-aimant');
  g.style.left = `${best * ui.pps}px`;
  g.classList.remove('cache');
  return best;
}
const cacherGuide = () => $('#guide-aimant').classList.add('cache');

// ——— Mode ciseaux (idée de FreeCut) : un clic sur un plan le coupe là ; colle à la tête de lecture à 10 px près ———
function definirOutil(o) {
  ui.outil = o;
  TL.classList.toggle('outil-lame', o === 'lame');
  $('#b-lame').classList.toggle('actif', o === 'lame');
  $('#guide-lame').classList.add('cache');
  if (o === 'lame') note('Mode ciseaux : clique sur un plan (ou sur une voix off) pour le couper. V ou Échap pour revenir.');
}
function positionLame(ev) {
  const t = Math.max(0, tempsDepuisX(ev.clientX));
  const colle = !prog.lecture && Math.abs(t - prog.t) * ui.pps <= 10;
  return {t: colle ? prog.t : surGrille(t, F()), colle};
}
$('#tl-interieur').addEventListener('pointermove', (e) => {
  const g = $('#guide-lame');
  if (ui.outil !== 'lame' || !e.target.closest('.clip, .dessus')) return g.classList.add('cache');
  const {t, colle} = positionLame(e);
  g.style.left = `${t * ui.pps}px`;
  g.classList.toggle('colle', colle);
  g.classList.remove('cache');
});
$('#tl-interieur').addEventListener('pointerleave', () => $('#guide-lame').classList.add('cache'));

function regler(ev) {
  progPause();
  if (ui.mode !== 'montage') definirMode('montage');
  const t = Math.max(0, tempsDepuisX(ev.clientX));
  progPositionner(surGrille(aimanter(t, ciblesAimant({tete: false}), ev, 6), F()));
}
$('#tl-interieur').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const poignee = e.target.closest('.poignee');
  const clip = e.target.closest('.clip');
  const ind = e.target.closest('.indic');
  const des = e.target.closest('.dessus');
  if (ui.outil === 'lame' && clip && !poignee) {
    e.preventDefault();
    // le plan cliqué, jamais le son par-dessus resté sélectionné après une coupe
    return couper(positionLame(e).t, {plan: true});
  }
  if (ui.outil === 'lame' && des && !poignee) {
    e.preventDefault();
    return couperDessus(des.dataset.id, positionLame(e).t);
  }
  const mq = e.target.closest('.marqueur');
  if (mq) {
    e.preventDefault();
    const k = marqueur(mq.dataset.marqueur);
    if (k) { progPause(); if (ui.mode !== 'montage') definirMode('montage'); progPositionner(k.t); selectionner({type: 'marqueur', id: k.id}); rendreTimeline(); }
    return;
  }
  if (!clip && !ind && !des) {
    if (!e.target.closest('#regle')) selectionner(null);
    regler(e);
    const bouger = (ev) => regler(ev);
    window.addEventListener('pointermove', bouger);
    window.addEventListener('pointerup', () => { window.removeEventListener('pointermove', bouger); cacherGuide(); }, {once: true});
    return;
  }
  e.preventDefault();
  const cote = poignee ? (poignee.classList.contains('g') ? 'g' : 'd') : 'tout';
  if (clip && poignee) return rogner(e, clip.dataset.id, cote);
  if (ind) return bougerLibre(e, 'indic', ind.dataset.id, cote);
  if (des) return bougerLibre(e, 'dessus', des.dataset.id, cote);
  return glisser(e, clip.dataset.id);
});
// — déposer une vignette de média dans la timeline —
function cibleDepot(e) {
  const t = Math.max(0, tempsDepuisX(e.clientX));
  const r = $('#piste-dessus').getBoundingClientRect();
  if (e.clientY >= r.top && e.clientY < r.bottom) return {type: 'dessus', t: surGrille(t, F())};
  let k = seq.segs.findIndex((s) => (s.debut + s.fin) / 2 > t);
  if (k < 0) k = seq.segs.length;
  return {type: 'montage', k};
}
function finDepotTimeline() {
  TL.classList.remove('depot-actif');
  $('#insertion').classList.add('cache');
  $('#fantome-depot')?.remove();
}
const glisseUnMedia = (e) => !!ui.glisseMedia || [...(e.dataTransfer?.types ?? [])].includes('application/x-derush-media');
TL.addEventListener('dragover', (e) => {
  if (!glisseUnMedia(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  TL.classList.add('depot-actif');
  const c = cibleDepot(e);
  const ins = $('#insertion');
  let fantome = $('#fantome-depot');
  if (c.type === 'dessus') {
    ins.classList.add('cache');
    const m = media(ui.glisseMedia);
    if (!fantome) {
      fantome = document.createElement('div');
      fantome.id = 'fantome-depot';
      fantome.className = 'fantome';
      $('#piste-dessus').append(fantome);
    }
    const p = m ? passageDe(m) : null;
    const duree = ui.glisseMedias?.length > 1 ? ui.glisseMedias.reduce((a, id) => a + (media(id)?.type === 'image' ? 3 : media(id)?.duree ?? 0), 0) : p ? p.b - p.a : 3;
    fantome.style.left = `${c.t * ui.pps}px`;
    fantome.style.width = `${Math.max(8, duree * ui.pps)}px`;
  } else {
    fantome?.remove();
    ins.classList.remove('cache');
    ins.style.left = `${(c.k < seq.segs.length ? seq.segs[c.k].debut : seq.duree) * ui.pps}px`;
  }
});
TL.addEventListener('dragleave', (e) => { if (!TL.contains(e.relatedTarget)) finDepotTimeline(); });
TL.addEventListener('drop', (e) => {
  const id = e.dataTransfer?.getData('application/x-derush-media') || ui.glisseMedia;
  if (!id) return; // des fichiers venant du Finder : la fenêtre s'en occupe
  e.preventDefault();
  e.stopPropagation();
  const c = cibleDepot(e);
  finDepotTimeline();
  let groupe = ui.glisseMedias;
  try { groupe ??= JSON.parse(e.dataTransfer?.getData('application/x-derush-medias') || 'null'); } catch { /* un seul média */ }
  ui.glisseMedia = null;
  ui.glisseMedias = null;
  if (Array.isArray(groupe) && groupe.length > 1) poserMedias(groupe, c); else poserMedia(id, c);
  if (ui.mode !== 'montage') definirMode('montage'); // lâcher dans la timeline : on regarde le montage
});
$('#tl-interieur').addEventListener('dblclick', (e) => {
  const clip = e.target.closest('.clip');
  const des = e.target.closest('.dessus');
  const it = clip ? item(clip.dataset.id) : des ? dessus(des.dataset.id) : null;
  if (it?.media) chargerRush(it.media, it.entree, it.sortie);
});
/** Rogner un plan (ou changer la durée d'une case) : les éléments suivants se décalent. */
function rogner(e, id, cote) {
  const it = item(id);
  if (!it) return;
  if (ui.sel?.id !== id) selectionner({type: 'item', id});
  const avant = instantane();
  const orig = {...it};
  const x0 = e.clientX;
  const m = it.type === 'plan' ? media(it.media) : null;
  const f = m ? fpsSrc(m) : F();
  // l'aimant pour le bord droit : la tête de lecture, les notes et les plans par-dessus
  const debutSeg = seq.segs.find((s) => s.it.id === id)?.debut ?? 0;
  const cibles = [prog.t, ...P.indications.flatMap((i) => [i.debut, i.fin]), ...P.superpositions.flatMap((s) => [s.debut, s.debut + s.sortie - s.entree])];
  let change = false;
  const bouger = (ev) => {
    let dt = (ev.clientX - x0) / ui.pps;
    if (cote === 'd') {
      const finVoulue = debutSeg + (it.type === 'plan' ? (orig.sortie - orig.entree) / vitesseDe(orig) : orig.duree) + dt;
      dt += aimanter(finVoulue, cibles, ev) - finVoulue;
    }
    if (it.type === 'plan') {
      // un plan ralenti ou accéléré : tirer son bord d'une seconde de montage déplace de « vitesse » secondes dans le fichier
      const ds = dt * vitesseDe(orig);
      if (cote === 'g') it.entree = borner(surGrille(orig.entree + ds, f), 0, it.sortie - 1 / f);
      else it.sortie = borner(surGrille(orig.sortie + ds, f), it.entree + 1 / f, m.duree);
      bulle(ev, `${cote === 'g' ? 'début' : 'fin'} ${tc(cote === 'g' ? it.entree : it.sortie, f)}\ndurée ${tc(it.sortie - it.entree, f)}`);
    } else {
      it.duree = Math.max(1 / F(), surGrille(orig.duree + (cote === 'd' ? dt : -dt), F()));
      bulle(ev, `durée ${tc(it.duree, F())}`);
    }
    change = true;
    seq = sequence(P);
    rendreTimeline();
  };
  const fin = () => {
    window.removeEventListener('pointermove', bouger);
    bulleCacher();
    cacherGuide();
    if (!change) return;
    if (gesteRefuse(avant)) return; // un passage protégé : le plan reprend sa place
    ui.annuler.push(avant);
    ui.refaire = [];
    derniereModif = {cle: null, t: 0};
    apresModif();
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', fin, {once: true});
}
/** Glisser un élément pour changer l'ordre du montage. */
function glisser(e, id) {
  const x0 = e.clientX;
  const el = $(`.clip[data-id="${CSS.escape(String(id))}"]`);
  const ins = $('#insertion');
  let actif = false;
  let cible = null;
  const bouger = (ev) => {
    if (!actif && Math.abs(ev.clientX - x0) < 5) return;
    actif = true;
    el.classList.add('glisse');
    el.style.transform = `translateX(${ev.clientX - x0}px)`;
    const t = tempsDepuisX(ev.clientX);
    let k = seq.segs.findIndex((s) => (s.debut + s.fin) / 2 > t);
    if (k < 0) k = seq.segs.length;
    cible = k;
    ins.classList.remove('cache');
    ins.style.left = `${(k < seq.segs.length ? seq.segs[k].debut : seq.duree) * ui.pps}px`;
  };
  const fin = () => {
    window.removeEventListener('pointermove', bouger);
    ins.classList.add('cache');
    if (!actif) {
      if (e.shiftKey || e.metaKey) return basculerMulti(id); // ⇧ ou ⌘ : sélection de plusieurs plans
      selectionner({type: 'item', id});
      const s = seq.segs.find((x) => x.it.id === id);
      if (s && (prog.t < s.debut || prog.t >= s.fin)) { if (ui.mode !== 'montage') definirMode('montage'); progPositionner(s.debut); }
      return;
    }
    const k0 = P.montage.findIndex((it) => it.id === id);
    let k = cible;
    if (k > k0) k--;
    if (k === k0 || k == null) return rendreTimeline();
    modifier(() => {
      const [it] = P.montage.splice(k0, 1);
      P.montage.splice(k, 0, it);
      ui.sel = {type: 'item', id};
    });
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', fin, {once: true});
}
/** Déplacer ou redimensionner une indication ou un plan par-dessus (libres sur la chronologie). */
function bougerLibre(e, type, id, mode) {
  const x = type === 'indic' ? indication(id) : dessus(id);
  if (!x) return;
  if (ui.sel?.id !== id) selectionner({type, id});
  const avant = instantane();
  const orig = {...x};
  const x0 = e.clientX;
  const m = type === 'dessus' ? media(x.media) : null;
  const f = m ? fpsSrc(m) : F();
  const cibles = ciblesAimant({exclure: id});
  const longueur = type === 'indic' ? orig.fin - orig.debut : orig.sortie - orig.entree;
  let change = false;
  const bouger = (ev) => {
    if (Math.abs(ev.clientX - x0) < 3 && !change) return;
    let dt = (ev.clientX - x0) / ui.pps;
    // l'aimant : le début (ou la fin) colle aux bords des plans et à la tête de lecture
    if (mode === 'tout') {
      const d0 = orig.debut + dt;
      const a = aimanter(d0, cibles, ev);
      if (a !== d0) dt += a - d0;
      else { const f0 = d0 + longueur; dt += aimanter(f0, cibles, ev) - f0; }
    } else if (mode === 'd') {
      const f0 = (type === 'indic' ? orig.fin : orig.debut + longueur) + dt;
      dt += aimanter(f0, cibles, ev) - f0;
    } else {
      const d0 = orig.debut + dt;
      dt += aimanter(d0, cibles, ev) - d0;
    }
    if (type === 'indic') {
      const d = orig.fin - orig.debut;
      if (mode === 'tout') { x.debut = Math.max(0, surGrille(orig.debut + dt, F())); x.fin = x.debut + d; }
      if (mode === 'g') x.debut = borner(surGrille(orig.debut + dt, F()), 0, x.fin - 1 / F());
      if (mode === 'd') x.fin = Math.max(x.debut + 1 / F(), surGrille(orig.fin + dt, F()));
      bulle(ev, `${tc(x.debut, F())} → ${tc(x.fin, F())}`);
      rendreIndications();
    } else {
      if (mode === 'tout') x.debut = Math.max(0, surGrille(orig.debut + dt, F()));
      if (mode === 'g') {
        const ent = borner(surGrille(orig.entree + dt, f), Math.max(0, orig.entree - orig.debut), x.sortie - 1 / f);
        x.entree = ent;
        x.debut = Math.max(0, orig.debut + (ent - orig.entree));
      }
      if (mode === 'd') x.sortie = borner(surGrille(orig.sortie + dt, f), x.entree + 1 / f, m.duree);
      bulle(ev, `${tc(x.debut, F())} → ${tc(x.debut + x.sortie - x.entree, F())}`);
      rendreDessus();
    }
    change = true;
  };
  const fin = () => {
    window.removeEventListener('pointermove', bouger);
    bulleCacher();
    cacherGuide();
    if (!change) {
      if (ui.mode !== 'montage') definirMode('montage');
      progPositionner(x.debut);
      return;
    }
    if (type === 'indic' && estEffet(x)) { recaler(x); ancrer(x); }
    if (gesteRefuse(avant)) return; // un passage protégé : l'élément reprend sa place
    ui.annuler.push(avant);
    ui.refaire = [];
    apresModif();
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', fin, {once: true});
}
function ajouterCase(genre = 'scene') {
  let b;
  modifier(() => {
    b = {id: nouvelId(P, 'B'), type: 'bloc', genre: GENRES_BLOC[genre] ? genre : 'scene', duree: 3, titre: '', consigne: '', references: ''};
    P.montage.splice(indexInsertion(), 0, b);
    ui.sel = {type: 'item', id: b.id};
  });
  const s = seq.segs.find((x) => x.it.id === b.id);
  if (s) { definirMode('montage'); progPositionner(s.debut); montrerDansTimeline(s.debut); }
  note(`Case « ${GENRES_BLOC[b.genre]} » ajoutée : écris à droite ce que l’IA doit créer.`);
  setTimeout(() => $('#inspecteur [data-champ="consigne"]')?.focus(), 30);
}
function ajouterIndication(genre = 'texte') {
  const debut = surGrille(prog.t, F());
  let i;
  modifier(() => {
    i = {id: nouvelId(P, 'I'), genre: GENRES_INDICATION[genre] ? genre : 'note', debut, fin: debut + 2, consigne: ''};
    P.indications.push(i);
    ui.sel = {type: 'indic', id: i.id};
  });
  if (ui.mode !== 'montage') definirMode('montage');
  note(`Note « ${GENRES_INDICATION[i.genre]} » posée à ${tc(debut, F()).slice(3, 8)} : écris la consigne à droite.`);
  setTimeout(() => $('#inspecteur [data-champ="consigne"]')?.focus(), 30);
}
/**
 * Couper le plan à un instant du montage (la tête de lecture, ou là où l'on clique en mode ciseaux).
 * plan : true pour un clic des ciseaux sur un plan, qui coupe ce plan même si un son par-dessus est sélectionné.
 */
function couper(instant = prog.t, {plan = false} = {}) {
  if (ui.mode !== 'montage') definirMode('montage'); // on coupe toujours dans le montage
  // S ou ⌘B : un clip posé par-dessus est sélectionné, et la tête de lecture est dedans : c'est lui qu'on coupe
  const sd = !plan && ui.sel?.type === 'dessus' ? dessus(ui.sel.id) : null;
  if (sd && instant > sd.debut && instant < sd.debut + sd.sortie - sd.entree) return couperDessus(sd.id, instant);
  const s = segmentA(seq, instant);
  if (!s) return note('Place la tête de lecture sur un plan pour le couper.', true);
  if (s.it.type === 'bloc') {
    // une case à créer se coupe aussi : deux cases, la durée partagée
    const d1 = surGrille(instant - s.debut, F());
    if (d1 < 1 / F() || s.it.duree - d1 < 1 / F()) return;
    return modifier(() => {
      const deux = {...structuredClone(s.it), id: nouvelId(P, 'B'), duree: s.it.duree - d1};
      s.it.duree = d1;
      P.montage.splice(s.k + 1, 0, deux);
      ui.sel = {type: 'item', id: deux.id};
    });
  }
  const m = media(s.it.media);
  const f = fpsSrc(m);
  const t = surGrille(sourceDe(s.it, instant - s.debut), f);
  if (t <= s.it.entree + 0.5 / f || t >= s.it.sortie - 0.5 / f) return note('C’est le bord du plan : rien à couper.', true);
  modifier(() => {
    const deux = {...structuredClone(s.it), id: nouvelId(P, 'P'), entree: t};
    s.it.sortie = t;
    partagerFondus(s.it, deux);
    P.montage.splice(s.k + 1, 0, deux);
    ui.sel = {type: 'item', id: deux.id};
  });
}
/** Couper un clip posé par-dessus (une voix off, une musique, un plan de coupe) à un instant du montage : deux clips. */
function couperDessus(id, instant) {
  const s = dessus(id);
  if (!s) return;
  const dans = surGrille(instant - s.debut, F());
  if (dans < 1 / F() || s.sortie - s.entree - dans < 1 / F()) return note('C’est le bord du clip : rien à couper.', true);
  modifier(() => {
    const deux = {...structuredClone(s), id: nouvelId(P, 'S'), entree: s.entree + dans, debut: s.debut + dans};
    s.sortie = s.entree + dans;
    partagerFondus(s, deux);
    P.superpositions.push(deux);
    ui.sel = {type: 'dessus', id: deux.id};
  });
}
/** Q et W (comme dans OpenReel) : enlever le début ou la fin du plan, jusqu'à la tête de lecture. Le reste se recolle. */
function rognerATete(cote) {
  if (ui.mode !== 'montage') definirMode('montage');
  const s = segmentA(seq, prog.t);
  if (!s) return note('Place la tête de lecture sur un plan.', true);
  const it = s.it;
  const dt = prog.t - s.debut;
  if (it.type === 'bloc') {
    const d = surGrille(cote === 'debut' ? it.duree - dt : dt, F());
    if (d < 1 / F() || Math.abs(d - it.duree) < 0.5 / F()) return;
    modifier(() => { it.duree = d; });
  } else {
    const m = media(it.media);
    const f = fpsSrc(m);
    const t = surGrille(sourceDe(it, dt), f);
    if (cote === 'debut') {
      if (t <= it.entree + 0.5 / f) return note('La tête de lecture est déjà au début du plan.');
      modifier(() => { it.entree = t; });
    } else {
      // la tête sur la première image : tout enlever laisserait un plan vide, que l'enregistrement supprimerait sans rien dire
      if (t <= it.entree + 0.5 / f) return note('La tête de lecture est au début du plan : rien à enlever (⌫ pour le supprimer).', true);
      if (t >= it.sortie - 0.5 / f) return note('La tête de lecture est déjà à la fin du plan.');
      modifier(() => { it.sortie = t; });
    }
  }
  if (cote === 'debut') progPositionner(s.debut);
}
// ——— Sélection de plusieurs plans (⇧ ou ⌘ + clic, ⌘A) ———
const idsSelectionnes = () => (ui.multi.size ? [...ui.multi].filter((id) => item(id)) : ui.sel?.type === 'item' && item(ui.sel.id) ? [ui.sel.id] : []);
function majSelectionClips() {
  $$('#piste-montage .clip').forEach((c) => c.classList.toggle('sel', ui.multi.has(c.dataset.id) || (ui.sel?.type === 'item' && ui.sel.id === c.dataset.id)));
}
function basculerMulti(id) {
  if (ui.motsChoisis) effacerMotsChoisis();
  if (!ui.multi.size && ui.sel?.type === 'item') ui.multi.add(ui.sel.id);
  if (ui.multi.has(id)) ui.multi.delete(id); else ui.multi.add(id);
  ui.sel = ui.multi.size ? {type: 'item', id: [...ui.multi].at(-1)} : null;
  if (ui.multi.size === 1) ui.multi.clear();
  majSelectionClips();
  rendreInspecteur();
}
function toutSelectionner() {
  if (!P.montage.length) return;
  if (ui.motsChoisis) effacerMotsChoisis();
  ui.multi = new Set(P.montage.map((it) => it.id));
  ui.sel = {type: 'item', id: P.montage.at(-1).id};
  majSelectionClips();
  rendreInspecteur();
}
function supprimer() {
  const ids = idsSelectionnes();
  if (ids.length > 1) {
    modifier(() => {
      P.montage = P.montage.filter((it) => !ids.includes(it.id));
      ui.sel = null;
      ui.multi.clear();
    });
    return note(`${ids.length} éléments supprimés (⌘Z pour annuler).`);
  }
  if (!ui.sel) return note('Sélectionne d’abord un élément.', true);
  const sel = ui.sel;
  modifier(() => {
    if (sel.type === 'item') P.montage = P.montage.filter((it) => it.id !== sel.id);
    if (sel.type === 'indic') P.indications = P.indications.filter((i) => i.id !== sel.id);
    if (sel.type === 'dessus') P.superpositions = P.superpositions.filter((s) => s.id !== sel.id);
    if (sel.type === 'marqueur') P.marqueurs = (P.marqueurs ?? []).filter((k) => k.id !== sel.id);
    ui.sel = null;
  });
}
function dupliquer() {
  const ids = idsSelectionnes();
  if (!ids.length) return note('Sélectionne d’abord un plan.', true);
  const k = Math.max(...ids.map((id) => P.montage.findIndex((it) => it.id === id))) + 1;
  inserer(P.montage.filter((it) => ids.includes(it.id)), k);
}
/** Pourquoi la vidéo ouverte ne peut pas contenir ce chapitre (une autre vidéo du projet), ou null si elle le peut. */
function refusChapitre(id) {
  try { verifierChapitre(P, P.sequence, id); return null; } catch (e) { return e.message; }
}
/** Insère des copies d'éléments (copier-coller, dupliquer) à la position k. */
function inserer(elements, k) {
  // un plan dont le rush n'est plus dans le projet ne se colle pas (il serait invisible et allongerait le montage)
  elements = elements.filter((it) => it.type !== 'plan' || media(it.media));
  if (!elements.length) return note('Ces plans viennent d’un rush qui n’est plus dans le projet.', true);
  // un chapitre collé dans sa propre vidéo (le presse-papiers passe d'une vidéo à l'autre) : ni elle ni les vidéos qui
  // l'utilisent ne pourraient plus être rendues
  const chapitre = elements.find((it) => it.sequence_liee && refusChapitre(it.sequence_liee));
  if (chapitre) return note(`Le chapitre « ${chapitre.titre || 'sans titre'} » ne peut pas être collé dans cette vidéo. ${refusChapitre(chapitre.sequence_liee)}`, true);
  let dernier = null;
  modifier(() => {
    for (const it of elements) {
      const c = {...structuredClone(it), id: nouvelId(P, it.type === 'plan' ? 'P' : 'B')};
      P.montage.splice(k++, 0, c);
      dernier = c.id;
    }
    ui.multi.clear();
    ui.sel = dernier ? {type: 'item', id: dernier} : null;
  });
}
function copier(enleverAussi = false) {
  const ids = idsSelectionnes();
  if (!ids.length) return note('Sélectionne d’abord un ou plusieurs plans.', true);
  ui.pressePapiers = P.montage.filter((it) => ids.includes(it.id)).map((it) => structuredClone(it));
  if (enleverAussi) supprimer();
  else note(`${ids.length} élément${ids.length > 1 ? 's' : ''} copié${ids.length > 1 ? 's' : ''} : ⌘V pour coller à la tête de lecture.`);
}
function coller() {
  if (!ui.pressePapiers?.length) return note('Rien à coller.', true);
  if (ui.mode !== 'montage') definirMode('montage');
  const s = segmentA(seq, prog.t);
  inserer(ui.pressePapiers, s ? s.k + 1 : P.montage.length);
}
let zoomVoulu = null; // {v, centre, x} : le zoom demandé, appliqué à la prochaine image
function zoomer(v, centre = prog.t) {
  v = borner(v, 0, 100);
  $('#zoom').value = v;
  // plusieurs crans dans la même image (molette, pincement) : on garde le point d'ancrage du premier, le zoom du dernier
  if (zoomVoulu) { zoomVoulu.v = v; return; }
  zoomVoulu = {v, centre, x: centre * ui.pps - TL.scrollLeft};
  prochaineImage(appliquerZoom);
}
function appliquerZoom() {
  const z = zoomVoulu;
  zoomVoulu = null;
  if (!z || !P) return;
  ui.pps = ppsDepuisZoom(z.v);
  // la largeur d'abord, puis la position, puis le dessin de ce qui est visible à cette position
  $('#tl-interieur').style.width = `${largeurTl()}px`;
  TL.scrollLeft = Math.max(0, z.centre * ui.pps - z.x);
  rendreTimeline();
}
function toutVoir() {
  zoomVoulu = null;
  ui.pps = borner((TL.clientWidth - 80) / Math.max(seq.duree, 5), ZMIN, ZMAX);
  $('#zoom').value = zoomDepuisPps(ui.pps);
  TL.scrollLeft = 0;
  rendreTimeline();
}
$('#zoom').addEventListener('input', (e) => zoomer(Number(e.target.value)));
let pince = null;
TL.addEventListener('gesturestart', (e) => { pince = {zoom: Number($('#zoom').value), t: tempsDepuisX(e.clientX)}; });
TL.addEventListener('gesturechange', (e) => { if (pince && e.scale > 0) zoomer(pince.zoom + Math.log2(e.scale) * 24, pince.t); });
TL.addEventListener('gestureend', () => { pince = null; });
TL.addEventListener('wheel', (e) => {
  if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
  e.preventDefault();
  zoomer(Number($('#zoom').value) - e.deltaY * 0.08, tempsDepuisX(e.clientX));
}, {passive: false});

// =====================================================================
// Inspecteur
// =====================================================================
const option = (v, txt, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(txt)}</option>`;
const tete = (type, icone, titre, sous) => `<div class="insp-tete"><div class="pastille-type ${type}">${ic(icone)}</div><div><b>${esc(titre)}</b><span>${esc(sous)}</span></div><button class="icone-btn fermer-insp" data-act="fermer-insp" title="Fermer (Échap) et revenir à Claude">${ic('fermer')}</button></div>`;
function blocSon(it, m, parDessus = false) {
  const v = it.son?.version ?? 'original';
  const {avant, apres} = debordements(it);
  if (!m.audio) return '';
  return `<div class="groupe-insp"><h3>Son</h3>
    <div class="rangee" style="margin-bottom:10px"><label class="rangee" style="gap:6px"><input type="checkbox" data-champ="son.actif"${it.son?.actif !== false && !(parDessus && !it.son?.actif) ? ' checked' : ''}> Garder le son</label><span class="espace"></span><label class="rangee" style="gap:6px">Volume <input class="tc-champ" style="width:56px" type="number" step="1" min="-60" max="24" data-champ="son.gain_db" value="${borner(Number(it.son?.gain_db) || 0, -60, 24)}"> dB</label></div>
    <div class="segmente quatre" style="width:100%;margin-bottom:8px">${[['original', 'Original'], ['clair', 'Voix claire'], ['voix', 'Voix seule'], ['fond', 'Sans la voix']].map(([k, t]) => `<button style="flex:1" data-version="${k}"${v === k ? ' class="actif"' : ''}${k === 'clair' ? (m.clair ? '' : ' disabled title="Pas encore faite : bouton ci-dessous"') : k !== 'original' && !m.voix ? ' disabled title="Isole d’abord la voix"' : ''}>${t}</button>`).join('')}</div>
    <div class="rangee" style="margin-bottom:10px;gap:6px;flex-wrap:wrap">${m.clair ? `<span class="dim" style="font-size:11.5px">${ic('coche')}Voix claire faite (${esc(FORCES_VOIX[m.clair.force]?.nom ?? m.clair.force)}${m.clair.echo ? ', écho réduit' : ''})</span>` : ''}<button class="btn petit" data-act="voix-claire">${ic('filtre')}${m.clair ? 'Refaire la voix claire' : 'Voix claire'}</button>${m.voix ? '' : `<button class="btn petit" data-act="isoler">${ic('voix')}Isoler la voix</button>`}</div>
    ${parDessus ? '' : `<div class="deux"><label class="champ" style="margin:0"><span>Le son commence avant (s)</span><input type="number" step="0.1" min="0" max="10" data-champ="son.avant_s" value="${avant}"></label><label class="champ" style="margin:0"><span>Le son continue après (s)</span><input type="number" step="0.1" min="0" max="10" data-champ="son.apres_s" value="${apres}"></label></div>
    <p class="dim" style="font-size:11.5px;margin:6px 0 0">Ce son qui déborde s’entend dans la vidéo finale ; l’aperçu, lui, coupe le son au bord du plan.</p>`}
  </div>`;
}
/** Les couleurs d'un plan (comme le panneau « Ajuster » de CapCut) : cinq curseurs, Auto, et pour tous les plans. */
function blocCouleur(it, m) {
  if (m.type === 'audio') return '';
  // un projet reçu peut contenir n'importe quoi : seuls des nombres de −100 à 100 entrent dans la page
  const c = couleurPropre(it.couleur) ?? {};
  const log = m.couleur?.profil && m.couleur.profil !== 'normal';
  const logProbable = !log && m.mesures?.defauts?.some((d) => d.id === 'log');
  return `<div class="groupe-insp etalonnage"><h3>Couleurs<span class="espace"></span><button class="btn petit" data-act="couleur-auto" title="Corrige l’exposition, le contraste et la dominante d’après les mesures du rush">${ic('baguette')}Auto</button><button class="icone-btn" data-act="couleur-zero" title="Revenir aux couleurs d’origine">${ic('annuler')}</button></h3>
    ${log ? `<p class="dim note-couleur">${ic('palette')}Couleurs de la caméra déjà converties (${esc(m.couleur.camera === 'dlogm' ? 'D-Log M' : m.couleur.profil === 'lut' ? 'LUT de la caméra' : m.couleur.profil === 'auto' ? 'Log, automatique' : m.couleur.profil)}) : ces réglages viennent après.</p>` : ''}
    ${logProbable ? `<p class="note-couleur alerte">${ic('attention')}<span>Ce rush semble filmé en Log. Convertis-le d’abord : <button class="cl-lien" data-act="fiche-media">Couleurs de la caméra…</button></span></p>` : ''}
    <div class="ambiances">${Object.entries(AMBIANCES).map(([k, a]) => `<button class="ambiance ${k}" data-ambiance="${k}" title="Ambiance « ${esc(a.nom)} » (les curseurs se retouchent ensuite)">${esc(a.nom)}</button>`).join('')}</div>
    ${Object.entries(REGLAGES_COULEUR).map(([k, r]) => `<label class="curseur-couleur ${k}" title="${esc(r.aide)}"><span>${esc(r.nom)}</span><input type="range" min="-100" max="100" step="1" value="${c[k] ?? 0}" data-couleur="${k}"><output>${(c[k] ?? 0) > 0 ? '+' : ''}${c[k] ?? 0}</output></label>`).join('')}
    <div class="rangee" style="margin-top:8px"><button class="btn petit" data-act="couleur-copier" title="Copier l’étalonnage de ce plan">${ic('copier')}Copier</button><button class="btn petit" data-act="couleur-coller"${ui.couleurCopiee ? '' : ' disabled'} title="Coller l’étalonnage copié sur ce plan (et les plans choisis)">Coller</button><button class="btn petit" data-act="couleur-tous" title="Les mêmes couleurs sur tous les plans du montage">Sur tous les plans</button><span class="dim" style="font-size:11px">Double-clic sur un curseur : zéro.</span></div>
  </div>`;
}
// ——— 12.0 : « Trouver un moment » (le panneau des médias) ———
// Un seul champ : ce qu'on voit dans les rushes (Apple Vision, en français), ce qui y est dit (la transcription) et ce que
// le réalisateur (Gemini ou ChatGPT) a noté en les regardant et en les écoutant (son dérushage). Chaque pastille de temps
// ouvre le rush à ce moment, prêt à poser (E).
let trouverMinuterie = null;
let trouverDernier = '';
async function trouver(q) {
  const res = $('#trouver-res');
  const grille = $('#grille-medias');
  q = String(q ?? '').trim();
  trouverDernier = q;
  meilleursOuverts = false;
  $('#b-meilleurs').classList.remove('actif');
  if (!q) { res.classList.add('cache'); res.innerHTML = ''; grille.classList.remove('cache'); return; }
  let r;
  try { r = await api('GET', `/api/trouver?q=${encodeURIComponent(q)}`); } catch (e) { return note(e.message, true); }
  if (q !== trouverDernier) return; // une recherche plus récente est partie
  const pastille = (id, t, fin = null, titre = '') => `<button class="trouver-t" data-trouver="${esc(id)}" data-t="${esc(t)}"${fin != null ? ` data-fin="${esc(fin)}"` : ''} title="${esc(titre || 'Ouvrir le rush à ce moment')}">${tc(t, 30).slice(3, 8)}</button>`;
  const vignette = (id, t) => { const m = media(id); return m && m.type !== 'audio' ? `<div class="trouver-vignette" style="${styleVignette(m, t, 54)}"></div>` : `<div class="trouver-vignette son">${ic('onde')}</div>`; };
  const voit = (r.voit ?? []).map((x) => `<div class="trouver-ligne">${vignette(x.media, x.temps[0] ?? 0)}<div><b>${esc(x.nom)}</b><small>On voit : ${esc(x.etiquettes.join(', '))}</small><div class="trouver-temps">${x.temps.slice(0, 12).map((t) => pastille(x.media, t)).join('')}</div></div></div>`).join('');
  const dit = (r.dit ?? []).map((x) => `<div class="trouver-ligne">${vignette(x.media, x.moments[0]?.debut ?? 0)}<div><b>${esc(x.nom)}</b>${x.moments.slice(0, 4).map((mo) => `<div class="trouver-dit">${pastille(x.media, mo.debut, mo.fin, mo.autour)}<span>${esc(mo.autour)}</span></div>`).join('')}</div></div>`).join('');
  // le dérushage : un moment décrit, une réplique entendue, un texte lu à l'image ; sans moment précis, la fiche du rush
  const derushe = (r.derushe ?? []).map((x) => `<div class="trouver-ligne">${vignette(x.media, x.moments[0]?.debut ?? 0)}<div><b>${esc(x.nom)}</b><small>Noté par ${esc(x.par)}${x.total > x.moments.length ? ` · ${x.total} moments` : ''}</small>${x.moments.length
    ? x.moments.slice(0, 4).map((mo) => `<div class="trouver-dit">${pastille(x.media, mo.debut, mo.fin > mo.debut ? mo.fin : null, mo.texte)}<span>${esc(mo.texte)}</span></div>`).join('')
    : `<div class="trouver-dit">${pastille(x.media, 0, null, x.resume ?? '')}<span>${esc(x.resume ?? '')}</span></div>`}</div></div>`).join('');
  const rien = !voit && !dit && !derushe;
  res.innerHTML = `${voit ? `<h4>${ic('loupe')}On le voit</h4>${voit}` : ''}${dit ? `<h4>${ic('texte')}On le dit</h4>${dit}` : ''}${derushe ? `<h4>${ic('etincelle')}Noté au dérushage</h4>${derushe}` : ''}${rien ? `<p class="dim trouver-rien">Rien pour « ${esc(q)} ».</p>` : ''}
    ${r.a_regarder ? `<p class="dim trouver-attente">${anneau(0.5)} Dérush regarde encore ${r.a_regarder} média${r.a_regarder > 1 ? 's' : ''} (${SRV.systeme === 'mac' ? 'Apple Vision, sur ton Mac' : 'sur ton ordinateur'}).</p>` : ''}`;
  res.classList.remove('cache');
  grille.classList.add('cache');
}
$('#trouver').addEventListener('input', (e) => { clearTimeout(trouverMinuterie); trouverMinuterie = setTimeout(() => trouver(e.target.value), 220); });
$('#trouver').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; trouver(''); e.target.blur(); } });
$('#trouver-res').addEventListener('click', (e) => {
  // les meilleurs moments : fermer, tout poser (dans l'ordre affiché), ou poser un passage
  const geste = e.target.closest('[data-meilleurs]')?.dataset.meilleurs;
  if (geste === 'fermer') return trouver('');
  const passageDuBouton = (el) => ({media: el.dataset.poser, debut: Number(el.dataset.de), fin: Number(el.dataset.a)});
  if (geste === 'tout') return poserPassages([...$('#trouver-res').querySelectorAll('[data-poser]')].map(passageDuBouton));
  const plus = e.target.closest('[data-poser]');
  if (plus) return poserPassages([passageDuBouton(plus)]);
  const b = e.target.closest('[data-trouver]');
  if (!b) return;
  const t = Number(b.dataset.t);
  const fin = b.dataset.fin != null ? Number(b.dataset.fin) : null;
  const m = media(b.dataset.trouver);
  if (!m) return;
  // le moment, avec un peu d'air autour : prêt à poser dans le montage (E) ou par-dessus (⇧E). Un meilleur moment est
  // déjà borné au mot ou au geste près par le réalisateur : il est pris tel quel (« pile »)
  const pile = b.dataset.pile === '1' && fin != null;
  const a = pile ? t : Math.max(0, (fin != null ? t : t - 1) - 0.3);
  const z = pile ? fin : Math.min(m.duree ?? t + 3, (fin ?? t + 2) + 0.4);
  chargerRush(m.id, m.type === 'image' ? null : a, m.type === 'image' ? null : z);
  note('Moment choisi : E pour le poser dans le montage, ⇧E par-dessus.');
});

// ——— Les meilleurs moments (le panneau des médias) ———
// Ce que le réalisateur (Gemini ou ChatGPT) a retenu de chaque rush en le dérushant, tous rushes confondus : un temps
// ouvre le passage dans l'aperçu, « + » le pose au montage, « Tout poser » fait un premier bout à bout dans l'ordre des
// rushes. Rien n'est demandé à une IA : tout vient de ce qui a déjà été noté (/api/meilleurs).
let meilleursOuverts = false;
async function montrerMeilleurs() {
  const res = $('#trouver-res');
  let r;
  try { r = await api('GET', '/api/meilleurs'); } catch (e) { return note(e.message, true); }
  $('#trouver').value = '';
  trouverDernier = '';
  meilleursOuverts = true;
  $('#b-meilleurs').classList.add('actif');
  const fermer = `<button class="icone-btn" data-meilleurs="fermer" title="Revenir aux médias">${ic('fermer')}</button>`;
  const lignes = (r.medias ?? []).map((x) => {
    const m = media(x.media);
    // chaque passage : son temps (le voir), son rôle et sa durée, « + » (le poser), puis pourquoi il est retenu
    const passages = x.moments.map((mo) => `<div class="trouver-moment"><button class="trouver-t" data-trouver="${esc(x.media)}" data-t="${mo.debut}" data-fin="${mo.fin}" data-pile="1" title="Le voir dans l’aperçu">${tc(mo.debut, 30).slice(3, 8)}</button><i>${esc([mo.role, dureeLisible(mo.fin - mo.debut)].filter(Boolean).join(' · '))}</i><button class="trouver-plus" data-poser="${esc(x.media)}" data-de="${mo.debut}" data-a="${mo.fin}" title="Poser ce passage au montage">${ic('plus')}</button>${mo.texte ? `<p title="${esc(mo.texte)}">${esc(mo.texte)}</p>` : ''}</div>`).join('');
    return `<div class="trouver-ligne meilleurs">${m ? `<div class="trouver-vignette" style="${styleVignette(m, x.moments[0].debut, 54)}"></div>` : '<div class="trouver-vignette"></div>'}<div><b title="${esc(x.nom)}">${esc(x.nom)}</b><small>${x.note ? `<span title="La note de ${esc(x.par)}">${'★'.repeat(borner(Math.round(Number(x.note)) || 0, 0, 5))}<span class="vides">${'★'.repeat(5 - borner(Math.round(Number(x.note)) || 0, 0, 5))}</span></span> · ` : ''}${x.moments.length} passage${x.moments.length > 1 ? 's' : ''}</small></div><div class="trouver-passages">${passages}</div></div>`;
  }).join('');
  res.innerHTML = r.total
    ? `<div class="trouver-tete"><div><b>${ic('etoile')}Meilleurs moments</b><small title="Retenus par ${esc(r.par)} en dérushant tes rushes">${r.total} passage${r.total > 1 ? 's' : ''} · ${esc(dureeLisible(r.duree_s))} · ${esc(r.par)}</small></div><button class="btn petit principal" data-meilleurs="tout" title="Les poser tous à la suite dans le montage, dans l’ordre des rushes : un premier bout à bout, qu’un seul ⌘Z retire">${ic('plus')}Tout poser</button>${fermer}</div>${lignes}`
    : `<div class="trouver-tete"><div><b>${ic('etoile')}Meilleurs moments</b></div>${fermer}</div><p class="dim trouver-rien">Aucun rush n’a encore été dérushé par Gemini ou ChatGPT. En Mode Hollywood, le réalisateur regarde et écoute tes rushes dès l’import, et ses meilleurs moments arrivent ici.</p>`;
  res.classList.remove('cache');
  $('#grille-medias').classList.add('cache');
}
$('#b-meilleurs').addEventListener('click', () => (meilleursOuverts ? trouver('') : montrerMeilleurs()));

// ——— 12.1 : l'IA monte dans la timeline (par la porte des IA) ———
// Ses gestes arrivent ici un par un (son curseur). À la fin d'une demande où elle a monté dans la timeline, un petit
// panneau le dit ; « Tout annuler » remet le montage d'avant (le projet tel qu'il était à l'envoi), d'un seul ⌘Z.
let suiviTimeline = null;
function panneauTimeline(r) {
  let p = $('#panneau-timeline');
  if (!p) {
    p = document.createElement('div');
    p.id = 'panneau-timeline';
    p.className = 'panneau-timeline';
    document.body.append(p);
    p.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pt]')?.dataset.pt;
      if (b === 'arreter') { try { await api('POST', '/api/timeline/arreter'); } catch (err) { note(err.message, true); } }
      if (b === 'annuler' && suiviTimeline?.avant) {
        // tout ce que l'IA a fait part d'un coup (un seul ⌘Z le remet)
        const avant = suiviTimeline.avant;
        modifier(() => { Object.assign(P, JSON.parse(avant)); });
        note('Le montage est revenu à avant la demande (⌘Z pour remettre le travail de l’IA).');
      }
      if (b === 'annuler' || b === 'ok') { suiviTimeline = null; p.remove(); }
    });
  }
  const nom = r.nom_ia ?? nomIA();
  const en = r.etat === 'en_cours';
  const etapes = (r.etapes ?? []).slice(-4).map((x) => `<li>${esc(x.texte.replace(new RegExp(`^${nom} `), ''))}</li>`).join('');
  p.innerHTML = `<div class="pt-tete">${logo(r.moteur ?? moteurIA(), 18)}<b>${en ? `${esc(nom)} monte sur ta timeline` : r.etat === 'fini' ? 'C’est fait' : 'Arrêté'}</b><span class="dim">${minSec(r.duree_s ?? Math.round((Date.now() - (suiviTimeline?.debut ?? Date.now())) / 1000))}</span></div>
    ${en ? `<ul class="pt-etapes">${etapes || '<li>se prépare…</li>'}</ul>` : r.etat === 'fini' ? `<p class="pt-fait">${esc(r.reponse?.fait ?? 'C’est fait.')}</p>` : `<p class="pt-fait attention">${esc(r.erreur ?? 'Le travail s’est arrêté.')}</p>`}
    <div class="pt-boutons">${en ? '<button class="btn petit" data-pt="arreter">Arrêter</button>' : `<button class="btn petit" data-pt="annuler" title="Revenir au montage d’avant la demande">Tout annuler</button><button class="btn principal petit" data-pt="ok">Garder</button>`}</div>`;
  p.classList.toggle('fini', !en);
}

// ——— 12.0 : « Couper sur le temps » ———
/**
 * Cale les coupes du montage sur les temps d'une musique posée par-dessus : chaque coupe qui tombe pendant la musique
 * va au temps le plus proche (à 0,35 s au plus), en allongeant ou en raccourcissant le plan d'avant (si son fichier le
 * permet) ; ce qui suit se décale avec. Un seul ⌘Z. Rend {tempo, calees, laissees}. Idée reprise d'Editroom (MIT).
 */
async function calerSurLeTemps(idMusique) {
  const mu = dessus(idMusique);
  const mm = mu && media(mu.media);
  if (!mu || !mm || (mm.type !== 'audio' && !mu.son_seul && !mm.audio)) throw new Error('Choisis une musique posée par-dessus.');
  note('Dérush cherche les temps de la musique…');
  const r = await api('POST', '/api/musique/temps', {media: mu.media, entree: mu.entree, sortie: mu.sortie});
  const temps = r.temps.map((b) => mu.debut + (b - mu.entree)).filter((t) => t >= mu.debut && t <= mu.debut + (mu.sortie - mu.entree));
  if (temps.length < 2) throw new Error('Pas assez de temps trouvés dans cette musique.');
  const MAX = 0.35;
  let calees = 0;
  let laissees = 0;
  modifier(() => {
    for (let k = 1; k < P.montage.length; k++) {
      const sq = sequence(P);
      const coupe = sq.segs[k].debut;
      if (coupe < temps[0] - MAX || coupe > temps.at(-1) + MAX) continue;
      const b = temps.reduce((x, t) => (Math.abs(t - coupe) < Math.abs(x - coupe) ? t : x), temps[0]);
      const delta = surGrille(b, F()) - coupe;
      if (Math.abs(delta) < 0.5 / F()) { calees++; continue; }
      if (Math.abs(delta) > MAX) { laissees++; continue; }
      const it = P.montage[k - 1];
      if (it.type === 'bloc') { if (it.duree + delta >= 1 / F()) { it.duree = surGrille(it.duree + delta, F()); calees++; } else laissees++; continue; }
      const m = media(it.media);
      const f = fpsSrc(m);
      const s2 = surGrille(it.sortie + delta * vitesseDe(it), f);
      if (s2 - it.entree < 1 / f || s2 > (m.type === 'image' ? 3600 : m.duree) + 1e-6) { laissees++; continue; }
      it.sortie = s2;
      calees++;
    }
  });
  note(`${calees} coupe${calees > 1 ? 's' : ''} sur le temps (${Math.round(r.tempo)} BPM)${laissees ? `, ${laissees} laissée${laissees > 1 ? 's' : ''} (trop loin d’un temps, ou pas assez de fichier)` : ''}.`);
  return {tempo: r.tempo, pulsation: r.pulsation, calees, laissees};
}

// ——— 12.0 : « Égaliser le son » ———
/**
 * Met le son des plans au même niveau : chaque passage est mesuré (LUFS, dans la version du son qu'il joue) et reçoit le
 * gain qui l'amène au niveau du plan médian (±12 dB au plus). Un plan presque muet (sous −50 LUFS) est laissé tel quel.
 * Un seul ⌘Z. Rend [{id, lufs, gain_db}]. Idée reprise d'Editroom (Robbie Tilton, licence MIT).
 */
async function egaliserSon(ids = null) {
  const liste = (ids ? ids.map(item) : P.montage).filter((x) => x?.type === 'plan' && x.son?.actif !== false && (media(x.media)?.audio || media(x.media)?.type === 'audio'));
  if (liste.length < 2) throw new Error('Il faut au moins deux plans avec du son.');
  note(`Dérush écoute ${liste.length} plans…`);
  const r = await api('POST', '/api/egaliser/mesurer', {plans: liste.map((x) => ({id: x.id, media: x.media, entree: x.entree, sortie: x.sortie, version: versionSon(x) ?? 'original'}))});
  const mesures = new Map(r.plans.filter((x) => Number.isFinite(x.lufs) && x.lufs > -50).map((x) => [x.id, x.lufs]));
  if (mesures.size < 2) throw new Error('Pas assez de son à mesurer (des plans presque muets).');
  const tri = [...mesures.values()].sort((a, b) => a - b);
  const cible = tri[Math.floor(tri.length / 2)];
  const res = [];
  modifier(() => {
    for (const x of liste) {
      const l = mesures.get(x.id);
      if (l == null) continue;
      const g = Math.round(borner(cible - l, -12, 12) * 10) / 10;
      x.son = {...x.son, gain_db: g};
      res.push({id: x.id, lufs: Math.round(l * 10) / 10, gain_db: g});
    }
  });
  note(`Son égalisé : ${res.length} plans au niveau ${Math.round(cible * 10) / 10} LUFS (le plan médian).`);
  return {cible: Math.round(cible * 10) / 10, plans: res};
}

// ——— 12.0 : arrêt sur image, à l'envers, son détaché, marqueurs, copier l'étalonnage ———
/**
 * Fige une image d'un plan : le plan est coupé à cet instant (la tête de lecture si elle est dans le plan, sinon son
 * milieu) et l'image figée, gardée `secondes` à l'écran, se pose entre les deux moitiés (un seul ⌘Z).
 */
async function arretSurImage(it, {t = null, secondes = 2} = {}) {
  const s = seq.segs.find((x) => x.it.id === it.id);
  const m = media(it.media);
  if (!s || m?.type !== 'video') throw new Error('Un arrêt sur image se fait sur un plan vidéo du montage.');
  const instant = t != null ? borner(t, s.debut, s.fin - 1e-6) : prog.t > s.debut && prog.t < s.fin ? prog.t : (s.debut + s.fin) / 2;
  const f = fpsSrc(m);
  const ts = surGrille(sourceDe(it, instant - s.debut), f);
  note('L’image se fige…');
  const r = await api('POST', '/api/gestes/arret', {media: it.media, t: ts});
  await rafraichirMedias();
  const d = borner(Number(secondes) || 2, 1 / F(), 60);
  let image;
  modifier(() => {
    const k = P.montage.indexOf(it);
    image = {id: nouvelId(P, 'P'), type: 'plan', media: r.media, entree: 0, sortie: surGrille(d, F()), titre: `Arrêt sur image (${it.id})`, notes: '', tags: [], son: {actif: false, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}, ...(it.couleur ? {couleur: {...it.couleur}} : {})};
    if (ts > it.entree + 0.5 / f && ts < it.sortie - 0.5 / f) {
      const deux = {...structuredClone(it), id: nouvelId(P, 'P'), entree: ts};
      it.sortie = ts;
      if (deux.fondu) { delete deux.fondu.entree; if (it.fondu) delete it.fondu.sortie; }
      P.montage.splice(k + 1, 0, image, deux);
    } else P.montage.splice(ts <= it.entree + 0.5 / f ? k : k + 1, 0, image);
    ui.sel = {type: 'item', id: image.id};
  });
  note(`Image figée ${dureeLisible(d)} (${image.id}).`);
  return image;
}
/** Retourne un plan (l'image et le son, lus de la fin vers le début) ; un plan déjà retourné revient à l'endroit. */
async function aLEnvers(it) {
  const m = media(it.media);
  if (it.type !== 'plan' || !m || m.type === 'image') throw new Error('Seul un plan vidéo ou son se lit à l’envers.');
  if (it.envers && media(it.envers.media)) {
    modifier(() => { Object.assign(it, {media: it.envers.media, entree: it.envers.entree, sortie: it.envers.sortie}); delete it.envers; });
    note('Le plan est de nouveau à l’endroit.');
    return it;
  }
  note('Le plan se retourne…');
  const r = await api('POST', '/api/gestes/envers', {media: it.media, entree: it.entree, sortie: it.sortie});
  await rafraichirMedias();
  const nm = media(r.media);
  modifier(() => {
    it.envers = {media: it.media, entree: it.entree, sortie: it.sortie};
    it.media = r.media;
    it.entree = 0;
    it.sortie = Math.min(nm?.duree ?? r.duree ?? (it.envers.sortie - it.envers.entree), it.envers.sortie - it.envers.entree);
  });
  note('Le plan se lit à l’envers (son compris).');
  return it;
}
/** Détache le son d'un plan : il devient un son par-dessus, au même endroit (à déplacer, rogner, couper à part) ; le plan garde son image. */
function detacherSon(it) {
  const m = media(it.media);
  const s = seq.segs.find((x) => x.it.id === it.id);
  if (it.type !== 'plan' || m?.type !== 'video' || !s) throw new Error('Le son se détache d’un plan vidéo du montage.');
  if (!m.audio) throw new Error('Ce plan n’a pas de son.');
  if (vitesseDe(it) !== 1) throw new Error('Remets d’abord ce plan à sa vitesse normale : un son détaché se joue à vitesse normale.');
  if (it.son?.actif === false) throw new Error('Le son de ce plan est coupé : rien à détacher.');
  let son;
  modifier(() => {
    son = {id: nouvelId(P, 'S'), media: it.media, entree: it.entree, sortie: it.sortie, debut: s.debut, titre: `Son de ${it.id}`, notes: '', cadre: 'plein', son_seul: true,
      son: {actif: true, gain_db: it.son?.gain_db ?? 0, version: it.son?.version ?? 'original', avant_s: 0, apres_s: 0}, ...(it.fondu && it.fondu.quoi !== 'image' ? {fondu: {...it.fondu, quoi: 'son'}} : {})};
    P.superpositions.push(son);
    it.son = {...it.son, actif: false};
    ui.sel = {type: 'dessus', id: son.id};
  });
  note(`Son détaché : ${son.id}, par-dessus. Le plan ${it.id} garde son image.`);
  return son;
}
/** Pose un marqueur (à la tête de lecture par défaut) ; rend le marqueur. */
function ajouterMarqueur(t = prog.t, {nom = '', couleur = 'jaune'} = {}) {
  let k;
  modifier(() => {
    P.marqueurs ??= [];
    k = {id: nouvelId(P, 'K'), t: arrondi(Math.max(0, t), 3), nom: String(nom).slice(0, 120) || `Repère ${(P.marqueurs?.length ?? 0) + 1}`, couleur: COULEURS_MARQUEUR[couleur] ? couleur : 'jaune'};
    P.marqueurs.push(k);
    P.marqueurs.sort((a, b) => a.t - b.t);
  }, {inspecteur: false});
  return k;
}
const marqueur = (id) => (P.marqueurs ?? []).find((k) => k.id === id);
/** L'étalonnage copié (⌘ dans l'inspecteur : Copier / Coller), le temps de la session. */
function copierCouleur(it) { ui.couleurCopiee = couleurPropre(it.couleur) ?? {}; note(Object.keys(ui.couleurCopiee).length ? 'Étalonnage copié : « Coller » sur un autre plan.' : 'Ce plan n’a pas d’étalonnage : « Coller » remettra les couleurs d’origine.'); rendreInspecteur(); }
function collerCouleur(ids) {
  if (!ui.couleurCopiee) return note('Copie d’abord l’étalonnage d’un plan.', true);
  const cibles = ids.map(item).filter((x) => x?.type === 'plan' && media(x.media)?.type !== 'audio');
  if (!cibles.length) return note('Choisis des plans vidéo ou photo.', true);
  modifier(() => { for (const x of cibles) { const c = couleurPropre(ui.couleurCopiee); if (c) x.couleur = {...c}; else delete x.couleur; } });
  note(`Étalonnage collé sur ${cibles.length} plan${cibles.length > 1 ? 's' : ''}.`);
}
/** Change la vitesse d'un plan (un seul ⌘Z) : sa durée dans le montage suit, ce qui vient après se recolle. */
function changerVitesse(it, v) {
  const k = borner(Math.round(v * 10000) / 10000, VITESSE_MIN, VITESSE_MAX);
  if (Math.abs(vitesseDe(it) - k) < 1e-6) return;
  modifier(() => { if (k === 1) delete it.vitesse; else it.vitesse = k; });
  const s = seq.segs.find((x) => x.it.id === it.id);
  note(k === 1 ? 'Vitesse normale.' : `${k < 1 ? 'Ralenti' : 'Accéléré'} ${nomVitessePlan(k)} : le plan dure ${dureeLisible(s ? s.fin - s.debut : 0)}.`);
}
/**
 * 12.0 — La vitesse d'un plan (ralenti, accéléré : quelques vitesses d'un clic, ou la sienne) et ses fondus (l'image
 * depuis ou vers le noir, le son qui monte ou s'éteint ; la courbe ; image, son ou les deux). Un plan par-dessus : les
 * fondus seulement (il apparaît et disparaît en douceur, une musique monte et s'éteint).
 */
/** La transition qui amène un plan du montage (Dérush 12) : aucune, fondu enchaîné ou volet, et sa durée. */
function blocTransition(it, m) {
  const k = P.montage.indexOf(it);
  const avant = k > 0 ? P.montage[k - 1] : null;
  if (!avant || avant.type !== 'plan' || m.type === 'audio' || media(avant.media)?.type === 'audio') return '';
  const t = transitionPropre(it.transition);
  const pass = transitionsVues().passages.find((x) => x.entrant === it.id);
  const tenue = pass && !pass.impossible ? 2 * pass.demi : 0;
  const etat = !t ? '' : pass?.impossible ? `<p class="note-couleur alerte">${ic('attention')}<span>Pas de transition possible ici : ${media(it.media)?.type === 'image' ? `le plan ${avant.id} s’arrête à la fin de son fichier` : `ce plan commence au tout début de son fichier`}. Rogne un peu ${media(it.media)?.type === 'image' ? `la fin de ${avant.id}` : 'son début'}.</span></p>`
    : tenue < t.duree - 1 / F() ? `<p class="dim aide-vitesse">Raccourcie à ${String(Math.round(tenue * 100) / 100).replace('.', ',')} s : c’est ce que les fichiers permettent autour de la coupe.</p>` : '';
  return `<div class="groupe-insp transition-plan"><h3>Transition d’entrée</h3>
    <div class="segmente" style="width:100%">${[['', 'Coupe nette'], ...Object.entries(GENRES_TRANSITION)].map(([g, n]) => `<button style="flex:1" data-transition-genre="${g}"${(t?.genre ?? '') === g ? ' class="actif"' : ''}>${esc(n)}</button>`).join('')}</div>
    ${t ? `<label class="fondu-curseur" style="margin-top:8px"><span>Durée</span><input type="range" min="0.2" max="3" step="0.1" value="${t.duree}" data-transition-duree><output>${String(t.duree).replace('.', ',')} s</output></label>` : ''}${etat}</div>`;
}
function blocVitesseFondus(it, m, parDessus = false) {
  const video = m.type !== 'image';
  const k = vitesseDe(it);
  const f = fonduPropre(it.fondu) ?? {};
  const duree = (it.sortie - it.entree) / (parDessus ? 1 : k);
  const vitesse = !parDessus && video ? `<div class="vitesse-plan"><div class="segmente">${VITESSES.map((v) => `<button data-vitesse-plan="${v}"${Math.abs(v - k) < 1e-6 ? ' class="actif"' : ''} title="${v < 1 ? 'Ralenti' : v > 1 ? 'Accéléré' : 'Vitesse normale'}">${nomVitessePlan(v)}</button>`).join('')}</div>
      <label class="vitesse-libre" title="Une autre vitesse, de 0,05 à 100"><span>×</span><input data-vitesse-libre inputmode="decimal" value="${String(Math.round(k * 1000) / 1000).replace('.', ',')}"></label></div>
      <p class="dim aide-vitesse">${k === 1 ? 'Vitesse normale.' : `${k < 1 ? 'Ralenti' : 'Accéléré'} : ${dureeLisible(it.sortie - it.entree)} du rush durent ${dureeLisible(duree)} dans le montage. Le son suit, sans changer de hauteur.`}${k < 1 && k >= 0.125 ? ' Pour un ralenti très fluide, demande-le à ton IA (ralenti fluide, dans Connexions).' : ''}</p>` : '';
  const curseur = (cote, nom) => `<label class="fondu-curseur"><span>${nom}</span><input type="range" min="0" max="${Math.min(5, Math.max(0.1, duree)).toFixed(1)}" step="0.1" value="${f[cote] ?? 0}" data-fondu="${cote}"><output>${f[cote] ? `${String(f[cote]).replace('.', ',')} s` : 'aucun'}</output></label>`;
  const fondus = `<div class="fondus">${curseur('entree', 'Entrée')}${curseur('sortie', 'Sortie')}
      <div class="rangee fondu-options"><select data-fondu-courbe title="La courbe du fondu">${Object.entries(COURBES_FONDU).map(([c, n]) => option(c, n, (f.courbe ?? 'lineaire') === c)).join('')}</select>
      ${m.audio && video && !it.son_seul ? `<div class="segmente">${Object.entries(QUOI_FONDU).map(([q, n]) => `<button data-fondu-quoi="${q}"${(f.quoi ?? 'tout') === q ? ' class="actif"' : ''}>${esc(n)}</button>`).join('')}</div>` : ''}</div></div>`;
  return `<div class="groupe-insp vitesse-fondus"><h3>${!parDessus && video ? 'Vitesse et fondus' : 'Fondus'}</h3>${vitesse}${fondus}</div>`;
}
/** La liste des fichiers donnés à l'IA (pour le film, ou pour une case). */
function listeRefs(cible) {
  const refs = (P.references ?? []).filter((r) => (r.cible ?? null) === (cible ?? null));
  if (!refs.length) return '';
  return `<div class="liste-refs">${refs.map((r) => `<div class="ref">${ic(/\.(blend|glb|gltf|fbx|obj|usdz?|stl|abc|dae|ply)$/i.test(r.nom) ? 'cube' : 'trombone')}<span class="nom" title="${esc(r.chemin)}">${esc(r.nom)}</span><button data-act="retirer-ref" data-ref="${esc(r.id)}" title="Retirer ce fichier">${ic('fermer')}</button></div>`).join('')}</div>`;
}
const zoneRefs = (cible, texte) => `<div class="zone-refs" data-zone="references" data-act="choisir-refs"${cible ? ` data-cible="${esc(cible)}"` : ''}>${ic('trombone')}${texte}<br><span style="font-size:11px">Glisse-les ici, ou clique pour les choisir.</span></div>`;
function rendreInspecteur() {
  const box = $('#inspecteur');
  if (!P) return;
  ui.inspecteurAttend = false; // redessiné : plus rien en attente (voir inspecteurQuandLibre)
  const sel = ui.sel;
  // un bloc de l'IA cliqué dans la timeline : la colonne montre ses réglages
  const bloc = !sel && ui.multi.size <= 1 && ui.blocIA ? blocIA(ui.blocIA) : null;
  if (ui.blocIA && !bloc) ui.blocIA = null;
  // rien de sélectionné : la colonne est à Claude
  const rien = !sel && ui.multi.size <= 1 && !bloc;
  box.classList.toggle('cache', rien);
  $('#claude').classList.toggle('cache', !rien);
  if (rien) { box.innerHTML = ''; return rendreClaude(); }
  if (bloc) return rendreBlocIA(box, bloc);
  if (ui.multi.size > 1) {
    const ids = idsSelectionnes();
    const segs = seq.segs.filter((x) => ids.includes(x.it.id));
    const duree = segs.reduce((a, x) => a + x.fin - x.debut, 0);
    box.innerHTML = `${tete('plan', 'film', `${ids.length} éléments sélectionnés`, `${tc(duree, F())} · ${dureeLisible(duree)}`)}
      <div class="groupe-insp"><p class="dim" style="margin:0 0 10px">⇧ ou ⌘ + clic pour en ajouter ou en retirer. ⌘C copie, ⌘X coupe, ⌘V colle à la tête de lecture.</p>
      <div class="rangee"><button class="btn petit" data-act="essentiels">${ic('etoile')}Tous essentiels</button><button class="btn petit" data-act="egaliser" title="Le même niveau sonore pour tous ces plans">${ic('onde')}Égaliser le son</button><button class="btn petit" data-act="couleur-coller"${ui.couleurCopiee ? '' : ' disabled'} title="Coller l’étalonnage copié sur tous ces plans">Coller les couleurs</button><button class="btn petit" data-act="dupliquer">Dupliquer</button><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div></div>`;
    return;
  }
  if (sel?.type === 'item') {
    const it = item(sel.id);
    const s = seq.segs.find((x) => x.it.id === sel.id);
    if (!it || !s) return;
    const pos = `${s.k + 1}/${seq.segs.length} · ${tc(s.debut, F())} → ${tc(s.fin, F())}`;
    if (it.type === 'plan') {
      const m = media(it.media);
      const f = fpsSrc(m);
      const dit = extraitPlan(it, 2000);
      box.innerHTML = `${tete('plan', 'film', `Plan ${it.id}`, pos)}
        <button class="essentiel-bascule${it.essentiel ? ' oui' : ''}" data-act="essentiel">${ic('etoile', it.essentiel ? 'plein' : '')}<span><b>${it.essentiel ? 'Essentiel' : 'Marquer comme essentiel'}</b><small>${it.essentiel ? 'L’IA doit garder ce passage.' : 'Sans étoile, l’IA peut le resserrer si le rythme le demande.'}</small></span></button>
        <div class="groupe-insp"><h3>Passage</h3>
          <label class="champ"><span>Titre</span><input data-champ="titre" value="${esc(it.titre)}" placeholder="L’accroche, la punchline…"></label>
          ${m.type === 'image' ? `<dl class="lignes-info"><dt>Photo</dt><dd title="${esc(m.chemin)}">${esc(m.nom)}</dd>
            <dt>Durée</dt><dd><input class="tc-champ" data-tc="sortie" value="${tc(it.sortie - it.entree, f)}" title="Combien de temps la photo reste à l’écran"></dd></dl></div>`
          : `<dl class="lignes-info"><dt>Média</dt><dd title="${esc(m.chemin)}">${esc(m.nom)}</dd>
            <dt>Début</dt><dd><input class="tc-champ" data-tc="entree" value="${tc(it.entree, f)}"></dd>
            <dt>Fin</dt><dd><input class="tc-champ" data-tc="sortie" value="${tc(it.sortie, f)}"></dd>
            <dt>Durée</dt><dd>${tc(it.sortie - it.entree, f)} · ${dureeLisible(it.sortie - it.entree)}</dd></dl></div>`}
        <div class="groupe-insp"><h3>Ce qui est dit</h3><div class="dit">${dit ? esc(dit) : `<span class="dim">${m.audio ? 'Pas encore de texte pour ce rush.' : 'Pas de son.'}</span>`}</div>${!dit && m.audio ? `<button class="btn petit bleu" data-act="transcrire" style="margin-top:8px">${ic('texte')}Transcrire le rush</button>` : ''}
          ${dit ? `<label class="rangee" style="gap:7px;margin-top:10px;font-size:12px" title="Coche si l’image contient déjà des sous-titres ou du texte : Dérush n’en ajoutera pas sur ce plan."><input type="checkbox" data-champ="sans_sous_titres"${it.sans_sous_titres ? ' checked' : ''}> Ce plan a déjà des sous-titres</label>` : ''}</div>
        ${m.type==='video' ? `<div class="groupe-insp"><button class="btn petit" data-act="higgsfield" title="Retoucher ce plan sans changer le rush">${logo('higgsfield', 18)}Effets spéciaux · Higgsfield</button></div>` : ''}
        ${blocCouleur(it, m)}
        ${blocTransition(it, m)}
        ${blocVitesseFondus(it, m)}
        ${m.type !== 'image' ? `<div class="groupe-insp gestes-plan"><h3>Gestes</h3><div class="rangee">
          ${m.type === 'video' ? `<button class="btn petit" data-act="arret" title="Fige l’image à la tête de lecture (ou au milieu du plan) pendant 2 s">${ic('pause')}Arrêt sur image</button>` : ''}
          <button class="btn petit" data-act="envers" title="${it.envers ? 'Remettre le plan à l’endroit' : 'Lire le plan de la fin vers le début, son compris'}">${ic('retour')}${it.envers ? 'À l’endroit' : 'À l’envers'}</button>
          ${m.type === 'video' && m.audio && it.son?.actif !== false ? `<button class="btn petit" data-act="detacher" title="Le son devient un élément par-dessus, à déplacer à part">${ic('onde')}Détacher le son</button>` : ''}</div></div>` : ''}
        ${blocSon(it, m)}
        <div class="groupe-insp"><h3>Pour l’IA</h3>
          <label class="champ"><span>Notes</span><textarea data-champ="notes" placeholder="Zoom lent sur le visage, mot fort « JAMAIS » en gros, garder le silence avant la réponse…">${esc(it.notes)}</textarea></label>
          <label class="champ" style="margin:0"><span>Étiquettes</span><input data-champ="tags" value="${esc((it.tags ?? []).join(', '))}" placeholder="accroche, émotion… (séparées par des virgules)"></label></div>
        <div class="rangee"><button class="btn petit" data-act="voir-rush">${ic('film')}Voir dans le média</button><button class="btn petit" data-act="dupliquer">Dupliquer</button><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div>`;
    } else {
      box.innerHTML = `${tete('case', 'case', `Case à créer ${it.id}`, pos)}
        <p class="dim" style="margin:-4px 0 12px">Une case vide dans le montage : l’IA créera ce contenu, sur exactement cette durée.</p>
        <div class="groupe-insp"><div class="deux"><label class="champ"><span>Genre</span><select data-champ="genre">${Object.entries(GENRES_BLOC).map(([k, v]) => option(k, v, it.genre === k)).join('')}</select></label>
          <label class="champ"><span>Durée</span><input class="tc-champ" style="width:100%" data-tc="duree" value="${tc(it.duree, F())}"></label></div>
          <label class="champ"><span>Titre</span><input data-champ="titre" value="${esc(it.titre)}" placeholder="Carte Persan – Beaumont"></label>
          <label class="champ"><span>Consigne pour l’IA</span><textarea data-champ="consigne" style="min-height:120px" placeholder="Maquette 3D du Val-d’Oise, l’Oise au milieu, les deux villes se rapprochent, « 4 km » en gros.">${esc(it.consigne)}</textarea></label>
          <label class="champ" style="margin:0"><span>Références</span><textarea data-champ="references" placeholder="Liens, ambiance, style…">${esc(it.references)}</textarea></label></div>
        <div class="groupe-insp" data-zone="references" data-cible="${esc(it.id)}"><h3>Fichiers pour l’IA</h3>${listeRefs(it.id)}${zoneRefs(it.id, 'Images, modèle 3D (.blend, .glb), logo, vidéo de référence…')}</div>
        <div class="rangee"><button class="btn petit" data-act="dupliquer">Dupliquer</button><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div>`;
    }
    return;
  }
  if (sel?.type === 'marqueur') {
    const k = marqueur(sel.id);
    if (!k) return;
    box.innerHTML = `${tete('indic', 'drapeau', `Marqueur ${k.id}`, tc(k.t, F()))}
      <p class="dim" style="margin:-4px 0 12px">Un moment qui compte, posé sur la règle (touche M). Ton IA le voit aussi.</p>
      ${modeProjet()==='longue'?`<label class="real-ligne"><input type="checkbox" data-champ="chapitre_youtube" ${k.chapitre_youtube===true?'checked':''}>Chapitre YouTube dans la description</label>
        <p class="dim">Nomme au moins trois chapitres. Commence à 00:00 et laisse au moins 10 s à chacun, fin comprise.</p>
        <div class="rangee"><button class="btn petit" data-act="marqueur-titre" title="Créer un titre modifiable avec le nom du marqueur">Afficher ce titre à l’image</button></div>`:''}
      <div class="groupe-insp"><label class="champ"><span>Nom</span><input data-champ="nom" value="${esc(k.nom)}" placeholder="Le gâteau arrive, le refrain…"></label>
        <div class="couleurs-marqueur">${Object.entries(COULEURS_MARQUEUR).map(([c, v]) => `<button class="${k.couleur === c ? 'actif' : ''}" data-marqueur-couleur="${c}" style="--c:${v}" title="${c}"></button>`).join('')}</div>
        <dl class="lignes-info"><dt>Temps</dt><dd><input class="tc-champ" data-tc="t" value="${tc(k.t, F())}"></dd></dl></div>
      <div class="rangee"><button class="btn petit" data-act="marqueur-supprimer">${ic('poubelle')}Supprimer</button></div>`;
    return;
  }
  if (sel?.type === 'indic') {
    const i = indication(sel.id);
    if (!i) return;
    if (estEffet(i)) { box.innerHTML = inspecteurEffet(i); return; }
    const sous = seq.segs.filter((s) => s.fin > i.debut && s.debut < i.fin).map((s) => s.it.id);
    box.innerHTML = `${tete('indic', 'drapeau', `Indication ${i.id}`, `sur ${sous.join(', ') || 'rien'}`)}
      <p class="dim" style="margin:-4px 0 12px">Une consigne posée par-dessus le montage. Elle ne change pas sa durée.</p>
      <div class="groupe-insp"><label class="champ"><span>Genre</span><select data-champ="genre">${Object.entries(GENRES_INDICATION).map(([k, v]) => option(k, v, i.genre === k)).join('')}</select></label>
        <div class="deux"><label class="champ"><span>Début</span><input class="tc-champ" style="width:100%" data-tc="debut" value="${tc(i.debut, F())}"></label>
        <label class="champ"><span>Fin</span><input class="tc-champ" style="width:100%" data-tc="fin" value="${tc(i.fin, F())}"></label></div>
        <label class="champ" style="margin:0"><span>Consigne pour l’IA</span><textarea data-champ="consigne" style="min-height:120px" placeholder="Nom à l’écran « Inès Martin, fondatrice de l’asso » ; zoom avant lent ; la musique monte ici…">${esc(i.consigne)}</textarea></label></div>
      <div class="rangee"><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div>`;
    return;
  }
  if (sel?.type === 'dessus') {
    const s = dessus(sel.id);
    if (!s) return;
    const m = media(s.media);
    const f = fpsSrc(m);
    // un son détaché d'une vidéo (Dérush 12) se règle comme un son
    const son = m?.type === 'audio' || !!s.son_seul;
    box.innerHTML = `${tete(son ? 'dessus son' : 'dessus', son ? 'micro' : 'calques', son ? (s.voix_off ? `Voix off ${s.id}` : s.son_seul ? `Son détaché ${s.id}` : `Son par-dessus ${s.id}`) : `Par-dessus ${s.id}`, `${tc(s.debut, F())} → ${tc(s.debut + s.sortie - s.entree, F())}`)}
      <p class="dim" style="margin:-4px 0 12px">${son ? 'Un son posé sur le montage (ta voix, une musique). Glisse-le, raccourcis-le par ses bords, coupe-le : il ne change pas la durée.' : 'Un plan posé au-dessus du montage (plan de coupe, réaction, illustration). Il ne change pas la durée.'}</p>
      <div class="groupe-insp"><label class="champ"><span>Titre</span><input data-champ="titre" value="${esc(s.titre)}" placeholder="${son ? 'Voix off, musique…' : 'Réaction, plan de coupe…'}"></label>
        ${son ? `<label class="enr-option" style="margin-bottom:12px"><input type="checkbox" data-voix-off${s.voix_off ? ' checked' : ''}><span>C’est ma voix off : ton IA la garde comme fil du film (elle peut la nettoyer, la sous-titrer, remonter les images dessus)</span></label>`
    : `<div class="segmente" style="width:100%;margin-bottom:12px">${[['plein', 'Plein écran'], ['incrustation', 'Incrustation']].map(([k, t]) => `<button style="flex:1" data-cadre="${k}"${s.cadre === k ? ' class="actif"' : ''}>${t}</button>`).join('')}</div>`}
        <dl class="lignes-info"><dt>Rush</dt><dd>${esc(m.nom)}</dd>
          <dt>Pose</dt><dd><input class="tc-champ" data-tc="debut" value="${tc(s.debut, F())}"></dd>
          <dt>Début rush</dt><dd><input class="tc-champ" data-tc="entree" value="${tc(s.entree, f)}"></dd>
          <dt>Fin rush</dt><dd><input class="tc-champ" data-tc="sortie" value="${tc(s.sortie, f)}"></dd></dl></div>
      ${son && P.montage.length > 1 ? `<div class="groupe-insp"><h3>Musique</h3><button class="btn petit" data-act="caler-temps" title="Les coupes du montage pendant cette musique vont sur ses temps">${ic('onde')}Couper sur le temps</button><p class="dim aide-vitesse">Chaque coupe pendant ce son va au temps le plus proche (à 0,35 s au plus).</p></div>` : ''}
      ${blocVitesseFondus(s, m, true)}
      ${blocSon(s, m, true)}
      <div class="groupe-insp"><label class="champ" style="margin:0"><span>Notes pour l’IA</span><textarea data-champ="notes" placeholder="Pourquoi ce plan, comment l’intégrer…">${esc(s.notes)}</textarea></label></div>
      <div class="rangee"><button class="btn petit" data-act="voir-rush">${ic('film')}Voir dans le média</button><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div>`;
    return;
  }
}
const cibleSel = () => (ui.sel?.type === 'item' ? item(ui.sel.id) : ui.sel?.type === 'indic' ? indication(ui.sel.id) : ui.sel?.type === 'dessus' ? dessus(ui.sel.id) : ui.sel?.type === 'marqueur' ? marqueur(ui.sel.id) : null);
/**
 * Redessine l'inspecteur, sauf pendant qu'on écrit dans un de ses champs : le champ disparaîtrait sous les doigts, et
 * les touches suivantes partiraient dans les raccourcis du montage. Il sera redessiné quand le focus en sortira.
 */
function inspecteurQuandLibre() {
  const f = document.activeElement;
  if (f && $('#inspecteur').contains(f) && f.matches('textarea, select, [contenteditable], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"])')) {
    ui.inspecteurAttend = true;
    return;
  }
  rendreInspecteur();
}
// un bouton de la souris enfoncé : ce qui attend se redessine après le clic, jamais sous la souris (le clic serait perdu)
let sourisEnfoncee = false;
document.addEventListener('pointerdown', () => { sourisEnfoncee = true; }, true);
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { sourisEnfoncee = false; }, true);
$('#inspecteur').addEventListener('focusout', (e) => {
  if (!ui.inspecteurAttend || $('#inspecteur').contains(e.relatedTarget)) return;
  const refaire = () => setTimeout(() => { if (ui.inspecteurAttend && P) inspecteurQuandLibre(); });
  if (sourisEnfoncee) window.addEventListener('pointerup', refaire, {once: true}); else refaire();
});
$('#inspecteur').addEventListener('input', (e) => {
  const c = e.target.dataset.champ;
  const obj = cibleSel();
  // 12.0 : les fondus d'un plan (curseurs) ; la vitesse tapée à la main est prise à la sortie du champ (change)
  if (e.target.matches('[data-transition-duree]') && obj?.transition) {
    const v = Math.round(Number(e.target.value) * 10) / 10;
    const o = e.target.parentElement.querySelector('output');
    if (o) o.textContent = `${String(v).replace('.', ',')} s`;
    return modifier(() => { obj.transition = transitionPropre({...obj.transition, duree: v}); }, {cle: `${obj.id}.transition`, inspecteur: false});
  }
  const fd = e.target.dataset.fondu;
  if (fd && obj) {
    const v = Math.round(Number(e.target.value) * 10) / 10;
    const o = e.target.parentElement.querySelector('output');
    if (o) o.textContent = v ? `${String(v).replace('.', ',')} s` : 'aucun';
    return modifier(() => { const n = fonduPropre({...(obj.fondu ?? {}), [fd]: v}); if (n) obj.fondu = n; else delete obj.fondu; }, {cle: `${obj.id}.fondu.${fd}`, inspecteur: false});
  }
  const cc = e.target.dataset.couleur;
  if (cc && obj) {
    const v = Number(e.target.value);
    const o = e.target.parentElement.querySelector('output');
    if (o) o.textContent = `${v > 0 ? '+' : ''}${v}`;
    return modifier(() => { obj.couleur = couleurPropre({...(obj.couleur ?? {}), [cc]: v}); }, {cle: `${obj.id}.couleur.${cc}`, inspecteur: false});
  }
  const rg = e.target.dataset.reglage;
  if (rg && obj && estEffet(obj)) {
    const el = e.target;
    const val = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
    if (el.type === 'range') { const s = el.parentElement.querySelector('output'); if (s) s.textContent = `${val} ${CATALOGUE[obj.modele].reglages[rg].unite ?? ''}`; }
    return modifier(() => { obj.reglages = {...obj.reglages, [rg]: val}; }, {cle: `${obj.id}.${rg}`, inspecteur: el.type === 'checkbox' || el.tagName === 'SELECT'});
  }
  if (!c || !obj) return;
  const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  modifier(() => {
    if (c === 'tags') obj.tags = String(v).split(',').map((t) => t.trim()).filter(Boolean);
    else if (c === 'son.actif') obj.son = {...obj.son, actif: !!v};
    else if (c === 'son.gain_db') obj.son = {...obj.son, gain_db: borner(Number(v) || 0, -60, 24)};
    else if (c === 'son.avant_s' || c === 'son.apres_s') obj.son = {...obj.son, [c.slice(4)]: borner(Number(v) || 0, 0, 10)};
    else obj[c] = v;
  }, {cle: `${ui.sel.id}.${c}`, inspecteur: e.target.type === 'checkbox' || e.target.tagName === 'SELECT'});
});
$('#inspecteur').addEventListener('change', (e) => {
  const champ = e.target.dataset.tc;
  const obj = cibleSel();
  // 12.0 : une vitesse tapée à la main (« 0,3 », « 3 ») ; la courbe des fondus
  if (e.target.matches('[data-vitesse-libre]') && obj?.type === 'plan') {
    const v = Number(String(e.target.value).replace(',', '.').replace(/^[x×]/i, ''));
    if (!Number.isFinite(v) || v < VITESSE_MIN || v > VITESSE_MAX) { e.target.classList.add('invalide'); setTimeout(() => rendreInspecteur(), 900); return; }
    return changerVitesse(obj, v);
  }
  if (e.target.matches('[data-fondu-courbe]') && obj) {
    return modifier(() => { const n = fonduPropre({...(obj.fondu ?? {}), courbe: e.target.value}); if (n) obj.fondu = n; else note('Pose d’abord un fondu (un des deux curseurs).'); });
  }
  if (!champ || !obj) return;
  const m = obj.media ? media(obj.media) : null;
  const f = m && champ !== 'debut' ? fpsSrc(m) : F();
  const t = lireTemps(e.target.value, f);
  const refuser = () => { e.target.classList.add('invalide'); setTimeout(() => rendreInspecteur(), 900); };
  if (t == null || t < 0) return refuser();
  const v = surGrille(t, f);
  if (champ === 'entree' && !(v < obj.sortie)) return refuser();
  if (champ === 'sortie' && !(v > obj.entree && v <= m.duree + 1e-6)) return refuser();
  if (champ === 'duree' && !(v > 0)) return refuser();
  if (champ === 'debut' && obj.fin != null && !(v < obj.fin)) return refuser();
  if (champ === 'fin' && !(v > obj.debut)) return refuser();
  modifier(() => { obj[champ] = v; if (estEffet(obj)) ancrer(obj); });
});
$('#inspecteur').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('tc-champ')) e.target.blur(); });
/** Les boutons des fichiers pour l'IA (panneau « Pour l'IA » et case à créer). */
async function actionRefs(e) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'retirer-ref') {
    try { P.references = (await api('DELETE', `/api/references/${e.target.closest('[data-ref]').dataset.ref}`)).references; } catch (err) { return note(err.message, true); }
    rendrePanneauIA(); rendreTimeline(); rendreInspecteur();
    return true;
  }
  if (act === 'choisir-refs') {
    const cible = e.target.closest('[data-cible]')?.dataset.cible || null;
    let r;
    try { r = await choisirSurOrdinateur('reference'); } catch (err) { return note(err.message, true); }
    if (!r.chemins?.length) return true;
    try { P.references = (await api('POST', '/api/references', {chemins: r.chemins, cible})).references; } catch (err) { return note(err.message, true); }
    note(`${r.chemins.length} fichier${r.chemins.length > 1 ? 's' : ''} donné${r.chemins.length > 1 ? 's' : ''} à l’IA.`);
    rendrePanneauIA(); rendreTimeline(); rendreInspecteur();
    return true;
  }
  return false;
}
$('#inspecteur').addEventListener('click', async (e) => {
  if (await actionRefs(e)) return;
  const act0 = e.target.closest('[data-act]')?.dataset.act;
  if (act0 === 'fermer-insp') return selectionner(null);
  if (act0 === 'essentiel' && ui.sel?.type === 'item') {
    const it = item(ui.sel.id);
    return modifier(() => { if (it.essentiel) delete it.essentiel; else it.essentiel = true; });
  }
  if (act0 === 'egaliser') { try { await egaliserSon(idsSelectionnes()); } catch (err) { note(err.message, true); } return; }
  if (act0 === 'couleur-coller') return collerCouleur(idsSelectionnes());
  if (act0 === 'essentiels') {
    const ids = idsSelectionnes();
    modifier(() => { for (const id of ids) { const x = item(id); if (x?.type === 'plan') x.essentiel = true; } });
    majSelectionClips();
    return note(`${ids.length} éléments marqués essentiels.`);
  }
  const obj = cibleSel();
  const version = e.target.closest('[data-version]')?.dataset.version;
  if (version && obj) return modifier(() => { obj.son = {...obj.son, version}; });
  const amb = e.target.closest('[data-ambiance]')?.dataset.ambiance;
  if (amb && AMBIANCES[amb] && obj?.type === 'plan') { modifier(() => { obj.couleur = couleurPropre(AMBIANCES[amb].reglages); }); return note(`Ambiance « ${AMBIANCES[amb].nom} ». Retouche les curseurs si besoin.`); }
  const tg = e.target.closest('[data-transition-genre]')?.dataset.transitionGenre;
  if (tg !== undefined && obj?.type === 'plan') return modifier(() => { if (tg) obj.transition = transitionPropre({genre: tg, duree: obj.transition?.duree ?? 0.5}); else delete obj.transition; });
  const vp = e.target.closest('[data-vitesse-plan]')?.dataset.vitessePlan;
  if (vp && obj?.type === 'plan') return changerVitesse(obj, Number(vp));
  const fq = e.target.closest('[data-fondu-quoi]')?.dataset.fonduQuoi;
  if (fq && obj) return modifier(() => { const n = fonduPropre({...(obj.fondu ?? {}), quoi: fq}); if (n) obj.fondu = n; else note('Pose d’abord un fondu (un des deux curseurs).'); });
  const cadre = e.target.closest('[data-cadre]')?.dataset.cadre;
  if (cadre && obj) return modifier(() => { obj.cadre = cadre; });
  const vo = e.target.closest('input[data-voix-off]');
  if (vo && obj) return modifier(() => { obj.voix_off = vo.checked; });
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  // 12.0 : les gestes d'un plan, et l'étalonnage copié
  if (act === 'caler-temps' && obj) {
    const b = e.target.closest('[data-act]');
    b.disabled = true;
    try { await calerSurLeTemps(obj.id); } catch (err) { note(err.message, true); } finally { b.disabled = false; }
    return;
  }
  if (['arret', 'envers', 'detacher'].includes(act) && obj) {
    const b = e.target.closest('[data-act]');
    b.disabled = true;
    try { if (act === 'arret') await arretSurImage(obj); else if (act === 'envers') await aLEnvers(obj); else detacherSon(obj); } catch (err) { note(err.message, true); } finally { b.disabled = false; }
    return;
  }
  if (act === 'couleur-copier' && obj) return copierCouleur(obj);
  if (act === 'couleur-coller' && obj) return collerCouleur(idsSelectionnes().length ? idsSelectionnes() : [obj.id]);
  if (act === 'marqueur-titre' && ui.sel?.type==='marqueur') {
    const k=marqueur(ui.sel.id);
    if(!k?.nom?.trim())return note('Donne un nom au marqueur avant de créer le titre.',true);
    if(seq.duree-k.t<.8)return note('Le titre serait trop court. Choisis un instant plus tôt dans la vidéo.',true);
    const avant=P.marqueurs.filter(x=>x.chapitre_youtube===true&&x.t<k.t).length;
    return ajouterEffet('chapitre-film',k.t,{texte:k.nom,etiquette:k.chapitre_youtube?'Chapitre '+String(avant+1).padStart(2,'0'):''});
  }
  if (act === 'marqueur-supprimer' && ui.sel?.type === 'marqueur') { const id = ui.sel.id; modifier(() => { P.marqueurs = (P.marqueurs ?? []).filter((k) => k.id !== id); ui.sel = null; }); return; }
  const mc = e.target.closest('[data-marqueur-couleur]')?.dataset.marqueurCouleur;
  if (mc && ui.sel?.type === 'marqueur') { const k = marqueur(ui.sel.id); if (k) modifier(() => { k.couleur = mc; }); return; }
  if (act === 'supprimer') supprimer();
  if (act === 'revoir' && obj) revoirEffet(obj);
  if (act === 'installer-detourage') { try { await api('POST', '/api/moteurs/installer', {nom: 'detourage'}); note('Installation du détourage lancée.'); suivreFile(); } catch (err) { note(err.message, true); } }
  if (act === 'dupliquer') dupliquer();
  if (act === 'brief') feuilleBrief();
  if (act === 'voir-rush' && obj?.media) chargerRush(obj.media, obj.entree, obj.sortie);
  if (act === 'higgsfield' && obj?.media) return ouvrirEffetsHiggsfield({plan:obj});
  if (act === 'transcrire' && obj?.media) feuilleTexte(media(obj.media));
  if (act === 'isoler' && obj?.media) {
    try { await api('POST', `/api/medias/${obj.media}/voix`); note('Séparation de la voix lancée : quelques secondes à quelques minutes.'); suivreFile(); } catch (err) { note(err.message, true); }
  }
  if (act === 'voix-claire' && obj?.media) feuilleVoixClaire([obj.media], obj.id);
  if (act === 'fiche-media' && obj?.media) feuilleRush(media(obj.media));
  if (act === 'couleur-zero' && obj) { modifier(() => { delete obj.couleur; }); rendreInspecteur(); note('Couleurs d’origine.'); }
  if (act === 'couleur-auto' && obj?.media) {
    // d'après les mesures du rush (faites à l'import) : exposition, contraste, saturation, dominante
    const fiche = await api('GET', `/api/medias/${obj.media}/fiche`).catch(() => null);
    const auto = couleurAuto(fiche?.mesures?.image);
    if (!auto) return note(fiche?.mesures ? 'Les couleurs de ce plan sont déjà justes : rien à corriger.' : 'Les mesures de ce rush ne sont pas encore prêtes.');
    modifier(() => { obj.couleur = auto; });
    note('Couleurs corrigées d’après les mesures du rush. Ajuste les curseurs si besoin.');
  }
  if (act === 'couleur-tous' && obj) {
    const n = P.montage.filter((x) => x.type === 'plan' && x.id !== obj.id && media(x.media)?.type !== 'audio').length;
    if (!n) return note('C’est le seul plan du montage.');
    modifier(() => { for (const x of P.montage) if (x.type === 'plan' && media(x.media)?.type !== 'audio') { if (obj.couleur) x.couleur = {...obj.couleur}; else delete x.couleur; } });
    note(`Les mêmes couleurs sur ${n + 1} plans.`);
  }
});
// double-clic sur un curseur de couleur : retour à zéro
$('#inspecteur').addEventListener('dblclick', (e) => {
  const cc = e.target.dataset?.couleur;
  const obj = cibleSel();
  if (!cc || !obj) return;
  e.target.value = 0;
  e.target.dispatchEvent(new Event('input', {bubbles: true}));
});

// =====================================================================
// Feuilles
// =====================================================================
function feuilleBrief() {
  const b = P.brief;
  const champ = (k, label, aide, grand = false) => `<label class="champ"><span>${label}</span>${grand ? `<textarea data-brief="${k}" placeholder="${esc(aide)}">${esc(b[k])}</textarea>` : `<input data-brief="${k}" value="${esc(b[k])}" placeholder="${esc(aide)}">`}</label>`;
  const f = feuille(`<h3>Brief et format</h3><p class="sous-titre">C’est la première chose que l’IA lira : explique le projet comme à un monteur.</p>
    <div class="champ"><span>Mode de création</span><div class="segmente" id="brief-mode">${Object.entries(MODES).map(([k, v]) => `<button data-mode-projet="${k}"${k === modeProjet() ? ' class="actif"' : ''} title="${esc(v.description)}">${esc(v.nom)}</button>`).join('')}</div></div>
    <label id="brief-genre-long" class="champ${modeProjet() === 'longue' ? '' : ' cache'}"><span>Genre par défaut des nouveaux scripts</span><select data-brief="genre_long">${Object.entries(GENRES_LONGS).map(([k,v])=>option(k,v,genreLong(b)===k)).join('')}</select></label>
    <label id="brief-genre-court" class="champ${modeProjet() === 'longue' ? ' cache' : ''}"><span>Genre de vidéo (l’IA suit la recette de ce genre)</span><select data-brief="type">${option('', 'Non précisé', !b.type)}${Object.entries(TYPES_VIDEO).map(([k, v]) => option(k, `${v.nom} — ${v.description}`, b.type === k)).join('')}</select></label>
    ${champ('objectif', 'Objectif, histoire', 'Teaser de 30 s qui donne envie d’écouter le podcast…', true)}
    <div class="deux">${champ('public', 'Public', '13-18 ans du Val-d’Oise')}${champ('plateformes', 'Plateformes', 'TikTok, Reels, YouTube…')}</div>
    ${champ('ton', 'Ton, style', 'Énergique, sous-titres karaoké, charte rouge #E10600…', true)}
    <div class="deux">${champ('duree_visee', 'Durée visée', '30 à 45 s')}${champ('a_eviter', 'À éviter', 'Glorifier la violence')}</div>
    ${champ('references', 'Références', 'Liens, vidéos qui inspirent, éléments graphiques…', true)}
    <div class="champ"><span>Format de la vidéo finale</span>${tuilesFormat(P.sortie.preset)}</div>
    <div class="deux"><label class="champ"><span>Images par seconde</span><select data-sortie="fps">${CADENCES.map((c) => option(c, `${c} i/s`, P.sortie.fps === c)).join('')}</select></label>
    <label class="champ"><span>Langue parlée</span><select data-langue>${Object.entries(LANGUES).map(([k, v]) => option(k, v, (P.langue ?? 'fr') === k)).join('')}</select></label></div>
    <div class="pied"><button class="btn principal" data-fermer>OK</button></div>`, true);
  f.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.brief) P.brief[t.dataset.brief] = t.value;
    if (t.dataset.sortie) { P.sortie.fps = Number(t.value); apresFormat(); }
    if (t.dataset.langue !== undefined) P.langue = t.value;
    sauver();
  });
  f.addEventListener('click', (e) => {
    const bm = e.target.closest('[data-mode-projet]');
    if (bm) {
      P.mode = bm.dataset.modeProjet;
      $('#brief-genre-long',f).classList.toggle('cache',P.mode!=='longue');
      $('#brief-genre-court',f).classList.toggle('cache',P.mode==='longue');
      if(P.mode==='longue'&&!b.genre_long) {
        b.genre_long=genreLong(b);
        $('[data-brief="genre_long"]',f).value=b.genre_long;
        sauver();
      }
      $$('#brief-mode button', f).forEach((x) => x.classList.toggle('actif', x === bm));
      api('PUT', '/api/projet', {mode: P.mode, projet_attendu: ui.cleProjet}).catch((err) => note(err.message, true));
      $('#vide').dataset.cle = '';
      afficherVide();
      rendreClaude();
    }
    const tuile = e.target.closest('[data-format]');
    if (tuile) {
      const k = tuile.dataset.format;
      Object.assign(P.sortie, {preset: k, largeur: FORMATS[k].largeur, hauteur: FORMATS[k].hauteur, auto: false});
      indiquerChoix($$('.format', f), tuile);
      apresFormat();
      sauver();
    }
    if (e.target.closest('[data-fermer]')) { fermerFeuille(); rendreInspecteur(); rendrePanneauIA(); }
  });
}
function apresFormat() {
  seq = sequence(P);
  reancrer();
  // l'habillage (taille des titres, réseau par défaut, cadence) et le cadre de l'aperçu suivent le nouveau format
  invaliderEtat();
  majScene(); // refait aussi les zones cachées
  rendreBarre();
  rendreTimeline();
  rendreInspecteur();
  rendrePanneauIA(); // la carte du brief dit le format
  if (ui.panneau === 'habiller' && ui.habiller === 'style') rendrePanneauStyle();
  progAfficher();
  majCadre();
}

async function feuilleParcourir({dossier, dossiers = false, surDossier, pourRegie = false, pourExport = false} = {}) {
  let d;
  try { d = await api('GET', `/api/parcourir${dossier ? `?dossier=${encodeURIComponent(dossier)}` : ''}`); } catch (e) { return note(e.message, true); }
  const deja = (c) => P?.medias.some((m) => m.chemin === c);
  const medias = dossiers ? [] : d.entrees.filter((x) => x.type === 'media' && !deja(x.chemin));
  const f = feuille(`<h3>${pourExport ? 'Choisir où enregistrer ta vidéo' : pourRegie ? 'Autoriser un dossier de rushes' : surDossier ? 'Choisir le dossier à dérusher' : dossiers ? 'Ouvrir un projet' : 'Importer des rushes'}</h3>
    <p class="sous-titre">${pourExport ? 'Dérush y posera ce que tu exportes, sans toucher à ce qui s’y trouve.' : pourRegie ? 'Les IA connectées pourront utiliser les médias de ce dossier et de ses sous-dossiers.' : surDossier ? 'Le catalogue sera conservé sur cet ordinateur.' : dossiers ? 'Choisis le dossier d’un projet Dérush (ou un dossier vide pour en créer un).' : 'Les fichiers restent à leur place : Dérush les lit sans les copier.'}</p>
    <div class="raccourcis-dossiers">${d.raccourcis.map((r) => `<button class="btn petit" data-aller="${esc(r.chemin)}">${esc(r.nom)}</button>`).join('')}</div>
    <div class="chemin-actuel">${esc(d.dossier)}</div>
    <div class="fichiers">${d.parent ? `<div class="fichier" data-aller="${esc(d.parent)}">${ic('retour')}Dossier parent</div>` : ''}
      ${d.entrees.filter((x) => !dossiers || x.type === 'dossier').map((x) => (x.type === 'dossier'
        ? `<div class="fichier" data-aller="${esc(x.chemin)}">${ic(x.projet ? 'film' : 'dossier')}${esc(x.nom)}${x.projet ? ' <span class="dim">· projet Dérush</span>' : ''}</div>`
        : `<label class="fichier"><input type="checkbox" value="${esc(x.chemin)}"${deja(x.chemin) ? ' disabled' : ''}>${ic(/\.(mp3|wav|m4a|aac|aif|aiff|flac|ogg|oga|opus|wma)$/i.test(x.nom) ? 'onde' : 'film')}${esc(x.nom)}${deja(x.chemin) ? ' <span class="dim">· déjà importé</span>' : ''}<span class="taille">${x.taille ? `${(x.taille / 1e6).toLocaleString('fr-FR', {maximumFractionDigits: 1})} Mo` : ''}</span></label>`)).join('') || '<div class="fichier dim">Rien ici.</div>'}</div>
    <div class="pied">${medias.length ? '<button class="btn" data-tout>Tout cocher</button>' : ''}<span class="espace"></span><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-ok>${surDossier ? 'Choisir ce dossier' : !dossiers ? 'Importer' : d.projet ? 'Ouvrir ce projet' : d.vide ? 'Créer le projet ici' : 'Ouvrir ce dossier'}</button></div>`);
  f.addEventListener('click', async (e) => {
    const aller = e.target.closest('[data-aller]')?.dataset.aller;
    if (aller) return feuilleParcourir({dossier: aller, dossiers, surDossier, pourRegie, pourExport});
    if (e.target.closest('[data-fermer]')) { fermerFeuille(); return surDossier?.(); }
    if (e.target.closest('[data-tout]')) return $$('input[type=checkbox]:not(:disabled)', f).forEach((c) => { c.checked = true; });
    if (!e.target.closest('[data-ok]')) return;
    if (dossiers) {
      if (surDossier) { fermerFeuille(); return surDossier(d.dossier); }
      if (!d.projet && dossierTropLarge(d)) return note(MOT_DOSSIER_TROP_LARGE, true);
      // un dossier déjà rempli (un dossier de tournage) : le projet se range à côté des fichiers, on le dit avant
      if (d.projet === false && d.vide === false && !confirm('Ce dossier n’est pas un projet Dérush et il contient déjà des fichiers. Dérush y ajoutera son projet, à côté d’eux, sans les toucher. Continuer ?')) return;
      fermerFeuille();
      return ouvrirProjet(d.dossier);
    }
    const chemins = $$('input[type=checkbox]:checked', f).map((c) => c.value);
    if (!chemins.length) return note('Coche au moins un fichier.', true);
    fermerFeuille();
    importerChemins(chemins);
  });
}
async function importerChemins(chemins) {
  try {
    const r = await api('POST', '/api/medias', {chemins});
    if (r.ajoutes.length) note(`${r.ajoutes.length} média${r.ajoutes.length > 1 ? 's' : ''} importé${r.ajoutes.length > 1 ? 's' : ''} : préparation en cours. Glisse-le${r.ajoutes.length > 1 ? 's' : ''} dans la timeline.`);
    for (const err of r.erreurs) note(err, true);
    await rafraichirMedias();
    choisirPanneau('medias');
    if (!ui.src.id && r.ajoutes[0]) chargerRush(r.ajoutes[0], null, null, false);
  } catch (err) { note(err.message, true); }
}
/** « Importer » : la vraie fenêtre du Finder (les fichiers restent à leur place). Sinon, le navigateur de Dérush. */
async function feuilleImporter() {
  let r;
  const indice = NATIF ? 0 : setTimeout(() => note('Choisis tes vidéos dans la fenêtre « Ouvrir » de ton ordinateur.'), 1500);
  try {
    r = await choisirSurOrdinateur();
  } catch (e) {
    note(e.message, true);
    return feuilleParcourir();
  } finally {
    clearTimeout(indice);
  }
  if (r.indisponible) return feuilleParcourir();
  if (r.chemins?.length) importerChemins(r.chemins);
}

function feuilleTexte(m) {
  const mo = SRV.moteurs ?? {};
  const w = mo.whisper ?? {};
  const f = feuille(`<h3>Texte de « ${esc(m.nom)} »</h3><p class="sous-titre">Le texte mot à mot sert à couper au mot près et donne les sous-titres prêts à l’IA.${m.transcription ? ` Ce rush a déjà ${Number(m.transcription.mots) || 0} mots : ils seront remplacés.` : ''}</p>
    <div class="moteur"><div class="rond" style="background:rgba(10,132,255,.15);color:var(--bleu)">${ic('texte')}</div><div class="desc"><b>Sur cet ordinateur, avec Whisper</b><small>${w.ok ? 'Gratuit, rien ne sort de l’ordinateur. Environ 1 minute pour 10 minutes de son.' : esc(w.pourquoi ?? 'Indisponible.')}</small></div>${w.ok ? '<button class="btn bleu" data-moteur="whisper">Transcrire</button>' : w.installable ? `<button class="btn" data-installer="whisper">Installer (${esc(w.taille)})</button>` : ''}</div>
    <div class="moteur"><div class="rond" style="background:rgba(255,255,255,.08)">${ic('importer')}</div><div class="desc"><b>Importer un fichier</b><small>JSON d’ElevenLabs, Whisper ou WhisperX, ou sous-titres SRT / VTT.</small></div><label class="btn">Choisir…<input type="file" accept=".json,.jsonl,.srt,.vtt,.txt" hidden data-import></label></div>
    ${mo.elevenlabs?.ok ? `<div class="moteur"><div class="rond" style="background:rgba(255,255,255,.08)">${ic('ia')}</div><div class="desc"><b>ElevenLabs Scribe</b><small>${esc(mo.elevenlabs.detail)}</small></div><button class="btn" data-moteur="elevenlabs">Transcrire</button></div>` : ''}
    <div class="pied">${m.transcription ? `<button class="btn" data-effacer>${ic('poubelle')}Effacer le texte</button>` : ''}<span class="espace"></span><button class="btn" data-fermer>Fermer</button></div>`);
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const moteur = e.target.closest('[data-moteur]')?.dataset.moteur;
    const inst = e.target.closest('[data-installer]')?.dataset.installer;
    try {
      if (moteur) {
        fermerFeuille();
        await api('POST', `/api/medias/${m.id}/transcrire`, {moteur});
        note('Transcription lancée.');
        suivreFile();
      }
      if (inst) {
        fermerFeuille();
        await api('POST', '/api/moteurs/installer', {nom: inst});
        note('Installation lancée : suis-la en haut de la fenêtre.');
        suivreFile();
      }
      if (e.target.closest('[data-effacer]')) {
        if (!confirm('Effacer le texte de ce rush ?')) return;
        await api('DELETE', `/api/medias/${m.id}/transcription`);
        m.transcription = null;
        oublier(m.id);
        fermerFeuille();
        rendreRushes();
        if (ui.src.id === m.id) { await charger('mots', m); rendreTexte(); }
      }
    } catch (err) { note(err.message, true); }
  });
  f.querySelector('[data-import]').addEventListener('change', async (e) => {
    const fichier = e.target.files[0];
    if (!fichier) return;
    try {
      const r = await api('POST', `/api/medias/${m.id}/transcription`, {nom: fichier.name, contenu: await fichier.text()});
      m.transcription = r;
      oublier(m.id);
      fermerFeuille();
      note(`${r.mots} mots importés${r.approx ? ' (temps approximatifs)' : ''}.`);
      rendreRushes();
      await charger('mots', m);
      if (ui.src.id === m.id) { rendreTexte(); choisirPanneau('texte'); }
      rendreTimeline();
    } catch (err) { note(err.message, true); }
  });
}

async function feuilleReglages() {
  let mo = SRV.moteurs ?? {};
  try { mo = await api('GET', '/api/moteurs'); SRV.moteurs = mo; } catch { /* état connu */ }
  const ligne = (cle, icone, couleur, titre) => {
    const x = mo[cle] ?? {ok: false, pourquoi: 'Indisponible.'};
    return `<div class="moteur"><div class="rond" style="background:${couleur}22;color:${couleur}">${ic(icone)}</div><div class="desc"><b>${titre}</b><small>${esc(x.ok ? (x.detail ?? x.nom) : x.pourquoi)}</small></div>${x.ok && x.accelerer ? `<button class="btn petit" data-installer="${cle}">${esc(x.accelerer)}</button>` : x.ok ? `<span class="etiq ok">${ic('coche')}prêt</span>` : x.installable ? `<button class="btn bleu petit" data-installer="${cle}">Installer${x.taille ? ' · ' + esc(x.taille) : ''}</button>` : '<span class="etiq">indisponible</span>'}</div>`;
  };
  const f = feuille(`<h3>Réglages</h3><p class="sous-titre">Les moteurs ci-dessous s’installent sur ton ordinateur. Les IA et services en ligne utilisent les comptes que tu as choisis.</p>
    <div class="moteur">${logo('claude', 30)}<div class="desc"><b>Connexions</b><small>Ton IA (Claude, Codex ou Gemini), ElevenLabs, Google Drive, Treg pour publier, Blender, les mises à jour.</small></div><button class="btn bleu petit" data-connexions>Ouvrir</button></div>
    <div class="moteur"><div class="rond" style="background:#64d2ff22;color:#64d2ff">${ic('mallette')}</div><div class="desc"><b>Mes espaces</b><small>Moi, chacun de tes clients, et « Personne » : leur métier, leur kit de marque, leur carnet, leurs séries. Un montage pour un client ne reprend jamais ton style à toi.</small></div><button class="btn bleu petit" data-espaces>Ouvrir</button></div>
    <div class="moteur"><div class="rond" style="background:#bf5af222;color:#bf5af2">${ic('texte')}</div><div class="desc"><b>Carnet du monteur</b><small>Ce que ton IA a appris d’un montage à l’autre, pour toi et pour chaque client : les rushes, les goûts, les pièges. Elle relit celui du projet.</small></div><button class="btn bleu petit" data-carnet>Ouvrir</button></div>
    ${mo.outils ? ligne('outils', 'reglages', '#98baff', 'Outils d’image de l’IA — Python') : ''}
    ${ligne('whisper', 'texte', '#0a84ff', 'Texte mot à mot — Whisper')}
    ${ligne('voix', 'voix', '#30d158', 'Séparer la voix — Demucs')}
    ${SRV.systeme === 'mac' || mo.vision?.ok || mo.vision?.installable ? ligne('vision', 'cadre', '#ff9f0a', `Recadrage qui suit les visages — ${SRV.systeme === 'mac' ? 'Apple Vision' : 'Vision PC'}`) : ''}
    ${SRV.systeme === 'mac' || mo.detourage?.ok || mo.detourage?.installable ? ligne('detourage', 'titre', '#64d2ff', `Titre derrière la personne — ${SRV.systeme === 'mac' ? 'Apple Vision' : 'Vision PC'}`) : ''}
    ${mo.alignement ? ligne('alignement', 'ciseaux', '#5e5ce6', 'Coupes au mot près, caméra qui suit la parole') : ''}
    ${mo.reperer ? ligne('reperer', 'loupe', '#30b0c7', 'Repérer dans les rushes — Qwen3-VL, PE-AV, BGE-M3, Nemotron') : ''}
    ${ligne('rendu', 'rendu', '#ff453a', 'Fabriquer la vidéo — Remotion, animation et 3D')}
    ${ligne('blender', 'cube', '#ff9f0a', '3D réaliste — Blender')}
    ${P ? `<h3 style="font-size:15px;margin:18px 0 10px">Dossier de montage</h3>
    <div class="deux"><label class="champ"><span>Marge autour des plans (s)</span><input type="number" min="0" max="5" step="0.1" data-export="poignees_s" value="${esc(P.export.poignees_s)}"></label>
    <div class="champ"><span>Contenu</span><label class="rangee" style="gap:7px"><input type="checkbox" data-export="kit_remotion"${P.export.kit_remotion !== false ? ' checked' : ''}> Kit de départ Remotion</label><label class="rangee" style="gap:7px"><input type="checkbox" data-export="rushes_complets"${P.export.rushes_complets ? ' checked' : ''}> Rushes complets</label><label class="rangee" style="gap:7px"><input type="checkbox" data-export="zip"${P.export.zip ? ' checked' : ''}> Créer aussi un .zip</label></div></div>` : ''}
    <h3 style="font-size:15px;margin:18px 0 10px">Dérush et l’association</h3>
    <div class="moteur"><span class="don-b-logo"><img src="/marque/yabai.webp" alt="YABAÏ" draggable="false"></span><div class="desc"><b>Dérush est gratuit et open source</b><small>Il est fait avec l’association YABAÏ, par et pour des jeunes qui créent (licence GPL-3.0). Un don, un message, un bug : tout part d’ici.</small></div><span class="reglages-asso"><button class="btn claude petit" data-asso="soutenir">${ic('coeur', 'plein')}Soutenir</button><button class="btn petit" data-asso="contact">Nous écrire</button><button class="btn petit" data-asso="bug">Signaler un bug</button></span></div>
    <div class="pied"><span class="dim" style="font-size:12px">Dérush ${esc(SRV.version ?? '')}</span><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`);
  f.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.export && P) { P.export[t.dataset.export] = t.type === 'checkbox' ? t.checked : Number(t.value); sauver(); }
  });
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    if (e.target.closest('[data-connexions]')) return feuilleConnexions();
    if (e.target.closest('[data-carnet]')) return feuilleCarnet(ui.ecran === 'montage' ? (ui.espace?.id ?? 'moi') : 'moi');
    if (e.target.closest('[data-espaces]')) return ESP.feuilleEspaces();
    const asso = e.target.closest('[data-asso]')?.dataset.asso;
    if (asso) return ASSO[asso]?.();
    const inst = e.target.closest('[data-installer]')?.dataset.installer;
    if (inst) {
      // Blender s'installe comme dans Connexions (winget, Homebrew, Flatpak), pas comme un moteur de Dérush
      try { await (inst === 'blender' ? api('POST', '/api/connexions/blender/installer', {}) : api('POST', '/api/moteurs/installer', {nom: inst})); note('Installation lancée : suis-la en haut de la fenêtre.'); fermerFeuille(); suivreFile(); } catch (err) { note(err.message, true); }
    }
  });
}
/**
 * Le carnet du monteur d'un espace : les leçons que l'IA a notées d'un montage à l'autre (et les mots de la personne
 * sur ses vidéos) ; chacune s'efface d'un clic. Sans argument : celui de « Moi ». En tête, on passe d'un espace à l'autre.
 */
async function feuilleCarnet(espaceId = 'moi') {
  const esp = await listeEspaces();
  const espaces = (esp?.espaces ?? [{id: 'moi', nom: 'Moi', type: 'moi'}]).filter((x) => x.type !== 'neutre');
  let id = espaceId || 'moi';
  let lecons = [];
  const charger = async () => {
    lecons = [];
    if (id === 'neutre') return;
    ({lecons} = await api('GET', `/api/espaces/${encodeURIComponent(id)}/carnet`));
  };
  try { await charger(); } catch (err) { return note(err.message, true); }
  const date = (q) => { try { return new Date(q).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}); } catch { return ''; } };
  const lEspace = () => espaceDe(esp?.espaces, id);
  const sous = () => {
    const x = lEspace();
    if (x.type === 'neutre') return '« Personne » n’a pas de carnet : rien n’y est appris, et rien de toi n’est donné à ton IA.';
    if (x.type === 'client') return `Ce que ton IA a appris en montant pour ${x.nom}. Il ne sert qu’à ses projets : jamais aux tiens, ni à ceux d’un autre client. Efface ce qui ne va pas.`;
    return 'Ce que ton IA a appris de tes montages : tes rushes, tes goûts, les pièges. Il ne sert qu’à tes projets à toi. Il reste sur ton ordinateur ; efface ce qui ne te va pas.';
  };
  const corps = () => {
    const x = lEspace();
    if (x.type === 'neutre') return `<div class="carnet-vide">${ill('bobine')}<p class="dim">Choisis un espace en haut pour lire son carnet.</p></div>`;
    const coupe = x.apprendre === false || x.apprend === false ? `<p class="carnet-coupe">${ic('attention')}<span>${esc(x.type === 'client' ? x.nom : 'Ton espace')} n’apprend plus rien pour l’instant (réglable dans Mes espaces). Ce carnet reste lu par ton IA.</span></p>` : '';
    return coupe + (lecons.length
      ? `<div class="carnet-liste">${lecons.map((l) => `<div class="carnet-lecon"><div class="espace"><span>${esc(l.texte)}</span><small>${esc([date(l.quand), l.projet, l.source === 'note' ? 'ton mot' : l.ia ? nomIA(l.ia) : null].filter(Boolean).join(' · '))}</small></div><button class="btn petit" data-oublier="${esc(l.id)}" title="Oublier cette leçon">${ic('poubelle')}</button></div>`).join('')}</div>`
      : `<div class="carnet-vide">${ill('bobine')}<p class="dim">${x.type === 'client' ? `Le carnet de ${esc(x.nom)} est vide. À la fin d’un montage pour ${esc(x.nom)}, ton IA y note ce qu’elle a appris ; tes mots sur ses vidéos y arrivent aussi.` : 'Le carnet est vide. À la fin d’un montage, ton IA y note ce qu’elle a appris (tes rushes, tes goûts, les pièges des outils) ; elle le relira au projet suivant.'}</p></div>`);
  };
  const choixEspaces = () => (espaces.length > 1 ? `<div class="segmente carnet-espaces">${espaces.map((x) => `<button data-carnet-espace="${esc(x.id)}"${x.id === id ? ' class="actif"' : ''} style="--c:${esc(couleurEspace(x))}"><i></i>${esc(x.nom)}</button>`).join('')}</div>` : '');
  const f = feuille(`<h3>Carnet du monteur</h3>${choixEspaces()}<p class="sous-titre" data-sous>${esc(sous())}</p>
    <div data-corps>${corps()}</div>
    <div class="pied"><button class="btn${lecons.length ? '' : ' cache'}" data-vider>Tout effacer</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`);
  const redessiner = () => {
    $$('[data-carnet-espace]', f).forEach((b) => b.classList.toggle('actif', b.dataset.carnetEspace === id));
    $('[data-sous]', f).textContent = sous();
    $('[data-corps]', f).innerHTML = corps();
    $('[data-vider]', f).classList.toggle('cache', !lecons.length);
  };
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const autre = e.target.closest('[data-carnet-espace]')?.dataset.carnetEspace;
    if (autre && autre !== id) {
      id = autre;
      try { await charger(); } catch (err) { note(err.message, true); }
      return redessiner();
    }
    const lecon = e.target.closest('[data-oublier]')?.dataset.oublier;
    const vider = e.target.closest('[data-vider]');
    if (!lecon && !vider) return;
    const base = `/api/espaces/${encodeURIComponent(id)}/carnet`;
    try {
      if (lecon) { await api('DELETE', `${base}/${encodeURIComponent(lecon)}`); lecons = lecons.filter((l) => l.id !== lecon); }
      else {
        if (!confirm(`Effacer tout le carnet${lEspace().type === 'client' ? ` de ${lEspace().nom}` : ''} ? Ton IA oubliera ces ${lecons.length} leçon${lecons.length > 1 ? 's' : ''}.`)) return;
        await api('DELETE', base);
        lecons = [];
      }
      redessiner();
      rechargerEspaces();
    } catch (err) { note(err.message, true); }
  });
}
/** Après « Brancher » : on attend que la personne ait autorisé Dérush dans son navigateur. */
function suivreBranchement(essais = 0) {
  setTimeout(async () => {
    if (ui.remplacee) return;
    try {
      const mo = await api('GET', '/api/moteurs');
      SRV.moteurs = mo;
      if (mo.sons?.ok) { note('ElevenLabs est branché : ton IA peut créer musiques, bruitages et voix.', false, true); return chargerClaude(); }
      if (!mo.sons?.attente) return note(mo.sons?.pourquoi ?? 'Le branchement n’a pas abouti.', true);
    } catch { /* on réessaie */ }
    if (essais < 300) suivreBranchement(essais + 1);
  }, 3000);
}

function verificationsEnvoi() {
  const v = [];
  if (!P.montage.length) v.push({ok: true, t: 'Aucune découpe : l’IA reçoit tes rushes entiers', d: 'Elle choisira elle-même les passages à garder.'});
  const briefRempli = Object.values(P.brief).some((x) => x?.trim());
  v.push(briefRempli ? {ok: true, t: 'Brief rédigé'} : {ok: false, t: 'Le brief est vide', d: 'L’IA ne saura pas ce que tu veux : histoire, public, ton…', action: 'brief', bouton: 'Écrire le brief'});
  const sansTexte = [...new Set([...P.montage, ...P.superpositions].filter((it) => it.media).map((it) => it.media))].map(media).filter((m) => m?.audio && !m.transcription);
  v.push(sansTexte.length ? {ok: false, t: `${sansTexte.length} rush${sansTexte.length > 1 ? 'es' : ''} sans texte`, d: `${sansTexte.map((m) => m.nom).join(', ')} : pas de sous-titres pour ces plans.`, action: 'transcrire', bouton: SRV.moteurs?.whisper?.ok ? 'Transcrire' : null} : {ok: true, t: 'Tous les plans ont leur texte'});
  const sansConsigne = P.montage.filter((it) => it.type === 'bloc' && !it.consigne?.trim());
  v.push(sansConsigne.length ? {ok: false, t: `${sansConsigne.length} case${sansConsigne.length > 1 ? 's' : ''} sans consigne`, d: `${sansConsigne.map((b) => b.id).join(', ')} : l’IA devra deviner leur contenu.`} : {ok: true, t: 'Chaque case à créer a sa consigne'});
  return v;
}
function feuilleEnvoyer() {
  if (!P.medias.length) return note('Importe d’abord au moins une vidéo, un son ou une photo.', true);
  const v = verificationsEnvoi();
  const f = feuille(`<h3>Pack pour une autre IA</h3><p class="sous-titre">Un dossier complet, précis à l’image près, à donner à l’IA de ton choix : plans, texte, timecodes, consignes, storyboard et kit Remotion. Pour Claude, « Demander à Claude » s’en charge tout seul.</p>
    <div class="verifs">${v.map((x) => `<div class="verif ${x.ok ? 'ok' : 'attention'}">${ic(x.ok ? 'ok' : 'attention')}<div class="espace">${esc(x.t)}${x.d ? `<small>${esc(x.d)}</small>` : ''}</div>${x.bouton ? `<button class="btn petit" data-verif="${x.action}">${esc(x.bouton)}</button>` : ''}</div>`).join('')}</div>
    <p class="dim" style="font-size:12px">${FORMATS[P.sortie.preset]?.ratio} · ${F()} i/s · ${tc(seq.duree, F())} · ${P.montage.filter((i) => i.type === 'plan').length} plans · ${P.montage.filter((i) => i.type === 'bloc').length} cases · ${P.superpositions.length} par-dessus · ${P.indications.length} indications</p>
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-go>${ic('ia')}Préparer le pack</button></div>`);
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const a = e.target.closest('[data-verif]')?.dataset.verif;
    if (a === 'brief') return feuilleBrief();
    if (a === 'transcrire') {
      const ids = [...new Set([...P.montage, ...P.superpositions].filter((it) => it.media).map((it) => it.media))].filter((id) => media(id)?.audio && !media(id).transcription);
      for (const id of ids) await api('POST', `/api/medias/${id}/transcrire`, {moteur: 'whisper'}).catch((err) => note(err.message, true));
      note('Transcriptions lancées. Envoie le pack quand elles sont finies.');
      fermerFeuille();
      return suivreFile();
    }
    if (e.target.closest('[data-go]')) {
      await sauver(true);
      try {
        const {tache} = await api('POST', '/api/exporter');
        ui.exportTache = tache;
        feuille(`<h3>Préparation du pack…</h3><p class="sous-titre">Découpe des plans à l’image près, vignettes, storyboard, sous-titres, kit Remotion.</p><div class="jauge"><i id="jauge-export" style="width:2%"></i></div><p class="dim" id="etat-export" style="margin-top:10px">En attente…</p>`);
        suivreFile();
      } catch (err) { note(err.message, true); }
    }
  });
}
function afficherExport(t) {
  ui.exportTache = null;
  if (t.etat === 'erreur') {
    feuille(`<h3>Le pack n’a pas pu être préparé</h3><p class="resultat">${esc(t.erreur)}</p><div class="pied"><button class="btn principal" data-fermer>OK</button></div>`).querySelector('[data-fermer]').onclick = fermerFeuille;
    return;
  }
  const r = t.resultat;
  const message = `Voici un pack de montage Dérush : « ${r.dossier} ». Lis LISEZMOI-IA.md puis montage.json et regarde le storyboard. Pars du kit remotion/ s’il est là. Propose-moi ton plan pour la vidéo finale (structure, transitions, motion design, sous-titres, musique) avant de la produire.`;
  const f = feuille(`<h3>${ic('ok')} Pack prêt</h3><p class="sous-titre">${r.plans} plans · ${r.cases_a_creer} cases à créer · ${r.par_dessus} par-dessus · ${r.indications} indications · ${r.mots_dits} mots · ${esc(r.taille_lisible)}${r.kit ? ' · kit Remotion' : ''}</p>
    <div class="resultat">${esc(r.dossier)}</div>
    ${r.avertissements?.length ? `<div class="verifs" style="margin-top:12px">${r.avertissements.map((a) => `<div class="verif attention">${ic('attention')}<div class="espace" style="font-size:12px">${esc(a)}</div></div>`).join('')}</div>` : ''}
    <p style="margin:16px 0 8px">Pour finir la vidéo avec une IA : ouvre ce dossier dans Claude Code, Codex ou Gemini (ou donne-lui son chemin) et envoie ce message.</p>
    <textarea class="message-ia" readonly>${esc(message)}</textarea>
    <div class="pied"><button class="btn" data-finder>${ic('finder')}Afficher dans le dossier</button><span class="espace"></span><button class="btn" data-copier>Copier le message</button><button class="btn principal" data-fermer>OK</button></div>`);
  f.querySelector('[data-fermer]').onclick = fermerFeuille;
  f.querySelector('[data-copier]').onclick = async () => { await copierTexte(message); note('Message copié : colle-le dans ton IA.'); };
  f.querySelector('[data-finder]').onclick = () => api('POST', '/api/ouvrir', {chemin: r.dossier}).catch((e) => note(e.message, true));
}

// ——— Retours de l'IA ———
async function chargerRetours() {
  if (!P) return;
  try {
    ui.retours = (await api('GET', '/api/retours')).retours;
  } catch { ui.retours = []; }
  const n = ui.retours.filter((r) => r.etat === 'nouveau').length;
  const b = $('#nb-retours');
  b.textContent = n;
  b.classList.toggle('cache', !n);
  const rappel = $('#rappel-retours');
  rappel.textContent = n;
  rappel.setAttribute('aria-label', n > 1 ? `${n} nouveaux retours` : 'Un nouveau retour');
  rappel.classList.toggle('cache', !n);
}
function decrireRetour(r) {
  const cible = r.cible ? ` ${r.cible}` : '';
  const it = r.cible ? (item(r.cible) ?? dessus(r.cible)) : null;
  const m = it?.media ? media(it.media) : null;
  switch (r.type) {
    case 'rogner': return `Recouper${cible} : ${m ? `${tc(r.entree_s ?? it.entree, fpsSrc(m))} → ${tc(r.sortie_s ?? it.sortie, fpsSrc(m))}` : `${r.entree_s} → ${r.sortie_s} s`}`;
    case 'deplacer': return `Déplacer${cible} en position ${Number(r.position) + 1}`;
    case 'supprimer': return `Retirer${cible} du montage`;
    case 'consigne': return `Nouvelle consigne pour${cible} : « ${r.consigne} »`;
    case 'indication': return `Ajouter une indication (${GENRES_INDICATION[r.genre] ?? 'note'}) de ${tc(r.debut_s, F())} à ${tc(r.fin_s, F())} : « ${r.consigne} »`;
    case 'effet': return `Ajouter l’effet « ${CATALOGUE[r.modele]?.nom ?? r.modele} »${r.reglages?.texte ? ` (${r.reglages.texte})` : ''} de ${tc(Number(r.debut_s) || 0, F())} à ${tc(Number(r.fin_s) || 0, F())}`;
    case 'style': return `Changer le style : ${Object.entries(r.style ?? {}).flatMap(([k, v]) => (v && typeof v === 'object' ? Object.entries(v).map(([k2, v2]) => `${k} ${k2} = ${v2}`) : [`${k} = ${v}`])).join(', ').replace(/_/g, ' ')}`;
    case 'question': return `Question${cible ? ` sur${cible}` : ''} : ${r.texte}`;
    default: return r.texte ?? '';
  }
}
function appliquerRetour(r, reponse) {
  const it = r.cible ? item(r.cible) : null;
  const sp = r.cible ? dessus(r.cible) : null;
  switch (r.type) {
    case 'rogner': {
      const x = it ?? sp;
      if (!x?.media) throw new Error(`${r.cible} introuvable.`);
      const m = media(x.media);
      const f = fpsSrc(m);
      const a = surGrille(borner(Number(r.entree_s ?? x.entree), 0, m.duree), f);
      const b = surGrille(borner(Number(r.sortie_s ?? x.sortie), 0, m.duree), f);
      if (!(b > a)) throw new Error('Temps proposés invalides.');
      modifier(() => { x.entree = a; x.sortie = b; });
      break;
    }
    case 'deplacer': {
      const k0 = P.montage.findIndex((x) => x.id === r.cible);
      if (k0 < 0) throw new Error(`${r.cible} introuvable.`);
      modifier(() => { const [x] = P.montage.splice(k0, 1); P.montage.splice(borner(Number(r.position) || 0, 0, P.montage.length), 0, x); });
      break;
    }
    case 'supprimer':
      if (!it && !sp) throw new Error(`${r.cible} introuvable.`);
      modifier(() => { P.montage = P.montage.filter((x) => x.id !== r.cible); P.superpositions = P.superpositions.filter((x) => x.id !== r.cible); });
      break;
    case 'consigne':
      if (!it) throw new Error(`${r.cible} introuvable.`);
      modifier(() => { if (it.type === 'bloc') it.consigne = String(r.consigne ?? ''); else it.notes = [it.notes, String(r.consigne ?? '')].filter(Boolean).join('\n'); });
      break;
    case 'indication':
      modifier(() => {
        const debut = surGrille(Math.max(0, Number(r.debut_s) || 0), F());
        P.indications.push({id: nouvelId(P, 'I'), genre: GENRES_INDICATION[r.genre] ? r.genre : 'note', debut, fin: Math.max(debut + 1 / F(), surGrille(Number(r.fin_s) || debut + 2, F())), consigne: String(r.consigne ?? '')});
      });
      break;
    case 'effet': {
      if (!CATALOGUE[r.modele]) throw new Error(`Effet inconnu : ${r.modele}.`);
      modifier(() => {
        const debut = surGrille(Math.max(0, Number(r.debut_s) || 0), F());
        const e = {id: nouvelId(P, 'I'), genre: 'note', debut, fin: Math.max(debut + 1 / F(), surGrille(Number(r.fin_s) || debut + 2, F())), consigne: '', modele: r.modele, reglages: {...(r.reglages ?? {})}};
        ancrer(e);
        P.indications.push(e);
      });
      break;
    }
    case 'style': {
      // le serveur ne garde que des valeurs connues ; une couleur reste en plus une vraie couleur (elle s'écrit dans l'aperçu)
      const st = {...(r.style ?? {})};
      if (st.accent !== undefined && !/^#[0-9a-f]{6}$/i.test(String(st.accent))) delete st.accent;
      modifier(() => { P.style = {...styleDuProjet(), ...st, sous_titres: {...styleDuProjet().sous_titres, ...(st.sous_titres ?? {})}}; });
      break;
    }
    case 'question':
      if (reponse?.trim()) {
        modifier(() => {
          const ligne = `Réponse à l’IA (« ${r.texte} ») : ${reponse.trim()}`;
          if (it) it[it.type === 'bloc' ? 'consigne' : 'notes'] = [it.type === 'bloc' ? it.consigne : it.notes, ligne].filter(Boolean).join('\n');
          else P.brief.references = [P.brief.references, ligne].filter(Boolean).join('\n');
        });
      }
      break;
    default:
  }
}
async function feuilleRetours() {
  await chargerRetours();
  const R = ui.retours;
  const f = feuille(`<h3>Retours de l’IA</h3><p class="sous-titre">Quand l’IA veut changer ta découpe, elle l’écrit dans <code>retours-ia.json</code>, dans le pack. Tu décides d’un clic.</p>
    ${R.length ? R.map((r) => `<div class="retour${r.type === 'question' ? ' question' : ''}${r.etat !== 'nouveau' ? ' fait' : ''}" data-cle="${esc(r.cle)}">
      <b>${esc(decrireRetour(r))}</b>${r.pourquoi ? `<div class="pourquoi">${esc(r.pourquoi)}</div>` : ''}
      <div class="rangee" style="margin-top:8px">${r.etat === 'nouveau'
        ? (r.type === 'question' ? `<input class="entree" placeholder="Ta réponse (ajoutée aux notes)" style="flex:1" data-reponse><button class="btn petit bleu" data-ap>Répondre</button>` : r.type === 'note' ? '<button class="btn petit" data-ap>Lu</button>' : '<button class="btn petit bleu" data-ap>Appliquer</button>') + '<button class="btn petit" data-ig>Ignorer</button>'
        : `<span class="dim" style="font-size:12px">${r.etat === 'applique' ? 'Appliqué' : 'Ignoré'} · ${esc(r.auteur)}, ${esc(ilYa(r.date))}</span>`}</div></div>`).join('') : `<div class="aide-vide">${ic('bulle')}<br>Aucun retour pour l’instant.<br><span style="font-size:12px">Ils apparaîtront ici dès que l’IA aura écrit dans un pack.</span></div>`}
    <div class="pied"><button class="btn principal" data-fermer>OK</button></div>`, true);
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const bloc = e.target.closest('.retour');
    if (!bloc) return;
    const r = R.find((x) => x.cle === bloc.dataset.cle);
    try {
      if (e.target.closest('[data-ap]')) {
        appliquerRetour(r, bloc.querySelector('[data-reponse]')?.value);
        await api('POST', '/api/retours/marquer', {cle: r.cle, etat: 'applique'});
        note('Appliqué (annulable avec ⌘Z).');
      } else if (e.target.closest('[data-ig]')) {
        await api('POST', '/api/retours/marquer', {cle: r.cle, etat: 'ignore'});
      } else return;
      feuilleRetours();
    } catch (err) { note(err.message, true); }
  });
}

function feuilleAide() {
  const l = [
    [SRV.systeme==='mac'?'⌘ K':'Ctrl K','Retrouver une parole, un fichier, une vidéo ou un outil dans le projet'],
    ['Glisser des fichiers sur la fenêtre', 'Importer (les fichiers restent à leur place, même très lourds) ; sur la timeline, ils se posent là'],
    ['Bouton « Enregistrer »', 'Ta voix sur ton montage (une voix off), ou toi devant ta webcam (un podcast) : tout reste sur ton ordinateur'],
    ['Glisser une vignette', 'La poser dans la timeline (en bas : le montage ; plus haut : par-dessus)'],
    ['+ sur une vignette', 'L’ajouter au montage, à la tête de lecture'],
    ['Espace', 'Lecture / pause'],
    ['F', 'Agrandir ou réduire le lecteur'],
    ['S · ⌘B', 'Couper le plan à la tête de lecture (ou la voix off, si c’est elle qui est sélectionnée)'],
    ['C · V', 'Mode ciseaux (un clic coupe le plan à cet endroit) · retour à la sélection'],
    ['Q · W', 'Enlever le début · la fin du plan jusqu’à la tête de lecture'],
    ['⌫', 'Supprimer la sélection (ou, dans le texte du montage, les mots choisis)'],
    ['⇧ ou ⌘ + clic · ⌘A', 'Sélectionner plusieurs plans · tous'],
    ['⌘C · ⌘X · ⌘V · ⌘D', 'Copier · couper · coller à la tête de lecture · dupliquer'],
    ['⌘Z · ⇧⌘Z', 'Annuler / rétablir'],
    ['Bords d’un plan', 'Raccourcir ou rallonger (l’aimant colle à la tête de lecture ; ⌘ pour s’en passer)'],
    ['Glisser un plan', 'Changer l’ordre'],
    ['B · N', 'Case à créer · note pour l’IA, à la tête de lecture'],
    ['⌘K', 'Écrire à l’IA'],
    ['⌘↵', 'Dans la conversation avec l’IA : envoyer la demande'],
    ['Texte du montage', 'Glisser sur des mots puis ⌫ : ils sortent du montage'],
    ['Texte d’un média', 'Glisser sur des phrases puis « Ajouter au montage »'],
    ['Glisser sous l’aperçu', 'Ne garder qu’un passage d’un média ; E · ⇧E l’ajoute au montage · par-dessus'],
    ['← · →', 'Image précédente / suivante (⇧ : une seconde)'],
    ['↑ · ↓ · [ · ]', 'Plan précédent / suivant'],
    ['Début · Fin', 'Aller au début · à la fin du montage'],
    ['+ · − · 0', 'Zoom de la timeline, tout voir (⌘ + molette aussi)'],
    ['Échap', 'Quitter les ciseaux, revenir au montage, désélectionner'],
  ];
  feuille(`<h3>Raccourcis</h3><table class="aide-tableau">${l.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table><div class="pied"><button class="btn" data-tuto>${ic('lire', 'plein')}Revoir le tutoriel</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`).addEventListener('click', (e) => {
    if (e.target.closest('[data-fermer]')) fermerFeuille();
    if (e.target.closest('[data-tuto]')) { fermerFeuille(); tutoriel(); }
  });
}

// =====================================================================
// Commandes et clavier
// =====================================================================
function pas(n) {
  if (ui.mode === 'rush') {
    const m = media(ui.src.id);
    if (!m) return;
    vRush.pause();
    seekRush(surGrille(vRush.currentTime, fpsSrc(m)) + (n ?? 1 / fpsSrc(m)));
  } else {
    progPause();
    progPositionner(surGrille(prog.t, F()) + (n ?? 1 / F()));
  }
}
function lire() {
  if (ui.vue === 'direct') { montrerVue('montage'); return progLire(); }
  if (ui.vue === 'claude') {
    const v = $('#v-claude');
    if (v.paused) v.play().catch(() => {}); else v.pause();
    return;
  }
  if (ui.mode === 'rush') {
    if (!ui.src.id) return;
    if (vRush.paused) vRush.play().catch(() => {}); else vRush.pause();
  } else if (prog.lecture) progPause(); else progLire();
}
const ACTIONS = {
  derusher: preparerCoupe,
  longue: () => realisation('longue'),
  'studio-voix': () => VO.clic('vo-studio'),
  lire,
  debut: () => (ui.mode === 'rush' ? (vRush.pause(), seekRush(0)) : (progPause(), progPositionner(0))),
  prec: () => sautElement(-1),
  suiv: () => sautElement(1),
  'img-': () => pas(ui.mode === 'rush' ? -1 / fpsSrc(media(ui.src.id) ?? {}) : -1 / F()),
  'img+': () => pas(null),
  in: marquerEntree,
  out: marquerSortie,
  ajouter: ajouterSelection,
  dessus: ajouterDessus,
  case: () => ajouterCase(),
  indication: () => ajouterIndication(),
  effets: () => choisirPanneau('effets'),
  'sous-titres': basculerSousTitres,
  claude: () => montrerClaude(true),
  couper: () => couper(),
  lame: () => definirOutil(ui.outil === 'lame' ? 'selection' : 'lame'),
  supprimer,
  dupliquer,
  'rogner-debut': () => rognerATete('debut'),
  'rogner-fin': () => rognerATete('fin'),
  annuler: () => annuler(1),
  refaire: () => annuler(-1),
  tout: toutVoir,
  'tl-suivi': () => changerVueTimeline('suivi'),
  'tl-precis': () => changerVueTimeline('precis'),
  'zoom-': () => zoomer(Number($('#zoom').value) - 10),
  'zoom+': () => zoomer(Number($('#zoom').value) + 10),
  importer: feuilleImporter,
  'carnets-vlogs': () => afficherCarnetsVlogs(),
  'disque-local': async () => {
    const {ouvrirDisque} = await import('./perception.js');
    const origine = ui.cleProjet, video = P?.sequence, temps = prog.t;
    async function mediaDe(r) {
      if (!P || origine !== ui.cleProjet || video !== P.sequence) throw new Error('Ouvre le projet et la vidéo dans lesquels poser ce passage.');
      let m = P.medias.find((x) => x.chemin === r.chemin);
      if (!m) {
        const aj = await api('POST', '/api/medias', {chemins: [r.chemin]});
        if (aj.erreurs?.length) throw new Error(aj.erreurs[0]);
        await rafraichirMedias();
        if (!P || ui.cleProjet !== origine || P.sequence !== video) throw new Error('La vidéo ouverte a changé.');
        m = P.medias.find((x) => x.chemin === r.chemin || x.id === aj.ajoutes?.[0]);
      }
      if (!m || !(r.a > r.de)) throw new Error('Ce passage est indisponible.');
      return m;
    }
    return ouvrirDisque({api, feuille, fermerFeuille, feuilleParcourir, importerChemins, esc, note,
      ecouterPassage: async (r) => { const m = await mediaDe(r); chargerRush(m.id, r.de, r.a, false); },
      poserPassage: async (r, dessus) => { const m = await mediaDe(r); const geste = await PORTE.jouer(dessus ? 'poser_par_dessus' : 'ajouter_plan',
        {media: m.id, entree: r.de, duree: r.a - r.de, debut: temps, temps}, 'Montage'); note(geste.texte); }});
  },
  drive: () => DR.ouvrir(),
  enregistrer: () => ENR.ouvrir(),
  'fermer-apercu': fermerApercu,
  'effacer-choix': effacerChoix,
  extraire: extraireLePassage,
  higgsfield: () => ouvrirEffetsHiggsfield({rush:ui.src.id}),
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a && ACTIONS[a]) ACTIONS[a]();
});
$('#b-biblio').addEventListener('click', async () => {
  // fermer le projet pendant un enregistrement (le menu Bibliothèque passe aussi par ici) : la prise n'aurait plus où aller
  if (ENR.actif()) return note('Un enregistrement est ouvert : arrête-le ou ferme-le d’abord.', true);
  arreterLecture();
  if (!await enregistrerAvantDeFermer()) return;
  await api('POST', '/api/projets/fermer').catch(() => {});
  P = null;
  VO.oublier();
  afficherBibliotheque();
});
$('#b-format').addEventListener('click', feuilleBrief);
$('#b-espace').addEventListener('click', () => changerEspaceProjet());
$('#b-tableau').addEventListener('click', () => TB.ouvrir({espace: ui.espace?.id ?? P?.espace ?? null}));
$('#b-exporter').addEventListener('click', () => feuilleExporter());
async function atelierDeMontage(premier='Storyboard'){
  if(!P) return;
  let avis='';
  if(!await sauver(true)){
    // les outils de l'atelier lisent le montage enregistré : sans lui, ils parleraient d'une autre version
    if(!nonEnregistre?.protection) return note(`L’atelier attend que le montage soit enregistré. ${nonEnregistre?.message ?? ''}`.trim(), true);
    // sauf si c'est un passage protégé qui refuse l'enregistrement : il se libère justement ici
    premier='Protections';
    avis='Ce montage n’est pas enregistré : il change un passage protégé. Libère ce passage ici, ou ferme l’atelier et annule tes dernières retouches.';
  }
  const {ouvrirAtelier}=await import('./atelier-editorial.js');
  await ouvrirAtelier({api,feuille,fermerFeuille,esc,premier,avis,projet:()=>P,porte:PORTE,temps:()=>prog.t,selection:()=>ui.sel?.id,urlVideo,urlMedia,aller:progPositionner,note,styleVignette,
    viser:(v)=>{if(!v)return;progPause();progPositionner(v.temps);selectionner({type:v.type,id:v.id});rendreTimeline();rendreInspecteur();}});
}
// La fenêtre et la porte MCP passent par les mêmes contrôles et la même sauvegarde.
async function changerSequencePreparee(route, args) {
  if (envoiDemande) throw new Error('Une demande part vers le monteur. Réessaie dans un instant.');
  if (ENR.actif() || SQ.occupe()) throw new Error('Termine la prise ou le changement de vidéo en cours.');
  const cle = ui.cleProjet, video = P?.sequence;
  if (!await sauver(true)) throw new Error(`La séquence ouverte doit être enregistrée. ${nonEnregistre?.message ?? ''}`.trim());
  if (!P || cle !== ui.cleProjet || video !== P.sequence) throw new Error('Le projet ou la vidéo a changé.');
  const avant = avantGesteServeur();
  const r = await api('POST',route,args);
  if (!P || cle !== ui.cleProjet) throw new Error('Le projet ouvert a changé. Vérifie la liste de tes vidéos.');
  poserVideo(r.projet);
  if (r.projet) rendreHistorique(avant);
  return {donnees:{sequence:r.sequence,sequences:r.sequences,...(r.resultat?{resultat:r.resultat}:{})}};
}
async function preparerCoupe() {
  if (!P || feuilleOuverte()) return;
  const cle = ui.cleProjet, video = P.sequence;
  const actif = () => P && ui.cleProjet === cle && P.sequence === video;
  try {
    if (ENR.actif() || SQ.occupe()) return note('Termine la prise ou le changement de vidéo en cours.',true);
    if (!await sauver(true)) return note('Enregistre tes changements avant de dérusher.',true);
    if (!actif()) return;
    arreterLecture();
    const {ouvrirDerushage} = await import('./derushage.js');
    if (actif() && !feuilleOuverte()) await ouvrirDerushage({
      api,feuille,fermerFeuille,esc,ic,note,actif,cle,video,fps:F(),media,styleVignette,urlMedia,reglerSon,
      sousTitres:styleDuProjet().sous_titres.style!=='aucun',
      libererSon:el=>{AUDIO_PAGE.gains.get(el)?.disconnect(); AUDIO_PAGE.gains.delete(el);},
      selection:P.medias.filter(m => ui.selMedias.has(m.id) && estUnRush(m)).map(m => m.id),
      creer:choix => changerSequencePreparee('/api/sequences/premiere-coupe', choix),
      analyser:id => analyserMedias([id]),
      brouillon:texte => {
        montrerClaude(true);
        if (!$('#cl-texte') || $('#cl-texte').disabled) return false;
        completerBrouillon(texte);
        return true;
      },
    });
  } catch(e) {note(e.message,true);}
}
async function ouvrirCalendrier(cible={},options={}){
  const cle=ui.cleProjet,video=P?.sequence;
  const actif=()=>P&&ui.cleProjet===cle&&P.sequence===video;
  if(!actif()||cible.projet_attendu&&cible.projet_attendu!==cle)return note('Rouvre le calendrier dans le projet choisi.',true);
  try{
    if(!await sauver(true))throw Error('Enregistre tes changements avant d’ouvrir le calendrier.');
    const {ouvrirCalendrierPublication}=await import('./calendrier-publication.js');
    if(!actif()||feuilleOuverte())return;
    progPause();
    await ouvrirCalendrierPublication({api,esc,ic,feuille,fermerFeuille,feuilleOuverte,actif,note,urlVideo,
      lien:url=>NATIF?natif('ouvrir',{url}):window.open(url,'_blank','noopener'),
      apercu:(id,piece)=>'/calendrier-media?'+new URLSearchParams({j:JETON,p:cle,f:FENETRE,id,piece}),
      cible:{...cible,projet_attendu:cle,video_attendue:video},options,
      essais:()=>ouvrirReels(cible,'calendrier'),
      retour:()=>cible.video?PUB.ouvrir(cible.video,'partage'):null});
  }catch(e){note(e.message,true);}
}
$('#b-calendrier').addEventListener('click',()=>ouvrirCalendrier());
async function ouvrirReels(cible = {}, onglet = 'variante', legende = null) {
  const cle=ui.cleProjet, video=P?.sequence;
  const actif=()=>P && ui.cleProjet===cle && P.sequence===video;
  try {
    if (!actif() || (cible.projet_attendu && cle !== cible.projet_attendu)) throw Error('Rouvre le projet pour préparer cet essai.');
    if(!await sauver(true)) throw Error('Enregistre tes changements avant de préparer une variante.');
    const {ouvrirReelsEssai}=await import('./reels-essai.js');
    if (!actif() || feuilleOuverte()) return;
    progPause();
    await ouvrirReelsEssai({api,feuille,feuilleOuverte,fermerFeuille,esc,ic,note,actif,urlVideo,copierTexte,calendrier:ouvrirCalendrier,
      cible:{...cible,projet_attendu:cle,video_attendue:video},onglet,legende,
      creer:a=>changerSequencePreparee('/api/sequences/variante-reel',a),
      ouvrirLien:url=>NATIF?natif('ouvrir',{url}):window.open(url,'_blank','noopener'),
      brouillon:texte=>{montrerClaude(true);completerBrouillon(texte);},
      retour:()=>cible.video ? PUB.ouvrir(cible.video,onglet==='diffusion'?'partage':'analyse') : $('#b-impact').click(),
    });
  } catch(e) { note(e.message,true); }
}
$('#b-impact').addEventListener('click',async()=>{
  if(!P)return;
  const cle=ui.cleProjet, video=P.sequence;
  const actif=()=>P && ui.cleProjet===cle && P.sequence===video;
  try {
    if(!await sauver(true)) return note('Enregistre tes changements avant de relire ce montage.',true);
    if(!actif())return;
    progPause();
    const {ouvrirImpact}=await import('./impact.js');
    if(actif() && !feuilleOuverte()) await ouvrirImpact({
      api,feuille,feuilleOuverte,fermerFeuille,esc,ic,note,actif,nomMonteur,iaPrete,
      aller:t=>{if(ui.vue!=='montage')montrerVue('montage');definirMode('montage');progPositionner(t);montrerDansTimeline(t);},
      retention:()=>atelierDeMontage('Rétention'),urlVideo,reels:()=>ouvrirReels(),
      prise:(id,a,b)=>chargerRush(id,a,b),
      brouillon:texte=>{
        montrerClaude(true);
        if($('#cl-texte')?.disabled) return note('La conversation est indisponible. Réessaie quand elle sera prête.',true);
        completerBrouillon(texte);
      },
    });
  } catch(e) {note(e.message,true);}
});
$('#b-atelier-montage').addEventListener('click',()=>atelierDeMontage());
$('#b-claude').addEventListener('click', () => montrerClaude(true));
async function ouvrirRecherche() {
  if (!P || ui.ecran!=='montage' || ecranOuvert() || ENR.actif() || SQ.occupe()) return;
  const cle=ui.cleProjet, video=P.sequence;
  const actif=()=>P && ui.ecran==='montage' && cle===ui.cleProjet && video===P.sequence;
  try {
    const {rechercheProjet}=await import('./recherche-projet.js');
    if (!actif() || ecranOuvert())return;
    if ($('.grand-lecteur')) agrandirLecteur(false);
    fermerOutilsEditeur();
    arreterLecture();
    rechercheProjet({
      feuille,fermerFeuille,api,esc,ic,actif,note,medias:P.medias,videos:SQ.videos(),
      outil(id) {
        if (!actif())return;
        if (id.startsWith('realisation/'))return realisation(id.slice('realisation/'.length));
        if (id==='derusher')return preparerCoupe();
        if (id==='ia')return montrerClaude(true);
        if (['texte','habiller','creer','brief'].includes(id))return choisirPanneau(id==='brief'?'ia':id);
        const bouton=({atelier:'atelier-montage',voix:'studio-voix'})[id]||id;
        const cible=document.getElementById('b-'+bouton);
        if (!cible || cible.disabled) return note('Cet outil est indisponible pour le moment.',true);
        cible.click();
      },
      video:v=>{if(actif() && !v.ouverte)return SQ.activer(v.id);},
      extrait(id,t,fin) {
        const m=media(id);
        if(!actif() || !m)return;
        choisirPanneau('medias');
        if(t===null || m.type==='image') return chargerRush(m.id);
        const a=Math.max(0,(fin!=null?t:t-1)-.3);
        const z=Math.min(m.duree??t+3,(fin??t+2)+.4);
        chargerRush(m.id,a,z);
      },
    });
  } catch(e) {note(e.message,true);}
}
$('#b-recherche').addEventListener('click',ouvrirRecherche);
$('#b-zones').addEventListener('click', () => { ui.zones = !ui.zones; majZones(); });
$('#b-reglages').addEventListener('click', feuilleReglages);
$('#b-connexions').addEventListener('click', () => feuilleConnexions());
$('#b-retours').addEventListener('click', feuilleRetours);
$('#b-miniature').addEventListener('click', () => miniatures());
$('#b-aide').addEventListener('click', feuilleAide);
function appliquerModeDebutant(){
  const simple=prefs.lire('debutant','false')==='true';
  $('#ecran-montage').classList.toggle('debutant',simple);
  $('#b-debutant').setAttribute('aria-pressed',String(simple));
  $('#b-debutant span').textContent=simple?'Revenir à tous les outils':'Mode débutant';
}
function basculerDebutant(){
  const simple=!$('#ecran-montage').classList.contains('debutant');
  prefs.ecrire('debutant',simple);
  appliquerModeDebutant();
  if(simple)choisirPanneau('medias');
  appliquerDispo();reafficherDispo();
}
async function realisation(onglet,options={}){
  if(!P||ENR.actif()||SQ.occupe())return note('Termine la prise ou le changement de vidéo avant d’ouvrir Réalisation.',true);
  const c=ui.cleProjet, v=P.sequence;
  arreterLecture();
  try{
    if(!await sauver(true))throw Error('Enregistre cette vidéo avant de poursuivre.');
    const {ouvrirRealisation}=await import('./realisation.js');
    if(c!==ui.cleProjet||v!==P?.sequence)return;
    await ouvrirRealisation({api,esc,ic,projet:()=>P,cle:()=>ui.cleProjet,feuille,fermer:fermerFeuille,jeton:JETON,
      lecture:prog.t,duree:seq.duree,creation:()=>feuilleCreer(),urlMedia,styleVignette,note,
      changerVideo:args=>changerSequencePreparee('/api/realisation',args),actualiser:relireProjet,
      activerLongue:()=>{P.mode='longue';$('#vide').dataset.cle='';afficherVide();rendreClaude();},
      rafraichirMedias,poserExtrait:(media,dessus)=>poserMedia(media,dessus?{type:'dessus',t:prog.t}:null),
      brouillon:texte=>{montrerClaude(true);completerBrouillon(texte);},
      aller:action=>{
        if(action==='monteur')feuilleChoixIA();
        if(action==='medias'){choisirPanneau('medias');$('#medias-manquants [data-retrouver]')?.click();}
        if(action==='coupe')preparerCoupe();
        if(action==='reglages')feuilleReglages();
        if(action==='connexions')feuilleConnexions();
        if(action==='voix')VO.clic('vo-studio');
        if(action==='telephone')$('#b-telephone').click();
      }},onglet,options);
  }catch(e){note(e.message,true);}
}
$('#b-realisation').onclick=$('#b-real-rapide').onclick=()=>realisation();
$('#b-debutant').onclick=$('#b-precis').onclick=basculerDebutant;
$('#b-real-creer').onclick=()=>feuilleCreer();
const outilsEditeur = $('#outils-editeur');
function fermerOutilsEditeur(rendreFocus = false) {
  outilsEditeur.open = false;
  if (rendreFocus) $('summary', outilsEditeur).focus({preventScroll: true});
}
outilsEditeur.addEventListener('click', (e) => {
  if (e.target.closest('.outils-liste button')) fermerOutilsEditeur(true);
}, true);
outilsEditeur.addEventListener('focusout', (e) => {
  if (e.relatedTarget && !outilsEditeur.contains(e.relatedTarget)) fermerOutilsEditeur();
});
document.addEventListener('pointerdown', (e) => {
  if (outilsEditeur.open && !outilsEditeur.contains(e.target)) fermerOutilsEditeur();
  const menu = $('#biblio-menu[open]');
  if (menu && !menu.contains(e.target)) menu.open = false;
});
$('#ecran-biblio').addEventListener('focusout', (e) => {
  const menu = e.target.closest('#biblio-menu[open]');
  if (menu && e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
});
for (const ev of ['play', 'pause', 'seeked', 'loadedmetadata']) vRush.addEventListener(ev, () => { if (ui.mode === 'rush') majSourceUI(); });

// Le lecteur reste en place pour garder le temps, le son et les réglages des panneaux.
function agrandirLecteur(oui) {
  const b = $('#b-grand-lecteur');
  $('#ecran-montage').classList.toggle('grand-lecteur', oui);
  b.setAttribute('aria-pressed', String(oui));
  const texte = oui ? 'Réduire le lecteur' : 'Agrandir le lecteur';
  b.title = texte + ' (F)';
  b.setAttribute('aria-label', texte);
  if (oui) $('#ecran').focus({preventScroll: true});
  else if (document.activeElement === $('#ecran')) b.focus({preventScroll: true});
  dessinerBande();
  dessinerOndeGrande();
  majCadre();
  majScene();
}
$('#b-grand-lecteur').addEventListener('click', () => agrandirLecteur(!$('.grand-lecteur')));
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (ui.ecran !== 'montage') {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !ecranOuvert() && $('#recherche-projets')) {
      e.preventDefault();
      $('#recherche-projets').focus();
      return $('#recherche-projets').select();
    }
    if (e.key === 'Escape' && feuilleOuverte()) fermerFeuille();
    else if (e.key === 'Escape' && $('#biblio-menu[open]')) {
      const menu = $('#biblio-menu');
      menu.open = false;
      menu.querySelector('summary').focus();
    }
    return;
  }
  const champ = e.target.closest?.('input, textarea, select, [contenteditable]');
  if (e.key === 'Escape') {
    if (feuilleOuverte()) return fermerFeuille();
    if ($('.grand-lecteur')) return agrandirLecteur(false);
    if (outilsEditeur.open) { e.preventDefault(); return fermerOutilsEditeur(true); }
    if (champ) return e.target.blur();
    if (ui.outil === 'lame') return definirOutil('selection');
    if (ui.mode === 'rush') return fermerApercu();
    if (ui.motsChoisis) return effacerMotsChoisis();
    if (ui.zone === 'medias' && ui.selMedias.size) return viderSelMedias();
    return selectionner(null);
  }
  const cmd = e.metaKey || e.ctrlKey;
  if (cmd && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='k' && !ecranOuvert()) {
    e.preventDefault();
    if (!e.repeat) ouvrirRecherche();
    return;
  }
  if (cmd && e.key.toLowerCase() === 's') {
    e.preventDefault();
    // « Enregistré. » seulement si c'est vrai : un enregistrement refusé (passage protégé, disque) dit pourquoi
    sauver(true).then((ok) => note(ok ? 'Enregistré.' : `Non enregistré. ${nonEnregistre?.message ?? ''}`.trim(), !ok));
    return;
  }
  if (champ || ecranOuvert() || outilsEditeur.open) return;
  // La barre d’espace active le bouton atteint au clavier, même quand le lecteur est ouvert.
  if (e.key === ' ' && e.target.closest?.('button:focus-visible, summary')) return;
  if (!cmd && !e.altKey && e.key.toLowerCase() === 'f') {
    if (!e.repeat) agrandirLecteur(!$('.grand-lecteur'));
    return;
  }
  // En grand, seuls les raccourcis de lecture restent actifs.
  if ($('.grand-lecteur') && (cmd || ![' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key))) return;
  // les raccourcis habituels (CapCut, OpenReel)
  if (cmd) {
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); return annuler(e.shiftKey ? -1 : 1); }
    if (k === 'b') { e.preventDefault(); return couper(); }
    if (k === 'c') { e.preventDefault(); return copier(); }
    if (k === 'x') { e.preventDefault(); return copier(true); }
    if (k === 'v') { e.preventDefault(); return coller(); }
    if (k === 'd') { e.preventDefault(); return dupliquer(); }
    if (k === 'a') { e.preventDefault(); return ui.zone === 'medias' && ui.panneau !== 'texte' ? toutChoisirMedias() : toutSelectionner(); }
    if (k === '0' && e.altKey) { e.preventDefault(); return dispoOrigine(); }
    if (k === 'k') { e.preventDefault(); return montrerClaude(true); }
    return;
  }
  switch (e.key) {
    case ' ': e.preventDefault(); return lire();
    case 'ArrowLeft': e.preventDefault(); return pas(e.shiftKey ? -1 : (ui.mode === 'rush' ? -1 / fpsSrc(media(ui.src.id) ?? {}) : -1 / F()));
    case 'ArrowRight': e.preventDefault(); return pas(e.shiftKey ? 1 : null);
    case 'ArrowUp': case '[': e.preventDefault(); return sautElement(-1);
    case 'ArrowDown': case ']': e.preventDefault(); return sautElement(1);
    case 'Home': return ACTIONS.debut();
    case 'End': progPause(); if (ui.mode !== 'montage') definirMode('montage'); return progPositionner(seq.duree);
    // des mots choisis ne se coupent que s'ils sont à l'écran : sinon, ⌫ supprime la sélection, comme le bouton de la barre
    case 'Backspace': case 'Delete': e.preventDefault(); return ui.motsChoisis && ui.panneau === 'texte' && ui.texteVue === 'montage' ? couperMotsChoisis() : supprimer();
    case '+': case '=': return zoomer(Number($('#zoom').value) + 8);
    case '-': return zoomer(Number($('#zoom').value) - 8);
    case '0': return toutVoir();
    case '?': return feuilleAide();
    default:
  }
  switch (e.key.toLowerCase()) {
    case 'i': return marquerEntree();
    case 'o': return marquerSortie();
    case 'e': return e.shiftKey ? ajouterDessus() : ajouterSelection();
    case 'b': return ajouterCase();
    case 'n': return ajouterIndication();
    case 's': return couper();
    case 'q': return rognerATete('debut');
    case 'w': return rognerATete('fin');
    case 'c': return definirOutil('lame');
    case 'v': return definirOutil('selection');
    case 'd': return dupliquer();
    case 'x': return effacerChoix();
    case 'm': { const k = ajouterMarqueur(); selectionner({type: 'marqueur', id: k.id}); return note(`Marqueur posé à ${tc(k.t, F()).slice(3, 8)} : nomme-le à droite.`); }
    default:
  }
});

// ——— Un logiciel, pas une page web ———
// Pas de menu de navigateur, pas d'image ni de lien qu'on emporte en glissant, pas de zoom de la page : seuls les
// champs de texte et les réponses de l'IA se sélectionnent et se copient (le reste est réglé dans style.css).
const zoneDeTexte = (el) => !!el?.closest?.('input, textarea, select, [contenteditable], .selectionnable, .cl-texte-b');
document.addEventListener('contextmenu', (e) => { if (!zoneDeTexte(e.target)) e.preventDefault(); });
document.addEventListener('dragstart', (e) => { if (!e.target.closest?.('[draggable="true"]')) e.preventDefault(); });
window.addEventListener('wheel', (e) => { if (e.ctrlKey && !e.target.closest?.('#tl')) e.preventDefault(); }, {passive: false});
for (const geste of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(geste, (e) => e.preventDefault());
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault(); }, true);

// ——— Glisser-déposer depuis le Finder ———
// Les fichiers restent à leur place : Dérush les retrouve sur le disque (Spotlight), même s'ils pèsent des dizaines de Go.
// S'il ne les trouve pas (disque non indexé…), il les copie dans le projet.
const EXT_RAW_CLIENT = /\.(r3d|braw|ari|arx|crm|cine)$/i;
/** Copie un fichier dans le projet (média, ou référence pour l'IA). */
function televerser(f, {usage = null, cible = null} = {}) {
  return new Promise((ok) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/televerser?nom=${encodeURIComponent(f.name)}${usage ? `&usage=${usage}` : ''}${cible ? `&cible=${encodeURIComponent(cible)}` : ''}`);
    x.setRequestHeader('x-derush-jeton', JETON);
    x.setRequestHeader('x-derush-fenetre', FENETRE);
    x.upload.onprogress = (ev) => etatSauvegarde(`Copie de ${f.name} : ${Math.round((ev.loaded / ev.total) * 100)} %`);
    x.onload = () => {
      etatSauvegarde('');
      const j = JSON.parse(x.responseText || '{}');
      if (x.status >= 400) { note(`${f.name} : ${j.erreur}`, true); return ok(null); }
      ok(j);
    };
    x.onerror = () => { etatSauvegarde(''); note(`${f.name} : copie impossible.`, true); ok(null); };
    x.send(f);
  });
}
/** Où sont ces fichiers sur le disque ? (null pour ceux que Spotlight ne connaît pas) */
async function localiser(fichiers) {
  // dans l'app native, la fenêtre a noté le vrai chemin de ce qu'on vient de glisser : rien à chercher sur le disque
  const depot = window.__derushDepot;
  const res = fichiers.map(() => null);
  if (depot?.chemins?.length && Date.now() - depot.t < 120000) {
    const libres = depot.chemins.map((c) => ({c, nom: c.split('/').pop().normalize('NFC')}));
    fichiers.forEach((f, i) => {
      const k = libres.findIndex((x) => x.nom === f.name.normalize('NFC'));
      if (k >= 0) res[i] = libres.splice(k, 1)[0].c;
    });
    if (res.every(Boolean)) return res;
  }
  try {
    const manquants = fichiers.map((f, i) => ({f, i})).filter((x) => !res[x.i]);
    const trouves = (await api('POST', '/api/localiser', {fichiers: manquants.map(({f}) => ({nom: f.name, taille: f.size, modifie: f.lastModified}))})).chemins;
    manquants.forEach(({i}, k) => { res[i] = trouves[k] ?? null; });
  } catch { /* introuvables : ils seront copiés */ }
  return res;
}
/** Des vidéos, sons ou images glissés depuis le Finder : importés sur place, sinon copiés. Renvoie les ids des médias. */
async function deposerMedias(fichiers) {
  const ok = [];
  for (const f of fichiers) {
    if (EXT_RAW_CLIENT.test(f.name)) note(`${f.name} : format RAW de caméra illisible. Exporte d’abord une version ProRes ou H.264.`, true);
    else if (!EXT_MEDIAS.test(f.name)) note(`${f.name} : ce n’est ni une vidéo, ni un son, ni une image. Pour donner un fichier à l’IA, glisse-le dans l’onglet « Consignes ».`, true);
    else ok.push(f);
  }
  if (!ok.length) return [];
  etatSauvegarde('Import…');
  const chemins = await localiser(ok);
  const ajoutes = [];
  const aCopier = [];
  const surPlace = ok.map((f, i) => ({f, chemin: chemins[i]})).filter((x) => x.chemin);
  ok.forEach((f, i) => { if (!chemins[i]) aCopier.push(f); });
  if (surPlace.length) {
    try {
      const r = await api('POST', '/api/medias', {chemins: surPlace.map((x) => x.chemin)});
      ajoutes.push(...r.ajoutes);
      for (const err of r.erreurs) {
        // macOS refuse l'accès sur place (dossier protégé) : on copie ce fichier dans le projet
        const x = surPlace.find((s) => err.startsWith(`${s.f.name} :`) || err.startsWith(`${s.chemin.split('/').pop()} :`));
        if (x && /accès refusé/i.test(err)) aCopier.push(x.f); else note(err, true);
      }
    } catch (e) { note(e.message, true); }
  }
  for (const f of aCopier) {
    const r = await televerser(f);
    if (r?.ajoutes) ajoutes.push(...r.ajoutes);
  }
  etatSauvegarde('');
  if (ajoutes.length) {
    await rafraichirMedias();
    note(`${ajoutes.length} média${ajoutes.length > 1 ? 's' : ''} importé${ajoutes.length > 1 ? 's' : ''}${aCopier.length ? '' : ', sans copie'} : préparation en cours.`);
    if (!ui.src.id) chargerRush(ajoutes[0], null, null, false);
  }
  return ajoutes;
}
/** Des fichiers donnés à l'IA (images, modèles 3D, PDF…) : pour tout le film (cible null) ou pour une case. */
async function deposerReferences(fichiers, cible = null) {
  if (!fichiers.length) return;
  const chemins = await localiser(fichiers);
  const trouves = chemins.filter(Boolean);
  try {
    if (trouves.length) P.references = (await api('POST', '/api/references', {chemins: trouves, cible})).references;
  } catch (e) { note(e.message, true); }
  for (const [i, f] of fichiers.entries()) {
    if (chemins[i]) continue;
    const r = await televerser(f, {usage: 'reference', cible});
    if (r?.references) P.references = r.references;
  }
  note(`${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''} donné${fichiers.length > 1 ? 's' : ''} à l’IA${cible ? ` pour la case ${cible}` : ''}.`);
  rendrePanneauIA();
  rendreTimeline();
  rendreInspecteur();
}
let compteurDepot = 0;
const glisseDesFichiers = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (P && glisseDesFichiers(e)) { compteurDepot++; $('#depot').classList.remove('cache'); } });
window.addEventListener('dragleave', () => { if (--compteurDepot <= 0) { compteurDepot = 0; $('#depot').classList.add('cache'); $('#claude').classList.remove('depot-claude'); } });
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  if (!P || !glisseDesFichiers(e)) return;
  // au-dessus de la colonne de Claude ou de la timeline, on voit où les fichiers vont
  const versClaude = !!e.target.closest?.('#cote') && !$('#claude').classList.contains('cache');
  $('#claude').classList.toggle('depot-claude', versClaude);
  $('#depot').classList.toggle('cache', versClaude || !!e.target.closest?.('#tl') || compteurDepot <= 0);
  // au-dessus de la timeline, on montre où les fichiers iront
  if (e.target.closest?.('#tl') && !e.target.closest('.clip.case')) {
    const c = cibleDepot(e);
    const ins = $('#insertion');
    if (c.type === 'montage') { ins.classList.remove('cache'); ins.style.left = `${(c.k < seq.segs.length ? seq.segs[c.k].debut : seq.duree) * ui.pps}px`; } else ins.classList.add('cache');
  } else $('#insertion').classList.add('cache');
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  compteurDepot = 0;
  $('#depot').classList.add('cache');
  $('#insertion').classList.add('cache');
  $('#claude').classList.remove('depot-claude');
  if (!P) return;
  const fichiers = [...(e.dataTransfer?.files ?? [])];
  if (!fichiers.length) return;
  // sur la colonne de Claude : des pièces jointes pour la conversation (références, charte, vidéos, zip…)
  if (e.target.closest?.('#cote') && !$('#claude').classList.contains('cache')) return deposerPieces(fichiers);
  // sur une case à créer, ou dans l'onglet « Pour l'IA » : des références pour l'IA
  const caseVisee = e.target.closest?.('.clip.case')?.dataset.id;
  if (caseVisee) return deposerReferences(fichiers, caseVisee);
  if (e.target.closest?.('#p-ia, [data-zone="references"]')) return deposerReferences(fichiers, e.target.closest('[data-cible]')?.dataset.cible || null);
  // dans la timeline : importés puis posés là où on les a lâchés
  const cible = e.target.closest?.('#tl') ? cibleDepot(e) : null;
  const ids = await deposerMedias(fichiers);
  if (cible && ids.length) {
    if (ui.mode !== 'montage') definirMode('montage');
    ids.forEach((id, n) => poserMedia(id, cible.type === 'montage' ? {type: 'montage', k: cible.k + n} : {type: 'dessus', t: cible.t}));
  } else choisirPanneau('medias');
});

// =====================================================================
// Habillage : effets, style, aperçu fidèle et « Créer la vidéo »
// =====================================================================
// Le moteur (moteur.js) dessine ici exactement ce que le rendu final dessinera : mêmes titres, mêmes sous-titres,
// mêmes mouvements. Seuls les effets d'optique (flou de zoom, filé) sont approchés par un flou simple dans l'aperçu.
const SCENE = {el: $('#scene'), zoom: $('#scene-zoom'), contenu: $('#scene-contenu'), toile: $('#hab-decoupe'), k: 1};
const hab = creerHabillage({derriere: $('#hab-derriere'), milieu: $('#hab-milieu'), devant: $('#hab-devant')});
const ICONE_CAT = {transition: 'eclair', titre: 'titre', ambiance: 'vague', son: 'onde'};
const COULEURS_STYLE = ['#FFD400', '#FFFFFF', '#E10600', '#FF5FA2', '#30D158', '#0A84FF', '#FF9F0A', '#BF5AF2'];
let ETAT = null;
let dernierT = 0;
const invaliderEtat = () => { ETAT = null; };
const estEffet = (i) => !!CATALOGUE[i?.modele];
const styleDuProjet = () => styleComplet(P.style, P.sortie);
/**
 * Charge en coulisse le texte (ou le recadrage) d'un rush, puis refait l'affichage une seule fois à son arrivée :
 * pas un rappel par plan (un podcast nettoyé au mot près a des centaines de plans du même rush) ni par image.
 */
const rappelsEnRoute = new Set();
function chargerPuis(type, m, fn) {
  const cle = type + m.id;
  if (rappelsEnRoute.has(cle)) return;
  rappelsEnRoute.add(cle);
  charger(type, m).then(() => { rappelsEnRoute.delete(cle); fn(); });
}
const apresMots = () => { invaliderEtat(); if (!prog.lecture) majHabillage(); };

/** Les mots dits dans le montage, en temps du montage (pour les sous-titres de l'aperçu). */
function motsDuMontage() {
  const piste=P?.textes_par_sequence?.[P.sequence];
  if(piste?.active) return motsDePiste(piste,[]);
  const res = [];
  function ajouter(it,debut,fin) {
    const m=media(it.media);
    if (!m?.transcription || !sousTitrerPlan(it,m)) return;
    const mots=C.mots.get(m.id);
    if (mots===undefined) {chargerPuis('mots',m,apresMots);return;}
    if (!mots) return;
    const vers=t=>arrondi(debut+(t-it.entree)/vitesseDe(it),3);
    const phrases=motsEntre(mots,it.entree,it.sortie).map(w=>({t:w.t,plan:it.id,
      debut:arrondi(Math.max(debut,vers(w.d)),3),fin:arrondi(Math.min(fin,vers(w.f)),3),...(w.ev?{evenement:true}:{})}));
    for (const w of motsPourSousTitres(phrases)) res.push(w);
  }
  for (const s of seq.segs) if (s.it.type==='plan') ajouter(s.it,s.debut,s.fin);
  for (const sp of P.superpositions) {
    if (!sp.son?.actif) continue;
    const debut=surGrille(sp.debut,F());
    ajouter(sp,debut,debut+Math.max(1,versImage(sp.sortie-sp.entree,F()))/F());
  }
  res.sort((a,b)=>a.debut-b.debut);
  return uneVoixALaFois(res,new Set(P.superpositions.filter(sp=>sp.voix_off).map(sp=>sp.id)));
}
function etatHabillage() {
  ETAT ??= preparerEtat({
    sortie: P.sortie, duree: seq.duree, coupes: seq.segs.map((s) => s.debut).filter((t) => t > 0),
    effets: P.indications.filter(estEffet), style: P.style,
    // sans sous-titres, les mots ne servent à rien : on ne les cherche pas (ni n'attend leur chargement)
    mots: styleDuProjet().sous_titres.style === 'aucun' ? [] : motsDuMontage(),
    sansSousTitres: P.montage.filter((it) => it.sans_sous_titres).map((it) => it.id),
  });
  return ETAT;
}

/** La scène prend toute la place possible dans le lecteur, au format exact de la vidéo finale. */
function majScene() {
  if (!P) return;
  const e = $('#ecran').getBoundingClientRect();
  const L = P.sortie.largeur;
  const H = P.sortie.hauteur;
  const k = Math.min(e.width / L, e.height / H);
  if (!(k > 0)) return;
  Object.assign(SCENE.el.style, {width: `${L * k}px`, height: `${H * k}px`, left: `${(e.width - L * k) / 2}px`, top: `${(e.height - H * k) / 2}px`});
  Object.assign(SCENE.zoom.style, {width: `${L}px`, height: `${H}px`, transform: `scale(${k})`, fontSize: `${L / 36}px`});
  SCENE.k = k;
  majZones();
}
/** Place une image (vidéo ou photo) pour qu'elle remplisse la scène, centrée sur le sujet : comme dans le rendu. */
function placer(el, m, t) {
  const L = P.sortie.largeur;
  const H = P.sortie.hauteur;
  const w = m.largeur || L;
  const h = m.hauteur || H;
  const s = Math.max(L / w, H / h);
  let fx = 0.5;
  let fy = 0.5;
  if (m.type === 'video' && Math.abs(w / h - L / H) > 0.01) {
    const pts = C.cadrage.get(m.id);
    if (pts === undefined) chargerPuis('cadrage', m, () => { if (!prog.lecture && ui.mode === 'montage') progAfficher(); });
    const p = pts ? pointCadrage(pts, t) : {x: 0.5, y: 0.5};
    const fen = fenetreCadrage(p.x, p.y, w / h, L / H);
    fx = fen[2] < 0.999 ? fen[0] / (1 - fen[2]) : 0.5;
    fy = fen[3] < 0.999 ? fen[1] / (1 - fen[3]) : 0.5;
  }
  const g = {x: -(w * s - L) * fx, y: -(h * s - H) * fy, w: w * s, h: h * s};
  Object.assign(el.style, {left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px`});
  el._geo = g;
  return g;
}

/** Dessine l'habillage au temps de la tête de lecture : titres, sous-titres, mouvement de l'image, personne détourée. */
function majHabillage() {
  if (!P || ui.mode !== 'montage') return;
  const etat = etatHabillage();
  const t = borner(prog.t, 0, Math.max(0, seq.duree - 1e-4));
  const m = hab.maj(etat, t);
  SCENE.contenu.style.transform = m.echelle !== 1 || m.tx || m.ty || m.rot ? `translate(${m.tx.toFixed(1)}px, ${m.ty.toFixed(1)}px) scale(${m.echelle.toFixed(4)}) rotate(${m.rot}deg)` : '';
  const filtres = [];
  const flou = m.flou + m.flouZoom * 0.22 + m.flouFile.px * 0.5;
  if (flou > 0.4) filtres.push(`blur(${flou.toFixed(1)}px)`);
  if (m.sombre > 0.01) filtres.push(`brightness(${(1 - m.sombre).toFixed(3)})`);
  if (m.rvb > 0.5) {
    $('#f-rvb-r').setAttribute('dx', m.rvb.toFixed(1));
    $('#f-rvb-b').setAttribute('dx', (-m.rvb).toFixed(1));
    filtres.push('url(#f-rvb)');
  }
  SCENE.contenu.style.filter = filtres.join(' ');
  majDecoupe(etat, t);
  majAnimations(t);
  if (prog.lecture) jouerBruitages(etat, t);
  dernierT = t;
}
// ——— Les animations de l'IA (12.1) : leurs images (WebP transparentes) sur une toile, devant le montage ———
const IMAGES_ANIM = new Map(); // « A1:12 » → Image chargée, 'attente', ou null (introuvable)
function imageAnimation(a, n) {
  const lire = (k) => {
    const cle = `${a.id}:${k}`;
    if (!IMAGES_ANIM.has(cle)) {
      if (IMAGES_ANIM.size > 1500) for (const c of [...IMAGES_ANIM.keys()].slice(0, 500)) IMAGES_ANIM.delete(c);
      IMAGES_ANIM.set(cle, 'attente');
      const img = new Image();
      img.onload = () => { IMAGES_ANIM.set(cle, img); if (!prog.lecture && ui.mode === 'montage') majAnimations(borner(prog.t, 0, Math.max(0, seq.duree - 1e-4))); };
      img.onerror = () => IMAGES_ANIM.set(cle, null);
      img.src = `/animation/${a.id}/${k}?j=${JETON}&p=${ui.cleProjet ?? ''}`;
    }
    const v = IMAGES_ANIM.get(cle);
    return v instanceof Image ? v : null;
  };
  const v = lire(n);
  for (let k = 1; k <= 12 && n + k < a.images; k++) lire(n + k); // les suivantes se chargent d'avance
  if (v) return v;
  // pas encore là : la plus proche déjà chargée, pour ne pas clignoter pendant la lecture
  for (let k = 1; k <= 6; k++) { const x = IMAGES_ANIM.get(`${a.id}:${n - k}`); if (x instanceof Image) return x; }
  return null;
}
/** Dessine les animations de l'IA présentes au temps t (dans l'ordre où elles commencent). */
function majAnimations(t) {
  const toile = $('#hab-animations');
  if (!toile) return;
  const ici = ui.mode === 'montage' ? P.indications.filter((i) => i.modele === 'animation' && i.animation && t >= i.debut && t < i.fin).sort((a, b) => a.debut - b.debut) : [];
  if (!ici.length) { if (!toile.classList.contains('cache')) toile.classList.add('cache'); return; }
  const L = P.sortie.largeur;
  const H = P.sortie.hauteur;
  const W = Math.min(L, 1080);
  const Ht = Math.round((W * H) / L);
  if (toile.width !== W || toile.height !== Ht) { toile.width = W; toile.height = Ht; }
  const c = toile.getContext('2d');
  c.clearRect(0, 0, W, Ht);
  for (const i of ici) {
    const a = i.animation;
    const n = Math.min(a.images - 1, Math.max(0, Math.round((t - i.debut) * (a.fps || F()))));
    const img = imageAnimation(a, n);
    if (img) c.drawImage(img, 0, 0, W, Ht);
  }
  toile.classList.remove('cache');
}
/** Pendant la lecture : joue les bruitages dont le moment vient de passer. */
function jouerBruitages(etat, t) {
  if (!(t > dernierT) || t - dernierT > 0.4) return;
  for (const s of etat.sons) {
    if (s.t > t) break;
    if (s.t > dernierT) jouerSon(s.fichier, s.volume);
  }
}
function jouerSon(fichier, volume = 0.6) {
  const a = new Audio(`/sons/${fichier}`);
  a.volume = borner(volume, 0, 1);
  a.play().catch(() => {});
}

// ——— Titre derrière la personne : masques de détourage (Apple Vision, calculés par le serveur) ———
const MASQUES = new Map(); // « M1:123 » → Image chargée, 'attente', ou null (pas encore détourée)
const demandes = new Set();
function masque(m, n) {
  const lire = (k) => {
    const cle = `${m.id}:${k}`;
    if (!MASQUES.has(cle)) {
      MASQUES.set(cle, 'attente');
      const img = new Image();
      img.onload = () => { MASQUES.set(cle, img); if (!prog.lecture && ui.mode === 'montage') majHabillage(); };
      // pas encore détourée : on redessine, ce qui demande le détourage au serveur
      img.onerror = () => { MASQUES.set(cle, null); if (k === n && !prog.lecture && ui.mode === 'montage') majHabillage(); };
      img.src = `/media/${m.id}/masque/${k}?j=${JETON}&p=${ui.cleProjet ?? ''}`;
    }
    const v = MASQUES.get(cle);
    return v instanceof Image ? v : v === null ? null : undefined;
  };
  const v = lire(n);
  for (let k = 1; k <= 10; k++) lire(n + k); // les suivants se chargent d'avance
  if (v) return v;
  const voisin = [n - 1, n + 1, n - 2].map((k) => MASQUES.get(`${m.id}:${k}`)).find((x) => x instanceof Image);
  return voisin ?? (v === null ? null : undefined);
}
function oublierMasquesAbsents() {
  for (const [k, v] of MASQUES) if (!(v instanceof Image)) MASQUES.delete(k);
}
/** Pose la personne détourée au-dessus du titre : l'image du plan, découpée par son masque. */
function majDecoupe(etat, t) {
  const toile = SCENE.toile;
  const e = decoupeA(etat, t);
  const s = e ? segmentA(seq, t) : null;
  const m = s?.it.type === 'plan' ? media(s.it.media) : null;
  if (!e || !m || m.type !== 'video') return toile.classList.add('cache');
  const v = PV[prog.actif];
  const n = Math.round((prog.lecture ? v.currentTime : sourceDe(s.it, t - s.debut)) * fpsSrc(m));
  const img = masque(m, n);
  if (!img || v.readyState < 2) {
    toile.classList.add('cache');
    if (img === null) demanderDetourage(e);
    return;
  }
  const L = P.sortie.largeur;
  const H = P.sortie.hauteur;
  const W = Math.min(L, 1080);
  const Ht = Math.round((W * H) / L);
  if (toile.width !== W || toile.height !== Ht) { toile.width = W; toile.height = Ht; }
  const g = v._geo ?? {x: 0, y: 0, w: L, h: H};
  const k = W / L;
  const c = toile.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, W, Ht);
  c.drawImage(img, g.x * k, g.y * k, g.w * k, g.h * k);
  c.globalCompositeOperation = 'source-in';
  c.drawImage(v, g.x * k, g.y * k, g.w * k, g.h * k);
  toile.classList.remove('cache');
}
/** Demande au serveur de détourer la personne sur les plans que couvre un titre « derrière la personne ». */
function demanderDetourage(e) {
  for (const s of seq.segs) {
    if (s.it.type !== 'plan' || s.fin <= e.debut || s.debut >= e.fin) continue;
    const m = media(s.it.media);
    if (m?.type !== 'video') continue;
    const a = sourceDe(s.it, Math.max(0, e.debut - s.debut));
    const b = sourceDe(s.it, Math.min(s.fin, e.fin) - s.debut);
    const cle = `${m.id}:${a.toFixed(2)}:${b.toFixed(2)}`;
    if (demandes.has(cle)) continue;
    demandes.add(cle);
    api('POST', `/api/medias/${m.id}/detourer`, {debut: Math.max(0, a - 0.1), fin: b + 0.1}).then(() => suivreFile()).catch((err) => { demandes.delete(cle); note(err.message, true); });
  }
}
let minuterieDetourage = null;
function verifierDetourages() {
  clearTimeout(minuterieDetourage);
  if (!P?.indications.some((i) => i.modele === 'titre-derriere')) return;
  minuterieDetourage = setTimeout(() => { for (const i of P.indications) if (i.modele === 'titre-derriere') demanderDetourage(i); }, 700);
}

// ——— Poser, accrocher et régler un effet ———
/** La coupe la plus proche d'un temps (null s'il n'y en a pas). */
function coupeProche(t) {
  const coupes = seq.segs.slice(1).map((s) => s.debut);
  return coupes.length ? coupes.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a)) : null;
}
/** Une transition se cale sur la coupe la plus proche ; un bruitage garde sa durée. */
function recaler(e) {
  const d = CATALOGUE[e.modele];
  if (d.categorie === 'transition') {
    const c = coupeProche(e.debut + d.avant);
    if (c != null) { e.debut = c - d.avant; e.fin = c + d.apres; }
  } else if (d.categorie === 'son') e.fin = e.debut + d.duree;
}
/** Accroche l'effet au plan qu'il survole : si le montage bouge avant lui, il suit son plan. */
function ancrer(e) {
  const d = CATALOGUE[e.modele];
  if (!d) return;
  const s = d.categorie === 'transition'
    ? seq.segs.find((x) => Math.abs(x.debut - (e.debut + d.avant)) < 0.6 / F())
    : segmentA(seq, borner(e.debut, 0, Math.max(0, seq.duree - 1e-6)));
  if (s) e.ancre = {id: s.it.id, d: arrondi(e.debut - s.debut, 4)};
  else delete e.ancre;
}
function reancrer() {
  // une transition dont le plan a disparu n'a plus de coupe : elle part avec lui
  P.indications = P.indications.filter((e) => !(e.ancre && CATALOGUE[e.modele]?.categorie === 'transition' && !seq.segs.some((x) => x.it.id === e.ancre.id)));
  for (const e of P.indications) {
    if (!e.ancre) continue;
    const s = seq.segs.find((x) => x.it.id === e.ancre.id);
    if (!s) { delete e.ancre; continue; }
    const d = e.fin - e.debut;
    const debut = Math.max(0, s.debut + e.ancre.d);
    if (Math.abs(debut - e.debut) > 1e-6) { e.debut = debut; e.fin = debut + d; }
  }
}
function ajouterEffet(modele, tVoulu = null, reglages = {}) {
  const d = CATALOGUE[modele];
  if (!d) return;
  if (!seq.segs.length) return note('Ajoute d’abord un plan au montage.', true);
  const t = borner(tVoulu ?? prog.t, 0, seq.duree);
  let debut;
  let fin;
  let existant = null;
  if (d.categorie === 'transition') {
    const c = coupeProche(t);
    if (c == null) return note('Une transition se pose sur une coupe : il faut au moins deux plans.', true);
    debut = c - d.avant;
    fin = c + d.apres;
    // une seule transition par coupe : la nouvelle remplace l'ancienne
    existant = P.indications.find((i) => CATALOGUE[i.modele]?.categorie === 'transition' && Math.abs(i.debut + CATALOGUE[i.modele].avant - c) < 0.6 / F());
  } else if (modele === 'fin') {
    // le carton de fin va jusqu'au bout du film
    fin = seq.duree;
    debut = tVoulu != null && fin - t <= 8 && fin - t >= 0.8 ? surGrille(t, F()) : Math.max(0, surGrille(fin - d.duree, F()));
  } else {
    debut = surGrille(Math.min(t, Math.max(0, seq.duree - 2 / F())), F());
    fin = d.categorie === 'son' ? debut + d.duree : Math.min(debut + d.duree, seq.duree);
  }
  let e;
  modifier(() => {
    if (existant) { e = existant; e.modele = modele; e.reglages = {}; e.debut = debut; e.fin = fin; } else {
      e = {id: nouvelId(P, 'I'), genre: 'note', debut, fin, consigne: '', modele, reglages};
      P.indications.push(e);
    }
    ancrer(e);
    ui.sel = {type: 'indic', id: e.id};
  });
  if (ui.mode !== 'montage') definirMode('montage');
  revoirEffet(e, false);
  montrerDansTimeline(e.debut);
  note(d.categorie === 'transition' ? `« ${d.nom} » posé sur la coupe. Appuie sur espace pour le voir.` : d.categorie === 'son' ? `Bruitage « ${d.nom} » posé.` : `« ${d.nom} » posé : écris ton texte à droite.`);
  if (d.reglages.texte) setTimeout(() => { const c = $('#inspecteur [data-reglage="texte"]'); c?.focus(); c?.select(); }, 40);
}
/** Montre un effet : place la tête de lecture à l'endroit où il est le plus visible (ou joue le bruitage). */
function revoirEffet(e, lecture = true) {
  const d = CATALOGUE[e.modele];
  progPause();
  if (d.categorie === 'son') { jouerSon(d.fichier, reglagesDe(e.modele, e.reglages).volume / 100); return progPositionner(e.debut); }
  if (lecture) {
    progPositionner(Math.max(0, e.debut - 0.6));
    return progLire();
  }
  progPositionner(d.categorie === 'transition' ? e.debut + d.avant + 2 / F() : Math.min(e.fin - 2 / F(), e.debut + Math.min(1, (e.fin - e.debut) * 0.6)));
}

// ——— Onglet Effets : cliquer pose l'effet à la tête de lecture, glisser le pose où l'on veut ———
function rendrePanneauEffets() {
  $('#p-effets').innerHTML = `<button class="btn petit" data-higgsfield title="Utiliser un rush ou créer un nouveau plan">${logo('higgsfield', 18)}Effets spéciaux · Higgsfield</button>
    <div class="nav-effets">${Object.entries(CATEGORIES).map(([k, c]) => `<button class="cat-${k}" data-vers="${k}">${ic(ICONE_CAT[k])}${esc(c.nom)}</button>`).join('')}</div>
    <p>Clique sur un effet : il se pose à la tête de lecture. Ou glisse-le dans la timeline. Il se règle ensuite à droite.</p>${Object.entries(CATEGORIES).map(([k, c]) => `
    <h3 class="cat-${k}" id="effets-${k}">${ic(ICONE_CAT[k])}${esc(c.nom)}</h3><p>${esc(c.aide)}</p>
    <div class="tuiles-effets cat-${k}">${Object.entries(CATALOGUE).filter(([, d]) => d.categorie === k && !d.interne).map(([id, d]) => `<button class="tuile-effet" data-effet="${id}"><b>${esc(d.nom)}</b><small>${esc(d.description)}</small></button>`).join('')}</div>`).join('')}`;
}
$('#p-effets').addEventListener('click', (e) => {
  if (e.target.closest('[data-higgsfield]')) return ouvrirEffetsHiggsfield();
  const vers = e.target.closest('[data-vers]')?.dataset.vers;
  if (vers) $(`#effets-${vers}`)?.scrollIntoView({block: 'start', behavior: 'smooth'});
});
$('#p-effets').addEventListener('pointerdown', (e) => {
  const tuile = e.target.closest('[data-effet]');
  if (!tuile || e.button !== 0) return;
  const modele = tuile.dataset.effet;
  const x0 = e.clientX;
  const y0 = e.clientY;
  let fantome = null;
  const surTimeline = (ev) => !!document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#tl');
  const bouger = (ev) => {
    if (!fantome && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
    if (!fantome) {
      fantome = document.createElement('div');
      fantome.className = 'fantome-effet';
      fantome.textContent = CATALOGUE[modele].nom;
      document.body.append(fantome);
    }
    fantome.style.left = `${ev.clientX}px`;
    fantome.style.top = `${ev.clientY}px`;
    const g = $('#guide-aimant');
    if (surTimeline(ev) && seq.segs.length) {
      let t = Math.max(0, tempsDepuisX(ev.clientX));
      if (CATALOGUE[modele].categorie === 'transition') t = coupeProche(t) ?? t;
      g.style.left = `${t * ui.pps}px`;
      g.classList.remove('cache');
    } else g.classList.add('cache');
  };
  const fin = (ev) => {
    window.removeEventListener('pointermove', bouger);
    cacherGuide();
    if (!fantome) return ajouterEffet(modele);
    fantome.remove();
    if (surTimeline(ev)) ajouterEffet(modele, Math.max(0, tempsDepuisX(ev.clientX)));
  };
  window.addEventListener('pointermove', bouger);
  window.addEventListener('pointerup', fin, {once: true});
});

// ——— Onglet Style : l'habillage de tout le film ———
function rendrePanneauStyle() {
  const s = styleDuProjet();
  const auto=transitionDuStyle(s);
  const nombre=auto?etatHabillage().effets.filter(e=>e.auto).length:0;
  const coche = (cle, nom, v) => `<label class="reglage"><span>${nom}</span><input type="checkbox" data-style="${cle}"${v ? ' checked' : ''}></label>`;
  const glissiere = (cle, nom, v) => `<label class="reglage"><span>${nom}</span><input type="range" min="0" max="1" step="0.05" data-style="${cle}" value="${esc(v)}"></label>`;
  $('#p-style').innerHTML = `<h3>Un style en un clic</h3><p>Il habille tout le film : sous-titres, effet sur chaque coupe, grain. Tout se règle ensuite ici.</p>
    <div class="looks">${Object.entries(LOOKS).map(([k, l]) => `<button class="look${s.look === k ? ' actif' : ''}" data-look="${k}"><b><i style="background:${l.style.accent}"></i>${esc(l.nom)}</b><small>${esc(l.description)}</small></button>`).join('')}</div>
    <h3>Sous-titres</h3><p>Ils viennent du texte de tes rushes (onglet Texte).</p>
    <div class="segmente" style="width:100%;margin:0 0 10px">${Object.entries(STYLES_SOUS_TITRES).map(([k, n]) => `<button style="flex:1;padding:4px 2px" data-st="${k}"${s.sous_titres.style === k ? ' class="actif"' : ''}>${n}</button>`).join('')}</div>
    ${coche('majuscules', 'En majuscules', s.sous_titres.majuscules)}
    <label class="reglage"><span>Position</span><select data-style="position">${option('bas', 'En bas', s.sous_titres.position !== 'centre')}${option('centre', 'Au centre', s.sous_titres.position === 'centre')}</select></label>
    <h3>Couleur et police</h3>
    <div class="reglage"><span>Couleur</span><div class="couleurs">${COULEURS_STYLE.map((c) => `<button data-couleur="${c}" style="background:${c}"${String(s.accent).toUpperCase() === c ? ' class="actif"' : ''} title="${c}"></button>`).join('')}<input type="color" data-style="accent" value="${esc(s.accent)}" title="Une autre couleur"></div></div>
    <label class="reglage"><span>Police des titres</span><select data-style="police_titres">${POLICES_TITRES.map((p) => option(p, p, s.police_titres === p)).join('')}</select></label>
    <h3>Image</h3>
    <label class="reglage"><span>Sur chaque coupe</span><select data-style="transition_auto">${option('aucune', 'Rien', s.transition_auto === 'aucune')}${Object.entries(CATALOGUE).filter(([, d]) => d.categorie === 'transition').map(([k, d]) => option(k, d.nom, s.transition_auto === k)).join('')}</select></label>
    ${nombre>=3?`<p>Le style ajoute « ${esc(auto.nom)} » sur ${esc(nombre)} coupes${auto.son?', avec bruitage':''}. Choisis « Rien » pour comparer. Les effets posés à la main restent en place.</p>`:''}
    ${glissiere('grain', 'Grain', s.grain)}${glissiere('vignette', 'Bords sombres', s.vignette)}
    ${coche('bandes', 'Bandes noires', s.bandes)}${coche('barre', 'Barre de progression', s.barre)}${coche('bruitages', 'Bruitages des effets', s.bruitages !== false)}
    <h3>Réseau visé</h3><p>Dérush garde les titres et les sous-titres hors des zones que son interface recouvre.</p>
    <label class="reglage"><span>Réseau</span><select data-style="plateforme">${Object.entries(PLATEFORMES).map(([k, p]) => option(k, p.nom, s.plateforme === k)).join('')}</select></label>
    <button class="btn petit" data-zones style="width:100%">${ic('telephone')}${ui.zones ? 'Masquer' : 'Montrer'} les zones cachées</button>`;
}
function modifierStyle(fn, cle) {
  modifier(() => {
    const avant=styleComplet(P.style).sous_titres.style;
    P.style = {...styleDuProjet()};
    P.style.sous_titres = {...P.style.sous_titres};
    fn(P.style);
    if(P.sortie.sous_titres_version){
      P.sortie.sous_titres_version=P.style.sous_titres.style;
      P.style.sous_titres.style=avant;
    }
  }, {cle: `style.${cle}`, inspecteur: false});
  if (ui.zones) majZones();
  rendreFormatTl();
}
$('#p-style').addEventListener('click', (e) => {
  const look = e.target.closest('[data-look]')?.dataset.look;
  if (look) return modifierStyle((s) => { Object.assign(s, LOOKS[look].style, {look, sous_titres: {...LOOKS[look].style.sous_titres}}); }, `look.${look}`);
  const st = e.target.closest('[data-st]')?.dataset.st;
  if (st) return modifierStyle((s) => { s.sous_titres.style = st; }, 'st');
  const couleur = e.target.closest('[data-couleur]')?.dataset.couleur;
  if (couleur) return modifierStyle((s) => { s.accent = couleur; }, 'accent');
  if (e.target.closest('[data-zones]')) { ui.zones = !ui.zones; majZones(); rendrePanneauStyle(); }
});
$('#p-style').addEventListener('input', (e) => {
  const cle = e.target.dataset.style;
  if (!cle) return;
  const el = e.target;
  const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
  // pendant qu'on fait glisser un curseur, le panneau ne se redessine pas (le curseur resterait coincé)
  const panneau = ui.panneau;
  if (el.type === 'range' || el.type === 'color') ui.panneau = '';
  modifierStyle((s) => { if (cle === 'majuscules' || cle === 'position') s.sous_titres[cle] = v; else s[cle] = v; }, cle);
  ui.panneau = panneau;
});

// ——— Infos d'un effet (colonne de droite) ———
function inspecteurEffet(i) {
  const d = CATALOGUE[i.modele];
  const r = reglagesDe(i.modele, i.reglages);
  const champ = ([k, p]) => {
    if (p.type === 'trace') return '';
    if (p.type === 'texte') return `<label class="champ"><span>${esc(p.nom)}</span><input data-reglage="${k}" maxlength="${k==='url'?700:200}" value="${esc(r[k])}" placeholder="${esc(p.aide || '')}"></label>`;
    if (p.type === 'choix') return `<label class="champ"><span>${esc(p.nom)}</span><select data-reglage="${k}">${Object.entries(p.options).map(([v, n]) => option(v, n, r[k] === v)).join('')}</select></label>`;
    if (p.type === 'nombre') return `<label class="champ"><span>${esc(p.nom)} · <output>${esc(r[k])} ${esc(p.unite)}</output></span><input type="range" min="${p.min}" max="${p.max}" step="1" data-reglage="${k}" value="${esc(r[k])}" style="padding:0;border:0;background:none;accent-color:var(--accent-2)"></label>`;
    return `<label class="rangee" style="gap:7px;margin-bottom:10px"><input type="checkbox" data-reglage="${k}"${r[k] ? ' checked' : ''}> ${esc(p.nom)}</label>`;
  };
  const sous = seq.segs.filter((s) => s.fin > i.debut && s.debut < i.fin).map((s) => s.it.id);
  const reglable = d.categorie === 'titre' || d.categorie === 'ambiance';
  let detourage = '';
  if (i.modele === 'titre-derriere') {
    const pret = SRV.moteurs?.detourage?.ok;
    const enCours = SRV.file?.en_cours?.meta?.type === 'detourage' || SRV.file?.attente?.some((t) => t.meta?.type === 'detourage');
    const video = sous.some((id) => media(item(id)?.media)?.type === 'video');
    detourage = `<div class="info-detourage">${!video ? 'Pose ce titre sur un plan vidéo où l’on voit une personne.' : enCours ? 'Détourage de la personne en cours… Le titre passera derrière elle dans quelques secondes.' : pret ? `La personne est détourée automatiquement, ${SRV.systeme === 'mac' ? 'sur ton Mac' : 'sur ton ordinateur'}. Règle la hauteur pour que le titre passe derrière sa tête.` : `Le détourage s’installe tout seul la première fois (${SRV.moteurs?.detourage?.taille ?? '40 Mo'}), puis le titre passe derrière la personne.`}</div>`;
  }
  return `${tete(`effet cat-${d.categorie}`, ICONE_CAT[d.categorie], d.nom, `${tc(i.debut, F())} → ${tc(i.fin, F())}${sous.length ? ` · sur ${sous.join(', ')}` : ''}`)}
    <p class="dim" style="margin:-4px 0 12px">${esc(d.description)}</p>${detourage}
    ${Object.keys(d.reglages).length ? `<div class="groupe-insp">${Object.entries(d.reglages).map(champ).join('')}</div>` : ''}
    ${reglable ? `<div class="groupe-insp"><div class="deux"><label class="champ" style="margin:0"><span>Début</span><input class="tc-champ" style="width:100%" data-tc="debut" value="${tc(i.debut, F())}"></label>
      <label class="champ" style="margin:0"><span>Fin</span><input class="tc-champ" style="width:100%" data-tc="fin" value="${tc(i.fin, F())}"></label></div>
      <p class="dim" style="margin:8px 0 0;font-size:11.5px">Dans la timeline : glisse l’effet pour le déplacer, tire ses bords pour l’allonger.</p></div>` : `<p class="dim" style="font-size:11.5px">${d.categorie === 'transition' ? 'La transition reste accrochée à sa coupe. Glisse-la sur une autre coupe pour la déplacer.' : 'Glisse le bruitage dans la timeline pour le déplacer.'}</p>`}
    <div class="rangee"><button class="btn petit" data-act="revoir">${ic('lire')}Revoir</button><button class="btn petit" data-act="supprimer">${ic('poubelle')}Supprimer</button></div>`;
}

/** Les zones que l'interface du réseau recouvre, dessinées par-dessus la scène. */
function majZones() {
  const z = $('#zones');
  $('#b-zones').classList.toggle('actif', !!ui.zones);
  const actif = !!ui.zones && ui.mode === 'montage' && !!P;
  z.classList.toggle('cache', !actif);
  if (!actif) return;
  const p = PLATEFORMES[styleDuProjet().plateforme];
  const q = p.zones;
  const pc = (v) => `${(v * 100).toFixed(2)}%`;
  z.innerHTML = `<i style="left:0;top:0;width:100%;height:${pc(q.haut)}"></i><i style="left:0;bottom:0;width:100%;height:${pc(q.bas)}"></i>
    <i style="left:0;top:${pc(q.haut)};width:${pc(q.gauche)};height:${pc(1 - q.haut - q.bas)}"></i><i style="right:0;top:${pc(q.haut)};width:${pc(q.droite)};height:${pc(1 - q.haut - q.bas)}"></i>
    <span>Caché par ${esc(p.nom)}</span>`;
}

// ——— Créer la vidéo ———
/** Ce que « Créer la vidéo » fabriquera de la vidéo ouverte, en une ligne. */
function resumeVideoOuverte() {
  const s = styleDuProjet();
  return `${FORMATS[P.sortie.preset]?.ratio} · ${P.sortie.largeur} × ${P.sortie.hauteur} · ${F()} i/s · ${dureeLisible(seq.duree)} · ${P.indications.filter(estEffet).length} effet(s) · style « ${LOOKS[s.look]?.nom ?? s.look} »`;
}
/**
 * « Créer la vidéo ». Un projet à plusieurs vidéos (public/sequences.js) propose « celle-ci » ou « toutes les vidéos »
 * (`choix` : 'toutes' ouvre directement sur toutes).
 */
function feuilleCreer(choix = null) {
  if ((P.sequences?.length ?? 1) > 1) return SQ.feuilleCreer({choix});
  if (!seq.segs.length) return note('Sans IA, Dérush a besoin d’au moins un plan dans le montage. Sinon, demande à ton IA : elle choisira les passages.', true);
  const s = styleDuProjet();
  const mo = SRV.moteurs?.rendu;
  const f = feuille(`<h3>Créer la vidéo</h3><p class="sous-titre">Dérush fabrique la vidéo finale sur ton ordinateur : le montage, les effets, les titres et les sous-titres, avec le son au niveau des réseaux.</p>
    <label class="champ"><span>Pour quel réseau ?</span><select id="cr-reseau">${Object.entries(PLATEFORMES).map(([k, p]) => option(k, p.nom, s.plateforme === k)).join('')}</select></label>
    <p class="dim" style="font-size:12px">${esc(resumeVideoOuverte())}</p>
    <label class="real-option"><input type="checkbox" id="cr-reutiliser">Réutiliser les parties inchangées lors des retouches</label>
      <p class="real-aide">Le premier rendu prend plus de temps. Dérush conserve jusqu’à 3 Go par projet sur cet ordinateur. Vide ces fichiers dans Outils › Réalisation.</p>
    ${mo?.ok ? '' : `<div class="verif attention petit">${ic('attention')}<div class="espace">La première fois, le moteur de rendu s’installe tout seul (${esc(mo?.taille ?? '500 Mo')}, il faut Internet). Compte quelques minutes de plus.</div></div>`}
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-go>${ic('rendu')}Créer la vidéo</button></div>`);
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    if (!e.target.closest('[data-go]')) return;
    lancerRenduOuvert($('#cr-reseau', f).value,$('#cr-reutiliser',f).checked);
  });
}
// ——— Exporter, comme dans CapCut : la vidéo (ta timeline ou celle de l'IA), la qualité, une copie par réseau ———
const NOMS_COPIES = {tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube'};
/** `reprise` : les choix déjà faits, quand la feuille revient après le choix d'un dossier. */
async function feuilleExporter(reprise = null) {
  if (!P) return;
  let o;
  try { await sauver(true); o = await api('GET', '/api/exporter/options'); } catch (err) { return note(err.message, true); }
  const derniere = o.ia.find((x) => x.derniere) ?? o.ia[0] ?? null;
  const C = reprise ?? {
    // la vidéo de l'IA, sauf si tu as retouché ta timeline depuis (ou si tu la regardes) : comme « Exporter » de CapCut, ce que tu viens de voir
    source: derniere && (!seq.segs.length || ui.vue === 'claude' || !ui.claude?.montage_change) ? 'ia' : seq.segs.length ? 'timeline' : derniere ? 'ia' : null,
    video: derniere?.nom ?? null,
    qualite: String(prefs.lire('export.qualite', '2160')),
    reseaux: new Set([].concat(prefs.lire('export.reseaux', [])).filter((k) => NOMS_COPIES[k])),
    // 12.0 : le niveau du son, d'autres formats, un passage, le son seul en WAV
    lufs: String(prefs.lire('export.lufs', '-14')),
    formes: new Set(),
    passage: false, de: 0, a: seq.duree,
    wav: false,
    // où l'enregistrer : le dossier choisi la dernière fois, ou null (« vidéos » du projet) ; ce qu'il y a à en dire
    dossier: prefs.lire('export.dossier', '') || null, motDossier: '',
  };
  if (!C.source) return note('Rien à exporter pour l’instant : monte ta vidéo dans la timeline, ou demande-la à ton IA.', true);
  const choisie = () => (C.source === 'ia' ? o.ia.find((x) => x.nom === C.video) : {...o.timeline, plus_grand: true});
  const f = feuille(`<h3>Exporter la vidéo</h3><p class="sous-titre">Un fichier vidéo sur ton ordinateur. Rien ne sera publié.</p>
    <div class="ex-sources" id="ex-sources"></div>
    <div class="champ"><span>Qualité</span><div class="segmente ex-qualites" id="ex-qualites"></div><small class="ex-pourquoi" id="ex-pourquoi"></small></div>
    <div class="champ"><span>Enregistrer dans</span><div class="ex-dossier" id="ex-dossier"></div><small class="ex-pourquoi" id="ex-mot-dossier" role="status"></small></div>
    <div class="champ"><span>Copies pour les réseaux <small>En option, <span id="ex-ou-copies"></span></small></span><div class="ex-reseaux" id="ex-reseaux"></div></div>
    <details class="ex-options"><summary>Son, formats supplémentaires et extrait <small id="ex-resume"></small></summary><div id="ex-timeline-plus"></div></details>
    ${seq.segs.length ? '<details><summary>Remettre la timeline à un monteur</summary><p>Coupes et médias reliés, avec la feuille de crédits et les éléments à reprendre.</p><select aria-label="Format de timeline" data-transfert><option value="xml">Premiere / Resolve · XML</option><option value="otio">OpenTimelineIO</option><option value="edl">CMX 3600 EDL</option></select> <button class="btn" data-remise>Créer la timeline</button><p data-fichier-remise role="status"></p></details>' : ''}
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-go>${ic('rendu')}Exporter</button></div>`);
  f.classList.add('export-video');
  const remise = f.querySelector('[data-remise]');
  if (remise) remise.onclick = async () => {
    remise.disabled = true;
    try { const r = await api('POST','/api/atelier-editorial/exporter_timeline',{format:f.querySelector('[data-transfert]').value});
      f.querySelector('[data-fichier-remise]').textContent = [r.donnees.fichier,...r.donnees.a_reprendre].join(' · ');
    } catch (e) { note(e.message,true); } finally { remise.disabled = false; }
  };
  const dessiner = () => {
    const v = choisie();
    $('#ex-sources', f).innerHTML = `${o.timeline.plans ? `<button class="ex-source${C.source === 'timeline' ? ' actif' : ''}" data-ex-source="timeline">${ic('ciseaux')}<span><b>Ma timeline</b><small>${o.timeline.largeur} × ${o.timeline.hauteur} · ${o.timeline.plans} plan${o.timeline.plans > 1 ? 's' : ''}, avec tes effets</small></span></button>` : ''}
      ${o.ia.slice(0, 6).map((x) => `<button class="ex-source${C.source === 'ia' && C.video === x.nom ? ' actif' : ''}" data-ex-source="ia" data-ex-video="${esc(x.nom)}">${logo(x.moteur, 18)}<span><b>${esc(x.titre)}${x.derniere ? ' <i>dernière</i>' : ''}</b><small>${x.largeur ?? '?'} × ${x.hauteur ?? '?'}${x.duree ? ` · ${esc(dureeLisible(x.duree))}` : ''} · version ${x.version}</small></span></button>`).join('')}`;
    const qs = v?.qualites ?? [];
    if (!qs.some((q) => q.id === C.qualite && q.possible && (q.echelle <= 1.01 || v.plus_grand))) C.qualite = [...qs].reverse().find((q) => q.possible && (q.echelle <= 1.01 || v.plus_grand))?.id ?? '1080';
    $('#ex-qualites', f).innerHTML = qs.map((q) => { const ok = q.possible && (q.echelle <= 1.01 || v.plus_grand); return `<button data-ex-qualite="${q.id}"${q.id === C.qualite ? ' class="actif"' : ''}${ok ? '' : ' disabled'} title="${esc(ok ? `${q.largeur} × ${q.hauteur}. ${q.pourquoi}` : (q.possible ? v.pourquoi : q.pourquoi) ?? '')}"><b>${q.nom}</b><small>${q.largeur} × ${q.hauteur}</small></button>`; }).join('');
    const q = qs.find((x) => x.id === C.qualite);
    const bloque = qs.filter((x) => !(x.possible && (x.echelle <= 1.01 || v.plus_grand)));
    $('#ex-pourquoi', f).textContent = [q?.pourquoi, bloque.length ? (bloque.some((x) => x.possible) ? v.pourquoi : bloque[0].pourquoi) : null].filter(Boolean).join(' ');
    $('#ex-reseaux', f).innerHTML = Object.entries(NOMS_COPIES).map(([k, n]) => `<button class="pp-puce${C.reseaux.has(k) ? ' actif' : ''}" data-ex-reseau="${k}">${logo(k, 16)}${n}</button>`).join('');
    $('.ex-options', f).hidden = C.source !== 'timeline';
    $('#ex-resume', f).textContent = [C.lufs === 'tel' ? 'Son original' : C.lufs + ' LUFS', ...[...C.formes].map(k => FORMATS[k].ratio), C.passage ? 'Extrait' : '', C.wav ? 'WAV' : ''].filter(Boolean).join(' · ');
    // 12.0 — pour la timeline : le niveau du son, la même vidéo dans d'autres formats, un passage seulement, le son en WAV
    $('#ex-timeline-plus', f).innerHTML = C.source !== 'timeline' ? '' : `
      <div class="champ"><span>Le son <small>le niveau visé par la vidéo finale</small></span><div class="segmente ex-niveaux">${[['-14', 'Réseaux, YouTube'], ['-16', 'Podcast'], ['-23', 'Télévision'], ['tel', 'Tel quel']].map(([k, n]) => `<button data-ex-lufs="${k}"${C.lufs === k ? ' class="actif"' : ''} title="${k === 'tel' ? 'Les niveaux de ton montage, sans réglage' : `${k} LUFS`}">${n}</button>`).join('')}</div></div>
      <div class="champ"><span>Aussi dans d’autres formats <small>la même timeline ; le cadrage suit le sujet</small></span><div class="ex-reseaux">${Object.entries(FORMATS).filter(([k]) => k !== P.sortie.preset).map(([k, x]) => `<button class="pp-puce${C.formes.has(k) ? ' actif' : ''}" data-ex-forme="${k}">${esc(x.ratio)} ${esc(x.nom.split(' (')[0].replace(/ \d+:\d+$/, ''))}</button>`).join('')}</div></div>
      <div class="champ ex-passage"><label class="rangee" style="gap:7px"><input type="checkbox" data-ex-passage${C.passage ? ' checked' : ''}> Seulement un passage</label>
        ${C.passage ? `<span class="rangee" style="gap:6px">de <input class="tc-champ" aria-label="Début de l’extrait" data-ex-de value="${esc(C.deSaisi ?? tc(C.de, F()))}"> à <input class="tc-champ" aria-label="Fin de l’extrait" data-ex-a value="${esc(C.finSaisie ?? tc(C.a, F()))}"></span>` : ''}</div>
      <label class="rangee ex-wav" style="gap:7px"><input type="checkbox" data-ex-wav${C.wav ? ' checked' : ''}> Aussi le son seul (WAV), à côté de la vidéo</label>`;
  };
  dessiner();
  const dessinerDossier = () => {
    if (!$('#ex-dossier', f)) return; // la feuille a été fermée entre-temps
    $('#ex-dossier', f).innerHTML = `${ic('dossier')}<span title="${esc(C.dossier ?? o.dossier)}"><b>${C.dossier ? esc(nomDuChemin(C.dossier)) : '« vidéos » du projet'}</b><small>${esc(C.dossier ?? o.dossier)}</small></span>
      ${C.dossier || C.motDossier ? `<button class="btn petit" data-ex-dossier-projet>${C.dossier ? 'Revenir à « vidéos »' : 'Oublier ce dossier'}</button>` : ''}<button class="btn petit" data-ex-dossier>${C.dossier ? 'Changer…' : 'Choisir un dossier…'}</button>`;
    $('#ex-mot-dossier', f).textContent = C.motDossier || (C.dossier ? 'L’original reste aussi dans « vidéos » du projet : il sert à la miniature, à la note et au partage.' : '');
    $('#ex-ou-copies', f).textContent = C.dossier ? 'dans le même dossier' : 'dans « vidéos / par réseau »';
  };
  dessinerDossier();
  /** Dérush y pose un fichier vide, aussitôt retiré : un dossier où il ne peut pas écrire est refusé avant le rendu. */
  const verifierDossier = async (dossier) => (await api('POST', '/api/exporter/dossier', {dossier})).dossier;
  const garderDossier = async (chemin) => {
    try { C.dossier = await verifierDossier(chemin); C.motDossier = ''; prefs.ecrire('export.dossier', C.dossier ?? ''); } catch (err) { note(err.message, true); }
  };
  const choisirDossier = async (boutons) => {
    for (const b of boutons) b.disabled = true; // la fenêtre de l'ordinateur est ouverte : ni une deuxième, ni un départ sans elle
    $('#ex-mot-dossier', f).textContent = 'Choisis le dossier dans la fenêtre qui s’ouvre sur ton ordinateur…';
    try {
      const r = await choisirSurOrdinateur('export', C.dossier);
      if (r.indisponible) await feuilleParcourir({dossier: C.dossier ?? undefined, dossiers: true, pourExport: true, surDossier: async (d) => { if (d) await garderDossier(d); feuilleExporter(C); }});
      else if (r.chemins?.[0]) await garderDossier(r.chemins[0]);
    } catch (err) { note(err.message, true); }
    for (const b of boutons) b.disabled = false;
    dessinerDossier();
  };
  // le dossier retenu est peut-être sur un disque débranché : « vidéos » pour cette fois, sans l'oublier
  if (C.dossier && !reprise) {
    const retenu = C.dossier;
    verifierDossier(retenu).then((d) => ({d}), (err) => ({d: err.connexionInterrompue ? retenu : null, mot: err.connexionInterrompue ? '' : `${err.message} Pour cette fois, ta vidéo ira dans « vidéos » du projet.`}))
      .then(({d, mot = ''}) => { if (C.dossier !== retenu) return; C.dossier = d; C.motDossier = mot; dessinerDossier(); });
  }
  f.addEventListener('input', ({target}) => {
    if (target.matches('[data-ex-de]')) C.deSaisi = target.value;
    if (target.matches('[data-ex-a]')) C.finSaisie = target.value;
  });
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const s = e.target.closest('[data-ex-source]');
    // une autre vidéo : la qualité que tu préfères, si elle est possible pour elle (sinon la meilleure possible)
    if (s) { C.source = s.dataset.exSource; if (s.dataset.exVideo) C.video = s.dataset.exVideo; C.qualite = String(prefs.lire('export.qualite', '2160')); return dessiner(); }
    const q = e.target.closest('[data-ex-qualite]');
    if (q && !q.disabled) { C.qualite = q.dataset.exQualite; prefs.ecrire('export.qualite', C.qualite); return dessiner(); }
    const r = e.target.closest('[data-ex-reseau]');
    if (r) { if (C.reseaux.has(r.dataset.exReseau)) C.reseaux.delete(r.dataset.exReseau); else C.reseaux.add(r.dataset.exReseau); prefs.ecrire('export.reseaux', [...C.reseaux]); return dessiner(); }
    const lu = e.target.closest('[data-ex-lufs]')?.dataset.exLufs;
    if (lu) { C.lufs = lu; prefs.ecrire('export.lufs', lu); return dessiner(); }
    const fo = e.target.closest('[data-ex-forme]')?.dataset.exForme;
    if (fo) { if (C.formes.has(fo)) C.formes.delete(fo); else C.formes.add(fo); return dessiner(); }
    if (e.target.matches('[data-ex-passage]')) { C.passage = e.target.checked; return dessiner(); }
    if (e.target.matches('[data-ex-wav]')) { C.wav = e.target.checked; return dessiner(); }
    if (e.target.closest('[data-ex-dossier]')) return choisirDossier([...$$('#ex-dossier button', f), $('[data-go]', f)]);
    if (e.target.closest('[data-ex-dossier-projet]')) { C.dossier = null; C.motDossier = ''; prefs.ecrire('export.dossier', ''); return dessinerDossier(); }
    const go = e.target.closest('[data-go]');
    if (!go) return;
    arreterLecture();
    try {
      // le passage : les deux temps tapés (sinon tout le montage)
      if (C.source === 'timeline' && C.passage) {
        const de = lireTemps($('[data-ex-de]', f)?.value ?? '', F());
        const a = lireTemps($('[data-ex-a]', f)?.value ?? '', F());
        if (de == null || a == null || !(a > de)) return note('Le passage à exporter : un début avant la fin (ex. 00:00:05:00 à 00:00:12:00).', true);
        C.de = de; C.a = Math.min(a, seq.duree);
      }
      const plus = C.source === 'timeline' ? {lufs: C.lufs === 'tel' ? null : Number(C.lufs), formes: [...C.formes], passage: C.passage ? {de: C.de, a: C.a} : null, wav: C.wav} : {};
      go.disabled = true; // un disque réseau peut mettre du temps à répondre : un deuxième clic ne lance pas un deuxième export
      const {tache} = await api('POST', '/api/exporter/video', {source: C.source, video: C.video, qualite: Number(C.qualite), reseaux: [...C.reseaux], plateforme: styleDuProjet().plateforme, dossier: C.dossier, ...plus});
      ui.renduTache = tache;
      const nomQ = choisie()?.qualites?.find((x) => x.id === C.qualite)?.nom ?? '';
      feuille(`<h3>Export en ${esc(nomQ)}…</h3><p class="sous-titre">${C.source === 'ia' ? 'La vidéo de ton IA est rendue de nouveau, image par image, à cette taille : le même montage, des images plus fines.' : 'Ta timeline est rendue image par image, puis le son est réglé et la vidéo contrôlée.'} Tu peux masquer cette fenêtre et continuer : elle revient quand c’est prêt.</p>
        <div class="jauge"><i id="jauge-rendu" style="width:2%"></i></div><p class="dim" id="etat-rendu" style="margin-top:10px">En attente…</p>
        <div class="pied"><button class="btn" data-fermer>Masquer</button></div>`).querySelector('[data-fermer]').onclick = fermerFeuille;
      suivreFile();
    } catch (err) { go.disabled = false; note(err.message, true); }
  });
}
/** Crée la vidéo ouverte, figée au clic, puis montre le suivi (la feuille revient quand elle est prête). */
async function lancerRenduOuvert(plateforme,reutiliser=false) {
  arreterLecture();
  const projet_attendu=ui.cleProjet,video_attendue=P.sequence;
  if(!await sauver(true))return note('Enregistre le montage avant de le rendre.',true);
  try {
    const {tache} = await api('POST', '/api/rendre', {plateforme,reutiliser,projet_attendu,video_attendue});
    ui.renduTache = tache;
    const v = (P.sequences?.length ?? 1) > 1 ? P.sequences.find((x) => x.id === P.sequence) : null;
    feuille(`<h3>${v ? `Création de « ${esc(v.nom)} »…` : 'Création de la vidéo…'}</h3><p class="sous-titre">Découpe des plans, rendu image par image, réglage du son, contrôles. Tu peux masquer cette fenêtre et continuer à travailler : elle reviendra quand la vidéo sera prête.${v ? ' Elle est figée au clic : tes retouches suivantes n’y entreront pas.' : ''}</p>
      <div class="jauge"><i id="jauge-rendu" style="width:2%"></i></div><p class="dim" id="etat-rendu" style="margin-top:10px">En attente…</p>
      <div class="pied"><button class="btn" data-fermer>Masquer</button></div>`).querySelector('[data-fermer]').onclick = fermerFeuille;
    suivreFile();
  } catch (err) { note(err.message, true); }
}
/** La vidéo créée : la regarder, l'analyser, la partager. `retour` : revenir à la liste de « Créer toutes les vidéos ». */
function afficherRendu(t, {retour = null} = {}) {
  if (!retour) ui.renduTache = null;
  SRV.moteurs = {...SRV.moteurs, rendu: {...(SRV.moteurs?.rendu ?? {}), ok: true}};
  if (t.etat === 'erreur') {
    const e=feuille(`<h3>La vidéo n’a pas pu être créée</h3><p class="resultat">${esc(t.erreur)}</p><div class="pied"><button class="btn" data-diagnostic>Diagnostic</button><button class="btn principal" data-fermer>OK</button></div>`);
    e.querySelector('[data-diagnostic]').onclick=()=>realisation('diagnostic',{erreur:t.erreur});
    e.querySelector('[data-fermer]').onclick=fermerFeuille;
    return;
  }
  const r = t.resultat;
  const range = r.enregistre && !r.enregistre.erreur ? `« ${esc(nomDuChemin(r.enregistre.dossier))} »` : ''; // le dossier choisi, s'il a tout reçu
  const f = feuille(`<h3>${ic('ok')} ${r.sequence?.nom ? `« ${esc(r.sequence.nom)} » est prête` : r.qualite ? `Ta vidéo en ${esc(r.qualite)} est prête` : 'Ta vidéo est prête'}</h3><p class="sous-titre">${esc(r.reseau_nom)} · ${r.largeur} × ${r.hauteur} · ${dureeLisible(r.duree)} · ${esc(r.taille_lisible)}</p>
    <div class="resultat-video${r.largeur > r.hauteur ? ' large' : ''}"><video src="/video?nom=${encodeURIComponent(r.nom)}&j=${JETON}" controls playsinline></video>
      <div class="verifs" style="margin:0">${range ? `<div class="verif petit ok">${ic('dossier')}<div class="espace">Enregistrée dans ${range}<small>${esc(r.enregistre.fichiers.map(nomDuChemin).join(', '))}</small></div></div>` : ''}${r.controles.map((c) => `<div class="verif petit ${c.ok ? (c.info ? 'info' : 'ok') : 'attention'}">${ic(c.ok ? 'ok' : 'attention')}<div class="espace">${esc(c.t)}${c.d ? `<small>${esc(c.d)}</small>` : ''}</div></div>`).join('')}
      ${(r.avertissements ?? []).map((a) => `<div class="verif petit attention">${ic('attention')}<div class="espace">${esc(a)}</div></div>`).join('')}
      ${r.copies?.length ? `<div class="verif petit info">${ic('dupliquer')}<div class="espace">Une copie par réseau : ${esc(r.copies.map((c) => NOMS_COPIES[c.reseau] ?? c.reseau).join(', '))}<small>Dans ${range || '« vidéos / par réseau »'}.</small></div></div>` : ''}</div></div>
    ${r.fragments?`<p class="real-aide">${r.fragments.repli?'La réutilisation était indisponible. Le film a été rendu en entier.':esc(r.fragments.reprises)+' images reprises sur '+esc(r.fragments.images)+' · '+esc(r.fragments.calculees)+' recalculées.'}</p>`:''}
    <div class="real-ligne"><button class="btn petit" data-relire>Vérifier le brief</button><button class="btn petit" data-retouches>Voir les retouches</button></div>
    <div class="apres-rendu">${boutonNote(r.nom, {grand: true, duree:r.duree})}
      <div class="ar-suite"><button class="btn" data-miniature title="Composer la miniature de cette vidéo">${ic('image')}Miniature</button><button class="btn" data-partager title="Légendes, hashtags, bon moment et publication">${ic('publier')}Partager</button></div></div>
    <div class="pied">${retour ? `<button class="btn" data-retour>${ic('retour')}Toutes les vidéos</button>` : ''}<button class="btn" data-finder>${ic('finder')}Afficher dans le dossier</button><span class="espace"></span><button class="btn" data-ia>${ic('etincelle', 'plein')}Aller plus loin avec l’IA</button><button class="btn principal" data-fermer>OK</button></div>`, true);
  const vid = f.querySelector('video');
  f.querySelector('[data-relire]').onclick=()=>{vid.pause();realisation('brief',{nom:r.nom});};
  f.querySelector('[data-retouches]').onclick=()=>{vid.pause();realisation('retouches',{nom:r.nom});};
  if (retour) f.querySelector('[data-retour]').onclick = () => { vid.pause(); retour(); };
  vid.addEventListener('loadedmetadata', () => { vid.currentTime = Math.min(1.5, vid.duration / 3); }, {once: true});
  f.querySelector('[data-fermer]').onclick = fermerFeuille;
  f.querySelector('[data-finder]').onclick = () => api('POST', '/api/ouvrir', {chemin: r.enregistre?.fichiers[0] ?? r.video}).catch((e) => note(e.message, true));
  f.querySelector('[data-ia]').onclick = () => { fermerFeuille(); montrerClaude(true); };
  // le bouton de note est redessiné quand la note arrive : le clic s'écoute sur ce qui l'entoure
  f.querySelector('.apres-rendu').addEventListener('click', (e) => { if (e.target.closest('.note-video')) { vid.pause(); fermerFeuille(); noterVideo(r.nom); } });
  relireNotes();
  f.querySelector('[data-miniature]').onclick = () => { vid.pause(); miniatures(r.nom); };
  f.querySelector('[data-partager]').onclick = () => { vid.pause(); fermerFeuille(); PUB.ouvrir(r.nom, 'partage'); };
}

// =====================================================================
// Demander à Claude : on écrit ce qu'on veut, Claude Code monte la vidéo dans le dossier du projet
// =====================================================================
const prefs = {
  /** Un réglage gardé par la fenêtre. Une liste revient en liste (même gardée en texte par une version d'avant). */
  lire(k, d) {
    let brut = null;
    try { brut = localStorage.getItem(`derush.${k}`); } catch { return d; }
    if (brut == null) return d;
    if (!Array.isArray(d)) return brut;
    try { const v = JSON.parse(brut); if (Array.isArray(v)) return v; } catch { /* l'ancienne forme : « tiktok,youtube » */ }
    return brut.split(',').map((x) => x.trim()).filter(Boolean);
  },
  ecrire(k, v) { try { localStorage.setItem(`derush.${k}`, Array.isArray(v) ? JSON.stringify(v) : v); } catch { /* stockage indisponible */ } },
};
/** Une illustration animée (dessinée dans index.html), recopiée dans la page pour que ses animations tournent. */
function ill(nom) {
  const s = document.getElementById(`ill-${nom}`);
  return s ? `<svg viewBox="${s.getAttribute('viewBox')}" aria-hidden="true">${s.innerHTML}</svg>` : '';
}
const FLECHE = '<div class="fleche"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></div>';
const geste = (dessin, num, titre, texte, plus = '') => `<div class="geste">${ill(dessin)}${num ? `<span class="num">${num}</span>` : ''}<b>${titre}</b><small>${texte}</small>${plus}</div>`;
/** Les trois gestes de Dérush, en images : déposer, couper (ou pas), demander. */
const guideGestes = () => `<div class="guide">${geste('rushes', '01', 'Dépose', 'Tes vidéos, tes sons, tes photos. Même sans rien trier.')}${FLECHE}${geste('coupe', '02', 'Coupe, ou pas', 'Garde les bons passages. Ou ne touche à rien : ton IA choisira.')}${FLECHE}${geste('claude', '03', 'Demande', 'Écris ce que tu veux, joins tes références. Ton IA monte, et publie si tu veux.')}</div>`;

// ——— l'IA qui monte : Claude (compte Claude) ou Codex (compte ChatGPT) ———
// Les logos viennent de Simple Icons (CC0, public/logos : voir LISEZMOI.md pour la version de chacun) ; seuls les outils
// qui n'ont pas de logo à eux (Real SFX, Earshot…) gardent un picto.
const LOGOS = {openverse: 'openverse', claude: 'claude', anthropic: 'anthropic', codex: 'openai', openai: 'openai', chatgpt: 'openai', whisper: 'openai', gemini: 'googlegemini', google: 'google',
  elevenlabs: 'elevenlabs', drive: 'googledrive', treg: 'treg', tiktok: 'tiktok', youtube: 'youtubeshorts', 'youtube-film':'youtube', instagram: 'instagram', linkedin: 'linkedin', facebook: 'facebook', x: 'x',
  blender: 'blender', hyperframes: 'hyperframes.png', github: 'github', ffmpeg: 'ffmpeg', python: 'python', node: 'nodedotjs', git: 'git', chrome: 'googlechrome', apple: 'apple', macos: 'macos', linux: 'linux', windows: 'windows',
  higgsfield: 'higgsfield', premiere: 'adobepremierepro', resolve: 'davinciresolve', revolut: 'revolut'};
const PICTOS = {realsfx: 'vague', earshot: 'oreille', sons: 'onde', remotion: 'film', maj: 'maj', competences: 'outil', effaceur: 'baguette', rife: 'horloge', realesrgan: 'loupe', local: 'oeil'};
/**
 * Un logo sur sa pastille claire : les logos noirs (TikTok, GitHub…) restent lisibles sur le fond sombre.
 * La clé peut venir d'un fichier écrit par l'IA (un réseau dans la recette, une médiane) : seule une clé connue, ou un
 * simple mot, entre dans le HTML ; tout le reste devient « inconnu » (jamais un attribut ou une balise de plus).
 */
const logo = (cle, taille = 22, cls = '') => {
  const k = typeof cle === 'string' && /^[a-z0-9-]{1,30}$/.test(cle) ? cle : 'inconnu';
  const t = Number(taille) || 22;
  return Object.hasOwn(LOGOS, k)
    ? `<span class="logo l-${k} ${cls}" style="--t:${t}px"><img src="/logos/${LOGOS[k]}${/\.png$/.test(LOGOS[k]) ? '' : '.svg'}" alt="" draggable="false"></span>`
    : `<span class="logo picto p-${k} ${cls}" style="--t:${t}px">${ic(Object.hasOwn(PICTOS, k) ? PICTOS[k] : 'etincelle')}</span>`;
};
const moteurIA = () => ui.claude?.ia?.choisi ?? SRV.moteurs?.ia_choisie ?? 'claude';
const NOMS_IA = {claude: 'Claude', codex: 'Codex', gemini: 'Gemini'};
const COMPTES_IA = {claude: {compte: 'Utilise un compte avec accès à Claude Code.', relie: 'connecté à Claude'}, codex: {compte: 'Utilise ton compte ChatGPT. Les limites dépendent de ton offre.', relie: 'connecté à ChatGPT'},
  gemini: {compte: 'Utilise ton compte Google avec Antigravity (agy). Les modèles dépendent de ton compte.', relie: 'connecté à Google'}};
const nomIA = (m = moteurIA()) => NOMS_IA[m] ?? 'Claude';
const iaPrete = (m = moteurIA()) => !!ui.claude?.[m]?.ok;
const qualiteIA = () => ui.claude?.ia?.qualite ?? 'max';
/** Le modèle choisi à la main pour l'IA (null : selon le niveau). */
const modeleIA = (m = moteurIA()) => ui.claude?.ia?.modeles?.[m] ?? (m === 'claude' && ui.claude?.modeles?.[ui.claude?.ia?.modele] ? ui.claude.ia.modele : null);
const compteChatgpt = c => c?.comptes?.codex?.find(k => k.actif)?.id;
const ficheCodex = () => modeleDuCompte(ui.claude?.modeles_ia?.codex, modeleIA('codex'));
const nomModeleIA = (m = moteurIA()) => (m === 'codex' ? ficheCodex() : (ui.claude?.modeles_ia?.[m] ?? []).find(x => x.id === modeleIA(m)))?.nom ?? null;
const entendMontage = () => moteurIA() === 'codex' && iaPrete() && !!ficheCodex()?.entrees?.includes('audio');
const nomMonteur = () => [moteurIA() === 'codex' ? 'ChatGPT' : nomIA(), nomModeleIA()].filter(Boolean).join(' · ');
/**
 * La rangée « Modèle » de l'IA choisie, tenue à jour en direct (lib/modeles-ia.mjs) : Claude (sa liste), Codex (le
 * catalogue de ton compte ChatGPT), Gemini (les familles de ton compte Google). Auto suit le niveau ; « Nouveau » marque
 * un modèle apparu dans la semaine.
 */
const rangeeModele = (moteur, liste, choisi, cx = false) => {
  const auto = moteur === 'codex' ? `le modèle par défaut de Codex${liste?.[0] ? ` (${liste[0].nom})` : ''}` : moteur === 'gemini' ? 'le plus fort de ton compte, selon le niveau' : 'Opus 5.6, ou Sonnet 5.6 au niveau Rapide';
  const nom = (liste ?? []).find((m) => m.id === choisi)?.nom;
  return `<div class="cx-qualite cx-modele"><span>Modèle</span><div class="segmente">${[{id: '', nom: 'Auto', aide: auto}, ...(liste ?? [])]
    .map((m) => `<button ${cx ? 'data-cx="ia/choisir" ' : ''}data-modele="${esc(m.id)}" data-moteur-modele="${esc(moteur)}"${(choisi ?? '') === m.id ? ' class="actif"' : ''} title="${esc(m.aide ?? '')}">${esc(m.nom)}${m.nouveau ? '<i class="nouveau">Nouveau</i>' : ''}</button>`).join('')}</div><small>${esc(nom ? `${nom} monte, au niveau de soin choisi.` : `Auto : ${auto}.`)}</small></div>`;
};
/** Les vitesses de Codex, dites en français (« Fast » : Rapide ; « 2x speed, increased usage » : 2× plus vite…). */
const nomVitesse = (x) => (!x ? 'Normale' : x.id === 'priority' || /^fast$/i.test(x.nom) ? 'Rapide' : x.id === 'ultrafast' || /ultra/i.test(x.nom) ? 'Ultra-rapide' : x.nom);
const aideVitesse = (x) => {
  const a = String(x?.aide ?? '');
  const fois = /(\d+(?:\.\d+)?)x speed/i.exec(a)?.[1];
  return [fois ? `${fois.replace('.', ',')}× plus vite` : x?.id === 'ultrafast' ? 'les réponses les plus rapides' : 'plus vite', /increased usage/i.test(a) || x?.id === 'ultrafast' ? 'use ton quota plus vite' : ''].filter(Boolean).join(', ');
};
/** La vitesse de Codex choisie (null : normale), si le modèle qui monte la propose. */
const vitesseIA = (m = moteurIA()) => {
  if (m !== 'codex') return null;
  const mo = ficheCodex();
  return mo?.vitesses?.find((v) => v.id === ui.claude?.ia?.vitesse_codex) ?? null;
};
/**
 * La rangée « Vitesse » de Codex : normale, ou une des vitesses du modèle choisi (Rapide : 2× plus vite, en usant le
 * quota plus vite ; Ultra-rapide pour certains). Rien si le modèle n'en propose pas.
 */
const rangeeVitesse = (liste, choisi, vitesse, cx = false) => {
  const m = (liste ?? []).find((x) => x.id === choisi) ?? (choisi ? null : liste?.[0]);
  const v = m?.vitesses ?? [];
  if (!v.length) return '';
  const actuelle = v.find((x) => x.id === vitesse) ?? null;
  return `<div class="cx-qualite cx-modele cx-vitesse"><span>Vitesse</span><div class="segmente">${[{id: '', nom: 'Normale', aide: 'La vitesse habituelle, le quota habituel.'}, ...v]
    .map((x) => `<button ${cx ? 'data-cx="ia/choisir" ' : ''}data-vitesse="${esc(x.id)}"${(actuelle?.id ?? '') === x.id ? ' class="actif"' : ''} title="${esc(x.id ? aideVitesse(x) : x.aide)}">${esc(x.id ? nomVitesse(x) : 'Normale')}</button>`).join('')}</div><small>${esc(actuelle ? `${nomVitesse(actuelle)} : ${aideVitesse(actuelle)}.` : 'Normale : la vitesse habituelle, le quota habituel.')}</small></div>`;
};
/**
 * Le mode persistant de ChatGPT (GPT-6.3 Astra) : il ne s'arrête pas à sa première vidéo, il la regarde, l'écoute, la
 * corrige et recommence, jusqu'à la durée choisie. Il use bien plus de forfait : il se choisit ici pour UNE demande (la
 * prochaine), et la fenêtre l'oublie dès qu'elle est partie. Rien n'est gardé dans les réglages.
 */
const modelePersistant = () => {
  const mo = ficheCodex();
  return mo?.persistant ? mo : null;
};
const persistantIA = (m = moteurIA()) => (m === 'codex' && ui.persistant && ui.claude?.codex?.ok && modelePersistant() ? ui.persistant : null);
const dureePersistant = (min) => (min >= 60 ? `${String(min / 60).replace('.', ',')} h` : `${min} min`);
const heureCourte = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`; };
const rangeePersistant = () => {
  if (!modelePersistant()) {
    if (modeProjet() !== 'longue') return '';
    const modele = ui.claude?.modeles_ia?.codex?.find(x=>x.persistant);
    return `<p class="sous-titre">Mode persistant · ${modele ? 'Choisis '+esc(modele.nom || modele.id)+' dans ChatGPT pour autoriser plusieurs passes.' : 'Le modèle choisi ne propose pas cette option. Tu peux monter le film par chapitres.'}</p>`;
  }
  const choisi = persistantIA('codex') ?? 0;
  return `<div class="cx-qualite cx-modele cx-persistant"><span>Mode persistant</span><div class="segmente">${[0, 15, 30, 60, 120, 240]
    .map((n) => `<button data-persistant="${n}"${choisi === n ? ' class="actif"' : ''} title="${n ? `Pour ta prochaine demande : ${dureePersistant(n)} au plus` : 'Il livre sa vidéo dès qu’il la juge bonne'}">${n ? dureePersistant(n) : 'Non'}</button>`).join('')}</div><small>${esc(choisi
    ? `Mode persistant pour cette demande uniquement. ChatGPT vérifie et corrige son rendu pendant ${dureePersistant(choisi)} au maximum. Il consomme davantage de forfait.`
    : modeProjet()==='longue' ? 'Facultatif pour un film en plusieurs chapitres. ChatGPT peut revoir et corriger le rendu pendant 4 h au plus. Réserve du forfait pour ces passes. La limite vaut pour la prochaine demande.'
    : 'Le mode persistant permet plusieurs passes de correction. Il consomme davantage de forfait et concerne uniquement la prochaine demande.')}</small></div>`;
};
/** L'heure où un quota se recharge, dite simplement : « à 14 h 10 », « demain à 9 h », « mar. 25 nov. à 13 h ». */
function quandRecharge(iso) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const h = `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`;
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  if (d.toDateString() === new Date().toDateString()) return `à ${h}`;
  if (d.toDateString() === demain.toDateString()) return `demain à ${h}`;
  return `${d.toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'})} à ${h}`;
}
const prixUsd = (usd) => `${Number(usd ?? 0).toLocaleString('fr-FR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} $`;
/**
 * Le quota d'une IA, sur sa carte : chaque fenêtre (5 heures, semaine), sa part utilisée et sa recharge ; « atteint »
 * quand il l'est. Claude les annonce pendant son travail, Codex les donne à la demande, Gemini ne les donne pas.
 */
function blocQuota(q, m, {verifier = false} = {}) {
  const bouton = verifier && m !== 'gemini' ? `<button class="lien-btn" data-cx-quota="${m}" title="${m === 'claude' ? 'Une toute petite demande à Claude, pour relire ses quotas' : 'Relire les quotas de ton compte ChatGPT (rien n’est consommé)'}">Revérifier</button>` : '';
  if (!q?.connu) {
    const t = m === 'claude' ? 'Quota : il s’affiche pendant le prochain travail de Claude.' : m === 'codex' ? 'Quota : Dérush le lit…' : 'Quota : Google ne le donne pas ; Dérush te dit s’il est atteint.';
    return `<div class="quota inconnu"><small>${esc(t)}</small>${bouton}</div>`;
  }
  if (q.statut === 'atteint') return `<div class="quota atteint"><small><b>Quota atteint</b>${q.recharge ? ` · se recharge ${esc(quandRecharge(q.recharge))}` : ''}</small>${bouton}</div>`;
  const fen = (q.fenetres ?? []).map((x) => `<span class="q-fen" title="${esc(`${x.nom} : ${x.pourcent} % utilisés${x.recharge ? `, se recharge ${quandRecharge(x.recharge)}` : ''}`)}"><b>${esc(x.nom)}</b><i class="q-barre"><i class="${x.pourcent >= 90 ? 'rouge' : x.pourcent >= 70 ? 'orange' : ''}" style="width:${Math.max(2, x.pourcent)}%"></i></i><em>${esc(x.pourcent)} %</em>${x.recharge ? `<small>se recharge ${esc(quandRecharge(x.recharge))}</small>` : ''}</span>`).join('');
  return `<div class="quota${q.statut === 'presque' ? ' presque' : ''}">${fen || '<small>Quota : rien d’annoncé pour l’instant.</small>'}${q.forfait ? `<small class="dim">Forfait ${esc(q.forfait.charAt(0).toUpperCase() + q.forfait.slice(1))}</small>` : ''}${bouton}</div>`;
}
// ——— plusieurs comptes par IA (lib/comptes.mjs) : ChatGPT et Claude, au clic, jamais tout seul ———
const NOMS_COMPTE_IA = {claude: 'Claude', codex: 'ChatGPT'};
/** Le quota d'un compte en quelques mots : « 5 heures : 34 % · Semaine : 12 % », « quota atteint, se recharge… ». */
function quotaEnBref(q) {
  if (!q) return 'quota pas encore lu';
  if (q.statut === 'atteint') return `quota atteint${q.recharge ? `, se recharge ${quandRecharge(q.recharge)}` : ''}`;
  return (q.fenetres ?? []).slice(0, 2).map((x) => `${x.nom} : ${x.pourcent} %`).join(' · ') || 'quota pas encore annoncé';
}
/**
 * Les autres comptes de cette IA qui peuvent prendre la suite : pas celui qui est à bout (`sauf`, sinon celui qui
 * travaille), connectés (ou pas encore vérifiés : Dérush vérifie au clic), pas à bout eux-mêmes, et pas le double d'un
 * autre (« meme_que » : le même compte, donc le même quota).
 */
function comptesDispo(comptes, m, sauf = null) {
  const liste = comptes?.[m] ?? [];
  const exclu = sauf ?? liste.find((k) => k.actif)?.id ?? 'principal';
  return liste.filter((k) => k.id !== exclu && k.connecte !== false && k.quota?.statut !== 'atteint' && !k.meme_que);
}
/**
 * Les comptes d'une IA, sur sa carte : chacun avec son quota ; la personne choisit celui qui travaille (« Utiliser »).
 * Un seul compte : un simple lien pour en ajouter un autre. Rien n'est changé sans son clic.
 */
function blocComptes(d, m) {
  if (!NOMS_COMPTE_IA[m]) return '';
  const x = d[m] ?? {};
  const liste = d.comptes?.[m] ?? [];
  // un autre compte : seulement pour une IA déjà connectée (ou qui en a déjà plusieurs, pour revenir au principal)
  if (liste.length < 2 && !x.ok) return '';
  const nom = NOMS_COMPTE_IA[m];
  const ajout = ui.cxNouveauCompte === m
    ? `<div class="cpt-nouveau"><div class="tg-cle"><input id="cx-cpt-nom" maxlength="40" value="${esc(`Compte ${Math.max(2, liste.length + 1)}`)}" aria-label="Le nom de ce compte" spellcheck="false"><button class="btn bleu petit" data-cx-compte="creer" data-ia="${m}">Me connecter</button><button class="lien-btn" data-cx-compte="annuler">Annuler</button></div>
      <small class="dim">${esc(`Un autre compte ${nom} à toi (perso, asso…) : la page de connexion s’ouvre, connecte-toi avec CE compte. Dérush n’en change jamais tout seul. Les conditions d’OpenAI et d’Anthropic interdisent de multiplier les comptes pour contourner leurs limites.`)}</small></div>`
    : `<button class="lien-btn cpt-ajouter" data-cx-compte="ajouter" data-ia="${m}" title="${esc(`Ajouter un autre compte ${nom} : quand l’un est à bout, Dérush te proposera de continuer avec l’autre`)}">${ic('plus')}${esc(`Un autre compte ${nom}`)}</button>`;
  if (liste.length < 2) return `<div class="comptes seul">${ajout}</div>`;
  const lignes = liste.map((k) => {
    const etat = k.connecte === false ? (k.lien ? 'connexion en cours…' : 'pas connecté') : k.actif ? 'utilisé' : k.connecte ? 'connecté' : '…';
    const forfait = k.forfait ? ` · ${k.forfait.charAt(0).toUpperCase()}${k.forfait.slice(1)}` : '';
    const renommer = ui.cxRenommer === `${m}:${k.id}`;
    const titre = renommer
      ? `<span class="tg-cle"><input id="cx-cpt-renom" maxlength="40" value="${esc(k.nom)}" aria-label="Le nom de ce compte" spellcheck="false"><button class="btn petit" data-cx-compte="renommer-ok" data-ia="${m}" data-id="${k.id}">OK</button></span>`
      : `<b>${esc(k.nom)}</b><button class="lien-btn discret" data-cx-compte="renommer" data-ia="${m}" data-id="${k.id}" title="Renommer ce compte">${ic('crayon')}</button>`;
    const actions = k.connecte === false
      ? `${k.lien ? `<button class="lien-btn" data-cx-compte="lien" data-ia="${m}" data-id="${k.id}" title="Copier le lien de connexion, à ouvrir dans une fenêtre privée ou un autre profil de ton navigateur">Copier le lien</button>` : ''}<button class="btn petit" data-cx-compte="connecter" data-ia="${m}" data-id="${k.id}">Me connecter</button>`
      : k.actif ? `<span class="etiq ok">${ic('coche')}Utilisé</span>` : `<button class="btn petit" data-cx-compte="choisir" data-ia="${m}" data-id="${k.id}" title="Dérush travaillera avec ce compte, jusqu’à ce que tu en choisisses un autre">Utiliser</button>`;
    const retirer = k.principal ? '' : `<button class="lien-btn discret" data-cx-compte="retirer" data-ia="${m}" data-id="${k.id}" title="Le déconnecter et le retirer de Dérush">Retirer</button>`;
    const relire = k.connecte && !k.actif ? `<button class="lien-btn discret" data-cx-quota="${m}" data-compte="${k.id}" title="${m === 'claude' ? 'Une toute petite demande à Claude avec ce compte, pour relire ses quotas' : 'Relire les quotas de ce compte (rien n’est consommé)'}">Revérifier</button>` : '';
    return `<div class="cpt${k.actif ? ' actif' : ''}${k.connecte === false ? ' manque' : ''}"><i class="cpt-point"></i><div class="cpt-txt"><div class="cpt-nom">${titre}</div><small>${esc(`${etat}${forfait}${k.connecte && !k.actif ? ` · ${quotaEnBref(k.quota)}` : ''}`)}</small>${k.meme_que ? `<small class="attention">${esc(`C’est le même compte que « ${k.meme_que} » : ton navigateur t’a reconnecté à celui-là. Retire-le, puis ajoute-le de nouveau en ouvrant le lien de connexion dans une fenêtre privée.`)}</small>` : ''}</div><div class="cpt-act">${actions}${relire}${retirer}</div></div>`;
  }).join('');
  return `<div class="comptes"><div class="cpt-tete"><b>${esc(`Tes comptes ${nom}`)}</b><small>Dérush n’en change jamais tout seul.</small></div>${lignes}${ajout}</div>`;
}
/**
 * Le forfait d'une IA (Claude, ChatGPT) est épuisé au moment d'envoyer : la suite au choix. Un autre compte, le crédit
 * API ou une autre IA ne sont jamais pris sans ce clic ; en Mode Hollywood, `relais` : l'IA de l'équipe qui monterait
 * à sa place. Renvoie « compte:<id> », « relais », « api », « autre », « envoyer », ou null (fermé : rien ne part).
 */
function choixForfaitEpuise(m = 'claude', {relais = null} = {}) {
  return new Promise((ok) => {
    const c = ui.claude ?? {};
    const q = c.quotas?.[m] ?? {};
    const api = m === 'claude' && c.claude_api?.ok;
    const dispo = comptesDispo(c.comptes, m).slice(0, 3);
    // un compte ChatGPT à bout qui a des crédits achetés : ChatGPT continuerait en les dépensant. C'est dit, et choisi.
    const credits = m === 'codex' && q.credits != null ? String(q.credits) : null;
    const solde = credits && Number(credits) > 0 ? ` (il en reste ${Number(credits).toLocaleString('fr-FR', {maximumFractionDigits: 2})})` : '';
    let choix = null;
    const options = [dispo.length ? `continuer avec ton compte ${dispo.map((k) => `« ${k.nom} »`).join(' ou ')}` : null, relais ? `laisser ${nomIA(relais)} monter (Mode Hollywood)` : null,
      api ? (relais ? `faire monter ${nomIA(m)} avec ton crédit API (payé à l’usage, pour cette demande seulement)` : 'continuer avec ton crédit API (payé à l’usage, pour cette demande seulement)') : null,
      relais ? null : 'choisir une autre IA', relais ? null : credits != null ? `envoyer avec les crédits ChatGPT de ce compte${solde} : ils seront dépensés` : 'envoyer quand même'].filter(Boolean);
    const phrase = options.length > 1 ? `Tu peux ${options.slice(0, -1).join(', ')} ou ${options.at(-1)}.` : `Tu peux ${options[0]}.`;
    const f = feuille(`<h3>${esc(`Ton forfait ${nomIA(m)} est épuisé`)}</h3><p class="sous-titre">${esc(q.recharge ? `Il se recharge ${quandRecharge(q.recharge)}.` : 'Il se recharge bientôt.')} ${esc(phrase)}</p>
      <div class="pied">${dispo.map((k) => `<button class="btn bleu" data-choix="compte:${esc(k.id)}">${ic('prise')}${esc(`Avec « ${k.nom} »`)}</button>`).join('')}${relais ? `<button class="btn${dispo.length ? '' : ' bleu'}" data-choix="relais">${esc(`${nomIA(relais)} monte`)}</button>` : ''}${api ? `<button class="btn${dispo.length || relais ? '' : ' bleu'}" data-choix="api" title="Payé à l’usage, pour cette demande seulement">${ic('etincelle', 'plein')}${esc(relais ? `${nomIA(m)}, avec mon crédit API` : 'Avec mon crédit API')}</button>` : ''}${relais ? '' : `<button class="btn" data-choix="autre">${ic('prise')}Une autre IA</button><span class="espace"></span><button class="btn" data-choix="envoyer"${credits != null ? ' title="ChatGPT continue avec les crédits achetés de ce compte, pour cette demande"' : ''}>${credits != null ? 'Avec mes crédits ChatGPT' : 'Envoyer quand même'}</button>`}</div>`);
    f.classList.add('forfait');
    f.avantFermeture = () => { ok(choix); };
    f.addEventListener('click', (e) => { const k = e.target.closest('[data-choix]')?.dataset.choix; if (!k) return; choix = k; fermerFeuille(); });
  });
}
const RESEAUX_UI = {tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram Reels', linkedin: 'LinkedIn'};
const ETATS_PUB = {publie: 'Publiée', brouillon: 'Brouillon dans ta boîte', en_cours: 'En cours', echec: 'Pas publiée'};
/** Le format d'une vidéo, dit simplement (9:16, 16:9…). */
const ratioDe = (l, h) => Object.values(FORMATS).find((f) => Math.abs(f.largeur / f.hauteur - l / h) < 0.02)?.ratio ?? `${l}×${h}`;
const minSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let minuterieClaude = null;
let chargementClaude = null;
let claudeARelire = false; // une relecture demandée pendant qu'une autre était en route (relireClaudeEnSuite)

// ——— adresses des fichiers de la conversation (le jeton est dans l'adresse : les balises <img> n'ont pas d'en-tête) ———
const urlPiece = (id, quoi = 'apercu') => `/claude/piece/${encodeURIComponent(id).replaceAll("'", '%27')}/${quoi}?j=${JETON}&p=${ui.cleProjet ?? ''}`;
const urlDirect = (r, n) => `/claude/direct/${encodeURIComponent(r.id)}/f-${String(n).padStart(5, '0')}.jpg?j=${JETON}&p=${ui.cleProjet ?? ''}`;
const urlVue = (n) => `/claude/vue/${n}?j=${JETON}&p=${ui.cleProjet ?? ''}`;
const urlVideo = (nom) => `/video?nom=${encodeURIComponent(nom)}&j=${JETON}&p=${ui.cleProjet ?? ''}`;
const urlCreation = (id) => `/creation/${encodeURIComponent(id)}?j=${JETON}&p=${ui.cleProjet ?? ''}`;
const ICONES_PIECE = {image: 'image', video: 'film', son: 'onde', pdf: 'texte', police: 'titre', archive: 'dossier', '3d': 'cube', design: 'palette', document: 'texte', autre: 'trombone'};
const piecesEnAttente = () => (ui.claude?.pieces ?? []).filter((x) => x.message == null);
const piecesEnvoyees = () => (ui.claude?.pieces ?? []).filter((x) => x.message != null);
/** Le rendu en cours (ou le dernier) de Claude : ses petites images arrivent au fur et à mesure. */
const dernierRendu = (c = ui.claude) => c?.en_cours?.direct?.rendus?.at(-1) ?? null;
const renduActif = (r) => !!r && !['fini', 'erreur'].includes(r.etape);

/** Relit où en est Claude : la conversation, les pièces jointes, les vidéos livrées, le travail en cours. */
function chargerClaude(force = false) {
  if (!P || ui.ecran !== 'montage' || ui.remplacee) return;
  if (chargementClaude) return chargementClaude;
  const avant = ui.claude, projet = ui.cleProjet;
  // Une lecture commencée dans un autre projet ne doit pas remplacer sa conversation.
  const ici = () => ui.ecran === 'montage' && !ui.remplacee && ui.cleProjet === projet;
  chargementClaude = api('GET', `/api/claude${force ? `?force=${force === true ? 1 : encodeURIComponent(force)}` : ''}`)
    .then(etat => { if (ici()) ui.claude = versionsSures(etat); })
    .catch(() => { /* le prochain tour réessaie */ })
    .then(() => {
      if (ici()) apresClaude(avant);
      else if (P && ui.ecran === 'montage' && !ui.remplacee) claudeARelire = true;
    })
    .finally(() => {
      chargementClaude = null;
      if (claudeARelire) { claudeARelire = false; return chargerClaude(); }
    });
  return chargementClaude;
}
/**
 * Relit l'écran de l'IA après un changement de la timeline (une autre vidéo ouverte, une vidéo de l'IA devenue une vidéo
 * du projet). Une relecture déjà en route est partie avant ce changement : une autre la suit, sinon l'écran de l'IA
 * dirait encore « Mettre dans ma timeline » sous une vidéo qui y est déjà.
 */
function relireClaudeEnSuite() {
  if (chargementClaude) claudeARelire = true;
  return chargerClaude();
}
/**
 * Les versions viennent de claude/etat.json, un fichier du projet (un projet reçu peut l'avoir réécrit) : une version
 * sans vrai numéro, ou dont une vidéo n'est pas un simple .mp4 du dossier vidéos/, ne s'affiche pas. Dérush n'en écrit
 * jamais d'autre (« titre-claude-v3.mp4 »).
 */
function versionsSures(c) {
  const sure = (nom) => typeof nom === 'string' && /^[^/\\]+\.mp4$/i.test(nom);
  if (c) c.versions = (c.versions ?? []).filter((v) => Number.isInteger(v?.n) && v.videos?.length && v.videos.every((x) => sure(x?.nom)) && (v.nom == null || sure(v.nom)));
  return c;
}
function apresClaude(avant) {
  const c = ui.claude;
  if (!c) return;
  if (avant && compteChatgpt(avant) !== compteChatgpt(c)) {
    ui.persistant = null;
    ui.modelesIaVus = 0;
    if (c.codex?.ok && moteurIA() === 'codex') rafraichirModelesIA();
  }
  // la note des vidéos livrées se relit dès que leur liste change (une nouvelle version, un autre projet)
  const livrees = `${ui.cleProjet}\n${c.versions.flatMap((v) => v.videos.map((x) => x.nom)).join('\n')}`;
  if (livrees !== NOTES.livrees) { NOTES.livrees = livrees; relireNotes(); }
  if (!c.en_cours?.ecoute) ui.apresTravail = false;
  clearTimeout(minuterieClaude);
  // pendant le travail on suit de près (encore plus pendant un rendu), et tant que des pièces jointes se préparent
  if (c.en_cours) minuterieClaude = setTimeout(chargerClaude, renduActif(dernierRendu(c)) ? 800 : 1400);
  else if (c.pieces.some((x) => x.en_preparation)) minuterieClaude = setTimeout(chargerClaude, 1500);
  $('#ecran-montage').classList.toggle('claude-travaille', !!c.en_cours);
  $('#b-claude span').textContent = c.en_cours ? `${nomIA(c.en_cours.moteur)} travaille…` : 'Demander à l’IA';
  if (avant?.en_cours && !c.en_cours) {
    const dernier = c.echanges.at(-1);
    const qui = nomIA(dernier?.moteur);
    natif('attention');
    if (dernier?.role === 'claude' && dernier.version) {
      const n = c.versions.find((x) => x.n === dernier.version)?.videos.length ?? 1;
      note(n > 1 ? `Tes ${n} vidéos sont prêtes. Regarde-les, puis dis à ${qui} ce qu’il faut changer.` : `Ta vidéo est prête. Regarde-la, puis dis à ${qui} ce qu’il faut changer.`, false, true);
      montrerVue('claude', dernier.version, 0);
    } else if (dernier?.publications?.length) note(`Publication : ${dernier.publications.map((p) => `${RESEAUX_UI[p.reseau] ?? p.reseau} ${(ETATS_PUB[p.etat] ?? p.etat).toLowerCase()}`).join(', ')}.`, false, dernier.publications.some((p) => p.etat === 'publie' || p.etat === 'brouillon'));
    else if (dernier?.arret) note(`${qui} s’est arrêté.`);
    else if (dernier?.erreur) note(`${qui} n’a pas pu finir. Le détail est dans la conversation.`, true);
    else note(`${qui} a répondu.`, false, true);
    ui.depart = null;
    // 12.1 : l'IA a monté dans la timeline pendant ce travail : on peut tout remettre comme avant, d'un geste
    const avantD = ui.avantDemande;
    ui.avantDemande = null;
    if (avantD && avantD.cle === ui.cleProjet && P && instantane() !== avantD.avant) {
      suiviTimeline = {avant: avantD.avant, debut: Date.now(), fini: true};
      panneauTimeline({etat: 'fini', moteur: dernier?.moteur, nom_ia: qui, reponse: {fait: `${qui} a monté dans ta timeline : tout se retouche à la main. « Tout annuler » remet ton montage d’avant la demande.`}});
    }
    chargerRetours();
    // une vidéo livrée a sa fiche : ses pouces, sa série, sa publication à suivre
    chargerNotes();
    // l'IA a pu écrire le texte de la voix off ou poser ses questions (rangés par Dérush à la fin) : le micro s'allume
    VO.charger();
  }
  // un rendu commence : le lecteur le montre en direct (sauf si on regarde déjà autre chose)
  const r = dernierRendu(c);
  if (r && renduActif(r) && r.images.length && ui.directAuto !== r.id) {
    ui.directAuto = r.id;
    if (!prog.lecture && ui.mode === 'montage' && !(ui.vue === 'claude' && !$('#v-claude').paused)) montrerVue('direct');
  }
  if (ui.vue === 'direct' && !c.en_cours) montrerVue(c.versions.length ? 'claude' : 'montage');
  if (ui.vue === 'claude' && !c.versions.some((v) => v.n === ui.versionVue)) montrerVue(c.versions.length ? 'claude' : 'montage');
  majVueSwitch();
  rendreClaude();
  majDirect();
  rendreClaudePiste();
}

/** Des demandes toutes faites, selon ce qu'il y a dans le projet : [titre court, demande complète]. Un clic recopie la demande. */
function ideesIA(suite) {
  if (modeProjet() === 'longue') return [
    ['Écrire le script', 'Écris le script de mon film YouTube, chapitre par chapitre, avec les images et le son à prévoir. Signale les faits à vérifier. Ne lance pas le rendu.'],
    ['Monter le film', 'Monte le film complet à partir du brief et de mes rushes. Vérifie la progression, les raccords et le son de chaque chapitre. Livre aussi une description avec les temps des chapitres et toutes les sources.'],
    ['Revoir le rythme', 'Examine les 30 premières secondes, les passages répétitifs et les transitions entre chapitres. Propose des corrections précises avant de modifier mon film.'],
  ];
  const reseau = P.sortie.hauteur > P.sortie.largeur ? 'TikTok et Reels' : 'YouTube';
  const son = ui.claude?.elevenlabs ? [[suite ? 'Refaire le son' : 'Musique et voix off', suite ? 'Refais la bande son avec ElevenLabs. Garde les ambiances utiles, baisse la musique sous les voix et réserve les bruitages aux gestes qui en ont besoin.' : 'Choisis une musique ElevenLabs dans le ton de la vidéo et une voix off qui la présente en une phrase. Préserve les voix et les sons du lieu. Vérifie le mixage sur les images.']] : [];
  const charte = (ui.claude?.pieces ?? []).some((x) => ['charte', 'logo', 'police'].includes(x.role)) ? [['Suivre ma charte', 'Respecte la charte graphique que je t’ai donnée : couleurs, polices et logo, partout dans la vidéo.']] : [];
  if (suite) return [
    ['Plus court', 'Raccourcis la vidéo : garde seulement les moments les plus forts.'],
    ['Autres formats', 'Fais-en aussi une version 16:9 pour YouTube et une version carrée pour Instagram.'],
    ['Sous-titres', 'Ajoute des sous-titres mot à mot, bien lisibles, avec les mots importants en couleur.'],
    ...son, ...charte,
  ];
  if (modeProjet() === 'voix') return [
    ['Monte sur ma voix', 'Ma voix off est le fil du film : remonte mes images sur ce que je dis (le bon plan au bon mot), nettoie ma voix, mets des sous-titres et une musique discrète qui baisse quand je parle.'],
    ['Nettoie ma voix', 'Améliore seulement ma voix off : enlève le bruit et l’écho, égalise le niveau. Ne touche pas à mon montage.'],
    ['Sous-titres', 'Pose des sous-titres calés mot à mot sur ma voix off, bien lisibles sur téléphone. Ne change rien d’autre.'],
    ...son, ...charte,
  ];
  if (modeProjet() === 'motion') return [
    ['Une annonce', 'Fais une animation de 15 secondes qui annonce … (le quoi, la date, le lieu) : un titre qui claque, trois infos clés, puis un carton de fin.'],
    ['Un sujet expliqué', 'Explique en 30 secondes, en motion design : … Cherche des chiffres récents, anime-les (compteurs, barres, schéma), et cite tes sources à la fin.'],
    ['Un logo animé', 'Anime mon logo (je te le joins) en 5 secondes : une belle entrée, un son court, sur un fond à ma couleur.'],
    ...charte,
  ];
  if (modeProjet() === 'extraits' && P.medias.length) return [
    ['3 extraits forts', 'Trouve les 3 meilleurs moments et fais-en 3 clips verticaux de 30 à 45 secondes, chacun avec une première phrase qui accroche, des sous-titres et un titre.'],
    ['Tous les bons moments', 'Découpe tout ce qui mérite un clip : un clip par idée, de 20 à 60 secondes, sous-titré, avec son titre.'],
    ['Un teaser', 'Fais un teaser de 30 secondes qui donne envie de voir la vidéo entière, avec les phrases les plus fortes.'],
    ...son, ...charte,
  ];
  if (P.medias.length && P.medias.every((m) => m.type === 'audio')) return [
    ['Un clip animé', 'Fais un clip animé sur ce son : des formes et des couleurs qui bougent avec le rythme, et les paroles qui s’affichent mot à mot.'],
    ['Un extrait de 30 s', 'Garde les 30 meilleures secondes et fais-en un extrait à partager, avec les paroles en gros.'],
    ...son, ...charte,
  ];
  const drive = ui.claude?.drive?.actif ? [['Suivre mon brief du Drive', 'Va chercher mon brief dans mon Google Drive, et monte la vidéo en suivant ce qui y est écrit.']] : [];
  if (!P.montage.length) return [
    ...drive,
    ['Une vidéo de 30 s', `Regarde tous mes rushes, garde les meilleurs moments et fais une vidéo de 30 secondes pour ${reseau}, qui accroche dès la première seconde.`],
    ['3 clips courts', 'Fais 3 clips différents de 20 secondes, chacun sur un moment fort, avec son propre titre.'],
    ['Une présentation', 'Fais une vidéo de présentation : les plus beaux plans, un titre animé au début, les mots clés à l’écran et un carton de fin.'],
    ...son, ...charte,
  ];
  return [
    ['Plus dynamique', `Rends mon montage plus dynamique pour ${reseau} : sous-titres mot à mot, zooms sur les moments forts, transitions sur les coupes, carton de fin.`],
    ['Motion design', 'Ajoute du motion design : un titre animé au début, les mots clés à l’écran, des flèches et des encadrés sur ce que je montre.'],
    ['3 clips courts', 'Tire 3 clips courts de mon montage, chacun sur un moment fort, avec son propre titre.'],
    ...son, ...charte,
  ];
}
const blocIdees = (suite) => `<div class="ia-idees">${ideesIA(suite).slice(0, 3).map(([titre, texte]) => `<button data-idee="${esc(texte)}" title="${esc(texte)}">${ic('etincelle', 'plein')}<span>${esc(titre)}</span></button>`).join('')}</div>`;
/** Le texte de Claude, avec juste ce qu'il faut de mise en forme (gras, listes). */
function mdLeger(t) {
  return esc(String(t ?? '').replace(/\n{3,}/g, '\n\n').trim())
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/^#{1,4} +(.+)$/gm, '<b>$1</b>')
    .replace(/^[-*] +/gm, '• ');
}

// ——— les pièces jointes : vignettes, puces, envoi ———
/** La vignette d'une pièce jointe : son aperçu s'il existe, sinon l'icône de son type. */
function vignettePiece(x, voir = false) {
  const titre = `${x.nom}${ui.claude?.roles?.[x.role] ? ` · ${ui.claude.roles[x.role]}` : ''}${x.taille_lisible ? ` · ${x.taille_lisible}` : ''}${x.introuvable ? ' · fichier introuvable' : ''}`;
  const fond = x.apercu && !x.introuvable ? ` style="background-image:url('${urlPiece(x.id)}')"` : '';
  return `<span class="pj-vig t-${esc(x.type)}${fond ? ' image' : ''}${x.introuvable ? ' perdue' : ''}"${voir ? ` data-cl="voir-piece" data-id="${esc(x.id)}"` : ''} title="${esc(titre)}"${fond}>${fond ? '' : ic(ICONES_PIECE[x.type] ?? 'trombone')}${x.type === 'video' && fond ? `<i>${ic('lire', 'plein')}</i>` : ''}</span>`;
}
const selectRole = (x) => `<select class="pj-role" data-role="${esc(x.id)}" title="Ce que c’est, pour l’IA">${Object.entries(ui.claude?.roles ?? {}).map(([k, n]) => option(k, n, k === x.role)).join('')}</select>${x.type === 'video' && x.role === 'reference' ? '<i class="pj-comme" title="Ton IA reprend son style (structure, rythme, textes, transitions, son), jamais son contenu. En Mode Hollywood, Gemini la décompose d’abord, plan par plan.">Comme cette vidéo</i>' : ''}${x.type === 'document' && x.role === 'reference' && /(?:^|[\s._-])motion(?:[_-]design)?\.md$/i.test(x.nom ?? '') ? '<i class="pj-comme" title="Un Motion.md : une vidéo déjà décomposée plan par plan (le format d’OpenMotion). Ton IA reprend ce style avec tes rushes et ta marque, sans la vidéo d’origine.">Comme cette vidéo (Motion.md)</i>' : ''}`;
/** Une puce de pièce jointe, dans la zone d'écriture (elle partira avec le prochain message). */
function pucePiece(x) {
  const etat = x.erreur ? ` — ${x.erreur}` : x.en_preparation ? ' — Dérush la prépare pour ton IA…' : '';
  return `<div class="cl-pj${x.en_preparation ? ' prepare' : ''}${x.erreur || x.introuvable ? ' erreur' : ''}" title="${esc(x.nom + etat)}">${vignettePiece(x, true)}<span class="nom"><b>${esc(x.nom)}</b>${selectRole(x)}</span><button class="cl-pj-x" data-cl="retirer-piece" data-id="${esc(x.id)}" title="Retirer">${ic('fermer')}</button></div>`;
}
/** Une ligne de « Ce que l’IA a reçu ». */
function lignePiece(x) {
  const infos = [x.taille_lisible, x.infos?.duree ? dureeLisible(x.infos.duree) : null, x.extrait ? `${x.extrait.fichiers} fichiers` : null, x.introuvable ? 'fichier introuvable' : null].filter(Boolean).join(' · ');
  return `<div class="cl-recu">${vignettePiece(x, true)}<span class="nom"><b>${esc(x.nom)}</b><small>${esc(infos)}</small></span>${selectRole(x)}<button class="icone-btn" data-cl="retirer-piece" data-id="${esc(x.id)}" title="Ne plus donner ce fichier à l’IA">${ic('poubelle')}</button></div>`;
}
/** Un fichier envoyé par la fenêtre (copié-collé, ou introuvable sur le disque) : copié dans le projet. */
function televerserPiece(f) {
  return new Promise((ok) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/claude/pieces/televerser?nom=${encodeURIComponent(f.name || 'piece')}`);
    x.setRequestHeader('x-derush-jeton', JETON);
    x.setRequestHeader('x-derush-fenetre', FENETRE);
    x.upload.onprogress = (ev) => etatSauvegarde(`Copie de ${f.name} : ${Math.round((ev.loaded / Math.max(1, ev.total)) * 100)} %`);
    x.onload = () => {
      etatSauvegarde('');
      const j = JSON.parse(x.responseText || '{}');
      if (x.status >= 400) { note(`${f.name} : ${j.erreur}`, true); return ok(null); }
      ok(j);
    };
    x.onerror = () => { etatSauvegarde(''); note(`${f.name} : copie impossible.`, true); ok(null); };
    x.send(f);
  });
}
const direPieces = (n) => note(`${n} fichier${n > 1 ? 's' : ''} joint${n > 1 ? 's' : ''} : ${n > 1 ? 'ils partiront' : 'il partira'} avec ton prochain message à Claude.`);
/** Des fichiers du Mac (fenêtre « Ouvrir ») : ils restent à leur place. */
async function joindreChemins(chemins) {
  if (!chemins.length) return;
  try {
    const r = await api('POST', '/api/claude/pieces', {chemins});
    for (const err of r.erreurs) note(err, true);
    if (r.ajoutees.length) direPieces(r.ajoutees.length);
  } catch (e) { note(e.message, true); }
  montrerClaude();
  await chargerClaude();
  $('#cl-texte')?.focus();
}
// au-delà, un fichier collé vient sûrement du Finder (une vidéo copiée) : on le cherche, pour qu'il reste à sa place
const GROS_COLLE = 50 * 1024 * 1024;
/**
 * Des fichiers glissés ou collés : retrouvés sur le disque (ils restent à leur place), sinon copiés dans le projet.
 * Collés (`colles`) : une capture ou une image copiée n'existe pas sur le disque, elle est copiée tout de suite (la
 * chercher faisait attendre jusqu'à 6 secondes pour rien) ; seul un gros fichier est d'abord cherché.
 */
async function deposerPieces(fichiers, colles = false) {
  if (!fichiers.length) return;
  const aChercher = colles ? fichiers.filter((f) => f.size > GROS_COLLE) : fichiers;
  const reponses = aChercher.length ? await localiser(aChercher) : [];
  const chemins = fichiers.map((f) => reponses[aChercher.indexOf(f)] ?? null);
  const trouves = chemins.filter(Boolean);
  let n = 0;
  if (trouves.length) {
    try {
      const r = await api('POST', '/api/claude/pieces', {chemins: trouves});
      n += r.ajoutees.length;
      for (const err of r.erreurs) note(err, true);
    } catch (e) { note(e.message, true); }
  }
  for (const [i, f] of fichiers.entries()) {
    if (chemins[i]) continue;
    const r = await televerserPiece(f);
    n += r?.ajoutees?.length ?? 0;
  }
  if (n) direPieces(n);
  montrerClaude();
  await chargerClaude();
  $('#cl-texte')?.focus();
}
/** Le trombone : la fenêtre « Ouvrir » du Mac (n'importe quel fichier), sinon celle du navigateur. */
async function joindreFichiers() {
  let r = null;
  try { r = await choisirSurOrdinateur('piece'); } catch { /* pas de fenêtre du Mac */ }
  if (r && !r.indisponible) return joindreChemins(r.chemins);
  const champ = $('#f-pieces');
  champ.value = '';
  champ.click();
}
$('#f-pieces').addEventListener('change', (e) => deposerPieces([...e.target.files]));
/** Regarder une pièce jointe : image, vidéo ou son en grand ; le reste, ses détails. */
function voirPiece(id) {
  const x = (ui.claude?.pieces ?? []).find((p) => p.id === id);
  if (!x) return;
  const url = urlPiece(x.id, 'fichier');
  const corps = x.introuvable ? `<p class="dim">Le fichier n’est plus à sa place sur ton ordinateur : l’IA ne le recevra pas.</p>`
    : x.type === 'image' ? `<img class="apercu-grand" src="${url}" alt="">`
      : x.type === 'video' ? `<video class="apercu-grand" src="${url}" controls autoplay playsinline></video>`
        : x.type === 'son' ? `<audio src="${url}" controls autoplay style="width:100%"></audio>`
          : x.apercu ? `<img class="apercu-grand" src="${urlPiece(x.id)}" alt="">` : '';
  const plus = x.extrait ? `<p class="dim" style="font-size:12px">${esc(x.extrait.fichiers)} fichiers dans l’archive : ${esc(x.extrait.apercu_liste.slice(0, 12).join(', '))}${x.extrait.fichiers > 12 ? '…' : ''}</p>` : '';
  const f = feuille(`<h3>${esc(x.nom)}</h3><p class="sous-titre">${esc([ui.claude?.roles?.[x.role], x.taille_lisible, x.infos?.duree ? dureeLisible(x.infos.duree) : null, x.message != null ? 'Déjà donné à Claude' : 'Partira avec ton prochain message'].filter(Boolean).join(' · '))}</p>${corps}${plus}${x.erreur ? `<p class="cl-erreur-pj">${ic('attention')}${esc(x.erreur)}</p>` : ''}<div class="pied"><button class="btn" data-retirer>${ic('poubelle')}Retirer</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`, true);
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    if (e.target.closest('[data-retirer]')) {
      try { await api('DELETE', `/api/claude/pieces/${x.id}`); } catch (err) { note(err.message, true); }
      fermerFeuille();
      chargerClaude();
    }
  });
}

// ——— la conversation ———
/** La petite bande d'images d'une vidéo livrée (survolée, elle défile). */
function vignetteVideo(x, H) {
  const s = x.vignettes;
  // sans bande d'images (pas encore faite), une case vide au format de la vidéo : la place qu'aura la bande, et une
  // vidéo en 16/9 ne s'annonce plus en vertical
  const ratio = x.largeur > 0 && x.hauteur > 0 ? x.largeur / x.hauteur : 9 / 16;
  if (!s) return `<span class="vig vide" style="height:${H}px;width:${Math.round(H * ratio)}px">${ic('film')}</span>`;
  const w = Math.round((H * s.l) / s.h);
  const k = Math.floor(s.n / 3);
  return `<span class="vig" data-n="${esc(s.n)}" data-w="${w}" style="width:${w}px;height:${H}px;background-image:url('${urlVideo(x.nom.replace(/\.mp4$/, '.vignettes.jpg'))}');background-size:${s.n * w}px ${H}px;background-position:-${k * w}px 0"><i>${ic('lire', 'plein')}</i></span>`;
}
/** Ce que l'IA a publié : un réseau par ligne, son état, son lien, et la légende à copier. */
/** Les crédits des sons d'une vidéo (licence CC BY) : une ligne, et un bouton pour les copier dans la description. */
function creditsHtml(c) {
  return `<div class="ia-pubs"><div class="ia-pub">${logo('sons', 20)}<span><b>Crédits des sons</b><small>${esc(c.nombre)} son${c.nombre > 1 ? 's' : ''} à citer dans ta description</small></span><button class="icone-btn" data-cl="copier" data-texte="${esc(c.texte)}" title="Copier les crédits">${ic('copier')}</button></div></div>`;
}
function publicationsHtml(pubs) {
  return `<div class="ia-pubs">${pubs.map((p) => {
    const texte = [p.titre, p.legende, (p.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n');
    return `<div class="ia-pub e-${esc(p.etat)}">${logo(p.reseau, 20)}<span><b>${esc(RESEAUX_UI[p.reseau] ?? p.reseau)}</b><small>${esc(ETATS_PUB[p.etat] ?? p.etat)}${p.message ? ` · ${esc(p.message)}` : ''}</small></span>${p.lien ? `<button class="icone-btn" data-cl="lien-pub" data-lien="${esc(p.lien)}" title="Ouvrir la publication">${ic('lien')}</button>` : ''}${texte ? `<button class="icone-btn" data-cl="copier" data-texte="${esc(texte)}" title="Copier le titre, la légende et les hashtags">${ic('copier')}</button>` : ''}</div>`;
  }).join('')}</div>`;
}
/**
 * 12.1 : un seul mode. Ton IA (Claude, ChatGPT) monte DANS ta timeline, sous tes yeux, par la porte des IA : plans,
 * coupes, son, couleur, transitions, titres, et ses animations écrites en code (des blocs de la piste des effets) ; la
 * vidéo se fabrique depuis la timeline et tout se retouche ensuite à la main. Gemini envoie les gestes par sa boîte.
 * Hollywood est un interrupteur sur la ligne de « Pour ». Allumé, la phrase devient
 * l'équipe (ses logos, « Gemini réalise, Claude monte… ») : un clic choisit le modèle de chacun.
 */
const choixMode = (c, avecMessages) => {
  const h = c?.hollywood ?? {};
  const hw = !!(h.ok && h.actif);
  const e = c?.equipe;
  const nomG = esc(String(h.nom ?? 'Gemini').split(' ')[0]);
  const titre = h.ok ? `Hollywood : ${nomG}, le réalisateur, regarde et écoute tes rushes, propose le découpage et contrôle la vidéo ; ton IA monte ; ChatGPT dessine ce qui manque.` : 'Hollywood : branche Gemini dans Connexions, et un réalisateur regardera et écoutera tes rushes avec ton IA.';
  const rang = `<button class="cl-hollywood${hw ? ' actif' : ''}" data-cl="hollywood" role="switch" aria-checked="${hw}" title="${esc(titre)}">${logo('gemini', 12)}<span>Hollywood</span><i></i></button>`;
  const phrase = hw && e ? `<button class="cl-equipe" data-cl="equipe" title="Ton équipe. Clique pour choisir le modèle de chaque IA.">${pileEquipe(e.membres)}<span class="cl-equipe-txt">${esc(e.phrase)}</span></button>`
    : avecMessages ? '' : '<p>Ton IA monte dans ta timeline. Tu peux tout retoucher.</p>';
  return {rang, aide: phrase ? `<div class="cl-mode-aide">${phrase}</div>` : ''};
};
/** Les logos de l'équipe, en pile (le réalisateur, le monteur, le graphiste). */
const pileEquipe = (membres = [], t = 14) => `<span class="pile-equipe">${membres.map((k) => logo(k, t)).join('')}</span>`;
/** Ce que l'équipe Hollywood a fait pour une réponse : qui a réalisé, monté, dessiné (et qui a passé la main). */
function ligneEquipe(e) {
  const m = [];
  if (e.realisateur) m.push([logo(/^ChatGPT/.test(String(e.realisateur)) ? 'chatgpt' : 'gemini', 14), `${String(e.realisateur).split(' ')[0]} a réalisé`]);
  m.push([logo(e.monteur, 14), `${nomIA(e.monteur)} a monté${e.relais && e.relais !== e.monteur ? ` (à la place de ${nomIA(e.relais)})` : ''}`]);
  if (e.dessins) m.push([logo('chatgpt', 14), `ChatGPT a fait ${e.dessins > 1 ? `${e.dessins} dessins` : 'un dessin'}`]);
  return `<div class="cl-equipe-faite" title="Ton équipe Hollywood">${m.map(([l, t]) => `<span>${l}${esc(t)}</span>`).join('')}</div>`;
}
/**
 * « Ton équipe Hollywood » : le réalisateur (Gemini), le monteur (l'IA de « Qui monte ? ») et le graphiste (ChatGPT),
 * chacun avec son modèle, son quota et son état. Quand une IA n'a plus de quota, la feuille dit qui prend sa place.
 */
async function feuilleEquipe(relaisEdite = null) {
  let d;
  try { d = await api('GET', '/api/connexions'); } catch (err) { return note(err.message, true); }
  const e = d.equipe ?? {};
  const mi = d.modeles_ia ?? {};
  const m = e.monteur?.ia ?? d.choisi ?? 'claude';
  const mEff = e.monteur_effectif ?? m;
  const choixModele = (role, liste, choisi, auto) => `<label class="eq-modele"><span>Modèle</span><select data-eq-modele="${role}">${[{id: '', nom: `Auto : ${auto}`}, ...(liste ?? [])]
    .map((x) => `<option value="${esc(x.id)}"${(choisi ?? '') === x.id ? ' selected' : ''}>${esc(x.nom)}${x.nouveau ? ' · nouveau' : ''}</option>`).join('')}</select></label>`;
  const etat = (pret, aBout, sinon) => (pret ? `<small class="ok">${ic('coche')}Prêt</small>`
    : aBout ? `<small class="attention">${ic('attention')}Plus de quota${aBout.recharge && !aBout.estime ? `, il se recharge ${esc(quandRecharge(aBout.recharge))}` : ' pour le moment'}</small>`
      : `<small class="attention">${ic('attention')}${esc(sinon)}</small>`);
  const carte = (lg, titre, qui, desc, statut, quota, reglage, plus = '') => `<div class="eq-carte">${logo(lg, 40)}<div class="eq-corps"><b>${esc(titre)} <span>· ${esc(qui)}</span></b><small>${esc(desc)}</small>${statut}${quota}${reglage}${plus}</div></div>`;
  const autoMonteur = mEff === 'codex' ? `le modèle par défaut de Codex${mi.codex?.[0] ? ` (${mi.codex[0].nom})` : ''}` : mEff === 'gemini' ? 'le plus fort de ton compte, selon le niveau' : 'Opus 5.6, ou Sonnet 5.6 au niveau Rapide';
  const g = e.graphiste ?? {};
  const autorisees = e.switch?.autorisees ?? [];
  // le réalisateur : Gemini, ou ChatGPT quand la personne l'a choisi pour regarder (un modèle qui entend : GPT-6.3 Astra)
  const hwd = d.hollywood ?? {};
  const cg = hwd.chatgpt ?? {};
  // « local » : les repères de cet ordinateur (Médias › Dérusher un disque), le choix par défaut là où ils sont installés
  const oeilChoisi = ['chatgpt', 'local'].includes(hwd.oeil) ? hwd.oeil : 'gemini';
  const parLocal = e.realisateur?.local === true;
  const parChatgpt = !parLocal && e.realisateur?.ia === 'chatgpt';
  const NOMS_EFFORT = {low: 'Légère', medium: 'Moyenne', high: 'Haute', xhigh: 'Très haute', max: 'Maximum'};
  const effortsCg = (cg.modeles ?? []).find((x) => x.id === cg.modele)?.efforts ?? [];
  const aLocal = !!hwd.perception_locale || oeilChoisi === 'local';
  const aChatgpt = cg.pret || oeilChoisi === 'chatgpt';
  const choixOeil = aChatgpt || aLocal ? `<label class="eq-modele"><span>Qui regarde</span><select data-eq-oeil title="${aLocal ? 'Cet ordinateur : ses repères locaux, rien ne sort, mais ni découpage ni note avant la livraison. ' : ''}Gemini reçoit la vidéo.${aChatgpt ? ' ChatGPT reçoit des images de chaque seconde et le son en entier, qu’il écoute lui-même.' : ''}">${aLocal ? `<option value="local"${oeilChoisi === 'local' ? ' selected' : ''}>Cet ordinateur</option>` : ''}<option value="gemini"${oeilChoisi === 'gemini' ? ' selected' : ''}>Gemini</option>${aChatgpt ? `<option value="chatgpt"${oeilChoisi === 'chatgpt' ? ' selected' : ''}>${esc(`ChatGPT${cg.nom ? ` · ${cg.nom}` : ''}`)}</option>` : ''}</select></label>` : '';
  // « Cet ordinateur » : ni modèle ni quota à choisir, seulement qui regarde
  const reglageReal = oeilChoisi === 'local' ? choixOeil : oeilChoisi === 'chatgpt'
    ? `${choixOeil}${(cg.modeles ?? []).length > 1 ? choixModele('realisateur', cg.modeles, cg.modele, cg.modeles[0].nom) : ''}${effortsCg.length ? `<label class="eq-modele"><span>Réflexion</span><select data-eq-effort>${effortsCg.map((x) => `<option value="${esc(x)}"${cg.effort === x ? ' selected' : ''}>${esc(NOMS_EFFORT[x] ?? x)}</option>`).join('')}</select></label>` : ''}`
    : `${choixOeil}${choixModele('realisateur', mi.gemini, e.realisateur?.modele, 'le plus fort de ton compte')}`;
  const f = feuille(`<h3>Ton équipe Hollywood</h3><p class="sous-titre">Trois IA travaillent ensemble, chacune son métier et son modèle. Si l’une n’a plus de quota, les deux autres continuent sans toi.</p>
    <div class="eq-cartes">
      ${carte(parLocal ? 'local' : parChatgpt ? 'chatgpt' : 'gemini', 'Le réalisateur', parLocal ? 'Cet ordinateur regarde' : parChatgpt ? 'ChatGPT' : 'Gemini', parLocal
        ? (oeilChoisi === 'chatgpt' ? 'ChatGPT ne peut pas regarder pour le moment (son forfait est à bout) : cet ordinateur regarde tes rushes à sa place, avec ses repères locaux. Dérush ne dépense jamais tes crédits pour un dérushage.'
          : oeilChoisi === 'gemini' ? 'Gemini ne peut pas regarder pour le moment (pas branché dans Connexions › Mode Hollywood, ou plus de quota) : cet ordinateur regarde tes rushes à sa place, avec ses repères locaux.'
            : `Tes rushes sont regardés et écoutés sur cet ordinateur (ses repères locaux) : rien ne sort, mais personne ne propose le découpage ni ne note la vidéo avant qu’elle parte.${e.realisateur?.pret ? ' Gemini donne seulement son avis sur la vidéo livrée.' : ''} Pour un vrai réalisateur, choisis Gemini${aChatgpt ? ' ou ChatGPT' : ''} dans « Qui regarde ».`)
        : parChatgpt
        ? 'Il regarde et écoute tes rushes lui-même (des images de chaque seconde, le son en entier), propose le découpage, décompose une vidéo à imiter et note la vidéo sur 10 avant qu’elle parte. Avec ton forfait ChatGPT.'
        : 'Il regarde et écoute tes rushes, propose le découpage, décompose une vidéo à imiter et note la vidéo sur 10 avant qu’elle parte.',
        parLocal ? `<small class="ok">${ic('coche')}Prêt</small>` : etat(e.realisateur?.pret, e.realisateur?.a_bout, oeilChoisi === 'chatgpt' ? (cg.pourquoi ?? 'ChatGPT n’est pas prêt à regarder.') : 'Pas branché : Connexions › Mode Hollywood.'),
        parLocal ? '' : parChatgpt ? blocQuota(d.quotas?.codex, 'codex') : blocQuota(d.quotas?.gemini, 'gemini'), reglageReal)}
      ${carte(mEff, 'Le monteur', e.monteur?.remplace_par ? `${nomIA(mEff)}, à la place de ${nomIA(m)}` : nomIA(mEff), 'Il choisit les passages, coupe, habille et rend la vidéo, avec les notes du réalisateur et les dessins du graphiste.',
        etat(!!d[mEff]?.ok && !e.monteur?.a_bout || !!e.monteur?.remplace_par, e.monteur?.remplace_par ? null : e.monteur?.a_bout, d[mEff]?.pourquoi ?? 'Pas prêt : Connexions.'), blocQuota(d.quotas?.[mEff], mEff),
        choixModele('monteur', mi[mEff], d.modele_ia?.[mEff], autoMonteur), '<button class="lien-btn" data-eq-qui title="Claude, Codex ou Gemini">Changer d’IA</button>')}
      ${carte('chatgpt', 'Le graphiste', 'ChatGPT', 'Il dessine ce qui manque à ton montage : autocollants, illustrations, fonds, objets, personnages animés (planches de sprites, GIF). Avec ton forfait ChatGPT.',
        !g.connecte ? etat(false, null, 'Connecte Codex à ton compte ChatGPT (Connexions › Ton IA).') : !g.voulu ? '<small class="dim">Coupé : ton monteur dessine en code.</small>' : etat(g.pret, g.a_bout, ''),
        g.connecte ? blocQuota(d.quotas?.codex, 'codex') : '', g.connecte ? choixModele('graphiste', mi.codex, g.modele, `celui de Codex${mi.codex?.[0] ? ` (${mi.codex[0].nom})` : ''}`) : '',
        g.connecte ? `<label class="eq-bascule"><span>ChatGPT dessine</span><span class="interrupteur" title="ChatGPT dessine pour ton monteur"><input type="checkbox" data-eq-graphiste${g.voulu ? ' checked' : ''}><i></i></span></label>` : '')}
    </div>
    <details class="eq-switch"${relaisEdite ? ' open' : ''}><summary>Mode Switch · ${autorisees.length ? 'activé' : 'désactivé'}</summary>
      <p>À ${esc(e.switch?.seuil ?? 10)} % de quota restant ou moins, la prochaine demande de montage passe à une IA cochée ici. Le travail en cours va au bout.</p>
      <fieldset><legend>IA autorisées à reprendre le montage</legend>${['claude', 'codex', 'gemini'].map((m) =>
        `<label><input type="checkbox" data-eq-switch="${m}"${autorisees.includes(m) ? ' checked' : ''}${!d[m]?.ok && !autorisees.includes(m) ? ' disabled' : ''}> ${esc(nomIA(m))}${d[m]?.ok ? '' : ' (à connecter)'}</label>`).join('')}</fieldset>
      <small>Chaque IA utilise le compte choisi dans Connexions. Une IA dont le quota est inconnu passe après celles qui ont une marge confirmée.</small></details>
    <p class="eq-phrase">${ic('etincelle', 'plein')}<span>${esc(e.phrase ?? '')}</span></p>
    <div class="pied"><button class="btn" data-connexions>${ic('prise')}Connexions</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`);
  f.classList.add('equipe');
  if (relaisEdite) [...f.querySelectorAll('[data-eq-switch]')].find((x) => x.dataset.eqSwitch === relaisEdite)?.focus({preventScroll: true});
  f.addEventListener('change', async (ev) => {
    const s = ev.target.closest('[data-eq-modele]');
    const t = ev.target.closest('[data-eq-graphiste]');
    const relais = ev.target.closest('[data-eq-switch]');
    const oeil = ev.target.closest('[data-eq-oeil]');
    const effort = ev.target.closest('[data-eq-effort]');
    if (!s && !t && !relais && !oeil && !effort) return;
    try {
      if (relais) {
        relais.disabled = true;
        await api('POST', '/api/connexions/hollywood/equipe', {role: 'switch', moteur: relais.dataset.eqSwitch, actif: relais.checked});
      } else if (oeil) {
        await api('POST', '/api/connexions/hollywood/equipe', {role: 'realisateur', oeil: oeil.value});
        note(oeil.value === 'chatgpt' ? `ChatGPT regardera et écoutera tes rushes, avec ton forfait ChatGPT.${hwd.commande?.prete || hwd.ok ? ' Gemini reste son secours.' : ''}` : oeil.value === 'local' ? 'Tes rushes seront regardés et écoutés sur cet ordinateur. Rien ne sort.' : 'Gemini regardera et écoutera tes rushes.');
      } else if (effort) {
        await api('POST', '/api/connexions/hollywood/equipe', {role: 'realisateur', effort: effort.value});
        note(`Le réalisateur : réflexion ${String(effort.selectedOptions[0]?.textContent ?? '').toLowerCase()}.`);
      } else if (s) {
        const role = s.dataset.eqModele;
        const nom = s.selectedOptions[0]?.textContent ?? '';
        if (role === 'monteur') await api('POST', '/api/connexions/ia/choisir', {modele: s.value || null, moteur_modele: mEff});
        else await api('POST', '/api/connexions/hollywood/equipe', {role, modele: s.value || null});
        note(`${role === 'realisateur' ? 'Le réalisateur' : role === 'monteur' ? 'Le monteur' : 'Le graphiste'} : ${s.value ? nom : `${nom.replace(/^Auto : /, '')} (auto)`}.`);
      } else {
        await api('POST', '/api/connexions/hollywood/equipe', {role: 'graphiste', actif: t.checked});
        note(t.checked ? 'ChatGPT dessinera ce qui manque à tes montages.' : 'ChatGPT ne dessine plus : ton monteur dessinera en code.');
      }
      if (ui.claude) await chargerClaude();
      if (f.isConnected && feuilleOuverte()) feuilleEquipe(relais?.dataset.eqSwitch);
    } catch (err) {
      if (relais) { relais.checked = !relais.checked; relais.disabled = false; }
      note(err.message, true);
    }
  });
  f.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-fermer]')) return fermerFeuille();
    if (ev.target.closest('[data-connexions]')) return feuilleConnexions();
    if (ev.target.closest('[data-eq-qui]')) return ui.claude ? feuilleChoixIA() : feuilleConnexions();
  });
}
/** L'avis de Gemini sur une vidéo livrée en Mode Hollywood (lib/gemini-api.mjs) : chargé, puis relu tant qu'il travaille. */
ui.avisGemini = new Map();
function avisGeminiHtml(x, v, k) {
  const a = ui.avisGemini.get(x.nom);
  if (a === undefined) {
    ui.avisGemini.set(x.nom, null);
    const lire = () => api('GET', `/api/gemini/avis?video=${encodeURIComponent(x.nom)}`).then((r) => {
      ui.avisGemini.set(x.nom, r.avis ?? null);
      if (r.avis?.etat === 'en_cours') setTimeout(lire, 6000);
      rendreClaude();
    }).catch(() => {});
    lire();
    return '';
  }
  if (!a) return '';
  // qui a donné cet avis : le réalisateur d'alors (sa voie est gardée avec l'avis), sinon celui d'aujourd'hui
  const quiAvis = a.voie === 'chatgpt' ? 'ChatGPT' : a.voie ? 'Gemini' : nomRealisateur();
  const logoAvis = logo(quiAvis === 'ChatGPT' ? 'chatgpt' : 'gemini', 16);
  if (a.etat === 'en_cours') return `<div class="cl-gemini attente">${logoAvis}<span>${esc(quiAvis)} regarde et écoute ta vidéo…</span></div>`;
  if (a.etat === 'erreur') return `<div class="cl-gemini">${logoAvis}<span class="dim">L’avis de ${esc(quiAvis)} n’a pas abouti : ${esc(a.erreur ?? '')}</span></div>`;
  const temps = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  return `<details class="cl-gemini"${a.remarques?.some((r) => r.gravite === 'a_corriger') ? ' open' : ''}><summary>${logoAvis}<b>L’avis de ${esc(quiAvis)}</b>${a.note != null ? `<i>${esc(String(a.note).replace('.', ','))}/10</i>` : ''}<small>image et son</small></summary>
    ${a.resume ? `<p>${esc(a.resume)}</p>` : ''}
    ${(a.remarques ?? []).length ? `<ul>${a.remarques.map((r) => `<li class="${esc(r.gravite)}">${r.a != null ? `<button class="cl-temps" data-cl="gemini-temps" data-t="${esc(r.a)}" data-version="${v.n}" data-video="${k}" title="Voir ce moment">${temps(r.a)}</button>` : '<span class="cl-temps vide">—</span>'}<span><b>${esc(r.quoi)}</b>${r.conseil ? `<small>${esc(r.conseil)}</small>` : ''}</span></li>`).join('')}</ul>` : '<p class="dim">Rien à signaler.</p>'}
    <small class="dim">Ses temps sont des repères (une image par seconde). Demande à ton IA de corriger ce qui te parle.</small></details>`;
}
// ——— La note d'une vidéo finie : un bouton qui dit ce qu'il fait, puis la note elle-même ———
/** Les notes des vidéos finies du projet ouvert, telles que le serveur les donne : {nom: {score, en_cours, erreur}}. */
const NOTES = {par: {}, projet: null, livrees: '', minuterie: 0, lecture: null, encore: false};
/**
 * Relit la note de chaque vidéo finie, et si une analyse tourne. Pendant une analyse on revient toutes les 4 s : le bouton
 * passe tout seul de « … note ta vidéo » à la note, même quand l'écran « Avant de publier » est fermé.
 */
function relireNotes() {
  clearTimeout(NOTES.minuterie);
  if (!P || ui.ecran !== 'montage' || ui.remplacee) return;
  const projet = ui.cleProjet;
  // un autre projet : ses vidéos peuvent porter les mêmes noms, les notes d'avant ne valent plus
  if (NOTES.projet !== projet) { NOTES.projet = projet; NOTES.par = {}; }
  // une lecture est déjà partie (peut-être pour le projet d'avant) : une autre la suivra
  if (NOTES.lecture) { NOTES.encore = true; return; }
  NOTES.lecture = api('GET', '/api/publication/notes').then(({notes}) => {
    if (!P || ui.cleProjet !== projet) return;
    const avant = NOTES.par;
    NOTES.par = notes ?? {};
    for (const [nom, n] of Object.entries(NOTES.par)) {
      // la note vient d'arriver pendant qu'on faisait autre chose : on le dit
      if (avant[nom]?.en_cours && !n.en_cours && n.score != null && !PUB.ouvert()) note(`Ta vidéo a sa note : ${n.score} sur 100. ${motScore(n.score)}.`, false, true);
    }
    if (JSON.stringify(avant) !== JSON.stringify(NOTES.par)) {
      rendreClaude();
      // la feuille « Ta vidéo est prête », si elle est encore ouverte
      for (const b of $$('.apres-rendu .note-video')) b.outerHTML = boutonNote(b.dataset.nom, {grand: true, duree:Number(b.dataset.duree)});
    }
    if (Object.values(NOTES.par).some((n) => n.en_cours)) NOTES.minuterie = setTimeout(relireNotes, 4000);
  }).catch(() => { /* la prochaine relecture réessaie */ }).finally(() => {
    NOTES.lecture = null;
    if (NOTES.encore) { NOTES.encore = false; relireNotes(); }
  });
}
/**
 * Le bouton de note d'une vidéo finie. Il a quatre visages : « Faire noter ma vidéo » tant qu'elle n'a pas de note,
 * « … note ta vidéo » pendant l'analyse, la note sur 100 et son mot une fois notée, et « La note n'a pas abouti ».
 * `grand` : sur la feuille « Ta vidéo est prête ». `court` : dans une carte étroite (plusieurs vidéos d'un coup).
 */
function boutonNote(nom, {grand = false, court = false,duree=0} = {}) {
  const n = NOTES.par[nom] ?? {};
  const film=duree>180||modeProjet()==='longue';
  const ia = nomIA();
  const etat = n.en_cours ? 'en-cours' : n.score != null ? 'notee' : n.erreur ? 'echec' : 'a-noter';
  const [titre, sous] = {
    'a-noter': film?[court?'Analyser':'Analyser mon film','Voir les mesures sur cet ordinateur ou demander un avis à ton IA.']:[court ? 'Faire noter' : 'Faire noter ma vidéo', `${ia} la regarde et lui donne une note sur 100, avec ce qu’il faut améliorer.`],
    'en-cours': film?['Analyse en cours…','Clique pour suivre les étapes.']:[court ? 'Note en cours…' : `${ia} note ta vidéo…`, 'Une à trois minutes. Clique pour suivre son travail.'],
    notee: [court ? motScore(n.score) : `${n.score} sur 100 · ${motScore(n.score)}`, 'Voir la note en détail et ce qu’il faut améliorer.'],
    echec: film?['Analyse interrompue','Clique pour voir les mesures disponibles et réessayer.']:[court ? 'Note à refaire' : 'La note n’a pas abouti', 'Clique pour voir pourquoi et réessayer.'],
  }[etat];
  const anneau = '<svg viewBox="0 0 44 44"><circle class="fond" cx="22" cy="22" r="19"/><circle class="arc" cx="22" cy="22" r="19"/></svg>';
  const jauge = etat === 'notee' ? `<span class="nv-jauge ${couleurNote(n.score / 10)}" style="--p:${Number(n.score) || 0}">${anneau}<b>${esc(n.score)}</b></span>`
    : etat === 'en-cours' ? `<span class="nv-jauge">${anneau}${ic('etincelle', 'plein')}</span>`
      : `<span class="nv-jauge">${ic(etat === 'echec' ? 'attention' : 'eclair')}</span>`;
  return `<button class="note-video ${etat}${grand ? ' grand' : ''}${court ? ' court' : ''}" data-cl="noter" data-duree="${Number(duree)||0}" data-nom="${esc(nom)}" title="${esc(`${titre}. ${sous}`)}">${jauge}<span class="nv-texte"><b>${esc(titre)}</b><small>${esc(sous)}</small></span></button>`;
}
/**
 * Le clic sur le bouton de note. Pour une vidéo courte sans note, l'analyse part tout de suite (un clic, pas deux) et l'écran
 * « Avant de publier » montre son travail. Une vidéo notée, en cours de notation ou dont la note a échoué : le même
 * écran s'ouvre sur ce qu'il y a à voir.
 */
async function noterVideo(nom) {
  const n = NOTES.par[nom];
  await PUB.ouvrir(nom, 'analyse', {lancer: !n?.en_cours && !n?.erreur && n?.score == null});
  relireNotes();
}
function carteVideo(v, k) {
  const x = v.videos[k];
  const seule = v.videos.length === 1;
  const soucis = (x.controles ?? []).filter((y) => !y.ok).length;
  const active = ui.vue === 'claude' && ui.versionVue === v.n && (ui.videoVue ?? 0) === k;
  const detail = (x.controles ?? []).map((y) => `${y.ok ? '✓' : '⚠'} ${y.t}`).join('\n');
  const titre = x.titre ?? (seule ? `Version ${v.n}` : `Vidéo ${k + 1}`);
  const infos = [x.duree ? dureeLisible(x.duree) : null, x.largeur ? ratioDe(x.largeur, x.hauteur) : null].filter(Boolean).join(' · ');
  const menu = ui.clMenuVideo === x.nom ? `<div class="ia-menu bas" role="menu">
    <button data-cl="publier" data-nom="${esc(x.nom)}" role="menuitem">${ic('publier')}<span>Publier tout de suite, sans plan</span></button>
    <button data-cl="aux-medias" data-nom="${esc(x.nom)}" role="menuitem">${ic('importer')}<span>Mettre dans mes médias</span></button>
    ${ui.claude?.drive?.synchronise ? `<button data-cl="vers-drive" data-nom="${esc(x.nom)}" role="menuitem">${ic('nuage')}<span>Envoyer sur mon Google Drive</span></button>` : ''}
    <button data-cl="finder" data-nom="${esc(x.nom)}" role="menuitem">${ic('dossier')}<span>Afficher dans le dossier</span></button></div>` : '';
  return `<div class="cl-video-bloc"><div class="cl-video${active ? ' active' : ''}${seule ? ' seule' : ''}" data-version="${v.n}" data-video="${k}" title="${esc(detail)}">${vignetteVideo(x, seule ? 64 : 50)}<div class="txt"><b>${esc(titre)}</b><small>${esc(infos)}</small><small class="${soucis ? 'attention' : 'ok'}">${soucis ? `${soucis} point${soucis > 1 ? 's' : ''} à voir` : 'Contrôles OK'}</small></div>
    <div class="act"><button class="icone-btn" data-cl="menu-video" data-nom="${esc(x.nom)}" title="Plus">${ic('points')}</button>${menu}</div></div>
    ${boutonNote(x.nom, {court: !seule,duree:x.duree})}
    <div class="cl-avant-pub"><button class="btn petit" data-cl="miniature" data-nom="${esc(x.nom)}" title="Composer la miniature de cette vidéo">${ic('image')}<span>Miniature</span></button><button class="btn petit publier" data-cl="partager" data-nom="${esc(x.nom)}" title="Légendes, hashtags, bon moment et publication sur TikTok, Instagram, YouTube, LinkedIn">${ic('publier')}<span>Partager</span></button></div>
    ${SQ.boutonVideoIA(v, x, k)}
    ${v.hollywood ? avisGeminiHtml(x, v, k) : ''}
    ${avisHtml(x)}
    ${(x.publications ?? []).length ? publicationsHtml(x.publications) : ''}</div>`;
}
// ——— Dérush apprend de toi : la note d'une vidéo livrée (pouces, un mot), sa série, sa publication à suivre ———
/** Relit les notes des vidéos livrées de ce projet (seules celles qui ont une fiche y sont) et pour qui il est. */
async function chargerNotes() {
  if (!P || ui.ecran !== 'montage') return;
  const cle = ui.cleProjet;
  try {
    const r = await api('GET', '/api/claude/notes');
    if (ui.cleProjet !== cle || !P) return;
    ui.notes = r;
  } catch { /* sans notes, les cartes restent simples */ }
  rendreClaude();
}
/** Sous une vidéo livrée : ton avis (pouces, un mot), « Faire une série », « Lier la publication » et ce qui est suivi. */
function avisHtml(x) {
  const n = ui.notes;
  if (!n) return '';
  const e = n.espace;
  if (e?.type === 'neutre') return `<p class="cl-avis-rien">${ic('cadenas')}<span>Personne : rien n’est appris de ce montage</span></p>`;
  const fiche = n.notes?.[x.nom];
  if (!fiche) return '';
  if (e && !e.apprend) return `<p class="cl-avis-rien">${ic('cadenas')}<span>${esc(e.type === 'client' ? e.nom : 'Ton espace')} n’apprend rien pour l’instant</span><button class="btn lien petit" data-cl="regler-espace" data-espace="${esc(e.id)}">Régler</button></p>`;
  // livrée pour un autre espace (le projet a changé de « pour qui » ensuite) : son avis, sa série et ses vues restent
  // là-bas ; rien de cette vidéo ne passe dans l'espace du projet
  if (e && fiche.espace && fiche.espace !== e.id) {
    const autre = (ui.espaces ?? []).find((y) => y.id === fiche.espace);
    const pour = autre ? (autre.type === 'moi' ? 'toi' : autre.nom) : 'un ancien client';
    return `<p class="cl-avis-rien">${ic('cadenas')}<span>Montée pour ${esc(pour)} : son avis, sa série et ses vues restent dans ${autre?.type === 'moi' ? 'ton espace' : 'cet espace-là'}</span></p>`;
  }
  const nom = esc(x.nom);
  const nt = fiche.note;
  const pubs = (fiche.publications ?? []).filter((p) => p.reseau);
  return `<div class="cl-avis">
      <span class="cl-avis-q">Ton avis</span>
      <button class="cl-pouce oui${nt === 1 ? ' actif' : ''}" data-cl="avis" data-note="1" data-nom="${nom}" title="${nt === 1 ? 'Retirer mon avis' : 'Ça me plaît'}">${ic('pouce')}</button>
      <button class="cl-pouce non${nt === -1 ? ' actif' : ''}" data-cl="avis" data-note="-1" data-nom="${nom}" title="${nt === -1 ? 'Retirer mon avis' : 'Pas comme ça'}">${ic('pouce', 'bas')}</button>
      <button class="cl-avis-mot${fiche.mot ? ' ecrit' : ''}" data-cl="avis-mot" data-nom="${nom}" title="${fiche.mot ? 'Changer mon mot' : 'Dis-lui en une phrase ce qui t’a plu, ou pas : elle s’en souviendra'}">${ic('crayon')}<span>${fiche.mot ? `« ${esc(fiche.mot)} »` : 'Ajouter un mot'}</span></button>
    </div>
    <div class="cl-avis-plus">
      <button class="btn petit" data-cl="serie" data-nom="${nom}" title="${x.atelier_present ? 'Ce montage devient un modèle : tes prochains épisodes gardent son accroche, son habillage, sa musique et son rythme' : 'Le dossier de travail de ce montage n’existe plus : il ne peut pas devenir un modèle'}"${x.atelier_present ? '' : ' disabled'}>${ic('calques')}<span>Faire une série</span></button>
      <button class="btn petit" data-cl="lier" data-nom="${nom}" title="Colle le lien de la vidéo publiée : Dérush suit ses vues dans ton Tableau de bord">${ic('lien')}<span>${pubs.length ? 'Lier une autre' : 'Lier la publication'}</span></button>
    </div>
    ${pubs.length ? `<div class="cl-suivi">${pubs.map((p) => `<button class="cl-suivi-pub" data-cl="ouvrir-lien" data-lien="${esc(p.lien ?? '')}" title="${esc(`${RESEAUX_UI[p.reseau] ?? p.reseau}${p.lien ? ' : ouvrir la publication' : ''}`)}"${p.lien ? '' : ' disabled'}>${logo(p.reseau, 16)}</button>`).join('')}<span>Suivie : ses vues arrivent dans ton Tableau de bord</span><button class="btn lien petit" data-cl="tableau" title="Ouvrir le Tableau de bord">${ic('tableau')}</button></div>` : ''}`;
}
/** Un pouce sur une vidéo livrée ; le même pouce, recliqué, retire l'avis. Le mot déjà écrit est gardé. */
async function noterVideoLivree(nom, valeur) {
  const avant = ui.notes?.notes?.[nom];
  if (!avant) return;
  const nouvelle = avant.note === valeur ? 0 : valeur;
  const r = await api('POST', '/api/claude/note', {video: nom, note: nouvelle, mot: avant.mot ?? ''});
  ui.notes.notes[nom] = {...avant, note: r.fiche ? r.fiche.note ?? null : nouvelle || null, mot: r.fiche ? r.fiche.mot ?? null : avant.mot ?? null};
  rendreClaude();
  note(nouvelle === 1 ? 'Noté : ce montage te plaît. Ton IA s’en souviendra.'
    : nouvelle === -1 ? (avant.mot ? 'Noté. Change ton mot pour lui dire pourquoi : elle s’en souviendra au prochain montage.' : 'Noté. Dis-lui pourquoi avec « Ajouter un mot » : elle s’en souviendra au prochain montage.') : 'Avis retiré.');
}
/** « Ajouter un mot » : une phrase sur la vidéo (dans une feuille : la colonne se redessine pendant le travail de l'IA). */
function feuilleMotVideo(nom) {
  const x = ui.notes?.notes?.[nom];
  if (!x) return;
  const e = ui.notes.espace;
  let nt = x.note ?? 0;
  const pouces = () => `<button class="cl-pouce oui${nt === 1 ? ' actif' : ''}" data-pouce="1" title="Ça me plaît">${ic('pouce')}</button><button class="cl-pouce non${nt === -1 ? ' actif' : ''}" data-pouce="-1" title="Pas comme ça">${ic('pouce', 'bas')}</button>`;
  const f = feuille(`<h3>Un mot pour ton IA</h3><p class="sous-titre">Ce qui t’a plu, ou pas, en une phrase. Il rejoint ${e?.type === 'client' ? `le carnet de ${esc(e.nom)}` : 'ton carnet'} : ton IA le relira au prochain montage${e?.type === 'client' ? ` pour ${esc(e.nom)}` : ''}.</p>
    <div class="cl-avis grand"><span class="cl-avis-q">Ton avis</span><span data-pouces>${pouces()}</span></div>
    <label class="champ"><span>Ton mot</span><textarea id="mot-video" maxlength="200" rows="3" placeholder="Exemple : trop long, l’accroche ne se voit pas">${esc(x.mot ?? '')}</textarea></label>
    <div class="pied">${x.mot ? '<button class="btn" data-effacer>Effacer mon mot</button>' : ''}<span class="espace"></span><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-ok>Enregistrer</button></div>`);
  const ta = $('#mot-video', f);
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  const envoyer = async (mot) => {
    try {
      const r = await api('POST', '/api/claude/note', {video: nom, note: nt, mot});
      if (ui.notes?.notes?.[nom]) ui.notes.notes[nom] = {...ui.notes.notes[nom], note: r.fiche?.note ?? (nt || null), mot: r.fiche?.mot ?? (mot || null)};
      fermerFeuille();
      rendreClaude();
      note(mot ? `Ton mot est noté : ton IA le relira au prochain montage${e?.type === 'client' ? ` pour ${e.nom}` : ''}.` : 'Ton avis est noté.');
    } catch (err) { note(err.message, true); }
  };
  f.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-fermer]')) return fermerFeuille();
    const p = ev.target.closest('[data-pouce]');
    if (p) { const v = Number(p.dataset.pouce); nt = nt === v ? 0 : v; $('[data-pouces]', f).innerHTML = pouces(); return; }
    if (ev.target.closest('[data-effacer]')) return envoyer('');
    if (ev.target.closest('[data-ok]')) return envoyer(ta.value.trim());
  });
  ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); envoyer(ta.value.trim()); } });
}
/** « Faire une série » : ce montage devient le modèle des prochains épisodes (Nouveau projet → Comme d'habitude). */
function feuilleSerieVideo(nom) {
  const e = ui.notes?.espace;
  const f = feuille(`<h3>Faire une série</h3><p class="sous-titre">Ce montage devient un modèle${e?.type === 'client' ? ` pour ${esc(e.nom)}` : ''}. Au prochain projet, choisis « Comme d’habitude » : ton IA garde son accroche, son habillage, sa musique et son rythme. Seul le contenu change.</p>
    <div class="guide guide-serie">${geste('bobine', '01', 'Ce montage', 'Il te plaît : il devient le modèle.')}${FLECHE}${geste('extraits', '02', 'Comme d’habitude', 'Un clic dans « Nouveau projet ».')}${FLECHE}${geste('claude', '03', 'Un épisode', 'Même habillage, nouveau contenu.')}</div>
    <label class="champ"><span>Nom de la série</span><input id="nom-serie" maxlength="60" value="${esc(P?.titre ?? '')}" spellcheck="false"></label>
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-ok>${ic('calques')}Créer la série</button></div>`, true);
  const champ = $('#nom-serie', f);
  champ.select();
  const creer = async () => {
    const b = $('[data-ok]', f);
    if (!champ.value.trim()) return champ.focus();
    b.disabled = true;
    try {
      const r = await api('POST', '/api/series', {video: nom, nom: champ.value.trim()});
      fermerFeuille();
      note(`Série « ${r.serie?.nom ?? champ.value.trim()} » créée : retrouve-la dans Nouveau projet → Comme d’habitude.`, false, true);
      rechargerEspaces();
      chargerNotes();
    } catch (err) { note(err.message, true); b.disabled = false; }
  };
  f.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-fermer]')) return fermerFeuille();
    if (ev.target.closest('[data-ok]')) return creer();
  });
  champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); creer(); } });
}
/** « Lier la publication » : le lien de la vidéo publiée, pour suivre ses vues (Treg pour YouTube et TikTok, l'IA sinon). */
function feuilleLierVideo(nom) {
  const x = ui.notes?.notes?.[nom] ?? {publications: []};
  const liees = (x.publications ?? []).filter((p) => p.reseau);
  const deja = new Set(liees.map((p) => p.lien).filter(Boolean));
  // les publications faites par l'IA (avec Treg) qui ne sont pas encore suivies : un clic les propose
  const video = (ui.claude?.versions ?? []).flatMap((v) => v.videos ?? []).find((y) => y.nom === nom);
  const proposees = [...new Map((video?.publications ?? []).filter((p) => /^https:\/\//.test(p.lien ?? '') && !deja.has(p.lien)).map((p) => [p.lien, p])).values()];
  const f = feuille(`<h3>Lier la publication</h3><p class="sous-titre">Tu as publié cette vidéo ? Colle son lien : Dérush relève ses vues un jour, une semaine et un mois après, et les range dans ton Tableau de bord. C’est comme ça qu’il apprend ce qui marche.</p>
    <div class="lier-reseaux">${['youtube', 'tiktok', 'instagram', 'linkedin'].map((r) => logo(r, 28)).join('')}</div>
    ${liees.length ? `<div class="champ"><span>Déjà suivie</span><div class="ia-pubs">${liees.map((p) => `<div class="ia-pub e-publie">${logo(p.reseau, 20)}<span><b>${esc(RESEAUX_UI[p.reseau] ?? p.reseau)}</b><small class="selectionnable">${esc(p.lien ?? '')}</small></span></div>`).join('')}</div></div>` : ''}
    ${proposees.length ? `<div class="champ"><span>Publiée par ton IA</span><div class="ia-idees np-idees">${proposees.map((p) => `<button data-lien="${esc(p.lien)}">${logo(p.reseau, 14)}${esc(RESEAUX_UI[p.reseau] ?? p.reseau)}</button>`).join('')}</div></div>` : ''}
    <div class="champ"><span>Lien de la vidéo publiée</span><div class="lier-champ"><input id="lien-video" placeholder="https://www.tiktok.com/@toi/video/…" spellcheck="false" autocomplete="off"><button class="btn" data-coller title="Coller le lien copié">${ic('copier')}Coller</button></div></div>
    <p class="lier-aide">YouTube, TikTok, Instagram ou LinkedIn. Les vues de YouTube et de TikTok se relèvent avec Treg ; pour les autres, ton IA peut les relire, sur ta demande, depuis le Tableau de bord.</p>
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-ok>${ic('lien')}Lier</button></div>`);
  const champ = $('#lien-video', f);
  champ.focus();
  const lier = async () => {
    const lien = champ.value.trim();
    if (!lien) return champ.focus();
    const b = $('[data-ok]', f);
    b.disabled = true;
    try {
      const r = await api('POST', '/api/suivi/lier', {video: nom, lien});
      fermerFeuille();
      note(`Publication ${RESEAUX_UI[r.reseau] ?? r.reseau ?? ''} liée : ses vues arriveront dans ton Tableau de bord.`, false, true);
      chargerNotes();
    } catch (err) { note(err.message, true); b.disabled = false; }
  };
  f.addEventListener('click', async (ev) => {
    if (ev.target.closest('[data-fermer]')) return fermerFeuille();
    const l = ev.target.closest('[data-lien]');
    if (l) { champ.value = l.dataset.lien; return champ.focus(); }
    if (ev.target.closest('[data-coller]')) {
      try { champ.value = String((await (NATIF ? demanderNatif('coller') : navigator.clipboard.readText())) ?? '').trim(); } catch { note('Le presse-papiers ne se lit pas : colle le lien avec ⌘V.', true); }
      return champ.focus();
    }
    if (ev.target.closest('[data-ok]')) return lier();
  });
  champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); lier(); } });
}
/** Les fichiers remis avec la vidéo (image fixe, storyboard, master, liste des sons…) : leur nombre, leurs noms, leur dossier. */
const annexesHtml = (v) => (v.annexes?.nombre ? `<div class="cl-annexes" title="${esc(v.annexes.fichiers.map((f) => `${f.nom} · ${f.taille_lisible}`).join('\n'))}">${ic('trombone')}<span><b>${v.annexes.nombre} fichier${v.annexes.nombre > 1 ? 's' : ''} joint${v.annexes.nombre > 1 ? 's' : ''} · ${esc(v.annexes.taille_lisible)}</b><small>${esc(v.annexes.fichiers.map((f) => f.nom.split('/').pop()).join(', '))}</small></span><button class="btn petit" data-cl="annexes" data-version="${v.n}">Ouvrir</button></div>` : '');
const cartesVideos = (v) => (v.videos.length > 1
  ? `<div class="cl-lot"><span>${v.videos.length} vidéos · version ${v.n}</span>${SQ.boutonLotIA(v)}<div class="cl-videos">${v.videos.map((_, k) => carteVideo(v, k)).join('')}</div></div>`
  : carteVideo(v, 0));
function bulleHumain(x, c) {
  const pj = (x.pieces ?? []).map((id) => c.pieces.find((p) => p.id === id)).filter(Boolean);
  // un message écrit pendant le travail : lu en route par Claude, ou en attente de la fin (Codex, Gemini)
  let etat = '';
  if (x.pendant) {
    const e = c.en_cours;
    const m = e?.messages?.find((y) => y.quand === x.quand);
    const qui = nomIA(e?.moteur);
    etat = `<small class="cl-pendant">${ic(m?.lu || !e ? 'coche' : 'horloge')}${!e ? (x.apres ? 'Écrit pour après le travail' : 'Écrit pendant le travail') : m?.lu ? `Lu par ${qui}` : x.apres || m?.apres ? `Partira quand ${qui} aura fini ce travail` : m?.prepare ? `${qui} le recevra dès que tes pièces seront prêtes` : e.ecoute && m?.envoye ? `${qui} le lira au prochain geste` : e.ecoute && e.etape === 'preparation' ? `Partira avec la demande` : `Partira dès que ${qui} aura fini`}</small>`;
  }
  return `<div class="cl-b humain${x.pendant ? ' pendant' : ''}">${pj.length ? `<div class="cl-b-pj">${pj.map((p) => vignettePiece(p, true)).join('')}</div>` : ''}${x.texte ? `<div class="selectionnable">${esc(x.texte)}</div>` : ''}${etat}${x.texte ? boutonCopier(x) : ''}</div>`;
}
/** « Copier » : le texte d'un message, tel quel, dans le presse-papiers (pour le donner à une autre IA, le garder…). */
const boutonCopier = (x) => `<button class="cl-copier" data-cl="copier" data-quand="${esc(x.quand ?? '')}" title="Copier ce message">${ic('copier')}</button>`;
function bulleClaude(x, c) {
  if (x.role === 'humain') return bulleHumain(x, c);
  const v = x.version ? c.versions.find((y) => y.n === x.version) : null;
  const long = x.texte.length > 520;
  const m = x.moteur ?? 'claude';
  // les questions qu'elle pose à la fin de sa dernière réponse : « Répondre » prépare la réponse dans la zone d'écriture ;
  // « Au micro » ouvre les questions de la voix off (réponse écrite ou dite), s'il en reste
  const questions = x === c.echanges.at(-1) && !c.en_cours && !x.erreur ? questionsALaFin(x.texte) : [];
  const repondre = questions.length ? `<div class="cl-repondre"><button class="btn petit" data-cl="repondre" data-n="${questions.length}" title="Prépare tes réponses, numérotées, dans la zone d’écriture">${ic('bulle')}Répondre</button>${VO.questionsOuvertes()
    ? `<button class="btn petit" data-cl="vo-ouvrir" title="Réponds question par question, par écrit ou au micro : tes réponses servent à ta voix off">${ic('micro')}Au micro</button>` : ''}</div>` : '';
  // un forfait épuisé : la suite au choix (le crédit API de Claude en dernier recours, une autre IA) ; en Mode Hollywood,
  // une autre IA de l'équipe a déjà pris la suite toute seule : c'est seulement dit
  // (plusieurs comptes : « Continuer avec « Compte 2 » », au clic ; après un relais, passer à l'autre compte pour la suite)
  const derniereBulle = x === c.echanges.at(-1) && !c.en_cours;
  const passer = x.quota_atteint?.relais && derniereBulle ? comptesDispo(c.comptes, x.quota_atteint.moteur, x.quota_atteint.compte ?? 'principal')[0] : null;
  const relaisQuota = x.quota_atteint?.relais ? `<small class="cl-relais">${ic('relais')}${esc(`${nomIA(x.quota_atteint.relais)} a pris la suite, là où ${nomIA(x.quota_atteint.moteur)} s’était arrêté${x.quota_atteint.relais_demande ? ' dans Dérush' : ' (Mode Hollywood)'}.${x.quota_atteint.moteur === 'claude' && c.claude_api?.ok && !passer ? ' À ta prochaine demande, tu pourras choisir Claude avec ton crédit API.' : ''}`)}${passer ? `<button class="lien-btn" data-cl="passer-compte" data-ia="${esc(x.quota_atteint.moteur)}" data-id="${esc(passer.id)}" title="${esc(`Tes prochaines demandes à ${nomIA(x.quota_atteint.moteur)} partiront avec ce compte`)}">${esc(`Passer à ton compte « ${passer.nom} »`)}</button>` : ''}</small>` : '';
  const qa = x.quota_atteint && !x.quota_atteint.relais && derniereBulle ? x.quota_atteint : null;
  const autres = qa ? ['claude', 'codex', 'gemini'].filter((k) => k !== qa.moteur && c[k]?.ok && c.quotas?.[k]?.statut !== 'atteint') : [];
  const dispo = qa ? comptesDispo(c.comptes, qa.moteur, qa.compte ?? 'principal').slice(0, 2) : [];
  const nomCompte = qa?.compte && qa.compte !== 'principal' ? (c.comptes?.[qa.moteur] ?? []).find((k) => k.id === qa.compte)?.nom : null;
  const suiteQuota = qa ? `<div class="cl-quota"><small>${esc(`Le quota de ${nomIA(qa.moteur)}${nomCompte ? ` (ton compte « ${nomCompte} »)` : ''} est atteint.${qa.recharge ? ` Il se recharge ${quandRecharge(qa.recharge)}.` : ''}`)}</small><div class="cl-repondre">${dispo.map((k) => `<button class="btn petit bleu" data-cl="autre-compte" data-ia="${esc(qa.moteur)}" data-id="${esc(k.id)}" title="${esc(`${nomIA(qa.moteur)} reprend ta demande avec ton compte « ${k.nom} » : il repart du dossier de travail`)}">${ic('prise')}${esc(`Continuer avec « ${k.nom} »`)}</button>`).join('')}${qa.moteur === 'claude' && c.claude_api?.ok ? `<button class="btn petit${dispo.length ? '' : ' bleu'}" data-cl="credit-api" title="Claude reprend ta demande avec le crédit de ton compte API (payé à l’usage), pour cette fois seulement">${ic('etincelle', 'plein')}Continuer avec mon crédit API</button>` : ''}${autres.length ? `<button class="btn petit" data-cl="choisir-ia">${ic('prise')}Monter avec ${autres.map((k) => nomIA(k)).join(' ou ')}</button>` : ''}</div>${qa.moteur === 'claude' && !c.claude_api?.cle && !dispo.length ? '<small class="dim">Du crédit sur l’API de Claude ? Branche-le dans Connexions (« Le crédit API de Claude ») : Dérush te le proposera ici, en dernier recours.</small>' : ''}</div>` : '';
  const cout = x.credit_api ? `<small class="cl-cout">${ic('etincelle', 'plein')}Payé avec ton crédit API${x.credit_api.usd != null ? ` : ${prixUsd(x.credit_api.usd)}` : ''}</small>` : '';
  // le Mode Hollywood : qui a réalisé, monté et dessiné cette vidéo
  const equipeFaite = x.equipe && (x.version || x.equipe.dessins || x.equipe.relais) ? ligneEquipe(x.equipe) : '';
  const verif = x.relecture;
  const controle = verif?.lecture_complete && x.version
    ? `<small class="cl-relais">${ic(verif.sons ? 'oreille':'oeil')}${verif.reprise?'Seconde vérification':'Vérification'} · ${esc(String(verif.planches))} planche${verif.planches>1?'s':''} et ${verif.sons?'son complet':'vidéo muette'} reçus par ChatGPT</small>` : '';
  const fait = monteurActif({modeles_ia: c.modeles_ia, en_cours: x});
  const signature = m === 'codex' && fait?.modele ? [fait.modele, fait.niveau].filter(Boolean).join(' · ') : nomIA(m);
  return `<div class="cl-b claude${x.erreur ? ' erreur' : ''}${x.arret ? ' arret' : ''}"><div class="qui">${logo(m, 16)}<span>${esc(signature)}</span>${x.duree_s ? `<small>${esc(dureeLisible(x.duree_s))}</small>` : ''}${x.texte ? boutonCopier(x) : ''}</div><div class="cl-texte-b${long ? ' coupe' : ''}">${mdLeger(x.texte)}</div>${controle}${long ? '<button class="cl-lien" data-cl="deplier">Tout lire</button>' : ''}${x.erreur && !qa && !x.arret ? `<button class="cl-lien cl-signaler" data-cl="signaler-bug" data-texte="${esc(String(x.texte ?? '').slice(0, 300))}" title="Dérush joint son diagnostic : tu vois tout avant d’envoyer">Signaler ce bug à l’équipe</button>` : ''}${repondre}${relaisQuota}${suiteQuota}${cout}${equipeFaite}${v ? cartesVideos(v) + annexesHtml(v) : ''}${x.publications?.length && !v ? publicationsHtml(x.publications) : ''}${x.credits_sons?.texte ? creditsHtml(x.credits_sons) : ''}</div>`;
}
/** La bulle de l'IA au travail : la bobine tourne, une ligne dit ce qu'elle fait, son rendu passe en petit ; le détail se déplie. */
// Ce qu'une demande dure d'ordinaire à chaque niveau (avant que cet ordinateur en ait mesuré une lui-même)
const AIDE_LONGUE = {
  rapide:'Pour un premier essai ou une correction localisée.',
  soigne:'Pour monter par chapitres et vérifier les raccords.',
  max:'Pour approfondir les choix de plans et la finition. Le temps dépend du film et du rendu.',
};
const DUREES_NIVEAU = {rapide: 'souvent 5 à 10 min', soigne: 'souvent 15 à 30 min', max: 'souvent 40 à 70 min'};
const ETAPES_TRAVAIL = [['preparation', 'Préparation'], ['ia', 'Montage'], ['rendu', 'Rendu'], ['livraison', 'Contrôle']];
function bulleTravail(c) {
  const e = c.en_cours;
  const actif = monteurActif(c);
  const niveau = actif?.niveau && (e.moteur === 'codex' && !e.persistant ? 'Réflexion ' + actif.niveau.toLowerCase() : actif.niveau);
  const details = [actif?.modele || nomIA(e.moteur), niveau, e.publier && 'Publication'].filter(Boolean).join(' · ');
  return `<div class="cl-b claude travail" id="cl-travail"><div class="cl-travail-tete">${ill('bobine')}<div><b id="cl-etape"></b><small><span id="cl-temps"></span> · ${esc(details)}</small></div></div>
    <ol class="cl-etapes" id="cl-etapes">${ETAPES_TRAVAIL.map(([k, n]) => `<li data-etape="${k}"><i></i><span>${n}</span></li>`).join('')}</ol>
    <div class="cl-barre" role="progressbar" aria-label="Progression de l’étape" aria-valuemin="0" aria-valuemax="100"><i id="cl-jauge"></i></div>
    <p class="cl-geste cache" id="cl-geste" role="status"></p>
    <div class="cl-provisoire cache" id="cl-provisoire"></div>
    <button class="cl-mini cache" id="cl-mini" data-cl="voir-direct" title="Voir en grand dans le lecteur"><img alt=""><span></span></button>
    <details class="ia-detail"${ui.clDetail ? ' open' : ''}><summary>Détails de l’activité</summary><p class="cl-attente" id="cl-attente"></p><ul class="cl-activite" id="cl-activite"></ul>
    <button class="cl-lien" data-cl="pourquoi-long">${ic('aide')}Pourquoi c’est long, et que faire en attendant ?</button>
    <button class="cl-lien" data-cl="telephone">${ic('tel-direct')}Suivre sur mon téléphone</button></details></div>`;
}
/** La feuille qui explique l'attente : ce que fait l'IA, ce qui la rend longue, ce qu'on peut faire pendant ce temps. */
function feuillePourquoiLong() {
  const e = ui.claude?.en_cours;
  const qui = nomIA(e?.moteur);
  const habituel = modeProjet()==='longue'?'La durée dépend des rushes, des chapitres et du nombre de rendus.':e?.habituel_s ? `Sur ton ordinateur, une vidéo à ce niveau prend d’habitude ${dureeLisible(e.habituel_s)}.` : `À ce niveau, c’est ${DUREES_NIVEAU[e?.qualite] ?? 'variable'}.`;
  const f = feuille(`<h3>Pourquoi c’est long</h3>
    <p class="sous-titre">${esc(qui)} prépare le montage, choisit les passages et vérifie le résultat sur des extraits du rendu. ${esc(habituel)}</p>
    <div class="pourquoi-grille">
      <div>${ic('oeil')}<b>Il repère les plans</b><small>Les planches d’images et les paroles disponibles l’aident à retrouver les bons passages.</small></div>
      <div>${ic('etincelle')}<b>Il réfléchit</b><small>Le niveau Maximum laisse davantage de temps pour comparer les choix. Rapide convient à une retouche ciblée.</small></div>
      <div>${ic('rendu')}<b>Il rend et vérifie</b><small>La vidéo est fabriquée image par image, puis contrôlée. Une correction refait un rendu.</small></div>
    </div>
    <h4>Pendant ce temps, tu peux</h4>
    <ul class="pourquoi-liste">
      <li>${ic('bulle')}<span><b>Lui écrire.</b> ${e?.ecoute ? `${esc(qui)} lit ton message au geste suivant, sans recommencer.` : `Ton message partira dès que ${esc(qui)} aura fini.`}</span></li>
      <li>${ic('tel-direct')}<span><b>Partir, et suivre sur ton téléphone.</b> Clique sur le téléphone, en haut : tu scannes un code, et tu vois l’avancée d’où tu veux chez toi.</span></li>
      <li>${ic('ciseaux')}<span><b>Continuer ton montage.</b> La timeline reste à toi. À la fin, tu choisiras de repartir de ton montage ou de garder son travail.</span></li>
      <li>${ic('micro')}<span><b>Enregistrer ta voix</b>, préparer une musique ou un bruitage dans « Créer », analyser tes médias.</span></li>
      <li>${ic('eclair')}<span><b>La prochaine fois</b>, choisis <b>Rapide</b> pour une retouche ou une question : le niveau Maximum est fait pour la première version.</span></li>
    </ul>
    <div class="pied"><span class="espace"></span><button class="btn principal" data-fermer>Compris</button></div>`);
  return f;
}
/** Ce que l'IA est en train de faire, dit simplement. */
function etapeClaude(a, qui = 'L’IA') {
  if (!a) return `${qui} ouvre ton dossier`;
  const t = a.texte.toLowerCase();
  if (a.icone === 'globe') return `${qui} publie ta vidéo`;
  if (a.icone === 'cube') return `${qui} travaille en 3D`;
  if (a.icone === 'onde') return `${qui} crée le son avec ElevenLabs`;
  if (a.icone === 'film' && /rend/.test(t)) return `${qui} fabrique la vidéo`;
  if (a.icone === 'crayon') return `${qui} écrit le montage`;
  if (a.icone === 'loupe') return `${qui} se renseigne`;
  if (a.icone === 'nuage') return `${qui} regarde ton Drive`;
  if (a.icone === 'oeil' || /vérif|contrôl|mesur|regard|compar/.test(t)) return `${qui} regarde et vérifie`;
  if (/compétence/.test(t)) return `${qui} relit ses fiches de montage`;
  if (a.icone === 'bulle') return `${qui} réfléchit`;
  return `${qui} monte ta vidéo`;
}
/** Met à jour la bulle de travail sans tout redessiner (l'humain peut lire ou écrire pendant ce temps). */
function majTravail(c) {
  const e = c?.en_cours;
  if (!e || !$('#cl-travail')) return;
  const haut = $('#cl-haut');
  const suivait = enBasDuFil(haut);
  ui.clDebut = Date.now() - e.depuis_s * 1000;
  $('#cl-temps').textContent = minSec(e.depuis_s);
  const r = dernierRendu(c);
  const enRendu = renduActif(r);
  const pct = r?.total ? Math.min(100, Math.round((100 * (r.rendues ?? 0)) / r.total)) : 0;
  const qui = nomIA(e.moteur);
  $('#cl-etape').textContent = e.arret ? 'Arrêt en cours…'
    : e.etape === 'preparation' ? (P.montage.length ? 'Dérush prépare tes plans' : 'Dérush prépare tes rushes') + (e.progression > 0 ? ` · ${Math.min(99, Math.floor(100 * e.progression))} %` : '')
      : e.etape === 'livraison' ? (e.reponse ? `${qui} a fini : Dérush vérifie la vidéo` : 'Dérush récupère tes vidéos')
        : enRendu ? (r.etape === 'assemblage' ? `${qui} prépare le rendu de « ${r.titre} »` : r.etape === 'son' ? `${qui} mixe le son de « ${r.titre} »` : `${qui} rend « ${r.titre} » · ${pct} %`)
          : etapeClaude(e.activite.at(-1), qui);
  // l'étape où l'on en est (et celles déjà passées)
  const ici = e.etape === 'preparation' ? 'preparation' : e.etape === 'livraison' ? 'livraison' : enRendu ? 'rendu' : 'ia';
  const rang = ETAPES_TRAVAIL.findIndex(([k]) => k === ici);
  $$('#cl-etapes li').forEach((li, k) => { li.classList.toggle('faite', k < rang); li.classList.toggle('ici', k === rang); });
  const attente = $('#cl-attente');
  const geste = $('#cl-geste');
  const dernier = e.activite.at(-1)?.texte?.trim() ?? '';
  const action = !e.arret && e.etape === 'ia' && !enRendu && dernier !== $('#cl-etape').textContent ? dernier : '';
  if (geste.textContent !== action) {
    geste.textContent = action;
    geste.classList.toggle('cache', !action);
  }
  if (attente) {
    const habituel = modeProjet()==='longue'?'la durée dépend des rushes et des rendus':e.habituel_s ? `d’habitude ${dureeLisible(e.habituel_s)} à ce niveau sur ton ordinateur` : DUREES_NIVEAU[e.qualite] ?? '';
    // en mode persistant, l'heure limite remplace la durée habituelle
    const persistant = e.persistant ? `Mode persistant : ChatGPT vérifie son rendu et le corrige${e.persistant.jusqu_a ? `, jusqu’à ${heureCourte(e.persistant.jusqu_a)} au plus` : `, ${dureePersistant(e.persistant.minutes)} au plus`}. ` : '';
    attente.innerHTML = `${persistant ? esc(persistant) : habituel ? `${esc(habituel.charAt(0).toUpperCase() + habituel.slice(1))}. ` : ''}${e.ecoute ? `Tu peux lui écrire : il le lira au prochain geste.` : `Tu peux écrire la suite : elle partira à la fin.`}`;
    if(e.chapitres?.texte){
      const suivi=document.createElement('b');
      suivi.textContent=e.chapitres.texte;
      attente.prepend(suivi,document.createElement('br'));
    }
  }
  // sa réponse, à lire tout de suite, pendant que Dérush contrôle encore la vidéo (textes, voix, rythme)
  const prov = $('#cl-provisoire');
  if (prov) {
    prov.classList.toggle('cache', !e.reponse);
    if (e.reponse && prov.dataset.texte !== e.reponse) { prov.dataset.texte = e.reponse; prov.innerHTML = `<small>${ic('coche')}Sa réponse, pendant que Dérush vérifie la vidéo (textes à l’écran, voix, rythme) :</small><div class="cl-texte-b">${mdLeger(e.reponse)}</div>`; }
  }
  const jauge = $('#cl-jauge');
  const mesure = e.etape === 'preparation' || (enRendu && r.etape === 'rendu');
  jauge.parentElement.classList.toggle('cache', !mesure);
  if (mesure) {
    const valeur = e.etape === 'preparation' ? Math.min(100, Math.max(0, Math.round((e.progression || 0) * 100))) : pct;
    jauge.style.width = `${valeur}%`;
    jauge.parentElement.setAttribute('aria-valuenow', String(valeur));
  }
  // le direct en petit : la dernière image rendue, ou l'image que Claude regarde
  const mini = $('#cl-mini');
  const vue = e.direct?.vues?.at(-1);
  const recentVue = vue && (!r || !enRendu) && (!r?.fin || vue.t * 1000 + ui.clDebut > Date.parse(r.fin));
  const src = r?.images.length && !recentVue ? urlDirect(r, r.images.at(-1)) : vue ? urlVue(vue.n) : null;
  mini.classList.toggle('cache', !src);
  if (src) {
    const img = $('img', mini);
    if (img.dataset.src !== src) { const pre = new Image(); pre.onload = () => { img.src = src; }; pre.src = src; img.dataset.src = src; }
    $('span', mini).innerHTML = r?.images.length && !recentVue ? `<i class="point-direct"></i>${enRendu ? 'En direct' : 'Dernier rendu'} · ${esc(r.titre ?? '')}` : `${ic('oeil')}${qui} regarde « ${esc(vue.nom)} »`;
  }
  const total = e.n_activite ?? e.activite.length;
  const nouveaux = Math.min(e.activite.length, Math.max(0, total - (ui.clTotal ?? 0)));
  ui.clTotal = total;
  const ul = $('#cl-activite');
  for (const a of nouveaux ? e.activite.slice(-nouveaux) : []) {
    const li = document.createElement('li');
    if (a.icone === 'bulle') li.className = 'parole';
    li.innerHTML = `${ic(a.icone)}<span>${esc(a.texte)}</span>`;
    ul.append(li);
  }
  while (ul.children.length > 30) ul.firstElementChild.remove();
  if (suivait) haut.scrollTop = haut.scrollHeight;
  montrerRetourAuFil(haut);
}
setInterval(() => { const el = $('#cl-temps'); if (el && ui.claude?.en_cours && ui.clDebut) el.textContent = minSec((Date.now() - ui.clDebut) / 1000); }, 1000);

const hauteurTexte = (ta) => { ta.style.height = 'auto'; ta.style.height = `${Math.min(220, ta.scrollHeight)}px`; };
// pendant le travail, seul un texte peut partir (les pièces jointes et les réglages attendent la fin)
const majEnvoi = () => { const b = $('#cl-envoyer'); if (b) b.disabled = ui.claude?.en_cours ? !(ui.brouillon.trim() || piecesEnAttente().length) || !!ui.claude.en_cours.arret :!(ui.brouillon.trim() || piecesEnAttente().length || ui.reglagesIA.length) || !iaPrete(); };
$('#claude').addEventListener('click', (e) => {
  const i = e.target.closest('[data-reglage-i]')?.dataset.reglageI;
  if (i == null) return;
  ui.reglagesIA.splice(Number(i), 1);
  rendreBlocsIA();
  rendreClaude();
});

const elementMenu = (act, icone, txt) => `<button data-cl="${act}" role="menuitem">${ic(icone)}<span>${txt}</span></button>`;
/** Le menu « … » de la colonne : tout ce qui n'est pas la conversation. */
const menuIA = (c, suite) => `<div class="ia-menu" role="menu">
  ${elementMenu('connexions', 'prise', 'Connexions')}
  ${elementMenu('profil', 'profil', 'Mon profil de créateur')}
  ${elementMenu('brief', 'texte', 'Brief et format')}
  ${elementMenu('miniature', 'image', 'Créer une miniature')}
  ${elementMenu('studio', 'onde', 'Créer avec ElevenLabs')}
  ${elementMenu('vo-ouvrir', 'micro', 'Voix off : questions et choix')}
  ${elementMenu('vo-studio', 'micro', 'Voix off sur téléphone')}
  ${elementMenu('creer', 'rendu', 'Créer la vidéo sans IA')}
  ${elementMenu('pack', 'dossier', 'Pack pour une autre IA')}
  ${c.atelier_chemin ? elementMenu('atelier', 'finder', 'Dossier de travail de l’IA') : ''}
  ${suite ? elementMenu('oublier', 'poubelle', 'Effacer la conversation') : ''}
</div>`;

/** Ce qui, dans les notes des vidéos livrées, change l'affichage des cartes (pour la clé de rendreClaude). */
const signatureNotes = () => (ui.notes ? [ui.notes.espace?.id ?? '', !!ui.notes.espace?.apprend, ui.notes.espace?.type ?? '',
  Object.entries(ui.notes.notes ?? {}).map(([k, v]) => [k, v.note ?? 0, v.mot ?? '', v.espace ?? '', (v.publications ?? []).map((p) => p.lien ?? p.reseau).join(' ')])] : null);
const enBasDuFil = (haut) => haut.scrollHeight - haut.clientHeight - haut.scrollTop < 36;
function montrerRetourAuFil(haut) {
  const bouton = haut.parentElement?.querySelector('#cl-revenir');
  if (bouton) bouton.classList.toggle('cache', enBasDuFil(haut));
}
/** La colonne de l'IA : une conversation simple. En haut l'IA choisie, au milieu les messages et les vidéos, en bas la zone d'écriture. */
function rendreClaude() {
  const box = $('#claude');
  if (!P || box.classList.contains('cache')) return;
  const c = ui.claude;
  if (!c) {
    if (box.dataset.cle !== 'attente') { box.dataset.cle = 'attente'; box.innerHTML = `<div class="cl-haut" id="cl-haut"><div class="ia-accueil">${ill('claude')}<h2>Un instant…</h2></div></div>`; }
    return;
  }
  const m = moteurIA();
  const pret = iaPrete(m);
  const actif = monteurActif(c);
  const affiche = actif?.moteur ?? m;
  const detail = actif ? [actif.modele, actif.niveau] : [nomModeleIA(m), c.qualites?.[qualiteIA()]?.nom, vitesseIA(m) ? nomVitesse(vitesseIA(m)) : null];
  const suite = c.echanges.length > 0;
  const peutSuivre = suite && !!c.session;
  // « Pour qui ? » a changé : le serveur repart d'un dossier et d'une conversation neufs, quoi qu'on choisisse
  const depart = !peutSuivre || c.espace_change ? 'nouveau' : (ui.depart ?? (c.montage_change ? 'nouveau' : 'suite'));
  const attente = piecesEnAttente();
  const envoyees = piecesEnvoyees();
  const cle = JSON.stringify([modeProjet(), ui.reglagesIA.map((r) => r.texte), m, pret, qualiteIA(), modeleIA(), c.echanges.length, c.echanges.at(-1)?.quand ?? '', c.versions.map((v) => [v.n, v.videos.map((x) => (x.publications ?? []).length)]), depart, c.montage_change, c.espace_change, c.decoupe_ia, ui.vue, ui.versionVue, ui.videoVue, c.atelier ?? '', !!c.en_cours, c.pieces.map((x) => [x.id, x.role, x.message, x.en_preparation, !!x.erreur, x.apercu, x.introuvable]), P.medias.length, ui.clRecus, ui.clMenu, ui.clMenuVideo, c.drive?.synchronise, c.elevenlabs,
    // pour qui l'IA monte (ligne « Pour : »), et les notes des vidéos livrées (pouces, mot, publications suivies)
    ui.espace ? [ui.espace.id, ui.espace.nom, ui.espace.couleur] : null, signatureNotes(), ui.driveCarte,
    // la note sur 100 de chaque vidéo livrée (le bouton « Faire noter ma vidéo »)
    NOTES.par, nomModeleIA(), entendMontage(), persistantIA(), vitesseIA(m)?.id, !!seq.segs.length,
    // Hollywood allumé ou non, et l'équipe (ses IA, sa phrase) : sans eux, un clic sur « Hollywood » ne redessinait pas le
    // bouton, qui restait sur l'ancien choix jusqu'au changement suivant (11.6.1) ; de même pour « Vidéo finie » ou « Dans
    // ma timeline » (12.0.1 : en 12.0, le bouton « Timeline » ne s'allumait qu'au changement suivant)
    c.hollywood?.ok ?? false, c.hollywood?.actif ?? false, c.equipe?.membres ?? null, c.equipe?.phrase ?? '',
    actif, !!c.en_cours?.ecoute, !!ui.apresTravail,
    // la carte « Une voix off ? » (et le bouton « Au micro » sous les questions de l'IA)
    VO.signature(),
    // les vidéos de la timeline : laquelle est ouverte, leurs noms, une vidéo de l'IA qui y entre (public/sequences.js)
    SQ.signature(), c.sequence_change, c.sequence_atelier?.nom ?? null,
    // ce que devient chaque vidéo livrée dans la timeline (plan par plan ou le fichier) et la vidéo qui en est déjà faite
    c.versions.map((v) => v.videos.map((x) => [x.timeline ?? null, x.dans_timeline?.id ?? null]))]);
  if (box.dataset.cle === cle) return majTravail(c);
  const ancien = $('#cl-texte', box);
  const focus = !!ancien && document.activeElement === ancien;
  const delaiAuClavier = document.activeElement?.closest('.cl-quand button')?.dataset.apres;
  const curseur = ancien ? [ancien.selectionStart, ancien.selectionEnd] : [0, 0];
  const ancienHaut = $('#cl-haut', box);
  const defile = ancienHaut?.scrollTop ?? 0;
  const enBas = !ancienHaut || enBasDuFil(ancienHaut);
  const nbMessagesAvant = ancienHaut?.querySelectorAll('.cl-fil > .cl-b:not(.travail)').length ?? 0;
  const focusHistorique = ancienHaut && document.activeElement === ancienHaut;
  const etapeFil = `${c.atelier}/${c.echanges.length}/${!!c.en_cours}`;
  const nouvelEchange = ui.clEchanges !== etapeFil;
  ui.clEchanges = etapeFil;
  box.dataset.cle = cle;
  ui.clTotal = 0;

  // en haut : l'IA choisie (un clic pour changer), ce qu'elle a reçu, et le menu
  const tete = `<div class="ia-tete"><h2>Montage IA</h2>
    <button class="ia-choix" data-cl="choisir-ia" title="${actif ? 'Montage en cours. Choisir l’IA de la prochaine demande' : 'Choisir l’IA, le modèle et la qualité'}">${logo(affiche, 26)}<span><b>${affiche === 'codex' ? 'ChatGPT' : nomIA(affiche)}${(actif?.ecoute ?? entendMontage()) ? `<span class="ia-audio" title="Le modèle peut regarder et écouter le rendu">${ic('oreille')}Son</span>` : ''}</b><small>${actif || pret ? esc(detail.filter(Boolean).join(' · ')) : 'à connecter'}</small></span>${ic('img-plus', 'chevron')}</button>
    <span class="espace"></span>
    ${envoyees.length ? `<button class="ia-recus${ui.clRecus ? ' actif' : ''}" data-cl="recus" title="Les fichiers que l’IA a reçus">${ic('trombone')}<span>${envoyees.length}</span></button>` : ''}
    <button class="icone-btn${ui.clMenu ? ' actif' : ''}" data-cl="menu" title="Plus : connexions, brief, créer sans IA…">${ic('points')}</button>
    ${ui.clMenu ? menuIA(c, suite) : ''}</div>`;
  const recus = ui.clRecus && envoyees.length ? `<div class="ia-recus-liste">${envoyees.map(lignePiece).join('')}<small>L’IA les retrouve à chaque message, avec tes créations ElevenLabs.</small></div>` : '';
  const brancher = pret ? '' : `<div class="ia-brancher"><div class="logos">${logo('claude', 38)}${logo('codex', 38)}${logo('gemini', 38)}</div><b>Branche ton IA</b><p>Claude (avec ton compte Claude), Codex (avec ton compte ChatGPT) ou Gemini (avec ton compte Google). Un clic pour l’installer, un pour te connecter.</p><button class="btn principal" data-cl="connexions">${ic('prise')}Connexions</button></div>`;
  const modeP = modeProjet();
  const matiere = {extraits: 'Dépose ta longue vidéo ou ton podcast, en entier : ton IA en tirera les meilleurs moments.', son: 'Dépose ta musique, ta voix ou ton podcast : ton IA crée les images qui vont avec.'}[modeP]
    ?? 'Dépose tes vidéos, tes sons ou tes photos sur la fenêtre, ou joins-les à ton message avec le trombone.';
  const accueil = suite || c.en_cours ? '' : modeP === 'longue'
    ? `<div class="ia-accueil ia-brief"><h2>Vidéo longue · YouTube</h2><p>${esc(GENRES_LONGS[genreLong(P.brief)])}${P.brief.duree_visee ? ' · '+esc(P.brief.duree_visee) : ''}</p>
      <div class="ia-accueil-act"><button class="btn" data-a="longue">Script et sources</button><button class="btn" data-a="importer">${ic('plus')}Importer</button></div>${pret ? blocIdees(false) : ''}</div>`
    : modeP === 'motion' && !P.medias.length
    ? `<div class="ia-accueil">${ill('motion')}<h2>Décris ton animation</h2><p>Pas besoin de vidéo : le sujet, les mots à afficher, la durée, le style. Joins ton logo ou ta charte si tu en as.</p>${pret ? blocIdees(false) : ''}</div>`
    : !P.medias.length && !c.pieces.length
    ? `<div class="ia-accueil">${ill(DESSINS_MODE[modeP] === 'claude' ? 'rushes' : DESSINS_MODE[modeP])}<h2>D’abord, ta matière</h2><p>${matiere}</p><div class="ia-accueil-act"><button class="btn principal" data-a="importer">${ic('plus')}Importer</button><button class="btn" data-a="drive" title="Retrouver tes rushes dans ton Google Drive, par jour">${logo('drive', 16)}Depuis mon Drive</button></div></div>`
    : `<div class="ia-accueil ia-brief"><h2>${seq.segs.length ? 'Que veux-tu améliorer ?' : 'Qu’est-ce qu’on monte ?'}</h2><p>${seq.segs.length ? 'Décris la retouche ou choisis une idée.' : 'Indique le sujet et la durée, ou choisis une idée.'}</p>${pret ? blocIdees(false) : ''}</div>`;
  const fil = suite || c.en_cours ? `<div class="cl-fil">${c.echanges.map((x) => bulleClaude(x, c)).join('')}${c.en_cours ? bulleTravail(c) : ''}</div>` : '';
  const dansOuverte = SQ.dansOuverte();
  const reprendre = suite && c.decoupe_ia && !c.en_cours
    ? `<button class="ia-reprendre" data-cl="decoupe">${ic('ciseaux')}<span><b>Mettre sa découpe dans ma timeline</b><small>${c.decoupe_ia} passages choisis par l’IA, à retoucher si tu veux.${dansOuverte ? ` Ils iront dans « ${esc(dansOuverte)} », la vidéo ouverte.` : ''}</small></span></button>` : '';
  const dansLeFil = new Set(c.echanges.map((x) => x.version).filter(Boolean));
  const anciennes = c.versions.filter((v) => !dansLeFil.has(v.n));
  const bande = anciennes.length ? `<div class="cl-anciennes"><span>${suite ? 'Versions d’avant' : 'Vidéos déjà faites'}</span>${anciennes.map((v) => `<button data-version="${v.n}"${ui.vue === 'claude' && ui.versionVue === v.n ? ' class="actif"' : ''} title="Regarder la version ${v.n}">${ic('lire', 'plein')}v${v.n}${v.videos.length > 1 ? ` · ${v.videos.length}` : ''}</button>`).join('')}</div>` : '';
  const relances = suite && pret && !c.en_cours && c.echanges.at(-1)?.role === 'claude' && !c.echanges.at(-1)?.erreur
    ? `<details class="cl-relances"${ancienHaut?.querySelector('.cl-relances')?.open ? ' open' : ''}><summary>${ic('etincelle')}Idées de retouches${ic('img-plus', 'deplier')}</summary>${blocIdees(true)}</details>` : '';
  // après un montage livré : ton IA demande la permission d'apprendre de tes vidéos publiées (leurs chiffres)
  const finLivree = suite && pret && !c.en_cours && c.echanges.at(-1)?.role === 'claude' && !!c.echanges.at(-1)?.version;
  if (finLivree) {
    const cleP = `${ui.espace?.id ?? 'moi'}:${c.versions.at(-1)?.n ?? 0}`;
    if (ui.propApprendreCle !== cleP) {
      ui.propApprendreCle = cleP;
      ui.propApprendre = null;
      api('GET', `/api/apprendre/proposition?espace=${encodeURIComponent(ui.espace?.id ?? 'moi')}`).then((r) => { ui.propApprendre = r; if (r.proposer) rendreClaude(); }).catch(() => {});
    }
  }
  const pa = finLivree && ui.propApprendre?.proposer ? ui.propApprendre : null;
  const apprendre = pa ? `<div class="ia-apprendre">${ic('etincelle', 'plein')}<span><b>Apprendre de tes vidéos publiées ?</b><small>${pa.meilleure?.titre ? `« ${esc(pa.meilleure.titre)} »` : 'Ta meilleure vidéo'} : ${esc(Number(pa.meilleure?.vues ?? 0).toLocaleString('fr-FR'))} vues${pa.meilleure?.multiple ? ` (${esc(String(pa.meilleure.multiple).replace('.', ','))} fois ta moyenne)` : ''}. Ton IA peut regarder ce qui a marché sur tes ${pa.avec_chiffres} vidéo${pa.avec_chiffres > 1 ? 's' : ''} suivie${pa.avec_chiffres > 1 ? 's' : ''}, et s’en servir aux prochains montages.</small></span><div class="ia-apprendre-act"><button class="btn petit" data-cl="apprendre-non">Plus tard</button><button class="btn petit claude" data-cl="apprendre-oui">Oui, regarde</button></div></div>` : '';
  // en bas : le montage a changé depuis ? (sinon, rien à choisir) puis la zone d'écriture
  // (l'espace a changé : montage_change est vrai aussi, car l'empreinte du montage contient l'espace ; rien à choisir)
  const changement = suite && !c.en_cours && c.espace_change ? `<div class="ia-change">${ic('attention')}<span>Ce projet est maintenant pour ${esc(ui.espace?.nom ?? 'un autre espace')} : ton IA repartira d’un dossier et d’une conversation neufs.</span></div>`
    : peutSuivre && !c.en_cours && c.montage_change ? `<div class="ia-change${c.sequence_change && c.sequence_atelier?.nom ? ' seq' : ''}">${ic('attention')}<span>${c.sequence_change && c.sequence_atelier?.nom ? `L’IA a préparé son dossier pour « ${esc(c.sequence_atelier.nom)} ».` : 'Tu as modifié ton montage.'}</span><div class="segmente"><button data-depart="nouveau"${depart === 'nouveau' ? ' class="actif"' : ''} title="${c.sequence_change ? 'L’IA repart de la vidéo ouverte dans la timeline, en gardant tes demandes' : 'L’IA repart de ton montage tel qu’il est maintenant, en gardant tes demandes'}">Repartir de lui</button><button data-depart="suite"${depart === 'suite' ? ' class="actif"' : ''} title="L’IA continue son propre travail">Continuer</button></div></div>` : '';
  const qui = nomIA(m);
  const texteVide = !pret ? 'Branche d’abord ton IA (Connexions)…' : c.en_cours ? (c.en_cours.ecoute ? `Écris à ${nomIA(c.en_cours.moteur)} pendant qu’il travaille : il le lira au prochain geste…` : `Écris la suite : elle partira dès que ${nomIA(c.en_cours.moteur)} aura fini…`)
    : attente.length ? `Dis à ${qui} quoi en faire, ou envoie tel quel…`
      : suite ? 'Une retouche ou une question…'
        : modeP === 'longue' ? 'Décris le sujet du film, ton public et la durée visée…' : modeP === 'motion' ? 'Décris ton animation, le texte et la durée…' : seq.segs.length ? 'Ex. Resserre le début et adoucis la musique…' : 'Ex. Monte un vlog de 30 s avec mes rushes…';
  const quand = c.en_cours?.ecoute ? `<div class="cl-delai"><span>Envoyer</span><div class="segmente cl-quand" role="group" aria-label="Quand envoyer le message"><button data-cl="quand-envoyer" data-apres="0" aria-pressed="${!ui.apresTravail}" title="Claude le lit au prochain geste">Maintenant</button><button data-cl="quand-envoyer" data-apres="1" aria-pressed="${!!ui.apresTravail}" title="Commencer une nouvelle demande à la fin de ce travail">Après ce travail</button></div></div>` : '';
  const preparer = pret && !c.en_cours ? `<button class="cl-preparer" data-cl="preparer" title="Préparer ma demande de montage" aria-label="Préparer ma demande">${ic('baguette')}<span>Préparer</span></button>` : '';
  const compose = `<div class="cl-compose${attente.length ? ' avec-pj' : ''}" id="cl-compose">
    <div class="cl-complements">
      ${ui.reglagesIA.length ? `<div class="cl-reglages"><small>${ic('reglages')}${ui.reglagesIA.length} réglage${ui.reglagesIA.length > 1 ? 's' : ''} sur la table de montage, envoyé${ui.reglagesIA.length > 1 ? 's' : ''} avec ton message</small>${ui.reglagesIA.map((r, i) => `<span class="bloc-regle" title="${esc(r.texte)}"><b>${esc(r.nom)}</b> ${esc(r.texte)}<button data-reglage-i="${i}" title="Retirer ce réglage">${ic('fermer')}</button></span>`).join('')}</div>` : ''}
      ${attente.length ? `<div class="cl-pjs">${attente.map(pucePiece).join('')}</div>` : ''}
    </div>
    <textarea id="cl-texte" rows="2" aria-label="Message à l’IA de montage" spellcheck="true" placeholder="${esc(texteVide)}"${pret ? '' : ' disabled'}></textarea>
    ${quand}
    <div class="cl-envoi">${preparer}
      <button class="cl-joindre" data-cl="joindre" title="Joindre un fichier ou une référence">${ic('trombone')}</button>
      ${c.drive?.synchronise ? `<button class="cl-joindre" data-cl="joindre-drive" title="Joindre depuis ton Google Drive">${logo('drive', 16)}</button>` : ''}
      <button class="cl-joindre cl-style" data-cl="styles" title="Choisir un style de montage, un tableau en mouvement ou une animation illustrée">${ic('palette')}</button>
      <button class="cl-joindre" data-cl="dicter" title="Dicter une consigne à la voix avec le passage affiché dans la timeline" aria-label="Dicter une consigne">${ic('micro')}</button>
      <button class="cl-joindre" data-cl="contexte" title="Voir le contexte transmis à l’IA" aria-label="Voir le contexte">${ic('oeil')}</button>
    <span class="espace"></span>${c.en_cours ? `<button data-cl="arreter" class="stop" title="Arrêter ${qui}">${ic('stop', 'plein')}</button><button data-cl="envoyer" id="cl-envoyer" title="${c.en_cours.ecoute ? (ui.apresTravail ? 'Envoyer quand il aura fini ce travail (⌘↵)' : 'Lui écrire pendant son travail (⌘↵)') : 'Envoyer à la fin de son travail (⌘↵)'}">${ic('envoi')}</button>` : `<button data-cl="envoyer" id="cl-envoyer" title="Envoyer à ${qui} (⌘↵)">${ic('envoi')}</button>`}</div>
    <div class="cl-depot-ici">${ic('trombone')}<span>Lâche ici : ${qui} le recevra avec ton message</span></div></div>`;
  // pour qui l'IA monte ce projet : toujours visible près de la zone d'écriture (un clic pour changer)
  const E = ui.espace;
  const pour = E ? `<button class="cl-pour${E.type === 'neutre' ? ' neutre' : ''}" data-cl="pour-qui" style="--c:${esc(E.couleur)}" title="Pour qui ton IA monte ce projet. Un clic pour changer"><i></i><span><em>Pour : </em><b>${esc(E.nom)}</b></span><small>${E.type === 'client' ? 'sa marque, son carnet' : E.type === 'neutre' ? 'neutre, rien n’est appris' : 'ton style, ton carnet'}</small>${ic('img-plus')}</button>` : '';
  // les cartes du pied (le montage a changé, le Drive, la voix off, la vidéo ouverte) : elles défilent entre elles quand la
  // colonne est courte, pour que la conversation garde sa place (style.css, .cl-cartes)
  const cartesPied = `${changement}${carteDrive()}${VO.carte()}${SQ.ligneIA()}`.trim();
  const mode = choixMode(c, suite || !!c.en_cours);
  const limite = persistantIA() && !c.en_cours ? `<button class="cl-limite" data-cl="choisir-ia">${ic('horloge')}Mode persistant · ${dureePersistant(persistantIA())} max.${ic('img-plus')}</button>` : '';
  const retour = suite || c.en_cours ? `<button id="cl-revenir" class="cl-revenir cache">${ic('img-plus', 'deplier')}${c.en_cours ? 'Dernière activité' : 'Dernier message'}</button>` : '';
  box.innerHTML = `${tete}<div class="cl-lecture"><div class="cl-haut" id="cl-haut" tabindex="0" role="region" aria-label="Historique de la conversation">${recus}${brancher}${accueil}${fil}${reprendre}${bande}${apprendre}${relances}</div>${retour}</div>
    <div class="cl-pied">${cartesPied ? `<div class="cl-cartes">${cartesPied}</div>` : ''}<div class="cl-pour-rang">${pour}${mode.rang}</div>${mode.aide}${limite}${compose}</div>`;
  const haut = $('#cl-haut', box);
  if (focusHistorique) haut.focus({preventScroll: true});
  if (retour) {
    haut.addEventListener('scroll', () => montrerRetourAuFil(haut), {passive: true});
    $('#cl-revenir', box).addEventListener('click', () => {
      haut.focus({preventScroll: true});
      haut.scrollTop = haut.scrollHeight;
      montrerRetourAuFil(haut);
    });
  }
  const ta = $('#cl-texte', box);
  ta.value = ui.brouillon;
  hauteurTexte(ta);
  if (focus) { ta.focus(); ta.setSelectionRange(...curseur); }
  else if (delaiAuClavier !== undefined) $(`.cl-quand [data-apres="${delaiAuClavier}"]`, box)?.focus({preventScroll:true});
  majEnvoi();
  majLienReference();
  if (c.en_cours) majTravail(c);
  // une réponse arrive : on montre ton message puis la réponse ; l'IA au travail : on suit le bas ; l'accueil se lit par le haut
  const derniere = $$('.cl-b.humain', box).at(-1);
  if (nouvelEchange && enBas && suite && !c.en_cours && derniere) haut.scrollTop = derniere.offsetTop - 8;
  else if ((suite || c.en_cours) && enBas) haut.scrollTop = haut.scrollHeight;
  else haut.scrollTop = defile;
  if (nouvelEchange && enBas && nbMessagesAvant && c.echanges.length > nbMessagesAvant) {
    $$('.cl-fil > .cl-b:not(.travail)', box).at(-1)?.classList.add('cl-arrive');
  }
  montrerRetourAuFil(haut);
  ajusterAccueil(haut);
}

// L'accueil de la colonne de l'IA et les cartes du pied (Drive, voix off, vidéos) se partagent la hauteur : quand la
// place manque, le dessin s'efface, puis la phrase, plutôt qu'un titre coupé en deux. Revu quand la zone change de taille.
const tailleAccueil = typeof ResizeObserver === 'function' ? new ResizeObserver((x) => ajusterAccueil(x.at(-1)?.target)) : null;
function ajusterAccueil(haut) {
  if (!haut?.isConnected) return;
  if (tailleAccueil && haut.dataset.suivi !== '1') { haut.dataset.suivi = '1'; tailleAccueil.disconnect(); tailleAccueil.observe(haut); }
  // les cartes du pied qui défilent : un fondu en bas dit qu'il y a une suite
  montrerRetourAuFil(haut);
  const cartes = haut.closest('#claude')?.querySelector('.cl-pied > .cl-cartes');
  if (cartes) {
    const fondu = () => cartes.classList.toggle('deborde', cartes.scrollTop + cartes.clientHeight < cartes.scrollHeight - 2);
    if (!cartes.dataset.suivi) { cartes.dataset.suivi = '1'; cartes.addEventListener('scroll', fondu, {passive: true}); }
    fondu();
  }
  const a = haut.querySelector(':scope > .ia-accueil');
  if (!a) return;
  a.classList.remove('serre', 'tres-serre');
  const deborde = () => haut.scrollHeight > haut.clientHeight + 1;
  if (deborde()) a.classList.add('serre');
  if (deborde()) a.classList.add('tres-serre');
}

// une demande à l'IA est en route (un message, une publication) : un double clic ou un second ⌘↵ ne l'envoie pas deux fois
// (deux IA lancées dans le même dossier, des crédits dépensés deux fois, une vidéo publiée deux fois)
let envoiDemande = false;
// « Envoyer » touché pendant qu'une demande part encore (sa réponse, puis l'état de l'IA relu) : ce clic n'est plus perdu
// sans un mot, il repart dès que la première est partie. Un double clic ne renvoie rien : la zone d'écriture est alors
// vide. Après une erreur, rien ne repart tout seul : la personne lit le message d'abord.
let envoiRedemande = false;
function finEnvoi() {
  envoiDemande = false;
  if (!envoiRedemande) return;
  envoiRedemande = false;
  setTimeout(() => { if (!envoiDemande && (ui.brouillon.trim() || piecesEnAttente().length)) envoyerDemande(); });
}
async function envoyerDemande() {
  const c = ui.claude;
  const texte = ui.brouillon.trim();
  const pj = piecesEnAttente();
  if (!c) return;
  if (envoiDemande) { envoiRedemande = true; return; }
  // l'IA travaille : le message lui est ajouté (lu en route par Claude, envoyé à la fin pour Codex et Gemini), avec ses
  // pièces jointes ; « Après ce travail » le garde pour la fin, même avec Claude
  if (c.en_cours) {
    if (!texte && !pj.length) return $('#cl-texte')?.focus();
    const b = $('#cl-envoyer');
    if (b) b.disabled = true;
    envoiDemande = true;
    try {
      const apres = !!ui.apresTravail && !!c.en_cours.ecoute;
      const r = await api('POST', '/api/claude/ajouter', {message: texte, pieces: pj.map((x) => x.id), apres});
      // ce qui a été écrit pendant l'envoi reste dans la zone d'écriture
      if (ui.brouillon.trim() === texte) ui.brouillon = '';
      const qui = nomIA(c.en_cours.moteur);
      note(r.apres ? `Ton message partira quand ${qui} aura fini ce travail.` : r.pieces ? `${qui} recevra ton message et ${r.pieces > 1 ? `tes ${r.pieces} fichiers` : 'ton fichier'} dès qu’ils seront prêts.` : r.lu_en_route ? `${qui} lira ton message au prochain geste.` : `Ton message partira dès que ${qui} aura fini.`);
      await chargerClaude();
    } catch (err) { envoiRedemande = false; note(err.message, true); majEnvoi(); } finally { finEnvoi(); }
    return;
  }
  if (!iaPrete()) return feuilleConnexions();
  const reglages = texteReglages();
  if (!texte && !pj.length && !reglages) return $('#cl-texte')?.focus();
  const miniature = !pj.length && !reglages ? souhaitMiniature(texte) : null;
  if (miniature !== null) {
    const video = ui.vue === 'claude' ? c.versions.find((v) => v.n === ui.versionVue)?.videos[ui.videoVue ?? 0]?.nom : null;
    envoiDemande = true;
    try {
      if (await miniatures(video, null, miniature) && ui.brouillon.trim() === texte) {
        ui.brouillon = ''; const champ = $('#cl-texte'); if (champ) { champ.value = ''; hauteurTexte(champ); }
      }
    } finally { finEnvoi(); majEnvoi(); }
    return;
  }
  // « va dans mon Drive, prends les vidéos de mon séjour… » : Dérush propose d'abord de les chercher lui-même (« Depuis mon
  // Drive » : un plan borné, les vraies dates de prise de vue, l'accord avant tout téléchargement), puis renvoie cette
  // demande à l'IA. Sinon elle fouillerait drive/ seule. La personne peut aussi l'envoyer telle quelle.
  if (texte && !ui.apresDrive && !ui.driveDeja?.has(texte) && parleDuDrive(texte)) {
    ui.driveCarte = {etape: 'proposer', texte};
    ui.brouillon = '';
    return rendreClaude();
  }
  // le forfait de Claude est épuisé : rien ne part sans un choix (le crédit API n'est jamais pris tout seul). En Mode
  // Hollywood, une autre IA de l'équipe monte à sa place : c'est dit, et la demande part
  // Avec plusieurs comptes (lib/comptes.mjs), un autre compte de cette IA est proposé d'abord : jamais pris sans ce clic.
  let creditApi = false;
  const mi = moteurIA();
  const relaisEquipe = c.hollywood?.ok && c.hollywood?.actif && c.equipe?.monteur?.ia === mi ? c.equipe.monteur.remplace_par : null;
  const forfaitABout = ['claude', 'codex'].includes(mi) && c.quotas?.[mi]?.statut === 'atteint';
  // En Mode Hollywood aussi, Claude à bout : ton crédit API t'est proposé à côté de l'IA qui le remplacerait (choisi,
  // Claude reste le monteur ; sinon, le relais de l'équipe)
  const creditPossible = mi === 'claude' && !!c.claude_api?.ok;
  // un compte ChatGPT à bout qui a des crédits achetés : ChatGPT continuerait en les dépensant, sans rien dire. Ils ne
  // partent que sur ce choix (le serveur refuse la demande sans lui) ; en Mode Hollywood, l'IA de relais monte, sans eux
  const creditsChatgpt = mi === 'codex' && !relaisEquipe && c.quotas?.codex?.credits != null;
  let avecCredits = false;
  if (forfaitABout && (comptesDispo(c.comptes, mi).length || (mi === 'claude' && (!relaisEquipe || creditPossible)) || creditsChatgpt)) {
    const choix = await choixForfaitEpuise(mi, {relais: relaisEquipe});
    if (choix === 'autre') return feuilleChoixIA();
    if (choix?.startsWith('compte:')) {
      try { const r = await api('POST', `/api/comptes/${mi}/choisir`, {id: choix.slice(7)}); note(r.message); } catch (err) { return note(err.message, true); }
      if (mi === 'codex') ui.persistant = null;
    } else if (choix === 'relais') note(`${nomIA()} n’a plus de quota : ${nomIA(relaisEquipe)} monte à sa place (Mode Hollywood).`);
    else if (choix !== 'api' && choix !== 'envoyer') return;
    creditApi = choix === 'api';
    avecCredits = choix === 'envoyer' && creditsChatgpt;
  } else if (relaisEquipe) {
    const restant = c.equipe.monteur.restant;
    note(restant != null ? `Mode Switch · ${nomIA(relaisEquipe)} monte. Il reste ${restant} % du forfait de ${nomIA(mi)}.` : `${nomIA()} n’a plus de quota : ${nomIA(relaisEquipe)} monte à sa place (Mode Hollywood).`);
  }
  const peutSuivre = c.echanges.length > 0 && !!c.session;
  const depart = !peutSuivre || c.espace_change ? 'nouveau' : (ui.depart ?? (c.montage_change ? 'nouveau' : 'suite'));
  const b = $('#cl-envoyer');
  if (b) b.disabled = true;
  envoiDemande = true;
  try {
    await sauver(true);
    // 12.1 : l'IA va monter dans la timeline ; son état d'avant la demande, pour « Tout annuler » à la fin
    ui.avantDemande = {avant: instantane(), cle: ui.cleProjet};
    const message = [texte || (reglages ? 'Applique ces réglages sur ta vidéo, sans rien changer d’autre.' : ''), reglages].filter(Boolean).join('\n\n');
    await api('POST', '/api/claude/demander', {message, pieces: pj.map((x) => x.id), moteur: moteurIA(), qualite: qualiteIA(), nouveau: depart === 'nouveau', ...(creditApi ? {credit_api: true} : {}), ...(avecCredits ? {credits_chatgpt: true} : {}),
      // le mode persistant de ChatGPT, choisi dans « Qui monte ? » pour cette demande-ci
      ...(persistantIA() ? {persistant: persistantIA()} : {})});
    ui.persistant = null; // il ne sert qu'une fois
    // ce qui a été écrit pendant l'envoi reste dans la zone d'écriture
    if (ui.brouillon.trim() === texte) ui.brouillon = '';
    ui.reglagesIA = [];
    ui.depart = null;
    await chargerClaude();
  } catch (err) { envoiRedemande = false; note(err.message, true); majEnvoi(); } finally { finEnvoi(); }
}
/**
 * « Répondre », sous les questions que l'IA pose à la fin de sa réponse : une ligne numérotée par question dans la zone
 * d'écriture (après ce qui y était déjà), le curseur sur la première. Rien ne part sans « Envoyer ».
 */
function preparerReponse(n) {
  const ta = $('#cl-texte');
  if (!ta || ta.disabled) return;
  const {texte, curseur} = reponsePreparee(n, ui.brouillon);
  ui.brouillon = texte;
  ta.value = texte;
  hauteurTexte(ta);
  majEnvoi();
  ta.focus();
  ta.setSelectionRange(curseur, curseur);
  ta.scrollTop = 0;
}
/**
 * Les collections viennent de lib/styles.mjs. Un clic pose « Style : <nom> » en tête de la demande.
 */
async function feuilleStyles() {
  if (!ui.stylesCatalogue) { try { ui.stylesCatalogue = await api('GET', '/api/styles'); } catch (err) { return note(err.message, true); } }
  const actuel = /^Style\s*:\s*(.+)$/im.exec(ui.brouillon ?? '')?.[1]?.trim() ?? null;
  const f = feuille('', true);
  f.classList.add('styles');
  // La collection des films en 99 styles se télécharge à la demande.
  // La fenêtre s’ouvre sur la collection du style déjà choisi.
  const collectionsDe = (cat) => (cat.collections?.length ? cat.collections : [{id: '', nom: 'Styles', aide: '', credit: ''}]);
  if (!ui.stylesCollection || !collectionsDe(ui.stylesCatalogue).some((c) => c.id === ui.stylesCollection)) ui.stylesCollection = ui.stylesCatalogue.styles.find((s) => s.nom === actuel)?.collection ?? collectionsDe(ui.stylesCatalogue)[0].id;
  const rendre = () => {
    const cat = ui.stylesCatalogue, collections = collectionsDe(cat);
    const col = collections.find((c) => c.id === ui.stylesCollection) ?? collections[0];
    const aPrendre = col.a_telecharger && !col.a_telecharger.present ? col.a_telecharger : null;
    const tete = `<h3>Choisis un style</h3><p class="sous-titre">${cat.styles.length} styles. Ton IA lit la fiche de celui que tu choisis et l’applique avec tes mots et ta marque. Facultatif : sans style, elle choisit.</p>
      ${collections.length > 1 ? `<div class="segmente st-collections">${collections.map((c) => `<button data-st-collection="${esc(c.id)}"${col.id === c.id ? ' class="actif"' : ''} title="${esc(c.aide)}">${esc(c.nom)} <small>${c.a_telecharger && !c.a_telecharger.present ? 'à télécharger' : c.styles}</small></button>`).join('')}</div>` : ''}`;
    const pied = `<div class="pied">${actuel ? '<button class="btn" data-st-retirer>Sans style</button>' : ''}<span class="espace"></span><button class="btn principal" data-fermer>Fermer</button></div>`;
    if (aPrendre) {
      // pas encore sur cet ordinateur : ce que c'est, d'où ça vient, ce que la licence permet, puis le bouton
      const mo = (aPrendre.octets / 1e6).toFixed(1).replace('.', ',');
      f.innerHTML = `${tete}
        <div class="st-telecharger">
          <h4>${aPrendre.styles} manières de faire un film entier en code</h4>
          <p>${esc(col.aide)}</p>
          <p class="st-familles-apercu">${aPrendre.familles.map((n) => `<span>${esc(n)}</span>`).join('')}</p>
          <p class="st-licence">Ces fiches sont de <b>Lemo-Opuscar</b> (Lemomo / LemoLab). Leur licence (CC BY-NC 4.0) te laisse t’en servir pour tes propres films, même payés. Elle ne laisse pas les redonner ni les vendre : Dérush ne les livre donc pas, il va les chercher chez eux, sur GitHub, quand tu le demandes. ${mo} Mo, en anglais (ton IA les lit). Chaque fichier est vérifié : il doit être celui que Dérush a relu.</p>
          <button class="btn principal" data-st-telecharger${ui.stylesTelechargement ? ' disabled' : ''}>${ui.stylesTelechargement ? 'Téléchargement…' : `Télécharger les ${aPrendre.styles} styles`}</button>
        </div>${pied}`;
      return;
    }
    const familles = cat.categories.filter((x) => !col.id || x.collection === col.id);
    const fam = familles.some((x) => x.id === ui.stylesFamille) ? ui.stylesFamille : '';
    const liste = cat.styles.filter((s) => (!col.id || s.collection === col.id) && (!fam || s.categorie === fam));
    const aide = familles.find((x) => x.id === fam)?.aide ?? col.aide;
    const perime = col.a_telecharger?.present && !col.a_telecharger.a_jour;
    f.innerHTML = `${tete}
      <div class="segmente st-familles">${[{id: '', nom: 'Tous'}, ...familles].map((x) => `<button data-st-famille="${x.id}"${fam === x.id ? ' class="actif"' : ''}${x.aide ? ` title="${esc(x.aide)}"` : ''}>${esc(x.nom)}</button>`).join('')}</div>
      ${aide ? `<p class="st-aide">${esc(aide)}</p>` : ''}
      <div class="st-grille">${liste.map((s) => `<button class="st-carte${actuel === s.nom ? ' choisi' : ''}" data-st="${esc(s.id)}" title="${esc(`${s.nom} (${s.nom_origine})`)}"><b>${esc(s.nom)}</b><small>${esc(s.description)}</small>${actuel === s.nom ? `<i class="coche">${ic('coche')}</i>` : ''}</button>`).join('')}</div>
      <p class="st-source">${esc(col.credit || 'Recettes adaptées d’OpenMotion (licence Apache-2.0).')}${col.a_telecharger?.present ? ` ${perime ? `<button class="lien" data-st-telecharger${ui.stylesTelechargement ? ' disabled' : ''}>${ui.stylesTelechargement ? 'Téléchargement…' : 'Dérush a relu une version plus récente : mettre à jour'}</button> · ` : ''}<button class="lien" data-st-oter>Retirer de cet ordinateur</button>` : ''}</p>
      ${pied}`;
  };
  rendre();
  f.addEventListener('click', (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    const coll = e.target.closest('[data-st-collection]');
    if (coll) { ui.stylesCollection = coll.dataset.stCollection; ui.stylesFamille = null; return rendre(); }
    const fam = e.target.closest('[data-st-famille]');
    if (fam) { ui.stylesFamille = fam.dataset.stFamille || null; return rendre(); }
    // « Films en 99 styles » : les prendre chez Lemo-Opuscar (ou les retirer), puis redessiner avec le nouveau catalogue
    if (e.target.closest('[data-st-telecharger]') || e.target.closest('[data-st-oter]')) {
      if (ui.stylesTelechargement) return;
      const oter = !!e.target.closest('[data-st-oter]');
      ui.stylesTelechargement = !oter;
      rendre();
      api('POST', oter ? '/api/styles/retirer' : '/api/styles/telecharger')
        .then((c) => { ui.stylesCatalogue = c; note(oter ? 'Les fiches sont retirées de cet ordinateur.' : 'Les styles sont là : choisis-en un.'); })
        .catch((err) => note(err.message, true))
        .finally(() => { ui.stylesTelechargement = false; if (f.isConnected) rendre(); });
      return;
    }
    const s = ui.stylesCatalogue.styles.find((x) => x.id === e.target.closest('[data-st]')?.dataset.st);
    if (!s && !e.target.closest('[data-st-retirer]')) return;
    poserStyle(s?.nom ?? null);
    fermerFeuille();
    note(s ? (['tableaux-en-mouvement', 'animation-illustree'].includes(s.collection) ? `Style : ${s.nom}. Écris ce que tu veux voir, ton IA le dessinera en code.` : s.collection === 'lemo-opuscar' ? `Style : ${s.nom}. Écris ton sujet, ton IA fera le film dans cette manière.` : `Style : ${s.nom}. Écris ta demande, ton IA suivra cette recette.`) : 'Sans style : ton IA choisit.');
  });
}
/** Pose « Style : <nom> » en tête de la zone d'écriture (à la place d'un style déjà là), ou le retire (null). */
function poserStyle(nom) {
  const ta = $('#cl-texte');
  const sans = String(ui.brouillon ?? '').replace(/^Style\s*:.*(?:\n|$)/im, '').replace(/^\n+/, '');
  ui.brouillon = nom ? `Style : ${nom}\n${sans}` : sans;
  if (!ta) return;
  ta.value = ui.brouillon;
  hauteurTexte(ta);
  majEnvoi();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
/** Envoie une demande sans repasser par « Depuis mon Drive » : après l'import de ses rushes, ou « Envoyer tel quel ». */
async function envoyerSansDetour(message) {
  ui.driveCarte = null;
  ui.brouillon = String(message ?? '');
  // choisie « telle quelle » : cette demande ne repasse plus par la carte du Drive, même si elle repart plus tard (un clic
  // repris après un autre envoi, une erreur puis « Envoyer »)
  (ui.driveDeja ??= new Set()).add(ui.brouillon.trim());
  ui.apresDrive = true;
  montrerClaude();
  try { await envoyerDemande(); } finally {
    ui.apresDrive = false;
    rendreClaude();
    // la zone d'écriture suit : vide si la demande est partie, sinon la demande, à relire
    const ta = $('#cl-texte');
    if (ta && ta.value !== ui.brouillon) { ta.value = ui.brouillon; hauteurTexte(ta); majEnvoi(); }
  }
}
/**
 * La carte « Je cherche d'abord dans ton Drive ? » au-dessus de la zone d'écriture : la demande qui parle du Drive attend
 * là (proposer), pendant la recherche (attente), puis une fois ses rushes importés (pret).
 */
function carteDrive() {
  const d = ui.driveCarte;
  if (!d) return '';
  const qui = nomIA();
  const synchro = ui.claude?.drive?.synchronise !== false;
  const citation = `<blockquote class="selectionnable">${esc(d.texte)}</blockquote>`;
  const garder = `<button class="icone-btn" data-cl="drive-annuler" title="Remettre ma demande dans la zone d’écriture">${ic('fermer')}</button>`;
  if (d.etape === 'pret') {
    return `<div class="cl-drive pret"><div class="cl-drive-tete">${logo('drive', 18)}<b>Tes rushes sont dans le projet</b>${garder}</div>
      <p>${esc([d.import?.texte, d.resume].filter(Boolean).join(' '))}</p>${citation}
      <div class="cl-drive-act"><button class="btn principal petit" data-cl="drive-envoyer">${ic('envoi')}Envoyer ma demande à ${esc(qui)}</button></div></div>`;
  }
  if (d.etape === 'import') {
    return `<div class="cl-drive"><div class="cl-drive-tete">${logo('drive', 18)}<b>Dérush importe tes rushes</b>${garder}</div>${citation}
      <div class="cl-drive-act"><button class="btn petit" data-cl="drive-reprendre">${ic('importer')}Suivre l’import</button></div></div>`;
  }
  if (d.etape === 'attente') {
    return `<div class="cl-drive"><div class="cl-drive-tete">${logo('drive', 18)}<b>Ta demande attend tes rushes</b>${garder}</div>${citation}
      <div class="cl-drive-act"><button class="btn principal petit" data-cl="drive-reprendre">${ic('loupe')}Reprendre la recherche</button><button class="btn petit" data-cl="drive-tel-quel" title="${esc(qui)} reçoit ta demande sans les rushes du Drive">Envoyer tel quel</button></div></div>`;
  }
  return `<div class="cl-drive"><div class="cl-drive-tete">${logo('drive', 18)}<b>Je cherche d’abord dans ton Drive ?</b>${garder}</div>
    <p>${synchro ? `Dérush retrouve tes rushes, lit le vrai jour et la vraie heure de chaque prise, et te montre combien de fichiers et de Go avant de les télécharger. Ensuite, ta demande part à ${esc(qui)}.` : 'Google Drive pour ordinateur n’est pas sur cet ordinateur : Dérush ne voit pas encore ton Drive.'}</p>${citation}
    <div class="cl-drive-act"><button class="btn principal petit" data-cl="drive-chercher">${synchro ? `${ic('loupe')}Chercher dans ton Drive` : `${ic('aide')}Voir comment faire`}</button><button class="btn petit" data-cl="drive-tel-quel" title="${esc(qui)} reçoit ta demande telle quelle">Envoyer tel quel</button></div></div>`;
}
/** Ouvre la colonne de Claude (en retirant la sélection), prête à écrire. */
function montrerClaude(ecrire = false) {
  if ($('.grand-lecteur')) agrandirLecteur(false);
  if (ui.sel || ui.multi.size) selectionner(null); else rendreInspecteur();
  if (ecrire) setTimeout(() => $('#cl-texte')?.focus(), 40);
}
$('#claude').addEventListener('input', (e) => {
  if (e.target.id !== 'cl-texte') return;
  ui.brouillon = e.target.value;
  hauteurTexte(e.target);
  majEnvoi();
  majLienReference();
});
// « Comme cette vidéo », depuis un lien : un lien de TikTok, Instagram ou YouTube dans ce qu'on écrit propose de joindre
// la vidéo comme référence (lib/lien-video.mjs). Rien ne se télécharge sans ce clic.
const SITES_REF = /^(?:[\w-]+\.)*(tiktok\.com|instagram\.com|youtube\.com|youtu\.be)$/i;
function lienDansTexte(t) {
  for (const m of String(t ?? '').matchAll(/https?:\/\/[^\s<>"'«»]+/gi)) {
    try { const u = new URL(m[0].replace(/[.,;:!?)]+$/, '')); if (u.protocol === 'https:' && SITES_REF.test(u.hostname)) return u.toString(); } catch { /* pas une adresse */ }
  }
  return null;
}
function majLienReference() {
  const zone = $('#cl-compose .cl-complements');
  if (!zone) return;
  const lien = lienDansTexte(ui.brouillon);
  let b = $('#cl-lien-ref');
  if (!lien || ui.liensJoints?.has(lien) || !iaPrete()) { b?.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'cl-lien-ref'; b.className = 'cl-lien-ref'; zone.append(b); }
  if (b.dataset.lien === lien) return;
  b.dataset.lien = lien;
  const site = /tiktok/i.test(lien) ? 'TikTok' : /instagram/i.test(lien) ? 'Instagram' : 'YouTube';
  b.innerHTML = `${ic('lien')}<span>Une vidéo ${site} : la prendre comme référence, « comme celle-ci » ?</span><button class="btn petit bleu" data-cl="lien-ref" data-lien="${esc(lien)}" title="Dérush télécharge la vidéo (720p) dans ton projet et la joint à ton message : ton IA reprend son style, jamais son contenu">${ic('importer')}Joindre la vidéo</button>`;
}
$('#claude').addEventListener('keydown', (e) => {
  if (e.target.id === 'cl-texte' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!e.repeat) envoyerDemande(); }
});
// un fichier collé dans la conversation (capture d'écran, image copiée…) devient une pièce jointe
$('#claude').addEventListener('paste', (e) => {
  const fichiers = [...(e.clipboardData?.files ?? [])];
  if (!fichiers.length) return;
  e.preventDefault();
  deposerPieces(fichiers, true);
});
$('#claude').addEventListener('change', async (e) => {
  const id = e.target.dataset?.role;
  if (id) {
    try { await api('PUT', `/api/claude/pieces/${id}`, {role: e.target.value}); } catch (err) { note(err.message, true); }
    chargerClaude();
  }
});
$('#claude').addEventListener('toggle', (e) => {
  if (e.target.classList?.contains('ia-detail')) {
    ui.clDetail = e.target.open;
    // à l'ouverture, on montre tout ce qui s'est passé depuis le début
    if (e.target.open) { ui.clTotal = 0; $('#cl-activite').innerHTML = ''; majTravail(ui.claude); }
  }
}, true);
// un clic ailleurs ferme les petits menus
document.addEventListener('pointerdown', (e) => {
  if ((ui.clMenu || ui.clMenuVideo) && !e.target.closest('.ia-menu, [data-cl="menu"], [data-cl="menu-video"]')) { ui.clMenu = false; ui.clMenuVideo = null; rendreClaude(); }
});
// survoler la bande d'une vidéo la fait défiler
$('#claude').addEventListener('mousemove', (e) => {
  const v = e.target.closest('.vig[data-n]');
  if (!v) return;
  const r = v.getBoundingClientRect();
  const n = Number(v.dataset.n);
  const k = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n)));
  v.style.backgroundPosition = `-${k * Number(v.dataset.w)}px 0`;
});
// Une idée ou une direction complète ce qui est déjà écrit. Seul « Envoyer » lance le montage.
function completerBrouillon(texte) {
  const ta = $('#cl-texte');
  if (!ta || ta.disabled) return;
  const avant = ta.value.trimEnd();
  if (!avant.endsWith(texte)) ta.value = [avant, texte].filter(Boolean).join('\n\n');
  ta.dispatchEvent(new Event('input', {bubbles: true}));
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
function preparerMontage() {
  const cle = ui.cleProjet, video = P.sequence;
  const monteur = nomMonteur(), compte = compteChatgpt(ui.claude);
  const plan = ui.mode === 'montage' && ui.vue === 'montage' && seq.segs.length ? segmentA(seq, prog.t) : null;
  const repere = plan ? `Plan ${plan.it.id} de ${plan.debut.toFixed(2)} à ${plan.fin.toFixed(2)} s dans la timeline, au curseur à ${prog.t.toFixed(2)} s.` : '';
  preparerDirection({
    feuille, fermer: fermerFeuille, ic, esc, repere, mode: modeProjet(), monte: !!seq.segs.length,
    format: FORMATS[P.sortie.preset]?.ratio ?? '', modele: monteur, ecoute: entendMontage(),
    brouillon: ui.brouillon.trim(),
    ajouter(texte) {
      if (ui.cleProjet !== cle || P?.sequence !== video || !iaPrete() || ui.claude?.en_cours || monteur !== nomMonteur() ||
          (moteurIA() === 'codex' && compte !== compteChatgpt(ui.claude))) return note('Le montage ou l’assistant a changé. Prépare ta demande sur la vidéo ouverte.');
      completerBrouillon(texte);
    },
  });
}
$('#claude').addEventListener('click', async (e) => {
  const c = ui.claude;
  if (!c) return;
  if (e.target.closest('select')) return;
  const idee = e.target.closest('[data-idee]');
  if (idee) {
    const relances = idee.closest('.cl-relances');
    if (relances) relances.open = false;
    return completerBrouillon(idee.dataset.idee);
  }
  const depart = e.target.closest('[data-depart]')?.dataset.depart;
  if (depart) { ui.depart = depart; return rendreClaude(); }
  const act = e.target.closest('[data-cl]')?.dataset.cl;
  if (act === 'preparer') return preparerMontage();
  if(act==='contexte'){
    const pj=piecesEnAttente(),equipe=ui.claude?.hollywood?.actif ? ui.claude?.equipe?.phrase : null;
    const f=feuille('<h3>Ce que reçoit le monteur</h3><div data-resume></div><div class="pied"><button class="btn" data-local>Travailler sur le texte seul</button><button class="btn" data-fermer>Fermer</button></div>',true);
    const blocs = [
      ['Monteur choisi', nomMonteur()], ['Équipe', equipe],
      ['Ta demande', $('#cl-texte')?.value || ui.brouillon], ['Réglages du montage', texteReglages()],
      ['Brief', Object.entries(P.brief ?? {}).filter(([, v]) => v).map(([k, v]) => k + ' · ' + v).join('\n')],
      ['Rushes du projet', P.medias.map(m => m.id + ' · ' + m.nom).join('\n')],
      ['Pièces jointes', pj.map(x => x.nom + ' · ' + (x.role ?? 'référence')).join('\n')],
      ['Préparation', 'Dérush prépare les transcriptions, planches et versions de montage disponibles.' + (entendMontage() ? ' Le modèle choisi peut aussi regarder et écouter les rushes et le rendu.' : '')],
    ];
    f.querySelector('[data-resume]').innerHTML=blocs.filter(([,v])=>v).map(([k,v])=>'<h4>'+esc(k)+'</h4><p class="at-texte">'+esc(v)+'</p>').join('');
    f.querySelector('[data-fermer]').onclick=fermerFeuille;f.querySelector('[data-local]').onclick=()=>atelierDeMontage('Texte seul');return;
  }
  if (act === 'dicter') {
    const cle = ui.cleProjet, video = P.sequence, t = prog.t, plan = segmentA(seq,t);
    const repere = ['Séquence ' + video, 'à ' + t.toFixed(2) + ' s', ui.sel?.id ? 'sélection ' + ui.sel.id : '',
      plan?.it.media ? plan.it.id + ' · ' + plan.it.media + ' à ' + sourceDe(plan.it,t-plan.debut).toFixed(2) + ' s dans le rush' : ''].filter(Boolean).join(' · ');
    const {dicteeDuChat} = await import('./dictee.js');
    return dicteeDuChat({feuille,fermerFeuille,api,repere,toujoursIci:() => ui.cleProjet === cle && P?.sequence === video,
      note,ajouter:(texte) => { const ta = $('#cl-texte'); ui.brouillon = [ta?.value ?? ui.brouillon,texte].filter(Boolean).join('\n'); if (ta) { ta.value = ui.brouillon; ta.focus(); majEnvoi(); } }});
  }
  const carte = e.target.closest('[data-version]');
  // les menus se referment dès qu'on choisit quelque chose
  if (act !== 'menu' && act !== 'menu-video' && (ui.clMenu || ui.clMenuVideo)) { ui.clMenu = false; ui.clMenuVideo = null; rendreClaude(); }
  try {
    if (act === 'menu') { ui.clMenu = !ui.clMenu; ui.clMenuVideo = null; return rendreClaude(); }
    if (act === 'menu-video') { const nom = e.target.closest('[data-nom]').dataset.nom; ui.clMenuVideo = ui.clMenuVideo === nom ? null : nom; ui.clMenu = false; return rendreClaude(); }
    if (act === 'recus') { ui.clRecus = !ui.clRecus; return rendreClaude(); }
    if (act === 'choisir-ia') return feuilleChoixIA();
    if (act === 'connexions') return feuilleConnexions();
    if (act === 'profil') return CR.ouvrir();
    if (act === 'publier') return feuillePublier(e.target.closest('[data-nom]').dataset.nom);
    if (act === 'noter') return noterVideo(e.target.closest('[data-nom]').dataset.nom);
    if (act === 'miniature') return miniatures(e.target.closest('[data-nom]')?.dataset.nom);
    if (act === 'partager') return PUB.ouvrir(e.target.closest('[data-nom]').dataset.nom, 'partage');
    if (act === 'lien-pub') { const l = e.target.closest('[data-lien]').dataset.lien; if (/^https:\/\//.test(l)) window.open(l, '_blank', 'noopener'); return; }
    // Dérush apprend de toi : l'avis sur une vidéo livrée, sa série, sa publication suivie, et pour qui l'IA monte
    if (act === 'avis') { const b = e.target.closest('[data-note]'); return await noterVideoLivree(b.dataset.nom, Number(b.dataset.note)); }
    if (act === 'avis-mot') return feuilleMotVideo(e.target.closest('[data-nom]').dataset.nom);
    if (act === 'serie') return feuilleSerieVideo(e.target.closest('[data-nom]').dataset.nom);
    if (act === 'lier') return feuilleLierVideo(e.target.closest('[data-nom]').dataset.nom);
    if (act === 'ouvrir-lien') { const l = e.target.closest('[data-lien]').dataset.lien; if (/^https:\/\//.test(l)) await api('POST', '/api/lien', {url: l}); return; }
    if (act === 'tableau') return TB.ouvrir({espace: ui.notes?.espace?.id ?? ui.espace?.id ?? null});
    if (act === 'pour-qui') return changerEspaceProjet();
    if (act === 'equipe') return feuilleEquipe();
    // 12.1 : un seul mode (l'IA monte dans la timeline) ; « mode-classique » et « mode-hollywood » restent compris (anciens boutons)
    if (act === 'mode-classique' || act === 'mode-hollywood' || act === 'hollywood') {
      const actif = act === 'hollywood' ? !c.hollywood?.actif : act === 'mode-hollywood';
      if (actif && !c.hollywood?.ok) return feuilleConnexions(); // Gemini n'est pas encore branché
      if (actif === !!c.hollywood?.actif) return;
      try { await api('POST', '/api/connexions/hollywood/activer', {actif}); note(actif ? `Hollywood allumé : ${c.hollywood?.nom ?? 'Gemini'}, le réalisateur, regardera et écoutera tes rushes, proposera le découpage et contrôlera la vidéo ; ton IA monte${c.codex?.ok ? ' ; ChatGPT dessine ce qui manque' : ''}. Clique l’équipe pour choisir le modèle de chacun.` : 'Hollywood éteint : ton IA monte seule.'); } catch (err) { note(err.message, true); }
      return chargerClaude();
    }
    if (act === 'gemini-temps') {
      // ce moment de la vidéo de l'IA, dans le lecteur
      const b = e.target.closest('[data-t]');
      const t = Number(b?.dataset.t);
      if (!Number.isFinite(t)) return;
      montrerVue('claude', Number(b.dataset.version), Number(b.dataset.video));
      setTimeout(() => { const vc = $('#v-claude'); if (vc) { vc.pause?.(); vc.currentTime = t; } }, 350);
      return;
    }
    if (act === 'regler-espace') return ESP.feuilleEspace(e.target.closest('[data-espace]').dataset.espace);
    if (act === 'copier') {
      // un message de la conversation (le sien ou celui de l'IA), tel qu'il a été écrit
      const q = e.target.closest('[data-quand]')?.dataset.quand;
      if (q != null) {
        const x = c.echanges.find((y) => (y.quand ?? '') === q);
        if (!x?.texte) return;
        await copierTexte(x.texte);
        return note('Message copié.');
      }
      await copierTexte(e.target.closest('[data-texte]').dataset.texte);
      return note('Copié : colle-le dans l’app du réseau.');
    }
    if (act === 'apprendre-oui') {
      try {
        await api('POST', '/api/recette/analyser', {espace: ui.espace?.id ?? 'moi', moteur: moteurIA()});
        ui.propApprendre = {proposer: false};
        rendreClaude();
        return note('Ton IA regarde ce qui a marché (une à trois minutes). Sa recette sera dans ton tableau de bord, et elle s’en servira au prochain montage.');
      } catch (err) { return note(err.message, true); }
    }
    if (act === 'apprendre-non') {
      await api('POST', '/api/apprendre/plus-tard', {espace: ui.espace?.id ?? 'moi', pour: ui.propApprendre?.pour ?? null}).catch(() => {});
      ui.propApprendre = {proposer: false};
      return rendreClaude();
    }
    if (act === 'quand-envoyer') {
      ui.apresTravail = e.target.closest('[data-apres]').dataset.apres === '1';
      rendreClaude();
      $('.cl-quand [aria-pressed=true]')?.focus({preventScroll: true});
      return;
    }
    if (act === 'finder') return await api('POST', '/api/ouvrir', {chemin: c.versions.flatMap((v) => v.videos).find((x) => x.nom === e.target.closest('[data-nom]').dataset.nom)?.chemin});
    if (act === 'annexes') return await api('POST', '/api/ouvrir', {chemin: c.versions.find((v) => String(v.n) === e.target.closest('[data-version]').dataset.version)?.annexes?.chemin});
    if (act === 'aux-medias') {
      await api('POST', '/api/claude/videos/medias', {nom: e.target.closest('[data-nom]').dataset.nom});
      await rafraichirMedias();
      choisirPanneau('medias');
      return note('La vidéo de l’IA est dans tes médias : glisse-la sur la timeline pour la retoucher.');
    }
    if (carte && !act) return montrerVue('claude', Number(carte.dataset.version), carte.dataset.video != null ? Number(carte.dataset.video) : 0, true);
    if (act === 'envoyer') return envoyerDemande();
    // « Je cherche d'abord dans ton Drive ? » (carteDrive)
    if (act === 'drive-chercher' && ui.driveCarte) {
      const d = ui.driveCarte;
      ui.driveCarte = {...d, etape: 'attente'};
      rendreClaude();
      return DR.ouvrir({onglet: 'ia', demande: d.texte, origine: d.texte});
    }
    if (act === 'drive-reprendre') return DR.ouvrir({onglet: 'ia', origine: ui.driveCarte?.texte ?? null});
    if (act === 'drive-tel-quel' && ui.driveCarte) return envoyerSansDetour(ui.driveCarte.texte);
    if (act === 'drive-envoyer' && ui.driveCarte) { const d = ui.driveCarte; return envoyerSansDetour(DR.message(d.texte, d.import, d.resume)); }
    if (act === 'drive-annuler') {
      const d = ui.driveCarte;
      ui.driveCarte = null;
      // ses rushes sont arrivés : la demande revient avec leur liste, et ne repasse plus par le Drive
      if (d) ui.brouillon = d.etape === 'pret' ? DR.message(d.texte, d.import, d.resume) : d.texte;
      if (d?.etape === 'pret') (ui.driveDeja ??= new Set()).add(ui.brouillon.trim());
      rendreClaude();
      return $('#cl-texte')?.focus();
    }
    // la voix off proposée (public/enregistrer.js : la carte, la feuille des questions) et « Répondre » sous les questions de l'IA
    if (act === 'repondre') return preparerReponse(Number(e.target.closest('[data-n]').dataset.n));
    if (act?.startsWith('vo-')) return await VO.clic(act, e.target.closest('[data-cl]'));
    // une vidéo livrée par l'IA devient une vidéo de la timeline (public/sequences.js)
    if (act?.startsWith('seq-')) return await SQ.clic(act, e.target.closest('[data-cl]'));
    if (act === 'pourquoi-long') return feuillePourquoiLong();
    if (act === 'telephone') return TEL.ouvrir();
    if (act === 'joindre') return joindreFichiers();
    if (act === 'styles') return feuilleStyles();
    if (act === 'joindre-drive') {
      const r = await choisirSurOrdinateur('drive');
      return r.indisponible ? note('La fenêtre « Ouvrir » de l’ordinateur n’a pas pu s’ouvrir.', true) : joindreChemins(r.chemins);
    }
    if (act === 'vers-drive') {
      const r = await api('POST', '/api/drive/envoyer', {video: e.target.closest('[data-nom]').dataset.nom});
      return note(`Copiée dans ton Google Drive : ${r.dossier}. Elle y sera en ligne dans un instant.`, false, true);
    }
    if (act === 'voir-piece') return voirPiece(e.target.closest('[data-id]').dataset.id);
    if (act === 'retirer-piece') { await api('DELETE', `/api/claude/pieces/${e.target.closest('[data-id]').dataset.id}`); return chargerClaude(); }
    if (act === 'voir-direct') return montrerVue('direct');
    if (act === 'arreter') { await api('POST', '/api/claude/arreter'); note(`Arrêt demandé : ${nomIA(c.en_cours?.moteur)} termine son geste en cours.`); return chargerClaude(); }
    if (act === 'deplier') { const t = e.target.previousElementSibling; e.target.textContent = t.classList.toggle('coupe') ? 'Tout lire' : 'Réduire'; return; }
    if (act === 'signaler-bug') return ASSO.bug(`${nomIA()} s’est arrêté avec ce message : « ${e.target.closest('[data-texte]')?.dataset.texte ?? ''} »\n\nCe que je faisais : `);
    if (act === 'studio') return choisirPanneau('creer');
    if (act === 'creer') return feuilleCreer();
    if (act === 'pack') return feuilleEnvoyer();
    if (act === 'brief') return feuilleBrief();
    if (act === 'atelier') return await api('POST', '/api/ouvrir', {chemin: c.atelier_chemin});
    if (act === 'reessayer') return chargerClaude(true);
    // un lien de TikTok, Instagram ou YouTube : la vidéo téléchargée et jointe comme référence (sur ce clic seulement)
    if (act === 'lien-ref') {
      const lien = e.target.closest('[data-lien]').dataset.lien;
      const b = e.target.closest('button');
      b.disabled = true;
      b.innerHTML = `${anneau(0.4)}Téléchargement…`;
      note('Dérush télécharge la vidéo du lien (la première fois, il installe aussi son téléchargeur : 37 Mo)…');
      try {
        await api('POST', '/api/claude/pieces/lien', {url: lien});
        (ui.liensJoints ??= new Set()).add(lien);
        note('Jointe comme référence : ton IA reprendra son style, jamais son contenu. Elle reste à son auteur : ne la republie pas.', false, true);
      } catch (err) { note(err.message, true); b.disabled = false; }
      return chargerClaude();
    }
    // un forfait à bout : la personne choisit un autre de ses comptes (jamais Dérush tout seul) ; la demande repart avec
    // lui, dans le même dossier de travail (sa conversation, elle, reste à l'autre compte). « passer-compte » : après un
    // relais du Mode Hollywood, seulement pour les prochaines demandes.
    if (act === 'autre-compte' || act === 'passer-compte') {
      const b = e.target.closest('button');
      b.disabled = true;
      try {
        const r = await api('POST', `/api/comptes/${b.dataset.ia}/choisir`, {id: b.dataset.id});
        const derniere = String([...c.echanges].reverse().find((y) => y.role === 'humain' && y.texte)?.texte ?? '').replace(/^\(Mon forfait était épuisé[^)]*\)\s*/, '');
        if (act === 'autre-compte' && derniere) {
          const nom = (c.comptes?.[b.dataset.ia] ?? []).find((k) => k.id === b.dataset.id)?.nom ?? 'l’autre';
          await api('POST', '/api/claude/demander', {message: `(Mon forfait était épuisé sur l’autre compte : tu travailles maintenant avec mon compte « ${nom} ». Reprends ma dernière demande là où le travail s’était arrêté, ses fichiers sont dans le dossier de travail.)\n\n${derniere}`, moteur: b.dataset.ia, qualite: qualiteIA()});
        }
        note(r.message ?? 'Compte changé.');
      } catch (err) { note(err.message, true); b.disabled = false; }
      return chargerClaude(b.dataset.ia);
    }
    // le forfait de Claude épuisé : Claude reprend la demande avec le crédit API, sur ce clic et pour cette fois seulement
    if (act === 'credit-api') {
      const derniere = [...c.echanges].reverse().find((y) => y.role === 'humain' && y.texte)?.texte ?? '';
      const message = c.session ? 'Ton forfait Claude était épuisé : reprends ma dernière demande là où tu en étais (tu travailles maintenant avec mon crédit API).' : derniere;
      if (!message) return note('Écris d’abord ce que tu veux que Claude fasse.', true);
      e.target.closest('button').disabled = true;
      try {
        await api('POST', '/api/claude/demander', {message, moteur: 'claude', qualite: qualiteIA(), credit_api: true});
        note('Claude reprend avec ton crédit API (payé à l’usage), pour cette demande seulement.');
      } catch (err) { note(err.message, true); }
      return chargerClaude();
    }
    if (act === 'decoupe') {
      const {plans} = await api('GET', '/api/claude/decoupe');
      const bons = plans.filter((p) => media(p.media));
      if (!bons.length) return note('L’IA n’a pas laissé de découpe à reprendre.', true);
      if (P.montage.length && !confirm('Remplacer ton montage par la découpe de l’IA ? Tu pourras revenir en arrière avec ⌘Z.')) return;
      modifier(() => {
        P.montage = bons.map((p) => {
          const f = fpsSrc(media(p.media));
          return {id: nouvelId(P, 'P'), type: 'plan', media: p.media, entree: surGrille(p.entree, f), sortie: surGrille(p.sortie, f), titre: p.titre, notes: '', tags: [], son: {actif: true, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
        });
        ui.sel = null;
      });
      toutVoir();
      await sauver(true);
      await api('POST', '/api/claude/synchroniser');
      await chargerClaude();
      return note(`La découpe de l’IA est dans ta timeline : ${bons.length} passages. ⌘Z pour revenir en arrière.`);
    }
    if (act === 'oublier') {
      if (!confirm('Effacer la conversation avec l’IA ? Les vidéos et les fichiers joints restent dans le projet.')) return;
      await api('POST', '/api/claude/oublier');
      ui.depart = null;
      return chargerClaude();
    }
  } catch (err) { note(err.message, true); }
});

// =====================================================================
// Connexions : l'IA (Claude ou Codex), ElevenLabs, Google Drive, Treg, Blender, les compétences, les mises à jour
// =====================================================================
let minuterieConnexions = null;
/** Les installations en cours (le serveur suit chacune) : leurs noms. */
const occupesCx = (d) => Object.entries({claude: d.claude?.action, codex: d.codex?.action, gemini: d.gemini?.action, blender: d.blender_action, remotion: d.competences?.action,
  realsfx: d.sons?.realsfx?.action, earshot: d.sons?.earshot?.action, hyperframes: d.hyperframes?.action, effaceur: d.effaceur?.action,
  animations: d.animations?.action, idol: d.idol?.action, 'blender-direct': d.blender_direct?.action,
  rife: d.pixels?.rife?.action, realesrgan: d.pixels?.realesrgan?.action}).filter(([, a]) => enCours(a)).map(([k]) => k);
/** L'IA dont on attend la connexion, lancée d'ici (navigateur ou terminal) : 15 minutes au plus, même si la feuille a été fermée. */
const cxAttendu = () => (ui.cxSuivre?.jusqua > Date.now() ? ui.cxSuivre.quoi : null);
/** Le temps entre deux vérifications de cette IA : 5 s la première minute, puis 15 s. */
const pasCx = () => (Date.now() - (ui.cxSuivre?.debut ?? 0) < 60000 ? 5000 : 15000);
/** Ce que l'éditeur montre de l'IA : quand cela change dans Connexions, l'éditeur le relit. */
const etatIAs = (d) => JSON.stringify([d?.claude?.ok, d?.codex?.ok, d?.gemini?.ok, d?.choisi, d?.qualite, d?.modele]);
const etatCarte = (ok, attente = false) => (ok ? 'ok' : attente ? 'attente' : 'manque');
// bas : ce qui prend toute la largeur de la carte, sous elle (les comptes d'une IA)
const carteCx = ({etat, lg, titre, sous, actions = '', plus = '', bas = ''}) => `<div class="cx-carte ${etat}${bas ? ' a-bas' : ''}">${lg}<div class="cx-txt"><b>${titre}<i class="cx-point"></i></b><small>${sous}</small>${plus}</div><div class="cx-act">${actions}</div>${bas ? `<div class="cx-bas">${bas}</div>` : ''}</div>`;
const enCours = (a) => a?.etat === 'en_cours';
const erreurAction = (a) => (a?.etat === 'erreur' ? `<small class="attention">${esc(a.message)}</small>` : '');
/** La version ouverte, celle déjà installée et celle proposée par le dépôt. */
function carteVersion(d) {
  const maj = d.maj ?? {};
  let action = 'verifier';
  let bouton = 'Vérifier';
  let sous = 'Dérush te prévient quand une nouvelle version sort.';
  if (maj.version_a_ouvrir && !maj.disponible) {
    action = 'redemarrer';
    bouton = 'Redémarrer';
    sous = `Dérush ${maj.version_a_ouvrir} est installé. Redémarre pour l’utiliser.`;
  } else if (maj.possible === false) {
    sous = `${maj.version_distante && maj.version_distante !== d.version ? `La version ${maj.version_distante} est sortie. ` : ''}${maj.message}`;
  } else if (maj.en_retard) {
    action = 'installer';
    bouton = 'Mettre à jour';
    sous = `Nouvelle version${maj.version_distante ? ` ${maj.version_distante}` : ''} : ${maj.nouveautes?.[0]?.titre ?? (maj.notes?.slice(0, 2).join(' · ') || `${maj.en_retard} changement(s)`)}.`;
  } else if (maj.le) {
    sous = `Dérush est à jour. ${maj.prevenir === false ? 'Il ne te prévient plus des nouvelles versions.' : 'Il te prévient quand une nouvelle version sort.'}`;
  }
  const offre = maj.telechargement ? `<button class="btn principal petit" data-lien="${esc(maj.telechargement)}">Télécharger</button>` : `<button class="btn ${action === 'verifier' ? '' : 'principal '}petit" data-cx="maj/${action}">${bouton}</button>`;
  const actions = `${offre}<label class="interrupteur" title="Me prévenir quand une nouvelle version sort"><input type="checkbox" data-cx-bascule="maj/prevenir"${maj.prevenir === false ? '' : ' checked'}><i></i></label>`;
  return carteCx({etat: etatCarte(maj.possible !== false && !maj.en_retard, enCours(maj.action)), lg: logo('maj', 42), titre: `Version ${esc(d.version)}`, sous: esc(sous), actions});
}
/** Une IA : installée et connectée ? Sinon, un bouton pour l'une ou l'autre étape. */
function carteIA(d, m) {
  const x = d[m] ?? {};
  const choisi = d.choisi === m;
  const occupe = enCours(x.action);
  const actions = x.ok
    ? (choisi ? `<span class="etiq ok">${ic('coche')}Choisie</span>` : `<button class="btn petit" data-cx="ia/choisir" data-moteur="${m}">Choisir</button>`)
    : occupe ? `<span class="etiq">${anneau(0.5)}Installation…</span>`
      : x.installable ? `<button class="btn bleu petit" data-cx="${m}/installer">Installer</button>`
        : x.connectable ? `<button class="btn bleu petit" data-cx="${m}/connecter">Me connecter</button>` : '';
  // Gemini : les modèles que ce compte Google propose (ils changent d'un compte à l'autre)
  const familles = m === 'gemini' && x.ok ? [...new Set((x.modeles ?? []).map((s) => String(s).replace(/-(low|medium|high|xhigh|max)$/, '').split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')))].join(', ') : '';
  // un autre compte que le principal (lib/comptes.mjs) : son nom est dit
  const compte = x.compte && !x.compte.principal ? ` (« ${esc(x.compte.nom)} »)` : '';
  const liste = familles ? familles.split(', ') : [];
  const court = liste.length > 3 ? `${liste.slice(0, 3).join(', ')} et ${liste.length - 3} autre${liste.length - 3 > 1 ? 's' : ''}` : familles;
  const sous = x.ok ? `${esc(x.nom ?? '')} · ${COMPTES_IA[m].relie}${compte}${familles ? ` · <span title="${esc(familles)}">${esc(court)}</span>` : ''}` : `${esc(x.pourquoi ?? '')} ${COMPTES_IA[m].compte}`;
  const aide = m === 'gemini' ? 'Une fenêtre de terminal s’ouvre : connecte-toi avec ton compte Google dans la page qui suit, ferme le terminal, puis reviens ici.' : 'Une page s’ouvre dans ton navigateur : connecte-toi, puis reviens ici.';
  const infos = x.ok ? blocQuota(d.quotas?.[m], m, {verifier: true}) : occupe ? '' : renseignements(m);
  return carteCx({etat: etatCarte(x.ok, occupe), lg: logo(m, 42), titre: nomIA(m), sous, actions, plus: erreurAction(x.action) + (x.connectable && !x.ok ? `<small class="dim">${aide}</small>` : '') + infos, bas: blocComptes(d, m)});
}
/** Les vrais sons : la bibliothèque (remplie avec Openverse), Real SFX pour les poser, Earshot pour écouter. */
function sectionSons(d) {
  const s = d.sons ?? {};
  const rs = s.realsfx ?? {};
  const ea = s.earshot ?? {};
  const pret = `<span class="etiq ok">${ic('coche')}Prêt</span>`;
  const ajouter = (action, a, titre) => (enCours(a) ? `<span class="etiq">${anneau(0.5)}Installation…</span>` : `<button class="btn petit" data-cx="${action}" title="${titre}">Ajouter</button>`);
  const combien = s.nombre ? `${s.nombre} son${s.nombre > 1 ? 's' : ''} libre${s.nombre > 1 ? 's' : ''}` : 'Encore vide';
  return `<section class="cx-section"><h4>${ic('vague')}De vrais sons dans tes vidéos</h4><div class="cx-grille">
      ${carteCx({etat: etatCarte(s.actif && s.nombre > 0, s.actif), lg: logo('openverse', 42), titre: 'Bibliothèque de sons', sous: esc(s.actif ? `${combien} dans « ${s.nom} ». L’IA y prend ses bruitages, en cherche d’autres sur Openverse s’il en manque, et note les crédits.` : 'L’IA fabrique ses bruitages elle-même. Allume pour qu’elle prenne de vrais sons libres de droits, rangés dans ta bibliothèque avec leurs crédits.'),
        actions: `${s.actif ? '<button class="btn petit" data-cx="sons/ouvrir" title="Ouvrir le dossier de tes sons">Ouvrir</button>' : ''}<label class="interrupteur" title="Donner de vrais sons à l’IA"><input type="checkbox" data-cx-bascule="sons/activer"${s.actif ? ' checked' : ''}><i></i></label>`})}
      ${carteCx({etat: etatCarte(rs.ok, enCours(rs.action)), lg: logo('realsfx', 42), titre: 'Real SFX', sous: esc(rs.ok ? 'Pose les sons à l’image près, sous ta voix et ta musique, puis note son propre travail.' : 'Pose les sons à l’image près, sous ta voix et ta musique. À ajouter une fois (9 Mo).'), actions: rs.ok ? pret : ajouter('realsfx/installer', rs.action, 'Real SFX se télécharge depuis son dépôt officiel'), plus: erreurAction(rs.action)})}
      ${carteCx({etat: etatCarte(ea.ok, enCours(ea.action)), lg: logo('earshot', 42), titre: 'Earshot', sous: esc(ea.ok ? `L’oreille de l’IA : elle écoute, choisit et fabrique des sons, sur ton ordinateur.${ea.deja ? ' Déjà installé chez toi.' : ''}` : 'Facultatif. L’oreille de l’IA : elle écoute, choisit et fabrique des sons, sur ton ordinateur (2,5 Go).'), actions: ea.ok ? pret : ea.installable ? ajouter('earshot/installer', ea.action, 'Earshot et ses deux modèles : 2,5 Go, une dizaine de minutes') : '', plus: erreurAction(ea.action)})}</div></section>`;
}
/**
 * Le Mode Hollywood : Gemini regarde et écoute les rushes pour l'IA qui monte, puis la vidéo livrée (lib/gemini-api.mjs).
 * Deux voies : la commande Gemini (le compte Google de la personne, sans clé), et sa clé Google AI Studio, en secours ou
 * d'abord si elle la choisit. La clé se colle ici (jamais dans la conversation) et ne revient pas.
 */
/** L'effaceur de texte incrusté : Apple Vision trouve le texte, LaMa refait l'image dessous. */
function carteEffaceur(d) {
  const e = d.effaceur ?? {};
  const occupe = enCours(e.action);
  const sous = e.ok ? 'Prêt : ton IA efface les sous-titres ou le titre incrustés d’un rush (exporté de CapCut, de TikTok…) pour le remonter propre.'
    : e.installable === false ? e.pourquoi ?? 'Pas disponible sur cet ordinateur.'
      : `Efface les sous-titres incrustés d’un rush. Dérush l’installe tout seul quand un de tes rushes en a, ou maintenant (${e.taille ?? '260 Mo'}).`;
  const actions = e.ok ? `<span class="etiq ok">${ic('coche')}Prêt</span>` : occupe ? `<span class="etiq">${anneau(0.5)}Installation…</span>` : e.installable !== false ? '<button class="btn bleu petit" data-cx="effaceur/installer">Installer</button>' : '';
  return carteCx({etat: etatCarte(e.ok, occupe), lg: logo('effaceur', 42), titre: 'Effaceur de texte', sous: esc(sous), actions, plus: erreurAction(e.action)});
}
/**
 * Le ralenti fluide (RIFE) et l'agrandisseur (Real-ESRGAN) : deux programmes pris sur la page de leur auteur, sur un clic
 * (lib/moteurs-pixels.mjs). Sans le premier, l'IA ralentit avec FFmpeg ; sans le second, elle n'agrandit pas.
 */
const TEXTES_PIXELS = {
  rife: {titre: 'Ralenti fluide', pret: 'Prêt : ton IA fait des ralentis sans saccades, jusqu’à 8 fois plus lents. RIFE invente les images qui manquent, sur ta carte graphique.',
    manque: (t) => `Invente les images qui manquent à un ralenti (jusqu’à ×8), sans saccades. Sans lui, ton IA ralentit avec FFmpeg, moins finement. ${t} depuis la page de RIFE.`,
    ailleurs: 'Ton IA ralentit avec FFmpeg.'},
  realesrgan: {titre: 'Agrandisseur', pret: 'Prêt : ton IA agrandit une image ou une vidéo trop petite, jusqu’à la 4K, en inventant les détails. Sur une vidéo filmée, c’est lent : elle te dit le temps avant de commencer.',
    manque: (t) => `Agrandit une image ou une vidéo trop petite, jusqu’à la 4K, en inventant les détails (Real-ESRGAN). ${t} depuis sa page officielle.`,
    ailleurs: ''},
};
function carteMoteurPixels(d, id) {
  const e = d.pixels?.[id] ?? {};
  const t = TEXTES_PIXELS[id];
  const occupe = enCours(e.action);
  const sous = e.ok ? t.pret
    : e.installable === false ? `${e.pourquoi ?? 'Pas disponible sur cet ordinateur.'} ${t.ailleurs}`.trim()
      : e.installe ? e.pourquoi ?? '' : t.manque(e.a_telecharger ? `${e.a_telecharger} à télécharger, une fois,` : 'À télécharger une fois,');
  const actions = e.ok ? `<span class="etiq ok">${ic('coche')}Prêt</span>` : occupe ? `<span class="etiq">${anneau(0.5)}Installation…</span>`
    : e.installable !== false ? `<button class="btn ${e.installe ? '' : 'bleu '}petit" data-cx="${id}/installer" title="${esc(`${e.nom ?? ''} ${e.version ?? ''} : ${e.source ?? ''}`.trim())}">${e.installe ? 'Réinstaller' : 'Installer'}</button>` : '';
  return carteCx({etat: etatCarte(e.ok, occupe), lg: logo(id, 42), titre: t.titre, sous: esc(sous), actions, plus: erreurAction(e.action)});
}
/**
 * 12.0 — La porte des IA (lib/porte-ia.mjs, lib/porte-apps.mjs) : l'app Claude, ChatGPT (Codex) ou Claude Code montent
 * directement dans Dérush, geste par geste, sous les yeux de la personne. Rien n'est branché sans son clic.
 */
const ilYA = (ms) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? 'à l’instant' : s < 3600 ? `il y a ${Math.round(s / 60)} min` : `il y a ${Math.round(s / 3600)} h`; };
function sectionPorte(d) {
  const p = d.porte ?? {};
  const apps = p.apps ?? {};
  const carte = (id) => {
    const a = apps[id] ?? {};
    const attente = ui.porteAttente === id && !a.branchee;
    const sous = a.branchee ? (id === 'claude' ? 'Branchée : demande un montage à Claude, il le fait dans Dérush.' : id === 'codex' ? 'Branché : demande un montage à ChatGPT (Codex), il le fait dans Dérush.' : 'Branché : une nouvelle session de Claude Code le voit (/mcp).')
      : attente ? 'Dans l’app Claude, clique sur « Installer » : l’extension Dérush arrive.'
        : !a.possible ? 'Pas d’app Claude pour ce système : branche Claude Code, ou copie la configuration plus bas.'
          : !a.presente ? (id === 'claude' ? 'L’app Claude n’est pas sur cet ordinateur.' : id === 'codex' ? 'Ni l’app ChatGPT ni Codex sur cet ordinateur.' : 'Claude Code n’est pas sur cet ordinateur.') : a.aide;
    const actions = a.branchee ? `<span class="etiq ok">${ic('coche')}Branché${id === 'claude' ? 'e' : ''}</span><button class="btn lien petit" data-porte-app="debrancher" data-app="${id}">Débrancher</button>`
      : attente ? `<span class="etiq">${anneau(0.5)}Dans Claude…</span>` : a.presente && a.possible ? `<button class="btn bleu petit" data-porte-app="brancher" data-app="${id}">Brancher</button>` : '';
    const plus = a.possible && !a.presente && !a.branchee && !attente ? telechargement(id) : '';
    return carteCx({etat: etatCarte(a.branchee, attente), lg: logo(a.logo ?? id, 42), titre: esc(a.nom ?? id), sous: esc(sous), actions, plus});
  };
  const recentes = (p.ia ?? []).filter((x) => Date.now() - x.vu < 10 * 60000);
  const gestes = (p.journal ?? []).filter((j) => Date.now() - j.le < 10 * 60000);
  const vivant = recentes.length ? `<span class="porte-vivant"><i></i>${esc(recentes.map((x) => `${x.nom} (${ilYA(x.vu)})`).join(', '))}${gestes.length ? ` · ${gestes.length} geste${gestes.length > 1 ? 's' : ''}` : ''}</span>` : '<span class="dim">Aucune IA branchée en ce moment.</span>';
  return `<section class="cx-section"><h4>${ic('prise')}Ouvre Dérush à tes IA</h4>
    <p class="cx-intro">Branche tes IA pour qu’elles montent dans Dérush. Tu peux suivre leurs gestes sur la timeline et leur demander des retouches.</p>
    <div class="cx-grille trois">${carte('claude')}${carte('codex')}${carte('claude-code')}</div>
    <div class="porte-pied"><label class="interrupteur" title="Laisser les IA branchées monter dans Dérush"><input type="checkbox" data-porte-ouvrir${p.fermee ? '' : ' checked'}><i></i></label><span>${p.fermee ? 'Porte fermée : aucune IA ne peut toucher à tes montages.' : 'Porte ouverte'}</span>
      <span class="espace"></span>${p.fermee ? '' : vivant}<button class="btn petit" data-porte-copier>${ic('prise')}OpenBot, Hermes et autres apps…</button></div>
    <div class="regie-entete"><h4>Montage à distance</h4></div>
    <p class="cx-intro">Envoie un lien Drive à ton IA ou choisis des rushes sur le PC. Demande un lien temporaire pour regarder le montage sur ton téléphone.</p>
    <div data-panneau-regie>${panneauRegie(p, esc)}</div>
    <div class="regie-entete"><h4>Routines</h4></div>
    <p class="cx-intro">Ce qu’un agent refait régulièrement avec tes rushes : une vidéo par jour, par exemple. Dérush retient ce qui a déjà servi. Il ne lance aucune routine lui-même : c’est ton agent qui l’appelle.</p>
    <div data-panneau-routines>${panneauRoutines(p, esc)}</div>
  </section>`;
}
/** Les ateliers de dessin, le moteur photo facultatif et la scène Blender ouverte. */
function cartesAnimation(d) {
  const carte = (etat, titre, detail, icone, id, action, bouton, extra = '') => {
    const occupe = enCours(etat.action);
    const commande = occupe ? '<span class="etiq">Préparation…</span>' : bouton
      ? '<button class="btn petit" data-cx="' + id + '/' + action + '">' + bouton + '</button>'
      : '<span class="etiq ok">Prêt</span>';
    return carteCx({etat:etatCarte(etat.ok,occupe), lg:logo(icone,42), titre, sous:esc(detail), actions:commande + extra, plus:erreurAction(etat.action)});
  };
  const a = d.animations || {}, i = d.idol || {}, b = d.blender_direct || {};
  return carte(a,'Dessins et animations','Personnages à l’encre, papier plié, impacts d’anime, effets en pixels et schémas animés.','competences','animations','installer',a.ok ? '' : 'Installer')
    + carte(i,'Photo vers objet 3D · Idol',i.ok ? 'Ton IA peut faire tourner la caméra autour d’un objet photographié.' : 'Option locale. Les poids de DINOv3 demandent un compte Hugging Face autorisé par Meta.','remotion','idol',i.installe ? 'preparer' : 'installer',i.ok ? '' : i.installe ? 'Préparer les modèles' : 'Installer le moteur')
    // « Couper » ferme la commande de Dérush, pas la connexion de l'extension : elle reste ouverte dans Blender à tout
    // programme de cet ordinateur tant que la personne ne l'éteint pas là-bas (lib/blender-direct.mjs)
    + carte({...b,ok:b.actif},'Scène Blender ouverte',b.actif ? 'Ton IA lit la scène, y pose des formes et en exporte des objets. « Couper » ferme l’accès de Dérush ; la connexion allumée dans Blender reste ouverte à tout programme de cet ordinateur : éteins-la dans Blender après usage.'
      : b.installe ? 'Dans les préférences de Blender, active MCP for Blender et sa connexion locale. Autorise ensuite ton IA ici.' : b.ancienne || 'Ajoute l’extension MCP for Blender aux préférences de ton Blender.','blender','blender-direct',b.actif ? 'couper' : b.installe ? 'autoriser' : 'installer',b.actif ? 'Couper' : b.installe ? 'Autoriser' : 'Ajouter à Blender',
      b.extension ? '<button class="btn petit" data-cx="blender-direct/dossier">Voir addon.py</button>' : '');
}
/** HyperFrames, le second moteur de rendu : des vidéos écrites en HTML, et environ 450 blocs prêts. */
function carteHyperframes(d) {
  const h = d.hyperframes ?? {};
  const occupe = enCours(h.action);
  const sous = h.ok ? `Version ${h.version} : l’IA écrit des vidéos en HTML et pioche dans 450 blocs prêts (transitions, titres animés, graphiques, cartes, 3D).`
    : h.installable === false ? h.pourquoi ?? 'Pas disponible sur cet ordinateur.'
      : 'Le second moteur de rendu : des vidéos écrites en HTML et 450 blocs prêts. Dérush l’installe avant ton prochain montage, ou maintenant (environ 120 Mo).';
  const actions = h.ok ? `<span class="etiq ok">${ic('coche')}Prêt</span>` : occupe ? `<span class="etiq">${anneau(0.5)}Installation…</span>` : h.installable !== false ? '<button class="btn bleu petit" data-cx="hyperframes/installer">Installer</button>' : '';
  return carteCx({etat: etatCarte(h.ok, occupe), lg: logo('hyperframes', 42), titre: 'HyperFrames', sous: esc(sous), actions, plus: erreurAction(h.action)});
}
/**
 * Le crédit API de Claude, en dernier recours : une clé de la console Anthropic, utilisée seulement quand la personne
 * la choisit (forfait épuisé), pour cette demande-là. La clé n'est jamais renvoyée à l'interface.
 */
function sectionCreditApi(d) {
  const a = d.claude_api ?? {};
  // ce qui reste : le crédit de départ noté par la personne, moins ce que Dérush a dépensé depuis (aucune API ne donne le
  // solde d'un compte ; ce qui est dépensé ailleurs n'y est pas, la console fait foi)
  const notee = a.depart_usd != null;
  const depart = a.ok ? (notee && !ui.cxCaDepart
    ? `<div class="ca-reste"><b>${esc(`Il te reste environ ${prixUsd(a.reste_usd)}`)}</b><small>${esc(`sur ${prixUsd(a.depart_usd)} noté le ${new Date(a.depart_le).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})} : Dérush retire ce qu’il dépense (${prixUsd(a.depense_depuis_usd)} depuis). Ce que tu dépenses ailleurs n’y est pas : ta console fait foi.`)}</small><span><button class="lien-btn" data-cx-ca="changer-depart">Changer</button><button class="lien-btn" data-cx-ca="console">Voir ma console</button></span></div>`
    : `<div class="ca-reste"><small>${esc('Combien te reste-t-il ? Aucune API ne donne le solde : note ici le crédit que ta console Anthropic affiche (Billing), Dérush en retirera ce qu’il dépense.')}</small><div class="tg-cle"><input id="cx-ca-depart" inputmode="decimal" placeholder="ton crédit, en dollars (ex. 1300)" value="${notee ? esc(String(a.depart_usd)) : ''}" autocomplete="off" spellcheck="false"><button class="btn petit" data-cx-ca="depart">Noter</button>${notee ? '<button class="lien-btn" data-cx-ca="garder-depart">Annuler</button>' : ''}</div><button class="lien-btn" data-cx-ca="console">Voir ma console</button></div>`) : '';
  const sous = a.ok ? `Prête, jamais utilisée toute seule : seulement quand ton forfait Claude est épuisé et que tu choisis « Avec mon crédit API », pour cette demande-là.${a.depense_usd ? ` Dépensé avec Dérush : ${prixUsd(a.depense_usd)}.` : ''}`
    : a.cle ? (a.erreur ?? 'Clé posée : vérifie-la.')
      : 'Facultatif, en dernier recours. Quand ton forfait Claude est épuisé, Dérush peut te proposer de continuer avec le crédit de ton compte API Claude (console.anthropic.com), payé à l’usage. Jamais sans ton accord.';
  const actions = a.cle
    ? '<button class="btn petit" data-cx-ca="verifier" title="Redemander à Anthropic si la clé marche (rien n’est consommé)">Vérifier</button><button class="btn petit" data-cx-ca="retirer" title="Retirer la clé de cet ordinateur">Retirer</button>'
    : `<button class="btn petit" data-cx-ca="creer" title="La page des clés de la console Anthropic s’ouvre dans ton navigateur">Créer ma clé</button><button class="btn bleu petit" data-cx-ca="coller" title="Copie ta clé dans la console Anthropic, puis clique ici">${ic('copier')}Coller ma clé</button>`;
  const champ = !a.cle && ui.cxCaChamp ? '<div class="tg-cle cx-hw-cle"><input type="password" id="cx-ca-cle" placeholder="ou colle ta clé ici (sk-ant-…)" autocomplete="off" spellcheck="false"><button class="btn petit" data-cx-ca="enregistrer">Enregistrer</button></div>' : '';
  return `<section class="cx-section"><h4>${ic('etincelle', 'plein')}Le crédit API de Claude, en dernier recours</h4><div class="cx-grille">${carteCx({etat: etatCarte(a.ok), lg: logo('claude', 42), titre: 'Claude, par ton crédit API', sous: esc(sous), actions, plus: champ + depart})}</div></section>`;
}
function sectionHollywood(d) {
  const h = d.hollywood ?? {};
  const cmd = h.commande ?? {};
  const parCle = h.voie === 'cle';
  const sousCmd = cmd.prete
    ? `Prêt · ${cmd.nom}, par ta commande Gemini : ton compte Google, sans clé. Il regarde et écoute tes rushes avant que ton IA monte, puis la vidéo livrée : il te dit ce qui coince, image et son.`
    : 'Gemini voit ET entend une vidéo. Connecte Gemini à ton compte Google (plus haut, « Ton IA ») : il regardera et écoutera tes rushes pour ton IA de montage, avec ton abonnement.';
  const sousCle = h.ok
    ? `Clé acceptée · ${h.nom ?? h.modele}. ${!cmd.prete ? 'Gemini regarde par ta clé ; s’il est débordé, Dérush passe au modèle suivant.' : parCle ? 'Gemini regarde d’abord par ta clé ; ta commande prend le relais.' : 'En secours : si ta commande ne peut pas (quota du compte…), Dérush passe par ta clé.'}`
    : h.cle ? (h.pourquoi ?? 'Clé posée : vérifie-la.')
      : `Facultatif${cmd.prete ? ', en secours' : ''}. Une clé Google AI Studio : gratuite, Gemini 4 Hydrogen ; avec la facturation de son projet, Gemini 4 Carbon (environ 1 € par heure de rushes).`;
  const actionsCle = h.cle
    ? '<button class="btn petit" data-cx-hw="verifier" title="Redemander à Google les modèles de ta clé et de ta commande, et reprendre le plus fort">Vérifier</button><button class="btn petit" data-cx-hw="retirer" title="Retirer la clé de cet ordinateur">Retirer</button>'
    : `<button class="btn petit" data-cx-hw="creer" title="La page des clés de Google AI Studio s’ouvre dans ton navigateur">Créer ma clé</button><button class="btn bleu petit" data-cx-hw="coller" title="Copie ta clé dans Google AI Studio, puis clique ici">${ic('copier')}Coller ma clé</button>`;
  const champ = !h.cle && ui.cxHwChamp ? '<div class="tg-cle cx-hw-cle"><input type="password" id="cx-hw-cle" placeholder="ou colle ta clé ici" autocomplete="off" spellcheck="false"><button class="btn petit" data-cx-hw="enregistrer">Enregistrer</button></div>' : '';
  // le Mode Hollywood lui-même : allumé ou coupé ; et la voie, quand il y en a deux
  const voies = cmd.prete && h.ok ? `<div class="segmente">${[['commande', 'Ton compte Google'], ['cle', 'Ta clé']].map(([k, t]) => `<button data-cx-hw-voie="${k}"${h.voie === k ? ' class="actif"' : ''} title="Gemini regarde d’abord par ${k === 'cle' ? 'ta clé (l’API de Google)' : 'ta commande Gemini (ton abonnement)'} ; l’autre prend le relais">${t}</button>`).join('')}</div>` : '';
  const eq = d.equipe ?? {};
  const reglage = h.prete ? `<div class="cx-qualite"><span>Mode Hollywood</span><label class="interrupteur" title="Trois IA travaillent ensemble pour ton montage"><input type="checkbox" data-cx-hw-bascule${h.hollywood_demande !== false ? ' checked' : ''}><i></i></label>${voies}<small>${h.hollywood ? esc(`Allumé : ${eq.phrase ?? `${h.nom_oeil ?? 'Gemini'} regarde et écoute avant chaque montage.`}`) : 'Coupé : ton IA monte seule.'}</small>${h.hollywood ? `<button class="btn petit" data-cx-equipe title="Le modèle de chaque IA de l’équipe">${pileEquipe(eq.membres ?? [], 13)}Ton équipe</button>` : ''}</div>` : '';
  // le graphiste : ChatGPT, par l'outil d'images de Codex (le forfait ChatGPT de la personne)
  const g = eq.graphiste ?? {};
  const sousG = !g.connecte ? 'Le graphiste de l’équipe : il dessine ce qui manque au montage (autocollants, illustrations, fonds, personnages animés). Connecte Codex à ton compte ChatGPT, plus haut (« Ton IA »).'
    : g.a_bout ? `Plus de quota pour le moment${g.a_bout.recharge && !g.a_bout.estime ? ` (il se recharge ${quandRecharge(g.a_bout.recharge)})` : ''} : ton monteur dessine en code.${(() => { const k = comptesDispo(d.comptes, 'codex')[0]; return k ? ` Ton compte ChatGPT « ${k.nom} » a encore du quota : choisis-le plus haut (« Utiliser ») si tu veux qu’il dessine.` : ''; })()}`
      : g.voulu ? 'Prêt : le graphiste de l’équipe dessine ce qui manque à ton montage (autocollants, illustrations, fonds, personnages animés en sprites ou GIF), avec ton forfait ChatGPT.' : 'Coupé : ton monteur dessine en code.';
  const carteG = carteCx({etat: etatCarte(g.pret), lg: logo('chatgpt', 42), titre: 'ChatGPT, le graphiste', sous: esc(sousG),
    actions: g.connecte ? `<label class="interrupteur" title="ChatGPT dessine pour ton monteur (Mode Hollywood)"><input type="checkbox" data-cx-hw-graphiste${g.voulu ? ' checked' : ''}><i></i></label>` : ''});
  // ChatGPT qui regarde et écoute (un modèle qui entend : GPT-6.3 Astra) : le réalisateur à la place de Gemini, au choix
  const cg = h.chatgpt ?? {};
  const oeilChatgpt = h.oeil === 'chatgpt';
  const boutCg = oeilChatgpt && cg.pret && eq.realisateur?.ia !== 'chatgpt';
  const sousOeil = !g.connecte ? 'ChatGPT peut aussi regarder et écouter tes rushes (GPT-6.3 Astra). Connecte Codex à ton compte ChatGPT, plus haut (« Ton IA »).'
    : !cg.pret ? (cg.pourquoi ?? 'ChatGPT ne peut pas encore regarder.')
      : boutCg ? `Choisi, mais ton forfait ChatGPT est à bout pour le moment : ${cmd.prete || h.ok ? 'Gemini regarde à sa place' : 'ton monteur regarde lui-même ses rushes'}. Dérush ne dépense jamais tes crédits pour un dérushage.`
        : oeilChatgpt ? `Prêt · ${cg.nom} regarde et écoute tes rushes lui-même : des images de chaque seconde et le son en entier, avec ton forfait ChatGPT.${cmd.prete || h.ok ? ' Gemini reste son secours.' : ''}`
          : `${cg.nom} sait regarder et écouter une vidéo. Allume-le pour qu’il réalise à la place ${h.oeil === 'local' ? 'des repères de cet ordinateur' : 'de Gemini'}, avec ton forfait ChatGPT. Sans l’allumer, il reste proposé quand tu cliques « Analyser » sur un média.`;
  const carteOeil = g.connecte || cg.pret ? carteCx({etat: etatCarte(oeilChatgpt && cg.pret && !boutCg), lg: logo('chatgpt', 42), titre: 'ChatGPT, qui regarde et écoute', sous: esc(sousOeil),
    actions: cg.pret || oeilChatgpt ? `<label class="interrupteur" title="ChatGPT regarde et écoute tes rushes lui-même, avec ton forfait ChatGPT"><input type="checkbox" data-cx-hw-oeil${oeilChatgpt ? ' checked' : ''}><i></i></label>` : ''}) : '';
  return `<section class="cx-section"><h4>${ic('etincelle', 'plein')}Mode Hollywood : trois IA ensemble</h4><div class="cx-grille">
    ${carteCx({etat: etatCarte(cmd.prete), lg: logo('gemini', 42), titre: 'Gemini, par ton compte Google', sous: esc(sousCmd)})}
    ${carteCx({etat: etatCarte(h.ok), lg: logo('gemini', 42), titre: 'Gemini, par ta clé Google', sous: esc(sousCle), actions: actionsCle, plus: champ + (h.ok && h.fermes?.length ? `<small class="attention">${esc(h.fermes[0].raison)}</small>` : '')})}
    ${carteOeil}
    ${carteG}</div>${reglage}</section>`;
}
function ouvrirEffetsHiggsfield(options) {
  feuilleHiggsfield(options).catch(err=>note(err.message,true));
}
async function feuilleHiggsfield({plan,rush,idee,connexion=false,conseils=false}={}) {
  const projet=P, video=P?.sequence, espace=P?.espace, cle=ui.cleProjet;
  const courant=()=>P===projet && P?.sequence===video && P?.espace===espace && cle===ui.cleProjet;
  if (P) arreterLecture();
  const {ouvrirHiggsfield} = await import('/higgsfield.js');
  if (!courant()) return;
  if (!plan && !rush && P) {
    if (ui.mode==='rush') rush=ui.src.id;
    else plan=(ui.sel?.type==='item' ? item(ui.sel.id) : segmentA(seq,prog.t)?.it);
  }
  const id=idee?.media ?? plan?.media ?? rush;
  const m=P && id ? media(id) : null;
  const selection=m?.type==='video' && m.duree>=.5 ? {
    id, plan:plan?.id, debut:idee?.debut ?? plan?.entree ?? (ui.src.id===id ? ui.src.entree ?? vRush.currentTime : 0),
    fin:idee ? idee.debut+idee.secondes : plan?.sortie ?? (ui.src.id===id ? ui.src.sortie : null)
  } : null;
  // Le son reste sur le plan d’origine. La retouche est un calque ordinaire que l’on peut retirer ou annuler.
  function poser(idMedia,cible,nomEffet='Higgsfield') {
    if (!courant() || !media(idMedia) || !cible) throw new Error('Le montage a changé. Rouvre le plan.');
    const s=sequence(P).segs.find(x=>x.it.id===cible.plan);
    if (!s || JSON.stringify(s)!==cible.signature) throw new Error('Ce plan a changé. Rouvre le montage.');
    modifier(()=>{
      const couche={id:nouvelId(P,'S'),media:idMedia,entree:0,sortie:Math.min(cible.duree,media(idMedia).duree),debut:cible.debut,
        titre:nomEffet+' · '+s.it.id,notes:'',cadre:'plein',son:{actif:false,gain_db:0,version:'original',avant_s:0,apres_s:0}};
      if (s.it.couleur) couche.couleur={...s.it.couleur};
      P.superpositions.push(couche);
      ui.sel={type:'dessus',id:couche.id};
    });
    definirMode('montage'); progPositionner(cible.debut); montrerDansTimeline(cible.debut);
    note('Retouche posée par-dessus le plan. Le son original est conservé.');
  }
  return ouvrirHiggsfield({feuille, fermerFeuille, api, esc, urlMedia, retour:feuilleConnexions,
    projet, cle, courant, selection, idee, connexion, conseils, poser, segments:()=>courant() && P ? sequence(P).segs : [],
    rafraichir:rafraichirMedias, jeton:JETON, fenetre:FENETRE});
}
async function feuilleConnexions() {
  let d;
  // une connexion lancée d'ici et pas encore vue : cette IA (seule) est revérifiée à l'ouverture
  const attendu = cxAttendu();
  if (attendu) ui.cxSuivre.vu = Date.now();
  try { d = await api('GET', `/api/connexions${attendu ? (ui.cxSuivre.compte ? `?compte=${attendu}:${ui.cxSuivre.compte}` : `?force=${attendu}`) : ''}`); } catch (e) { return note(e.message, true); }
  ui.cxMontree = true;
  const f = feuille('', true);
  f.classList.add('connexions');
  const rendre = () => {
    const treg = d.treg ?? {};
    const el = d.elevenlabs ?? {};
    const dr = d.drive ?? {};
    const bl = d.blender ?? {};
    const reseaux = `<div class="cx-reseaux">${['tiktok', 'youtube', 'instagram', 'linkedin'].map((k) => logo(k, 22)).join('')}</div>`;
    f.innerHTML = `<div class="cx-tete"><div><h3>Connexions</h3><p class="sous-titre">Dérush restera gratuit et open source. Une seule IA suffit pour déléguer le montage. Les services externes peuvent être payants.</p></div><span class="marque-iabai"><span>Dérush</span><small>par</small><img src="/marque/iabai.png" alt="IABAI"></span></div>
    <section class="cx-section"><h4>${ic('etincelle', 'plein')}Ton IA, celle qui monte</h4><div class="cx-grille trois">${carteIA(d, 'claude')}${carteIA(d, 'codex')}${carteIA(d, 'gemini')}</div>
      <div class="cx-qualite"><span>Qualité</span><div class="segmente">${Object.entries(d.qualites ?? {}).map(([k, q]) => `<button data-cx="ia/choisir" data-qualite="${k}"${k === d.qualite ? ' class="actif"' : ''} title="${esc(q.aide)}">${esc(q.nom)}</button>`).join('')}</div><small>${esc(d.qualites?.[d.qualite]?.aide ?? '')}</small></div>
      ${d[d.choisi]?.ok ? rangeeModele(d.choisi, d.modeles_ia?.[d.choisi], d.modele_ia?.[d.choisi], true) : ''}
      ${d.choisi === 'codex' && d.codex?.ok ? rangeeVitesse(d.modeles_ia?.codex, d.modele_ia?.codex, d.vitesse_codex, true) : ''}</section>
    ${sectionPorte(d)}
    ${sectionCreditApi(d)}
    ${sectionHollywood(d)}
    <section class="cx-section"><h4>${ic('onde')}Créer le son, les images, les plans</h4><div class="cx-grille">
      ${d.higgsfield ? carteCx({
        etat: d.higgsfield.ok ? 'ok' : '', lg: logo('higgsfield', 42), titre: 'Higgsfield · Effets spéciaux',
        sous: 'Retouche un passage ou crée un plan avec Genjutsu ou Seedance. Déjà un compte ou une clé API ? Clique sur « Ouvrir » pour choisir ton accès.',
        actions: '<button class="btn bleu petit" data-cx-higgsfield>Ouvrir</button>',
        bas: inscription('higgsfield', d.higgsfield, d.liensAffilies, esc),
      }) : ''}
      ${carteCx({etat: etatCarte(el.ok, el.attente), lg: logo('elevenlabs', 42), titre: 'ElevenLabs', bas: inscription('elevenlabs', el, d.liensAffilies, esc), sous: esc(el.ok ? 'Branché : musiques, voix, bruitages, images et plans vidéo.' : el.attente ? 'Autorise Dérush dans la page ElevenLabs ouverte dans ton navigateur.' : el.erreur || el.a_reconnecter ? el.pourquoi : 'Voix off, musique, bruitages, doublage, images et vidéos. Si tu as déjà un compte, clique sur « Brancher ». Les créations utilisent tes crédits ElevenLabs.'), actions: el.ok ? `<span class="etiq ok">${ic('coche')}Branché</span>` : el.attente ? `<span class="etiq">${anneau(0.5)}En attente…</span>` : '<button class="btn bleu petit" data-cx="elevenlabs/brancher">Brancher</button>'})}</div></section>
    ${sectionSons(d)}
    <section class="cx-section"><h4>${ic('nuage')}Tes fichiers</h4><div class="cx-grille">
      ${carteCx({etat: etatCarte(dr.actif && (dr.synchronise || dr.connecteur?.etat === 'connecte')), lg: logo('drive', 42), titre: 'Google Drive', sous: esc(!dr.actif ? 'L’IA ne voit pas ton Drive.' : `${dr.synchronise ? `Dossier « ${dr.dossier} » synchronisé sur cet ordinateur.` : 'Le dossier Drive n’est pas synchronisé sur cet ordinateur (app Google Drive pour ordinateur).'} ${dr.connecteur?.etat === 'connecte' ? 'Le connecteur de ton compte Claude répond.' : 'Avec Claude, ajoute aussi le connecteur Google Drive dans claude.ai (Réglages › Connecteurs).'}`),
        actions: `<label class="interrupteur" title="Donner ton Drive à l’IA"><input type="checkbox" data-cx-bascule="drive/activer"${dr.actif ? ' checked' : ''}><i></i></label>`})}</div></section>
    <section class="cx-section"><h4>${ic('publier')}Tes réseaux : publier, lire, apprendre</h4><div class="cx-grille">
      ${carteCx({etat: etatCarte(treg.actif && treg.pret), lg: logo('treg', 42), titre: 'Treg', sous: esc(treg.pret ? `Relié${treg.jeton ? ' avec ta clé' : ' par le connecteur de ton compte Claude'}. Rien ne part sans ton clic.` : 'Conseillé. Treg relie tes comptes à ton IA : elle publie à ta place, lit tes chiffres et tes commentaires, et apprend ce qui marche chez toi. Tu choisis les comptes, rien ne part sans ton clic. Trois gestes, une seule fois : Dérush te guide.'),
        plus: reseaux, bas: inscription('treg', treg, d.liensAffilies, esc),
        actions: `<button class="btn ${treg.pret ? '' : 'bleu '}petit" data-guide-treg title="Trois gestes, une seule fois">${treg.pret ? 'Voir mes réseaux' : 'Relier mes réseaux'}</button><label class="interrupteur" title="Donner Treg à l’IA"><input type="checkbox" data-cx-bascule="treg/activer"${treg.actif ? ' checked' : ''}><i></i></label>`})}</div></section>
    <section class="cx-section"><h4>${ic('cube')}L’image : 3D, motion design, retouche</h4><div class="cx-grille trois">
      ${carteHyperframes(d)}
      ${cartesAnimation(d)}
      ${carteEffaceur(d)}
      ${carteMoteurPixels(d, 'rife')}
      ${carteMoteurPixels(d, 'realesrgan')}
      ${carteCx({etat: etatCarte(bl.ok, enCours(d.blender_action)), lg: logo('blender', 42), titre: 'Blender', sous: esc(bl.ok ? `${bl.nom} : l’IA s’en sert pour la 3D réaliste.` : 'Facultatif : sans lui, l’IA fait la 3D dans la page (Three.js).'), actions: bl.ok ? `<span class="etiq ok">${ic('coche')}Prêt</span>` : enCours(d.blender_action) ? `<span class="etiq">${anneau(0.5)}Installation…</span>` : '<button class="btn petit" data-cx="blender/installer">Installer</button>', plus: erreurAction(d.blender_action)})}</div></section>
    <section class="cx-section"><h4>${ic('outil')}Dérush</h4><div class="cx-grille deux">
      ${carteCx({etat: etatCarte(d.competences?.remotion, enCours(d.competences?.action)), lg: logo('competences', 42), titre: `${d.competences?.nombre ?? 0} compétences`, sous: esc(`Montage, FFmpeg, étalonnage, sous-titres, son, motion design, TikTok, Reels, Shorts, publication${d.competences?.remotion ? ', Remotion' : ''}${d.competences?.ajoutees ? `, et ${d.competences.ajoutees} ajoutée${d.competences.ajoutees > 1 ? 's' : ''} par toi` : ''} : l’IA les lit avant de travailler.`), actions: `${d.competences?.remotion ? '' : enCours(d.competences?.action) ? `<span class="etiq">${anneau(0.5)}Téléchargement…</span>` : '<button class="btn petit" data-cx="competences/remotion" title="Les compétences Remotion se téléchargent depuis leur dépôt officiel">Ajouter Remotion</button>'}<button class="btn ${d.competences?.remotion ? 'bleu ' : ''}petit" data-competences title="Une compétence trouvée sur GitHub ou dans l’annuaire skills.sh">${d.competences?.ajoutees ? 'Gérer' : 'Ajouter une compétence'}</button>`, plus: erreurAction(d.competences?.action)})}
      ${carteVersion(d)}</div></section>
    <div class="pied"><span class="dim" style="font-size:12px">${esc(d.systeme ?? '')} · Dérush ${esc(d.version ?? '')} · bêta test</span><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`;
  };
  // force : rien (l'état gardé par le serveur), ou les noms de ce qu'il faut revérifier (« claude », « blender,earshot ») ;
  // toujours : redessiner même si rien n'a changé (après un clic, pour rendre la main au bouton)
  // compte : « codex:c-1a2b3c », un compte dont on attend la connexion (lib/comptes.mjs), revérifié seul
  suivreRegie({f, lire: () => d.porte ?? {}, api, esc, note, ouverte: feuilleOuverte, retour: feuilleConnexions,
    choisir: async suite => {
      if (!NATIF) return feuilleParcourir({dossiers:true, pourRegie:true, surDossier:suite});
      const [dossier] = await demanderNatif('choisir', {dossiers:true, invite:'Autoriser les IA à utiliser les rushes de ce dossier'}).catch(() => []);
      return suite(dossier);
    }});
  // (16.3) les routines des agents : la liste suit ce qu'un agent enregistre ou lance pendant que la feuille est ouverte
  suivreRoutines({f, lire: () => d.porte ?? {}, api, esc, note, copier: copierTexte, ouverte: feuilleOuverte});
  const relire = async (force = false, toujours = true, compte = '') => {
    const avant = JSON.stringify(d);
    const iaAvant = etatIAs(d);
    const params = [force ? `force=${encodeURIComponent(force)}` : '', compte ? `compte=${encodeURIComponent(compte)}` : ''].filter(Boolean).join('&');
    try { d = await api('GET', `/api/connexions${params ? `?${params}` : ''}`); } catch { return; }
    if (!feuilleOuverte() || !f.isConnected) return;
    if (toujours || JSON.stringify(d) !== avant) rendre();
    // l'éditeur suit ce qui a changé pour l'IA (prête, choisie, qualité, modèle) : le serveur vient de le vérifier
    if (ui.claude && etatIAs(d) !== iaAvant) chargerClaude();
  };
  // Le suivi pendant une installation ou une connexion lancée d'ici. Une installation se relit sans rien revérifier
  // (le serveur suit l'action), puis ce qu'elle a installé est revérifié une fois quand elle finit. Une connexion dans
  // le navigateur ou un terminal, que rien ne suit côté serveur : seule cette IA est revérifiée, toutes les 5 s pendant
  // une minute puis toutes les 15 s, jusqu'à ce qu'elle soit prête (au plus 15 minutes). Avant, tout (claude, codex,
  // agy models, Blender, Earshot) était revérifié de force toutes les 3,5 s pendant 15 minutes, même feuille fermée.
  const suivre = () => {
    clearTimeout(minuterieConnexions);
    // l'IA attendue est prête, ou le compte attendu est connecté (Dérush ne le choisit pas pour autant : au clic)
    if (cxAttendu()) {
      const s = ui.cxSuivre;
      const k = s.compte ? (d.comptes?.[s.quoi] ?? []).find((y) => y.id === s.compte) : null;
      if (s.compte ? !k || k.connecte : d[s.quoi]?.ok) {
        ui.cxSuivre = null;
        if (k) note(`Compte « ${k.nom} » connecté.${k.actif ? '' : ' Clique « Utiliser » quand tu veux que Dérush travaille avec lui.'}`, false, true);
      }
    }
    const occupe = occupesCx(d).length > 0 || !!d.elevenlabs?.attente;
    if (!occupe && !cxAttendu()) return;
    minuterieConnexions = setTimeout(async () => {
      if (!f.isConnected || !feuilleOuverte()) return;
      const attendu = cxAttendu();
      const due = attendu && Date.now() - ui.cxSuivre.vu >= pasCx() - 200;
      if (due) ui.cxSuivre.vu = Date.now();
      const forcer = due && !ui.cxSuivre.compte ? attendu : '';
      const avant = occupesCx(d);
      await relire(forcer, false, due && ui.cxSuivre.compte ? `${attendu}:${ui.cxSuivre.compte}` : '');
      const finis = avant.filter((k) => k !== 'remotion' && !occupesCx(d).includes(k));
      if (finis.length && f.isConnected && feuilleOuverte()) await relire(finis.join(','), false);
      suivre();
    }, occupe ? 3500 : pasCx());
  };
  // la feuille se ferme (OK, Échap, un clic à côté) : le suivi s'arrête, et l'éditeur relit l'état des connexions
  // (l'IA qu'on attend encore est revérifiée, une fois)
  f.avantFermeture = () => { clearTimeout(minuterieConnexions); if (ui.claude) chargerClaude(cxAttendu() ?? false); };
  rendre();
  suivre();
  // Entrée dans le nom d'un compte, ou dans le crédit noté : comme leur bouton
  f.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !['cx-cpt-nom', 'cx-cpt-renom', 'cx-ca-depart'].includes(e.target.id)) return;
    e.preventDefault();
    e.target.closest('.tg-cle')?.querySelector('[data-cx-compte="creer"], [data-cx-compte="renommer-ok"], [data-cx-ca="depart"]')?.click();
  });
  f.addEventListener('change', async (e) => {
    // le Mode Hollywood, allumé ou coupé
    if (e.target.dataset?.cxHwBascule !== undefined) {
      try { await api('POST', '/api/connexions/hollywood/activer', {actif: e.target.checked}); note(e.target.checked ? `Mode Hollywood allumé : ${ui.claude?.hollywood?.qui ?? 'Gemini'} regardera et écoutera tes rushes, ton IA montera, ChatGPT dessinera ce qui manque.` : 'Mode Hollywood coupé.'); } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // qui regarde et écoute : ChatGPT à la place de Gemini, ou l'inverse
    if (e.target.dataset?.cxHwOeil !== undefined) {
      // coupé : retour au choix d'avant lui (les repères de cet ordinateur là où ils servent, sinon Gemini)
      const local = !!d?.hollywood?.perception_locale;
      try { await api('POST', '/api/connexions/hollywood/equipe', {role: 'realisateur', oeil: e.target.checked ? 'chatgpt' : local ? 'local' : 'gemini'}); note(e.target.checked ? 'ChatGPT regardera et écoutera tes rushes, avec ton forfait ChatGPT.' : local ? 'Tes rushes seront de nouveau regardés sur cet ordinateur.' : 'Gemini regardera et écoutera tes rushes.'); } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // le graphiste de l'équipe (ChatGPT), allumé ou coupé
    if (e.target.dataset?.cxHwGraphiste !== undefined) {
      try { await api('POST', '/api/connexions/hollywood/equipe', {role: 'graphiste', actif: e.target.checked}); note(e.target.checked ? 'ChatGPT dessinera ce qui manque à tes montages (Mode Hollywood).' : 'ChatGPT ne dessine plus : ton monteur dessinera en code.'); } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // la porte des IA : ouverte (les IA branchées peuvent monter) ou fermée (aucune ne touche aux montages)
    if (e.target.matches?.('[data-porte-ouvrir]')) {
      try {
        await api('POST', '/api/connexions/porte/ouvrir', {ouverte: e.target.checked});
        note(e.target.checked ? 'Porte ouverte : les IA branchées peuvent monter dans Dérush.' : 'Porte fermée : aucune IA ne peut toucher à tes montages.');
      } catch (err) { note(err.message, true); }
      await relire(false);
      return;
    }
    const b = e.target.dataset?.cxBascule;
    if (!b) return;
    try { await api('POST', `/api/connexions/${b}`, {actif: e.target.checked}); } catch (err) { note(err.message, true); }
    await relire(false);
  });
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille(); // avantFermeture arrête le suivi et relit l'éditeur
    if (d.higgsfield && e.target.closest('[data-cx-higgsfield]')) {
      clearTimeout(minuterieConnexions);
      return feuilleHiggsfield({connexion:true}).catch(err=>note(err.message,true));
    }
    if (e.target.closest('[data-guide-treg]')) { clearTimeout(minuterieConnexions); return PUB.guideTreg(() => feuilleConnexions()); }
    if (e.target.closest('[data-competences]')) { clearTimeout(minuterieConnexions); return CP.ouvrir({retour: () => feuilleConnexions()}); }
    if (e.target.closest('[data-cx-equipe]')) { clearTimeout(minuterieConnexions); return feuilleEquipe(); }
    const lien = e.target.closest('[data-lien]')?.dataset.lien;
    if (lien && !e.isTrusted && e.target.closest('.cx-carte')?.querySelector('[data-cx-higgsfield]')) return;
    if (lien) return api('POST', '/api/lien', {url: lien}).catch((err) => note(err.message, true));
    // plusieurs comptes (lib/comptes.mjs) : en ajouter un (puis s'y connecter), copier son lien de connexion, le choisir,
    // le renommer, le retirer. Rien ne change sans ce clic.
    const bc = e.target.closest('[data-cx-compte]');
    if (bc) {
      const quoi = bc.dataset.cxCompte;
      const ia = bc.dataset.ia;
      const id = bc.dataset.id;
      const compteDe = () => (d.comptes?.[ia] ?? []).find((y) => y.id === id);
      if (quoi === 'ajouter') { ui.cxNouveauCompte = ia; ui.cxRenommer = null; rendre(); $('#cx-cpt-nom', f)?.select(); return; }
      if (quoi === 'annuler') { ui.cxNouveauCompte = null; return rendre(); }
      if (quoi === 'renommer') { ui.cxRenommer = `${ia}:${id}`; ui.cxNouveauCompte = null; rendre(); $('#cx-cpt-renom', f)?.select(); return; }
      if (quoi === 'lien') {
        const lien = compteDe()?.lien;
        if (!lien) return note('Le lien n’est plus là : clique « Me connecter » pour en avoir un nouveau.', true);
        try { await navigator.clipboard.writeText(lien); note('Lien copié : ouvre-le dans une fenêtre privée (ou un autre profil de ton navigateur), connecte-toi avec ton autre compte, puis reviens ici.'); } catch { note('Le presse-papiers ne répond pas : connecte-toi dans la page qui s’est ouverte.', true); }
        return;
      }
      if (quoi === 'retirer' && !confirm(`Retirer le compte « ${compteDe()?.nom ?? ''} » ? Dérush le déconnecte et oublie son dossier. Ton compte lui-même n’est pas touché.`)) return;
      bc.disabled = true;
      try {
        const action = {creer: 'ajouter', 'renommer-ok': 'nommer'}[quoi] ?? quoi;
        const corps = quoi === 'creer' ? {nom: $('#cx-cpt-nom', f)?.value ?? ''} : quoi === 'renommer-ok' ? {id, nom: $('#cx-cpt-renom', f)?.value ?? ''} : {id};
        const r = await api('POST', `/api/comptes/${ia}/${action}`, corps);
        if (quoi === 'creer' || quoi === 'connecter') ui.cxSuivre = {quoi: ia, compte: r.compte?.id ?? id, debut: Date.now(), vu: Date.now(), jusqua: Date.now() + 15 * 60000};
        ui.cxNouveauCompte = null;
        ui.cxRenommer = null;
        if (r.comptes) d.comptes = {...(d.comptes ?? {}), [ia]: r.comptes};
        if (r.message) note(r.message, false, quoi === 'choisir');
      } catch (err) { note(err.message, true); }
      await relire(false);
      suivre();
      if (ui.claude) chargerClaude();
      return;
    }
    // le crédit API de Claude (dernier recours) : créer la clé (la console Anthropic), la coller, la vérifier, la retirer
    const ca = e.target.closest('[data-cx-ca]')?.dataset.cxCa;
    if (ca) {
      const poserCle = async (cle) => {
        const v = String(cle ?? '').trim();
        if (!v) { ui.cxCaChamp = true; rendre(); return note('Le presse-papiers est vide : copie d’abord ta clé dans la console Anthropic (ou colle-la dans le champ).', true); }
        try {
          const r = await api('POST', '/api/connexions/claude-api/coller', {cle: v});
          ui.cxCaChamp = false;
          note(r.claude_api?.ok ? 'Clé acceptée par Anthropic : ton crédit API est prêt, en dernier recours.' : `Clé rangée, mais Anthropic la refuse : ${r.claude_api?.erreur ?? ''}`, !r.claude_api?.ok, !!r.claude_api?.ok);
        } catch (err) { note(err.message, true); }
      };
      // le crédit de départ (ce que la console affiche) : noté, changé, ou la console ouverte pour le lire
      if (ca === 'changer-depart' || ca === 'garder-depart') { ui.cxCaDepart = ca === 'changer-depart'; rendre(); if (ui.cxCaDepart) $('#cx-ca-depart', f)?.select(); return; }
      try {
        if (ca === 'console') return void await api('POST', '/api/lien', {url: 'https://console.anthropic.com/settings/billing'});
        if (ca === 'depart') {
          const r = await api('POST', '/api/connexions/claude-api/depart', {usd: $('#cx-ca-depart', f)?.value ?? ''});
          ui.cxCaDepart = false;
          note(r.claude_api?.depart_usd != null ? `Noté : ${prixUsd(r.claude_api.depart_usd)}. Dérush en retirera ce qu’il dépense avec ton crédit API.` : 'Plus de crédit noté.');
        } else if (ca === 'creer') await api('POST', '/api/lien', {url: 'https://console.anthropic.com/settings/keys'});
        else if (ca === 'coller') {
          let v = '';
          try { v = await (NATIF ? demanderNatif('coller') : navigator.clipboard.readText()); } catch { ui.cxCaChamp = true; rendre(); return note('Le presse-papiers ne se lit pas ici : colle ta clé dans le champ.', true); }
          await poserCle(v);
        } else if (ca === 'enregistrer') await poserCle($('#cx-ca-cle', f)?.value);
        else {
          const r = await api('POST', `/api/connexions/claude-api/${ca}`);
          note(ca === 'retirer' ? 'Clé de l’API Claude retirée de cet ordinateur.' : r.claude_api?.ok ? 'Clé acceptée par Anthropic.' : `Anthropic refuse ta clé : ${r.claude_api?.erreur ?? ''}`, ca !== 'retirer' && !r.claude_api?.ok);
        }
      } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // relire le quota d'une IA (Codex : rien n'est consommé ; Claude : une toute petite demande)
    const bq = e.target.closest('[data-cx-quota]');
    if (bq) {
      bq.disabled = true;
      bq.textContent = 'Lecture…';
      try { const r = await api('POST', '/api/connexions/quotas/verifier', {moteur: bq.dataset.cxQuota, ...(bq.dataset.compte ? {compte: bq.dataset.compte} : {})}); note(r.message ?? 'Quotas relus.'); } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // le Mode Hollywood : la voie d'abord (le compte Google ou la clé)
    const voie = e.target.closest('[data-cx-hw-voie]')?.dataset.cxHwVoie;
    if (voie) {
      try { const r = await api('POST', '/api/connexions/hollywood/voie', {voie}); note(`Gemini regarde d’abord par ${voie === 'cle' ? 'ta clé' : 'ton compte Google'} : ${r.hollywood?.nom_oeil ?? 'Gemini'}.`); } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // créer sa clé (la page de Google AI Studio), la coller (presse-papiers, ou le champ), la vérifier, la retirer
    const hw = e.target.closest('[data-cx-hw]')?.dataset.cxHw;
    if (hw) {
      const poser = async (cle) => {
        const v = String(cle ?? '').trim();
        if (!v) { ui.cxHwChamp = true; rendre(); return note('Le presse-papiers est vide : copie d’abord ta clé dans Google AI Studio (ou colle-la dans le champ).', true); }
        try {
          const r = await api('POST', '/api/connexions/hollywood/coller', {cle: v});
          ui.cxHwChamp = false;
          note(r.hollywood?.ok ? `Clé acceptée par Google : Mode Hollywood prêt, avec ${r.hollywood.nom ?? r.hollywood.modele}.` : `Clé rangée, mais Google la refuse : ${r.hollywood?.pourquoi ?? ''}`, !r.hollywood?.ok, !!r.hollywood?.ok);
        } catch (err) { note(err.message, true); }
      };
      try {
        if (hw === 'creer') await api('POST', '/api/lien', {url: 'https://aistudio.google.com/apikey'});
        else if (hw === 'coller') {
          let v = '';
          try { v = await (NATIF ? demanderNatif('coller') : navigator.clipboard.readText()); } catch { ui.cxHwChamp = true; rendre(); return note('Le presse-papiers ne se lit pas ici : colle ta clé dans le champ.', true); }
          await poser(v);
        } else if (hw === 'enregistrer') await poser($('#cx-hw-cle', f)?.value);
        else if (hw === 'verifier' || hw === 'retirer') {
          const r = await api('POST', `/api/connexions/hollywood/${hw}`);
          const cmd = r.hollywood?.commande?.prete ? ` Ta commande : ${r.hollywood.commande.nom}.` : '';
          note(hw === 'retirer' ? `Clé Gemini retirée de cet ordinateur.${cmd ? ' Gemini regarde maintenant par ton compte Google.' : ''}` : r.hollywood?.ok ? `Clé acceptée : ${r.hollywood.nom ?? r.hollywood.modele}.${cmd}` : `Google refuse ta clé : ${r.hollywood?.pourquoi ?? ''}${cmd}`, hw === 'verifier' && !r.hollywood?.ok);
        }
      } catch (err) { note(err.message, true); }
      await relire(false);
      if (ui.claude) chargerClaude();
      return;
    }
    // la porte des IA : brancher, débrancher, copier la configuration pour une autre app
    const pa = e.target.closest('[data-porte-app]');
    if (pa) {
      const app = pa.dataset.app;
      pa.disabled = true;
      try {
        const r = await api('POST', `/api/connexions/porte/${pa.dataset.porteApp}`, {app});
        if (r.attente) ui.porteAttente = app;
        note(r.message);
        d.porte = {...(d.porte ?? {}), apps: r.apps};
        rendre();
        // l'app Claude : la carte suit l'installation de l'extension (la personne clique « Installer » dans Claude)
        if (r.attente) {
          const fin = Date.now() + 3 * 60000;
          const voir = async () => {
            if (!feuilleOuverte() || !f.isConnected || Date.now() > fin) { ui.porteAttente = null; return; }
            await relire(false, false);
            if (d.porte?.apps?.[app]?.branchee) { ui.porteAttente = null; note('L’extension Dérush est installée dans Claude.'); rendre(); return; }
            setTimeout(voir, 2000);
          };
          setTimeout(voir, 2000);
        }
      } catch (err) { note(err.message, true); rendre(); }
      return;
    }
    if (e.target.closest('[data-porte-copier]')) {
      const profils = d.porte?.profils ?? [{nom: 'Client MCP', fichier: 'Réglages MCP', texte: d.porte?.autres ?? ''}];
      // (16.3) la liste d'outils courte : la même configuration, avec « --profil essentiel » (`court` de chaque profil)
      const aCourt = profils.some((x) => x.court);
      const f = feuille(`<h3>Brancher un agent à Dérush</h3><label class="champ"><span>Application sur cet ordinateur</span><select data-client>${profils.map((x, i) => `<option value="${i}">${esc(x.nom)}</option>`).join('')}</select></label>
        ${aCourt ? `<label class="rangee porte-court"><input type="checkbox" data-court${prefs.lire('porte.liste_courte', '') === '1' ? ' checked' : ''}> <span><b>Liste d’outils courte</b><small>Une trentaine d’outils au lieu de cent soixante : pour un agent autonome, qui relit toute la liste à chaque passage. Les autres outils restent appelables.</small></span></label>` : ''}
        <p data-fichier></p><div data-champs></div><pre class="selectionnable porte-config" data-exemple></pre><p class="dim" data-aide></p>
        <div class="pied"><button class="btn" data-retour>Retour</button><button class="btn principal" data-copier>Copier la configuration</button></div>`);
      const select = f.querySelector('[data-client]');
      const caseCourt = f.querySelector('[data-court]');
      /** Ce qui se copie pour l'app choisie : tous les outils, ou la liste courte quand la case est cochée. */
      const choisi = () => { const p = profils[Number(select.value)]; return caseCourt?.checked && p.court ? {...p, ...p.court} : p; };
      const montrer = () => {
        const p=choisi();
        f.querySelector('[data-fichier]').textContent=p.fichier;
        const exemple=f.querySelector('[data-exemple]');exemple.textContent=p.texte;exemple.hidden=!!p.champs;
        f.querySelector('[data-aide]').textContent=p.aide ?? 'Ajoute l’entrée Dérush à ta configuration, puis demande à ton agent de lire le guide Dérush.';
        const champs=f.querySelector('[data-champs]');
        champs.innerHTML=(p.champs ?? []).map((ch,i)=>'<label class="champ"><span>'+esc(ch.nom)+'</span><span class="rangee"><input readonly value="'+esc(ch.valeur)+'"><button class="btn petit" type="button" data-copier-champ="'+i+'">Copier</button></span></label>').join('');
        champs.onclick=async(e)=>{
          const b=e.target.closest('button[data-copier-champ]');if(!b)return;
          try{await navigator.clipboard.writeText(p.champs[Number(b.dataset.copierChamp)].valeur);note('Champ copié.');}
          catch{b.parentElement.querySelector('input').select();note('Champ sélectionné. Utilise Copier.');}
        };
        f.querySelector('[data-copier]').hidden=!!p.champs;
      };
      select.onchange = montrer;
      if (caseCourt) caseCourt.onchange = () => { prefs.ecrire('porte.liste_courte', caseCourt.checked ? '1' : ''); montrer(); };
      montrer();
      f.querySelector('[data-retour]').onclick = () => feuilleConnexions();
      f.querySelector('[data-copier]').onclick = async () => {
        try { await navigator.clipboard.writeText(choisi().texte); note('Configuration copiée.'); }
        catch { const r = document.createRange(); r.selectNodeContents(f.querySelector('[data-exemple]')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); note('Configuration sélectionnée. Utilise Copier.'); }
      };
      return;
    }
    const b = e.target.closest('[data-cx]');
    if (!b) return;
    const action = b.dataset.cx;
    const corps = {};
    if (action === 'ia/choisir') { if (b.dataset.moteur) corps.moteur = b.dataset.moteur; if (b.dataset.qualite) corps.qualite = b.dataset.qualite; if (b.dataset.modele !== undefined) { corps.modele = b.dataset.modele || null; corps.moteur_modele = b.dataset.moteurModele ?? 'claude'; } if (b.dataset.vitesse !== undefined) corps.vitesse = b.dataset.vitesse || null; }
    b.disabled = true;
    try {
      const resultat = await api('POST', `/api/connexions/${action}`, corps);
      if (/^(claude|codex|gemini)\/connecter$/.test(action)) ui.cxSuivre = {quoi: action.split('/')[0], debut: Date.now(), vu: Date.now(), jusqua: Date.now() + 15 * 60000};
      if (action === 'maj/installer' || action === 'maj/redemarrer') {
        if (resultat.redemarrer ?? resultat.change) { voileMaj(); return; }
        note('Dérush est déjà à jour.');
      } else if (/\/(installer|connecter|brancher)$/.test(action)) { note(action === 'gemini/connecter' ? 'Une fenêtre de terminal s’ouvre : connecte-toi avec ton compte Google, puis reviens ici.' : /connecter|brancher/.test(action) ? 'Une page s’ouvre dans ton navigateur : connecte-toi, puis reviens ici.' : 'Installation lancée : ça prend une à deux minutes.'); }
      if (action === 'earshot/installer') note('Earshot s’installe : 2,5 Go, compte une dizaine de minutes. Tu peux continuer à travailler.');
      if (/^(rife|realesrgan)\/installer$/.test(action)) note('Téléchargement depuis la page officielle, puis un essai sur ta carte graphique : quelques secondes.');
    } catch (err) { note(err.message, true); }
    // rien à revérifier de force : l'action vient d'être prise par le serveur, le suivi fait le reste
    await relire();
    suivre();
  });
}

/** « Qui monte ? » : Claude, Codex ou Gemini, et le niveau de soin. */
/**
 * Le sélecteur s'ouvre : Dérush revérifie en fond les modèles de chaque IA (s'ils ont plus d'une heure) ; la fenêtre
 * se redessine une fois que la nouvelle liste est là (un nouveau modèle de ChatGPT, de Gemini…).
 */
function rafraichirModelesIA() {
  if (Date.now() - (ui.modelesIaVus ?? 0) < 60000) return;
  ui.modelesIaVus = Date.now();
  const lecture = ui.modelesIaVus, compte = compteChatgpt(ui.claude);
  const prendre = async () => {
    if (lecture !== ui.modelesIaVus || !ui.claude || compteChatgpt(ui.claude) !== compte) return;
    const r = await api('GET', '/api/ia/modeles').catch(() => null);
    if (!r?.modeles_ia || !ui.claude || lecture !== ui.modelesIaVus || compteChatgpt(ui.claude) !== compte) return;
    const avant = JSON.stringify(ui.claude.modeles_ia ?? null);
    ui.claude.modeles_ia = r.modeles_ia;
    const modeleChange = 'modele_codex' in r && r.modele_codex !== modeleIA('codex');
    if (modeleChange && ui.claude.ia?.modeles) {
      ui.claude.ia.modeles.codex = r.modele_codex;
      ui.persistant = null;
    }
    if (modeleChange || JSON.stringify(r.modeles_ia) !== avant) {
      rendreClaude();
      if ($('.feuille .ia-cartes')) feuilleChoixIA();
    }
  };
  prendre();
  setTimeout(prendre, 9000); // la vérification de fond (Codex, Gemini) a eu le temps de finir
}
function feuilleChoixIA() {
  const c = ui.claude;
  if (!c) return feuilleConnexions();
  const avant = feuilleOuverte() && $('#feuille.choix-monteur');
  const position = avant?.scrollTop ?? 0;
  const actif = avant && document.activeElement.closest('button');
  const attribut = actif && [...actif.attributes].find(a => a.name.startsWith('data-'));
  rafraichirModelesIA();
  const carte = (m) => {
    const x = c[m] ?? {};
    const choisi = moteurIA() === m;
    // en Mode Hollywood, l'IA choisie à bout de forfait : qui monte à sa place, et le crédit API qu'on peut choisir à l'envoi
    const eq = choisi && c.hollywood?.ok && c.hollywood?.actif && c.equipe?.monteur?.ia === m && c.equipe.monteur.a_bout ? c.equipe.monteur : null;
    const hollywood = eq ? `<small class="attention">${esc(eq.remplace_par ? `Mode Hollywood : ${nomIA(eq.remplace_par)} monte à sa place${eq.api_possible ? `, ou ${nomIA(m)} avec ton crédit API, au choix à l’envoi` : ''}.` : `Mode Hollywood : aucune autre IA ne peut monter à sa place${eq.api_possible ? ` ; ton crédit API, au choix à l’envoi` : ''}.`)}</small>` : '';
    return `<button class="ia-carte${choisi ? ' choisie' : ''}${x.ok ? '' : ' pas-prete'}" data-moteur="${m}">${logo(m, 44)}<span><b>${m === 'codex' ? 'ChatGPT · Codex' : nomIA(m)}</b><small>${esc(c.ia?.noms?.[m]?.compte ?? '')}</small><small class="${x.ok ? 'ok' : 'attention'}">${esc(x.ok ? 'Prête' : x.pourquoi ?? '')}</small>${x.ok ? blocQuota(c.quotas?.[m], m) : ''}${hollywood}</span>${choisi ? `<i class="coche">${ic('coche')}</i>` : ''}</button>`;
  };
  const f = feuille(`<h3>Qui monte ta vidéo ?</h3><p class="sous-titre">Choisis ton assistant et son niveau de soin. Codex utilise ton compte ChatGPT.</p>
    <div class="ia-cartes trois">${carte('claude')}${carte('codex')}${carte('gemini')}</div>
    <div class="cx-qualite"><span>Qualité</span><div class="segmente">${Object.entries(c.qualites ?? {}).map(([k, q]) => `<button data-qualite="${esc(k)}"${k === qualiteIA() ? ' class="actif"' : ''}>${esc(q.nom)}</button>`).join('')}</div><small id="aide-qualite">${esc((modeProjet()==='longue'?AIDE_LONGUE[qualiteIA()]:c.qualites?.[qualiteIA()]?.aide) ?? '')}</small></div>
    ${c[moteurIA()]?.ok ? rangeeModele(moteurIA(), c.modeles_ia?.[moteurIA()], modeleIA()) : ''}
    ${entendMontage() ? `<p class="capacite-audio">${ic('oreille')}<span><b>${esc(nomModeleIA())} peut regarder et écouter.</b> Il peut vérifier les paroles, le mixage et les transitions sur le rendu.</span></p>` : ''}
    ${moteurIA() === 'codex' && c.codex?.ok ? rangeeVitesse(c.modeles_ia?.codex, modeleIA('codex'), c.ia?.vitesse_codex) : ''}
    ${moteurIA() === 'codex' && c.codex?.ok || modeProjet()==='longue' && !modelePersistant() ? rangeePersistant() : modeProjet()==='longue' ? '<p class="sous-titre">Le mode persistant est proposé dans ChatGPT avec un modèle compatible. Ce monteur peut avancer par chapitres sans minuterie.</p>' : ''}
    <div class="pied"><button class="btn" data-connexions>${ic('prise')}Connexions</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`);
  f.classList.add('choix-monteur');
  for (const b of $$('.segmente button, .ia-carte', f)) b.setAttribute('aria-pressed', String(b.matches('.actif, .choisie')));
  if (avant) {
    f.classList.add('actualisee');
    f.scrollTop = position;
    if (attribut) $$('button', f).find(b => b.getAttribute(attribut.name) === attribut.value)?.focus({preventScroll: true});
  }
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    if (e.target.closest('[data-connexions]')) return feuilleConnexions();
    const m = e.target.closest('[data-moteur]')?.dataset.moteur;
    const q = e.target.closest('[data-qualite]')?.dataset.qualite;
    const mo = e.target.closest('[data-modele]')?.dataset.modele;
    const pour = e.target.closest('[data-modele]')?.dataset.moteurModele;
    const vi = e.target.closest('[data-vitesse]')?.dataset.vitesse;
    // le mode persistant : gardé par la fenêtre pour la prochaine demande, rien n'est écrit dans les réglages
    const pe = e.target.closest('[data-persistant]')?.dataset.persistant;
    if (pe !== undefined) {
      ui.persistant = Number(pe) || null;
      note(ui.persistant ? `Mode persistant pour ta prochaine demande : ${dureePersistant(ui.persistant)} au plus.` : 'Mode persistant retiré.');
      rendreClaude();
      if (f.isConnected && feuilleOuverte()) feuilleChoixIA();
      return;
    }
    if (m && !c[m]?.ok) return feuilleConnexions();
    if (!m && !q && mo === undefined && vi === undefined) return;
    try {
      if (vi !== undefined) {
        await api('POST', '/api/connexions/ia/choisir', {vitesse: vi || null});
        await chargerClaude();
        note(vi ? `Codex travaille en vitesse ${nomVitesse(vitesseIA('codex')).toLowerCase()} : ${aideVitesse(vitesseIA('codex'))}.` : 'Codex travaille à sa vitesse normale.');
        if (f.isConnected && feuilleOuverte()) feuilleChoixIA();
        return;
      }
      await api('POST', '/api/connexions/ia/choisir', m ? {moteur: m} : q ? {qualite: q} : {modele: mo || null, moteur_modele: pour});
      if ((m && m !== moteurIA()) || (mo !== undefined && mo !== (modeleIA(pour) ?? ''))) ui.persistant = null;
      await chargerClaude();
      if (m) note(`${nomIA(m)} monte tes prochaines vidéos.`);
      if (mo !== undefined && !m && !q) note(mo ? `${(c.modeles_ia?.[pour] ?? []).find((x) => x.id === mo)?.nom ?? 'Ce modèle'} monte tes prochaines vidéos.` : `${nomIA(pour)} choisit son modèle selon le niveau.`);
      if (f.isConnected && feuilleOuverte()) feuilleChoixIA();
    } catch (err) { note(err.message, true); }
  });
}

/** Publier une vidéo livrée : les réseaux, la visibilité, un mot pour l'IA. L'IA écrit les textes et publie avec Treg. */
function feuillePublier(nom) {
  const c = ui.claude;
  const projet_attendu = ui.cleProjet;
  let classique = false;
  const x = c?.versions.flatMap((v) => v.videos).find((y) => y.nom === nom);
  if (!x) return;
  const choix = new Set(prefs.lire('publier.reseaux', ['tiktok', 'youtube']).filter((k) => RESEAUX_UI[k]));
  let visibilite = prefs.lire('publier.visibilite', 'unlisted');
  const treg = c.treg ?? {};
  const qui = nomIA();
  const infos = [x.duree ? dureeLisible(x.duree) : null, x.largeur ? ratioDe(x.largeur, x.hauteur) : null].filter(Boolean).join(' · ');
  const f = feuille(`<h3>Publier</h3><p class="sous-titre">Pour Instagram, choisis un essai ou un Reel classique. Tu peux fixer une date dans Dérush. Pour les réseaux cochés, ${qui} peut aussi préparer le texte et publier avec Treg sur ta demande.</p>
    <div class="pub-video">${vignetteVideo(x, 56)}<div><b>${esc(x.titre ?? 'Ta vidéo')}</b><small>${esc(infos)}</small></div></div>
    <div class="pub-reseaux">${Object.entries(RESEAUX_UI).map(([k, n]) => `<button class="pub-reseau${choix.has(k) ? ' actif' : ''}" data-reseau="${k}">${logo(k, 32)}<span><b>${n}</b><small>${esc(c.reseaux?.[k]?.aide ?? '')}</small></span><i class="coche">${ic('coche')}</i></button>`).join('')}</div>
    <div class="re-mode" id="pub-ig"><p></p><button class="btn petit" data-mode-reel></button>
      <button class="btn" data-dater-reel>${ic('horloge')}Choisir une date sur Instagram</button>
      <button class="btn principal" data-essai>Préparer l’essai</button></div>
    <div class="cx-qualite${choix.has('youtube') ? '' : ' cache'}" id="pub-visi"><span>Sur YouTube</span><div class="segmente">${[['unlisted', 'Non répertoriée'], ['public', 'Publique'], ['private', 'Privée']].map(([k, n]) => `<button data-visi="${k}"${k === visibilite ? ' class="actif"' : ''}>${n}</button>`).join('')}</div></div>
    <label class="champ"><span>Un mot pour ${qui} (facultatif)</span><textarea id="pub-consigne" rows="2" placeholder="Le ton, un appel à l’action, des hashtags à mettre, une mention…"></textarea></label>
    ${treg.pret && !treg.youtube ? `<p class="pub-treg attention" id="pub-yt-cle">${ic('attention')}<span>YouTube a besoin de ta clé Treg : le connecteur de ton compte Claude ne lui suffit pas.</span><button class="btn petit" data-guide-treg>Ajouter ma clé</button></p>` : ''}
    ${treg.pret ? `<p class="pub-treg ok">${ic('coche')}<span>Treg est relié. Rien ne part sans ce clic.</span></p>` : `<p class="pub-treg attention">${ic('attention')}<span>Treg n’est pas encore relié : ${qui} écrira tes textes, mais ne pourra pas publier.</span><button class="btn petit" data-connexions>Relier Treg</button></p>`}
    <div class="pied"><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-go${!iaPrete() || c.en_cours ? ' disabled' : ''}>${ic('publier')}Publier avec ${qui}</button></div>`);
  const maj = () => {
    $$('.pub-reseau', f).forEach((b) => b.classList.toggle('actif', choix.has(b.dataset.reseau)));
    const essai=choix.has('instagram')&&!classique;
    $('#pub-visi', f).classList.toggle('cache', essai || !choix.has('youtube'));
    $$('.pub-treg',f).forEach(b=>b.classList.toggle('cache',essai || (b.id==='pub-yt-cle' && !choix.has('youtube'))));
    $('#pub-consigne',f).closest('label').classList.toggle('cache',essai);
    $('#pub-ig',f).classList.toggle('cache',!choix.has('instagram'));
    $('#pub-ig p',f).textContent=classique?'Reel classique avec les réseaux cochés.':'Reel d’essai conseillé. Tu relis la légende à l’étape suivante. Les autres réseaux restent en attente.';
    $('[data-mode-reel]',f).textContent=classique?'Revenir à l’essai':'Choisir le Reel classique';
    $('[data-essai]',f).classList.toggle('cache',classique);
    $('[data-go]',f).classList.toggle('cache',choix.has('instagram')&&!classique);
    $('[data-go]', f).disabled = !choix.size || !iaPrete() || !!c.en_cours || (choix.has('instagram') && !classique);
  };
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fermer]')) return fermerFeuille();
    if (e.target.closest('[data-connexions]')) return feuilleConnexions();
    if (e.target.closest('[data-guide-treg]')) return PUB.guideTreg(() => chargerClaude(true));
    const r = e.target.closest('[data-reseau]')?.dataset.reseau;
    if (r) { classique=false; if (choix.has(r)) choix.delete(r); else choix.add(r); prefs.ecrire('publier.reseaux', [...choix]); return maj(); }
    if (e.target.closest('[data-mode-reel]')) { classique=!classique;return maj(); }
    if (e.target.closest('[data-essai],[data-dater-reel]')) {
      try {
        const dater=!!e.target.closest('[data-dater-reel]'),mode=classique?'classique':'essai';
        const liste=await api('GET','/api/publication/videos');
        const livraison=liste.videos.find(v=>v.nom===nom);
        if(!livraison || liste.projet_attendu!==projet_attendu || !f.isConnected || !feuilleOuverte() ||
          !choix.has('instagram')||classique!==(mode==='classique'))throw Error('Rouvre la vidéo avant de préparer ce Reel.');
        fermerFeuille();
        if(dater)return ouvrirCalendrier({video:nom,revision:livraison.revision,projet_attendu},{composer:true,mode});
        return ouvrirReels({video:nom,revision:livraison.revision,projet_attendu},'diffusion');
      } catch(err) { return note(err.message,true); }
    }
    const v = e.target.closest('[data-visi]')?.dataset.visi;
    if (v) { visibilite = v; prefs.ecrire('publier.visibilite', v); $$('[data-visi]', f).forEach((b) => b.classList.toggle('actif', b.dataset.visi === v)); return; }
    const go = e.target.closest('[data-go]');
    if (go) {
      // un double clic n'envoie qu'une demande (sinon deux IA, et deux publications)
      if (go.disabled || envoiDemande) return;
      go.disabled = true;
      envoiDemande = true;
      try {
        await api('POST', '/api/claude/demander', {projet_attendu,moteur: moteurIA(), qualite: qualiteIA(), publier: {video: nom, reseaux: [...choix], visibilite,...(choix.has('instagram')&&classique?{mode_instagram:'classique'}:{}),consigne: $('#pub-consigne', f).value.trim()}});
        fermerFeuille();
        montrerClaude();
        note(`${qui} prépare la publication : suis-la dans la colonne de droite.`);
        await chargerClaude();
      } catch (err) { note(err.message, true); go.disabled = false; } finally { finEnvoi(); }
    }
  });
}

// ——— le format de la vidéo, dans la timeline (et « Auto » : comme la première vidéo) ———
function rendreFormatTl() {
  const box = $('#format-tl');
  if (!box || !P) return;
  const auto = !!P.sortie.auto;
  box.innerHTML = Object.entries(FORMATS).map(([k, f]) => {
    const h = 12;
    const w = Math.round((h * f.largeur) / f.hauteur);
    return `<button class="fmt${P.sortie.preset === k && !auto ? ' actif' : P.sortie.preset === k ? ' actif auto' : ''}" data-format-tl="${k}" title="${esc(f.nom)}"><i style="width:${Math.min(w, 20)}px;height:${w > 20 ? Math.round((20 * f.hauteur) / f.largeur) : h}px"></i><span>${f.ratio}</span></button>`;
  }).join('') + `<button class="fmt auto${auto ? ' actif' : ''}" data-format-tl="auto" title="Le format de ta première vidéo">Auto</button>`;
  $('#b-st')?.classList.toggle('actif', styleDuProjet().sous_titres.style !== 'aucun');
}
/** « Auto » : le format le plus proche de la première vidéo du projet. */
function appliquerFormatAuto(dire = false) {
  if (!P?.sortie?.auto) return;
  const v = P.medias.find((m) => m.type === 'video' && m.largeur && m.hauteur) ?? P.medias.find((m) => m.type === 'image' && m.largeur && m.hauteur);
  if (!v) return rendreFormatTl();
  const k = formatProche(v.largeur, v.hauteur); // largeur et hauteur tiennent déjà compte d'une vidéo tournée (téléphone)
  if (k !== P.sortie.preset) {
    Object.assign(P.sortie, {preset: k, largeur: FORMATS[k].largeur, hauteur: FORMATS[k].hauteur});
    apresFormat();
    sauver();
    dire = true;
  }
  if (dire) note(`Format ${FORMATS[k].ratio}, comme ta vidéo. Il se change d’un clic, dans la barre de la timeline.`);
  rendreFormatTl();
}
$('#format-tl').addEventListener('click', (e) => {
  const k = e.target.closest('[data-format-tl]')?.dataset.formatTl;
  if (!k || !P) return;
  if (k === 'auto') {
    P.sortie.auto = true;
    sauver();
    appliquerFormatAuto(true);
  } else {
    Object.assign(P.sortie, {preset: k, largeur: FORMATS[k].largeur, hauteur: FORMATS[k].hauteur, auto: false});
    apresFormat();
    sauver();
    note(`Format ${FORMATS[k].ratio}. Tes plans s’adaptent : le recadrage suit les visages.`);
  }
  rendreFormatTl();
});
/** Les sous-titres sur tout le film, d'un clic (leur style se règle dans Habiller). */
function basculerSousTitres() {
  if (!P) return;
  const actuel = styleDuProjet().sous_titres.style;
  if (actuel !== 'aucun') {
    prefs.ecrire('soustitres.precedent', actuel);
    modifierStyle((s) => { s.sous_titres.style = 'aucun'; }, 'st');
    note('Sous-titres retirés.');
  } else {
    const duLook = LOOKS[styleDuProjet().look]?.style.sous_titres.style;
    const st = prefs.lire('soustitres.precedent', duLook && duLook !== 'aucun' ? duLook : 'karaoke');
    modifierStyle((s) => { s.sous_titres.style = STYLES_SOUS_TITRES[st] && st !== 'aucun' ? st : 'karaoke'; }, 'st');
    const sansTexte = P.medias.filter((m) => m.audio && !m.transcription).length;
    note(sansTexte ? 'Sous-titres mis. Ils s’affichent dès que le texte des rushes est écrit (panneau Texte).' : 'Sous-titres mis. Leur style se règle dans Habiller.');
  }
  rendreFormatTl();
}

// =====================================================================
// Le lecteur : « Mon montage », « En direct » (le rendu de l'IA, image par image) ou « Vidéo de l'IA »
// =====================================================================
function majVueSwitch() {
  const c = ui.claude;
  const direct = !!c?.en_cours;
  const videos = !!c?.versions.length;
  $('#vue-switch').classList.toggle('cache', !direct && !videos);
  $('#vue-switch [data-vue="direct"]').classList.toggle('cache', !direct);
  $('#vue-switch [data-vue="claude"]').classList.toggle('cache', !videos);
  $$('#vue-switch button').forEach((b) => b.classList.toggle('actif', b.dataset.vue === ui.vue));
}
function montrerVue(vue, n = null, k = null, lecture = false) {
  const c = ui.claude;
  const versions = c?.versions ?? [];
  if (vue === 'claude' && !versions.length) vue = 'montage';
  if (vue === 'direct' && !c?.en_cours) vue = versions.length ? 'claude' : 'montage';
  const vc = $('#v-claude');
  ui.vue = vue;
  $('#visionneuse').classList.toggle('vue-claude', vue !== 'montage');
  $('#direct').classList.toggle('cache', vue !== 'direct');
  if (vue !== 'montage') {
    arreterLecture();
    if (ui.mode !== 'montage') definirMode('montage');
    $('#vide').classList.add('cache');
  }
  if (vue === 'claude') {
    const v = versions.find((x) => x.n === n) ?? versions.find((x) => x.n === ui.versionVue) ?? versions.at(-1);
    const kk = Math.min(v.videos.length - 1, Math.max(0, k ?? (v.n === ui.versionVue ? ui.videoVue ?? 0 : 0)));
    const x = v.videos[kk];
    ui.versionVue = v.n;
    ui.videoVue = kk;
    if (vc.dataset.nom !== x.nom) { vc.dataset.nom = x.nom; vc.src = urlVideo(x.nom); }
    vc.classList.remove('cache');
    $('#vis-titre').innerHTML = `<b>Vidéo de ${nomIA(v.moteur ?? 'claude')}</b> <span class="dim">· version ${v.n}${v.videos.length > 1 ? ` · ${esc(x.titre ?? `vidéo ${kk + 1}`)}` : ''}${x.duree ? ` · ${dureeLisible(x.duree)}` : ''}</span>${v.videos.length > 1 ? `<span class="vis-videos">${v.videos.map((y, i) => `<button data-video="${i}"${i === kk ? ' class="actif"' : ''} title="${esc(y.titre ?? `Vidéo ${i + 1}`)}">${i + 1}</button>`).join('')}</span>` : ''}`;
    if (lecture) vc.play().catch(() => {});
  } else {
    vc.pause();
    vc.classList.add('cache');
    if (vue === 'direct') { $('#vis-titre').innerHTML = '<b class="titre-direct"><i class="point-direct"></i>En direct</b> <span class="dim">· le travail de ton IA, au moment où elle le fait</span>'; majDirect(); } else majVue();
  }
  majVueSwitch();
  majTete();
  rendreClaude();
  rendreClaudePiste();
}
$('#vue-switch').addEventListener('click', (e) => { const b = e.target.closest('[data-vue]'); if (b) montrerVue(b.dataset.vue); });
$('#vis-titre').addEventListener('click', (e) => { const b = e.target.closest('[data-video]'); if (b && ui.vue === 'claude') montrerVue('claude', ui.versionVue, Number(b.dataset.video), true); });
// la première image d'une vidéo est souvent noire : on montre un instant un peu plus loin
$('#v-claude').addEventListener('loadedmetadata', (e) => { const v = e.target; if (v.paused && v.currentTime === 0) v.currentTime = Math.min(0.6, v.duration / 4); rendreClaudePiste(); });
$('#v-claude').addEventListener('error', () => { if (ui.vue === 'claude') note('Cette vidéo est introuvable : elle a peut-être été déplacée.', true); });
$('#v-claude').addEventListener('timeupdate', () => { if (ui.vue === 'claude') majTete(); });
// une vidéo de Claude se termine : on passe à la suivante s'il en a livré plusieurs
$('#v-claude').addEventListener('ended', () => {
  const v = ui.claude?.versions.find((x) => x.n === ui.versionVue);
  if (ui.vue === 'claude' && v && (ui.videoVue ?? 0) < v.videos.length - 1) montrerVue('claude', v.n, ui.videoVue + 1, true);
});

/** « En direct » : la dernière image du rendu de Claude, ou l'image qu'il regarde. Les images arrivées entre deux nouvelles s'enchaînent. */
const DIRECT = {file: [], rendu: null, derniere: -1, minuterie: null};
function montrerImageDirect(src) {
  const img = $('#direct-img');
  if (img.dataset.src === src) return;
  img.dataset.src = src;
  const pre = new Image();
  pre.onload = () => { if (img.dataset.src === src) { img.src = src; img.classList.remove('cache'); $('#direct-attente').classList.add('cache'); } };
  pre.src = src;
}
function tourDirect() {
  DIRECT.minuterie = null;
  if (!DIRECT.file.length || ui.vue !== 'direct') return;
  // on garde le rythme du rendu : s'il prend de l'avance, on saute des images
  if (DIRECT.file.length > 10) DIRECT.file.splice(0, DIRECT.file.length - 6);
  montrerImageDirect(DIRECT.file.shift());
  DIRECT.minuterie = setTimeout(tourDirect, 180);
}
function majDirect() {
  const c = ui.claude;
  if (ui.vue !== 'direct' || !c?.en_cours) return;
  const e = c.en_cours;
  const r = dernierRendu(c);
  const vue = e.direct?.vues?.at(-1);
  const debut = Date.now() - e.depuis_s * 1000;
  // ce que Claude regarde passe devant un rendu déjà fini
  const regarde = vue && (!r || (!renduActif(r) && (!r.fin || debut + vue.t * 1000 > Date.parse(r.fin))));
  const info = $('#direct-info');
  const jauge = $('#direct-jauge');
  if (r && !regarde) {
    if (DIRECT.rendu !== r.id) { DIRECT.rendu = r.id; DIRECT.derniere = -1; DIRECT.file = []; }
    const nouvelles = r.images.filter((n) => n > DIRECT.derniere);
    if (nouvelles.length) {
      DIRECT.derniere = nouvelles.at(-1);
      DIRECT.file.push(...nouvelles.slice(-12).map((n) => urlDirect(r, n)));
      if (!DIRECT.minuterie) tourDirect();
    }
    const fps = r.fps || 30;
    const pct = r.total ? Math.min(100, Math.round((100 * (r.rendues ?? 0)) / r.total)) : 0;
    const quoi = r.etape === 'assemblage' || r.etape === 'preparation' ? 'Claude prépare le rendu' : r.etape === 'son' ? 'Mixage du son' : r.etape === 'fini' ? 'Rendu terminé' : r.etape === 'erreur' ? 'Le rendu a échoué : Claude corrige' : 'Rendu';
    info.innerHTML = `${esc(quoi)} · <b>${esc(r.titre ?? r.composition ?? '')}</b>${r.total ? ` · ${minSec((r.rendues ?? 0) / fps)} / ${minSec(r.total / fps)}` : ''}${renduActif(r) && r.etape === 'rendu' ? ` · ${pct} %` : ''}`;
    jauge.style.width = `${r.etape === 'fini' ? 100 : pct}%`;
    jauge.parentElement.classList.remove('cache');
    if (!r.images.length) { $('#direct-attente').classList.remove('cache'); $('#direct-img').classList.add('cache'); }
  } else if (vue) {
    montrerImageDirect(urlVue(vue.n));
    info.innerHTML = `${ic('oeil')} ${nomIA(ui.claude?.en_cours?.moteur)} regarde <b>${esc(vue.nom)}</b>`;
    jauge.parentElement.classList.add('cache');
  } else {
    info.textContent = etapeClaude(e.activite.at(-1));
    jauge.parentElement.classList.add('cache');
    $('#direct-attente').classList.remove('cache');
    $('#direct-img').classList.add('cache');
  }
}

/** La durée à laisser dans la timeline pour la piste de Claude. */
function dureeClaudeTl() {
  const c = ui.claude;
  if (!c) return 0;
  const r = c.en_cours ? dernierRendu(c) : null;
  if (r?.total) return r.total / (r.fps || 30);
  const v = c.versions.find((x) => x.n === ui.versionVue) ?? c.versions.at(-1);
  return v ? Math.max(0, ...v.videos.map((x) => x.duree || 0)) : 0;
}
/**
 * La piste de Claude, sous le montage : pendant un rendu, ses images s'y posent au fur et à mesure (en direct) ;
 * ensuite, la vidéo qu'il a livrée s'y affiche en bande d'images. Un clic la lit à cet endroit.
 */
function rendreClaudePiste() {
  rendreBlocsIA();
  const piste = $('#piste-claude');
  const c = ui.claude;
  const visible = !!P && !!c && (c.versions.length > 0 || !!c.en_cours);
  piste.classList.toggle('cache', !visible);
  const avant = $('#ecran-montage').classList.contains('avec-claude');
  $('#ecran-montage').classList.toggle('avec-claude', visible);
  if (avant !== visible) setTimeout(() => { majScene(); dessinerBande(); }, 30);
  if (!visible) { piste.dataset.cle = ''; return; }
  const r = c.en_cours ? dernierRendu(c) : null;
  const v = c.versions.find((x) => x.n === ui.versionVue) ?? c.versions.at(-1);
  const x = v?.videos[Math.min(ui.versionVue === v.n ? ui.videoVue ?? 0 : 0, v.videos.length - 1)];
  const cle = JSON.stringify([ui.pps, r?.id, r?.images.length, r?.etape, v?.n, x?.nom, ui.vue, !!c.en_cours]);
  if (piste.dataset.cle === cle) return;
  piste.dataset.cle = cle;
  // la timeline doit être assez longue pour la vidéo de Claude
  const besoin = (dureeClaudeTl() + 10) * ui.pps + 200;
  if (parseFloat($('#tl-interieur').style.width) < besoin) { $('#tl-interieur').style.width = `${besoin}px`; rendreRegle(besoin); }
  const H = 44; // la hauteur de la bande, comme dans style.css
  const nom = (t) => `<span class="piste-nom">${ic('etincelle', 'plein')}${t}</span>`;
  const tuiles = (duree, w, url) => {
    const largeur = duree * ui.pps;
    const pas = Math.max(w, largeur / 400);
    let html = '';
    for (let xx = 0; xx < largeur; xx += pas) {
      const u = url((xx + Math.min(pas, largeur - xx) / 2) / ui.pps);
      if (u) html += `<div style="left:${xx}px;width:${Math.min(pas, largeur - xx) + 0.5}px;${u}"></div>`;
    }
    return html;
  };
  if (r && (r.images.length || renduActif(r))) {
    const ratio = r.largeur && r.hauteur ? r.largeur / r.hauteur : P.sortie.largeur / P.sortie.hauteur;
    const w = Math.max(16, Math.round(H * ratio));
    const pasImg = r.pas_s || 0.5;
    const fps = r.fps || 30;
    const total = r.total ? r.total / fps : Math.max(seq.duree, 10);
    const dispo = new Set(r.images);
    const derniere = r.images.at(-1) ?? -1;
    const arrive = Math.min(total, (derniere + 1) * pasImg);
    const html = tuiles(arrive, w, (t) => {
      let n = Math.min(derniere, Math.floor(t / pasImg));
      while (n >= 0 && !dispo.has(n)) n--;
      return n >= 0 ? `background-image:url('${urlDirect(r, n)}')` : '';
    });
    const pct = r.total ? Math.min(100, Math.round((100 * (r.rendues ?? 0)) / r.total)) : 0;
    piste.innerHTML = `${nom(`${nomIA(ui.claude?.en_cours?.moteur)} · en direct`)}<div class="cl-bande direct${ui.vue === 'direct' ? ' vue' : ''}" style="width:${total * ui.pps}px" title="Le rendu de l’IA, au fur et à mesure : clique pour le voir en grand">${html}${renduActif(r) ? `<div class="cl-front" style="left:${arrive * ui.pps}px"></div>` : ''}<span class="cl-bande-titre"><i class="point-direct"></i>${esc(r.titre ?? '')}${renduActif(r) && r.etape === 'rendu' ? ` · ${pct} %` : r.etape === 'fini' ? ' · rendu' : ''}</span></div>`;
  } else if (x) {
    const s = x.vignettes;
    const duree = x.duree || s?.n * s?.pas || 10;
    const w = s ? Math.max(16, Math.round((H * s.l) / s.h)) : 28;
    const sprite = urlVideo(x.nom.replace(/\.mp4$/, '.vignettes.jpg'));
    const html = s ? tuiles(duree, w, (t) => {
      const k = Math.min(s.n - 1, Math.floor(t / s.pas));
      return `background-image:url('${sprite}');background-size:${s.n * w}px ${H}px;background-position:-${k * w}px 0`;
    }) : '';
    const plusieurs = v.videos.length > 1 ? ` · ${(ui.videoVue ?? 0) + 1}/${v.videos.length}` : '';
    piste.innerHTML = `${nom(`${nomIA(v.moteur ?? 'claude')} · v${v.n}${plusieurs}`)}<div class="cl-bande${ui.vue === 'claude' ? ' vue' : ''}" style="width:${duree * ui.pps}px" title="La vidéo de l’IA : clique pour la lire à cet endroit">${html}<span class="cl-bande-titre">${ic('lire', 'plein')}${esc(x.titre ?? `Version ${v.n}`)} · ${dureeLisible(duree)}</span></div>`;
  } else {
    piste.innerHTML = `${nom(nomIA(ui.claude?.en_cours?.moteur))}<div class="cl-bande attente" style="width:${Math.max(seq.duree, 12) * ui.pps}px"><span class="cl-bande-titre">${ill('bobine')}${nomIA(ui.claude?.en_cours?.moteur)} prépare le montage : son rendu s’affichera ici, en direct</span></div>`;
  }
}
// ——— La table de montage de l'IA : ce qu'elle pose sur la vidéo (plans, titres, effets, sons), en direct pendant son
// travail, puis à régler bloc par bloc. Elle l'écrit dans rendu/timeline.json (voir tableIA dans lib/claude.mjs). ———
const PISTES_IA = [['plan', 'Plans', 'film'], ['texte', 'Titres et textes', 'texte'], ['effet', 'Effets', 'etincelle'], ['son', 'Sons', 'onde']];
const pisteDe = (b) => (b.piste === 'sous-titres' ? 'texte' : b.piste);
const tempsFin = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
/** La table à montrer : celle du travail en cours (en direct), sinon celle de la version regardée. */
function tableIA() {
  const c = ui.claude;
  if (!c) return null;
  const direct = c.en_cours?.direct?.table;
  if (direct?.blocs?.length) return {...direct, direct: true};
  const v = c.versions.find((x) => x.n === ui.versionVue) ?? c.versions.at(-1);
  if (c.en_cours || !v?.table?.blocs?.length) return null;
  const k = ui.versionVue === v.n ? ui.videoVue ?? 0 : 0;
  const blocs = v.table.blocs.filter((b) => b.video == null || b.video === k);
  return blocs.length ? {...v.table, blocs, version: v.n, moteur: v.moteur} : null;
}
const blocIA = (id) => tableIA()?.blocs.find((b) => b.id === id) ?? null;
function rendreBlocsIA() {
  const piste = $('#piste-blocs');
  const t = P && ui.claude ? tableIA() : null;
  piste.classList.toggle('cache', !t);
  $('#ecran-montage').classList.toggle('avec-blocs', !!t);
  if (!t) { piste.dataset.cle = ''; piste.innerHTML = ''; return; }
  const rangees = PISTES_IA.map(([k, nom, icone]) => [k, nom, icone, t.blocs.filter((b) => pisteDe(b) === k)]).filter((r) => r[3].length);
  // La hauteur est celle de tout le film. Seuls les boutons de la portion
  // visible et de ses marges sont créés, comme les vignettes de la timeline.
  const vue=vueTl();
  const visible=b=>b.debut_s*ui.pps<vue.x1 && (b.debut_s+b.duree_s)*ui.pps+8>vue.x0;
  const cle = JSON.stringify([ui.pps, ui.blocIA, !!t.direct, t.version, t.blocs.length, t.blocs.filter(visible).map((b) => [b.id, b.piste, b.debut_s, b.duree_s, b.nom, b.detail]), ui.reglagesIA.map((r) => r.bloc)]);
  if (piste.dataset.cle === cle) return;
  piste.dataset.cle = cle;
  const regles = new Set(ui.reglagesIA.map((r) => r.bloc));
  // des blocs d'une même sorte qui se chevauchent (un titre et sa date, un fond sous deux transitions) se rangent sur
  // plusieurs lignes : aucun ne cache l'autre. Trois lignes au plus par sorte, huit en tout (la timeline garde sa place).
  const ranger = (blocs, max) => {
    const fins = [];
    const voie = new Map();
    for (const b of [...blocs].sort((x, y) => x.debut_s - y.debut_s || y.duree_s - x.duree_s)) {
      let k = fins.findIndex((f) => f <= b.debut_s + 0.02);
      if (k < 0) k = fins.length < max ? fins.length : fins.indexOf(Math.min(...fins));
      fins[k] = Math.max(fins[k] ?? 0, b.debut_s + b.duree_s);
      voie.set(b.id, k);
    }
    return {voie, lignes: Math.max(1, fins.length)};
  };
  let voies = [];
  for (let max = 3; max >= 1; max--) {
    voies = rangees.map((r) => ranger(r[3], max));
    if (voies.reduce((s, v) => s + v.lignes, 0) <= 8) break;
  }
  const hauts = [];
  let haut = 20;
  for (const v of voies) { hauts.push(haut); haut += v.lignes * 24; }
  piste.style.height = `${haut}px`;
  $('#ecran-montage').style.setProperty('--h-blocs', `${haut}px`);
  piste.innerHTML = `<span class="piste-nom">${ic('etincelle', 'plein')}${t.direct ? 'Ce que pose l’IA · en direct' : 'Ce qu’a posé l’IA · clique un bloc pour le régler'}</span>${rangees.map(([k, nom, icone, blocs], i) => `<div class="rangee-ia" style="top:${hauts[i]}px;height:${voies[i].lignes * 24 - 2}px" title="${nom}">${blocs.filter(visible).map((b) =>
    `<button class="bloc-ia b-${k}${b.id === ui.blocIA ? ' actif' : ''}${regles.has(b.id) ? ' regle' : ''}" data-bloc="${esc(b.id)}" style="left:${b.debut_s * ui.pps}px;width:${Math.max(8, b.duree_s * ui.pps - 1)}px;top:${1 + (voies[i].voie.get(b.id) ?? 0) * 24}px" title="${esc(`${b.nom} · ${tempsFin(b.debut_s)} → ${tempsFin(b.debut_s + b.duree_s)}${b.detail ? `\n${b.detail}` : ''}`)}">${ic(icone)}<span>${esc(b.nom)}</span></button>`).join('')}</div>`).join('')}`;
}
$('#piste-blocs').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-bloc]');
  if (e.button !== 0 || !el) return;
  e.stopPropagation();
  const b = blocIA(el.dataset.bloc);
  if (!b) return;
  if (ui.sel || ui.multi.size) selectionner(null);
  ui.blocIA = b.id;
  // la vidéo de l'IA se place au début du bloc
  const c = ui.claude;
  if (!c?.en_cours && c?.versions.length) {
    if (ui.vue !== 'claude') montrerVue('claude');
    const vc = $('#v-claude');
    vc.currentTime = Math.min(b.debut_s + 0.02, Number.isFinite(vc.duration) ? Math.max(0, vc.duration - 0.05) : b.debut_s);
    majTete();
  }
  rendreBlocsIA();
  rendreInspecteur();
});
/** Les réglages d'un bloc de l'IA, dans la colonne de droite : des gestes tout prêts, ou ses propres mots. */
function rendreBlocIA(box, b) {
  const k = pisteDe(b);
  const [, nomPiste, icone] = PISTES_IA.find((p) => p[0] === k) ?? PISTES_IA[2];
  const qui = nomIA(tableIA()?.moteur ?? ui.claude?.en_cours?.moteur ?? moteurIA());
  const gestes = [['plus-tot', 'Plus tôt'], ['plus-tard', 'Plus tard'], ['plus-court', 'Plus court'], ['plus-long', 'Plus long'],
    ...(k === 'son' ? [['moins-fort', 'Moins fort'], ['plus-fort', 'Plus fort']] : []), ...(k === 'texte' ? [['plus-gros', 'Plus gros'], ['plus-discret', 'Plus discret']] : []), ['retirer', 'Retirer']];
  const deja = ui.reglagesIA.map((r, i) => [r, i]).filter(([r]) => r.bloc === b.id);
  const n = ui.reglagesIA.length;
  box.innerHTML = `${tete(`bloc-ia b-${k}`, icone, b.nom, `${nomPiste} · ${tempsFin(b.debut_s)} → ${tempsFin(b.debut_s + b.duree_s)} · ${dureeLisible(b.duree_s)}`)}
    <div class="groupe-insp bloc-ia-fiche">
      ${b.detail ? `<p class="bloc-detail selectionnable">${esc(b.detail)}</p>` : ''}
      ${k === 'texte' && b.texte != null ? `<label class="champ"><span>Le texte à l’écran</span><textarea id="bloc-texte" rows="2">${esc(b.texte)}</textarea></label>` : ''}
      <div class="champ"><span>Régler d’un geste</span><div class="bloc-gestes">${gestes.map(([g, nom]) => `<button class="btn petit" data-geste="${g}">${nom}</button>`).join('')}</div></div>
      <label class="champ"><span>Ou dis-le avec tes mots</span><textarea id="bloc-demande" rows="2" placeholder="Exemple : en jaune, et qu’il arrive en glissant depuis la gauche"></textarea></label>
      <div class="rangee"><button class="btn claude" data-bloc-act="ajouter">${ic('plus')}<span>Ajouter ce réglage</span></button></div>
      ${deja.length ? `<div class="bloc-regles"><small>Réglages prêts pour ce bloc</small>${deja.map(([r, i]) => `<span class="bloc-regle">${esc(r.texte)}<button data-bloc-act="oter" data-i="${i}" title="Retirer ce réglage">${ic('fermer')}</button></span>`).join('')}</div>` : ''}
      <p class="dim bloc-note">Tes réglages partent avec ton prochain message : ${esc(qui)} ne touche qu’aux blocs que tu as réglés.</p>
      <div class="rangee"><button class="btn" data-bloc-act="fermer">Revenir à la conversation</button>${n ? `<button class="btn principal" data-bloc-act="envoyer">Envoyer ${n > 1 ? `les ${n} réglages` : 'le réglage'}</button>` : ''}</div>
    </div>`;
}
const TEXTES_GESTE = {'plus-tot': 'fais-le commencer une demi-seconde plus tôt', 'plus-tard': 'fais-le commencer une demi-seconde plus tard', 'plus-court': 'raccourcis-le d’un tiers', 'plus-long': 'rallonge-le d’un tiers',
  'moins-fort': 'baisse son volume d’environ 4 dB', 'plus-fort': 'monte son volume d’environ 3 dB', 'plus-gros': 'rends-le plus gros et plus visible', 'plus-discret': 'rends-le plus discret', retirer: 'retire-le'};
function ajouterReglage(b, texte) {
  ui.reglagesIA.push({bloc: b.id, nom: b.nom, de: b.debut_s, a: b.debut_s + b.duree_s, texte: String(texte).slice(0, 300)});
  if (ui.reglagesIA.length > 20) ui.reglagesIA.shift();
  rendreBlocsIA();
  rendreInspecteur();
}
$('#inspecteur').addEventListener('click', (e) => {
  const b = ui.blocIA ? blocIA(ui.blocIA) : null;
  if (!b) return;
  const g = e.target.closest('[data-geste]')?.dataset.geste;
  if (g) return ajouterReglage(b, TEXTES_GESTE[g]);
  const a = e.target.closest('[data-bloc-act]')?.dataset.blocAct;
  if (!a) return;
  if (a === 'ajouter') {
    const demande = $('#bloc-demande').value.trim();
    const texte = $('#bloc-texte')?.value.trim();
    const lignes = [...(texte != null && texte !== (b.texte ?? '').trim() ? [`remplace le texte par « ${texte} »`] : []), ...(demande ? [demande] : [])];
    if (!lignes.length) return $('#bloc-demande').focus();
    return ajouterReglage(b, lignes.join(' ; '));
  }
  if (a === 'oter') { ui.reglagesIA.splice(Number(e.target.closest('[data-i]').dataset.i), 1); rendreBlocsIA(); return rendreInspecteur(); }
  ui.blocIA = null;
  rendreBlocsIA();
  rendreInspecteur();
  if (a === 'envoyer') envoyerDemande();
});
/** Les réglages demandés sur des blocs, écrits pour l'IA (ils s'ajoutent au message). */
const texteReglages = () => (ui.reglagesIA.length
  ? `Réglages demandés sur la table de montage (applique exactement ceux-ci, garde tout le reste à l’identique, puis remets rendu/timeline.json à jour) :\n${ui.reglagesIA.map((r) => `- bloc « ${r.nom} » [${r.bloc}] (${tempsFin(r.de)} → ${tempsFin(r.a)}) : ${r.texte}`).join('\n')}` : '');

$('#piste-claude').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.stopPropagation();
  const c = ui.claude;
  if (c?.en_cours && dernierRendu(c)) return montrerVue('direct');
  if (!c?.versions.length) return;
  if (ui.vue !== 'claude') montrerVue('claude');
  const vc = $('#v-claude');
  const aller = (ev) => {
    const t = Math.max(0, tempsDepuisX(ev.clientX));
    vc.currentTime = Math.min(t, Number.isFinite(vc.duration) ? Math.max(0, vc.duration - 0.05) : t);
    majTete();
  };
  aller(e);
  window.addEventListener('pointermove', aller);
  window.addEventListener('pointerup', () => window.removeEventListener('pointermove', aller), {once: true});
});

// =====================================================================
// Créer avec ElevenLabs : musiques, voix off, dialogues, bruitages, voix nettoyées, doublages, images et vidéos.
// Tout se range dans le projet ; un clic le met dans les médias, et Claude reçoit les créations prêtes.
// =====================================================================
const ICONES_STUDIO = {musique: 'note', musique_video: 'film', voix: 'voix', dialogue: 'dialogue', bruitage: 'eclair', nettoyer: 'filtre', doublage: 'globe', image: 'image', video: 'rendu'};
const COULEURS_STUDIO = {musique: '#ff9f0a', musique_video: '#ff7a3c', voix: '#30d158', dialogue: '#64d2ff', bruitage: '#ffd60a', nettoyer: '#5ac8fa', doublage: '#0a84ff', image: '#bf5af2', video: '#ff453a'};
const ECOUTE = new Audio();
ECOUTE.addEventListener('ended', () => { ui.ecoute = null; majListeStudio(); });
const creditsLisibles = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('fr-FR', {maximumFractionDigits: 1})} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : n.toLocaleString('fr-FR'));
const formatProjet = () => (P.sortie.hauteur > P.sortie.largeur ? '9:16' : P.sortie.hauteur === P.sortie.largeur ? '1:1' : '16:9');

async function chargerStudio() {
  if (!P || ui.ecran !== 'montage' || ui.remplacee || ui.chargementStudio) return;
  ui.chargementStudio = true;
  const avant = ui.studio;
  try { ui.studio = await api('GET', '/api/studio'); } catch { /* on réessaiera */ } finally { ui.chargementStudio = false; }
  const s = ui.studio;
  if (!s) return;
  // creations.json vient du projet (un projet reçu peut l'avoir réécrit) : seul un vrai numéro (« C12 ») part dans la
  // page et dans les adresses ; le serveur n'en accepte pas d'autre
  s.creations = (s.creations ?? []).filter((x) => /^C\d+$/.test(x?.id));
  clearTimeout(ui.minuterieStudio);
  const enCours = s.creations.some((x) => x.etat === 'en_cours') || s.bruitages.en_cours;
  if (enCours) ui.minuterieStudio = setTimeout(chargerStudio, 2000);
  // une création vient de finir
  for (const x of s.creations) {
    const y = avant?.creations.find((z) => z.id === x.id);
    if (y?.etat === 'en_cours' && x.etat === 'pret') { note(`« ${x.titre.slice(0, 60)} » est prête${x.cout ? ` (${x.cout.toLocaleString('fr-FR')} crédits)` : ''}.`, false, true); chargerCredits(); }
    if (y?.etat === 'en_cours' && x.etat === 'erreur') note(x.erreur ?? 'La création a échoué.', true);
  }
  if (avant?.bruitages.en_cours && !s.bruitages.en_cours) {
    if (s.bruitages.faits === s.bruitages.total) note('Les bruitages de Dérush sont en qualité ElevenLabs : aperçu et vidéos en profitent.', false, true);
    else if (s.bruitages.erreur) note(s.bruitages.erreur, true);
    chargerCredits();
  }
  rendreStudio();
}
async function chargerCredits() {
  try { ui.credits = (await api('GET', '/api/studio/credits')).credits; } catch { /* pas de réponse */ }
  const el = $('#st-credits');
  if (el) el.innerHTML = ui.credits ? `${ic('onde')}${creditsLisibles(ui.credits.restants)} crédits` : '';
}
async function chargerVoix() {
  if (ui.voix || ui.chargementVoix) return;
  ui.chargementVoix = true;
  try { ui.voix = (await api('GET', '/api/studio/voix')).voix; } catch (e) { ui.voix = []; note(e.message, true); } finally { ui.chargementVoix = false; }
  rendreStudio(true);
}
function defautsStudio(type) {
  const duree = Math.round(Math.min(300, Math.max(5, seq.duree ? seq.duree + 1 : 30)));
  return {
    musique: {prompt: '', duree_s: duree, instrumental: true},
    musique_video: {source: '', prompt: '', bruitages: false},
    voix: {texte: '', voix: '', emotions: false},
    dialogue: {repliques: [{voix: '', texte: ''}, {voix: '', texte: ''}]},
    bruitage: {prompt: '', duree_s: '', boucle: false},
    nettoyer: {source: ''},
    doublage: {source: '', langue: 'en'},
    image: {prompt: '', format: formatProjet(), modele: 'gemini-3.1-flash-image', image: ''},
    video: {prompt: '', format: formatProjet(), duree_s: 6, modele: 'bytedance-seedance-v2-fast', image: '', son: false},
  }[type];
}
/** Les champs du formulaire d'une création. */
function champsStudio(type, s) {
  const v = (ui.studioForm[type] ??= defautsStudio(type));
  const zone = (nom, titre, aide, rows = 3) => `<label class="champ"><span>${titre}</span><textarea name="${nom}" rows="${rows}" placeholder="${esc(aide)}">${esc(v[nom] ?? '')}</textarea></label>`;
  const coche = (nom, titre) => `<label class="st-coche"><input type="checkbox" name="${nom}"${v[nom] ? ' checked' : ''}><span>${titre}</span></label>`;
  const choix = (nom, titre, entrees) => `<label class="champ"><span>${titre}</span><select name="${nom}">${entrees.map(([k, t]) => option(k, t, String(k) === String(v[nom]))).join('')}</select></label>`;
  const sources = (genres, titre, vide = null) => {
    const l = s.sources.filter((x) => genres.includes(x.genre));
    if (!l.length && !vide) return `<p class="st-vide">${ic('attention')}Il faut d’abord ${genres.includes('son') ? 'une vidéo ou un son' : 'une vidéo'} dans le projet : importe-la, joins-la à la conversation, ou prends une vidéo de l’IA.</p>`;
    if (!vide && !l.some((x) => x.cle === v.source)) v.source = l[0].cle;
    return choix(vide ? 'image' : 'source', titre, [...(vide ? [['', vide]] : []), ...l.map((x) => [x.cle, `${x.origine} · ${x.nom}`])]);
  };
  const voix = ui.voix;
  if (['voix', 'dialogue'].includes(type) && !voix) chargerVoix();
  const listeVoix = (voix ?? []).map((x) => [x.id, `${x.nom}${x.description ? ` — ${x.description}` : ''}${x.fr ? '' : ' (anglais)'}`]);
  if (type === 'voix' && voix?.length && !voix.some((x) => x.id === v.voix)) v.voix = voix[0].id;
  if (type === 'dialogue' && voix?.length) v.repliques.forEach((r, i) => { if (!voix.some((x) => x.id === r.voix)) r.voix = voix[i % voix.length].id; });
  if (type === 'musique') return `${zone('prompt', 'Décris la musique', 'Hip-hop énergique, basse ronde, 95 BPM, pour une vidéo de quartier qui donne la pêche…', 4)}
    <label class="champ"><span>Durée : <b data-val="duree_s">${v.duree_s} s</b></span><input type="range" name="duree_s" min="5" max="300" step="1" value="${v.duree_s}"></label>${coche('instrumental', 'Sans paroles')}`;
  if (type === 'musique_video') return `${sources(['video'], 'La vidéo')}${zone('prompt', 'Ambiance voulue (facultatif)', 'Électro sombre qui monte jusqu’à la fin…', 3)}${coche('bruitages', 'Ajouter aussi les bruitages de la vidéo')}
    <p class="st-aide">ElevenLabs regarde la vidéo et compose une musique qui suit ses coupes (10 min au plus).</p>`;
  if (type === 'voix') return `${zone('texte', 'Le texte à dire', 'Bienvenue à Persan ! Aujourd’hui, on vous emmène…', 5)}
    ${voix ? (voix.length ? choix('voix', 'La voix', listeVoix) : '<p class="st-vide">Aucune voix disponible.</p>') : '<p class="st-aide">Chargement des voix…</p>'}${coche('emotions', 'Avec émotions : balises [excited], [whispers], [laughs] dans le texte')}`;
  if (type === 'dialogue') return `<div class="st-repliques">${v.repliques.map((r, i) => `<div class="st-replique" data-i="${i}"><select data-replique="voix" data-i="${i}">${listeVoix.map(([k, t]) => option(k, t, k === r.voix)).join('')}</select><textarea data-replique="texte" data-i="${i}" rows="2" placeholder="Réplique ${i + 1}…">${esc(r.texte)}</textarea>${v.repliques.length > 1 ? `<button type="button" class="icone-btn" data-st="moins-replique" data-i="${i}" title="Retirer">${ic('fermer')}</button>` : ''}</div>`).join('')}</div>
    <button type="button" class="btn petit" data-st="plus-replique">${ic('plus')}Réplique</button>${voix ? '' : '<p class="st-aide">Chargement des voix…</p>'}`;
  if (type === 'bruitage') return `${zone('prompt', 'Décris le son', 'Impact sourd et puissant avec une basse profonde, très court…', 3)}
    ${choix('duree_s', 'Durée', [['', 'Automatique'], ...[0.5, 1, 2, 3, 5, 8, 10, 15, 20, 30].map((d) => [d, `${String(d).replace('.', ',')} s`])])}${coche('boucle', 'Qui boucle (une ambiance)')}`;
  if (type === 'nettoyer') return `${sources(['video', 'son'], 'La voix à nettoyer')}<p class="st-aide">Enlève le bruit, la musique et l’écho autour de la voix. Le résultat est un son, à poser sous la vidéo.</p>`;
  if (type === 'doublage') return `${sources(['video', 'son'], 'À doubler')}${choix('langue', 'En', Object.entries(s.langues))}<p class="st-aide">La vidéo traduite, avec les mêmes voix. Cela peut prendre plusieurs minutes.</p>`;
  if (type === 'image') {
    const M = s.modeles_image[v.modele] ?? Object.values(s.modeles_image)[0];
    return `${zone('prompt', 'Décris l’image', 'Une rue de Persan au coucher du soleil, style affiche, couleurs chaudes, sans personne…', 4)}
    <div class="deux">${choix('format', 'Format', M.formats.map((f) => [f, f]))}${choix('modele', 'Modèle', Object.entries(s.modeles_image).map(([k, x]) => [k, x.nom]))}</div>${sources(['image'], 'Image de référence', 'Aucune')}`;
  }
  if (type === 'video') {
    const M = s.modeles_video[v.modele] ?? Object.values(s.modeles_video)[0];
    return `${zone('prompt', 'Décris le plan', 'Travelling lent au ras du sol dans une rue mouillée la nuit, néons qui se reflètent…', 4)}
    <div class="deux">${choix('format', 'Format', M.formats.map((f) => [f, f]))}${choix('duree_s', 'Durée', M.durees.map((d) => [d, `${d} s`]))}</div>${choix('modele', 'Modèle', Object.entries(s.modeles_video).map(([k, x]) => [k, x.nom]))}
    ${sources(['image'], 'Image de départ', 'Aucune')}${coche('son', 'Avec le son du plan')}<p class="st-aide attention">${ic('attention')}Un plan vidéo coûte beaucoup plus de crédits qu’un son : quelques secondes suffisent.</p>`;
  }
  return '';
}
function itemCreation(x) {
  const couleur = COULEURS_STUDIO[x.type] ?? '#888';
  const vig = x.etat === 'pret' && x.type === 'image'
    ? `<span class="st-vig image" style="background-image:url('${urlCreation(x.id)}')" data-st="voir" data-id="${esc(x.id)}"></span>`
    : `<span class="st-vig" style="--c:${couleur}" ${x.etat === 'pret' ? `data-st="${['video', 'doublage'].includes(x.type) ? 'voir' : 'ecouter'}" data-id="${esc(x.id)}"` : ''}>${x.etat === 'pret' && !['video', 'doublage'].includes(x.type) ? ic(ui.ecoute === x.id ? 'pause' : 'lire', 'plein') : x.etat === 'pret' ? ic('lire', 'plein') : ic(ICONES_STUDIO[x.type] ?? 'onde')}</span>`;
  const infos = [x.type_lisible, x.duree ? dureeLisible(x.duree) : null, x.largeur ? `${x.largeur}×${x.hauteur}` : null, x.cout > 0 ? `${x.cout.toLocaleString('fr-FR')} crédits` : null].filter(Boolean).join(' · ');
  const bas = x.etat === 'en_cours' ? `<div class="st-jauge"><i style="width:${Math.max(4, Math.round((x.progression ?? 0) * 100))}%"></i></div>`
    : x.etat === 'erreur' ? `<small class="st-erreur">${esc(x.erreur ?? 'Échec.')}</small>` : `<small>${esc(infos)}</small>`;
  const actions = x.etat === 'pret' ? `<button class="icone-btn" data-st="aux-medias" data-id="${esc(x.id)}" title="Mettre dans mes médias (puis la glisser sur la timeline)">${ic('importer')}</button>${ui.claude?.drive?.synchronise ? `<button class="icone-btn" data-st="drive" data-id="${esc(x.id)}" title="Envoyer sur mon Google Drive">${ic('nuage')}</button>` : ''}` : '';
  return `<div class="st-item ${esc(x.etat)}" style="--c:${couleur}">${vig}<div class="txt"><b title="${esc(x.titre)}">${esc(x.titre)}</b>${bas}</div>${actions}${x.etat !== 'en_cours' ? `<button class="icone-btn" data-st="supprimer" data-id="${esc(x.id)}" title="Supprimer">${ic('poubelle')}</button>` : ''}</div>`;
}
function majListeStudio() {
  const s = ui.studio;
  const box = $('#st-liste');
  if (!s || !box) return;
  box.innerHTML = s.creations.length ? s.creations.map(itemCreation).join('') : `<p class="st-vide doux">${ic('etincelle', 'plein')}Rien pour l’instant. Ce que tu crées ici apparaît dans cette liste, et ton IA le reçoit avec ton prochain message.</p>`;
  const b = s.bruitages;
  $('#st-bruitages').innerHTML = `<div class="st-carte"><span class="st-vig" style="--c:#ffd60a">${ic('eclair')}</span><div class="txt"><b>Les bruitages de Dérush</b><small>${b.faits === b.total ? `En qualité ElevenLabs${b.cout ? ` (${b.cout.toLocaleString('fr-FR')} crédits)` : ''} : transitions et titres sonnent mieux, dans l’aperçu comme dans les vidéos.` : 'Les 7 sons des transitions et des titres, refaits en qualité ElevenLabs. Une seule fois, pour tous tes projets.'}</small>
    ${b.en_cours ? `<div class="st-jauge"><i style="width:${Math.max(5, Math.round((b.progression ?? 0) * 100))}%"></i></div>` : b.faits === b.total ? '<button class="btn petit" data-st="bruitages-origine">Revenir aux sons d’origine</button>' : `<button class="btn petit claude" data-st="bruitages">${ic('etincelle', 'plein')}<span>Refaire avec ElevenLabs</span></button>`}${b.erreur ? `<small class="st-erreur">${esc(b.erreur)}</small>` : ''}</div></div>`;
}
/** L'onglet « Créer ». force : redessiner le formulaire même si le type n'a pas changé. */
function rendreStudio(force = false) {
  const box = $('#p-creer');
  if (!P || box.classList.contains('cache')) return;
  const s = ui.studio;
  if (!s) { if (!box.innerHTML) box.innerHTML = `<div class="st-tete"><h2>Créer <em>avec ElevenLabs</em></h2></div><p class="st-aide">Chargement…</p>`; return; }
  const type = s.studio[ui.studioType] ? ui.studioType : 'musique';
  const cle = JSON.stringify([s.elevenlabs.ok, s.elevenlabs.attente, s.elevenlabs.pourquoi, s.liensAffilies?.elevenlabs, type, s.sources.map((x) => x.cle), !!ui.voix]);
  if (box.dataset.cle !== cle || force) {
    box.dataset.cle = cle;
    const tete = `<div class="st-tete"><h2>Créer <em>avec ElevenLabs</em></h2><span class="st-credits" id="st-credits">${ui.credits ? `${ic('onde')}${creditsLisibles(ui.credits.restants)} crédits` : ''}</span></div>`;
    if (!s.elevenlabs.ok) {
      const el = s.elevenlabs;
      const probleme = el.erreur || el.a_reconnecter ? `<p>${esc(el.pourquoi)}</p>` : '';
      box.innerHTML = `${tete}<div class="st-brancher">
        <p>Crée des voix off, de la musique, des bruitages, des images et des vidéos avec tes crédits ElevenLabs.</p>
        ${probleme}${el.attente ? '<span class="etiq">En attente de ton accord dans le navigateur…</span>' : '<button class="btn principal" data-st="brancher">Brancher mon compte</button>'}
        ${inscription('elevenlabs', el, s.liensAffilies, esc)}
      </div>`;
      return;
    }
    const types = Object.entries(s.studio).map(([k, x]) => `<button type="button" data-type="${k}"${k === type ? ' class="actif"' : ''} style="--c:${COULEURS_STUDIO[k]}" title="${esc(x.aide)}"><span>${ic(ICONES_STUDIO[k] ?? 'onde')}</span><b>${esc(x.nom)}</b></button>`).join('');
    box.innerHTML = `${tete}<div class="st-types">${types}</div>
      <form class="st-form" id="st-form" data-type="${type}" style="--c:${COULEURS_STUDIO[type]}"><p class="st-aide">${esc(s.studio[type].aide)}</p>${champsStudio(type, s)}
      <button class="btn claude grand" type="submit">${ic('etincelle', 'plein')}<span>Créer</span></button></form>
      <div class="st-section"><h3>${ic('calques')}Tes créations</h3></div><div class="st-liste" id="st-liste"></div><div id="st-bruitages"></div>`;
    if (!ui.credits) chargerCredits();
  }
  majListeStudio();
}
$('#p-creer').addEventListener('click', async (e) => {
  const lien = e.target.closest('[data-lien]')?.dataset.lien;
  if (lien) return api('POST', '/api/lien', {url: lien}).catch((err) => note(err.message, true));
  // seulement les boutons de la rangée des types : le formulaire porte lui aussi data-type (lu par input et submit)
  const t = e.target.closest('.st-types [data-type]');
  if (t) { ui.studioType = t.dataset.type; prefs.ecrire('studio.type', ui.studioType); return rendreStudio(true); }
  const act = e.target.closest('[data-st]')?.dataset.st;
  const id = e.target.closest('[data-id]')?.dataset.id;
  const x = ui.studio?.creations.find((y) => y.id === id);
  const f = ui.studioForm.dialogue;
  try {
    if (act === 'plus-replique') { f.repliques.push({voix: ui.voix?.[f.repliques.length % Math.max(1, ui.voix?.length ?? 1)]?.id ?? '', texte: ''}); return rendreStudio(true); }
    if (act === 'moins-replique') { f.repliques.splice(Number(e.target.closest('[data-i]').dataset.i), 1); return rendreStudio(true); }
    if (act === 'brancher') {
      await api('POST', '/api/elevenlabs/brancher');
      note('Une page ElevenLabs s’ouvre dans ton navigateur : connecte-toi et clique « Autoriser ».');
      suivreBranchement();
      return chargerStudio();
    }
    if (act === 'ecouter' && x) {
      if (ui.ecoute === x.id && !ECOUTE.paused) { ECOUTE.pause(); ui.ecoute = null; } else { ECOUTE.src = urlCreation(x.id); ECOUTE.play().catch(() => {}); ui.ecoute = x.id; }
      return majListeStudio();
    }
    if (act === 'voir' && x) {
      ECOUTE.pause();
      ui.ecoute = null;
      const g = feuille(`<h3>${esc(x.titre)}</h3><p class="sous-titre">${esc([x.type_lisible, x.duree ? dureeLisible(x.duree) : null, x.largeur ? `${x.largeur}×${x.hauteur}` : null].filter(Boolean).join(' · '))}</p>
        ${x.type === 'image' ? `<img class="apercu-grand" src="${urlCreation(x.id)}" alt="">` : `<video class="apercu-grand" src="${urlCreation(x.id)}" controls autoplay playsinline></video>`}
        <div class="pied"><button class="btn" data-medias>${ic('importer')}Mettre dans mes médias</button><span class="espace"></span><button class="btn principal" data-fermer>OK</button></div>`, true);
      g.addEventListener('click', async (ev) => {
        if (ev.target.closest('[data-fermer]')) return fermerFeuille();
        if (ev.target.closest('[data-medias]')) { fermerFeuille(); await creationAuxMedias(x); }
      });
      return;
    }
    if (act === 'aux-medias' && x) return await creationAuxMedias(x);
    if (act === 'drive' && x) { const r = await api('POST', '/api/drive/envoyer', {creation: x.id}); return note(`Copiée dans ton Google Drive : ${r.dossier}.`, false, true); }
    if (act === 'supprimer' && x) {
      if (!confirm(`Supprimer « ${x.titre.slice(0, 60)} » ? Le fichier est effacé du projet.`)) return;
      if (ui.ecoute === x.id) { ECOUTE.pause(); ui.ecoute = null; }
      await api('DELETE', `/api/studio/creations/${encodeURIComponent(x.id)}`);
      return chargerStudio();
    }
    if (act === 'bruitages') {
      if (!confirm('Refaire les 7 bruitages de Dérush avec ElevenLabs ? Cela prend une minute et quelques crédits ; ils serviront à tous tes projets.')) return;
      await api('POST', '/api/studio/bruitages');
      return chargerStudio();
    }
    if (act === 'bruitages-origine') { await api('DELETE', '/api/studio/bruitages'); note('Dérush reprend ses bruitages d’origine.'); return chargerStudio(); }
  } catch (err) { note(err.message, true); }
});
async function creationAuxMedias(x) {
  try {
    await api('POST', `/api/studio/creations/${encodeURIComponent(x.id)}/medias`);
    await rafraichirMedias();
    note(`« ${x.titre.slice(0, 50)} » est dans tes médias : glisse-la sur la timeline.`);
  } catch (err) { note(err.message, true); }
}
$('#p-creer').addEventListener('input', (e) => {
  const form = e.target.closest('#st-form');
  if (!form) return;
  const v = (ui.studioForm[form.dataset.type] ??= defautsStudio(form.dataset.type));
  const t = e.target;
  if (t.dataset.replique) { v.repliques[Number(t.dataset.i)][t.dataset.replique] = t.value; return; }
  if (!t.name) return;
  v[t.name] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value;
  if (t.type === 'range') { const b = $(`[data-val="${t.name}"]`, form); if (b) b.textContent = `${t.value} s`; }
  // un autre modèle n'a pas les mêmes formats ni les mêmes durées
  if (t.name === 'modele') rendreStudio(true);
});
$('#p-creer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const type = form.dataset.type;
  const v = {...(ui.studioForm[type] ??= defautsStudio(type))};
  const corps = {type, ...v};
  if (type === 'voix') corps.modele = v.emotions ? 'eleven_v3' : 'eleven_v4';
  if (type === 'bruitage') corps.duree_s = v.duree_s === '' ? null : Number(v.duree_s);
  if (['image', 'video'].includes(type) && !v.image) delete corps.image;
  const b = $('button[type="submit"]', form);
  b.disabled = true;
  try {
    await api('POST', '/api/studio/creer', corps);
    note('C’est parti : ta création apparaît dans la liste dès qu’elle est prête.');
    await chargerStudio();
  } catch (err) { note(err.message, true); } finally { b.disabled = false; }
});

// ——— Suivi des traitements ———
/**
 * Mode Hollywood : Gemini, le réalisateur, regarde et écoute les rushes en fond (dès l'import, ou en passant en
 * Hollywood). Une bande au-dessus des médias le montre, avec un bouton pour l'arrêter ; elle dit aussi pourquoi il s'est
 * arrêté (quota du compte…). Les rushes vus reçoivent leur analyse (★ et résumé) au fil de l'eau.
 */
function majBandeOeil(o) {
  SRV.oeil = o;
  let b = $('#bande-oeil');
  const cle = o ? `${o.total}:${o.faits}:${o.arret ?? ''}` : '';
  if (!o || (o.fini && !o.arret) || ui.oeilFerme === cle) { b?.remove(); return; }
  if (!b) {
    b = document.createElement('div');
    b.id = 'bande-oeil';
    b.className = 'bande-analyse bande-oeil';
    $('#p-medias')?.insertBefore(b, $('#grille-medias'));
  }
  b.dataset.cle = cle;
  b.innerHTML = !o.fini
    ? `${logo(o.par === 'chatgpt' ? 'chatgpt' : 'gemini', 28)}<div><b>${esc(o.qui ?? 'Gemini')}, le réalisateur, regarde et écoute tes rushes · ${o.faits} sur ${o.total}</b><small>${esc(o.noms.length ? `En ce moment : ${o.noms.join(' · ')}` : 'Il commence')}${o.erreurs ? ` · ${o.erreurs} sans réponse` : ''}</small></div><button class="icone-btn" data-oeil="arreter" title="Arrêter (les rushes déjà vus le restent)">${ic('stop', 'plein')}</button>`
    : `${ic('attention')}<div><b>${esc(o.qui ?? 'Gemini')} s’est arrêté · ${o.faits} sur ${o.total} rushes vus</b><small>${esc(o.arret ?? '')}</small></div><button class="icone-btn" data-oeil="fermer" title="Fermer">${ic('fermer')}</button>`;
}
async function rafraichirMedias() {
  const r = await api('GET', '/api/file');
  const avantFile = SRV.file;
  SRV.file = r.file;
  if (r.idee_higgsfield && ui.ideeHiggsfieldVue!==r.idee_higgsfield && !feuilleOuverte()) {
    ui.ideeHiggsfieldVue=r.idee_higgsfield;
    ui.conseilEffetsVu=r.conseil_effets?.cle;
    const projet=P,video=P?.sequence;
    note('Proposition VFX prête. Vérifie le transfert puis le prix dans Dérush.',false,false,
      {nom:'Examiner',faire:()=>{if(P===projet&&P?.sequence===video)ouvrirEffetsHiggsfield({idee:r.idee_higgsfield});}});
  } else if (P && r.conseil_effets && ui.conseilEffetsVu!==r.conseil_effets.cle && !feuilleOuverte()) {
    ui.conseilEffetsVu=r.conseil_effets.cle;
    const projet=P,video=P.sequence;
    note(r.conseil_effets.local?'Des effets sont possibles sur cet ordinateur.':'Des effets ont été repérés. Compare les options locales et le budget avant tout envoi.',false,false,
      {nom:'Voir les plans',faire:()=>{if(P===projet&&P.sequence===video)ouvrirEffetsHiggsfield({conseils:true});}});
  }
  majBandeOeil(r.oeil ?? null);
  if (r.miniatures && ui.miniaturesVues !== r.miniatures.lot) {
    ui.miniaturesVues = r.miniatures.lot;
    const atelier = document.querySelector('.mn-atelier[data-sequence]');
    if (atelier?.dataset.sequence === r.miniatures.sequence) atelier.dispatchEvent(new Event('miniatures-pretes'));
    else note(`${r.miniatures.nombre} miniatures sont prêtes dans Outils → Créer une miniature.`);
  }
  // le suivi sur téléphone : son bouton s'allume ; une demande partie du téléphone s'affiche ici aussi
  TEL.majBouton(r.telephone);
  if (!ui.claude || (r.ia && !ui.claude.en_cours)) chargerClaude();
  // une installation vient de finir : on relit l'état des moteurs
  if (avantFile?.en_cours?.meta?.type === 'installation' && !r.file.en_cours) SRV.moteurs = await api('GET', '/api/moteurs').catch(() => SRV.moteurs);
  // un détourage vient de finir : les masques qui manquaient sont peut-être là
  if (avantFile?.en_cours?.meta?.type === 'detourage' && r.file.en_cours?.id !== avantFile.en_cours.id) { SRV.moteurs = await api('GET', '/api/moteurs').catch(() => SRV.moteurs); oublierMasquesAbsents(); if (ui.sel) inspecteurQuandLibre(); if (!prog.lecture) majHabillage(); }
  if (!P) return;
  const avant = new Map(P.medias.map((m) => [m.id, m]));
  P.medias = r.medias;
  // la voix claire demandée depuis un plan est prête : ce plan passe à « Voix claire »
  const vc = ui.voixClaireAttendue;
  if (vc && media(vc.media)?.clair && !avant.get(vc.media)?.clair) {
    ui.voixClaireAttendue = null;
    const it = item(vc.plan) ?? dessus(vc.plan);
    if (it) { modifier(() => { it.son = {...(it.son ?? {}), version: 'clair'}; }); note('Voix claire prête : le plan l’utilise.', false, true); }
  }
  if (P.sortie.auto && r.medias.some((m) => !avant.has(m.id) || (!avant.get(m.id).largeur && m.largeur))) appliquerFormatAuto();
  // la timeline et l'inspecteur se redessinent une fois, après la boucle ; l'inspecteur seulement si le média de
  // l'élément sélectionné a changé (pendant une préparation, chaque étape de chaque rush passe par ici)
  let refaireTl = false;
  let refaireInsp = false;
  const cible = ui.sel ? cibleSel() : null;
  for (const m of P.medias) {
    const a = avant.get(m.id);
    const cleV = (x) => x?.vignettes && cleVignettes(x.vignettes);
    const change = !a || a.etat !== m.etat || JSON.stringify(a.etapes) !== JSON.stringify(m.etapes) || a.voix?.cree_le !== m.voix?.cree_le
      || cleV(a) !== cleV(m);
    const texte = a?.transcription?.cree_le !== m.transcription?.cree_le;
    if (cible?.media === m.id && (change || texte || a?.clair?.cree_le !== m.clair?.cree_le)) refaireInsp = true;
    if (change || texte) {
      // n'oublier que ce qui a changé : la courbe du son et les vignettes d'un rush déjà là ne se retéléchargent pas à
      // chaque étape (l'analyse est aussi complétée par les mesures et par ce qui est incrusté)
      const etape = (...k) => k.some((x) => a?.etapes?.[x] !== m.etapes?.[x]);
      oublier(m.id, !a || a.etat !== m.etat || a.voix?.cree_le !== m.voix?.cree_le ? undefined : [
        ...(etape('ondes') ? ['ondes'] : []), ...(etape('analyse', 'mesures', 'incrustes') ? ['analyse'] : []),
        ...(etape('cadrage') ? ['cadrage'] : []), ...(texte ? ['mots'] : []), ...(etape('vignettes') || cleV(a) !== cleV(m) ? ['sprites'] : [])]);
      if (ui.src.id === m.id) {
        if (m.type === 'video' && m.etapes?.proxy === true && a?.etapes?.proxy !== true) {
          const t = vRush.currentTime;
          vRush.src = urlMedia(m.id, 'lecture');
          vRush.currentTime = t;
        }
        Promise.all(['ondes', 'analyse', 'mots', 'cadrage'].map((k) => charger(k, m))).then(() => { if (texte) rendreTexte(); majSourceUI(); });
      }
      // le proxy vient d'arriver : un lecteur qui n'avait pas pu lire l'original (format rare) le recharge
      if (m.type === 'video' && m.etapes?.proxy === true && a?.etapes?.proxy !== true) {
        for (const v of [...PV, vDessus]) if (v.error && v.dataset.media?.startsWith(`${m.id}:`)) delete v.dataset.media;
        if (!prog.lecture && ui.mode === 'montage') progAfficher();
      }
      if ([...P.montage, ...P.superpositions].some((it) => it.media === m.id)) refaireTl = true;
    }
  }
  // les premiers médias arrivent (un import depuis le Drive, par exemple) : la timeline vide ne dit plus « Importe tes vidéos »
  if (refaireTl || (avant.size === 0) !== (P.medias.length === 0)) rendreTimeline();
  if (refaireInsp) inspecteurQuandLibre();
  rendreRushes();
  majTaches();
  // un import, un texte écrit par Whisper, une analyse : l'avis de la voix off peut changer
  VO.surMedias(P.medias);
}
/**
 * La fin d'un rendu ou d'un pack ne remplace pas ce qu'on est en train de faire : une prise de « Me filmer » (elle
 * s'arrêterait), une autre fenêtre ouverte (une réponse en cours de saisie). Seule la jauge du travail se remplace.
 * Sinon le résultat attend, et s'ouvre dès que la fenêtre se ferme.
 */
const resultatDoitAttendre = () => ENR.actif() || (ecranOuvert() && !$('#jauge-rendu') && !$('#jauge-export') && !$('#seq-rendus'));
function quandLibre(t, genre) {
  if (!resultatDoitAttendre()) return (genre === 'rendu' ? afficherRendu : afficherExport)(t);
  if (genre === 'rendu') ui.renduTache = null; else ui.exportTache = null;
  ui.resultatEnAttente = {t, genre, projet: ui.cleProjet};
  if (t.etat === 'erreur') note(genre === 'rendu' ? 'La vidéo n’a pas pu être créée : le détail s’affichera quand tu auras fini.' : 'Le pack n’a pas pu être préparé : le détail s’affichera quand tu auras fini.', true);
  else note(genre === 'rendu' ? 'Ta vidéo est prête : elle s’affichera quand tu auras fini.' : 'Le pack est prêt : il s’affichera quand tu auras fini.');
}
function montrerResultatEnAttente() {
  if (ui.ecran !== 'montage' || resultatDoitAttendre()) return;
  // « Créer toutes les vidéos » a fini pendant qu'une autre fenêtre était ouverte (public/sequences.js)
  if (SQ.enAttente()) return SQ.montrerRendus();
  const r = ui.resultatEnAttente;
  if (!r) return;
  ui.resultatEnAttente = null;
  if (r.projet !== ui.cleProjet) return; // un autre projet est ouvert : sa vidéo est dans le dossier du premier
  (r.genre === 'rendu' ? afficherRendu : afficherExport)(r.t);
}
let suiviEnCours = false;
async function suivreFile() {
  if (suiviEnCours || ui.ecran !== 'montage') return;
  suiviEnCours = true;
  try {
    await rafraichirMedias();
    if (ui.resultatEnAttente || SQ.enAttente()) montrerResultatEnAttente();
    // « Créer toutes les vidéos » : chaque vidéo avance (public/sequences.js)
    SQ.suivreRendus();
    if (ui.renduTache) {
      const f = SRV.file;
      const t = [f.en_cours, ...f.attente, ...f.recents].find((x) => x && x.id === ui.renduTache);
      if (t && (t.etat === 'fini' || t.etat === 'erreur')) quandLibre(t, 'rendu');
      else if (t) {
        const j = $('#jauge-rendu');
        if (j) j.style.width = `${Math.max(2, Math.round(t.progression * 100))}%`;
        const s = $('#etat-rendu');
        if (s) s.textContent = t.etat === 'attente' ? 'En attente de la fin des autres traitements…' : `${Math.round(t.progression * 100)} %`;
      }
    }
    if (ui.exportTache) {
      const f = SRV.file;
      const t = [f.en_cours, ...f.attente, ...f.recents].find((x) => x && x.id === ui.exportTache);
      if (t && (t.etat === 'fini' || t.etat === 'erreur')) quandLibre(t, 'export');
      else if (t) {
        const j = $('#jauge-export');
        if (j) j.style.width = `${Math.max(2, Math.round(t.progression * 100))}%`;
        const s = $('#etat-export');
        if (s) s.textContent = t.etat === 'attente' ? 'En attente de la fin des autres traitements…' : `${Math.round(t.progression * 100)} %`;
      }
    }
  } catch { /* serveur arrêté : on réessaiera */ } finally {
    suiviEnCours = false;
  }
}

// ——— Boucle d'affichage ———
function boucle() {
  if (ui.ecran === 'montage' && ui.vue === 'claude' && !$('#v-claude').paused) {
    majTete();
    const x = ($('#v-claude').currentTime || 0) * ui.pps;
    if (x < TL.scrollLeft + 20 || x > TL.scrollLeft + TL.clientWidth - 60) TL.scrollLeft = Math.max(0, x - TL.clientWidth * 0.15);
  }
  if (ui.ecran === 'montage' && ui.mode === 'rush' && !vRush.paused && ui.src.id) {
    const m = media(ui.src.id);
    const t = vRush.currentTime;
    if (m && (t > ui.src.vue1 || t < ui.src.vue0)) {
      const span = ui.src.vue1 - ui.src.vue0;
      ui.src.vue0 = borner(t - span * 0.1, 0, Math.max(0, m.duree - span));
      ui.src.vue1 = ui.src.vue0 + span;
    }
    majSourceUI();
  }
  requestAnimationFrame(boucle);
}
window.addEventListener('resize', () => { if (ui.ecran === 'montage') { appliquerDispo(); dessinerBande(); dessinerOndeGrande(); rendreTimeline(); majCadre(); majScene(); } });
// ——— Disposition de l'éditeur, à sa main (comme CapCut) ———
// On tire le bord d'un panneau pour l'agrandir ou le rétrécir : la colonne des médias, celle de l'IA (et de
// l'inspecteur), la hauteur de la timeline. Double-clic sur un bord : sa taille d'origine. Gardé d'une fois sur l'autre.
const DISPO = {
  g: {defaut: 300, min: 220, max: () => Math.min(680, innerWidth * 0.42), nom: 'Médias'},
  d: {defaut: 344, min: 280, max: () => Math.min(900, innerWidth * 0.52), nom: 'IA et réglages'},
  t: {defaut: 290, min: 120, max: () => Math.max(220, innerHeight * 0.7), nom: 'Timeline'},
};
const ECRAN_MIN = 380; // l'aperçu garde toujours au moins cette largeur
function borneDispo(k, v, d) {
  let max = DISPO[k].max();
  if (k === 'g' || k === 'd') max = Math.min(max, innerWidth - ECRAN_MIN - (k === 'g' ? d.d ?? DISPO.d.defaut : d.g ?? DISPO.g.defaut));
  return Math.round(borner(v, DISPO[k].min, Math.max(DISPO[k].min, max)));
}
function appliquerDispo() {
  const ed = $('#ecran-montage');
  const d = ui.dispo ?? {};
  const suivi = ed.classList.contains('debutant') || prefs.lire('timeline.vue', d.t ? 'precis' : 'suivi') === 'suivi';
  ed.classList.toggle('tl-suivi', suivi);
  for (const b of $$('.vues-tl button', ed)) b.setAttribute('aria-pressed', String(b.dataset.a === (suivi ? 'tl-suivi' : 'tl-precis')));
  for (const [k, v] of [['g', '--l-g'], ['d', '--l-d'], ['t', '--h-tl']]) {
    if (d[k]) ed.style.setProperty(v, `${borneDispo(k, d[k], d)}px`);
    else ed.style.removeProperty(v);
  }
}
function changerVueTimeline(vue) {
  prefs.ecrire('timeline.vue', vue);
  appliquerDispo();
  reafficherDispo();
}
let minuterieDispo = null;
const reafficherDispo = () => { if (ui.ecran === 'montage') { dessinerBande(); dessinerOndeGrande(); rendreTimeline(); majCadre(); majScene(); } };
function sauverDispo() {
  clearTimeout(minuterieDispo);
  minuterieDispo = setTimeout(() => api('POST', '/api/reglages/interface', {disposition: ui.dispo && Object.keys(ui.dispo).length ? ui.dispo : null}).catch(() => {}), 400);
}
function poserPoignees() {
  const atelier = $('#ecran-montage .atelier');
  if (!atelier || $('.bord-dispo', atelier)) return;
  const creer = (k, classe, parent) => {
    const p = document.createElement('div');
    p.className = `bord-dispo ${classe}`;
    p.dataset.dispo = k;
    p.title = `${DISPO[k].nom} : glisse pour agrandir ou rétrécir, double-clic pour revenir à la taille d’origine`;
    p.innerHTML = '<span class="bulle-dispo"></span>';
    parent.append(p);
  };
  creer('g', 'col g', atelier);
  creer('d', 'col d', atelier);
  creer('t', 'lig', $('#chronologie'));
}
document.addEventListener('pointerdown', (e) => {
  const p = e.target.closest?.('.bord-dispo');
  if (!p || e.button !== 0) return;
  e.preventDefault();
  const k = p.dataset.dispo;
  // la hauteur de la timeline : celle qu'on lui a donnée (--h-tl), jamais celle de la rangée entière, qui compte aussi la
  // zone de l'IA et sa table de montage (sinon, au premier mouvement, la timeline sautait à cette hauteur-là)
  const ed = $('#ecran-montage');
  const hauteurTl = () => parseFloat(getComputedStyle(ed).getPropertyValue('--h-tl')) || (ed.classList.contains('avec-blocs') ? 200 : DISPO.t.defaut);
  const depart = {x: e.clientX, y: e.clientY, v: ui.dispo?.[k] ?? (k === 'g' ? $('#gauche').offsetWidth : k === 'd' ? $('#cote').offsetWidth : hauteurTl())};
  p.setPointerCapture(e.pointerId);
  p.classList.add('tire');
  document.body.classList.add(k === 't' ? 'tire-lig' : 'tire-col');
  let image = null;
  const bouger = (ev) => {
    const delta = k === 'g' ? ev.clientX - depart.x : k === 'd' ? depart.x - ev.clientX : depart.y - ev.clientY;
    ui.dispo = {...(ui.dispo ?? {}), [k]: borneDispo(k, depart.v + delta, ui.dispo ?? {})};
    $('.bulle-dispo', p).textContent = `${DISPO[k].nom} · ${ui.dispo[k]} px`;
    appliquerDispo();
    if (!image) image = requestAnimationFrame(() => { image = null; reafficherDispo(); });
  };
  const finir = () => {
    p.removeEventListener('pointermove', bouger);
    p.classList.remove('tire');
    document.body.classList.remove('tire-lig', 'tire-col');
    reafficherDispo();
    sauverDispo();
  };
  p.addEventListener('pointermove', bouger);
  p.addEventListener('pointerup', finir, {once: true});
  p.addEventListener('pointercancel', finir, {once: true});
});
document.addEventListener('dblclick', (e) => {
  const p = e.target.closest?.('.bord-dispo');
  if (!p) return;
  const d = {...(ui.dispo ?? {})};
  delete d[p.dataset.dispo];
  ui.dispo = d;
  appliquerDispo();
  reafficherDispo();
  sauverDispo();
  note(`${DISPO[p.dataset.dispo].nom} : taille d’origine.`);
});
/** Revenir à la disposition d'origine (menu Présentation, ou ⌥⌘0). */
function dispoOrigine() {
  ui.dispo = {};
  appliquerDispo();
  reafficherDispo();
  sauverDispo();
  note('Disposition d’origine.');
}

window.addEventListener('focus', () => { if (ui.ecran === 'montage') { chargerRetours(); if (!ui.claude?.en_cours) chargerClaude(); verifierIntrouvables(true); } });

// ——— Une seule fenêtre à la fois ———
// La fenêtre la plus récente prend la main : les autres enregistrent, se mettent en pause et se ferment.
// Le serveur refuse de toute façon les modifications d'une ancienne fenêtre (par exemple endormie par Chrome).
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('derush') : null;
let fenetreSignalee = false;
/** Prévient Dérush que cette fenêtre se ferme : il s'arrête quand la dernière est fermée. */
function signalerFermeture() {
  if (fenetreSignalee) return;
  fenetreSignalee = true;
  navigator.sendBeacon?.(`/api/fenetre-fermee?j=${encodeURIComponent(JETON)}&f=${encodeURIComponent(FENETRE)}`);
}
window.addEventListener('pagehide', (e) => { if (!e.persisted) signalerFermeture(); });
const auReveil = () => { if (SRV.ne && !document.hidden) verifierConnexion(); };
window.addEventListener('pageshow', (e) => { if (e.persisted) auReveil(); });
document.addEventListener('visibilitychange', auReveil);
window.addEventListener('online', auReveil);
window.addEventListener('focus', auReveil);
canal?.addEventListener('message', (e) => {
  if (e.data?.type !== 'bonjour' || e.data.f === FENETRE || ui.remplacee) return;
  // message reçu à temps : on enregistre d'abord ce qui attend ; reçu en retard (fenêtre endormie) : on n'écrit plus rien
  const aTemps = Date.now() - (e.data.t ?? 0) < 1500;
  const envoi = aTemps && P ? sauver(true) : Promise.resolve();
  ui.remplacee = true;
  Promise.resolve(envoi).catch(() => {}).finally(() => {
    canal.postMessage({type: 'cede', f: FENETRE});
    mettreEnPause();
  });
});
/** Prévient les autres fenêtres Dérush ouvertes et leur laisse le temps d'enregistrer (0,6 s au plus). */
async function prendreLaMain() {
  if (!canal) return;
  const autres = await fetch('/api/ping').then((r) => r.json()).then((j) => j.fenetres > 0).catch(() => false);
  await new Promise((ok) => {
    const fin = setTimeout(ok, autres ? 600 : 0);
    canal.addEventListener('message', (e) => { if (e.data?.type === 'cede') { clearTimeout(fin); ok(); } });
    canal.postMessage({type: 'bonjour', f: FENETRE, t: Date.now()});
  });
}

/** L'état des moteurs (IA, Whisper…) n'était pas encore connu à l'ouverture : il arrive ici, sans rien bloquer. */
function completerMoteurs() {
  if (!SRV.moteurs_en_attente) return;
  api('GET', '/api/moteurs').then((mo) => {
    SRV.moteurs = mo;
    SRV.moteurs_en_attente = false;
    if (ui.ecran === 'montage' && P) { $('#grille-medias').dataset.cle = ''; rendreRushes(); }
  }).catch(() => {});
}
async function demarrer() {
  await prendreLaMain();
  let e = await api('GET', '/api/etat');
  if (e.preparation) {
    const {preparerVideo} = await import('/premier-lancement.js');
    await preparerVideo(e.preparation, api);
    e = await api('GET', '/api/etat');
  }
  SRV = e;
  // la disposition de l'éditeur réglée la dernière fois (colonnes, timeline)
  ui.dispo = e.reglages?.disposition ?? {};
  poserPoignees();
  appliquerDispo();
  completerMoteurs();
  if (e.mode === 'projet') await demarrerEditeur();
  else await afficherBibliotheque(true);
  if (e.higgsfield && e.mode === 'bibliotheque' && !feuilleOuverte()) {
    feuilleHiggsfield().catch(err=>note(err.message,true));
  }
  MAJ.demarrer(e.maj);
  // la porte des IA : les gestes d'une IA branchée sur Dérush (public/porte.js), joués dans cette fenêtre
  if (!ui.remplacee) PORTE.demarrer();
  setInterval(() => { if (!ui.remplacee && (SRV.file?.en_cours || SRV.file?.attente?.length || ui.exportTache || ui.renduTache || SQ.suit() || (SRV.oeil && !SRV.oeil.fini))) suivreFile(); }, 900);
  setInterval(() => { if (ui.remplacee) return; if (ui.ecran === 'montage') suivreFile(); else api('POST', '/api/signe').catch(() => {}); }, 6000);
  setInterval(() => { if (!ui.remplacee && ui.ecran === 'montage') { chargerRetours(); if (ui.claude?.versions?.length) relireNotes(); } }, 20000);
  requestAnimationFrame(boucle);
}
// ——— Avant de publier (analyse de viralité, partage, Treg) et le tutoriel : deux écrans à part (publication.js, tuto.js) ———
/** Met une demande dans le message à l'IA (la personne la relit, puis l'envoie). */
function demanderIA(texte) {
  montrerClaude(true);
  ui.brouillon = texte;
  const zone = $('#cl-texte');
  if (zone) { zone.value = texte; zone.dispatchEvent(new Event('input', {bubbles: true})); majEnvoi(); zone.focus(); zone.scrollTop = zone.scrollHeight; }
  note(`Relis la demande, puis envoie-la à ${nomIA()}.`);
}
/** La mise en route et « Mon profil de créateur » (public/createur.js). */
const CR = creerCreateur({
  api, note, esc, ic, ill, logo, peutAccueillir,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  nomIA: (m) => nomIA(m), moteurIA: () => moteurIA(),
  higgsfield: () => ouvrirEffetsHiggsfield({connexion:true}),
  connexions: () => feuilleConnexions(), guideTreg: (apres) => PUB.guideTreg(apres),
});
/** Coupe (ou rend) le son de l'aperçu : pendant qu'on enregistre sa voix sans casque, le micro l'entendrait. */
function sourdine(oui) {
  ui.sourdine = !!oui;
  if (oui) for (const e of lecteursMontage()) { e.muted = true; const n = AUDIO_PAGE.gains.get(e); if (n) n.gain.value = 0; }
  else progAfficher();
}
/** Un enregistrement vient d'arriver dans les médias : la voix se pose par-dessus le montage, la vidéo à sa suite. */
async function apresEnregistrement({genre, media: id, debut, poser}) {
  await rafraichirMedias();
  choisirPanneau('medias');
  const m = media(id);
  if (!m) return note('L’enregistrement est dans tes médias.');
  // ce qui est dit s'écrit tout seul (Whisper, sur l'ordinateur) : les sous-titres et le texte sont prêts sans rien demander
  const ecrit = !!SRV.moteurs?.whisper?.ok;
  if (ecrit) api('POST', `/api/medias/${id}/transcrire`, {moteur: 'whisper'}).then(() => suivreFile()).catch(() => {});
  if (genre === 'voix') {
    if (!poser) { chargerRush(id, null, null, false); return note('Ta voix est dans tes médias : glisse-la sur la piste « Par-dessus » quand ton montage sera là.'); }
    let sp;
    modifier(() => {
      sp = {id: nouvelId(P, 'S'), media: m.id, entree: 0, sortie: m.duree, debut: surGrille(debut, F()), titre: 'Voix off', notes: '', cadre: 'plein', voix_off: true, son: {actif: true, gain_db: 0, version: 'original', avant_s: 0, apres_s: 0}};
      P.superpositions.push(sp);
      ui.sel = {type: 'dessus', id: sp.id};
    });
    progPositionner(sp.debut);
    return note(`Ta voix est posée par-dessus ton montage. ${ecrit ? 'Dérush écrit son texte, pour les sous-titres. ' : ''}Écoute-la, déplace-la, ou demande à ton IA de monter dessus.`);
  }
  if (poser) return poserMedia(id, {k: P.montage.length});
  chargerRush(id, null, null, false);
  note('Ta vidéo est dans tes médias : glisse-la dans la timeline.');
}
/** Enregistrer sa voix (micro) ou se filmer (webcam), sans quitter Dérush (public/enregistrer.js). */
const ENR = creerEnregistreur({
  api, note, esc, ic,
  rush: (id) => {
    const m = media(id);
    return m && ['video', 'image'].includes(m.type) ? {type: m.type, nom: m.nom, url: urlMedia(encodeURIComponent(m.id), 'lecture')} : null;
  },
  poster: async (url, morceau) => {
    const r = await fetch(url, {method: 'POST', headers: {'x-derush-jeton': JETON, 'x-derush-fenetre': FENETRE, 'content-type': 'application/octet-stream'}, body: morceau});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erreur ?? j.message ?? `Dérush a répondu ${r.status}.`);
    return j;
  },
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(),
  lecture: {t: () => prog.t, lire: () => { if (ui.mode !== 'montage') definirMode('montage'); progLire(); }, pause: () => progPause(), sourdine: (oui) => sourdine(oui), aDuMontage: () => seq.segs.length > 0},
  surFini: (x) => apresEnregistrement(x),
  // la voix off proposée : le texte à lire défile pendant l'enregistrement, « Ma voix » s'allume quand elle est conseillée
  voixOff: {texte: () => VO.texteALire(), ecrire: (t) => VO.ecrireTexte(t), conseil: () => VO.conseil(), questions: () => VO.ouvrir(), studio: () => VO.clic('vo-studio')},
});
/**
 * La voix off proposée (public/enregistrer.js, lib/voix-off.mjs) : le bouton du micro s'allume quand une voix off
 * aiderait, la carte « Une voix off ? » dans la colonne de l'IA, la feuille des questions (réponses écrites ou dites au
 * micro, jamais posées dans le montage) et le choix, que l'IA reçoit à sa prochaine demande.
 */
const VO = creerVoixOff({
  api, note, esc, ic, ill, enr: ENR,
  studio: async () => {
    const cle=ui.cleProjet, video=P?.sequence;
    if (!P || ENR.actif() || SQ.occupe()) return note('Termine la prise ou le changement de vidéo en cours.',true);
    if (!await sauver(true)) return note('Enregistre tes changements avant de contrôler la voix.',true);
    if (!P || cle!==ui.cleProjet || video!==P.sequence) return;
    arreterLecture();
    return ouvrirStudioVoix({api,feuille,fermerFeuille,esc,copierTexte,note,urlMedia,projet:()=>ui.cleProjet,video:()=>P?.sequence,
      caler:reference=>changerSequencePreparee('/api/sequences/caler-voix',{reference})});
  },
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  prefs: {lire: (k, d) => prefs.lire(k, d), ecrire: (k, v) => prefs.ecrire(k, v)},
  // la vignette du rush à l'instant que la question éclaire (une photo : elle-même)
  vignette: (id, t, h) => {
    const m = media(id);
    if (m?.type === 'video' && m.vignettes) return `<i style="${styleVignette(m, t, h)}"></i>`;
    if (m?.type === 'image') return `<img src="${urlMedia(encodeURIComponent(m.id), 'lecture')}" alt="" draggable="false">`;
    return ic(m?.type === 'audio' ? 'onde' : 'film');
  },
  urlMedia: (id, quoi) => urlMedia(encodeURIComponent(id), quoi),
  cleProjet: () => P && ui.cleProjet ? `${ui.cleProjet}/${P.sequence ?? 'principale'}` : null,
  enConversation: () => !!(ui.claude?.echanges.length || ui.claude?.en_cours),
  video: () => P?.sequence, actif: () => !!P && ui.ecran === 'montage',
  // la demande en cours (ce qu'on écrit, sinon le dernier message) : « un vlog du vendredi » aide l'avis et les questions
  demande: () => ui.brouillon?.trim() || [...(ui.claude?.echanges ?? [])].reverse().find((x) => x.role === 'humain' && x.texte)?.texte || '',
  nomIA: () => nomIA(), moteurIA: () => moteurIA(), iaPrete: () => iaPrete(),
  sauver: () => sauver(true),
  demanderIA: (texte) => demanderIA(texte), connexions: () => feuilleConnexions(),
  relireMedias: () => rafraichirMedias().catch(() => {}),
  surChangement: () => { if (ui.ecran === 'montage' && P) { rendreClaude(); rendreRushes(); } },
});
/** L'association derrière Dérush (public/asso.js) : la bannière, « Soutenir », « Nous écrire », « Signaler un bug ». */
const ASSO = creerAsso({api, note, esc, ic, logo, feuille, fermerFeuille, copierTexte});
ASSO.ecouterErreurs();
$('#b-soutenir').addEventListener('click', () => ASSO.soutenir());
/** « Suivre sur mon téléphone » (public/telephone.js) : la porte du réseau local, le code à scanner, les téléphones reliés. */
const TEL = creerTelephone({api, note, esc, ic, feuille, fermerFeuille, copierTexte, systeme: () => SRV.systeme, bouton: $('#b-telephone')});
$('#b-telephone').addEventListener('click', () => TEL.ouvrir());
$('#b-studio-voix').addEventListener('click', () => VO.clic('vo-studio'));
/** La petite fenêtre des mises à jour (public/maj.js) : une nouvelle version est sortie, ou vient d'être installée. */
const MAJ = creerMaj({
  api, note, esc, ic,
  peutMontrer: () => !document.querySelector('.tuto') && !feuilleOuverte() && !$('#voile-arret') && !ENR.actif(),
  occupe: () => !!(ui.claude?.en_cours || SRV.file?.en_cours || SRV.file?.attente?.length || ui.exportTache || ui.renduTache || ENR.actif()),
  discrete: () => ui.ecran === 'montage',
  surRedemarrage: () => voileMaj(),
  lien: (url) => api('POST', '/api/lien', {url}).catch((e) => note(e.message, true)),
});
const miniatures = creerAtelierMiniatures({api, note, esc, ic, feuille, fermerFeuille, JETON, moteurIA, nomIA, iaPrete,
  sequence: () => P.sequence, titre: () => P.sequences?.find((s) => s.id === P.sequence && P.sequences.length > 1)?.nom || P.titre,
  connexions: () => feuilleConnexions()});
const PUB = creerPublication({
  reels:ouvrirReels,
  calendrier:ouvrirCalendrier,
  api, note, esc, ic, ill, logo, JETON, NATIF, natif, copierTexte, choisirSurOrdinateur,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  prefs: {lire: (k, d) => prefs.lire(k, d), ecrire: (k, v) => prefs.ecrire(k, v)},
  nomIA: () => nomIA(), iaPrete: () => iaPrete(), qualiteIA: () => qualiteIA(), nomQualite: () => (qualiteIA() === 'rapide' ? 'Rapide' : 'Soigné'), claude: () => ui.claude,
  connexions: () => feuilleConnexions(),
  demanderIA, miniatures,
  lirePressePapiers: () => (NATIF ? demanderNatif('coller') : navigator.clipboard.readText()),
  /** Publie avec les textes relus dans « Partager » (le serveur reprend ceux du plan enregistré). */
  publier: async ({video, revision, projet_attendu, reseaux, visibilite, mode_instagram}) => {
    if (envoiDemande) return; // une demande part déjà : un double clic ne publie pas deux fois
    envoiDemande = true;
    try {
      await api('POST', '/api/claude/demander', {projet_attendu,moteur: moteurIA(), qualite: qualiteIA(), publier: {video, revision, reseaux, visibilite, mode_instagram, avec_plan: true}});
      montrerClaude();
      note(`${nomIA()} publie ta vidéo : suis-le dans la colonne de droite.`);
      await chargerClaude();
    } finally { finEnvoi(); }
  },
  surFermeture: () => { relireNotes(); if (ui.ecran === 'montage' && !ui.claude?.en_cours) chargerClaude(); },
});
const feuilleViralite = () => PUB.ouvrir(null, 'analyse');
const feuillePartager = () => PUB.ouvrir(null, 'partage');
const TUTO = creerTutoriel({api, esc, ic, ill, logo, nomIA: () => nomIA()});
/** Le tutoriel animé : à la première ouverture, puis quand on le redemande (menu Aide, bouton « ? »). */
function tutoriel(auto = false) {
  if (auto && (SRV.reglages?.tuto_vu || ui.tutoMontre || feuilleOuverte())) return;
  ui.tutoMontre = true;
  TUTO.ouvrir({surFin: () => {
    api('POST', '/api/reglages/interface', {tuto_vu: true}).catch(() => {});
    SRV.reglages = {...(SRV.reglages ?? {}), tuto_vu: true};
    if (ui.ecran === 'biblio') proposerConnexions();
  }});
}
/** Les espaces de travail : « Moi », chaque client, « Personne » ; leur métier, leur kit de marque, leur carnet (public/espaces.js). */
const ESP = creerEspaces({
  api, note, esc, ic, ill, logo, JETON,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  prefs: {lire: (k, d) => prefs.lire(k, d), ecrire: (k, v) => prefs.ecrire(k, v)},
  carnet: (id) => feuilleCarnet(id),
  choisirSurOrdinateur: (usage) => choisirSurOrdinateur(usage),
  // un client créé, renommé, recoloré ou retiré : la pastille du projet, ou les cartes de la bibliothèque, suivent
  surChangement: (d) => {
    if (ui.ecran === 'montage' && P) { rendreEspace(); chargerNotes(); }
    else if (ui.ecran === 'biblio' && ui.biblio && d?.espaces) { ui.biblio.espaces = d.espaces; rendreProjetsBiblio(); }
  },
});
/** « Ajouter une compétence » : celles que la personne trouve sur GitHub ou dans l'annuaire skills.sh (public/competences.js). */
const CP = creerCompetences({
  api, note, esc, ic, ill, logo,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
});
/** « Depuis mon Drive » : retrouver des rushes dans le Google Drive, par une phrase ou dossier par dossier, et les importer (public/drive.js). */
const DR = creerDrive({
  api, note, esc, ic, ill, logo,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  moteurIA: () => moteurIA(), nomIA: () => nomIA(), iaPrete: () => iaPrete(), connexions: () => feuilleConnexions(),
  systeme: () => SRV?.systeme ?? null,
  surImportLance: () => { if (ui.driveCarte && ui.driveCarte.etape !== 'pret') { ui.driveCarte = {...ui.driveCarte, etape: 'import'}; rendreClaude(); } },
  // un import est fini (feuille ouverte ou non) : les rushes arrivent dans les médias ; la demande qui les attendait peut partir
  surImportFini: async (x, {resume} = {}) => {
    if (!P || ui.ecran !== 'montage') return;
    await rafraichirMedias().catch(() => {});
    choisirPanneau('medias');
    if (!ui.src.id && x.ajoutes?.[0] && media(x.ajoutes[0])) chargerRush(x.ajoutes[0], null, null, false);
    if (ui.driveCarte && (x.ajoutes?.length ?? 0) + (x.deja ?? 0) > 0) {
      ui.driveCarte = {...ui.driveCarte, etape: 'pret', import: {ajoutes: x.ajoutes ?? [], deja: x.deja ?? 0, texte: x.texte}, resume: resume ?? null};
      rendreClaude();
    }
  },
  envoyerDemande: (message) => envoyerSansDetour(message),
});
/**
 * Plusieurs vidéos dans une timeline (public/sequences.js) : les onglets au-dessus de la timeline, « Créer toutes les
 * vidéos », et « Mettre dans ma timeline » sous les vidéos livrées par l'IA. Une autre vidéo arrive par poserVideo().
 */
// ——— La porte des IA (public/porte.js) : une IA branchée sur Dérush (l'app Claude, ChatGPT, Claude Code, Gemini, Cursor…)
// monte ici, geste par geste. Chaque geste passe par modifier() (un ⌘Z l'annule) et le projet est enregistré avant que
// l'IA ait sa réponse : ce qu'elle lit ensuite (une image du montage, la vidéo finale) est à jour.
const PORTE = creerPorte({
  rafraichirTexte:()=>{invaliderEtat();apresModif();},
  changerSequence: changerSequencePreparee,
  cleProjet: () => ui.cleProjet, demande: () => ui.claude?.en_cours?.debut ?? null,
  garderJournal:(sequence,entree)=>api('POST','/api/atelier-editorial/enregistrer_journal_fenetre',{sequence,entree}),
  lireJournal:async()=>(await api('POST','/api/atelier-editorial/lire_journal_fenetre',{})).donnees,
  jeton: JETON,
  rafraichirMedias,
  P: () => (ui.ecran === 'montage' && P ? P : null),
  media,
  pps: () => ui.pps,
  montrer: (t) => montrerDansTimeline(t),
  tete: () => prog.t,
  modifier: (fn) => modifier(fn),
  modifierStyle: (fn) => modifierStyle(fn, `porte.${Date.now()}`),
  apresFormat: () => { apresFormat(); rendreFormatTl(); },
  sauver: () => sauver(),
  sauverMaintenant: () => sauver(true),
  // pourquoi le dernier enregistrement a échoué (un passage protégé, le disque…), pour le dire à l'IA
  raisonNonEnregistre: () => nonEnregistre?.message ?? '',
  // la simulation d'un lot de gestes applique le même contrôle des passages protégés que la pose (modifier())
  gestesJuges: () => gestesJuges(),
  ancrer: (e) => ancrer(e),
  recaler: (e) => recaler(e),
  coupeProche: (t) => coupeProche(t),
  lire: () => progLire(),
  pause: () => progPause(),
  aller: (t) => progPositionner(t),
  annuler: (sens) => annuler(sens),
  historique: () => ({annuler: ui.annuler.length, refaire: ui.refaire.length}),
  importer: async (chemins) => { const r = await api('POST', '/api/medias', {chemins}); await rafraichirMedias(); return r; },
  // 12.2 : le montage à distance : une IA ouvre ou crée un projet comme la personne (enregistrer, fermer, ouvrir)
  ouvrirProjet: async (dossier) => {
    await quitterProjetPourIA();
    await api('POST', '/api/projets/ouvrir', {dossier});
    await demarrerEditeur();
    return {titre: P?.titre ?? null};
  },
  creerProjet: creerProjetPourIA,
  fiche: (id) => api('GET', `/api/medias/${id}/fiche`),
  api: (methode, url, corps) => api(methode, url, corps),
  // les gestes qui fabriquent un fichier, et le son détaché (Dérush 12) : les mêmes que les boutons de l'inspecteur
  gestes: {arret: (it, o) => arretSurImage(it, o), envers: (it) => aLEnvers(it), detacher: (it) => detacherSon(it)},
  egaliser: (ids) => egaliserSon(ids),
  calerSurLeTemps: (id) => calerSurLeTemps(id),
  // une IA a lancé « Créer la vidéo » : la fenêtre la suit comme si la personne avait cliqué
  evenement: (e) => {
    // 12.2 : une IA extérieure a confié le montage à l'IA de Dérush (demander_montage) : la colonne de l'IA la suit…
    if (e?.type === 'demande' && !ui.remplacee) { chargerClaude(); return; }
    // … ou importe des rushes depuis le Drive (importer_depuis_drive) : les médias se relisent à chaque arrivée
    if (e?.type === 'medias' && !ui.remplacee) { if (P) rafraichirMedias().catch(() => {}); return; }
    // 12.1 : une IA fabrique une animation (le bloc arrivera dans la piste des effets quand ses images seront prêtes)
    if (e?.type === 'animation' && !ui.remplacee) return note(`${e.ia ?? 'Une IA'} fabrique une animation${e.nom ? ` (« ${e.nom} »)` : ''} : elle se posera dans la timeline dès qu’elle sera prête.`);
    if (e?.type !== 'rendu' || !e.tache || ui.remplacee) return;
    // 12.1 : l'IA monte dans la timeline pendant une demande d'ici : sa vidéo arrivera dans la conversation, rien ne
    // s'ouvre par-dessus la timeline pendant qu'elle travaille encore
    if (ui.claude?.en_cours) return;
    ui.renduTache = e.tache;
    note(`${e.ia ?? 'Une IA'} crée la vidéo : elle s’affichera ici quand elle sera prête.`);
    suivreFile();
  },
});
const SQ = creerSequences({
  api, note, esc, ic,
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(),
  projet: () => (ui.ecran === 'montage' ? P : null), cleProjet: () => ui.cleProjet,
  dureeOuverte: () => seq.duree, dureeDe: ({montage, sortie}) => sequence({montage, sortie}).duree, formats: () => FORMATS,
  sauver: () => sauver(true), poser: (projet) => poserVideo(projet), recharger: () => relireProjet(),
  // pendant une prise (micro, webcam), la vidéo ouverte ne change pas : la prise y sera posée
  bloque: () => (ENR.actif() ? 'Un enregistrement est ouvert : arrête-le ou ferme-le d’abord.' :
    envoiDemande ? 'Une demande part vers le monteur. Réessaie dans un instant.' : null),
  avantRendu: () => arreterLecture(), rendreIA: () => rendreClaude(), nomIA: (m) => nomIA(m),
  reseaux: () => { const s = styleDuProjet(); return Object.entries(PLATEFORMES).map(([k, x]) => ({k, nom: x.nom, choisi: s.plateforme === k})); },
  resumeOuverte: () => resumeVideoOuverte(), moteurRendu: () => SRV.moteurs?.rendu ?? null, creerOuverte: lancerRenduOuvert,
  file: () => SRV.file, suivreFile: () => suivreFile(), voirRendu: (t, retour) => afficherRendu(t, {retour}),
  ouvrirChemin: (chemin) => api('POST', '/api/ouvrir', {chemin}).catch((e) => note(e.message, true)),
  libre: () => ui.ecran === 'montage' && !resultatDoitAttendre(),
});
/** Le tableau de bord : les vidéos livrées, leurs vues, la recette qui marche, les séries, par espace (public/tableau.js). */
const TB = creerTableau({
  api, note, esc, ic, ill, logo, copierTexte,
  prefs: {lire: (k, d) => prefs.lire(k, d), ecrire: (k, v) => prefs.ecrire(k, v)},
  feuille: (html, large) => feuille(html, large), fermerFeuille: () => fermerFeuille(), feuilleOuverte: () => feuilleOuverte(),
  nomIA: (m) => nomIA(m), moteurIA: () => moteurIA(),
  // ouvrir un projet depuis le tableau : on enregistre celui qui est ouvert, le tableau se ferme, l'éditeur arrive
  ouvrirProjet: async (dossier) => { if (P) await sauver(true).catch(() => {}); TB.fermer(); await ouvrirProjet(dossier); },
  nouveauProjet: async (x) => { TB.fermer(); if (P) await sauver(true).catch(() => {}); return feuilleNouveauProjet(x ?? {}); },
  reglerEspace: (id) => ESP.feuilleEspace(id),
  carnet: (id) => feuilleCarnet(id),
  couleurEspace: (e) => couleurEspace(e),
  connexions: () => feuilleConnexions(), guideTreg: (apres) => PUB.guideTreg(apres), profil: () => CR.ouvrir(),
});

// Une petite porte d'entrée pour piloter l'interface depuis la console du navigateur (essais, automatisation).
window.derush = {
  aller: (t) => { progPause(); if (ui.mode !== 'montage') definirMode('montage'); progPositionner(t); },
  lire: () => progLire(), pause: () => progPause(), temps: () => prog.t, duree: () => seq.duree,
  ajouterEffet: (modele, t = null) => ajouterEffet(modele, t), selectionner: (id) => selectionner({type: indication(id) ? 'indic' : 'item', id}),
  projet: () => P, style: () => styleDuProjet(),
  importer: async (chemins) => { const r = await api('POST', '/api/medias', {chemins}); await rafraichirMedias(); return r; },
  // 12.2 : le montage à distance : une IA ouvre ou crée un projet comme la personne (enregistrer, fermer, ouvrir)
  ouvrirProjet: async (dossier) => {
    await quitterProjetPourIA();
    await api('POST', '/api/projets/ouvrir', {dossier});
    await demarrerEditeur();
    return {titre: P?.titre ?? null};
  },
  creerProjet: creerProjetPourIA,
  enregistrer: (genre) => (genre === 'camera' ? ENR.camera() : genre === 'voix' ? ENR.voix() : ENR.ouvrir()), enregistre: () => ENR.actif(),
  claude: () => ui.claude, ecrire: (texte) => { montrerClaude(); ui.brouillon = texte; const ta = $('#cl-texte'); if (ta) { ta.value = texte; majEnvoi(); } }, envoyer: () => envoyerDemande(),
  vue: (v, n, k) => montrerVue(v, n, k), ui: () => ui,
  maj: () => ({...(MAJ.etat() ?? {}), visible: MAJ.visible()}), majRegarder: () => MAJ.regarder(),
  publication: (nom, onglet) => PUB.ouvrir(nom, onglet), guideTreg: () => PUB.guideTreg(), tutoriel: () => tutoriel(),
  api: (methode, url, corps) => api(methode, url, corps), // les appels au serveur, comme l'interface les fait (essais)
  // 11.0 — pour les essais : la sélection des médias, la fiche d'un média, la disposition
  choisirMedias: (ids) => { ui.selMedias = new Set(ids); majSelMedias(); return [...ui.selMedias]; }, mediasChoisis: () => [...ui.selMedias],
  poserMedias: (ids) => poserMedias(ids), fiche: (id) => feuilleRush(media(id)), voixClaire: (ids) => feuilleVoixClaire(ids), dispo: () => ui.dispo,
  // le zoom appliqué tout de suite (pour mesurer son coût dans les essais)
  zoomer: (v, centre) => { zoomer(v, centre); appliquerZoom(); },
  joindre: (chemins) => joindreChemins(chemins), studio: () => ui.studio, creerOnglet: () => choisirPanneau('creer'),
  // 13 — Dérush apprend de toi : les espaces, le tableau de bord, les notes des vidéos livrées (essais)
  tableau: (o) => TB.ouvrir(o ?? {}), espaces: () => ESP.feuilleEspaces(), espace: () => ui.espace, notes: () => ui.notes,
  competences: (o) => CP.ouvrir(o ?? {}),
  // « Depuis mon Drive » (essais) : la feuille, et la carte de la colonne de l'IA
  drive: (o) => DR.ouvrir(o ?? {}), driveCarte: () => ui.driveCarte,
  // la voix off proposée (essais) : son état, le relire, la feuille des questions ; relire la conversation
  voixOff: {etat: () => VO.etat(), charger: () => VO.charger(), ouvrir: (o) => VO.ouvrir(o ?? {}), enPrise: () => VO.enPrise(), poser: (e) => VO.poser(e)},
  relireIA: relireClaudeEnSuite,
  // les vidéos de la timeline (essais) : la liste, la vidéo ouverte, les gestes des onglets, celles de l'IA
  videos: {liste: () => SQ.videos(), ouverte: () => P?.sequence ?? null, activer: (id) => SQ.activer(id), ajouter: (o) => SQ.ajouter(o ?? {}),
    renommer: (id) => SQ.renommer(id), supprimer: (id) => SQ.supprimer(id), ordonner: (ids) => SQ.ordonner(ids), creer: (choix) => feuilleCreer(choix ?? null),
    depuisIA: (o) => SQ.depuisIA(o ?? {}), historique: () => ({annuler: ui.annuler.length, refaire: ui.refaire.length})},
  // 12.0 — la porte des IA (essais) : jouer un geste comme une IA, l'état de la boucle, le curseur de l'IA
  porte: {jouer: (nom, args, ia) => PORTE.jouer(nom, args, ia), etat: () => PORTE.etat(), gestes: () => PORTE.gestes()},
  nouveauProjet: (o) => feuilleNouveauProjet(o ?? {}), carnet: (id) => feuilleCarnet(id), pourQui: () => changerEspaceProjet(),
  // — pour la fenêtre native (outils/coque-mac.swift) —
  /**
   * Avant de quitter : on enregistre, et on dit si un travail est en cours (rendu, IA). `enregistre` est faux quand le
   * montage n'a pas pu l'être, et `raison` dit pourquoi : à la fenêtre native de prévenir avant de fermer.
   */
  avantDeQuitter: async () => {
    let enregistre = true;
    try { if (P) enregistre = await sauver(true) !== false; } catch { enregistre = false; }
    let occupe = !!(SRV.file?.en_cours || SRV.file?.attente?.length || ui.claude?.en_cours);
    try { occupe = !!(await fetch('/api/ping').then((r) => r.json())).occupe; } catch { /* serveur arrêté */ }
    return {occupe, enregistre, ...(enregistre ? {} : {raison: nonEnregistre?.message ?? ''})};
  },
  eteindre: () => api('POST', '/api/quitter').catch(() => {}),
  /** Des fichiers posés sur l'icône de Dérush : importés dans le projet ouvert. */
  ouvrirFichiers: (chemins) => (P && ui.ecran === 'montage' ? importerChemins(chemins) : note('Ouvre d’abord un projet : tes fichiers iront dedans.')),
  /** Les menus de l'app (Fichier, Présentation, Aide…). */
  menu: (action) => {
    const projet = () => (P && ui.ecran === 'montage' ? true : (note('Ouvre d’abord un projet.'), false));
    const M = {
      reglages: () => feuilleReglages(), connexions: () => feuilleConnexions(), aide: () => feuilleAide(), tutoriel: () => tutoriel(),
      profil: () => CR.ouvrir(), accueil: () => CR.accueil(),
      soutenir: () => ASSO.soutenir(), contact: () => ASSO.contact(), bug: () => ASSO.bug(),
      tableau: () => TB.ouvrir({espace: ui.ecran === 'montage' ? (ui.espace?.id ?? P?.espace ?? null) : null}), espaces: () => ESP.feuilleEspaces(), competences: () => CP.ouvrir(),
      nouveau: async () => { if (P) { await sauver(true).catch(() => {}); } feuilleNouveauProjet(); },
      bibliotheque: () => { if (ui.ecran === 'montage') $('#b-biblio').click(); },
      importer: () => projet() && feuilleImporter(),
      drive: () => projet() && DR.ouvrir(),
      'creer-video': () => projet() && feuilleCreer(),
      'creer-toutes': () => projet() && feuilleCreer('toutes'),
      viralite: () => projet() && feuilleViralite(),
      partager: () => projet() && feuillePartager(),
      dossier: () => projet() && api('POST', '/api/ouvrir', {chemin: SRV.racine}).catch((e) => note(e.message, true)),
      ia: () => projet() && montrerClaude(true),
      'tout-voir': () => projet() && toutVoir(),
    };
    if (feuilleOuverte() && !['aide', 'tutoriel', 'reglages', 'connexions', 'accueil', 'espaces'].includes(action)) fermerFeuille();
    return M[action]?.();
  },
};
demarrer().catch((err) => {
  if (err.connexionInterrompue) { demarrageInterrompu = true; verifierConnexion(); return; }
  if ($('#voile-arret')) return;
  document.body.innerHTML = `<div style="padding:40px;color:#fff;font:15px -apple-system,system-ui">Dérush n’a pas pu démarrer : ${esc(err.message)}</div>`;
});
