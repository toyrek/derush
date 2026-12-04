import {creerVisualiseur} from './signal.js';

const el = (id) => document.getElementById(id);
let invitation = '';
try {
  const fragment = location.hash.slice(1);
  invitation = fragment || sessionStorage.getItem('derush-invitation') || '';
  if (fragment) {
    sessionStorage.setItem('derush-invitation', fragment);
    history.replaceState(null, '', location.pathname);
  }
} catch { invitation ||= location.hash.slice(1); }
const [id, cle] = invitation.split('.');
const audio = el('audio'), consoleVoix = el('console');
const signal = creerVisualiseur(el('onde'), el('niveau'));
const message = (texte) => { el('etat').textContent = texte; };
const microDisponible = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
let seance = null, n = 0, brouillon = null, basePrise = '-', actif = false, vue = 0, db;
let priseVisible = null, mesureVisible = null, urlAudio = '';
let preparation = null, rec = null, flux = null, depart = 0, horloge = null;

function ouvrirBase() {
  return db ??= new Promise((ok, ko) => {
    const q = indexedDB.open('derush-prises-v1', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('prises');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => ko(q.error);
  });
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

async function phraseEnBrouillon() {
  const base = await ouvrirBase(), prises = base.transaction('prises').objectStore('prises');
  const q = prises.openKeyCursor(IDBKeyRange.bound(id + '/', id + '/\uffff'));
  return new Promise((ok, ko) => {
    q.onsuccess = () => ok(q.result ? Number(q.result.key.split('/')[1]) : -1);
    q.onerror = () => ko(q.error);
  });
}

async function appel(route = '', options = {}) {
  const controle = new AbortController(), limite = setTimeout(() => controle.abort(), 60000);
  try {
    const r = await fetch('/seance/' + id + route, {
      ...options, headers: {Authorization: 'Bearer ' + cle, ...options.headers}, cache: 'no-store', signal: controle.signal,
    });
    if (r.ok) return r;
    const j = await r.json().catch(() => ({}));
    throw Object.assign(new Error(j.erreur || 'Connexion interrompue. Réessaie.'), {statut: r.status});
  } catch (e) {
    if (e.statut) throw e;
    throw new Error('Impossible de joindre le studio. Vérifie ta connexion et réessaie.');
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

function liberer() {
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
  void signal.lirePrise(priseVisible, mesureVisible).then(suivreLecture);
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
const manquante = () => seance.phrases.findIndex((_, i) => !seance.prises[i]);

function boutons() {
  if (!seance) return;
  const occupe = actif || !!rec || !!preparation;
  const enPrise = !!(rec || preparation);
  const aEcouter = !!(brouillon || seance.prises[n]);
  el('micro').hidden = !microDisponible();
  el('micro').disabled = actif;
  el('micro').classList.toggle('alternative', !enPrise && aEcouter);
  el('lib-micro').textContent = preparation ? 'Annuler' : rec ? 'Arrêter' : aEcouter ? 'Refaire la prise' : 'Enregistrer ma voix';
  el('avant').disabled = occupe || !!brouillon || n === 0;
  el('apres').disabled = occupe || !!brouillon || n === seance.phrases.length - 1;
  for (const nom of ['garder', 'jeter']) {
    el(nom).hidden = !brouillon || enPrise;
    el(nom).disabled = occupe;
  }
  el('fichier').disabled = occupe;
  el('terminer').hidden = manquante() !== -1 || !!brouillon || enPrise;
  el('terminer').disabled = occupe;
}

function fin(recue) {
  ++vue;
  liberer();
  el('lecture').hidden = true;
  el('attente').hidden = false;
  el('attente').setAttribute('data-fini', '');
  el('icone-attente').setAttribute('href', '#i-coche');
  el('titre-attente').textContent = 'Merci pour ta voix !';
  el('message').textContent = recue ? 'Dérush a reçu ta voix off.' : 'Ta voix off a été envoyée. Tu peux fermer cette page.';
  el('recharger').hidden = recue;
  el('recharger').textContent = 'Vérifier la réception';
  el('titre-attente').focus({preventScroll: true});
}

async function afficher() {
  const version = ++vue, p = seance.phrases[n], total = seance.phrases.length;
  liberer();
  brouillon = null;
  basePrise = seance.prises[n]?.hash ?? '-';
  el('titre').textContent = seance.titre;
  el('narrateur').hidden = !seance.narrateur;
  el('narrateur').textContent = seance.narrateur ? 'Voix de ' + seance.narrateur : '';
  el('compteur').textContent = 'Phrase ' + (n + 1) + ' / ' + total;
  const gardees = Object.keys(seance.prises).length;
  el('progression').max = total;
  el('progression').value = gardees;
  el('avancement').textContent = gardees + ' / ' + total + (total > 1 ? ' prises gardées' : ' prise gardée');
  el('phrase').textContent = p.texte;
  el('ton').textContent = p.ton;
  el('pause').textContent = p.pause;
  el('bloc-ton').hidden = !p.ton;
  el('bloc-pause').hidden = !p.pause;
  el('direction').hidden = !p.ton && !p.pause;
  el('lecture').hidden = false;
  el('attente').hidden = true;
  el('secours').hidden = microDisponible();
  actif = true;
  boutons();
  message('');
  try {
    const garde = await stocker(id + '/' + n, 'get').catch(() => null);
    if (version !== vue) return;
    if (garde?.blob) {
      brouillon = garde.blob;
      basePrise = garde.base;
      ecouter(brouillon);
      message('Ta prise est sur ce téléphone. Tu peux l’écouter avant de la garder.');
    } else if (seance.prises[n]) {
      const b = await (await appel('/prise/' + n)).blob();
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

async function prendre(blob, mesure = null) {
  if (!blob?.size || blob.size > 8 * 1024 * 1024) throw new Error('Choisis une prise de moins de 8 Mo, avec du son.');
  brouillon = blob;
  ecouter(blob, mesure);
  try {
    await stocker(id + '/' + n, 'put', {blob, base: basePrise, expire: seance.expire});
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
  let echec = false;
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
    const mesure = signal.finirPrise((performance.now() - depart) / 1000);
    try {
      if (echec) retrouverApercu();
      else await prendre(new Blob(morceaux, {type: appareil.mimeType || morceaux[0]?.type}), mesure);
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
    if (secondes >= 115) arreterPrise();
  }, 200);
}

function compter(p, secondes) {
  if (preparation !== p) return;
  if (document.hidden) { annulerPreparation(); return; }
  if (!secondes) {
    try { demarrerPrise(); }
    catch { annulerPreparation('Le micro ne démarre pas. Réessaie ou choisis une prise audio.'); el('secours').hidden = false; }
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
  audio.hidden = true;
  signal.armer();
  mode('autorisation');
  message('');
  boutons();
  try {
    const entree = await navigator.mediaDevices.getUserMedia({video: false, audio: {echoCancellation: true}});
    if (preparation !== p) { entree.getTracks().forEach(piste => piste.stop()); return; }
    flux = entree;
    el('secours').hidden = true;
    signal.brancher(flux);
    flux.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (flux !== entree) return;
      if (preparation) annulerPreparation('Le micro a été déconnecté.');
      else arreterPrise();
    }, {once: true});
    compter(p, 3);
  } catch (e) {
    if (preparation !== p) return;
    annulerPreparation(e.name === 'NotAllowedError' ? 'Autorise le micro dans ton navigateur, ou choisis une prise audio.' : 'Le micro est indisponible. Réessaie ou choisis une prise audio.');
    el('secours').hidden = false;
  }
}

async function garder() {
  if (!brouillon || actif) return;
  actif = true;
  boutons();
  message('Envoi de la phrase…');
  try {
    const r = await (await appel('/prise/' + n, {method: 'PUT', body: brouillon, headers: {'If-Match': basePrise}})).json();
    seance.prises[n] = r.prise;
    brouillon = null;
    await stocker(id + '/' + n, 'delete').catch(() => {});
    const suite = manquante();
    if (suite >= 0) n = suite;
    await afficher();
    if (suite < 0) message('Toutes les phrases sont prêtes. Tu peux envoyer ta voix off.');
  } catch (e) {
    if (e.statut === 409) {
      try { seance = await (await appel()).json(); basePrise = seance.prises[n]?.hash ?? '-'; } catch { /* reprendre avec la connexion */ }
    }
    message(e.message + ' Ta prise reste sur ce téléphone.');
  } finally { actif = false; boutons(); }
}

async function terminer() {
  actif = true;
  boutons();
  try {
    const r = await (await appel('/fin', {method: 'POST'})).json();
    seance.etat = r.etat;
    fin(r.etat === 'recu');
  } catch (e) { message(e.message); }
  finally { actif = false; boutons(); }
}

async function charger() {
  try {
    if (!/^[a-f0-9]{32}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(cle)) throw new Error('Ouvre le lien complet reçu de la personne qui prépare le montage.');
    seance = await (await appel()).json();
    if (seance.etat !== 'ouverte') { fin(seance.etat === 'recu'); return; }
    const reprise = await phraseEnBrouillon().catch(() => -1);
    n = Number.isInteger(reprise) && reprise >= 0 && reprise < seance.phrases.length ? reprise : Math.max(0, manquante());
    await afficher();
  } catch (e) {
    el('message').textContent = e.message;
    el('recharger').hidden = false;
  }
}

el('recharger').onclick = charger;
el('micro').onclick = micro;
el('garder').onclick = garder;
el('terminer').onclick = terminer;
el('jeter').onclick = async () => {
  if (actif || rec || preparation) return;
  actif = true;
  boutons();
  await stocker(id + '/' + n, 'delete').catch(() => {});
  await afficher();
};
el('avant').onclick = () => { n--; void afficher(); };
el('apres').onclick = () => { n++; void afficher(); };
el('fichier').onchange = async (e) => {
  const fichier = e.target.files[0];
  if (!fichier || actif || preparation || rec) return;
  actif = true;
  boutons();
  try {
    if (fichier.type.startsWith('video/')) throw new Error('Choisis un enregistrement audio pour cette phrase.');
    await prendre(fichier);
  } catch (erreur) { message(erreur.message); }
  finally { e.target.value = ''; actif = false; boutons(); }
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
  } else if (seance?.etat === 'envoyee') void charger();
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
