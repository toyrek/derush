import {creerVisualiseur} from './signal.js';

// Cette page doit tourner sur un téléphone d'il y a quelques années : pas d'écriture plus récente que « ?. » et « ?? ».
const el = (id) => document.getElementById(id);
// La page a démarré : l'aide prévue pour un navigateur qui ne la lance pas n'a plus lieu d'être.
el('aide-depart').hidden = true;
let invitation = '';
try {
  const fragment = location.hash.slice(1);
  invitation = fragment || sessionStorage.getItem('derush-invitation') || '';
  if (fragment) {
    sessionStorage.setItem('derush-invitation', fragment);
    history.replaceState(null, '', location.pathname);
  }
} catch { invitation = invitation || location.hash.slice(1); }
const [id, cle] = invitation.split('.');
const audio = el('audio'), consoleVoix = el('console');
const signal = creerVisualiseur(el('onde'), el('niveau'));
const message = (texte) => { el('etat').textContent = texte; };
const microDisponible = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
let seance = null, n = 0, brouillon = null, basePrise = '-', actif = false, vue = 0, db;
let sauveLocalement = false, revision = '';
// Un brouillon à réécouter et une prise dont on a déjà demandé l'envoi ne sont pas interchangeables.
const attenteEnvoi = new Set();
const secondesLisibles = (s) => Number(s.toFixed(1)).toLocaleString('fr-FR') + ' s';
const dureeVisee = (p) => p.duree || Math.max(1, p.texte.trim().split(/\s+/).length / 2.5);
let priseVisible = null, mesureVisible = null, urlAudio = '';
const autre = el('autre');
let urlAutre = '';
audio.addEventListener('play', () => autre.pause());
autre.addEventListener('play', () => audio.pause());
let preparation = null, rec = null, flux = null, depart = 0, horloge = null;
// Après un refus du micro, le choix d'un fichier reste proposé d'une phrase à l'autre, tant que le micro n'a pas marché.
let microRefuse = false;

const INJOIGNABLE = 'Impossible de joindre le studio. Vérifie ta connexion. Si elle marche, l’ordinateur de montage est peut-être éteint : préviens la personne qui t’a envoyé ce lien.';
const STUDIO_ETEINT = 'Le studio ne répond plus : l’ordinateur de montage est peut-être éteint ou en veille. Préviens la personne qui t’a envoyé ce lien, puis réessaie.';
// Pourquoi Dérush redemande une phrase (les codes viennent du relais).
const RAPPELS = {
  illisible: 'Dérush n’a pas pu lire ta prise de cette phrase. Peux-tu la refaire ?',
  courte: 'Ta prise de cette phrase était trop courte. Peux-tu la refaire en entier ?',
  longue: 'Ta prise de cette phrase dépassait deux minutes. Peux-tu la refaire plus courte ?',
  refaire: 'Dérush te redemande cette phrase. Peux-tu la refaire ?',
};
const rappel = (code) => (Object.prototype.hasOwnProperty.call(RAPPELS, code) ? RAPPELS[code] : RAPPELS.refaire);

function ouvrirBase() {
  if (!db) {
    db = new Promise((ok, ko) => {
      const q = indexedDB.open('derush-prises-v1', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('prises');
      q.onsuccess = () => ok(q.result);
      q.onerror = () => ko(q.error);
    });
  }
  return db;
}

async function stocker(clePrise, operation, valeur) {
  const base = await ouvrirBase();
  const tx = base.transaction('prises', operation === 'get' ? 'readonly' : 'readwrite');
  const s = tx.objectStore('prises');
  const action = operation === 'put' ? s.put(valeur, clePrise) : s[operation](clePrise);
  return new Promise((ok, ko) => {
    tx.oncomplete = () => ok(action.result);
    tx.onerror = tx.onabort = () => ko(tx.error);
  });
}

// Si un autre onglet a réenregistré la même phrase entre-temps, son brouillon doit rester disponible.
async function modifierBrouillon(index, version, changement) {
  const base = await ouvrirBase(), tx = base.transaction('prises', 'readwrite');
  const prises = tx.objectStore('prises'), k = id + '/' + index, lire = prises.get(k);
  let modifie = false;
  return new Promise((ok, ko) => {
    lire.onsuccess = () => {
      const ancien = lire.result;
      if (!ancien || (ancien.revision || '') !== version) return;
      if (changement) prises.put({...ancien, ...changement}, k);
      else prises.delete(k);
      modifie = true;
    };
    tx.oncomplete = () => ok(modifie);
    tx.onerror = tx.onabort = () => ko(tx.error);
  });
}

async function phraseEnBrouillon() {
  const base = await ouvrirBase(), prises = base.transaction('prises').objectStore('prises');
  const q = prises.openCursor(IDBKeyRange.bound(id + '/', id + '/\uffff'));
  return new Promise((ok, ko) => {
    let premiere = -1;
    q.onsuccess = () => {
      const ligne = q.result;
      if (!ligne) { ok(premiere); return; }
      const index = Number(ligne.key.split('/')[1]);
      if (seance.phrases[index] && ligne.value.expire > Date.now()) {
        if (ligne.value.aEnvoyer) attenteEnvoi.add(index);
        else if (premiere < 0 || index < premiere) premiere = index;
      }
      ligne.continue();
    };
    q.onerror = () => ko(q.error);
  });
}

// Un appel au studio, réponse lue comprise. Le délai s'allonge avec le poids de ce qui voyage (`octets`) : une
// longue prise doit passer sur une connexion lente, et une réponse qui cale ne laisse pas les boutons grisés.
async function appel(route = '', {octets = 0, lire = 'json', ...options} = {}) {
  const controle = new AbortController(), limite = setTimeout(() => controle.abort(), 60000 + octets / 20);
  try {
    const r = await fetch('/seance/' + id + route, {
      ...options, headers: {Authorization: 'Bearer ' + cle, ...options.headers}, cache: 'no-store', signal: controle.signal,
    });
    if (r.ok) return await (lire === 'blob' ? r.blob() : r.json());
    const j = await r.json().catch(() => ({}));
    // Sans message du studio, la réponse vient d'ailleurs : du relais Internet, quand l'ordinateur de montage ne répond plus.
    throw Object.assign(new Error(j.erreur || (r.status >= 500 ? STUDIO_ETEINT : 'Le studio a refusé cette demande. Recharge la page.')), {statut: r.status});
  } catch (e) {
    if (e.statut) throw e;
    throw new Error(controle.signal.aborted ? 'Le studio met trop de temps à répondre. Vérifie ta connexion, puis réessaie.' : INJOIGNABLE);
  } finally { clearTimeout(limite); }
}

const modes = {
  repos: ['Micro en veille', 'Départ après 3 secondes'],
  fichier: ['Importer une prise', 'Choisis un fichier audio ci-dessous'],
  autorisation: ['Ouverture du micro…', 'Autorise le micro sur ton téléphone'],
  decompte: ['Prépare-toi', 'Décompte avant la prise'],
  direct: ['Enregistrement', 'Signal du micro'],
  ecoute: ['Réécoute de la prise', 'Forme d’onde'],
};
function mode(nom) {
  if (nom === 'repos' && !microDisponible()) nom = 'fichier';
  consoleVoix.dataset.phase = nom;
  el('mode-voix').textContent = modes[nom][0];
  el('legende').textContent = modes[nom][1];
  el('compte').hidden = nom !== 'decompte';
  el('temps').textContent = '00:00';
}

function tempsLisible(secondes) {
  const s = Math.max(0, Math.floor(secondes));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function suivreLecture() {
  if (consoleVoix.dataset.phase !== 'ecoute') return;
  const total = signal.placer(audio.currentTime, audio.duration);
  el('temps').textContent = tempsLisible(audio.currentTime) + (total ? ' / ' + tempsLisible(total) : '');
}
for (const evenement of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'ended']) audio.addEventListener(evenement, suivreLecture);

function fermerComparaison() {
  if (!urlAutre) return;
  autre.pause();
  autre.removeAttribute('src');
  autre.load();
  URL.revokeObjectURL(urlAutre);
  urlAutre = '';
  el('ici').hidden = el('comparaison').hidden = true;
}

function liberer() {
  fermerComparaison();
  el('conseil').hidden = true;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  audio.hidden = true;
  if (urlAudio) URL.revokeObjectURL(urlAudio);
  urlAudio = '';
  priseVisible = mesureVisible = null;
  signal.effacer();
  mode('repos');
}

function retrouverApercu() {
  if (!priseVisible) {
    signal.effacer();
    mode('repos');
    return;
  }
  audio.hidden = false;
  mode('ecoute');
  const prise = priseVisible;
  void signal.lirePrise(prise, mesureVisible).then((bilan) => {
    if (prise !== priseVisible || consoleVoix.dataset.phase !== 'ecoute') return;
    suivreLecture();
    if (!bilan) return;
    const p = seance.phrases[n];
    const depasse = p.duree && bilan.audible > p.duree + Math.max(.25, p.duree * .1);
    const conseil = el('conseil');
    conseil.hidden = !bilan.alerte && !depasse;
    conseil.textContent = bilan.alerte || (depasse
      ? 'Son sur ' + secondesLisibles(bilan.audible) + ' pour ' + secondesLisibles(p.duree) + ' prévues. Tu peux raccourcir ou garder ce rythme.'
      : '');
  });
  suivreLecture();
}

function ecouter(blob, mesure = null) {
  liberer();
  priseVisible = blob;
  mesureVisible = mesure;
  urlAudio = URL.createObjectURL(blob);
  audio.src = urlAudio;
  retrouverApercu();
}
const manquante = () => seance.phrases.findIndex((_, i) => !seance.prises[i] && !attenteEnvoi.has(i));

function montrerSommaire(ouvert) {
  el('liste').hidden = !ouvert;
  el('sommaire').setAttribute('aria-expanded', String(ouvert));
  if (ouvert) {
    const boutons = seance.phrases.map((p, index) => {
      const b = document.createElement('button');
      const statut = attenteEnvoi.has(index) ? 'Sur le téléphone' : seance.prises[index] ? 'Gardée'
        : seance.a_refaire?.[index] ? 'À refaire' : 'À lire';
      for (const texte of [String(index + 1).padStart(2, '0'), p.texte, statut]) {
        const lib = document.createElement('span');
        lib.textContent = texte;
        b.appendChild(lib);
      }
      b.dataset.etat = statut;
      if (index === n) b.setAttribute('aria-current', 'step');
      b.onclick = () => changerPhrase(index);
      return b;
    });
    const liste = el('liste');
    liste.textContent = '';
    boutons.forEach((b) => liste.appendChild(b));
    const courant = boutons[n];
    liste.scrollTop = courant.offsetTop - liste.clientHeight / 2;
  }
}

function changerPhrase(index) {
  if (actif || rec || preparation || (brouillon && !attenteEnvoi.has(n)) || !seance.phrases[index]) return;
  montrerSommaire(false);
  n = index;
  void afficher();
}

function montrerEnvois() {
  const nombre = attenteEnvoi.size;
  el('reprise').hidden = !nombre && navigator.onLine !== false;
  el('connexion').textContent = nombre ? (nombre > 1 ? nombre + ' prises en attente sur ce téléphone.' : 'Une prise en attente sur ce téléphone.')
    + ' Tu peux continuer la lecture. Reprends les envois ici dès que la connexion revient.'
    : 'Hors connexion. Reste sur cette page, tu peux continuer à enregistrer.';
  el('synchroniser').hidden = !nombre;
}
window.addEventListener('online', montrerEnvois);
window.addEventListener('offline', montrerEnvois);
el('sommaire').onclick = () => montrerSommaire(el('liste').hidden);
el('liste').onkeydown = (e) => {
  if (e.key === 'Escape') { montrerSommaire(false); el('sommaire').focus(); }
};

// Le choix d'un fichier, et le moyen de sortir d'une messagerie qui bloque le micro, se montrent ensemble.
function montrerSecours() {
  const utile = !microDisponible() || microRefuse;
  el('secours').hidden = !utile;
  el('aide-micro').hidden = !utile;
}

function boutons() {
  if (!seance) return;
  const occupe = actif || !!rec || !!preparation;
  const enPrise = !!(rec || preparation);
  const aEcouter = !!(brouillon || seance.prises[n]);
  el('micro').hidden = !microDisponible();
  el('micro').disabled = actif;
  el('micro').classList.toggle('alternative', !enPrise && aEcouter);
  el('lib-micro').textContent = preparation ? 'Annuler' : rec ? 'Arrêter' : aEcouter ? 'Refaire la prise' : 'Enregistrer ma voix';
  const surPlace = occupe || (!!brouillon && !attenteEnvoi.has(n));
  el('avant').disabled = surPlace || n === 0;
  el('apres').disabled = surPlace || n === seance.phrases.length - 1;
  el('sommaire').disabled = surPlace;
  el('synchroniser').disabled = surPlace;
  el('ici').hidden = el('comparaison').hidden = enPrise || !urlAutre;
  el('lib-garde').textContent = urlAutre ? 'Utiliser ma prise' : 'Garder cette prise';
  el('jeter').textContent = urlAutre ? 'Garder l’autre' : 'Abandonner cette prise';
  if (surPlace) montrerSommaire(false);
  montrerEnvois();
  for (const nom of ['garder', 'jeter']) {
    el(nom).hidden = !brouillon || enPrise;
    el(nom).disabled = occupe;
  }
  el('fichier').disabled = occupe;
  el('terminer').hidden = attenteEnvoi.size > 0 || manquante() !== -1 || !!brouillon || enPrise;
  el('terminer').disabled = occupe;
  // L'envoi est définitif : c'est dit sous le bouton, sans demander un deuxième appui.
  el('note-envoi').hidden = el('terminer').hidden;
}

// `verifie` : la personne vient de demander où en est sa voix ; la réponse doit se voir même si rien n'a changé.
function fin(recue, verifie = false) {
  ++vue;
  liberer();
  el('lecture').hidden = true;
  el('attente').hidden = false;
  el('attente').setAttribute('data-fini', '');
  el('icone-attente').setAttribute('href', '#i-coche');
  el('titre-attente').textContent = 'Merci pour ta voix !';
  const heure = new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
  el('message').textContent = recue ? 'Dérush a reçu ta voix off. Tu peux fermer cette page.'
    : verifie ? 'Ta voix off est bien envoyée, mais Dérush ne l’a pas encore rangée (vérifié à ' + heure + '). L’ordinateur de montage est peut-être éteint : rien n’est perdu.'
      : 'Ta voix off a été envoyée. Tu peux fermer cette page, mais garde ce lien : si une phrase est à refaire, il te la redemandera.';
  el('recharger').hidden = recue;
  el('recharger').textContent = 'Vérifier la réception';
  el('titre-attente').focus({preventScroll: true});
}

function actualiserProgression() {
  const gardees = Object.keys(seance.prises).length, total = seance.phrases.length;
  el('progression').max = total;
  el('progression').value = gardees;
  el('avancement').textContent = gardees + ' / ' + total + (total > 1 ? ' prises gardées' : ' prise gardée');
}

async function afficher() {
  const version = ++vue, p = seance.phrases[n], total = seance.phrases.length;
  liberer();
  brouillon = null;
  sauveLocalement = false;
  basePrise = seance.prises[n]?.hash ?? '-';
  el('titre').textContent = seance.titre;
  el('narrateur').hidden = !seance.narrateur;
  el('narrateur').textContent = seance.narrateur ? 'Voix de ' + seance.narrateur : '';
  el('compteur').textContent = 'Phrase ' + (n + 1) + ' / ' + total;
  el('cible').textContent = (p.duree ? 'Cible ' : '≈ ') + secondesLisibles(dureeVisee(p));
  el('suite').hidden = !seance.phrases[n + 1];
  el('suite').textContent = seance.phrases[n + 1] ? 'Ensuite · ' + seance.phrases[n + 1].texte : '';
  actualiserProgression();
  // Dérush a redemandé cette phrase : la raison s'affiche tant qu'elle n'a pas de nouvelle prise gardée.
  const motif = !seance.prises[n] && seance.a_refaire ? seance.a_refaire[n] : null;
  el('rappel').hidden = !motif;
  el('rappel').textContent = motif ? rappel(motif) : '';
  el('phrase').textContent = p.texte;
  el('ton').textContent = p.ton;
  el('pause').textContent = p.pause;
  el('bloc-ton').hidden = !p.ton;
  el('bloc-pause').hidden = !p.pause;
  el('direction').hidden = !p.ton && !p.pause;
  el('lecture').hidden = false;
  el('attente').hidden = true;
  montrerSecours();
  actif = true;
  boutons();
  message('');
  try {
    const garde = await stocker(id + '/' + n, 'get').catch(() => null);
    if (version !== vue) return;
    if (garde?.blob && garde.expire > Date.now()) {
      brouillon = garde.blob;
      revision = garde.revision || '';
      sauveLocalement = true;
      if (garde.aEnvoyer) attenteEnvoi.add(n);
      basePrise = garde.base;
      ecouter(brouillon);
      message(garde.aEnvoyer ? 'Tu peux réessayer l’envoi ou refaire la prise.' : 'Ta prise est sur ce téléphone. Tu peux l’écouter avant de la garder.');
    } else if (seance.prises[n]) {
      const b = await appel('/prise/' + n, {lire: 'blob', octets: seance.prises[n].taille || 0});
      if (version !== vue) return;
      ecouter(b);
      message('Prise gardée. Tu peux l’écouter ou la refaire.');
    }
  } catch (e) { if (version === vue) message(e.message); }
  finally {
    if (version === vue) {
      actif = false;
      boutons();
      el('phrase').focus({preventScroll: true});
    }
  }
}

function premiersOctets(blob) {
  return new Promise((ok) => {
    const lecteur = new FileReader();
    lecteur.onload = () => ok(new Uint8Array(lecteur.result));
    lecteur.onerror = () => ok(null);
    lecteur.readAsArrayBuffer(blob.slice(0, 12));
  });
}

// Les mêmes signatures que le studio : autant refuser tout de suite un fichier qu'il renverrait au moment de le garder.
async function formatReconnu(blob) {
  const o = await premiersOctets(blob);
  if (!o) return true; // lecture impossible ici : le studio tranchera
  const texte = (a, b) => String.fromCharCode.apply(null, o.subarray(a, b));
  return texte(4, 8) === 'ftyp' || (o[0] === 0x1a && o[1] === 0x45 && o[2] === 0xdf && o[3] === 0xa3)
    || texte(0, 4) === 'OggS' || (texte(0, 4) === 'RIFF' && texte(8, 12) === 'WAVE');
}

// La durée d'un fichier choisi, quand ce navigateur sait la lire ; sinon null, et Dérush la contrôlera à la réception.
function dureeDe(blob) {
  return new Promise((ok) => {
    const essai = document.createElement('audio'), url = URL.createObjectURL(blob);
    let limite = 0;
    const finir = (d) => {
      clearTimeout(limite);
      essai.removeAttribute('src');
      URL.revokeObjectURL(url);
      ok(Number.isFinite(d) && d > 0 ? d : null);
    };
    limite = setTimeout(() => finir(null), 4000);
    essai.preload = 'metadata';
    essai.onloadedmetadata = () => finir(essai.duration);
    essai.onerror = () => finir(null);
    essai.src = url;
  });
}

// Une prise vide, trop lourde, illisible ou hors durée est refusée ici, avec sa raison : sinon elle ne le serait
// qu'au moment de la garder, ou plus tard encore, quand Dérush la redemanderait.
async function prendre(blob, mesure = null, {fichier = false, secondes = null} = {}) {
  if (!blob || !blob.size) throw new Error(fichier ? 'Ce fichier est vide. Choisis-en un autre.' : 'Le micro n’a rien enregistré. Vérifie qu’il n’est pas coupé, puis recommence.');
  if (blob.size > 8 * 1024 * 1024) throw new Error(fichier ? 'Ce fichier dépasse 8 Mo. Choisis une prise plus courte.' : 'Cette prise est trop lourde. Refais-la plus courte.');
  if (!await formatReconnu(blob)) {
    throw new Error(fichier ? 'Ce fichier n’est pas reconnu (un MP3, par exemple). Choisis un enregistrement M4A, MP4, WebM, Ogg ou WAV.'
      : 'Ce navigateur enregistre dans un format que le studio ne lit pas. Choisis plutôt une prise audio faite avec ton téléphone.');
  }
  const duree = secondes !== null ? secondes : fichier ? await dureeDe(blob) : null;
  if (duree !== null && duree < 0.3) throw new Error(fichier ? 'Ce fichier est trop court pour une phrase.' : 'Cette prise est trop courte. Appuie sur Arrêter après avoir lu toute la phrase.');
  if (duree !== null && duree > 120) throw new Error('Cette prise dépasse deux minutes. Choisis-en une plus courte.');
  brouillon = blob;
  sauveLocalement = false;
  attenteEnvoi.delete(n);
  ecouter(blob, mesure);
  try {
    revision = Date.now() + '-' + Math.random();
    await stocker(id + '/' + n, 'put', {blob, base: basePrise, expire: seance.expire, revision});
    sauveLocalement = true;
    message('Écoute ta prise, puis garde-la ou recommence.');
  } catch { message('Écoute et garde ta prise avant de quitter cette page.'); }
  boutons();
}

function couperMicro() {
  clearInterval(horloge);
  horloge = null;
  flux?.getTracks().forEach(piste => piste.stop());
  flux = null;
}

function annulerPreparation(texte = 'Prise annulée.') {
  if (!preparation) return;
  clearTimeout(preparation.minuteur);
  preparation = null;
  couperMicro();
  retrouverApercu();
  message(texte);
  boutons();
}

function arreterPrise() {
  if (rec?.state !== 'recording') return;
  actif = true;
  boutons();
  rec.stop();
  couperMicro();
}

function demarrerPrise() {
  const formats = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  const mime = formats.find(x => MediaRecorder.isTypeSupported?.(x));
  const appareil = new MediaRecorder(flux, mime ? {mimeType: mime, audioBitsPerSecond: 128000} : undefined);
  const morceaux = [];
  let echec = false, arretAuto = false, prevenu = false;
  appareil.ondataavailable = e => { if (e.data.size) morceaux.push(e.data); };
  appareil.onerror = () => {
    echec = true;
    arreterPrise();
    message('La prise a été interrompue. Tu peux recommencer.');
  };
  appareil.onstop = async () => {
    rec = null;
    actif = true;
    couperMicro();
    const secondes = (performance.now() - depart) / 1000;
    const mesure = signal.finirPrise(secondes);
    try {
      if (echec) retrouverApercu();
      else {
        await prendre(new Blob(morceaux, {type: appareil.mimeType || morceaux[0]?.type}), mesure, {secondes});
        if (arretAuto) message('La prise s’est arrêtée toute seule à 1 min 55, la durée maximale d’une phrase. Écoute-la, ou refais-la plus courte.');
      }
    } catch (e) { retrouverApercu(); message(e.message); }
    finally { actif = false; boutons(); }
  };
  // Le décompte est terminé avant le premier échantillon de la prise.
  appareil.start(500);
  preparation = null;
  rec = appareil;
  depart = performance.now();
  signal.debutPrise();
  mode('direct');
  message('Parle maintenant.');
  boutons();
  horloge = setInterval(() => {
    const secondes = (performance.now() - depart) / 1000;
    el('temps').textContent = tempsLisible(secondes);
    const cible = seance.phrases[n].duree;
    if (cible) el('legende').textContent = secondes > cible ? 'Cible dépassée · continue' : 'Reste ' + secondesLisibles(cible - secondes);
    if (secondes >= 100 && !prevenu) {
      prevenu = true;
      message('Encore quelques secondes : la prise s’arrête toute seule à 1 min 55.');
    }
    if (secondes >= 115) {
      arretAuto = true;
      arreterPrise();
    }
  }, 200);
}

function compter(p, secondes) {
  if (preparation !== p) return;
  if (document.hidden) { annulerPreparation(); return; }
  if (!secondes) {
    try { demarrerPrise(); }
    catch {
      microRefuse = true;
      annulerPreparation('Le micro ne démarre pas. Réessaie ou choisis une prise audio.');
      montrerSecours();
    }
    return;
  }
  if (secondes === 3) {
    mode('decompte');
    message('Lis la phrase à la fin du décompte.');
  }
  el('compte').textContent = String(secondes);
  p.minuteur = setTimeout(() => compter(p, secondes - 1), 1000);
}

async function micro() {
  if (preparation) { annulerPreparation(); return; }
  if (rec) { arreterPrise(); return; }
  if (actif || !microDisponible()) return;
  const p = {};
  preparation = p;
  audio.pause();
  autre.pause();
  audio.hidden = true;
  signal.armer();
  mode('autorisation');
  message('');
  boutons();
  try {
    const entree = await navigator.mediaDevices.getUserMedia({video: false, audio: {echoCancellation: true}});
    if (preparation !== p) { entree.getTracks().forEach(piste => piste.stop()); return; }
    flux = entree;
    microRefuse = false;
    montrerSecours();
    signal.brancher(flux);
    flux.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (flux !== entree) return;
      if (preparation) annulerPreparation('Le micro a été déconnecté.');
      else arreterPrise();
    }, {once: true});
    compter(p, 3);
  } catch (e) {
    if (preparation !== p) return;
    microRefuse = true;
    annulerPreparation(e.name === 'NotAllowedError' ? 'Autorise le micro dans ton navigateur, ou choisis une prise audio.' : 'Le micro est indisponible. Réessaie ou choisis une prise audio.');
    montrerSecours();
  }
}

async function deposer(index, blob, base, version) {
  const r = await appel('/prise/' + index, {method: 'PUT', body: blob, headers: {'If-Match': base}, octets: blob.size});
  seance.prises[index] = r.prise;
  if (seance.a_refaire) delete seance.a_refaire[index];
  attenteEnvoi.delete(index);
  await modifierBrouillon(index, version, null).catch(() => {});
}

// Une deuxième personne ou un autre onglet a déjà gardé cette phrase.
// Retirer le brouillon de la file avant de proposer un choix. Le prochain envoi
// vérifiera à nouveau la prise entendue, même si le studio a changé entre-temps.
async function comparerPrises(erreur) {
  let actuelle;
  try { actuelle = await appel(); } catch { message(erreur.message); return; }
  seance = actuelle;
  if (seance.etat !== 'ouverte') {
    fin(seance.etat === 'recu');
    el('message').textContent = 'La voix off a déjà été envoyée depuis une autre page. Cette dernière prise n’a pas remplacé celle du studio.';
    return;
  }
  actualiserProgression();
  if (!brouillon) { await afficher(); return; }
  const prise = seance.prises[n];
  if ((prise?.hash ?? '-') === basePrise) { message(erreur.message); return; }
  attenteEnvoi.delete(n);
  if (sauveLocalement) await modifierBrouillon(n, revision, {aEnvoyer: false}).catch(() => {});
  fermerComparaison();
  if (!prise) {
    basePrise = '-';
    message('Le studio redemande cette phrase. Réécoute ta prise avant de la garder.');
    return;
  }
  try {
    const b = await appel('/prise/' + n, {lire: 'blob', octets: prise.taille || 0});
    urlAutre = URL.createObjectURL(b);
    autre.src = urlAutre;
    basePrise = prise.hash;
    message('Une autre prise est arrivée. Écoute les deux et choisis celle à garder.');
  } catch {
    message('Une autre prise est arrivée. Réessaie de garder la tienne pour les comparer.');
  }
}

// La reprise est un geste de la personne. Seules les prises pour lesquelles elle avait
// déjà choisi « Garder » peuvent partir, et la validation finale reste un geste à part.
el('synchroniser').onclick = async () => {
  if (actif || rec || preparation || !attenteEnvoi.size || (brouillon && !attenteEnvoi.has(n))) return;
  actif = true;
  boutons();
  let index = n;
  try {
    for (index of [...attenteEnvoi]) {
      const prise = await stocker(id + '/' + index, 'get');
      if (!prise?.aEnvoyer || prise.expire <= Date.now()) { attenteEnvoi.delete(index); continue; }
      message('Envoi de la phrase ' + (index + 1) + '…');
      await deposer(index, prise.blob, prise.base, prise.revision || '');
    }
    seance = await appel();
    if (seance.etat !== 'ouverte') { fin(seance.etat === 'recu'); return; }
    if (manquante() >= 0) n = manquante();
    await afficher();
    if (!brouillon) message('Prises synchronisées. ' + (manquante() < 0 ? 'Tu peux envoyer ta voix off.' : 'Continue la lecture.'));
  } catch (e) {
    if (e.statut === 409) {
      n = index;
      await afficher();
      actif = true;
      boutons();
      await comparerPrises(e);
    } else {
      if (!attenteEnvoi.has(n)) await afficher();
      message(e.message || INJOIGNABLE);
    }
  } finally { actif = false; boutons(); }
};

async function garder() {
  if (!brouillon || actif) return;
  actif = true;
  boutons();
  message('Envoi de la phrase…');
  try {
    await deposer(n, brouillon, basePrise, revision);
    brouillon = null;
    const suite = manquante();
    if (suite >= 0) n = suite;
    await afficher();
    if (suite < 0 && !attenteEnvoi.size) message('Toutes les phrases sont prêtes. Tu peux encore les réécouter ou les refaire avant d’envoyer ta voix off.');
  } catch (e) {
    if (sauveLocalement && (!e.statut || e.statut >= 500 || e.statut === 429)) {
      const garde = await modifierBrouillon(n, revision, {aEnvoyer: true, base: basePrise}).catch(() => false);
      if (garde) {
        attenteEnvoi.add(n);
        const suite = manquante();
        if (suite >= 0) { n = suite; await afficher(); }
        message('Envoi interrompu. La prise reste sur ce téléphone.');
        return;
      }
    }
    if (e.statut === 409) { await comparerPrises(e); return; }
    message(e.message + (sauveLocalement ? ' Ta prise reste sur ce téléphone.' : ' Garde cette page ouverte pour conserver la prise.'));
  } finally { actif = false; boutons(); }
}

async function terminer() {
  if (actif || rec || preparation || brouillon || attenteEnvoi.size || manquante() !== -1) return;
  actif = true;
  boutons();
  try {
    const r = await appel('/fin', {method: 'POST'});
    seance.etat = r.etat;
    fin(r.etat === 'recu');
  } catch (e) {
    // Une phrase a pu être redemandée entre-temps : on repart de ce que le studio a vraiment.
    if (e.statut === 409) {
      try {
        seance = await appel();
        const suite = manquante();
        if (seance.etat === 'ouverte' && suite >= 0) { n = suite; await afficher(); }
      } catch { /* le message ci-dessous suffit */ }
    }
    message(e.message);
  } finally { actif = false; boutons(); }
}

async function charger(verifie = false) {
  const bouton = el('recharger'), libelle = bouton.textContent;
  // Le bouton montre qu'il travaille : sans cela, « Réessayer » semblait ne rien faire quand le même refus revenait.
  bouton.disabled = true;
  bouton.textContent = verifie ? 'Vérification…' : 'Connexion…';
  if (!verifie) el('message').textContent = 'Connexion au studio…';
  try {
    if (!/^[a-f0-9]{32}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(cle)) throw new Error('Ouvre le lien complet reçu de la personne qui prépare le montage.');
    seance = await appel();
    if (seance.etat !== 'ouverte') { fin(seance.etat === 'recu', verifie); return; }
    const reprise = await phraseEnBrouillon().catch(() => -1);
    n = Number.isInteger(reprise) && reprise >= 0 && reprise < seance.phrases.length ? reprise
      : manquante() >= 0 ? manquante() : (attenteEnvoi.values().next().value ?? 0);
    await afficher();
  } catch (e) {
    // Lien fermé, expiré ou refusé : réessayer ne changerait rien.
    const sansSuite = e.statut === 403 || e.statut === 404 || e.statut === 410;
    el('message').textContent = verifie && !sansSuite ? 'Ta voix off est bien envoyée, rien n’est perdu. La vérification n’a pas abouti : ' + e.message
      : e.message + (e.statut === 404 || e.statut === 410 ? ' Si tu dois encore enregistrer, demande un nouveau lien à la personne qui prépare le montage.' : '');
    el('recharger').hidden = sansSuite;
    bouton.textContent = libelle;
  } finally { bouton.disabled = false; }
}

el('recharger').onclick = () => charger(el('attente').hasAttribute('data-fini'));
el('micro').onclick = micro;
el('garder').onclick = garder;
el('terminer').onclick = terminer;
el('jeter').onclick = async () => {
  if (actif || rec || preparation) return;
  actif = true;
  boutons();
  await modifierBrouillon(n, revision, null).catch(() => {});
  attenteEnvoi.delete(n);
  await afficher();
};
el('avant').onclick = () => changerPhrase(n - 1);
el('apres').onclick = () => changerPhrase(n + 1);
el('fichier').onchange = async (e) => {
  const fichier = e.target.files[0];
  if (!fichier || actif || preparation || rec) return;
  actif = true;
  boutons();
  try {
    if (fichier.type.startsWith('video/')) throw new Error('Choisis un enregistrement audio pour cette phrase.');
    await prendre(fichier, null, {fichier: true});
  } catch (erreur) { message(erreur.message); }
  finally { e.target.value = ''; actif = false; boutons(); }
};
// Une messagerie ouvre parfois le lien dans sa propre fenêtre, où le micro reste bloqué. L'adresse affichée n'a plus
// l'invitation (elle a été retirée de la barre) : ce bouton rend le lien complet, à coller dans Safari ou Chrome.
el('copier-lien').onclick = async () => {
  const lien = location.origin + '/#' + invitation, champ = el('lien-prive');
  try {
    await navigator.clipboard.writeText(lien);
    message('Lien copié. Colle-le dans Safari ou Chrome pour y enregistrer ta voix.');
  } catch {
    // Pas d'accès au presse-papiers ici : le lien s'affiche, prêt à être copié à la main.
    champ.value = lien;
    champ.hidden = false;
    champ.focus();
    champ.select();
    message('Appuie longuement sur le lien pour le copier, puis colle-le dans Safari ou Chrome.');
  }
};
window.addEventListener('pagehide', () => { annulerPreparation(); arreterPrise(); });
// Deux liens de narrateurs peuvent partager la même adresse avant le #. Le navigateur
// garde alors la page en mémoire. Termine le brouillon de l’ancienne voix avant de changer.
let changementLien;
function ouvrirLienCourant() {
  clearTimeout(changementLien);
  const nouveau=location.hash.slice(1);
  if (!nouveau || nouveau===invitation) return;
  if (preparation) annulerPreparation();
  if (rec) arreterPrise();
  if (actif || rec) { changementLien=setTimeout(ouvrirLienCourant,150); return; }
  location.reload();
}
window.addEventListener('hashchange', ouvrirLienCourant);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (preparation && flux) annulerPreparation();
    arreterPrise();
  } else if (seance?.etat === 'envoyee') void charger(true);
});
ouvrirBase().then(base => {
  const q = base.transaction('prises', 'readwrite').objectStore('prises').openCursor();
  q.onsuccess = () => {
    const c = q.result;
    if (!c) return;
    if (c.value.expire <= Date.now()) c.delete();
    c.continue();
  };
}).catch(() => {});
void charger();
